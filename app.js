{
// Login, segundo fator e dados ficam no Supabase; as regras de acesso estão em supabase/01_tabelas.sql.
// Documentos ainda são exemplos em memória.
const $ = (s, el = document) => el.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const brl = n => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const money = n => `<span class="money">${brl(n)}</span>`;
const icon = id => `<svg aria-hidden="true"><use href="#i-${id}"/></svg>`;
const NAMES = { victor: 'Victor', amanda: 'Amanda' };
const THE = { victor: 'o Victor', amanda: 'a Amanda' };   // no meio da frase: "d" + THE = "do Victor", "da Amanda"

/* ---------- datas: no banco são "2026-12-28", sempre no fuso de quem usa ---------- */
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const today = () => iso(new Date());
const toDate = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const dayMonth = s => toDate(s).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' });
const monthName = d => d.toLocaleDateString('pt-BR', { month: 'long' });
const cap = s => s[0].toUpperCase() + s.slice(1);

const PAGES = {
  financeiro: ['Financeiro'],
  dashboard: ['Dashboard'],
  apartamento: ['Apartamento', 'O lar de vocês, das contas à manutenção.', [['Contas', 'Condomínio, energia, água e internet'], ['Contrato', 'Parcelas, prazos e arquivos'], ['Manutenção', 'O que foi feito e o que falta']]],
  planta: ['Planta', 'Desenho e medidas de cada parede'],
  design: ['Design de Interiores', 'Cada cômodo em 3D, com os móveis'],
  enxoval: ['Enxoval', 'O que já compramos e o que falta, com fotos e preços'],
  reforma: ['Reforma', 'Serviços contratados e a contratar'],
  veiculos: ['Veículos', 'Custos, prazos e histórico de cada veículo.', [['Impostos', 'IPVA e licenciamento'], ['Seguro', 'Apólice, contato e renovação'], ['Revisões', 'Histórico e próxima data'], ['Gastos', 'Combustível e oficina']]],
  documentos: ['Documentos', 'Arquivos por pessoa, com aviso antes de vencer.', [['Do Victor', 'Pessoais e profissionais'], ['Da Amanda', 'Pessoais e profissionais'], ['Do casal', 'Contratos e certidões'], ['Validades', 'O que vence nos próximos meses']]],
  casamento: ['Casamento', 'Do orçamento ao grande dia.', [['Orçamento', 'Previsto, pago e a pagar'], ['Convidados', 'Lista e confirmações'], ['Fornecedores', 'Contatos e contratos'], ['Tarefas', 'O que falta, mês a mês']]],
  config: ['Segurança']
};

let user = null, current = 'financeiro';

/* ---------- Supabase ---------- */
// sessionStorage: fechar a aba esquece o acesso neste aparelho.
const db = supabase.createClient(VA_CONFIG.url, VA_CONFIG.key, { auth: { storage: sessionStorage, storageKey: 'va_sessao', detectSessionInUrl: false } });
const ERRORS = {
  invalid_credentials: 'E-mail ou senha incorretos.', mfa_verification_failed: 'Código incorreto. Espere o próximo e tente de novo.', mfa_challenge_expired: 'O código expirou. Tente de novo.',
  over_request_rate_limit: 'Muitas tentativas. Espere alguns minutos.', same_password: 'A nova senha precisa ser diferente da atual.', weak_password: 'Essa senha é fraca. Use uma frase maior.',
  user_banned: 'Este acesso está bloqueado.'
};
const GONE = ['PGRST301', 'PGRST303', 'session_not_found', 'session_expired', 'refresh_token_not_found', 'bad_jwt'];
function ok({ data, error }) {
  if (!error) return data;
  const offline = error.name === 'AuthRetryableFetchError' || /fetch|network/i.test(error.message || '');
  const gone = GONE.includes(error.code) || error.name === 'AuthSessionMissingError';
  throw Object.assign(Error(gone ? 'Sua sessão terminou. Entre de novo.' : ERRORS[error.code] || (offline ? 'Sem conexão com o servidor. Confira a internet.' : 'Algo deu errado. Tente de novo.')), { gone, code: error.code });
}
// Erro fora do login: sessão perdida volta para a entrada; o resto vira aviso.
function fail(e) { if (e.gone) lock(e.message); else toast(e.message); }

/* ---------- login ---------- */
const steps = [...document.querySelectorAll('[data-step]')];
const say = text => { $('#say').textContent = text || ''; };
let enrolling = null;
function eyeOff(b) { $('#' + b.dataset.eye).type = 'password'; b.setAttribute('aria-pressed', false); b.setAttribute('aria-label', 'Mostrar senha'); }
function step(name, text) {
  steps.forEach(f => { f.reset(); f.hidden = f.dataset.step !== name; });
  document.querySelectorAll('[data-eye]').forEach(eyeOff);
  if (name !== 'ativar') { $('#qr').replaceChildren(); $('#key').textContent = ''; }
  say(text);
  const first = $(`[data-step=${name}] input`); if (first) first.focus();
}
document.querySelectorAll('[data-to]').forEach(b => b.onclick = () => step(b.dataset.to));
document.querySelectorAll('[data-eye]').forEach(b => b.onclick = () => {
  const i = $('#' + b.dataset.eye);
  if (i.type === 'text') return eyeOff(b);
  i.type = 'text'; b.setAttribute('aria-pressed', true); b.setAttribute('aria-label', 'Ocultar senha');
});

// Prepara um autenticador novo e desenha o QR. Cadastros abandonados no meio são descartados antes.
async function enroll(qr, key) {
  for (const f of ok(await db.auth.mfa.listFactors()).all.filter(f => f.status !== 'verified')) ok(await db.auth.mfa.unenroll({ factorId: f.id }));
  const { id, totp } = ok(await db.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'V&A ' + Date.now(), issuer: 'V&A' }));
  enrolling = id;
  const q = qrcode(0, 'M'); q.addData(totp.uri); q.make();
  qr.innerHTML = q.createSvgTag({ cellSize: 4, margin: 16, scalable: true });
  key.textContent = totp.secret.match(/.{1,4}/g).join(' ');
}
// O código pode vir de qualquer autenticador cadastrado.
async function verifyCode(code) {
  let r = { error: { code: 'session_not_found' } };
  for (const f of ok(await db.auth.mfa.listFactors()).totp) {
    r = await db.auth.mfa.challengeAndVerify({ factorId: f.id, code });
    if (!r.error || r.error.code !== 'mfa_verification_failed') break;
  }
  ok(r);
}
const submit = {
  async senha() {
    ok(await db.auth.signInWithPassword({ email: $('#mail').value.trim(), password: $('#pw').value }));
    if (ok(await db.auth.mfa.getAuthenticatorAssuranceLevel()).nextLevel === 'aal2') return step('codigo');
    step('ativar'); await enroll($('#qr'), $('#key'));
  },
  async codigo() { await verifyCode($('#code').value); await enter(); },
  async ativar() { ok(await db.auth.mfa.challengeAndVerify({ factorId: enrolling, code: $('#ac').value })); await enter(); }
};
steps.forEach(f => f.onsubmit = async e => {
  e.preventDefault();
  const b = $('.enter', f); if (b.disabled) return;
  b.disabled = true; say('');
  try { await submit[f.dataset.step](); }
  catch (err) {
    if (err.gone || (err.code !== 'mfa_verification_failed' && f.dataset.step === 'senha' && !$('[data-step=ativar]').hidden)) { const mail = $('#mail').value; step('senha', err.message); $('#mail').value = mail; }
    else { say(err.message); const i = $('.code', f) || $('#pw'); i.value = ''; i.focus(); }
  }
  finally { b.disabled = false; }
});

async function enter() {
  const { session } = ok(await db.auth.getSession());
  if (!session) throw Object.assign(Error('Sua sessão terminou. Entre de novo.'), { gone: true });
  const me = ok(await db.from('pessoas').select('id, apelido')).find(p => p.id === session.user.id);
  if (!me) { await db.auth.signOut({ scope: 'local' }); throw Object.assign(Error('Este acesso não faz parte do V&A.'), { gone: true }); }
  await load();
  user = me.apelido;
  localStorage.setItem('va_cor', user);
  document.documentElement.dataset.user = user;
  $('#login').hidden = true;
  $('#app').hidden = false;
  $('#meName').textContent = NAMES[user];
  showFace();
  step('senha');
  go('financeiro');
  listen();
}
function signedOut(text) {
  user = null; enrolling = null; data = logos = photos = flat = null; ds.data = null; home = {}; closeProfile();
  db.removeAllChannels();
  document.querySelectorAll('dialog[open]').forEach(d => d.close());
  $('#page').replaceChildren();
  $('#app').hidden = true;
  $('#login').hidden = $('#card').hidden = false;
  document.title = 'V&A';
  step('senha', text);
}
// Sem rede, o Supabase não confirma a saída; apagar a sessão daqui garante o bloqueio neste aparelho.
async function lock(text) {
  signedOut(typeof text === 'string' ? text : '');
  try { await db.auth.signOut({ scope: 'local' }); } catch {}
  sessionStorage.removeItem('va_sessao');
}
// Bloquear em uma aba bloqueia as outras deste navegador.
db.auth.onAuthStateChange(event => { if (event === 'SIGNED_OUT') setTimeout(() => { if (user) lock('Sua sessão terminou. Entre de novo.'); }); });

document.addEventListener('visibilitychange', () => { if (user && !document.hidden) refresh(); });
$('#lock').onclick = lock;

/* ---------- dados do casal ---------- */
let data = null, logos = null, photos = null;
// A API devolve no máximo 1000 linhas por pedido.
async function all(table, order) {
  const rows = [];
  for (;;) {
    const part = ok(await db.from(table).select('*').order(order).order('id').range(rows.length, rows.length + 999));
    rows.push(...part);
    if (part.length < 1000) return rows;
  }
}
async function load() {
  // As contas que se repetem são criadas pelo banco quando o mês é aberto.
  const need = [...new Set([monthKey(), addMonths(monthKey(), 1), fin.month, ...(fin.to ? monthsBetween(monthKey(), fin.to) : [])])].filter(k => k >= monthKey());
  await Promise.all(need.map(k => db.rpc('gerar_mes', { alvo: k + '-01' }).then(ok)));
  const [moves, bills, todos, plans, deals, set] = await Promise.all([all('lancamentos', 'dia'), all('contas', 'vencimento'), all('pendencias', 'criado_em'), all('fixas', 'criado_em'), db.from('acertos').select('*').then(ok), db.from('ajustes').select('*').single().then(ok)]);
  // Os logos quase nunca mudam: vêm uma vez por acesso. Sem eles, a conta mostra um ícone.
  if (!logos) { const r = await db.from('logos').select('nome, quem, imagem'); logos = r.error ? [] : r.data; }
  if (!photos) { const r = await db.from('fotos').select('quem, imagem'); photos = Object.fromEntries((r.data || []).map(f => [f.quem, f.imagem])); }
  const next = { moves, bills, todos, plans, deals, set }, changed = JSON.stringify(next) !== JSON.stringify(data);
  data = next;
  return changed;
}
function paint() {
  if (MONEY_PAGES.includes(current)) {
    // Não apaga um valor que está sendo digitado; redesenha quando a pessoa sair do campo.
    const i = document.activeElement;
    if (i && i.matches('[data-val]') && !i.disabled && i.value !== i.defaultValue) i.onblur = () => setTimeout(() => { if (user && MONEY_PAGES.includes(current) && i.isConnected) financePage(); }, 200);
    else financePage();
  }
}
async function refresh() {
  try { if (await load() && user) paint(); if (user && current === 'planta' && flat) await planSync(); if (user && HOME[current]) await homePage(current); if (user && current === 'design' && ds.data) await designSync(); }
  catch (e) { if (user) fail(e); }
}
let soon;
async function listen() {
  try {
    await db.realtime.setAuth();
    if (user) db.channel('casal').on('postgres_changes', { event: '*', schema: 'public' }, () => { clearTimeout(soon); soon = setTimeout(() => { if (user) refresh(); }, 300); }).subscribe();
  } catch {}   // sem o aviso ao vivo, os dados ainda atualizam ao voltar para a aba
}
// Grava, recarrega e redesenha. Com erro, a tela volta ao que está no banco.
async function save(query, text) {
  try { ok(await query); await load(); if (user) { paint(); toast(text); } return true; }
  catch (e) { if (user) { if (!e.gone) paint(); fail(e); } return false; }
}

/* ---------- navegação ---------- */
// O Dashboard abre pelo botão dentro do Financeiro; no menu, só o Financeiro aparece.
const INSIDE = { dashboard: 'financeiro' };
// Subpáginas ficam dentro da página principal; o menu lembra se estava aberto.
const SUBS = { apartamento: ['planta', 'design', 'enxoval', 'reforma'] }, parentOf = id => Object.keys(SUBS).find(k => SUBS[k].includes(id));
const navItem = (id, sub) => `<button type="button" data-go="${id}"${sub ? ` class="sub${id === 'design' ? ' deep' : ''}"` : ''}>${sub ? '' : icon(id)}${PAGES[id][0]}${SUBS[id] ? icon('chev') : ''}</button>`;
$('#nav').innerHTML = Object.keys(PAGES).filter(id => !INSIDE[id] && !parentOf(id)).map(id => !SUBS[id] ? navItem(id) : `<div class="group">${navItem(id)}<div id="sub-${id}">${SUBS[id].map(s => navItem(s, true)).join('')}</div></div>`).join('');
function foldNav(id, open) {
  $(`#nav [data-go=${id}]`).setAttribute('aria-expanded', open);
  $('#sub-' + id).hidden = !open;
  localStorage.setItem('va_menu_' + id, open ? 1 : 0);
  markNav();
}
// Com o grupo recolhido, a página principal fica marcada no lugar da subpágina.
function markNav() {
  const up = parentOf(current), on = INSIDE[current] || (up && $('#sub-' + up).hidden ? up : current);
  document.querySelectorAll('#nav [data-go]').forEach(b => b.dataset.go === on ? b.setAttribute('aria-current', on === current ? 'page' : 'true') : b.removeAttribute('aria-current'));
}
Object.keys(SUBS).forEach(id => foldNav(id, localStorage.getItem('va_menu_' + id) !== '0'));
document.addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (!b) return;
  const id = b.dataset.go;
  // Clicar na página principal expande; se ela já está aberta na tela, alterna.
  if (SUBS[id] && b.closest('#nav')) { const open = !$('#sub-' + id).hidden, here = current === id; foldNav(id, !(open && here)); if (here) return; }
  go(id);
});

function go(id) {
  const from = current;
  current = id;
  roomClose();
  $('#today').textContent = new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
  markNav();
  document.title = `${PAGES[id][0]} | V&A`;
  if (MONEY_PAGES.includes(id)) {
    if (id === 'dashboard') fin.from = fin.to = null;
    // Voltar do Dashboard mantém o mês que estava aberto.
    else if (from !== 'dashboard') { fin.picked = false; toPending(); }
    financePage();
  }
  else if (id === 'documentos') docsPage();
  else if (id === 'planta') { pl.on = null; planPage(); }
  else if (id === 'design') { ds.room = null; designPage(); }
  else if (HOME[id]) homePage(id);
  else if (id === 'config') securityPage();
  // Página com subpáginas: índice. O que ainda não existe aparece apagado, sem clique.
  else if (SUBS[id]) {
    const card = (sub, title, text) => `<span class="face">${icon(sub || id)}</span><span class="tx"><strong>${title}</strong><small>${text}</small></span>`;
    $('#page').innerHTML = `<div class="docs"><div class="hello"><h1>${PAGES[id][0]}</h1></div><div class="index">${SUBS[id].map(s => `<button type="button" class="cell" data-go="${s}">${card(s, ...PAGES[s])}${icon('chev')}</button>`).join('')}${PAGES[id][2].map(([h, p]) => `<div class="cell soon">${card('', h, p)}<em>Em breve</em></div>`).join('')}</div></div>`;
  }
  else {
    const [title, text, items] = PAGES[id];
    $('#page').innerHTML = `<div class="next"><h1>${title}</h1><p>${text} Esta tela ainda será desenhada; esta é a estrutura proposta.</p>
      <div class="grid">${items.map(([h, p]) => `<section class="cell"><h2>${h}</h2><p>${p}</p></section>`).join('')}</div></div>`;
  }
  scrollTo(0, 0);
  $('#page').focus({ preventScroll: true });
}

// Modo claro: a escolha fica guardada neste navegador (tema.js aplica antes de a página aparecer).
const themeBtn = $('#theme'), root = document.documentElement;
const showTheme = () => { const on = root.dataset.theme === 'claro'; themeBtn.setAttribute('aria-checked', on); themeBtn.title = on ? 'Mudar para o modo escuro' : 'Mudar para o modo claro'; };
showTheme();
themeBtn.onclick = () => {
  const on = root.dataset.theme !== 'claro';
  if (on) root.dataset.theme = 'claro'; else delete root.dataset.theme;
  localStorage.setItem('va_tema', on ? 'claro' : 'escuro');
  showTheme();
};

/* ---------- perfil ---------- */
const face = who => photos && photos[who] ? `<img src="${esc(photos[who])}" alt="">` : NAMES[who][0];
const showFace = () => { $('#meFace').innerHTML = face(user); };
const meBtn = $('#me'), meBox = $('#meBox');
function closeProfile(back) { if (meBox.hidden) return; meBox.hidden = true; meBox.replaceChildren(); meBtn.setAttribute('aria-expanded', false); if (back) meBtn.focus(); }
meBtn.onclick = () => { if (!meBox.hidden) return closeProfile(); profile(); meBox.hidden = false; meBtn.setAttribute('aria-expanded', true); $('input', meBox).focus(); };
meBox.onkeydown = e => { if (e.key === 'Escape') closeProfile(true); };
addEventListener('pointerdown', e => { if (!meBox.hidden && !e.target.closest('.who-me')) closeProfile(); }, true);

function profile(problem = '') {
  const has = photos && photos[user];
  meBox.innerHTML = `<div class="big">${face(user)}</div><strong>${NAMES[user]}</strong><p class="err" role="alert">${problem}</p>
    <label class="btn main"><input type="file" id="meFile" accept="image/jpeg,image/png,image/webp">${has ? 'Trocar foto' : 'Escolher foto'}</label>
    ${has ? '<button class="quiet" type="button" id="meOff">Remover foto</button>' : ''}`;
  $('#meFile').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    if (f.size > 20 * 1024 * 1024) return profile('A foto passa de 20 MB. Escolha uma menor.');
    try { frame(await createImageBitmap(f)); } catch { profile('Não consegui abrir essa foto. Use JPG, PNG ou WebP.'); }
  };
  if (has) $('#meOff').onclick = e => { e.target.disabled = true; keepPhoto(db.from('fotos').delete().eq('quem', user), 'Foto removida'); };
}
// Enquadrar: arrastar move, a barra aproxima. O que está no círculo é o que fica.
function frame(img) {
  meBox.innerHTML = `<canvas id="meCut" width="400" height="400" tabindex="0" role="img" aria-label="Sua foto. Arraste ou use as setas para posicionar."></canvas><p class="hint">Arraste para posicionar</p>
    <label class="zoom"><span>Aproximar</span><input type="range" id="meZoom" min="1" max="4" step="0.01" value="1"></label>
    <button class="btn main" type="button" id="meSave">Salvar foto</button><button class="quiet" type="button" id="meBack">Cancelar</button>`;
  const cut = $('#meCut'), side = Math.min(img.width, img.height);
  let half = side / 2, x = img.width / 2, y = img.height > img.width ? img.height * .42 : img.height / 2;
  const draw = (c = cut) => {
    x = Math.min(img.width - half, Math.max(half, x)); y = Math.min(img.height - half, Math.max(half, y));
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.imageSmoothingQuality = 'high';
    g.drawImage(img, x - half, y - half, half * 2, half * 2, 0, 0, c.width, c.height);
  };
  const move = (dx, dy) => { const k = half * 2 / cut.clientWidth; x -= dx * k; y -= dy * k; draw(); };
  cut.onpointerdown = e => cut.setPointerCapture(e.pointerId);
  cut.onpointermove = e => { if (cut.hasPointerCapture(e.pointerId)) move(e.movementX, e.movementY); };
  cut.onkeydown = e => { const d = { ArrowLeft: [8, 0], ArrowRight: [-8, 0], ArrowUp: [0, 8], ArrowDown: [0, -8] }[e.key]; if (d) { e.preventDefault(); move(...d); } };
  $('#meZoom').oninput = e => { half = side / 2 / e.target.value; draw(); };
  $('#meBack').onclick = () => { profile(); $('#meFile').focus(); };
  $('#meSave').onclick = e => {
    e.target.disabled = true;
    // Redesenhar em 256 x 256 também descarta os dados escondidos do arquivo, como o local da foto.
    const small = document.createElement('canvas'); small.width = small.height = 256; draw(small);
    keepPhoto(db.from('fotos').upsert({ quem: user, imagem: small.toDataURL('image/jpeg', .88) }, { onConflict: 'quem' }).select('quem').single(), 'Foto atualizada');
  };
  draw(); cut.focus();
}
async function keepPhoto(query, text) {
  const was = photos; photos = null;
  const done = await save(query, text);
  if (!user) return;
  if (!done) { photos = photos || was; return profile(); }
  showFace(); closeProfile(true);
}

