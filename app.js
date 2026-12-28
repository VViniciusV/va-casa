{
// Login, segundo fator e dados ficam no Supabase; as regras de acesso estão em supabase/01_tabelas.sql.
// Documentos ainda são exemplos em memória.
const $ = (s, el = document) => el.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const brl = n => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const money = n => `<span class="money">${brl(n)}</span>`;
const icon = id => `<svg aria-hidden="true"><use href="#i-${id}"/></svg>`;
const NAMES = { victor: 'Victor', amanda: 'Amanda' };

/* ---------- datas: no banco são "2026-12-28", sempre no fuso de quem usa ---------- */
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const today = () => iso(new Date());
const toDate = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const dayMonth = s => toDate(s).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' });
const monthName = d => d.toLocaleDateString('pt-BR', { month: 'long' });
const cap = s => s[0].toUpperCase() + s.slice(1);

const PAGES = {
  inicio: ['Início'],
  financas: ['Finanças', 'Tudo o que entra e sai, de cada um e do casal.', [['Lançamentos', 'Entradas e gastos com filtros'], ['Contas fixas', 'Vencimentos e recorrências'], ['Metas', 'Reserva, viagens e casamento'], ['Divisão', 'Quanto cada um pagou no mês']]],
  apartamento: ['Apartamento', 'O lar de vocês, das contas à manutenção.', [['Contas', 'Condomínio, energia, água e internet'], ['Contrato', 'Parcelas, prazos e arquivos'], ['Manutenção', 'O que foi feito e o que falta'], ['Compras', 'Móveis e itens para a casa']]],
  veiculos: ['Veículos', 'Custos, prazos e histórico de cada veículo.', [['Impostos', 'IPVA e licenciamento'], ['Seguro', 'Apólice, contato e renovação'], ['Revisões', 'Histórico e próxima data'], ['Gastos', 'Combustível e oficina']]],
  documentos: ['Documentos', 'Arquivos por pessoa, com aviso antes de vencer.', [['Do Victor', 'Pessoais e profissionais'], ['Da Amanda', 'Pessoais e profissionais'], ['Do casal', 'Contratos e certidões'], ['Validades', 'O que vence nos próximos meses']]],
  senhas: ['Senhas', 'Área protegida, com nova autenticação para abrir.', [['Cofre do casal', 'Acessos que os dois usam'], ['Individuais', 'O que é só de cada um'], ['Segurança', 'Senhas fracas ou repetidas'], ['Histórico', 'Quem abriu e quando']]],
  casamento: ['Casamento', 'Do orçamento ao grande dia.', [['Orçamento', 'Previsto, pago e a pagar'], ['Convidados', 'Lista e confirmações'], ['Fornecedores', 'Contatos e contratos'], ['Tarefas', 'O que falta, mês a mês']]],
  config: ['Segurança']
};

let user = null, current = 'inicio', asTable = false, idle = null;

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
  localStorage.setItem('va_ativo', Date.now());
  document.documentElement.dataset.user = user;
  $('#login').hidden = true;
  $('#app').hidden = false;
  $('#meName').textContent = NAMES[user];
  $('#meLetter').textContent = NAMES[user][0];
  step('senha');
  go('inicio');
  watch();
  listen();
}
function signedOut(text) {
  clearTimeout(idle);
  user = null; enrolling = null; data = null;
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

const IDLE = 5 * 60 * 1000;
function watch() {
  clearTimeout(idle);
  const left = IDLE - (Date.now() - Number(localStorage.getItem('va_ativo') || 0));
  if (left <= 0) lock('Bloqueado por inatividade.'); else idle = setTimeout(watch, left + 50);
}
function wake() {
  if (!user) return;
  const now = Date.now(), last = Number(localStorage.getItem('va_ativo') || 0);
  if (now - last > IDLE) return watch();          // o computador dormiu: bloqueia em vez de renovar
  if (now - last > 1000) localStorage.setItem('va_ativo', now);
}
['pointermove', 'keydown', 'wheel'].forEach(e => addEventListener(e, wake, { passive: true }));
document.addEventListener('visibilitychange', () => { if (user && !document.hidden) { watch(); if (user) refresh(); } });
$('#lock').onclick = lock;

/* ---------- dados do casal ---------- */
let data = null;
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
  const [moves, bills, todos, set] = await Promise.all([all('lancamentos', 'dia'), all('contas', 'vencimento'), all('pendencias', 'criado_em'), db.from('ajustes').select('*').single().then(ok)]);
  const next = { moves, bills, todos, set }, changed = JSON.stringify(next) !== JSON.stringify(data);
  data = next;
  return changed;
}
async function refresh() {
  try { if (await load() && user && current === 'inicio') home(); }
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
  try { ok(await query); await load(); if (user) { if (current === 'inicio') home(); toast(text); } return true; }
  catch (e) { if (user) { if (!e.gone && current === 'inicio') home(); fail(e); } return false; }
}

