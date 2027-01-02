// Luz calculada raio por raio na placa de vídeo. Cada passada soma mais raios; um filtro que respeita as bordas limpa o granulado.
import * as T from './three.js';

const SIDE = 1024, LIGHTS = 36;
const flat = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const sheet = (frag, uniforms, defines = {}) => { const m = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ glslVersion: T.GLSL3, uniforms, defines, depthTest: false, depthWrite: false, toneMapped: false, vertexShader: 'out vec2 u; void main() { u = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: frag })); m.frustumCulled = false; return m; };

const TRACE = `
precision highp float; precision highp int; precision highp sampler2D; precision highp usampler2D; precision highp isampler2D; precision highp sampler2DArray;
#define INFINITY 1e20
#define PI 3.14159265359
${T.BVHShaderGLSL.common_functions}
${T.BVHShaderGLSL.bvh_struct_definitions}
${T.BVHShaderGLSL.bvh_ray_functions}
in vec2 u; layout(location = 0) out vec4 outLight; layout(location = 1) out vec4 outTone; layout(location = 2) out vec4 outShape;
uniform BVH bvh; uniform float pixel, clip; uniform sampler2D nrm, tex, rim, mats, sky, lastLight, lastTone, lastShape; uniform sampler2DArray maps;
uniform mat4 camWorld, camInv; uniform vec2 size; uniform int pass, nLights, steps; uniform vec4 lamp[${LIGHTS * 4}];
uniform vec3 airTop, airLow; uniform float skyPower, open, cut, capGlow; uniform bool fine;
uint seed;
float rnd() { seed = seed * 747796405u + 2891336453u; uint w = ((seed >> ((seed >> 28u) + 4u)) ^ seed) * 277803737u; w = (w >> 22u) ^ w; return float(w) / 4294967296.; }
struct Hit { vec3 p, n, g, tone, glow; float rough, metal, alpha, cloth, dist, side, coat;  float top; }; // coat: brilho de superfície polida, como porcelanato
bool shoot(vec3 o, vec3 d, bool rich, out Hit h) {
  uvec4 f = uvec4(0u); vec3 g = vec3(0.), b = vec3(0.); float side = 1., t = 0.;
  if (!bvhIntersectFirstHit(bvh, o, d, f, g, b, side, t)) return false;
  vec4 uvm = textureSampleBarycoord(tex, b, f.xyz); int k = int(uvm.z + .5) * 4;
  vec4 a = texelFetch(mats, ivec2(k, 0), 0), e = texelFetch(mats, ivec2(k + 1, 0), 0), m = texelFetch(mats, ivec2(k + 2, 0), 0);
  h.p = o + d * t; h.g = g; h.n = normalize(textureSampleBarycoord(nrm, b, f.xyz).xyz) * side; if (dot(h.n, g) < .05) h.n = g;
  h.tone = a.rgb; h.rough = a.a; h.glow = e.rgb; h.metal = e.a; h.alpha = fract(m.w); h.cloth = floor(m.w); h.dist = t; h.side = side; h.coat = max(.04, texelFetch(mats, ivec2(k + 3, 0), 0).y); h.top = texelFetch(mats, ivec2(k + 3, 0), 0).z;
  if (m.x >= 0.) h.tone *= textureLod(maps, vec3(uvm.xy * m.yz, m.x), rich ? 0. : 4.).rgb;
  // Relevo e quina arredondada: só a direção da superfície muda, sem nenhuma peça a mais, e só no que a câmera vê.
  if (rich && h.cloth < .5 && h.alpha <= 0.) {
    float deep = texelFetch(mats, ivec2(k + 3, 0), 0).x; vec4 r0 = texelFetch1D(rim, f.x); bool edge = r0.z > 0.;
    if (edge || deep > 0.) {
      vec3 p0 = texelFetch1D(bvh.position, f.x).xyz, e1 = texelFetch1D(bvh.position, f.y).xyz - p0, e2 = texelFetch1D(bvh.position, f.z).xyz - p0, lean = vec3(0.);
      if (deep > 0.) {
        vec2 c0 = texelFetch1D(tex, f.x).xy, d1 = texelFetch1D(tex, f.y).xy - c0, d2 = texelFetch1D(tex, f.z).xy - c0; float det = d1.x * d2.y - d2.x * d1.y;
        if (abs(det) > 1e-9) {
          vec3 a1 = (e1 * d2.y - e2 * d1.y) / det, a2 = (e2 * d1.x - e1 * d2.x) / det; vec2 long2 = vec2(dot(a1, a1), dot(a2, a2)), at = uvm.xy * m.yz;
          float cell = sqrt(max(long2.x, 1e-9)) / (m.y * ${SIDE}.), lod = max(0., log2(t * pixel / cell)), w = 1.5 * exp2(lod) / ${SIDE}.;
          h.tone = a.rgb * textureLod(maps, vec3(at, m.x), min(lod + .4, 5.)).rgb; // de longe a trama fina vira cor lisa, sem listras
          if (lod < 5.) { float z0 = textureLod(maps, vec3(at, m.x), lod).a; vec2 g2 = vec2(textureLod(maps, vec3(at + vec2(w, 0.), m.x), lod).a - z0, textureLod(maps, vec3(at + vec2(0., w), m.x), lod).a - z0) * deep / w * m.yz; lean -= (a1 * g2.x / max(long2.x, 1e-9) + a2 * g2.y / max(long2.y, 1e-9)) * side; if (h.metal < .5) h.rough = clamp(h.rough - (z0 - .5) * .35, .15, 1.); }
        }
      }
      if (edge) {
        vec4 r1 = texelFetch1D(rim, f.y), r2 = texelFetch1D(rim, f.z); vec2 d1 = r1.xy - r0.xy, d2 = r2.xy - r0.xy, at = b.x * r0.xy + b.y * r1.xy + b.z * r2.xy; float det = d1.x * d2.y - d2.x * d1.y, round_ = min(.0042, min(r0.z, r0.w) * .35); vec2 far = clamp((abs(at) - r0.zw) / round_ + 1., 0., 1.);
        if (abs(det) > 1e-10 && far.x + far.y > 0.) lean += (normalize((e1 * d2.y - e2 * d1.y) / det) * sign(at.x) * far.x + normalize((e2 * d1.x - e1 * d2.x) / det) * sign(at.y) * far.y) * side;
      }
      vec3 bent = normalize(h.n + lean * side * side); if (dot(bent, g) > .05) h.n = bent;
    }
  }
  return true;
}
vec3 skyAt(vec3 d) { return texture(sky, vec2(atan(d.z, d.x) / (2. * PI) + .5, asin(clamp(d.y, -1., 1.)) / PI + .5)).rgb * skyPower; }
vec3 airAt(vec3 d) { return mix(airLow, airTop, d.y * .5 + .5); }
void basis(vec3 n, out vec3 a, out vec3 b) { a = normalize(abs(n.y) < .9 ? cross(n, vec3(0., 1., 0.)) : cross(n, vec3(1., 0., 0.))); b = cross(n, a); }
// Luz direta que pode chegar ao ponto, sorteando uma das luzes; d e far dizem por onde conferir se algo tapa.
vec3 direct(vec3 p, vec3 n, float cloth, out vec3 d, out float far) {
  d = vec3(0., 1., 0.); far = 0.;
  // Sorteia mais vezes as luzes que clareiam este ponto (perto e fortes): menos grão e menos mancha com muitas luzes acesas.
  float all = 0., pdf = 1.; int pick = 0; float roll = rnd(), got = 1.;
  for (int q = 0; q < nLights; q++) { vec4 a = lamp[q * 4]; vec3 v = a.xyz - p; float e = lamp[q * 4 + 1].w / (a.w < 1.5 ? max(dot(v, v), .06) : 1.) + 1e-5; all += e; float odds = e / all; if (roll < odds) { pick = q; got = e; roll /= odds; } else roll = (roll - odds) / (1. - odds); }
  pdf = got / all;
  int i = pick * 4; vec4 A = lamp[i], B = lamp[i + 1], C = lamp[i + 2], D = lamp[i + 3]; float k;
  if (A.w < .5) { vec3 q = A.xyz + C.xyz * (rnd() - .5) + D.xyz * (rnd() - .5); d = q - p; far = length(d); d /= far; vec3 up = normalize(cross(C.xyz, D.xyz)); k = max(0., dot(d, up)) * length(cross(C.xyz, D.xyz)) / max(far * far, .004); }
  else if (A.w < 1.5) { float a = rnd() * 6.2832, r = sqrt(rnd()) * C.x; d = A.xyz + vec3(cos(a) * r, 0., sin(a) * r) - p; far = length(d); d /= far; k = smoothstep(C.y, C.z, d.y) / max(far * far, .01); }
  else { vec3 s, t; basis(A.xyz, s, t); float a = rnd() * 6.2832, r = sqrt(rnd()) * C.x; d = normalize(A.xyz + (s * cos(a) + t * sin(a)) * r); far = 60.; k = 1.; }
  float c = dot(d, n); c = cloth > .5 ? abs(c) * .62 : max(c, 0.); if (c * k <= 0.) return vec3(0.);
  return B.rgb * (c * k / pdf);
}
void main() {
  ivec2 px = ivec2(gl_FragCoord.xy); seed = uint(px.x); rnd(); seed += uint(px.y) * 3266489917u; rnd(); float veil = fract(.5 + float(pass) * .61803399); /* tecido fino: em cada passada a tela toda vê o tecido ou o que está atrás, sem pontos soltos */ seed += uint(pass) * 668265263u; rnd(); rnd();
  // O mesmo desvio para todos os pontos em cada passada, bem espalhado: contorno liso já nas primeiras.
  vec2 r2 = fract(vec2(.7548776662, .5698402910) * float(pass) + .5) * 2., slide = mix(sqrt(r2) - 1., 1. - sqrt(2. - r2), step(1., r2));
  vec2 q = (vec2(px) + .5 + (fine ? slide : vec2(0.))) / size * 2. - 1.; vec4 c = camInv * vec4(q, .5, 1.);
  vec3 o = (camWorld * vec4(0., 0., 0., 1.)).xyz, d = normalize(mat3(camWorld) * (c.xyz / c.w)), light = vec3(0.), thr = vec3(1.), tone = vec3(1.), lead = vec3(1.); bool first = true, sharp = true; float mirror = 0.; int bounce = 0;
  // Forma do que aparece no ponto (direção da superfície e distância), também dentro do espelho: guia o filtro.
  vec3 face = -d; float way = 0.; if (clip > 0.) { way = clip / max(dot(d, -normalize(camWorld[2].xyz)), .1); o += d * way; } bool held = false; mat3 flip = mat3(1.);
  // Uma busca por volta: ou o caminho da luz, ou a conferência de sombra.
  int dull = 0, ghosts = 0; /* atravessar peça escondida não gasta as voltas do caminho da luz */ bool shade = false, glassy = false, stub = false; vec3 pend = vec3(0.), keepO = o, keepD = d; float far = 0.;
  // De cima: olhando para o alto a partir do corte, quem encontra primeiro o avesso de uma peça está dentro dela. Assim o miolo não disputa com o piso, que fica no mesmo plano da base da parede.
  // Conta entradas e saídas até o alto: peças que se cruzam (batente e parede) não enganam a conta.
  if (cut > 0.) { Hit up; int deep = 0; vec3 from = vec3(o.x, cut - .001, o.z), high = normalize(vec3(.0007, 1., .0011)); for (int q = 0; q < 8 && !stub; q++) { if (!shoot(from, high, false, up)) break; from = up.p + high * .0004; if (up.cloth > .5 || up.alpha > 0. || up.glow.r > 0.) continue; if (up.side < 0.) { if (deep-- <= 0) { tone = up.top > .5 ? vec3(.84, .83, .81) : max(up.tone, vec3(.03)); light = vec3(capGlow); face = vec3(0., 1., 0.); held = true; stub = true; } } else deep++; } }
  for (int i = 0; i < steps && !stub; i++) {
    Hit h; bool hit = shoot(o, d, first, h);
    // De cima: a casa é cortada nessa altura. O que está acima não aparece nem faz sombra, e o miolo de cada peça cortada fica liso, na cor dela.
    if (cut > 0.) {
      if (hit && h.p.y > cut) hit = false;
      if (hit && first && !shade && bounce == 0 && h.side < 0. && h.cloth < .5 && h.alpha <= 0. && h.glow.r <= 0.) { tone = h.top > .5 ? vec3(.84, .83, .81) : max(h.tone, vec3(.03)); light = vec3(capGlow); face = vec3(0., 1., 0.); held = true; break; }
    }
    // Parede escondida: só quem vem de um espelho enxerga.
    if (hit && h.cloth > 1.5) { if (shade || !glassy) { if (shade) far -= h.dist + .001; else if (!held) way += h.dist; o = h.p + d * .001; if (ghosts++ < 60) i--; continue; } h.cloth = 0.; }
    // Câmera dentro de um móvel: o avesso das peças não tapa a vista, igual à imagem em movimento.
    if (hit && clip > 0. && first && !shade && bounce == 0 && h.side < 0. && h.cloth < .5 && h.alpha <= 0.) { if (!held) way += h.dist; o = h.p + d * .001; if (ghosts++ < 60) i--; continue; }
    if (shade) {
      bool clear = !hit || h.dist > far - .003;
      if (!clear && h.alpha > 0.) { pend *= h.cloth > .5 ? 1. - h.alpha * .58 : .94; o = h.p + d * .001; far -= h.dist + .001; continue; }
      if (clear) light += pend;
      shade = false; o = keepO; d = keepD; if (bounce > 5) break; continue;
    }
    if (!held) { way += hit ? h.dist : 1000.; if (hit && !(h.alpha > 0. && h.cloth < .5) && !(h.metal > .5 && h.rough < .08)) { face = flip * h.n; held = true; } }
    if (!hit) { light += thr * (sharp ? skyAt(d) : airAt(d)); break; }
    if (h.alpha > 0. && h.cloth < .5) { thr *= .94; o = h.p + d * .001; continue; }
    if (h.alpha > 0. && (first ? veil : rnd()) > h.alpha) { o = h.p + d * .001; continue; }
    // Maquete de estúdio: a claridade do ar entra também por entre as paredes. O que está perto faz sombra de canto; o que está longe tapa só uma parte.
    if (open > 0. && !sharp && bounce > 0 && h.cloth < .5 && h.glow.r <= 0.) { float k = open * smoothstep(.35, 1.7, h.dist); light += thr * airAt(d) * k; thr *= 1. - k; }
    if (h.glow.r > 0.) { if (sharp) light += thr * h.glow; break; }
    if (h.metal > .5 && h.rough < .08) { d = reflect(d, h.n); glassy = true; if (first) { lead *= h.tone; mirror = 1.; flip = flip * (mat3(1.) - 2. * outerProduct(h.n, h.n)); } else thr *= h.tone; o = h.p + h.g * .0008; bounce++; continue; }
    vec3 toLamp = vec3(0., 1., 0.); float cosv = max(dot(-d, h.n), .02), fres = h.coat + (1. - h.coat) * pow(1. - cosv, 5.) * (1. - h.rough * .75) * step(h.rough, .995); vec3 shine = h.metal > .5 ? h.tone + (1. - h.tone) * pow(1. - cosv, 5.) : vec3(1.); float pick = h.metal > .5 ? 1. : h.rough > .9 ? 0. : clamp(fres, .08, .9);
    if (first) { tone = h.metal > .5 ? vec3(1.) : max(h.tone, vec3(.06)); }
    if (rnd() < pick) {
      float a = h.rough * h.rough, r1 = rnd(), r2 = rnd() * 6.2832, ct = sqrt((1. - r1) / (1. + (a * a - 1.) * r1)), st = sqrt(1. - ct * ct); vec3 s, t; basis(h.n, s, t); vec3 m = normalize(s * cos(r2) * st + t * sin(r2) * st + h.n * ct); d = reflect(d, m); if (dot(d, h.g) <= 0.) d = reflect(d, h.g);
      thr *= h.metal > .5 ? shine : vec3(fres / pick); if (first) thr /= tone; sharp = true;
    } else {
      vec3 w = h.metal > .5 ? vec3(0.) : vec3((1. - fres) / (1. - pick)); thr *= first ? w * h.tone / tone : w * h.tone;
      pend = thr * direct(h.p, h.n, h.cloth, toLamp, far) / PI; if (dull > 0) pend = min(pend, vec3(4.)); dull++;
      vec3 s, t, n = h.n; if (h.cloth > .5 && rnd() < .4) n = -n; basis(n, s, t); float a = rnd() * 6.2832, r = rnd(); d = normalize(s * cos(a) * sqrt(r) + t * sin(a) * sqrt(r) + n * sqrt(1. - r)); sharp = false;
    }
    o = h.p + h.g * sign(dot(d, h.g)) * .0008; first = false; glassy = false; bounce++;
    if (bounce > 2) { float k = clamp(max(thr.r, max(thr.g, thr.b)), .05, 1.); if (rnd() > k) { thr = vec3(0.); bounce = 9; } else thr /= k; }
    if (max(pend.r, max(pend.g, pend.b)) > 0. && !sharp) { shade = true; keepO = o; keepD = d; o = h.p + h.g * sign(dot(toLamp, h.g)) * .0008; d = toLamp; } else if (bounce > 5) break;
  }
  if (any(isnan(light)) || any(isinf(light))) light = vec3(0.);
  light = min(light, vec3(24.)); tone *= lead; if (fine) { light *= tone; if (!held) { face = vec3(0.); tone = min(light, vec3(1.)); } } float w = 1. / float(pass + 1);
  outLight = mix(texelFetch(lastLight, px, 0), vec4(light, mirror), w); outTone = mix(texelFetch(lastTone, px, 0), vec4(tone, 1.), w); outShape = mix(texelFetch(lastShape, px, 0), vec4(face, way), w);
}`;

// Filtro em passos cada vez maiores: mistura só vizinhos da mesma superfície e de luz parecida.
const CLEAN = `
precision highp float; in vec2 u; out vec4 o; uniform sampler2D light, tone, shape; uniform mat4 camWorld, camInv; uniform float gap, soft; uniform bool last;
vec3 at(ivec2 p, float way, vec2 size) { vec4 v = camInv * vec4((vec2(p) + .5) / size * 2. - 1., .5, 1.); return normalize(mat3(camWorld) * (v.xyz / v.w)) * way; }
float lum(vec3 c) { return dot(c, vec3(.3, .55, .15)); }
void main() {
  ivec2 most = textureSize(light, 0), px = ivec2(gl_FragCoord.xy); vec2 size = vec2(most); vec4 c = texelFetch(light, px, 0), g = texelFetch(shape, px, 0); vec3 b = texelFetch(tone, px, 0).rgb;
  if (soft > 0. && g.w < 500.) {
    vec3 n = normalize(g.xyz + 1e-5), p = at(px, g.w, size); int k = int(gap);
    // A luz média da vizinhança só olha a mesma superfície: a do sofá não clareia a parede em volta dele.
    float near = lum(c.rgb), all = 1.; for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) {
      ivec2 q = clamp(px + ivec2(x, y) * k, ivec2(0), most - 1); vec4 e = texelFetch(shape, q, 0); if (x == 0 && y == 0) continue;
      float f = exp(-abs(dot(n, at(q, e.w, size) - p)) * 90.) * pow(max(dot(n, normalize(e.xyz + 1e-5)), 0.), 24.); near += lum(texelFetch(light, q, 0).rgb) * f; all += f;
    }
    near /= all;
    // Um pouco do próprio ponto sempre conta: sem vizinho parecido, ele fica como está em vez de escurecer.
    float mid = mix(lum(c.rgb), near, .7), w = .002; vec4 sum = c * .002;
    for (int x = -2; x <= 2; x++) for (int y = -2; y <= 2; y++) {
      ivec2 q = px + ivec2(x, y) * k; if (any(lessThan(q, ivec2(0))) || any(greaterThanEqual(q, most))) continue;
      vec4 s = texelFetch(light, q, 0), e = texelFetch(shape, q, 0);
      float f = exp(-float(x * x + y * y) * .4) * exp(-abs(dot(n, at(q, e.w, size) - p)) * 90.) * pow(max(dot(n, normalize(e.xyz + 1e-5)), 0.), 24.) * exp(-abs(lum(s.rgb) - mid) / (soft * (.08 + near))) * (abs(s.a - c.a) < .5 ? 1. : .02);
      sum += s * f; w += f;
    }
    c = sum / w;
  }
  o = last ? vec4(c.rgb * b, 1.) : c;
}`;

// Reduz para o tamanho da tela: cada ponto junta os vizinhos da imagem maior, e o contorno fica liso.
const TRIM = `
precision highp float; out vec4 o; uniform sampler2D done; uniform vec2 rate;
void main() {
  vec2 mid = gl_FragCoord.xy * rate; ivec2 most = textureSize(done, 0) - 1, from = ivec2(floor(mid - rate * .85)); vec3 sum = vec3(0.); float w = 0.;
  for (int x = 0; x < 5; x++) for (int y = 0; y < 5; y++) {
    ivec2 q = from + ivec2(x, y); vec2 far = max(1. - abs(vec2(q) + .5 - mid) / (rate * .85), 0.); vec3 s = texelFetch(done, clamp(q, ivec2(0), most), 0).rgb;
    float k = far.x * far.y / (1. + max(s.r, max(s.g, s.b))); sum += s * k; w += k;
  }
  o = vec4(sum / max(w, 1e-5), 1.);
}`;

// Quem monta a árvore é um ajudante em outro processo; se ele falhar, monta aqui mesmo.
let helper = null, ticket = 0; const waiting = new Map(), here = geo => new T.MeshBVH(geo, { strategy: T.SAH, maxLeafTris: 2, indirect: true });
function tree(geo) {
  if (helper === null) try { helper = new Worker(new URL('./arvore.js', import.meta.url), { type: 'module' }); helper.onmessage = ({ data: { id, tree } }) => { const w = waiting.get(id); waiting.delete(id); if (w) w(tree); }; helper.onerror = e => { console.warn('ajudante', e.message); helper = false; for (const w of waiting.values()) w(null); waiting.clear(); }; } catch { helper = false; }
  if (!helper) return Promise.resolve().then(() => here(geo));
  return new Promise(r => { waiting.set(++ticket, r); helper.postMessage({ id: ticket, P: geo.attributes.position.array }); }).then(t => t ? T.MeshBVH.deserialize(t, geo, { setIndex: false }) : here(geo));
}
export function tracer(renderer) {
  const target = (n, type) => new T.WebGLRenderTarget(4, 4, { count: n, type, minFilter: T.NearestFilter, magFilter: T.NearestFilter, depthBuffer: false });
  let a = target(3, T.FloatType), b = target(3, T.FloatType), out = target(1, T.HalfFloatType); const wash = [target(1, T.HalfFloatType), target(1, T.HalfFloatType)], struct = new T.MeshBVHUniformStruct(), nrm = new T.FloatVertexAttributeTexture(), tex = new T.FloatVertexAttributeTexture(), rim = new T.FloatVertexAttributeTexture(), v = value => ({ value });
  const U = { bvh: v(struct), nrm: v(nrm), tex: v(tex), rim: v(rim), pixel: v(.002), clip: v(0), mats: v(null), maps: v(null), sky: v(null), skyPower: v(1), open: v(0), cut: v(0), capGlow: v(.95), lastLight: v(null), lastTone: v(null), lastShape: v(null), camWorld: v(new T.Matrix4()), camInv: v(new T.Matrix4()), size: v(new T.Vector2()), pass: v(0), nLights: v(0), steps: v(18), lamp: v(Array.from({ length: LIGHTS * 4 }, () => new T.Vector4())), airTop: v(new T.Color()), airLow: v(new T.Color()), fine: v(false) };
  const main = sheet(TRACE, U, { BVH_STACK_DEPTH: 40 }), filter = sheet(CLEAN, { light: v(null), tone: v(null), shape: v(null), camWorld: v(new T.Matrix4()), camInv: v(new T.Matrix4()), gap: v(1), soft: v(0), last: v(false) }), trim = sheet(TRIM, { done: v(null), rate: v(new T.Vector2()) });
  const draw = (mesh, to) => { const was = renderer.getRenderTarget(); renderer.setRenderTarget(to); renderer.render(mesh, flat); renderer.setRenderTarget(was); };
  const gl = renderer.getContext(); let fence = null, sent = 0, took = 8, kept = null, busy = false, alive = 0, fresh = false;
  // A próxima fatia só vai depois que a placa termina a anterior; o tempo dela decide o tamanho das seguintes.
  function work() {
    if (fence) {
      if (gl.isContextLost()) { busy = false; return; }
      if (gl.getSyncParameter(fence, gl.SYNC_STATUS) !== gl.SIGNALED) return setTimeout(work, 1);
      gl.deleteSync(fence); fence = null; took = took * .6 + (performance.now() - sent) * .4;
      if (!self.slice) self.slices = Math.max(1, Math.min(96, Math.round(self.slices * Math.min(1.5, Math.max(.5, took / 15))))); self.took = took;
    }
    if (self.building || performance.now() - alive > 120) { busy = false; return; }
    U.lastLight.value = b.textures[0]; U.lastTone.value = b.textures[1]; U.lastShape.value = b.textures[2]; U.pass.value = self.samples; U.size.value.set(a.width, a.height);
    const h = Math.ceil(a.height / self.slices); a.scissorTest = true; a.scissor.set(0, self.slice * h, a.width, h); draw(main, a); a.scissorTest = false;
    fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); sent = performance.now();
    if (++self.slice >= self.slices) { [a, b] = [b, a]; self.slice = 0; self.samples++; fresh = true; }
    setTimeout(work, 1);
  }
  // Limpeza da imagem com o Open Image Denoise, da Intel, rodando na placa de vídeo. Sem ele, fica o filtro daqui mesmo.
  let clear = null, turn = 0, stopper = null, at = 0, ring = [], raw = [], pad = null; const FULL = [6, 24, 72, 160], BIG = [5, 20, 64]; let MARKS = FULL; // com mais pontos por tela, bastam menos passadas
  async function load() {
    if (!navigator.gpu) return; const { loadDenoiser } = await import('./limpa.js');
    const chip = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' }); if (!chip) return;
    const device = await chip.requestDevice({ requiredFeatures: ['shader-f16', 'subgroups'].filter(f => chip.features.has(f)) });
    const made = await loadDenoiser(new URL('./limpa.tza', import.meta.url), { device, hdr: true }); device.lost.then(plain); clear = made;
  }
  function plain() { clear = null; if (!U.fine.value) return; U.fine.value = false; self.goal = 150; self.pic = null; self.fit(); }
  const drop = () => { turn++; if (stopper) stopper.abort(); stopper = null; self.pic = null; self.step = at = 0; };
  async function polish() {
    const my = turn, w = a.width, h = a.height, size = w * h * 4, stop = stopper = new AbortController(); at++;
    try {
      if (!raw.length || raw[0].length !== size) raw = [0, 1, 2].map(() => new Float32Array(size));
      const [light, tone, face] = raw, began = performance.now(); await Promise.all(raw.map((r, i) => renderer.readRenderTargetPixelsAsync(b, 0, 0, w, h, r, undefined, i))); if (my !== turn) return;
      for (let i = 0; i < size; i++) face[i] = face[i] * .5 + .5;
      // A medida de luz ignora o fundo preto em volta da planta; com ele junto, a limpeza deixava granulado nas bordas.
      let sum = 0, many = 0; for (let i = 0; i < size; i += 28) { const v = light[i] * .3 + light[i + 1] * .59 + light[i + 2] * .11; if (v > .004) { sum += Math.log(v); many++; } }
      const inputScale = many ? Math.min(8, Math.max(.05, .18 / Math.exp(sum / many))) : 1;
      const { output } = await clear.denoise({ color: { data: light, width: w, height: h }, albedo: { data: tone, width: w, height: h }, normal: { data: face, width: w, height: h } }, { signal: stop.signal, inputScale }); if (my !== turn) return;
      let t = ring[self.step % 3]; if (!t || t.image.width !== w || t.image.height !== h) { if (t) t.dispose(); t = ring[self.step % 3] = new T.DataTexture(null, w, h, T.RGBAFormat, T.FloatType); }
      if (!pad || pad.length !== size) pad = new Float32Array(size); pad.set(output.data); t.image.data = pad; t.needsUpdate = true; renderer.initTexture(t); t.image.data = null; /* já está na placa: a memória do computador é reaproveitada */ self.pic = w > out.width ? small(t, w, h) : t; self.step++; self.spent = Math.round(performance.now() - began);
    } catch (e) { if (my === turn && e.name !== 'AbortError') { console.warn('limpeza', e.message); plain(); } }
    finally { if (stopper === stop) stopper = null; }
  }
  // Reduz a imagem limpa para o tamanho da tela. Três lugares em rodízio: a que está saindo, a que está entrando e a próxima.
  const less = [];
  function small(t, w, h) {
    const q = less[self.step % 3] || (less[self.step % 3] = target(1, T.HalfFloatType)), e = trim.material.uniforms; q.setSize(out.width, out.height);
    e.done.value = t; e.rate.value.set(w / out.width, h / out.height); draw(trim, q); return q.texture;
  }
  // Preparo em pedaços: cada um dura poucos milésimos e devolve a vez para a tela. Se algo mudar no meio, o pedaço seguinte já não roda.
  // Depois que a placa recebe, a cópia do computador é solta.
  const send = x => { renderer.initTexture(x); x.image.data = null; };
  let todo = null, slots = [], sheets = null; const rest = () => new Promise(r => setTimeout(r, 0));
  async function prepare(mine, maps) {
    await rest(); if (!mine()) return;
    if (todo) {
      const list = todo, count = self.triangles * 3, P = new Float32Array(count * 3), N = new Float32Array(count * 3), K = new Float32Array(count * 3), R = new Float32Array(count * 4), p = new T.Vector3(), nm = new T.Matrix3(); let at = 0, since = performance.now();
      for (const { g, w, k, ghost } of list) {
        const { position: q, normal: n, uv, rim: r } = g.attributes, ix = g.index && g.index.array, size = ix ? ix.length : q.count; nm.getNormalMatrix(w);
        for (let i = 0; i < size; i++, at++) {
          if (!(i & 2047) && performance.now() - since > 7) { await rest(); if (!mine()) return; since = performance.now(); }
          const j = ix ? ix[i] : i; p.fromBufferAttribute(q, j).applyMatrix4(w).toArray(P, at * 3); p.fromBufferAttribute(n, j).applyMatrix3(nm).normalize().toArray(N, at * 3);
          if (ghost) for (let e = 0; e < 3; e++) P[at * 3 + e] -= N[at * 3 + e] * .003; /* a peça escondida encolhe 3 mm: colada no piso, o raio que passa por ela atravessaria o piso junto */
          K[at * 3] = uv ? uv.getX(j) : 0; K[at * 3 + 1] = uv ? uv.getY(j) : 0; K[at * 3 + 2] = k; if (r) for (let e = 0; e < 4; e++) R[at * 4 + e] = r.array[j * 4 + e];
        }
      }
      const geo = new T.BufferGeometry(); for (const [k, d] of [['position', P], ['normal', N], ['uvm', K]]) geo.setAttribute(k, new T.BufferAttribute(d, 3)); geo.setAttribute('rim', new T.BufferAttribute(R, 4));
      // A árvore de busca é montada fora da tela: enquanto isso dá para continuar andando.
      const grown = await tree(geo); if (!mine()) return geo.dispose();
      struct.updateFrom(grown); for (const x of [struct.position, struct.index, struct.bvhBounds, struct.bvhContents]) { await rest(); if (!mine()) return geo.dispose(); if (x && x.isTexture) send(x); } struct._cachedIndexAttr = null;
      for (const [x, a] of [[nrm, geo.attributes.normal], [tex, geo.attributes.uvm], [rim, geo.attributes.rim]]) { await rest(); if (!mine()) return geo.dispose(); x.updateFrom(a); await rest(); if (!mine()) return geo.dispose(); send(x); }
      geo.dispose(); if (todo === list) todo = null;
    }
    // As texturas ficam só na placa, uma por andar; entra apenas a que ainda não está lá.
    const px = (k, v) => (renderer.state.pixelStorei ? renderer.state : gl).pixelStorei(k, v);
    for (const m of maps) {
      const k = slots.findIndex(q => q.id === m.uuid); if (slots[k].full) continue;
      await rest(); if (!mine()) return;
      if (!desk) { desk = document.createElement('canvas'); desk.width = desk.height = SIDE; }
      const x = desk.getContext('2d', { willReadFrequently: true }); x.setTransform(1, 0, 0, -1, 0, SIDE); x.clearRect(0, 0, SIDE, SIDE); x.drawImage(m.image, 0, 0, SIDE, SIDE); const s = x.getImageData(0, 0, SIDE, SIDE).data; await rest(); if (!mine()) return;
      // O claro e o escuro do desenho viram altura, guardada no canal que sobrava da imagem.
      if (m.userData.relevo) { let a = 0, b = 0; const n = s.length / 4, lum = i => s[i] * .3 + s[i + 1] * .59 + s[i + 2] * .11; for (let i = 0; i < s.length; i += 4) { const v = lum(i); a += v; b += v * v; } a /= n; const q = 255 / (6 * Math.max(1, Math.sqrt(b / n - a * a))); await rest(); for (let i = 0; i < s.length; i += 4) s[i + 3] = Math.max(0, Math.min(255, 127.5 + (lum(i) - a) * q)); await rest(); if (!mine()) return; }
      renderer.state.activeTexture(gl.TEXTURE0); renderer.state.bindTexture(gl.TEXTURE_2D_ARRAY, renderer.properties.get(sheets).__webglTexture);
      px(gl.UNPACK_FLIP_Y_WEBGL, false); px(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); px(gl.UNPACK_ALIGNMENT, 4);
      gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, k, SIDE, SIDE, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(s.buffer)); slots[k].full = true; stale = true;
    }
    if (stale) { await rest(); if (!mine()) return; renderer.state.activeTexture(gl.TEXTURE0); renderer.state.bindTexture(gl.TEXTURE_2D_ARRAY, renderer.properties.get(sheets).__webglTexture); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); stale = false; }
  }
  // Dá um andar a cada textura; só troca o conjunto inteiro quando falta lugar.
  let desk = null, stale = false;
  function reserve(maps) {
    const n = Math.max(1, maps.length);
    if (!sheets || n > slots.length) {
      if (sheets) sheets.dispose(); slots = Array.from({ length: n }, () => ({ id: '', full: false }));
      sheets = new T.DataArrayTexture(null, SIDE, SIDE, n); sheets.format = T.RGBAFormat; sheets.colorSpace = T.SRGBColorSpace; sheets.wrapS = sheets.wrapT = T.RepeatWrapping; sheets.minFilter = T.LinearMipmapLinearFilter; sheets.magFilter = T.LinearFilter; sheets.generateMipmaps = true;
      sheets.source.dataReady = false; sheets.needsUpdate = true; renderer.initTexture(sheets); U.maps.value = sheets;
    }
    const ids = new Set(maps.map(m => m.uuid)), open = slots.filter(q => !ids.has(q.id));
    for (const m of maps) if (!slots.some(q => q.id === m.uuid)) Object.assign(open.shift(), { id: m.uuid, full: false });
  }
  const self = {
    ready: false, samples: 0, slices: 24, slice: 0, goal: 150, pic: null, step: 0, dense: 1,
    // Prepara o cálculo em segundo plano, sem travar a tela.
    warm() { if (self.warming) return; self.warming = true; const was = renderer.getRenderTarget(); renderer.setRenderTarget(a); const p = renderer.compileAsync(main, flat); renderer.setRenderTarget(wash[0]); const q = Promise.all([renderer.compileAsync(filter, flat), renderer.compileAsync(trim, flat)]); renderer.setRenderTarget(was); Promise.all([p, q, Promise.race([load().then(() => { if (self.ready && clear && !U.fine.value) { U.fine.value = true; self.fit(); } /* computador ocupado: a limpeza chegou depois e entra assim mesmo */ self.took = Math.round(performance.now()); }).catch(e => console.warn('limpeza', e.message)), new Promise(r => setTimeout(r, 8000))])]).then(() => { if (clear) { U.fine.value = true; self.goal = MARKS[MARKS.length - 1]; self.fit(); } self.ready = true; }); },
    get fine() { return U.fine.value; }, get polishing() { return !!stopper; },
    // Com a limpeza da Intel a luz é calculada no tamanho da tela, sorteando o lugar de cada raio dentro do ponto. Sem ela, no dobro do tamanho da tela (menos em telas enormes) e depois reduzida.
    setSize(w, h) { if (out.width === w && out.height === h) return; out.setSize(w, h); self.fit(); },
    fit() { const w = out.width, h = out.height, k = U.fine.value ? Math.max(1, Math.min(self.dense, Math.sqrt(2e6 / (w * h)))) : Math.max(1, Math.min(2, Math.sqrt(6e6 / (w * h)))); if (U.fine.value) { MARKS = k > 1.15 ? BIG : FULL; self.goal = MARKS[MARKS.length - 1]; } drop(); for (const t of [a, b]) t.setSize(Math.round(w * k), Math.round(h * k)); for (const t of wash) t.setSize(U.fine.value ? 4 : a.width, U.fine.value ? 4 : a.height); self.samples = self.slice = 0; },
    // Visão geral e De cima: contornos finos vistos de longe, então a luz é calculada com mais pontos do que a tela tem e depois reduzida.
    setDense(k) { if (self.dense !== k) { self.dense = k; self.fit(); } },
    // same: mudou só a luz; a geometria continua valendo.
    // ghosts: paredes escondidas; só aparecem dentro dos espelhos.
    setScene(root, lights, look, same, ghosts = []) {
      const mats = same && kept ? kept : [], maps = [];
      // Aqui só se anota o que aparece; o trabalho pesado vem depois, em pedaços curtos.
      if (!same || !kept) {
        const list = [], note = (o, ghost) => { let k = mats.findIndex(e => e.m === o.material && e.ghost === ghost); if (k < 0) k = mats.push({ m: o.material, ghost }) - 1; o.updateWorldMatrix(true, false); list.push({ g: o.geometry, w: o.matrixWorld.clone(), k, ghost }); };
        root.traverseVisible(o => { if (o.isMesh && !o.userData.onlyFast) note(o, false); });
        for (const g of ghosts) { g.visible = true; g.traverseVisible(o => { if (o.isMesh && !o.userData.onlyFast && !o.material.transparent) note(o, true); }); g.visible = false; }
        self.triangles = list.reduce((n, { g }) => n + (g.index ? g.index.count : g.attributes.position.count), 0) / 3; todo = list; kept = mats;
      }
      const D = new Float32Array(mats.length * 16);
      for (const { m } of mats) if (m.map && !maps.includes(m.map)) maps.push(m.map); reserve(maps);
      mats.forEach(({ m, ghost }, i) => { const e = m.emissive || new T.Color(0), s = m.emissiveIntensity ?? 1; let layer = -1; if (m.map) { layer = slots.findIndex(q => q.id === m.map.uuid); } D.set([m.color.r, m.color.g, m.color.b, m.roughness, e.r * s, e.g * s, e.b * s, m.metalness > .5 ? 1 : 0, layer, m.map ? m.map.repeat.x : 1, m.map ? m.map.repeat.y : 1, ghost ? 2 : m.transparent ? (m.userData.drape ? 1 + m.opacity : m.opacity) : 0, m.map && m.map.userData.relevo || 0, m.userData.polido || 0, m.userData.topo ? 1 : 0, 0], i * 16); });
      if (U.mats.value) U.mats.value.dispose(); const dt = U.mats.value = new T.DataTexture(D, mats.length * 4, 1, T.RGBAFormat, T.FloatType); dt.needsUpdate = true;
      U.nLights.value = Math.min(LIGHTS, lights.length); lights.slice(0, LIGHTS).forEach((l, i) => { l.forEach((x, k) => U.lamp.value[i * 4 + k].set(...x)); const [A, B, C, D] = l; B[3] = 0; U.lamp.value[i * 4 + 1].w = (B[0] * .3 + B[1] * .55 + B[2] * .15) * (A[3] < .5 ? Math.hypot(C[1] * D[2] - C[2] * D[1], C[2] * D[0] - C[0] * D[2], C[0] * D[1] - C[1] * D[0]) : 1); /* força total da luz, para o sorteio */ });
      U.sky.value = look.sky; U.skyPower.value = look.skyPower; U.open.value = look.open || 0; U.capGlow.value = look.cap || .95; U.airTop.value.copy(look.air).multiplyScalar(look.airPower); U.airLow.value.copy(look.ground).multiplyScalar(look.airPower); self.samples = self.slice = 0;
      const turn = self.building = {}, mine = () => self.building === turn;
      prepare(mine, maps).then(() => { if (mine()) { self.samples = self.slice = 0; self.building = null; } }).catch(e => { if (mine()) console.error('preparo', e); });
    },
    setCamera(cam, clip = 0, cut = 0) { cam.updateMatrixWorld(); U.clip.value = clip; U.cut.value = cut; U.camWorld.value.copy(cam.matrixWorld); U.camInv.value.copy(cam.projectionMatrixInverse); U.pixel.value = 2 * Math.abs(cam.projectionMatrixInverse.elements[5]) / Math.max(1, a.height); self.samples = self.slice = 0; drop(); },
    // Trabalha sozinho entre um quadro e outro, uma fatia da imagem por vez, enquanto a tela pedir; diz se há passada nova.
    sample() { if (self.building) return false; alive = performance.now(); if (!busy) { busy = true; work(); } const n = fresh; fresh = false; return n; },
    stop() { alive = 0; if (stopper) drop(); },
    clean(cam, shown) {
      if (U.fine.value) { /* enquanto houver uma imagem esperando a vez de aparecer, não faz outra */ if (!stopper && (!self.pic || self.pic === shown) && at < MARKS.length && self.samples >= MARKS[at]) polish(); return self.pic; }
      const f = filter.material.uniforms, n = self.samples * 4, turns = n < 100 ? 6 : n < 240 ? 5 : n < 400 ? 4 : 3; f.tone.value = b.textures[1]; f.shape.value = b.textures[2];  f.camWorld.value.copy(cam.matrixWorld); f.camInv.value.copy(cam.projectionMatrixInverse); let from = b.textures[0];
      for (let i = 0; i < turns; i++) { f.light.value = from; f.gap.value = 2 ** i; f.soft.value = Math.max(.06, 5 / Math.sqrt(n)) * .7 ** i; f.last.value = i === turns - 1; draw(filter, wash[i % 2]); from = wash[i % 2].texture; }
      const e = trim.material.uniforms; e.done.value = from; e.rate.value.set(a.width / out.width, a.height / out.height); draw(trim, out); return out.texture;
    }
  };
  return self;
}