/* ---------- design de interiores ---------- */
// A planta abre o 3D do cômodo clicado. O motor 3D só é baixado na primeira vez que um cômodo é aberto.
// Pintura: cada parede guarda a cor (roda de cores) e o acabamento, por ambiente, neste navegador.
const hsv = h => { const [r, g, b] = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255), v = Math.max(r, g, b), d = v - Math.min(r, g, b); return [d ? 60 * (v === r ? ((g - b) / d + 6) % 6 : v === g ? (b - r) / d + 2 : (r - g) / d + 4) : 0, v ? d / v : 0, v]; };
const rgb = ([h, s, v]) => [5, 3, 1].map(n => { const k = (n + h / 60) % 6; return Math.round(255 * (v - v * s * Math.max(0, Math.min(k, 4 - k, 1)))); });
const hex = c => '#' + rgb(c).map(v => v.toString(16).padStart(2, '0')).join('');
const drawWheel = (g, N, drawn) => { const p = g.createImageData(N, N), R = N / 2; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const dx = x + .5 - R, dy = y + .5 - R, r = Math.hypot(dx, dy) / R; if (r > 1.02) continue; const q = rgb([(Math.atan2(dy, dx) * 180 / Math.PI + 360) % 360, Math.min(1, r * r), drawn]), k = (y * N + x) * 4; p.data[k] = q[0]; p.data[k + 1] = q[1]; p.data[k + 2] = q[2]; p.data[k + 3] = 255 * Math.min(1, Math.max(0, (1 - r) * R)); } g.putImageData(p, 0, 0); };
function paintPanel(api, id) {
  const D = flat.m.cenas, ambs = D.comodos[id].ambientes || [D.comodos[id].ambiente], walls = ambs.flatMap(amb => D.ambientes[amb].paredes.map((w, q) => ({ nome: w.nome, amb, q }))), plain = '#f0ece6', $w = $('#ptWall'), wheel = $('#ptWheel'), dot = $('#ptDot'), lum = $('#ptLum'), code = $('#ptHex'), btn = $('#stPaint'), box = $('#stCoats'), N = wheel.width;
  let all = {}; try { all = JSON.parse(localStorage.getItem('va_paredes')) || {}; } catch (e) { /* começa sem pintura */ }
  // Em Todos, cada parede usa a mesma pintura guardada no cômodo dela.
  for (const amb of ambs) all[amb] = all[amb] || {};
  const got = q => all[walls[q].amb][walls[q].q], g = wheel.getContext('2d'); let c = [0, 0, 1], look = 'liso', drawn = -1, wait = 0;
  const which = () => +$w.value < 0 ? walls.map((_, q) => q) : [+$w.value];
  // Quanto mais perto do centro, mais claro o tom; o centro ganha mais espaço, porque é onde ficam as cores de parede.
  const show = () => {
    if (drawn !== c[2]) { drawn = c[2]; drawWheel(g, N, drawn); }
    const t = c[0] * Math.PI / 180, r = Math.sqrt(c[1]) * 50, h = hex(c); dot.style.left = 50 + Math.cos(t) * r + '%'; dot.style.top = 50 + Math.sin(t) * r + '%'; dot.style.background = $('#ptNow').style.background = h;
    lum.value = Math.round(c[2] * 100); lum.style.setProperty('--a', hex([c[0], c[1], 1])); if (document.activeElement !== code) code.value = h.toUpperCase();
    document.querySelectorAll('[data-acaba]').forEach(b => b.setAttribute('aria-pressed', b.dataset.acaba === look)); $('#ptBack').disabled = !which().some(got);
  };
  const save = () => localStorage.setItem('va_paredes', JSON.stringify(all));
  const put = () => { for (const q of which()) all[walls[q].amb][walls[q].q] = [hex(c), look]; show(); if (!wait) wait = requestAnimationFrame(() => { wait = 0; if (ds.api === api) for (const q of which()) if (got(q)) api.setPaint(q, ...got(q)); save(); }); };
  const load = () => { const m = got(which()[0]) || [plain, 'liso']; c = hsv(m[0]); look = m[1]; show(); };
  const opts = amb => walls.map((w, q) => w.amb === amb ? `<option value="${q}">${esc(w.nome)}</option>` : '').join('');
  $w.innerHTML = (ambs.length > 1 ? ambs.map(amb => `<optgroup label="${esc(Object.values(D.comodos).filter(r => r.ambiente === amb).map(r => r.nome).join(', '))}">${opts(amb)}</optgroup>`).join('') : opts(ambs[0])) + '<option value="-1">Todas as paredes</option>'; $w.value = D.comodos[id].pinta;
  $w.onchange = () => { load(); api.face(+$w.value); $w.blur(); };
  const grab = e => { const r = wheel.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * 2 - 1, y = (e.clientY - r.top) / r.height * 2 - 1; c = [(Math.atan2(y, x) * 180 / Math.PI + 360) % 360, Math.min(1, x * x + y * y), c[2]]; put(); };
  wheel.onpointerdown = e => { wheel.setPointerCapture(e.pointerId); grab(e); }; wheel.onpointermove = e => { if (wheel.hasPointerCapture(e.pointerId)) grab(e); };
  wheel.onkeydown = e => { const k = { ArrowLeft: [-3, 0], ArrowRight: [3, 0], ArrowUp: [0, .02], ArrowDown: [0, -.02] }[e.key]; if (k) { e.preventDefault(); c = [(c[0] + k[0] + 360) % 360, Math.max(0, Math.min(1, c[1] + k[1])), c[2]]; put(); } };
  lum.oninput = () => { c = [c[0], c[1], lum.value / 100]; put(); }; lum.onpointerup = () => lum.blur(); // solta o foco para o W A S D voltar a andar
  code.oninput = () => { const m = /^#?([0-9a-f]{6})$/i.exec(code.value.trim()); if (m) { c = hsv('#' + m[1]); put(); } }; code.onblur = show; code.onkeydown = e => { if (e.key === 'Enter') code.blur(); };
  document.querySelectorAll('[data-acaba]').forEach(b => b.onclick = () => { look = b.dataset.acaba; put(); });
  $('#ptBack').onclick = () => { for (const q of which()) { delete all[walls[q].amb][walls[q].q]; api.setPaint(q, null); } save(); load(); };
  btn.hidden = false; btn.onclick = () => { box.hidden = !box.hidden; btn.setAttribute('aria-expanded', !box.hidden); if (!box.hidden && !$('#stWalls').hidden) api.face(+$w.value); };
  walls.forEach((_, q) => { if (got(q)) api.setPaint(q, ...got(q)); });
  load();
}
const LOOKS = { liso: 'Liso', cimento: 'Cimento', linho: 'Linho', travertino: 'Travertino', tijolinho: 'Tijolinho', ripado: 'Ripado', canelado: 'Canelado', molduras: 'Molduras', meia: 'Meia', listras: 'Listras', geometrico: 'Geométrico', arco: 'Arco' };
const ds = { room: null, view: 'geral', night: false, api: null, tab: 'moveis', data: null, clash: {}, versus: null, sizes: {}, gente: [], braco: 0 };
function roomClose() { ds.turn = null; if (ds.api) ds.api.close(); ds.api = null; }
async function designPage() {
  if (!flat) $('#page').innerHTML = '<div class="docs"><div class="hello"><h1>Design de Interiores</h1></div><p class="none">Abrindo a planta...</p></div>';
  try { await designLoad(); } catch (e) { if (user) fail(e); if (!flat || !ds.data) { if (user && current === 'design') $('.none').textContent = 'Não consegui abrir a planta. Tente de novo em instantes.'; return; } }
  if (user && current === 'design') designPaint();
}
function designPaint() {
  roomClose();
  if (ds.room) return ds.versus ? versusPaint() : roomPaint();
  $('#page').innerHTML = `<div class="docs"><div class="hello"><h1>Design de Interiores</h1><button class="btn line" id="dsAll" type="button">Todos</button></div><section class="block go3d">${planSvg(planCalc(), '', { pick: true, names: flat.m.cenas.clique, title: 'Planta: clique em um cômodo para abrir em 3D' })}</section></div>`;
  const enter = id => { ds.room = id; ds.view = 'geral'; ds.tab = 'moveis'; ds.versus = null; designPaint(); scrollTo(0, 0); }, open = e => { const g = e.target.closest('[data-cena],[data-floor]'); if (g) { e.preventDefault(); enter(g.dataset.cena || g.dataset.floor); } };
  $('#dsAll').onclick = () => enter('todos');
  $('.go3d').onclick = open; $('.go3d').onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') open(e); };
}
// Documentos do rack e do painel ripado: páginas prontas em 3d/rack/ e 3d/ripado/, feitas pela pasta ferramentas. Ficam só no computador: o site público não leva esses arquivos.
const LOCAL = location.hostname === 'localhost';
const SHEETS = { rack: ['Medidas do rack', 9, 'Rack suspenso - projeto.pdf'], ripado: ['Medidas do painel ripado', 8, 'Painel ripado - projeto.pdf'] };
function rackSheet(kind) {
  const [title, total, file] = SHEETS[kind];
  if (document.fullscreenElement) document.exitFullscreen();
  $('#rackT').textContent = title; $('#rackGet').href = `3d/${kind}/projeto.pdf`; $('#rackGet').download = file;
  $('#rackDraw').innerHTML = Array.from({ length: total }, (_, n) => `<img src="3d/${kind}/${n + 1}.png" alt="${title}, página ${n + 1} de ${total}">`).join(''); $('#rackX').onclick = () => $('#rackDlg').close(); $('#rackDlg').showModal();
}
// Opções de espelho, mesa e cadeiras: a que está na tela fica no navegador; medidas, apertos e a planta com móveis seguem ela.
function tables() { const D = flat.m.cenas, all = D.mesas || [], A = D.ambientes.social; if (!A.fixos) { A.fixos = A.moveis; D.livres = D.vaos; } const n = Math.min(all.length, Math.max(1, +localStorage.getItem('va_forma') || 1)), v = all[n - 1]; if (v) { A.moveis = [...A.fixos, ...v.moveis]; D.vaos = [...D.livres, [v.livre, 'y2-.15', 'x3', 'y2-.15']]; } return { n, total: all.length, nome: v ? v.nome : '' }; }
async function roomPaint() {
  const kit = tables();
  const id = ds.room, D = flat.m.cenas, seg = (attr, list, on, label) => `<div class="tabs" role="group" aria-label="${label}">${list.map(([k, t]) => `<button type="button" data-${attr}="${k}" aria-pressed="${k === on}">${t}</button>`).join('')}</div>`;
  const views = `${seg('ver', [['geral', 'Visão geral'], ['dentro', 'Por dentro'], ['cima', 'De cima']], ds.view, 'Câmera')}${seg('luz', [['dia', 'Dia'], ['noite', 'Noite']], ds.night ? 'noite' : 'dia', 'Luz')}`; // os mesmos botões ficam em cima do 3D na tela cheia
  $('#page').innerHTML = `<div class="docs"><div class="hello"><h1>${esc(D.comodos[id].titulo || D.comodos[id].nome)}</h1><button class="btn line back" id="dsBack" type="button">${icon('arrow')} Voltar à planta</button></div>
    <div class="filters">${seg('cena-tab', ['todos', ...flat.m.comodos.map(r => r.id)].map(k => [k, esc(D.comodos[k].nome)]), id, 'Cômodo')}${views}</div>
    <div class="stage"><div id="stage"></div><p class="none" id="stWait">Montando o ambiente...</p><div class="moves" id="stMoves" role="group" aria-label="Funções do móvel" hidden></div><div class="moves drapes" id="stDrapes" role="group" aria-label="Cortina" hidden></div><p class="tag" id="stTag" role="status" hidden></p><div class="over">${views}</div>${(D.comodos[id].ambientes || [D.comodos[id].ambiente]).includes('social') ? `<div class="kits">${[['va_forma', 'Formas de guardar a mesa', kit.nome, kit.n, kit.total]].filter(k => k[4] > 1).map(([key, label, nome, n, total]) => `<div class="kit" role="group" aria-label="${label}"><button type="button" data-kit="${key}" data-n="${n}" data-total="${total}" data-step="-1" aria-label="Anterior">${icon('arrow')}</button><span><b>${esc(nome)}</b><small>${n} de ${total}</small></span><button type="button" data-kit="${key}" data-n="${n}" data-total="${total}" data-step="1" aria-label="Próxima">${icon('arrow')}</button></div>`).join('')}</div>` : ''}<div class="coats" id="stCoats" role="group" aria-label="Cores do cômodo" hidden><div class="tabs" id="stInks" role="group" aria-label="O que pintar"></div><div id="stWood" hidden></div><div id="stWalls"><select id="ptWall" aria-label="Parede"></select><div class="mix"><div class="wheel"><canvas id="ptWheel" width="280" height="280" tabindex="0" aria-label="Roda de cores"></canvas><i id="ptDot"></i></div><div class="tune"><div class="hex"><i id="ptNow"></i><input id="ptHex" maxlength="7" spellcheck="false" autocomplete="off" aria-label="Código da cor"></div><label>Claridade<input id="ptLum" type="range" min="20" max="100"></label><button type="button" id="ptBack">Cor original</button></div></div><div class="looks">${Object.entries(LOOKS).map(([k, t]) => `<button type="button" data-acaba="${k}" aria-pressed="false">${t}</button>`).join('')}</div></div></div>${(D.comodos[id].fotos || []).length ? `<div class="coats" id="stAngles" role="group" aria-label="Ângulos" hidden><div class="looks">${D.comodos[id].fotos.map((f, q) => `<button type="button" data-foto="${q}" aria-pressed="false">${esc(f.nome)}</button>`).join('')}</div></div>` : ''}<div class="tools">${[1.58, 1.65].map(h => `<button class="paint" type="button" data-pessoa="${h}" aria-pressed="false" aria-label="Pessoa de ${meters(h)} m na frente da pia" hidden>${icon('pessoa')} ${meters(h)} m</button>`).join('')}<button class="paint" type="button" id="stReach" hidden></button><button class="paint" id="stRule" type="button" aria-pressed="false">${icon('regua')} Medir</button><button class="paint" type="button" id="stAngle" aria-expanded="false" aria-controls="stAngles" hidden>${icon('foto')} Ângulos</button><button class="paint" id="stPaint" type="button" aria-expanded="false" aria-controls="stCoats" hidden>${icon('paint')} Cores</button><button class="full" id="stFull" type="button"></button></div></div>
    <div id="stMore"></div></div>`;
  document.querySelectorAll('.kit [data-step]').forEach(b => b.onclick = () => { const { kit: key, n, total, step } = b.dataset; localStorage.setItem(key, (n - 1 + +step + +total) % total + 1); const big = !!document.fullscreenElement; reroom(); const st = $('.stage'), again = $(`[data-kit="${key}"][data-step="${step}"]`); if (big && st) st.requestFullscreen().catch(() => {}); if (again) again.focus({ preventScroll: true }); });
  morePaint();
  $('#dsBack').onclick = () => { ds.room = null; designPaint(); };
  document.querySelectorAll('[data-cena-tab]').forEach(b => b.onclick = () => { ds.room = b.dataset.cenaTab; ds.where = null; designPaint(); $(`[data-cena-tab=${ds.room}]`).focus(); });
  const press = (attr, v) => document.querySelectorAll(`[data-${attr}]`).forEach(b => b.setAttribute('aria-pressed', b.getAttribute('data-' + attr) === v));
  document.querySelectorAll('[data-ver]').forEach(b => b.onclick = () => { ds.view = b.dataset.ver; ds.where = null; press('ver', ds.view); if (ds.api) ds.api.setView(ds.view); });
  document.querySelectorAll('[data-luz]').forEach(b => b.onclick = () => { ds.night = b.dataset.luz === 'noite'; press('luz', b.dataset.luz); if (ds.api) ds.api.setNight(ds.night); });
  const host = $('#stage'), full = $('#stFull'), stage = full.closest('.stage'), wide = () => document.fullscreenElement === stage;
  const face = () => { const t = wide() ? 'Sair da tela cheia' : 'Tela cheia'; full.innerHTML = icon(wide() ? 'shrink' : 'expand'); full.title = t; full.setAttribute('aria-label', t); };
  full.onclick = async () => { try { await (wide() ? document.exitFullscreen() : stage.requestFullscreen()); } catch (e) { toast('O navegador não deixou abrir em tela cheia.'); } };
  stage.onfullscreenchange = face; face(); full.hidden = !document.fullscreenEnabled;
  try {
    const { openRoom, DRAPES, TONES, WOODS, LACAS, loadArts } = await import('./3d/cena.js'); await loadArts(D.artes);
    if (!host.isConnected) return;
    const size = i => i.nome === 'Box de vidro' ? lap(Math.max(i.w, i.d), i.h, Math.min(i.w, i.d)) : lap(i.w, i.h, i.d);
    // Cortina: o tecido e a cor escolhidos ficam no navegador, um para cada ambiente.
    const drapeKey = 'va_cortina_' + (D.comodos[id].ambiente || 'social'), drape = { tecido: 'linho', cor: 'cru', fechada: false };
    try { const v = JSON.parse(localStorage.getItem(drapeKey)) || {}; if (DRAPES[v.tecido]) drape.tecido = v.tecido; if (TONES[v.cor]) drape.cor = v.cor; drape.fechada = v.fechada === true; } catch (e) { /* escolha antiga ilegível: fica a de fábrica */ }
    const drapeTag = i => {
      const box = $('#stDrapes'); box.innerHTML = `<div>${Object.entries(DRAPES).map(([k, f]) => `<button type="button" data-tecido="${k}">${f.nome}</button>`).join('')}</div><div>${Object.entries(TONES).map(([k, [t]]) => `<button type="button" class="dot" data-tom="${k}" title="${t}" aria-label="${t}"></button>`).join('')}</div>`;
      box.querySelectorAll('[data-tom]').forEach(b => { b.style.background = TONES[b.dataset.tom][1]; });
      $('#stTag').innerHTML = `<b>${esc(i.nome)}</b> <span class="sz">${size(i)}</span><b class="chosen"></b><button type="button" class="sheet" id="drapeShut"></button>`;
      const show = () => { box.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.tecido === drape.tecido || b.dataset.tom === drape.cor)); $('#stTag .chosen').textContent = `${DRAPES[drape.tecido].nome}, ${TONES[drape.cor][0].toLowerCase()}`; $('#drapeShut').textContent = drape.fechada ? 'Abrir cortina' : 'Fechar cortina'; };
      const set = v => { Object.assign(drape, v); localStorage.setItem(drapeKey, JSON.stringify(drape)); api.setDrape(drape); show(); };
      box.onclick = e => { const b = e.target.closest('button'); if (b) set(b.dataset.tecido ? { tecido: b.dataset.tecido } : { cor: b.dataset.tom }); }; $('#drapeShut').onclick = () => set({ fechada: !drape.fechada }); show();
    };
    let ajar = false, moved = null; const api = ds.api = openRoom(host, flat.m, planCalc().at, id, (i, n) => {
      const tag = $('#stTag'); tag.hidden = !i;
      // Luz ou ventilador marcado: os botões de ligar e desligar dele.
      // Interruptor marcado: as teclas dele, escritas.
      if (i && i.teclas) {
        const show = s => { tag.innerHTML = `<b>${esc(s.nome)}</b>${s.teclas.map((k, q) => `<button type="button" class="sheet" data-tecla="${q}"${k.liga ? '' : ` aria-pressed="${k.on}"`}>${k.liga ? (k.on ? 'Desligar ' : 'Ligar ') : ''}${esc(k.nome)}</button>`).join('')}`; tag.querySelectorAll('[data-tecla]').forEach(b => { b.onclick = () => show(api.press(+b.dataset.tecla)); }); }; show(i);
      } else if (i && i.luz) {
        tag.innerHTML = `<b>${LIGHTS[i.luz]}</b>${i.pas ? '<button type="button" class="sheet" id="fanTurn"></button>' : ''}<button type="button" class="sheet" id="lampTurn"></button>`;
        const show = () => { $('#lampTurn').textContent = i.acesa ? 'Desligar luz' : 'Ligar luz'; if (i.pas) $('#fanTurn').textContent = i.gira ? 'Desligar ventilador' : 'Ligar ventilador'; }; show();
        $('#lampTurn').onclick = () => { i.acesa = !i.acesa; api.setLamp(i.acesa); show(); }; if (i.pas) $('#fanTurn').onclick = () => { i.gira = !i.gira; api.setFan(i.gira); show(); };
      } else if (i) tag.innerHTML = `<b>${esc(i.nome)}</b> ${i.t === 'box' ? `<span class="cms">${i.medidas.map(v => `<span>${esc(v)}</span>`).join('')}</span>` : `<span class="sz">${size(i)}</span>`}`;
      if (i && i.toque) { const b = document.createElement('button'), show = () => { b.textContent = i.toque.acesa ? 'Desligar luz' : 'Ligar luz'; }; b.type = 'button'; b.className = 'sheet'; b.id = 'glowTurn'; show(); b.onclick = () => { i.toque.acesa = !i.toque.acesa; api.setGlow(i.toque.acesa); show(); }; tag.append(b); }
      if (i && i.rack) {
        tag.innerHTML = `<b>${esc(i.nome)}</b> ${size(i)}<button type="button" class="sheet" id="rackDoor">${ajar ? 'Fechar porta' : 'Abrir porta'}</button>${LOCAL ? '<button type="button" class="sheet" id="rackSee">Medidas</button>' : ''}`;
        $('#rackDoor').onclick = e => { ajar = !ajar; api.setDoor(ajar); e.currentTarget.textContent = ajar ? 'Fechar porta' : 'Abrir porta'; }; if (LOCAL) $('#rackSee').onclick = () => rackSheet('rack');
      }
      if (i && i.partes) { tag.innerHTML = `<b>${esc(i.nome)}</b> ${i.medidas ? `<span class="cms">${i.medidas.map(v => `<span>${esc(v)}</span>`).join('')}</span>` : size(i)}<button type="button" class="sheet" id="partsAll"></button>`; const b = $('#partsAll'), show = () => { b.textContent = i.t === 'torretomada' ? i.aberto ? 'Descer' : 'Subir' : i.junto ? i.aberto ? 'Guardar' : 'Pôr para 4' : i.t === 'recorte' ? i.aberto ? 'Fechar espelho' : 'Abrir espelho' : i.aberto ? 'Fechar tudo' : 'Abrir tudo'; }; show(); b.onclick = () => { i.aberto = !i.aberto; api.setParts(i.aberto); show(); }; }
      if (i && i.ripado) { tag.innerHTML = `<b>${esc(i.nome)}</b> ${size(i)}${LOCAL ? '<button type="button" class="sheet" id="rackSee">Medidas</button>' : ''}`; if (LOCAL) $('#rackSee').onclick = () => rackSheet('ripado'); }
      $('#stDrapes').hidden = !(i && i.cortina); if (i && i.cortina) drapeTag(i);
      // Móvel com partes que se mexem: os comandos aparecem só enquanto ele está marcado.
      const box = $('#stMoves'); box.hidden = !(i && i.lados);
      if (i && i.lados) { box.innerHTML = [...i.lados, 'Os dois'].map((t, q, l) => `<span>${esc(t)}</span>${['pull', 'open'].map(k => `<button type="button" data-lado="${q === l.length - 1 ? -1 : q}" data-move="${k}"></button>`).join('')}`).join(''); box.onclick = e => { const b = e.target.closest('[data-move]'); if (b) ds.api.move(+b.dataset.lado, b.dataset.move, b.getAttribute('aria-pressed') === 'true' ? 0 : 1); }; moved = i; }
      ds.on = i && i.nome && i.amb ? pieceKey(i.amb, i.nome) : null; if (ds.on) tagFile(ds.on); markPiece();
    }, (sides, pull) => {
      document.querySelectorAll('[data-move]').forEach(b => { const k = b.dataset.move, on = (+b.dataset.lado < 0 ? sides : [sides[b.dataset.lado]]).every(p => p[k] > .5); b.setAttribute('aria-pressed', on); b.textContent = k === 'pull' ? on ? 'Recolher' : 'Puxar' : on ? 'Fechar baú' : 'Abrir baú'; });
      if (!moved) return;
      const sz = $('#stTag .sz'); if (sz) sz.textContent = size({ ...moved, d: moved.d + pull * Math.max(...sides.map(p => p.pull)) });
    });
    api.setDrape(drape); api.opened.then(() => { const p = $('#stWait'); if (p && host.isConnected) p.remove(); }); api.setView(ds.view); api.setNight(ds.night); if (ds.where) api.place(ds.where);
    paintPanel(api, id); inkPanel(api, id, WOODS, LACAS); rulePanel(api); anglePanel(api, press);
    // Pessoas na frente da pia: cada botão põe ou tira uma; só onde a pia aparece.
    if (api.pia) { let raised = 0; const list = [...document.querySelectorAll('[data-pessoa]')], show = () => { list.forEach(b => b.setAttribute('aria-pressed', ds.gente.includes(+b.dataset.pessoa))); if (!ds.gente.length) ds.braco = 0;
      const arm = $('#stReach'), tag = $('#stTag'), got = api.setPeople(ds.gente, ['', 'sobe', 'porta'][ds.braco]); arm.hidden = !ds.gente.length; arm.textContent = ['Levantar braço', 'Alcançar o cinza', 'Abaixar braço'][ds.braco];
      if (ds.braco) { tag.hidden = false; tag.innerHTML = `<b>${ds.braco === 1 ? 'Armário de madeira' : 'Armário cinza'}</b><span class="cms">${got.map(g => `<span>${meters(g.h)} m: ${g.entra ? `a mão entra ${Math.round(g.entra * 100)} cm` : 'só encosta na beirada'}</span>`).join('')}</span>`; } else if (raised) tag.hidden = true; raised = ds.braco; }; $('#stReach').onclick = () => { ds.braco = (ds.braco + 1) % 3; show(); }; list.forEach(b => { b.hidden = false; b.onclick = () => { const h = +b.dataset.pessoa; ds.gente = ds.gente.includes(h) ? ds.gente.filter(v => v !== h) : [...ds.gente, h].sort(); show(); }; }); if (ds.gente.length) show(); }
    api.items.forEach(i => { const k = pieceKey(i.amb, i.nome); if (!ds.sizes[k]) ds.sizes[k] = size(i); }); morePaint();
    // Portas e gavetas que batem: a conta roda depois que a primeira imagem já apareceu.
    if (!ds.clash[id]) api.opened.then(() => setTimeout(() => { if (ds.api !== api) return; ds.clash[id] = api.clash(); if (ds.tab === 'apertos' || $('[data-more=apertos]')) morePaint(); }, 900));
  } catch (e) { console.error(e); if (host.isConnected && $('#stWait')) $('#stWait').textContent = 'Não consegui abrir o 3D neste navegador.'; }
}

/* ---------- design: ficha dos móveis, conferência, apertos e versões ---------- */
const STATE = { ideia: ['Ideia', ''], decidido: ['Decidido', 'wait'], comprado: ['Comprado', 'ok'], instalado: ['Instalado', 'ok'] };
const slug = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const pieceKey = (amb, nome) => amb + ':' + slug(nome), stateChip = k => `<span class="chip ${STATE[k][1] || 'idle'}">${STATE[k][0]}</span>`;
async function designLoad() {
  await planLoad();
  // As fotos do enxoval são pesadas e não aparecem aqui.
  const [files, shop, works, versions] = await Promise.all([db.from('movel_fichas').select('*'), db.from('enxoval').select('id,nome,comodo,quantidade,precos,comprado,valor_pago,comprado_onde').order('nome'), db.from('reforma').select('id,nome,onde,situacao,valor,pago').order('nome'), db.from('design_versoes').select('id,nome,cores,criado_em').order('criado_em')].map(q => q.then(ok)));
  ds.data = { files: Object.fromEntries(files.map(f => [f.chave, f])), shop, works, versions: versions.reverse() };
}
// Mudança do outro aparelho (ou desta tela): só remonta o 3D se alguma medida mudou.
async function designSync() {
  const was = JSON.stringify([flat.real, flat.conf]), had = JSON.stringify([ds.data, flat.seen]); await designLoad(); if (!user || current !== 'design' || !ds.room) return;
  if (JSON.stringify([flat.real, flat.conf]) !== was) return reroom();
  if (JSON.stringify([ds.data, flat.seen]) !== had && !ds.versus && !(document.activeElement && document.activeElement.matches('#stMore input'))) { morePaint(); if (ds.on) tagFile(ds.on); }
}
// Remonta o cômodo sem tirar a pessoa do lugar em que ela estava olhando.
function reroom() { ds.clash = {}; ds.sizes = {}; if (ds.versus) return designPaint(); if (ds.api) ds.where = ds.api.where(); const y = scrollY; designPaint(); scrollTo(0, y); }
// Móveis de um cômodo, pelo modelo. Peças repetidas (cadeiras, quadros) contam como uma só, com a quantidade.
function pieces(id) {
  const D = flat.m.cenas, { at } = planCalc(), num = v => typeof v === 'string' ? at(v) : v, list = [];
  for (const k of id === 'todos' ? Object.keys(D.ambientes) : [D.comodos[id].ambiente]) for (const i of D.ambientes[k].moveis) {
    if (!i.nome || i.predio) continue; const chave = pieceKey(k, i.nome), twin = list.find(p => p.chave === chave); if (twin) { twin.n++; continue; }
    const [a, b, c, d] = (i.todo || i.b).map(at), x = (a + c) / 2, y = (b + d) / 2, room = (flat.m.pisos.find(([, ...p]) => { const [l, t, r, u] = p.map(at); return x >= l && x <= r && y >= t && y <= u; }) || [])[0], side = (i.r || 0) % 180 !== 0;
    list.push({ chave, nome: i.nome, n: 1, room, seen: !D.ambientes[k].vazio, size: ds.sizes[chave] || lap(side ? d - b : c - a, i.teto ? num(D.pe) - num(i.y) : num(i.h) || 0, side ? c - a : d - b) });
  }
  return id === 'todos' ? list : list.filter(p => p.room === id);
}
// Preço, situação e link de um móvel. Ligado ao Enxoval ou à Reforma, tudo vem de lá.
function pieceFile(chave) {
  const f = ds.data.files[chave], none = { situacao: 'ideia', total: null, paid: 0, link: '', from: '' }; if (!f) return none;
  const x = f.enxoval_id && ds.data.shop.find(i => i.id === f.enxoval_id), w = f.reforma_id && ds.data.works.find(i => i.id === f.reforma_id), done = f.situacao === 'instalado';
  if (x) { const best = bestPrice(x), total = x.comprado ? (x.valor_pago === null ? null : +x.valor_pago) : best ? cents(best.valor * x.quantidade) : null; return { f, src: 'x' + x.id, from: 'Enxoval', situacao: x.comprado ? done ? 'instalado' : 'comprado' : f.situacao === 'decidido' ? 'decidido' : 'ideia', total, paid: x.comprado ? total || 0 : 0, link: best && best.link ? safeLink(best.link) : '' }; }
  if (w) return { f, src: 'r' + w.id, from: 'Reforma', situacao: w.situacao === 'concluido' ? 'instalado' : w.situacao === 'contratado' ? 'comprado' : f.situacao === 'decidido' ? 'decidido' : 'ideia', total: w.valor === null ? null : +w.valor, paid: +w.pago || 0, link: '' };
  const total = f.valor === null ? null : +f.valor; return { f, situacao: f.situacao, total, paid: ['comprado', 'instalado'].includes(f.situacao) ? total || 0 : 0, link: f.link ? safeLink(f.link) : '' };
}
const priceOf = p => p.total === null ? '<span class="dimmed">Sem preço</span>' : money(p.total);
function tagFile(chave) {
  if (!pieces('todos').some(p => p.chave === chave)) return; const tag = $('#stTag'), p = pieceFile(chave), old = $('.fi', tag); if (old) old.remove(); if (!tag || tag.hidden) return;
  tag.insertAdjacentHTML('beforeend', `<span class="fi">${stateChip(p.situacao)}<span>${priceOf(p)}</span>${p.link ? `<a class="sheet" href="${esc(p.link)}" target="_blank" rel="noopener noreferrer">Ver produto</a>` : ''}<button type="button" class="sheet" id="pieceEdit">Ficha</button></span>`);
  $('#pieceEdit').onclick = () => openPiece(chave);
}
const markPiece = () => document.querySelectorAll('[data-piece]').forEach(b => b.setAttribute('aria-pressed', b.dataset.piece === ds.on));
const checksOf = id => (flat.m.cenas.conferir || []).filter(c => id === 'todos' || !c.onde || c.onde.includes(id)), checked = c => c.id in flat.seen;
const wallKeys = id => [...new Set(flat.m.comodos.filter(r => id === 'todos' || r.id === id).flatMap(r => r.paredes.flatMap(w => w.p.map(p => p[0]))))];

/* apertos: passagens e frentes estreitas (pela planta) e portas que batem (pelo 3D) */
const COMFORT = .6, FRONT = { geladeira: 'na frente', balcao: 'na frente', despensa: 'na frente', vassouras: 'na frente', lavanderia: 'na frente', sanitario: 'na frente', gabinete: 'na frente', armario: 'na frente', sofa: 'na frente', cama: 'no pé' }, MOVES = ['cadeira', 'escritorio', 'tapete', 'tapetinho', 'lixeira', 'cortina', 'persiana', 'ralo', 'bauleto', 'capacete'];
function tights(id) {
  const D = flat.m.cenas, { at } = planCalc(), num = v => typeof v === 'string' ? at(v) : v || 0, list = [], roomAt = (x, y) => (flat.m.pisos.find(([, ...p]) => { const [l, t, r, b] = p.map(at); return x >= l - .01 && x <= r + .01 && y >= t - .01 && y <= b + .01; }) || [])[0];
  const say = (key, room, title, text, value, piece) => { if (id === 'todos' || room === id) list.push({ key: 'ap:' + slug(key), title, text, value: value === null ? null : +value.toFixed(2), piece }); };
  for (const [k, A] of Object.entries(D.ambientes)) {
    const floors = A.piso.map(p => p.slice(0, 4).map(at)), within = (x, y) => floors.some(([a, b, c, d]) => x > a - .003 && x < c + .003 && y > b - .003 && y < d + .003), low = A.moveis.filter(i => !MOVES.includes(i.t) && num(i.y) < 1.2 && num(i.y) + num(i.h) > .3).map(i => ({ i, b: i.b.map(at) }));
    for (const i of A.moveis) {
      if (!FRONT[i.t] || !i.nome || num(i.y) > 1) continue; const [a, b, c, d] = i.b.map(at), turn = i.r || 0;
      // dir: para onde a frente olha. A cama também é olhada dos dois lados.
      for (const [dir, where] of [[turn, FRONT[i.t]], ...(i.t === 'cama' ? [[(turn + 90) % 360, 'ao lado'], [(turn + 270) % 360, 'ao lado']] : [])]) {
        const [ux, uy] = { 0: [0, 1], 90: [1, 0], 180: [0, -1], 270: [-1, 0] }[dir], s0 = ux ? b : a, s1 = ux ? d : c, edge = dir === 0 ? d : dir === 90 ? c : dir === 180 ? b : a; let gap = 9, who = 'parede', all = 0, open = 0;
        // De 5 em 5 cm ao longo do móvel: o que está mais perto na frente daquele ponto. Trechos encostados em outro móvel não contam.
        for (let t = s0 + .06; t < s1 - .05; t += .05) {
          let g = 9, w = 'parede'; for (let r = .01; r < 3; r += .01) if (!within(ux ? edge + ux * r : t, uy ? edge + uy * r : t)) { g = r - .01; break; }
          for (const { i: o, b: [A0, B0, C0, D0] } of low) { if (o === i || t < (ux ? B0 : A0) || t > (ux ? D0 : C0)) continue; const far = dir === 0 ? B0 - edge : dir === 90 ? A0 - edge : dir === 180 ? edge - D0 : edge - C0; if (far > -.02 && far < g) { g = Math.max(0, far); w = o.nome || 'móvel'; } }
          all++; if (g > .12) { open++; if (g < gap) { gap = g; who = w; } }
        }
        // Colado na parede ou em outro móvel não é passagem.
        if (open > all / 2 && gap < COMFORT - .004) say(`${k}-${i.nome}-${where}-${who}-${dir}`, roomAt((a + c) / 2, (b + d) / 2), `${i.nome} e ${who.toLowerCase()}`, `Passagem ${where}`, gap, pieceKey(k, i.nome));
      }
    }
    // Porta do cômodo: a folha varre um quarto de círculo.
    flat.m.portas.forEach(([, h, o, s], q) => {
      if (Object.values(D.ambientes).some(e => e.correr === q)) return; const [hx, hy, ox, oy, sx, sy] = [...h, ...o, ...s].map(at), R = Math.hypot(ox - hx, oy - hy), t0 = Math.atan2(sy - hy, sx - hx), dt = Math.atan2(Math.sin(Math.atan2(oy - hy, ox - hx) - t0), Math.cos(Math.atan2(oy - hy, ox - hx) - t0)), hit = low.find(({ b: [a, b, c, d] }) => { for (let w = .05; w <= 1; w += .05) for (let r = .1; r <= 1; r += .1) { const x = hx + Math.cos(t0 + dt * w) * R * r, y = hy + Math.sin(t0 + dt * w) * R * r; if (x > a + .01 && x < c - .01 && y > b + .01 && y < d - .01) return true; } return false; });
      if (hit) { const m = roomAt(hx + (ox - hx) / 2 + (sx - hx) / 2, hy + (oy - hy) / 2 + (sy - hy) / 2); say(`porta-${q}-${hit.i.nome || hit.i.t}`, m, `Porta do cômodo e ${(hit.i.nome || 'móvel').toLowerCase()}`, 'A porta bate ao abrir', null, hit.i.nome && pieceKey(k, hit.i.nome)); }
    });
  }
  const mine = new Set(pieces(id).map(p => p.chave)), once = new Set();
  for (const c of ds.clash[id] || []) { const chave = pieceKey(c.amb, c.nome), key = `${chave}-${c.em}`; if (!mine.has(chave) || once.has(key)) continue; once.add(key); list.push({ key: 'ap:' + slug(key), title: `${c.nome} e ${(c.em || 'parede').toLowerCase()}`, text: `${c.gaveta ? 'Gaveta' : 'Porta'} abre só até ${c.abre}%`, value: null, piece: chave }); }
  // O mesmo vão visto dos dois móveis é um aviso só.
  const pair = t => t.title.toLowerCase().split(' e ').sort().join() + t.value, gone = new Set(); for (let n = 0; n < list.length; n++) { const p = pair(list[n]); if (list[n].value !== null && !list[n].title.endsWith(' e parede') && gone.has(p)) list.splice(n--, 1); else gone.add(p); }
  // Aviso aceito volta se a medida mudar.
  for (const t of list) t.fine = t.key in flat.seen && (t.value === null || flat.seen[t.key] === t.value);
  return list.sort((a, b) => a.fine - b.fine || (a.value ?? 0) - (b.value ?? 0));
}

