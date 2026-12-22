import * as C from './core.js';
import { store } from './store.js';
import * as M from './motion.js';

const app = document.getElementById('app');
let st = null;
let fl = { list: [], paid: {}, credit: {} }; // C.flow(st), refreshed on every render: what all totals are built from
const ui = {
  period: 'month', ym: '', y: 0, cmp: 'prev', compare: false, cmpTo: '',
  q: '', fGroup: '', fSpec: '', fMonth: '', limit: 250, open: new Set(), editing: null, adding: false, hint: null,
  drafts: null, skipKeys: [], skipped: 0, flash: '', update: null, copies: null, toast: null,
  match: null, attEdit: null, attLimit: 5, attOpen: localStorage.getItem('ledger.att') !== 'closed', fullSpan: false,
  trend: 'all', trendSpecs: null, deleting: null, rq: '', rfrom: '', popKey: '', details: false, countKey: '', navOpen: localStorage.getItem('ledger.nav') !== 'closed',
};
// Colors for each scheme: [income, necessary, non essential], accent, and a soft wash for the sidebar and top bar.
const SCHEMES = {
  harbor: { name: 'Classic', colors: ['#2f9e6e', '#4a78b5', '#f1745e'], accent: '#4a78b5', wash: '#eef3f8' },
  sunrise: { name: 'Sunrise', colors: ['#c79a5b', '#4f252a', '#f1745e'], accent: '#e06464', wash: '#fbe9e4' },
  sunset: { name: 'Sunset', colors: ['#e3a87c', '#493129', '#efa3a0'], accent: '#8b597b', wash: '#fff1e6' },
  sunburn: { name: 'Sunburn', colors: ['#698ea2', '#152935', '#e4a576'], accent: '#698ea2', wash: '#eef1f0' },
  evening: { name: 'Evening', colors: ['#73766a', '#2d4354', '#9e6752'], accent: '#9e6752', wash: '#f6ece0' },
  twilight: { name: 'Twilight', colors: ['#ed9e59', '#44174e', '#a34054'], accent: '#a34054', wash: '#f7e8e7' },
  sandy: { name: 'Sandy Toes', colors: ['#658689', '#94b9cc', '#6dabc4'], accent: '#4f8fae', wash: '#f5efea' },
  lake: { name: 'Cauldron Lake', colors: ['#fdbd5b', '#5b310b', '#e97108'], accent: '#9f4e0a', wash: '#fff3e0' },
};
// The everyday meaning of each number: money in is green, saved is gold, and so on.
const METRIC = { income: '#2f9e6e', necessary: '#4a78b5', nonessential: '#f1745e', savings: '#d89b1c', discretionary: '#8b597b', invested: '#2f8f9d', spending: '#e06464' };
const NAV = [['overview', 'Overview'], ['breakdown', 'Breakdown'], ['trends', 'Trends'], ['highlights', 'Highlights'], ['transactions', 'Transactions'], ['import', 'Import'], ['categories', 'Categories'], ['settings', 'Settings']];
const TYPES = { n: 'Regular', back: 'Repayment', inv: 'Invested' };