/* ---------- navegação ---------- */
$('#nav').innerHTML = Object.entries(PAGES).map(([id, p]) => `<button type="button" data-go="${id}">${icon(id)}${p[0]}</button>`).join('');
document.addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (b) go(b.dataset.go); });

function go(id) {
  current = id;
  $('#today').textContent = new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
  document.querySelectorAll('#nav button').forEach(b => b.dataset.go === id ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
  document.title = `${PAGES[id][0]} | V&A`;
  if (id === 'inicio') home();
  else if (id === 'documentos') docsPage();
  else if (id === 'config') securityPage();
  else {
    const [title, text, items] = PAGES[id];
    $('#page').innerHTML = `<div class="next"><h1>${title}</h1><p>${text} Esta tela ainda será desenhada; esta é a estrutura proposta.</p>
      <div class="grid">${items.map(([h, p]) => `<section class="cell"><h2>${h}</h2><p>${p}</p></section>`).join('')}</div></div>`;
  }
  scrollTo(0, 0);
  $('#page').focus({ preventScroll: true });
}

$('#hide').onclick = e => {
  const off = $('#app').classList.toggle('off');
  e.currentTarget.setAttribute('aria-pressed', off);
  $('span', e.currentTarget).textContent = off ? 'Mostrar valores' : 'Ocultar valores';
  if (current === 'inicio') home();
};

/* ---------- início ---------- */
// Conta paga também é gasto, no dia em que foi paga.
const allSpent = () => [
  ...data.moves.filter(m => m.tipo === 'gasto').map(m => ({ ...m, kind: 'gasto' })),
  ...data.bills.filter(b => b.pago_em).map(b => ({ ...b, dia: b.pago_em, kind: 'conta' }))
].sort((a, b) => a.dia < b.dia ? -1 : a.dia > b.dia ? 1 : 0);
const sum = (list, who) => list.reduce((t, x) => t + (!who || x.quem === who ? x.valor : 0), 0);
const running = (list, days) => { let t = 0; return Array.from({ length: days }, (_, i) => t += sum(list.filter(x => +x.dia.slice(8) === i + 1))); };
function month(back = 0) {
  const n = new Date(), d = new Date(n.getFullYear(), n.getMonth() - back, 1);
  return { key: iso(d).slice(0, 7), name: monthName(d), days: new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate() };
}
const inMonth = (list, m) => list.filter(x => x.dia.startsWith(m.key));

function home() {
  const m = month(), old = month(1), spent = allSpent(), list = inMonth(spent, m), incomes = data.moves.filter(x => x.tipo === 'entrada').map(x => ({ ...x, kind: 'entrada' })), got = inMonth(incomes, m);
  const out = sum(list), v = sum(list, 'victor'), a = sum(list, 'amanda'), s = data.set;
  const pv = out ? Math.round(v / out * 100) : 0, left = s.limite_mensal - out, goal = s.reserva_meta ? Math.round(s.reserva_atual / s.reserva_meta * 100) : 0;
  const h = new Date().getHours(), hi = h < 5 || h >= 18 ? 'Boa noite' : h < 12 ? 'Bom dia' : 'Boa tarde';
  const bills = data.bills.filter(b => !b.pago_em || b.pago_em === today()), todos = [...data.todos.filter(t => !t.feita), ...data.todos.filter(t => t.feita).slice(-3)];
  const edit = (kind, x, name) => `<button class="icon" type="button" data-edit-kind="${kind}" data-id="${x.id}" aria-label="Editar ${esc(name)}">${icon('edit')}</button>`;
  const check = (kind, x, on, name, body) => `<li><label class="row"><input type="checkbox" data-${kind}="${x.id}" ${on ? 'checked' : ''}><span class="box">${icon('check')}</span>${body}</label>${edit(kind, x, name)}</li>`;
  const table = [...list, ...got].sort((x, y) => x.dia < y.dia ? 1 : x.dia > y.dia ? -1 : 0);

  $('#page').innerHTML = `
  <div class="hello"><h1>${hi}, ${NAMES[user]}</h1><div class="acts"><button class="btn line" id="adj" type="button">Ajustar valores</button><button class="btn main" id="add" type="button">${icon('plus')} Novo lançamento</button></div></div>
  <div class="grid">
    <section class="cell k hot"><p>Saldo do casal</p><div class="num">${money(s.saldo_inicial + sum(incomes) - sum(spent))}</div><small>Contas dos dois somadas</small></section>
    <section class="cell k"><p>Entrou em ${m.name}</p><div class="num">${money(sum(got))}</div><small>${got.length} ${got.length === 1 ? 'entrada' : 'entradas'}</small></section>
    <section class="cell k"><p>Saiu em ${m.name}</p><div class="num">${money(out)}</div><small>${!s.limite_mensal ? 'Sem limite definido' : left >= 0 ? `Restam ${money(left)} do limite` : `${money(-left)} acima do limite`}</small></section>
    <section class="cell k"><p>Reserva do casamento</p><div class="num">${money(s.reserva_atual)}</div><div class="meter"><i style="width:${Math.min(100, goal)}%"></i></div><small>${s.reserva_meta ? `${goal}% de ${money(s.reserva_meta)}` : 'Sem meta definida'}</small></section>

    <section class="cell w8"><div class="head"><h2>Gastos no mês</h2>
      <span class="key"><i></i>${cap(m.name)}</span><span class="key old"><i></i>${cap(old.name)}</span>
      <button class="txt" id="view" type="button">${asTable ? 'Ver gráfico' : 'Ver lista'}</button></div>
      ${!asTable ? '<div class="plot" id="plot"></div>' : !table.length ? '<p class="none">Nenhum lançamento neste mês.</p>'
        : `<div class="tbl"><table><thead><tr><th>Dia</th><th>Lançamento</th><th>Quem</th><th>Valor</th><th><span class="sr">Editar</span></th></tr></thead><tbody>${table.map(x => `<tr><td>${+x.dia.slice(8)}</td><td>${esc(x.descricao)}</td><td>${NAMES[x.quem]}</td><td>${x.kind === 'entrada' ? '+ ' : ''}${money(x.valor)}</td><td>${edit(x.kind, x, x.descricao)}</td></tr>`).join('')}</tbody></table></div>`}</section>

    <section class="cell w4"><div class="head"><h2>Próximas contas</h2><button class="txt" id="addBill" type="button">Nova conta</button></div>
      ${bills.length ? `<ul class="scroll">${bills.map(b => check('conta', b, b.pago_em, b.descricao, `<span class="what">${esc(b.descricao)}<small${!b.pago_em && b.vencimento < today() ? ' class="late"' : ''}>${!b.pago_em && b.vencimento < today() ? 'Venceu em ' : ''}${dayMonth(b.vencimento)}, ${NAMES[b.quem]}</small></span><span class="val">${money(b.valor)}</span>`)).join('')}</ul>` : '<p class="none">Nenhuma conta a pagar.</p>'}</section>

    <section class="cell w6"><div class="head"><h2>Quem pagou em ${m.name}</h2></div>
      ${out ? `<div class="split">${v ? `<div class="v" style="flex:${v} 1 0"><b>Victor</b><span><span class="num">${pv}%</span><br><small>${money(v)}</small></span></div>` : ''}
      ${a ? `<div class="a" style="flex:${a} 1 0"><b>Amanda</b><span><span class="num">${100 - pv}%</span><br><small>${money(a)}</small></span></div>` : ''}</div>` : '<p class="none">Nenhum gasto neste mês.</p>'}</section>

    <section class="cell w6"><div class="head"><h2>Pendências</h2><button class="txt" id="addTodo" type="button">Nova pendência</button></div>
      ${todos.length ? `<ul class="scroll">${todos.map(t => check('pendencia', t, t.feita, t.texto, `<span class="what">${esc(t.texto)}${t.detalhe ? `<small>${esc(t.detalhe)}</small>` : ''}</span>`)).join('')}</ul>` : '<p class="none">Nada pendente.</p>'}</section>
  </div>`;

  $('#add').onclick = () => openItem('gasto');
  $('#addBill').onclick = () => openItem('conta');
  $('#addTodo').onclick = () => openItem('pendencia');
  $('#adj').onclick = openAdjust;
  $('#view').onclick = () => { asTable = !asTable; home(); $('#view').focus(); };
  document.querySelectorAll('[data-edit-kind]').forEach(b => b.onclick = () => { const k = b.dataset.editKind; openItem(k, data[KINDS[k].list].find(x => x.id === b.dataset.id)); });
  const toggle = (kind, table, change, on, off) => document.querySelectorAll(`[data-${kind}]`).forEach(c => c.onchange = async () => {
    const id = c.dataset[kind]; c.disabled = true;
    await save(db.from(table).update(change(c.checked)).eq('id', id).select('id').single(), c.checked ? on : off);
    const again = $(`[data-${kind}="${id}"]`); if (again) again.focus({ preventScroll: true });
  });
  toggle('conta', 'contas', on => ({ pago_em: on ? today() : null }), 'Conta paga e somada aos gastos', 'Pagamento desfeito');
  toggle('pendencia', 'pendencias', on => ({ feita: on }), 'Pendência concluída', 'Pendência reaberta');
  draw();
}

/* ---------- gráfico ---------- */
function draw() {
  const box = $('#plot'); if (!box || !data) return;
  const m = month(), old = month(1), spent = allSpent(), list = inMonth(spent, m), limit = data.set.limite_mensal;
  const last = Math.max(new Date().getDate(), ...list.map(x => +x.dia.slice(8)));
  const W = box.clientWidth, H = box.clientHeight, L = 54, R = 10, T = 22, B = 28;
  const now = running(list, last), prev = running(inMonth(spent, old), old.days);
  const top = Math.max(limit, now.at(-1), prev.at(-1), 1), unit = [100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000, 100000].find(u => top / u <= 6) || 10 ** Math.ceil(Math.log10(top / 6)), max = Math.ceil(top / unit) * unit;
  const x = d => L + (d - 1) / 30 * (W - L - R), y = n => T + (1 - n / max) * (H - T - B);
  const path = arr => arr.map((n, i) => `${i ? 'L' : 'M'}${x(i + 1).toFixed(1)} ${y(n).toFixed(1)}`).join('');
  const hidden = $('#app').classList.contains('off'), label = n => n >= 1000 ? (n / 1000).toLocaleString('pt-BR') + ' mil' : n;
  let ticks = ''; for (let n = 0; n <= max; n += unit) ticks += `<path d="M${L} ${y(n)}H${W - R}" stroke="#26262a"/>${hidden ? '' : `<text x="${L - 10}" y="${y(n) + 4}" text-anchor="end">${label(n)}</text>`}`;
  box.innerHTML = `<svg role="img" aria-label="Gastos acumulados por dia em ${m.name}, comparados a ${old.name}">
    <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--accent)" stop-opacity=".6"/><stop offset="1" stop-color="var(--accent)" stop-opacity=".06"/></linearGradient></defs>
    ${ticks}
    ${limit ? `<path d="M${L} ${y(limit)}H${W - R}" stroke="var(--ink)" stroke-width="1.5"/><text x="${L + 8}" y="${y(limit) - 7}" style="fill:var(--ink)">Limite do mês</text>` : ''}
    <path d="${path(now)}L${x(last)} ${y(0)}L${L} ${y(0)}Z" fill="url(#g)"/>
    <path d="${path(prev)}" fill="none" stroke="#96969c" stroke-width="2" stroke-dasharray="5 5"/>
    <path d="${path(now)}" fill="none" stroke="var(--accent)" stroke-width="3"/>
    <rect x="${x(last) - 5}" y="${y(now.at(-1)) - 5}" width="10" height="10" fill="var(--accent)" stroke="#101012" stroke-width="2"/>
    ${[1, 5, 10, 15, 20, 25, 30].filter(d => d <= m.days).map(d => `<text x="${x(d)}" y="${H - 6}" text-anchor="middle">${d}</text>`).join('')}
    <g id="cur" visibility="hidden"><path stroke="var(--ink)"/><rect width="10" height="10" fill="var(--ink)"/></g></svg><div class="tip" hidden></div>`;
  const tip = $('.tip', box), cur = $('#cur');
  box.onpointermove = e => {
    const d = Math.min(last, Math.max(1, Math.round((e.clientX - box.getBoundingClientRect().left - L) / (W - L - R) * 30) + 1));
    const px = x(d), py = y(now[d - 1]);
    cur.setAttribute('visibility', 'visible');
    $('path', cur).setAttribute('d', `M${px} ${T}V${H - B}`);
    $('rect', cur).setAttribute('x', px - 5); $('rect', cur).setAttribute('y', py - 5);
    tip.hidden = false;
    tip.innerHTML = `Até ${d} de ${m.name}<b>${money(now[d - 1])}</b>Em ${old.name}: ${money(prev[Math.min(d, old.days) - 1])}`;
    tip.style.left = (px + 14 + tip.offsetWidth > W ? px - 14 - tip.offsetWidth : px + 14) + 'px';
    tip.style.top = Math.max(0, Math.min(py - 40, H - B - tip.offsetHeight)) + 'px';
  };
  box.onpointerleave = () => { tip.hidden = true; cur.setAttribute('visibility', 'hidden'); };
}
addEventListener('resize', draw);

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
  const type = TYPES[extOf(d.file)];
  viewUrl = URL.createObjectURL(new Blob([d.file], { type }));
  const el = document.createElement(type === TYPES.pdf ? 'iframe' : 'img');
  el.src = viewUrl; el[type === TYPES.pdf ? 'title' : 'alt'] = d.name;
  $('#viewT').textContent = d.name;
  $('#viewDown').href = viewUrl; $('#viewDown').download = d.file.name;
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
  gasto: { table: 'lancamentos', list: 'moves', add: 'Novo lançamento', edit: 'Editar gasto', who: 'Quem pagou?', date: 'Data', hint: 'Ex.: Supermercado', max: 80, done: 'Gasto' },
  entrada: { table: 'lancamentos', list: 'moves', add: 'Novo lançamento', edit: 'Editar entrada', who: 'Quem recebeu?', date: 'Data', hint: 'Ex.: Salário', max: 80, done: 'Entrada' },
  conta: { table: 'contas', list: 'bills', add: 'Nova conta', edit: 'Editar conta', who: 'Quem vai pagar?', date: 'Vencimento', hint: 'Ex.: Condomínio', max: 80, done: 'Conta' },
  pendencia: { table: 'pendencias', list: 'todos', add: 'Nova pendência', edit: 'Editar pendência', hint: 'Ex.: Agendar revisão do carro', max: 120, done: 'Pendência' }
};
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
function setKind(k) {
  kind = k;
  const c = KINDS[k], todo = k === 'pendencia';
  $('#dlgT').textContent = item ? c.edit : c.add;
  $('#nKind').hidden = !!item || c.table !== 'lancamentos';
  $('#nMoney').hidden = $('#nWho').hidden = todo; $('#nMore').hidden = !todo;
  $('#nDesc').maxLength = c.max; $('#nDesc').placeholder = c.hint;
  if (!todo) { $('#nWho legend').textContent = c.who; $('#nDayL').textContent = c.date; }
}
function openItem(k, x = null) {
  item = x;
  $('#newForm').reset(); $('#nErr').textContent = '';
  setKind(k);
  $('#nDesc').value = x ? x.descricao || x.texto : '';
  $('#nDet').value = x ? x.detalhe || '' : '';
  $('#nVal').value = x && x.valor ? inputMoney(x.valor) : '';
  $('#nDay').value = x ? x.dia || x.vencimento || '' : k === 'conta' ? '' : today();
  $(`#newForm [name=who][value=${x && x.quem || user}]`).checked = true;
  if (!x && k !== 'conta' && k !== 'pendencia') $(`#nKind [value=${k}]`).checked = true;
  $('#nDel').hidden = !x; $('#nDel').textContent = 'Excluir'; delete $('#nDel').dataset.sure;
  dlg.showModal(); $('#nDesc').focus();
}
document.querySelectorAll('#nKind input').forEach(r => r.onchange = () => setKind(r.value));
$('#newForm').onsubmit = async e => {
  e.preventDefault();
  const b = $('#newForm .btn'); if (b.disabled) return;
  const bad = (text, i) => { $('#nErr').textContent = text; i.focus(); };
  const c = KINDS[kind], text = $('#nDesc').value.trim();
  if (!text) return bad('Escreva o que é.', $('#nDesc'));
  let row = { texto: text, detalhe: $('#nDet').value.trim() };
  if (kind !== 'pendencia') {
    const valor = readMoney($('#nVal').value), day = $('#nDay').value;
    if (!(valor > 0)) return bad('Digite um valor maior que zero, como 85,90.', $('#nVal'));
    if (!day) return bad('Preencha a data.', $('#nDay'));
    row = { descricao: text, valor, quem: $('#newForm').elements.who.value, [kind === 'conta' ? 'vencimento' : 'dia']: day, ...(kind === 'conta' ? {} : { tipo: kind }) };
  }
  $('#nErr').textContent = ''; b.disabled = true;
  const t = db.from(c.table);
  // A janela só fecha quando o banco confirma, para não perder o que foi digitado.
  try { ok(await (item ? t.update(row).eq('id', item.id) : t.insert(row)).select('id').single()); }
  catch (x) { b.disabled = false; if (x.gone) fail(x); else $('#nErr').textContent = x.message; return; }
  b.disabled = false;
  if (!user) return;
  dlg.close(); toast(`${c.done} ${item ? 'atualizad' : 'adicionad'}${kind === 'gasto' ? 'o' : 'a'}`);
  refresh();
};
$('#nDel').onclick = async e => {
  const b = e.currentTarget;
  if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Clique de novo para excluir'; return; }
  b.disabled = true;
  if (await save(db.from(KINDS[kind].table).delete().eq('id', item.id), 'Excluído')) dlg.close();
  b.disabled = false;
};

/* ---------- valores gerais ---------- */
const ADJ = ['saldo_inicial', 'limite_mensal', 'reserva_atual', 'reserva_meta'];
function openAdjust() {
  $('#aErr').textContent = '';
  ADJ.forEach(k => { $('#' + k).value = inputMoney(data.set[k]); });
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
    if (Date.now() - Number(localStorage.getItem('va_ativo') || 0) > IDLE) return lock('Bloqueado por inatividade.');
    await enter();
  } catch (e) { signedOut(e.message); }
})();
}