/* embaixo do 3D: móveis, falta conferir, apertos e versões */
function morePaint() {
  const box = $('#stMore'); if (!box || !ds.data) return; const id = ds.room, list = pieces(id), checks = checksOf(id), todo = checks.filter(c => !checked(c)), tight = tights(id), warn = tight.filter(t => !t.fine), D = flat.m.cenas;
  const tabs = { moveis: ['Móveis', list.length], conferir: ['Falta conferir', todo.length], apertos: ['Apertos', warn.length], versoes: ['Versões', ds.data.versions.length] };
  box.innerHTML = `<div class="filters"><div class="tabs" role="group" aria-label="Planejamento">${Object.entries(tabs).map(([k, [t, n]]) => `<button type="button" data-more="${k}" aria-pressed="${ds.tab === k}">${t}<span>${n}</span></button>`).join('')}</div></div>${{ moveis: () => piecesView(list), conferir: () => checksView(checks), apertos: () => tightView(tight), versoes: versionsView }[ds.tab]()}`;
  box.querySelectorAll('[data-more]').forEach(b => b.onclick = () => { ds.tab = b.dataset.more; morePaint(); $(`[data-more=${ds.tab}]`).focus(); });
  if (ds.api) ds.api.setPins(ds.tab === 'conferir' ? todo.map((c, n) => ({ ...c, n: n + 1 })).filter(c => c.p) : [], k => { const e = $(`[data-row="${k}"]`); if (e) { e.scrollIntoView({ block: 'center', behavior: 'smooth' }); const i = $('input', e); if (i) i.focus({ preventScroll: true }); } });
  const each = (s, fn) => box.querySelectorAll(s).forEach(b => b.onclick = () => fn(b)), show = chave => { const n = ds.api ? ds.api.items.findIndex(i => pieceKey(i.amb, i.nome) === chave) : -1; if (n < 0) return openPiece(chave); ds.api.pick(n); if (ds.on) $('.stage').scrollIntoView({ block: 'nearest', behavior: 'smooth' }); };
  each('[data-piece]', b => show(b.dataset.piece)); each('[data-file]', b => openPiece(b.dataset.file)); each('[data-goto]', b => { if (b.dataset.goto) show(b.dataset.goto); });
  each('[data-fine]', b => keepCheck(b.dataset.fine, b.dataset.on ? undefined : b.dataset.size ? +b.dataset.size : null));
  box.querySelectorAll('[data-tickc]').forEach(i => i.onchange = () => keepCheck(i.dataset.tickc, i.checked ? null : undefined));
  box.querySelectorAll('[data-conf]').forEach(i => { const go = () => { const raw = i.value.trim(), v = raw ? planRead(raw) : undefined; if (raw && !(v > 0 && v <= 15)) { toast('Digite a medida em metros, como 2,45.'); i.value = i.defaultValue; i.select(); return; } keepCheck(i.dataset.conf, v); }; i.onfocus = () => i.select(); i.onblur = () => { if (i.isConnected && i.value !== i.defaultValue && !i.dataset.off) go(); }; i.onkeydown = e => { if (e.key === 'Escape') { i.value = i.defaultValue; i.select(); } if (e.key === 'Enter') { e.preventDefault(); i.dataset.off = 1; go(); } }; });
  if ($('#wallGo')) $('#wallGo').onclick = () => { if (id !== 'todos') pl.room = id; pl.view = 'desenho'; go('planta'); };
  if ($('#verForm')) versionsBind();
  markPiece();
}
function piecesView(list) {
  const seen = new Set(), all = list.map(p => ({ ...p, ...pieceFile(p.chave), size: p.size })), sum = k => cents(all.filter(p => { const s = p.src ? k + p.src : ''; if (!s) return true; if (seen.has(s)) return false; seen.add(s); return true; }).reduce((t, p) => t + (p[k] || 0), 0)), total = sum('total'), paid = sum('paid'), blank = all.filter(p => p.total === null).length, got = all.filter(p => ['comprado', 'instalado'].includes(p.situacao)).length;
  if (!all.length) return '<p class="block none">Nenhum móvel neste cômodo ainda.</p>';
  const row = p => `<li><button type="button" data-piece="${p.chave}" aria-pressed="false"><span class="tx"><b>${esc(p.nome)}${p.n > 1 ? ` <i>× ${p.n}</i>` : ''}</b><small>${p.size}</small></span>${stateChip(p.situacao)}<span class="cost">${priceOf(p)}</span></button><button type="button" class="icon" data-file="${p.chave}" aria-label="Ficha: ${esc(p.nome)}">${icon('edit')}</button></li>`;
  const groups = ds.room === 'todos' ? flat.m.comodos.map(r => [flat.m.cenas.comodos[r.id].nome, all.filter(p => p.room === r.id)]).filter(g => g[1].length) : [['', all]];
  return `<div class="tri"><div class="stat"><p>${icon('financeiro')}Total</p><div class="num">${money(total)}</div><small>${blank ? `${plural(blank, 'móvel', 'móveis')} sem preço` : 'Todos com preço'}</small></div>
    <div class="stat ok"><p>${icon('check')}Já gasto</p><div class="num">${money(paid)}</div><small>${got} de ${plural(all.length, 'móvel comprado', 'móveis comprados')}</small></div>
    <div class="stat"><p>${icon('relogio')}Falta gastar</p><div class="num">${money(Math.max(0, cents(total - paid)))}</div><small>${plural(all.length - got, 'móvel', 'móveis')} para comprar</small></div></div>
    ${groups.map(([t, l]) => `<section class="block pcs">${t ? `<h2>${esc(t)}</h2>` : ''}<ul>${l.map(row).join('')}</ul></section>`).join('')}`;
}
function checksView(list) {
  const keys = wallKeys(ds.room), done = keys.filter(k => k in flat.real).length, { E } = planCalc(), todo = list.filter(c => !checked(c));
  const line = c => { const on = checked(c), n = on ? 0 : todo.indexOf(c) + 1;
    return `<li data-row="${c.id}" class="${on ? 'real' : ''}"><i class="no">${on ? icon('check') : n}</i>${c.medida ? `<label class="med"><span>${esc(c.nome)}</span><input data-conf="${c.id}" inputmode="decimal" autocomplete="off" maxlength="7" value="${meters(E[c.id])}"><i>m</i></label>` : `<div class="med"><span>${esc(c.nome)}</span>${tickBox(`data-tickc="${c.id}"`, on, 'Conferido: ' + c.nome)}</div>`}</li>`; };
  return `<section class="block chk"><ul><li class="${done === keys.length ? 'real' : ''}"><i class="no">${done === keys.length ? icon('check') : icon('planta')}</i><div class="med"><span>Medidas das paredes: ${done} de ${keys.length} conferidas</span><button type="button" class="btn line" id="wallGo">Abrir planta</button></div></li>${[...todo, ...list.filter(checked)].map(line).join('')}</ul><p class="hint">Mediu? Digite e aperte Enter: o desenho muda junto. Apague o número para voltar.</p></section>`;
}
function tightView(list) {
  if (!list.length) return `<p class="block none">${ds.clash[ds.room] || !ds.api ? 'Nenhum aperto neste cômodo.' : 'Conferindo portas e passagens...'}</p>`;
  return `<section class="block tgt"><ul>${list.map(t => `<li class="${t.fine ? 'fine' : ''}"><button type="button" data-goto="${t.piece || ''}"><b>${esc(t.title)}</b><small>${t.text}</small></button><span class="gap">${t.value === null ? '' : `<b>${meters(t.value)} m</b><small>ideal: ${meters(COMFORT)} m</small>`}</span><button type="button" class="btn line" data-fine="${t.key}" data-size="${t.value ?? ''}"${t.fine ? ' data-on="1"' : ''}>${t.fine ? 'Avisar de novo' : 'Tudo bem assim'}</button></li>`).join('')}</ul></section>`;
}
// v: número (medida), null (só conferido) ou undefined (desfaz). A tela muda na hora e volta se o banco recusar.
async function keepCheck(chave, v) {
  const was = flat.seen[chave], had = chave in flat.seen, drives = chave in (flat.m.supostos || {}), before = planCalc().E[chave], put = (on, x) => { if (on) flat.seen[chave] = x; else delete flat.seen[chave]; if (drives) { if (on && x) flat.conf[chave] = x; else delete flat.conf[chave]; } };
  if (v === undefined ? !had : had && was === v) return morePaint(); put(v !== undefined, v); const redo = () => { if (current === 'design' && ds.room) { if (drives && planCalc().E[chave] !== before) reroom(); else morePaint(); } }; redo();
  try { ok(await (v === undefined ? db.from('conferencias').delete().eq('chave', chave) : db.from('conferencias').upsert({ chave, valor: v }, { onConflict: 'chave' }).select('chave').single())); }
  catch (e) { if (!user) return; put(had, was); if (current === 'design' && ds.room) reroom(); fail(e); }
}

/* ficha */
let filing = null;
function openPiece(chave) {
  if (!chave) return; const p = pieces('todos').find(q => q.chave === chave); if (!p) return; const f = ds.data.files[chave] || {}, first = slug(p.nome).split('-')[0], home1 = flat.m.cenas.comodos[p.room] ? flat.m.cenas.comodos[p.room].nome : '', fit = x => slug(x.nome).startsWith(first) * 2 + !!(x.comodo && (home1.startsWith(x.comodo) || (p.room === 'coz' && x.comodo === 'Lavanderia'))), near = l => [...l].sort((a, b) => fit(b) - fit(a));
  filing = p; $('#pieceForm').reset(); $('#pErr').textContent = ''; $('#pieceT').textContent = p.nome; $('#pieceSize').textContent = `${p.n > 1 ? `${p.n} peças de ` : ''}${p.size}`;
  $('#pLink').innerHTML = `<option value="">Nenhum</option><optgroup label="Enxoval">${near(ds.data.shop).map(x => `<option value="x${x.id}">${esc(x.nome)}${x.comodo ? ` (${esc(x.comodo)})` : ''}</option>`).join('')}</optgroup><optgroup label="Reforma">${near(ds.data.works).map(x => `<option value="r${x.id}">${esc(x.nome)}</option>`).join('')}</optgroup>`;
  $('#pLink').value = f.enxoval_id ? 'x' + f.enxoval_id : f.reforma_id ? 'r' + f.reforma_id : ''; $('#pVal').value = f.valor ? inputMoney(+f.valor) : ''; $('#pShop').value = f.loja || ''; $('#pUrl').value = f.link || ''; $('#pObs').value = f.observacao || ''; $('#pValT').textContent = p.n > 1 ? `Preço das ${p.n} (R$)` : 'Preço (R$)';
  $(`#pieceForm [name=state][value=${pieceFile(chave).situacao}]`).checked = true; pieceLinked(); resetDel($('#pDel'), !!ds.data.files[chave], 'Limpar ficha'); $('#pieceDlg').showModal();
}
// Ligado a outra página: preço e loja aparecem prontos e são editados lá.
function pieceLinked() {
  const v = $('#pLink').value, x = v[0] === 'x' && ds.data.shop.find(i => i.id === v.slice(1)), w = v[0] === 'r' && ds.data.works.find(i => i.id === v.slice(1)); $('#pOwn').hidden = !!v; $('#pFrom').hidden = !v; if (!v) return;
  const best = x && bestPrice(x), n = x ? x.comprado ? x.valor_pago : best ? cents(best.valor * x.quantidade) : null : w.valor; $('#pFrom').innerHTML = `<div><span>${x ? x.comprado ? 'Comprado' : 'Falta comprar' : WORK[w.situacao][0]}</span><b>${n === null ? 'Sem preço' : money(+n)}</b></div><button type="button" class="btn line" id="pGo">${x ? 'Abrir Enxoval' : 'Abrir Reforma'}</button>`; $('#pGo').onclick = () => { $('#pieceDlg').close(); if (document.fullscreenElement) document.exitFullscreen(); go(x ? 'enxoval' : 'reforma'); };
  if (w) { const s = w.situacao === 'concluido' ? 'instalado' : w.situacao === 'contratado' ? 'comprado' : ''; if (s) $(`#pieceForm [name=state][value=${s}]`).checked = true; } else if (x.comprado && !['comprado', 'instalado'].includes($('#pieceForm [name=state]:checked').value)) $('#pieceForm [name=state][value=comprado]').checked = true;
}
$('#pLink').onchange = pieceLinked;
async function pieceDone(run, text) {
  const b = $('#pieceForm [type=submit]'); if (b.disabled) return; b.disabled = true; $('#pErr').textContent = '';
  try { await run(); await designLoad(); } catch (e) { if (e.gone) fail(e); else $('#pErr').textContent = e.message; return; } finally { b.disabled = false; }
  if (!user) return; $('#pieceDlg').close(); toast(text); if (current === 'design' && ds.room) { morePaint(); if (ds.on) tagFile(ds.on); }
}
$('#pieceForm').onsubmit = e => {
  e.preventDefault(); const bad = (t, i) => { $('#pErr').textContent = t; i.focus(); }, link = $('#pLink').value, raw = $('#pVal').value.trim(), valor = raw && !link ? readMoney(raw) : null, address = $('#pUrl').value.trim(), url = address && !link ? safeLink(/^[a-z]+:/i.test(address) ? address : 'https://' + address) : '', situacao = $('#pieceForm [name=state]:checked').value;
  if (raw && !link && !(valor > 0)) return bad('Digite o preço, como 1.250,00.', $('#pVal')); if (address && !link && !url) return bad('Confira o link do produto.', $('#pUrl'));
  const x = link[0] === 'x' && ds.data.shop.find(i => i.id === link.slice(1)), w = link[0] === 'r' && ds.data.works.find(i => i.id === link.slice(1)), got = ['comprado', 'instalado'].includes(situacao);
  if (w && got !== (w.situacao !== 'contratar')) return bad('A situação deste serviço muda na página Reforma.', $('#pLink'));
  pieceDone(async () => {
    ok(await db.from('movel_fichas').upsert({ chave: filing.chave, situacao, valor, loja: link ? '' : $('#pShop').value.trim(), link: url, observacao: $('#pObs').value.trim(), enxoval_id: x ? x.id : null, reforma_id: w ? w.id : null }, { onConflict: 'chave' }).select('chave').single());
    // Comprado aqui é comprado no Enxoval também, e vice-versa.
    if (x && got !== x.comprado) ok(await db.from('enxoval').update({ comprado: got, comprado_em: got ? today() : null }).eq('id', x.id).select('id').single());
  }, 'Ficha salva');
};
$('#pDel').onclick = e => askTwice(e.currentTarget, () => pieceDone(async () => ok(await db.from('movel_fichas').delete().eq('chave', filing.chave)), 'Ficha limpa'));

/* cores da madeira e dos armários */
const INKS = [['louro', 'Madeira', 'social'], ['chumbo', 'Armários', 'social'], ['tampo', 'Mesas', 'escritorio'], ['laca', 'Armários', 'escritorio']];
const stored = k => { try { return JSON.parse(localStorage.getItem(k)) || {}; } catch { return {}; } };
function inkPanel(api, id, WOODS, LACAS) {
  const D = flat.m.cenas, ambs = D.comodos[id].ambientes || [D.comodos[id].ambiente], mine = INKS.filter(i => ambs.includes(i[2])), all = stored('va_cores'), tabs = $('#stInks'), box = $('#stWood'); INKS.forEach(([k]) => api.setTint(k, all[k]));
  tabs.hidden = !mine.length; tabs.innerHTML = [['', 'Paredes'], ...mine.map(([k, t, a]) => [k, ambs.length > 1 && a === 'escritorio' ? t + ' do escritório' : t])].map(([k, t]) => `<button type="button" data-ink="${k}" aria-pressed="${!k}">${t}</button>`).join('');
  const dots = (kind, list) => `<div class="dots">${Object.entries(list).map(([k, [t, c]]) => `<button type="button" class="dot" data-tone="${kind}:${k}" title="${t}" aria-label="${t}"></button>`).join('')}</div>`, name = v => { const [m, k] = (v || '').split(':'), o = (m === 'm' ? WOODS : LACAS)[k]; return m === 'h' ? k.toUpperCase() : v && o ? o[0] : 'Cor original'; };
  const show = k => { tabs.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.ink === k)); $('#stWalls').hidden = !!k; box.hidden = !k; if (!k) return;
    box.innerHTML = `<h3>Madeira</h3>${dots('m', WOODS)}<h3>Liso</h3>${dots('l', LACAS)}<h3>Qualquer cor</h3><div class="mix"><div class="wheel"><canvas id="ikWheel" width="280" height="280" tabindex="0" aria-label="Roda de cores"></canvas><i id="ikDot"></i></div><div class="tune"><div class="hex"><i id="ikNow"></i><input id="ikHex" maxlength="7" spellcheck="false" autocomplete="off" aria-label="Código da cor"></div><label>Claridade<input id="ikLum" type="range" min="8" max="100"></label></div></div><div class="now"><b></b><button type="button" id="inkBack">Cor original</button></div>`;
    const mark = () => { box.querySelectorAll('.dot').forEach(b => { const [m, q] = b.dataset.tone.split(':'); b.style.background = (m === 'm' ? WOODS : LACAS)[q][1]; b.setAttribute('aria-pressed', all[k] === b.dataset.tone); }); $('.now b', box).textContent = name(all[k]); $('#inkBack').disabled = !all[k]; }, set = v => { if (v) all[k] = v; else delete all[k]; localStorage.setItem('va_cores', JSON.stringify(all)); api.setTint(k, all[k]); mark(); };
    // Roda de cor: qualquer tom liso. Escolher uma bolinha leva a roda para a cor dela.
    const wheel = $('#ikWheel'), lum = $('#ikLum'), code = $('#ikHex'), N = wheel.width, g = wheel.getContext('2d'), tone = () => { const [m, q] = (all[k] || '').split(':'); return m === 'h' ? q : m ? (m === 'm' ? WOODS : LACAS)[q][1] : { louro: '#ab8764', chumbo: '#7b7a7b', tampo: '#b89f80' }[k] || '#f7f6f3'; }; let c = hsv(tone()), drawn = -1, wait = 0;
    const turn = () => { if (drawn !== c[2]) { drawn = c[2]; drawWheel(g, N, drawn); } const a = c[0] * Math.PI / 180, r = Math.sqrt(c[1]) * 50, h = hex(c), dot = $('#ikDot'); dot.style.left = 50 + Math.cos(a) * r + '%'; dot.style.top = 50 + Math.sin(a) * r + '%'; dot.style.background = $('#ikNow').style.background = h; lum.value = Math.round(c[2] * 100); lum.style.setProperty('--a', hex([c[0], c[1], 1])); if (document.activeElement !== code) code.value = h.toUpperCase(); };
    const mix = () => { turn(); if (!wait) wait = requestAnimationFrame(() => { wait = 0; if (ds.api === api) set('h:' + hex(c)); }); }, pick = v => { set(v); c = hsv(tone()); turn(); }, grab = e => { const r = wheel.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * 2 - 1, y = (e.clientY - r.top) / r.height * 2 - 1; c = [(Math.atan2(y, x) * 180 / Math.PI + 360) % 360, Math.min(1, x * x + y * y), c[2]]; mix(); };
    wheel.onpointerdown = e => { wheel.setPointerCapture(e.pointerId); grab(e); }; wheel.onpointermove = e => { if (wheel.hasPointerCapture(e.pointerId)) grab(e); }; wheel.onkeydown = e => { const q = { ArrowLeft: [-3, 0], ArrowRight: [3, 0], ArrowUp: [0, .02], ArrowDown: [0, -.02] }[e.key]; if (q) { e.preventDefault(); c = [(c[0] + q[0] + 360) % 360, Math.max(0, Math.min(1, c[1] + q[1])), c[2]]; mix(); } };
    lum.oninput = () => { c = [c[0], c[1], lum.value / 100]; mix(); }; lum.onpointerup = () => lum.blur(); code.oninput = () => { const m = /^#?([0-9a-f]{6})$/i.exec(code.value.trim()); if (m) { c = hsv('#' + m[1]); mix(); } }; code.onblur = turn; code.onkeydown = e => { if (e.key === 'Enter') code.blur(); };
    box.querySelectorAll('.dot').forEach(b => b.onclick = () => pick(b.dataset.tone)); $('#inkBack').onclick = () => pick(''); mark(); turn(); };
  tabs.onclick = e => { const b = e.target.closest('button'); if (b) show(b.dataset.ink); };
}
/* régua */
// Ângulos prontos do cômodo; em Todos não há.
function anglePanel(api, press) {
  const b = $('#stAngle'), box = $('#stAngles'); if (!box) return; b.hidden = false;
  const chips = box.querySelectorAll('[data-foto]'), mark = q => chips.forEach(c => c.setAttribute('aria-pressed', c.dataset.foto === q)), shut = () => { box.hidden = true; b.setAttribute('aria-expanded', false); };
  b.onclick = () => { const open = box.hidden; if (open) { $('#stCoats').hidden = true; $('#stPaint').setAttribute('aria-expanded', false); if ($('#stRule').getAttribute('aria-pressed') === 'true') $('#stRule').click(); } box.hidden = !open; b.setAttribute('aria-expanded', open); };
  for (const id of ['#stPaint', '#stRule']) $(id).addEventListener('click', shut);
  chips.forEach(c => c.onclick = () => { ds.view = 'dentro'; ds.where = null; press('ver', 'dentro'); api.setShot(+c.dataset.foto); mark(c.dataset.foto); });
  document.querySelectorAll('[data-ver]').forEach(v => v.addEventListener('click', () => mark(null)));
}
function rulePanel(api) {
  const b = $('#stRule'), tag = $('#stTag'), n = v => meters(+v.toFixed(2)), off = () => { api.setRuler(null); b.setAttribute('aria-pressed', false); tag.hidden = true; }, on = () => { $('#stCoats').hidden = true; $('#stPaint').setAttribute('aria-expanded', false); b.setAttribute('aria-pressed', true); api.setRuler(s => { tag.hidden = false; tag.innerHTML = s.passo < 2 ? `<b>${s.passo ? 'Clique no segundo ponto' : 'Clique no primeiro ponto'}</b>` : `<b>${n(s.total)} m</b>${s.reta ? '' : `Na altura ${n(s.altura)} m, no chão ${n(s.chao)} m`}`; }); };
  b.onclick = () => b.getAttribute('aria-pressed') === 'true' ? off() : on(); $('.stage').onkeydown = e => { if (e.key === 'Escape' && b.getAttribute('aria-pressed') === 'true') off(); };
}

/* versões */
const colorsNow = () => ({ paredes: stored('va_paredes'), materiais: stored('va_cores'), cortinas: Object.fromEntries(Object.keys(localStorage).filter(k => k.startsWith('va_cortina_')).map(k => [k, stored(k)])) });
const verDate = d => new Date(d).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' });
const versionsView = () => `<section class="block vers"><form id="verForm"><input id="verName" maxlength="60" placeholder="Ex.: Ripado escuro" aria-label="Nome da versão" autocomplete="off"><button class="btn main" type="submit">Guardar como está agora</button></form>${ds.data.versions.length ? `<ul>${ds.data.versions.map(v => `<li><span><b>${esc(v.nome)}</b><small>${verDate(v.criado_em)}</small></span><button type="button" class="btn line" data-versus="${v.id}">Comparar</button><button type="button" class="btn line" data-dress="${v.id}">Usar estas cores</button><button type="button" class="btn line" data-drop="${v.id}">Excluir</button></li>`).join('')}</ul>` : ''}</section>`;
function versionsBind() {
  $('#verForm').onsubmit = async e => { e.preventDefault(); const nome = $('#verName').value.trim(), b = $('#verForm .btn'); if (!nome) return $('#verName').focus(); if (b.disabled) return; b.disabled = true;
    try { ok(await db.from('design_versoes').insert({ nome, modelo: { m: flat.m, real: flat.real, conf: flat.conf }, cores: colorsNow() }).select('id').single()); await designLoad(); toast('Versão guardada'); } catch (x) { if (user) fail(x); } if (user && current === 'design' && ds.room) morePaint(); };
  document.querySelectorAll('[data-versus]').forEach(b => b.onclick = () => { if (ds.api) ds.where = ds.api.where(); ds.versus = [b.dataset.versus, '']; designPaint(); scrollTo(0, 0); });
  document.querySelectorAll('[data-dress]').forEach(b => b.onclick = () => { const { cores: c } = ds.data.versions.find(v => v.id === b.dataset.dress); localStorage.setItem('va_paredes', JSON.stringify(c.paredes || {})); localStorage.setItem('va_cores', JSON.stringify(c.materiais || {})); Object.keys(localStorage).filter(k => k.startsWith('va_cortina_')).forEach(k => localStorage.removeItem(k)); Object.entries(c.cortinas || {}).filter(([k]) => k.startsWith('va_cortina_')).forEach(([k, v]) => localStorage.setItem(k, JSON.stringify(v))); reroom(); toast('Cores aplicadas'); });
  document.querySelectorAll('[data-drop]').forEach(b => b.onclick = () => askTwice(b, async () => { b.disabled = true; try { ok(await db.from('design_versoes').delete().eq('id', b.dataset.drop)); await designLoad(); toast('Versão excluída'); } catch (x) { if (user) fail(x); } if (user && current === 'design' && ds.room) morePaint(); }));
}
// Lado a lado: um desenhista só, então monta uma versão, tira a foto pronta e passa para a outra.
async function versusPaint() {
  const id = ds.room, D = flat.m.cenas, turn = ds.turn = {}, seg = (attr, list, on, label) => `<div class="tabs" role="group" aria-label="${label}">${list.map(([k, t]) => `<button type="button" data-${attr}="${k}" aria-pressed="${k === on}">${t}</button>`).join('')}</div>`, opts = on => `<option value="">Como está agora</option>${ds.data.versions.map(v => `<option value="${v.id}"${v.id === on ? ' selected' : ''}>${esc(v.nome)}</option>`).join('')}`;
  $('#page').innerHTML = `<div class="docs"><div class="hello"><h1>${esc(D.comodos[id].titulo || D.comodos[id].nome)}</h1><button class="btn line back" id="vsBack" type="button">${icon('arrow')} Voltar ao 3D</button></div>
    <div class="filters">${seg('ver', [['geral', 'Visão geral'], ['dentro', 'Por dentro'], ['cima', 'De cima']], ds.view, 'Câmera')}${seg('luz', [['dia', 'Dia'], ['noite', 'Noite']], ds.night ? 'noite' : 'dia', 'Luz')}</div>
    <div class="versus">${ds.versus.map((v, q) => `<figure><select data-side="${q}" aria-label="Versão ${q + 1}">${opts(v)}</select><div class="stage"><div class="pane"></div><p class="none">Preparando...</p></div></figure>`).join('')}</div></div>`;
  $('#vsBack').onclick = () => { ds.versus = null; designPaint(); };
  document.querySelectorAll('[data-side]').forEach(s => s.onchange = () => { ds.versus[+s.dataset.side] = s.value; designPaint(); });
  document.querySelectorAll('[data-ver]').forEach(b => b.onclick = () => { ds.view = b.dataset.ver; ds.where = null; designPaint(); }); document.querySelectorAll('[data-luz]').forEach(b => b.onclick = () => { ds.night = b.dataset.luz === 'noite'; designPaint(); });
  const live = () => user && ds.turn === turn;
  try {
    const { openRoom, loadArts } = await import('./3d/cena.js'); await loadArts(flat.m.cenas.artes);
    for (const [q, v] of ds.versus.entries()) {
      const row = v && ds.data.versions.find(x => x.id === v), src = v ? ok(await db.from('design_versoes').select('modelo').eq('id', v).single()).modelo : flat, c = row ? row.cores : colorsNow(); if (!live()) return;
      const fig = document.querySelectorAll('.versus figure')[q], pane = $('.pane', fig), api = ds.api = openRoom(pane, src.m, planCalc(src).at, id, () => {}, () => {}), R = src.m.cenas.comodos[id], ambs = R.ambientes || [R.ambiente];
      INKS.forEach(([k]) => api.setTint(k, (c.materiais || {})[k])); let n = 0; for (const a of ambs) for (const [w] of src.m.cenas.ambientes[a].paredes.entries()) { const p = c.paredes && c.paredes[a] && c.paredes[a][w]; if (p) api.setPaint(n, ...p); n++; }
      api.setDrape({ tecido: 'linho', cor: 'cru', fechada: false, ...(c.cortinas || {})['va_cortina_' + (R.ambiente || 'social')] }); api.setView(ds.view); api.setNight(ds.night); if (ds.where) api.place(ds.where);
      await api.opened; if (!live()) return; const url = await api.photo(); if (!live()) { if (url) URL.revokeObjectURL(url); return; }
      if (!url) throw Error('foto'); const img = new Image(); img.alt = row ? row.nome : 'Como está agora'; img.onload = () => URL.revokeObjectURL(url); img.src = url; await img.decode().catch(() => {}); if (!live()) return; api.close(); ds.api = null; pane.replaceChildren(img); $('.none', fig).remove();
    }
  } catch (e) { console.error(e); if (live()) document.querySelectorAll('.versus .none').forEach(p => { p.textContent = 'Não consegui preparar esta versão.'; }); }
}