// ---------- helpers ----------
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const $ = (s) => app.querySelector(s);
const money = (c, whole) => C.money(c, { whole });
const short = (c) => (Math.abs(c) >= 100000 ? `${c < 0 ? '-' : ''}$${(Math.abs(c) / 100000).toFixed(1)}k` : money(c, true));
const monthLabel = (ym, opt = { month: 'long', year: 'numeric' }) => new Date(+ym.slice(0, 4), +ym.slice(5, 7) - 1, 15).toLocaleString('en-US', opt);
const dayLabel = (d) => new Date(d + 'T12:00').toLocaleString('en-US', { month: 'short', day: 'numeric' });
const shiftMonth = (ym, n) => { const d = new Date(+ym.slice(0, 4), +ym.slice(5, 7) - 1 + n, 15); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
const route = () => location.hash.slice(1) || 'overview';
const spec = (id) => C.specById(st, id);
const colorOf = (id) => { const s = spec(id); return s ? C.specColor(st, s) : 'var(--muted)'; };
const cents = (v) => Math.round(parseFloat(String(v).replace(/[$,]/g, '')) * 100);
const sortTxns = () => st.txns.sort((a, b) => b.date.localeCompare(a.date) || (a.id < b.id ? 1 : -1));
// Every change goes through commit(), which remembers the state before it so it can be undone (the last 20). A label also shows a message.
const history = []; let last = null;
function commit(label) {
  sortTxns();
  if (last) { history.push({ label, prev: last }); if (history.length > 20) history.shift(); }
  last = structuredClone(st);
  if (label) toast(label, true);
  save(); render();
}
async function save() {
  try {
    if (await store.save(st)) return;
    adopt(await store.load());
    toast('Ledger was changed in another tab, so your last change here was not saved. This tab is up to date now; please make the change again.');
  } catch (e) { toast('Could not save: ' + e.message); }
  render();
}
// Take over a newer copy saved by another tab.
function adopt(state) { st = state; last = structuredClone(st); history.length = 0; sortTxns(); applyScheme(); }
function toast(text, undo = false) {
  clearTimeout(ui.toast?.timer);
  ui.toast = { text, undo, timer: setTimeout(() => { ui.toast = null; $('.toast')?.classList.add('gone'); }, undo ? 8000 : 12000) };
}
function undo() {
  const h = history.pop(); if (!h) return;
  const now = new Set(st.txns.map((t) => t.id)), back = h.prev.txns.filter((t) => !now.has(t.id));
  st = h.prev; last = structuredClone(st); ui.restored = back.length === 1 ? back[0].id : null; ui.editing = ui.attEdit = ui.match = null;
  toast(h.label ? `Undone: ${h.label}` : 'Undid your last change'); applyScheme(); save(); render();
}
const today = () => C.isoDay();
const sumOf = (filter) => { const t = fl.list.filter(filter); return t.length ? C.summarize(st, t) : null; };

function chip(t) {
  if (t.type === 'inv') return '<span class="chip"><span class="dot" style="background:var(--accent)"></span>Invested</span>';
  const p = t.links && st.txns.find((x) => x.id === t.links[0].id);
  if (p && !t.spec) return `<span class="chip"><span class="dot" style="background:${colorOf(p.spec)}"></span>for ${esc(p.desc)}, ${dayLabel(p.date)}${t.links.length > 1 ? ` +${t.links.length - 1}` : ''}</span>`;
  if (!t.spec) return `<span class="chip"><span class="dot" style="background:var(--muted)"></span>${t.credit ? 'Credit for later' : 'Unmatched'}</span>`;
  return `<span class="chip"><span class="dot" style="background:${colorOf(t.spec)}"></span>${esc(spec(t.spec)?.name)}</span>`;
}
function amountCell(t, paid = fl.paid[t.id] || 0) {
  const kind = C.groupOf(st, t.spec)?.kind;
  if (t.type === 'inv') return `<span class="muted">${t.amt < 0 ? '← ' : '→ '}${money(Math.abs(t.amt))}</span>`;
  if (t.type === 'back') return `<span class="good">+${money(t.amt)} back</span>`;
  return kind === 'income' ? `<span class="good">+${money(t.amt)}</span>` : money(t.amt) + (paid ? `<div class="share">your share ${money(t.amt - paid)}</div>` : '');
}
function specOptions(type, sel, suggested = [], none = 'Unmatched') {
  if (type === 'inv') return '<option value="">—</option>';
  const o = (id) => `<option value="${id}"${id === sel ? ' selected' : ''}>${esc(spec(id)?.name)}</option>`;
  let h = '<option value="">Choose…</option>';
  if (type === 'back') h += `<option value="none"${sel === 'none' ? ' selected' : ''}>${none}</option>`;
  if (suggested.length) h += `<optgroup label="Suggested">${suggested.filter(spec).map(o).join('')}</optgroup>`;
  for (const g of st.groups) {
    if (type === 'back' && g.kind === 'income') continue;
    const ss = st.specs.filter((s) => s.group === g.id && (!s.archived || s.id === sel) && !suggested.includes(s.id));
    if (ss.length) h += `<optgroup label="${esc(g.name)}">${ss.map((s) => o(s.id)).join('')}</optgroup>`;
  }
  return h;
}
const typeOptions = (sel) => Object.entries(TYPES).map(([k, v]) => `<option value="${k}"${k === sel ? ' selected' : ''}>${v}</option>`).join('');
const descList = () => `<datalist id="descs">${C.knownDescs(st).map((d) => `<option value="${esc(d)}">`).join('')}</datalist>`;
function applyScheme() {
  const s = SCHEMES[st.settings.scheme] || SCHEMES.harbor, css = document.documentElement.style;
  css.setProperty('--accent', s.accent); css.setProperty('--wash-light', s.wash);
  for (const [k, v] of Object.entries(METRIC)) css.setProperty('--m-' + k, v);
}
// Dark or light text, whichever reads better on a hex background.
const inkOn = (hex) => { const n = parseInt(String(hex).slice(1), 16); return ((n >> 16) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000 > 150 ? '#1d1f22' : '#fff'; };
const inPeriod = () => (ui.period === 'month' ? C.inMonth(ui.ym) : C.inYear(ui.y));
const periodName = () => (ui.period === 'month' ? monthLabel(ui.ym) : String(ui.y));
const pct = (v, of) => (of > 0 ? Math.round((v / of) * 100) : 0);

// ---------- boot ----------
async function boot() {
  if (!window.showDirectoryPicker) {
    app.innerHTML = '<div class="welcome card"><h1>Please open this in Chrome or Edge</h1><p class="muted">Ledger saves an automatic backup into a folder on your computer, and only Chrome and Edge allow that.</p></div>';
    return;
  }
  st = await store.init((state) => {
    const first = !st; adopt(state);
    if (first) start(); else if (!ui.editing && !ui.adding && !ui.drafts && !ui.match && !ui.attEdit) render(); // never wipe a half-filled form
  });
  if (!st) return welcome();
  start();
}
function welcome(err = '') {
  app.innerHTML = `<div class="welcome card"><h1>Welcome to Ledger</h1>
    <p class="muted">Your data stays on this computer. Ledger also saves a backup file into a folder you choose, so pick one that iCloud Drive syncs.</p>
    <ol><li>Click <b>Choose backup folder</b>.</li><li>In the window, open <b>iCloud Drive</b> and pick (or create) a folder such as <b>Transactions Backup</b>.</li><li>Click <b>Allow</b> / <b>Edit files</b> when Chrome asks, and choose <b>Allow on every visit</b> if offered.</li></ol>
    <p class="muted small">If that folder already has a Ledger backup, it is loaded. Otherwise you start fresh.</p>
    ${err ? `<p class="bad">${esc(err)}</p>` : ''}
    <button class="primary" id="pick">Choose backup folder</button></div>`;
  $('#pick').onclick = async () => {
    try {
      await store.pickFolder();
      st = (await store.readBackup()) || C.defaultState();
      await store.save(st); await store.backup(st);
      start();
    } catch (e) {
      welcome(e.name === 'AbortError'
        ? 'The folder window closed without a folder being picked. If no window appeared, look behind this Chrome window or on another desktop, then try again.'
        : 'Could not open that folder: ' + e.message);
    }
  };
}
function start() {
  sortTxns(); last = structuredClone(st); history.length = 0;
  const ms = C.months(st); const newest = ms[ms.length - 1] || today().slice(0, 7);
  ui.ym = newest; ui.y = +newest.slice(0, 4);
  applyScheme();
  render();
  if (start.done) return; // listeners only once (restore calls start again)
  start.done = true;
  window.onhashchange = render;
  document.addEventListener('backup', renderStatus);
  app.addEventListener('click', onClick); app.addEventListener('change', onChange); app.addEventListener('input', onInput);
  app.addEventListener('mouseover', (e) => { const box = $('#tip'); if (box) box.innerHTML = tips[e.target.closest('[data-tip]')?.dataset.tip] || tips.whole; });
  app.addEventListener('mousemove', moveBubble);
  app.addEventListener('focusin', (e) => { const el = e.target.closest('[data-bub]'); if (el) { const r = el.getBoundingClientRect(); moveBubble({ target: el, clientX: r.left + r.width / 2, clientY: r.top }); } });
  app.addEventListener('focusout', () => { const b = $('#bubble'); if (b) b.hidden = true; });
  document.addEventListener('keydown', onKey);
  M.pointerEffects(app); M.dragRows(app, dropSpec);
  app.addEventListener('dragover', (e) => { const d = e.target.closest('.drop'); if (d) { e.preventDefault(); d.classList.add('over'); } });
  app.addEventListener('dragleave', (e) => e.target.closest('.drop')?.classList.remove('over'));
  app.addEventListener('drop', (e) => { if (e.target.closest('.drop')) { e.preventDefault(); readFiles(e.dataTransfer.files); } });
}
async function renderStatus() {
  const el = $('#status'); if (!el) return;
  const ok = await store.canWrite();
  el.className = 'status' + (ok && !store.error ? '' : ' warn');
  el.innerHTML = !store.folder ? 'No backup folder' : !ok ? 'Backup paused' : store.error ? 'Backup failed: ' + esc(store.error)
    : store.lastBackup ? 'Backed up ' + store.lastBackup.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : 'Backup on';
  const b = $('#banner');
  if (b) b.innerHTML = store.folder && !ok ? '<div class="banner"><span class="grow">Backups to your iCloud folder are paused until you allow access again.</span><button class="primary" data-act="reconnect">Resume backups</button></div>' : '';
}

// ---------- shell ----------
const PAGES = { overview, breakdown, trends, highlights, transactions, import: importPage, categories, settings };
const PERIOD_PAGES = new Set(['overview', 'breakdown']);
const box = (name, ch, on) => `<label class="cmpbox"><input type="checkbox" data-ch="${ch}" ${on ? 'checked' : ''}> ${name}</label>`;
// Controls each page puts either side of the centered title: [left, right].
const BAR = {
  overview: () => [periodStepper(), periodSeg() + box('Compare', 'compare', ui.compare)],
  breakdown: () => [periodStepper(), periodSeg() + box('Compare', 'compare', ui.compare) + box('Display details', 'details', ui.details)],
  trends: () => { const years = [...new Set(C.months(st).map((m) => m.slice(0, 4)))]; return [`<div class="seg">${['all', ...years].map((k) => `<button data-act="trend" data-k="${k}" class="${String(ui.trend) === k ? 'on' : ''}">${k === 'all' ? 'All time' : k}</button>`).join('')}</div>`, '']; },
  transactions: () => ['', '<button class="primary" data-act="add">+ Add transaction</button>'],
};
// Hover bubbles: elements carry data-bub="key"; the content is collected while a page renders.
let bubbles = {};
const bub = (html) => { const k = 'b' + Object.keys(bubbles).length; bubbles[k] = html; return k; };
function render() {
  const r = PAGES[route()] ? route() : 'overview';
  const title = st.settings.name ? `${esc(st.settings.name)}'s Ledger` : 'Ledger';
  bubbles = {}; fl = C.flow(st);
  const need = C.attention(st).length, body = PAGES[r](), [left, right] = BAR[r]?.() || ['', ''];
  const snap = M.snapshot(app), idx = (p) => NAV.findIndex(([id]) => id === p);
  // Slide direction: later in time or further down the menu comes in from the right.
  const dir = ui.lastRoute && ui.lastRoute !== r ? Math.sign(idx(r) - idx(ui.lastRoute)) : ui.slide;
  ui.lastRoute = r; ui.slide = 0; ui.justOpened = null; ui.restored = null;
  app.innerHTML = `<div class="shell ${ui.navOpen ? '' : 'nav-closed'}"><nav id="nav" ${ui.navOpen ? '' : 'inert'}><div class="brand">${title}</div>
    ${NAV.map(([id, l]) => `<a href="#${id}" class="${id === r ? 'on' : ''}">${l}${id === 'transactions' && need ? `<span class="nav-count" aria-label="${need} need attention">${need}</span>` : ''}</a>`).join('')}
    <dl class="keys small"><dt><kbd>←</kbd><kbd>→</kbd></dt><dd>Step through time</dd><dt><kbd>M</kbd><kbd>Y</kbd></dt><dd>Month or year</dd><dt><kbd>C</kbd></dt><dd>Compare</dd><dt><kbd>D</kbd></dt><dd>Display details</dd><dt><kbd>[</kbd></dt><dd>Hide this menu</dd><dt><kbd>⌘Z</kbd></dt><dd>Undo</dd></dl>
    <div class="status" id="status"></div></nav><main><div id="banner"></div>
    <div class="topbar"><div class="tb-row">
      <div class="tb-side tb-left"><button class="navtoggle magnetic" data-act="nav" aria-expanded="${ui.navOpen}" aria-controls="nav"><span class="burger" aria-hidden="true"><i></i><i></i><i></i></span><span class="nt-label">${ui.navOpen ? 'Hide' : 'Show'} menu</span></button>${left}</div>
      <select class="pagepick" data-ch="page" aria-label="Page">${NAV.map(([id, l]) => `<option value="${id}"${id === r ? ' selected' : ''}>${l}</option>`).join('')}</select>
      <div class="tb-side tb-right">${right}</div></div>
      ${ui.compare && PERIOD_PAGES.has(r) ? compareRow() : ''}</div>
    <div class="page-body ${dir > 0 ? 'from-right' : dir < 0 ? 'from-left' : ''}">${body}</div></main></div><div id="bubble" role="tooltip" hidden></div>
    ${ui.toast ? `<div class="toast" role="status">${esc(ui.toast.text)}${ui.toast.undo ? ' <button data-act="undo">Undo</button>' : ''}</div>` : ''}`;
  renderStatus();
  M.play(app, snap, money);
}
const periodSeg = () => `<div class="seg"><button data-act="period" data-p="month" class="${ui.period === 'month' ? 'on' : ''}">Month</button><button data-act="period" data-p="year" class="${ui.period === 'month' ? '' : 'on'}">Year</button></div>`;
function periodStepper() {
  const isM = ui.period === 'month', cur = isM ? ui.ym : String(ui.y);
  const list = [...new Set([cur, ...(isM ? C.months(st) : C.months(st).map((m) => m.slice(0, 4)))])].sort().reverse();
  return `<div class="stepper"><button data-act="step" data-n="-1" aria-label="Previous ${ui.period}">‹</button>
      <select class="periodpick" data-ch="pickperiod" aria-label="Pick ${isM ? 'a month' : 'a year'}">${list.map((p) => `<option value="${p}"${p === cur ? ' selected' : ''}>${isM ? monthLabel(p) : p}</option>`).join('')}</select>
      <button data-act="step" data-n="1" aria-label="Next ${ui.period}">›</button></div>`;
}
function compareRow() {
  const isM = ui.period === 'month';
  const opts = isM ? [['prev', 'Prior month'], ['lastyear', 'Same month last year'], ['avg', 'Monthly average'], ['custom', 'Custom']] : [['prev', 'Prior year'], ['avg', 'Yearly average'], ['custom', 'Custom']];
  const cur = isM ? ui.ym : String(ui.y);
  const list = (isM ? C.months(st) : [...new Set(C.months(st).map((m) => m.slice(0, 4)))]).filter((p) => p !== cur).reverse();
  return `<div class="tb-row cmp-row"><span class="muted">Compare ${esc(periodName())} with</span><div class="seg">${opts.map(([k, l]) => `<button data-act="cmp" data-k="${k}" class="${ui.cmp === k ? 'on' : ''}">${l}</button>`).join('')}</div>
    ${ui.cmp === 'custom' ? `<select data-ch="cmpto" aria-label="Compare with">${list.map((p) => `<option value="${p}"${p === ui.cmpTo ? ' selected' : ''}>${isM ? monthLabel(p) : p}</option>`).join('')}</select>` : ''}${unfinished() ? box(isM ? 'Full month' : 'Full year', 'fullSpan', ui.fullSpan) : ''}</div>`;
}

// ---------- overview ----------
function avgOf(list) {
  list = list.filter(Boolean); if (!list.length) return null;
  const a = { bySpec: {}, backBySpec: {} };
  for (const s of list) for (const [k, v] of Object.entries(s)) {
    if (typeof v === 'number') a[k] = (a[k] || 0) + v / list.length;
    else for (const [id, x] of Object.entries(v)) a[k][id] = (a[k][id] || 0) + x / list.length;
  }
  return a;
}
// The month or year that is still running is compared with the same days of the other one, unless "Full month" is ticked.
const unfinished = () => (ui.period === 'month' ? ui.ym === today().slice(0, 7) : String(ui.y) === today().slice(0, 4));
function comparison() {
  if (!ui.compare) return { off: true, label: '', s: null, txns: [] };
  const isM = ui.period === 'month', cur = isM ? ui.ym : String(ui.y), at = isM ? 8 : 5, cut = unfinished() && !ui.fullSpan ? today().slice(at) : '';
  const spans = isM ? C.months(st) : [...new Set(C.months(st).map((m) => m.slice(0, 4)))];
  const within = (p) => fl.list.filter((t) => t.date.startsWith(p) && (!cut || t.date.slice(at) <= cut)), sum = (t) => (t.length ? C.summarize(st, t) : null);
  const tail = !cut ? '' : isM ? `, first ${+cut} days` : ` through ${dayLabel(today())}`;
  if (ui.cmp === 'avg') return { label: `your ${isM ? 'monthly' : 'yearly'} average${tail}`, s: avgOf(spans.filter((p) => p !== cur).map((p) => sum(within(p)))), txns: [] };
  let p = isM ? shiftMonth(ui.ym, ui.cmp === 'lastyear' ? -12 : -1) : String(ui.y - 1), label = isM ? (ui.cmp === 'lastyear' ? 'same month last year' : 'last month') : 'last year';
  if (ui.cmp === 'custom') {
    const list = spans.filter((x) => x !== cur).reverse();
    if (!list.includes(ui.cmpTo)) ui.cmpTo = list[0] || '';
    if (!ui.cmpTo) return { label: '', s: null, txns: [] };
    p = ui.cmpTo; label = isM ? monthLabel(p) : p;
  }
  const txns = within(p); return { label: label + tail, s: sum(txns), txns };
}
function delta(d, goodUp, cmp) {
  if (cmp.off) return '';
  if (!cmp.s) return `<span class="muted">no data for ${cmp.label}</span>`;
  if (Math.round(d) === 0) return `<span class="muted">same as ${cmp.label}</span>`;
  const good = d > 0 === goodUp;
  return `<span class="${good ? 'good' : 'bad'}">${d > 0 ? '▲' : '▼'} ${money(Math.abs(d), true)}</span> <span class="muted">vs ${cmp.label}</span>`;
}
function overview() {
  const isM = ui.period === 'month';
  const cur = C.summarize(st, fl.list.filter(inPeriod()));
  const cmp = comparison(); const c = cmp.s || {};
  const goal = (st.settings.goal || 0) * 100 * (isM ? 1 : 12);
  const stat = (key, label, v, goodUp, cv, sub) => `<div class="card stat spot" style="--c:var(--m-${key})"><div class="label"><span class="dot"></span>${label}</div><div class="big num" data-count="${v}" data-ck="${key}">${money(v, true)}</div>
    <div class="small">${delta(v - (cv || 0), goodUp, cmp)}</div><div class="sub">${sub}</div></div>`;
  const expenseGroups = st.groups.filter((g) => g.kind !== 'income');
  const vals = expenseGroups.flatMap((g) => st.specs.filter((s) => s.group === g.id).map((s) => cur.bySpec[s.id] || 0));
  const max = Math.max(1, ...vals);
  const groupCard = (g) => {
    const rows = st.specs.filter((s) => s.group === g.id && (cur.bySpec[s.id] || 0) !== 0).sort((a, b) => cur.bySpec[b.id] - cur.bySpec[a.id]);
    const total = rows.reduce((a, s) => a + cur.bySpec[s.id], 0);
    const inc = g.kind === 'income', of = inc ? cur.income : cur.spending;
    return `<div class="card"><h2><span class="dot" style="background:${g.color}"></span>${esc(g.name)}</h2><div class="bars">
      ${rows.length ? rows.map((s) => {
        const v = cur.bySpec[s.id], cv = c.bySpec?.[s.id] || 0, back = cur.backBySpec[s.id];
        const d = cmp.s ? v - cv : 0;
        return `<div class="row" data-flip="row-${s.id}" data-act="drill" data-spec="${s.id}" role="button" tabindex="0" title="See these transactions"><div class="name">${esc(s.name)}</div>
          <div class="track"><i style="width:${Math.max(2, (Math.abs(v) / (inc ? Math.max(1, cur.income) : max)) * 100)}%;background:${v < 0 ? 'var(--good)' : C.specColor(st, s)}"></i></div>
          <div class="amt ${v < 0 ? 'good' : ''}">${v < 0 ? '+' + money(-v) : money(v)}</div><div class="pct">${pct(v, of)}%</div><div class="delta">${cmp.s && Math.round(d) ? `<span class="${d > 0 === inc ? 'good' : 'bad'}">${d > 0 ? '▲' : '▼'} ${short(Math.abs(d))}</span>` : ''}</div>
          ${back ? `<div class="note">${v < 0 && !inc ? 'More came back than you spent: ' : 'after '}${money(back)} of repayments</div>` : ''}</div>`;
      }).join('') : '<p class="muted small">Nothing this period.</p>'}
      </div><div class="total"><span>Total</span><span class="num">${money(total)} <span class="muted small">${pct(total, of)}% of ${inc ? 'income' : 'spending'}</span></span></div></div>`;
  };
  return `<div class="page-title"><h1>${esc(periodName())}</h1><p class="lede">Income ${money(cur.income, true)} · Spending ${money(cur.spending, true)}${cur.unassigned ? ` (after ${money(cur.unassigned, true)} of <button class="link" data-act="goatt">unmatched repayments</button>)` : ''}</p></div>
    <div class="grid g3">
      ${stat('savings', 'Savings', cur.savings, true, c.savings, 'Income minus spending')}
      ${stat('discretionary', 'Left after Necessary', cur.discretionary, true, c.discretionary, 'Income minus necessary expenses')}
      ${stat('invested', 'Invested', cur.invested, true, c.invested, 'Moved to investments, minus money moved back')}
    </div>
    <div class="grid g2 mt">${expenseGroups.map(groupCard).join('')}${st.groups.filter((g) => g.kind === 'income').map(groupCard).join('')}${savingsCard(cur, cmp, goal)}</div>`;
}
// The bubble in the bottom right: how much of the income stayed.
function savingsCard(cur, cmp, goal) {
  const rate = cur.income > 0 ? cur.savings / cur.income : 0, r = 52, circ = 2 * Math.PI * r;
  const nec = st.groups.find((g) => g.kind === 'necessary'), non = st.groups.find((g) => g.kind === 'nonessential');
  const parts = [[nec?.name || 'Necessary Expense', cur.necessary, nec?.color], [non?.name || 'Non Essential Expense', cur.nonessential, non?.color], ['Savings', Math.max(0, cur.savings), METRIC.savings]];
  const whole = Math.max(1, cur.income, parts.reduce((a, p) => a + Math.max(0, p[1]), 0));
  const cr = cmp.s && cmp.s.income > 0 ? Math.round((cmp.s.savings / cmp.s.income) * 100) : null;
  return `<div class="card savings-card spot"><h2><span class="dot" style="background:var(--m-savings)"></span>Savings</h2>
    <div class="ring-row"><svg viewBox="0 0 128 128" width="128" height="128" aria-hidden="true"><circle cx="64" cy="64" r="${r}" fill="none" stroke="var(--soft)" stroke-width="14"/>
      ${rate > 0 ? `<circle cx="64" cy="64" r="${r}" fill="none" stroke="var(--m-savings)" stroke-width="14" stroke-linecap="round" stroke-dasharray="${Math.max(0, Math.min(1, rate)) * circ} ${circ}" transform="rotate(-90 64 64)"/>` : ''}</svg>
      <div><div class="ring-num ${rate < 0 ? 'bad' : ''}">${cur.income > 0 ? Math.round(rate * 100) + '%' : '—'}</div>
        <p class="muted">${cur.income <= 0 ? 'No income this period.' : cur.savings >= 0 ? `of your income stayed with you: ${money(cur.savings, true)}.` : `You spent ${money(-cur.savings, true)} more than you earned.`}</p>
        ${cr !== null ? `<p class="small muted">${cr}% for ${esc(cmp.label)}</p>` : ''}</div></div>
    ${waffle(parts, whole, cur.income >= whole)}
    ${goal > 0 ? `<div class="goal"><i style="width:${Math.min(100, Math.max(0, (cur.savings / goal) * 100))}%"></i></div><div class="small muted">${pct(Math.max(0, cur.savings), goal)}% of your ${money(goal, true)} goal</div>` : ''}
    ${cur.invested > 0 ? `<p class="small muted">${money(cur.invested, true)} of it went to investments.</p>` : ''}</div>`;
}

// 100 squares: each one is 1% of the period's money. Largest-remainder rounding keeps the total at exactly 100.
function waffle(parts, whole, ofIncome) {
  const raw = parts.map((p) => (Math.max(0, p[1]) / whole) * 100), n = raw.map(Math.floor);
  raw.map((v, i) => [v - n[i], i]).sort((a, b) => b[0] - a[0]).slice(0, 100 - n.reduce((a, b) => a + b, 0)).forEach(([, i]) => n[i]++);
  const keys = parts.map((p, i) => bub(`<div class="bub-head"><span class="dot" style="background:${p[2]}"></span>${esc(p[0])}</div><div class="bub-big">${money(Math.max(0, p[1]), true)}</div><p class="muted small">${n[i]} of the 100 squares</p>`));
  const cells = n.flatMap((c, i) => Array(c).fill(`<i style="background:${parts[i][2]}" data-bub="${keys[i]}"></i>`)).join('');
  return `<p class="small muted waffle-cap">${ofIncome ? 'Of every $100 you earned' : 'Each square is 1% of your spending and savings'}</p><div class="waffle" role="img" aria-label="${parts.map((p, i) => `${p[0]} ${n[i]}%`).join(', ')}">${cells}</div>
    <div class="legend">${parts.map((p, i) => `<span><span class="dot" style="background:${p[2]}"></span>${esc(p[0])} <b class="num">${ofIncome ? '$' + n[i] : n[i] + '%'}</b></span>`).join('')}</div>`;
}

// ---------- breakdown ----------
// A mosaic of the period's income: one column per category group (plus Savings), split into categories on request.
let tips = {};
function mosaicParts(s) {
  const parts = st.groups.filter((g) => g.kind !== 'income').map((g) => {
    const items = st.specs.filter((x) => x.group === g.id).map((x) => ({ id: x.id, name: x.name, color: C.specColor(st, x), v: Math.max(0, s.bySpec[x.id] || 0), spec: true }))
      .filter((i) => i.v > 0).sort((a, b) => b.v - a.v);
    return { id: g.id, name: g.name, color: g.color, items, v: Math.max(0, st.specs.reduce((a, x) => a + (x.group === g.id ? s.bySpec[x.id] || 0 : 0), 0)) };
  });
  const saved = Math.max(0, s.savings), inv = Math.min(saved, Math.max(0, s.invested));
  parts.push({ id: 'saved', name: 'Savings', color: METRIC.savings, v: saved,
    items: [{ id: 'inv', name: 'Invested', color: METRIC.invested, v: inv }, { id: 'kept', name: 'Cash savings', color: METRIC.savings, v: saved - inv }].filter((i) => i.v > 0) });
  return parts.filter((p) => p.v > 0);
}
function topDescs(txns, specId, n = 3) {
  const by = {}; for (const t of txns) if (t.spec === specId) by[t.desc] = (by[t.desc] || 0) + (t.type === 'back' ? -t.amt : t.amt);
  return Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, n);
}
function mosaic(s, txns, key, label, cs) {
  const parts = mosaicParts(s), base = Math.max(1, s.income, parts.reduce((a, p) => a + p.v, 0));
  const cParts = cs ? Object.fromEntries(mosaicParts(cs).flatMap((p) => [[p.id, p.v], ...p.items.map((i) => [i.id, i.v])])) : null;
  const tipFor = (it, part) => {
    const was = cParts ? cParts[it.id] || 0 : null, d = was === null ? 0 : it.v - was;
    const list = it.spec ? topDescs(txns, it.id) : it.items ? it.items.slice(0, 4).map((i) => [i.name, i.v]) : [];
    return `<div class="tip-head"><span class="dot" style="background:${it.color}"></span>${esc(it.name)}</div><div class="tip-big">${money(it.v, true)}</div>
      <p class="muted small">${label}${s.income > 0 ? ` · ${pct(it.v, s.income)}% of income` : ''}${part && part !== it ? ` · ${pct(it.v, part.v)}% of ${esc(part.name)}` : ''}</p>
      ${was !== null && Math.round(d) ? `<p class="small"><span class="${(d > 0) === (part?.id === 'saved') ? 'good' : 'bad'}">${d > 0 ? '▲' : '▼'} ${money(Math.abs(d), true)}</span> <span class="muted">vs ${esc(ui.cmpLabel)}</span></p>` : ''}
      ${list.length ? `<ol class="list-rank small">${list.map(([n, v]) => `<li><span>${esc(n)}</span><span class="num">${money(v, true)}</span></li>`).join('')}</ol>` : ''}
      ${it.spec ? '<p class="muted small">Click to see these transactions.</p>' : ''}`;
  };
  const block = (it, part) => {
    const id = key + it.id; tips[id] = tipFor(it, part);
    const hex = String(it.color).startsWith('#') ? it.color : '#888888';
    return `<div class="mblock" style="flex-grow:${it.v};background:${it.color};color:${inkOn(hex)}" data-tip="${id}"${it.spec ? ` data-act="drill" data-spec="${it.id}" role="button" tabindex="0"` : ''}>
      <div class="tag"><b>${esc(it.name)}</b><span class="num">${money(it.v, true)}</span><small>${pct(it.v, s.income || base)}%</small></div></div>`;
  };
  const edge = s.income > 0 && s.savings < 0 ? `<div class="income-edge" style="left:${(s.income / base) * 100}%"><span>Income ends here</span></div>` : '';
  // Each column holds its whole and its pieces; hovering (or focusing) a column, or Display details, shows the pieces.
  return edge + parts.map((p, i) => {
    const split = p.items.length > 1;
    return `<div class="mcol ${split ? 'has-split' : ''} ${split && ui.details ? 'open' : ''}" style="flex-grow:${p.v};animation-delay:${i * 70}ms" ${split ? `tabindex="0" aria-label="${esc(p.name)}: ${money(p.v, true)}. Shows its ${p.items.length} parts."` : ''}>
      <div class="layer whole">${block(p, p)}</div>${split ? `<div class="layer split">${p.items.map((it) => block(it, p)).join('')}</div>` : ''}</div>`;
  }).join('');
}
// Money that came back but cannot be drawn as a block, so the picture still adds up with Overview.
function notDrawn(s) {
  const neg = st.specs.filter((x) => C.groupOf(st, x.id)?.kind !== 'income' && s.bySpec[x.id] < 0).map((x) => `${esc(x.name)} <b class="num good">+${money(-s.bySpec[x.id], true)}</b>`);
  if (s.unassigned) neg.push(`<button class="link" data-act="goatt">Unmatched repayments</button> <b class="num good">+${money(s.unassigned, true)}</b>`);
  return neg.length ? `<p class="small hint paidback"><span class="muted">Came back to you:</span> ${neg.join(' · ')}</p>` : '';
}
function breakdown() {
  const txns = fl.list.filter(inPeriod()), cur = C.summarize(st, txns), cmp = comparison();
  ui.cmpLabel = cmp.label; tips = {};
  if (!txns.length) return `<div class="page-title"><h1>${esc(periodName())}</h1><p class="lede">Nothing recorded for this ${ui.period}. Pick another one above.</p></div>`;
  const parts = mosaicParts(cur), over = cur.spending - cur.income;
  const key = `${ui.period}${ui.ym}${ui.y}`, pop = ui.popKey !== key; ui.popKey = key;
  const main = mosaic(cur, txns, 'a', periodName(), cmp.s);
  tips.whole = `<div class="tip-head">${esc(periodName())}</div><div class="tip-big">${money(cur.income, true)}</div><p class="muted small">earned. Point at any part of the picture to see what is inside it.</p>
    <ol class="list-rank small">${parts.map((p) => `<li><span><span class="dot" style="background:${p.color}"></span>${esc(p.name)}</span><span class="num">${money(p.v, true)}</span></li>`).join('')}</ol>`;
  return `<div class="page-title"><h1><span data-count="${cur.income}" data-ck="bd-income">${money(cur.income, true)}</span> <span class="h1-sub">came in during ${esc(periodName())}</span></h1>
      <p class="lede">${over > 0 ? `You spent ${money(over, true)} more than you earned.` : `Here's where it went. ${money(cur.savings, true)} of it stayed with you.`}</p></div>
    <div class="expanders">${parts.map((p) => `<span class="exp" style="--c:${p.color}"><span class="dot"></span>${esc(p.name)} <b class="num">${money(p.v, true)}</b> <span class="muted">${pct(p.v, cur.income || p.v)}%</span></span>`).join('')}</div>
    ${notDrawn(cur)}<p class="muted small hint">${ui.details ? 'Showing every piece. Untick Display details to fold them back.' : 'Point at a column to see what it is made of.'}</p>
    <div class="bd-grid"><div><div class="mosaic ${pop ? 'pop' : ''}" role="img" aria-label="Where ${esc(periodName())}'s income went">${main}</div>
      ${cmp.s ? `<p class="mosaic-label">${esc(cmp.label)}: ${money(cmp.s.income, true)} came in</p><div class="mosaic small-m">${mosaic(cmp.s, cmp.txns, 'b', cmp.label, null)}</div>` : ''}</div>
      <aside class="card tip" id="tip" aria-live="polite">${tips.whole}</aside></div>`;
}

// ---------- trends ----------
function chart(rows, bars, line) {
  const W = 1000, H = 250, L = 52, B = 26, n = Math.max(1, rows.length);
  const vals = rows.flatMap((r) => [...bars.map((b) => r[b.k]), line ? r[line.k] : 0]);
  const max = Math.max(1, ...vals), min = Math.min(0, ...vals);
  const y = (v) => 10 + ((max - v) / (max - min)) * (H - B - 10);
  const bw = (W - L) / n, inner = (bw * 0.78) / bars.length;
  let s = '';
  for (const v of [max, max / 2, 0, min].filter((v, i, a) => a.indexOf(v) === i && (v !== min || min < 0)))
    s += `<line x1="${L}" x2="${W}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${short(v)}</text>`;
  rows.forEach((r, i) => {
    const x0 = L + i * bw + bw * 0.11;
    bars.forEach((b, j) => {
      const v = r[b.k], top = Math.min(y(v), y(0)), h = Math.max(1, Math.abs(y(v) - y(0)));
      s += `<rect x="${x0 + j * inner}" y="${top}" width="${Math.max(1, inner - 1)}" height="${h}" rx="2" fill="${b.color}" pointer-events="none"/>`;
    });
    const every = Math.ceil(n / 18);
    if (i % every === 0) s += `<text x="${L + i * bw + bw / 2}" y="${H - 8}" text-anchor="middle">${r.tick}</text>`;
  });
  if (line) {
    const pts = rows.map((r, i) => `${L + i * bw + bw / 2},${y(r[line.k])}`);
    s += `<polyline points="${pts.join(' ')}" fill="none" stroke="${line.color}" stroke-width="2"/>`;
    rows.forEach((r, i) => { s += `<circle cx="${L + i * bw + bw / 2}" cy="${y(r[line.k])}" r="3" fill="${line.color}" pointer-events="none"/>`; });
  }
  // Invisible full-height columns catch the mouse and carry the month's bubble.
  const hit = rows.map((r, i) => {
    const lines = [...bars, ...(line ? [line] : [])].map((b) => `<div class="bub-row"><span><span class="dot" style="background:${b.color}"></span>${b.label}</span><b class="num">${money(r[b.k], true)}</b></div>`).join('');
    const rate = r.income > 0 ? `<p class="muted small">Savings rate ${pct(r.savings, r.income)}%</p>` : '';
    return `<rect class="hit" x="${L + i * bw}" y="0" width="${bw}" height="${H - B}" data-bub="${bub(`<div class="bub-head">${r.label}</div>${lines}${rate}`)}"/>`;
  }).join('');
  s = hit + s;
  const legend = [...bars, ...(line ? [line] : [])].map((b) => `<span><span class="dot" style="background:${b.color}"></span>${b.label}</span>`).join('');
  return `<div class="legend">${legend}</div><svg viewBox="0 0 ${W} ${H}" width="100%" role="img">${s}</svg>`;
}
// Stacked monthly bars for several categories, with amounts written on them where they fit.
function stackChart(rows, series) {
  const W = 1000, H = 300, L = 52, B = 26, T = 18, n = Math.max(1, rows.length), bw = (W - L) / n, w = bw * 0.72;
  const tot = rows.map((r) => series.reduce((a, s) => a + Math.max(0, r.v[s.id] || 0), 0));
  const max = Math.max(1, ...tot), y = (v) => T + ((max - v) / max) * (H - B - T);
  let s = '';
  for (const v of [max, max / 2, 0]) s += `<line x1="${L}" x2="${W}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${short(v)}</text>`;
  rows.forEach((r, i) => {
    const x = L + i * bw + (bw - w) / 2; let acc = 0;
    for (const sr of series) {
      const v = Math.max(0, r.v[sr.id] || 0); if (!v) continue;
      const top = y(acc + v), h = y(acc) - top; acc += v;
      const avg = rows.reduce((a, q) => a + Math.max(0, q.v[sr.id] || 0), 0) / n, d = v - avg;
      const tip = `<div class="bub-head"><span class="dot" style="background:${sr.color}"></span>${esc(sr.name)}</div><div class="bub-big">${money(v)}</div>
        <p class="muted small">${r.label} · ${pct(v, tot[i])}% of this bar</p>
        <p class="small">${Math.abs(d) < 100 ? 'About your average' : `<span class="${d > 0 ? 'bad' : 'good'}">${d > 0 ? '▲' : '▼'} ${money(Math.abs(d), true)}</span> <span class="muted">vs your ${money(avg, true)} average</span>`}</p>`;
      s += `<rect class="seg-rect" x="${x}" y="${top}" width="${w}" height="${Math.max(1, h)}" fill="${sr.color}" data-bub="${bub(tip)}"/>`;
      if (h >= 15 && w >= 38) s += `<text x="${x + w / 2}" y="${top + h / 2 + 4}" text-anchor="middle" class="on-bar" style="fill:${inkOn(sr.color)}">${short(v)}</text>`;
    }
    if (tot[i] && w >= 30) s += `<text x="${x + w / 2}" y="${y(tot[i]) - 5}" text-anchor="middle" class="bar-total">${short(tot[i])}</text>`;
    if (i % Math.ceil(n / 18) === 0) s += `<text x="${L + i * bw + bw / 2}" y="${H - 8}" text-anchor="middle">${r.tick}</text>`;
  });
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Monthly spending for the picked categories">${s}</svg>`;
}
function trends() {
  const all = C.months(st); const years = [...new Set(all.map((m) => +m.slice(0, 4)))];
  const ms = ui.trend === 'all' ? all : all.filter((m) => m.startsWith(ui.trend));
  const tick = (m) => (m.endsWith('-01') || m === ms[0] ? monthLabel(m, { month: 'short', year: '2-digit' }) : monthLabel(m, { month: 'short' }));
  const sums = ms.map((m) => ({ ...C.summarize(st, fl.list.filter(C.inMonth(m))), m, label: monthLabel(m), tick: tick(m) }));
  const used = st.specs.filter((s) => C.groupOf(st, s.id)?.kind !== 'income' && fl.list.some((t) => t.spec === s.id));
  if (!ui.trendSpecs) ui.trendSpecs = new Set(used.slice(0, 1).map((s) => s.id));
  const series = used.filter((s) => ui.trendSpecs.has(s.id)).map((s) => ({ id: s.id, name: s.name, color: C.specColor(st, s) }));
  const sRows = sums.map((r) => ({ label: r.label, tick: r.tick, v: r.bySpec }));
  const totals = series.map((sr) => ({ ...sr, sum: sums.reduce((a, r) => a + (r.bySpec[sr.id] || 0), 0) }));
  const ys = years.map((y) => ({ y, ...C.summarize(st, fl.list.filter(C.inYear(y))) }));
  const maxSave = Math.max(1, ...ys.map((r) => Math.abs(r.savings)));
  return `<p class="lede">${ui.trend === 'all' ? 'Every month since you started tracking.' : `Month by month through ${ui.trend}.`}</p>
    <div class="card"><h2>Income vs. spending</h2>
      ${chart(sums, [{ k: 'income', label: 'Income', color: METRIC.income }, { k: 'spending', label: 'Spending', color: METRIC.spending }], { k: 'savings', label: 'Savings', color: METRIC.savings })}</div>
    <div class="card mt"><h2>Compare categories</h2><div class="chips">${used.map((s) => `<button data-act="tspec" data-s="${s.id}" class="${ui.trendSpecs.has(s.id) ? 'on' : ''}" style="--c:${C.specColor(st, s)}"><span class="dot" style="background:${C.specColor(st, s)}"></span>${esc(s.name)}</button>`).join('')}
        ${ui.trendSpecs.size ? '<button class="link" data-act="tclear">Clear</button>' : ''}</div>
      ${series.length ? `<div class="legend mt">${totals.map((t) => `<span><span class="dot" style="background:${t.color}"></span>${esc(t.name)} <b class="num">${money(t.sum, true)}</b> <span class="muted">· ${money(t.sum / Math.max(1, ms.length), true)}/mo</span></span>`).join('')}
        ${series.length > 1 ? `<span>Together <b class="num">${money(totals.reduce((a, t) => a + t.sum, 0), true)}</b></span>` : ''}</div>${stackChart(sRows, series)}` : '<p class="muted small mt">Pick one or more above to see them month by month.</p>'}</div>
    <div class="card mt"><h2>Year by year</h2><table><thead><tr><th>Year</th><th class="amt">Income</th><th class="amt">Spending</th><th class="amt">Savings</th><th class="amt">Savings rate</th><th class="amt">Invested</th><th style="width:30%"></th></tr></thead><tbody>
      ${ys.map((r) => `<tr><td>${r.y}</td><td class="amt">${money(r.income, true)}</td><td class="amt">${money(r.spending, true)}</td><td class="amt ${r.savings < 0 ? 'bad' : ''}">${money(r.savings, true)}</td>
        <td class="amt">${r.income > 0 ? Math.round((r.savings / r.income) * 100) + '%' : '—'}</td><td class="amt">${money(r.invested, true)}</td>
        <td><div class="bars"><div class="track"><i style="width:${(Math.max(0, r.savings) / maxSave) * 100}%;background:var(--m-savings)"></i></div></div></td></tr>`).join('')}
      </tbody></table></div>`;
}

// ---------- highlights ----------
function highlights() {
  if (!st.txns.length) return '<p class="muted">Add some transactions first.</p>';
  let ms = C.months(st).map((m) => ({ m, ...C.summarize(st, fl.list.filter(C.inMonth(m))) }));
  const all = C.summarize(st, fl.list);
  const by = (k, dir = 1) => [...ms].sort((a, b) => dir * (b[k] - a[k]))[0];
  const done = ms.filter((r) => r.m < today().slice(0, 7)); if (done.length) ms = done; // a month still running is not a best, worst or typical one
  const best = by('savings'), worst = by('savings', -1), spendiest = by('spending');
  const dates = st.txns.map((t) => t.date).sort();
  const days = Math.round((Date.parse(dates[dates.length - 1]) - Date.parse(dates[0])) / 864e5);
  let run = 0, longest = 0; for (const r of ms) { run = r.savings > 0 ? run + 1 : 0; longest = Math.max(longest, run); }
  const expense = fl.list.filter((t) => t.spec && C.groupOf(st, t.spec)?.kind !== 'income');
  const per = {}, cnt = {};
  for (const t of expense) { per[t.desc] = (per[t.desc] || 0) + (t.type === 'back' ? -t.amt : t.amt); if (t.type === 'n') cnt[t.desc] = (cnt[t.desc] || 0) + 1; }
  const top = Object.entries(per).sort((a, b) => b[1] - a[1]).slice(0, 8);
  const freq = Object.entries(cnt).sort((a, b) => b[1] - a[1]).slice(0, 8);
  const biggest = expense.filter((t) => t.type === 'n').sort((a, b) => b.amt - a.amt)[0];
  const n = ms.length, avg = (k) => money(ms.reduce((a, r) => a + r[k], 0) / n, true);
  const card = (label, big, sub) => `<div class="card hl spot"><div class="muted small">${label}</div><div class="big num">${big}</div><div class="muted small">${sub}</div></div>`;
  return `<p class="lede">The standouts from everything you have tracked.</p><div class="grid g3">
    ${card('Tracking for', `${Math.floor(days / 365)} yrs, ${days % 365} days`, `${st.txns.length.toLocaleString()} transactions since ${dayLabel(dates[0])}, ${dates[0].slice(0, 4)}`)}
    ${card('Savings, all time', money(all.savings, true), `${all.income > 0 ? Math.round((all.savings / all.income) * 100) : 0}% of everything you earned`)}
    ${card('Invested, all time', money(all.invested, true), 'Net moved to investments')}
    ${card('Best month', money(best.savings, true), `saved in ${monthLabel(best.m)}`)}
    ${card('Toughest month', money(worst.savings, true), `in ${monthLabel(worst.m)}`)}
    ${card('Biggest spending month', money(spendiest.spending, true), monthLabel(spendiest.m))}
    ${card('A typical month', avg('savings') + ' saved', `${avg('income')} in · ${avg('spending')} out, on average`)}
    ${card('Months in a row saving', `${run} now`, `Longest streak: ${longest} months`)}
    ${biggest ? card('Largest single purchase', money(biggest.amt, true), `${esc(biggest.desc)} · ${dayLabel(biggest.date)}, ${biggest.date.slice(0, 4)}`) : ''}
  </div><div class="grid g2 mt">
    <div class="card"><h2>Where the most went</h2><ol class="list-rank">${top.map(([d, v]) => `<li><span>${esc(d)}</span><span class="num">${money(v, true)}</span></li>`).join('')}</ol></div>
    <div class="card"><h2>Most frequent</h2><ol class="list-rank">${freq.map(([d, c]) => `<li><span>${esc(d)}</span><span class="num">${c} times</span></li>`).join('')}</ol></div>
  </div>${calendar()}`;
}

// A year of days, shaded by how much went out. Click a day to see its transactions.
function calendar() {
  const years = [...new Set(C.months(st).map((m) => +m.slice(0, 4)))];
  if (!years.includes(ui.hy)) ui.hy = years[years.length - 1];
  const day = {}, what = {};
  for (const t of st.txns) {
    if (!t.date.startsWith(String(ui.hy)) || t.type !== 'n' || !t.spec || C.groupOf(st, t.spec)?.kind === 'income') continue;
    day[t.date] = (day[t.date] || 0) + t.amt; (what[t.date] ||= []).push(t);
  }
  const vals = Object.values(day).sort((a, b) => a - b), q = (p) => vals[Math.floor(p * (vals.length - 1))] || 0;
  const cuts = [q(0.25), q(0.5), q(0.75), q(0.93)], level = (v) => (!v ? 0 : 1 + cuts.filter((c) => v > c).length);
  const cell = 14, gap = 3, step = cell + gap, top = 18, left = 30;
  const jan1 = new Date(ui.hy, 0, 1), off = jan1.getDay();
  let svg = '', total = 0, busiest = null;
  for (let d = new Date(jan1); d.getFullYear() === ui.hy; d.setDate(d.getDate() + 1)) {
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const idx = Math.round((d - jan1) / 864e5) + off, x = left + Math.floor(idx / 7) * step, y = top + (idx % 7) * step, v = day[iso] || 0;
    total += v; if (v && (!busiest || v > day[busiest])) busiest = iso;
    if (d.getDate() === 1) svg += `<text x="${x}" y="${top - 6}">${d.toLocaleString('en-US', { month: 'short' })}</text>`;
    const top3 = (what[iso] || []).sort((a, b) => b.amt - a.amt).slice(0, 3).map((t) => `<div class="bub-row"><span>${esc(t.desc)}</span><span class="num">${money(t.amt, true)}</span></div>`).join('');
    const tip = `<div class="bub-head">${d.toLocaleString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}</div>${v ? `<div class="bub-big">${money(v, true)}</div>${top3}` : '<p class="muted small">Nothing spent</p>'}`;
    svg += `<rect class="day l${level(v)}" x="${x}" y="${y}" width="${cell}" height="${cell}" rx="3" data-bub="${bub(tip)}"${v ? ` data-act="day" data-d="${iso}"` : ''}/>`;
  }
  ['Mon', 'Wed', 'Fri'].forEach((l, i) => { svg += `<text x="0" y="${top + (1 + i * 2) * step + 11}">${l}</text>`; });
  const w = left + 54 * step, h = top + 7 * step;
  return `<div class="card mt"><div class="card-head"><h2>Your year of spending</h2><div class="seg">${years.map((y) => `<button data-act="hy" data-y="${y}" class="${y === ui.hy ? 'on' : ''}">${y}</button>`).join('')}</div></div>
    <p class="muted small">${money(total, true)} on ${vals.length} days, before repayments${busiest ? `. Biggest day: ${dayLabel(busiest)}, ${money(day[busiest], true)}` : ''}. Stronger color means more spent. Click a day to see it.</p>
    <svg class="cal" viewBox="0 0 ${w} ${h}" width="100%" role="img" aria-label="Daily spending in ${ui.hy}">${svg}</svg>
    <div class="cal-key small muted">Less <i class="day l0"></i><i class="day l1"></i><i class="day l2"></i><i class="day l3"></i><i class="day l4"></i><i class="day l5"></i> More</div></div>`;
}

// ---------- transactions ----------
function filtered() {
  const q = ui.q.trim().toLowerCase();
  return st.txns.filter((t) => (!ui.fMonth || t.date.startsWith(ui.fMonth)) && (!ui.fSpec || t.spec === ui.fSpec || (ui.fSpec === 'inv' && t.type === 'inv') || (ui.fSpec === 'credit' && fl.credit[t.id]) || (t.links || []).some((l) => st.txns.find((x) => x.id === l.id)?.spec === ui.fSpec)) &&
    (!ui.fGroup || spec(t.spec)?.group === ui.fGroup) && (!q || t.desc.toLowerCase().includes(q) || spec(t.spec)?.name.toLowerCase().includes(q)));
}
function txForm(t) {
  const type = t?.type || 'n', sp = t ? (t.spec ?? (type === 'back' ? 'none' : '')) : '';
  return `<div class="form" id="txform" data-id="${t?.id || ''}">
    <input type="date" name="date" value="${t?.date || today()}" required>
    <input name="desc" list="descs" placeholder="Description" value="${esc(t?.desc || '')}" data-ch="formdesc" autocomplete="off">
    <select name="type" data-ch="formtype">${typeOptions(type)}</select>
    <select name="spec">${specOptions(type, sp, st.ask[t?.desc] || [], t?.links ? 'Matched' : t?.credit ? 'Credit for later' : 'Unmatched')}</select>
    <input name="amt" inputmode="decimal" placeholder="Amount" value="${t ? (Math.abs(t.amt) / 100).toFixed(2) : ''}">
    <div style="display:flex;gap:6px"><button class="primary" data-act="txsave">Save</button><button data-act="txcancel">Cancel</button>${t ? '<button class="danger" data-act="txdel">Delete</button>' : ''}</div>
    <div class="hint" id="formhint">${t?.type === 'inv' && t.amt < 0 ? '<span class="muted">This is money moved back from investments.</span>' : ''}${t?.type === 'back' ? `<button class="link" data-act="match" data-id="${t.id}">${t.links || t.credit || t.spec ? 'Change what this was for' : 'Match it to a purchase'}</button>${fl.credit[t.id] ? ` <span class="muted">${money(fl.credit[t.id])} is waiting as a credit.</span>` : ''}` : ''}${t && fl.paid[t.id] ? `<span class="muted">You paid ${money(t.amt)}. ${money(fl.paid[t.id])} came back, so your share is ${money(t.amt - fl.paid[t.id])}.</span>` : ''}</div></div>`;
}
function txRows() {
  const groups = C.groupNights(filtered());
  let h = '', month = '';
  for (const g of groups.slice(0, ui.limit)) {
    const t = g.items[0], m = t.date.slice(0, 7);
    if (m !== month) { month = m; h += `<tr class="month"><td colspan="4">${monthLabel(m)}</td></tr>`; }
    const many = g.items.length > 1, open = ui.open.has(t.id), grow = ui.justOpened === t.id ? ' grow-in' : '';
    h += `<tr class="click${g.items.some((x) => x.id === ui.restored) ? ' returning' : ''}" data-act="${many ? 'toggle' : 'edit'}" data-id="${t.id}"><td class="muted" style="width:90px">${dayLabel(g.items[g.items.length - 1].date)}${many && g.items[0].date !== g.items[g.items.length - 1].date ? '–' + new Date(t.date + 'T12:00').getDate() : ''}</td>
      <td>${esc(g.desc)}${many ? `<span class="count">×${g.items.length} ${open ? '▾' : '▸'}</span>` : ''}</td><td>${chip(t)}</td><td class="amt">${amountCell({ ...t, amt: g.amt }, g.items.reduce((a, x) => a + (fl.paid[x.id] || 0), 0))}</td></tr>`;
    if (ui.editing === t.id && !many) h += `<tr class="${grow}"><td colspan="4">${txForm(t)}</td></tr>`;
    if (g.items.some((x) => x.id === ui.match?.id) && !attShown().has(ui.match.id)) h += `<tr class="${grow}"><td colspan="4">${matchPanel()}</td></tr>`;
    if (many && open) for (const it of g.items) {
      h += `<tr class="click${grow}" data-act="edit" data-id="${it.id}"><td class="muted small" style="padding-left:20px">${dayLabel(it.date)}</td><td class="small">${esc(it.desc)}</td><td></td><td class="amt small">${amountCell(it)}</td></tr>`;
      if (ui.editing === it.id) h += `<tr class="${ui.justOpened === it.id ? 'grow-in' : ''}"><td colspan="4">${txForm(it)}</td></tr>`;
    }
  }
  if (!groups.length) h = '<tr><td colspan="4" class="muted">No transactions match.</td></tr>';
  if (groups.length > ui.limit) h += `<tr><td colspan="4"><button class="link" data-act="more">Show more (${groups.length - ui.limit} left)</button></td></tr>`;
  return h;
}
function transactions() {
  const periods = [...new Set(st.txns.map((t) => t.date.slice(0, 4)))].sort().reverse();
  const opts = (list, sel, all) => `<option value="">${all}</option>` + list.map(([v, l]) => `<option value="${v}"${v === sel ? ' selected' : ''}>${esc(l)}</option>`).join('');
  return `${descList()}${attentionCard()}
    <div class="toolbar"><input type="search" placeholder="Search descriptions" value="${esc(ui.q)}" data-in="q">
      <select data-ch="fGroup">${opts(st.groups.map((g) => [g.id, g.name]), ui.fGroup, 'All groups')}</select>
      <select data-ch="fSpec">${opts([...st.specs.map((s) => [s.id, s.name]), ['inv', 'Invested'], ...(Object.keys(fl.credit).length || ui.fSpec === 'credit' ? [['credit', 'Credits for later']] : [])], ui.fSpec, 'All categories')}</select>
      <select data-ch="fMonth">${opts(periods.flatMap((y) => [[y, y], ...C.months(st).filter((m) => m.startsWith(y)).reverse().map((m) => [m, '  ' + monthLabel(m)])]), ui.fMonth, 'All dates')}</select>
      ${ui.q || ui.fGroup || ui.fSpec || ui.fMonth ? '<button class="link" data-act="clearf">Clear filters</button>' : ''}</div>
    ${ui.adding ? `<div class="card" style="margin-bottom:14px"><h2>New transaction</h2>${txForm(null)}</div>` : ''}
    <div class="card" style="padding:6px 10px"><table><tbody id="txlist">${txRows()}</tbody></table></div>`;
}
function readForm() {
  const f = $('#txform'); const v = (n) => f.querySelector(`[name=${n}]`).value.trim();
  return { f, id: f.dataset.id, date: v('date'), desc: v('desc'), type: v('type'), spec: v('spec'), amt: cents(v('amt')) };
}
function saveForm() {
  const { f, id, date, desc, type, spec: sp, amt } = readForm();
  const hint = $('#formhint'); const bad = (m) => { hint.innerHTML = `<span class="bad">${m}</span>`; };
  f.querySelectorAll('.invalid').forEach((e) => e.classList.remove('invalid'));
  if (!date) return bad('Pick a date.');
  if (!desc) { f.querySelector('[name=desc]').classList.add('invalid'); return bad('A description is required.'); }
  if (type !== 'inv' && !sp) { f.querySelector('[name=spec]').classList.add('invalid'); return bad('Pick a category.'); }
  if (!amt || (type !== 'inv' && amt < 0)) { f.querySelector('[name=amt]').classList.add('invalid'); return bad('Enter an amount above zero.'); }
  const mean = C.didYouMean(desc, C.knownDescs(st));
  if (mean && ui.hint !== desc) {
    ui.hint = desc;
    hint.innerHTML = `Did you mean <b>${esc(mean)}</b>? <button class="link" data-act="usemean" data-v="${esc(mean)}">Use ${esc(mean)}</button> · or press Save again to keep “${esc(desc)}”.`;
    return;
  }
  const i = st.txns.findIndex((x) => x.id === id);
  const t = { ...st.txns[i], id: id || C.newId('t'), date, desc, type, spec: type === 'inv' || sp === 'none' ? null : sp, amt: type === 'inv' ? amt : Math.abs(amt) };
  if (type !== 'back') { delete t.links; delete t.credit; delete t.on; } else if (t.spec) delete t.credit;
  if (i >= 0) st.txns[i] = t; else st.txns.push(t);
  ui.editing = ui.attEdit = null; ui.adding = false; ui.hint = null;
  commit();
}

// ---------- needs attention ----------
const attItems = () => C.attention(st);
const attShown = () => new Set(ui.attOpen ? attItems().slice(0, ui.attLimit).map((x) => x.t.id) : []);
function whereToLook(t) {
  const app = [[/venmo/i, 'Venmo'], [/cash app/i, 'Cash App'], [/apple cash/i, 'Apple Cash (in Wallet)'], [/zelle/i, 'Zelle, inside your bank’s app'], [/check/i, 'your bank’s app, where you can open a picture of the check']].find(([re]) => re.test(t.desc + ' ' + (t.raw || '')))?.[1]
    || (t.acct === 'card' ? 'your credit card activity' : 'your checking account');
  return `Look in ${app} around ${dayLabel(t.date)}, ${t.date.slice(0, 4)} for ${money(t.amt)}. The name or note there usually says what it was for.${t.raw ? ` Your bank called it “${t.raw}”.` : ''}`;
}
const iDot = (text) => `<button class="idot" data-bub="${bub(`<p class="small" style="margin:0">${esc(text)}</p>`)}" aria-label="${esc(text)}">i</button>`;
function attentionCard() {
  const all = attItems(); if (!all.length) return '';
  const why = { back: () => 'Repayment with no purchase', vague: () => 'Only says where it was paid', dup: (x) => `Same as one on ${dayLabel(x.other.date)}. Charged twice?` };
  const btns = {
    back: (t) => `<button data-act="match" data-id="${t.id}">${ui.match?.id === t.id ? 'Close' : 'Match it'}</button>`,
    vague: (t) => `<button data-act="attedit" data-id="${t.id}">${ui.attEdit === t.id ? 'Close' : 'Name it'}</button><button class="link" data-act="attok" data-id="${t.id}" data-w="vague">This is fine</button>`,
    dup: (t) => `<button data-act="attdel" data-id="${t.id}">Delete this one</button><button class="link" data-act="attok" data-id="${t.id}" data-w="dup">Both are real</button>`,
  };
  const left = all.length - ui.attLimit;
  return `<section class="card att"><button class="att-head" data-act="att" aria-expanded="${ui.attOpen}"><span class="att-n num">${all.length}</span><span class="att-title">Needs Attention</span><span class="muted small">${ui.attOpen ? 'Hide' : 'Show'}</span><span class="chev" aria-hidden="true"></span></button>
    ${ui.attOpen ? `<div class="att-list">${all.slice(0, ui.attLimit).map((x) => `<div class="att-row" data-flip="att-${x.t.id}"><span class="muted">${dayLabel(x.t.date)}<br><span class="small">${x.t.date.slice(0, 4)}</span></span>
        <span class="att-what"><b>${esc(x.t.desc)}</b>${x.why === 'dup' ? '' : iDot(whereToLook(x.t))}<br><span class="muted small">${why[x.why](x)}</span></span><span class="num">${amountCell(x.t)}</span><span class="att-do">${btns[x.why](x.t)}</span></div>
      ${ui.match?.id === x.t.id ? matchPanel() : ''}${ui.attEdit === x.t.id ? `<div class="att-form">${txForm(x.t)}</div>` : ''}`).join('')}</div>
      ${left > 0 ? `<button class="link att-more" data-act="attmore">Show older (${left}) <span class="chev" aria-hidden="true"></span></button>` : ''}` : ''}</section>`;
}
// Matching: pick the purchase(s) a repayment was for, or a category and month, or keep it as credit.
const matchPaid = () => C.flow({ ...st, txns: st.txns.map((t) => (t.id === ui.match.id ? { ...t, links: undefined } : t)) }).paid;
const placed = () => [...ui.match.picks.values()].reduce((a, b) => a + b, 0);
function matchList() {
  const b = st.txns.find((t) => t.id === ui.match.id), paid = matchPaid(), q = ui.match.q.trim().toLowerCase(), full = placed() >= b.amt;
  const shares = ['', 'the full amount', 'half', 'a third', 'a quarter', 'a fifth'], near = (p) => Math.abs(Date.parse(b.date) - Date.parse(p.date));
  const found = q ? st.txns.filter((p) => p.type === 'n' && p.spec && C.groupOf(st, p.spec)?.kind !== 'income' && (`${p.desc} ${spec(p.spec)?.name} ${(p.amt / 100).toFixed(2)}`).toLowerCase().includes(q))
    .sort((x, y) => near(x) - near(y)).slice(0, 12).map((p) => ({ p, share: 0 })) : C.suggest(st, b, paid);
  const picked = [...ui.match.picks.keys()].map((id) => st.txns.find((t) => t.id === id)).filter((p) => p && !found.some((x) => x.p.id === p.id)).map((p) => ({ p, share: 0 }));
  return [...picked, ...found].map(({ p, share }) => {
    const on = ui.match.picks.has(p.id), open = p.amt - (paid[p.id] || 0);
    return `<label class="m-row ${on ? 'on' : ''}"><input type="checkbox" data-ch="mpick" data-p="${p.id}" ${on ? 'checked' : ''} ${!on && (full || open <= 0) ? 'disabled' : ''}>
      <span><b>${esc(p.desc)}</b> <span class="muted small">${esc(spec(p.spec)?.name)} · ${dayLabel(p.date)}, ${p.date.slice(0, 4)}</span>${share ? ` <span class="m-share">${shares[share]}</span>` : ''}</span>
      <span class="num">${money(p.amt)}${open < p.amt ? `<div class="share">${money(open)} left to repay</div>` : ''}</span></label>`;
  }).join('') || `<p class="muted small">${q ? 'No purchases match that.' : 'No likely purchases near that date. Try the search above.'}</p>`;
}
function matchPanel() {
  const b = st.txns.find((t) => t.id === ui.match.id), used = placed(), left = b.amt - used, settled = b.links || b.credit || b.spec;
  return `<div class="match" id="match"><p><b>${money(b.amt)} came in on ${dayLabel(b.date)}, ${b.date.slice(0, 4)}.</b> What was it for? <span class="muted">Tick one or more purchases.</span></p>
    <div class="m-grid"><div><input type="search" data-in="mq" value="${esc(ui.match.q)}" placeholder="Search every purchase by name, category or amount" aria-label="Search purchases"><div id="mlist">${matchList()}</div></div>
    <div class="m-side">${ui.match.picks.size ? `${[...ui.match.picks].map(([id, amt]) => `<label class="m-amt"><span>${esc(st.txns.find((t) => t.id === id)?.desc)}</span><input data-ch="mamt" data-p="${id}" inputmode="decimal" value="${(amt / 100).toFixed(2)}"></label>`).join('')}
        <p class="small ${left ? '' : 'muted'}">${left ? `The other ${money(left)} will wait as a credit for later.` : 'All of it is placed. Lower an amount to add another purchase.'}</p>
        <button class="primary" data-act="msave">Save match</button>` : `<h3>Can’t find it?</h3><p class="muted small">Choose what it was for and the month it belongs to.</p>
        <select id="mspec" aria-label="Category">${specOptions('n', b.spec || '')}</select>
        <select id="mmonth" aria-label="Month">${[...new Set([b.on || b.date.slice(0, 7), ...C.months(st)])].sort().reverse().map((m) => `<option value="${m}"${m === (b.on || b.date.slice(0, 7)) ? ' selected' : ''}>${monthLabel(m)}</option>`).join('')}</select>
        <button data-act="mcat">Use this category</button>
        <button class="link" data-act="mcredit">Save it as a credit for a later purchase</button>`}
      ${settled ? '<button class="link danger" data-act="mclear">Make it unmatched again</button>' : ''}<button class="link" data-act="mclose">Cancel</button></div></div></div>`;
}
function settle(fields, label) {
  const b = st.txns.find((t) => t.id === ui.match.id); if (!b) return;
  delete b.links; delete b.credit; delete b.on; b.spec = null; Object.assign(b, fields);
  ui.match = null; ui.editing = null; commit(label);
}

// ---------- import ----------
const needs = (d) => d.include && (!d.desc.trim() || (d.type !== 'inv' && !d.spec));
function importPage() {
  if (ui.update) return updateReview();
  if (!ui.drafts) return `<p class="lede">Bring in new transactions from Capital One.</p>${ui.flash ? `<p class="good">${ui.flash}</p>` : ''}
    <label class="drop" style="display:block">Drop Capital One CSV files here, or <span style="color:var(--accent)">choose files</span>
      <input type="file" accept=".csv,.json" multiple hidden data-ch="files"></label>
    <div class="card mt small muted"><b>Getting the files:</b> in Capital One, open each account (checking and credit card) → <b>View more transactions</b> / <b>Download transactions</b> → choose <b>CSV</b> and a date range that covers everything since your last import. Overlap is fine: anything already imported is skipped.</div>`;
  const left = ui.drafts.filter(needs).length, inc = ui.drafts.filter((d) => d.include).length;
  return `${descList()}<div class="head"><h1 class="h-mid">Review ${ui.drafts.length} new transactions</h1><span class="grow"></span>
      <span class="muted small" id="leftcount">${left ? `${left} need your input` : 'All set'}</span>
      <button data-act="impcancel">Cancel</button><button class="primary" data-act="impsave" id="impsave" ${left ? 'disabled' : ''}>Save ${inc}</button></div>
    <p class="muted small">${ui.skipped} rows skipped (already imported, or card payments between your own accounts). Unchecked rows are ignored now and in future imports.</p>
    <div class="card" style="padding:6px 10px"><table class="review"><thead><tr><th></th><th>Date</th><th>Bank says</th><th style="width:28%">Description</th><th>Type</th><th>Category</th><th class="amt">Amount</th></tr></thead>
    <tbody>${ui.drafts.map((d, i) => draftRow(d, i)).join('')}</tbody></table></div>`;
}
// A Ledger update file: transactions and matches prepared outside the app, shown before anything changes.
function updateReview() {
  const u = ui.update, has = new Set(st.txns.map((t) => t.id)), name = (id) => { const t = st.txns.find((x) => x.id === id) || u.add?.find((x) => x.id === id); return t ? `${esc(t.desc)}, ${dayLabel(t.date)}` : 'missing'; };
  const add = (u.add || []).filter((t) => !has.has(t.id)), match = (u.match || []).filter((m) => { const b = st.txns.find((t) => t.id === m.back); return b && !b.links; });
  return `<div class="head"><h1 class="h-mid">Review this update</h1><span class="grow"></span><button data-act="updcancel">Cancel</button><button class="primary" data-act="updgo">Apply update</button></div>
    <p class="muted">${esc(u.note || '')} You can undo it afterwards.</p><div class="grid g2">
    <div class="card"><h2>${add.length} new transactions</h2><ul class="list-rank">${add.map((t) => `<li><span>${dayLabel(t.date)}, ${t.date.slice(0, 4)} · ${esc(t.desc)} <span class="muted small">${t.type === 'inv' ? 'Invested' : esc(spec(t.spec)?.name)}</span></span><span class="num">${money(t.amt)}</span></li>`).join('') || '<li class="muted">None, or already added.</li>'}</ul></div>
    <div class="card"><h2>${match.length} repayments matched</h2><ul class="list-rank">${match.map((m) => `<li><span>${name(m.back)} <span class="muted">→ ${m.links.map((l) => name(l.id)).join(' and ')}</span></span><span class="num">${money(st.txns.find((t) => t.id === m.back).amt)}</span></li>`).join('') || '<li class="muted">None, or already matched.</li>'}</ul></div></div>`;
}
function draftRow(d, i) {
  const mean = d.desc && C.didYouMean(d.desc, C.knownDescs(st));
  return `<tr class="${d.include ? '' : 'off'}" data-i="${i}"><td><input type="checkbox" data-ch="dinc" ${d.include ? 'checked' : ''} aria-label="Include"></td>
    <td class="muted" style="white-space:nowrap">${dayLabel(d.date)}</td><td><div class="raw" title="${esc(d.row.raw)}">${esc(d.row.raw)}</div></td>
    <td><input class="desc ${d.include && !d.desc.trim() ? 'invalid' : ''}" list="descs" value="${esc(d.desc)}" data-in="ddesc" data-ch="ddesc" placeholder="${esc(d.note || 'Description')}" autocomplete="off">
      ${d.note ? `<span class="badge">${esc(d.note)}</span>` : ''}${mean ? ` <span class="small">Did you mean <button class="link" data-act="dmean" data-v="${esc(mean)}">${esc(mean)}</button>?</span>` : ''}</td>
    <td><select data-ch="dtype">${typeOptions(d.type)}</select></td>
    <td><select data-ch="dspec" class="${d.include && d.type !== 'inv' && !d.spec ? 'invalid' : ''}">${specOptions(d.type, d.spec, st.ask[d.desc] || [])}</select></td>
    <td class="amt">${d.type === 'inv' ? (d.amt < 0 ? '← ' : '→ ') + money(Math.abs(d.amt)) : money(d.amt)}</td></tr>`;
}
async function readFiles(files) {
  const seen = new Set([...st.seen, ...(ui.drafts || []).map((d) => d.key), ...ui.skipKeys]);
  const drafts = ui.drafts || []; let skipped = 0; const errors = [];
  for (const f of files) {
    if (/\.json$/i.test(f.name)) {
      let u = null; try { u = JSON.parse(await f.text()); } catch { /* reported below */ }
      if (u?.ledgerUpdate === 1) { ui.update = u; ui.flash = ''; return render(); }
      errors.push(`${f.name}: not a Ledger update file. To bring back a backup, use Settings.`); continue;
    }
    let rows; try { rows = C.parseBankCsv(await f.text()); } catch (e) { errors.push(`${f.name}: ${e.message}`); continue; }
    C.importKeys(rows).forEach((key, i) => {
      if (seen.has(key)) { skipped++; return; }
      seen.add(key);
      const c = C.classify(rows[i], st);
      if (c.skip) { skipped++; ui.skipKeys.push(key); return; }
      drafts.push({ ...c, spec: c.type === 'back' && !c.spec && !st.ask[c.desc] ? 'none' : c.spec ?? '', key, row: rows[i], include: true });
    });
  }
  drafts.sort((a, b) => a.date.localeCompare(b.date));
  ui.skipped += skipped; ui.flash = '';
  if (errors.length) alert(errors.join('\n'));
  if (!drafts.length && !skipped) return render();
  if (!drafts.length) { ui.drafts = null; ui.flash = `Nothing new: all ${skipped} rows were already imported or were card payments.`; markSkipped(); return render(); }
  ui.drafts = drafts; render();
}
function markSkipped() { if (ui.skipKeys.length) { st.seen.push(...ui.skipKeys); ui.skipKeys = []; save(); } }
function refreshImportHead() {
  const left = ui.drafts.filter(needs).length; const b = $('#impsave');
  b.disabled = !!left; b.textContent = `Save ${ui.drafts.filter((d) => d.include).length}`;
  $('#leftcount').textContent = left ? `${left} need your input` : 'All set';
}
function saveImport() {
  let n = 0; const seen = new Set(st.seen);
  for (const d of ui.drafts) {
    if (seen.has(d.key)) continue; // another tab imported it meanwhile
    st.seen.push(d.key);
    if (!d.include) continue;
    const t = { id: C.newId('t'), date: d.date, desc: d.desc.trim(), type: d.type, spec: d.type === 'inv' || d.spec === 'none' ? null : d.spec, amt: d.amt, raw: d.row.raw, acct: d.row.acct };
    st.txns.push(t); C.learn(st, d.row, t); n++;
  }
  st.seen.push(...ui.skipKeys); ui.skipKeys = [];
  ui.drafts = null; ui.skipped = 0; ui.flash = `Saved ${n} transactions.`;
  commit(`Imported ${n} transactions`);
}

// ---------- categories ----------
function categories() {
  const count = {}; for (const t of st.txns) count[t.spec] = (count[t.spec] || 0) + 1;
  const kinds = { income: 'Income', necessary: 'Necessary', nonessential: 'Non Essential' };
  const groupHtml = (g) => {
    const ss = st.specs.filter((s) => s.group === g.id);
    return `<div class="cat-group card"><div class="gh"><input type="color" value="${g.color}" data-ch="gcolor" data-g="${g.id}" aria-label="Group color">
        <input type="text" value="${esc(g.name)}" data-ch="gname" data-g="${g.id}" style="font-weight:600;width:240px"><span class="muted small">counts as ${kinds[g.kind]}</span>
        ${ss.length ? '' : `<button class="link danger" data-act="gdel" data-g="${g.id}">Remove group</button>`}</div>
      ${ss.map((s, i) => `<div class="cat-row ${s.archived ? 'archived' : ''}" data-row="${s.id}" data-flip="cat-${s.id}">
        <button class="grip" data-grip aria-label="Drag to reorder ${esc(s.name)}" title="Drag to reorder"><svg viewBox="0 0 10 16" width="10" height="16" aria-hidden="true"><g fill="currentColor"><circle cx="2" cy="3" r="1.4"/><circle cx="8" cy="3" r="1.4"/><circle cx="2" cy="8" r="1.4"/><circle cx="8" cy="8" r="1.4"/><circle cx="2" cy="13" r="1.4"/><circle cx="8" cy="13" r="1.4"/></g></svg></button>
        <input type="color" value="${C.specColor(st, s)}" data-ch="scolor" data-s="${s.id}" aria-label="Color for ${esc(s.name)}">
        <input type="text" value="${esc(s.name)}" data-ch="sname" data-s="${s.id}">
        <span class="muted small">${count[s.id] || 0} txns</span>
        <label class="small"><input type="checkbox" data-ch="sarch" data-s="${s.id}" ${s.archived ? 'checked' : ''}> Archived</label>
        <span><button class="link" data-act="smove" data-s="${s.id}" data-n="-1" ${i ? '' : 'disabled'} aria-label="Move up">↑</button> <button class="link" data-act="smove" data-s="${s.id}" data-n="1" ${i < ss.length - 1 ? '' : 'disabled'} aria-label="Move down">↓</button></span>
        <button class="link danger" data-act="sdel" data-s="${s.id}">Delete</button></div>
        ${ui.deleting === s.id ? `<div class="banner">Move its ${count[s.id]} transactions to <select id="moveto">${specOptions('n', '').replace(`<option value="${s.id}">${esc(s.name)}</option>`, '')}</select>
          <button class="danger" data-act="sdelgo" data-s="${s.id}">Delete ${esc(s.name)}</button><button data-act="sdelno">Cancel</button></div>` : ''}`).join('')}
      <div class="cat-row"><span></span><span></span><input type="text" placeholder="New category…" id="new-${g.id}"><span></span><span></span><span></span><button data-act="sadd" data-g="${g.id}">Add</button></div></div>`;
  };
  const askRows = Object.entries(st.ask).map(([d, ids]) => `<li><span><b>${esc(d)}</b> → ${ids.filter(spec).map((id) => esc(spec(id).name)).join(', ')}</span><button class="link danger" data-act="askdel" data-d="${esc(d)}">Remove</button></li>`).join('');
  return `${descList()}
    <p class="muted small">Renaming updates every past transaction. Archived categories keep their history but leave the pick lists.</p>
    ${st.groups.map(groupHtml).join('')}
    <div class="card"><h2>Add a group</h2><div class="toolbar"><input id="ng-name" placeholder="Name, e.g. Kids"><select id="ng-kind">${Object.entries(kinds).map(([k, l]) => `<option value="${k}">Counts as ${l}</option>`).join('')}</select><button data-act="gadd">Add group</button></div></div>
    <div class="grid g2 mt">
      <div class="card"><h2>Bulk re-tag</h2><div class="toolbar"><input type="search" placeholder="Description contains…" value="${esc(ui.rq)}" data-in="rq">
        <select data-ch="rfrom"><option value="">from any category</option>${st.specs.map((s) => `<option value="${s.id}"${s.id === ui.rfrom ? ' selected' : ''}>${esc(s.name)}</option>`).join('')}</select></div>
        <div id="retag">${retagHtml()}</div></div>
      <div class="card"><h2>Merge descriptions</h2><p class="muted small">Turns every “from” into “to”, in history and in what the import remembers.</p>
        <div class="toolbar"><input id="mfrom" list="descs" placeholder="From, e.g. Crunchy Roll"><input id="mto" list="descs" placeholder="To, e.g. Crunchyroll"><button data-act="merge">Merge</button></div></div>
    </div>
    <div class="card mt"><h2>Always ask</h2><p class="muted small">These descriptions never get a category picked for you. You choose each time, with these offered first.</p>
      <ul class="list-rank">${askRows || '<li class="muted">None yet.</li>'}</ul>
      <div class="toolbar mt"><input id="askd" list="descs" placeholder="Description, e.g. Uber"><select id="asks" multiple size="5">${specOptions('n', '').replace('<option value="">Choose…</option>', '')}</select><button data-act="askadd">Add</button></div>
      <p class="muted small">Hold ⌘ to pick several.</p></div>`;
}
function retagMatches() { const q = ui.rq.trim().toLowerCase(); return q || ui.rfrom ? st.txns.filter((t) => t.type !== 'inv' && !t.links && (!q || t.desc.toLowerCase().includes(q)) && (!ui.rfrom || t.spec === ui.rfrom)) : []; }
function retagHtml() {
  const m = retagMatches(); if (!m.length) return '<p class="muted small">Type part of a description to find transactions.</p>';
  const by = {}; for (const t of m) by[t.desc] = (by[t.desc] || 0) + 1;
  return `<p class="small">${m.length} matches: ${Object.entries(by).slice(0, 12).map(([d, c]) => `${esc(d)} (${c})`).join(', ')}${Object.keys(by).length > 12 ? '…' : ''}</p>
    <div class="toolbar">Move to <select id="rto">${specOptions('n', '')}</select><button class="primary" data-act="retag">Move ${m.length}</button></div>`;
}

// ---------- settings ----------
function settings() {
  return `<div class="grid g2">
    <div class="card"><h2>You</h2><div class="toolbar"><label>Name <input data-ch="name" value="${esc(st.settings.name)}" placeholder="Your first name"></label></div>
      <div class="toolbar"><label>Monthly savings goal $ <input data-ch="goal" inputmode="decimal" value="${st.settings.goal || ''}" placeholder="optional" style="width:110px"></label></div></div>
    <div class="card"><h2>Backup</h2><p class="small">Folder: <b>${esc(store.folder?.name || 'none')}</b>. Every change is saved there as <code>ledger-backup.json</code>, plus a copy for each of the last 7 days and one per month.</p>
      <p class="muted small">On a new computer: open Ledger, choose the same iCloud folder, and everything comes back.</p>
      <div class="toolbar"><button data-act="backupnow">Back up now</button><button data-act="folder">Change folder</button><button class="danger" data-act="restore">Restore a backup…</button></div>
      ${ui.copies ? `<ul class="list-rank">${ui.copies.map((c) => `<li><span>${new Date(c.at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })} <span class="muted small">${c.n === null ? 'damaged, cannot be used' : `${c.n.toLocaleString()} transactions${c.name === 'ledger-backup.json' ? ', latest' : ''}`}</span></span>${c.n === null ? '' : `<button class="link" data-act="restorego" data-f="${esc(c.name)}">Use this one</button>`}</li>`).join('') || '<li class="muted">No backups in that folder yet.</li>'}</ul>` : ''}</div>
    <div class="card"><h2>Colors</h2><div class="swatches">${Object.entries(SCHEMES).map(([k, s]) => `<button class="swatch ${k === st.settings.scheme ? 'on' : ''}" data-act="scheme" data-k="${k}">${[s.wash, ...s.colors, s.accent].map((c) => `<span style="background:${c}"></span>`).join('')} ${s.name}</button>`).join('')}</div>
      <p class="muted small">Light or dark follows your Mac. Change any single color on the Categories page.</p></div>
  </div>`;
}

// ---------- events ----------
const acts = {
  reconnect: async () => { if (await store.reconnect()) await store.backup(st); renderStatus(); },
  step: (el) => { const n = +el.dataset.n; ui.slide = n; if (ui.period === 'month') ui.ym = shiftMonth(ui.ym, n); else ui.y += n; render(); },
  period: (el) => { ui.period = el.dataset.p; ui.cmp = 'prev'; ui.cmpTo = ''; render(); },
  cmp: (el) => { ui.cmp = el.dataset.k; render(); },
  hy: (el) => { ui.hy = +el.dataset.y; render(); },
  nav: () => { // toggled in place so the menu slides instead of snapping
    ui.navOpen = !ui.navOpen; localStorage.setItem('ledger.nav', ui.navOpen ? 'open' : 'closed');
    $('.shell').classList.toggle('nav-closed', !ui.navOpen); $('#nav').inert = !ui.navOpen;
    const b = $('.navtoggle'); b.setAttribute('aria-expanded', ui.navOpen); b.querySelector('.nt-label').textContent = `${ui.navOpen ? 'Hide' : 'Show'} menu`;
  },
  day: (el) => { Object.assign(ui, { fMonth: el.dataset.d, fSpec: '', fGroup: '', q: '' }); location.hash = 'transactions'; },
  drill: (el) => { Object.assign(ui, { fSpec: el.dataset.spec, fGroup: '', q: '', fMonth: ui.period === 'month' ? ui.ym : String(ui.y) }); location.hash = 'transactions'; },
  trend: (el) => { ui.trend = el.dataset.k; render(); },
  tspec: (el) => { const id = el.dataset.s; ui.trendSpecs.has(id) ? ui.trendSpecs.delete(id) : ui.trendSpecs.add(id); render(); },
  tclear: () => { ui.trendSpecs.clear(); render(); },
  add: () => { ui.adding = true; ui.editing = ui.match = ui.attEdit = null; ui.hint = null; render(); $('#txform [name=desc]').focus(); },
  edit: (el) => { ui.editing = ui.editing === el.dataset.id ? null : el.dataset.id; ui.justOpened = ui.editing; ui.adding = false; ui.match = ui.attEdit = null; ui.hint = null; render(); },
  toggle: (el) => { const id = el.dataset.id; ui.open.has(id) ? ui.open.delete(id) : (ui.open.add(id), ui.justOpened = id); render(); },
  more: () => { ui.limit += 250; $('#txlist').innerHTML = txRows(); },
  clearf: () => { Object.assign(ui, { q: '', fGroup: '', fSpec: '', fMonth: '' }); render(); },
  txsave: saveForm,
  txcancel: () => { ui.editing = ui.attEdit = null; ui.adding = false; render(); },
  txdel: () => { // no "are you sure": it leaves visibly and Undo brings it back to the same spot
    const { id } = readForm(), t = st.txns.find((x) => x.id === id); if (!t) return;
    const rows = [app.querySelector(`tr[data-id="${id}"]`), $('#txform')?.closest('tr')].filter(Boolean);
    const done = () => { st.txns = st.txns.filter((x) => x.id !== id); ui.editing = ui.attEdit = null; commit(`Deleted “${t.desc}”`); };
    if (M.still()) return done();
    Promise.all(rows.map((r) => r.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateX(-24px)' }], { duration: 220, easing: 'ease-in', fill: 'forwards' }).finished)).then(done);
  },
  undo,
  att: () => { ui.attOpen = !ui.attOpen; localStorage.setItem('ledger.att', ui.attOpen ? 'open' : 'closed'); render(); },
  attmore: () => { ui.attLimit += 10; render(); },
  attok: (el) => { const t = st.txns.find((x) => x.id === el.dataset.id); t.ok = [...(t.ok || []), el.dataset.w]; commit('Marked as fine'); },
  attdel: (el) => { const t = st.txns.find((x) => x.id === el.dataset.id); st.txns = st.txns.filter((x) => x !== t); commit(`Deleted “${t.desc}”`); },
  attedit: (el) => { ui.attEdit = ui.attEdit === el.dataset.id ? null : el.dataset.id; ui.editing = ui.match = null; ui.adding = false; render(); $('#txform [name=desc]')?.select(); },
  goatt: () => { ui.attOpen = true; if (route() === 'transactions') render(); else location.hash = 'transactions'; },
  match: (el) => {
    const t = st.txns.find((x) => x.id === el.dataset.id);
    ui.match = ui.match?.id === t.id ? null : { id: t.id, q: '', picks: new Map((t.links || []).filter((l) => st.txns.some((x) => x.id === l.id)).map((l) => [l.id, l.amt])) };
    ui.editing = ui.attEdit = null; ui.adding = false; render(); $('#match')?.scrollIntoView({ block: 'nearest' });
  },
  msave: () => { const links = [...ui.match.picks].filter(([, amt]) => amt > 0).map(([id, amt]) => ({ id, amt })); if (links.length) settle({ links }, 'Matched the repayment'); },
  mcat: () => { const id = $('#mspec').value; if (!id) { $('#mspec').classList.add('invalid'); return; } settle({ spec: id, on: $('#mmonth').value }, `Applied to ${spec(id).name}, ${monthLabel($('#mmonth').value)}`); },
  mcredit: () => settle({ credit: true }, 'Saved as a credit for later'),
  mclear: () => settle({}, 'Made it unmatched'),
  mclose: () => { ui.match = null; render(); },
  updcancel: () => { ui.update = null; render(); },
  updgo: () => {
    try {
      const n = C.applyUpdate(st, ui.update); ui.update = null;
      ui.flash = `Added ${n.added} transactions and matched ${n.matched} repayments.`; commit('Applied the update');
    } catch (e) { st = structuredClone(last); ui.update = null; toast(e.message); render(); }
  },
  usemean: (el) => { $('#txform [name=desc]').value = el.dataset.v; ui.hint = null; saveForm(); },
  impcancel: () => { ui.drafts = null; ui.skipped = 0; ui.skipKeys = []; render(); },
  impsave: saveImport,
  dmean: (el) => { const i = +el.closest('tr').dataset.i; ui.drafts[i].desc = el.dataset.v; render(); },
  sadd: (el) => {
    const inp = $('#new-' + el.dataset.g); const name = inp.value.trim(); if (!name) return;
    if (C.specByName(st, name)) return alert(`“${name}” already exists.`);
    st.specs.push({ id: C.newId('s_'), name, group: el.dataset.g, color: null, archived: false }); commit();
  },
  smove: (el) => {
    const s = spec(el.dataset.s); const sibs = st.specs.filter((x) => x.group === s.group); const j = sibs.indexOf(s) + +el.dataset.n;
    const a = st.specs.indexOf(s), b = st.specs.indexOf(sibs[j]); [st.specs[a], st.specs[b]] = [st.specs[b], st.specs[a]]; commit();
  },
  sdel: (el) => {
    const id = el.dataset.s;
    if (!st.txns.some((t) => t.spec === id)) { const { name } = spec(id); st.specs = st.specs.filter((s) => s.id !== id); return commit(`Deleted “${name}”`); }
    ui.deleting = id; render();
  },
  sdelgo: (el) => {
    const id = el.dataset.s, to = $('#moveto').value; if (!to) return alert('Pick where its transactions should go.');
    for (const t of st.txns) if (t.spec === id) t.spec = to;
    for (const r of Object.values(st.rules)) if (r.spec === id) r.spec = to;
    const { name } = spec(id); st.specs = st.specs.filter((s) => s.id !== id); ui.deleting = null; commit(`Deleted “${name}”`);
  },
  sdelno: () => { ui.deleting = null; render(); },
  gadd: () => {
    const name = $('#ng-name').value.trim(); if (!name) return;
    st.groups.push({ id: C.newId('g'), name, kind: $('#ng-kind').value, color: '#8a8f98' }); commit();
  },
  gdel: (el) => { st.groups = st.groups.filter((g) => g.id !== el.dataset.g); commit(); },
  retag: () => {
    const to = $('#rto').value; if (!to) return alert('Pick a category to move them to.');
    const m = retagMatches();
    for (const t of m) t.spec = to; ui.rq = ''; ui.rfrom = ''; commit(`Moved ${m.length} transactions to ${spec(to).name}`);
  },
  merge: () => {
    const from = $('#mfrom').value.trim(), to = $('#mto').value.trim(); if (!from || !to || from === to) return;
    const n = st.txns.filter((t) => t.desc === from).length; if (!n) return alert(`No transactions are described as “${from}”.`);
    for (const t of st.txns) if (t.desc === from) t.desc = to;
    for (const r of Object.values(st.rules)) if (r.desc === from) r.desc = to;
    if (st.ask[from]) { st.ask[to] = st.ask[from]; delete st.ask[from]; }
    commit(`Renamed ${n} “${from}” to “${to}”`);
  },
  askadd: () => {
    const d = $('#askd').value.trim(); const ids = [...$('#asks').selectedOptions].map((o) => o.value).filter(Boolean);
    if (!d || !ids.length) return alert('Type a description and pick at least one category.');
    st.ask[d] = ids; commit();
  },
  askdel: (el) => { delete st.ask[el.dataset.d]; commit(); },
  scheme: (el) => {
    const s = SCHEMES[el.dataset.k]; st.settings.scheme = el.dataset.k;
    ['income', 'necessary', 'nonessential'].forEach((k, i) => st.groups.filter((g) => g.kind === k).forEach((g) => { g.color = s.colors[i]; }));
    applyScheme(); commit();
  },
  backupnow: async () => { if (!(await store.canWrite()) && !(await store.reconnect())) return; await store.backup(st); alert(store.error ? 'Backup failed: ' + store.error : 'Backed up.'); },
  folder: async () => { try { await store.pickFolder(); await store.backup(st); render(); } catch (e) { if (e.name !== 'AbortError') alert(e.message); } },
  restore: async () => {
    if (!(await store.canWrite()) && !(await store.reconnect())) return;
    ui.copies = await Promise.all((await store.listBackups()).map(async (c) => ({ ...c, n: await store.readBackup(c.name).then((b) => b.txns.length, () => null) })));
    render();
  },
  restorego: async (el) => {
    try { const b = await store.readBackup(el.dataset.f); if (!b) throw new Error('That backup is no longer in the folder.'); st = b; ui.copies = null; applyScheme(); commit(`Restored ${b.txns.length.toLocaleString()} transactions`); }
    catch (e) { toast(e.message); render(); }
  },
};
const changes = {
  page: (el) => { location.hash = el.value; },
  pickperiod: (el) => { const cur = ui.period === 'month' ? ui.ym : String(ui.y); ui.slide = Math.sign(el.value.localeCompare(cur)); if (ui.period === 'month') ui.ym = el.value; else ui.y = +el.value; render(); },
  compare: (el) => { ui.compare = el.checked; render(); },
  cmpto: (el) => { ui.cmpTo = el.value; render(); },
  details: (el) => { ui.details = el.checked; render(); },
  fullSpan: (el) => { ui.fullSpan = el.checked; render(); },
  mpick: (el) => {
    const id = el.dataset.p, picks = ui.match.picks;
    if (picks.has(id)) picks.delete(id);
    else picks.set(id, Math.min(st.txns.find((t) => t.id === ui.match.id).amt - placed(), st.txns.find((t) => t.id === id).amt - (matchPaid()[id] || 0)));
    render();
  },
  mamt: (el) => {
    const id = el.dataset.p, picks = ui.match.picks, b = st.txns.find((t) => t.id === ui.match.id), p = st.txns.find((t) => t.id === id);
    picks.set(id, Math.max(0, Math.min(cents(el.value) || 0, p.amt - (matchPaid()[id] || 0), b.amt - placed() + picks.get(id)))); render();
  },
  fGroup: (el) => { ui.fGroup = el.value; ui.limit = 250; render(); },
  fSpec: (el) => { ui.fSpec = el.value; ui.limit = 250; render(); },
  fMonth: (el) => { ui.fMonth = el.value; ui.limit = 250; render(); },
  formtype: (el) => { const f = $('#txform'); f.querySelector('[name=spec]').innerHTML = specOptions(el.value, '', st.ask[f.querySelector('[name=desc]').value] || []); },
  formdesc: (el) => {
    const f = $('#txform'); const sel = f.querySelector('[name=spec]'); const desc = el.value.trim();
    const ask = st.ask[desc]; const u = C.usualFor(st, desc);
    if (ask) { sel.innerHTML = specOptions(f.querySelector('[name=type]').value, '', ask); return; }
    if (u && !sel.value) { f.querySelector('[name=type]').value = u.type; sel.innerHTML = specOptions(u.type, u.spec ?? (u.type === 'back' ? 'none' : '')); }
  },
  files: (el) => readFiles(el.files),
  dinc: (el) => { const d = ui.drafts[+el.closest('tr').dataset.i]; d.include = el.checked; el.closest('tr').classList.toggle('off', !d.include); refreshImportHead(); },
  ddesc: (el) => {
    const i = +el.closest('tr').dataset.i, d = ui.drafts[i]; d.desc = el.value.trim();
    const u = st.ask[d.desc] ? null : C.usualFor(st, d.desc);
    if (st.ask[d.desc]) d.spec = '';
    else if (u && !d.spec) { d.type = u.type; d.spec = u.spec ?? (u.type === 'back' ? 'none' : ''); }
    fillSimilar(d); render();
  },
  dtype: (el) => { const d = ui.drafts[+el.closest('tr').dataset.i]; d.type = el.value; d.spec = el.value === 'back' ? 'none' : ''; render(); },
  dspec: (el) => { const d = ui.drafts[+el.closest('tr').dataset.i]; d.spec = el.value; fillSimilar(d); render(); },
  rfrom: (el) => { ui.rfrom = el.value; $('#retag').innerHTML = retagHtml(); },
  gcolor: (el) => { st.groups.find((g) => g.id === el.dataset.g).color = el.value; commit(); },
  gname: (el) => { const v = el.value.trim(); if (v) st.groups.find((g) => g.id === el.dataset.g).name = v; commit(); },
  scolor: (el) => { spec(el.dataset.s).color = el.value; commit(); },
  sname: (el) => {
    const s = spec(el.dataset.s), v = el.value.trim();
    if (!v || (C.specByName(st, v) && C.specByName(st, v) !== s)) { alert(v ? `“${v}” already exists.` : 'A name is required.'); return render(); }
    s.name = v; commit();
  },
  sarch: (el) => { spec(el.dataset.s).archived = el.checked; commit(); },
  name: (el) => { st.settings.name = el.value.trim(); commit(); },
  goal: (el) => { st.settings.goal = Math.max(0, parseFloat(el.value.replace(/[$,]/g, '')) || 0); commit(); },
};
// A label typed on one row fills other blank rows from the same merchant.
function fillSimilar(d) {
  if (!d.desc || /VENMO|CASH APP|APPLE CASH|ZELLE/i.test(d.row.raw)) return;
  const k = C.merchantKey(d.row.raw);
  for (const o of ui.drafts) if (o !== d && !o.desc && C.merchantKey(o.row.raw) === k) Object.assign(o, { desc: d.desc, spec: o.type === d.type ? d.spec : o.spec, note: '' });
}
const inputs = {
  mq: (el) => { ui.match.q = el.value; $('#mlist').innerHTML = matchList(); },
  q: (el) => { ui.q = el.value; ui.limit = 250; $('#txlist').innerHTML = txRows(); },
  rq: (el) => { ui.rq = el.value; $('#retag').innerHTML = retagHtml(); },
  ddesc: (el) => { const d = ui.drafts[+el.closest('tr').dataset.i]; d.desc = el.value; el.classList.toggle('invalid', d.include && !d.desc.trim()); refreshImportHead(); },
};
// A dragged category lands at position `to` among its group's categories.
function dropSpec(id, to) {
  const s = spec(id); if (!s) return;
  const sibs = st.specs.filter((x) => x.group === s.group && x !== s); sibs.splice(to, 0, s);
  st.specs = st.specs.filter((x) => x.group !== s.group).concat(sibs); commit();
}
// One floating bubble follows the mouse over anything with data-bub.
function moveBubble(e) {
  const b = $('#bubble'); if (!b) return;
  const el = e.target.closest?.('[data-bub]'), html = el && bubbles[el.dataset.bub];
  if (!html) { b.hidden = true; return; }
  if (b.dataset.k !== el.dataset.bub) { b.innerHTML = html; b.dataset.k = el.dataset.bub; }
  b.hidden = false;
  const w = b.offsetWidth, h = b.offsetHeight;
  const x = Math.min(innerWidth - w - 8, Math.max(8, e.clientX - w / 2)), y = e.clientY - h - 14 < 8 ? e.clientY + 18 : e.clientY - h - 14;
  b.style.transform = `translate(${x}px, ${y}px)`;
}
// Shortcuts, skipped while typing.
function onKey(e) {
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('[role=button][data-act]')) { e.preventDefault(); e.target.click(); return; }
  if (e.metaKey && !e.shiftKey && e.key === 'z' && !e.target.closest?.('input, textarea')) { e.preventDefault(); undo(); return; }
  if (e.metaKey || e.ctrlKey || e.altKey || e.target.closest?.('input, select, textarea, [role=button]')) return;
  const r = route(), period = PERIOD_PAGES.has(r);
  const k = e.key.toLowerCase(), act = {
    arrowleft: () => period && acts.step({ dataset: { n: -1 } }), arrowright: () => period && acts.step({ dataset: { n: 1 } }),
    m: () => period && acts.period({ dataset: { p: 'month' } }), y: () => period && acts.period({ dataset: { p: 'year' } }),
    c: () => period && (ui.compare = !ui.compare, render()), d: () => r === 'breakdown' && (ui.details = !ui.details, render()),
    '[': () => acts.nav(),
  }[k];
  if (act) { e.preventDefault(); act(); }
}
function onClick(e) { const el = e.target.closest('[data-act]'); if (!el || el.disabled) return; if (el.tagName === 'BUTTON') e.preventDefault(); acts[el.dataset.act]?.(el, e); }
function onChange(e) { const el = e.target.closest('[data-ch]'); if (el) changes[el.dataset.ch]?.(el, e); }
function onInput(e) { const el = e.target.closest('[data-in]'); if (el) inputs[el.dataset.in]?.(el, e); }
boot().catch((e) => { app.innerHTML = `<div class="welcome card"><h1>Something went wrong</h1><p class="bad">${esc(e.message)}</p></div>`; });
