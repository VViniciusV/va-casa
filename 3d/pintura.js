// Pintura de uma parede: cor + acabamento. Tudo é desenhado aqui, na medida da parede, desviando das portas.
import * as T from './three.js';

let seed = 5; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
// Textura quase branca, que recebe a cor escolhida. O que passa de uma borda volta pela outra, então ela se repete sem emenda.
function sheet(size, draw) {
  const c = document.createElement('canvas'), N = c.width = c.height = 1024, g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, N, N); draw(g, N);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8; t.repeat.set(1 / size, 1 / size); return t;
}
const SHEETS = {
  cimento: () => sheet(2.7, (g, N) => {
    for (let i = 0; i < 420; i++) { const r = 40 + rnd() * 190, x = rnd() * N, y = rnd() * N, tone = rnd() > .45 ? '92,86,80' : '255,255,255', k = .03 + rnd() * .055;
      for (const a of [-N, 0, N]) for (const b of [-N, 0, N]) { const X = x + a, Y = y + b; if (X < -r || X > N + r || Y < -r || Y > N + r) continue; const q = g.createRadialGradient(X, Y, 0, X, Y, r); q.addColorStop(0, `rgba(${tone},${k})`); q.addColorStop(1, `rgba(${tone},0)`); g.fillStyle = q; g.fillRect(X - r, Y - r, r * 2, r * 2); } }
    for (let i = 0; i < 260; i++) { const x = rnd() * N, y = rnd() * N, l = 40 + rnd() * 150, t = rnd() * 6.28, bend = rnd() * 60 - 30; g.strokeStyle = rnd() > .5 ? `rgba(80,74,68,${.02 + rnd() * .04})` : `rgba(255,255,255,${.05 + rnd() * .1})`; g.lineWidth = 1 + rnd() * 5; for (const a of [-N, 0, N]) for (const b of [-N, 0, N]) { g.beginPath(); g.moveTo(x + a, y + b); g.quadraticCurveTo(x + a + Math.cos(t) * l / 2 + bend, y + b + Math.sin(t) * l / 2 - bend, x + a + Math.cos(t) * l, y + b + Math.sin(t) * l); g.stroke(); } }
  }),
  linho: () => sheet(.9, (g, N) => { for (let i = 0; i < N; i += 3) for (const v of [0, 1]) { const k = rnd(); g.fillStyle = k > .5 ? `rgba(70,60,50,${.02 + rnd() * .08})` : `rgba(255,255,255,${.05 + rnd() * .12})`; const w = 1 + rnd() * 2; if (v) g.fillRect(i, 0, w, N); else g.fillRect(0, i, N, w); } }),
  travertino: () => sheet(1.25, (g, N) => {
    for (let i = 0; i < 150; i++) { const y = rnd() * N, a = 4 + rnd() * 12, f = 1 + Math.floor(rnd() * 3), p = rnd() * 6.28; g.strokeStyle = rnd() > .4 ? `rgba(120,92,62,${.03 + rnd() * .1})` : `rgba(255,255,255,${.1 + rnd() * .2})`; g.lineWidth = 1 + rnd() * 13; for (const b of [-N, 0, N]) { g.beginPath(); for (let x = 0; x <= N; x += 16) g.lineTo(x, y + b + Math.sin(x / N * 6.2832 * f + p) * a + Math.sin(x / N * 6.2832 * (f + 3) + p * 2) * a * .3); g.stroke(); } }
    for (let i = 0; i < 240; i++) { g.fillStyle = `rgba(110,84,58,${.1 + rnd() * .16})`; g.beginPath(); g.ellipse(20 + rnd() * (N - 40), 8 + rnd() * (N - 16), 2 + rnd() * 9, 1 + rnd() * 1.6, 0, 0, 6.3); g.fill(); }
    g.fillStyle = 'rgba(95,76,56,.4)'; g.fillRect(0, 0, N, 2.5); g.fillRect(0, N / 2, N, 2.5); g.fillRect(0, 0, 2.5, N / 2); g.fillRect(N / 2, N / 2, 2.5, N / 2);
  })
};
const maps = {};