// A placa de vídeo largou o desenho: monta de novo, no máximo uma vez a cada meio minuto.
let lostAt = -1e9; addEventListener('va-3d-perdido', () => { if (!user || current !== 'design' || !ds.room) return; if (performance.now() - lostAt < 3e4) return toast('O 3D parou. Aperte F5 para abrir de novo.'); lostAt = performance.now(); setTimeout(() => { if (user && current === 'design' && ds.room) reroom(); }, 700); });

/* ---------- planta ---------- */
// O desenho vem do banco como modelo: cada parede é uma conta com as medidas, e mudar uma medida redesenha tudo.
let flat = null;
const pl = { view: 'desenho', room: null, on: null };
const meters = v => v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 3 });
async function planLoad() {
  if (!flat) { const p = ok(await db.from('plantas').select('*').eq('id', 'casa').single()); flat = { img: p.imagem, m: p.modelo, real: {} }; tables(); }
  const [real, conf] = await Promise.all(['planta_medidas', 'conferencias'].map(t => db.from(t).select('chave,valor').then(ok)));
  flat.real = Object.fromEntries(real.map(r => [r.chave, +r.valor])); flat.seen = Object.fromEntries(conf.map(r => [r.chave, r.valor === null ? null : +r.valor]));
  flat.conf = Object.fromEntries(Object.entries(flat.seen).filter(([k, v]) => k in (flat.m.supostos || {}) && v));
}
async function planPage() {
  if (!flat) $('#page').innerHTML = '<div class="docs"><div class="hello"><h1>Planta</h1></div><p class="none">Abrindo a planta...</p></div>';
  try { await planLoad(); } catch (e) { if (user) fail(e); if (!flat) { if (user && current === 'planta') $('.none').textContent = 'Não consegui abrir a planta. Tente de novo em instantes.'; return; } }
  if (user && current === 'planta') planPaint();
}
// Mudança feita no outro aparelho: entra sem apagar o que está sendo digitado aqui.
async function planSync() {
  await planLoad();
  const i = document.activeElement;
  if (!user || current !== 'planta') return;
  if (i && i.matches('[data-med]')) planDraw(); else planPaint();
}
// "x1+.15-p2": soma nomes e números, sem executar nada.
const terms = s => s.split(/(?=[+-])/).map(t => [t[0] === '-' ? -1 : 1, t.replace(/^[+-]/, '')]);
function planCalc(src = flat) {
  const { m, real, conf = {} } = src, E = { ...m.medidas, ...m.supostos, ...conf, ...real }, off = [];
  const at = s => terms(s).reduce((t, [n, k]) => t + n * k.split('*').reduce((p, q) => p * (q in E ? E[q] : +q), 1), 0);
  // Vale a parede medida no local; com mais de uma medida, a média. Sem nenhuma, a da planta.
  for (const [id, name, faces] of m.vaos) {
    const list = faces.map(f => { const own = terms(f).map(t => t[1]).filter(k => k in m.medidas), n = own.filter(k => k in real).length; return { v: at(f), level: n === own.length ? 2 : n ? 1 : 0 }; });
    const top = Math.max(...list.map(f => f.level)), use = top ? list.filter(f => f.level === top) : [list[0]];
    E[id] = Math.max(.05, use.reduce((t, f) => t + f.v, 0) / use.length);
    const gap = Math.max(...use.map(f => f.v)) - Math.min(...use.map(f => f.v));
    if (top === 2 && gap > .0149) off.push(`${name}: as paredes opostas têm ${meters(+gap.toFixed(3))} m de diferença.`);
  }
  for (const [id, s] of m.pontos) E[id] = at(s);
  E.meio = (E.x2 + E.x3) / 2; // centro da sala
  return { at, E, off };
}
// Planta limpa com a iluminação: o desenho acompanha as medidas, mas não as mostra.
const LIGHTS = { perfil: 'Perfil de LED', cortina: 'LED do cortineiro', lateral: 'LED da prateleira do teto', ventilador: 'Ventilador de teto', pendente: 'Pendente da mesa', spot: 'Luminária de embutir', nicho: 'LED do nicho', teto: 'LED da prateleira do teto', bancada: 'LED dos armários da cozinha', cama: 'LED do painel da cama', arandela: 'Luminárias da cama', nichos: 'LED dos nichos do guarda-roupa' };
const SHAPES = { arandela: '<circle class="lamp" r="6"/><circle class="lamp thin" r="2"/>', tecla: '<rect class="sw" x="-6" y="-6" width="12" height="12" rx="2.500"/>', perfil: '<path class="led" d="M-13 0H13"/>', cortina: '<path class="led green" d="M-13 0H13"/>', ventilador: '<rect class="lamp" x="-11" y="-11" width="22" height="22" rx="2"/><path class="lamp thin" d="M0 0C-7 -2 -6 -8 0 -8C2 -5 1 -2 0 0C2 -7 8 -6 8 0C5 2 2 1 0 0C7 2 6 8 0 8C-2 5 -1 2 0 0C-2 7 -8 6 -8 0C-5 -2 -2 -1 0 0"/>', pendente: '<path class="lamp" d="M0 -12L12 9H-12z"/>', spot: '<rect class="lamp" x="-10" y="-10" width="20" height="20" rx="2"/><rect class="lamp thin" x="-6" y="-6" width="12" height="12"/>' };
// Medidas de uma peça, sempre na ordem largura, altura e profundidade. Espessura fina (tapete, quadro) sai em milímetros.
const lap = (w, h, d) => [['Largura', w], ['Altura', h], ['Profundidade', d]].map(([n, v]) => `${n}\u00a0${v < .0095 ? `${Math.max(1, Math.round(v * 1000))}\u00a0mm` : `${meters(+v.toFixed(2))}\u00a0m`}`).join(' · ');
// Todos os LEDs do projeto 3D, nas mesmas posições: p, os pontos da linha em metros; n, quantos iguais; pronto: já vem na peça.
function ledRuns({ at }) {
  const m = flat.m, L = m.leds, all = Object.values(m.cenas.ambientes).flatMap(a => a.moveis), v = q => typeof q === 'number' ? q : at(q), out = [], floor = roomFinder(at);
  const add = (nome, pts, cls = 'green', o = {}) => { const p = pts.map(([x, y]) => [v(x), v(y)]), len = p.slice(1).reduce((s, [x, y], i) => s + Math.hypot(x - p[i][0], y - p[i][1]), 0); out.push({ nome, p, cls, len, n: 1, room: floor((p[0][0] + p[1][0]) / 2, (p[0][1] + p[1][1]) / 2), ...o }); };
  L.perfil.forEach(p => add('Perfil', p, '')); for (const r of m.comodos) { const own = out.filter(o => o.room === r.id); if (own.length > 1) own.forEach((o, k) => { o.nome += ' ' + (k + 1); }); }
  const q = L.quina && L.quina.map(at), side = q && q[1] + .118;
  L.cortina.forEach(([[a], [b]]) => { let x = at(a); if (q && Math.abs(x - q[1]) < .13) x = q[1] + .108; add('Cortineiro', [[x, .118], [b, .118]]); });
  if (q) { add('Prateleira do teto', [[side, q[3]], [side, q[2] + .118]], 'green', { room: 'sala' }); add('Prateleira do teto', [[q[0], q[2] + .118], [q[1] - .022, q[2] + .118]], 'green', { room: 'coz' }); }
  for (const i of all.filter(i => i.sob)) { const [a, b, c, d] = i.b.map(at), flat2 = i.r === 180, x = i.r === 270 ? c - .035 : a + .035; add(i.luzes === 'cama0' ? 'Armários da cama' : i.nome, flat2 ? [[a + .01, d - .035], [c - .01, d - .035]] : [[x, b + .01], [x, d - .01]], 'green', { curto: i.luzes === 'cama0' ? 'Em cima da cama' : i.nome.replace('da lavanderia', 'da A.S.') }); }
  for (const i of all.filter(i => i.t === 'guardaroupa')) { const [a, b, , d] = i.b.map(at); add('Nichos do guarda-roupa', [[a + .03, b + .03], [a + .03, d - .03]], 'green', { n: i.vaos, curto: 'Nichos' }); }
  for (const i of all.filter(i => i.t === 'shaft')) { const [, b, c] = i.b.map(at), z = b + i.nicho[1] - .014; add('Nicho do box', [[c - i.nicho[0] + .006, z], [c - .006, z]], 'green', { n: i.prat.length, curto: 'Nicho' }); }
  for (const i of all.filter(i => i.led)) { const [a, b, c, d] = i.b.map(at); add('Espelho com luz', [[(a + c) / 2, b], [(a + c) / 2, d]], 'green', { pronto: 1, curto: 'Espelho' }); }
  return out;
}
// Pontos de luz: os que não são uma linha.
const ledSpots = ({ at }) => { const L = flat.m.leds, floor = roomFinder(at), all = Object.values(flat.m.cenas.ambientes).flatMap(a => a.moveis); return [...L.pendente.map(p => ['pendente', 'Pendente da mesa', p.map(at), 'sala']), ...L.spot.map(p => ['spot', 'Luminária de embutir', p.map(at)]), ...all.filter(i => i.t === 'arandela').map(i => { const [a, b, , d] = i.b.map(at); return ['arandela', 'Luminária da cama', [a + .075, (b + d) / 2]]; })].map(([k, nome, p, room]) => ({ k, nome, p, room: room || floor(...p) })); };
const roomFinder = at => { const list = flat.m.pisos.map(([id, ...p]) => [id, p.map(at)]); return (x, y) => (list.find(([, [l, t, r, b]]) => x >= l - .01 && x <= r + .01 && y >= t - .01 && y <= b + .01) || [])[0]; };
const switchesOf = calc => { const floor = roomFinder(calc.at); return (flat.m.cenas.interruptores || []).map(s => { const p = s.p.map(calc.at), q = (s.r || 0) * Math.PI / 180; return { ...s, p, room: (flat.m.comodos.find(r => s.nome.endsWith(' ' + r.nome)) || { id: floor(p[0] + Math.sin(q) * .05, p[1] + Math.cos(q) * .05) }).id, to: [Math.sin(q), Math.cos(q)] }; }); };
const switchText = s => s.teclas ? s.teclas.map(k => k[0]).join(' + ') : 'ventilador', count = (n, a, b) => `${n} ${n === 1 ? a : b}`;
function ledSvg(calc) {
  const f = v => +(v * 100).toFixed(1), runs = ledRuns(calc), num = v => meters(+v.toFixed(2)) + ' m', walls = Object.fromEntries(flat.m.pisos.map(([id, ...p]) => [id, p.map(q => f(calc.at(q)))]));
  const lines = runs.map(o => { const d = 'M' + o.p.map(([x, y]) => `${f(x)} ${f(y)}`).join('L'); return `<path class="glow ${o.cls}" d="${d}"/><path class="led ${o.cls}" d="${d}"/>`; }).join('');
  // A medida fica em cima da linha; quando não cabe, vai para o lado de dentro do cômodo.
  const tags = runs.flatMap(o => o.p.slice(1).map(([x, y], i) => {
    const [a, b] = o.p[i], len = Math.hypot(x - a, y - b), h = Math.abs(x - a) > Math.abs(y - b), text = (o.cls ? (o.curto || o.nome) + ' ' : '') + (o.n > 1 ? o.n + ' × ' : '') + num(len), w = text.length * 5.5 + 8, [l, top, r, base] = walls[o.room], X = f((a + x) / 2), Y = f((b + y) / 2), near = o.cls && (h ? Math.min(Y - top, base - Y) < 7 : Math.min(X - l, r - X) < 7), short = w > len * 100 - 8, lie = h || (short && len < 1), side = h ? (Y > (top + base) / 2 ? -1 : 1) : X > (l + r) / 2 ? -1 : 1, off = short || near ? 13 : 0;
    // Linha curta em pé: o texto fica deitado, ao lado dela.
    const tx = h ? Math.max(l + w / 2 + 1, Math.min(r - w / 2 - 1, X)) : X + side * (lie ? w / 2 + 9 : off), ty = h ? Y + side * off : Y;
    return `<g class="ltag ${o.cls}" transform="translate(${tx} ${ty})${lie ? '' : ' rotate(-90)'}"><rect x="${-w / 2}" y="-7" width="${w}" height="14" rx="4"/><text y="3.600">${esc(text)}</text></g>`;
  })).join('');
  const dots = ledSpots(calc).map(o => `<g transform="translate(${f(o.p[0])} ${f(o.p[1])})">${SHAPES[o.k]}</g>`).join('');
  const keys = switchesOf(calc).map(s => `<rect class="sw" x="${f(s.p[0] + s.to[0] * .07) - 4.4}" y="${f(s.p[1] + s.to[1] * .07) - 4.4}" width="8.800" height="8.800" rx="2"/>`).join('');
  // Ventilador: o círculo é o giro das hélices, no tamanho real.
  const fans = flat.m.ventos.map(v => { const [x, y, d] = v.fan.map(calc.at); return `<circle class="sweep" cx="${f(x)}" cy="${f(y)}" r="${f(d / 2)}"/><g transform="translate(${f(x)} ${f(y)})">${SHAPES.ventilador}<text class="name s" y="24">${num(d)}</text></g>`; }).join('');
  return fans + lines + tags + dots + keys;
}
// Embaixo da planta: o comprimento de cada LED e os interruptores, por cômodo.
function ledTable(calc) {
  const runs = ledRuns(calc), spots = ledSpots(calc), keys = switchesOf(calc), num = v => meters(+v.toFixed(2)) + ' m', row = (t, x) => `<div><dt>${esc(t)}</dt><dd>${x}</dd></div>`, sum = f => runs.filter(o => !o.pronto && f(o)).reduce((s, o) => s + o.len * o.n, 0);
  const rooms = flat.m.comodos.map(r => {
    const own = spots.filter(o => o.room === r.id), kinds = [...new Set(own.map(o => o.nome))], sw = keys.filter(s => s.room === r.id);
    return `<section><h3>${esc(r.nome)}</h3><dl>${runs.filter(o => o.room === r.id).map(o => row(o.nome, o.pronto ? 'já vem com LED' : (o.n > 1 ? o.n + ' × ' : '') + num(o.len))).join('')}${kinds.map(k => row(k, own.filter(o => o.nome === k).length)).join('')}${flat.m.ventos.filter(v => v.nome === r.nome).map(v => row('Ventilador de teto', num(calc.at(v.fan[2])))).join('')}</dl><h4>${count(sw.length, 'interruptor', 'interruptores')}</h4><ul>${sw.map(s => `<li>${esc(switchText(s)[0].toUpperCase() + switchText(s).slice(1))}</li>`).join('')}</ul></section>`;
  }).join('');
  return `<section class="block ledt">${rooms}<section><h3>Total</h3><dl>${row('Perfil de LED', num(sum(o => !o.cls)))}${row('LED escondido', num(sum(o => o.cls)))}${row('Pontos de luz', spots.length)}${row('Ventiladores', flat.m.ventos.length)}${row('Interruptores', keys.length)}</dl></section></section>`;
}
// o.plain: sem as cotas; o.names: outros lugares para os nomes; o.over: desenho por cima; o.pad: folga em volta; o.pick: nomes clicáveis (3D)
function planSvg({ at, E }, lights = '', o = {}) {
  const { m, real } = flat, c = s => +(at(String(s)) * 100).toFixed(2), box = (b, cls, r = 0) => { const [x, y, X, Y] = b.map(c); return `<rect class="${cls}" x="${Math.min(x, X)}" y="${Math.min(y, Y)}" width="${Math.abs(X - x)}" height="${Math.abs(Y - y)}" rx="${r}"/>`; };
  const [l, t, r, b] = m.limites.map(c), names = o.names || (lights ? m.leds.nomes : m.nomes), pad = o.pad || 4;
  const doors = m.portas.map(([gap, h, o, s], k) => { const [hx, hy, ox, oy, sx, sy] = [...h, ...o, ...s].map(c), R = Math.hypot(ox - hx, oy - hy), turn = (ox - hx) * (sy - hy) - (oy - hy) * (sx - hx) > 0 ? 1 : 0, u = 4.5 / R, ix = (ox - hx) * u, iy = (oy - hy) * u;
    // Porta de correr: aparece aberta, ao lado do vão, encostada na parede.
    if (Object.values(m.cenas.ambientes).some(a => a.correr === k)) return `${box(gap, 'gap')}<path class="leaf" d="M${sx + ix} ${sy + iy}L${2 * sx - hx + ix} ${2 * sy - hy + iy}"/>`;
    return `${box(gap, 'gap')}<path class="leaf" d="M${hx} ${hy}L${ox} ${oy}"/><path class="arc" d="M${ox} ${oy}A${R} ${R} 0 0 ${turn} ${sx} ${sy}"/>`; }).join('');
  const wins = m.janelas.map(([x, w]) => { const X = c(x), W = c(w); return `<rect class="win" x="${X}" y="-15" width="${W}" height="15"/><path class="leaf" d="M${X} -7.5H${X + W}M${X + W / 2} -15V0"/>`; }).join('');
  const fix = m.pecas.map(([k, ...p]) => k === 'r' ? box(p.slice(0, 4), 'fix', c(p[4])) : `<ellipse class="fix" cx="${c(p[0])}" cy="${c(p[1])}" rx="${c(p[2])}" ry="${c(p[3])}"/>`).join('');
  let lines = '', dims = '', hi = '';
  if (!lights && !o.plain) for (const room of m.comodos) for (const w of room.paredes) {
    let pos = 0; const x = c(w.x), y = c(w.y), h = w.d === 'h', D = (w.c || 0) * 100;
    for (const [k] of w.p) {
      const len = E[k] * 100, a = pos; pos += len;
      if (pl.on === k && pl.room === room.id) hi = h ? `<path class="hi" d="M${x + a} ${y}h${len}"/>` : `<path class="hi" d="M${x} ${y + a}v${len}"/>`;
      if (!w.c || (w.so && !w.so.includes(k))) continue;
      const mx = h ? x + a + len / 2 : x + D, my = h ? y + D : y + a + len / 2, small = len < 26;
      // Trecho curto demais para o número: ele vai para o lado da linha.
      const tx = small && !h ? mx - 9 : mx, ty = small && h ? my - 9 : my, text = meters(E[k]), tw = text.length * 6.6 + 4;
      lines += `<path class="dim" d="${h ? `M${x + a} ${my}h${len}M${x + a} ${my - 3}v6M${x + pos} ${my - 3}v6` : `M${mx} ${y + a}v${len}M${mx - 3} ${y + a}h6M${mx - 3} ${y + pos}h6`}"/>`;
      dims += `<g class="cota${k in real ? ' real' : ''}${pl.on === k && pl.room === room.id ? ' on' : ''}" data-cota="${k}" data-room="${room.id}" transform="translate(${tx} ${ty})${h ? '' : ' rotate(-90)'}"><rect x="${-tw / 2}" y="-7.5" width="${tw}" height="15" rx="4"/><text y="4">${text}</text></g>`;
    }
  }
  return `<svg class="plan" viewBox="${l - pad} ${t - pad} ${r - l + pad * 2} ${b - t + pad * 2}" role="img" aria-label="${o.title || (lights ? 'Planta com os LEDs e as luzes' : 'Desenho da planta com as medidas')}">
    ${m.pisos.map(([id, ...p]) => `<g data-floor="${id}">${box(p, 'floor' + (!lights && !o.plain && !o.pick && id === pl.room ? ' on' : ''))}</g>`).join('')}${lights || o.plain ? '' : m.faixas.map(f => box(f, 'band')).join('')}
    ${m.paredes.map(p => box(p, 'wall')).join('')}${m.caixas.map(p => box(p, 'shaft')).join('')}${wins}${lights ? m.portas.map(p => box(p[0], 'gap')).join('') : fix + doors}
    ${lights}${o.over || ''}${lines}${hi}${dims}${names.map(([n, x, y, s]) => { const room = o.pick && m.comodos.find(r => r.nome.includes(n)), w = n.length * 7.4 + 46; return room ? `<g class="go3" data-cena="${room.id}" role="button" tabindex="0" aria-label="Abrir ${esc(n)} em 3D" transform="translate(${c(x)} ${c(y)})"><rect x="${-w / 2}" y="-19" width="${w}" height="28" rx="9"/><path d="M${-w / 2 + 17} -12l6 3.400v6.800l-6 3.400-6-3.400v-6.800zM${-w / 2 + 11} -8.600l6 3.400 6-3.400M${-w / 2 + 17} -5.200v6.800"/><text class="name" x="10">${esc(n)}</text></g>` : `<text class="name${s ? ' s' : ''}" x="${c(x)}" y="${c(y)}">${esc(n)}</text>`; }).join('')}</svg>`;
}
// Contorno orgânico de um móvel, no tamanho pedido e com o centro em zero.
const outline = (p, w, d, n = 10) => {
  const out = [], at = i => p[(i + p.length) % p.length];
  for (let i = 0; i < p.length; i++) for (let k = 0; k < n; k++) { const t = k / n, [a, b, c, e] = [-1, 0, 1, 2].map(q => at(i + q)); out.push([0, 1].map(q => .5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - e[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + e[q]) * t * t * t))); }
  const lo = [0, 1].map(q => Math.min(...out.map(v => v[q]))), hi = [0, 1].map(q => Math.max(...out.map(v => v[q])));
  return out.map(v => [((v[0] - lo[0]) / (hi[0] - lo[0]) - .5) * w, ((v[1] - lo[1]) / (hi[1] - lo[1]) - .5) * d]);
};
// Planta com todos os móveis do 3D: medidas das paredes do lado de fora e, dentro, os espaços livres. Os grandes levam o nome; os outros, um número da lista.
function furnSvg(calc) {
  const { at, E } = calc, { real, m } = flat, D = m.cenas, c = s => +(at(String(s)) * 100).toFixed(2), num = v => meters(+v.toFixed(2));
  const [l, t, r, b] = m.limites.map(c);
  const SKIP = ['azulejo', 'painel', 'ralo', 'shaft', 'bauleto'], NAMES = { arandela: 'Luminária da cama', tapetinho: 'Tapete' }, floor = roomFinder(at), obs = [], put = (x, y, w, h, k) => obs.push([x - w / 2, y - h / 2, x + w / 2, y + h / 2, k]);
  const all = [...Object.values(D.ambientes).flatMap(a => a.moveis), ...D.soplanta || [], ...m.ventos.map(v => ({ t: 'ventilador', nome: 'Ventilador de teto', b: [`${v.fan[0]}-${at(v.fan[2]) / 2}`, `${v.fan[1]}-${at(v.fan[2]) / 2}`, `${v.fan[0]}+${at(v.fan[2]) / 2}`, `${v.fan[1]}+${at(v.fan[2]) / 2}`] }))].filter(i => !SKIP.includes(i.t) && (i.nome || NAMES[i.t])).map(i => {
    const [x, y, X, Y] = (i.planta || i.b).map(c), B = (i.planta || i.b).map(at), up = i.y === undefined || i.y === '' ? 0 : at(String(i.y)), w = X - x, h = Y - y;
    return { i, x, y, X, Y, w, h, mx: (x + X) / 2, my: (y + Y) / 2, nome: i.nome || NAMES[i.t], alto: up >= 1.1 || i.t === 'ventilador', big: i.p === 1 && Math.max(w, h) >= 60 && Math.min(w, h) >= 31 && i.t !== 'bancobau', size: i.t === 'ventilador' ? `${num(B[2] - B[0])} m` : `${num(Math.max(B[2] - B[0], B[3] - B[1]))} × ${num(Math.max(.01, Math.min(B[2] - B[0], B[3] - B[1])))} m`, room: i.junto || i.pede ? 'sala' : floor((B[0] + B[2]) / 2, (B[1] + B[3]) / 2) };
  });
  const rank = o => o.alto ? 3 : o.i.t === 'mesa4' ? 2 : o.big ? 0 : 1, shapes = [...all].sort((a, b) => rank(a) - rank(b)).map(({ i, x, y, X, Y, w, h, mx, my, alto }) => {
    const cls = alto ? 'over' : i.t === 'mesa4' ? 'item top' : 'item', R = (k, j, a, e, q = 3) => `<rect class="${cls}" x="${k}" y="${j}" width="${Math.max(.8, a)}" height="${Math.max(.8, e)}" rx="${Math.min(q, a / 2, e / 2)}"/>`, C = (k, j, r) => `<circle class="${cls}" cx="${k}" cy="${j}" r="${r}"/>`;
    if (i.t === 'ventilador') return C(mx, my, w / 2) + C(mx, my, 5);
    let s = i.t === 'chuveiro' ? C(mx, y + h * .43, 6.25) + R(mx - 1, y + h * .43 + 6, 2, h * .57 - 6, 0) : R(x, y, w, h, i.t === 'mesa4' ? 16 : 3);
    if (i.t === 'cama') s += R(X - 46, y + h * .08, 36, h * .37, 6) + R(X - 46, y + h * .55, 36, h * .37, 6);
    if (i.t === 'sofa') s += R(X - 20, y, 20, h) + R(x, y, w - 20, 15) + R(x, Y - 15, w - 20, 15);
    if (i.t === 'cadeira') s += [R(x, y, w, 7), R(x, y, 7, h), R(x, Y - 7, w, 7), R(X - 7, y, 7, h)][Math.round((i.r || 0) / 90) % 4]; // o encosto, nas costas da cadeira
    if (i.t === 'cooktop') s += [[.28, .3], [.72, .3], [.28, .7], [.72, .7]].map(([a, b]) => C(x + w * a, y + h * b, 5.5)).join('');
    if (i.t === 'lavanderia') s += R(x + 4, y + 31 - 21, w - 12, 42, 6) + C(mx, y + i.maquina * 100, 20) + C(mx, y + i.maquina * 100, 13); // tanque e máquina
    if (i.t === 'gabinete') s += R(mx - 22.5, y + 1.5, 45, 30, 5);
    if (i.t === 'guardaroupa' || i.t === 'sanitario') s += i.t === 'sanitario' ? R(x, Y - 19, w, 19) : '';
    return s; }).join('');
  // O que já ocupa lugar no desenho: distâncias livres, móveis pequenos e travesseiros. Cada texto procura o ponto mais vazio.
  const over = b => obs.reduce((s, [x, y, X, Y, k]) => s + Math.max(0, Math.min(b[2], X) - Math.max(b[0], x)) * Math.max(0, Math.min(b[3], Y) - Math.max(b[1], y)) * k, 0);
  const best = (spots, w, h) => { let top = null; for (const [x, y, cost, tail] of spots) { const v = over([x - w / 2, y - h / 2, x + w / 2, y + h / 2]) + cost; if (!top || v < top[0] - .01) top = [v, x, y, tail]; } put(top[1], top[2], w, h, 14); return top; };
  const grid = (x, y, X, Y, w, h, n = 12) => { const out = [], a = Math.max(0, X - x - w), b = Math.max(0, Y - y - h), mx = (x + X) / 2, my = (y + Y) / 2; for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) { const px = mx + (i / n - .5) * a, py = my + (j / n - .5) * b; out.push([px, py, Math.hypot(px - mx, py - my) * .25]); } return out; };
  for (const v of D.vaos) { const [x, y, X, Y, along = 0] = v.map(at).map(q => q * 100), flatw = Math.abs(X - x) > Math.abs(Y - y); put((x + X) / 2 + (flatw ? along : 0), (y + Y) / 2, flatw ? 32 : 16, flatw ? 16 : 32, 12); put((x + X) / 2, (y + Y) / 2, Math.max(2, Math.abs(X - x)), Math.max(2, Math.abs(Y - y)), 3); }
  for (const o of all) if (!o.big) put(o.mx, o.my, o.w, o.h, o.i.t === 'ventilador' ? .05 : o.alto ? .35 : 1); else if (o.i.t === 'cama') put(o.X - 28, o.my, 38, o.h, 3);
  for (const b of m.caixas) { const [x, y, X, Y] = b.map(c); put((x + X) / 2, (y + Y) / 2, X - x, Y - y, 6); }
  for (const o of all) { if (o.i.t === 'lavanderia') { put(o.mx, o.y + 31, o.w - 8, 42, 1); put(o.mx, o.y + o.i.maquina * 100, 40, 40, 1); } if (o.i.t === 'gabinete') put(o.mx, o.y + 16, 45, 30, 1); }
  for (const o of all) if (o.big && o.i.t !== 'mesa4') put(o.mx, o.my, o.w, o.h, .001);
  const texts = all.filter(o => o.big).map(o => { const turn = o.h > o.w * 1.15, name = o.i.curto || o.nome, long = Math.max(o.w, o.h), words = name.length * 5.2 > long - 4 ? name.split(' ') : [name], lines = [...words, o.size.replace(' m', '')], tw = Math.max(...lines.map(t => t.length)) * 5.6 + 5, th = lines.length * 12, W = turn ? th : tw, H = turn ? tw : th, was = obs.length, [cost, x, y] = best(grid(o.x, o.y, o.X, o.Y, W, H), W, H);
    if (cost > W * H * .42) { obs.length = was; o.big = false; return ''; } // sem lugar para o nome: vira um número da lista
    
    return `<text class="name s" transform="translate(${x.toFixed(1)} ${y.toFixed(1)})${turn ? ' rotate(-90)' : ''}">${lines.map((n, k) => `<tspan x="0" y="${((k - (lines.length - 1) / 2) * 12 + 3.5).toFixed(1)}">${esc(n)}</tspan>`).join('')}</text>`; }).join('');
  // Nome do cômodo: no lugar mais livre dele.
  const homes = D.nomes.map(([n, px, py, s, fixo]) => { if (s || fixo) return [n, px, py, s]; const X0 = c(px), Y0 = c(py), id = floor(at(px), at(py)), [l, t, r, b] = m.pisos.find(p => p[0] === id).slice(1).map(c), w = n.length * 8 + 6, spots = []; for (let x = l + w / 2 + 2; x <= r - w / 2 - 2; x += 6) for (let y = t + 10; y <= b - 8; y += 6) { const far = Math.hypot(x - X0, y - Y0); if (far < 90) spots.push([x, y, far * .5 + all.filter(o => o.big).reduce((q, o) => q + Math.max(0, Math.min(x + w / 2, o.X) - Math.max(x - w / 2, o.x)) * Math.max(0, Math.min(y + 8, o.Y) - Math.max(y - 8, o.y)), 0)]); } const [, x, y] = best(spots, w, 16); return [n, String(+(x / 100).toFixed(3)), String(+((y + 5) / 100).toFixed(3))]; });
  // Números: por cômodo, na ordem da lista. Peças iguais levam o mesmo.
  const list = m.comodos.map(r => ({ nome: r.nome, id: r.id, l: [] })); let next = 0;
  for (const g of list) for (const o of all.filter(o => !o.big && o.room === g.id)) { let e = g.l.find(q => q.nome === o.nome && q.size === o.size); if (!e) g.l.push(e = { n: ++next, nome: o.nome, size: o.size, alto: o.alto, k: 0 }); e.k++; o.n = e.n; }
  const pins = all.filter(o => o.n).sort((a, b) => a.w * a.h - b.w * b.h).map(o => { const [l, t, r, b] = m.pisos.find(p => p[0] === o.room).slice(1).map(c), R = 6.2, spots = grid(o.x, o.y, o.X, o.Y, 2 * R, 2 * R, 6).map(([x, y, k]) => [x, y, k * .6]); for (let d = R + 3; d < 46; d += 4) for (let q = 0; q < 24; q++) { const a = q * Math.PI / 12, ex = Math.max(o.x, Math.min(o.X, o.mx + Math.cos(a) * 999)), ey = Math.max(o.y, Math.min(o.Y, o.my + Math.sin(a) * 999)); spots.push([ex + Math.cos(a) * d, ey + Math.sin(a) * d, 22 + d * 1.6, [ex, ey]]); }
    const ok = spots.map(([x, y, k, tail]) => [Math.max(l + R, Math.min(r - R, x)), Math.max(t + R, Math.min(b - R, y)), k, tail]), [, x, y, tail] = best(ok, 2 * R + 1, 2 * R + 1);
    return `${tail ? `<path class="lead" d="M${tail.map(v => v.toFixed(1)).join(' ')}L${x.toFixed(1)} ${y.toFixed(1)}"/>` : ''}<g class="pin${o.alto ? ' up' : ''}" transform="translate(${x.toFixed(1)} ${y.toFixed(1)})"><circle r="${R}"/><text y="2.800">${o.n}</text></g>`; }).join('');
  // Linha de medida entre dois pontos, com o número no meio.
  const rule = (x, y, X, Y, text, cls, side = 0, along = 0) => { const h = Math.abs(X - x) > Math.abs(Y - y), mx = (x + X) / 2, my = (y + Y) / 2, w = text.length * 6.4 + 5; return `<path class="dim ${cls}" d="M${x} ${y}L${X} ${Y}${h ? `M${x} ${y - 4}v8M${X} ${y - 4}v8` : `M${x - 4} ${y}h8M${x - 4} ${Y}h8`}"/><g class="cota ${cls}" transform="translate(${h ? mx + along : mx + side} ${h ? my + side : my})${h ? '' : ' rotate(-90)'}"><rect x="${-w / 2}" y="-7.500" width="${w}" height="15" rx="4"/><text y="4">${text}</text></g>`; };
  const free = D.vaos.map(v => { const [x, y, X, Y, along = 0] = v.map(at); return rule(x * 100, y * 100, X * 100, Y * 100, num(Math.hypot(X - x, Y - y)), 'free', 0, along * 100); }).join('');
  const out = D.fora.map(([side, from, keys]) => {
    let pos = c(from), s = ''; const first = pos, flatw = side === 't' || side === 'b', off = { t: t - 16, b: b + 16, l: l - 16, r: r + 16 }[side], away = side === 't' || side === 'l' ? -1 : 1;
    for (const k of keys) { const next = pos + E[k] * 100, tag = k in real ? 'real' : '', small = next - pos < 30 ? away * 12 : 0; s += flatw ? rule(pos, off, next, off, meters(E[k]), tag, small) : rule(off, pos, off, next, meters(E[k]), tag, small); pos = next; }
    if (keys.length > 1) { const all = off + away * 26, text = num((pos - first) / 100); s += flatw ? rule(first, all, pos, all, text, '') : rule(all, first, all, pos, text, ''); }
    return s;
  }).join('');
  const inner = D.dentro.map(([d, x, y, keys]) => { let pos = d === 'v' ? c(y) : c(x); return keys.map((k, i) => { const len = E[k] * 100, mid = pos + len / 2, door = ['p1', 'p2', 'pb'].includes(k); pos += len; return len < 26 ? '' : `<text class="inw${door ? ' door' : ''}" transform="translate(${d === 'v' ? c(x) : mid} ${d === 'v' ? mid : c(y)})${d === 'v' ? ' rotate(-90)' : ''}" y="3.800">${meters(E[k])}</text>`; }).join(''); }).join('');
  return planSvg(calc, '', { plain: true, names: homes, over: shapes + texts + inner + free + out + pins, pad: 62, title: 'Planta com todos os móveis e os espaços livres' })
    + `<div class="allp">${list.map(g => `<section><h3>${esc(g.nome)}</h3><ol>${g.l.map(e => `<li><i class="${e.alto ? 'up' : ''}">${e.n}</i><span>${esc(e.nome)}${e.k > 1 ? ` × ${e.k}` : ''}</span><b>${e.size}</b></li>`).join('')}</ol></section>`).join('')}</div>`;
}
const planRoom = () => flat.m.comodos.find(c => c.id === pl.room) || flat.m.comodos[0];
function planPaint() {
  pl.room = planRoom().id;
  const draw = pl.view === 'desenho';
  $('#page').innerHTML = `<div class="docs"><div class="hello"><h1>Planta</h1></div>
    <div class="filters"><div class="tabs" role="group" aria-label="Ver a planta">${[['desenho', 'Desenho com medidas'], ['moveis', 'Desenho com móveis'], ['leds', 'Desenho com LEDs'], ['original', 'Planta original']].map(([k, t]) => `<button type="button" data-view="${k}" aria-pressed="${pl.view === k}">${t}</button>`).join('')}</div>${draw ? '<p class="count" id="plCount"></p>' : ''}</div>
    ${draw ? `<div class="planta"><section class="block"><div id="plDraw"></div><p class="hint key"><span class="real">Medido no local</span><span>Valor da planta</span></p></section>
      <section class="block" id="plSide"></section></div>` : pl.view === 'moveis' ? `<section class="block furn"><p class="hint key"><span class="free">Espaço livre</span><span class="real">Medido no local</span><span>Valor da planta</span><span class="high">No alto</span></p>${furnSvg(planCalc())}</section>` : pl.view === 'leds' ? `<section class="block lights"><ul>${[['perfil', 'Perfil de LED'], ['cortina', 'LED escondido'], ['pendente', 'Pendente da mesa'], ['spot', 'Luminária de embutir'], ['arandela', 'Luminária da cama'], ['ventilador', 'Ventilador de teto'], ['tecla', 'Interruptor']].map(([k, n]) => `<li><svg viewBox="-15 -15 30 30" class="plan" aria-hidden="true">${SHAPES[k]}</svg>${n}</li>`).join('')}</ul>${planSvg(planCalc(), ledSvg(planCalc()))}</section>${ledTable(planCalc())}` : `<section class="block paper"><img src="${esc(flat.img)}" alt="Planta original do apartamento, com as medidas aproximadas da construtora"></section>`}</div>`;
  document.querySelectorAll('[data-view]').forEach(b => b.onclick = () => { pl.view = b.dataset.view; pl.on = null; planPaint(); $(`[data-view=${pl.view}]`).focus(); });
  if (!draw) return;
  planSide(); planDraw();
  $('#plDraw').onclick = e => {
    const d = e.target.closest('[data-cota]'), f = e.target.closest('[data-floor]');
    if (d) { pl.room = d.dataset.room; pl.on = d.dataset.cota; planSide(); planDraw(); const i = $(`[data-med=${d.dataset.cota}]`); i.focus(); i.select(); }
    else if (f) { pl.room = f.dataset.floor; pl.on = null; planSide(); planDraw(); }
  };
}
function planDraw() {
  if (!$('#plDraw')) return;
  const calc = planCalc(), all = Object.keys(flat.m.medidas), n = all.filter(k => k in flat.real).length;
  $('#plDraw').innerHTML = planSvg(calc);
  $('#plCount').textContent = `${n} de ${all.length} medidas conferidas`;
  $('#plOff').innerHTML = calc.off.map(t => `<p>${esc(t)}</p>`).join('');
  planRoom().paredes.forEach((w, i) => { $(`[data-sum="${i}"]`).textContent = w.p.length > 1 ? `Total ${meters(+w.p.reduce((t, [k]) => t + calc.E[k], 0).toFixed(3))} m` : ''; });
  document.querySelectorAll('[data-med]').forEach(i => {
    const k = i.dataset.med, was = flat.m.medidas[k], real = k in flat.real;
    i.closest('label').classList.toggle('real', real);
    $('small', i.closest('label')).textContent = real && Math.abs(flat.real[k] - was) > .0004 ? `Na planta: ${meters(was)}` : '';
    if (i !== document.activeElement || !i.defaultValue) i.value = i.defaultValue = meters(calc.E[k]);
  });
}
function planSide() {
  $('#plSide').innerHTML = `<div class="rooms" role="group" aria-label="Cômodo">${flat.m.comodos.map(c => `<button type="button" data-pick-room="${c.id}" aria-pressed="${c.id === pl.room}">${esc(c.nome)}</button>`).join('')}</div>
    <div id="plOff" role="status"></div>
    ${planRoom().paredes.map((w, i) => `<div class="wall-f" role="group" aria-label="${esc(w.n)}"><h3>${esc(w.n)}<span data-sum="${i}"></span></h3>${w.p.map(([k, t]) => `<label class="med"><span>${esc(t)}<small></small></span><input data-med="${k}" inputmode="decimal" autocomplete="off" maxlength="7"><i>m</i></label>`).join('')}</div>`).join('')}
    <p class="hint">Enter guarda e passa para a próxima. Apague o número para voltar ao valor da planta.</p>`;
  document.querySelectorAll('[data-pick-room]').forEach(b => b.onclick = () => { pl.room = b.dataset.pickRoom; pl.on = null; planSide(); planDraw(); $(`[data-pick-room=${pl.room}]`).focus(); });
  document.querySelectorAll('[data-med]').forEach(i => {
    i.onfocus = () => { pl.on = i.dataset.med; planDraw(); i.select(); };
    i.onblur = () => { if (i.isConnected && i.value !== i.defaultValue) planKeep(i); };
    i.onkeydown = e => {
      if (e.key === 'Escape') { i.value = i.defaultValue; i.select(); }
      if (e.key !== 'Enter') return;
      e.preventDefault();
      // Enter sem mudar nada confirma que o valor da planta está certo.
      if (!planKeep(i)) return;
      const list = [...document.querySelectorAll('[data-med]')], next = list[list.indexOf(i) + 1];
      if (next) next.focus(); else i.select();
    };
  });
}
// Aceita 1,21 e 1.21 em metros, ou 121 em centímetros.
function planRead(raw) {
  const s = raw.trim().replace(/\s*m$/i, '').replace(',', '.');
  if (!/^\d+(\.\d+)?$|^\.\d+$/.test(s)) return NaN;
  const n = +s; return +(!s.includes('.') && n > 9 ? n / 100 : n).toFixed(3);
}
function planKeep(i) {
  const k = i.dataset.med, was = flat.real[k], raw = i.value.trim(), v = raw ? planRead(raw) : null;
  if (raw && !(v > 0 && v <= 15)) { toast('Digite a medida em metros, como 1,21.'); i.value = i.defaultValue; i.select(); return false; }
  if (v === null) delete flat.real[k]; else flat.real[k] = v;
  i.value = i.defaultValue = meters(v === null ? flat.m.medidas[k] : v);
  planDraw();
  if (v !== was) (async () => {
    try { ok(await (v === null ? db.from('planta_medidas').delete().eq('chave', k) : db.from('planta_medidas').upsert({ chave: k, valor: v }, { onConflict: 'chave' }).select('chave').single())); }
    catch (e) {
      if (!user) return;
      if (flat.real[k] === (v === null ? undefined : v)) { if (was === undefined) delete flat.real[k]; else flat.real[k] = was; }
      if (current === 'planta') planDraw();
      fail(e);
    }
  })();
  return true;
}

