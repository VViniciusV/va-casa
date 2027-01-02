// Monta um cômodo em 3D a partir da planta. O projeto (paredes, móveis, câmeras) vem do banco; aqui só há como desenhar.
import * as T from './three.js';
import { tracer } from './raios.js';
import { RACK } from './racks.js';
import { coat } from './pintura.js';
import { DRAPES, TONES, WOODS, LACAS, loadArts, tint, PULL, catalog, cutout, materials, boards, box, seams, tube, slab, SLAB, fan, foldFan, person, ARM, recut, lustre, inset, INSET, plate, SHELF } from './moveis.js';

const THICK = .1, WARM = '#fff1e2', NEUTRAL = '#fffaf5', AMBER = '#ffddb2'; // perfis de LED: branco neutro; cortineiro: amarelo
const inside = (floors, x, y) => floors.some(([a, b, c, d]) => x >= a - .01 && x <= c + .01 && y >= b - .01 && y <= d + .01);

// Parede com janelas e portas; o lado de dentro fica à direita de quem anda do começo ao fim (sentido horário na planta).
// deep: grossura; tail: quanto passa da ponta, para fechar a quina.
function wall([x0, y0, x1, y1], holes, H, mat, bare = [], deep = THICK, tail = 0) {
  const L = Math.hypot(x1 - x0, y1 - y0), g = new T.Group(), M = materials(), dir = [(x1 - x0) / L, (y1 - y0) / L];
  const piece = (a, b, lo, hi) => { if (b - a > .004 && hi - lo > .004) { const m = box(b - a, hi - lo, deep, mat, (a + b) / 2, lo, -deep / 2); if (mat.userData.junta) seams(m, (a + b) / 2, (lo + hi) / 2); m.castShadow = false; m.userData.casca = true; g.add(m); if (!lo && !bare.some(r => a > r.from - .02 && b < r.to + .02) && (mat === M.parede || mat.userData.tinta)) g.add(box(b - a, .08, .012, M.rodape, (a + b) / 2, 0, .006)); } };
  let pos = 0;
  for (const h of [...holes].sort((a, b) => a.from - b.from)) {
    piece(pos, h.from, 0, H); piece(h.from, h.to, 0, h.lo); piece(h.from, h.to, h.hi, H); pos = h.to;
    const w = h.to - h.from, x = (h.from + h.to) / 2, t = h.hi - h.lo;
    if (h.win) {
      const f = .035; g.add(box(w, f, .06, M.preto, x, h.lo, -.05), box(w, f, .06, M.preto, x, h.hi - f, -.05), box(f, t, .06, M.preto, h.from + f / 2, h.lo, -.05), box(f, t, .06, M.preto, h.to - f / 2, h.lo, -.05), box(f, t, .05, M.preto, x, h.lo, -.05), box(w - .04, t - .04, .006, M.vidro, x, h.lo + .02, -.05), box(w + .06, .02, .15, M.quartzo, x, h.lo - .02, -.04));
      // Claridade que entra pela janela.
      const day = new T.RectAreaLight('#f4f7ff', 0, w - .08, t - .08); day.position.set(x, h.lo + t / 2, .02); day.rotation.y = Math.PI; day.userData.day = true; g.add(day);
    } else {
      const sill = box(w, .05, deep + .02, M.piso, x, -.0502, -deep / 2); sill.userData.sill = true; g.add(sill);
      if (!h.open) g.add(box(w - .07, t - .035, .035, M.branco, x, 0, -.05));
      g.add(box(.04, t, .13, M.branco, h.from + .02, 0, -.045), box(.04, t, .13, M.branco, h.to - .02, 0, -.045), box(w, .04, .13, M.branco, x, t - .04, -.045));
      if (!h.open) g.add(box(.12, .016, .02, M.preto, h.to - .14, 1, -.012, .005), tube(.01, .03, M.preto, h.to - .09, .99, -.025));
    }
  }
  piece(pos, L + tail, 0, H);
  // Eixo X acompanha a parede; +Z aponta para dentro.
  g.rotation.y = -Math.atan2(dir[1], dir[0]); g.position.set(x0, 0, y0);
  g.userData = { nx: -dir[1], nz: dir[0], x: x0, z: y0 };
  return g;
}

// Junta as peças de um móvel que usam o mesmo material: menos trabalho para a placa de vídeo, giro mais leve.
function fuse(g) {
  g.updateMatrixWorld(true);
  const sets = new Map(), out = new T.Group();
  g.traverse(o => { if (!o.isMesh) return; const k = o.material.uuid + o.castShadow; if (!sets.has(k)) sets.set(k, []); sets.get(k).push(o); });
  for (const list of sets.values()) {
    const parts = list.map(o => { const q = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(o.matrixWorld); o.geometry.dispose(); return q; }); if (parts.some(q => q.attributes.rim)) for (const q of parts) if (!q.attributes.rim) q.setAttribute('rim', new T.BufferAttribute(new Float32Array(q.attributes.position.count * 4), 4));
    const m = new T.Mesh(parts.length > 1 ? T.mergeGeometries(parts) : parts[0], list[0].material);
    m.castShadow = list[0].castShadow; m.receiveShadow = true; out.add(m); if (parts.length > 1) parts.forEach(q => q.dispose());
  }
  return out;
}

/* ---------- placa de vídeo ---------- */
const spin = new Set(), rate = new Map(), back = new Set(); // ventiladores ligados, a velocidade de cada um (1 a 3) e os que giram ao contrário, em todos os cômodos
// Um só desenhista para todos os cômodos: trocar de cômodo não prepara tudo de novo.
let G = null;
function gpu() {
  if (G) return G;
  const renderer = new T.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' }), gl = renderer.getContext(), info = gl.getExtension('WEBGL_debug_renderer_info');
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5)); renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap; renderer.shadowMap.autoUpdate = false; renderer.toneMapping = T.NeutralToneMapping;
  T.RectAreaLightUniformsLib.init();
  const pm = new T.PMREMGenerator(renderer), env = pm.fromScene(new T.RoomEnvironment(), .04).texture; pm.dispose();
  const target = o => new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, ...o });
  G = { renderer, env, quick: target({ samples: 4, depthTexture: new T.DepthTexture(4, 4) }), soft: target(), dim: target({ depthBuffer: false }), one: target(), sum: target({ depthBuffer: false }), size: { width: 4, height: 4 }, day: skyline(false), dark: skyline(true), share: 1, pt: null, sig: '' };
  // Sem placa de vídeo (desenho feito pelo processador), a luz calculada por raios não roda: fica a soma de quadros.
  const chip = info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : '';
  if (!/basic render|swiftshader|llvmpipe|software/i.test(chip) && gl.getExtension('EXT_color_buffer_float')) { G.pt = tracer(renderer); G.pt.warm(); }
  renderer.domElement.addEventListener('webglcontextlost', () => { G = null; dispatchEvent(new Event('va-3d-perdido')); });
  return G;
}
// Vista da janela: o prédio vizinho, de frente. A fachada é desenhada reta, em metros, e depois dobrada na imagem de volta inteira, como se estivesse a AWAY metros da janela.
const AWAY = 15, PX = 56, WIDE = 30, ABOVE = 8.6, BELOW = 19;
function facade(night) {
  const c = document.createElement('canvas'), W = c.width = WIDE * PX, H = c.height = Math.round((ABOVE + BELOW) * PX), g = c.getContext('2d', { willReadFrequently: true }); let s = 23; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647;
  const rect = (x, y, w, h, tone) => { g.fillStyle = tone; g.fillRect(x * PX, y * PX, w * PX, h * PX); }, wall = night ? '#23252d' : '#cfc9be', band = night ? '#1b1d24' : '#a9a49b', dark = night ? '#121319' : '#8d8982';
  rect(0, 0, WIDE, ABOVE + BELOW, wall);
  // Reboco: manchas largas e quase invisíveis.
  for (let i = 0; i < 260; i++) { g.fillStyle = rnd() > .5 ? 'rgba(255,255,255,.02)' : 'rgba(60,54,48,.022)'; g.fillRect(rnd() * W, rnd() * H, 40 + rnd() * 260, 60 + rnd() * 420); }
  const FLOOR = 2.8, BAY = 7.5, glass = (x, y, w, h, kind) => {
    rect(x - .05, y - .05, w + .1, h + .1, dark); const lit = night && rnd() < .36, tone = lit ? ['#e9b878', '#f0cb94', '#d9a566', '#cfd3cf'][rnd() * 4 | 0] : night ? '#0e1118' : ['#5f6d76', '#6c7981', '#56636c'][rnd() * 3 | 0]; rect(x, y, w, h, tone);
    if (!night) { const q = g.createLinearGradient(0, y * PX, 0, (y + h) * PX); q.addColorStop(0, 'rgba(205,222,232,.42)'); q.addColorStop(1, 'rgba(205,222,232,.04)'); g.fillStyle = q; g.fillRect(x * PX, y * PX, w * PX, h * PX); }
    const k = rnd(), cloth = night ? lit ? 'rgba(255,226,184,.55)' : 'rgba(80,84,96,.35)' : 'rgba(236,232,224,.8)'; if (k < .3) rect(x, y, w * (.25 + rnd() * .25), h, cloth); else if (k < .55) { rect(x, y, w * .2, h, cloth); rect(x + w * .8, y, w * .2, h, cloth); } else if (k < .7) rect(x, y, w, h * (.3 + rnd() * .4), cloth);
    rect(x, y, w, .06, 'rgba(0,0,0,.32)'); rect(x + w / 2 - .025, y, .05, h, night ? '#08090c' : '#2f3133'); if (kind !== 'porta') rect(x - .1, y + h + .02, w + .2, .07, night ? '#2e313a' : '#e4dfd6');
  };
  for (let y = 1.1 - FLOOR; y < ABOVE + BELOW; y += FLOOR) {
    rect(0, y + FLOOR - .16, WIDE, .16, band); rect(0, y + FLOOR, WIDE, .05, 'rgba(0,0,0,.14)');
    for (let i = 0; i < 4; i++) {
      const x = i * BAY, flip = i % 2, at = (v, w) => flip ? x + BAY - v - w : x + v;
      glass(at(.7, 1.2), y + .55, 1.2, 1.2); glass(at(2.6, .6), y + .55, .6, .6);
      // Sacada: fundo recuado, porta de vidro e guarda-corpo.
      const X = at(4, 2.9); rect(X, y + .2, 2.9, FLOOR - .36, night ? '#17191f' : '#aaa59b'); const q = g.createLinearGradient(0, (y + .2) * PX, 0, (y + 1.5) * PX); q.addColorStop(0, 'rgba(0,0,0,.36)'); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(X * PX, (y + .2) * PX, 2.9 * PX, 1.3 * PX); glass(X + .55, y + .5, 1.8, FLOOR - .68, 'porta');
      if (rnd() < .5) { const px = X + 2.45, pt = y + FLOOR - .3; for (let n = 0; n < 9; n++) { g.fillStyle = night ? '#1c2620' : ['#5d7550', '#6c8560', '#4e6644'][n % 3]; g.beginPath(); g.ellipse((px + rnd() * .34) * PX, (pt - .25 - rnd() * .55) * PX, 7, 12, rnd() * 3, 0, 6.3); g.fill(); } }
      rect(X, y + FLOOR - 1.22, 2.9, 1.06, night ? 'rgba(70,80,96,.3)' : 'rgba(196,212,216,.5)'); rect(X, y + FLOOR - 1.26, 2.9, .06, night ? '#33363f' : '#54575a'); rect(X - .06, y + .1, .06, FLOOR - .2, 'rgba(0,0,0,.16)');
      if (rnd() < .45) { const ax = at(2.55, .75); rect(ax, y + 1.62, .75, .52, night ? '#3a3d46' : '#e6e3dc'); rect(ax + .1, y + 1.7, .36, .36, night ? '#24262d' : '#b5b2ab'); rect(ax, y + 2.14, .75, .05, 'rgba(0,0,0,.22)'); }
    }
  }
  for (let i = 1; i < 4; i++) rect(i * BAY - .09, 0, .18, ABOVE + BELOW, band); rect(0, 0, WIDE, .5, band); rect(0, .5, WIDE, .06, 'rgba(0,0,0,.2)');
  return { data: g.getImageData(0, 0, W, H).data, W, H };
}
function skyline(night) {
  const W = 3072, H = 1536, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d', { willReadFrequently: true }), sky = g.createLinearGradient(0, 0, 0, H * .51);
  (night ? [[0, '#05070f'], [.7, '#0d1426'], [1, '#2a2c3d']] : [[0, '#6fa6d8'], [.65, '#b4d3ea'], [1, '#eef3f4']]).forEach(p => sky.addColorStop(...p)); g.fillStyle = sky; g.fillRect(0, 0, W, H); g.fillStyle = night ? '#14161c' : '#a7aaa4'; g.fillRect(0, H / 2, W, H / 2);
  const f = facade(night), x0 = Math.round(W * .02), x1 = Math.round(W * .48), y0 = Math.round(H * .24), y1 = Math.round(H * .84), part = g.getImageData(x0, y0, x1 - x0, y1 - y0), D = part.data, w = x1 - x0;
  // Cada ponto junta quatro da fachada: fica levemente fora de foco, como o fundo de uma foto.
  for (let i = 0; i < w; i++) {
    const t = ((x0 + i + .5) / W - .25) * 2 * Math.PI, X = Math.tan(t) * AWAY + WIDE / 2; if (Math.abs(t) > 1.35 || X < 0 || X >= WIDE) continue;
    for (let j = 0; j < y1 - y0; j++) {
      const up = Math.tan((.5 - (y0 + j + .5) / H) * Math.PI) * AWAY / Math.cos(t), Y = ABOVE - up; if (Y < 0 || Y >= ABOVE + BELOW) continue; let r = 0, v = 0, b = 0;
      for (const [p, q] of [[-.03, -.03], [.03, -.03], [-.03, .03], [.03, .03]]) { const k = (Math.min(f.H - 1, Math.max(0, (Y + q) * PX | 0)) * f.W + Math.min(f.W - 1, Math.max(0, (X + p) * PX | 0))) * 4; r += f.data[k]; v += f.data[k + 1]; b += f.data[k + 2]; }
      const haze = night ? 0 : .1, o = (j * w + i) * 4; D[o] = r / 4 * (1 - haze) + 214 * haze; D[o + 1] = v / 4 * (1 - haze) + 224 * haze; D[o + 2] = b / 4 * (1 - haze) + 232 * haze;
    }
  }
  g.putImageData(part, x0, y0); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.mapping = T.EquirectangularReflectionMapping; return t;
}

