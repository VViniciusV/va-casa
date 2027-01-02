// Móveis em 3D, desenhados com medidas em metros. Cada um nasce no centro do seu espaço, com a frente para +Z e o chão em 0.
import * as T from './three.js';
import { RACK, PS5 } from './racks.js';

/* ---------- texturas e materiais ---------- */
let seed = 7;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
function paint(w, h, draw, repeat, deep) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8;
  if (repeat) t.repeat.set(repeat[0], repeat[1]);
  if (deep) t.userData.relevo = deep; // fundo do relevo, em metros
  return t;
}
// Em madeira escura o fio claro pesa menos, senão ela fica listrada.
const hush = tone => { const c = parseInt(tone.slice(1), 16), l = ((c >> 16) * .3 + (c >> 8 & 255) * .59 + (c & 255) * .11) / 255; return Math.min(1, Math.max(.3, l / .5)); };
// Madeira: veios na vertical.
const grain = (g, x, y, w, h, tone, loop) => {
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
  g.fillStyle = tone; g.fillRect(x, y, w, h); const soft = hush(tone);
  for (let i = 0; i < w / 2.2; i++) {
    const px = x + rnd() * w, k = rnd();
    g.strokeStyle = k > .5 ? `rgba(60,35,15,${.04 + rnd() * .13})` : `rgba(255,240,215,${(.04 + rnd() * .12) * soft})`; g.lineWidth = .6 + rnd() * 2.8;
    const a = rnd() * 14 - 7, b = loop ? -a : rnd() * 14 - 7, end = loop ? 0 : rnd() * 8 - 4;
    for (const s of loop ? [-w, 0, w] : [0]) { g.beginPath(); g.moveTo(px + s, y); g.bezierCurveTo(px + s + a, y + h * .3, px + s + b, y + h * .7, px + s + end, y + h); g.stroke(); } // loop: o desenho emenda nele mesmo, sem corte
  }
  g.restore();
};
const wood = tone => paint(512, 1024, (g, w, h) => grain(g, 0, 0, w, h, tone, true), [1.4, .7], .0011);
// Seis réguas de vinílico lado a lado, inteiras; cada régua do piso usa uma delas.
const BOARDS = 6, BW = .18, BL = 1.22;
const planks = () => paint(1024, 1024, (g, w, h) => {
  const tones = ['#bea88c', '#b09a7e', '#c6b297', '#b7a185', '#c2ad91', '#b49e82'], pw = w / BOARDS;
  tones.forEach((t, i) => { const x = i * pw; grain(g, x, 0, pw, h, t); g.save(); g.beginPath(); g.rect(x, 0, pw, h); g.clip(); if (i % 2) for (let k = 0, X = x + pw * (.35 + rnd() * .3), Y = h * (.2 + rnd() * .4); k < 11; k++) { const a = 5 + k * 6.5, b = 60 + k * 44; g.strokeStyle = `rgba(80,52,28,${.2 - k * .012})`; g.lineWidth = 1 + rnd() * 1.8; g.beginPath(); g.moveTo(X - a - 4, Y + b); g.bezierCurveTo(X - a, Y + b * .3, X - a * .4, Y - k * 13, X, Y - k * 13); g.bezierCurveTo(X + a * .4, Y - k * 13, X + a, Y + b * .3, X + a + 4, Y + b); g.stroke(); } g.restore(); g.fillStyle = 'rgba(50,30,15,.3)'; g.fillRect(x, 0, 1.5, h); g.fillRect(x + pw - 1.5, 0, 1.5, h); g.fillRect(x, 0, pw, 1.2); g.fillRect(x, h - 1.2, pw, 1.2); });
}, null, .0009);
const tiles = (tone, line, nx, ny, size) => paint(512, 512, (g, w, h) => {
  g.fillStyle = tone; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 26; i++) { g.strokeStyle = `rgba(120,112,104,${.03 + rnd() * .06})`; g.lineWidth = 1 + rnd() * 5; g.beginPath(); const x = rnd() * w, y = rnd() * h; g.moveTo(x, y); g.bezierCurveTo(x + 90, y + rnd() * 120 - 60, x + 160, y + rnd() * 160 - 80, x + 260, y + rnd() * 200 - 100); g.stroke(); }
  g.fillStyle = line; for (let i = 0; i < nx; i++) g.fillRect(i * w / nx, 0, 2, h); for (let i = 0; i < ny; i++) g.fillRect(0, i * h / ny, w, 2);
}, [1 / size[0], 1 / size[1]]);
// Pano tecido fio a fio: um fio passa por cima e o outro por baixo, cada um com a sua cor e com trechos mais claros e mais grossos, como fibra de verdade.
// fio: grossura em pontos (divide 1024); bola: quanto o fio é redondo; mescla: quanto um fio difere do outro; metros: tamanho do pedaço que se repete.
const fabric = (tone, { fio = 8, bola = .1, mescla = .05, metros = .4, fundo = .0011 } = {}) => paint(1024, 1024, (g, w) => {
  const c = parseInt(tone.slice(1), 16), R = c >> 16, G = c >> 8 & 255, B = c & 255, px = g.createImageData(w, w), D = px.data, n = w / fio, S = 16, L = w / S;
  const lot = () => Array.from({ length: n }, () => { const own = rnd() * 2 - 1; return Float32Array.from({ length: S }, () => own * .55 + (rnd() * 2 - 1) * .75 + (rnd() > .94 ? 1.1 : 0)); }), warp = lot(), weft = lot(), dome = Float32Array.from({ length: fio }, (_, i) => Math.sin(Math.PI * (i + .5) / fio)), at = (q, p) => { const k = p / L | 0, f = p / L - k; return q[k] * (1 - f) + q[(k + 1) % S] * f; };
  for (let y = 0, i = 0; y < w; y++) { const row = y / fio | 0, dy = dome[y % fio]; for (let x = 0; x < w; x++, i += 4) { const col = x / fio | 0, dx = dome[x % fio], over = (row + col) & 1, v = over ? at(weft[row], x) : at(warp[col], y), h = over ? dy * Math.sqrt(dx) : dx * Math.sqrt(dy), k = 1 + bola * (h - .58) * 2 + mescla * v + (rnd() - .5) * bola * .5; D[i] = R * k; D[i + 1] = G * k; D[i + 2] = B * k; D[i + 3] = 255; } }
  g.putImageData(px, 0, 0);
}, [1 / metros, 1 / metros], fundo);
const std = (color, roughness = .8, more) => new T.MeshStandardMaterial({ color, roughness, metalness: 0, ...more });
const mapped = (map, roughness = .7, more) => new T.MeshStandardMaterial({ map, roughness, metalness: 0, ...more });
const cloths = {};
const cloth = tone => cloths[tone] || (cloths[tone] = (map => mapped(map, .96, { bumpMap: map, bumpScale: .6 }))(fabric(tone, { bola: .075, mescla: hush(tone) > .9 ? .03 : .05, metros: .36 })));
// Quanto o assento do sofá vem para a frente: de 1,10 m para 1,36 m de fundo.
export const PULL = .26;
// Tecido do sofá: trama grossa, mesclada.
const loops = {}, boucle = tone => loops[tone] || (loops[tone] = mapped(fabric(tone, { fio: 8, bola: .17, mescla: .085, metros: .46, fundo: .0016 }), .97));
// Tecidos da cortina, do mais leve ao mais encorpado: quanto cobre a luz, quantas ondas por metro, o fundo delas e o desenho do fio. A cor entra por cima.
export const DRAPES = {
  voil: { nome: 'Voil', cobre: .42, onda: 80, fundo: .021, fio: (g, N) => { for (let i = 0; i < N; i += 4) { g.fillStyle = `rgba(60,55,50,${.02 + rnd() * .04})`; g.fillRect(i, 0, 1.5, N); g.fillRect(0, i, N, 1.5); } } },
  gaze: { nome: 'Gaze de linho', cobre: .66, onda: 68, fundo: .023, fio: (g, N) => { for (let i = 0; i < N; i += 6) for (const v of [0, 1]) { g.fillStyle = `rgba(60,50,40,${.03 + rnd() * .11})`; const w = 1.5 + rnd() * 2; if (v) g.fillRect(i, 0, w, N); else g.fillRect(0, i, N, w); } } },
  linho: { nome: 'Linho', cobre: .86, onda: 62, fundo: .026, fio: (g, N) => { for (let i = 0; i < N; i += 3) for (const v of [0, 1]) { g.fillStyle = `rgba(60,50,40,${.01 + rnd() * .06})`; const w = 1 + rnd() * 2; if (v) g.fillRect(i, 0, w, N); else g.fillRect(0, i, N, w); } for (let i = 0; i < 130; i++) { g.fillStyle = `rgba(60,48,36,${.06 + rnd() * .1})`; g.fillRect(rnd() * N, rnd() * N, 20 + rnd() * 70, 2 + rnd() * 2); } } },
  algodao: { nome: 'Algodão', cobre: .95, onda: 54, fundo: .029, fio: (g, N) => { g.lineWidth = 2.6; for (let i = -N; i < N; i += 8) { g.strokeStyle = 'rgba(50,42,34,.09)'; g.beginPath(); g.moveTo(i, 0); g.lineTo(i + N, N); g.stroke(); } } },
  veludo: { nome: 'Veludo', cobre: .985, onda: 44, fundo: .032, fio: (g, N) => { for (let i = 0; i < 900; i++) { g.fillStyle = rnd() > .4 ? `rgba(30,22,18,${.02 + rnd() * .06})` : 'rgba(255,255,255,.07)'; g.fillRect(rnd() * N, rnd() * N - 60, 2 + rnd() * 9, 60 + rnd() * 160); } } }
};
export const TONES = { branco: ['Branco', '#fcfbf9'], cru: ['Off-white', '#f4f0e9'], areia: ['Areia', '#d8c8ae'], fendi: ['Fendi', '#b5a799'], cinza: ['Cinza', '#aaabac'], grafite: ['Grafite', '#57575b'], terracota: ['Terracota', '#b9775a'], azul: ['Azul névoa', '#8a9bad'] };
const drapes = {};
function drape(key, tone) {
  const f = DRAPES[key], m = drapes[key] || (drapes[key] = mapped(paint(512, 512, (g, w) => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, w); f.fio(g, w); }, [3, 3]), .97, { side: T.DoubleSide, transparent: true, opacity: f.cobre }));
  // O fio escurece um pouco o tecido: a cor compensa, para o conjunto ficar no tom do botão.
  if (!m.userData.drape) { const c = m.map.image, p = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let k = 0; for (let i = 1; i < p.length; i += 4) k += (p[i] / 255) ** 2.2; m.userData.drape = k / (p.length / 4); }
  m.color.set(TONES[tone][1]); m.color.multiplyScalar(Math.min(1 / m.userData.drape, 1.04 / Math.max(m.color.r, m.color.g, m.color.b))); return m;
}
// Madeira lisa: faixas largas e bem leves, depois fios finos; de longe fica lisa, de perto aparece o veio.
const smooth = tone => paint(1024, 1024, (g, w, h) => {
  g.fillStyle = tone; g.fillRect(0, 0, w, h); const soft = hush(tone);
  for (let i = 0; i < 260; i++) { const x = rnd() * w, a = rnd() * 40 - 20, big = i < 60; g.strokeStyle = rnd() > .5 ? `rgba(92,58,30,${big ? .035 : .03 + rnd() * .07})` : `rgba(236,204,160,${(big ? .04 : .03 + rnd() * .06) * soft})`; g.lineWidth = big ? 20 + rnd() * 50 : .7 + rnd() * 1.6; for (const s of [-w, 0, w]) { g.beginPath(); g.moveTo(x + s, 0); g.bezierCurveTo(x + s + a, h * .3, x + s - a, h * .7, x + s, h); g.stroke(); } }
  // Veio catedral: arcos um dentro do outro, como em tábua cortada no meio do tronco.
  for (let q = 0; q < 3; q++) { const X = (q + .2 + rnd() * .6) * w / 3, Y = rnd() * h, n = 13, tilt = rnd() * 30 - 15; for (let i = 0; i < n; i++) { const half = 8 + i * (6 + rnd() * 3), tall = 90 + i * 46 + rnd() * 20; g.strokeStyle = `rgba(86,52,26,${(.1 + rnd() * .1) * (1 - i / n * .6)})`; g.lineWidth = 1.2 + rnd() * 2.6; for (const s of [-w, 0, w]) for (const v of [-h, 0, h]) { g.beginPath(); g.moveTo(X + s - half - 6, Y + v + tall); g.bezierCurveTo(X + s - half, Y + v + tall * .3, X + s - half * .45 + tilt, Y + v - i * 15, X + s + tilt, Y + v - i * 15); g.bezierCurveTo(X + s + half * .45 + tilt, Y + v - i * 15, X + s + half, Y + v + tall * .3, X + s + half + 6, Y + v + tall); g.stroke(); } } }
  // Veio que se vê de longe: faixas de tom, de um a quatro centímetros, e poros curtos.
  for (let i = 0; i < 64; i++) { const x = rnd() * w, a = rnd() * 50 - 25; g.strokeStyle = i % 2 ? `rgba(84,50,24,${.05 + rnd() * .09})` : `rgba(246,218,178,${(.06 + rnd() * .1) * soft})`; g.lineWidth = 5 + rnd() * 26; for (const s of [-w, 0, w]) { g.beginPath(); g.moveTo(x + s, 0); g.bezierCurveTo(x + s + a, h * .35, x + s - a, h * .65, x + s, h); g.stroke(); } }
  for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(70,42,20,${.05 + rnd() * .13})`; g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 1.4, 10 + rnd() * 46); }
}, [1, .5], .001);
// Cores que o casal pode trocar num clique: madeiras (com veio) e lacas (lisas).
export const WOODS = { claro: ['Carvalho claro', '#cbb08c'], natural: ['Carvalho natural', '#b3916a'], freijo: ['Freijó', '#ab8764'], mel: ['Cumaru', '#9c6b43'], nogueira: ['Nogueira', '#76533a'], imbuia: ['Imbuia', '#553b2b'], cinza: ['Carvalho cinza', '#9b9083'], preta: ['Madeira preta', '#2f2925'] };
export const LACAS = { branco: ['Branco', '#f7f6f3'], capuccino: ['Capuccino', '#d6cfc5'], areia: ['Areia', '#cdbfa8'], cinza: ['Cinza', '#a8a9aa'], grafite: ['Grafite', '#4a4a4d'], preto: ['Preto', '#232325'], oliva: ['Verde oliva', '#77806a'], azul: ['Azul acinzentado', '#5d7183'] };
const first = {}, planks2 = {};
// tone: 'm:nogueira' (madeira), 'l:branco' (laca) ou vazio, que volta à cor de origem.
export function tint(key, tone) {
  const m = materials()[key], base = first[key] || (first[key] = { map: m.map, color: m.color.clone(), rough: m.roughness }), [kind, id] = (tone || '').split(':'), had = !!m.map;
  if (kind === 'm' && WOODS[id]) { m.map = planks2[id] || (planks2[id] = smooth(WOODS[id][1])); m.color.set('#ffffff'); m.roughness = .5; }
  else if (kind === 'h' && /^#[0-9a-f]{6}$/i.test(id)) { m.map = null; m.color.set(id); m.roughness = .45; }
  else if (kind === 'l' && LACAS[id]) { m.map = null; m.color.set(LACAS[id][1]); m.roughness = .45; }
  else { m.map = base.map; m.color.copy(base.color); m.roughness = base.rough; }
  if (had !== !!m.map) m.needsUpdate = true;
}
let M = null;
export function materials() {
  if (M) return M;
  M = {
    freijo: mapped(wood('#a98360'), .5),
    parede: mapped(paint(1024, 1024, (g, w) => { /* tinta passada com rolo: só um relevo miúdo, sem mancha */ const n = 256, t = document.createElement('canvas'), q = t.getContext('2d'), px = q.createImageData(n, n); t.width = t.height = n; for (let i = 0; i < px.data.length; i += 4) { px.data[i] = px.data[i + 1] = px.data[i + 2] = 247 + rnd() * 8; px.data[i + 3] = 255; } q.putImageData(px, 0, 0); g.imageSmoothingQuality = 'high'; g.drawImage(t, 0, 0, w, w); }, [1.6, 1.6], .00032), .93, { color: '#f2eee8' }), teto: std('#fbfaf8', .95), rodape: std('#ffffff', .6), branco: std('#f7f6f3', .45), fendi: std('#b9afa4', .55), areia: std('#d9d0c4', .6), grafite: std('#3b3a3c', .55), preto: std('#17171a', .42), courino: std('#232325', .5), forro: std('#2b2b2e', .95), brilho: std('#0b0c0f', .12),
    carvalho: mapped(wood('#b89f80'), .62), nogueira: mapped(wood('#77583f'), .58), tabaco: mapped(wood('#62463b'), .55), piso: mapped(planks(), .58),
    porcelanato: mapped(tiles('#e2ddd6', 'rgba(130,122,112,.5)', 1, 1, [.6, .6]), .32), marmore: mapped(tiles('#efebe6', 'rgba(150,142,132,.35)', 1, 1, [.6, 1.2]), .28), azulejo: mapped(tiles('#ece7df', 'rgba(150,140,128,.55)', 1, 1, [.075, .22]), .3),
    quartzo: mapped(paint(1024, 1024, (g, w, h) => {
      // Quartzo branco: nuvens bem leves, grãozinhos e poucos veios finos.
      g.fillStyle = '#f3f2ef'; g.fillRect(0, 0, w, h); const t = document.createElement('canvas'), q = t.getContext('2d'); t.width = t.height = 64; for (let i = 0; i < 160; i++) { q.fillStyle = rnd() > .5 ? 'rgba(255,255,255,.03)' : 'rgba(120,118,116,.011)'; const x = rnd() * 64, y = rnd() * 64, r = 3 + rnd() * 9; for (const a of [-64, 0, 64]) for (const b of [-64, 0, 64]) { q.beginPath(); q.arc(x + a, y + b, r, 0, 6.3); q.fill(); } } g.imageSmoothingQuality = 'high'; g.drawImage(t, 0, 0, w, h);
      for (let i = 0; i < 5200; i++) { g.fillStyle = rnd() > .4 ? `rgba(112,110,108,${.06 + rnd() * .16})` : 'rgba(255,255,255,.5)'; const s = 1 + rnd() * 2.2; g.fillRect(rnd() * w, rnd() * h, s, s); }
      for (let i = 0; i < 9; i++) { let x = rnd() * w, y = rnd() * h, d = .5 + rnd() * .7; g.strokeStyle = `rgba(140,138,136,${.12 + rnd() * .16})`; g.lineWidth = 1 + rnd() * 2.4; g.beginPath(); g.moveTo(x, y); for (let n = 0; n < 14; n++) { d += rnd() * .8 - .4; x += Math.cos(d) * 34; y += Math.sin(d) * 34; g.lineTo(x, y); } g.stroke(); }
    }, [1, 1]), .2), balde: std('#7d7f82', .5), inox: std('#b9bcc0', .32, { metalness: .9 }), aluminio: std('#b4b6b9', .5), metal: std('#9a9ca0', .3, { metalness: .9 }), louca: std('#fdfdfc', .14), espelho: std('#f3f5f5', .04, { metalness: 1 }),
    vidro: new T.MeshPhysicalMaterial({ color: '#dcebee', roughness: .05, metalness: 0, transparent: true, opacity: .2, side: T.DoubleSide, depthWrite: false }),
    folha: std('#55704a', .7, { side: T.DoubleSide }), folha2: std('#6f8a5c', .7, { side: T.DoubleSide }), terra: std('#3a2c22', 1), vaso: std('#d8cfc3', .85),
    led: std('#000000', 1, { emissive: '#fff6ea', emissiveIntensity: 1.6 }), ledAmarelo: std('#000000', 1, { emissive: '#ffc877', emissiveIntensity: 1.6 }), ledApagado: std('#d6d3cc', .5), teclaOn: std('#000000', 1, { emissive: '#4fe6dc', emissiveIntensity: 1.5 }), teclaOff: std('#000000', 1, { emissive: '#a9b4b6', emissiveIntensity: .3 }), tela: std('#0d1016', .16)
  };
  // Banheiro: porcelanato claro e brilhoso de 60 x 120 cm, em pé, com veios bem leves, e piso claro acetinado de 60 x 60. junta: as emendas seguem a parede, não cada pedaço dela.
  const slabs = (tone, nx, ny, size, veins, line) => paint(1024, 1024, (g, w, h) => {
    // As nuvens nascem num desenho pequeno, que é esticado: direto no grande, o navegador põe um pontilhado que vira listra de perto.
    const tiny = document.createElement('canvas'), q = tiny.getContext('2d'); tiny.width = tiny.height = 64; q.fillStyle = tone; q.fillRect(0, 0, 64, 64); const a = w / nx, b = h / ny;
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
      for (let k = 0; k < 90; k++) { q.fillStyle = rnd() > .5 ? 'rgba(255,252,246,.028)' : 'rgba(150,140,126,.024)'; q.beginPath(); q.ellipse((i + rnd()) * 64 / nx, (j + rnd()) * 64 / ny, 3 + rnd() * 9, 3 + rnd() * 9, 0, 0, 6.3); q.fill(); }
    }
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(tiny, 0, 0, w, h);
    const px = g.getImageData(0, 0, w, h), D = px.data; for (let k = 0; k < D.length; k += 4) { const n = rnd() * 5 - 2.5; D[k] += n; D[k + 1] += n; D[k + 2] += n; } g.putImageData(px, 0, 0);
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
      g.save(); g.beginPath(); g.rect(i * a, j * b, a, b); g.clip();
      for (let k = 0; k < veins; k++) { let x = (i + rnd()) * a, y = (j + rnd()) * b, d = rnd() * 6.28; g.strokeStyle = 'rgba(190,180,164,' + (.12 + rnd() * .16) + ')'; g.lineWidth = .7 + rnd() * 1.1; g.beginPath(); g.moveTo(x, y); for (let n = 0; n < 16; n++) { d += rnd() * .9 - .45; const X = x + Math.cos(d) * a * .08, Y = y + Math.sin(d) * a * .13; g.quadraticCurveTo(x, y, (x + X) / 2, (y + Y) / 2); x = X; y = Y; } g.stroke(); }
      g.restore();
    }
    g.fillStyle = line; for (let i = 0; i < nx; i++) g.fillRect(i * a, 0, 2, h); for (let j = 0; j < ny; j++) g.fillRect(0, j * b, w, 2);
  }, [1 / size[0], 1 / size[1]]);
  M.pedra = mapped(slabs('#f1f0ed', 2, 1, [1.2, 1.2], 4, 'rgba(200,195,186,.8)'), .08); M.pedra.userData.junta = true;
  M.cimento = mapped(slabs('#e8e5e0', 2, 2, [1.2, 1.2], 0, 'rgba(190,184,174,.8)'), .42);
  // Cozinha: madeira dos armários e da mesa, laca clara de baixo e aço escuro dos aparelhos.
  // O vidro da imagem rápida não desenha o brilho redondo de cada lâmpada (a imagem final também não), e o véu cinza dele fica mais leve.
  M.vidro.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directSpecular *= 0.; reflectedLight.directDiffuse *= .4; reflectedLight.indirectDiffuse *= .6;'); };
  M.fundo = std('#1c1714', .8); M.laca = std('#f7f6f3', .45); M.tampo = M.carvalho.clone(); M.louro = mapped(smooth('#ab8764'), .5); M.capu = std('#d6cfc5', .5); M.chumbo = std('#7b7a7b', .55); M.cristal = M.vidro.clone(); M.cristal.color.set('#e9f1f2'); M.cristal.opacity = .2; M.cristal.userData = { drape: 1 }; /* taças e prateleiras de vidro: drape faz a imagem final desenhar a peça em vez de atravessar */ M.porcelanato = std('#fafaf8', .03); M.porcelanato.userData.polido = .17; /* parede da bancada: branco bem brilhoso */ M.alvenaria = std('#ebe7df', .3); M.fume = std('#8b8783', .04, { metalness: 1 }); M.bronze = std('#b8987c', .04, { metalness: 1 }); M.aco = std('#8a8580', .34, { metalness: .85 }); M.titanio = std('#67676b', .38, { metalness: .6 }); M.ceramica = std('#f4f1ea', .1);
  // Inox escovado: riscos finos e bem leves, todos no mesmo sentido. eletro: o dos eletrodomésticos, mais neutro e mais fosco.
  M.escovado = mapped(paint(512, 512, (g, w, h) => { g.fillStyle = '#cbc8c2'; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y++) { g.fillStyle = rnd() > .5 ? `rgba(255,255,255,${rnd() * .1})` : `rgba(70,64,56,${rnd() * .1})`; g.fillRect(0, y, w, 1); } }, [4, 4]), .27, { metalness: 1 });
  M.greige = std('#cdc6ba', .82); M.natural = mapped(smooth('#c4a888'), .55); // quarto: MDF areia e carvalho natural, mais claro que a madeira da cozinha
  M.eletro = Object.assign(M.escovado.clone(), { color: new T.Color('#e3e6ea'), roughness: .36, metalness: .85 });
  for (const k of ['freijo', 'carvalho', 'nogueira', 'tabaco', 'louro', 'capu', 'laca', 'tampo', 'chumbo', 'natural']) M[k].userData.veio = true;
  for (const k of ['parede', 'teto', 'rodape', 'piso', 'pedra', 'cimento', 'porcelanato', 'marmore', 'azulejo', 'espelho', 'fundo', 'forro']) M[k].userData.reto = true;
  return M;
}

/* ---------- peças básicas ---------- */
// Contorno orgânico: curva fechada pelos pontos, no tamanho pedido e com o centro em zero.
const outline = (p, w, d, n = 10) => {
  const out = [], at = i => p[(i + p.length) % p.length];
  for (let i = 0; i < p.length; i++) for (let k = 0; k < n; k++) { const t = k / n, [a, b, c, e] = [-1, 0, 1, 2].map(q => at(i + q)); out.push([0, 1].map(q => .5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - e[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + e[q]) * t * t * t))); }
  const lo = [0, 1].map(q => Math.min(...out.map(v => v[q]))), hi = [0, 1].map(q => Math.max(...out.map(v => v[q])));
  return out.map(v => [((v[0] - lo[0]) / (hi[0] - lo[0]) - .5) * w, ((v[1] - lo[1]) / (hi[1] - lo[1]) - .5) * d]);
};
// Piso vinílico régua por régua (18 x 122 cm), com emendas desencontradas. A conta parte do apartamento, então as réguas seguem de um cômodo para o outro; só a parede corta.
export function boards(x0, z0, x1, z1, y = 0) {
  const P = [], N = [], K = [], dice = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
  const quad = (a, b, c, d, u0, v0, u1, v1) => { for (const [x, z, u, v] of [[a, b, u0, v0], [a, d, u0, v1], [c, d, u1, v1], [a, b, u0, v0], [c, d, u1, v1], [c, b, u1, v0]]) { P.push(x, y, z); N.push(0, 1, 0); K.push(u, v); } };
  for (let i = Math.floor(x0 / BW); i * BW < x1; i++) {
    const off = ((i % 3 + 3) % 3 / 3 + dice(i, 7) * .16) * BL;
    for (let j = Math.floor((z0 - off) / BL); j * BL + off < z1; j++) {
      const a = Math.max(x0, i * BW), c = Math.min(x1, (i + 1) * BW), b = Math.max(z0, j * BL + off), d = Math.min(z1, (j + 1) * BL + off); if (c - a < 1e-4 || d - b < 1e-4) continue;
      const k = Math.floor(dice(i, j) * BOARDS), fu = dice(j, i + 31) > .5, fv = dice(i + 57, j) > .5, U = x => { const t = x / BW - i; return (k + (fu ? 1 - t : t)) / BOARDS; }, V = z => { const t = (z - off) / BL - j; return fv ? 1 - t : t; };
      quad(a, b, c, d, U(a), V(b), U(c), V(d));
    }
  }
  const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(new Float32Array(P), 3)); geo.setAttribute('normal', new T.BufferAttribute(new Float32Array(N), 3)); geo.setAttribute('uv', new T.BufferAttribute(new Float32Array(K), 2));
  return solid(geo, materials().piso);
}
// A textura acompanha o tamanho real: 1 unidade de textura por metro.
function metric(geo, flip) {
  const p = geo.attributes.position, n = geo.attributes.normal, uv = geo.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    const [u, v] = ay >= ax && ay >= az ? [x, z] : ax >= az ? [z, y] : [x, y];
    if (flip) uv.setXY(i, v, u); else uv.setXY(i, u, v);
  }
  return geo;
}
const solid = (geo, mat) => { const m = new T.Mesh(geo, mat); m.castShadow = !mat.transparent; m.receiveShadow = true; return m; };
let cuts = 0; export const recut = () => { cuts = 0; };
// Caixa: largura, altura, fundo, material, centro x, base y, centro z, canto arredondado, veio deitado
export function box(w, h, d, mat, x = 0, y = 0, z = 0, r = 0, flip = false) {
  const k = Math.min(r, w / 2.01, h / 2.01, d / 2.01), full = k > .0041, geo = full ? new T.RoundedBoxGeometry(w, h, d, k < .012 ? 2 : 4, k) : new T.BoxGeometry(w, h, d), m = solid(metric(geo, flip), mat);
  // Quina quase viva: quem arredonda é a conta da luz, que só precisa saber a distância até a beirada.
  if (!full && !mat.userData.reto && !mat.userData.tinta && !mat.transparent && !(mat.emissive && mat.emissive.getHex())) {
    const p = geo.attributes.position, n = geo.attributes.normal, R = new Float32Array(p.count * 4);
    for (let i = 0; i < p.count; i++) { const v = [p.getX(i), p.getY(i), p.getZ(i)], [a, b] = Math.abs(n.getY(i)) > .5 ? [0, 2] : Math.abs(n.getX(i)) > .5 ? [2, 1] : [0, 1], half = [w / 2, h / 2, d / 2]; R.set([v[a], v[b], half[a], half[b]], i * 4); }
    geo.setAttribute('rim', new T.BufferAttribute(R, 4));
  }
  // Cada peça de madeira sai de um pedaço diferente da chapa: duas portas vizinhas nunca têm o mesmo veio.
  if (mat.userData.veio) { cuts++; const uv = geo.attributes.uv, a = cuts * .7548776662 % 1, b = cuts * .5698402910 * 2 % 2; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) + a, uv.getY(i) + b); }
  m.position.set(x, y + h / 2, z); return m;
}
// Anda com o desenho da textura, para a emenda de um pedaço bater com a do outro.
export const seams = (m, x, y) => { const uv = m.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) + x, uv.getY(i) + y); return m; };
// Superfície lisa a partir de uma conta: f(u, v) dá o ponto. round: a volta fecha nela mesma, sem emenda.
const skin = (nx, ny, f, mat, round) => {
  const P = [], V = [], I = [], n = round ? nx : nx + 1; for (let j = 0; j <= ny; j++) for (let i = 0; i < n; i++) { P.push(...f(i / nx, j / ny)); V.push(i / nx, j / ny); }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * n + i, b = j * n + (i + 1) % n, e = a + n, d = b + n; I.push(a, b, d, a, d, e); }
  const q = new T.BufferGeometry(); q.setAttribute('position', new T.BufferAttribute(new Float32Array(P), 3)); q.setAttribute('uv', new T.BufferAttribute(new Float32Array(V), 2)); q.setIndex(I); q.computeVertexNormals(); return solid(q, mat);
};
// Retângulo de cantos redondos, deitado, com ou sem miolo.
const ring = (w, d, h, r, wall, mat, x, y, z) => {
  const path = (s, a, b, k) => { s.moveTo(-a + k, -b); s.lineTo(a - k, -b); s.absarc(a - k, -b + k, k, -Math.PI / 2, 0); s.lineTo(a, b - k); s.absarc(a - k, b - k, k, 0, Math.PI / 2); s.lineTo(-a + k, b); s.absarc(-a + k, b - k, k, Math.PI / 2, Math.PI); s.lineTo(-a, -b + k); s.absarc(-a + k, -b + k, k, Math.PI, Math.PI * 1.5); return s; }, e = .003;
  const s = path(new T.Shape(), w / 2 - e, d / 2 - e, r); if (wall) s.holes.push(path(new T.Path(), w / 2 - wall, d / 2 - wall, Math.max(.004, r - wall)));
  const q = new T.ExtrudeGeometry(s, { depth: h - e * 2, bevelEnabled: true, bevelSize: e, bevelThickness: e, bevelSegments: 3, curveSegments: 14 }); q.rotateX(-Math.PI / 2); q.translate(0, e, 0); const o = solid(metric(q), mat); o.position.set(x, y, z); return o;
};
// Kit de banheiro: a base na parede e a barra aberta, com a ponta levantada para o lado `s`.
const rosette = (mat, x, y, z) => box(.05, .05, .01, mat, x, y - .025, z + .005, .0012);
const openBar = (w, d, y, s) => { const e = materials().eletro, z = d / 2 - .004; return [rosette(e, -s * (w / 2 - .025), y, -d / 2), box(.009, .02, d - .009, e, -s * (w / 2 - .0245), y - .01, .0045, .0008), box(w - .02, .02, .008, e, s * .01, y - .01, z, .0008), box(.008, .01, .008, e, s * (w / 2 - .004), y + .009, z, .0008)]; };
// Toalha felpuda dobrada por cima de uma barra. front, back: quanto desce de cada lado; th: grossura; bz, by: meio e topo da barra.
const towel = (tw, front, back, th, bz, by, x, tone) => {
  const R = .0055 + th / 2, cy = by - .004, F = front - (by - cy), B = back - (by - cy), arc = Math.PI * R, all = B + arc + F, mat = cloth(tone).clone(); mat.side = T.DoubleSide; mat.bumpScale = 1.4;
  const cuts = [], add = (a, b, n) => { for (let i = 0; i < n; i++) cuts.push(a + (b - a) * i / n); }; add(0, .012, 8); add(.012, B, 24); add(B, B + arc, 18); add(B + arc, all - .1, 30); add(all - .1, all - .03, 70); add(all - .03, all - .012, 6); add(all - .012, all, 8); cuts.push(all);
  const mid = s => s < B ? [bz - R, cy - (B - s), -1, 0] : s < B + arc ? (a => [bz - Math.cos(a) * R, cy + Math.sin(a) * R, -Math.cos(a), Math.sin(a)])((s - B) / R) : [bz + R, cy - (s - B - arc), 1, 0];
  const r = th / 2, W = tw / 2 - r, side = u => { const q = u * 2 % 1, w = u < .5 ? 1 : -1; if (q < .8) return [w * (-W + 2 * W * q / .8), w * r]; const a = (q - .8) / .2 * Math.PI; return [w * (W + Math.sin(a) * r), w * Math.cos(a) * r]; };
  const o = skin(120, cuts.length - 1, (u, v) => {
    const s = cuts[Math.round(v * (cuts.length - 1))], [z, y, nz, ny] = mid(s), end = Math.min(s, all - s), cap = end < r ? Math.sqrt(Math.max(.0001, 1 - (1 - end / r) ** 2)) : 1; let [sx, n] = side(u); n *= cap;
    const low = all - s, hem = low > .034 && low < .096 && n > 0 ? -.0011 * (1 - Math.cos((low - .034) / .0124 * Math.PI * 2)) * Math.min(1, (W - Math.abs(sx)) / .004 + .4) : 0, far = s > B + arc ? (s - B - arc) / F : s < B ? (B - s) / B * .35 : 0, soft = .0007 * Math.sin(sx * 210 + s * 60) * Math.sin(s * 170 + sx * 90);
    n += hem + (cap === 1 ? soft * Math.sign(n) : 0); const fold = far * (.0035 * Math.sin(sx * 26 + x * 40 + 1) + .003);
    return [x + sx * (1 + .035 * far) + .0012 * far * Math.sin(s * 23), y + ny * n, z + nz * n + (s > B ? fold : 0)];
  }, mat, true);
  const q = o.geometry.attributes, P = q.position; for (let i = 0; i < P.count; i++) q.uv.setXY(i, P.getX(i) / .36, cuts[Math.floor(i / 120)] / .36); return o;
};
// Contorno de cantos redondos a partir das pontas dele.
const rounded = (pts, r, n = 8) => pts.flatMap((p, i) => { const L = pts.length, a = pts[(i + L - 1) % L], b = pts[(i + 1) % L], to = q => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]), k = Math.min(r, l / 2) / l; return [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k]; }, A = to(a), B = to(b); return Array.from({ length: n + 1 }, (_, j) => { const t = j / n, u = 1 - t; return new T.Vector2(u * u * A[0] + 2 * u * t * p[0] + t * t * B[0], u * u * A[1] + 2 * u * t * p[1] + t * t * B[1]); }); });
const oval = (w, d, r, n = 8) => [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]].flatMap(([a, b, q]) => Array.from({ length: n + 1 }, (_, i) => { const k = (q + i / n) * Math.PI / 2; return [a * (w / 2 - r) + Math.cos(k) * r, b * (d / 2 - r) + Math.sin(k) * r]; }));
// Casca vista por dentro (cuba): liga um contorno ao seguinte, de cima para baixo. rows: largura, fundo, canto, altura.
const loft = (rows, mat, out) => {
  const lines = rows.map(([w, d, r, y]) => oval(w, d, r).map(([x, z]) => [x, y, z])), n = lines[0].length, P = [], I = []; lines.flat().forEach(p => P.push(...p));
  for (let a = 0; a < lines.length - 1; a++) for (let i = 0; i < n; i++) { const p = a * n + i, q = a * n + (i + 1) % n; out ? I.push(p, q, p + n, q, q + n, p + n) : I.push(p, p + n, q, q, p + n, q + n); } // out: vista por fora
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(P), 3)); g.setAttribute('uv', new T.BufferAttribute(new Float32Array(P.length / 3 * 2), 2)); g.setIndex(I); g.computeVertexNormals(); return solid(metric(g), mat);
};
export function tube(r, h, mat, x = 0, y = 0, z = 0, top = r, n = 40) { const m = solid(new T.CylinderGeometry(top, r, h, n), mat); m.position.set(x, y + h / 2, z); return m; }
const ball = (r, mat, x, y, z, sx = 1, sy = 1, sz = 1) => { const m = solid(new T.SphereGeometry(r, 28, 18), mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); return m; };
const pipe = (pts, r, mat) => solid(new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(p => new T.Vector3(...p))), 24, r, 10), mat);
// Braço articulado: grampo na borda da mesa (at), coluna até a altura up, cotovelo e ponta.
const bar = (a, b, r, mat) => { const p = new T.Vector3(...a), q = new T.Vector3(...b), t = tube(r, p.distanceTo(q), mat, 0, 0, 0, r, 14); t.position.copy(p).add(q).multiplyScalar(.5); t.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), q.sub(p).normalize()); return t; };
const arm = ([x, z], up, elbow, tip) => { const m = materials().preto; return [box(.07, .012, .06, m, x, 0, z + .012, .003), box(.05, .07, .01, m, x, -.06, z - .022, .002), tube(.014, up + .03, m, x, 0, z), tube(.02, .035, m, x, up - .01, z), bar([x, up + .01, z], elbow, .013, m), ball(.019, m, ...elbow), bar(elbow, tip, .012, m), ball(.016, m, ...tip)]; };
/* ---------- marcenaria que abre ---------- */
// Caixa oca de MDF de 18 mm com fundo de 6 mm. Portas (flap) giram na dobradiça e gavetas (drawer) correm; cada uma é uma parte separada, que abre no clique.
const MDF = .018;
export const SHELF = .05; // grossura da prateleira de porcelanato do nicho do box
const shell = (w, h, d, mat, x = 0, y = 0, z = 0) => [box(MDF, h, d, mat, x - w / 2 + MDF / 2, y, z), box(MDF, h, d, mat, x + w / 2 - MDF / 2, y, z), box(w - MDF * 2, MDF, d, mat, x, y, z), box(w - MDF * 2, MDF, d, mat, x, y + h - MDF, z), box(w - MDF * 2, h - MDF * 2, .006, mat, x, y + MDF, z - d / 2 + .003)];
const moving = (g, parts) => { g.userData.parts = parts; return g; };
// side: de que lado fica a dobradiça (-1 esquerda, 1 direita); high: porta no alto, com o puxador embaixo
const flap = (w, h, mat, x, y, z, side, high, plain) => { const grip = Math.min(.16, h * .4), up = high ? .04 : h > 1 ? h * .42 : h > .55 ? h - grip - .05 : (h - grip) / 2; return { g: put(box(w - .003, h - .003, MDF, mat, -side * w / 2, .0015, 0, .001), !plain && box(.01, grip, .016, materials().preto, -side * (w - .03), up, MDF / 2 + .008, .002)), at: [x + side * w / 2, y, z], axis: 'y', turn: side * 1.6 }; };
// Camisa no cabide, vista de frente: gola, ombros caídos, mangas e barra.
const shirt = (l, mat, x, y, z) => { const s = new T.Shape(), half = [[.05, 0], [.13, -.03], [.2, -.075], [.222, -.3], [.165, -.31], [.158, -.2], [.165, -l]]; s.moveTo(0, -.045); half.forEach(([a, b]) => s.lineTo(a, b)); [...half].reverse().forEach(([a, b]) => s.lineTo(-a, b)); const g = new T.ExtrudeGeometry(s, { depth: .018, bevelEnabled: true, bevelSize: .004, bevelThickness: .004, bevelSegments: 2 }), o = solid(g, mat); o.position.set(x, y, z - .009); return o; };
const drawer = (w, h, deep, mat, x, y, z, plain) => { const b = materials().branco, q = -deep / 2 - MDF / 2, t = h * .62; return { g: put(box(w - .003, h - .003, MDF, mat, 0, .0015, 0, .001), !plain && box(.14, .01, .016, materials().preto, 0, h / 2 - .005, MDF / 2 + .008, .002), box(w - .07, .008, deep, b, 0, .03, q), [-1, 1].map(s => box(.014, t, deep, b, s * (w / 2 - .036), .03, q)), box(w - .07, t, .014, b, 0, .03, -deep - MDF / 2 + .007)), at: [x, y, z], slide: deep * .85 }; };
const shown = {}, arts = {}, prints = {};
// Imagens dos quadros: vêm do banco e precisam estar prontas antes de montar o cômodo.
export const loadArts = list => Promise.all(Object.entries(list || {}).filter(([k]) => !prints[k]).map(async ([k, src]) => { const i = new Image(); i.src = src; try { await i.decode(); prints[k] = i; } catch { /* sem a imagem, fica o quadro simples */ } }));
const display = (w, h, pink, x, y, z) => { const key = [w, h, pink], up = h > w, mat = shown[key] || (shown[key] = mapped(paint(up ? 256 : 420, up ? 420 : 256, (g, W, H) => { const f = g.createLinearGradient(0, 0, W, H), c = pink ? ['#8d4a80', '#ea86b0', '#ffd6c8'] : ['#1f4585', '#4a8ee6', '#b5e2fb']; c.forEach((v, i) => f.addColorStop(i / 2, v)); g.fillStyle = f; g.fillRect(0, 0, W, H); g.fillStyle = 'rgba(255,255,255,.10)'; for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(0, H * (.5 + i * .16)); g.bezierCurveTo(W * .3, H * (.25 + i * .2), W * .6, H * (.85 + i * .08), W, H * (.4 + i * .18)); g.lineTo(W, H); g.lineTo(0, H); g.fill(); } g.fillStyle = 'rgba(12,16,26,.75)'; g.fillRect(0, H - 12, W, 12); }), .3));
  const s = box(w, h, .003, mat, x, y, z), a = s.geometry.attributes, p = a.position; for (let i = 0; i < p.count; i++) a.uv.setXY(i, p.getX(i) / w + .5, p.getY(i) / h + .5); return s; };
const lean = (m, x = 0, y = 0, z = 0) => { m.rotation.set(x, y, z); return m; };
const anda = (g, o) => o.anda || o.lado || o.sobe ? moving(new T.Group(), [{ g, at: [0, 0, 0], slide: o.anda, corre: o.lado, lift: o.sobe }]) : g; // cadeira, banco ou mesa que muda de lugar no clique
const put = (...list) => { const g = new T.Group(); g.add(...list.flat(Infinity).filter(Boolean)); return g; };

// Almofada com gomos: cheia no meio, borda costurada fina em volta e um ponto fundo em cada cruzamento das costuras.
function pad(w, h, front, rear, cols, rows, dip, mat, full) {
  const nx = 90, ny = Math.round(90 * h / w), P = [], U = [], I = [], rim = .022, W = w / 2 - rim, H = h / 2 - rim, ax = Array.from({ length: cols }, (_, i) => ((i + 1) / (cols + 1) * 2 - 1) * W), ay = Array.from({ length: rows }, (_, i) => ((i + 1) / (rows + 1) * 2 - 1) * H);
  const lift = (x, y, t, deep) => {
    const u = Math.abs(x) / W, v = Math.abs(y) / H; if (u >= 1 || v >= 1) return .004;
    let z = t * Math.pow((1 - u ** full) * (1 - v ** full), .5); const near = Math.min(1, z / t * 1.3);
    if (deep) { let k = 0; for (const a of ax) for (const b of ay) k = Math.max(k, Math.exp(-((x - a) ** 2 + (y - b) ** 2) / .0022)); const seam = Math.max(...ax.map(a => Math.exp(-(((x - a) / .011) ** 2))), ...ay.map(b => Math.exp(-(((y - b) / .011) ** 2)))); z -= (deep * k + deep * .28 * seam) * near; }
    if (deep) z += (Math.sin(x * 21 + Math.sin(y * 16) * 1.7) * .5 + Math.sin(y * 27 + Math.sin(x * 19 + 1) * 1.5) * .5) * .0042 * near; if (deep) for (const a of ax) for (const b of ay) { const X = x - a, Y = y - b, r2 = X * X + Y * Y; if (r2 < .02) z += Math.sin(Math.atan2(Y, X) * 7 + a * 40 + b * 23) * .0042 * Math.min(1, r2 / .0004) * Math.exp(-r2 / .0042) * near; } /* pregas que saem de cada ponto costurado */ // pano assentado, nunca liso demais
    return Math.max(.004, z);
  };
  for (const side of [1, -1]) { const base = P.length / 3; for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const x = (i / nx - .5) * w, y = (j / ny - .5) * h; P.push(x, y, side * lift(x, y, side > 0 ? front : rear, side > 0 ? dip : 0)); U.push(0, 0); if (i < nx && j < ny) { const a = base + j * (nx + 1) + i, b = a + 1, c = a + nx + 1, e = c + 1; I.push(...side > 0 ? [a, b, e, a, e, c] : [a, e, b, a, c, e]); } } }
  // Fecha a borda, que tem 8 mm de espessura.
  const n = (nx + 1) * (ny + 1), at = (i, j) => j * (nx + 1) + i, join = (a, b) => I.push(a, a + n, b, b, a + n, b + n);
  for (let i = 0; i < nx; i++) { join(at(i, 0), at(i + 1, 0)); join(at(i + 1, ny), at(i, ny)); } for (let j = 0; j < ny; j++) { join(at(nx, j), at(nx, j + 1)); join(at(0, j + 1), at(0, j)); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(P), 3)); g.setAttribute('uv', new T.BufferAttribute(new Float32Array(U), 2)); g.setIndex(I); g.computeVertexNormals(); return solid(metric(g), mat);
}

function books(w, h, y, z, d = .15) {
  const tones = ['#e8e2d8', '#c7b9a7', '#8b7b6b', '#3b3a3c', '#a9b0a2', '#d6c3ae', '#6f7d86'], out = []; let x = -w / 2;
  while (x < w / 2 - .03) { const t = .018 + rnd() * .022, k = h * (.72 + rnd() * .28); out.push(box(t, k, d, std(tones[Math.floor(rnd() * tones.length)], .8), x + t / 2, y, z, .002)); x += t + .002; }
  return out;
}
function plant(h, x, y, z, n = 16) {
  const m = materials(), g = put(tube(h * .15, h * .26, m.vaso, 0, 0, 0, h * .19), tube(h * .17, .01, m.terra, 0, h * .25, 0));
  for (let i = 0; i < n; i++) {
    const a = i * 2.4, t = .35 + rnd() * .6, len = h * (.4 + rnd() * .32), leaf = new T.Group(), blade = ball(.5, i % 3 ? m.folha : m.folha2, 0, len * .5, 0, len * .24, len, len * .035);
    leaf.add(blade); leaf.position.set(0, h * .24, 0); leaf.rotation.set(0, a, 0); blade.position.set(0, len * .5 * Math.cos(t * .8), len * .5 * Math.sin(t * .8)); blade.rotation.x = t * .8; g.add(leaf);
  }
  g.position.set(x, y, z); return g;
}
// Revestimento artesanal de 7,5 x 15 cm, em pé e alinhado: cada peça é um pouco torta e pega a luz de um jeito.
const zellige = (w, h) => {
  const P = [], N = [], K = [], a = .0765, b = .1515, g = .0015, tilt = () => { const x = (rnd() - .5) * .16, y = (rnd() - .5) * .16, l = Math.hypot(x, y, 1); return [x / l, y / l, 1 / l]; };
  for (let x = 0; x < w - .004; x += a) for (let y = 0; y < h - .004; y += b) {
    const x0 = x + g - w / 2, x1 = Math.min(x + a, w) - w / 2, y0 = y + g, y1 = Math.min(y + b, h), q = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], n = q.map(tilt);
    for (const i of [0, 1, 2, 0, 2, 3]) { P.push(...q[i], 0); N.push(...n[i]); K.push(...q[i]); }
  }
  const o = new T.BufferGeometry(); o.setAttribute('position', new T.BufferAttribute(new Float32Array(P), 3)); o.setAttribute('normal', new T.BufferAttribute(new Float32Array(N), 3)); o.setAttribute('uv', new T.BufferAttribute(new Float32Array(K), 2)); return solid(o, materials().ceramica);
};
// Tempero em vaso preto. tall: folhas compridas e em pé, como cebolinha.
const herb = (r, h, x, y, z, tall) => {
  const m = materials(), g = [tube(r * .8, r * 1.5, m.preto, x, y, z, r, 24), tube(r * .9, .004, m.terra, x, y + r * 1.45, z, r * .9, 20)], y0 = y + r * 1.4;
  for (let i = 0; i < (tall ? 22 : 34); i++) { const a = i * 2.4, k = Math.sqrt(rnd()) * r * (tall ? .7 : 1.5), up = tall ? h * (.7 + rnd() * .3) : h * (.25 + rnd() * .75), X = x + Math.cos(a) * k, Z = z + Math.sin(a) * k; if (tall) g.push(tube(.0028, up, i % 2 ? m.folha : m.folha2, X, y0, Z, .001, 5)); else { const l = new T.Mesh(new T.SphereGeometry(1, 7, 5), i % 3 ? m.folha : m.folha2); l.castShadow = true; l.scale.set(r * .42, .004, r * .28); l.position.set(X, y0 + up, Z); l.rotation.set(rnd() - .5, a, rnd() - .5); g.push(l); if (i % 3 === 0) g.push(tube(.0016, up, m.folha, X, y0, Z, .0012, 5)); } }
  return g;
};
const faucet = (x, y, z, mat, h = .28) => put(tube(.022, .02, mat, x, y, z), pipe([[x, y, z], [x, y + h * .75, z], [x, y + h, z + .05], [x, y + h * .95, z + .13], [x, y + h * .72, z + .16]], .011, mat));
// Porta de vidro: moldura fina e o vidro no meio. reeded: vidro canelado, com frisos em pé.
const glazed = (w, h, mat, x, y, z, side, reeded) => { const m = materials(), b = .028, c = -side * w / 2, W = w - .003, H = h - .003, n = reeded ? Math.floor((W - b * 2) / .013) : 0; return { g: put([-1, 1].map(s => box(b, H, MDF, mat, c + s * (W - b) / 2, .0015, 0, .001)), [0, H - b].map(v => box(W - b * 2, b, MDF, mat, c, .0015 + v, 0, .001)), box(W - b * 2, H - b * 2, .004, m.vidro, c, b, 0), Array.from({ length: n }, (_, i) => box(.0112, H - b * 2, .004, m.canelado || (m.canelado = std('#c4c6c0', .25)), c + (i - (n - 1) / 2) * .013, b, .003))), at: [x + side * w / 2, y, z], axis: 'y', turn: side * 1.6 }; };
// Par de portas: uma régua fina atrás da primeira cobre a fresta do meio. w e h: medidas de cada porta.
const sealed = (pair, w, h, mat) => { const p = pair[0], s = Math.sign(p.turn); p.g.add(box(.0115, h - .006, .002, mat, -s * (w - .00225), .003, -.0102)); return pair; };
// Louça de um andar: pilhas de pratos, tigelas, canecas e potes, sempre na mesma ordem.
const ware = (x, w, y, z, k = 0, tall = .2) => { const m = materials(), n = Math.max(1, Math.floor(w / .15)); return Array.from({ length: n }, (_, i) => { const X = x + (i - (n - 1) / 2) * w / n, q = (i * 2 + k) % 5; return q === 0 ? Array.from({ length: 6 }, (_, j) => tube(.06, .005, m.branco, X, y + j * .008, z, .068, 32)) : q === 1 ? [0, 1, 2].map(j => tube(.03, .035, m.vaso, X, y + j * .022, z, .055, 28)) : q === 2 ? [-.032, .032].map(s => tube(.027, .075, s < 0 ? m.capu : m.branco, X + s, y, z, .03, 24)) : q === 3 ? [tube(.042, Math.min(.12, tall * .7), m.branco, X, y, z, .042, 28), tube(.043, .014, m.nogueira, X, y + Math.min(.12, tall * .7), z, .043, 28)] : [tube(.03, .02, m.grafite, X, y, z, .05, 28), tube(.045, .05, m.grafite, X, y + .02, z, .058, 28)]; }); };
// Forno elétrico de embutir Fischer Infinity 50 L, com air fryer: 59,4 × 44,5 cm. y: embaixo; face: a frente. A porta desce.
const ovenIn = (x, y, face) => {
  const m = materials(), e = m.escovado, w = .594, h = .445, D = .33, z = face - .011, knob = q => { const k = tube(.02, .024, e, 0, 0, 0, .018, 32); k.rotation.x = Math.PI / 2; k.position.set(x + q, y + h - .055, face); return k; };
  const still = [box(w, h - D - .002, .022, m.eletro, x, y + D + .002, z, .002), [-.17, 0, .17].map(knob), box(.44, .27, .006, m.grafite, x, y + .035, face - .46), [-1, 1].map(s => box(.006, .27, .44, m.grafite, x + s * .22, y + .035, face - .24)), [.03, .3].map(v => box(.44, .006, .44, m.grafite, x, y + v, face - .24)), [-1, 1].map(s => box(.074, D, .012, m.preto, x + s * .26, y, z - .008)), box(.446, .032, .012, m.preto, x, y, z - .008), [.1, .19].flatMap(v => [Array.from({ length: 13 }, (_, i) => bar([x - .2 + i * .0333, y + v, face - .42], [x - .2 + i * .0333, y + v, face - .05], .0016, e)), [-.42, -.05].map(q => bar([x - .215, y + v, face + q], [x + .215, y + v, face + q], .0026, e))])];
  const door = put(box(w, D, .022, m.eletro, 0, 0, 0, .002), box(.48, .23, .002, m.brilho, 0, .035, .0112), box(.42, .18, .001, m.tela, 0, .06, .0125), bar([-.25, D - .035, .045], [.25, D - .035, .045], .008, e), [-1, 1].map(s => box(.012, .012, .036, e, s * .23, D - .041, .028, .002)));
  return { still, part: { g: door, at: [x, y, z], axis: 'x', turn: 1.45 } };
};
// Micro-ondas: face é a frente dele.
const microwave = (w, h, deep, x, y, face) => { const m = materials(), k = x + w * .385, p = x + w * .235; return [box(w, h, deep, m.preto, x, y, face - deep / 2, .006), box(w * .76, h - .02, .006, m.brilho, x - w * .11, y + .01, face, .002), box(w * .2, h - .02, .006, m.tela, k, y + .01, face, .002), box(.05, .014, .001, m.teclaOn, k, y + h - .054, face + .0035), [0, 1, 2, 3].flatMap(i => [-1, 0, 1].map(j => box(.014, .009, .001, m.metal, k + j * .022, y + .046 + i * .026, face + .0032))), pipe([[p, y + .046, face + .004], [p, y + .076, face + .03], [p, y + h / 2, face + .036], [p, y + h - .074, face + .03], [p, y + h - .044, face + .004]], .008, m.escovado)]; };
// Letra ou número de traços, para visores e nomes: 0 em cima, 1 e 2 os lados de cima, 3 e 4 os de baixo (direito e esquerdo), 5 o meio, 6 embaixo.
const GLYPH = { 0: [0, 1, 2, 3, 4, 6], 1: [2, 3], 2: [0, 2, 5, 4, 6], 8: [0, 1, 2, 3, 4, 5, 6], H: [1, 2, 3, 4, 5], i: [4], S: [0, 1, 5, 3, 6], E: [0, 1, 4, 5, 6], n: [4, 5, 3] };
const glyphs = (text, high, x, y, z, mat, step = .75) => [...text].flatMap((c, k) => { const w = high * .5, h = high / 2, t = high * .12; return (GLYPH[c] || []).map(i => { const [a, b, u, v] = [[0, high - t, w, t], [-w / 2, h, t, h], [w / 2, h, t, h], [w / 2, 0, t, h], [-w / 2, 0, t, h], [0, h - t / 2, w, t], [0, 0, w, t]][i]; return box(u, v, .0006, mat, x + k * high * step + a, y + b, z); }); });
// Lava e seca Hisense WD3S1243, em inox (corpo, painel e aro da porta; vidro e visor escuros): 59,5 × 84,5 × 61 cm. wall: a parede de trás. A porta redonda abre para a esquerda, até perto do puxador do forno, e a gaveta do sabão corre para fora.
const dryer = (x, wall) => {
  const m = materials(), W = .595, H = .845, noir = m.eletro, face = wall + .61 - .046, D = face - wall, cy = .452, cut = -.099, low = .713, flat = (pts, mat, z, n = 64) => { const o = solid(metric(new T.LatheGeometry(pts.map(p => new T.Vector2(...p)), n)), mat); o.rotation.x = Math.PI / 2; o.position.set(x, cy, z); return o; };
  const board = new T.Shape([[-W / 2, .018], [W / 2, .018], [W / 2, .754], [cut, .754], [cut, low], [-W / 2, low]].map(p => new T.Vector2(...p))), hole = new T.Path(); hole.absarc(0, cy, .19, 0, Math.PI * 2); board.holes.push(hole); const front = solid(metric(new T.ExtrudeGeometry(board, { depth: .018, bevelEnabled: false, curveSegments: 40 })), noir); front.position.set(x, 0, face - .018);
  const spot = (r, a, z) => { const o = tube(.0032, .001, m.preto, 0, 0, 0, .0032, 6); o.rotation.x = Math.PI / 2; o.position.set(x + Math.cos(a) * r, cy + Math.sin(a) * r, z); return o; }, end = face - .4;
  const still = [front, [-1, 1].map(s => box(.012, H - .024, D - .018, noir, x + s * (W / 2 - .006), .018, wall + (D - .018) / 2)), box(W, .012, D, noir, x, H - .012, wall + D / 2, .003), box(W - .024, H - .03, .008, noir, x, .018, wall + .004), box(W - .024, .01, D - .02, noir, x, .018, wall + D / 2 - .01), [-1, 1].flatMap(s => [.05, D - .06].map(z => tube(.022, .018, m.grafite, x + s * .24, 0, wall + z))),
    // Painel de inox, botão giratório de metal, visor com a hora e os programas em volta.
    box(W / 2 - cut, .083, .016, noir, x + (W / 2 + cut) / 2, .756, face - .005, .003), box(.154, .066, .0006, m.tela, x + .174, .767, face + .0033), glyphs('120', .02, x + .118, .797, face + .0038, m.led), box(.0022, .0022, .0006, m.led, x + .1245, .802, face + .0038), box(.0022, .0022, .0006, m.led, x + .1245, .81, face + .0038), [.165, .182, .205].map((q, i) => box(.007, .0022, .0006, m.led, x + q, .806 + (i === 0 ? .01 : 0), face + .0038)), [0, 1, 2, 3, 4, 5].map(i => box(.013, .0016, .0006, m.branco, x + .11 + i * .024, .777, face + .0038)), box(.004, .008, .0006, m.led, x + .237, .818, face + .0038), box(.005, .006, .0006, m.led, x + .237, .797, face + .0038),
    tube(.028, .022, m.escovado, 0, 0, 0, .0265, 48).tap(o => { o.rotation.x = Math.PI / 2; o.position.set(x, .8, face + .014); }), box(.002, .009, .0006, m.preto, x + .013, .812, face + .0254), [-1, 1].flatMap(s => Array.from({ length: 6 }, (_, i) => box(.017 + i * 5 % 3 * .004, .0016, .0006, m.grafite, x + s * .058, .772 + i * .0105, face + .0033))),
    // Boca: moldura preta, borracha, tambor furado e as três pás.
    flat([[.19, 0], [.262, 0], [.262, .004], [.19, .004], [.19, 0]], m.brilho, face), solid(new T.TorusGeometry(.188, .013, 12, 60), m.grafite).tap(o => o.position.set(x, cy, face - .02)), flat([[.225, .36], [.225, .02], [.205, 0], [.0005, 0]], m.aco, end), [0, 1, 2].map(i => { const a = i * Math.PI * 2 / 3 + Math.PI / 6, o = box(.05, .19, .02, m.metal, 0, 0, 0, .008); o.rotation.z = a - Math.PI / 2; o.position.set(x + Math.cos(a) * .1, cy + Math.sin(a) * .1, end + .008); return o; }), tube(.045, .02, m.metal, 0, 0, 0, .036).tap(o => { o.rotation.x = Math.PI / 2; o.position.set(x, cy, end + .012); }), [.13, .16, .19].flatMap((r, q) => Array.from({ length: 24 }, (_, i) => spot(r, (i + q / 2) * Math.PI / 12, end + .001))),
    solid(new T.TorusGeometry(.044, .0011, 6, 48), m.preto).tap(o => o.position.set(x + .19, .1, face))];
  // Porta: aro de inox e vidro escuro abaulado por fora; por dentro, o anel e a cuba de vidro.
  const pivot = .268, disc = (pts, mat) => { const o = flat(pts, mat, 0); o.position.set(pivot, 0, 0); return o; };
  const door = put(disc([[.28, .006], [.28, .02], [.274, .03], [.24, .038], [.205, .0405]], noir), disc([[.205, .0405], [.15, .044], [.0005, .046]], m.brilho), disc([[.0005, .006], [.28, .006]], m.preto), disc([[.0005, .0045], [.158, .0045]], m.grafite), solid(new T.TorusGeometry(.165, .009, 12, 56), m.preto).tap(o => o.position.set(pivot, 0, .004)), disc([[.0005, -.085], [.09, -.08], [.14, -.055], [.158, .004]], m.vidro), box(.012, .05, .012, m.metal, pivot + .235, -.025, -.001, .003));
  // Gaveta do sabão: a ponta esquerda do painel, com o nome e a pega embaixo, e as três divisórias atrás.
  const w = W / 2 + cut - .003, tray = put(box(w, .083, .016, noir, 0, .043, -.005, .003), box(w, .04, .006, noir, 0, .001, -.01), [-1, 1].map(s => box((w - .136) / 2, .04, .01, noir, s * (w / 2 - (w - .136) / 4), .001, -.003)), box(.136, .005, .01, noir, 0, .001, -.003), box(.136, .007, .012, m.preto, 0, .034, -.002, .002), glyphs('HiSEnSE', .0105, -.026, .1035, .0033, m.grafite), [[-.055, .02], [-.004, .024], [.044, .018]].map(([a, l]) => box(l, .0024, .0006, m.grafite, a, .058, .0033)), box(w - .02, .003, .27, m.inox, 0, .012, -.148), [-1, 1].map(s => box(.003, .062, .27, m.branco, s * (w / 2 - .011), .012, -.148)), [-.014, -.155, -.282].map(z => box(w - .022, z === -.155 ? .045 : .062, .003, m.branco, 0, .012, z)), box(.003, .05, .14, m.branco, .02, .012, -.085), box(.05, .004, .05, m.teclaOn, .053, .05, -.085, .002), box(w - .026, .014, .122, m.fendi, 0, .015, -.219));
  return { still, parts: [{ g: door, at: [x - pivot, cy, face], axis: 'y', turn: -1.4 }, { g: tray, at: [x - W / 2 + w / 2 + .001, low, face], slide: .24 }] };
};
// Lava-louças Electrolux LP10E preta, de piso: 44,8 × 84,5 × 60 cm. face: a frente dela; first: o lugar da porta na lista de partes do móvel. A porta tomba para a frente e, com ela aberta, cada cesto corre para fora no clique.
const washer = (x, face, first) => {
  const m = materials(), W = .448, H = .845, D = .6, back = face - D, iw = W - .05, zi = face - .055, tub = zi - back - .05, tz = zi - tub / 2, base = .1, piv = face - .03, azul = m.pratoAzul || (m.pratoAzul = std('#c3d6de', .2));
  const still = [box(W, .03, D - .004, m.eletro, x, H - .03, face - D / 2 - .002, .003), [-1, 1].map(s => [box(.012, H - .035, D - .06, m.preto, x + s * (W / 2 - .006), .005, back + (D - .06) / 2), box(.004, .7, tub, m.aco, x + s * iw / 2, base + .015, tz), box((W - iw) / 2, .7, .006, m.preto, x + s * (iw / 2 + (W - iw) / 4), base + .015, zi)]), box(iw, .006, tub, m.aco, x, base + .012, tz), box(iw, .006, tub, m.aco, x, H - .036, tz), box(iw, .7, .006, m.aco, x, base + .015, zi - tub), box(W, .082, .012, m.preto, x, .012, face - .05), [-1, 1].map(s => tube(.016, .012, m.grafite, x + s * .17, 0, face - .075)), box(.026, .009, .001, m.grafite, x - W / 2 + .05, H - .02, face - .0016), tube(.11, .012, m.metal, x, base + .02, tz)];
  // Porta inteira, com o painel em cima. A frente fica em z = .03 e ela gira na beirada de baixo.
  const door = put(box(W, .572, .022, m.eletro, 0, 0, .019, .002), box(W, .044, .008, m.brilho, 0, .572, .012), box(W, .099, .026, m.eletro, 0, .614, .017, .002), box(W, .005, .02, m.preto, 0, .572, .02), box(.1, .028, .0004, m.tela, .012, .652, .0301), glyphs('18', .0134, .004, .66, .0304, m.led, .9), [-.15, -.125, -.1, -.075, -.05, .075, .1, .125, .15].map(q => box(.009, .0016, .0004, m.preto, q, .664, .0302)), box(iw - .006, .65, .026, m.aco, 0, .02, -.004, .004), [-1, 1].map(s => box(.012, .62, .016, m.aco, s * (iw / 2 - .02), .035, -.022, .003)), [.035, .645].map(v => box(iw - .04, .012, .016, m.aco, 0, v, -.022, .003)), box(.2, .1, .012, m.grafite, -.02, .3, -.02, .004), box(.085, .076, .006, m.inox, -.06, .312, -.027, .003), tube(.022, .002, m.preto, 0, 0, 0).tap(o => { o.rotation.x = Math.PI / 2; o.position.set(.045, .35, -.027); }));
  // Cesto de arame: aro em cima e embaixo, varetas nas quatro faces e no fundo.
  const wire = .0032, cesto = (w, d, h) => [[0, h].map(v => [[-1, 1].map(s => box(wire, wire, d, m.metal, s * w / 2, v, 0)), [-1, 1].map(s => box(w, wire, wire, m.metal, 0, v, s * d / 2))]), Array.from({ length: 12 }, (_, i) => { const z = (i / 11 - .5) * d; return [box(w, wire * .7, wire * .7, m.metal, 0, 0, z), [-1, 1].map(s => box(wire * .7, h, wire * .7, m.metal, s * w / 2, 0, z))]; }), Array.from({ length: 9 }, (_, i) => { const u = (i / 8 - .5) * w; return [box(wire * .7, wire * .7, d, m.metal, u, 0, 0), [-1, 1].map(s => box(wire * .7, h, wire * .7, m.metal, u, 0, s * d / 2))]; })];
  const gira = (pts, mat) => solid(metric(new T.LatheGeometry(pts.map(p => new T.Vector2(...p)), 36)), mat);
  const prato = (r, mat, px, y, z) => { const o = gira([[.0005, 0], [r * .55, 0], [r * .68, .005], [r, .017], [r, .0195], [r * .67, .008], [r * .54, .003], [.0005, .003]], mat); o.rotation.z = Math.PI / 2 - .1; o.position.set(px, y + r, z); return o; };
  const tigela = (r, mat, px, y, z, tilt = 0) => { const o = gira([[r, 0], [r * .97, .02], [r * .8, .05], [r * .5, .07], [.0005, .073], [.0005, .07], [r * .48, .067], [r * .77, .048], [r * .94, .019], [r * .97, 0]], mat); o.position.set(px, y, z); o.rotation.z = tilt; return o; };
  const copo = (px, z, y) => gira([[.034, 0], [.028, .11], [.0005, .112], [.0005, .109], [.026, .107], [.032, 0]], m.vidro).tap(o => { o.position.set(px, y, z); });
  const talher = (px, z, h, k) => [box(.007, h, .002, m.metal, px, .02, z), k % 3 ? ball(.012, m.metal, px, h + .03, z, 1, 1.5, .35) : box(.014, .045, .002, m.metal, px, h + .005, z)];
  const cw = .37, cd = .44, tx = cw / 2 - .062, low = put(cesto(cw, cd, .12), Array.from({ length: 10 }, (_, i) => prato(.12, i < 3 ? azul : m.branco, -.135 + i * .021, .008, .095)), Array.from({ length: 9 }, (_, i) => prato(.105, i % 4 === 3 ? azul : m.branco, -.13 + i * .023, .008, -.115)), [-1, 1].map(s => box(.003, .13, .2, m.grafite, tx + s * .045, .008, .1)), [0, .1, .2].map(q => box(.093, .13, .003, m.grafite, tx, .008, q)), box(.093, .003, .2, m.grafite, tx, .008, .1), box(.004, .07, .003, m.grafite, tx - .02, .135, .1), box(.004, .07, .003, m.grafite, tx + .02, .135, .1), box(.044, .006, .008, m.grafite, tx, .203, .1), Array.from({ length: 10 }, (_, i) => talher(tx + (i % 3 - 1) * .026, .022 + Math.floor(i / 3) * .046 + i % 2 * .008, .15 + i * 7 % 5 * .008, i)), [-1, 1].flatMap(s => [-.13, .13].map(z => tube(.014, .006, m.grafite, 0, 0, 0).tap(o => { o.rotation.z = Math.PI / 2; o.position.set(s * (cw / 2 + .006), .006, z); }))));
  const alca = [[.052, .03], [.09, .035], [.14, .036], [.19, .034]].map(([a, v]) => [a, v]);
  const top = put(cesto(cw, cd, .09), tigela(.068, azul, -.1, .012, .14, -.18), tigela(.068, azul, .035, .012, .15, -.12), tigela(.06, m.branco, -.105, .012, -.01, -.15), tigela(.075, m.inox, .1, .01, -.02, -.08), pipe(alca.map(([a, v]) => [.1 - a * .15, v, -.02 - a]), .006, m.inox), [[.14, .1], [.14, .165], [-.12, -.12], [-.045, -.12], [-.12, -.18], [-.045, -.18]].map(([a, z]) => copo(a, z, .006)), box(.1, .003, .3, m.grafite, -cw / 2 + .055, .125, -.04), [0, 1, 2, 3].map(i => [bar([-cw / 2 + .022 + i * .022, .133, -.17], [-cw / 2 + .028 + i * .022, .133, .05], .003, m.metal), ball(.018, i % 2 ? m.preto : m.metal, -cw / 2 + .028 + i * .022, .133, .07, .8, .3, 1.5)]));
  const parts = [{ g: door, at: [x, base, piv], axis: 'x', turn: 1.5 }, { g: low, at: [x, .152, tz + .01], slide: .4, atras: first }, { g: top, at: [x, .5, tz + .01], slide: .3, atras: first }];
  return { still, parts };
};
// Coisas da lavanderia: toalhas dobradas, frascos, cesto e potes de sabão.
const linen = (x, w, y, z, k = 0, tall = .25) => { const m = materials(), n = Math.max(1, Math.floor(w / .19)), c = m.roupa || (m.roupa = ['#d9cfc0', '#a9b0a2', '#efeae1', '#b89c84'].map(v => std(v, .95))); return Array.from({ length: n }, (_, i) => { const X = x + (i - (n - 1) / 2) * w / n, q = (i + k) % 4; return q === 0 ? Array.from({ length: Math.min(4, Math.max(2, Math.floor(tall / .05))) }, (_, j) => box(.16, .042, .19, c[(j + k) % 4], X, y + j * .043, z, .016)) : q === 1 ? [-.04, .04].map((s, j) => [tube(.031, Math.min(.16, tall * .6), j ? m.vaso : m.capu, X + s, y, z, .031, 28), tube(.013, .03, m.preto, X + s, y + Math.min(.16, tall * .6), z, .013, 18)]) : q === 2 ? [box(.165, Math.min(.13, tall * .55), .2, m.nogueira, X, y, z, .02), box(.14, .03, .17, c[2], X, y + Math.min(.13, tall * .55) - .008, z, .012)] : [tube(.05, Math.min(.13, tall * .55), m.branco, X, y, z, .05, 32), tube(.051, .012, m.nogueira, X, y + Math.min(.13, tall * .55), z, .051, 32)]; }); };
// Exaustor retrátil Electrolux DE6RB preto, embutido no armário: 59,8 cm de largura, 21,5 de altura, 30,2 de fundo fechado e 47,2 puxado. x: o meio; y: o fundo do armário; F: a frente das portas. A frente fina corre 17 cm para fora com um filtro junto.
const hood = (x, y, F) => {
  const m = materials(), W = .598, D = .302, back = F - D, long = .19, rear = D - .018 - long, mesh = (w, d, Y, z) => [box(w, .003, d, m.metal, 0, Y, z), Array.from({ length: 24 }, (_, i) => box(.0022, .001, d - .012, m.grafite, (i - 11.5) * w / 24.5, Y - .0008, z)), [-1, 1].map(s => box(w, .004, .006, m.inox, 0, Y - .001, z + s * d / 2))];
  const at = (g, X, Y, Z) => { g.position.set(X, Y, Z); return g; };
  const still = [box(.548, .17, D - .03, m.preto, x, y + .045, back + (D - .03) / 2, .003), box(W, .032, D - .02, m.eletro, x, y + .013, back + (D - .02) / 2), box(W, .013, rear, m.eletro, x, y, back + rear / 2), [-1, 1].map(s => box(.11, .0016, .026, m.ledApagado, x + s * .17, y - .0012, back + rear / 2)), at(put(mesh(.5, .17, .0095, 0)), x, y, back + rear + .09), Array.from({ length: 7 }, (_, i) => box(.15, .002, .008, m.grafite, x, y + .2145, back + .07 + i * .02))];
  const front = put(box(W, .045, .018, m.eletro, 0, 0, -.009, .002), box(W - .01, .01, long, m.eletro, 0, .0005, -.018 - long / 2), at(put(mesh(.48, .14, -.0008, 0)), 0, 0, -.018 - long / 2), box(.05, .003, .026, m.branco, .19, -.004, -.06, .001), box(.0095, .0095, .0005, m.preto, -.252, .018, .0002), box(.046, .0045, .0005, m.preto, -.218, .0205, .0002), box(.014, .002, .0005, m.metal, .272, .014, .0002));
  return { still, part: { g: front, at: [x, y, F], slide: .17 } };
};
// Armários de cima das variações da cozinha. Cada módulo: tipo, começo e fim na largura, base e topo na altura.
// porta e vidro abrem de lado; sobe: abre para cima; prat: prateleira reta; aberto: nicho sem porta; fixo: fechado em cima, sem porta; varal: tubo para pendurar roupa. folga: acabamento nas duas pontas, para a porta não raspar na parede.
function kitchenTop(w, d, h, o, px) {
  const m = materials(), front0 = d / 2 - .009, k0 = d - .02, g = [], parts = [], things = o.roupa ? linen : ware, gap = o.folga || 0;
  for (const [i, M] of o.mod.entries()) {
    const rec = M.recuo || 0, front = front0 - rec, k = k0 - rec, zc = -rec / 2, [t, a, b, p, q = h] = M.p, W = b - a, H = q - p, x = (px(a) + px(b)) / 2, f = m[M.cor || o.cor || 'louro'], back = -d / 2;
    // Prateleirinha estreita no azulejo, em cima da pia: temperos, xícaras e um vasinho, tudo com menos de 12 cm.
    if (t === 'mini') { const D = .13, z = back + .012 + D / 2, Y = p + .02; g.push(box(W, .02, D, f, x, p, z, .001, true)); if (o.roupa) { g.push([0, 1, 2].map(j => [tube(.024, .075, [m.capu, m.vaso, m.branco][j], x - W * .38 + j * .062, Y, z, .024, 24), tube(.009, .022, m.preto, x - W * .38 + j * .062, Y + .075, z, .009, 16)]), box(.09, .03, .06, m.nogueira, x - W * .05, Y, z, .006), box(.07, .02, .045, m.branco, x - W * .05, Y + .03, z, .008), tube(.034, .07, m.branco, x + W * .16, Y, z, .034, 28), tube(.035, .01, m.nogueira, x + W * .16, Y + .07, z, .035, 28), herb(.03, .06, x + W * .38, Y, z)); continue; } g.push(Array.from({ length: 6 }, (_, j) => [tube(.02, .07, m.capu, x - W * .4 + j * .052, Y, z, .02, 24), tube(.021, .012, m.nogueira, x - W * .4 + j * .052, Y + .07, z, .021, 24)]), [0, 1, 2].map(j => tube(.027, .065, j % 2 ? m.grafite : m.branco, x + W * .06 + j * .075, Y, z, .034, 28)), herb(.03, .06, x + W * .4, Y, z)); continue; }
    if (t === 'varal') { const z = -d / 2 + .25; g.push(bar([x - W / 2 + .03, p, z], [x + W / 2 - .03, p, z], .009, m.preto), [-1, 1].map(s => bar([x + s * (W / 2 - .05), p, z], [x + s * (W / 2 - .05), q, z], .006, m.preto)), ['#e9e4da', '#8c98a6', '#c9b8a3'].map((c, j) => { const s = shirt(.56, std(c, .95), 0, 0, 0), r = put(s, box(.38, .01, .01, m.nogueira, 0, -.012, 0), bar([0, 0, 0], [0, .035, 0], .0025, m.metal)); r.rotation.y = Math.PI / 2 - .12 + j * .1; r.position.set(x + (j - 1) * W * .2, p - .036, z); return r; })); continue; }
    if (gap && t !== 'prat') for (const [e, v] of [[gap, gap / 2], [w - gap, w - gap / 2]]) if (Math.abs(a - e) < .001 || Math.abs(b - e) < .001) g.push(box(gap, H, .02, f, px(v), p, front - .02));
    if (t === 'fixo') { g.push(shell(W, H, k, f, x, p, -.01 + zc), box(W - .003, H - .003, MDF, f, x, p + .0015, front, .001)); continue; }
    if (t === 'prat') { const D = M.fundo || .26, z = back + D / 2; g.push(box(W, .03, D, f, x, p, z, .001, true)); if (M.enfeite) { const Y = p + .03, n = M.enfeite; g.push(things(x - W * .22, W * .45, Y, z, n), herb(.045, .13, x + W * .36, Y, z), tube(.03, .15, m.vaso, x + W * .2, Y, z, .018), n % 2 ? lean(box(.17, .24, .014, m.nogueira, x + W * .08, Y, z - .06, .006), -.14) : tube(.045, .09, m.nogueira, x + W * .08, Y, z, .05, 32)); } continue; }
    const X = px, wide = M.larg, cutAt = wide && a + wide[0];
    if (wide) { // vão do exaustor: sem fundo, com a prateleira que segura ele por cima e o recorte da saída de ar; o resto do módulo é armário comum
      const l = cutAt - MDF / 2, c = M.exaustor, in0 = c - .3025, q0 = X((in0 + l) / 2), zz = -.01 + zc, Y = p + .2165, hx = X(c), hz = front + MDF / 2 - .17, hw = .26, hd = .195, z0 = zz - k / 2 + .006, z1 = zz + k / 2, L0 = Math.min(X(in0), X(l)), L1 = Math.max(X(in0), X(l));
      g.push(shell(b - l, H, k, f, X((l + b) / 2), p, zz), box(in0 - a, H, k, f, X((a + in0) / 2), p, zz), box(l - in0, MDF, k, f, q0, p + H - MDF, zz), box(l - in0, H - MDF, .006, f, q0, p, zz - k / 2 + .003));
      g.push(box(hx - hw / 2 - L0, MDF, z1 - z0, m.branco, (L0 + hx - hw / 2) / 2, Y, (z0 + z1) / 2), box(L1 - hx - hw / 2, MDF, z1 - z0, m.branco, (L1 + hx + hw / 2) / 2, Y, (z0 + z1) / 2), box(hw, MDF, hz - hd / 2 - z0, m.branco, hx, Y, (z0 + hz - hd / 2) / 2), box(hw, MDF, z1 - hz - hd / 2, m.branco, hx, Y, (z1 + hz + hd / 2) / 2));
      g.push([[a, c - .3], [c + .3, cutAt - .0015]].map(([s, e]) => box(e - s, .045, MDF, f, X((s + e) / 2), p, front, .001))); const air = hood(hx, p, front + MDF / 2); g.push(air.still); parts.push(air.part);
    } else g.push(shell(W, H, k, f, x, p, -.01 + zc)); const tiers = Math.max(0, Math.round(H / .3) - 1), glass = t === 'vidro' || M.vidro, seen = glass || t === 'aberto';
    for (let j = 1; j <= tiers; j++) g.push(box(W - MDF * 2, glass ? .012 : MDF, k - .04, seen ? f : m.branco, x, p + H * j / (tiers + 1), -.014 + zc));
    if (seen) for (let j = 0; j <= tiers; j++) g.push(things(x, W - .08, p + (j ? H * j / (tiers + 1) + (glass ? .012 : MDF) : MDF), -.02, i + j, H / (tiers + 1) - .04));
    if (glass) g.push(box(W - .06, .005, .01, m.led, x, p + H - MDF - .006, front - .035));
    if (t === 'aberto') continue; const n = M.n || Math.max(1, Math.round(W / .42)), u = W / n, face = m[M.moldura] || f;
    if (t === 'sobe') for (let j = wide ? 2 : 1; j < n; j++) g.push(box(MDF, H - MDF * 2, k - .01, f, wide ? X(a + wide.slice(0, j).reduce((s, v) => s + v, 0)) : x + (j - n / 2) * u, p + MDF, -.01 + zc)); // o pistão de cada porta prende na divisória
    for (let j = 0; j < n; j++) { const u = wide ? wide[j] : W / n, rise = wide && !j ? .047 : 0, H = q - p - rise, c = wide ? X(a + wide.slice(0, j).reduce((s, v) => s + v, 0) + u / 2) : x + (j - (n - 1) / 2) * u, side = n === 1 ? M.lado || 1 : j % 2 ? 1 : -1; if (t !== 'sobe') { parts.push({ ...glass ? glazed(u, H, face, c, p, front, side, M.frisos) : flap(u, H, f, c, p, front, side, true, true), faixa: t }); continue; } const one = glass ? glazed(u, H, face, 0, 0, 0, -1, M.frisos) : flap(u, H, f, 0, 0, 0, -1, true, true); one.g.position.set(-u / 2, -H, 0); parts.push({ g: put(one.g), at: [c, q, front], faixa: rise ? '' : 'sobe', axis: 'x', turn: -1.3, pistoes: [-1, 1].map(s => [[s * (u / 2 - .022), -.14, -.2], [s * (u / 2 - .022), -.13, -.012]]) }); }
  }
  if (o.fogao && !o.mod.some(M => M.exaustor)) { const c = px(o.fogao); g.push(box(.596, .035, d - .08, m[o.coifa] || m.escovado, c, -.036, .02, .003), box(.5, .002, d - .16, m.metal, c, -.038, .02), box(.03, .006, .002, m.preto, c - .22, -.022, d / 2 - .019)); }
  return moving(put(g), parts);
}
// Lixeira de inox de embutir, 24,9 cm: aro, tampa com o rebaixo e o pegador, e o balde pendurado embaixo. A tampa sai no clique; com ela fora, o balde sobe e fica em pé no tampo. tampa e balde: para onde cada um vai; n: a posição da tampa na lista de partes.
const steelBin = (bin, h, cz, n = 0, tampa = [0, 0], balde = [0, 0]) => { const m = materials(), e = m.escovado;
  const spin = (pts, mat) => solid(metric(new T.LatheGeometry(pts.map(p => new T.Vector2(...p)), 72)), mat);
  const still = put(spin([[.1245, 0], [.1243, .0018], [.1225, .003], [.1137, .003]], m.metal), spin([[.1137, .0018], [.1137, -.02]], m.grafite), spin([[.1078, -.019], [.1078, -.24], [.0001, -.24]], m.grafite)); still.position.set(bin, h, cz);
  const lid = put(spin([[.0001, -.0212], [.036, -.0207], [.0505, .0008], [.1123, .0008]], m.metal), spin([[.1123, .0008], [.1121, .0032], [.1115, .0036], [.05, .0036]], e), spin([[.05, .0036], [.048, .0024], [.038, -.017], [.034, -.02], [.004, -.0205]], m.metal), spin([[.006, -.0205], [.0065, -.009], [.0165, -.0045], [.0175, -.001], [.015, .002], [.008, .0038], [.0001, .0042]], m.metal));
  const ring = solid(new T.TorusGeometry(.0985, .0022, 8, 40, Math.PI), m.metal); ring.rotation.x = Math.PI / 2; ring.position.y = .2025;
  const pail = put(spin([[.0001, 0], [.09, 0], [.094, .004], [.102, .194], [.1065, .195], [.1065, .2], [.1, .2], [.0915, .007], [.089, .004], [.0001, .004]], m.balde), ring, [-1, 1].map(q => box(.006, .014, .014, m.metal, q * .0985, .19, 0, .002)));
  return { still, parts: [{ g: lid, at: [bin, h, cz], arc: [tampa[0] - bin, .0213, tampa[1] - cz] }, { g: pail, at: [bin, h - .225, cz], tira: [balde[0] - bin, .2255, balde[1] - cz], atras: n }] }; };
// Micro-ondas de bancada de 20 litros, 44 × 26 × 34 cm, com a porta que abre para a esquerda. face: a frente.
const counterMicro = (x, y, face) => {
  const m = materials(), w = .44, h = .26, d = .34, f = .01, H = h - f, L = x - w / 2, dw = .336, D = .3, cx = L + dw / 2, px = L + dw + (w - dw) / 2, Y = y + f, zc = face - .024 - D / 2;
  const still = [shell(w, H, d - .024, m.eletro, x, Y, face - .024 - (d - .024) / 2), box(w - dw - .002, H, .024, m.preto, px, Y, face - .012, .002), box(.012, H - .004, D, m.preto, L + dw + .004, Y + .002, zc), [-1, 1].flatMap(q => [face - .05, face - d + .05].map(z => tube(.012, f, m.preto, x + q * .18, y, z, .012, 16))),
    box(dw - .04, H - .04, .003, m.branco, cx, Y + .02, face - .024 - D), [0, H - .046].map(v => box(dw - .04, .006, D, m.branco, cx, Y + .02 + v, zc)), [-1, 1].map(s => box(.004, H - .04, D, m.branco, cx + s * (dw / 2 - .02), Y + .02, zc)), tube(.123, .005, m.cristal, cx, Y + .034, zc, .127, 48),
    box(.05, .016, .001, m.teclaOn, px, Y + H - .05, face + .0004), [0, 1, 2, 3].flatMap(i => [-1, 0, 1].map(j => box(.014, .009, .001, m.metal, px + j * .022, Y + .04 + i * .026, face + .0004)))];
  const door = put(box(dw - .002, H, .024, m.eletro, dw / 2, 0, 0, .002), box(dw - .075, H - .055, .002, m.brilho, dw / 2 - .017, .0275, .0122), box(dw - .115, H - .095, .001, m.tela, dw / 2 - .017, .0475, .0134), bar([dw - .024, .03, .04], [dw - .024, H - .03, .04], .007, m.escovado), [.045, H - .045].map(v => bar([dw - .024, v, .01], [dw - .024, v, .04], .005, m.escovado)));
  return { still, part: { g: door, at: [L, Y, face - .012], axis: 'y', turn: -1.5 } };
};
// Cafeteira (x, z) e bandeja com duas xícaras (X, Z), em cima de uma bancada na altura h.
const coffee = (x, h, z, X, Z, fundo) => { const m = materials(), e = m.escovado; return [box(.19, .03, .28, m.preto, x, h, z, .008), box(.19, .29, .12, m.eletro, x, h + .03, z - .08, .012), box(.19, .09, .26, m.eletro, x, h + .23, z - .01, .014), box(.15, .006, .1, e, x, h + .03, z + .075, .002), tube(.022, .03, e, x, h + .2, z + .06, .026, 28), box(.12, .012, .002, m.preto, x, h + .285, z + .1205, .001), tube(.03, .055, m.branco, x, h + .036, z + .07, .036, 28), box(fundo ? .16 : .26, .012, fundo ? .26 : .18, m.nogueira, X, h, Z, .006), [-.06, .06].map(q => fundo ? [X, Z + q] : [X + q, Z]).map(([a, b]) => [tube(.052, .006, m.branco, a, h + .012, b, .056, 32), tube(.027, .05, m.branco, a, h + .018, b, .036, 28), tube(.032, .002, m.terra, a, h + .06, b, .032, 24)])]; };
function corner(w, d, h, o) {
  const m = materials(), f = m[o.frente] || m.capu, y = .1, F = h - .123, D = d - .045, z = d / 2 - .034, back = -d / 2, face = d / 2 - .045, W = w - MDF * 2, mid = (back + face) / 2, g = [box(w, .1, d - .08, m.alvenaria, 0, 0, -.04), shell(w, h - .12, D, f, 0, y, -.0225), box(w, .02, d, m.quartzo, 0, h - .02)];
  const top = .555; g.push(box(W, MDF, D - .012, m.branco, 0, top, -.0195));
  // Formas e tábuas em pé, de frente para a porta, uma atrás da outra.
  [[.28, .4, m.aco], [.27, .37, m.grafite], [.28, .39, m.metal], [.25, .36, m.nogueira], [.26, .33, m.aco], [.22, .3, m.louro]].forEach(([a, b, c], i) => { const q = back + .03 + i * .032, wood = i === 3 || i === 5; g.push(box(a, b, wood ? .016 : .004, c, 0, y + MDF + .001, q, wood ? .006 : .0015)); if (!wood) g.push([-1, 1].map(s => box(.004, b, .02, c, s * (a / 2 - .002), y + MDF + .001, q + .01)), [0, b - .004].map(v => box(a, .004, .02, c, 0, y + MDF + .001 + v, q + .01))); });
  g.push([.05, .15].map(q => [-.1, 0, .1].map((x, i) => [0, 1, 2].map(j => tube(.026, .03, [m.vaso, m.branco, m.capu][i], x, top + MDF + j * .02, face - q, .042, 28)))));
  return moving(put(g), [{ ...flap(w, F, f, 0, y, z, -1, false, true), turn: -1.5 }]);
}
// Portas lado a lado, com fresta entre elas.
function doors(n, w, h, z, y, mat, pull, m) {
  const k = w / n, out = [];
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + k * (i + .5); out.push(box(k - .006, h - .006, .018, mat, x, y + .003, z, .003));
    if (pull) out.push(box(.008, Math.min(.5, h * .4), .016, m.preto, x + (i % 2 ? -1 : 1) * (k / 2 - .035), y + (pull === 'alto' ? h - Math.min(.5, h * .4) - .06 : h * .5 - Math.min(.5, h * .4) / 2), z + .016, .003));
  }
  return out;
}

// Placa com um vão retangular: vão = largura, altura, base do vão
export function cutout(w, h, hole) {
  const s = new T.Shape([[-w / 2, 0], [w / 2, 0], [w / 2, h], [-w / 2, h]].map(p => new T.Vector2(...p))); if (!hole) return s; const [a, b, y, c = 0] = hole; s.holes.push(new T.Path([[c - a / 2, y], [c - a / 2, y + b], [c + a / 2, y + b], [c + a / 2, y]].map(p => new T.Vector2(...p)))); return s;
}

// Folha da porta de correr, com puxador embutido (concha) dos dois lados, a 1 m do chão. x: centro do puxador a partir do meio da folha.
export const SLAB = .77;
export function slab(h, x) {
  const m = materials(), t = .035, a = .044, b = .17, f = .007, y = 1 - b / 2, s = new T.Shape([[-SLAB / 2, 0], [SLAB / 2, 0], [SLAB / 2, h], [-SLAB / 2, h]].map(p => new T.Vector2(...p)));
  s.holes.push(new T.Path([[x - a / 2, y], [x - a / 2, y + b], [x + a / 2, y + b], [x + a / 2, y]].map(p => new T.Vector2(...p))));
  const leaf = solid(new T.ExtrudeGeometry(s, { depth: t, bevelEnabled: false }), m.branco), g = [leaf, box(a, b, .007, m.preto, x, y, 0)]; leaf.position.z = -t / 2;
  // A moldura atravessa a folha e forra o vão por dentro.
  for (const q of [-1, 1]) g.push(box(f, b + f, t + .005, m.preto, x + q * a / 2, y - f / 2, 0), box(a, f, t + .005, m.preto, x, (q > 0 ? y + b : y) - f / 2, 0));
  return put(g);
}
// Mão francesa de aço embaixo do tampo, presa na parede de trás: braço de cima, haste na parede e a escora.
function bracket(d, h, x) {
  const m = materials().preto, l = d - .1, e = .025, y = h - .032, z = -d / 2, a = [z + .012, y - .27], b = [z + l * .72, y - e], w = box(.03, .02, Math.hypot(b[0] - a[0], b[1] - a[1]), m, 0, 0, 0, .002);
  w.position.set(x, (a[1] + b[1]) / 2, (a[0] + b[0]) / 2); w.rotation.x = -Math.atan2(b[1] - a[1], b[0] - a[0]);
  return [box(.03, e, l, m, x, y - e, z + l / 2, .002), box(.03, .3, e, m, x, y - .3, z + e / 2, .002), w];
}

// Vaso de vidro com flores secas.
const flores = (x, h) => {
    const m = materials(), g = [], tones = ['#5a2430', '#6e2f3a', '#43292b', '#8a6638', '#664330', '#3d3a34'].map(c => std(c, .9)); g.push(tube(.056, .17, m.vidro, x, h, 0, .062, 32), tube(.052, .01, m.vidro, x, h, 0, .052, 24));
    for (let i = 0; i < 34; i++) { const a = i * 2.4, k = .05 + Math.sqrt(rnd()) * .15, top = .3 + rnd() * .17 - k * .35, c = tones[i % 6], p = [x + Math.cos(a) * .02, h + .02, Math.sin(a) * .02], e = [x + Math.cos(a) * k, h + top, Math.sin(a) * k], on = f => p.map((v, j) => v + (e[j] - v) * f); g.push(bar(p, e, .0016, tones[5])); for (let j = 0; j < 9; j++) { const v = on(.58 + j * .05), b = new T.Mesh(new T.SphereGeometry(1, 5, 4), c), z = i % 3 ? .0065 : .01; b.castShadow = true; b.scale.set(z, z * 1.5, z); b.position.set(v[0] + (rnd() - .5) * .026, v[1], v[2] + (rnd() - .5) * .026); g.push(b); } }
  return g;
};
// Pedaço de anel em volta do assento: encosto curvo, com as duas pontas arredondadas. half: abertura para cada lado, a partir do meio das costas.
const arco = (r, y0, y1, t, half, mat, z = 0) => { const p = oval(t, y1 - y0, t * .48, 5).map(([x, y]) => new T.Vector2(r + x, (y0 + y1) / 2 + y)); p.push(p[0].clone()); const o = solid(metric(new T.LatheGeometry(p, 40, Math.PI - half, half * 2)), mat); o.position.z = z; return [o, [-1, 1].map(s => { const a = Math.PI + s * half; return ball(t / 2, mat, Math.sin(a) * r, (y0 + y1) / 2, Math.cos(a) * r + z, 1, (y1 - y0) / t * .985, 1); })]; };
/* ---------- catálogo ---------- */
// w: largura, d: fundo, h: altura, o: opções, px: metros a partir da ponta esquerda (ou de cima) da planta
// PS5 Slim Digital deitado, em tamanho real: 35,8 x 21,6 x 8 cm, frente para +z. Placas brancas em onda, cortadas na diagonal, e miolo preto com grade de ar atrás.
function playstation() {
  const L = .358, D = .216, base = PS5.pe / 100, mid = base + .04, white = std('#f3f3f1', .42), black = std('#121315', .5), gloss = std('#08090b', .12), blue = std('#3b6cff', .4), g = [];
  const lift = x => { const t = x / L + .5; return .0315 + .0085 * Math.pow(t, 2.4) + .0035 * Math.pow(1 - t, 3); }, cut = z => .049 - .047 * (z / D);
  const plate = (side, part) => {
    const nx = 26, nz = 20, P = [], I = [], n = (nx + 1) * (nz + 1), R = .014, inset = z => { const k = Math.max(0, Math.abs(z) - (D / 2 - R)); return R - Math.sqrt(Math.max(0, R * R - k * k)); };
    for (const low of [0, 1]) for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const z = (j / nz - .5) * D, a = part ? cut(z) + .0016 : -L / 2 + inset(z), b = part ? L / 2 - inset(z) : cut(z) - .0016, x = a + (b - a) * i / nx, edge = Math.pow(Math.abs(z) / (D / 2), 6) * .0035; P.push(x, mid + side * (lift(x) - edge - low * .0045), z); }
    const tri = (a, b, c, d) => side > 0 ? I.push(a, b, c, a, c, d) : I.push(a, c, b, a, d, c), id = (i, j, l) => l * n + j * (nx + 1) + i;
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { tri(id(i, j, 0), id(i, j + 1, 0), id(i + 1, j + 1, 0), id(i + 1, j, 0)); tri(id(i, j, 1), id(i + 1, j, 1), id(i + 1, j + 1, 1), id(i, j + 1, 1)); }
    for (let i = 0; i < nx; i++) { tri(id(i, nz, 0), id(i, nz, 1), id(i + 1, nz, 1), id(i + 1, nz, 0)); tri(id(i, 0, 1), id(i, 0, 0), id(i + 1, 0, 0), id(i + 1, 0, 1)); } for (let j = 0; j < nz; j++) { tri(id(nx, j, 0), id(nx, j + 1, 0), id(nx, j + 1, 1), id(nx, j, 1)); tri(id(0, j, 1), id(0, j + 1, 1), id(0, j + 1, 0), id(0, j, 0)); }
    const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(new Float32Array(P), 3)); geo.setAttribute('uv', new T.BufferAttribute(new Float32Array(P.length / 3 * 2), 2)); geo.setIndex(I); geo.computeVertexNormals(); return solid(geo, white);
  };
  for (const side of [1, -1]) for (const part of [0, 1]) g.push(plate(side, part));
  // Miolo: acompanha a onda das placas. k encolhe a altura; a faixa brilhante da frente é uma segunda peça, mais baixa e mais à frente.
  const core = (k, z0, z1, mat, x0, x1) => { const s = new T.Shape(), n = 18, X = i => x0 + (x1 - x0) * i / n; s.moveTo(X(0), -lift(X(0)) * k); for (let i = 1; i <= n; i++) s.lineTo(X(i), -lift(X(i)) * k); for (let i = n; i >= 0; i--) s.lineTo(X(i), lift(X(i)) * k); const e = solid(metric(new T.ExtrudeGeometry(s, { depth: z1 - z0, bevelEnabled: false })), mat); e.position.set(0, mid, z0); return e; };
  g.push(core(.86, -.092, .09, black, -.172, .165), core(.5, .088, .0985, gloss, -.172, .168), core(.56, .088, .0945, blue, -.172, .168));
  for (const x of [-.052, -.03]) g.push(box(.0095, .0035, .002, std('#3a3c40', .4), x, mid - .0018, .0985, .0008)); g.push(box(.016, .0022, .002, std('#8d9096', .4), -.105, mid - .0011, .0985, .0008));
  for (let i = 0; i < 34; i++) { const x = -.165 + i * .0098; g.push(box(.0022, lift(x) * 1.6, .009, black, x, mid - lift(x) * .8, -.0955)); } for (let i = 0; i < 16; i++) g.push(box(.008, lift(.17) * 1.6, .0022, black, .168, mid - lift(.17) * .8, -.082 + i * .0106));
  for (const x of [-.11, .1]) g.push(box(.03, base + .006, .12, black, x, 0, 0, .002)); return put(g);
}
// Controle DualSense em tamanho real: 16 x 10,6 x 6,6 cm, apoiado na mesa, com as alças para +z.
function dualsense() {
  const white = std('#f3f3f1', .45), black = std('#17181b', .5), grey = std('#c9ccd1', .5), blue = std('#3b6cff', .4), both = p => [...p, ...p.filter(v => v[0]).reverse().map(([x, y]) => [-x, y])];
  const slab = (pts, w, d, y, t, bevel, mat, cz = 0) => { const s = new T.Shape(); outline(pts, w - bevel * 2, d - bevel * 2, 8).forEach(([x, v], i) => i ? s.lineTo(x, v) : s.moveTo(x, v)); const geo = new T.ExtrudeGeometry(s, { depth: t - bevel * 2, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 5, steps: 1 }); geo.rotateX(-Math.PI / 2); const e = solid(metric(geo), mat); e.position.set(0, y + bevel, cz); return e; };
  const body = both([[0, 46], [30, 47], [56, 46], [70, 36], [78, 8], [80, -28], [74, -54], [62, -57], [52, -44], [42, -20], [30, -12], [0, -12]]), heart = both([[0, 14], [22, 14], [36, 8], [44, -4], [47, -22], [39, -26], [31, -19], [0, -18]]);
  const y = .043, g = [slab(body, .16, .106, .008, .036, .0125, white), slab(heart, .098, .042, .012, .0335, .004, black, .008), slab(both([[0, 14], [28, 14], [30, 6], [25, -12], [0, -13]]), .062, .03, y - .004, .0055, .0022, white, -.028)];
  for (const s of [-1, 1]) { g.push(tube(.0125, .003, black, s * .026, y + .001, .012), tube(.0055, .012, black, s * .026, y, .012), tube(.0095, .005, black, s * .026, y + .012, .012, .0088), box(.0022, .0015, .028, blue, s * .0335, y + .0003, -.028, .0005), box(.034, .016, .014, black, s * .052, .02, -.047, .005)); }
  for (const [x, z] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) { g.push(box(x ? .0085 : .0068, .0022, x ? .0068 : .0085, grey, -.052 + x * .0088, y, -.021 + z * .0088, .001), tube(.0046, .0024, grey, .052 + x * .0098, y, -.021 + z * .0098, .0044, 20)); }
  g.push(box(.014, .002, .004, grey, 0, y + .001, .006, .001), box(.05, .01, .05, white, 0, 0, -.012, .004)); return put(g);
}

// Suporte de mesa para dois controles: base fina, dois blocos inclinados (o de trás mais alto) e dois braços atrás de cada um. A origem é o meio do controle da frente.
function controllers() {
  const m = std('#f1f1ef', .6), g = [], a = .9, plate = (pts, w, x, e) => { const s = new T.Shape(); pts.forEach(([z, y], i) => i ? s.lineTo(-z, y) : s.moveTo(-z, y)); const geo = new T.ExtrudeGeometry(s, { depth: w - e * 2, bevelEnabled: true, bevelSize: e, bevelThickness: e, bevelOffset: -e, bevelSegments: 4 }); geo.translate(0, 0, e - w / 2); geo.rotateY(Math.PI / 2); const q = solid(metric(geo), m); q.position.x = x; return q; };
  const s = new T.Shape(), n = 72, q = v => Math.sign(v) * Math.abs(v) ** .36; for (let i = 0; i < n; i++) { const k = i / n * Math.PI * 2, z = q(Math.sin(k)) * .087, x = q(Math.cos(k)) * (.05 - z * .05); i ? s.lineTo(x, z) : s.moveTo(x, z); }
  const base = new T.ExtrudeGeometry(s, { depth: .003, bevelEnabled: true, bevelSize: .0015, bevelThickness: .0015, bevelSegments: 3 }); base.rotateX(-Math.PI / 2); base.translate(0, .0015, -.031); g.push(solid(metric(base), m));
  for (const [z, up] of [[0, 0], [-.085, .036]]) {
    const top = .049 + up; g.push(plate([[z + .01, .004], [z + .052, .004], [z + .04, top], [z - .002, top]], .056, 0, .003));
    for (const x of [-.021, .021]) g.push(plate([[z + .006, top - .003], [z - .0144, .073 + up], [z - .026, .069 + up], [z - .013, .034 + up], [z - .024, .004], [z - .01, .004], [z - .001, .024 + up]], .006, x, .001));
    const c = dualsense(); c.rotation.x = a; c.position.set(0, .058 + up, z); g.push(c);
  }
  return put(g);
}

// Pintura do capacete vista de cima e aberta como um disco: o topo no meio, a borda de baixo na volta, a frente para baixo e o lado esquerdo de quem usa para a direita.
const HELMETS = {
  // Preto fosco, com três adesivos de alien do lado esquerdo e atrás.
  preto: { casco: '#2c2d31', brilho: .42, peca: '#212226', pinta(g, k) {
    k.word('RACE TECH', 60, .93, .05, '#3a3c40'); k.word('RACE TECH', -60, .93, .05, '#3a3c40'); k.swirl('#55585d');
    const alien = (x, y, s, r, fire) => { g.save(); g.translate(x, y); g.rotate(r); g.scale(s, s); for (const edge of [1, 0]) {
      const f = (c, draw, wide = 0) => { g.beginPath(); draw(); g.fillStyle = g.strokeStyle = edge ? '#f4f4f0' : c; g.lineJoin = g.lineCap = 'round'; if (wide || edge) { g.lineWidth = wide + (edge ? .22 : 0); g.stroke(); } if (!wide) g.fill(); };
      if (fire) f('#d8321f', () => { g.moveTo(-.55, -.6); g.lineTo(-.75, .3); g.lineTo(-.55, 1.5); g.lineTo(0, 1.8); g.lineTo(.55, 1.5); g.lineTo(.75, .3); g.lineTo(.55, -.6); g.closePath(); });
      f('#17181a', () => g.ellipse(0, .72, .36, .5, 0, 0, 7)); f(fire ? '#7b3fc4' : '#17181a', () => g.rect(-.3, .9, .6, .45)); f('#7ed321', () => { g.moveTo(-.16, 1.4); g.lineTo(-.2, 1.56); g.moveTo(.16, 1.4); g.lineTo(.2, 1.56); }, .2);
      f(fire ? '#7ed321' : '#17181a', () => { g.moveTo(.28, .5); g.quadraticCurveTo(.85, .35, .8, -.1); }, .2); f('#7ed321', () => { g.moveTo(.8, -.12); g.lineTo(.72, -.42); g.moveTo(.8, -.12); g.lineTo(.92, -.42); }, .12);
      f('#7ed321', () => { g.moveTo(-.3, -.5); g.quadraticCurveTo(-.4, -.95, -.6, -.85); g.moveTo(.3, -.5); g.quadraticCurveTo(.4, -.95, .55, -.9); }, .08); f('#8ce02a', () => g.ellipse(0, -.1, .56, .52, 0, 0, 7));
      if (!edge) { f('#20242e', () => g.ellipse(-.24, -.04, .15, .23, .5, 0, 7)); f('#20242e', () => g.ellipse(.24, -.04, .15, .23, -.5, 0, 7)); f('#3c7a10', () => { g.moveTo(-.09, .27); g.quadraticCurveTo(0, .33, .09, .27); }, .04); }
    } g.restore(); };
    alien(...k.at(92, .37), .115, Math.PI - .15); alien(...k.at(172, .16), .1, Math.PI + .1, true); k.word('ALIEN', 168, .7, .1, '#8ce02a', '#f4f4f0');
  } },
  // Pink, salmão, branco e preto, brilhante.
  rosa: { casco: '#ece7df', brilho: .16, peca: '#1a1b1f', pinta(g, k) {
    const poly = (c, p) => { g.fillStyle = c; g.beginPath(); p.forEach(([x, y]) => g.lineTo(x, y)); g.closePath(); g.fill(); }, line = (c, w, p) => { g.strokeStyle = c; g.lineWidth = w; g.lineCap = 'butt'; g.lineJoin = 'miter'; g.beginPath(); p.forEach(([x, y]) => g.lineTo(x, y)); g.stroke(); }, ink = '#1a1b1f', pink = '#e3107f', salmon = '#ec7f84', plum = '#6d2c91';
    // Atrás e embaixo: preto com pontas em pink.
    poly(ink, [[-1, -.32], [-.42, -.5], [0, -.62], [.42, -.5], [1, -.32], [1, -1], [-1, -1]]); for (const s of [-1, 1]) { poly(pink, [[s * .2, -.72], [s * .62, -.52], [s * .8, -.56], [s * .4, -.9]]); poly('#ece7df', [[s * .12, -.6], [s * .5, -.5], [s * .44, -.56], [s * .14, -.68]]); }
    // Lado direito: preto com três riscos brancos e uma faixa salmão.
    poly(ink, [[-.2, .3], [-.06, -.4], [-.34, -.5], [-.62, -.3], [-.6, .16]]); for (const i of [0, 1, 2]) line('#ece7df', .022, [[-.27 - i * .045, .24 - i * .02], [-.2 - i * .045, -.36 + i * .02]]); poly(salmon, [[-.43, .2], [-.38, -.3], [-.58, -.22], [-.57, .12]]);
    // Lado esquerdo: salmão com riscos brancos e letras roxas.
    poly(salmon, [[.3, .42], [.31, .06], [.62, -.02], [.6, .3], [.48, .5]]); for (const i of [0, 1, 2]) line('#ece7df', .028, [[.36 + i * .075, .0], [.5 + i * .075, .3]]);
    g.save(); g.translate(.41, -.17); g.rotate(-1.35); for (const [x, y, a, b] of [[-.14, -.1, .03, .1], [-.14, -.03, .11, .03], [-.06, -.1, .03, .1], [0, -.1, .03, .1], [.05, -.1, .03, .1], [.05, -.03, .1, .03], [.13, -.1, .03, .1], [-.13, .03, .03, .1], [-.13, .1, .1, .03], [-.05, .03, .03, .1], [.02, .03, .12, .03], [.02, .03, .03, .1], [.11, .03, .03, .06]]) { g.fillStyle = plum; g.fillRect(x, y, a, b); } g.restore();
    poly('#e8344a', [[.3, -.36], [.4, -.4], [.36, -.33], [.46, -.36], [.4, -.29], [.3, -.31]]); g.save(); g.translate(.5, .33); g.rotate(-1); g.fillStyle = plum; g.font = 'italic 900 .11px Arial'; g.scale(.01, .01); g.font = 'italic 900 11px Arial'; g.fillText('R', -4, 4); g.restore();
    // Correntes: elos pretos numa faixa branca, dos dois lados do topo.
    for (const s of [-1, 1]) { line('#ece7df', .15, [[s * .25, .5], [s * .1, -.52]]); for (let i = 0; i < 9; i++) { const y = .36 - i * .092, x = s * (.23 - (.36 - y) * .147); line(ink, .03, [[x - s * .045, y + .03], [x - s * .045, y - .012], [x + s * .04, y - .012], [x + s * .04, y - .05]]); } }
    // Testa em pink, com a ponta para o topo.
    poly('#ece7df', [[-.56, .6], [-.42, .1], [-.18, .06], [0, -.07], [.18, .06], [.32, .14], [.52, .6]]); poly(pink, [[-.62, .62], [-.37, .18], [-.19, .13], [0, .01], [.19, .13], [.32, .21], [.46, .62]]);
    k.swirl(ink); for (const s of [-1, 1]) line(ink, .028, [[s * .2, .3], [s * .27, .3], [s * .25, .37]]);
    // Queixo: preto na frente, painel branco com riscos nos lados.
    k.ring(ink, -40, 40, .72, 1.02); for (const s of [-1, 1]) { k.ring('#ece7df', s * 40, s * 88, .76, 1.02); for (let i = 0; i < 5; i++) k.ring(ink, s * (44 + i * 7), s * (48 + i * 7), .84 + i % 2 * .04, .93 + i % 2 * .03); k.ring(ink, s * 88, s * 132, .74, 1.02); k.word('RACE TECH', s * 104, .87, .055, '#ece7df'); }
  } }
};
const skins = {};
// Capacete fechado, frente para +z, com a base em y = 0. w, h, l: largura, altura e comprimento.
function helmet(w, h, l, kind) {
  const look = HELMETS[kind], rad = Math.PI / 180, ease = x => (x = Math.min(1, Math.max(0, x)), x * x * (3 - 2 * x));
  if (!skins[kind]) {
    const flat = (N, draw) => { const m = paint(N, N, g => { g.fillStyle = look.casco; g.fillRect(0, 0, N, N); g.save(); g.translate(N / 2, N / 2); g.scale(N * .48, N * .48); draw(g); g.restore(); }); m.wrapS = m.wrapT = T.ClampToEdgeWrapping; return m; };
    const shell = mapped(flat(1024, g => {
      const at = (a, r) => [r * Math.sin(a * rad), r * Math.cos(a * rad)], ring = (c, a, b, r, R) => { g.fillStyle = c; g.beginPath(); const [p, q] = [90 - Math.max(a, b), 90 - Math.min(a, b)]; g.arc(0, 0, R, p * rad, q * rad); g.arc(0, 0, r, q * rad, p * rad, true); g.closePath(); g.fill(); };
      const word = (s, a, r, size, c, edge) => { g.save(); g.translate(...at(a, r)); g.rotate(-a * rad); g.scale(size / 100, size / 100); g.font = '900 100px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; if (edge) { g.lineWidth = 34; g.lineJoin = 'round'; g.strokeStyle = edge; g.strokeText(s, 0, 0); } g.fillStyle = c; g.fillText(s, 0, 0); g.restore(); };
      const swirl = c => { g.strokeStyle = c; g.lineWidth = .02; g.lineCap = 'round'; g.beginPath(); g.arc(0, .33, .035, 2.6, 7.4); g.stroke(); g.beginPath(); g.arc(.004, .335, .013, 3, 7); g.stroke(); };
      look.pinta(g, { at, ring, word, swirl });
      const pill = (a, b, r, R) => { g.strokeStyle = '#f2f2ee'; g.lineWidth = .045; g.lineCap = 'round'; g.beginPath(); for (let i = 0; i <= 12; i++) g.lineTo(...at(a + (b - a) * i / 12, r + (R - r) * i / 12)); g.stroke(); }; pill(-15, 15, .425, .425); pill(56, 80, .84, .75); pill(-56, -80, .84, .75);
    }), look.brilho);
    // Viseira transparente: por ela se vê o forro escuro; o brilho vem do acabamento.
    const visor = mapped(paint(1024, 512, (g, W, H) => {
      g.fillStyle = '#2b2a2c'; g.fillRect(0, 0, W, H); const hole = new Path2D(); hole.roundRect(W * .13, H * .2, W * .74, H * .66, 70); g.fillStyle = '#100f11'; g.fill(hole); g.save(); g.clip(hole);
      for (const s of [0, 1]) { const x = s ? W * .8 : W * .2, k = g.createRadialGradient(x, H * .75, 10, x, H * .75, 170); k.addColorStop(0, '#5b5a5d'); k.addColorStop(1, 'rgba(40,39,42,0)'); g.fillStyle = k; g.fillRect(0, 0, W, H); } g.restore();
      g.strokeStyle = '#77787c'; g.lineWidth = 5; g.stroke(hole); g.strokeStyle = '#a9acb1'; g.lineWidth = 9; g.strokeRect(0, 0, W, H); for (const x of [W * .065, W * .935]) { g.strokeStyle = '#8b8d92'; g.lineWidth = 5; g.beginPath(); g.ellipse(x, H * .5, 22, 44, 0, 0, 7); g.stroke(); g.fillStyle = '#17171a'; g.fill(); }
    }), .07); visor.map.wrapS = visor.map.wrapT = T.ClampToEdgeWrapping;
    skins[kind] = { shell, visor, trim: std(look.peca, .5), black: std('#121215', .8) };
  }
  const { shell, visor, trim, black } = skins[kind], g = [];
  // Ponto do casco: a é a volta em graus (0 na frente), r vai do topo (0) à borda de baixo (1).
  const raw = (a, r) => {
    let y, F, B, W; if (r <= .55) { const p = (1 - r / .55) * Math.PI / 2, c = Math.cos(p); y = .5 + .5 * Math.sin(p); F = .43 * c; B = .5 * c; W = .5 * c; } else { const q = (r - .55) / .45; y = .5 * (1 - q); F = .43 + .07 * ease(q / .7) - .025 * ease((q - .7) / .3); B = .5 - .14 * q ** 1.7; W = .5 - .09 * q * q; }
    const s = Math.sin(a * rad), c = Math.cos(a * rad); return new T.Vector3(w * W * s, h * y, l * (c > 0 ? F : B) * c);
  };
  const normal = (a, r) => { if (r < .004) return new T.Vector3(0, 1, 0); const u = raw(a + .4, r).sub(raw(a - .4, r)), v = raw(a, Math.min(1, r + .003)).sub(raw(a, r - .003)); return v.cross(u).normalize(); };
  const at = (a, r, o) => o ? raw(a, r).addScaledVector(normal(a, r), o) : raw(a, r), height = t => t >= .5 ? .55 * (1 - Math.asin(Math.min(1, (t - .5) * 2)) / (Math.PI / 2)) : .55 + .45 * (1 - t * 2);
  // Folha de nx × ny quadradinhos; point diz onde fica cada canto: volta, altura no disco, relevo e lugar no desenho.
  const sheet = (nx, ny, point, mat, own) => { const P = [], N = [], V = [], I = []; for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const [a, r, o, u, v] = point(i / nx, j / ny); P.push(...at(a, r, o).toArray()); N.push(...normal(a, r).toArray()); V.push(u, v); } for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const k = j * (nx + 1) + i, m = k + nx + 1; I.push(k, m, m + 1, k, m + 1, k + 1); } const q = new T.BufferGeometry(); q.setAttribute('position', new T.BufferAttribute(new Float32Array(P), 3)); q.setAttribute('normal', new T.BufferAttribute(new Float32Array(N), 3)); q.setAttribute('uv', new T.BufferAttribute(new Float32Array(V), 2)); q.setIndex(I); if (own) q.computeVertexNormals(); return solid(q, mat); };
  g.push(sheet(80, 46, (u, v) => { const a = u * 360 - 180; return [a, v, 0, .5 + .48 * v * Math.sin(a * rad), .5 - .48 * v * Math.cos(a * rad)]; }, shell));
  const pane = (wide, grow, o, mat) => g.push(sheet(56, 14, (u, v) => { const x = Math.min(1, Math.abs(u * 2 - 1)), a = (u * 2 - 1) * wide, lo = .2 + .23 * x * x - grow, hi = .635 - .03 * x + grow, m = (lo + hi) / 2, k = Math.max(.02, (1 - x ** 7) ** .5); return [a, height(m + (hi - lo) / 2 * k * (1 - v * 2)), o * (v > 0 && v < 1 && x < 1 ? 1 : .3), u, 1 - v]; }, mat, true));
  pane(99, .018, .003, black); pane(96, 0, .0065, visor);
  // Peças em relevo: entradas de ar na frente e o aerofólio atrás. Cantos no disco (x para a esquerda de quem usa, y para a frente).
  const piece = (c, o, mat, n = 14) => g.push(sheet(n, n, (u, v) => { const q = [0, 1].map(k => (c[0][k] * (1 - u) + c[1][k] * u) * (1 - v) + (c[3][k] * (1 - u) + c[2][k] * u) * v), e = ease(Math.min(u, 1 - u, v, 1 - v) * 6); return [Math.atan2(q[0], q[1]) / rad, Math.hypot(...q), .0008 + o * e, u, v]; }, mat, true));
  for (const s of [-1, 1]) { const p = c => s > 0 ? c : [c[1], c[0], c[3], c[2]].map(([x, y]) => [-x, y]); piece(p([[.12, .1], [.22, .08], [.29, .27], [.19, .3]]), .006, trim); piece(p([[.17, .24], [.29, .22], [.24, .42], [.22, .42]]), .005, trim); piece(p([[.1, -.36], [.13, -.52], [.62, -.5], [.6, -.44]]), .008, trim); }
  piece([[-.15, -.5], [.15, -.5], [.13, -.33], [-.13, -.33]], .011, trim); piece([[-.1, -.37], [.1, -.37], [.09, -.345], [-.09, -.345]], .012, black, 8);
  // Queixo: a entrada de ar e a borracha da borda; por baixo, a abertura do pescoço.
  g.push(sheet(16, 6, (u, v) => [u * 44 - 22, .82 + v * .1, .004 * ease(Math.min(u, 1 - u, v, 1 - v) * 5), u, v], trim, true));
  const edge = Array.from({ length: 48 }, (_, i) => at(i * 7.5, 1, 0).toArray()), tubeRim = new T.TubeGeometry(new T.CatmullRomCurve3(edge.map(p => new T.Vector3(...p)), true), 96, .005, 8, true); g.push(solid(tubeRim, black));
  const lining = tube(1, .001, black, 0, .035); lining.scale.set(w * .4, 1, l * .4); g.push(lining); return put(g);
}

export const catalog = {
  // Capacete pendurado no suporte de parede (Strimtech, preto), como nas fotos de quem comprou: a abertura do pescoço fica virada para a parede, a nuca engancha no V do suporte
  // e o queixo encosta na parede, embaixo. O topo aponta para fora e a viseira para o chão. O anúncio não traz as medidas do suporte: são supostas (12 cm de altura).
  capacete(w, d, h, o) {
    const m = materials(), black = std('#17181a', .7), back = -d / 2, H = .26, l = .4, c = helmet(w, H, l, o.modelo), low = .294, k = .75;
    c.rotation.x = 94 * Math.PI / 180; c.position.set(0, .2, back + .019);
    const from = [.02, .03], to = [.1, .095], r = .018, turn = Math.atan2(to[1] - from[1], to[0] - from[0]), s = new T.Shape(); s.absarc(to[0], to[1], r, turn - Math.PI / 2, turn + Math.PI / 2, false); s.absarc(from[0], from[1], r, turn + Math.PI / 2, turn + Math.PI * 1.5, false); s.closePath();
    for (const [x, y, q] of [[...to, .011], [...from, .01]]) { const p = new T.Path(); p.absarc(x, y, q, 0, Math.PI * 2, true); s.holes.push(p); }
    const geo = new T.ExtrudeGeometry(s, { depth: .026, bevelEnabled: false, curveSegments: 20 }); geo.translate(0, 0, -.013); geo.rotateY(-Math.PI / 2); geo.scale(1, k, k); geo.translate(0, low, back);
    return put(c, box(.026, .12, .008, black, 0, low, back + .004, .001), solid(geo, black), box(.026, .006, .03, black, 0, low + .012, back + .045, .001), [.01, .11].map(y => { const q = tube(.004, .002, m.metal); q.rotation.x = Math.PI / 2; q.position.set(0, low + y, back + .009); return q; }));
  },
  // Sofá-baú Petit (Cama Inbox), bouclé: 1,80 x 1,10 x 1,00 m; braço a 0,60 e assento a 0,50, quase encostado no chão.
  // Cada lado tem três partes que se mexem: o assento com a caixa (desliza), a tampa do baú (gira) e o enchimento que aparece atrás quando o assento vem para a frente.
  sofa(w, d, h, o) {
    // Vivo: o cordão costurado em volta da almofada. Fica no plano da borda dela.
    const cord = (cw, ch, r, R, mat) => { const q = oval(cw, ch, r, 10), n = q.length; return skin(n, 8, (u, v) => { const i = Math.round(u * n) % n, a = q[(i + n - 1) % n], b = q[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, t = v * Math.PI * 2; return [q[i][0] + (b[1] - a[1]) / l * Math.cos(t) * R, q[i][1] - (b[0] - a[0]) / l * Math.cos(t) * R, Math.sin(t) * R]; }, mat, true); };
    const sides = [], m = materials(), c = boucle(o.cor || '#b3b2b0'), vivo = boucle('#a3a2a0'), arm = .14, s = (w - arm * 2) / 2, back = -d / 2, deep = d - .09, g = [box(w - arm * 2 + .02, .61, .13, c, 0, .02, back + .065, .035)];
    for (const k of [-1, 1]) {
      const x = k * (w - arm) / 2, y = k * s / 2;
      // Braço cheio: a espuma estufa entre as faixas e fica presa embaixo delas.
      const loop = [[0, -.29], ...(q => [...q.slice(33), ...q.slice(0, 33)])(oval(arm, .58, .05, 10)), [0, -.29]], long = [0]; for (let i = 1; i < loop.length; i++) long.push(long[i - 1] + Math.hypot(loop[i][0] - loop[i - 1][0], loop[i][1] - loop[i - 1][1]));
      const run = u => { const l = u * long[long.length - 1]; let i = 1; while (i < long.length - 1 && long[i] < l) i++; const t = (l - long[i - 1]) / (long[i] - long[i - 1] || 1); return [0, 1].map(e => loop[i - 1][e] + (loop[i][e] - loop[i - 1][e]) * t); }, ez = [0, .0001, .004, .013, .027, .045].map(v => v / deep), stops = [...ez, ...Array.from({ length: 34 }, (_, i) => .045 / deep + (i + 1) / 35 * (1 - .09 / deep)), ...ez.map(v => 1 - v).reverse()];
      const bolster = skin(96, stops.length + 1, (u, v) => { const j = Math.round(v * (stops.length + 1)), cap = j === 0 || j === stops.length + 1, z = cap ? j ? deep : 0 : stops[j - 1] * deep, e = Math.min(1, Math.min(z, deep - z) / .045), inset = .045 * (1 - Math.sqrt(1 - (1 - e) ** 2)), [a, b] = run(u), hold = Math.min(1, ...[.335, .64].map(q => T.MathUtils.smoothstep(Math.abs(z - q), .04, .15))), up = T.MathUtils.smoothstep(b, -.25, .1), puff = .006 * hold * up * e; if (cap) return [0, 0, z - deep / 2]; return [a * (1 - inset / (arm / 2)) + Math.sign(a) * puff * Math.min(1, Math.abs(a) / .03), b * (1 - inset / .29) + (b > .24 ? puff : 0), z - deep / 2]; }, c), buv = bolster.geometry.attributes.uv; for (let i = 0; i < buv.count; i++) buv.setXY(i, buv.getX(i) * 1.36, buv.getY(i) * deep); bolster.position.set(x, .31, back + deep / 2);
      const front = cord(arm - .052, .5, .03, .003, vivo); front.position.set(x, .31, back + deep + .0005);
      g.push(bolster, front, box(.05, .02, .05, m.preto, x, 0, back + .06), box(.05, .02, .05, m.preto, x, 0, back + deep - .06));
      // Faixas de courino: sobem por fora, passam por cima do braço e descem por dentro.
      for (const z of [.335, .64]) { const a = arm / 2 + .002, t = .602, r = .051, p = new T.Shape(); p.moveTo(-a, .02); p.lineTo(-a, t - r); p.absarc(-a + r, t - r, r, Math.PI, Math.PI / 2, true); p.lineTo(a - r, t); p.absarc(a - r, t - r, r, Math.PI / 2, 0, true); p.lineTo(a, .02); const q = solid(metric(new T.ExtrudeGeometry(p, { depth: .085, bevelEnabled: false, curveSegments: 10 })), m.courino); q.position.set(x, 0, back + z - .0425); g.push(q); }
      const W = s - .006, t = .02, z0 = back + .13, z1 = d / 2 - .03, D = z1 - z0, mid = (z0 + z1) / 2, py = .27, pz = -.05, dark = m.forro;
      // Caixa do baú: tecido por fora, forro escuro por dentro.
      const slide = put(box(W, .02, D, dark, y, .02, mid), [-1, 1].map(q => [box(t, .235, D, c, y + q * (W - t) / 2, .02, mid, .006), box(.004, .21, D - t * 2, dark, y + q * (W / 2 - t - .002), .04, mid)]), [z0 + t / 2, z1 - t / 2].map((z, q) => [box(W, .235, t, c, y, .02, z, .006), box(W - t * 2, .21, .004, dark, y, .04, z + (q ? -1 : 1) * (t / 2 + .002))]));
      const lid = put(box(s - .004, .12, d - .15, c, y, .275 - py, .055 - pz, .03), box(s - .05, .008, d - .2, dark, y, .268 - py, .055 - pz));
      const seat = pad(s - .006, .96, .115, .02, 3, 3, .013, c, 14); seat.rotation.x = -Math.PI / 2; seat.position.set(y, .395 - py, d / 2 - .48 - pz); seat.add(cord(s - .01, .956, .012, .0042, vivo)); lid.add(seat);
      sides.push({ slide, lid, fill: put(box(W, .44, PULL, c, y, .03, PULL / 2, .012)), at: [py, pz, z0] });
      const rest = pad(s - .02, .57, .11, .05, 3, 2, .042, c, 7); rest.rotation.x = -.45; rest.position.set(y * .985, h - .57 / 2 * Math.cos(.45) - .012, back + .02 + .57 / 2 * Math.sin(.45)); rest.add(cord(s - .024, .566, .012, .0042, vivo)); g.push(rest);
    }
    const all = put(g); all.userData.sides = sides; return all;
  },
  tapete(w, d, h, o) { const g = [box(w, .014, d, cloth(o.cor || '#e4dccf'), 0, .002, 0, .006)]; for (let i = 1; i < 5; i++) g.push(box(w - .12, .002, .012, cloth('#c9bda9'), 0, .0155, -d / 2 + d * i / 5)); return put(g); },
  // Régua WPC de 2,90 m x 16 cm: base fina e 4 ripas de 2 cm por régua, uma a cada 4 cm.
  // Ripado sobre ripas de madeira: réguas de 1 cm fecham o vão de trás. borda: altura da régua de cada lado e se tem embaixo.
  ripado(w, d, h, o = {}) {
    const m = materials(), n = Math.round(w / .04), [left, right, foot] = o.borda || [0, 0, 0], y = foot ? .01 : 0, g = [box(w, h - y, d - .019, m.fundo, 0, y, -.0095)];
    for (let i = 0; i < n; i++) g.push(box(.02, h - y, .019, m.louro, -w / 2 + (i + .5) * w / n, y, d / 2 - .0095, .0015));
    if (left) g.push(box(.01, Math.min(left, h) - y, .019, m.louro, -w / 2 + .005, y, d / 2 - .0095));
    if (right) g.push(box(.01, Math.min(right, h) - y, .019, m.louro, w / 2 - .005, y, d / 2 - .0095));
    if (foot) g.push(box(w, .01, d, m.louro, 0, 0, 0, 0, true));
    return put(g);
  },
  // Rack montado com as peças de racks.js (em centímetros), com o PS5 deitado e os dois controles.
  rack(w, d, h, o = {}) {
    const m = materials(), r = RACK, leaf = q => q.n === 'Porta', tone = { a: m.tabaco, b: m.louro }, X = v => v / 100 - w / 2, Z = v => v / 100 - d / 2, top = r.h / 100, make = q => {
      // Divisória com o furo dos fios: quatro partes em volta da passagem.
      if (q.furo) { const [fy, fz, fh, fd] = q.furo, part = (y, z, h, d) => box(q.w / 100, h / 100, d / 100, tone[q.m], X(q.x + q.w / 2), y / 100, Z(z + d / 2)); return [part(q.y, q.z, fy - q.y, q.d), part(fy + fh, q.z, q.y + q.h - fy - fh, q.d), part(fy, q.z, fh, fz - q.z), part(fy, fz + fd, fh, q.z + q.d - fz - fd)]; }
      if (!q.vaos) return box(q.w / 100, q.h / 100, q.d / 100, tone[q.m], X(q.x + q.w / 2), q.y / 100, Z(q.z + q.d / 2), .0015, q.w >= q.h);
      const ring = (P, a, b, c, e) => { P.moveTo(a, -b); P.lineTo(a, -e); P.lineTo(c, -e); P.lineTo(c, -b); P.lineTo(a, -b); return P; }, s = ring(new T.Shape(), 0, 0, q.w / 100, q.d / 100); for (const [vx, vz, vw, vd] of q.vaos) s.holes.push(ring(new T.Path(), (vx - q.x) / 100, (vz - q.z) / 100, (vx + vw - q.x) / 100, (vz + vd - q.z) / 100));
      const geo = new T.ExtrudeGeometry(s, { depth: q.h / 100, bevelEnabled: false }); geo.rotateX(-Math.PI / 2); const e = solid(metric(geo, true), tone[q.m]); e.position.set(X(q.x), q.y / 100, Z(q.z)); return e;
    }, g = r.pecas.filter(q => !leaf(q)).map(make).flat();
    const at = (e, x, y, z, turn = 0) => { e.position.set(x, y, z); e.rotation.y = turn; return e; }, [ty, tz, turn] = r.giro;
    // Porta: gira em volta do eixo quando está aberta.
    const door = put(r.pecas.filter(leaf).map(make)), hinge = new T.Group(); door.position.set(0, -ty / 100, -Z(tz)); hinge.add(door); hinge.position.set(0, ty / 100, Z(tz)); if (o.aberta) hinge.rotation.x = turn * Math.PI / 180;
    g.push(hinge, at(playstation(), X(r.ps[0]), r.ps[1] / 100, Z(PS5.z + PS5.d / 2)), at(controllers(), X(62), top, Z(25)), plant(.3, w / 2 - .14, top, 0, 12));
    // Filtro de linha preso no fundo, roteador na base e os braços da porta.
    const pale = std('#ecebe7', .5), dark = std('#1b1c1f', .5); g.push(box(.32, .05, .04, pale, X(80), .18, Z(3.8), .008), box(.18, .035, .13, dark, X(107), .042, Z(19), .01)); for (let i = 0; i < 6; i++) g.push(box(.03, .022, .002, dark, X(68 + i * 4.8), .194, Z(5.9), .001)); for (const x of [100, 107, 114]) g.push(box(.011, .15, .007, dark, X(x), .06, Z(13), .003));
    if (o.aberta) for (const x of [53.6, 117.2]) g.push(pipe([[X(x), .22, Z(30)], [X(x), .142, Z(41)], [X(x), .064, Z(52)]], .003, m.metal));
    return put(g);
  },
  tv(w, d, h) { const m = materials(); return put(box(w, h, d * .6, m.preto, 0, 0, 0, .006), box(w - .016, h - .016, .004, m.tela, 0, .008, d * .3 + .001)); },
  mesinha(w, d, h) { const m = materials(), r = w / 2; return put(tube(r, .025, m.nogueira, 0, h - .025), tube(.02, h - .03, m.preto, 0, .012), tube(r * .7, .014, m.preto), tube(.04, .1, m.vaso, r * .3, h, 0, .03), box(.16, .02, .12, std('#e8e2d8'), -r * .3, h, .02, .002)); },
  // Mesa de apoio TB604: tampo orgânico, base do mesmo desenho com 40 cm e dois pés em L. A base fica no chão, na frente do sofá, e o tampo passa por cima do braço.
  apoio(w, d, h, o) {
    const m = materials().freijo, slab = (a, b, t, x, y, z) => {
      const e = .004, s = new T.Shape(outline(o.contorno, a - e * 2, b - e * 2).map(([u, v]) => new T.Vector2(u, -v))), geo = new T.ExtrudeGeometry(s, { depth: t - e * 2, bevelEnabled: true, bevelThickness: e, bevelSize: e, bevelSegments: 3 }); geo.rotateX(-Math.PI / 2); geo.translate(0, e, 0);
      const q = solid(metric(geo, true), m); q.position.set(x, y, z); return q;
    }, x = -w / 2;
    return put(slab(w, d, .018, 0, h - .018, 0), slab(.4, .3, .02, x + .3, 0, 0), box(.065, h - .038, .025, m, x + .2225, .02, .0425, .003), box(.025, h - .038, .065, m, x + .2525, .02, -.0625, .003));
  },
  mesaredonda(w, d, h) { const m = materials(), r = w / 2; return put(tube(r, .028, m.carvalho, 0, h - .028), tube(.05, h - .05, m.preto, 0, .02, 0, .035), tube(r * .62, .02, m.preto), tube(.07, .06, m.vaso, 0, h, 0, .1), ball(.035, std('#c98b4a'), .02, h + .07, 0), ball(.035, std('#a9b65a'), -.03, h + .07, .02)); },
  // Mesa de madeira que sai da parede: reta do lado dela, pontas redondas do outro, e um pé só, comprido e arredondado.
  sobreporta(w, d, h, o) { return catalog.ripado(w, d, h, o); },
  // Com LED, o vidro tem 3 mm e fica afastado da parede; a base e as luzes são postas na cena.
  // borda: perfil de metal que protege a beirada solta do vidro (-1 ou 1: de que lado).
  // corre: quanto o espelho anda para o lado, no clique. As costas são escuras, como as de um espelho de verdade. tom: fumê ou bronze.
  recorte(w, d, h, o) { const m = materials(), t = o.led ? .003 : d, back = o.corre ? .0015 : 0, sheet = (deep, mat, z) => { const q = solid(new T.ExtrudeGeometry(cutout(w, h, o.furo), { depth: deep, bevelEnabled: false }), mat); q.position.z = z; return q; }, all = put(sheet(t - back, m[o.tom] || m.espelho, d / 2 - t + back), back && sheet(back - .0002, m.grafite, d / 2 - t), o.borda && [box(.012, h, .003, m.escovado, o.borda * (w / 2 - .006), 0, d / 2 + .0016, .001), box(.002, h, d + .003, m.escovado, o.borda * (w / 2 + .001), 0, .0016, .0008)]); return o.corre ? moving(new T.Group(), [{ g: all, at: [0, 0, 0], corre: o.corre }]) : all; },
  energia(w, d, h) { const m = materials(); return put(box(w, h, d * .5, m.branco, 0, 0, -d * .25, .003), box(w - .03, h - .03, d * .5, m.branco, 0, .015, d * .2, .004), box(.018, .045, .006, m.metal, w / 2 - .035, h / 2 - .022, d * .47, .002), [0, 1, 2, 3].map(i => box(w * .4, .004, .002, m.fendi, 0, h - .06 - i * .012, d * .452))); },
  // Espelho com moldura preta que esconde o quadro de energia e abre como porta, sem chave. w, h: tamanho do quadro; o zero da altura é a base dele.
  esconde(w, d, h) {
    const m = materials(), W = w + .1, H = h + .12, t = .018, x = W / 2;
    const all = moving(new T.Group(), [{ g: put([0, W - t].map(a => box(t, H, .024, m.preto, a + t / 2, 0, 0, .001)), [0, H - t].map(y => box(W - t * 2, t, .024, m.preto, x, y, 0, .001)), box(W - t * 2, H - t * 2, .014, m.grafite, x, t, -.003), box(W - t * 2, H - t * 2, .002, m.espelho, x, t, .006)), at: [-W / 2, -.06, .026 - d / 2], axis: 'y', turn: -1.75 }]);
    all.userData.espelhos = [{ part: 0, geo: new T.PlaneGeometry(W - t * 2, H - t * 2), at: [x, H / 2, .0082] }]; return all;
  },
  // Cadeira da mesa: madeira, com o encosto baixo em arco, que entra inteira embaixo do tampo. Frente para +z.
  cadeira(w, d, h, o) {
    if (o.concha) { const m = materials(), c = cloth(o.cor), leg = m[o.pe] || m.louro; return anda(put(ring(.37, .37, .06, .12, 0, c, 0, .415, .012), box(.3, .03, .3, leg, 0, .385, .01, .004), arco(.168, .46, .675, .045, 1.35, c, .015), [-1, 1].map(a => [-1, 1].map(b => bar([a * .165, 0, b * .165 + .01], [a * .13, .4, b * .13 + .01], .0125, leg)))), o); }
    const m = materials(), leg = m[o.pe] || m.preto, both = f => [-1, 1].map(f), c = cloth(o.cor), e = .85, R = .198, y1 = .655, pt = a => [Math.sin(a) * R, y1 + .025 - .055 * (a / 1.8) ** 2, .02 - Math.cos(a) * R], rail = Array.from({ length: 13 }, (_, i) => pt(-1.8 + i * .3));
    const all = put(ring(.43 * e, .42 * e, .05, .13 * e, 0, c, 0, .425, .01), ring(.42 * e, .41 * e, .03, .12 * e, 0, leg, 0, .396, .01), pipe(rail, .015, leg), [rail[0], rail[12]].map(p => ball(.0155, leg, ...p)), arco(R - .014, y1 - .115, y1, .032, .62, c, .02), both(s => { const f = pt(s * 1.8), b = pt(s * .95); return [bar([s * .205 * e, 0, .2 * e], f, .014, leg), bar([s * .2 * e, 0, -.2 * e], b, .014, leg)]; })); return anda(all, o);
  },
  // Mesa de jantar de madeira clara, retangular de cantos ovais, com rodinhas. Guardada: inteira em cima do banco, encostada no espelho, com os pés por fora dele; puxada (anda): longe dele, para sentar gente no banco.
  mesajantar(w, d, h, o) {
    const m = materials(), b = m.louro, P = m.preto, t = .03, H = h - t, x = w / 2 - .035, z0 = -.2, z1 = .2, two = f => [-1, 1].map(f);
    const s = new T.Shape(oval(w, d, .2, 16).map(p => new T.Vector2(...p))), q = new T.ExtrudeGeometry(s, { depth: t - .004, bevelEnabled: true, bevelSize: .002, bevelThickness: .002, bevelOffset: -.002, bevelSegments: 2 }); q.rotateX(-Math.PI / 2); q.translate(0, H + .002, 0);
    const wheel = (k, z) => { const r = put(tube(.016, .018, P, 0, -.009, 0, .016, 24)); r.rotation.z = Math.PI / 2; r.position.set(k * x, .016, z); return r; };
    const all = put(solid(metric(q, true), b), flores(0, h), two(k => [box(.025, H - .03, z1 - z0, b, k * x, .03, 0, .003), [z0 + .035, z1 - .035].map(z => [wheel(k, z), box(.021, .016, .03, P, k * x, .0145, z, .002)])]), box(x * 2 - .025, .05, .024, b, 0, H - .05, z0 + .03, .002));
    return moving(new T.Group(), [{ g: all, at: [0, 0, 0], slide: o.anda }]);
  },
  // Banco baú de madeira lisa, encostado no espelho: duas tampas estofadas que sobem com pistão, com a mesa puxada. A faixa de trás é fixa, para a tampa abrir sem bater no espelho.
  // Mesa para 4 das opções do cantinho. quina: corte do lado do sofá (largura, fundo); pes: painel, metal, madeira, centro ou ponta; aba: folha que fica pendurada do lado do espelho e sobe com a mesa afastada.
  mesa4(w, d, h, o) {
    const m = materials(), b = m[o.tampo] || m.louro, P = m[o.pe] || b, t = .028, H = h - t, X = w / 2, Z = d / 2, q = o.quina, zp = o.zp || 0, dl = o.fundo || d - .1, two = f => [-1, 1].map(f);
    const pts = [[-X, -Z], [-X, Z], [X, Z], ...q ? [[X, -Z + q[1]], [X - q[0], -Z]] : [[X, -Z]]], top = new T.ExtrudeGeometry(new T.Shape(rounded(pts, o.raio || .06, 12)), { depth: t - .004, bevelEnabled: true, bevelSize: .002, bevelThickness: .002, bevelOffset: -.002, bevelSegments: 2 }); top.rotateX(-Math.PI / 2); top.translate(0, H + .002, 0);
    const legs = {
      painel: () => [two(k => box(.025, H, dl, P, k * (X - .035), 0, zp, .002)), box(w - .095, .05, .022, P, 0, H - .05, zp - dl * .32, .002)],
      metal: () => [two(k => [two(z => box(.025, H, .025, P, k * (X - .035), 0, zp + z * (dl / 2 - .0125), .002)), box(.025, .025, dl - .05, P, k * (X - .035), H - .025, zp, .002), box(.025, .012, dl - .05, P, k * (X - .035), 0, zp, .002)]), box(w - .095, .025, .02, P, 0, H - .025, zp - dl * .32, .002)],
      madeira: () => [two(k => two(z => tube(.014, H, P, k * (X - .045), 0, z * (Z - .045), .021, 20))), two(k => box(.018, .04, d - .12, P, k * (X - .045), H - .04, 0, .002)), box(w - .12, .04, .018, P, 0, H - .04, -Z + .045, .002)],
      centro: () => [box(.045, H - .02, dl, P, 0, .01, zp, .004), box(.32, .01, dl + .02, m.preto, 0, 0, zp, .004), box(w * .7, .02, .06, P, 0, H - .02, zp - dl * .3, .002), box(w * .7, .02, .06, P, 0, H - .02, zp + dl * .3, .002)],
      ponta: () => [box(w - .16, H, .03, P, 0, 0, Z - .12, .003), box(w - .16, H, .03, P, 0, 0, -Z + .02, .003), box(.022, .05, d - .16, P, 0, H - .05, -.05, .002)]
    };
    const parts = [{ g: put(solid(metric(top, true), b), o.vaso !== null && flores(o.vaso || 0, h), legs[o.pes || 'painel']()), at: [0, 0, 0], slide: o.anda || 0 }];
    if (o.aba) parts.push({ g: put(box(w - .01, o.aba, .02, b, 0, -o.aba, 0, .002)), at: [0, h - .011, -Z - .0115], slide: o.anda, axis: 'x', turn: Math.PI / 2, tarde: .6 });
    return moving(new T.Group(), parts);
  },
  // Banqueta: madeira (encaixa uma na outra), estofada ou pufe.
  banqueta(w, d, h, o) {
    const m = materials(), leg = m[o.pe] || m.preto, c = cloth(o.cor || '#e6ded1'), x = w / 2 - .022, z = d / 2 - .022, four = f => [-1, 1].map(a => [-1, 1].map(b => f(a, b)));
    if (o.pufe) return anda(put(box(w - .05, .03, d - .05, m.preto), box(w, h - .03, d, c, 0, .03, 0, .035)), o);
    if (o.madeira) return anda(put(box(w - .02, .026, d - .02, leg, 0, h - .026, 0, .012), four((a, b) => bar([a * x, 0, b * z], [a * (x - .02), h - .02, b * (z - .02)], .0125, leg)), [-1, 1].map(a => bar([a * (x - .012), h - .09, -z + .012], [a * (x - .012), h - .09, z - .012], .008, leg))), o);
    return anda(put(box(w, .055, d, c, 0, h - .055, 0, .022), box(w - .02, .02, d - .02, leg, 0, h - .073, 0, .003), four((a, b) => box(.02, h - .07, .02, leg, a * x, 0, b * z, .002)), w > .6 && box(w - .06, .02, .016, leg, 0, h - .1, 0, .002)), o);
  },
  bancobau(w, d, h, o) {
    const m = materials(), c = cloth(o.cor), k = .018, B = -d / 2, y = h - .065, strip = .075, deep = d - strip, n = o.n || 2, F = d / 2, W = w / n;
    const wood = m[o.madeira] || m.louro, g = [box(w - .06, .07, d - .08, m.preto, 0, 0, -.03), box(w - k * 2, k, d - k * 2, wood, 0, .07, 0), box(w, y - .07, k, wood, 0, .07, F - k / 2, .001), box(w, y - .07, k, wood, 0, .07, B + k / 2), [-1, 0, 1].map(s => box(k, y - .07 - (s ? 0 : .02), d - k * 2, wood, s * (w / 2 - k / 2), .07, 0)), box(w, .015, strip - .003, wood, 0, y, B + strip / 2), box(w - .004, .05, strip - .004, c, 0, y + .015, B + strip / 2, .018)];
    return moving(put(g), Array.from({ length: n }, (_, i) => ({ g: put(box(W - .004, .015, deep, wood, 0, 0, deep / 2, .001), box(W - .006, .05, deep, c, 0, .015, deep / 2, .02)), at: [(i - (n - 1) / 2) * W, y, B + strip], axis: 'x', turn: -1.35, pistoes: [-1, 1].map(s => [[s * (W / 2 - .035), -.18, .06], [s * (W / 2 - .035), -.008, .15]]) })));
  },
  escritorio(w, d, h) {
    const m = materials(), c = cloth('#4a4a4e'), z0 = -d / 2 + .09;
    // Encosto em uma peça só: placa curva, com os cantos redondos e a borda mais fina.
    const back = new T.Group(), bw = w * .76, bh = h - .62, shell = (sw, sh, sd, mat, r, bend) => { const geo = new T.BoxGeometry(sw, sh, sd, 28, 20, 2), p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), v = p.getY(i) * 2 / sh, e = Math.max(0, Math.abs(x) - sw / 2 + r), top = sh / 2 - r + Math.sqrt(Math.max(0, r * r - e * e)), rim = Math.max(Math.abs(x) * 2 / sw, Math.abs(v)); p.setXYZ(i, x, v * top, p.getZ(i) * (1 - .6 * rim ** 10) + bend * (x * 2 / bw) ** 2); } geo.computeVertexNormals(); return solid(metric(geo), mat); };
    const seat = shell(bw, bh, .045, c, .07, .045), lumbar = shell(bw * .7, .13, .03, c, .05, .045); seat.position.y = bh / 2; lumbar.position.set(0, bh * .28, .016);
    back.add(seat, lumbar, box(.05, bh * .62, .022, m.preto, 0, .02, -.032, .008)); back.position.set(0, .6, z0); back.rotation.x = -.12;
    const g = [box(w * .84, .075, d * .78, c, 0, .44, .02, .036), box(w * .74, .03, d * .66, m.preto, 0, .415, .02, .012), lean(box(.055, .24, .03, m.preto, 0, .43, z0 - .02, .01), -.08), box(.055, .025, .2, m.preto, 0, .425, z0 + .08, .008), tube(.045, .02, m.preto, 0, .395), tube(.018, .16, m.metal, 0, .24), tube(.028, .16, m.preto, 0, .1)];
    for (let i = 0; i < 5; i++) { const a = i * Math.PI * .4 + .3, r = w * .42, x = Math.cos(a), z = Math.sin(a); g.push(lean(box(r, .026, .042, m.preto, x * r / 2, .078, z * r / 2, .01), 0, -a)); for (const k of [-.014, .014]) g.push(lean(tube(.027, .016, m.preto, x * r - z * k, .027, z * r + x * k), Math.PI / 2, 0, a)); }
    for (const x of [-1, 1]) g.push(box(.07, .028, .25, m.preto, x * w * .43, .665, .02, .012), box(.026, .21, .045, m.preto, x * w * .43, .46, -.01, .008), box(w * .1, .02, .045, m.preto, x * w * .39, .45, -.01, .006));
    return put(g, back);
  },
  // arte: [imagem, qual pedaço, de quantos]. Moldura caixa de 1,5 cm com vidro na frente: o vidro é o brilho da própria imagem, que reflete a janela e as luzes.
  quadro(w, d, h, o) {
    const pic = o.arte && prints[o.arte[0]];
    if (pic) {
      const m = materials(), [key, i, n] = o.arte, look = key + i, W = pic.width / n, t = .015, a = w - .03, b = h - .03, art = arts[look] || (arts[look] = mapped(paint(Math.round(W), pic.height, (g, x, y) => g.drawImage(pic, i * W, 0, W, pic.height, 0, 0, x, y)), .04)); art.userData.polido = .07; art.onBeforeCompile = z => { z.fragmentShader = z.fragmentShader.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directSpecular *= .35;'); }; // na imagem rápida a janela refletida seria um véu branco
      const face = box(a, b, .003, art, 0, .015, d / 2 - .004), q = face.geometry.attributes; for (let k = 0; k < q.position.count; k++) q.uv.setXY(k, q.position.getX(k) / a + .5, q.position.getY(k) / b + .5);
      return put([-1, 1].map(s => box(t, h, d, m.preto, s * (w - t) / 2, 0, 0, .001)), [0, h - t].map(y => box(w - t * 2, t, d, m.preto, 0, y, 0, .001)), box(w - t * 2, h - t * 2, .004, m.preto, 0, t, -d / 2 + .003), box(a, b, d - .012, m.preto, 0, .015, -.0015), face);
    }
    const m = materials(), look = [w, h, o.tons], art = arts[look] || (arts[look] = paint(256, Math.round(256 * h / w), (g, W, H) => { g.fillStyle = '#f3eee6'; g.fillRect(0, 0, W, H); const c = o.tons || ['#b98a6a', '#d9c3a8', '#5e6b5c']; g.fillStyle = c[1]; g.beginPath(); g.ellipse(W * .45, H * .62, W * .3, H * .26, .3, 0, 7); g.fill(); g.fillStyle = c[0]; g.beginPath(); g.arc(W * .6, H * .34, W * .17, 0, 7); g.fill(); g.strokeStyle = c[2]; g.lineWidth = 4; g.beginPath(); g.moveTo(W * .2, H * .85); g.bezierCurveTo(W * .3, H * .3, W * .55, H * .9, W * .8, H * .45); g.stroke(); }));
    return put(box(w, h, d, m.nogueira, 0, 0, 0, .003), box(w - .03, h - .03, .003, mapped(art, .9), 0, .015, d / 2 + .001)).tap(g => { const a = g.children[1].geometry.attributes, p = a.position; for (let i = 0; i < p.count; i++) a.uv.setXY(i, p.getX(i) / (w - .03) + .5, p.getY(i) / (h - .03) + .5); });
  },
  // Com cortineiro: a parte de baixo vai até o gesso; a de cima (topo) fica dentro do vão, com o trilho.
  cortina(w, d, h, o = {}) {
    const m = materials(), key = o.tecido || 'linho', f = DRAPES[key], fabric = drape(key, o.cor || 'cru'), low = o.topo ? 0 : .015, tall = h - low - (o.vao ? 0 : .015), wide = o.fechada ? .5 : .27;
    // Pano com caimento: em cima as pregas são miúdas e presas no trilho; descendo, abrem, ficam fundas e saem um pouco do prumo. A barra é o pano dobrado.
    const fall = (cw, from, to, off, rows) => { const n = Math.round(cw * 190), geo = new T.PlaneGeometry(cw, to - from, n, rows), p = geo.attributes.position, uv = geo.attributes.uv, ease = T.MathUtils.smoothstep; for (let i = 0; i < p.count; i++) {
      const v = p.getX(i), y = p.getY(i) + (from + to) / 2, t = o.topo ? 0 : 1 - y / tall, open = ease(t, 0, .4), q = v * f.onda + Math.sin(v * 9 + 1) * .9 + (Math.sin(v * 6.5 + t * 2.2) - Math.sin(v * 6.5)) * .8, deep = Math.min(.034, f.fundo * (.62 + .55 * open) * (1 + .22 * Math.sin(v * 17 + 2)));
      p.setXYZ(i, v - Math.sin(q * 2) * .3 / f.onda * (.4 + .6 * open), p.getY(i), Math.sin(q) * deep + Math.sin(q * 2 + v * 5) * .0022 + off); uv.setXY(i, v * 1.7, y);
    } geo.computeVertexNormals(); return geo; };
    const panel = (cw, x) => [[0, tall, 0, o.topo ? 1 : 20], !o.topo && [0, .09, .0016, 1]].filter(Boolean).map(([from, to, off, rows]) => { const e = solid(fall(cw, from, to, off, rows), fabric); e.castShadow = false; e.position.set(x, (from + to) / 2 + low, 0); return e; });
    return put(panel(w * wide, -w * (1 - wide) / 2), panel(w * wide, w * (1 - wide) / 2), !o.vao && box(w, .03, .03, m.branco, 0, h - .03, 0));
  },
  // Persiana de rolo. vao: o tecido desce de dentro do cortineiro; topo: o rolo, escondido no vão.
  persiana(w, d, h, o = {}) {
    const m = materials(), roll = y => lean(tube(.024, w - .04, m.branco, 0, y - w / 2 + .02), 0, 0, Math.PI / 2), tissue = cloth('#e9e3d9'), z = d / 2 - .008;
    if (o.topo) return put(roll(h - .03), box(w - .05, h - .03, .004, tissue, 0, 0, z), box(.012, .05, .05, m.metal, -w / 2 + .01, h - .055), box(.012, .05, .05, m.metal, w / 2 - .01, h - .055));
    const foot = h * .42; return put(!o.vao && box(w, .07, .07, m.branco, 0, h - .07, 0, .01), box(w - .05, h - foot, .004, tissue, 0, foot, z), box(w - .05, .024, .014, m.branco, 0, foot - .012, z, .006));
  },
  // Bancada da pia: portas embaixo da cuba, três gavetas, forno de embutir e cooktop. Sem puxador: a mão entra na fresta escura.
  // forno, gavetas: começo e fim de cada parte, a partir do canto; pia e fogao: o meio de cada um.
  balcao(w, d, h, o, px) {
    const m = materials(), f = m[o.frente] || m.capu, y = .1, top = .02, H = h - top - y, F = H - .003, front = d / 2 - .022, cook = px(o.fogao), sink = px(o.pia), mid = (a, b) => (px(a) + px(b)) / 2, wide = (a, b) => Math.abs(px(a) - px(b)), mods = o.base || [['forno', ...o.forno], ['gavetas', ...o.gavetas], ['pia', o.gavetas[1], w]], o0 = mods[0][1], parts = [], deep = d - .05, inside = (k, f) => mods.filter(b => b[0] === k).forEach(b => f(b[1], b[2]));
    const g = [mods.filter(b => b[0] !== 'lava').map(([k, a]) => { const i = mods.findIndex(b => b[1] === a), s = i ? a - .009 : 0, e = i + 1 < mods.length ? mods[i + 1][1] + .009 : w; /* a lava-louças é de piso: embaixo e atrás dela não tem armário */ return [box(wide(s, e), y, d - .1, m.alvenaria, mid(s, e), 0, -.05), box(wide(s, e) - .002, MDF, deep, m.branco, mid(s, e), y, -.02), box(wide(s, e) - .002, H, .006, m.branco, mid(s, e), y, -d / 2 + .006)]; }), box(w - .004, .03, .01, f, 0, h - top - .03, front - .02)];
    for (const v of new Set([.009, w - .009, ...mods.map(b => b[1])])) g.push(box(MDF, H, d - .0385, m.branco, px(v), y, -.01425), box(MDF, H, .002, f, px(v), y, front - .0105)); // as divisórias chegam até as portas, com a borda na cor delas: não sobra fresta
    // Cuba deles: 50 × 40 cm por fora, 45 × 35,4 de abertura e 21 de fundura, presa por baixo do tampo. O tampo é uma peça só, com os recortes da cuba e da torre.
    const cz = o.cz || .035, T0 = h - top, L = w / 2, tower = px(o.torre), tz = -d / 2 + (o.atras || .092), stone = new T.Shape([[-L, -d / 2], [L, -d / 2], [L, d / 2], [-L, d / 2]].map(p => new T.Vector2(...p))), cut = new T.Path();
    cut.setFromPoints(oval(.45, .354, .018).map(([x, z]) => new T.Vector2(sink + x, -cz - z))); const pit = new T.Path(); pit.absarc(tower, -tz, .047, 0, Math.PI * 2); if (o.torre) stone.holes.push(pit); if (o.lixo) { const bin = new T.Path(); bin.absarc(px(o.lixo[0]), d / 2 - o.lixo[1], .108, 0, Math.PI * 2); stone.holes.push(bin); } const upper = new T.Shape(stone.getPoints()), wet = new T.Path(); upper.holes.push(...stone.holes); stone.holes.push(cut);
    // seco: do lado da geladeira o rebaixo acaba na beirada da cuba, e dali até o fim a pedra fica alta e seca. lixo: a lixeira de embutir nesse canto (a partir do canto da bancada, a partir da parede).
    if (o.lixo) { const b = steelBin(px(o.lixo[0]), h, -d / 2 + o.lixo[1]); g.push(b.still, b.parts.map(p => { p.g.position.set(...p.at); return p.g; })); }
    // Rebaixo americano: a área molhada em volta da cuba fica 1 cm mais baixa, de cantos redondos. Perto da torre de tomada ele recua, para ela ficar no seco.
    const SINK = .012, low = h - SINK, [r0, r1] = o.rebaixo, near = o.torre > r0 && o.torre < r1 ? o.torre + .085 : r0, back = .178, dry = o.seco ? 0 : 1, edge = (q, e = 0) => rounded([[px(r1) + q * dry - e, -.25 + q], [px(r1) + q * dry - e, back - q], ...near > r0 ? [[px(near) - q, back - q], [px(near) - q, .122 - q], [px(r0) - q, .122 - q]] : [[px(r0) - q, back - q]], [px(r0) - q, -.25 + q]], .03 - q); wet.setFromPoints(edge(0)); upper.holes.push(wet);
    // Borda chanfrada do rebaixo.
    const rim0 = edge(0, dry ? 0 : .002), rim1 = edge(.014, dry ? 0 : .002), slopeP = [], slopeI = [], R = rim0.length; for (let i = 0; i < R; i++) slopeP.push(rim0[i].x, h, -rim0[i].y, rim1[i].x, low + .0002, -rim1[i].y); for (let i = 0; i < R; i++) { const a = i * 2, b = (i + 1) % R * 2; slopeI.push(a, a + 1, b, b, a + 1, b + 1); }
    const slope = new T.BufferGeometry(), chanfro = m.chanfro || (m.chanfro = Object.assign(m.quartzo.clone(), { color: m.quartzo.color.clone().multiplyScalar(.55) })); slope.setAttribute('position', new T.BufferAttribute(new Float32Array(slopeP), 3)); slope.setAttribute('uv', new T.BufferAttribute(new Float32Array(R * 4), 2)); slope.setIndex(slopeI); slope.computeVertexNormals(); if (slope.attributes.normal.getY(0) < 0) { slope.setIndex(slopeI.map((_, i) => slopeI[i - i % 3 + 2 - i % 3])); slope.computeVertexNormals(); } g.push(solid(metric(slope), chanfro));
    for (const [q, y0, k] of [[stone, T0, top - SINK], [upper, low, SINK]]) { const slab = new T.ExtrudeGeometry(q, { depth: k, bevelEnabled: false, curveSegments: 40 }); slab.rotateX(-Math.PI / 2); slab.translate(0, y0, 0); g.push(solid(metric(slab), m.quartzo)); }
    const e = m.escovado, floor = T0 - .21, bowl = loft([[.45, .354, .018, T0], [.43, .336, .022, T0 - .19], [.422, .328, .026, T0 - .204], [.4, .306, .03, floor], [.11, .11, .055, floor - .003]], m.cuba || (m.cuba = Object.assign(e.clone(), { color: new T.Color('#c3c8ce'), metalness: .4, roughness: .2 }))); bowl.position.set(sink, 0, cz);
    g.push(bowl, ring(.5, .4, .004, .02, .022, e, sink, T0 - .0045, cz), ring(.484, .388, .216, .034, .009, m.grafite, sink, T0 - .2205, cz), box(.476, .002, .38, m.grafite, sink, T0 - .2205, cz));
    // Válvula com cestinho, ladrão e o sifão embaixo.
    g.push(tube(.055, .002, m.metal, sink, floor - .0035, cz), tube(.044, .001, m.grafite, sink, floor - .0014, cz), tube(.04, .003, e, sink, floor - .0014, cz, .034), tube(.008, .007, m.metal, sink, floor + .0016, cz, .01, 24), Array.from({ length: 8 }, (_, q) => tube(.0032, .0006, m.grafite, sink + Math.cos(q * Math.PI / 4) * .024, floor + .0014, cz + Math.sin(q * Math.PI / 4) * .024, .0032, 12)));
    g.push([-.021, -.007, .007, .021].map(x => box(.0045, .018, .002, m.grafite, sink + x, T0 - .06, cz - .1735, .0009)), tube(.045, .055, m.grafite, sink, T0 - .275, cz, .052), pipe([[sink, T0 - .27, cz], [sink, T0 - .36, cz], [sink, T0 - .4, cz - .05], [sink, T0 - .36, cz - .11], [sink, T0 - .34, cz - .17], [sink, T0 - .34, -d / 2 + .02]], .019, m.grafite));
    // Cesto escorredor que veio com a cuba: 20,5 × 37 cm, apoiado na pedra pelas duas alças pretas, do lado da geladeira.
    const bx = sink - .119, by = low + .006, trough = k => [[.205 + k, .35 + k, .016, by], [.163 + k, .334 + k, .016, by - .07], [.155 + k, .326 + k, .018, by - .078], [.12, .28, .02, by - .08 - k / 2], [.002, .002, .0009, by - .08 - k / 2]];
    g.push([loft(trough(0), m.cuba), loft(trough(.002), m.cuba, true)].map(q => { q.position.set(bx, 0, cz); return q; }), [-1, 1].map(q => box(.205, .014, .02, m.preto, bx, low + .0005, cz + q * .175, .004)), [-1, 1].map(q => box(.0022, .003, .33, m.cuba, bx + q * .1027, by - .0015, cz)));
    g.push([-1, 1].flatMap(q => [-2.5, -1.5, -.5, .5, 1.5, 2.5].map(i => box(.046, .0008, .006, m.grafite, bx + q * .034, by - .0797, cz + i * .044))));
    // Torneira gourmet com filtro: coluna, bica reta e um registro de cada lado; ao lado, o dispenser de embutir.
    const fz = -d / 2 + .075; g.push(tube(.025, .012, e, sink, h, fz), tube(.0135, .3, e, sink, h, fz), bar([sink, h + .29, fz], [sink, h + .29, fz + .2], .0135, e), tube(.0135, .035, e, sink, h + .27, fz + .19), bar([sink - .07, h + .07, fz], [sink + .07, h + .07, fz], .014, e), [-1, 1].map(s => tube(.005, .06, e, sink + s * .066, h + .07, fz)));
    const dx = sink + .15, press = new T.LatheGeometry([[.026, 0], [.026, .0025], [.021, .006], [.0155, .012], [.0145, .02], [.0145, .028]].map(p => new T.Vector2(...p)), 40), base = solid(metric(press), e); base.position.set(dx, h, fz);
    g.push(base, tube(.0175, .031, e, dx, h + .028, fz, .0175, 40), tube(.0175, .0015, e, dx, h + .059, fz, .016, 40), pipe([[dx, h + .05, fz + .01], [dx, h + .051, fz + .045], [dx, h + .05, fz + .075], [dx, h + .041, fz + .095]], .0036, e), tube(.024, .02, m.branco, dx, T0 - .022, fz), tube(.014, .06, m.branco, dx, T0 - .08, fz));
    // Cooktop de inox com quatro bocas e grades.
    const cook4 = [[-.15, -.12, .05], [.15, -.12, .04], [-.15, .1, .04], [.15, .1, .05]]; g.push(box(.58, .008, .5, m.eletro, cook, h, .005, .003), [-.06, -.02, .02, .06].map(x => tube(.014, .018, m.preto, cook + x, h + .008, .215, .012, 20)));
    for (const [x, z, r] of cook4) { g.push(tube(r, .012, m.grafite, cook + x, h + .008, z, r * .92, 28), tube(r * .62, .008, m.preto, cook + x, h + .02, z, r * .6, 24)); for (const q of [0, 1]) g.push(box(q ? .012 : .21, .01, q ? .19 : .012, m.preto, cook + x, h + .036, z, .003)); for (const [i, j] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) g.push(box(.012, .03, .012, m.preto, cook + x + i * .099, h + .008, z + j * .089, .002)); }
    // Forno de embutir.
    inside('forno', (o0, o1) => { const ox = mid(o0, o1), ow = wide(o0, o1), oy = h - top - .22 - .445, q = ovenIn(ox, oy, front + .013), up = h - top - .003 - oy - .447; g.push(q.still, box(ow - .004, up, MDF, f, ox, oy + .447, front, .001)); parts.push(q.part, drawer(ow, oy - y - .004, .4, f, ox, y, front, true)); });
    if (o0 > .02) g.push(box(o0 - .003, F, MDF, f, mid(0, o0), y, front, .001));
    inside('gavetas', (g0, g1) => { const dh = (F - .008) / 3, gw = wide(g0, g1); parts.push(...[0, 1, 2].map(i => drawer(gw, dh, .4, f, mid(g0, g1), y + i * (dh + .004), front, true))); g.push([1, 2].map(i => box(gw - .004, .024, .01, f, mid(g0, g1), y + i * (dh + .004) - .014, front - .02))); });
    inside('pia', (g1, end) => { const dw = (end - g1) / 2; parts.push(...sealed([0, 1].map(i => flap(dw, F, f, mid(g1 + i * dw, g1 + (i + 1) * dw), y, front, i ? -1 : 1, false, true)), dw, F, f)); }); // a bancada é espelhada: a dobradiça fica sempre na ponta de fora
    inside('lava', (a, b) => { const x = mid(a, b), q = washer(x, d / 2, parts.length), s = h - top - .848; g.push(q.still, box(wide(a, b) - MDF - .001, s, MDF, f, x, .848, front, .001)); parts.push(...q.parts); }); // 60 cm de fundo, encostada na parede: rente à pedra. Em cima dela, uma régua na cor das portas
    // Micro-ondas embaixo do tampo, com um gavetão; ou o forno combinado de 45 cm, que também é micro-ondas.
    inside('micro', (a, b) => { const u = wide(a, b), x = mid(a, b), n = .36, v = y + F - n; g.push(box(u - MDF, MDF, deep, f, x, v, -.02), box(u - MDF, n - MDF, .006, f, x, v + MDF, front - .44), microwave(Math.min(.5, u - .05), .29, .38, x, v + MDF + .002, front - .012), box(u - .004, .02, .01, f, x, v - .02, front - .02)); parts.push(drawer(u, F - n - .02, .42, f, x, y, front, true)); });
    inside('combo', (a, b) => { const u = wide(a, b) - .006, x = mid(a, b), n = .455, v = y + F - n; g.push(box(u, n, .02, m.brilho, x, v, front + .002, .003), box(u - .12, n - .19, .002, m.tela, x, v + .05, front + .0125), box(.09, .022, .001, m.teclaOn, x, v + n - .055, front + .0125), [-.17, .17].map(q => { const k = tube(.019, .022, e, 0, 0, 0, .017, 28); k.rotation.x = Math.PI / 2; k.position.set(x + q, v + n - .044, front + .023); return k; }), bar([x - u / 2 + .05, v + n - .105, front + .045], [x + u / 2 - .05, v + n - .105, front + .045], .008, e), [-1, 1].map(s => box(.012, .012, .035, e, x + s * (u / 2 - .08), v + n - .111, front + .028, .002)), box(u, .02, .01, f, x, v - .02, front - .02)); parts.push(drawer(wide(a, b), F - n - .02, .42, f, x, y, front, true)); });
    return moving(put(g), parts);
  },
  // Torre de tomada: recolhida, só a tampa aparece no tampo; no clique, ela sobe. O tubo desce atrás das gavetas. y = 0 é o tampo.
  torretomada(w, d, h) {
    const m = materials(), r = .041, H = h - .004, hoop = (a, b, y, t, mat) => { const s = new T.Shape(), p = new T.Path(); s.absarc(0, 0, a, 0, Math.PI * 2); p.absarc(0, 0, b, 0, Math.PI * 2); s.holes.push(p); const q = new T.ExtrudeGeometry(s, { depth: t, bevelEnabled: false, curveSegments: 48 }); q.rotateX(-Math.PI / 2); q.translate(0, y, 0); return solid(metric(q), mat); };
    // Tomada no padrão brasileiro: encaixe de seis lados e três furos, o do meio um pouco abaixo.
    const plug = y => { const s = new T.Shape([[-.0185, 0], [-.0115, .0105], [.0115, .0105], [.0185, 0], [.0115, -.0105], [-.0115, -.0105]].map(p => new T.Vector2(...p))), q = solid(metric(new T.ExtrudeGeometry(s, { depth: .0012, bevelEnabled: false })), m.branco); q.position.set(0, y, r + .0022); return [box(.05, .05, .012, m.grafite, 0, y - .025, r - .01, .002), q, [[-.0095, .0015], [.0095, .0015], [0, -.0015]].map(([x, v]) => { const c = tube(.0024, .0008, m.preto, 0, 0, 0, .0024, 16); c.rotation.x = Math.PI / 2; c.position.set(x, y + v, r + .0036); return c; })]; };
    const up = -H, rise = put(tube(.0445, .004, m.escovado, 0, H - .001, 0, .0438, 56), tube(r, H - .001, m.preto, 0, 0, 0, r, 56), hoop(r + .0008, r - .002, H - .012, .003, m.escovado), hoop(r + .0008, r - .002, .012, .003, m.escovado), [.215, .155, .095].map(plug), box(.05, .034, .012, m.grafite, 0, .03, r - .01, .002), [-1, 1].map(s => [box(.0135, .0062, .001, m.branco, s * .012, .044, r + .002, .0004), box(.0115, .0022, .001, m.preto, s * .012, .0462, r + .0026)]), box(.012, .0016, .001, m.teclaOn, 0, .036, r + .002));
    return moving(put(hoop(.0585, .0455, 0, .0022, m.escovado), hoop(.0462, .0425, -.34, .34, m.grafite), tube(.0462, .003, m.grafite, 0, -.343, 0)), [{ g: rise, at: [0, up, 0], lift: H }]);
  },
  // Volta do L, na frente do shaft: fecha o canto entre a bancada da pia e a da lavanderia.
  // uso: porta de abrir com assadeiras. A torre de tomada desce fora dele, no canto cego em frente à lixeira: a prateleira é usada inteira.
  canto(w, d, h, o) { const m = materials(), f = m[o.frente] || m.capu, g = o.uso ? corner(w, d, h, o) : put(box(w, .1, d - .08, f, 0, 0, -.04), box(w, h - .12, d - .025, f, 0, .1, -.0125), box(w, .02, d, m.quartzo, 0, h - .02)); return g; },
  // Armários de cima, até o teto: duas portas altas sobre o cooktop, com o depurador embaixo; ao lado, o vão do micro-ondas, uma porta baixa e duas em cima. alto, micro: onde cada parte termina.
  aereocozinha(w, d, h, o, px) {
    if (o.mod) return kitchenTop(w, d, h, o, px);
    const m = materials(), f = m.louro, low = .38, front = d / 2 - .009, mid = (a, b) => (px(a) + px(b)) / 2, k = d - .02, L = w / 2, a = o.alto, b = o.micro, g = [shell(w, h, k, f, 0, 0, -.01), box(MDF, h - .03, k - .01, f, px(a), .015, -.01), box(w - a, MDF, k - .01, f, mid(a, w), low, -.01), box(MDF, low, k - .01, f, px(b), 0, -.01), box(a - .03, MDF, k - .03, m.branco, mid(0, a), .5, -.016)];
    // Micro-ondas no vão.
    const mw = b - a - .05, mx = mid(a, b), mh = .29, mz = -.01, e = m.escovado; g.push(box(mw, mh, d - .07, m.preto, mx, MDF + .004, mz, .006), box(mw * .76, mh - .02, .006, m.brilho, mx - mw * .11, MDF + .014, front - .022, .002), box(mw * .2, mh - .02, .006, m.tela, mx + mw * .385, MDF + .014, front - .022, .002), box(.05, .014, .001, m.teclaOn, mx + mw * .385, MDF + mh - .05, front - .0185), pipe([[mx + mw * .235, MDF + .05, front - .018], [mx + mw * .235, MDF + .08, front + .008], [mx + mw * .235, MDF + mh / 2, front + .014], [mx + mw * .235, MDF + mh - .07, front + .008], [mx + mw * .235, MDF + mh - .04, front - .018]], .008, e));
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) g.push(box(.014, .009, .001, m.metal, mx + mw * .385 + (j - 1) * .022, MDF + .05 + i * .026, front - .0188));
    // Depurador fino, de inox.
    g.push(box(.596, .035, d - .08, e, px(o.fogao), -.036, .02, .003), box(.5, .002, d - .16, m.metal, px(o.fogao), -.038, .02), box(.03, .006, .002, m.preto, px(o.fogao) - .22, -.022, d / 2 - .019));
    const u = (w - a) / 2, parts = [0, 1].map(i => flap(a / 2, h, f, mid(a / 2 * i, a / 2 * (i + 1)), 0, front, i ? -1 : 1, true, true)); parts.push(flap(w - b, low, f, mid(b, w), 0, front, 1, true, true)); for (const i of [0, 1]) parts.push(flap(u, h - low - .006, f, mid(a + u * i, a + u * (i + 1)), low + .006, front, i ? -1 : 1, true, true));
    return moving(put(g), parts);
  },
  // Prateleira do teto: madeira comprida embaixo do vão de luz.
  prateleirateto(w, d, h) { return put(box(w, h, d, materials().louro, 0, 0, 0, .001, true)); },
  // dobra: de que lado fica a dobradiça de cada porta, para nenhuma bater na parede. porta: altura das portas; daí para cima a frente é fixa.
  aereo(w, d, h, o, px) { if (o.mod) return kitchenTop(w, d, h, o, px); const m = materials(), n = o.portas || 4, f = m[o.cor] || m.branco, k = w / n, H = o.porta || h; return moving(put(shell(w, h, d - .02, f, 0, 0, -.01), o.porta && [box(w - .003, h - H - .004, MDF, f, 0, H + .004, d / 2 - .009, .001), box(w - .04, MDF, d - .044, f, 0, H - .004, -.016)], Array.from({ length: o.niveis || 1 }, (_, i) => box(w - .04, MDF, d - .044, m.branco, 0, h * (i + 1) / ((o.niveis || 1) + 1), -.016)), n > 2 && Array.from({ length: Math.ceil(n / 2) - 1 }, (_, i) => box(MDF, h - .03, d - .04, m.branco, -w / 2 + (i + 1) * 2 * k, .015, -.01)), o.luz && box(w - .1, .006, .012, m.led, 0, -.006, d / 2 - .06)), Array.from({ length: n }, (_, i) => { const p = flap(k, H, f, -w / 2 + (i + .5) * k, 0, d / 2 - .009, o.dobra ? o.dobra[i] : i % 2 ? 1 : -1, o.y > 1, o.liso); return o.dobra ? { ...p, turn: o.dobra[i] * 1.5 } : p; })); },
  // Prateleiras abertas, da mesma chapa do armário e presas na lateral dele; a parede aparece atrás.
  nichos(w, d, h) { const m = materials(), t = .32, art = catalog.quadro(.2, .018, .25, {}); art.position.set(.05, t + MDF, -d / 2 + .05); art.rotation.x = -.12; return put([0, 1, 2].map(i => box(w, MDF, d, m.laca, 0, i * t, 0, .001)), plant(.26, .06, MDF, .02, 14), tube(.04, .11, m.vaso, -.12, MDF, .03, .028), art, tube(.035, .07, m.nogueira, -.12, t + MDF, .04, .03), books(.2, .22, t * 2 + MDF, 0).map(b => (b.position.x -= .08, b)), ball(.05, m.vaso, .11, t * 2 + MDF + .045, .02, 1, .9, 1)); },
  // Sapateira de tombar: duas portas largas, presas embaixo; os sapatos ficam em pé, encaixados em duas fileiras, e vêm junto com a porta.
  sapateira(w, d, h) {
    const m = materials(), b = m.laca, foot = .04, t = (h - foot) / 2, tones = ['#5b6b7a', '#c9b79c', '#2f3338', '#8d5f5a', '#e6e1d8', '#6f7d6a', '#3d4a5c', '#b3a08c'].map(c => std(c, .9)), n = 4, k = (w - .06) / n;
    return moving(put(box(w, foot, d - .05, m.grafite, 0, 0, -.025), shell(w, h - foot, d - MDF - .002, b, 0, foot, -MDF / 2 - .001)), [0, 1].map(r => {
      const g = [box(w - .003, t - .003, MDF, b, 0, .0015, -MDF / 2, .001), box(.14, .01, .016, m.preto, 0, t - .045, .008, .002)];
      for (const q of [0, 1]) { const z = -.045 - q * .095; g.push(box(w - .05, .008, .085, b, 0, .03 + q * .035, z), box(w - .05, .13, .006, b, 0, .03 + q * .035, z - .045)); for (let i = 0; i < n; i++) for (const s of [-1, 1]) { const x = -w / 2 + .03 + (i + .5) * k + s * .043, y = .038 + q * .035, c = tones[(i * 3 + q * 2 + r) % 8]; g.push(ball(.5, c, x, y + .115, z, .075, .23, .055), ball(.5, c, x, y + .045, z + .008, .068, .09, .068)); } }
      return { g: put(g), at: [0, foot + r * t, d / 2], axis: 'x', turn: .62 };
    }));
  },
  // grade: a saída de ar, com a distância do meio e a altura.
  azulejo(w, d, h, o) { const m = materials(), t = !o.liso && zellige(w, h), q = o.grade; if (t) t.position.z = d / 2 + .0005; return put(box(w, h, d, m[o.liso] || m.areia), t, q && [box(.12, .18, .006, m.branco, q[0], q[1], d / 2 + .003, .002), Array.from({ length: 9 }, (_, i) => box(.1, .004, .002, m.grafite, q[0], q[1] + .016 + i * .018, d / 2 + .0065))]); },
  painel(w, d, h, o) { const m = materials(), k = m[o.cor] || m.parede, q = box(w, h, d, k); if (k.userData.junta) seams(q, 0, h / 2); return put(q); },
  // vidro: a Panasonic NR-BB41, de vidro preto, com o freezer embaixo, o visor na porta e o pegador embutido entre as portas.
  geladeira(w, d, h, o) { const m = materials(); if (o.vidro) {
    // Portas que abrem no clique. Dobradiça à direita de quem olha (suposto); dobradica: -1 passa para a esquerda.
    const cut = h * .43, F = d / 2 - .03, s = o.dobradica || 1, D = d - .065, zb = -.0325, e = .035, W = w - e * 2, b = m.branco, gx = m.cristal, px = w / 2 - .015, inner = D - .06, zi = zb - .01, colors = m.mercado2 || (m.mercado2 = ['#c9a24b', '#b5533c', '#e8e1d2', '#5f7a58', '#3f5d7d', '#d98b3f'].map(v => std(v, .7)));
    const g = [[-1, 1].map(q => box(e, h - .03, D, m.grafite, q * (w - e) / 2, .03, zb, .004)), [.03, cut - .012, h - e].map((y, q) => box(W, q === 1 ? .03 : e, D, q === 1 ? b : m.grafite, 0, y, zb)), box(W, h - .1, .03, b, 0, .06, -d / 2 + .015), [-1, 1].map(q => box(.004, h - .1, D - .012, b, q * (W / 2 - .002), .06, zb)), [-1, 1].map(q => box(.05, .03, .05, m.preto, q * (w / 2 - .06), 0, d / 2 - .12))];
    const lo = cut + .02, tall = h - e - lo, at = k => lo + .24 + k * (tall - .24) / 3; g.push([0, 1, 2].map(k => box(W - .012, .006, inner - .08, gx, 0, at(k), zi - .03)), [-1, 1].map(q => box(W / 2 - .014, .19, .012, gx, q * W / 4, lo + .012, zi + inner / 2 - .09, .004)));
    g.push([-.18, -.06, .06, .18].map((x, k) => ball(.045, colors[[3, 1, 5, 3][k]], x, lo + .06, zi + .04)), [0, 1, 2].flatMap(k => [-.17, -.06, .06, .17].map((x, q) => (q + k) % 3 === 0 ? tube(.04, .12, colors[(q + k * 2) % 6], x, at(k) + .006, zi + .05, .04, 24) : (q + k) % 3 === 1 ? box(.09, .07, .13, q % 2 ? b : colors[(q + k) % 6], x, at(k) + .006, zi + .03, .01) : tube(.028, .17, colors[(q + k + 3) % 6], x, at(k) + .006, zi + .06, .016, 24))));
    const fl = (cut - .1) / 3; g.push([0, 1, 2].map(k => box(W - .016, fl - .02, .014, gx, 0, .075 + k * fl, zi + inner / 2 - .05, .005)), [0, 1, 2].map(k => box(W - .06, fl * .5, inner - .16, k === 1 ? colors[4] : b, 0, .08 + k * fl, zi - .02, .02)));
    const door = (y, H, extra = []) => { const x = -s * px, rack = Math.max(1, Math.round(H / .36)); return { g: put(box(w - .004, H, .055, m.eletro, x, 0, 0, .005), box(w - .13, H - .08, .02, b, x, .04, -.037, .006), Array.from({ length: rack }, (_, k) => { const Y = .07 + k * (H - .1) / rack; return [box(w - .15, .012, .07, b, x, Y, -.08, .003), box(w - .15, .06, .005, gx, x, Y + .012, -.114, .001), y > .5 && [-.15, -.05, .05, .15].map((q, n) => tube(.028, .15 + (n % 2) * .05, colors[(n + k * 2) % 6], x + q, Y + .012, -.08, .02, 22))]; }), extra.map(q => { q.position.x += x; return q; })), at: [s * px, y, F], axis: 'y', turn: s * 1.55 }; };
    const hi = cut + .022; return moving(put(g), [door(.04, cut - .05), door(hi, h - cut - .024, [box(.03, .006, .001, m.teclaOff, 0, h - .2 - hi, .028), ...[0, 1, 2].map(k => box(.006, .006, .001, m.teclaOff, 0, h - .26 - k * .035 - hi, .028))])]);
  } const k = m[o.cor] || m.inox; return put(box(w, h, d - .05, k, 0, 0, -.025, .012), box(w - .008, h * .3, .045, k, 0, h * .695, d / 2 - .023, .012), box(w - .008, h * .68, .045, k, 0, .01, d / 2 - .023, .012), box(.018, .34, .03, m.metal, -w / 2 + .06, h * .32, d / 2 + .014, .006), box(.018, .24, .03, m.metal, -w / 2 + .06, h * .73, d / 2 + .014, .006)); },
  // Despensa do chão até a prateleira do teto, em cima da base de alvenaria: só prateleiras, sem gavetão. A emenda das duas portas fica na altura do fundo da cristaleira.
  despensa(w, d, h, o) {
    const m = materials(), f = m.chumbo, y = .1, cut = 1.38, front = d / 2 - .009, k = d - .02, W = w - MDF * 2, tiers = [y, .43, .73, 1.05, cut - MDF, 1.7, 1.99], g = [box(w - .004, y, d - .07, m.alvenaria, 0, 0, -.035), shell(w, h - y, k, f, 0, y, -.01), tiers.slice(3).map(v => box(W, MDF, k - .03, m.branco, 0, v, -.012))];
    const at = i => i < 3 ? .012 : tiers[i] + MDF, c = m.mercado || (m.mercado = ['#c9a24b', '#b5533c', '#e8e1d2', '#5f7a58', '#3f5d7d', '#d9b98f'].map(v => std(v, .7))), each = (n, z, fn) => Array.from({ length: n }, (_, i) => fn((i - (n - 1) / 2) * (W - .07) / n, z, i));
    const pack = (i, n, p, q, r, k = 0) => each(n, .06, (x, z, j) => box(p, q - (j % 2) * .025, r, c[(j + k) % 6], x, at(i), z, .008)), tin = (i, z, k = 0) => each(4, z, (x, q, j) => [tube(.036, .1, c[(j + k) % 6], x, at(i), q, .036, 28), tube(.0365, .004, m.metal, x, at(i) + .1, q, .0365, 28)]), jar = (i, z, q) => each(3, z, (x, v, j) => [tube(.048, q, c[[2, 5, 0][j]], x, at(i), v, .048, 32), tube(.05, .018, m.nogueira, x, at(i) + q, v, .05, 32)]);
    g.push(tin(3, .07), tin(3, -.03, 2), pack(4, 3, .07, .25, .18, 2), jar(5, .05, .16), box(W - .06, .15, k - .09, m.capu, 0, at(6), 0, .012));
    // Embaixo, em vez de prateleira fixa, bandejas que puxam: nada fica esquecido no fundo. Só saem com a porta aberta.
    const TW = W - .044, deep = k - .06, goods = [each(3, .04, (x, z, j) => [tube(.036, .19, [c[0], c[3], c[2]][j], x, at(0), z, .036, 28), tube(.013, .06, m.preto, x, at(0) + .19, z, .013, 16)]), pack(1, 2, .1, .2, .16), [jar(2, .06, .17), jar(2, -.06, .2)]];
    const trays = goods.map((v, i) => ({ g: put(v, box(TW, .01, deep, m.branco, 0, 0, 0), [-1, 1].map(q => box(.01, .07, deep, m.branco, q * (TW - .01) / 2, 0, 0)), box(TW, .07, .012, m.louro, 0, 0, deep / 2), box(TW, .07, .01, m.branco, 0, 0, -deep / 2)), at: [.008, tiers[i] + MDF + .012, -.012], slide: .27, atras: 0 }));
    return moving(put(g), [flap(w, cut - y, f, 0, y, front, -1, false, true), flap(w, h - cut, f, 0, cut, front, -1, true, true), ...trays]);
  },
  // Armário fininho em frente à máquina de lavar, de porta inteira: rodo e vassoura pendurados numa parede, o aspirador vertical em pé na outra, uma prateleira no alto.
  vassouras(w, d, h) {
    const m = materials(), f = m.chumbo, y = .1, k = d - .02, W = w - MDF * 2, e = m.escovado, b = y + MDF, L = -W / 2, P = m.preto, shelf = 1.62, tone = m.aspira || (m.aspira = std('#9b2f2a', .35));
    const g = [box(w - .004, y, d - .07, m.alvenaria, 0, 0, -.035), shell(w, h - y, k, f, 0, y, -.01), box(W, MDF, k - .03, m.branco, 0, shelf, -.012)], hook = z => box(.02, .014, .03, e, L + .01, b + 1.3, z, .002);
    g.push(tube(.011, 1.33, m.louro, L + .022, b + .06, -.06, .011, 20), box(.024, .045, .34, P, L + .022, b + .015, -.01, .004), box(.006, .02, .34, m.grafite, L + .022, b, -.01), hook(-.06)); // rodo de 34 cm
    g.push(tube(.011, 1.2, m.louro, L + .026, b + .06, .07, .011, 20), box(.04, .03, .27, m.capu, L + .026, b + 1.26, .035, .006), Array.from({ length: 13 }, (_, i) => box(.034, .08, .012, m.nogueira, L + .026, b + 1.29, -.09 + i * .0208)), hook(.07)); // vassoura de cabeça para cima
    const x = W / 2 - .07; g.push(box(.1, .045, .25, m.grafite, x, b, .035, .012), tube(.014, .6, e, x, b + .04, .035, .014, 24), tube(.046, .2, tone, x, b + .6, .035, .046, 40), tube(.047, .09, m.grafite, x, b + .8, .035, .04, 40), box(.034, .05, .12, m.grafite, x, b + .86, .06, .012), pipe([[x, b + .88, .1], [x, b + .96, .1], [x, b + 1.02, .06], [x, b + 1.02, .01], [x, b + .9, .0]], .013, P)); // aspirador vertical, 25 × 10 cm no pé
    const zb = -d / 2 + .018; g.push(box(.075, .115, .008, m.branco, x - .01, b + 1.13, zb, .003), [-.018, .018].map(q => box(.034, .034, .003, m.fendi, x - .01, b + 1.1875 + q * 1.1 - .017, zb + .005, .002)), pipe([[x - .01, b + 1.168, zb + .012], [x - .01, b + 1.1, zb + .035], [x, b + .95, zb + .05], [x, b + .84, -.01]], .003, P)); // tomada para o aspirador carregar guardado
    g.push([-.05, 0, .05].map((q, i) => [tube(.021, .17, [m.branco, m.capu, m.fendi][i], q, shelf + MDF, .09, .021, 28), tube(.01, .035, P, q, shelf + MDF + .17, .09, .01, 16)]), box(W - .03, .14, .17, m.capu, 0, shelf + MDF, -.07, .01)); // produtos de limpeza, longe da comida
    return moving(put(g), [flap(w, h - y, f, 0, y, d / 2 - .009, -1, false, true)]);
  },
  // Cristaleira de parede: moldura na cor dos armários, fundo de madeira, prateleiras e portas de vidro. Taças em cima, copos no meio, xícaras e pratos embaixo.
  cristaleira(w, d, h) {
    const m = materials(), f = m.chumbo, front = d / 2 - .009, k = d - .02, W = w - MDF * 2, step = (h - MDF) / 3, back = -d / 2, g = [shell(w, h, k, f, 0, 0, -.01), box(W, h - MDF * 2, .004, m.louro, 0, MDF, back + .009), [1, 2].map(i => box(W, .008, k - .035, m.cristal, 0, i * step, -.012)), box(W - .04, .005, .01, m.led, 0, h - MDF - .006, front - .035), box(W - .04, .005, .012, m.ledAmarelo || m.led, 0, -.005, back + .05)];
    const spin = (pts, x, y, z) => { const o = solid(metric(new T.LatheGeometry(pts.map(p => new T.Vector2(...p)), 24)), m.cristal); o.position.set(x, y, z); return o; };
    const wine = [[.001, 0], [.032, .001], [.03, .004], [.005, .008], [.004, .08], [.012, .09], [.034, .115], [.038, .145], [.031, .19]], cup = [[.001, 0], [.03, 0], [.034, .1]], row = (n, z, fn) => Array.from({ length: n }, (_, i) => fn((i - (n - 1) / 2) * (W - .1) / (n - 1), z));
    g.push([-.07, .05].map(z => row(Math.max(3, Math.round(W / .11)), z, (x, q) => spin(wine, x, step * 2 + .008, q))), [-.07, .05].map(z => row(Math.max(3, Math.round(W / .098)), z, (x, q) => spin(cup, x, step + .008, q))), ware(0, W - .08, MDF, -.02, 1, step - .05));
    return moving(put(g), [glazed(w / 2, h, f, -w / 4, 0, front, -1), glazed(w / 2, h, f, w / 4, 0, front, 1)].map(p => ({ ...p, turn: p.turn * .92 })));
  },
  // Cantinho do café: a cafeteira num nicho todo de madeira, na altura da bancada da pia (tampo), logo abaixo da cristaleira. Embaixo dele, três gavetas: talheres, utensílios e panelas.
  cafe(w, d, h, o) {
    const m = materials(), f = m[o.frente] || m.capu, T = o.tampo, t = .03, y = .1, F = T - t - y, W = w - MDF * 2, front = d / 2 - .009, k = d - .02, deep = .34, mz = d / 2 - .014;
    const g = [box(w - .004, y, d - .07, m.alvenaria, 0, 0, -.035), shell(w, F, k, f, 0, y, -.01), box(MDF, h - y - F, d, m.louro, -(w - MDF) / 2, y + F, 0, .001), box(w - MDF, t, d, m.louro, MDF / 2, T - t, 0, .001, true), box(w - MDF, MDF, d, m.louro, MDF / 2, h - MDF, 0, .001, true), box(w - MDF, h - T - MDF, .006, m.louro, MDF / 2, T, -d / 2 + .003)];
    g.push(coffee(-.105, T, -.02, .125, -.02, 1));
    // zi: de onde a gaveta começa por dentro até o fundo dela.
    const D = k - .045, zc = -D / 2 - MDF / 2, H1 = .19, H2 = .23, H3 = F - H1 - H2, tins = (v, fn) => v.map(fn), steel = m.escovado, wood = m.louro, bw = w - .09;
    const full = (H, Y, ...stuff) => { const q = drawer(w, H, D, f, 0, Y, front, true); q.g.add(put(...stuff)); return q; };
    const cutlery = [box(bw, .012, D - .03, wood, 0, .038, zc), tins([-1.5, -.5, .5, 1.5], q => box(.008, .05, D - .03, wood, q * bw / 4.02 + .0, .05, zc)), tins([-1, 0, 1], q => [0, 1, 2, 3].map(j => box(.012, .005, .19, steel, q * bw / 4 + (j - 1.5) * .02, .052, zc + (j % 2) * .008, .002)))];
    const tools = [tins([-.15, -.09, -.03], (q, j) => [box(.018, .014, .2, j === 1 ? m.preto : wood, q, .045, zc - .02, .005), box(.05, .012, .075, j === 1 ? m.preto : wood, q, .045, zc + .11, .01)]), tins([0, 1, 2], j => box(.13, .022, .2, [m.branco, m.capu, m.fendi][j], .11, .04 + j * .024, zc, .008))];
    const pan = (x, z, r, a, Y, mat) => [tube(r, a, mat, x, Y, z, r * 1.04, 40), tube(r * 1.05, .006, steel, x, Y + a, z, r * 1.05, 40), tube(.016, .02, m.preto, x, Y + a + .006, z, .02, 20)];
    const pans = [pan(-.095, zc + .02, .09, .1, .04, m.grafite), pan(.1, zc - .01, .1, .13, .04, m.aco)];
    return moving(put(g), [full(H3, y, pans), full(H2, y + H3, tools), full(H1, y + H3 + H2, cutlery)]);
  },
  // Varal retrátil: a caixa fica na parede e os quatro fios saem dela até o gancho da parede da frente. vao: distância entre as duas paredes. estica: os fios crescem ao puxar.
  varal(w, d, h, o) {
    const m = materials(), far = o.vao - d / 2, z0 = d / 2, L = far - .016 - z0, y = h / 2, lines = [-1.5, -.5, .5, 1.5].map(q => bar([q * w / 4.6, y, 0], [q * w / 4.6, y, L - .012], .0016, m.metal));
    return moving(put(box(w, h, d, m.branco, 0, 0, 0, .012), box(w - .03, .016, .002, m.grafite, 0, y - .008, d / 2 + .0002), Object.assign(box(w, .05, .014, m.branco, 0, y - .025, far - .0085, .005), { userData: { ponta: 1 } })), [{ g: put(lines, box(w - .02, .026, .018, m.branco, 0, y - .013, L - .009, .004)), at: [0, 0, z0], estica: 1 }]);
  },
  // Micro-ondas suspenso: uma prateleira grossa e duas laterais que sobem até o armário de cima e prendem nele e na parede. Sem fundo, para o ar sair; 10 cm livres atrás e dos lados, 12 em cima; embaixo, 27 cm até a pedra, para o balde da lixeira ficar em pé. Laterais (desenho do Victor): retas e recuadas, rentes à frente do armário de madeira, que tem 30 cm; só a prateleira, inteira por baixo delas, vem para a frente.
microparede(w, d, h) {
const m = materials(), t = .025, side = s => box(MDF, h - t - .001, .3, m.louro, s * (w - MDF) / 2, t, -d / 2 + .15, .001);
const q = counterMicro(0, t, -d / 2 + .012 + .1 + .34); return moving(put([-1, 1].map(side), box(w, t, d, m.louro, 0, 0, 0, .001, true), q.still), [q.part]);
},
// Lavanderia: tanque no canto e, de frente para o corredor, a lava e seca, sem portas. maquina e tanque: o meio de cada um; porta: começo e fim do armário do tanque. lixeira: a de embutir, no canto do fundo; lixz: a distância dela até o meio do tampo.
  lavanderia(w, d, h, o, px) {
    // Tanque de inox embaixo do tampo de quartzo: a tampa é um pedaço da própria pedra e sai no clique, para o lado, em cima da máquina.
    const tank = px(o.tanque), end = o.quina, stone = new T.Shape([[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]].map(p => new T.Vector2(...p))), cut = new T.Path(); cut.setFromPoints(oval(.42, .36, .03).map(([x, q]) => new T.Vector2(tank + x, -.04 - q))); const well = new T.Path(); if (o.lixeira) well.absarc(px(o.lixeira), -o.lixz, .108, 0, Math.PI * 2); stone.holes.push(...o.lixeira ? [cut, well] : [cut]); const top2 = new T.ExtrudeGeometry(stone, { depth: .02, bevelEnabled: false, curveSegments: 40 }); top2.rotateX(-Math.PI / 2); top2.translate(0, h - .02, 0); const slab2 = solid(metric(top2), materials().quartzo);
    const m = materials(), cab = m[o.frente] || m.capu, wash = px(o.maquina), [p0, p1] = o.porta, dx = (px(p0) + px(p1)) / 2, z = d / 2, e = m.escovado, g = [slab2, box(w, h - .02, .006, m.branco, 0, 0, -z + .006), box(MDF, h - .02, d - .03, cab, px(p0 - .01), 0, -.015), box(p1 - p0, .1, d - .08, m.alvenaria, dx, 0, -.04), box(p1 - p0, MDF, d - .05, m.branco, dx, .1, -.02), box(p1 - p0, .03, .01, cab, dx, h - .05, z - .042), box(MDF, h - .02, d - .032, cab, px(p1 + .004), 0, -.016), box(MDF, h - .02, d - .032, cab, px(end - .009), 0, -.016)];
    const { still, parts } = dryer(wash, -z); g.push(still);
    // Gavetão do tanque: o cesto de roupa suja inteiro sai junto com a frente. A bandeja e o cesto passam por baixo do sifão (53 cm do chão). Abre 42 cm: em frente há 50 até o armário de vassouras.
    const hamper = (c, W) => { const H = h - .123, b = m.branco, k = m.cesto || (m.cesto = std('#b79a78', .9)), D = .44, q = -D / 2 - MDF / 2, bw = W - .13, bd = .39, bh = .35, y = .04, t = .012;
      const wall = [[-1, 1].map(s => box(t, bh, bd, k, s * (bw - t) / 2, y, q)), [-1, 1].map(s => box(bw - t * 2, bh, t, k, 0, y, q + s * (bd - t) / 2)), box(bw - t * 2, t, bd - t * 2, k, 0, y, q)], ribs = [.05, .11, .17, .23, .29].flatMap(v => [[-1, 1].map(s => box(.004, .006, bd + .004, m.nogueira, s * bw / 2, y + v, q)), [-1, 1].map(s => box(bw + .004, .006, .004, m.nogueira, 0, y + v, q + s * bd / 2))]), rim = [[-1, 1].map(s => box(.022, .02, bd + .012, m.nogueira, s * (bw - .01) / 2, y + bh - .012, q, .004)), [-1, 1].map(s => box(bw - .03, .02, .022, m.nogueira, 0, y + bh - .012, q + s * (bd - .01) / 2, .004))];
      const roupa = [box(bw - .03, .2, bd - .03, m.fendi, 0, y + t, q, .04), ball(.13, b, -.09, y + .22, q + .05, 1, .5, .95), ball(.12, m.capu, .09, y + .22, q - .05, 1, .5, 1), ball(.1, m.fendi, .1, y + .22, q + .1, 1, .5, .8), ball(.1, m.cesto, -.1, y + .21, q - .1, 1.1, .5, .8)];
      return { g: put(box(W - .003, H - .003, MDF, cab, 0, .0015, 0, .001), box(W - .07, .008, D, b, 0, .03, q), [-1, 1].map(s => box(.014, .14, D, b, s * (W / 2 - .036), .03, q)), box(W - .07, .14, .014, b, 0, .03, -D - MDF / 2 + .007), wall, ribs, rim, roupa), at: [c, .1, z - .022], slide: .42 }; };
    // Em cima: torneira, tampa do tanque recortada no tampo e cafeteira.
    const tap = tank, tz = -z + .1; g.push(tube(.022, .012, e, tap, h, tz), tube(.011, .16, e, tap, h, tz), pipe([[tap, h + .15, tz], [tap, h + .2, tz + .01], [tap, h + .235, tz + .06], [tap, h + .21, tz + .12], [tap, h + .16, tz + .13]], .01, e), box(.05, .012, .012, e, tap + .03, h + .035, tz, .003), tube(.004, .05, e, tap + .052, h + .035, tz));
    const deepTank = [[.42, .36, .03, h - .02], [.4, .34, .04, h - .24], [.36, .3, .05, h - .262], [.1, .1, .05, h - .266]], inox = m.cuba || (m.cuba = Object.assign(e.clone(), { color: new T.Color('#c3c8ce'), metalness: .4, roughness: .2 })); g.push([loft(deepTank, inox), loft(deepTank.map(([a, b, r, y]) => [a + .006, b + .006, r, y - .002]), inox, true)].map(q => { q.position.set(tank, 0, .04); return q; }), tube(.045, .002, m.metal, tank, h - .2675, .04), tube(.034, .001, m.grafite, tank, h - .2652, .04), tube(.03, .12, m.grafite, tank, h - .39, .04));
    const lidStone = new T.ExtrudeGeometry(new T.Shape(oval(.415, .355, .028).map(([x, q]) => new T.Vector2(x, -q))), { depth: .0195, bevelEnabled: false }); lidStone.rotateX(-Math.PI / 2); const cover = { g: put(solid(metric(lidStone), m.quartzo), tube(.016, .0012, m.escovado, 0, .0195, .13, .016, 32), tube(.0125, .0006, m.grafite, 0, .0207, .13, .0125, 32)), at: [tank, h - .0195, .04], arc: [px(.77) - tank, .02, .07] };
    g.push(box(.04, h - .12, .1, cab, px(end + .02), .1, z - .063), box(.08, .03, .08, cab, px(end + .04), h - .05, z - .08), box(.08, .1, .1, m.alvenaria, px(end + .04), 0, z - .13), box(.06, .1, .12, m.alvenaria, px(end + .11), 0, z - .06)); // acabamento da quina com a frente ao lado do forno
    // A máquina fica à vista e sai reta para a frente.
    g.push(box(px(p1 + .004) - px(end - .009) - .019, h - .868, .012, cab, wash, .848, z - .02)); // a régua fecha o vão entre a máquina e a pedra
    // A frente do gavetão para no meio da divisória; duas réguas fecham os lados da máquina: não sobra fresta.
    const meet = p1 + .0045; g.push(box(.0065, h - .126, MDF, cab, px(p1 + .0085), .1015, z - .022, .001), box(.0165, h - .126, MDF, cab, px(end - .0088), .1015, z - .022, .001));
    const all = [hamper((px(p0) + px(meet)) / 2, meet - p0), cover, ...parts], bin = o.lixeira && steelBin(px(o.lixeira), h, o.lixz, all.length, [px(1.1), .08], [px(1.12), -.17]); if (bin) { g.push(bin.still); all.push(...bin.parts); } // tampa e balde pousam embaixo do micro-ondas
    return moving(put(g), all);
  },
  // Cama arrumada: edredom que cai dos lados e no pé, com dobra virada e travesseiros cheios.
  cama(w, d, h) {
    const m = materials(), b = cloth('#b8aa9a'), s = cloth('#f6f3ee'), v = cloth('#cbbfae'), top = h - .05, g = [box(w - .02, .24, d - .02, b, 0, .06, 0, .02), box(w - .012, top - .3, d - .02, s, 0, .3, 0, .06)];
    const wave = (x, y) => Math.sin(x * 5.1 + Math.sin(y * 3.7) * 1.4) * .5 + Math.sin(y * 7.3 + Math.sin(x * 4.3 + 1.7) * 1.8) * .5, crease = (x, y) => { let q = 0; for (const [k, a, o, n] of [[9, .5, .3, 1], [13, -.7, 1.9, .7], [17, 1.25, 4.1, .5], [23, -.25, 2.6, .3]]) { const r = 1 - Math.abs(Math.sin((x * Math.cos(a) + y * Math.sin(a)) * k * .5 + o + wave(x * 1.3 + o, y * 1.3) * 1.5)); q += r ** 5 * n; } return q; };
    // Pano estendido: s1 a s2 é o comprimento a partir da cabeceira. Passando da beirada, ele dobra e desce; na quina do pé, abre em leque.
    const cloak = (z0, z1, lift, drop, foot, mat, deep, nx, ny) => {
      const R = .035, half = w / 2 - R + .008, end = d / 2 - R + .008, wide = half + drop, long = (foot ? end + drop : z1) - z0, q = skin(nx, ny, (i, j) => {
        const x0 = (1 - i * 2) * wide, zz = z0 + j * long, side = Math.sign(x0), over = Math.max(0, Math.abs(x0) - half), past = foot ? Math.max(0, zz - end) : 0, far = Math.min(Math.hypot(over, past), drop), turn = Math.min(far / R, Math.PI / 2), out = Math.sin(turn) * R, fall = far > R * 1.5708 ? R + far - R * 1.5708 : (1 - Math.cos(turn)) * R, a = Math.atan2(past, over), hang = far / drop, along = over > past ? zz : x0 + 3;
        const ripple = hang > 0 ? (Math.sin(along * 21 + Math.sin(along * 6.3) * 1.9) * .5 + .5) * .024 * hang ** 1.3 : 0, puff = lift + (.016 + .015 * wave(x0 * 1.1, zz * 1.1) + .015 * crease(x0, zz)) * (1 - hang), edge = Math.min(1, j * long / .03), edge2 = foot ? 1 : Math.min(1, (1 - j) * long / .03), roll = -deep * (1 - Math.sqrt(1 - (1 - edge) ** 2)) - deep * (1 - Math.sqrt(1 - (1 - edge2) ** 2));
        const nudge = lift * Math.min(1, hang * 4) + ripple + roll * Math.min(1, hang * 4);
        return [side * Math.min(Math.abs(x0), half) + side * (out + nudge) * (far ? Math.cos(a) : 0), top - fall + puff + roll * (1 - hang), Math.min(zz, foot ? end : 9) + (out + nudge) * (far ? Math.sin(a) : 0)];
      }, mat), uv = q.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * wide * 2, uv.getY(i) * long); return q;
    };
    g.push(cloak(-d / 2 + .78, 0, .012, .34, true, s, .02, 132, 118), cloak(-d / 2 + .67, -d / 2 + 1.05, .036, .315, false, v, .022, 132, 34));
    // Travesseiro: cheio no meio, fino na beirada, com as pontas um pouco puxadas.
    const pillow = (pw, ph, pt, mat, k) => [1, -1].map(f => { const q = skin(44, 32, (i, j) => { const x = i * 2 - 1, y = j * 2 - 1, X = f * x, fat = ((1 - x ** 4) * (1 - y ** 4)) ** .55, sag = .012 * Math.sin(X * 5 + k) * Math.sin(y * 4 + k * 2) * fat + .0075 * Math.sin(Math.atan2(y - .1, X * 1.3) * 11 + k * 3 + Math.sin(X * 6 + k) * 1.2) * Math.min(1, Math.hypot(x, y)) ** 2 * fat ** .7; return [X * pw / 2 * (1 - .045 * (1 - y * y)), ph / 2 + y * ph / 2 * (1 - .06 * (1 - x * x)), f * (fat * pt / 2 + sag)]; }, mat), uv = q.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * pw, uv.getY(i) * ph); return q; });
    const prop = (list, x, y, z, a, b) => { const q = put(list); q.rotation.set(a, b, 0); q.position.set(x, y, z); return q; };
    for (const x of [-1, 1]) g.push(prop(pillow(w * .48, .43, .19, s, x), x * w * .242, top - .012, -d / 2 + .21, -.42, x * -.03), prop(pillow(w * .42, .35, .16, v, x + 2), x * w * .225, top + .002, -d / 2 + .37, -.6, x * .05), box(.06, .06, .06, m.preto, x * (w / 2 - .1), 0, d / 2 - .1), box(.06, .06, .06, m.preto, x * (w / 2 - .1), 0, -d / 2 + .1));
    return put(g);
  },
  // Painel de madeira atrás da cama, liso, com uma emenda fina em cada divisa da lista.
  painelcama(w, d, h, o, px) { const m = materials(), cuts = [-w / 2, ...(o.emendas || []).map(px), w / 2]; return put(box(w, h, d - .004, m.fundo, 0, 0, -.002), cuts.slice(1).map((x, i) => box(x - cuts[i] - .003, h, .004, m.natural, (x + cuts[i]) / 2, 0, d / 2 - .002, 0))); },
  // Criado suspenso: tampo de madeira e duas gavetas sem puxador. enfeite: 1 porta-retrato, 2 livro.
  criado(w, d, h, o) {
    const m = materials(), f = m.greige, t = .025, H = (h - t) / 2, g = [shell(w, h - t, d - .02, f, 0, 0, -.01), box(w, t, d, m.natural, 0, h - t, 0, .001, true)];
    if (o.enfeite === 1) g.push(lean(put(box(.1, .14, .012, m.natural, 0, 0, 0, .002), box(.078, .118, .002, m.branco, 0, .011, .0065), box(.05, .07, .001, m.fendi, 0, .035, .0078)), -.14).tap(q => { q.position.set(0, h + .002, -d / 2 + .1); }));
    if (o.enfeite === 2) g.push(box(.14, .022, .2, m.fendi, .06, h, .02, .002), box(.12, .018, .17, m.branco, .065, h + .022, .02, .002));
    return moving(put(g), [0, 1].map(i => drawer(w, H, d - .08, f, 0, i * H, d / 2 - .009, true)));
  },
  // Arandela: disco na parede, haste curva e o globo (o globo e a luz são postos na montagem da cena, para acender no clique).
  arandela(w, d, h) { const m = materials(), e = m.escovado, z = -d / 2, disc = tube(.032, .012, e, 0, 0, 0, .032, 40); disc.rotation.x = Math.PI / 2; disc.position.set(0, .03, z + .006); return put(disc, pipe([[0, .03, z + .01], [0, .03, z + .05], [0, .045, z + .08], [0, .09, z + .085]], .005, e), tube(.018, .012, e, 0, .088, z + .085, .022, 32)); },
  // Guarda-roupa de correr com a ponta em nichos de madeira virados para a porta do quarto. nicho: quanto os nichos tiram do comprimento; vaos: quantos são.
  guardaroupa(w, d, h, o) {
    const m = materials(), f = m.greige, b = m.branco, N = o.nicho, W = w - N, cx = -N / 2, L = -w / 2, base = .06, D = d - .05, zc = -.025, back = -d / 2, g = [], T0 = h - .03;
    g.push(box(w, base, d - .03, f, 0, 0, -.015), box(W, MDF, D, f, cx, base, zc), box(W, h - T0, d, f, cx, T0, 0), box(MDF, T0 - base, d, f, L + MDF / 2, base, 0), box(MDF, T0 - base, D, b, cx, base, zc), box(W, T0 - base, .006, b, cx, base, back + .003));
    // Lado da porta: cabideiro com casacos e camisas; em cima, uma prateleira alta.
    const half = W / 2 - MDF * 1.5, xa = cx + W / 4, xb = cx - W / 4, y0 = base + MDF, wear = m.roupas || (m.roupas = ['#4a4d57', '#b9a48c', '#e9e4db', '#7d8a94', '#2f3136', '#c8b7a6', '#8c6f62', '#f1eee8'].map(v => std(v, .95)));
    g.push([xa, xb].map(x => box(half, MDF, D - .02, b, x, 2.06, zc)), bar([xa - half / 2, 1.98, zc], [xa + half / 2, 1.98, zc], .012, m.metal));
    for (let i = 0; i < 13; i++) { const x = xa - half / 2 + .05 + i * (half - .1) / 12, H = [1.02, .78, .8, .76, 1.05][i % 5]; g.push(box(.026, H, .4 - (i % 3) * .02, wear[(i * 3) % 8], x, 1.92 - H, zc, .012), bar([x, 1.92, zc], [x, 1.98, zc], .002, m.metal)); }
    g.push([0, 1].map(i => box(half - .01, .2, D - .06, f, xa, y0 + i * .205, zc + .01, .002)), [0, 1].map(i => box(.1, .01, .012, m.preto, xa, y0 + .165 + i * .205, zc + D / 2 - .015, .002)));
    // Lado da cama: prateleiras com roupa dobrada.
    [.42, .76, 1.1, 1.44, 1.75].forEach((y, r) => { g.push(box(half, MDF, D - .02, b, xb, y, zc)); for (let i = 0; i < 3; i++) for (let j = 0; j < 3 + (i + r) % 2; j++) g.push(box(.17, .032, .27, wear[(i * 2 + j * 3 + r) % 8], xb + (i - 1) * .2, y + MDF + j * .034, zc + .03, .01)); });
    g.push([-1, 1].map(s => box(.28, .2, .34, m.fendi, xb + s * .155, y0, zc, .01)), [[xa, 0], [xb, 1]].map(([x, i]) => box(half - .1, .17, .34, i ? m.capu : m.fendi, x, 2.06 + MDF, zc, .01)));
    // Nichos: moldura areia, fundo e prateleiras de madeira.
    const X = w / 2, xn = X - N / 2, n = o.vaos, in0 = back + .035, in1 = d / 2 - .035, dz = in1 - in0, zn = (in0 + in1) / 2, y1 = h - .05, step = (y1 - base - .02) / n, wood = m.natural;
    g.push(box(MDF, h - base, d, f, X - N + MDF / 2, base, 0), box(N - MDF, h - base, .017, f, xn + MDF / 2, base, back + .0085), box(N - MDF, h - base, .017, f, xn + MDF / 2, base, d / 2 - .0085), box(N - MDF, h - y1, d - .034, f, xn + MDF / 2, y1, 0), box(N - MDF, .02, d - .034, f, xn + MDF / 2, base, 0));
    g.push([-1, 1].map(s => box(.018, y1 - base, .018, f, X - .009, base, s * (d / 2 - .026))), box(.004, y1 - base - .02, d - .034, wood, X - N + MDF + .002, base + .02, 0), [-1, 1].map(s => box(N - MDF - .02, y1 - base - .02, .004, wood, xn + MDF / 2 - .01, base + .02, s * (d / 2 - .019))));
    for (let i = 1; i < n; i++) g.push(box(N - MDF - .004, .025, d - .042, wood, xn + MDF / 2, base + .02 + i * step - .0125, 0, .001, true));
    g.push(box(N - MDF - .004, .006, d - .042, wood, xn + MDF / 2, base + .02, 0, 0, true));
    const at = i => base + .02 + i * step + (i ? .0125 : .006); g.push(tube(.045, .15, m.vaso, X - .11, at(3), -.05, .03, 40), tube(.03, .09, m.nogueira, X - .1, at(3), .07, .036, 40), box(.13, .024, .19, m.fendi, X - .11, at(2), -.03, .002), box(.12, .02, .17, m.branco, X - .11, at(2) + .024, -.03, .002), ball(.045, m.capu, X - .1, at(2) + .044 + .038, -.03, 1, .85, 1), tube(.05, .11, m.branco, X - .11, at(4), .03, .05, 40));
    // Duas portas de correr: cada uma passa pela frente da outra. so: só uma fica aberta por vez.
    const pw = W / 2 + .012, ph = T0 - base - .006, door = (sx, z, k) => { const p = put(box(pw, ph, MDF, f, 0, 0, 0, .001), k === 1 && o.espelho && box(pw - .06, ph - .04, .001, m.espelho, 0, .02, .0093, 0), box(.018, ph, .004, m.metal, -sx * (pw / 2 - .009), 0, MDF / 2 + .002, .001)); return { g: p, at: [cx + sx * (W / 2 - pw / 2 - MDF * .5), base + .003, z], corre: -sx * (W - pw - MDF), so: k, porta: [pw, ph] }; };
    return moving(put(g), [door(1, d / 2 - .009, 1), door(-1, d / 2 - .031, 2)]);
  },
  cabeceira(w, d, h) { const c = cloth('#a99a89'), n = Math.round(w / .23), g = []; for (let i = 0; i < n; i++) g.push(box(w / n - .004, h, d, c, -w / 2 + (i + .5) * w / n, 0, 0, .02)); return put(g); },
  armario(w, d, h, o) {
    const m = materials(), f = m[o.cor] || m.areia, n = o.portas || 2, base = o.suspenso ? 0 : .06, g = [box(w, h - base, d - .03, f, 0, base, -.015), base && box(w, base, d - .07, m.grafite, 0, 0, -.035)];
    if (o.correr) { const k = w / n + .02; for (let i = 0; i < n; i++) { const x = -w / 2 + k / 2 + i * (w - k) / (n - 1 || 1); g.push(box(k, h - base - .02, .016, o.espelho === i ? m.espelho : f, x, base + .01, d / 2 - .018 + (i % 2) * .017, .002), box(.012, h - base - .02, .02, m.preto, x + (i ? 1 : -1) * (k / 2 - .006), base + .01, d / 2 - .016 + (i % 2) * .017)); } }
    else g.push(doors(n, w, h - base, d / 2 - .009, base, f, o.suspenso ? 0 : 'meio', m));
    if (o.luz) g.push(box(w - .1, .006, .012, m.led, 0, -.006, d / 2 - .08));
    return put(g);
  },
  nicho(w, d, h) { const m = materials(), s = m.carvalho, g = [box(w, h, .015, s, 0, 0, -d / 2 + .008), box(.018, h, d, s, -w / 2 + .009), box(.018, h, d, s, w / 2 - .009)]; for (const y of [0, .5, .85, 1.2, h - .018]) g.push(box(w - .03, .018, d - .01, s, 0, y, 0, 0, true)); return put(g, books(w * .6, .22, .87, 0, .16), tube(.045, .13, m.vaso, 0, .518, .12), tube(.05, .1, m.led, 0, 1.22, .1)); },
  tampo(w, d, h, o, px) { return put(box(w, .032, d, materials().tampo, 0, h - .032, 0, .004, true), (o.maos || []).map(p => bracket(d, h, px(p)))); },
  // Baú da moto (Pro Tork Smart Box 2, 45 litros, lente fumê) guardado em pé, na ponta: 59 de altura, 45 de fundo e 29 de largura. A lente olha para a porta.
  bauleto(w, d, h) {
    const L = h, D = d, H = w, rad = Math.PI / 180, body = std('#26272b', .6), rim = std('#1d1e21', .5), dark = std('#121316', .6), g = [], bend = v => Math.sign(v) * Math.abs(v) ** .66;
    // s: tamanho do contorno naquela altura; y: altura, de 0 a 1.
    const at = (a, s, y) => [L / 2 * s * bend(Math.sin(a * rad)), H * y, D / 2 * s * bend(Math.cos(a * rad))];
    const sheet = (nx, ny, point, mat) => { const P = [], V = [], I = []; for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { P.push(...point(i / nx, j / ny)); V.push(i / nx, j / ny); } for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const k = j * (nx + 1) + i, m = k + nx + 1; I.push(k, k + 1, m + 1, k, m + 1, m); } const q = new T.BufferGeometry(); q.setAttribute('position', new T.BufferAttribute(new Float32Array(P), 3)); q.setAttribute('uv', new T.BufferAttribute(new Float32Array(V), 2)); q.setIndex(I); q.computeVertexNormals(); return solid(q, mat); };
    const curve = pts => { const c = new T.CatmullRomCurve3(pts.map(([s, y]) => new T.Vector3(s, y, 0)), false, 'centripetal'); return p => { const v = c.getPoint(Math.min(1, Math.max(0, p))); return [Math.max(0, v.x), v.y]; }; };
    const tub = curve([[0, 0], [.6, 0], [.8, .012], [.86, .09], [.91, .28], [.955, .47]]), lid = curve([[.985, .555], [.965, .66], [.915, .79], [.82, .9], [.66, .97], [.36, .996], [0, 1]]), ring = curve([[.95, .455], [.995, .462], [1, .48], [1, .54], [.995, .556], [.97, .562]]);
    for (const [f, ny, mat] of [[tub, 24, body], [ring, 10, rim], [lid, 30, body]]) g.push(sheet(112, ny, (u, v) => at(u * 360 - 180, ...f(v)), mat));
    // Lente fumê: três partes, com fileiras de pontinhos e o nome em relevo.
    const lens = mapped(paint(1024, 512, (c, W, Q) => {
      const k = c.createLinearGradient(0, 0, 0, Q); k.addColorStop(0, '#6a5444'); k.addColorStop(.45, '#46382f'); k.addColorStop(1, '#2a221e'); c.fillStyle = k; c.fillRect(0, 0, W, Q);
      for (let y = 14; y < Q; y += 17) for (let x = 6; x < W; x += 11) { c.fillStyle = 'rgba(226,196,164,' + (.2 + rnd() * .3) + ')'; c.fillRect(x, y, 6, 3); }
      c.fillStyle = 'rgba(28,22,19,.75)'; c.font = 'italic 900 62px Arial'; c.textAlign = 'center'; c.fillText('PRO TORK', W / 2, Q * .4); c.strokeStyle = '#141110'; c.lineWidth = 7; for (const s of [-1, 1]) { c.beginPath(); c.moveTo(W / 2 + s * 215, 0); c.lineTo(W / 2 + s * 170, Q); c.stroke(); }
      c.lineWidth = 16; c.strokeRect(0, 0, W, Q);
    }), .1);
    const pane = (wide, grow, o, mat) => g.push(sheet(64, 12, (u, v) => { const a = (u * 2 - 1) * wide, q = Math.abs(u * 2 - 1), lo = .03 + .13 * q * q - grow, hi = .4 + .06 * q * q + grow, m = (lo + hi) / 2, k = Math.max(.02, (1 - q ** 8) ** .5), [s, y] = lid(m + (hi - lo) / 2 * k * (v * 2 - 1)); return at(a, s + o * 4, y + o); }, mat));
    pane(77, .02, .003, dark); pane(75, 0, .006, lens);
    // Fecho com o botão vermelho e a etiqueta em cima.
    g.push(box(.085, H * .36, .02, dark, 0, H * .1, D / 2 * .955, .005), box(.06, .03, .012, rim, 0, H * .37, D / 2 * .985, .004), box(.026, .014, .01, std('#c8202b', .4), 0, H * .13, D / 2 * .985, .003), ball(.011, materials().metal, 0, H * .24, D / 2 * .975, 1, 1, .5));
    const tag = solid(new T.PlaneGeometry(.045, .035), mapped(paint(256, 200, (c, W, Q) => { c.fillStyle = '#e9e9e6'; c.fillRect(0, 0, W, Q); c.fillStyle = '#1b1c1f'; c.fillRect(12, 12, W - 24, 84); c.fillStyle = '#e9e9e6'; c.font = 'italic 900 62px Arial'; c.textAlign = 'center'; c.fillText('TORK', W / 2, 76); c.fillStyle = '#1b1c1f'; c.font = '700 34px Arial'; c.fillText('SMART', W / 2, 138); c.fillText('BOX', W / 2, 176); }), .5)); tag.rotation.x = -Math.PI / 2; tag.position.set(0, H + .001, D * .06); g.push(tag);
    const c = put(g); c.rotation.z = Math.PI / 2; c.position.set(H / 2, L / 2, 0); return put(c);
  },
  // Bag de entregas do Victor (Galpão, com isopor): corpo de 44 × 40 × 36 cm e o bolso de cima, de uns 11 cm (tirado da foto). A alça de mão passa da altura, porque é mole.
  bag(w, d, h) {
    const H = .36, top = h - H, black = cloth('#1d1e21'), band = std('#101114', .75), zip = std('#2b2c30', .45), chrome = materials().metal, f = d / 2 - .012, g = [box(w - .02, H - .012, d - .024, black, 0, .012, 0, .022)];
    for (const x of [-1, 1]) for (const z of [-1, 1]) g.push(tube(.014, .012, band, x * (w / 2 - .06), 0, z * (d / 2 - .06)));
    // Frente: plástico brilhante com o nome e duas faixas refletivas nos cantos de cima.
    const face = mapped(paint(1024, 800, (c, W, Q) => {
      const k = c.createLinearGradient(0, 0, W, Q); k.addColorStop(0, '#33363c'); k.addColorStop(.5, '#1c1e24'); k.addColorStop(1, '#3a3c40'); c.fillStyle = k; c.fillRect(0, 0, W, Q);
      c.strokeStyle = '#c9ccd0'; c.lineWidth = 58; for (const s of [0, 1]) { c.beginPath(); c.moveTo(s ? W + 20 : -20, 300); c.quadraticCurveTo(s ? W - 190 : 190, 210, s ? W - 230 : 230, -20); c.stroke(); }
      c.save(); c.translate(W / 2, Q * .56); c.rotate(-.05); c.fillStyle = '#f1f2f3'; c.textAlign = 'center'; c.font = 'italic 900 285px "Brush Script MT", "Segoe Script", Georgia, serif'; c.fillText('Galpão', -50, 0); c.font = 'italic 400 112px "Segoe Print", "Comic Sans MS", cursive'; c.fillText('salvou', 235, 112); c.strokeStyle = '#f1f2f3'; c.lineWidth = 6; for (const y of [62, 84]) { c.beginPath(); c.moveTo(-370, y); c.lineTo(20, y); c.stroke(); } c.restore();
    }), .14);
    g.push(box(w - .03, H - .03, .014, band, 0, .02, f, .006)); const front = solid(new T.PlaneGeometry(w - .07, H - .07), face); front.position.set(0, H / 2 + .003, f + .0085); g.push(front);
    // Zíper em volta da frente, com os dois puxadores embaixo.
    const zf = f + .007, a = w / 2 - .025, lo = .034, hi = H - .021, way = [], R = .022;
    for (let n = 0; n <= 10; n++) way.push([-a, lo + (hi - R - lo) * n / 10, zf]);
    for (let n = 1; n <= 6; n++) { const k = Math.PI / 2 * n / 6; way.push([-a + R - Math.cos(k) * R, hi - R + Math.sin(k) * R, zf]); }
    for (let n = 1; n <= 10; n++) way.push([-a + R + (a - R) * n / 10, hi, zf]);
    g.push(pipe([...way, ...way.slice(0, -1).reverse().map(([x, y, z]) => [-x, y, z])], .0035, zip));
    for (const s of [-1, 1]) g.push(box(.009, .026, .004, chrome, s * a, .014, zf + .006, .0015));
    // Bolsos dos lados, franzidos no elástico.
    for (const s of [-1, 1]) {
      const n = 48, P = [], V = [], I = []; for (let j = 0; j <= 14; j++) for (let i = 0; i <= n; i++) { const u = i / n, v = j / 14, edge = Math.min(1, Math.min(u, 1 - u) * 9), puff = (.005 + .013 * Math.sin(Math.PI * Math.min(1, v * .85 + .1))) * edge ** .6 + .003 * Math.sin(u * 58) * v * v * edge; P.push(s * (w / 2 - .011 + puff), .02 + (.21 + .008 * Math.sin(u * 6.28)) * v, (u - .5) * (d - .07)); V.push(u, v); }
      for (let j = 0; j < 14; j++) for (let i = 0; i < n; i++) { const k = j * (n + 1) + i, m = k + n + 1; s > 0 ? I.push(k, m, m + 1, k, m + 1, k + 1) : I.push(k, m + 1, m, k, k + 1, m + 1); }
      const q = new T.BufferGeometry(); q.setAttribute('position', new T.BufferAttribute(new Float32Array(P), 3)); q.setAttribute('uv', new T.BufferAttribute(new Float32Array(V), 2)); q.setIndex(I); q.computeVertexNormals(); g.push(solid(q, black));
      const rim = []; for (let i = 0; i <= n; i += 2) { const k = (14 * (n + 1) + i) * 3; rim.push([P[k], P[k + 1], P[k + 2]]); } g.push(pipe(rim, .0045, band));
    }
    // Bolso de cima, arredondado, com zíper, e a alça de mão.
    const pw = w * .64, pd = d * .5, e = .012, s = new T.Shape(); s.moveTo(-pw / 2 + e, 0); s.bezierCurveTo(-pw / 2 + e, top * .55, -pw * .34, top - e, -pw * .16, top - e); s.lineTo(pw * .16, top - e); s.bezierCurveTo(pw * .34, top - e, pw / 2 - e, top * .55, pw / 2 - e, 0); s.closePath();
    const geo = new T.ExtrudeGeometry(s, { depth: pd - e * 2, bevelEnabled: true, bevelSize: e, bevelThickness: e, bevelSegments: 5, curveSegments: 18 }); geo.translate(0, H - .002, -pd / 2 + e - d * .1); g.push(solid(metric(geo), black));
    const pz = pd / 2 - d * .1; g.push(box(pw + .03, .008, pd + .03, band, 0, H - .004, -d * .1, .003), pipe([[-pw * .44, H + .02, pz + .001], [-pw * .37, H + top * .55, pz + .001], [-pw * .15, H + top * .84, pz + .001], [pw * .15, H + top * .84, pz + .001], [pw * .37, H + top * .55, pz + .001], [pw * .44, H + .02, pz + .001]], .0035, zip));
    const strap = (pts, wide) => { const m = pipe(pts.map(([x, y, z]) => [x / wide, y, z]), .0035, band); m.scale.x = wide; return m; };
    g.push(strap([[0, H + top - .012, -d * .1 - pd * .36], [0, H + top + .025, -d * .1 - pd * .33], [0, H + top + .055, -d * .1 - pd * .1], [0, H + top + .03, -d * .1 + pd * .2], [0, H + top - .004, -d * .1 + pd * .3]], 4));
    // Alças das costas.
    for (const x of [-.09, .09]) g.push(strap([[x, H - .03, -d / 2 + .012], [x, H * .72, -d / 2 - .016], [x * 1.15, H * .4, -d / 2 - .014], [x * 1.3, .05, -d / 2 + .012]], 7));
    return put(g);
  },
  // Armário de uma porta no canto, embaixo da mesa: de um lado tem lateral, do outro é a parede. A régua fixa encostada na parede deixa a porta abrir sem raspar o puxador.
  nichoporta(w, d, h) {
    const m = materials(), foot = .04, side = .04, dw = w - side, x = -side / 2, H = h - foot, t = H / 3, front = d / 2 - MDF / 2, cm = v => Math.round(v * 100);
    const door = { g: put(box(dw - .003, H - .003, MDF, m.laca, -dw / 2, .0015, 0, .001), box(.14, .01, .016, m.preto, -dw + .1, t * 2.5 - .005, MDF / 2 + .008, .002)), at: [x + dw / 2, foot, front], axis: 'y', turn: 1.58 };
    const g = moving(put(box(w - MDF, foot, d - .06, m.grafite, MDF / 2, 0, -.03), box(w - MDF, MDF, d - MDF - .002, m.laca, MDF / 2, foot, -MDF / 2 - .001), box(side - .002, H, MDF, m.laca, w / 2 - side / 2, foot, front, .001), box(MDF, h, d - MDF - .002, m.laca, -w / 2 + MDF / 2, 0, -MDF / 2 - .001, .001)), [door]);
    g.userData.medidas = ['Largura ' + cm(w) + ' cm', 'Altura ' + cm(h) + ' cm', 'Profundidade ' + cm(d) + ' cm', 'Porta ' + cm(dw) + ' × ' + cm(H) + ' cm', 'Régua fixa na parede ' + cm(side) + ' cm', 'Por dentro ' + cm(w - MDF) + ' × ' + cm(H - MDF) + ' × ' + cm(d - MDF) + ' cm']; return g;
  },
  // Gaveteiro de três gavetas, do chão até o tampo da mesa. medidas: o que aparece quando ele está marcado, em centímetros.
  gaveteiro(w, d, h) {
    const m = materials(), foot = .04, t = (h - foot) / 3, deep = d - MDF - .04, cm = v => Math.round(v * 100);
    const g = moving(put(box(w, foot, d - .06, m.grafite, 0, 0, -.03), shell(w, h - foot, d - MDF - .002, m.laca, 0, foot, -MDF / 2 - .001)), [0, 1, 2].map(i => drawer(w, t, deep, m.laca, 0, foot + i * t, d / 2 - MDF / 2)));
    g.userData.medidas = [`Largura ${cm(w)} cm`, `Altura ${cm(h)} cm`, `Profundidade ${cm(d)} cm`, `Frente de cada gaveta ${cm(w)} × ${cm(t)} cm`, `Gaveta por dentro ${cm(w - .086)} × ${cm(deep - .014)} cm, laterais de ${cm(t * .62)} cm`]; return g;
  },
  // Gabinete aquário aberto na frente e no lado de quem usa: placa-mãe, cooler, memórias, placa de vídeo e ventoinhas de verdade lá dentro (claro: branco).
  torre(w, d, h, o = {}) {
    const m = materials(), shell = o.claro ? m.branco : std('#202126', .5), dark = std(o.claro ? '#dcdde0' : '#15161a', .7), part = std(o.claro ? '#f2f2f3' : '#2c2e34', .5), board = std('#1c2026', .7), t = .012, L = -w / 2, R = w / 2, F = d / 2, K = -d / 2;
    const glow = (o.claro ? ['#ffffff', '#ffe3f0'] : ['#ff3fa4', '#39d6ff', '#7a5cff']).map(c => std(c, .5, { emissive: c, emissiveIntensity: o.claro ? .25 : .7 }));
    const g = [box(w, .022, d, shell, 0, .012, 0, .004), box(w, .018, d, shell, 0, h - .018, 0, .004), box(t, h - .04, d, shell, R - t / 2, .03, 0), box(w, h - .04, t, shell, 0, .03, K + t / 2), box(t, h - .04, t, shell, L + t / 2, .03, F - t / 2), box(.003, h - .045, d - .03, dark, R - t - .002, .034, 0), box(w - .03, h - .045, .003, dark, 0, .034, K + t + .002)];
    const fan = (x, y, z, turn, k) => { const e = new T.Group(), ring = solid(new T.TorusGeometry(.05, .0045, 8, 36), glow[k % glow.length]), rim = solid(new T.TorusGeometry(.057, .004, 6, 36), part); e.add(ring, rim, lean(tube(.017, .012, part, 0, -.006), Math.PI / 2)); for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2, b = box(.03, .017, .003, part, 0, -.0085); b.position.set(Math.cos(a) * .031, Math.sin(a) * .031, 0); b.rotation.set(.5, 0, a, 'ZXY'); e.add(b); } e.position.set(x, y, z); turn === 'y' ? e.rotation.x = -Math.PI / 2 : turn === 'x' ? e.rotation.y = -Math.PI / 2 : 0; g.push(e); };
    for (let i = 0; i < 3; i++) { fan(-.01, .046, K + .085 + i * .125, 'y', i); fan(R - .035, .11 + i * (h - .17) / 2, F - .075, 'x', i + 1); } fan(-.03, h - .095, K + .03, 'z', 2);
    g.push(box(.006, h - .15, .22, board, R - .022, .11, K + .135), box(.07, .1, .1, part, R - .062, h - .185, K + .135, .004), ball(.02, glow[1 % glow.length], R - .1, h - .135, K + .135, .25), box(.05, .045, .24, part, R - .06, h - .285, K + .14, .004), box(.004, .012, .2, glow[0], R - .086, h - .27, K + .14));
    for (let i = 0; i < 2; i++) g.push(box(.03, .11, .007, glow[i % glow.length], R - .04, h - .19, K + .2 + i * .014));
    for (const x of [-1, 1]) for (const z of [-1, 1]) g.push(box(.03, .013, .04, m.preto, x * (w / 2 - .03), 0, z * (d / 2 - .05)));
    return put(g);
  },
  // Porta de correr por dentro do cômodo: trilho em cima e a folha na frente do vão. so: só o trilho.
  correr(w, d, h, o = {}) { const m = materials(), leaf = !o.so && slab(h - .06, SLAB / 2 - .09); if (leaf) leaf.position.set(w / 2 - SLAB / 2, .008, 0); return put(box(w, .045, .03, m.preto, 0, h - .045, -d / 2 + .015, .003), leaf); },
  // Lugar de jogo, como é hoje: dois monitores sem pé, cada um num braço articulado preso na borda de trás da mesa. O principal fica em cima do teclado e o segundo em pé, encostado na borda esquerda do principal e aberto 30 graus na direção de quem senta. Mousepad de 1,20 x 0,55 m; base: quanto teclado, mouse e mousepad ficam deslocados do monitor.
  monitor(w, d, h, o = {}) {
    const m = materials(), key = std(o.claro ? '#e4e4e4' : '#232428', .6), body = o.claro ? m.branco : m.preto, S = o.base || 0, up = o.tela || .13, K = S - .02, Z = .22, B = -d / 2 - .08, two = new T.Group(), g = [box(1.2, .003, .55, std('#34363c', .95), S + .35, 0, .135, .001), box(w, h - up, .022, m.preto, 0, up, 0, .006), display(w - .014, h - up - .014, o.claro, 0, up + .007, .0115), box(.44, .014, .135, body, K, 0, Z, .005)];
    for (let r = 0; r < 5; r++) for (let i = 0; i < 15; i++) if (r < 4 || i < 3 || i > 10) g.push(box(.0245, .006, .021, key, K - .196 + i * .028, .0125, Z - .05 + r * .025)); g.push(box(.19, .006, .021, key, K, .0125, Z + .05));
    g.push(ball(.03, o.claro ? std('#d8407c', .5) : m.preto, S + .47, .014, Z, 1, .65, 1.8));
    const [a, b] = o.dois || [.32, .54], ang = Math.PI / 6, sx = -w / 2 - .003 - a / 2 * Math.cos(ang), sz = a / 2 * Math.sin(ang), y = o.alto || .06; two.add(box(a, b, .022, m.preto, 0, y, 0, .006), display(a - .014, b - .014, o.claro, 0, y + .007, .0115), box(.1, .1, .014, m.preto, 0, y + b / 2 - .05, -.018, .003));
    two.position.set(sx, 0, sz); two.rotation.y = ang;
    g.push(box(.1, .1, .014, m.preto, 0, (h + up) / 2 - .05, -.018, .003), arm([.27, B], .13, [.05, .17, B + .015], [0, (h + up) / 2, -.03]), arm([sx + .2, B], .13, [sx + .03, .17, B + .015], [sx - .03 * Math.sin(ang), y + b / 2, sz - .03 * Math.cos(ang)]));
    return put(g, two);
  },
  // Notebook aberto, apoiado na mesa.
  // Móveis de apoio do escritório.
  estante(w, d, h) {
    const m = materials(), n = 5, t = (h - .02) / n, c = Math.max(2, Math.round(w / .45)), k = (w - .044) / c, g = [box(.02, h, d, m.carvalho, -w / 2 + .01), box(.02, h, d, m.carvalho, w / 2 - .01), box(w, h, .01, m.carvalho, 0, 0, -d / 2 + .005)];
    for (let i = 0; i <= n; i++) g.push(box(w - .04, .02, d - (i ? 0 : .02), m.carvalho, 0, i * t, i ? 0 : -.01));
    for (let i = 1; i < n; i++) { const s = i % 2 ? 1 : -1, y = i * t + .02; g.push(books(w * .4, .23, y, 0).map(b => (b.position.x -= s * w * .24, b)), i % 2 ? plant(.24, w * .28, y, 0, 12) : box(w * .3, .16, d * .7, m.areia, w * .28, y, 0, .01)); }
    return moving(put(g), Array.from({ length: c }, (_, i) => flap(k, t - .024, m.branco, -w / 2 + .022 + (i + .5) * k, .022, d / 2 - .01, i % 2 || i === c - 1 ? 1 : -1)));
  },
  // Armário até o teto: maleiro em cima, cabideiro (cabides virados para a frente) com duas gavetas embaixo e sapateira ao lado.
  roupeiro(w, d, h) {
    const m = materials(), b = m.branco, foot = .07, top = .4, body = h - foot - top, shoe = .24 + MDF, wide = w - shoe, cut = -w / 2 + wide, L = -w / 2 + wide / 2, R = cut + shoe / 2, deep = d - MDF - .002, z = -MDF / 2 - .001, low = foot + body, room = wide - MDF * 1.5, tones = ['#5b6b7a', '#c9b79c', '#2f3338', '#8d5f5a', '#e6e1d8', '#6f7d6a'].map(c => std(c, .9));
    const g = [box(w, foot, d - .06, m.grafite, 0, 0, -.03), shell(w, h - foot, deep, b, 0, foot, z), box(w - .03, MDF, deep - .01, b, 0, low - MDF, z), box(MDF, body - .02, deep - .01, b, cut, foot + .01, z), box(room, MDF, deep - .01, b, L + MDF / 4, foot + .4, z)];
    for (let i = 1; i < 10; i++) g.push(box(shoe - MDF, .012, deep - .02, b, R, foot + i * (body - .03) / 10, z));
    for (let i = 0; i < 9; i++) for (const s of [-1, 1]) { const y = foot + MDF + i * (body - .03) / 10; g.push(ball(.5, tones[(i * 2 + 1) % 6], R + s * .052, y + .034, z + .01, .085, .07, .26), ball(.5, tones[(i * 2 + 1) % 6], R + s * .052, y + .055, z - .07, .075, .09, .1)); }
    const bar = low - .09; g.push(lean(tube(.0125, deep - .02, m.metal, L, bar - deep / 2 + .01, z), Math.PI / 2));
    for (let i = 0; i < 6; i++) { const q = z - deep / 2 + .05 + i * (deep - .1) / 5; g.push(box(.4, .012, .012, m.nogueira, L, bar - .07, q), box(.006, .06, .006, m.metal, L, bar - .06, q), shirt(i % 2 ? .78 : .68, tones[i], L, bar - .055, q)); }
    g.push(box(room * .8, .22, deep * .75, m.areia, L, low + .002, z, .02));
    const f = d / 2 - MDF / 2, t = .4 / 2;
    return moving(put(g), [flap(wide, body - .4, b, L, foot + .4, f, -1), flap(shoe, body, b, R, foot, f, 1), flap(wide, top, b, L, low, f, -1, true), flap(shoe, top, b, R, low, f, 1, true), ...[0, 1].map(i => drawer(wide, t, deep - .04, b, L, foot + i * t, f))]);
  },
  aparador(w, d, h) { const m = materials(), n = Math.max(2, Math.round(w / .4)), k = w / n; return moving(put(shell(w, h - .06, d - .02, m.branco, 0, .03, -.01), box(w - .04, MDF, d - .06, m.branco, 0, h * .48, -.015), box(w, .03, d, m.carvalho, 0, h - .03, 0, .004, true), box(w - .06, .03, d - .06, m.preto)), Array.from({ length: n }, (_, i) => flap(k, h - .06, m.branco, -w / 2 + (i + .5) * k, .03, d / 2 - .009, i % 2 ? 1 : -1))); },
  banco(w, d, h) {
    const m = materials(), n = Math.max(2, Math.round(w / .65)), k = w / n, t = h - .09, g = [box(w, MDF, d, m.carvalho), box(w, t, MDF, m.carvalho, 0, 0, d / 2 - MDF / 2, 0, true), box(w, t, MDF, m.carvalho, 0, 0, -d / 2 + MDF / 2, 0, true)]; for (let i = 0; i <= n; i++) g.push(box(MDF, t, d - .03, m.carvalho, -w / 2 + MDF / 2 + i * (w - MDF) / n));
    return moving(put(g), Array.from({ length: n }, (_, i) => ({ g: put(box(k - .004, MDF, d, m.carvalho, 0, 0, d / 2, .002), box(k - .006, .09 - MDF, d - .004, cloth('#b9afa4'), 0, MDF, d / 2, .028)), at: [-w / 2 + (i + .5) * k, t, -d / 2], axis: 'x', turn: -1.2 })));
  },
  notebook(w, d, h, o = {}) {
    const m = materials(), y = 0, c = std('#2b2e35', .5), lid = put(box(w, .225, .008, c, 0, 0, 0, .003), display(w - .016, .2, true, 0, .014, .0045)), g = [box(w, .016, d - .03, c, 0, y, .015, .004), box(w - .05, .002, .095, std('#15161a', .7), 0, y + .0155, -.015), box(.1, .002, .06, std('#3a3d45', .5), 0, y + .0155, .075)];
    lid.position.set(0, y + .012, -d / 2 + .035); lid.rotation.x = -.22;
    const all = put(g, lid); all.rotation.y = -(o.gira || 0) * Math.PI / 180; return put(all); // gira: virado para quem usa, em graus
  },
  prateleira(w, d, h, o = {}) { const m = materials(), s = o.vira ? -1 : 1; return put(box(w, .028, d, m.carvalho, 0, 0, 0, .003, true), books(w * .3, .22, .028, 0).map(b => (b.position.x -= s * w * .28, b)), plant(.24, s * w * .1, .028, 0, 12), box(.16, .2, .02, m.nogueira, s * w * .27, .028, -.03, .003), tube(.045, .12, m.vaso, s * w * .41, .028, 0, .03)); },
  abajur(w, d, h) { const m = materials(); return put(tube(w * .4, .015, m.preto), tube(.008, h - .16, m.preto, 0, .01), tube(w / 2, .15, m.led, 0, h - .16, 0, w * .36)); },
  vaso(w, d, h) { return plant(h, 0, 0, 0, 18); },
  espelho(w, d, h) { const m = materials(); return put(box(w, h, d * .5, m.led, 0, 0, -d * .25, .02), box(w - .025, h - .025, d * .5, m.espelho, 0, .0125, d * .25, .01)); },
  /* ---------- banheiro ---------- */
  // Bancada de quartzo branco presa nas paredes, com cuba de apoio e uma prateleira do mesmo quartzo embaixo. h: altura do tampo.
  gabinete(w, d, h) {
    const m = materials(), z = -d / 2, low = .36, cw = .45, cd = .3, ch = .12, cz = d / 2 - cd / 2 - .015, g = [], cm = v => Math.round(v * 100), snow = cloth('#f1efea'), sand = cloth('#a9a49d');
    g.push(box(w, .04, d, m.quartzo, 0, h - .04, 0, .002), box(w, .08, .015, m.quartzo, 0, h, z + .0075, .001), box(w, .03, d - .05, m.quartzo, 0, low - .03, -.025, .002));
    g.push(ring(cw, cd, ch, .05, .013, m.louca, 0, h, cz), ring(cw - .02, cd - .02, .018, .042, 0, m.louca, 0, h + .004, cz), tube(.021, .004, m.escovado, 0, h + .022, cz));
    // Torneira alta, de bica larga, atrás da cuba.
    const fz = z + .043; g.push(box(.046, .235, .046, m.escovado, 0, h, fz, .004), lean(box(.05, .012, .15, m.escovado, 0, h + .2, fz + .075, .003), .1), box(.046, .012, .07, m.escovado, 0, h + .243, fz + .006, .004), box(.018, .012, .018, m.escovado, 0, h + .233, fz, .002));
    // Sifão aparente.
    g.push(tube(.016, .13, m.escovado, 0, h - .17, cz), tube(.032, .1, m.escovado, 0, h - .26, cz), pipe([[0, h - .2, cz], [0, h - .2, cz - .06], [0, h - .2, z + .005]], .014, m.escovado), tube(.028, .006, m.escovado, 0, h - .2, z + .008));
    // Toalhas dobradas, cesto e lixeira no chão.
    for (let i = 0; i < 3; i++) g.push(box(.25, .05, .21, i === 1 ? sand : snow, w * .24, low + i * .051, -.02, .022));
    g.push(ring(.22, .18, .13, .03, .008, cloth('#c3b294'), -w * .2, low, -.02), box(.19, .05, .15, snow, -w * .2, low + .07, -.02, .022));
    // Sabonete líquido.
    g.push(tube(.026, .11, m.escovado, w / 2 - .06, h, z + .07), tube(.008, .03, m.escovado, w / 2 - .06, h + .11, z + .07), box(.012, .01, .05, m.escovado, w / 2 - .06, h + .138, z + .085, .003));
    const o = put(g); o.userData.medidas = ['Largura ' + cm(w) + ' cm', 'Altura ' + cm(h) + ' cm', 'Profundidade ' + cm(d) + ' cm', 'Cuba de apoio ' + cm(cw) + ' × ' + cm(ch) + ' × ' + cm(cd) + ' cm', 'Prateleira ' + cm(w) + ' × ' + cm(d - .05) + ' cm, a ' + cm(low) + ' cm do chão']; return o;
  },
  // Continuação estreita da bancada, por cima da caixa do vaso, com a vela e o difusor.
  borda(w, d, h) {
    const m = materials(), glass = std('#cfd3c4', .12), z = -d / 2 + .07, g = [box(w, .04, d, m.quartzo, 0, h - .04, 0, .002), box(w, .08, .015, m.quartzo, 0, h, -d / 2 + .0075, .001), box(.015, .08, d - .015, m.quartzo, -w / 2 + .0075, h, .0075, .001)];
    g.push(ring(.07, .07, .085, .014, 0, glass, -w / 2 + .1, h, z), tube(.018, .02, m.carvalho, -w / 2 + .1, h + .085, z)); for (const [a, b] of [[.03, .012], [-.022, .02], [.006, -.018]]) g.push(bar([-w / 2 + .1, h + .09, z], [-w / 2 + .1 + a, h + .2, z + b], .0016, m.carvalho));
    g.push(tube(.034, .05, std('#efe3c4', .4), -w / 2 + .22, h, z), tube(.035, .012, std('#c9a86a', .35), -w / 2 + .22, h + .05, z)); return put(g);
  },
  // Armário raso de espelho, de parede a parede. As três portas abrem para o mesmo lado: assim nenhuma vai para cima da porta do banheiro. A do canto do box para antes, para não bater no perfil dele.
  espelheira(w, d, h) {
    const m = materials(), n = 3, k = w / n, deep = d - MDF - .002, back = -MDF / 2 - .001, cm = v => Math.round(v * 100), g = [shell(w, h, deep, m.branco, 0, 0, back)];
    for (let i = 1; i < n; i++) g.push(box(MDF, h - MDF * 2, deep - .008, m.branco, -w / 2 + k * i, MDF, back + .003));
    for (let i = 0; i < n; i++) for (const y of [.33, .63, .95]) g.push(box(k - MDF - .004, .008, deep - .012, m.branco, -w / 2 + k * (i + .5), y, back + .004));
    const jar = (x, y, r, t, tone) => g.push(tube(r, t, std(tone, .4), x, y, back, r, 24)); [[-.62, .018, .026, .15, '#e8e4dc'], [-.55, .018, .02, .11, '#3a3b3f'], [-.1, .338, .03, .08, '#d9b9b2'], [.02, .338, .022, .14, '#f0ede6'], [.5, .018, .028, .17, '#8fa3a8'], [.6, .338, .024, .12, '#ece8e0'], [-.6, .638, .034, .07, '#cdbfa9'], [.48, .638, .025, .13, '#55575c']].forEach(a => jar(...a));
    const o = moving(put(g), [0, 1, 2].map(i => ({ ...flap(k + .0015, h, m.espelho, -w / 2 + k * (i + .5), 0, d / 2 - MDF / 2, -1, false, true), turn: i ? -1.5 : -1.3, espelho: [-1, k, h] })));
    o.userData.medidas = ['Largura ' + cm(w) + ' cm', 'Altura ' + cm(h) + ' cm', 'Profundidade ' + cm(d) + ' cm', 'Cada porta ' + cm(k) + ' × ' + cm(h) + ' cm']; return o;
  },
  // Vaso monobloco: base fechada, caixa junta e botão em cima.
  sanitario(w, d, h) {
    const m = materials().louca, B = -d / 2, E = d / 2, body = (list, mat) => { const at = v => { const p = v * (list.length - 1), i = Math.min(list.length - 2, Math.floor(p)), k = p - i; return list[i].map((q, j) => q + (list[i + 1][j] - q) * k); }; return skin(72, (list.length - 1) * 6, (u, v) => { const [y, hw, zb, zf] = at(v), a = u * Math.PI * 2, S1 = Math.sin(a), C1 = Math.cos(a), mid = zb + hw * .75, sq = C1 < 0 ? .42 : 1; return [hw * Math.sign(S1) * Math.abs(S1) ** (C1 < 0 ? .5 : .92), y, C1 < 0 ? mid - (mid - zb) * Math.abs(C1) ** sq : mid + (zf - mid) * C1]; }, mat, true); };
    const r = w / 2, g = [body([[0, .0004, B + .1105, B + .111], [0, r * .66, B + .005, E - .13], [.03, r * .665, B + .005, E - .127], [.1, r * .69, B + .005, E - .114], [.17, r * .735, B + .004, E - .093], [.24, r * .805, B + .004, E - .063], [.3, r * .885, B + .003, E - .033], [.345, r * .95, B + .003, E - .012], [.38, r * .985, B + .002, E - .004], [.392, r * .97, B + .004, E - .008], [.392, .0004, B + .1105, B + .111]], m)];
    const zb = B + .185; g.push(body([[.396, .0004, zb + .1105, zb + .111], [.396, r * .985, zb, E - .003], [.412, r * .99, zb, E], [.412, r * .95, zb + .004, E - .008], [.415, r * .95, zb + .004, E - .008], [.415, r * .985, zb, E - .002], [.432, r * .97, zb + .004, E - .008], [.44, r * .86, zb + .02, E - .04], [.441, .0004, zb + .1505, zb + .151]], m));
    g.push(box(w, h - .37, .19, m, 0, .37, B + .096, .035), box(w - .004, .028, .188, m, 0, h - .028, B + .096, .013)); const btn = tube(.022, .006, materials().escovado, 0, h - .003, B + .12); btn.scale.x = 1.7; g.push(btn);
    const o = put(g), cm = v => Math.round(v * 100); o.userData.medidas = ['Largura ' + cm(w) + ' cm', 'Altura ' + cm(h) + ' cm', 'Profundidade ' + cm(d) + ' cm']; return o;
  },
  // Box aberto: uma folha fixa de vidro de 1 cm na parede dos registros (+z), canto de cima arredondado, sem porta nem trilho, em cima de uma soleira de quartzo. PASSA: o vão livre para entrar de frente.
  box(w, d, h) {
    const m = materials(), PASSA = .5, S = .03, L = d - PASSA, H = h - S, e = m.fioVidro || (m.fioVidro = std('#8fa8a1', .12)), sheet = (shape, deep, mat) => { const o = solid(metric(new T.ExtrudeGeometry(shape, { depth: deep, bevelEnabled: false, curveSegments: 24 })), mat); o.rotation.y = -Math.PI / 2; o.position.set(deep / 2, S, d / 2 - L); return o; };
    // Contorno da folha: a beirada solta em u = 0 e a parede em u = L. k: quanto entra para dentro.
    const line = (q, k) => { const r = .12 - k; q.moveTo(L, k ? k : 0); q.lineTo(k, k ? k : 0); q.lineTo(k, H - k - r); q.absarc(k + r, H - k - r, r, Math.PI, Math.PI / 2, true); q.lineTo(L, H - k); q.closePath(); return q; };
    const edge = line(new T.Shape(), 0); const hole = new T.Path(); { const k = .003, r = .117; hole.moveTo(L - .001, k); hole.lineTo(L - .001, H - k); hole.lineTo(k + r, H - k); hole.absarc(k + r, H - k - r, r, Math.PI / 2, Math.PI, false); hole.lineTo(k, k); hole.closePath(); } edge.holes.push(hole);
    const o = put(sheet(line(new T.Shape(), .003), .008, m.vidro), sheet(edge, .01, e), box(w, S, d, m.quartzo, 0, 0, 0, .002), [-1, 1].map(s => box(.003, H, .018, m.escovado, s * .0075, S, d / 2 - .009, .0005))), cm = v => Math.round(v * 100);
    o.userData.medidas = ['Vidro fixo ' + cm(L) + ' cm', 'Altura ' + cm(h) + ' cm', 'Passagem livre ' + cm(PASSA) + ' cm']; return o;
  },
  // Ducha redonda cromada para água a gás, de parede: cabeça de 12,5 cm, braço de 25 cm, 21,5 cm de altura, desviador e chuveirinho com mangueira de 1,80 m. Os dois registros são os da parede. y = 0 fica a 1 m do chão; ponto de água suposto a 2,10 m.
  chuveiro(w, d, h) {
    const M = materials(), m = M.cromo || (M.cromo = std('#dcdfe2', .1, { metalness: 1 })), z = -d / 2, Y = 1.1, F = z + .237, g = [];
    const turn = (list, mat, x, y, zz, face) => { const pts = list[0][1] > list[list.length - 1][1] ? [...list].reverse() : list /* o torno só mostra o lado de fora quando sobe */, o = solid(metric(new T.LatheGeometry(pts.map(p => new T.Vector2(...p)), 56)), mat); if (face) o.rotation.x = Math.PI / 2; o.position.set(x, y, zz); return o; };
    // Canopla, corpo do desviador, braço e cabeça articulada.
    g.push(turn([[.0005, 0], [.03, 0], [.03, .004], [.026, .009], [.0135, .011]], m, 0, Y, z, 1), turn([[.0125, .008], [.0125, .075], [.0145, .077], [.0145, .1], [.011, .102]], m, 0, Y, z, 1), pipe([[0, Y, z + .09], [0, Y, z + .15], [0, Y, z + .19], [0, Y - .008, z + .22], [0, Y - .035, F], [0, Y - .075, F]], .011, m));
    g.push(turn([[.011, .06], [.0145, .058], [.0145, .042], [.0105, .04], [.0105, .033]], m, 0, Y - .147, F), ball(.013, m, 0, Y - .117, F), turn([[.0165, .03], [.02, .024], [.028, .008], [.056, .002], [.0625, -.006], [.0625, -.0215], [.0612, -.0225], [.0612, -.0245], [.0625, -.0255], [.0625, -.046], [.06, -.049], [.053, -.0492]], m, 0, Y - .153, F));
    // Fundo: aro cromado, miolo preto rebaixado, disco com os furos em círculos e o botão cromado no meio.
    const plate = M.crivo || (M.crivo = std('#d3d5d7', .5)), dots = [[.0165, 10], [.0215, 14], [.0265, 18], [.0315, 22]].flatMap(([r, k], q) => Array.from({ length: k }, (_, i) => { const a = (i + q % 2 / 2) * Math.PI * 2 / k; return tube(.0015, .0008, M.preto, Math.cos(a) * r, Y - .2003, F + Math.sin(a) * r, .0015, 10); }));
    g.push(turn([[.053, -.043], [.053, -.0492]], M.preto, 0, Y - .153, F), turn([[.053, -.0425], [.036, -.043], [.0355, -.0431]], M.preto, 0, Y - .153, F), turn([[.0355, -.0431], [.0345, -.0465], [.0005, -.0467]], plate, 0, Y - .153, F), turn([[.0115, -.046], [.011, -.0495], [.0085, -.0505], [.0005, -.0507]], m, 0, Y - .153, F), dots);
    g.push(turn([[.0005, .046], [.0095, .046], [.0095, .02], [.0125, .018], [.0125, .002], [.009, 0]], m, 0, Y - .052, z + .045));
    // Suporte na parede e chuveirinho, um pouco inclinado para a frente.
    const X = .135, B = .67, q = z + .045, rod = put(turn([[.0005, 0], [.008, 0], [.0095, .02], [.0125, .024], [.0125, .205], [.011, .209], [.0005, .209]], m, 0, 0, 0), box(.0138, .0868, .0012, M.preto, 0, .1111, .0118, .0005), box(.0122, .0852, .0014, m, 0, .1119, .0123, .0005), Array.from({ length: 30 }, (_, i) => { const o = tube(.00125, .0009, M.preto, 0, 0, 0, .00125, 10); o.rotation.x = Math.PI / 2; o.position.set((i % 3 - 1) * .0036, .1165 + Math.floor(i / 3) * .0084, .0132); return o; })); rod.rotation.x = .12; rod.position.set(X, B - .03, q - .004);
    g.push(rod, turn([[.0005, 0], [.017, 0], [.017, .006], [.009, .008], [.009, .03]], m, X, B, z, 1), turn([[.0135, 0], [.017, 0], [.017, .026], [.0135, .026], [.0135, 0]], m, X, B - .012, q));
    // Mangueira de aço: 1,80 m, com os gomos.
    const way = new T.CatmullRomCurve3([[0, Y - .054, z + .045], [0, .82, z + .03], [.003, .55, z + .026], [.045, .4, z + .028], [.12, .37, z + .036], [.185, .45, z + .042], [.19, .56, z + .046], [.15, .62, z + .062], [.1, .59, z + .06], [.07, .49, z + .05], [.085, .4, z + .05], [.13, .42, z + .052], [.138, .54, z + .046], [X, B - .034, q - .006]].map(p => new T.Vector3(...p))), n = 560, hose = new T.TubeGeometry(way, n, .0066, 8), P = hose.attributes.position, c = new T.Vector3(), v = new T.Vector3();
    for (let i = 0; i <= n; i++) if (i % 2) { way.getPointAt(i / n, c); for (let j = 0; j <= 8; j++) { const k = i * 9 + j; v.fromBufferAttribute(P, k).sub(c).multiplyScalar(.8).add(c); P.setXYZ(k, v.x, v.y, v.z); } } hose.computeVertexNormals(); g.push(solid(metric(hose), m));
    // Registros de água quente e fria.
    for (const s of [-1, 1]) g.push(turn([[.0005, 0], [.029, 0], [.029, .004], [.024, .008], [.013, .01], [.013, .036], [.0175, .038], [.0175, .058], [.0155, .061], [.0005, .061]], m, s * w * .32, .1, z, 1), box(.007, .034, .007, m, s * w * .32, .1, z + .05, .002));
    return put(g);
  },
  // Shaft com o nicho embutido no canto, encostado na parede do fundo do box: vai da base até o teto, revestido com o mesmo porcelanato, com prateleiras grossas dele. O LED de cada prateleira é posto junto com as luzes, em cena.js.
  // nicho: largura, fundo, altura da base; prat: altura de cima de cada prateleira. A frente olha para -z.
  shaft(w, d, h, o) {
    const m = materials(), [n, k, y0] = o.nicho, x = w / 2 - n / 2, front = -d / 2, tile = (a, b, c, px, y, z) => seams(box(a, b, c, m.pedra, px, y, z), px, y + b / 2);
    const g = [tile(w - n, h, d, -n / 2, 0, 0), tile(n, h, d - k, x, 0, k / 2), tile(n, y0, k, x, 0, front + k / 2), o.prat.map(y => tile(n, SHELF, k, x, y - SHELF, front + k / 2))];
    for (const [q, y, r, t, tone] of [[-.05, y0, .029, .19, '#f3f1ec'], [.012, y0, .027, .16, '#d8c5a6'], [-.045, o.prat[0], .028, .17, '#b7a7cf'], [.02, o.prat[0], .026, .15, '#e9e6df']]) g.push(tube(r, t, std(tone, .35), x + q, y, front + k / 2, r, 24), tube(r * .5, .018, m.branco, x + q, y + t, front + k / 2, r * .5, 20));
    return put(g);
  },
  // Lixeira estreita de inox, com tampa e pedal, para o vão entre o vaso e o box.
  lixeira(w, d, h) {
    const m = materials(), e = m.escovado, y = h - .035; return put(box(w - .006, .014, d - .006, m.grafite, 0, 0, 0, .004), box(w, y - .017, d, e, 0, .014, 0, .02), box(w - .006, .004, d - .006, m.grafite, 0, y - .003, 0, .002), box(w, .034, d, e, 0, y + .001, 0, .014), box(.055, .008, .03, e, 0, .012, d / 2 + .012, .003));
  },
  // Kit de 4 peças em inox 304 escovado, com as medidas do anúncio: base de 5 × 5 × 1 cm e barra chata de 2 cm de altura.
  // Toalheiro de banho: 60 cm no total, 56 cm de barra, 7 cm para fora da parede. Duas toalhas, uma do lado da outra.
  toalheiro(w, d, h) {
    const e = materials().eletro, y = h - .025, tw = .245, g = [-1, 1].map(s => [rosette(e, s * (w / 2 - .025), y, -d / 2), box(.009, .02, d - .009, e, s * (w / 2 - .0245), y - .01, .0045, .0008)]);
    g.push(box(w - .04, .02, .008, e, 0, y - .01, d / 2 - .004, .0008), [-1, 1].map(s => towel(tw, y + .01 - .001, y + .01 - .06, .015, d / 2 - .004, y + .01, s * (tw / 2 + .009), s < 0 ? '#f4f3f0' : '#b3aaa0')));
    const o = put(g); o.userData.medidas = ['Largura 60 cm', 'Barra 56 cm', 'Sai 7 cm da parede']; return o;
  },
  // Toalheiro de rosto: aberto de um lado, com a ponta levantada. 22,3 cm de comprimento e 6,8 cm para fora.
  toalhamao(w, d, h) {
    const y = h - .025, o = put(openBar(w, d, y, 1), towel(.15, y + .01 - .001, y + .01 - .045, .013, d / 2 - .004, y + .01, .012, '#f4f3f0')); o.userData.medidas = ['Largura 22,3 cm', 'Sai 6,8 cm da parede']; return o;
  },
  // Porta-papel: 13,8 cm de comprimento e 6,8 cm para fora. O rolo pendura na barra e sai pela ponta aberta, que fica para o lado de fora.
  papeleiro(w, d, h) {
    const m = materials(), y = h - .05, z = d / 2 - .004, R = .05, L = .096, px = -.005, cy = y + .01 - .0202, paper = m.papel || (m.papel = std('#f6f4ef', .97)), card = m.papelao || (m.papelao = std('#a98f6f', .95));
    const roll = (ri, ro, len, mat) => { const k = len / 2, q = .0012, o = solid(metric(new T.LatheGeometry([[ri, -k], [ri + .0003, -k], [ro - q, -k], [ro - .0003, -k + .0004], [ro, -k + q], [ro, -k + q * 1.3], [ro, k - q * 1.3], [ro, k - q], [ro - .0003, k - .0004], [ro - q, k], [ri + .0003, k], [ri, k], [ri, k - .0004], [ri, -k + .0004], [ri, -k]].map(p => new T.Vector2(...p)), 64)), mat); o.rotation.z = Math.PI / 2; o.position.set(px, cy, z); return o; };
    const o = put(openBar(w, d, y, -1), roll(.0215, R, L, paper), roll(.0205, .0216, L - .001, card), box(L - .001, cy - .004, .0009, paper, px, .004, z + R - .0004, 0)); o.userData.medidas = ['Largura 13,8 cm', 'Sai 6,8 cm da parede']; return o;
  },
  // Gancho: base de 5 cm, ponta de 2,5 cm, 4,8 cm para fora. Nele fica a touca de banho, pendurada pela alça.
  gancho(w, d, h) {
    const e = materials().eletro, y = h - .025, z = -d / 2, two = std('#b4c3c9', .5, { side: T.DoubleSide }), band = std('#93a5ac', .7), top = y - .034, rows = [[.016, .041, .014, .024], [.008, .034, .011, .024], [0, .0235, .0085, .024], [-.006, .0235, .0085, .024], [-.016, .031, .012, .025], [-.04, .043, .0165, .026], [-.07, .053, .021, .028], [-.1, .06, .0245, .03], [-.128, .062, .0255, .0305], [-.15, .056, .022, .027], [-.165, .04, .015, .021], [-.172, .015, .007, .016], [-.173, .0004, .0004, .016]];
    const at = v => { const p = v * (rows.length - 1), i = Math.min(rows.length - 2, Math.floor(p)), k = p - i; return rows[i].map((q, j) => { const a = rows[Math.max(0, i - 1)][j], c = rows[i + 1][j], f = rows[Math.min(rows.length - 1, i + 2)][j]; return .5 * (2 * q + (c - a) * k + (2 * a - 5 * q + 4 * c - f) * k * k + (3 * q - a - 3 * c + f) * k * k * k); }); };
    const cap = skin(180, 72, (u, v) => { const [yy, hw, hd, zc] = at(v), A = u * Math.PI * 2, low = Math.max(0, (v - .35) / .65), pleat = .15 * (1 - low * .75), k = 1 + pleat * Math.cos(A * 20 + Math.sin(A * 3) * 1.6 + low * Math.sin(A * 2 + 1) * 1.5) + .07 * low * Math.sin(A * 7 + v * 8) + .04 * low * Math.sin(A * 4 - v * 13); return [Math.sin(A) * Math.max(.0003, hw) * k + .006 * low * low, top + yy - .012 * low * (1 - low * .4) * Math.sin(A + .6) * Math.min(1, hw / .04), z + Math.max(.003, zc + Math.cos(A) * Math.max(.0003, hd) * k)]; }, two, true);
    const tie = solid(new T.TorusGeometry(1, .13, 10, 48), band); tie.rotation.x = Math.PI / 2; tie.scale.set(.0225, .0098, .013); tie.position.set(0, top - .003, z + .024);
    return put(rosette(e, 0, y, z), box(.02, .02, d - .012, e, 0, y - .012, .001, .0008), box(.025, .034, .01, e, 0, y - .012, d / 2 - .005, .0012), cap, tie, pipe([[-.017, top - .002, z + .024], [-.0165, y - .012, z + .024], [-.0125, y + .0085, z + .024], [0, y + .0105, z + .024], [.0125, y + .0085, z + .024], [.0165, y - .012, z + .024], [.017, top - .002, z + .024]], .0022, band));
  },
  tapetinho(w, d, h) { return put(box(w, h, d, cloth('#4b4b52'), 0, 0, 0, .008)); },
  // Ralo quadrado, da cor do piso.
  ralo(w, d) { const m = materials(); return put(box(w, .002, d, m.escovado, 0, 0, 0), box(w - .012, .003, d - .012, m.cimento, 0, 0, 0)); }
};
for (const K of [T.Group, T.Mesh]) K.prototype.tap = function (f) { f(this); return this; };

/* ---------- teto ---------- */
// Boneco liso para comparar alturas: em pé, de frente para +z, com os pés em y = 0. H: a altura da pessoa, do chão ao topo da cabeça.
// lift: braço levantado, com o lado (1 ou -1) e o ponto da ponta dos dedos. Medidas do braço pela média do corpo: ombro a 0,818 da altura e 0,44 da altura até a ponta dos dedos.
export const ARM = { ombro: .818, lado: .112, braco: .186, resto: .254 };
export function person(H, tone, lift) {
  const all = materials(), m = all['pessoa' + tone] || (all['pessoa' + tone] = std(tone, .75)), both = f => [-1, 1].map(f), spun = (pts, sz) => { const o = solid(new T.LatheGeometry(new T.CatmullRomCurve3(pts.map(([r, y]) => new T.Vector3(r * H, y * H, 0))).getPoints(40).map(p => new T.Vector2(Math.max(.0003, p.x), p.y)), 40), m); o.scale.z = sz; return o; };
  const limb = (a, b, ra, rb) => { const o = bar(a.map(v => v * H), b.map(v => v * H), 1, m); const L = Math.hypot(...a.map((v, i) => (v - b[i]) * H)); o.geometry.dispose(); o.geometry = new T.CylinderGeometry(rb * H, ra * H, L, 24); return o; }, dot = (r, [x, y, z], sx = 1, sy = 1, sz = 1) => ball(r * H, m, x * H, y * H, z * H, sx, sy, sz);
  // O cotovelo dobra para baixo quando o ponto está mais perto que o braço esticado.
  const raised = (s, tip) => {
    const S = new T.Vector3(s * ARM.lado, ARM.ombro, 0), E = new T.Vector3(...tip).divideScalar(H), to = E.clone().sub(S), D = Math.min(to.length(), ARM.braco + ARM.resto - .0001), dir = to.normalize(), k = (ARM.braco ** 2 + D * D - ARM.resto ** 2) / (2 * ARM.braco * D), down = new T.Vector3(s * .35, -1, 0), pole = down.addScaledVector(dir, -down.dot(dir)).normalize();
    const elbow = S.clone().addScaledVector(dir, ARM.braco * k).addScaledVector(pole, ARM.braco * Math.sqrt(Math.max(0, 1 - k * k))), end = S.clone().addScaledVector(dir, D), hand = end.clone().sub(elbow).normalize(), wrist = end.clone().addScaledVector(hand, -.1), palm = dot(.024, [0, 0, 0], .85, 2.2, .5);
    palm.position.copy(end).addScaledVector(hand, -.0528).multiplyScalar(H); palm.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), hand); const at = v => v.toArray();
    return [dot(.034, at(S.clone().add(new T.Vector3(0, -.012, 0)))), limb(at(S), at(elbow), .028, .021), dot(.0215, at(elbow)), limb(at(elbow), at(wrist), .021, .0145), dot(.0148, at(wrist)), palm];
  };
  return put(
    dot(.066, [0, .934, .008], .78, 1, .95), spun([[.03, .8], [.03, .84], [.029, .885], [.02, .9]], 1),
    dot(.1, [0, .505, 0], .985, .64, .635), spun([[.0985, .505], [.098, .53], [.084, .585], [.078, .625], [.088, .69], [.104, .755], [.104, .79], [.08, .818], [.045, .834], [.03, .845], [0, .85]], .64),
    both(s => [dot(.0503, [s * .049, .49, 0], 1, 1.1, 1), limb([s * .049, .49, 0], [s * .047, .285, .004], .05, .034), dot(.0345, [s * .047, .283, .004]), limb([s * .047, .28, .004], [s * .046, .045, -.006], .033, .02), dot(.034, [s * .046, .258, -.006], .92, 1.9, .95), dot(.022, [s * .046, .04, -.006]), dot(.036, [s * .049, .0185, .026], .76, .5, 2),
      s === (lift && lift.lado) ? raised(s, lift.dedos) : [dot(.031, [s * .112, .79, 0], 1.05, 1, .95), limb([s * .118, .79, 0], [s * .138, .63, -.004], .027, .021), dot(.0215, [s * .138, .628, -.004]), limb([s * .138, .627, -.004], [s * .14, .485, .026], .021, .0145), dot(.024, [s * .139, .436, .034], .5, 2.4, .85)]]));
}
// Ventilador retrátil da sala: disco branco de luz com três pás de acrílico. D: diâmetro parado (48 cm); d: diâmetro girando (1,06 m); 33 cm de altura e 15 cm de base. abre(k): 0 com as pás guardadas em cima do disco, 1 com elas todas para fora.
export function foldFan(d, D) {
  const m = materials(), r = D / 2, c = r - .042, len = d / 2 - c, sweep = 2 * Math.asin(len / 2 / c), clear = m.acrilico || (m.acrilico = Object.assign(m.vidro.clone(), { color: new T.Color('#eef3f4'), opacity: .34, userData: { drape: 1 } }));
  const g = [tube(.045, .065, m.branco, 0, -.065, 0, .075, 48), tube(.012, .11, m.branco, 0, -.17, 0), tube(.06, .025, m.branco, 0, -.19, 0, .035, 40), tube(.075, .02, m.branco, 0, -.225, 0, .075, 40), tube(r, .032, m.branco, 0, -.262, 0, r - .012, 72), tube(r - .008, .008, m.led, 0, -.27, 0, r - .008, 72), tube(r, .034, m.branco, 0, -.304, 0, r, 72), tube(r - .014, .02, m.branco, 0, -.324, 0, r, 72), tube(r - .034, .006, m.led, 0, -.33, 0, r - .03, 72)];
  // Pá curva, que acompanha a borda do disco: larga perto do eixo dela e fina na ponta.
  const edge = s => Array.from({ length: 25 }, (_, i) => { const t = i / 24, a = t * sweep, w = c + s * .039 * Math.sqrt(1 - t ** 3) * Math.min(1, .55 + t * 3); return new T.Vector2(Math.cos(a) * w - c, Math.sin(a) * w); });
  const blades = new T.Group(), arms = [0, 1, 2].map(i => { const geo = new T.ExtrudeGeometry(new T.Shape([...edge(1), ...edge(-1).reverse()]), { depth: .003, bevelEnabled: false }); geo.rotateX(-Math.PI / 2); const arm = put(solid(metric(geo), clear), tube(.014, .012, m.branco, 0, -.006, 0, .014, 24)), turn = new T.Group(); arm.position.set(c, -.222, 0); turn.add(arm); turn.rotation.y = i * Math.PI * 2 / 3; blades.add(turn); return arm; });
  const all = put(g, blades); all.userData.blades = blades; all.userData.abre = k => { for (const a of arms) a.rotation.y = -(Math.PI + sweep) / 2 * k; }; return all;
}
export function fan(d) { const m = materials(), g = [tube(.06, .05, m.branco, 0, -.05), tube(.013, .16, m.branco, 0, -.2), tube(.09, .09, m.branco, 0, -.29, 0, .1), ball(.085, m.led, 0, -.295, 0, 1, .4, 1)], blades = new T.Group(); for (let i = 0; i < 3; i++) { const b = new T.Group(), p = box(d / 2 - .08, .012, .12, m.carvalho, d / 4 + .03, -.255, 0, .005, true); p.rotation.x = .14; b.add(p); b.rotation.y = i * Math.PI * 2 / 3; blades.add(b); } const all = put(g, blades); all.userData.blades = blades; return all; }
// Lustre da mesa: dois tubos de alumínio escovado de 50 x 4 cm no mesmo prato, um mais alto que o outro, com luz quente. Nasce no teto (y = 0) e a ponta mais baixa fica em -drop.
export function lustre(drop) {
  const m = materials(), W = .0016, R = .02, T1 = .5;
  const cano = (z, y) => { const gira = pts => { const o = solid(metric(new T.LatheGeometry(pts.map(p => new T.Vector2(...p)), 40)), m.escovado); o.position.set(0, y, z); return o; }; return [gira([[R, 0], [R, T1]]), gira([[R - .002, T1 - .004], [R - .002, 0]]), gira([[R - .002, 0], [R, 0]]), gira([[R, T1], [.0005, T1]]), tube(R - .003, .004, m.ledAmarelo, 0, y + .012, z), tube(W, -(y + T1), m.metal, 0, y + T1, z, W, 10)]; };
  return put(cano(-.055, -drop), cano(.055, .12 - drop), tube(.08, .025, m.aluminio, 0, -.025, 0, .08, 48));
}
// Luminária quadrada de embutir: aro branco rente ao gesso e a placa de luz.
// Interruptor de toque da Novadigital, vidro preto de 7,4 x 12 cm. vento: ventilador e luz, com 5 botões (três velocidades, inverter o giro e luz). Sem vento: 2 teclas.
export function plate(vento) {
  const m = materials(), g = put(box(.069, .115, .004, m.preto, 0, -.0575, .002), box(.074, .12, .008, m.brilho, 0, -.06, .007, .0025)), W = .0006;
  const circle = (r, x = 0, y = 0, wall = W) => { const s = new T.Shape(), p = new T.Path(); s.absarc(x, y, r, 0, Math.PI * 2); if (wall) { p.absarc(x, y, r - wall, 0, Math.PI * 2); s.holes.push(p); } return s; };
  const arc = (r, a, b) => { const s = new T.Shape(); s.absarc(0, 0, r, a, b); s.absarc(0, 0, r - W, b, a, true); s.closePath(); return s; };
  const petal = a => { const s = new T.Shape(), p = (r, t) => [Math.cos(a + t) * r, Math.sin(a + t) * r]; s.moveTo(0, 0); s.quadraticCurveTo(...p(.004, -.5), ...p(.0056, .1)); s.quadraticCurveTo(...p(.0052, .75), ...p(.0028, .7)); s.closePath(); return s; };
  const blades = n => [circle(.0077), circle(.0009, 0, 0, 0), ...Array.from({ length: n }, (_, i) => petal(i * Math.PI * 2 / n + Math.PI / 2))], dash = Array.from({ length: 8 }, (_, i) => arc(.0055, i * Math.PI / 4, i * Math.PI / 4 + .5));
  const foot = new T.Shape(); foot.moveTo(-.0012, -.0036); foot.lineTo(.0012, -.0036); foot.lineTo(.0012, -.0024); foot.lineTo(-.0012, -.0024); foot.closePath();
  const keys = (vento ? [[-.0106, .0205, blades(5)], [-.0106, 0, blades(4)], [-.0106, -.0205, blades(3)], [.0138, .017, [circle(.0077), ...dash]], [.0138, -.018, [circle(.0077), circle(.0029, 0, .0009), foot]]] : [[0, .027, [circle(.0074)]], [0, -.026, [circle(.0074)]]])
    .map(([x, y, shapes]) => { const o = new T.Mesh(new T.ShapeGeometry(shapes, 20), m.teclaOff); o.position.set(x, y, .0113); g.add(o); return o; });
  return { g, keys };
}
export const INSET = .17;
export function inset() { const m = materials(), k = INSET, f = .012, g = [box(k - f * 2, .003, k - f * 2, m.led, 0, -.003)]; for (const s of [-1, 1]) g.push(box(k, .005, f, m.branco, 0, -.005, s * (k - f) / 2), box(f, .005, k - f * 2, m.branco, s * (k - f) / 2, -.005)); return put(g); }