/* ---------- finanças ---------- */
// O que já foi pago ou recebido, sem a parte da mãe e sem o que já está na fatura do cartão.
const settled = tipo => [...data.moves.filter(m => m.tipo === tipo), ...data.bills.filter(b => b.tipo === tipo && b.pago_em && !b.pulada)].filter(x => !x.no_cartao);
const sum = list => list.reduce((t, x) => t + cents(x.valor - parts(x).mae), 0);
const balance = () => cents(data.set.saldo_inicial + sum(settled('entrada')) - sum(settled('gasto')));
const monthKey = (d = new Date()) => iso(d).slice(0, 7);
const addMonths = (key, n) => { const [y, m] = key.split('-').map(Number); return monthKey(new Date(y, m - 1 + n, 1)); };
const monthDays = key => { const [y, m] = key.split('-').map(Number); return new Date(y, m, 0).getDate(); };
const monthTitle = key => `${key.slice(5)}/${key.slice(0, 4)}`;
const monthsBetween = (a, b) => { const l = []; for (let k = a; k <= b; k = addMonths(k, 1)) l.push(k); return l; };
const cents = n => Math.round(n * 100) / 100;
const CARD = 'Cartão de Crédito';
// month: mês do Financeiro (picked: a pessoa escolheu). from e to: período do Dashboard; vazios, o período completo.
const fin = { month: monthKey(), picked: false, from: null, to: null, who: '', ask: null, cat: '' };
const firstMonth = () => [monthKey(), ...data.bills.map(b => b.mes.slice(0, 7)), ...data.moves.map(m => m.dia.slice(0, 7))].sort()[0];
const lastMonth = () => addMonths(monthKey(), 12);
const fullTo = () => addMonths(monthKey(), 1);     // o mês que vem sempre existe; os seguintes são criados só quando alguém abre
const period = () => monthsBetween(fin.from || firstMonth(), fin.to || fullTo());
// O Financeiro abre no primeiro mês em que a pessoa ainda tem o que pagar. Tudo pago: abre no mês seguinte ao último.
function toPending() {
  const who = NAMES[fin.who] ? fin.who : user, keys = [...new Set(data.bills.map(b => b.mes.slice(0, 7)))].sort();
  fin.month = keys.find(k => cash(k, who).open > 0) || [addMonths(keys.at(-1) || monthKey(), 1), lastMonth()].sort()[0];
  if (!keys.includes(fin.month)) refresh();
}

// Quanto cabe a cada um. Quem paga a conta fica com o que sobra do arredondamento.
function parts(x) {
  const v = x.valor, d = x.tipo === 'gasto' ? x.divisao : 'nao', each = d === 'meio' ? cents(v / 2) : d === 'tres' ? cents(v / 3) : 0;
  const mae = d === 'tres' ? each : d === 'fixo' ? Math.min(x.mae, v) : 0;
  return { mae, [x.quem === 'victor' ? 'amanda' : 'victor']: each, [x.quem]: cents(v - each - mae) };
}
// Peso no mês de cada um. O que já está na fatura do cartão é descontado de quem paga a fatura, para não somar duas vezes.
const share = (x, who) => { const p = parts(x); return cents((who === 'casal' ? p.victor + p.amanda : p[who]) - (x.no_cartao && (who === 'casal' || who === x.quem) ? x.valor : 0)); };
const splitName = x => x.tipo !== 'gasto' ? '' : { nao: '', meio: 'Meio a meio', tres: 'Em três, com a mãe', fixo: `Mãe paga ${money(x.mae)}` }[x.divisao];
const planned = key => data.bills.filter(b => !b.pulada && b.mes.startsWith(key));
function budget(key, who) {
  const bills = planned(key), moves = data.moves.filter(m => m.dia.startsWith(key)), s = data.set;
  const add = (list, tipo) => cents(list.filter(x => x.tipo === tipo).reduce((t, x) => t + share(x, who), 0));
  const income = cents(add(bills, 'entrada') + add(moves, 'entrada')), fixed = add(bills, 'gasto'), daily = add(moves, 'gasto');
  const keep = who === 'casal' ? s.guardar_victor + s.guardar_amanda : s['guardar_' + who];
  return { income, fixed, daily, out: cents(fixed + daily), keep, free: cents(income - fixed - daily - keep) };
}
// O que falta passar no mês. Entre os dois: positivo, a Amanda deve ao Victor; negativo, ele deve a ela.
function settle(key) {
  const items = [...planned(key), ...data.moves.filter(m => m.dia.startsWith(key))].filter(x => x.tipo === 'gasto' && x.divisao !== 'nao').map(x => ({ ...x, p: parts(x) }));
  const make = (de, list) => { const net = cents(list.reduce((t, x) => t + x.part, 0)), done = data.deals.find(d => d.de === de && d.mes.startsWith(key)); return { de, list, net, done, left: cents(net - (done ? done.valor : 0)) }; };
  // Entre os dois, cada item é marcado quando a parte é passada. Da mãe, vale o total do mês.
  const list = items.map(x => ({ ...x, part: x.quem === 'victor' ? x.p.amanda : -x.p.victor })).filter(x => x.part), total = l => cents(l.reduce((t, x) => t + x.part, 0));
  const open = list.filter(x => !x.repassado_em), paid = list.filter(x => x.repassado_em), net = total(list);
  const couple = { de: 'casal', list, net, open, left: total(open), done: paid.length ? { valor: net, pago_em: paid.map(x => x.repassado_em).sort().pop() } : null };
  return [couple, make('mae', items.map(x => ({ ...x, part: x.p.mae })).filter(x => x.part))];
}
// Marca (ou desmarca) a parte passada de vários itens de uma vez.
async function passAll(items, day) {
  for (const [table, ids] of [['contas', items.filter(x => x.vencimento)], ['lancamentos', items.filter(x => x.dia && !x.vencimento)]].map(([t, l]) => [t, l.map(x => x.id)])) {
    if (!ids.length) continue;
    const r = await db.from(table).update({ repassado_em: day }).in('id', ids).select('id'); if (r.error) return r;
  }
  return { data: true, error: null };
}
const plan = b => data.plans.find(p => p.id === b.fixa_id);
function installment(b) {
  const p = plan(b); if (!p || !p.parcelas || !p.fim) return '';
  const [y1, m1] = p.fim.split('-').map(Number), [y2, m2] = b.mes.split('-').map(Number);
  return `${p.parcelas - ((y1 - y2) * 12 + m1 - m2)} de ${p.parcelas}`;
}

const shortDay = d => `${d.slice(8)}/${d.slice(5, 7)}`;
// Quem recebe duas vezes no mês: o último salário paga só a fatura do cartão e o primeiro paga todas as outras contas.
// Gasto avulso entra no salário que já tinha caído no dia. O que sobra ou falta passa adiante.
function paydays(key, who) {
  const mine = planned(key).filter(x => x.quem === who && !x.no_cartao), pay = mine.filter(x => x.tipo === 'entrada').sort((x, y) => x.vencimento < y.vencimento ? -1 : 1);
  if (pay.length < 2) return [];
  const [couple, mom] = settle(key), deal = cents((who === 'victor' ? 1 : -1) * couple.net + mom.list.filter(x => x.quem === who).reduce((t, x) => t + x.part, 0));
  const flow = [...mine.filter(x => x.tipo === 'gasto').map(x => ({ ...x, on: x.vencimento, slot: x.categoria === CARD ? pay.length - 1 : 0 })), ...data.moves.filter(m => m.dia.startsWith(key) && m.quem === who && !m.no_cartao).map(m => ({ ...m, on: m.dia }))];
  let left = 0;
  return pay.map((p, i) => {
    const next = pay[i + 1], list = flow.filter(x => x.slot === undefined ? (!i || x.on >= p.vencimento) && (!next || x.on < next.vencimento) : x.slot === i).sort((x, y) => x.on < y.on ? -1 : 1), carry = left;
    left = cents(carry + p.valor + (i ? 0 : deal) - list.reduce((t, x) => t + (x.tipo === 'gasto' ? x.valor : -x.valor), 0));
    return { p, next, list, carry, deal: i ? 0 : deal, left };
  });
}

// Financeiro: o que pagar e marcar no mês. Dashboard: o panorama do período.
const MONEY_PAGES = ['financeiro', 'dashboard'];
function financePage() {
  // O Financeiro é sempre de uma pessoa; o casal só existe no Dashboard.
  if (!fin.who || (current === 'financeiro' && fin.who === 'casal')) fin.who = user;
  const { month: key, who } = fin, keys = period(), whole = !fin.from && !fin.to, bills = current === 'financeiro';
  $('#page').innerHTML = `<div class="docs fx"><div class="hello"><h1>${PAGES[current][0]}</h1><div class="acts"><button class="btn line${bills ? '' : ' back'}" data-go="${bills ? 'dashboard' : 'financeiro'}" type="button">${icon(bills ? 'barras' : 'arrow')} ${bills ? 'Dashboard' : 'Voltar'}</button><button class="btn main" id="finAdd" type="button">${icon('plus')} Novo</button></div></div>
  <div class="filters">
    <div class="tabs" role="group" aria-label="Ver finanças de">${Object.entries(bills ? NAMES : { ...NAMES, casal: 'Casal' }).map(([k, t]) => `<button type="button" data-who="${k}" aria-pressed="${who === k}">${t}</button>`).join('')}</div>
    ${bills ? `<div class="when"><button class="icon back" type="button" data-step-month="-1" aria-label="Mês anterior" ${key <= firstMonth() ? 'disabled' : ''}>${icon('arrow')}</button>${pickBtn('month', key, 'Escolher mês')}<button class="icon" type="button" data-step-month="1" aria-label="Próximo mês" ${key >= lastMonth() ? 'disabled' : ''}>${icon('arrow')}</button></div>`
      : `${whole ? '' : '<button class="txt" type="button" id="whole">Ver período completo</button>'}<div class="when range"><span>De</span>${pickBtn('from', keys[0], 'Início do período')}<span>até</span>${pickBtn('to', keys.at(-1), 'Fim do período')}</div>`}
  </div>${bills ? billsView(key, who) : panelView(keys, who)}</div>`;
  financeEvents(key);
  if (!bills) drawPanel();
}

// Escolha direta de mês e ano: um quadro com os 12 meses e as setas do ano.
const pickBtn = (what, key, label) => `<button class="pick" type="button" data-pick="${what}" aria-haspopup="dialog" aria-expanded="false" aria-label="${label}: ${monthTitle(key)}">${monthTitle(key)}${icon('chev')}</button>`;
function openPicker(btn, key, min, max, done) {
  const was = $('.cal'); if (was) { was.remove(); document.querySelectorAll('.pick').forEach(b => b.setAttribute('aria-expanded', false)); if (was.dataset.of === btn.dataset.pick) return; }
  let year = +key.slice(0, 4);
  const cal = document.createElement('div'); cal.className = 'cal'; cal.dataset.of = btn.dataset.pick; cal.setAttribute('role', 'dialog'); cal.setAttribute('aria-label', 'Escolher mês e ano');
  const close = back => { cal.remove(); btn.setAttribute('aria-expanded', false); removeEventListener('pointerdown', away, true); if (back) btn.focus(); };
  const away = e => { if (!cal.contains(e.target) && !btn.contains(e.target)) close(); };
  const show = () => {
    cal.innerHTML = `<div class="yr"><button class="icon back" type="button" data-y="-1" aria-label="Ano anterior" ${year <= +min.slice(0, 4) ? 'disabled' : ''}>${icon('arrow')}</button><b aria-live="polite">${year}</b><button class="icon" type="button" data-y="1" aria-label="Próximo ano" ${year >= +max.slice(0, 4) ? 'disabled' : ''}>${icon('arrow')}</button></div>
      <div class="mo">${Array.from({ length: 12 }, (_, i) => { const k = `${year}-${String(i + 1).padStart(2, '0')}`; return `<button type="button" data-m="${k}" aria-label="${monthTitle(k)}" ${k === key ? 'aria-current="true"' : ''} ${k < min || k > max ? 'disabled' : ''}>${toDate(k + '-01').toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '')}</button>`; }).join('')}</div>`;
  };
  cal.onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.m) { close(); done(b.dataset.m); } else { year += +b.dataset.y; show(); const again = $(`[data-y="${b.dataset.y}"]`, cal); (again.disabled ? $('[data-m]:not(:disabled)', cal) : again).focus(); } };
  cal.onkeydown = e => { if (e.key === 'Escape') close(true); };
  show(); btn.parentNode.append(cal); btn.setAttribute('aria-expanded', true); addEventListener('pointerdown', away, true);
  ($('[aria-current]', cal) || $('[data-m]:not(:disabled)', cal)).focus();
}