export { DRAPES, TONES, WOODS, LACAS, loadArts };
const UP_Y = new T.Vector3(0, 1, 0);
export function openRoom(host, model, at, id, onPick, onMove) {
  recut(); let ajar = false, drape = { tecido: 'linho', cor: 'cru', fechada: false };
  const D = model.cenas, view = D.comodos[id], num = v => typeof v === 'string' ? at(v) : v, H = num(D.pe), KEY = num(D.tecla || 1.1), M = materials(), n = b => b.map(at);
  const scene = new T.Scene(), world = new T.Group(), lid = new T.Group(); scene.add(world, lid);
  const gp = gpu(), { renderer, env, quick, soft, one, sum, pt, size } = gp; scene.environment = env;
  host.append(renderer.domElement); const hear = new AbortController(), on = (el, k, f, o) => el.addEventListener(k, f, { signal: hear.signal, ...o });

  // Um ambiente ou vários juntos: as paredes de todos entram numa lista só, e cada móvel aponta para a parede dele nela.
  const S = { piso: [], paredes: [], moveis: [] }; let rail = null, spot = null; const own = [];
  for (const k of view.ambientes || [view.ambiente]) {
    const A = D.ambientes[k], from = S.paredes.length; S.piso.push(...A.piso); own.push(...A.piso.map(() => k)); S.paredes.push(...A.paredes.map((w, q) => ({ ...w, de: n(w.de), k, next: from + (q + 1) % A.paredes.length })));
    if (!view.ambientes) spot = A.dentro;
    if (A.correr >= 0) rail = n(model.portas[A.correr][0]);
    S.moveis.push(...A.moveis.filter(i => !i.nome || !(A.vazio || i.depois)).map(i => ({ ...i, amb: k, y: num(i.y), h: num(i.h), ...typeof i.porta === 'string' && { porta: num(i.porta) }, ...i.furo && { furo: i.furo.map(num) }, ...i.w >= 0 && { w: i.w + from, so: view.ambientes ? 1 : 0 } }))); // cômodo que ainda não foi mobiliado
  }

  /* paredes, piso e teto */
  // Entre dois cômodos, cada um fica com metade da parede.
  for (const w of S.paredes) {
    const [x, y, X, Y] = w.de, flat = Math.abs(X - x) > Math.abs(Y - y), span = (a, b) => [Math.min(a, b), Math.max(a, b)], mine = flat ? span(x, X) : span(y, Y); w.deep = THICK;
    for (const o of S.paredes) { if (o.k === w.k) continue; const [a, b, c, d] = o.de; if (Math.abs(c - a) > Math.abs(d - b) !== flat) continue; const gap = Math.abs(flat ? b - y : a - x), its = flat ? span(a, c) : span(b, d); if (gap < .3 && Math.min(mine[1], its[1]) - Math.max(mine[0], its[0]) > .1) { w.deep = gap / 2; w.shared = true; } }
  }
  // Cada parede tem tinta e acabamento próprios; sem pintura, vale o material de origem.
  M.parede.userData.topo = M.branco.userData.topo = true; for (const w of S.paredes) if (M[w.cor]) M[w.cor].userData.topo = true; // De cima, o topo cortado de toda parede tem a mesma cor, mesmo pintada
  const coats = []; let focus = -1;
  const floors = S.piso.map(p => n(p.slice(0, 4)));
  // Portas entre dois cômodos que estão na cena: abrem e fecham.
  const doors = model.portas.map(p => p.map(n)).filter(([[a, b, c, d]]) => { const x = (a + c) / 2, y = (b + d) / 2, r = c - a > d - b ? [0, (d - b) / 2 + .05] : [(c - a) / 2 + .05, 0]; return [-1, 1].every(s => inside(floors, x + s * r[0], y + s * r[1])) || [-1, 1].every(s => inside(floors, x + s * r[1], y + s * r[0])); });
  // Cada folha gira na dobradiça. Fechada, fica dentro do vão; aberta, encosta do lado em que a planta mostra.
  const leaves = doors.map(([rect, [x, y], [X, Y], [a, b]]) => {
    const l = Math.hypot(X - x, Y - y) - .085, g = new T.Group(), leaf = new T.Group(), wide = Math.atan2(Y - y, X - x), shut = Math.atan2(b - y, a - x), turn = Math.atan2(Math.sin(wide - shut), Math.cos(wide - shut)), near = Math.sign(-Math.sin(wide) * Math.cos(shut) + Math.cos(wide) * Math.sin(shut));
    // Porta de correr: em vez de girar, a folha anda pela parede, do lado de dentro do cômodo. O puxador fica na ponta contrária ao lado para onde ela abre.
    const slides = !!rail && Math.abs(rail[0] - rect[0]) + Math.abs(rail[1] - rect[1]) < .01;
    if (slides) { const s = slab(2.14, .09 - SLAB / 2); s.position.set(SLAB / 2, .008, 0); leaf.add(s); } else { leaf.add(box(l, 2.05, .035, M.branco, l / 2, .004, 0)); for (const s of [-1, 1]) leaf.add(box(.12, .016, .02, M.preto, l - .11, 1, s * .038, .005), tube(.01, .03, M.preto, l - .06, .99, s * .025)); }
    if (slides) leaf.position.x = -.03; else leaf.position.z = near * .02; g.add(leaf); world.add(g);
    const p = { g, rect, open: 0, to: 0, want: false, set() { const k = slides ? this.open * .7 : .043, z = slides ? .035 : 0; g.position.set(x + Math.cos(shut) * k + Math.cos(wide) * z, 0, y + Math.sin(shut) * k + Math.sin(wide) * z); g.rotation.y = -(shut + (slides ? 0 : turn * this.open)); } }; p.set(); g.userData.door = p; return p;
  });
  // Interruptores: cada um na parede em que encosta, do lado do cômodo dele.
  const boards5 = (D.interruptores || []).flatMap(i => { const [x, y] = n(i.p), q = S.paredes.findIndex(({ de: [a, b, c, d] }) => { const l = Math.hypot(c - a, d - b), v = i.r * Math.PI / 180; return Math.abs((x - a) * (d - b) - (y - b) * (c - a)) / l < .01 && ((x - a) * (c - a) + (y - b) * (d - b)) / l ** 2 > 0 && ((x - a) * (c - a) + (y - b) * (d - b)) / l ** 2 < 1 && -(d - b) / l * Math.sin(v) + (c - a) / l * Math.cos(v) > .9; }); return q < 0 ? [] : [{ i, x, y, q }]; });
  const walls = S.paredes.map((w, q) => {
    const e = w.de, horiz = Math.abs(e[2] - e[0]) > Math.abs(e[3] - e[1]), a0 = horiz ? e[0] : e[1], back = horiz ? e[2] < e[0] : e[3] < e[1];
    const along = (a, b) => back ? [a0 - b, a0 - a] : [a - a0, b - a0], holes = (w.vaos || []).map(([k, s, l]) => { const a = at(s), [f, t] = along(a, a + at(l)); return k === 'j' ? { win: true, from: f, to: t, lo: num(D.peitoril), hi: num(D.verga) } : { from: f, to: t, lo: 0, hi: 2.1, open: doors.some(([r]) => { const m = a + at(l) / 2; return horiz ? inside([r], m, e[1]) : inside([r], e[0], m); }) }; });
    const stuck = t => S.moveis.filter(i => i.t === t && i.w === q).map(i => { const b = n(i.b), [from, to] = along(...horiz ? [b[0], b[2]] : [b[1], b[3]]); return { from, to, lo: i.y, hi: i.y + i.h }; });
    // Espelho até o chão: o rodapé para antes dele. O relevo da pintura não passa por cima do espelho nem do acabamento acima da porta.
    const glued = stuck('recorte'), over = stuck('sobreporta'), base = M[w.cor] || M.parede, ux = Math.sign(e[2] - e[0]), uy = Math.sign(e[3] - e[1]), corner = S.paredes[w.next].deep, tail = view.ambientes && !inside(floors, e[2] + ux * corner / 2 + uy * .03, e[3] + uy * corner / 2 - ux * .03) ? corner : 0, g = wall(e, holes, H, base, glued.filter(r => !r.lo), w.deep, tail); world.add(g); g.updateMatrixWorld(true);
    // O piso continua embaixo da porta, nas mesmas réguas do cômodo.
    for (const s of g.children.filter(o => o.userData.sill)) { const k = new T.Box3().setFromObject(s), f = boards(k.min.x, k.min.z, k.max.x, k.max.z, -.0002); f.castShadow = false; g.remove(s); g.attach(f); }
    const mat = M.parede.clone(), long = Math.hypot(e[2] - e[0], e[3] - e[1]); coats.push({ base, mat, long, on: '', parts: g.children.filter(o => o.material === base), skin: coat(g, [...holes.map(h => (r => r ? { ...h, hi: Math.min(H, r.hi) } : h)(over.find(r => h.from > r.from - .05 && h.to < r.to + .05))), ...glued, ...boards5.filter(p => p.q === q).map(p => { const v = horiz ? p.x : p.y, [from, to] = along(v - .041, v + .041); return { from, to, lo: KEY - .064, hi: KEY + .064 }; })], long, H, mat, w.cor ? 0 : .08), mid: g.localToWorld(new T.Vector3(long / 2, 1.25, 0)) });
    return g;
  });
  // Teto: gesso rebaixado em H. Na parede da janela, o gesso para antes e deixa o cortineiro: um vão que sobe acima dele.
  const DEEP = .13, UP = .15, coves = floors.map(([a, b, c]) => model.leds.cortina.some(r => { const [x, y, z] = n([...r[0], ...r[r.length - 1]]); return (x + z) / 2 > a && (x + z) / 2 < c && y > b && y < b + DEEP; }));
  // Vão lateral: o do cortineiro vira a quina e segue pela parede da esquerda.
  // Guarda onde ele termina; dali em diante o gesso volta a encostar na parede.
  const turns = floors.map(([a, b, c, d], i) => coves[i] && (model.leds.lateral || []).map(r => { const [x, y, z, w] = n([...r[0], ...r[1]]); return x > a && x < a + DEEP && z === x && (y + w) / 2 > b && (y + w) / 2 < d ? Math.min(d, w + .02) : 0; }).find(Boolean));
  // Dentro do vão, em cima da prateleira, aparece a própria parede: pega a mesma tinta dela.
  const bareWall = (o, x, z, k) => { const q = S.paredes.findIndex(w => w.k === k && (x === null ? Math.abs(w.de[1] - z) + Math.abs(w.de[3] - z) : Math.abs(w.de[0] - x) + Math.abs(w.de[2] - x)) < .02); if (q >= 0) { o.material = coats[q].base; coats[q].parts.push(o); } return o; };
  // O vão lateral dobra a quina e segue pela parede de cima da cozinha, até o armário da lavanderia. bend: começo, fim e a linha da parede.
  const bend = model.leds.quina ? n([...model.leds.quina]) : null, bent = floors.map(([a, b, c, d]) => !!bend && Math.abs(b - bend[2]) < .01 && bend[0] >= a && bend[1] < c);
  S.piso.forEach((p, i) => { const [a, b, c, d] = floors[i], cove = coves[i], b1 = cove ? b + DEEP : b, a1 = turns[i] ? a + DEEP : a, vinyl = !M[p[4]] || M[p[4]] === M.piso, f = vinyl ? boards(a, b, c, d) : box(c - a, .05, d - b, M[p[4]], (a + c) / 2, -.05, (b + d) / 2); f.castShadow = false; world.add(f); const b2 = bent[i] ? b + DEEP : b1, t = box(c - a1, .04, d - b2, M.teto, (a1 + c) / 2, H, (b2 + d) / 2); t.castShadow = false; lid.add(t);
    if (bent[i]) { const [q0, x2] = bend, q1 = x2 + DEEP, z = b + DEEP / 2; for (const o of [box(q0 - a, .04, DEEP, M.teto, (a + q0) / 2, H, z), box(c - q1, .04, DEEP, M.teto, (q1 + c) / 2, H, z), box(q1 - q0 + .04, .03, DEEP + .02, M.teto, (q0 + q1) / 2, H + UP, z + .01), bareWall(box(x2 - q0, UP, .02, M.teto, (q0 + x2) / 2, H, b - .01), null, b, own[i]), box(q1 - q0 + .02, UP - .04, .02, M.teto, (q0 + q1) / 2 + .01, H + .04, b2 + .01), box(.02, UP - .04, DEEP, M.teto, q0 - .01, H + .04, z), box(.02, UP - .04, DEEP, M.teto, q1 + .01, H + .04, z),
      // Quina fechada: a parede da mesa segue até o fim do vão, e a fita da cozinha não aparece por trás dela.
      bareWall(box(.02, UP, DEEP, M.teto, x2 - .01, H, z), x2, null, own[floors.findIndex((f, q) => turns[q] && Math.abs(f[0] - x2) < .01)])]) { o.castShadow = false; lid.add(o); } }
    if (cove) { const x = (a + c) / 2, z = b + DEEP / 2; for (const o of [box(c - a + .04, .03, DEEP + .06, M.teto, x, H + UP, z), box(c - a1, UP - .04, .02, M.teto, (a1 + c) / 2, H + .04, b1 + .01), box(c - a, UP, .02, M.teto, x, H, b - .01), box(.02, UP, DEEP + .04, M.teto, a - .01, H, z), box(.02, UP, DEEP + .04, M.teto, c + .01, H, z)]) { o.castShadow = false; lid.add(o); } }
    if (turns[i]) { const e = turns[i], z = (b1 + e) / 2, l = e - b1; for (const o of [e < d - .01 && box(DEEP, .04, d - e, M.teto, a + DEEP / 2, H, (e + d) / 2), box(DEEP + .06, .03, l + .04, M.teto, a + DEEP / 2, H + UP, z), box(.02, UP - .04, l, M.teto, a1 + .01, H + .04, z), bareWall(box(.02, UP, l, M.teto, a - .01, H, z), a, null, own[i]), !bend && box(DEEP + .04, UP - .04, .02, M.teto, a + DEEP / 2, H + .04, e + .01)].filter(Boolean)) { o.castShadow = false; lid.add(o); } } });

  /* móveis */
  const items = [], every = [], glass = []; let echo = false, whose = '';
  for (const i of S.moveis) { whose = i.amb;
    const [a, b, c, d] = n(i.b), turn = i.r || 0, side = turn % 180 !== 0, w = side ? d - b : c - a, k = side ? c - a : d - b, hung = ['cortina', 'persiana'].includes(i.t) && coves.some((v, q) => v && inside([floors[q]], (a + c) / 2, (b + d) / 2)), h = hung ? H + UP - .03 - (i.y || 0) : i.teto ? H - (i.y || 0) - .002 : i.h || .5, sign = turn === 0 || turn === 270 ? 1 : -1;
    const raw = catalog[i.t](w, k, hung ? H - (i.y || 0) : h, hung ? { vao: 1 } : i, v => sign * (at(String(v)) - w / 2)), tip = i.t === 'varal' && raw.children.find(o => o.userData.ponta); if (tip) raw.remove(tip); const g = fuse(raw);
    // Partes que se mexem ficam em grupos próprios: a tampa gira em cima da caixa, e a caixa desliza.
    if (raw.userData.sides) g.userData.sides = raw.userData.sides.map(p => { const slide = fuse(p.slide), lid = fuse(p.lid), fill = fuse(p.fill), [y, z, z0] = p.at; lid.position.set(0, y, z); fill.position.z = z0; fill.visible = false; slide.add(lid); g.add(slide, fill); return { slide, lid, fill, pull: 0, open: 0, to: { pull: 0, open: 0 } }; });
    // Portas, gavetas e tampas: cada uma abre no clique.
    // Pistão a gás: o corpo fica preso no armário e a haste na porta; os dois se apontam a cada passo da abertura.
    if (raw.userData.parts) g.userData.parts = raw.userData.parts.map(p => { const node = fuse(p.g), arms = (p.pistoes || []).map(([a, b]) => { const stick = (r, m) => { const o = fuse(new T.Group().add(tube(r, .17, m, 0, 0, 0, r, 14))); g.add(o); return o; }; return { a: new T.Vector3(...a).add(new T.Vector3(...p.at)), b: new T.Vector3(...b), body: stick(.0075, M.preto), rod: stick(.004, M.metal) }; }), q = { node, ...p, open: 0, to: 0, set() { const [x, y, z] = p.at; if (p.arc) { const o = this.open, k = Math.min(1, Math.max(0, (o - .2) / .6)); node.position.set(x + p.arc[0] * k, y + p.arc[1] * k + .09 * Math.min(1, o / .2, (1 - o) / .2), z + p.arc[2] * k); if (p.arc[3]) node.rotation.z = p.arc[3] * k; return; } if (p.tira) { const o = this.open, k = Math.min(1, Math.max(0, (o - .45) / .55)); node.position.set(x + p.tira[0] * k, y + p.tira[1] * Math.min(1, o / .45), z + p.tira[2] * k); return; } if (p.estica) node.scale.z = .01 + .99 * this.open; node.position.set(x + (p.corre || 0) * this.open, y + (p.lift || 0) * this.open, z + (p.slide || 0) * this.open); if (p.axis) node.rotation[p.axis] = p.turn * (p.tarde ? Math.max(0, (this.open - p.tarde) / (1 - p.tarde)) : this.open); node.updateMatrix(); for (const r of arms) { const end = r.b.clone().applyMatrix4(node.matrix), way = end.clone().sub(r.a).normalize(); r.body.position.copy(r.a); r.body.quaternion.setFromUnitVectors(UP_Y, way); r.rod.position.copy(end); r.rod.quaternion.setFromUnitVectors(UP_Y, way.negate()); } } }; node.userData.part = q; arms.forEach(r => { r.body.userData.part = r.rod.userData.part = q; }); q.set(); g.add(node); return q; });
    if (hung) { const o = fuse(catalog[i.t](w, k, UP - .03, { topo: 1 })); o.position.set((a + c) / 2, H, (b + d) / 2); lid.add(o); g.userData.top = o; }
    // O ripado sobe até o fundo do vão lateral.
    if (['ripado', 'sobreporta'].includes(i.t) && turn === 90 && (i.y || 0) + h > H - .01 && floors.some((f, q) => turns[q] && Math.abs(a - f[0]) < .01 && b >= f[1] && d <= turns[q] + .01)) { const o = fuse(catalog.ripado(w, k, UP, { borda: (i.borda || []).map(v => v > H ? v : 0) })); o.position.set((a + c) / 2, H, (b + d) / 2); o.rotation.y = Math.PI / 2; lid.add(o); g.userData.top = o; }
    g.position.set((a + c) / 2, i.y || 0, (b + d) / 2); g.rotation.y = turn * Math.PI / 180;
    every.push({ g, t: i.t, nome: i.nome, amb: i.amb }); g.userData.item = { nome: i.nome, amb: i.amb, t: i.t, junto: i.junto, pede: i.pede, partes: (raw.userData.parts || []).length, medidas: raw.userData.medidas, lados: i.lados, rack: i.t === 'rack', ripado: ['ripado', 'sobreporta'].includes(i.t), cortina: i.t === 'cortina', w, d: i.t === 'rack' ? RACK.d / 100 : k, h: i.t === 'rack' ? RACK.h / 100 : h, solto: i.t === 'tapete' || i.t === 'quadro' };
    // Visão geral: a parede da frente some com o que está pendurado nela, mas os móveis de chão continuam no lugar.
    const floorBound = i.nome && !hung && (i.t === 'geladeira' || (i.y || 0) + h <= 1.05);
    (i.w === undefined || (i.w >= 0 && floorBound) ? world : i.w < 0 ? lid : attach(walls[i.w])).add(g);
    if (tip) { const q = tip.position.clone(); g.updateWorldMatrix(true, false); tip.position.copy(g.localToWorld(q)); tip.rotation.y = g.rotation.y; attach(walls[i.w - 2]).add(tip); } // ponta do varal: fica na parede em frente e some com ela
    if (['painel', 'shaft'].includes(i.t) && !i.nome && !i.kit && Math.min(w, k) > .2) world.add(box(w - .01, .9, k - .01, M.parede, (a + c) / 2, 0, (b + d) / 2)); // shaft: na Visão geral sobra o pé dele, para não ficar um buraco no canto
    if (i.nome) items.push(g); if (i.led) g.userData.led = [w, h, k];
    // clipBias positivo deixa passar o próprio vidro quando a câmera está longe, e ele tapa o reflexo.
    if (i.t === 'recorte') mirror(i.corre ? g.userData.parts[0].node : g, new T.ShapeGeometry(cutout(w, h, i.furo)), 0, 0, k / 2 + .001, { fume: '#5e5c5a', bronze: '#806b59' }[i.tom]);
    for (const q of raw.userData.espelhos || []) mirror(g.userData.parts[q.part].node, q.geo, ...q.at);
    if (i.t === 'guardaroupa' && i.espelho) { const p = g.userData.parts[0], [pw, ph] = p.porta; mirror(p.node, new T.PlaneGeometry(pw - .06, ph - .04), 0, ph / 2, .011); } // a porta mais perto da entrada; na imagem final, quem reflete é a chapa da própria porta
    // Armário de espelho: fechado, um reflexo só para as três portas; com alguma aberta, cada porta reflete o que está na frente dela.
    if (i.t === 'espelheira') {
      const list = g.userData.parts, n = list.length, whole = mirror(g, new T.ShapeGeometry(list.map((_, q) => { const s = new T.Shape(), a = -w / 2 + w / n * q + .002, b = a + w / n - .004; s.moveTo(a, .002); s.lineTo(b, .002); s.lineTo(b, h - .002); s.lineTo(a, h - .002); s.closePath(); return s; })), 0, 0, k / 2 + .001); whole.raycast = () => {};
      const each = list.map(p => { const [side, pw, ph] = p.espelho, m = mirror(p.node, new T.PlaneGeometry(pw - .004, ph - .004), -side * pw / 2, ph / 2, .0098); m.visible = false; return m; });
      for (const p of list) { const set = p.set; p.set = function () { set.call(this); const shut = list.every(o => o.open < .005); whole.visible = shut; each.forEach(m => { m.visible = !shut; }); }; }
    }
  }
  // Reflexo da imagem rápida. As paredes escondidas para ver o cômodo por fora continuam existindo dentro do espelho. Um espelho não é desenhado dentro do outro.
  // clipBias positivo deixa passar o próprio vidro quando a câmera está longe, e ele tapa o reflexo.
  function mirror(to, geo, x, y, z, tone = '#b5b6b6') {
    const big = !view.ambientes, m = new T.Reflector(geo, { textureWidth: big ? 1600 : 1024, textureHeight: big ? 1000 : 640, multisample: 4, clipBias: -.0004, color: tone }), draw = m.onBeforeRender, sheet = m.getRenderTarget(); sheet.texture.generateMipmaps = true; sheet.texture.minFilter = T.LinearMipmapLinearFilter; sheet.texture.anisotropy = 4;
    m.onBeforeRender = () => {}; m.userData.reflect = function (...a) {
      if (echo) return; echo = true; /* casa inteira vista de fora: o espelho só desenha os móveis do cômodo dele, para acompanhar o giro sem atraso */ const aside = view.ambientes && mode !== 'dentro' ? every.filter(p => p.amb !== m.userData.amb && p.g.visible).map(p => p.g) : []; aside.forEach(o => { o.visible = false; }); const was = [...glass, ...hideable()].map(o => [o, o.visible]); glass.forEach(o => { o.visible = false; }); hideable().forEach(o => { o.visible = true; });
      try { draw.apply(m, a); } finally { was.forEach(([o, v]) => { o.visible = v; }); aside.forEach(o => { o.visible = true; }); echo = false; }
    };
    m.position.set(x, y, z); Object.assign(m.material, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 }); /* na disputa com a porta logo atrás, ganha o espelho */ m.userData.onlyFast = true; m.userData.amb = whose; to.add(m); glass.push(m); return m;
  }
  // Os espelhos são desenhados antes da imagem, e não no meio dela: no meio, a placa refaz o preparo de todos os materiais a cada espelho, e girar fica pesado.
  const corner = new T.Vector3(), whole = new T.Matrix4(), STEPS = [256, 512, 1024, 1536, 2048]; let settle = false;
  // O reflexo enquadra só o pedaço da tela que o espelho ocupa, com o dobro de pontos dela: contorno liso sem desenhar a tela toda. O tamanho muda em degraus, para não refazer a memória a cada movimento.
  function reflectIn(m, [x0, x1, y0, y1]) {
    const pad = .02, a = Math.max(-1, x0 - pad), b = Math.min(1, x1 + pad), c = Math.max(-1, y0 - pad), d = Math.min(1, y1 + pad), sx = 2 / (b - a), sy = 2 / (d - c), r = m.getRenderTarget(), up = v => STEPS.find(q => q >= v) || STEPS[STEPS.length - 1]; let w = up(size.width * (b - a)), h = up(size.height * (d - c)); while (w * h > 2.6e6) { if (w > h) w = STEPS[STEPS.indexOf(w) - 1]; else h = STEPS[STEPS.indexOf(h) - 1]; }
    if (r.width < w || r.height < h || r.width > w * 2 || r.height > h * 2) r.setSize(w, h);
    whole.copy(cam.projectionMatrix); const e = cam.projectionMatrix.elements; e[8] = sx * (e[8] + (a + b) / 2); e[0] *= sx; e[9] = sy * (e[9] + (c + d) / 2); e[5] *= sy;
    try { m.userData.reflect(renderer, scene, cam); } finally { cam.projectionMatrix.copy(whole); }
  }
  function reflectAll() {
    if (!glass.length) return; scene.updateMatrixWorld(); cam.updateMatrixWorld(); const cast = renderer.shadowMap.needsUpdate; renderer.shadowMap.needsUpdate = false; // a sombra se refaz só na imagem principal, com as paredes escondidas de verdade
    for (const m of glass) {
      let on = true; for (let o = m; o; o = o.parent) if (!o.visible) on = false; if (!on) continue;
      if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); const { min, max } = m.geometry.boundingBox, out = [0, 0, 0, 0], at = [1, -1, 1, -1]; let behind = 0; for (const x of [min.x, max.x]) for (const y of [min.y, max.y]) { corner.set(x, y, 0).applyMatrix4(m.matrixWorld).applyMatrix4(cam.matrixWorldInverse); if (corner.z > -.05) { behind++; continue; } corner.applyMatrix4(cam.projectionMatrix); at[0] = Math.min(at[0], corner.x); at[1] = Math.max(at[1], corner.x); at[2] = Math.min(at[2], corner.y); at[3] = Math.max(at[3], corner.y); out[0] += corner.x < -1; out[1] += corner.x > 1; out[2] += corner.y < -1; out[3] += corner.y > 1; }
      if (behind === 4 || (!behind && out.includes(4))) continue; reflectIn(m, behind ? [-1, 1, -1, 1] : at);
    }
    renderer.shadowMap.needsUpdate = cast;
  }
  // Paredes e o que está preso nelas: o que some na visão geral.
  function hideable() { return walls.flatMap(w => w.userData.kit ? [w, w.userData.kit] : [w]); }
  // Presos na parede: somem junto com ela quando ela fica na frente da câmera.
  function attach(w) { if (!w.userData.kit) { w.userData.kit = new T.Group(); world.add(w.userData.kit); } return w.userData.kit; }

  /* luzes do projeto */
  // Cada perfil de LED é uma luz comprida, do tamanho real; a luminária de embutir é uma placa quadrada; o pendente é um foco virado para baixo.
  const crowd = !!view.ambientes && !!pt, L = model.leds, lamps = [], strip = (x, y, w, d, up, tone) => { const p = new T.RectAreaLight(tone, 0, w, d); p.position.set(x, H + up, y); p.rotation.x = -Math.PI / 2; p.userData.power = 15 * .03 / Math.min(w, d); p.userData.flux = w * d * p.userData.power; if (!crowd) scene.add(p); lamps.push(p); };
  // Com o apartamento inteiro, a imagem rápida usa uma luz simples por cômodo, para abrir mais depressa; a imagem final continua com todas.
  const bulbs = crowd ? floors.map(f => { const p = new T.PointLight(NEUTRAL, 0, 5, 1.6); p.position.set((f[0] + f[2]) / 2, 2, (f[1] + f[3]) / 2); p.userData.floor = f; scene.add(p); return p; }) : [];
  const beam = (x, y, z, power, angle, tone = WARM) => { const p = new T.SpotLight(tone, 0, 0, angle, .8, 2); p.radius = .045; p.position.set(x, y, z); p.target.position.set(x, 0, z); p.userData.power = power; p.userData.flux = power * .5; scene.add(p, p.target); lamps.push(p); };
  // Cada luminária e cada ventilador pode ser marcado e ligado sozinho: as peças que brilham, as luzes dela e a área de clique, um pouco maior que a peça. As apagadas ficam guardadas no navegador.
  let dark = []; try { dark = JSON.parse(localStorage.getItem('va_luzes')) || []; } catch (e) { /* guardado ilegível: tudo aceso */ }
  const off = new Set(Array.isArray(dark) ? dark : []), units = new Map(), zone = new T.MeshBasicMaterial({ side: T.DoubleSide });
  const unit = (id, parts, light, [w, h, d], x, y, z) => {
    const u = units.get(id) || units.set(id, { id, glow: [], lights: [], zones: [], blades: parts.userData.blades, abre: parts.userData.abre, speed: 0 }).get(id), q = new T.Mesh(new T.BoxGeometry(w, h, d), zone); q.position.set(x, y, z); q.updateMatrixWorld(); q.userData.unit = u; u.zones.push(q); parts.userData.unit = u; if (light) u.lights.push(light);
    parts.traverse(o => { if (o.isMesh && (o.material === M.led || o.material === M.ledAmarelo)) u.glow.push([o, o.material]); });
  };
  const runs = [...L.perfil.map((p, k) => [p, .03, 1, 'perfil' + k]), ...L.cortina.map((p, k) => [p, .02, .55, 'cortina' + k])];
  // O LED do cortineiro fica escondido dentro do vão, encostado no gesso, e desce lavando a cortina.
  for (const [run, thick, dim, name] of runs) for (let i = 1; i < run.length; i++) {
    let [ax, ay, bx, by] = n([...run[i - 1], ...run[i]]); if (dim < 1) { const f = floors.find((f, k) => turns[k] && ax > f[0] && ax < f[0] + DEEP && ay > f[1] && ay < f[1] + DEEP); if (f) ax = f[0] + DEEP - .022; }
    const len = Math.hypot(bx - ax, by - ay), x = (ax + bx) / 2, q = dim < 1 ? floors.findIndex((f, k) => coves[k] && inside([f], x, (ay + by) / 2)) : -1, up = q < 0 ? 0 : .08, y = q < 0 ? (ay + by) / 2 : floors[q][1] + DEEP - .012, wide = Math.abs(bx - ax) > Math.abs(by - ay), glow = dim < 1 ? M.ledAmarelo : M.led, tone = dim < 1 ? AMBER : NEUTRAL;
    if (!inside(floors, x, y)) continue;
    const led = wide ? box(len + thick, .012, thick, glow, x, H + up - .011, y) : box(thick, .012, len + thick, glow, x, H + up - .011, y); lid.add(led);
    if (wide) strip(x, y, len, thick, up - .02, tone); else strip(x, y, thick, len, up - .02, tone); lamps[lamps.length - 1].userData.power *= q < 0 ? dim : 1.8;
    unit(name, led, lamps[lamps.length - 1], q < 0 ? wide ? [len + .06, .05, .1] : [.1, .05, len + .06] : [len, .14, DEEP], x, q < 0 ? H - .02 : H + .03, q < 0 ? y : floors[q][1] + DEEP / 2);
  }
  // Luz do vão lateral, encostada no gesso, lavando a parede.
  for (const [k, r] of (L.lateral || []).entries()) { const [x, y0, , end] = n([...r[0], ...r[1]]), y1 = bend ? Math.min(end, bend[3]) : end, y = (y0 + y1) / 2, len = y1 - y0; if (len < .05 || !turns.some((v, q) => v && inside([floors[q]], x, y))) continue; const led = box(.02, .012, len, M.ledAmarelo, x, H + .069, y); lid.add(led); strip(x, y, .02, len, .06, AMBER); lamps[lamps.length - 1].userData.power *= 1.8; unit('lateral' + k, led, lamps[lamps.length - 1], [DEEP, .14, len], x - DEEP / 2 + .012, H + .03, y); }
  // LED da prateleira do teto: virado para a parede, para o clarão aparecer em cima dela, na cozinha e na lateral da mesa.
  if (bend && bent.some(Boolean)) for (const [x0, z0, x1, z1] of [[bend[0], bend[2] + DEEP - .012, bend[1] - .022, bend[2] + DEEP - .012], [bend[1] + DEEP - .012, bend[3], bend[1] + DEEP - .012, bend[2] + DEEP - .012]]) {
    const wide = x1 > x0, x = (x0 + x1) / 2, z = (z0 + z1) / 2, len = wide ? x1 - x0 : z1 - z0, led = wide ? box(len, .012, .02, M.ledAmarelo, x, H + .069, z) : box(.02, .012, len, M.ledAmarelo, x, H + .069, z); lid.add(led);
    strip(x, z, len, .02, .06, AMBER); const p = lamps[lamps.length - 1]; p.lookAt(wide ? x : x - .1, H + .01, wide ? z - .1 : z); p.userData.power *= 1.7; unit('teto0', led, p, wide ? [len, .14, DEEP] : [DEEP, .14, len], wide ? x : x - DEEP / 2 + .012, H + .03, wide ? z - DEEP / 2 + .012 : z);
  }
  // LED embaixo dos armários da cozinha (sob), encostado na parede, clareando a bancada e o revestimento.
  for (const i of S.moveis.filter(i => i.sob)) {
    const [a, b0, c, d0] = n(i.b), b = i.trecho ? b0 + i.trecho[0] : b0, d = i.trecho ? b0 + i.trecho[1] : d0, flat = i.r === 180, len = (flat ? c - a : d - b) - .02, x = flat ? (a + c) / 2 : i.r === 270 ? c - .035 : a + .035, z = flat ? d - .035 : (b + d) / 2, led = new T.Group(); led.add(flat ? box(len, .006, .014, M.ledAmarelo, x, i.y - .006, z) : box(.014, .006, len, M.ledAmarelo, x, i.y - .006, z)); attach(walls[i.w]).add(led);
    if (flat) strip(x, z, len, .014, i.y - H - .008, AMBER); else strip(x, z, .014, len, i.y - H - .008, AMBER); const p = lamps[lamps.length - 1]; p.userData.power *= .7; p.userData.flux *= .7; unit(i.luzes || 'bancada0', led, p, flat ? [len, .04, .06] : [.06, .04, len], x, i.y - .015, z);
  }
  for (const [k, v] of model.ventos.entries()) { const [x, y, d] = n(v.fan); if (inside(floors, x, y)) { const f = v.parado ? foldFan(d, v.parado) : fan(d); f.position.set(x, H, y); lid.add(f); unit('ventilador' + k, f, null, [d * .92, .2, d * .92], x, H - .27, y); } }
  for (const [k, p] of L.pendente.entries()) { const [x, y] = n(p); if (inside(floors, x, y)) { const LOW = 1.52, o = lustre(H - LOW); o.position.set(x, H, y); lid.add(o); beam(x, LOW - .06, y, 1.35, 1.15, AMBER); unit('pendente' + k, o, lamps[lamps.length - 1], [.14, .66, .2], x, LOW + .31, y); } }
  for (const [k, p] of L.spot.entries()) { const [x, y] = n(p); if (inside(floors, x, y)) { const o = inset(), side = INSET - .024; o.position.set(x, H, y); lid.add(o); strip(x, y, side, side, -.008, NEUTRAL); const p = lamps[lamps.length - 1].userData; p.power = 1.1 / side ** 2; p.flux = 1.1; unit('spot' + k, o, lamps[lamps.length - 1], [INSET + .03, .05, INSET + .03], x, H - .02, y); } }
  // Nicho do shaft: um LED embaixo de cada prateleira, no fundo, clareando o vão de baixo.
  for (const i of S.moveis.filter(i => i.t === 'shaft')) for (const top of i.prat) {
    const [, b, c] = n(i.b), [wide, deep] = i.nicho, x = c - wide / 2, z = b + deep - .014, y = top - SHELF, led = new T.Group(); led.add(box(wide - .012, .006, .012, M.led, x, y - .006, z)); attach(walls[i.w]).add(led);
    strip(x, z, wide - .012, .012, y - H - .008, NEUTRAL); const p = lamps[lamps.length - 1]; unit('nicho0', led, p, [wide, .03, .04], x, y - .01, z);
  }
  // Arandelas da cama: o globo aceso e um facho para baixo, em cima do criado.
  for (const i of S.moveis.filter(i => i.t === 'arandela')) { const [q, b, e, d] = n(i.b), x = q + .075, y = (i.y || 0) + .145, z = (b + d) / 2, o = new T.Group(), globe = new T.Mesh(new T.SphereGeometry(.048, 40, 24), M.led); globe.position.set(x, y, z); o.add(globe); attach(walls[i.w]).add(o); beam(x, y - .05, z, .55, 1.25, AMBER); unit('arandela0', o, lamps[lamps.length - 1], [.12, .14, .12], x, y, z); }
  // Nichos na ponta do guarda-roupa: um LED no alto de cada vão, atrás da moldura.
  for (const i of S.moveis.filter(i => i.t === 'guardaroupa')) { const [q, b, , d] = n(i.b), base = .08, step = (H - .002 - .05 - base) / i.vaos, z = (b + d) / 2, len = d - b - .06; for (let k = 1; k <= i.vaos; k++) { const y = base + k * step - (k < i.vaos ? .0125 : 0), x = q + .03, o = new T.Group(); o.add(box(.012, .006, len, M.ledAmarelo, x, y - .006, z)); attach(walls[i.w]).add(o); strip(x, z, .012, len, y - H - .008, AMBER); const p = lamps[lamps.length - 1]; p.userData.power *= .6; p.userData.flux *= .6; unit('nichos0', o, p, [.05, .03, len], x, y - .01, z); } }
  // Quanto da luz do ambiente está acesa, de 0 a 1.
  let total = lamps.reduce((s, p) => s + p.userData.flux, 0); let share = 1;
  function wire() {
    for (const u of units.values()) { const out = off.has(u.id); u.glow.forEach(([o, m]) => { o.material = out ? M.ledApagado : m; }); u.lights.forEach(p => { p.userData.off = out; }); }
    share = total ? lamps.reduce((s, p) => s + (p.userData.off ? 0 : p.userData.flux), 0) / total : 1; litKeys();
  }
  // Espelho touch: faixa jateada de 2,5 cm acesa na frente, botão embaixo e, atrás do vidro, LED em toda a volta clareando a parede. Um toque no espelho acende ou apaga tudo.
  for (const [k, g] of items.filter(o => o.userData.led).entries()) {
    const [w, h, d] = g.userData.led, e = .03, f = .025, z = d / 2 + .002, back = .055, deep = d - .003, r = new T.Group(), turn = g.rotation.y, side = Math.abs(Math.sin(turn)) > .5, lights = [];
    for (const s of [-1, 1]) r.add(box(f, h - e * 2, .003, M.led, s * (w / 2 - e - f / 2), e, z), box(w - (e + f) * 2, f, .003, M.led, 0, s > 0 ? h - e - f : e, z), box(.004, h - back * 2, deep * .6, M.led, s * (w / 2 - back + .002), back, -.0015), box(w - back * 2, .004, deep * .6, M.led, 0, s > 0 ? h - back : back - .004, -.0015));
    const dot = new T.Mesh(new T.TorusGeometry(.007, .0012, 6, 32), M.led); dot.position.set(0, .085, z); r.add(dot, box(w - back * 2, h - back * 2, deep, M.branco, 0, back, -.0015));
    // x e z a partir do centro do espelho; face: para onde a luz aponta, em relação à frente dele.
    const shine = (x, z, face, wide, high, flux) => { const p = new T.RectAreaLight(NEUTRAL, 0, wide, high); p.position.set(g.position.x + Math.cos(turn) * x + Math.sin(turn) * z, g.position.y + h / 2, g.position.z - Math.sin(turn) * x + Math.cos(turn) * z); p.rotation.y = turn + face + Math.PI; Object.assign(p.userData, { flux, power: flux / (wide * high), day: 1 }); if (!crowd) scene.add(p); lamps.push(p); lights.push(p); total += flux; };
    // As de cima e de baixo: a mesma luz, deitada.
    const lay = s => { const long = w - back * 2, thin = deep * .6; shine(0, -.0015, 0, side ? thin : long, side ? long : thin, .16); const p = lights[lights.length - 1]; p.position.y += s * (h / 2 - back + .006); p.rotation.set(s * Math.PI / 2, 0, 0); };
    shine(0, d / 2 + .01, 0, w, h, .5); for (const s of [-1, 1]) shine(s * (w / 2 - back + .006), -.0015, s * Math.PI / 2, deep * .6, h - back * 2, .22); lay(1); lay(-1);
    const led = fuse(r); g.add(led); unit('espelho' + k, led, lights[0], side ? [d, h, w] : [w, h, d], g.position.x, g.position.y + h / 2, g.position.z); g.userData.touch = units.get('espelho' + k); g.userData.touch.lights.push(...lights.slice(1));
  }
  /* interruptores: placa na parede a 1,10 m do chão; cada tecla comanda as luzes ou o ventilador dela */
  const plates = [];
  function litKeys() { for (const p of plates) for (const k of p.keys) k.mesh.material = k.on() ? M.teclaOn : M.teclaOff; }
  for (const { i, x, y, q } of boards5) {
    const { g, keys } = plate(i.vento !== undefined), fanId = 'ventilador' + i.vento, some = ids => ids.some(id => units.has(id) && !off.has(id)), lamp = (nome, ids) => ({ nome, liga: true, on: () => some(ids), press() { const to = some(ids); for (const id of ids) if (units.has(id)) if (to) off.add(id); else off.delete(id); keep(); } });
    const speed = (nome, v) => ({ nome, on: () => spin.has(fanId) && (rate.get(fanId) || 3) === v, press() { if (this.on()) spin.delete(fanId); else { spin.add(fanId); rate.set(fanId, v); } fanGo(); } });
    const does = i.vento !== undefined ? [speed('Rápido', 3), speed('Médio', 2), speed('Devagar', 1), { nome: 'Inverter giro', on: () => back.has(fanId), press() { if (back.has(fanId)) back.delete(fanId); else back.add(fanId); fanGo(); } }, lamp('luz do ventilador', [fanId])] : i.teclas.map(([nome, ids]) => lamp(nome, ids));
    g.position.set(x, KEY, y); g.rotation.y = i.r * Math.PI / 180; attach(walls[q]).add(g);
    const p = { nome: i.nome, g, zones: [g], keys: does.map((d, k) => Object.assign(d, { mesh: keys[k] })) }; g.userData.board = p; plates.push(p);
  }
  function keep() { localStorage.setItem('va_luzes', JSON.stringify([...off])); wire(); gp.sig = gp.shape = ''; need(); }
  function fanGo() { spun = performance.now(); litKeys(); gp.sig = gp.shape = ''; need(); }
  wire();

  // De cima: a câmera só enxerga abaixo dessa altura, como numa planta decorada.
  const CAP = .3, CUT = 1.59, tall = new T.Box3(), lofty = () => mode === 'cima' ? every.filter(p => p.g.visible && p.g.position.y >= CUT - .05).map(p => p.g) : [], lids = new Map(), mean = m => { if (!m.map || !m.map.image) return m.color; const c = document.createElement('canvas'); c.width = c.height = 1; const g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(m.map.image, 0, 0, 1, 1); const [r, v, b] = g.getImageData(0, 0, 1, 1).data; return new T.Color().setRGB(r / 255, v / 255, b / 255, 'srgb').multiply(m.color); };
  // Móvel alto visto de cima aparece fechado: ele encolhe até caber inteiro embaixo do corte, com o tampo de verdade.
  const SHUT = ['geladeira', 'despensa', 'vassouras', 'cristaleira', 'guardaroupa', 'aereo', 'espelheira'], shutTops = (now = mode) => { for (const p of every) { if (!SHUT.includes(p.t)) continue; const y = p.g.position.y, h = p.g.userData.item.h, k = now === 'cima' && y < CUT - .05 && y + h > CUT - .006 ? (CUT - .006 - y) / h : 1; if (Math.abs(p.g.scale.y - k) > 1e-6) { p.g.scale.y = k; p.g.updateMatrixWorld(true); refresh = true; } } };
  // O miolo das peças cortadas, na imagem rápida: o avesso delas, liso, na cor de cada uma.
  function capAll() {
    const list = []; scene.traverseVisible(o => { if (o.isMesh && !o.userData.onlyFast && !o.isReflector && !o.material.transparent && o.layers.isEnabled(0)) { if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); if (tall.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld).max.y > CUT) list.push([o, o.material]); } });
    const set = new Set(list.map(p => p[0])), out = []; scene.traverseVisible(o => { if ((o.isMesh || o.isSprite || o.isLine) && o.layers.isEnabled(0) && !set.has(o)) out.push(o); }); out.forEach(o => { o.layers.disable(0); });
    for (const [o, m] of list) { const key = m.userData.topo ? 'parede' + night : m.uuid + m.color.getHexString() + (m.map ? m.map.uuid : '') + night; if (!lids.has(key)) lids.set(key, new T.MeshBasicMaterial({ color: (m.userData.topo ? new T.Color(.84, .83, .81) : mean(m).clone()).multiplyScalar(night ? CAP : .95), side: T.BackSide })); o.material = lids.get(key); }
    const back = scene.background; scene.background = null; /* senão o fundo apaga o que já foi desenhado */ renderer.autoClear = false; renderer.render(scene, cam); renderer.autoClear = true; scene.background = back; for (const [o, m] of list) o.material = m; out.forEach(o => { o.layers.enable(0); });
  }
  // Maquete: base branca por baixo da casa e um chão liso, que só aparece onde recebe sombra. flood é o chão da luz calculada; hush, o da imagem rápida.
  const plinth = new T.Group(), flood = new T.Mesh(new T.PlaneGeometry(160, 160), new T.MeshStandardMaterial({ roughness: 1 })), hush = new T.Mesh(flood.geometry, new T.MeshStandardMaterial({ transparent: true, opacity: .16 })); scene.add(plinth);
  for (const [a, b, x, y] of floors) plinth.add(box(x - a + THICK * 2, .07, y - b + THICK * 2, M.branco, (a + x) / 2, -.08, (b + y) / 2, .004));
  for (const m of [flood, hush]) { m.rotation.x = -Math.PI / 2; m.position.y = -.08; m.raycast = () => {}; plinth.add(m); } flood.layers.set(2); hush.receiveShadow = true;
  hush.material.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `float lit = 1.; /* só a sombra do sol: o foco do teto, usado à noite, marcava o chão mesmo apagado */\n#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0\nif (receiveShadow) lit = getShadow(directionalShadowMap[0], directionalLightShadows[0].shadowMapSize, directionalLightShadows[0].shadowIntensity, directionalLightShadows[0].shadowBias, directionalLightShadows[0].shadowRadius, vDirectionalShadowCoord[0]);\n#endif\ngl_FragColor = vec4(vec3(0.), opacity * (1. - lit));`); }; hush.userData.onlyFast = true;
  const all = new T.Box3(new T.Vector3(Math.min(...floors.map(f => f[0])), 0, Math.min(...floors.map(f => f[1]))), new T.Vector3(Math.max(...floors.map(f => f[2])), H, Math.max(...floors.map(f => f[3])))), mid = all.getCenter(new T.Vector3());
  const sky = new T.HemisphereLight('#ffffff', '#e6dccd', 1), sun = new T.DirectionalLight('#fff1dc', 1);
  const sunAt = new T.Vector3(mid.x - 1.7, 6.6, mid.z - 4.4); sun.position.copy(sunAt); sun.target.position.set(mid.x, 0, mid.z); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0004; sun.shadow.normalBias = .02; sun.shadow.radius = 5;
  const wide = Math.max(4.5, Math.hypot(all.max.x - all.min.x, all.max.z - all.min.z) / 2 + .6); Object.assign(sun.shadow.camera, { left: -wide, right: wide, top: wide, bottom: -wide, near: 1, far: 16 }); scene.add(sky, sun, sun.target);
  // Só com o processador: uma luz do céu e uma dos LEDs que mudam de lugar a cada quadro; a média vira sombra suave.
  const dome = sun.clone(); dome.color.set('#ffffff'); dome.intensity = 0; dome.shadow.mapSize.set(1024, 1024); dome.target.position.copy(sun.target.position);
  const roam = new T.PointLight(WARM, 0, 5, 1.7); roam.castShadow = true; roam.shadow.mapSize.set(512, 512); roam.shadow.bias = -.002; roam.shadow.normalBias = .02; roam.shadow.radius = 3; roam.shadow.camera.near = .05;
  // Sombra da noite enquanto a câmera anda: um foco largo no meio do teto.
  const veil = new T.SpotLight(NEUTRAL, 0, 0, 1.32, 1, 1.2); veil.position.set(mid.x, H - .06, mid.z); veil.target.position.set(mid.x, 0, mid.z); veil.castShadow = true; veil.shadow.mapSize.set(2048, 2048); veil.shadow.bias = -.0008; veil.shadow.normalBias = .02; veil.shadow.radius = 7; veil.shadow.camera.near = .1;
  if (!crowd) scene.add(veil, veil.target); if (!pt) scene.add(dome, dome.target, roam);

  // Cômodo sem janela (Banheiro): por dentro, a luz do teto fica acesa também de dia, e mais forte, porque o olho se acostuma com ela. Vale sozinho e com o apartamento inteiro.
  const blind = floors.filter((f, i) => !D.ambientes[own[i]].paredes.some(w => (w.vaos || []).some(v => v[0] === 'j'))); for (const p of lamps) p.userData.shut = inside(blind, p.position.x, p.position.z);
  // Cozinha e lavanderia: ficam no ambiente da Sala, mas longe da janela. Por dentro, as luzes delas também ficam acesas de dia.
  const far = floors.filter((f, i) => !blind.includes(f) && !S.paredes.some(w => (w.vaos || []).some(v => v[0] === 'j') && inside([f], (w.de[0] + w.de[2]) / 2, (w.de[1] + w.de[3]) / 2))); for (const u of units.values()) if (u.lights.some(p => inside(far, p.position.x, p.position.z))) u.lights.forEach(p => { p.userData.deep = !p.userData.shut; });
  // À noite, com pouca luz acesa, a foto abre mais a lente, como uma câmera de verdade.
  const lens = () => night && mode === 'dentro' ? Math.min(2.4, Math.max(share, .02) ** -.42) : 1;
  const inner = p => (p.userData.shut || p.userData.deep) && mode === 'dentro', glowAt = p => inner(p) ? 1 : light.lamp, rayAt = p => p.userData.power * lens() * (p.userData.shut ? night ? 6.2 : 4.2 : p.userData.deep && !night ? 2.5 : 2.9);

  /* câmera */
  const cam = new T.PerspectiveCamera(32, 1, .05, 60), orbit = new T.OrbitControls(cam, renderer.domElement); orbit.enableDamping = true; orbit.dampingFactor = .09;
  let mode = 'geral', night = false, dead = false, queued = false, picked = null, shown = '', refresh = true;
  const keys = new Set(), pace3 = new T.Vector3();
  // Andando: imagem rápida. Parou: a placa de vídeo calcula a luz raio por raio e a imagem fina entra aos poucos.
  const STILL = 72;
  const flatCam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), sheet = (frag, more) => new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ uniforms: { t: { value: null }, t2: { value: null }, k: { value: 1 } }, vertexShader: 'varying vec2 u; void main() { u = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: 'varying vec2 u; uniform sampler2D t, t2; uniform float k; void main() { ' + frag + ' }', depthTest: false, depthWrite: false, ...more }));
  const add = sheet('gl_FragColor = vec4(texture2D(t, u).rgb, k);', { transparent: true, toneMapped: false }), show = sheet('gl_FragColor = vec4(mix(texture2D(t, u).rgb, texture2D(t2, u).rgb, k), 1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\nvec3 c = gl_FragColor.rgb; c = mix(c, c * c * (3. - 2. * c), g); vec2 q = u - .5; gl_FragColor.rgb = c * (1. - g * .8 * smoothstep(.16, .62, dot(q, q) * 1.2));\n');
  // Revelação de fotografia: um pouco mais de contraste e as pontas da imagem um tico mais escuras, só Por dentro.
  show.material.uniforms.g = { value: 0 }; show.material.fragmentShader = 'uniform float g;\n' + show.material.fragmentShader;
  // Sombra dos cantos e encontros na imagem rápida, tirada da profundidade.
  const depth = quick.depthTexture, inv = new T.Matrix4(), pass = (frag, u) => new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ uniforms: u, vertexShader: 'varying vec2 u; void main() { u = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: 'varying vec2 u; uniform sampler2D d;\n' + frag, depthTest: false, depthWrite: false, toneMapped: false }));
  const nook = gp.nook || (gp.nook = pass(`uniform mat4 inv, proj;
    vec3 at(vec2 p) { vec4 v = inv * vec4(vec3(p, texture2D(d, p).r) * 2. - 1., 1.); return v.xyz / v.w; }
    void main() {
      if (texture2D(d, u).r > .99999) { gl_FragColor = vec4(1.); return; }
      vec3 p = at(u), n = normalize(cross(dFdx(p), dFdy(p))); float o = 0., spin = 6.2832 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
      for (int i = 0; i < 16; i++) { float k = (float(i) + .5) / 16., a = spin + float(i) * 2.39996; vec2 s = vec2(cos(a), sin(a)) * .38 * k * vec2(proj[0][0], proj[1][1]) / -p.z * .5; vec3 v = at(u + s) - p; float l = length(v); o += max(0., dot(n, v) / (l + .001) - .12) * (1. - smoothstep(.1, .45, l)); }
      gl_FragColor = vec4(vec3(clamp(1. - o / 16. * 1.7, 0., 1.)), 1.);
    }`, { d: { value: null }, inv: { value: null }, proj: { value: null } }));
  const mixer = gp.mixer || (gp.mixer = pass(`uniform sampler2D c, a; uniform vec2 px;
    void main() { float o = 0., w = 0., z = texture2D(d, u).r; for (int x = -2; x < 2; x++) for (int y = -2; y < 2; y++) { vec2 q = u + (vec2(x, y) + .5) * px; float k = exp(-abs(texture2D(d, q).r - z) * 4000. ) + .001; o += texture2D(a, q).r * k; w += k; } gl_FragColor = vec4(texture2D(c, u).rgb * mix(vec3(1.), vec3(o / w), .85), 1.); }`, { d: { value: null }, c: { value: null }, a: { value: null }, px: { value: new T.Vector2() } }));
  function shadeNooks() {
    const n = nook.material.uniforms, m = mixer.material.uniforms; n.d.value = m.d.value = depth; n.inv.value = inv.copy(cam.projectionMatrixInverse); n.proj.value = cam.projectionMatrix; m.c.value = quick.texture; m.a.value = gp.dim.texture; m.px.value.set(1 / quick.width, 1 / quick.height);
    renderer.setRenderTarget(gp.dim); renderer.render(nook, flatCam); renderer.setRenderTarget(soft); renderer.render(mixer, flatCam);
  }
  let still = 0, last = 0, slow = 0, rest = 0, fade = 0, traced = false, under = null, over = null;
  // Aparelho lento: andando, a imagem rápida usa menos pontos, para não travar. A imagem parada continua inteira.
  const grain = () => { const more = mode === 'dentro' ? 1 : Math.max(1, Math.min(1.5, Math.sqrt(3e6 / (size.width * size.height)))), w = Math.round(size.width * gp.share * more), h = Math.round(size.height * gp.share * more); quick.setSize(w, h); soft.setSize(w, h); gp.dim.setSize(w, h); };
  function pace(moving, gap) {
    if (!moving || gap > 400) return; slow = slow * .85 + gap * .15;
    if (slow > 30 && gp.share > .55) { gp.share -= .15; slow = 18; grain(); }
  }
  const halton = (i, b) => { let f = 1, r = 0; for (; i > 0; i = Math.floor(i / b)) { f /= b; r += f * (i % b); } return r; };
  const ask = () => { if (!queued && !dead) { queued = true; requestAnimationFrame(tick); } };
  const need = () => { still = 0; ask(); };
  let latest = null, drew = false;
  const present = (tex, over = null, k = 0) => { latest = [tex, over, k]; drew = true; const q = show.material.uniforms; q.t.value = tex; q.t2.value = over || tex; q.k.value = k; renderer.setRenderTarget(null); renderer.render(show, flatCam); overlay(); placePins(); };
  /* ventilador girando e contorno da luz marcada: desenhados por cima da imagem pronta, sem refazer a luz do cômodo */
  const fans = [...units.values()].filter(u => u.blades), top = gp.top || (gp.top = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, samples: 4 })), stamp = sheet('vec4 c = texture2D(t, u); gl_FragColor = vec4(c.rgb / max(c.a, .001), c.a);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n', { transparent: true });
  const spinning = new Map(), behind = { seen: { value: depth }, screen: { value: new T.Vector2() } }; let chosen = null, rims = [], spun = 0;
  // A pá some quando há algo na frente dela.
  const airy = mat => { if (!spinning.has(mat)) { const c = mat.clone(); c.onBeforeCompile = hideBehind; spinning.set(mat, c); } return spinning.get(mat); }, hideBehind = s => { Object.assign(s.uniforms, behind); s.fragmentShader = 'uniform sampler2D seen; uniform vec2 screen;\n' + s.fragmentShader.replace('void main() {', 'void main() { if (gl_FragCoord.z > texture2D(seen, gl_FragCoord.xy / screen).r + .00006) discard;'); };
  scene.traverse(o => { if (o.isLight) o.layers.enable(1); });
  const loose = (u, on) => { u.blades.traverse(o => { if (o.isMesh) { o.layers.set(on ? 1 : 0); const own = o.userData.own || (o.userData.own = o.material); o.material = on ? airy(own) : own; } }); gp.sig = gp.shape = ''; refresh = true; still = 0; };
  function overlay() {
    if (!rule.length && !(chosen && chosen.keys) && (!lid.visible || (!chosen && !fans.some(u => u.speed)))) return;
    const back = scene.background, tone = renderer.getClearColor(new T.Color()), alpha = renderer.getClearAlpha(); scene.background = null; renderer.setClearColor(0, 0); behind.screen.value.set(top.width, top.height); cam.layers.set(1);
    renderer.setRenderTarget(top); renderer.render(scene, cam); cam.layers.set(0); scene.background = back; renderer.setClearColor(tone, alpha);
    stamp.material.uniforms.t.value = top.texture; renderer.setRenderTarget(null); renderer.autoClear = false; renderer.render(stamp, flatCam); renderer.autoClear = true;
  }
  function tick() {
    const now = performance.now(), dt = Math.min(now - spun, 60) / 1000; spun = now; drew = false; let turning = false;
    // Ganha e perde velocidade aos poucos; parado, volta a fazer parte da cena.
    if (ready && !dead) for (const u of fans) { const way = back.has(u.id) ? -1 : 1, was = u.speed; if (!was) u.way = way; /* para inverter, primeiro para */ const to = spin.has(u.id) && u.way === way ? [.35, .65, 1][(rate.get(u.id) || 3) - 1] : 0; u.speed = to > was ? Math.min(to, was + dt * .7) : Math.max(to, was - dt * .45); if (u.abre && was !== u.speed) { const k = Math.min(1, u.speed / .3); u.abre(k * k * (3 - 2 * k)); } /* retrátil: as pás abrem quando ele embala e se guardam antes de parar */ if (!was !== !u.speed) loose(u, !!u.speed); if (u.speed) { u.blades.rotation.y -= u.way * u.speed * dt * 9.5; turning = true; } else if (spin.has(u.id)) turning = true; }
    frame(); if (turning && lid.visible && !dead) { if (!drew && latest) present(...latest); ask(); }
    if (shoot && !dead && latest) { if (settled(now)) { const done = shoot; shoot = null; present(...latest); renderer.domElement.toBlob(b => done(b && URL.createObjectURL(b)), 'image/jpeg', .93); } else ask(); }
  }
  // Foto da imagem pronta (para comparar versões): espera a luz terminar; em aparelho lento, fica com a melhor até ali.
  let shoot = null, began = 0; const settled = now => { if (!still || now - began < 400) return false; if (!pt) return still >= STILL; if (now - began > 12000) return true; if (!traced || !over || fade < 1) return false; return pt.samples >= pt.goal && !pt.polishing || (now - began > 5000 && pt.fine && pt.step > 1); };
  const photo = () => new Promise(r => { shoot = r; began = performance.now(); ask(); });
  /* pontos presos no cômodo (itens a conferir, número da régua) e a régua */
  const board = document.createElement('div'); board.className = 'pins'; host.append(board); let pinned = [], rule = [], ruling = null, ends = []; const where3 = new T.Vector3();
  const placePins = () => { for (const p of pinned) { where3.copy(p.at).project(cam); const out = where3.z > 1 || Math.abs(where3.x) > 1.02 || Math.abs(where3.y) > 1.02; p.el.hidden = out; if (!out) p.el.style.transform = `translate(${((where3.x + 1) / 2 * host.clientWidth).toFixed(1)}px,${((1 - where3.y) / 2 * host.clientHeight).toFixed(1)}px)`; } };
  const pin = (el, at) => { board.append(el); const p = { el, at }; pinned.push(p); return p; }, unpin = p => { p.el.remove(); pinned = pinned.filter(q => q !== p); };
  function setPins(list, onClick) {
    pinned.filter(p => p.check).forEach(unpin);
    for (const c of list) { const b = document.createElement('button'), [x, y, h] = c.p.map(num); b.type = 'button'; b.className = 'pin'; b.textContent = c.n; b.title = c.nome; b.setAttribute('aria-label', c.nome); b.onclick = () => onClick(c.id); pin(b, new T.Vector3(x, h, y)).check = true; }
    placePins();
  }
  const redraw = () => { if (latest && !dead) present(...latest); };
  const inkMat = new T.MeshBasicMaterial({ color: '#2f6bff', depthTest: false, toneMapped: false });
  const ink = m => { m.material = inkMat; m.castShadow = false; m.userData.onlyFast = true; m.raycast = () => {}; m.layers.set(1); scene.add(m); rule.push(m); return m; };
  function wipe() { rule.forEach(m => { scene.remove(m); m.geometry.dispose(); }); rule = []; ends = []; pinned.filter(p => p.rule).forEach(unpin); }
  // on: função que recebe os passos (0 e 1: pontos marcados; 2: a medida). Sem ela, a régua desliga.
  function setRuler(on) { wipe(); ruling = on || null; if (on) { pick(null); on({ passo: 0 }); } renderer.domElement.style.cursor = on ? 'crosshair' : ''; redraw(); }
  // O ponto gruda na quina ou na borda da peça quando o clique passa perto dela.
  function snap(hit, e) {
    const r = renderer.domElement.getBoundingClientRect(), px = v => { const q = v.clone().project(cam); return [(q.x + 1) / 2 * r.width + r.left, (1 - q.y) / 2 * r.height + r.top]; }, far = v => { const [x, y] = px(v); return Math.hypot(x - e.clientX, y - e.clientY); };
    if (!hit.face) return hit.point.clone(); const pos = hit.object.geometry.attributes.position, V = [hit.face.a, hit.face.b, hit.face.c].map(i => new T.Vector3().fromBufferAttribute(pos, i).applyMatrix4(hit.object.matrixWorld)), near = V.map(v => [far(v), v]).sort((a, b) => a[0] - b[0])[0]; if (near[0] < 12) return near[1];
    const sides = [[0, 1], [1, 2], [2, 0]].map(([a, b]) => ({ a: V[a], b: V[b], l: V[a].distanceTo(V[b]) })).sort((a, b) => a.l - b.l), square = Math.abs(sides[0].l ** 2 + sides[1].l ** 2 - sides[2].l ** 2) < .002 * sides[2].l ** 2;
    let best = null; for (const s of square ? sides.slice(0, 2) : sides) { const d = s.b.clone().sub(s.a), t = T.MathUtils.clamp(hit.point.clone().sub(s.a).dot(d) / (s.l * s.l || 1), 0, 1), v = s.a.clone().addScaledVector(d, t), f = far(v); if (f < 9 && (!best || f < best[0])) best = [f, v]; }
    return best ? best[1] : hit.point.clone();
  }
  function measure(hit, e) {
    if (ends.length === 2) wipe(); const v = snap(hit, e); ends.push(v); const dot = ink(new T.Mesh(new T.SphereGeometry(.014, 16, 12), inkMat)); dot.position.copy(v);
    if (ends.length === 1) ruling({ passo: 1 });
    else {
      // Quase reta (na largura, no fundo ou na altura): vale a medida reta, como a da trena.
      const [a, b] = ends, d = b.clone().sub(a), axis = ['x', 'y', 'z'].sort((p, q) => Math.abs(d[q]) - Math.abs(d[p]))[0], off = Math.sqrt(Math.max(0, d.lengthSq() - d[axis] ** 2)), straight = off < Math.abs(d[axis]) * .05; if (straight) { const end = a.clone(); end[axis] = b[axis]; b.copy(end); dot.position.copy(b); d.copy(b).sub(a); }
      const l = d.length(), line = ink(new T.Mesh(new T.CylinderGeometry(.0045, .0045, Math.max(l, .001), 10), inkMat)); line.position.copy(a).add(b).multiplyScalar(.5); line.lookAt(b); line.rotateX(Math.PI / 2);
      const el = document.createElement('b'), q = { passo: 2, total: l, altura: Math.abs(d.y), chao: Math.hypot(d.x, d.z), reta: straight }; el.className = 'span'; el.textContent = l.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' m'; pin(el, line.position.clone()).rule = true; ruling(q);
    }
    scene.updateMatrixWorld(true); redraw();
  }
  const light = { sky: 1, sun: 1, lamp: 0, day: 0 }, panes = []; world.traverse(o => { if (o.userData.day) panes.push(o); });
  // A luz da janela não some com a parede, só se apaga: mudar a quantidade de luzes obriga a placa a refazer os materiais e trava a tela por segundos.
  for (const p of panes) { p.userData.home = p.parent; scene.attach(p); }
  function quickLight() {
    sky.intensity = light.sky * (night ? .12 + .88 * Math.min(1, share * lens()) : 1); sky.color.set(night ? '#fff6ec' : '#ffffff'); sky.groundColor.set(night ? '#d6c8b6' : '#e6dccd'); dome.intensity = roam.intensity = 0; veil.intensity = night ? 3.2 * Math.min(1, share * lens()) : 0; sun.position.copy(sunAt);
    for (const p of lamps) p.intensity = p.userData.off ? 0 : p.userData.power * (p.userData.day ? Math.max(glowAt(p), .7) : glowAt(p)); for (const p of panes) p.intensity = p.userData.home.visible ? light.day : 0;
    for (const b of bulbs) b.intensity = (blind.includes(b.userData.floor) && mode === 'dentro' ? 1 : light.lamp) * .75 * lamps.reduce((s, p) => s + (!p.userData.off && inside([b.userData.floor], p.position.x, p.position.z) ? p.userData.flux : 0), 0);
  }
  function fineLight(i) {
    const a = halton(i + 1, 2), b = halton(i + 1, 3), t = b * Math.PI * 2;
    if (night) { const lit = lamps.filter(p => !p.userData.off), l = lit[i % lit.length]; veil.intensity = 1.2 * share; roam.intensity = 0; if (l) { const w = l.width || 0, d = l.height || 0; roam.position.set(l.position.x + (a - .5) * w, Math.min(l.position.y, H - .1), l.position.z + (b - .5) * d); roam.intensity = l.userData.flux * lit.length * .5; } for (const p of lamps) p.intensity *= .6; return; }
    const y = .12 + a * .88, r = Math.sqrt(1 - y * y); dome.position.set(mid.x + Math.cos(t) * r * 8, y * 8, mid.z + Math.sin(t) * r * 8); dome.intensity = light.sky * 1.3; sky.color.setScalar(.3);
    const c = Math.sqrt(a) * .42; sun.position.set(sunAt.x + Math.cos(t) * c, sunAt.y, sunAt.z + Math.sin(t) * c);
  }
  /* luz calculada por raios */
  function trace() {
    // A cena só é preparada de novo quando muda o que aparece.
    const shape = [id, mode, flood.visible, shown, pose, parted, ajar].join(), sig = shape + night;
    if (gp.sig !== sig) {
      const lights = [], x = new T.Vector3(), y = new T.Vector3(), o = new T.Vector3(), tint = (p, k) => [p.color.r * k, p.color.g * k, p.color.b * k, 0];
      const area = (p, k) => { p.updateWorldMatrix(true, false); p.matrixWorld.extractBasis(x, y, o); x.normalize().multiplyScalar(p.width); y.normalize().multiplyScalar(p.height); o.setFromMatrixPosition(p.matrixWorld); lights.push([[o.x, o.y, o.z, 0], tint(p, k), [x.x, x.y, x.z, 0], [y.x, y.y, y.z, 0]]); };
      const all = night || (mode === 'dentro' && !panes.length); for (const p of lamps) p.userData.off || !(all || p.userData.day || inner(p)) ? 0 : p.isRectAreaLight ? area(p, rayAt(p)) : lights.push([[...p.position.toArray(), 1], tint(p, rayAt(p)), [p.radius, Math.cos(p.angle), Math.cos(p.angle * .2), 0], [0, 0, 0, 0]]);
      if (!all) { o.copy(sunAt).sub(sun.target.position).normalize(); lights.push([[o.x, o.y, o.z, 2], tint(sun, light.raySun), [mode === 'dentro' ? .03 : .15, 0, 0, 0], [0, 0, 0, 0]]); if (mode === 'dentro') for (const p of panes) area(p, light.rayDay); }
      // Tudo apagado à noite: fica só uma claridade bem fraca, para ainda dar para ver o cômodo.
      if (!lights.length) lights.push([[mid.x, H - .05, mid.z, 0], [1.1, 1.3, 1.75, 0], [1.2, 0, 0, 0], [0, 0, -1.2, 0]]);
      const paper = gp.paper || (gp.paper = new T.DataTexture(new Float32Array(4), 1, 1, T.RGBAFormat, T.FloatType)); if (mode !== 'dentro') { scene.background.toArray(paper.image.data); paper.image.data[3] = 1; paper.needsUpdate = true; }
      // O chão claro, sem nada na frente, fica exatamente da cor do fundo: não se vê onde ele termina.
      const air = new T.Color(night ? mode === 'dentro' ? '#a9a6a6' : '#74767d' : mode === 'dentro' ? '#ffffff' : '#f5f8ff'), ground = new T.Color(night ? '#2b2620' : mode === 'dentro' ? '#cfc6ba' : '#dcdcdc');
      if (mode !== 'dentro') { const up = o.copy(sunAt).sub(sun.target.position).normalize().y, bg = scene.background, k = ch => Math.min(.97, bg[ch] / ((ground[ch] / 6 + air[ch] * 5 / 6) * light.rayAir + (night ? 0 : sun.color[ch] * light.raySun * up / Math.PI))); flood.material.color.setRGB(k('r'), k('g'), k('b')); }
      const hide = [mark, ...lofty(), ...glass, ...fans.filter(u => u.speed).map(u => u.blades)].map(m => [m, m.visible]); hide.forEach(([m]) => { m.visible = false; });
      const began = performance.now(); pt.setScene(scene, lights, { sky: mode === 'dentro' ? scene.background : paper, skyPower: 1, air, ground, airPower: light.rayAir, open: night ? .5 : mode === 'dentro' ? 0 : view.ambientes ? .62 : .4, cap: night ? CAP : .95 }, gp.shape === shape, glass.length ? hideable().filter(o => !o.visible) : []); gp.shape = shape; hide.forEach(([m, v]) => { m.visible = v; }); gp.sig = sig; renderer.domElement.dataset.preparo = `${Math.round(performance.now() - began)} ms, ${pt.triangles} triângulos`;
    }
    if (mode === 'cima') pt.setCamera(cam, cam.near, CUT); else pt.setCamera(cam, mode === 'dentro' && every.some(p => p.g.visible && buried.setFromObject(p.g).expandByScalar(.06).containsPoint(cam.position)) ? cam.near : 0); traced = true;
  }
  // Prepara os materiais em segundo plano antes da primeira imagem; dia, noite e as três câmeras usam os mesmos.
  let ready = false; const open = () => { quickLight(); for (const w of walls) w.visible = true; const was = lid.visible; lid.visible = true; renderer.setRenderTarget(quick); const p = renderer.compileAsync(scene, cam); renderer.setRenderTarget(null); lid.visible = was; return p.then(() => { ready = true; need(); }); };
  /* andar com W A S D */
  const edge = .2, buried = new T.Box3(), free = (x, z, m = edge) => [[m, m], [m, -m], [-m, m], [-m, -m]].every(([a, b]) => inside(floors, x + a, z + b) || leaves.some(p => p.to && inside([p.rect], x + a, z + b))), ahead = new T.Vector3(), aside = new T.Vector3();
  function shift(dx, dz) {
    if (mode === 'dentro') { 
      // Encostado na parede, a folga exigida é a que já existe: dá para sair dali, mas nunca atravessar.
      const p = cam.position, m = [edge, .15, .1, .05, 0].find(k => free(p.x, p.z, k)); if (m !== undefined) { if (!free(p.x + dx, p.z, m)) dx = 0; if (!free(p.x + dx, p.z + dz, m)) dz = 0; }
    }
    else { const t = orbit.target; dx = T.MathUtils.clamp(t.x + dx, all.min.x, all.max.x) - t.x; dz = T.MathUtils.clamp(t.z + dz, all.min.z, all.max.z) - t.z; }
    cam.position.x += dx; cam.position.z += dz; orbit.target.x += dx; orbit.target.z += dz; return Math.abs(dx) + Math.abs(dz) > 1e-5;
  }
  function walk(dt) {
    // Entre teclas opostas vale a última apertada: uma tecla que ficou presa não trava as outras.
    const held = [...keys], last = (a, b) => Math.sign(held.indexOf(a) - held.indexOf(b)), f = last('KeyW', 'KeyS'), s = last('KeyD', 'KeyA');
    if (mode === 'cima') ahead.set(0, 0, -1); else { cam.getWorldDirection(ahead); ahead.y = 0; ahead.normalize(); } aside.set(-ahead.z, 0, ahead.x);
    const speed = (keys.has('ShiftLeft') || keys.has('ShiftRight') ? 2 : 1) * (mode === 'dentro' ? 1.5 : 2.2), go = new T.Vector3().addScaledVector(ahead, f).addScaledVector(aside, s); if (go.lengthSq()) go.normalize().multiplyScalar(speed);
    pace3.lerp(go, 1 - Math.exp(-dt * 11)); if (pace3.lengthSq() < .0004 && !go.lengthSq()) { pace3.set(0, 0, 0); return false; }
    shift(pace3.x * dt, pace3.z * dt); return true;
  }
  const typing = e => e.ctrlKey || e.metaKey || e.altKey || !host.isConnected || document.querySelector('dialog[open]') || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName || '') || e.target.isContentEditable;
  // Vale a letra da tecla; o código físico fica de reserva. Lido antes de qualquer outra parte da página.
  const named = e => /^[wasd]$/i.test(e.key || '') ? 'Key' + e.key.toUpperCase() : e.code || '', early = { capture: true };
  on(window, 'keydown', e => { const k = named(e); if (!/^(Key[WASD]|Shift(Left|Right))$/.test(k) || typing(e)) return; if (k[0] === 'K') { e.preventDefault(); need(); } if (!e.repeat) keys.delete(k); keys.add(k); }, early);
  on(window, 'keyup', e => { keys.delete(named(e)); keys.delete(e.code); }, early); on(window, 'blur', () => keys.clear()); on(document, 'visibilitychange', () => keys.clear());

  /* partes que se mexem (sofá): cada lado vai até o ponto pedido */
  let pose = '', parted = '', pulling = null; const parts = items.flatMap(g => g.userData.parts || []), owner = new Map(items.flatMap(g => (g.userData.parts || []).map(p => [p, g.userData.item])));
  // pede: o baú só abre com a mesa puxada, e a mesa só volta com o baú fechado.
  const kin = new Map(items.flatMap(g => (g.userData.parts || []).map(p => [p, g.userData.parts])));
  // atras: bandeja que fica atrás de uma porta; só sai com ela aberta, e a porta só fecha depois que ela volta.
  const held = p => { const i = owner.get(p), k = kin.get(p), door = k[p.atras]; if (door) { if (!door.to) p.to = 0; if (p.to && door.open < .9) return true; } else if (!p.to) { const out = k.filter(q => k[q.atras] === p && q.open > .03); if (out.length) { out.forEach(q => { q.to = 0; }); return true; } } return i.pede && p.to ? parts.some(q => owner.get(q).junto === i.pede && q.open < .97) : !!i.junto && !p.to && parts.some(q => owner.get(q).pede === i.junto && q.open > .03); };
  const alive = items.filter(g => g.userData.sides), glide = (v, to, k) => Math.abs(to - v) < .002 ? to : v + (to - v) * k;
  function swing(dt) {
    let busy = false; for (const g of alive) for (const p of g.userData.sides) {
      if (p.pull === p.to.pull && p.open === p.to.open) continue; busy = true;
      const k = 1 - Math.exp(-dt * (pulling ? 30 : 7)); p.pull = glide(p.pull, p.to.pull, k); p.open = glide(p.open, p.to.open, k);
      p.slide.position.z = p.pull * PULL; p.lid.rotation.x = -p.open * .56; p.fill.visible = p.pull > .02; p.fill.scale.z = Math.max(.02, p.pull);
    }
    for (const p of leaves) if (p.open !== p.to) { busy = true; p.open = glide(p.open, p.to, 1 - Math.exp(-dt * 6)); p.set(); }
    for (const p of parts) if (p.open !== p.to) { busy = true; if (held(p)) continue; p.open = glide(p.open, p.to, 1 - Math.exp(-dt * 7)); p.set(); parted = ''; }
    if (busy) { refresh = true; if (!parted) parted = parts.map(p => +p.open.toFixed(3)).join(' '); pose = alive.map(g => g.userData.sides.map(p => p.pull.toFixed(3) + p.open.toFixed(3))).join() + leaves.map(p => p.open.toFixed(3)); if (picked) frameBox.setFromObject(picked); }
    return busy;
  }
  // Portas dos cômodos: só na visão por dentro. Nas outras vistas aparecem fechadas; na volta, ficam como estavam.
  function doorTo(p, open) {
    const { x, z } = cam.position, [a, b, c, d] = p.rect; if (!open && x > a - .22 && x < c + .22 && z > b - .05 && z < d + .05) return; // tem alguém no meio da passagem
    p.want = open; p.to = +open; need();
  }
  const doorsFor = k => { for (const p of leaves) { p.to = k === 'dentro' && p.want ? 1 : 0; if (p.open === p.to) continue; p.open = p.to; p.set(); refresh = true; pose = leaves.map(q => q.open).join('') + k; } };
  const doorAt = o => { for (; o; o = o.parent) if (o.userData.door) return mode === 'dentro' ? o.userData.door : null; return null; };
  // Porta, gaveta ou tampa de móvel embaixo do ponteiro.
  const touchAt = o => { for (; o; o = o.parent) if (o.userData.touch) return o.userData.touch; return null; };
  const boardAt = o => { for (; o; o = o.parent) if (o.userData.board) return o.userData.board; return null; };
  const partAt = o => { for (; o; o = o.parent) if (o.userData.part) return o.userData.part; return null; };
  function setParts(open) { if (!picked || !picked.userData.parts) return; const { junto: j, pede } = picked.userData.item; if (pede && open) parts.forEach(p => { if (owner.get(p).junto === pede) p.to = 1; }); if (j && !open) parts.forEach(p => { if (owner.get(p).pede === j) p.to = 0; }); (j ? items.filter(g => g.userData.item.junto === j) : [picked]).forEach(g => (g.userData.parts || []).forEach(p => { p.to = +(open && p.so !== 2); })); need(); } // junto: a mesa e as cadeiras andam juntas
  // Abre ou fecha a porta do rack.
  function setDoor(open) {
    const g = items.find(o => o.userData.item.rack); if (!g || open === ajar) return; ajar = open; const it = g.userData.item; [...g.children].forEach(o => { g.remove(o); o.traverse(m => m.geometry && m.geometry.dispose()); });
    g.add(...fuse(catalog.rack(it.w, S.moveis.find(i => i.t === 'rack').fundo || .365, it.h, { aberta: open })).children); refresh = true; if (picked === g) frameBox.setFromObject(g); need();
  }
  // Pessoas de frente para a pia, para sentir a altura da bancada e dos armários. list: as alturas; uma fica no meio da pia, duas ficam lado a lado.