// BASE: altura do rodapé (zero onde não há).
export function coat(parent, holes, L, H, wallMat, BASE) {
  const std = () => { const m = new T.MeshStandardMaterial({ color: '#ffffff', roughness: .9, metalness: 0 }); m.userData.tinta = true; return m; };
  const flat = [std(), std(), std()], woven = {}, white = wallMat.color.clone(); let made = [], now = null;
  // Pedaços livres da parede: entre portas, janelas e espelho, e em cima e embaixo deles.
  const free = []; let pos = 0; for (const h of [...holes].sort((a, b) => a.from - b.from)) { if (h.from - pos > .01) free.push([pos, BASE, h.from, H]); if (h.lo > BASE) free.push([h.from, BASE, h.to, h.lo]); if (H - h.hi > .01) free.push([h.from, h.hi, h.to, H]); pos = h.to; } if (L - pos > .01) free.push([pos, BASE, L, H]);
  const mold = () => {
    const P = [], N = [], K = [], tri = (a, b, c, na, nb = na, nc = na) => { for (const [p, n] of [[a, na], [b, nb], [c, nc]]) { P.push(...p); N.push(...n); K.push(p[0], p[1]); } }, quad = (a, b, c, d, n, m = n) => { tri(a, b, c, n, m, m); tri(a, c, d, n, m, n); };
    return {
      quad, tri,
      // Bloco encostado na parede: frente e quatro lados.
      block(x, y, X, Y, d) { if (X - x < .002 || Y - y < .002) return; quad([x, y, d], [X, y, d], [X, Y, d], [x, Y, d], [0, 0, 1]); quad([x, y, 0], [x, y, d], [x, Y, d], [x, Y, 0], [-1, 0, 0]); quad([X, y, d], [X, y, 0], [X, Y, 0], [X, Y, d], [1, 0, 0]); quad([x, Y, d], [X, Y, d], [X, Y, 0], [x, Y, 0], [0, 1, 0]); quad([x, y, 0], [X, y, 0], [X, y, d], [x, y, d], [0, -1, 0]); },
      // Desenho pintado (figura sem reentrância), cortado onde há porta.
      shape(pts, z) { for (const [x, y, X, Y] of free) { let p = pts; for (const [k, v, s] of [[0, x, 1], [0, X, -1], [1, y, 1], [1, Y, -1]]) { const out = []; p.forEach((a, i) => { const b = p[(i + 1) % p.length], da = (a[k] - v) * s, db = (b[k] - v) * s; if (da >= 0) out.push(a); if (da * db < 0) { const t = da / (da - db); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); } }); p = out; } for (let i = 1; i + 1 < p.length; i++) tri([...p[0], z], [...p[i], z], [...p[i + 1], z], [0, 0, 1]); } },
      done(mat) { if (!P.length) return; const g = new T.BufferGeometry(); for (const [k, v, n] of [['position', P, 3], ['normal', N, 3], ['uv', K, 2]]) g.setAttribute(k, new T.BufferAttribute(new Float32Array(v), n)); const m = new T.Mesh(g, mat); m.receiveShadow = true; m.castShadow = false; parent.add(m); made.push(m); }
    };
  };
  const rect = (x, y, X, Y) => [[x, y], [X, y], [X, Y], [x, Y]];
  const wear = key => { const m = woven[key] || (woven[key] = std()); m.map = maps[key] || (maps[key] = SHEETS[key]()); const b = mold(); b.shape(rect(0, 0, L, H), .002); b.done(m); };
  const LOOKS = {
    liso() {}, cimento: () => wear('cimento'), linho: () => wear('linho'), travertino: () => wear('travertino'),
    tijolinho() { const b = mold(), w = .24, h = .07, j = .009; for (const [x, y, X, Y] of free) for (let r = Math.floor(y / (h + j)); r * (h + j) < Y; r++) for (let c = -1; c * (w + j) < X; c++) { const a = c * (w + j) + (r % 2 ? (w + j) / 2 : 0), v = r * (h + j); b.block(Math.max(x, a), Math.max(y, v), Math.min(X, a + w), Math.min(Y, v + h), .009); } b.done(wallMat); },
    ripado() { const b = mold(); for (const [x, y, X, Y] of free) { const n = Math.max(1, Math.round((X - x) / .055)), p = (X - x) / n; for (let i = 0; i < n; i++) b.block(x + p * (i + .2), y, x + p * (i + .8), Y, .012); } b.done(wallMat); },
    canelado() { const b = mold(), S = 8; for (const [x, y, X, Y] of free) { const n = Math.max(1, Math.round((X - x) / .05)), p = (X - x) / n, at = t => [Math.cos(t), Math.sin(t)]; for (let i = 0; i < n; i++) for (let k = 0; k < S; k++) { const [a, c] = [k, k + 1].map(q => at(Math.PI * (1 - q / S))), m = x + p * (i + .5), pt = (q, v) => [m + q[0] * p / 2, v, q[1] * .012], nr = q => { const l = Math.hypot(q[0] * .012, q[1] * p / 2); return [q[0] * .012 / l, 0, q[1] * p / 2 / l]; }; b.quad(pt(a, y), pt(c, y), pt(c, Y), pt(a, Y), nr(a), nr(c)); } } b.done(wallMat); },
    molduras() { const b = mold(), f = .028, frame = (x, y, X, Y) => { for (const [w, d] of [[f, .008], [f * .45, .012]]) { const o = (f - w) / 2, [a, c, A, C] = [x + o, y + o, X - o, Y - o]; b.block(a, c, A, c + w, d); b.block(a, C - w, A, C, d); b.block(a, c + w, a + w, C - w, d); b.block(A - w, c + w, A, C - w, d); } }; for (const [x, y, X, Y] of free) if (X - x > .4 && Y - y > 1) frame(x + .11, y + .12, X - .11, Y - .14); b.done(wallMat); },
    meia() { const b = mold(); b.shape(rect(0, 0, L, 1.15), .002); b.done(flat[0]); return true; },
    listras() { const b = mold(), w = .14; for (let x = w; x < L; x += w * 2) b.shape(rect(x, 0, Math.min(L, x + w), H), .002); b.done(flat[1]); },
    geometrico() { const a = mold(), b = mold(), k = Math.min(1, L / 3.6); a.shape([[0, 0], [1.5 * k, 0], [0, 1.9]], .002); a.shape([[L, H], [L - 1.6 * k, H], [L, .5]], .002); a.done(flat[1]); b.shape([[.7 * k, H], [1.9 * k, H], [3.5 * k, 0], [2.3 * k, 0]], .002); b.done(flat[2]); },
    arco() { // no meio do maior trecho sem porta
      let at = 0, span = [0, 0]; for (const h of [...holes.filter(h => !h.lo).sort((a, b) => a.from - b.from), { from: L, to: L }]) { if (h.from - at > span[1] - span[0]) span = [at, h.from]; at = h.to; }
      const b = mold(), c = (span[0] + span[1]) / 2, r = Math.min(.88, (span[1] - span[0]) / 2 - .08), y = 1.3, p = [[c - r, 0], [c + r, 0]]; for (let i = 0; i <= 48; i++) { const t = Math.PI * i / 48; p.push([c + Math.cos(t) * r, y + Math.sin(t) * r]); } b.shape(p, .002); b.done(flat[0]); return true; }
  };
  const clear = () => { for (const m of made) { parent.remove(m); m.geometry.dispose(); } made = []; };
  return {
    // Cor e acabamento; nos desenhos em que a cor não cobre tudo, o resto da parede fica branco.
    set(color, look) { const again = look === now; now = look; if (!again) clear(); flat[0].color.set(color); flat[1].color.set(color).lerp(white, .5); flat[2].color.set(color).lerp(white, .8); for (const m of Object.values(woven)) m.color.set(color); if (!again) { (LOOKS[look] || LOOKS.liso)(); for (const m of Object.values(woven)) m.color.set(color); } if (look === 'meia' || look === 'arco') wallMat.color.copy(white); else wallMat.color.set(color); },
    off() { clear(); now = null; },
    close() { clear(); [...flat, ...Object.values(woven)].forEach(m => m.dispose()); }
  };
}