const dateOf = x => x.vencimento || x.dia;
const byDate = (x, y) => dateOf(x) < dateOf(y) ? -1 : dateOf(x) > dateOf(y) ? 1 : x.descricao.localeCompare(y.descricao, 'pt-BR');
const monthMoves = key => data.moves.filter(m => m.dia.startsWith(key));
const isPass = (x, who) => x.tipo === 'gasto' && ['meio', 'tres'].includes(x.divisao) && x.quem !== who;
const isDone = (x, f) => f === 'pago_em' && !x.vencimento ? x.dia : x[f];      // gasto avulso já nasce pago
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

// Dinheiro que sai da conta de cada um no mês: contas que paga e o que transfere. O que recebe dos outros fica à parte.
function cash(key, who) {
  const own = [...planned(key), ...monthMoves(key)].filter(x => x.tipo === 'gasto' && !x.no_cartao && (who === 'casal' || x.quem === who)), [couple, mom] = settle(key);
  const add = l => cents(l.reduce((t, x) => t + x.valor, 0)), done = own.filter(x => isDone(x, 'pago_em'));
  let total = add(own), paid = add(done), count = own.length, ready = done.length, receive = 0, wait = 0;
  if (who !== 'casal' && couple.list.length) {
    const side = who === 'victor' ? -1 : 1, net = cents(couple.net * side), left = cents(couple.left * side);
    if (net > 0) { const l = couple.list.filter(x => x.quem !== who); total = cents(total + net); paid = cents(paid + net - left); count += l.length; ready += l.filter(x => x.repassado_em).length; }
    else { receive = -net; wait = -left; }
  }
  const mine = cents(mom.list.filter(x => who === 'casal' || x.quem === who).reduce((t, x) => t + x.part, 0));
  receive = cents(receive + mine); if (mom.left) wait = cents(wait + (mom.done ? Math.min(mine, mom.left) : mine));
  return { total, paid, open: cents(total - paid), count, ready, receive, wait };
}

/* contas mensais */
// Cada conta tem duas linhas: em cima, dia, nome, situação e valor; embaixo, só o que pede ação. Os detalhes aparecem ao passar o mouse no nome.
const COLS = '<th><span class="sr">Marcar</span></th><th>Dia</th><th><span>Dia</span></th><th>Conta</th><th class="s">Situação</th><th class="v">Valor</th><th><span class="sr">Editar</span></th>';
// Logo pelo começo do nome da conta; sem logo, um ícone da categoria.
const MARKS = { Apartamento: 'apartamento', Moto: 'veiculos', Transporte: 'veiculos', Estudos: 'estudos', Casamento: 'casamento', 'Salário': 'saldo', [CARD]: 'saldo' };
const logoOf = x => { const n = plain(x.descricao), l = (logos || []).filter(l => n.startsWith(plain(l.nome)) && (!l.quem || l.quem === x.quem)).sort((a, b) => b.nome.length - a.nome.length)[0]; return l ? `<img class="logo-i" src="${esc(l.imagem)}" alt="">` : `<span class="logo-i">${icon(MARKS[x.categoria] || (x.tipo === 'entrada' ? 'saldo' : 'documentos'))}</span>`; };
const lineRow = (cls, tick, day, logo, name, chip, value, edit, info, more = '', hint = '', sub = '') => `<tbody class="${cls}"><tr><td rowspan="2">${tick}</td><td rowspan="2" class="d">${day}</td><td rowspan="2" class="lg">${logo}<small>${day}</small></td><td><b${hint && ` title="${hint}"`}>${name}</b></td><td class="s">${chip}</td><td class="v"><strong>${value}</strong></td><td rowspan="2">${edit}</td></tr>
  <tr class="more${info || sub ? '' : ' bare'}"><td colspan="3"><div>${info}<span class="rt">${sub && `<small>${sub}</small>`}<span class="s2">${chip}</span></span></div></td></tr>${more}</tbody>`;
const tickBox = (attr, on, says) => `<label class="tick"><input type="checkbox" ${attr} ${on ? 'checked' : ''} aria-label="${esc(says)}"><span class="box">${icon('check')}</span></label>`;
const low = t => t[0].toLowerCase() + t.slice(1);
// O que completa a conta, embaixo do valor: a parte dos outros ou, para quem só passa a sua parte, o total.
const restOf = (x, who, pass) => { if (pass) return `<span>Total ${money(x.valor)}</span>`; const p = parts(x), o = x.quem === 'victor' ? 'amanda' : 'victor'; return [[NAMES[o], p[o]], ['Mãe', p.mae]].filter(l => l[1]).map(([n, v]) => `<span>${n} ${money(v)}</span>`).join(' '); };
// Prazo de uma conta em aberto. Item da fatura não tem vencimento próprio, e a parte a transferir não "vence".
function dueText(x, pass) {
  const n = Math.round((toDate(x.vencimento) - toDate(today())) / 864e5);
  if (x.no_cartao || (pass && n < 0)) return pass ? 'Falta passar' : 'Falta pagar';
  return n === 0 ? 'Vence hoje' : n === 1 ? 'Vence amanhã' : n > 1 ? `Em ${n} dias` : n === -1 ? 'Venceu ontem' : `Venceu há ${-n} dias`;
}
// Conta que varia: quanto mudou do mês anterior para este, na parte que a linha mostra.
function changed(x, who, pass) {
  if (x.tipo !== 'gasto' || !x.fixa_id || !(plan(x) || {}).variavel) return '';
  const prev = addMonths(x.mes.slice(0, 7), -1), old = planned(prev).find(b => b.fixa_id === x.fixa_id); if (!old) return '';
  const v = b => pass ? parts(b)[who] : b.valor, d = cents(v(x) - v(old));
  return d ? `<span>${money(Math.abs(d))} a ${d > 0 ? 'mais' : 'menos'} que em ${monthName(toDate(prev + '-01'))}</span>` : '';
}
function billRow(x, who, pass) {
  const f = pass ? 'repassado_em' : 'pago_em', on = isDone(x, f), out = x.tipo === 'gasto', p = parts(x), loose = !x.vencimento, late = !on && !x.no_cartao && dateOf(x) < today();
  const state = on ? pass ? 'Transferido' : out ? 'Pago' : 'Recebido' : out && x.vencimento ? dueText(x, pass) : late && !pass ? 'Atrasado' : pass ? 'Falta passar' : out ? 'Falta pagar' : 'A receber';
  const cls = on ? 'ok' : late && !pass ? 'bad' : 'wait', part = installment(x), shared = out && x.divisao !== 'nao';
  const info = [x.categoria && esc(x.categoria), part && `parcela ${part}`, loose && 'gasto avulso', x.no_cartao && 'na fatura', pass ? `${x.divisao === 'meio' ? 'metade' : 'um terço'} de ${brl(x.valor)}` : shared && low(splitName(x).replace(/<[^>]+>/g, '')),
    !pass && shared && `${who === user ? 'sua parte' : 'parte d' + THE[who]} ${brl(p[who])}`, on && !loose && `${pass ? 'transferido' : out ? 'pago' : 'recebido'} em ${shortDay(on)}`].filter(Boolean).join(', ');
  const guess = x.confirmado === false ? `<button class="txt" type="button" data-ask="${x.id}" data-box="${f}" aria-label="Confirmar valor de ${esc(x.descricao)}">estimado</button>` : '';
  const moved = changed(x, who, pass);
  const edit = i => `<button class="icon" type="button" data-fin="${i.vencimento ? 'conta' : i.tipo}" data-id="${i.id}" aria-label="Editar ${esc(i.descricao)}">${icon('edit')}</button>`;
  const inside = !pass && x.categoria === CARD ? [...planned(fin.month), ...monthMoves(fin.month)].filter(i => i.no_cartao && i.quem === x.quem) : [];
  const ask = fin.ask && fin.ask.id === x.id && fin.ask.f === f ? `<tr class="askrow"><td colspan="7"><form class="ask" data-ask-form="${x.id}" novalidate><label for="askV">${pass ? 'Valor da conta inteira (R$)' : 'Qual foi o valor? (R$)'}</label><div><input id="askV" data-val="${x.id}" inputmode="decimal" value="${inputMoney(x.valor)}" autocomplete="off"><button class="btn main" type="submit">${!fin.ask.tick ? 'Salvar valor' : pass ? 'Salvar e marcar' : out ? 'Salvar e marcar como paga' : 'Salvar e marcar como recebido'}</button><button class="txt" type="button" data-ask-off>Cancelar</button></div></form></td></tr>` : '';
  const tick = loose && !pass ? `<span class="box full">${icon('check')}</span>` : tickBox(`data-paid="${x.id}" data-box="${f}"`, on, `${pass ? 'Parte transferida' : out ? 'Paga' : 'Recebido'}: ${x.descricao}`);
  return lineRow(cls, tick, x.no_cartao ? '' : x.mes_seguinte ? shortDay(x.vencimento) : +dateOf(x).slice(8), logoOf(x), esc(x.descricao), `<span class="chip ${cls}">${state}</span>`, money(pass ? p[who] : x.valor), edit(x), guess, ask, info ? cap(info) : '', restOf(x, who, pass) + (moved && `<span class="mv">${moved}</span>`))
    + inside.map(i => lineRow('in', '', '', logoOf(i), esc(i.descricao), '', money(i.valor), edit(i), '<span>já incluso na fatura</span>', '', '', restOf(i, who, false))).join('');
}
const billTable = (rows, foot = '', name = 'Conta') => `<table class="fin"><thead><tr>${COLS.replace('Conta', name)}</tr></thead>${rows}</table>${foot ? `<div class="foots">${foot}</div>` : ''}`;
const footRow = (text, value, cls = '') => `<p class="${cls}"><span>${text}</span><b>${value}</b></p>`;
// Título do bloco com o total, o que já foi (verde) e o que falta (amarelo).
const cardHead = (title, note, done, open, words = ['Pago', 'Falta']) => `<header><div><h2>${title}</h2>${note ? `<p>${note}</p>` : ''}</div>${done === undefined ? '' : `<dl class="duo"><div><dt>Total</dt><dd>${money(cents(done + open))}</dd></div><div class="${done ? 'ok' : 'zero'}"><dt>${words[0]}</dt><dd>${money(done)}</dd></div><div class="${!open ? 'zero' : words[1] === 'Falta' ? 'owe' : 'wait'}"><dt>${words[1]}</dt><dd>${money(open)}</dd></div></dl>`}</header>`;
const sumBy = (list, f, on) => cents(list.filter(x => !x.no_cartao && !!isDone(x, f) === on).reduce((t, x) => t + x.valor, 0));

function gotRow(d) {
  const done = !d.left && d.done, amount = d.left || d.done.valor, from = d.de === 'mae' ? 'a mãe' : THE[amount > 0 ? 'amanda' : 'victor'], before = d.done && d.left ? cents(Math.abs(d.net) - Math.abs(d.left)) : 0;
  const cls = done ? 'ok' : 'wait', info = [`acerto de ${plural(d.list.length, 'conta', 'contas')}`, before > 0 && `${money(before)} já recebido antes`, done && `em ${shortDay(d.done.pago_em)}`].filter(Boolean).join(', ');
  return lineRow(cls, tickBox(`data-got="${d.de}"`, done, `Recebido d${from}`), '', d.de === 'mae' ? '<span class="logo-i">M</span>' : `<span class="logo-i ${amount > 0 ? 'amanda' : 'victor'}">${face(amount > 0 ? 'amanda' : 'victor')}</span>`, `D${from}`, `<span class="chip ${cls}">${done ? 'Recebido' : 'A receber'}</span>`, money(Math.abs(amount)), '',
    `<details><summary>${cap(info)}</summary><ul>${d.list.map(x => { const v = amount < 0 ? -x.part : x.part; return `<li><span>${esc(x.descricao)}${x.repassado_em && d.de === 'casal' && !done ? ' (já recebido)' : ''}</span><b>${v < 0 ? '− ' : ''}${money(Math.abs(v))}</b></li>`; }).join('')}</ul></details>`);
}

function billsView(key, who) {
  const b = budget(key, who), c = cash(key, who), me = who === user, all = [...planned(key), ...monthMoves(key)].sort(byDate), [couple, mom] = settle(key), left = [], right = [];
  // Item do cartão aparece dentro da fatura; sem fatura no mês, aparece sozinho.
  const invoice = w => all.some(x => x.quem === w && x.vencimento && x.categoria === CARD && !x.no_cartao);
  const pays = w => all.filter(x => x.tipo === 'gasto' && x.quem === w && (!x.no_cartao || !invoice(w)));
  const own = (title, note, list, w, foot = '') => { const done = sumBy(list, 'pago_em', true), open = sumBy(list, 'pago_em', false); left.push(`<section class="block">${cardHead(`<i class="dot ${w}"></i>${title}`, note, done, open)}${list.length ? billTable(list.map(x => billRow(x, who, false)).join(''), foot) : `<p class="none">Nenhuma conta aqui.</p>${foot && `<div class="foots">${foot}</div>`}`}</section>`); };

  const slices = paydays(key, who), other = who === 'victor' ? 'amanda' : 'victor', side = who === 'victor' ? -1 : 1, got = [];
  if (slices.length) slices.forEach(d => {
    const plus = d.deal ? ` e ${money(Math.abs(d.deal))} ${d.deal > 0 ? 'de transferências' : 'a transferir'}` : d.carry ? ` e ${money(Math.abs(d.carry))} que ${d.carry > 0 ? 'sobrou do anterior' : 'faltou no anterior'}` : '';
    own(`Com o salário de ${shortDay(d.p.vencimento)}`, `${money(d.p.valor)}${plus}`, d.list.filter(x => x.tipo === 'gasto'), who, footRow(d.left < 0 ? 'Vai faltar' : d.next ? 'Guardar para as próximas contas' : 'Sobra no fim', money(Math.abs(d.left)), d.left < 0 ? 'bad' : ''));
  });
  else own(me ? 'Contas que você paga' : `Contas que ${THE[who]} paga`, '', pays(who), who);

  right.push(...left.splice(1));   // dois salários: um em cada coluna
  if (couple.list.length && couple.net * side > 0) {
    const minus = couple.list.filter(x => x.quem === who), off = cents(minus.reduce((t, x) => t + Math.abs(x.part), 0)), rest = cents(couple.left * side), net = cents(couple.net * side);
    right.push(`<section class="block">${cardHead(`<i class="dot ${other}"></i>Passar para ${THE[other]}`, '', cents(net - rest), Math.max(0, rest), ['Transferido', 'Falta'])}
      ${billTable(all.filter(x => isPass(x, who)).map(x => billRow(x, who, true)).join(''), off ? footRow(`Desconto: ${minus.map(x => esc(x.descricao)).join(' e ')}`, `− ${money(off)}`) : '')}
      ${couple.left ? `<button class="btn main full" type="button" data-deal="casal">${rest > 0 ? `Já transferi ${money(rest)}` : 'Fechar o acerto do mês'}</button>` : `<p class="closed"><span>Acertado em ${dayMonth(couple.done.pago_em)}</span><button class="txt" type="button" data-undo="casal">Desfazer</button></p>`}</section>`);
  } else if (couple.list.length) got.push(couple);
  if (mom.list.some(x => x.quem === who)) got.push(mom);
  const inn = all.filter(x => x.tipo === 'entrada' && x.quem === who), came = cents(sumBy(inn, 'pago_em', true) + c.receive - c.wait), wait = cents(sumBy(inn, 'pago_em', false) + c.wait);
  const income = `<section class="block income">${cardHead(`${icon('entra')}O que entra`, got.length ? 'Salários e a parte dos outros nas contas' : 'Salários e outras entradas', came, wait, ['Recebido', 'A receber'])}
    ${inn.length || got.length ? billTable(inn.map(x => billRow(x, who, false)).join('') + got.map(gotRow).join(''), '', 'Entrada') : '<p class="none">Nenhuma entrada prevista neste mês.</p>'}</section>`;

  const pct = c.total ? Math.round(c.paid / c.total * 100) : 0;
  const cards = `<section class="status">
      <div class="stat pay ${c.open || !c.total ? 'wait' : 'ok'} ${c.total ? '' : 'zero'}"><p>${icon(c.open || !c.total ? 'relogio' : 'check')}${c.open || !c.total ? 'Falta pagar' : 'Tudo pago'}</p><div class="num">${money(c.open || c.total)}</div>
        <div class="done" role="img" aria-label="${pct}% do total já foi pago"><i style="width:${pct}%"></i></div>
        <small><span>Pago ${money(c.paid)} de ${money(c.total)}</span><span>${c.ready} de ${plural(c.count, 'conta', 'contas')}</span></small></div>
      <div class="stat left ${b.free < 0 ? 'minus' : b.free ? 'plus' : ''}"><p>${icon('saldo')}Sobra do mês</p><div class="num">${b.free < 0 ? '− ' : ''}${money(Math.abs(b.free))}</div><small>${b.keep ? `Depois de guardar ${money(b.keep)}` : 'Depois de pagar tudo'}</small></div></section>`;
  return `<div class="blocks sum"><div class="cols">${income}${cards}</div></div>
    <div class="blocks"><div class="cols${right.length ? '' : ' one'}"><div>${left.join('')}</div>${right.length ? `<div>${right.join('')}</div>` : ''}</div></div>`;
}

/* painel */
const catsOf = (k, who) => {
  const t = {}, put = (c, v) => { if (v) t[c] = cents((t[c] || 0) + v); };
  for (const x of [...planned(k), ...monthMoves(k)]) if (x.tipo === 'gasto') {
    put(x.categoria || 'Sem categoria', share({ ...x, no_cartao: false }, who));
    if (x.no_cartao && (who === 'casal' || who === x.quem)) put(CARD, -x.valor);
  }
  return Object.fromEntries(Object.entries(t).filter(c => c[1] > 0));
};
const history = (keys, who) => keys.map(k => ({ k, ...budget(k, who), cats: catsOf(k, who) })).filter(m => m.income || m.out);
// Soma, campo a campo, o resultado de cada mês do período.
const addUp = list => list.reduce((t, o) => { for (const k in o) t[k] = cents((t[k] || 0) + o[k]); return t; }, {});
const topCat = (cat) => fin.cat && cat[fin.cat] ? fin.cat : (Object.entries(cat).sort((x, y) => y[1] - x[1])[0] || [''])[0];

function panelView(keys, who) {
  // Um mês só: compara com o anterior. Período: mostra a média por mês.
  const key = keys.at(-1), n = keys.length, one = n === 1, b = addUp(keys.map(k => budget(k, who))), old = budget(addMonths(key, -1), who), c = addUp(keys.map(k => cash(k, who))), now = monthKey(), name = monthName(toDate(key + '-01')), prev = monthName(toDate(addMonths(key, -1) + '-01')), me = who === user;
  const days = key === now ? monthDays(key) - new Date().getDate() + 1 : monthDays(key), used = b.income ? Math.round((b.out + b.keep) / b.income * 100) : 0, pct = c.total ? c.paid / c.total * 100 : 0;
  const diff = (v, w) => { if (!one) return `Média de ${money(v / n)} por mês`; const d = cents(v - w); return !w ? `Sem registro em ${prev}` : !d ? `Igual a ${prev}` : `${money(Math.abs(d))} a ${d > 0 ? 'mais' : 'menos'} que em ${prev}`; };
  const cat = addUp(keys.map(k => catsOf(k, who))), was = catsOf(addMonths(key, -1), who), top = Object.entries(cat).sort((x, y) => y[1] - x[1]), max = Math.max(1, ...top.map(x => x[1])), sel = topCat(cat), months = history(keys, who);
  return `<div class="dash" style="--c:var(--${NAMES[who] ? who : 'accent'})">
    <section class="block s6 hero ${b.free < 0 ? 'neg' : who}"><p>${icon('saldo')}${!one ? b.free < 0 ? 'Faltou no período' : 'Sobra no período' : b.free < 0 ? `Falta para fechar ${name}` : key < now ? `Sobrou em ${name}` : `${me ? 'Você ainda pode' : who === 'casal' ? 'Vocês ainda podem' : NAMES[who] + ' ainda pode'} gastar em ${name}`}</p>
      <div class="num">${money(Math.abs(b.free))}</div><small>${!one ? `Média de ${money(Math.abs(b.free / n))} por mês` : b.free < 0 ? 'As saídas passam do que entra' : key < now ? 'Depois de tudo pago' : `Cerca de ${money(b.free / days)} por dia`}</small></section>
    <section class="block s3 kpi"><p>${icon('entra')}Entra</p><div class="num">${money(b.income)}</div><small>${diff(b.income, old.income)}</small></section>
    <section class="block s3 kpi"><p>${icon('sai')}Sai</p><div class="num">${money(b.out)}</div><small>${diff(b.out, old.out)}</small></section>

    <section class="block s6 kpi"><p>${icon('documentos')}${one ? `Contas de ${name}` : 'Contas do período'}</p><div class="pair2"><div class="ok"><div class="num">${money(c.paid)}</div><small>Já pago, ${c.ready} de ${c.count}</small></div><div class="${c.open ? 'wait' : 'zero'}"><div class="num">${money(c.open)}</div><small>${c.open ? 'Falta pagar' : 'Nada pendente'}</small></div></div>
      <div class="done" role="img" aria-label="${Math.round(pct)}% já pago"><i style="width:${pct}%"></i></div></section>
    <section class="block s3 kpi"><p>${icon('barras')}Já tem destino</p><div class="num">${used}%</div><div class="meter" aria-hidden="true"><i style="width:${Math.min(100, used)}%"></i></div><small>Do que entra no ${one ? 'mês' : 'período'}</small></section>
    <section class="block s3 kpi"><p>${icon('lock')}Guardar no ${one ? 'mês' : 'período'}</p><div class="num">${money(b.keep)}</div><button class="txt" type="button" id="keep">${b.keep ? 'Mudar valor' : 'Definir valor'}</button></section>

    <section class="block s12 flow"><div class="head"><h2>Entrou e saiu</h2><span class="key in"><i></i>Entrou</span><span class="key"><i></i>Saiu</span></div><div class="plot" id="cLine"></div>
      <details class="nums"><summary>Ver em números</summary><table><thead><tr><th>Mês</th><th class="v">Entrou</th><th class="v">Saiu</th><th class="v">Resultado</th></tr></thead><tbody>${months.map(m => `<tr><td>${monthTitle(m.k)}</td><td class="v">${money(m.income)}</td><td class="v">${money(m.out)}</td><td class="v">${m.income < m.out ? '− ' : ''}${money(Math.abs(cents(m.income - m.out)))}</td></tr>`).join('')}</tbody></table></details></section>
    <section class="block s12"><div class="head"><h2>${sel ? esc(sel) : 'Categoria'}</h2><span class="key">Mês a mês</span></div><div class="plot" id="cCat"></div><p class="hint">Clique em uma categoria de Para onde vai para ver a dela aqui.</p></section>

    <section class="block s4 where"><div class="head"><h2>Para onde vai</h2></div>${top.length ? `<ul class="bars pickable">${top.map(([n, v]) => `<li><button type="button" data-cat="${esc(n)}" aria-pressed="${n === sel}"><span class="ln"><span>${esc(n)}</span><small>${diff(v, was[n] || 0)}</small><b>${money(v)}</b></span><span class="meter"><i style="width:${v / max * 100}%"></i></span></button></li>`).join('')}</ul>` : `<p class="none">Nenhum gasto neste ${one ? 'mês' : 'período'}.</p>`}</section>
    <section class="block s8 net"><div class="head"><h2>Resultado por mês</h2><span class="key">Entrou menos saiu</span></div><div class="plot" id="cNet"></div></section>
  </div>`;
}

// Gráfico simples: linhas ou colunas, com a leitura completa ao passar o mouse.
function chart(box, labels, series, bars) {
  if (!box || !labels.length) return;
  const W = box.clientWidth, H = box.clientHeight, L = 58, R = 12, T = 26, B = 30, vals = series.flatMap(s => s.values);
  const low = bars ? Math.min(0, ...vals) : Math.min(...vals) * .9, high = Math.max(1, ...vals), raw = (high - low) / 4, pow = 10 ** Math.floor(Math.log10(raw)), unit = [1, 2, 5, 10].find(u => u * pow >= raw) * pow;
  const min = Math.floor(low / unit) * unit, max = Math.ceil(high / unit) * unit, band = (W - L - R) / labels.length, x = i => L + band * (i + .5), y = v => T + (max - v) / (max - min) * (H - T - B);
  let ticks = ''; for (let n = min; n <= max + unit / 2; n += unit) ticks += `<path d="M${L} ${y(n)}H${W - R}" stroke="${bars && Math.abs(n) < unit / 2 ? 'var(--zero)' : 'var(--rule)'}"/><text x="${L - 10}" y="${y(n) + 4}" text-anchor="end">${Math.abs(n) >= 1000 ? (n / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' mil' : Math.round(n)}</text>`;
  const step = Math.ceil(60 / band), w = Math.min(48, band * .56), round = v => v.toLocaleString('pt-BR', { maximumFractionDigits: 0 });
  const marks = bars ? series[0].values.map((v, i) => `<rect x="${x(i) - w / 2}" y="${Math.min(y(v), y(0))}" width="${w}" height="${Math.max(1, Math.abs(y(v) - y(0)))}" rx="6" fill="${v < 0 ? 'var(--bad)' : series[0].color}"/>${band < 38 ? '' : `<text class="money lab" x="${x(i)}" y="${v < 0 ? y(v) + 15 : y(v) - 7}" text-anchor="middle">${v < 0 ? '−' : ''}${round(Math.abs(v))}</text>`}`).join('')
    : series.map(s => `<path d="${s.values.map((v, i) => `${i ? 'L' : 'M'}${x(i)} ${y(v)}`).join('')}" fill="none" stroke="${s.color}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>${s.values.map((v, i) => `<circle cx="${x(i)}" cy="${y(v)}" r="5" fill="${s.color}" stroke="var(--panel)" stroke-width="2"/>`).join('')}`).join('');
  box.innerHTML = `<svg role="img" aria-label="${esc(series.map(s => `${s.name}: ${labels.map((l, i) => `${l} ${brl(s.values[i])}`).join(', ')}`).join('. '))}">${ticks}<path class="cur" stroke="var(--cur)" visibility="hidden"/>${marks}${labels.map((l, i) => (labels.length - 1 - i) % step ? '' : `<text x="${x(i)}" y="${H - 7}" text-anchor="middle">${l}</text>`).join('')}</svg><div class="tip" hidden></div>`;
  const tip = $('.tip', box), cur = $('.cur', box);
  box.onpointermove = e => {
    const i = Math.max(0, Math.min(labels.length - 1, Math.floor((e.clientX - box.getBoundingClientRect().left - L) / band)));
    cur.setAttribute('d', `M${x(i)} ${T}V${H - B}`); cur.setAttribute('visibility', bars ? 'hidden' : 'visible');
    tip.hidden = false; tip.innerHTML = `${labels[i]}${series.map(s => `<b>${s.values[i] < 0 ? '− ' : ''}${money(Math.abs(s.values[i]))}</b>${s.name}`).join('')}`;
    tip.style.left = (x(i) + 14 + tip.offsetWidth > W ? x(i) - 14 - tip.offsetWidth : x(i) + 14) + 'px'; tip.style.top = T + 'px';
  };
  box.onpointerleave = () => { tip.hidden = true; cur.setAttribute('visibility', 'hidden'); };
}
function drawPanel() {
  if (!$('#cLine') || !data) return;
  const keys = period(), months = history(keys, fin.who), color = `var(--${NAMES[fin.who] ? fin.who : 'accent'})`, sel = topCat(addUp(keys.map(k => catsOf(k, fin.who))));
  const labels = months.map(m => monthTitle(m.k));
  chart($('#cLine'), labels, [{ name: 'Entrou', color: 'var(--in)', values: months.map(m => m.income) }, { name: 'Saiu', color, values: months.map(m => m.out) }]);
  chart($('#cCat'), labels, [{ name: sel, color, values: months.map(m => m.cats[sel] || 0) }], true);
  chart($('#cNet'), labels, [{ name: 'Resultado', color, values: months.map(m => cents(m.income - m.out)) }], true);
}
addEventListener('resize', drawPanel);