const bench = S.moveis.find(i => i.t === 'balcao' && i.pia), folks = new T.Group(), high = S.moveis.find(i => i.t === 'aereocozinha' && i.mod); world.add(folks); let reaching = '';
// reach: 'sobe' (armário de madeira) ou 'porta' (cinza) levanta o braço até ele e abre as portas; devolve quanto a mão entra e até que altura chega.
function setPeople(list, reach = '') {
  if (!bench) return; [...folks.children].forEach(o => { folks.remove(o); o.traverse(q => q.geometry && q.geometry.dispose()); });
  const [a, b] = n(bench.b), told = [], mod = reach && high && high.mod.find(M => M.p[0] === reach), LEAN = .078;
  list.forEach((h, q) => {
    const x = a + bench.pia + (list.length > 1 ? q * .54 - .33 : 0), z = b - (mod ? .1 * h + .003 : .19), side = q ? -1 : 1; let lift = null;
    if (mod) { // encosta na bancada, inclina um pouco e estica o braço
      const [, y0, , y1] = n(high.b), front = y0 + (mod.recuo || 0), back = y1 - .06, floor = high.y + mod.p[3] + .018, R = (ARM.braco + ARM.resto) * h, sy = ARM.ombro * h * Math.cos(LEAN), sz = z + ARM.ombro * h * Math.sin(LEAN), dy = floor + .015 - sy, far = R > Math.abs(dy) ? sz + Math.sqrt(R * R - dy * dy) : -1, top = sy + Math.sqrt(Math.max(0, R * R - (front - sz) ** 2)), inside = far > front + .02, tz = inside ? Math.min(far, back) : front - .004, ty = inside ? floor + .015 : top - .002;
      lift = { lado: side, dedos: [side * ARM.lado * h, ty * Math.cos(LEAN) + (tz - z) * Math.sin(LEAN), (tz - z) * Math.cos(LEAN) - ty * Math.sin(LEAN)] }; told.push({ h, entra: inside ? tz - front : 0, fundo: back - front, piso: floor, topo: top });
    }
    const o = fuse(person(h, h < 1.6 ? '#c2ab95' : '#8d9aa8', lift)); o.position.set(x, 0, z); if (mod) o.rotation.x = LEAN; folks.add(o);
  });
  if (reach !== reaching) { reaching = reach; for (const p of parts) if (p.faixa && owner.get(p).t === 'aereocozinha') p.to = +(p.faixa === reach); }
  gp.sig = gp.shape = ''; refresh = true; renderer.shadowMap.needsUpdate = true; need(); return told;
}
// Troca o tecido, a cor ou a abertura da cortina. Só a cor: as peças continuam as mesmas e basta refazer a luz.
  function setDrape(look) {
    const same = look.tecido === drape.tecido && look.fechada === drape.fechada; if (same && look.cor === drape.cor) return; drape = { ...look };
    for (const g of items) {
      const it = g.userData.item, top = g.userData.top; if (!it.cortina) continue;
      const make = (to, h, more) => { const q = catalog.cortina(it.w, it.d, h, { ...drape, ...more }); if (same) { q.traverse(m => m.geometry && m.geometry.dispose()); return; } [...to.children].forEach(o => { to.remove(o); o.geometry.dispose(); }); to.add(...fuse(q).children); };
      make(g, top ? H : it.h, top && { vao: 1 }); if (top) make(top, UP - .03, { topo: 1 });
    }
    if (!same) { gp.shape = ''; refresh = true; } gp.sig = ''; need();
  }
  const told = g => onMove(g.userData.sides.map(p => ({ ...p.to })), PULL);
  // q: lado (-1 = os dois); what: 'pull' (assento) ou 'open' (baú)
  function move(q, what, v) { const g = picked; if (!g || !g.userData.sides) return; g.userData.sides.forEach((p, i) => { if (q < 0 || q === i) p.to[what] = v; }); told(g); need(); }

  function frame() {
    queued = false; if (dead || !ready) return;
    if (!host.isConnected) return close();
    const now = performance.now(), gap = now - last; last = now;
    renderer.domElement.dataset.lugar = [cam.position.x, cam.position.z].map(v => v.toFixed(2)).join(' ');
    const step = Math.min(gap, 50) / 1000, went = walk(step), swung = swing(step), moving = orbit.update() || went || swung, near = mode === 'geral' && view.geral.some || [];
    if (mode !== 'dentro') shift(0, 0);
    const near2 = mode === 'cima' ? Math.max(.05, cam.position.y - CUT) : mode === 'geral' ? Math.max(.05, cam.position.distanceTo(mid) - wide - 2.5) : .05; /* de longe, só mede a profundidade perto da casa: o espelho, 1 mm à frente da porta dele, não pisca */ if (Math.abs(cam.near - near2) > 1e-4) { cam.near = near2; cam.updateProjectionMatrix(); }
    let seen = ''; for (const [q, w] of walls.entries()) { const { nx, nz, x, z } = w.userData, open = mode !== 'geral' || S.paredes[q].shared || ((cam.position.x - x) * nx + (cam.position.z - z) * nz > 0 && (q === focus || !near.includes(q))); w.visible = open; if (w.userData.kit) w.userData.kit.visible = open; seen += +open; }
    if (seen !== shown) { shown = seen; refresh = true; still = 0; }
    if (moving) still = 0;
    if (!still && pt) pt.stop();
    if (!still) {
      renderer.domElement.dataset.luzes = JSON.stringify([...units.values()].map(u => { const v = u.zones[0].position.clone().project(cam); return { id: u.id, on: !off.has(u.id), speed: u.speed, x: v.x, y: v.y, front: v.z < 1 }; }));
      renderer.domElement.dataset.portas = JSON.stringify(leaves.map(p => { const v = p.g.localToWorld(new T.Vector3(.35, 1.3, 0)).project(cam); return { open: p.to, x: v.x, y: v.y, front: v.z < 1 }; }));
      renderer.domElement.dataset.teclas = JSON.stringify(plates.map(p => ({ nome: p.nome, keys: p.keys.map(k => { const v = k.mesh.getWorldPosition(new T.Vector3()).project(cam); return { nome: k.nome, on: k.on(), x: v.x, y: v.y, front: v.z < 1 }; }) })));
      renderer.domElement.dataset.partes = JSON.stringify(parts.map(p => { const q = new T.Box3().setFromObject(p.node).getCenter(new T.Vector3()).project(cam); return { open: p.to, x: q.x, y: q.y, front: q.z < 1 }; }));
      pace(moving, gap); quickLight(); renderer.shadowMap.needsUpdate = refresh; const above = lofty(); above.forEach(o => { o.visible = false; }); reflectAll(); renderer.setRenderTarget(quick); renderer.render(scene, cam); if (mode === 'cima') capAll(); above.forEach(o => { o.visible = true; }); const again = refresh && glass.length && !settle; settle = again; refresh = false;
      shadeNooks(); present(soft.texture); still = again ? 0 : 1; /* sombra nova: mais um quadro, para o espelho mostrar ela também */ rest = now; fade = 0; traced = false; return ask();
    }
    if (pt) {
      if (picked && !picked.userData.sides && !picked.userData.item.rack && !picked.userData.item.cortina) return; // com um móvel marcado, fica a imagem com a marcação
      if (now - rest < 160 || !pt.ready) return ask();
      if (!traced) { trace(); under = over = null; fade = 0; return ask(); }
      const more = pt.samples < pt.goal, fresh = more && pt.sample() || fade < 1;
      renderer.domElement.dataset.raios = pt.samples; renderer.domElement.dataset.limpeza = pt.fine ? pt.step + 'x ' + pt.spent + ' ms, ' + pt.slices + ' fatias de ' + Math.round(pt.took) + ' ms' : 'filtro';
      if (pt.fine) {
        // Cada imagem mais limpa entra por cima da anterior aos poucos, sem salto.
        const pic = pt.clean(cam, over); if (pic && pic !== over && (!over || fade === 1)) { under = over || soft.texture; over = pic; fade = 0; }
        if (over && fade < 1) { fade = Math.min(1, fade + Math.min(gap, 50) / (under === soft.texture ? 1100 : 700)); /* a primeira troca, da imagem rápida para a luz calculada, é a que mais aparece: vai mais devagar */ present(under, over, fade * fade * (3 - 2 * fade)); }
        if (more || fade < 1 || pt.polishing || pic !== over) ask(); return;
      }
      if (pt.samples < 3 || !fresh) return ask();
      fade = Math.min(1, fade + Math.min(gap, 50) / 450); present(soft.texture, pt.clean(cam), fade * fade * (3 - 2 * fade));
      if (pt.samples < pt.goal || fade < 1) ask(); return;
    }
    const i = still - 1; if (i >= STILL) return;
    quickLight(); fineLight(i); renderer.shadowMap.needsUpdate = true; refresh = true;
    const kept = cam.view && cam.view.enabled ? { ...cam.view } : { fullWidth: one.width, fullHeight: one.height, offsetX: 0, offsetY: 0, width: one.width, height: one.height, none: 1 }, frameTo = (a, b) => cam.setViewOffset(kept.fullWidth, kept.fullHeight, kept.offsetX + a * kept.width / one.width, kept.offsetY + b * kept.height / one.height, kept.width, kept.height); /* o enquadramento do ângulo pronto continua valendo */ frameTo(halton(i + 1, 2) - .5, halton(i + 1, 3) - .5); reflectAll(); renderer.setRenderTarget(one); renderer.render(scene, cam); if (kept.none) cam.clearViewOffset(); else frameTo(0, 0);
    add.material.uniforms.t.value = one.texture; add.material.uniforms.k.value = 1 / (i + 1); renderer.autoClear = !i; renderer.setRenderTarget(sum); renderer.render(add, flatCam); renderer.autoClear = true;
    if (i > 14 || i === STILL - 1) present(soft.texture, sum.texture, Math.min(1, (i - 14) / 18));
    still++; ask();
  }
  // Ângulos de fotógrafo: câmera na horizontal, para as paredes saírem retas.
  function setShot(i) { const f = view.fotos[i], [x, y] = n(f.de), [a, b] = n(f.alvo); if (mode !== 'dentro') setView('dentro'); const eye = new T.Vector3(x, f.olho || 1.25, y); cam.fov = f.lente || 56; cam.setViewOffset(cam.aspect, 1, 0, f.baixo || 0, cam.aspect, 1); /* desce o enquadramento sem inclinar a câmera */ cam.position.copy(eye); orbit.target.copy(eye).addScaledVector(new T.Vector3(a - x, 0, b - y).normalize(), .02); orbit.update(); need(); }
  function setView(k) {
    cam.clearViewOffset();
    mode = k; plinth.visible = k !== 'dentro'; grain(); if (pt) pt.setDense(1.42); doorsFor(k); shutTops(); lid.visible = k === 'dentro'; if (chosen && !lid.visible) pick(null);
    const c = k === 'dentro' ? { ...view.dentro, ...spot } : view.geral, look = k === 'cima' ? null : n(c.alvo);
    orbit.enabled = false; orbit.minDistance = 0; orbit.maxDistance = Infinity; orbit.minPolarAngle = 0; orbit.maxPolarAngle = Math.PI; orbit.enablePan = orbit.enableZoom = k !== 'dentro'; orbit.enableRotate = k !== 'cima'; orbit.mouseButtons = { LEFT: k === 'dentro' ? 0 : 2, MIDDLE: 1, RIGHT: k === 'geral' ? 0 : 2 }; orbit.touches = { ONE: k === 'dentro' ? 0 : 1, TWO: k === 'geral' ? 3 : 2 }; pace3.set(0, 0, 0); mood(); orbit.rotateSpeed = k === 'dentro' ? .35 : .7; orbit.panSpeed = k === 'cima' ? -1 : 1; /* Por dentro e De cima: a imagem anda ao contrário da mão; Visão geral: a planta inteira vai junto com a mão, e o botão direito gira */
    if (k === 'dentro') {
      const [x, y] = n(c.de), eye = new T.Vector3(x, 1.5, y), dir = new T.Vector3(look[0] - x, (c.olho || 1.15) - 1.5, look[1] - y).normalize();
      cam.fov = 64; cam.position.copy(eye); orbit.target.copy(eye).addScaledVector(dir, .02);
    } else if (k === 'cima') { const [a, b, x, y] = view.area.map(at); cam.fov = 26; cam.position.set((a + x) / 2, Math.max((y - b) * 1.16, (x - a) * 1.16 / Math.max(cam.aspect, .6)) / (2 * Math.tan(T.MathUtils.degToRad(13))) + 1.2, (b + y) / 2 + .001); orbit.target.set((a + x) / 2, 0, (b + y) / 2); orbit.maxPolarAngle = .001; orbit.minDistance = 2; orbit.maxDistance = 16; }
    else { cam.fov = 18; const a = c.giro * Math.PI / 180, e = c.altura * Math.PI / 180, r = c.dist * 1.81; /* lente fechada e câmera longe: as paredes ficam em pé, como em maquete */ orbit.target.set(look[0], .75, look[1]); cam.position.set(look[0] + Math.sin(a) * Math.cos(e) * r, .75 + Math.sin(e) * r, look[1] + Math.cos(a) * Math.cos(e) * r); orbit.minDistance = 3.6; orbit.maxDistance = Math.max(23, r * 1.3); orbit.maxPolarAngle = 1.5; }
    cam.updateProjectionMatrix(); orbit.enabled = true; orbit.update(); need();
  }
  function mood() {
    // Maquete de dia: um cômodo sozinho recebe luz por dois lados abertos, e com a luz da casa inteira o branco estoura. O banheiro, todo branco, pede menos ainda.
    const inn = mode === 'dentro', on = night, [airy, sunny, fast] = view.ambientes ? [.76, 1.25, .8] : id === 'ban' ? [.56, 1.2, .66] : [.8, 1.4, .78]; renderer.toneMappingExposure = inn && !on && id === 'd2' ? 1.35 : 1; /* a persiana do Escritório corta a luz: a lente abre mais */ show.material.uniforms.g.value = inn ? on ? .16 : id === 'ban' || id === 'coz' ? .16 : .3 : 0; sunAt.set(mid.x - 1.7, inn ? 5 : 6.6, mid.z - 4.4); /* Por dentro o sol fica mais baixo e entra até o meio do cômodo */
    scene.environmentIntensity = on ? .1 : inn ? .24 : .4 * fast; sun.intensity = on ? 0 : inn ? 4 : 1.7 * fast; 
    Object.assign(light, { sky: on ? .5 : inn ? .9 : 1.7 * fast, lamp: on ? 1 : 0, day: !on && inn ? 2 : 0, rayDay: 8, rayAir: on ? (inn ? .13 : .3) : inn ? 0 : airy, raySun: inn ? 9 : sunny }); sun.color.set(inn ? '#ffedd6' : '#fffcf8'); hush.visible = !on; for (const o of casca) o.castShadow = inn && !on;
    M.led.emissive.set(on ? '#ffedd6' : '#fff6e6'); M.led.emissiveIntensity = on ? 2.2 : .95; refresh = true;
    scene.background = inn ? on ? gp.dark : gp.day : new T.Color(on ? '#2c2d30' : '#dcdde0'); need();
  }
  // Paredes e teto só tapam o sol da imagem rápida Por dentro, de dia: nas outras vistas a casa é aberta, como maquete.
  const casca = []; scene.traverse(o => { if (o.isMesh && (o.userData.casca || (o.material === M.teto && !o.castShadow))) casca.push(o); });
  function setNight(on) { night = on; mood(); }
  // Na visão por dentro, a roda do mouse anda para a frente e para trás.
  on(renderer.domElement, 'wheel', e => { if (mode !== 'dentro') return; e.preventDefault(); cam.getWorldDirection(ahead); ahead.y = 0; ahead.normalize(); const k = T.MathUtils.clamp(-e.deltaY, -120, 120) * .0022; shift(ahead.x * k, ahead.z * k); need(); }, { passive: false });
  orbit.addEventListener('change', need); orbit.addEventListener('start', need);

  /* clicar em um móvel mostra o nome e o tamanho */
  const ray = new T.Raycaster(), frameBox = new T.Box3(), mark = new T.Box3Helper(frameBox, '#2f6bff'); mark.visible = false; scene.add(mark);
  let down = null;
  // Sofá marcado: arrastar o assento puxa ou recolhe aquele lado, em vez de girar a câmera.
  const aim = e => { const r = renderer.domElement.getBoundingClientRect(); ray.setFromCamera(new T.Vector2((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2), cam); ray.near = mode === 'cima' ? cam.near : 0; };
  const handle = e => {
    if (!picked || !picked.userData.sides || e.target !== renderer.domElement) return null; aim(e);
    const hit = ray.intersectObjects([world, lid], true).find(h => h.object.material !== M.vidro && !h.object.material.userData.drape && (o => { for (; o; o = o.parent) if (!o.visible) return false; return true; })(h.object)); if (!hit) return null;
    const p = picked.userData.sides.find(p => { for (let o = hit.object; o; o = o.parent) if (o === p.slide) return true; return false; }); return p ? { p, y: hit.point.y, from: hit.point.clone(), was: p.pull } : null;
  };
  // Luminária embaixo do ponteiro, se nada estiver na frente dela.
  const zones = [...units.values()].flatMap(u => u.id.startsWith('espelho') ? [] : u.zones);
  const lampAt = e => {
    if (!lid.visible || e.target !== renderer.domElement) return null; aim(e); const near = ray.intersectObjects(zones, false); if (!near.length) return null;
    const wall = ray.intersectObjects([world, lid], true).find(h => h.object.material !== M.vidro && (o => { for (; o; o = o.parent) if (!o.visible) return false; return true; })(h.object)); // A peça bem embaixo do ponteiro ganha; em volta do ventilador, a luz que aparece atrás dele também pode ser clicada.
    for (let o = wall && wall.object; o; o = o.parent) if (o.userData.unit) return o.userData.unit;
    const free = near.filter(z => !wall || wall.distance > z.distance - .12).map(z => z.object.userData.unit); return free.find(u => !u.blades) || free[0] || null;
  };
  // Marca uma luz ou um ventilador: contorno em volta e os botões dele na tela.
  function choose(u) {
    pick(null); chosen = u; rims = u.zones.map(q => { const r = new T.Box3Helper(new T.Box3().setFromObject(q), '#2f6bff'); r.layers.set(1); scene.add(r); return r; });
    onPick({ luz: u.id.replace(/\d+$/, ''), acesa: !off.has(u.id), pas: !!u.blades, gira: spin.has(u.id) }, -1); need();
  }
  // Interruptor: de perto, o toque aciona a tecla; de longe, marca a placa e as teclas aparecem escritas na tela.
  const about = p => ({ nome: p.nome, teclas: p.keys.map(k => ({ nome: k.nome, liga: k.liga, on: k.on() })) });
  function touchBoard(p, hit, e) {
    const r = renderer.domElement.getBoundingClientRect(), spot = q => { const v = q.project(cam); return [(v.x + 1) / 2 * r.width + r.left, (1 - v.y) / 2 * r.height + r.top]; };
    const near = p.keys.map(k => { const at = k.mesh.getWorldPosition(new T.Vector3()), size = k.mesh.localToWorld(new T.Vector3(0, .0095, 0)), [x, y] = spot(at), [X, Y] = spot(size); return { k, far: Math.hypot(e.clientX - x, e.clientY - y), size: Math.hypot(X - x, Y - y) }; }).sort((a, b) => a.far - b.far)[0];
    if (near.size > 4 && near.far < near.size + 1) { const was = chosen === p; near.k.press(); if (was) onPick(about(p), -1); return; }
    if (chosen === p) return pick(null);
    pick(null); chosen = p; const o = new T.Box3Helper(new T.Box3().setFromObject(p.g).expandByScalar(.006), '#2f6bff'); o.layers.set(1); scene.add(o); rims = [o]; onPick(about(p), -1); need();
  }
  function press(k) { if (!chosen || !chosen.keys) return null; chosen.keys[k].press(); return about(chosen); }
  function setLamp(on, u = chosen) { if (!u) return; if (on) off.delete(u.id); else off.add(u.id); localStorage.setItem('va_luzes', JSON.stringify([...off])); wire(); gp.sig = gp.shape = ''; need(); }
  function setFan(on) { if (!chosen || !chosen.blades) return; if (on) spin.add(chosen.id); else spin.delete(chosen.id); fanGo(); }
  on(host, 'pointerdown', e => { if (e.button) return; const k = handle(e); if (!k) return; e.stopPropagation(); e.preventDefault(); pulling = { ...k, g: picked, front: picked.localToWorld(new T.Vector3(0, 0, 1)).sub(picked.localToWorld(new T.Vector3())) }; renderer.domElement.setPointerCapture(e.pointerId); renderer.domElement.style.cursor = 'grabbing'; }, { capture: true });
  on(host, 'pointermove', e => {
    if (ruling) return; if (!pulling) { if (!e.buttons) renderer.domElement.style.cursor = handle(e) ? 'grab' : lampAt(e) || overDoor(e) ? 'pointer' : ''; return; }
    e.stopPropagation(); aim(e); const { origin: o, direction: v } = ray.ray; if (v.y > -.02) return;
    const t = (pulling.y - o.y) / v.y, x = o.clone().addScaledVector(v, t).sub(pulling.from).dot(pulling.front); pulling.p.to.pull = T.MathUtils.clamp(pulling.was + x / PULL, 0, 1); told(pulling.g); need();
  }, { capture: true });
  const overDoor = e => { if ((!parts.length && !plates.length && (!leaves.length || mode !== 'dentro')) || e.target !== renderer.domElement) return null; aim(e); const hit = ray.intersectObjects([world, lid], true).find(h => (h.object.material !== M.vidro || partAt(h.object)) && (o => { for (; o; o = o.parent) if (!o.visible) return false; return true; })(h.object)); return hit ? partAt(hit.object) || doorAt(hit.object) || touchAt(hit.object) || boardAt(hit.object) : null; };
  const drop = e => { if (!pulling) return; e.stopPropagation(); pulling = null; renderer.domElement.style.cursor = 'grab'; need(); }; on(host, 'pointerup', drop, { capture: true }); on(host, 'pointercancel', drop, { capture: true });
  function pick(g) { chosen = null; rims.forEach(r => { scene.remove(r); r.geometry.dispose(); r.material.dispose(); }); rims = []; picked = g; mark.visible = !!g; if (g) frameBox.setFromObject(g); onPick(g ? { ...g.userData.item, aberto: (g.userData.parts || []).some(p => p.to), toque: g.userData.touch && { acesa: !off.has(g.userData.touch.id) } } : null, g ? items.indexOf(g) : -1); if (g && g.userData.sides) told(g); need(); }
  on(renderer.domElement, 'pointerdown', e => { down = [e.clientX, e.clientY]; });
  on(renderer.domElement, 'pointerup', e => {
    if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5) return;
    if (ruling) { aim(e); const hit = ray.intersectObjects([world, lid], true).find(h => h.object.material !== M.vidro && (o => { for (; o; o = o.parent) if (!o.visible) return false; return true; })(h.object)); if (hit) measure(hit, e); return; }
    const lamp = lampAt(e); if (lamp) return lamp === chosen ? pick(null) : choose(lamp);
    const r = renderer.domElement.getBoundingClientRect(); ray.setFromCamera(new T.Vector2((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2), cam);
    const seen = o => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
    const hit = ray.intersectObjects([world, lid], true).find(h => seen(h.object) && (h.object.material !== M.vidro || partAt(h.object))); let g = hit && hit.object;
    const board = boardAt(g); if (board) return touchBoard(board, hit, e);
    const touch = touchAt(g); if (touch) { const own = items.find(o => o.userData.touch === touch); if (own === picked) setLamp(off.has(touch.id), touch); return pick(own); } // espelho com luz: o primeiro clique mostra as medidas; os outros acendem e apagam
    // Móvel com medidas: o primeiro clique marca; com ele marcado, o clique abre e fecha a gaveta.
    const own = items.find(o => { for (let q = g; q; q = q.parent) if (q === o) return o.userData.item.medidas; return false; }), pull = own && partAt(g), alone = p => { if (p.so && p.to) kin.get(p).forEach(q => { if (q !== p) q.to = 0; }); }; if (pull) { if (own === picked) pull.to = +!pull.to; return pick(own); }
    const part = partAt(g); if (part) { pick(null); part.to = +!part.to; alone(part); return need(); }
    const door = doorAt(g); if (door) { pick(null); return doorTo(door, !door.want); }
    while (g && !(g.userData.item && g.userData.item.nome)) g = g.parent;
    // Porta aberta: clicar no vão ou no batente fecha, mesmo com a folha escondida atrás da parede.
    if (!g && mode === 'dentro') { const way = leaves.filter(p => p.to).map(p => { const [a, b, c, d] = p.rect, v = ray.ray.intersectBox(new T.Box3(new T.Vector3(a - .03, 0, b - .03), new T.Vector3(c + .03, 2.13, d + .03)), new T.Vector3()); return v && { p, far: v.distanceTo(ray.ray.origin) }; }).filter(v => v && (!hit || v.far < hit.distance + .06)).sort((a, b) => a.far - b.far)[0]; if (way) { pick(null); return doorTo(way.p, false); } }
    pick(g && g !== picked ? g : null);
  });

  const fit = () => { if (!host.isConnected) return close(); const w = host.clientWidth, h = host.clientHeight; if (!w || !h) return; renderer.setSize(w, h, false); const k = renderer.getPixelRatio(); size.width = Math.floor(w * k); size.height = Math.floor(h * k); for (const r of pt ? [top] : [one, sum, top]) r.setSize(size.width, size.height); /* one e sum só servem sem placa de vídeo */ if (pt) { pt.dense = 1.42; pt.setSize(size.width, size.height); } grain(); cam.aspect = w / h; cam.updateProjectionMatrix(); need(); };
  const watch = new ResizeObserver(fit); watch.observe(host); fit(); setNight(false); setView('geral');
  function close() {
    if (dead) return; dead = true; if (shoot) { shoot(null); shoot = null; } wipe(); inkMat.dispose(); board.remove(); watch.disconnect(); orbit.dispose(); hear.abort(); gp.sig = gp.shape = ''; coats.forEach(c => { c.skin.close(); c.mat.dispose(); });
    zones.forEach(q => q.geometry.dispose()); zone.dispose(); spinning.forEach(q => q.dispose()); stamp.geometry.dispose(); stamp.material.dispose(); glass.forEach(m => m.dispose()); scene.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.shadow && o.shadow.map) o.shadow.dispose(); }); if (renderer.domElement.parentNode === host) renderer.domElement.remove();
  }
  const opened = open();
  // Pinta uma parede; sem cor, volta ao original. Só a cor mudou: as peças continuam as mesmas e basta refazer a luz.
  function setPaint(q, color, look) {
    const c = coats[q], on = color ? look : ''; if (!color && !c.on) return;
    if (color) c.skin.set(color, look); else c.skin.off();
    if (on !== c.on) { c.parts.forEach(m => { m.material = color ? c.mat : c.base; }); c.on = on; gp.shape = ''; refresh = true; }
    gp.sig = ''; need();
  }
  // Parede escolhida fora da vista: a câmera vira para ela.
  function face(q) {
    focus = q; if (q < 0) return need(); const { mid: m } = coats[q], { nx, nz } = walls[q].userData;
    if (mode === 'dentro') {
      let seen = 0; const far = (cam.position.x - m.x) * nx + (cam.position.z - m.z) * nz;
      // Atrás do plano da parede não dá para vê-la: vai para a frente dela, o mais longe que o cômodo deixar.
      if (far < .3) { const d = [2.4, 2, 1.7, 1.4, 1.1, .8, .5].find(k => free(m.x + nx * k, m.z + nz * k)); if (d) cam.position.set(m.x + nx * d, cam.position.y, m.z + nz * d); }
      else for (let i = 1; i < 10; i++) { const v = walls[q].localToWorld(new T.Vector3(coats[q].long * i / 10, 1.25, 0)).project(cam); if (v.z < 1 && Math.abs(v.x) < .8) seen++; } if (seen < 3) orbit.target.copy(cam.position).addScaledVector(m.clone().sub(cam.position).normalize(), .02); }
    else if (mode === 'geral' && (cam.position.x - m.x) * nx + (cam.position.z - m.z) * nz <= .4) { const o = cam.position.clone().sub(orbit.target), r = Math.hypot(o.x, o.z), a = Math.atan2(nx, nz) + .5; cam.position.set(orbit.target.x + Math.sin(a) * r, cam.position.y, orbit.target.z + Math.cos(a) * r); }
    orbit.update(); need();
  }
  // Troca a cor de um material (madeira ou armários). As peças continuam as mesmas: basta refazer a luz.
  function setTint(key, tone) { tint(key, tone); gp.sig = ''; need(); }
  const where = () => ({ ver: mode, de: cam.position.toArray(), para: orbit.target.toArray(), lente: cam.fov });
  function place(w) { if (!w || w.ver !== mode) return; cam.position.fromArray(w.de); if (w.lente) { cam.fov = w.lente; cam.updateProjectionMatrix(); } orbit.target.fromArray(w.para); orbit.update(); need(); }
  /* apertos: abre cada porta e gaveta, por dentro da conta, e vê se encosta em outra peça */
  // Triângulo contra caixa: separados se existir um eixo em que não se tocam.
  const axes = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  function cuts(v, h) {
    const e = [[v[1][0] - v[0][0], v[1][1] - v[0][1], v[1][2] - v[0][2]], [v[2][0] - v[1][0], v[2][1] - v[1][1], v[2][2] - v[1][2]], [v[0][0] - v[2][0], v[0][1] - v[2][1], v[0][2] - v[2][2]]], x = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const apart = n => { if (Math.abs(n[0]) + Math.abs(n[1]) + Math.abs(n[2]) < 1e-9) return false; const p = v.map(q => q[0] * n[0] + q[1] * n[1] + q[2] * n[2]), r = h[0] * Math.abs(n[0]) + h[1] * Math.abs(n[1]) + h[2] * Math.abs(n[2]); return Math.min(...p) > r || Math.max(...p) < -r; };
    return !(axes.some(apart) || apart(x(e[0], e[1])) || axes.some(a => e.some(b => apart(x(a, b)))));
  }
  const EASY = ['cadeira', 'escritorio', 'tapete', 'tapetinho', 'lixeira', 'ralo', 'cortina', 'persiana']; // dá para tirar da frente
  function clash() { shutTops('inteiro'); try { return measure(); } finally { shutTops(); } } // mede os móveis na altura de verdade
  function measure() {
    const out = [], left = every.flatMap(e => e.g.userData.parts || []).filter(p => p.open).map(p => [p, p.open]); for (const [p] of left) { p.open = 0; p.set(); } // confere uma porta por vez, com as outras fechadas
    const solids = [...every.filter(p => !EASY.includes(p.t)).map(p => ({ g: p.g, nome: p.nome })), ...walls.map(w => ({ g: w }))]; scene.updateMatrixWorld(true);
    for (const s of solids) { s.list = []; s.g.traverse(o => { if (o.isMesh && !o.userData.onlyFast) { if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); s.list.push([o, o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld)]); } }); s.box = s.list.reduce((b, [, q]) => b.union(q), new T.Box3()); }
    const c = new T.Vector3(), q = new T.Vector3(), reach = new T.Box3(), inv = new T.Matrix4(), to = new T.Matrix4();
    for (const { g, nome, amb, t } of every) for (const p of t === 'torretomada' || g.userData.item.junto || g.userData.item.pede ? [] : g.userData.parts || []) { // a torre sobe por dentro do próprio móvel
      const was = p.open, own = new T.Box3(); let hit = null; p.node.traverse(o => { if (o.isMesh && !o.userData.onlyFast) { o.geometry.computeBoundingBox(); own.union(o.geometry.boundingBox); } }); if (p.axis === 'x') own.min.z = Math.max(own.min.z, own.max.z - .05); /* porta de tombar: vale a frente dela */ own.getCenter(c); const half = own.getSize(new T.Vector3()).multiplyScalar(.5).toArray().map(v => Math.max(.001, v - .012));
      for (let k = .2; k < .92 && !hit; k += .1) {
        p.open = k; p.set(); p.node.updateWorldMatrix(true, true); reach.copy(own).applyMatrix4(p.node.matrixWorld); inv.copy(p.node.matrixWorld).invert();
        for (const s of solids) { if (s.g === g || hit || !s.box.intersectsBox(reach)) continue;
          for (const [o, b] of s.list) { if (hit || !b.intersectsBox(reach)) continue; to.multiplyMatrices(inv, o.matrixWorld); const pos = o.geometry.attributes.position, ix = o.geometry.index, n = ix ? ix.count : pos.count, v = [0, 0, 0];
            for (let i = 0; i < n && !hit; i += 3) { for (let j = 0; j < 3; j++) { q.fromBufferAttribute(pos, ix ? ix.getX(i + j) : i + j).applyMatrix4(to).sub(c); v[j] = [q.x, q.y, q.z]; } if (cuts(v, half)) hit = { nome, amb, em: s.nome || '', abre: Math.round((k - .1) * 100), gaveta: !p.axis }; } } }
      }
      p.open = was; p.set(); p.node.updateWorldMatrix(true, true); if (hit && nome) out.push(hit);
    }
    for (const [p, v] of left) { p.open = v; p.set(); p.node.updateWorldMatrix(true, true); }
    return out;
  }
  return { opened, setTint, where, place, photo, setShot, setPins, setRuler, clash, setView, setNight, setPaint, face, move, setDoor, setParts, setPeople, pia: !!bench, setDrape, setLamp, setGlow: on => { if (picked && picked.userData.touch) setLamp(on, picked.userData.touch); }, setFan, press, close, pick: i => pick(items[i] === picked ? null : items[i] || null), items: items.map(g => g.userData.item) };
}