function financeEvents(key) {
  const each = (s, fn) => document.querySelectorAll(s).forEach(fn), deal = settle(key), find = id => data.bills.find(x => x.id === id) || data.moves.find(x => x.id === id);
  $('#finAdd').onclick = () => current === 'financeiro' ? openItem('conta', null, key) : openItem('gasto');
  if ($('#keep')) $('#keep').onclick = () => { openAdjust(); $(`#guardar_${NAMES[fin.who] ? fin.who : user}`).select(); };
  each('[data-cat]', e => e.onclick = () => { fin.cat = e.dataset.cat; const top = scrollY; financePage(); scrollTo(0, top); [...document.querySelectorAll('[data-cat]')].find(b => b.dataset.cat === fin.cat).focus({ preventScroll: true }); });
  each('[data-who]', e => e.onclick = () => { fin.who = e.dataset.who; fin.ask = null; if (current === 'financeiro' && !fin.picked) toPending(); financePage(); $(`[data-who=${fin.who}]`).focus(); });
  each('[data-step-month]', e => e.onclick = async () => {
    const s = e.dataset.stepMonth; fin.month = addMonths(fin.month, +s); fin.picked = true; fin.ask = null; financePage();
    const again = $(`[data-step-month="${s}"]`); if (!again.disabled) again.focus();
    await refresh();
  });
  each('[data-pick]', e => e.onclick = () => {
    const what = e.dataset.pick, keys = period(), at = what === 'month' ? fin.month : what === 'from' ? keys[0] : keys.at(-1);
    openPicker(e, at, what === 'to' ? keys[0] : firstMonth(), what === 'from' ? keys.at(-1) : lastMonth(), async k => {
      if (what === 'month') { fin.month = k; fin.picked = true; fin.ask = null; } else fin[what] = k === (what === 'from' ? firstMonth() : fullTo()) ? null : k;
      financePage(); $(`[data-pick=${what}]`).focus(); await refresh();
    });
  });
  if ($('#whole')) $('#whole').onclick = () => { fin.from = fin.to = null; financePage(); $('[data-pick=from]').focus(); };
  each('[data-fin]', e => e.onclick = () => openItem(e.dataset.fin, find(e.dataset.id)));
  const ask = (id, f, tick) => { fin.ask = { id, f, tick }; financePage(); $('#askV').focus({ preventScroll: true }); $('#askV').select(); };
  // Marca uma conta como paga ou a parte como transferida; "extra" traz o valor confirmado, quando era estimativa.
  const mark = (x, f, on, extra = {}) => {
    const pass = f === 'repassado_em', row = { ...extra, ...(on === null ? {} : { [f]: on ? today() : null }) };
    // Quem deve mais costuma transferir já com o desconto. Marcou a última parte dele: o mês fica acertado dos dois lados.
    const couple = deal[0], side = x.quem === 'victor' ? 1 : -1, rest = couple.open.filter(o => o.id !== x.id);
    const close = pass && on && rest.length && couple.net * side > 0 && !rest.some(o => o.part * side > 0);
    const query = async () => { const r = await db.from(x.vencimento ? 'contas' : 'lancamentos').update(row).eq('id', x.id).select('id').single(); return r.error || !close ? r : passAll(rest, today()); };
    return save(query(), on === null ? 'Valor salvo' : close ? `Acerto do mês fechado, já com o desconto d${THE[x.quem]}` : !on ? 'Marcação desfeita' : pass ? `Parte transferida para ${THE[x.quem]}` : x.tipo === 'gasto' ? 'Conta paga' : 'Recebido');
  };
  each('[data-paid]', e => e.onchange = async () => {
    const x = find(e.dataset.paid), f = e.dataset.box;
    if (e.checked && x.confirmado === false) { e.checked = false; return ask(x.id, f, true); }
    e.disabled = true; await mark(x, f, e.checked);
    const again = $(`[data-paid="${x.id}"][data-box=${f}]`); if (again) again.focus({ preventScroll: true });
  });
  each('[data-ask]', e => e.onclick = () => ask(e.dataset.ask, e.dataset.box, false));
  each('[data-ask-off]', e => e.onclick = () => { fin.ask = null; financePage(); });
  each('[data-ask-form]', e => e.onsubmit = async k => {
    k.preventDefault();
    const i = $('#askV'), text = i.value, v = readMoney(text), was = fin.ask; if (i.disabled) return;
    if (!(v > 0)) { i.focus(); return toast('Digite um valor maior que zero, como 85,90.'); }
    i.disabled = true; fin.ask = null;
    if (!await mark(find(was.id), was.f, was.tick || null, { valor: v, confirmado: true }) && user) { fin.ask = was; financePage(); $('#askV').value = text; }
  });
  const passed = (de, on) => save(de === 'casal' ? passAll(on ? deal[0].open : deal[0].list, on ? today() : null) : on ? db.from('acertos').upsert({ mes: key + '-01', de: 'mae', valor: deal[1].net, pago_em: today() }).select('mes').single() : db.from('acertos').delete().eq('mes', key + '-01').eq('de', 'mae'), on ? 'Transferência registrada' : 'Transferência desfeita');
  each('[data-deal]', e => e.onclick = () => { e.disabled = true; passed(e.dataset.deal, true); });
  each('[data-undo]', e => e.onclick = () => { e.disabled = true; passed(e.dataset.undo, false); });
  each('[data-got]', e => e.onchange = async () => { e.disabled = true; await passed(e.dataset.got, e.checked); const again = $(`[data-got=${e.dataset.got}]`); if (again) again.focus({ preventScroll: true }); });
}

/* ---------- segurança ---------- */
const when = t => new Date(t).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' });
async function securityPage() {
  let list;
  try { list = ok(await db.auth.mfa.listFactors()).totp; }
  catch (e) { if (user) { $('#page').textContent = e.message; fail(e); } return; }
  if (!user || current !== 'config') return;
  $('#page').innerHTML = `<div class="docs sec">
    <div class="hello"><h1>Segurança</h1></div>
    <section class="line"><div><h2>Senha</h2><p>Só você conhece. Para trocar, é preciso a senha atual e o código.</p></div><button class="txt" type="button" id="chPw">Trocar senha</button></section>
    <section class="line"><div><h2>Outros aparelhos</h2><p>Encerra seu acesso em todos os aparelhos, menos neste.</p></div><button class="txt" type="button" id="others">Encerrar os outros</button></section>
    <div class="head"><h2>Autenticadores</h2><button class="txt" type="button" id="addFac">Adicionar outro</button></div>
    ${list.length < 2 ? '<p class="warn">Cadastre um segundo aparelho, como o tablet. Se você perder o celular, ele será sua entrada.</p>' : ''}
    ${list.map((f, i) => `<section class="line"><div><h2>Autenticador ${i + 1}</h2><p>Cadastrado em ${when(f.created_at)}</p></div>${list.length > 1 ? `<button class="txt" type="button" data-fac="${f.id}">Remover</button>` : ''}</section>`).join('')}</div>`;
  $('#chPw').onclick = () => { $('#secForm').reset(); $('#sErr').textContent = ''; $('#secDlg').showModal(); $('#sPw').focus(); };
  $('#others').onclick = async e => {
    e.target.disabled = true;
    try { ok(await db.auth.signOut({ scope: 'others' })); toast('Os outros acessos foram encerrados'); } catch (x) { fail(x); }
    e.target.disabled = false;
  };
  $('#addFac').onclick = async e => {
    e.target.disabled = true;
    try { await enroll($('#fQr'), $('#fKey')); $('#facForm').reset(); $('#fErr').textContent = ''; $('#facDlg').showModal(); $('#fCode').focus(); } catch (x) { fail(x); }
    e.target.disabled = false;
  };
  document.querySelectorAll('[data-fac]').forEach(b => b.onclick = async () => {
    if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Clique de novo para remover'; return; }
    b.disabled = true;
    try { ok(await db.auth.mfa.unenroll({ factorId: b.dataset.fac })); toast('Autenticador removido'); securityPage(); } catch (x) { b.disabled = false; fail(x); }
  });
}
$('#facDlg').onclose = () => { $('#fQr').replaceChildren(); $('#fKey').textContent = ''; };
$('#facForm').onsubmit = async e => {
  e.preventDefault();
  const b = $('#facForm .btn'); if (b.disabled) return;
  b.disabled = true; $('#fErr').textContent = '';
  try { ok(await db.auth.mfa.challengeAndVerify({ factorId: enrolling, code: $('#fCode').value })); $('#facDlg').close(); toast('Autenticador adicionado'); securityPage(); }
  catch (x) { if (x.gone) fail(x); else { $('#fErr').textContent = x.message; $('#fCode').value = ''; $('#fCode').focus(); } }
  finally { b.disabled = false; }
};
$('#secDlg').onclose = () => $('#secForm').reset();
$('#secForm').onsubmit = async e => {
  e.preventDefault();
  const b = $('#secForm .btn'); if (b.disabled) return;
  if ($('#sN1').value !== $('#sN2').value) { $('#sErr').textContent = 'As novas senhas não são iguais.'; return; }
  b.disabled = true; $('#sErr').textContent = '';
  try {
    // A senha atual é conferida em uma conexão à parte, para não derrubar este acesso.
    const { session } = ok(await db.auth.getSession());
    const probe = supabase.createClient(VA_CONFIG.url, VA_CONFIG.key, { auth: { persistSession: false, autoRefreshToken: false, storageKey: 'va_confere' } });
    ok(await probe.auth.signInWithPassword({ email: session.user.email, password: $('#sPw').value }));
    await probe.auth.signOut({ scope: 'local' });
    await verifyCode($('#sCode').value);
    ok(await db.auth.updateUser({ password: $('#sN1').value }));
    const { error } = await db.auth.signOut({ scope: 'others' });
    $('#secDlg').close(); toast(error ? 'Senha trocada. Encerre os outros aparelhos nesta página.' : 'Senha trocada. Os outros acessos foram encerrados.');
  } catch (x) { if (x.gone) fail(x); else { $('#sErr').textContent = x.code === 'invalid_credentials' ? 'A senha atual está incorreta.' : x.message; $('#sCode').value = ''; } }
  finally { b.disabled = false; }
};

/* ---------- documentos ---------- */
const OWNERS = { victor: 'Victor', amanda: 'Amanda', dois: 'Dos dois' };
const CATS = ['Pessoais', 'Formação', 'Trabalho', 'Apartamento', 'Veículos', 'Saúde', 'Casamento', 'Outros'];
const TYPES = { pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };
let docId = 0;
const docs = [
  ['Diploma de Administração', 'victor', 'Formação'],
  ['CNH', 'victor', 'Pessoais', '2031-05-14'],
  ['CNH', 'amanda', 'Pessoais', '2027-01-18'],
  ['Passaporte', 'amanda', 'Pessoais', '2029-08-02'],
  ['Contrato do apartamento', 'dois', 'Apartamento'],
  ['Apólice do seguro do carro', 'dois', 'Veículos', '2027-03-15']
].map(([name, owner, cat, exp = '']) => ({ id: ++docId, name, owner, cat, exp, file: null }));
const docView = { owner: 'todos', cat: '', q: '' };
let editing = null, picked = null, viewUrl = null;

const plain = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const extOf = f => f.name.split('.').pop().toLowerCase();
const size = n => n < 1048576 ? Math.max(1, Math.round(n / 1024)) + ' KB' : (n / 1048576).toFixed(1).replace('.', ',') + ' MB';
function expiry(exp) {
  if (!exp) return ['Sem validade', ''];
  const [y, m, d] = exp.split('-').map(Number), date = new Date(y, m - 1, d);
  const days = Math.round((date - toDate(today())) / 864e5), text = date.toLocaleDateString('pt-BR');
  if (days < 0) return ['Vencido', text, true];
  if (days === 0) return ['Vence hoje', text, true];
  if (days <= 60) return [`Vence em ${days} ${days === 1 ? 'dia' : 'dias'}`, text, true];
  return [text, ''];
}

function docsPage() {
  const tabs = { todos: 'Todos', ...OWNERS };
  $('#page').innerHTML = `<div class="docs">
    <div class="hello"><h1>Documentos</h1><button class="btn main" id="docAdd" type="button">${icon('plus')} Novo documento</button></div>
    <div class="filters">
      <div class="tabs" role="group" aria-label="Filtrar por dono">${Object.entries(tabs).map(([k, t]) => `<button type="button" data-owner="${k}" aria-pressed="${docView.owner === k}">${t} <span></span></button>`).join('')}</div>
      <input id="docQ" type="search" placeholder="Buscar documento" aria-label="Buscar documento">
      <select id="docCat" aria-label="Categoria"><option value="">Todas as categorias</option>${CATS.map(c => `<option>${c}</option>`).join('')}</select>
    </div>
    <div id="docList"></div>
    <p class="note">Os documentos da lista são exemplos. Neste protótipo, os arquivos ficam só na memória desta aba e somem ao recarregar.</p></div>`;
  $('#docQ').value = docView.q; $('#docCat').value = docView.cat;
  $('#docAdd').onclick = () => openDoc();
  $('#docQ').oninput = e => { docView.q = e.target.value; docRows(); };
  $('#docCat').onchange = e => { docView.cat = e.target.value; docRows(); };
  document.querySelectorAll('[data-owner]').forEach(b => b.onclick = () => {
    docView.owner = b.dataset.owner;
    document.querySelectorAll('[data-owner]').forEach(x => x.setAttribute('aria-pressed', x === b));
    docRows();
  });
  docRows();
}

function docRows() {
  document.querySelectorAll('[data-owner]').forEach(b => { $('span', b).textContent = docs.filter(d => b.dataset.owner === 'todos' || d.owner === b.dataset.owner).length; });
  const q = plain(docView.q.trim());
  const list = docs.filter(d => (docView.owner === 'todos' || d.owner === docView.owner) && (!docView.cat || d.cat === docView.cat) && plain(d.name).includes(q))
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  $('#docList').innerHTML = list.length ? `<table><thead><tr><th>Documento</th><th>De quem</th><th>Validade</th><th>Arquivo</th><th><span class="sr">Editar</span></th></tr></thead><tbody>${list.map(d => {
    const [a, b, warn] = expiry(d.exp);
    return `<tr><td><b>${esc(d.name)}</b><small>${d.cat}</small></td>
      <td><span class="own ${d.owner}"><i></i>${OWNERS[d.owner]}</span></td>
      <td class="${warn ? 'warn' : ''}">${a}${b ? `<small>${b}</small>` : ''}</td>
      <td>${d.file ? `<button class="txt" type="button" data-open="${d.id}" aria-label="Abrir ${esc(d.name)}">Abrir</button><small>${extOf(d.file).toUpperCase()}, ${size(d.file.size)}</small>` : `<button class="txt" type="button" data-edit="${d.id}" aria-label="Anexar arquivo a ${esc(d.name)}">Anexar arquivo</button>`}</td>
      <td><button class="icon" type="button" data-edit="${d.id}" aria-label="Editar ${esc(d.name)}">${icon('edit')}</button></td></tr>`;
  }).join('')}</tbody></table>` : '<p class="empty">Nenhum documento encontrado com esses filtros.</p>';
  document.querySelectorAll('[data-open]').forEach(b => b.onclick = () => viewDoc(docs.find(d => d.id == b.dataset.open)));
  document.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => openDoc(docs.find(d => d.id == b.dataset.edit)));
}

function setFile(f) {
  $('#dErr').textContent = '';
  if (!f) return;
  if (!TYPES[extOf(f)]) { $('#dErr').textContent = 'Use um arquivo PDF, JPG, PNG ou WebP.'; return; }
  if (f.size > 20 * 1048576) { $('#dErr').textContent = 'O arquivo passa de 20 MB.'; return; }
  picked = f;
  $('#dFileName').textContent = f.name;
  if (!$('#dName').value.trim()) $('#dName').value = f.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').slice(0, 60);
}
function openDoc(d = null, file = null) {
  editing = d; picked = null;
  $('#docForm').reset(); $('#dErr').textContent = '';
  $('#docT').textContent = d ? 'Editar documento' : 'Novo documento';
  $('#dFileName').textContent = d && d.file ? d.file.name : 'Escolher arquivo';
  $('#dDel').hidden = !d; $('#dDel').textContent = 'Excluir documento'; delete $('#dDel').dataset.sure;
  $('#dName').value = d ? d.name : ''; $('#dExp').value = d ? d.exp : '';
  $('#dCat').value = d ? d.cat : docView.cat || 'Pessoais';
  const owner = d ? d.owner : docView.owner === 'todos' ? user : docView.owner;
  $(`#docForm [value=${owner}]`).checked = true;
  setFile(file);
  $('#docDlg').showModal();
}
function viewDoc(d) {
  // O tipo vem da extensão permitida, nunca do que o arquivo declara.
  showFile(d.name, d.file, d.file.name);
}
function showFile(title, data, name) {
  const type = TYPES[extOf({ name })];
  viewUrl = URL.createObjectURL(new Blob([data], { type }));
  const el = document.createElement(type === TYPES.pdf ? 'iframe' : 'img');
  el.src = viewUrl; el[type === TYPES.pdf ? 'title' : 'alt'] = title;
  $('#viewT').textContent = title;
  $('#viewDown').href = viewUrl; $('#viewDown').download = name;
  $('#viewBox').replaceChildren(el);
  $('#viewDlg').showModal();
}
$('#viewDlg').onclose = () => { $('#viewBox').replaceChildren(); $('#viewDown').removeAttribute('href'); URL.revokeObjectURL(viewUrl); };
document.querySelectorAll('[data-close]').forEach(b => b.onclick = () => b.closest('dialog').close());
$('#dCat').innerHTML = CATS.map(c => `<option>${c}</option>`).join('');
$('#dFile').onchange = e => { setFile(e.target.files[0]); e.target.value = ''; };
$('#docForm').onsubmit = e => {
  e.preventDefault();
  const name = $('#dName').value.trim(), file = picked || (editing && editing.file);
  if (!editing && !file) { $('#dErr').textContent = 'Escolha o arquivo do documento.'; return; }
  if (!name) { $('#dErr').textContent = 'Dê um nome ao documento.'; $('#dName').focus(); return; }
  if ($('#dExp').validity.badInput) { $('#dErr').textContent = 'Complete a data de validade ou deixe em branco.'; return; }
  const data = { name, file, owner: $('#docForm').elements.owner.value, cat: $('#dCat').value, exp: $('#dExp').value };
  const isNew = !editing;
  if (isNew) { docs.push({ id: ++docId, ...data }); Object.assign(docView, { owner: 'todos', cat: '', q: '' }); }
  else Object.assign(editing, data);
  $('#docDlg').close(); docsPage(); toast(isNew ? 'Documento adicionado' : 'Documento atualizado');
};
$('#dDel').onclick = e => {
  const b = e.currentTarget;
  if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Clique de novo para excluir'; return; }
  docs.splice(docs.indexOf(editing), 1);
  $('#docDlg').close(); docsPage(); toast('Documento excluído');
};
// Arrastar um arquivo para a página já abre o cadastro; fora dela, impede o navegador de abrir o arquivo.
addEventListener('dragover', e => e.preventDefault());
addEventListener('drop', e => {
  e.preventDefault();
  const f = e.dataTransfer.files[0];
  if (!f || !user || current !== 'documentos' || $('#viewDlg').open) return;
  if ($('#docDlg').open) setFile(f); else openDoc(null, f);
});

/* ---------- lançamentos, contas e pendências ---------- */
const KINDS = {
  gasto: { table: 'lancamentos', list: 'moves' }, entrada: { table: 'lancamentos', list: 'moves' },
  conta: { table: 'contas', list: 'bills' }, pendencia: { table: 'pendencias', list: 'todos' }
};
const CATEGORIES = ['Apartamento', 'Moto', 'Energia', 'Água', 'Internet e celular', 'Assinaturas', 'Cartão de Crédito', 'Mercado', 'Lazer', 'Saúde', 'Transporte', 'Casamento', 'Salário'];
const dlg = $('#dlg');
let kind = 'gasto', item = null;
const inputMoney = n => n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
// "1.234,56", "1.234" e "12.50" são aceitos; devolve null se não for um valor.
function readMoney(text) {
  const raw = text.trim().replace(/^R\$\s*/, ''), dot = /^-?\d+\.\d{1,2}$/.test(raw);
  if (!dot && !/^-?(\d{1,3}(\.\d{3})+|\d+)(,\d{1,2})?$/.test(raw)) return null;
  const n = dot ? +raw : +raw.replace(/\./g, '').replace(',', '.');
  return Math.abs(n) < 1e10 ? n : null;
}
const picked1 = name => { const e = $(`#newForm [name=${name}]:checked`); return e ? e.value : ''; };
const pick = (name, value) => { $(`#newForm [name=${name}][value=${value}]`).checked = true; };
// Mostra só os campos que fazem sentido para o que está sendo criado ou editado.
function formState() {
  const todo = kind === 'pendencia', income = picked1('kind') === 'entrada', freq = item ? '' : picked1('freq'), linked = item && item.fixa_id, ahead = linked && picked1('scope') === 'prox';
  $('#dlgT').textContent = item ? 'Editar' : todo ? 'Nova pendência' : 'Novo';
  $('#nKind').hidden = todo || !!item;
  $('#nFreq').hidden = todo || !!item;
  $('#nScope').hidden = !linked;
  $('#nMoney').hidden = $('#nWho').hidden = $('#nCatBox').hidden = todo; $('#nMore').hidden = !todo;
  $('#nDesc').maxLength = todo ? 120 : 80; $('#nDesc').placeholder = todo ? 'Ex.: Agendar revisão do carro' : income ? 'Ex.: Salário' : 'Ex.: Condomínio';
  const split = todo || income ? 'nao' : $('#nSplit').value;
  $('#nSplitBox').hidden = todo || income; $('#nMomBox').hidden = split !== 'fixo'; $('#nCardBox').hidden = split === 'nao';
  $('#nVarBox').hidden = !(freq === 'mes' || (ahead && !plan(item)?.parcelas));
  $('#nNextBox').hidden = todo || !income || !(freq === 'mes' || (item && kind === 'conta'));
  $('#nPaidBox').hidden = !!item || todo || freq !== 'uma';
  $('#nParts').hidden = freq !== 'parcela';
  $('#nValL').textContent = freq === 'parcela' ? 'Valor da parcela (R$)' : 'Valor (R$)';
  $('#nDayL').textContent = freq && freq !== 'uma' ? 'Primeiro vencimento' : kind === 'conta' || !$('#nPaid').checked && !item ? 'Vencimento' : 'Data';
  $('#nPaidL').textContent = income ? 'Já recebi' : 'Já foi pago';
  $('#nWho legend').textContent = income ? 'Quem recebe?' : 'Quem paga?';
  if (item) $('#nDel').textContent = !linked ? 'Excluir' : ahead ? 'Encerrar deste mês em diante' : 'Excluir só deste mês';
  delete $('#nDel').dataset.sure;
}
function openItem(k, x = null, key = monthKey()) {
  kind = k; item = x;
  $('#newForm').reset(); $('#nErr').textContent = '';
  $('#catList').innerHTML = [...new Set([...CATEGORIES, ...data.bills.map(b => b.categoria), ...data.moves.map(m => m.categoria)])].filter(Boolean).sort((a, b) => a.localeCompare(b, 'pt-BR')).map(c => `<option value="${esc(c)}">`).join('');
  pick('kind', x ? x.tipo || 'gasto' : k === 'entrada' ? 'entrada' : 'gasto');
  pick('freq', 'uma'); pick('scope', 'este'); pick('who', x && x.quem || (NAMES[fin.who] ? fin.who : user));
  $('#nPaid').checked = k !== 'conta';
  $('#nDesc').value = x ? x.descricao || x.texto : '';
  $('#nDet').value = x ? x.detalhe || '' : '';
  $('#nCat').value = x ? x.categoria || '' : '';
  $('#nVal').value = x && x.valor ? inputMoney(x.valor) : '';
  $('#nDay').value = x ? x.dia || x.vencimento || '' : k === 'conta' ? '' : key === monthKey() ? today() : key + '-01';
  $('#nSplit').value = x && x.divisao || 'nao'; $('#nMom').value = x && x.mae ? inputMoney(x.mae) : ''; $('#nCard').checked = !!(x && x.no_cartao); $('#nNext').checked = !!(x && x.mes_seguinte);
  $('#nVar').checked = !!(x && plan(x)?.variavel);
  $('#nDel').hidden = !x;
  formState();
  dlg.showModal(); $('#nDesc').focus();
}
document.querySelectorAll('#newForm [name=kind], #newForm [name=freq], #newForm [name=scope], #nPaid, #nSplit').forEach(e => e.onchange = formState);
$('#newForm').onsubmit = async e => {
  e.preventDefault();
  const b = $('#newForm .btn'); if (b.disabled) return;
  const bad = (text, i) => { $('#nErr').textContent = text; i.focus(); };
  const text = $('#nDesc').value.trim(), it = item; let go;
  if (!text) return bad('Escreva o que é.', $('#nDesc'));
  if (kind === 'pendencia') {
    const row = { texto: text, detalhe: $('#nDet').value.trim() }, t = db.from('pendencias');
    go = async () => ok(await (it ? t.update(row).eq('id', it.id) : t.insert(row)).select('id').single());
  } else {
    const tipo = picked1('kind'), valor = readMoney($('#nVal').value), day = $('#nDay').value, freq = picked1('freq');
    if (!(valor > 0)) return bad('Digite um valor maior que zero, como 85,90.', $('#nVal'));
    if (!day) return bad('Preencha a data.', $('#nDay'));
    const row = { tipo, descricao: text, valor, quem: picked1('who'), categoria: $('#nCat').value.trim(), divisao: tipo === 'gasto' ? $('#nSplit').value : 'nao' }, late = !$('#nNextBox').hidden && $('#nNext').checked, first = addMonths(day.slice(0, 7), +late) + '-01', on = { mes_seguinte: late };
    row.mae = row.divisao === 'fixo' ? readMoney($('#nMom').value) : 0; row.no_cartao = row.divisao !== 'nao' && $('#nCard').checked;
    if (row.divisao === 'fixo' && !(row.mae > 0 && row.mae <= valor)) return bad('Confira quanto a mãe paga: até o valor da conta.', $('#nMom'));
    if (it && it.fixa_id) {
      if (first !== it.mes) return bad(`Escolha um dia de ${monthTitle(addMonths(it.mes.slice(0, 7), -late))}.`, $('#nDay'));
      go = async () => {
        if (picked1('scope') === 'prox') ok(await db.from('fixas').update({ ...row, ...on, dia: +day.slice(8), variavel: $('#nVar').checked, vale_desde: it.mes }).eq('id', it.fixa_id).select('id').single());
        ok(await db.from('contas').update({ ...row, ...on, vencimento: day, confirmado: true }).eq('id', it.id).select('id').single());
      };
    } else if (it) go = async () => ok(await db.from(KINDS[kind].table).update({ ...row, ...(kind === 'conta' ? on : {}), [kind === 'conta' ? 'vencimento' : 'dia']: day }).eq('id', it.id).select('id').single());
    else if (freq === 'uma') go = async () => ok(await ($('#nPaid').checked ? db.from('lancamentos').insert({ ...row, dia: day }) : db.from('contas').insert({ ...row, vencimento: day })).select('id').single());
    else {
      if (first.slice(0, 7) < addMonths(monthKey(), -1)) return bad('Comece no mês passado ou depois.', $('#nDay'));
      const now = +$('#nNow').value, total = +$('#nTotal').value, parts = freq === 'parcela';
      if (parts && !(Number.isInteger(now) && Number.isInteger(total) && now >= 1 && total >= now && total <= 480)) return bad('Confira as parcelas, como 3 de 10.', $('#nNow'));
      go = async () => {
        ok(await db.from('fixas').insert({ ...row, ...on, dia: +day.slice(8), inicio: first, vale_desde: first, variavel: !parts && $('#nVar').checked, fim: parts ? addMonths(first.slice(0, 7), total - now) + '-01' : null, parcelas: parts ? total : null }).select('id').single());
        if (first.slice(0, 7) < monthKey()) ok(await db.rpc('gerar_mes', { alvo: first }));
      };
    }
  }
  $('#nErr').textContent = ''; b.disabled = true;
  // A janela só fecha quando o banco confirma, para não perder o que foi digitado.
  try { await go(); }
  catch (x) { if (x.gone) fail(x); else $('#nErr').textContent = x.message; return; }
  finally { b.disabled = false; }
  if (!user) return;
  dlg.close(); toast(it ? 'Alteração salva' : 'Adicionado');
  refresh();
};
$('#nDel').onclick = async e => {
  const b = e.currentTarget, it = item;
  if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Clique de novo para confirmar'; return; }
  b.disabled = true;
  const prev = it.fixa_id && addMonths(it.mes.slice(0, 7), -1) + '-01';
  // Encerrar mantém o que já foi pago, inclusive o deste mês.
  const q = !it.fixa_id ? db.from(KINDS[kind].table).delete().eq('id', it.id)
    : picked1('scope') === 'prox' ? db.from('fixas').update({ fim: it.pago_em ? it.mes : prev, parcelas: null, vale_desde: addMonths(it.mes.slice(0, 7), 1) + '-01' }).eq('id', it.fixa_id).select('id').single()
    : db.from('contas').update({ pulada: true }).eq('id', it.id).select('id').single();
  if (await save(q, 'Pronto, excluído')) dlg.close();
  b.disabled = false;
};

/* ---------- enxoval e reforma ---------- */
const HOME = { enxoval: () => shopPage(), reforma: () => worksPage() };
let home = {};
const hm = { tab: 'falta', room: '', x: null, r: null, photo: null };
async function homePage(id) {
  if (!home[id]) $('#page').innerHTML = `<div class="docs"><div class="hello"><h1>${PAGES[id][0]}</h1></div><p class="none">Abrindo...</p></div>`;
  try { const files = id === 'reforma' ? ok(await db.from('reforma_arquivos').select('id,reforma_id,nome,tamanho').order('criado_em')) : home.files; home[id] = await all(id, 'criado_em'); home.files = files; }
  catch (e) { if (user) { fail(e); if (user && current === id && !home[id]) $('.none').textContent = 'Não consegui abrir. Tente de novo em instantes.'; } return; }
  if (user && current === id) HOME[id]();
}
// Fecha a janela só depois que o banco confirma, para não perder o que foi digitado.
async function homeSave(box, id, query, text) {
  const b = $('.btn.main[type=submit]', box), err = $('.err', box);
  if (b.disabled) return; b.disabled = true; err.textContent = '';
  try { ok(await query); } catch (e) { if (e.gone) fail(e); else err.textContent = e.message; return; } finally { b.disabled = false; }
  if (!user) return;
  box.close(); toast(text); if (current === id) homePage(id);
}
const askTwice = (b, go) => { if (b.dataset.sure) return go(); b.dataset.sure = 1; b.textContent = 'Clique de novo para confirmar'; };
const resetDel = (b, show, text) => { b.hidden = !show; b.textContent = text; delete b.dataset.sure; };
const safeLink = s => { try { const u = new URL(s); return /^https?:$/.test(u.protocol) ? u.href : ''; } catch { return ''; } };

/* enxoval */
const ROOMS = ['Cozinha', 'Sala', 'Banheiro', 'Lavanderia', 'Quarto', 'Escritório'];
const bestPrice = x => x.precos.reduce((b, p) => !b || +p.valor < +b.valor ? p : b, null);
const store = p => { const u = p.link && safeLink(p.link); return u ? `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(p.loja)}</a>` : `<span>${esc(p.loja)}</span>`; };
function shopPage() {
  const all = home.enxoval, need = all.filter(x => !x.comprado), got = all.filter(x => x.comprado), noPrice = need.filter(x => !x.precos.length).length;
  const cost = cents(need.reduce((t, x) => t + (bestPrice(x) ? +bestPrice(x).valor * x.quantidade : 0), 0)), paid = cents(got.reduce((t, x) => t + +(x.valor_pago || 0), 0));
  const place = r => { const i = ROOMS.indexOf(r); return i >= 0 ? i : !r || r === 'Outros' ? 99 : 50; };
  const rooms = [...new Set(all.map(x => x.comodo).filter(Boolean))].sort((a, b) => place(a) - place(b) || a.localeCompare(b, 'pt-BR'));
  if (!rooms.includes(hm.room)) hm.room = '';
  const tabs = { falta: ['Falta comprar', need], comprado: ['Já compramos', got], todos: ['Todos', all] }, list = tabs[hm.tab][1].filter(x => !hm.room || x.comodo === hm.room).sort((a, b) => a.comprado - b.comprado || a.nome.localeCompare(b.nome, 'pt-BR'));
  const line = x => {
    const best = bestPrice(x), n = x.quantidade, got = x.comprado;
    const [price, side] = got ? [x.valor_pago === null ? '<span class="dimmed">Sem valor</span>' : money(+x.valor_pago), [x.comprado_onde && esc(x.comprado_onde), x.comprado_em && 'em ' + shortDay(x.comprado_em)].filter(Boolean).join(', ')]
      : best ? [money(cents(best.valor * n)), `${n > 1 ? `${money(+best.valor)} cada, ` : ''}${esc(best.loja)}`] : ['<span class="dimmed">Sem preço</span>', ''];
    return `<li class="thing${got ? ' got' : ''}">${tickBox(`data-got="${x.id}"`, !!got, `Comprado: ${x.nome}`)}<button type="button" data-item="${x.id}"><span class="shot">${x.foto ? `<img src="${esc(x.foto)}" alt="">` : icon('foto')}</span>
      <span class="tx"><strong>${esc(x.nome)}</strong>${n > 1 ? `<small>${n} unidades</small>` : ''}</span><span class="chip ${got ? 'ok' : 'wait'}">${got ? 'Comprado' : 'Falta comprar'}</span>
      <span class="cost"><b>${price}</b><small>${side}</small></span>${icon('chev')}</button></li>`;
  };
  const group = r => { const mine = list.filter(x => x.comodo === r), every = all.filter(x => x.comodo === r); return mine.length ? `<section class="block things"><header><h2>${esc(r || 'Sem cômodo')}</h2><span>${every.filter(x => x.comprado).length} de ${every.length} comprados</span></header><ul>${mine.map(line).join('')}</ul></section>` : ''; };
  $('#page').innerHTML = `<div class="docs"><div class="hello"><h1>Enxoval</h1><div class="acts"><button class="btn main" type="button" id="xAdd">${icon('plus')} Novo item</button></div></div>
    <div class="tri"><div class="stat"><p>${icon('relogio')}Falta comprar</p><div class="num">${money(cost)}</div><small>${!need.length ? 'Nada na lista' : noPrice === need.length ? `${plural(noPrice, 'item', 'itens')} sem preço` : `${plural(need.length, 'item', 'itens')} pelo menor preço${noPrice ? `, ${noPrice} sem preço` : ''}`}</small></div>
      <div class="stat ok"><p>${icon('check')}Já compramos</p><div class="num">${money(paid)}</div><small>${plural(got.length, 'item', 'itens')}</small></div>
      <div class="stat"><p>${icon('enxoval')}Enxoval completo</p><div class="num">${all.length ? Math.round(got.length / all.length * 100) : 0}%</div><div class="done" aria-hidden="true"><i style="width:${all.length ? got.length / all.length * 100 : 0}%"></i></div><small>${got.length} de ${plural(all.length, 'item', 'itens')}</small></div></div>
    <div class="filters"><div class="tabs" role="group" aria-label="Mostrar">${Object.entries(tabs).map(([k, [t, l]]) => `<button type="button" data-tab="${k}" aria-pressed="${hm.tab === k}">${t}<span>${l.length}</span></button>`).join('')}</div>
      ${rooms.length > 1 ? `<div class="rooms" role="group" aria-label="Cômodo">${['', ...rooms].map(r => `<button type="button" data-in="${esc(r)}" aria-pressed="${hm.room === r}">${esc(r || 'Todos os cômodos')}</button>`).join('')}</div>` : ''}</div>
    ${list.length ? [...rooms, ''].map(group).join('') : `<p class="block none">${all.length ? 'Nenhum item aqui.' : 'O enxoval ainda está vazio. Clique em Novo item para começar.'}</p>`}</div>`;
  $('#xAdd').onclick = () => openShop();
  const each = (s, fn) => document.querySelectorAll('#page ' + s).forEach(b => b.onclick = () => fn(b)), find = id => all.find(x => x.id === id);
  each('[data-tab]', b => { hm.tab = b.dataset.tab; shopPage(); $(`[data-tab=${hm.tab}]`).focus(); });
  each('[data-in]', b => { hm.room = b.dataset.in; shopPage(); });
  each('[data-item]', b => showItem(find(b.dataset.item)));
  document.querySelectorAll('#page [data-got]').forEach(i => i.onchange = () => { i.disabled = true; gotIt(find(i.dataset.got), i.checked); });
}
// O tique grava na hora; em seguida a janela pergunta quanto foi e onde, e pode ser fechada sem responder.
async function gotIt(x, on) {
  try { ok(await db.from('enxoval').update({ comprado: on, comprado_em: on ? today() : null }).eq('id', x.id).select('id').single()); } catch (e) { if (user) { fail(e); if (user && current === 'enxoval') shopPage(); } return; }
  if (!user) return;
  $('#itemDlg').close(); toast(on ? 'Marcado como comprado' : 'Voltou para falta comprar');
  await homePage('enxoval');
  const now = home.enxoval && home.enxoval.find(i => i.id === x.id);
  if (on && user && current === 'enxoval' && now && now.valor_pago === null && !document.querySelector('dialog[open]')) openShop(now, true);
}
function showItem(x) {
  const best = bestPrice(x), n = x.quantidade, got = x.comprado, prices = [...x.precos].sort((a, b) => a.valor - b.valor), full = d => toDate(d).toLocaleDateString('pt-BR');
  const facts = [...(got ? [['Valor pago', x.valor_pago === null ? 'Não informado' : money(+x.valor_pago)], ['Onde compramos', esc(x.comprado_onde || 'Não informado')], ['Data da compra', x.comprado_em ? full(x.comprado_em) : 'Não informada']]
    : [['Menor preço', best ? `${money(+best.valor)}${n > 1 ? ' cada' : ''}` : 'Nenhum anotado'], ...(best && n > 1 ? [['Total', money(cents(best.valor * n))]] : [])]), ['Cômodo', esc(x.comodo)], ['Quantidade', n], ['Observação', esc(x.observacao)]].filter(f => f[1]);
  $('#itemT').textContent = x.nome;
  $('#itemBox').innerHTML = `<div class="shot">${x.foto ? `<img src="${esc(x.foto)}" alt="Foto de ${esc(x.nome)}">` : icon('foto')}</div><span class="chip ${got ? 'ok' : 'wait'}">${got ? 'Comprado' : 'Falta comprar'}</span>
    <dl>${facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>
    ${prices.length ? `<h3>Preços encontrados</h3><ul>${prices.map((p, i) => `<li><span>${store(p)}<small>Visto em ${full(p.visto_em)}</small></span><b class="${i ? '' : 'min'}">${money(+p.valor)}</b></li>`).join('')}</ul>` : ''}
    <div class="two"><button class="btn line" type="button" id="iGot">${got ? 'Ainda falta comprar' : `${icon('check')} Já compramos`}</button><button class="btn main" type="button" id="iEdit">${icon('edit')} Editar</button></div>`;
  $('#iGot').onclick = e => { e.currentTarget.disabled = true; gotIt(x, !got); };
  $('#iEdit').onclick = () => { $('#itemDlg').close(); openShop(x); };
  $('#itemDlg').showModal(); $('#iEdit').focus();
}
const priceRow = (p = {}) => { const d = document.createElement('div'); d.className = 'price'; d.dataset.seen = p.visto_em || today();
  d.innerHTML = `<input data-p="loja" maxlength="60" placeholder="Loja" aria-label="Loja" value="${esc(p.loja || '')}"><input data-p="valor" inputmode="decimal" placeholder="0,00" aria-label="Preço de cada um, em reais" value="${p.valor ? inputMoney(+p.valor) : ''}"><button class="icon" type="button" aria-label="Tirar este preço">${icon('x')}</button><input data-p="link" class="lk" maxlength="1000" inputmode="url" placeholder="Link do produto (opcional)" aria-label="Link do produto" value="${esc(p.link || '')}">`;
  $('.icon', d).onclick = () => { d.remove(); if (!$('.price', $('#xPrices'))) $('#xPrices').append(priceRow()); };
  return d; };
function showShot() { $('#xShot').innerHTML = hm.photo ? `<img src="${esc(hm.photo)}" alt="">` : icon('foto'); $('#xPhotoT').textContent = hm.photo ? 'Trocar foto' : 'Escolher foto'; $('#xNoPhoto').hidden = !hm.photo; }
const buyState = () => { $('#xBuy').hidden = !$('#xGot').checked; };
function openShop(x = null, buying = false) {
  hm.x = x; hm.photo = x ? x.foto : null;
  $('#shopForm').reset(); $('#xErr').textContent = '';
  $('#shopT').textContent = buying ? 'Quanto foi?' : x ? 'Editar item' : 'Novo item';
  $('#xRooms').innerHTML = [...new Set([...ROOMS, ...home.enxoval.map(i => i.comodo)])].filter(Boolean).map(c => `<option value="${esc(c)}">`).join('');
  $('#xName').value = x ? x.nome : ''; $('#xRoom').value = x ? x.comodo : hm.room; $('#xQty').value = x ? x.quantidade : 1; $('#xObs').value = x ? x.observacao : '';
  $('#xPrices').replaceChildren(...(x && x.precos.length ? x.precos : [{}]).map(priceRow));
  $('#xGot').checked = buying || !!(x && x.comprado);
  const best = x && bestPrice(x);
  $('#xPaid').value = x && x.valor_pago !== null ? inputMoney(+x.valor_pago) : buying && best ? inputMoney(best.valor * x.quantidade) : '';
  $('#xDay').value = x && x.comprado_em || (x && x.comprado ? '' : today());
  $('#xWhere').value = x && x.comprado_onde || (buying && best ? best.loja : '');
  resetDel($('#xDel'), x && !buying, 'Excluir item'); showShot(); buyState();
  $('#shopDlg').showModal(); (buying ? $('#xPaid') : $('#xName')).focus(); if (buying) { $('#xBuy').scrollIntoView({ block: 'center' }); $('#xPaid').select(); }
}
// A foto é diminuída aqui mesmo; isso também descarta os dados escondidos do arquivo.
async function takePhoto(f) {
  if (!f) return;
  try {
    if (f.size > 20 * 1024 * 1024) throw 0;
    const img = await createImageBitmap(f), k = Math.min(1, 640 / Math.max(img.width, img.height)), c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, c.width, c.height);
    let q = .85, out = c.toDataURL('image/jpeg', q); while (out.length > 195000 && q > .3) out = c.toDataURL('image/jpeg', q -= .12);
    hm.photo = out; $('#xErr').textContent = ''; showShot();
  } catch { $('#xErr').textContent = 'Não consegui abrir essa foto. Use JPG, PNG ou WebP, até 20 MB.'; }
}
$('#xFile').onchange = e => { takePhoto(e.target.files[0]); e.target.value = ''; };
$('#shopDlg').addEventListener('paste', e => { const f = [...e.clipboardData.files].find(f => f.type.startsWith('image/')); if (f) { e.preventDefault(); takePhoto(f); } });
$('#xNoPhoto').onclick = () => { hm.photo = null; showShot(); };
$('#xMore').onclick = () => { if ($('#xPrices').children.length < 20) { const r = priceRow(); $('#xPrices').append(r); $('input', r).focus(); } };
$('#xGot').onchange = buyState;
$('#shopForm').onsubmit = e => {
  e.preventDefault();
  const bad = (t, i) => { $('#xErr').textContent = t; i.focus(); }, x = hm.x, nome = $('#xName').value.trim(), quantidade = +$('#xQty').value, precos = [];
  if (!nome) return bad('Escreva o nome do item.', $('#xName'));
  if (!Number.isInteger(quantidade) || quantidade < 1 || quantidade > 999) return bad('Confira a quantidade.', $('#xQty'));
  for (const r of $('#xPrices').children) {
    const i = k => $(`[data-p=${k}]`, r), loja = i('loja').value.trim(), v = i('valor').value.trim(), raw = i('link').value.trim();
    if (!loja && !v && !raw) continue;
    const valor = readMoney(v), link = raw ? safeLink(/^[a-z]+:/i.test(raw) ? raw : 'https://' + raw) : '';
    if (!(valor > 0)) return bad('Digite o preço, como 85,90.', i('valor'));
    if (raw && !link) return bad('Confira o link do produto.', i('link'));
    precos.push({ loja: loja || (link ? new URL(link).hostname.replace(/^www\./, '') : 'Loja'), valor, link, visto_em: r.dataset.seen });
  }
  const got = $('#xGot').checked, p = $('#xPaid').value.trim(), valor_pago = got && p ? readMoney(p) : null;
  if (got && p && !(valor_pago >= 0)) return bad('Confira quanto foi pago, como 85,90.', $('#xPaid'));
  const row = { nome, comodo: $('#xRoom').value.trim(), quantidade, foto: hm.photo, precos, observacao: $('#xObs').value.trim(), comprado: got, comprado_em: got && $('#xDay').value || null, valor_pago, comprado_onde: got && $('#xWhere').value.trim() || null };
  homeSave($('#shopDlg'), 'enxoval', (x ? db.from('enxoval').update(row).eq('id', x.id) : db.from('enxoval').insert(row)).select('id').single(), !x ? 'Item adicionado' : got && !x.comprado ? 'Marcado como comprado' : 'Alteração salva');
};
$('#xDel').onclick = e => askTwice(e.currentTarget, () => homeSave($('#shopDlg'), 'enxoval', db.from('enxoval').delete().eq('id', hm.x.id), 'Item excluído'));

/* reforma */
const WORK = { contratar: ['A contratar', 'wait'], contratado: ['Contratado', 'ok'], concluido: ['Concluído', 'ok'] };
const filesOf = x => (home.files || []).filter(f => f.reforma_id === x.id);
const fileLink = f => `<button class="txt" type="button" data-file="${f.id}" title="${esc(f.nome)}">${icon('documentos')}<span>${esc(f.nome)}</span></button>`;
// PDF e imagem abrem aqui; qualquer outro tipo só é baixado, para nada rodar dentro do site.
async function openFile(b) {
  if (b.disabled) return; b.disabled = true;
  try {
    const f = ok(await db.from('reforma_arquivos').select('nome,dados').eq('id', b.dataset.file).single()); if (!user) return;
    const raw = atob(f.dados), bytes = new Uint8Array(raw.length); for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
    if (TYPES[extOf({ name: f.nome })]) return showFile(f.nome, bytes, f.nome);
    const a = document.createElement('a'), url = URL.createObjectURL(new Blob([bytes], { type: 'application/octet-stream' }));
    a.href = url; a.download = f.nome; a.click(); setTimeout(() => URL.revokeObjectURL(url), 10000); toast('Arquivo baixado');
  } catch (e) { if (user) fail(e); } finally { b.disabled = false; }
}
let attach = null;
function pickFiles(id, b) { attach = { id, b }; $('#rFile').value = ''; $('#rFile').click(); }
const readFile = f => new Promise((yes, no) => { const r = new FileReader(); r.onload = () => yes(r.result.slice(r.result.indexOf(',') + 1)); r.onerror = () => no(Error('Não consegui ler o arquivo.')); r.readAsDataURL(f); });
$('#rFile').onchange = async e => {
  const list = [...e.target.files], { id, b } = attach || {}; if (!list.length || !id || b.disabled) return;
  const big = list.find(f => f.size > 10485760), none = list.find(f => !f.size);
  if (big || none) return toast(big ? `${big.name} passa de 10 MB.` : `${none.name} está vazio.`);
  b.disabled = true; const word = $('span', b) || b, was = word.textContent; word.textContent = 'Enviando...';
  let sent = 0;
  try {
    for (const f of list) {
      const ext = f.name.includes('.') ? '.' + f.name.split('.').pop().slice(0, 12) : '', nome = f.name.length > 150 ? f.name.slice(0, 150 - ext.length) + ext : f.name;
      const row = { reforma_id: id, nome, tamanho: f.size, dados: await readFile(f) }; if (!user) return;
      ok(await db.from('reforma_arquivos').insert(row).select('id').single()); sent++;
    }
    toast(sent > 1 ? 'Arquivos anexados' : 'Arquivo anexado');
  } catch (x) { if (user) fail(x.gone ? x : Error(`${sent ? 'Nem todos os arquivos foram enviados. ' : ''}${x.message}`)); }
  b.disabled = false; word.textContent = was;
  if (user && sent) filesChanged(id);
};
async function filesChanged(id) { await homePage('reforma'); if (user && $('#workDlg').open && hm.r && hm.r.id === id) workFiles(); }
function workFiles() {
  $('#rFiles').hidden = !hm.r; if (!hm.r) return;
  $('#rFileList').innerHTML = filesOf(hm.r).map(f => `<li>${fileLink(f)}<small>${size(f.tamanho)}</small><button class="txt" type="button" data-drop="${f.id}" aria-label="Excluir ${esc(f.nome)}">Excluir</button></li>`).join('');
  document.querySelectorAll('#rFileList [data-file]').forEach(b => b.onclick = () => openFile(b));
  document.querySelectorAll('#rFileList [data-drop]').forEach(b => b.onclick = async () => {
    if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Confirmar'; b.setAttribute('aria-label', 'Confirmar exclusão'); return; }
    b.disabled = true; const id = hm.r.id;
    try { ok(await db.from('reforma_arquivos').delete().eq('id', b.dataset.drop)); if (!user) return; toast('Arquivo excluído'); filesChanged(id); } catch (e) { if (user) fail(e); b.disabled = false; }
  });
}
$('#rAttach').onclick = e => pickFiles(hm.r.id, e.currentTarget);
function worksPage() {
  const all = home.reforma, hired = all.filter(x => x.situacao !== 'contratar'), next = all.filter(x => x.situacao === 'contratar');
  const add = (l, f) => cents(l.reduce((t, x) => t + f(x), 0)), val = x => +(x.valor || 0), total = add(hired, val), paid = add(hired, x => +x.pago), open = add(hired, x => Math.max(0, val(x) - x.pago)), est = add(next, val);
  const blank = l => l.filter(x => x.valor === null).length, lack = n => n ? `${n} sem valor` : '';
  const row = x => { const left = cents(val(x) - x.pago), facts = [x.quem_faz, x.contato].filter(Boolean).map(esc).join(', ');
    return `<li class="job"><div class="what">${esc(x.nome)}${x.onde ? `<small>${esc(x.onde)}</small>` : ''}${facts ? `<small>${facts}</small>` : ''}${x.data_prevista ? `<small>${x.situacao === 'concluido' ? 'Feito em' : 'Previsto para'} ${toDate(x.data_prevista).toLocaleDateString('pt-BR')}</small>` : ''}${x.forma_pagamento ? `<small>Pagamento: ${esc(x.forma_pagamento)}</small>` : ''}${x.observacao ? `<small>${esc(x.observacao)}</small>` : ''}
      <div class="files">${filesOf(x).map(fileLink).join('')}${x.situacao !== 'contratar' ? `<button class="txt add" type="button" data-attach="${x.id}">${icon('plus')}${filesOf(x).length ? 'Anexar outro' : 'Anexar contrato'}</button>` : ''}</div></div>
      <div class="end">${x.situacao === 'concluido' ? '<span class="chip ok">Concluído</span>' : ''}<b>${x.valor === null ? '<button class="txt" type="button" data-job="' + x.id + '">Informar valor</button>' : money(val(x))}</b>${x.valor !== null && x.situacao !== 'contratar' ? `<small class="${left > 0 ? 'owe' : 'paid'}">${left > 0 ? `Falta ${money(left)}` : 'Pago'}</small>` : +x.pago ? `<small>Pago ${money(+x.pago)}</small>` : ''}</div>
      <button class="icon" type="button" data-job="${x.id}" aria-label="Editar ${esc(x.nome)}">${icon('edit')}</button></li>`; };
  const box = (title, l, sumL, empty) => `<section class="block"><div class="jobs-h"><h2>${title}</h2><span>${l.length ? sumL : ''}</span></div>${l.length ? `<ul>${l.map(row).join('')}</ul>` : `<p class="none">${empty}</p>`}</section>`;
  const order = { contratado: 0, concluido: 1 };
  $('#page').innerHTML = `<div class="docs"><div class="hello"><h1>Reforma</h1><div class="acts"><button class="btn main" type="button" id="rAdd">${icon('plus')} Novo serviço</button></div></div>
    <div class="tri"><div class="stat"><p>${icon('reforma')}Contratado</p><div class="num">${money(total)}</div><small>${[plural(hired.length, 'serviço', 'serviços'), lack(blank(hired))].filter(Boolean).join(', ')}</small></div>
      <div class="stat ${open ? 'wait' : ''}"><p>${icon('relogio')}Falta pagar</p><div class="num">${money(open)}</div><small>Já pago ${money(paid)}</small></div>
      <div class="stat"><p>${icon('documentos')}Falta contratar</p><div class="num">${money(est)}</div><small>${next.length ? [plural(next.length, 'serviço', 'serviços'), lack(blank(next))].filter(Boolean).join(', ') : 'Nenhum serviço na lista'}</small></div></div>
    <div class="cols jobs">${box('Contratados', [...hired].sort((a, b) => order[a.situacao] - order[b.situacao]), money(total), 'Nenhum serviço contratado.')}${box('Falta contratar', next, money(est), 'Nada por aqui. Adicione o que vocês ainda vão contratar.')}</div></div>`;
  $('#rAdd').onclick = () => openWork();
  document.querySelectorAll('#page [data-attach]').forEach(b => b.onclick = () => pickFiles(b.dataset.attach, b));
  document.querySelectorAll('#page [data-file]').forEach(b => b.onclick = () => openFile(b));
  document.querySelectorAll('[data-job]').forEach(b => b.onclick = () => openWork(all.find(x => x.id === b.dataset.job), b.classList.contains('txt')));
}
function openWork(x = null, value = false) {
  hm.r = x; $('#workForm').reset(); $('#rErr').textContent = '';
  $('#workT').textContent = x ? 'Editar serviço' : 'Novo serviço';
  $(`#workForm [name=sit][value=${x ? x.situacao : 'contratar'}]`).checked = true;
  for (const [i, k] of [['rName', 'nome'], ['rWhere', 'onde'], ['rWho', 'quem_faz'], ['rTel', 'contato'], ['rDay', 'data_prevista'], ['rObs', 'observacao'], ['rPay', 'forma_pagamento']]) $('#' + i).value = x && x[k] || '';
  $('#rVal').value = x && x.valor !== null ? inputMoney(+x.valor) : ''; $('#rPaid').value = x && +x.pago ? inputMoney(+x.pago) : '';
  resetDel($('#rDel'), !!x, x && filesOf(x).length ? 'Excluir serviço e arquivos' : 'Excluir serviço'); workFiles();
  $('#workDlg').showModal(); $(value ? '#rVal' : '#rName').focus();
}
$('#workForm').onsubmit = e => {
  e.preventDefault();
  const bad = (t, i) => { $('#rErr').textContent = t; i.focus(); }, x = hm.r, nome = $('#rName').value.trim(), v = $('#rVal').value.trim(), p = $('#rPaid').value.trim(), valor = v ? readMoney(v) : null, pago = p ? readMoney(p) : 0;
  if (!nome) return bad('Escreva qual é o serviço.', $('#rName'));
  if (v && !(valor > 0)) return bad('Digite o valor, como 1.500,00.', $('#rVal'));
  if (!(pago >= 0)) return bad('Confira o valor já pago.', $('#rPaid'));
  if (valor !== null && pago > valor) return bad('O valor pago passou do valor do serviço.', $('#rPaid'));
  const row = { nome, onde: $('#rWhere').value.trim(), situacao: $('#workForm [name=sit]:checked').value, quem_faz: $('#rWho').value.trim(), contato: $('#rTel').value.trim(), valor, pago, forma_pagamento: $('#rPay').value.trim() || null, data_prevista: $('#rDay').value || null, observacao: $('#rObs').value.trim() };
  homeSave($('#workDlg'), 'reforma', (x ? db.from('reforma').update(row).eq('id', x.id) : db.from('reforma').insert(row)).select('id').single(), x ? 'Alteração salva' : 'Serviço adicionado');
};
$('#rDel').onclick = e => askTwice(e.currentTarget, () => homeSave($('#workDlg'), 'reforma', db.from('reforma').delete().eq('id', hm.r.id), 'Serviço excluído'));

/* ---------- valores gerais ---------- */
const ADJ = ['saldo_inicial', 'limite_mensal', 'reserva_atual', 'reserva_meta', 'guardar_victor', 'guardar_amanda'];
function openAdjust() {
  $('#aErr').textContent = '';
  ADJ.forEach(k => { $('#' + k).value = inputMoney(k === 'saldo_inicial' ? balance() : data.set[k]); });
  $('#adjDlg').showModal(); $('#saldo_inicial').select();
}
$('#adjForm').onsubmit = async e => {
  e.preventDefault();
  const b = $('#adjForm .btn'); if (b.disabled) return;
  const row = {};
  for (const k of ADJ) {
    row[k] = readMoney($('#' + k).value || '0');
    if (row[k] === null || (k !== 'saldo_inicial' && row[k] < 0)) { $('#aErr').textContent = 'Confira o valor, como 1.500,00.'; $('#' + k).focus(); return; }
  }
  // A pessoa informa o saldo de hoje; guardamos o de antes do primeiro lançamento.
  row.saldo_inicial = cents(row.saldo_inicial - balance() + data.set.saldo_inicial);
  b.disabled = true; $('#aErr').textContent = '';
  try { ok(await db.from('ajustes').update(row).eq('id', true).select('id').single()); $('#adjDlg').close(); toast('Valores atualizados'); refresh(); }
  catch (x) { if (x.gone) fail(x); else $('#aErr').textContent = x.message; }
  finally { b.disabled = false; }
};

let toastTimer;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('on'), 2600); }

/* ---------- abertura ---------- */
(async () => {
  if (top !== self) return;   // não funciona dentro de outra página, para ninguém capturar cliques
  document.documentElement.dataset.user = localStorage.getItem('va_cor') === 'amanda' ? 'amanda' : 'victor';
  try {
    const { session } = ok(await db.auth.getSession());
    if (!session) return signedOut('');
    if (ok(await db.auth.mfa.getAuthenticatorAssuranceLevel()).currentLevel !== 'aal2') return lock('');
    await enter();
  } catch (e) { signedOut(e.message); }
})();
}
