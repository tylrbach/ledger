import * as C from './core.js';
import { store } from './store.js';
import * as M from './motion.js';

const app = document.getElementById('app');
let st = null;
let fl = { list: [], paid: {}, credit: {} }; // C.flow(st), refreshed on every render: what all totals are built from
const ui = {
  trip: '', tripNew: false, tripQ: '', ruleQ: '', ruleMax: 60, rulePast: null,
  shots: [], bals: [], reading: '', // pictures being imported
  period: 'month', ym: '', y: 0, cmp: 'prev', compare: false, cmpTo: '',
  q: '', fGroup: '', fSpec: '', fMonth: '', limit: 250, open: new Set(), editing: null, adding: false, hint: null,
  drafts: null, skipKeys: [], skipped: 0, flash: '', update: null, copies: null, toast: null,
  match: null, homeEdit: false, attEdit: null, attLimit: 5, attOpen: localStorage.getItem('ledger.att') !== 'closed', fullSpan: false,
  view: localStorage.getItem('ledger.view') || 'flow', nw: localStorage.getItem('ledger.nw') || 'all', nwDraw: false, billOpen: '', billMonth: '',
  guide: '', maps: [], used: new Set(), acct: '', tf: null, gf: null, // open import guide, files waiting for column names, places read, open account, limit and goal being edited
  trend: 'all', trendSpecs: null, deleting: null, rq: '', rfrom: '', popKey: '', details: false, countKey: '', navOpen: localStorage.getItem('ledger.nav') !== 'closed',
  hide: localStorage.getItem('ledger.hide') === 'yes', since: 0, // amounts hidden; when your last visit ended
};
// Each scheme colors the whole site. colors: income, necessary, non essential. more: savings, invested, left after necessary.
// accent: buttons, links, headings. wash: page background. side: the menu.
const SCHEMES = {
  harbor: { name: 'Classic', colors: ['#2f9e6e', '#4a78b5', '#f1745e'], more: ['#d89b1c', '#2f8f9d', '#8b597b'], accent: '#4a78b5', wash: '#e8f0fa', side: '#27476f' },
  sunrise: { name: 'Sunrise', colors: ['#c79a5b', '#4f252a', '#f1745e'], more: ['#5f8f8a', '#8a6fa0', '#b5656b'], accent: '#d4504f', wash: '#fde9e2', side: '#7a2e35' },
  sunset: { name: 'Sunset', colors: ['#e3a87c', '#493129', '#efa3a0'], more: ['#6c8ea6', '#5f9a8a', '#8b597b'], accent: '#8b597b', wash: '#fdeee2', side: '#5d3b57' },
  sunburn: { name: 'Sunburn', colors: ['#698ea2', '#152935', '#e4a576'], more: ['#4fa38f', '#2f6f86', '#8a6f9e'], accent: '#4f7f98', wash: '#e6eef1', side: '#152935' },
  evening: { name: 'Evening', colors: ['#73766a', '#2d4354', '#9e6752'], more: ['#cfa14a', '#5f8f8f', '#8a6a86'], accent: '#9e6752', wash: '#f5ebde', side: '#2d4354' },
  twilight: { name: 'Twilight', colors: ['#ed9e59', '#44174e', '#a34054'], more: ['#6a7fb5', '#4f9a94', '#8a4f7d'], accent: '#a34054', wash: '#f7e6e8', side: '#3a1442' },
  sandy: { name: 'Sandy Toes', colors: ['#658689', '#94b9cc', '#6dabc4'], more: ['#dcb069', '#3f7f8f', '#a58a9e'], accent: '#4f8fae', wash: '#f5ede4', side: '#35596b' },
  lake: { name: 'Cauldron Lake', colors: ['#fdbd5b', '#5b310b', '#e97108'], more: ['#5f8f6b', '#3f7d8a', '#9f4e0a'], accent: '#b45a0b', wash: '#fff0d9', side: '#5b310b' },
  cherry: { name: 'Cherry Blossom', colors: ['#6f9f58', '#7a1f3d', '#e0708f'], more: ['#dfa528', '#4f86a3', '#a8577f'], accent: '#b83a62', wash: '#fdeaf0', side: '#7a1f3d' },
  aurora: { name: 'Northern Lights', colors: ['#35b58a', '#0b7285', '#8f6bd1'], more: ['#d8b13a', '#3f86d0', '#c2679b'], accent: '#0f7a72', wash: '#e2f4ef', side: '#0f4244' },
  midnight: { name: 'Midnight Blue', colors: ['#4fa08a', '#303d59', '#98a9c4'], more: ['#d6ad52', '#8a78b8', '#b5707e'], accent: '#536684', wash: '#dce3ef', side: '#1e263b' },
  glacier: { name: 'Glacier Blue', colors: ['#2fa57c', '#0d3e7c', '#5baff9'], more: ['#e0a92e', '#7a6bd6', '#d0718c'], accent: '#1579e6', wash: '#eaf6ff', side: '#0d3e7c' },
  aqua: { name: 'Tropical Aqua', colors: ['#7aa83c', '#004d4d', '#00b3a6'], more: ['#e0a83a', '#4a86c8', '#d0708a'], accent: '#007e7a', wash: '#e8fffb', side: '#004d4d' },
  sage: { name: 'Sage & Sand', colors: ['#5f9a6a', '#344b3a', '#a6a078'], more: ['#c47a2c', '#5b8fa0', '#8f6f9e'], accent: '#65745a', wash: '#f1ebdd', side: '#344b3a' },
  olive: { name: 'Olive Luxe', colors: ['#3f9a86', '#4d6b17', '#b4c83e'], more: ['#d9803a', '#4f86b0', '#8f6f9e'], accent: '#7a9f2a', wash: '#f5fae6', side: '#2b3a0a' },
  lavender: { name: 'Lavender', colors: ['#3fa08a', '#4b2e83', '#9671f6'], more: ['#dca63a', '#4a8fd0', '#d070a8'], accent: '#6c44d9', wash: '#f5f2ff', side: '#4b2e83' },
  rosewood: { name: 'Rosewood', colors: ['#6f9a7c', '#702b40', '#d28b96'], more: ['#d3a048', '#5b84a0', '#8f6f9e'], accent: '#a64c61', wash: '#f1dde0', side: '#421b29' },
  cola: { name: 'Cherry Cola', colors: ['#3f9aa0', '#8f001a', '#ff6b7a'], more: ['#e0a030', '#6f78c0', '#9a5fa0'], accent: '#d4193c', wash: '#ffe7ea', side: '#540012' },
  peach: { name: 'Peach Sorbet', colors: ['#5a9f86', '#7a2e1e', '#ff7a59'], more: ['#e8cb5c', '#4f86a8', '#a8688f'], accent: '#c24d33', wash: '#fff4ef', side: '#7a2e1e' },
  mocha: { name: 'Mocha Earth', colors: ['#6f9a74', '#60433d', '#c1a094'], more: ['#d3a13f', '#5f8a9c', '#8a6f96'], accent: '#916b60', wash: '#e8d8ce', side: '#382a28' },
};
// Font choices: [name, text font, heading and big-number font].
const FONTS = {
  bricolage: ['Bricolage', '"Bricolage Grotesque"', '"Bricolage Grotesque"'],
  fraunces: ['Fraunces', 'Figtree', 'Fraunces'],
  nunito: ['Nunito', 'Nunito', 'Nunito'],
  avenir: ['Avenir', '"Avenir Next"', '"Avenir Next"'],
};
// The color of each number, filled in from the scheme.
const METRIC = {};
// Every page: id, name, menu group, and the lines of its icon (20 × 20).
const NAV = [
  ['home', 'Home', 'Look back', '<path d="M3.5 9.500L10 4l6.500 5.500V16a1 1 0 01-1 1h-11a1 1 0 01-1-1zM8 17v-5h4v5"/>'],
  ['overview', 'Overview', 'Look back', '<rect x="3" y="3" width="6" height="6" rx="1.5"/><rect x="11" y="3" width="6" height="6" rx="1.5"/><rect x="3" y="11" width="6" height="6" rx="1.5"/><rect x="11" y="11" width="6" height="6" rx="1.5"/>'],
  ['breakdown', 'Breakdown', 'Look back', '<path d="M3 10h3c4 0 4-6 8-6h3M6 10h11M6 10c4 0 4 6 8 6h3"/>'],
  ['trends', 'Trends', 'Look back', '<path d="M3 14l4.5-5 3.5 3 6-7M13 5h4v4"/>'],
  ['highlights', 'Highlights', 'Look back', '<path d="M10 3l2.1 4.5 4.9.6-3.6 3.4.9 4.9L10 14l-4.3 2.4.9-4.9L3 8.1l4.9-.6z"/>'],
  ['trips', 'Trips', 'Look back', '<rect x="3" y="6.5" width="14" height="10" rx="2"/><path d="M7.500 6.500V5a1.500 1.500 0 011.500-1.500h2A1.500 1.500 0 0112.500 5v1.500M3 11h14"/>'],
  ['bills', 'Bills & Subscriptions', 'Plan', '<rect x="3" y="4.5" width="14" height="12.5" rx="2.5"/><path d="M3 8.5h14M7 3v3M13 3v3M7.5 12.8l1.8 1.7 3.2-3.4"/>'],
  ['goals', 'Goals & Limits', 'Plan', '<circle cx="10" cy="10" r="7"/><circle cx="10" cy="10" r="3.4"/><path d="M10 10h.01"/>'],
  ['networth', 'Net worth', 'Plan', '<path d="M3 16.500h14M5 16.500v-5M10 16.500v-8M15 16.500v-12"/>'],
  ['forecast', 'Forecast', 'Plan', '<path d="M3 14l4-4 3 2.500M12.500 10.500l.8-.9M15 7.700l2-2.200M3 17h14"/>'],
  ['transactions', 'Transactions', 'Manage', '<path d="M7.5 5H17M7.5 10H17M7.5 15H17M3.5 5h.01M3.5 10h.01M3.5 15h.01"/>'],
  ['import', 'Import', 'Manage', '<path d="M10 3v9M6.5 8.8L10 12.3l3.5-3.5M3.5 13v2A2 2 0 005.500 17h9a2 2 0 002-2v-2"/>'],
  ['categories', 'Categories', 'Manage', '<path d="M3.5 9.300V4.500a1 1 0 011-1h4.800l7.200 7.200-5.800 5.800zM7 7h.01"/>'],
  ['rules', 'Rules', 'Manage', '<path d="M3.500 5.500h5M3.500 10h3M3.500 14.500h5M11 10h6M14.200 7.200L17 10l-2.800 2.800"/>'],
  ['settings', 'Settings', 'Manage', '<path d="M3 6h7M14 6h3M3 14h3M10 14h7"/><circle cx="12" cy="6" r="2"/><circle cx="8" cy="14" r="2"/>'],
].map(([id, name, group, icon]) => ({ id, name, group, icon: `<svg class="ico" viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">${icon}</svg>` }));
const MENU_GROUPS = [...new Set(NAV.map((p) => p.group))];
// The menu in the order you chose, group by group. off = hidden from the menus (Settings always stays).
function pages() {
  const { order = [], hidden = [] } = st.settings.pages || {}, at = (p) => (order.includes(p.id) ? order.indexOf(p.id) : p.id === 'home' ? -1 : 99);
  return MENU_GROUPS.flatMap((g) => NAV.filter((p) => p.group === g).sort((a, b) => at(a) - at(b))).map((p) => ({ ...p, off: hidden.includes(p.id) }));
}
const menuGroups = (link) => MENU_GROUPS.map((g) => [g, pages().filter((p) => p.group === g && !p.off)]).filter(([, l]) => l.length).map(([g, l]) => `<div class="mg"><h3>${g}</h3>${l.map(link).join('')}</div>`).join('');
const TYPES = { n: 'Regular', back: 'Repayment', inv: 'Invested' };

// ---------- helpers ----------
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const $ = (s) => app.querySelector(s);
const HIDDEN = '$•••', money = (c, whole) => (ui.hide ? HIDDEN : C.money(c, { whole }));
const mask = (s) => (ui.hide ? String(s).replace(/\$[\d,.]*\dk?/g, HIDDEN) : s); // messages written before the amounts were hidden
const short = (c) => (!ui.hide && Math.abs(c) >= 100000 ? `${c < 0 ? '-' : ''}$${(Math.abs(c) / 100000).toFixed(1)}k` : money(c, true));
const monthLabel = (ym, opt = { month: 'long', year: 'numeric' }) => new Date(+ym.slice(0, 4), +ym.slice(5, 7) - 1, 15).toLocaleString('en-US', opt);
const dayLabel = (d) => new Date(d + 'T12:00').toLocaleString('en-US', { month: 'short', day: 'numeric' });
const shiftMonth = C.addMonths;
const route = () => location.hash.slice(1) || pages().find((p) => !p.off).id;
const spec = (id) => C.specById(st, id);
const colorOf = (id) => { const s = spec(id); return s ? specColor(s) : 'var(--muted)'; };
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
  const s = SCHEMES[st.settings.scheme] || SCHEMES.harbor, css = document.documentElement.style, [, text, head] = FONTS[st.settings.font] || FONTS.bricolage;
  for (const k of ['accent', 'wash', 'side']) css.setProperty('--' + k, s[k]);
  css.setProperty('--text-font', text); css.setProperty('--head-font', head);
  const [income, necessary, nonessential] = s.colors.map(tone), [savings, invested, discretionary] = s.more.map(tone);
  Object.assign(METRIC, { income, necessary, nonessential, savings, invested, discretionary, spending: nonessential });
  for (const [k, v] of Object.entries(METRIC)) css.setProperty('--m-' + k, v);
}
// Very dark colors would vanish on a dark page, so they are lightened there.
const darkMode = matchMedia('(prefers-color-scheme: dark)');
function tone(hex) {
  const n = parseInt(hex.slice(1), 16), c = [n >> 16, (n >> 8) & 255, n & 255], light = (c[0] * 299 + c[1] * 587 + c[2] * 114) / 1000;
  return !darkMode.matches || light > 105 ? hex : '#' + c.map((x) => Math.round(x + (255 - x) * ((105 - light) / 230 + 0.1)).toString(16).padStart(2, '0')).join('');
}
const specColor = (s) => tone(C.specColor(st, s));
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
    if (first) start(); else if (!ui.editing && !ui.adding && !ui.drafts && !ui.match && !ui.attEdit && !ui.maps.length && !ui.tf && !ui.gf) render(); // never wipe a half-filled form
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
  if (!start.done) {
    // A visit ends after three quiet hours; what came after it is "new" on Home.
    let v = null; try { v = JSON.parse(localStorage.getItem('ledger.visit')); } catch { /* start over */ }
    ui.since = v?.last ? (Date.now() - v.last > 3 * 36e5 ? v.last : v.since) : Date.now(); saveVisit();
  }
  applyScheme();
  render();
  if (start.done) return; // listeners only once (restore calls start again)
  start.done = true;
  document.addEventListener('visibilitychange', () => { const last = JSON.parse(localStorage.getItem('ledger.visit')).last; if (!document.hidden && Date.now() - last > 3 * 36e5) { ui.since = last; if (route() === 'home' && !ui.homeEdit) render(); } saveVisit(); });
  addEventListener('resize', fitHome); document.fonts.ready.then(fitHome);
  window.onhashchange = render; darkMode.addEventListener('change', () => { applyScheme(); render(); });
  document.addEventListener('backup', renderStatus);
  app.addEventListener('click', onClick); app.addEventListener('change', onChange); app.addEventListener('input', onInput);
  app.addEventListener('mouseover', (e) => { const box = $('#tip'); if (box) box.innerHTML = tips[e.target.closest('[data-tip]')?.dataset.tip] || tips.whole; });
  app.addEventListener('mousemove', moveBubble);
  app.addEventListener('focusin', (e) => { const el = e.target.closest('[data-bub]'); if (el) { const r = el.getBoundingClientRect(); moveBubble({ target: el, clientX: r.left + r.width / 2, clientY: r.top }); } });
  app.addEventListener('focusout', () => { const b = $('#bubble'); if (b) b.hidden = true; });
  document.addEventListener('keydown', onKey);
  M.pointerEffects(app); M.dragBoxes(app, (a, b) => editHome((boxes) => { const x = getBox(boxes, a); setBox(boxes, a, getBox(boxes, b)); setBox(boxes, b, x); })); M.dragRows(app, (id, to) => (id.startsWith('page:') ? dropPage(id.slice(5), to) : dropSpec(id, to)));
  addEventListener('paste', (e) => { const f = [...(e.clipboardData?.files || [])].filter((x) => x.type.startsWith('image/')); if (f.length && route() === 'import' && !ui.reading) { e.preventDefault(); readFiles(f); } });
  M.rubber();
  app.addEventListener('dragover', (e) => { const d = e.target.closest('.drop'); if (d) { e.preventDefault(); d.classList.add('over'); } });
  app.addEventListener('dragleave', (e) => e.target.closest('.drop')?.classList.remove('over'));
  app.addEventListener('drop', (e) => { if (e.target.closest('.drop')) { e.preventDefault(); readFiles(e.dataTransfer.files); } });
}
const saveVisit = () => localStorage.setItem('ledger.visit', JSON.stringify({ since: ui.since, last: Date.now() }));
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
const EYE = '<svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.500 10S5.300 5 10 5s7.500 5 7.500 5-2.800 5-7.500 5-7.500-5-7.500-5z"/><circle cx="10" cy="10" r="2.300"/><path class="slash" pathLength="1" d="M4 16L16 4"/></svg>';
const PAGES = { home, overview, breakdown, trends, highlights, trips, bills, goals, networth, forecast, transactions, import: importPage, categories, rules, settings };
const PERIOD_PAGES = new Set(['overview', 'breakdown']);
const box = (name, ch, on) => `<label class="cmpbox"><input type="checkbox" data-ch="${ch}" ${on ? 'checked' : ''}> ${name}</label>`;
// Controls each page puts either side of the centered title: [left, right].
const BAR = {
  home: () => { const h = homeState(); return [`<div class="seg">${h.saves.map((x, i) => `<button data-act="hpick" data-i="${i}" class="${i === h.on ? 'on' : ''}">${esc(x.name)}</button>`).join('')}</div>`, `${ui.homeEdit ? '<button data-act="hreset">Reset</button>' : ''}<button class="${ui.homeEdit ? 'primary' : ''}" data-act="hedit">${ui.homeEdit ? 'Done' : 'Customize'}</button>`]; },
  overview: () => [periodStepper(), periodSeg() + box('Compare', 'compare', ui.compare)],
  breakdown: () => [periodStepper(), periodSeg() + box('Compare', 'compare', ui.compare) + (ui.view === 'blocks' ? box('Display details', 'details', ui.details) : '')],
  trends: () => { const years = [...new Set(C.months(st).map((m) => m.slice(0, 4)))]; return [`<div class="seg">${['all', ...years].map((k) => `<button data-act="trend" data-k="${k}" class="${String(ui.trend) === k ? 'on' : ''}">${k === 'all' ? 'All time' : k}</button>`).join('')}</div>`, '']; },
  transactions: () => ['', '<button class="primary" data-act="add">+ Add transaction</button>'],
};
// Hover bubbles: elements carry data-bub="key"; the content is collected while a page renders.
let found = null; const repeats = () => (found ||= C.repeats(st)); // once per render
let bubbles = {};
const bub = (html) => { const k = 'b' + Object.keys(bubbles).length; bubbles[k] = html; return k; };
const ledgerName = () => st.settings.title || (st.settings.name ? `${st.settings.name}'s Ledger` : 'Ledger');
function render() {
  const r = PAGES[route()] ? route() : 'home';
  document.title = ledgerName();
  bubbles = {}; draws = {}; fl = C.flow(st); found = null;
  const need = C.attention(st).length, body = PAGES[r](), [left, right] = BAR[r]?.() || ['', ''];
  const snap = M.snapshot(app), idx = (p) => pages().findIndex((x) => x.id === p);
  const count = (id) => (id === 'transactions' && need ? `<span class="nav-count" aria-label="${need} need attention">${need}</span>` : '');
  const link = (p) => `<a href="#${p.id}" data-act="gopage" class="${p.id === r ? 'on' : ''}"${p.id === r ? ' aria-current="page"' : ''}>${p.icon}<span>${esc(p.name)}</span>${count(p.id)}</a>`;
  // Slide direction: later in time or further down the menu comes in from the right.
  const fresh = ui.lastRoute !== r, dir = ui.lastRoute && fresh ? Math.sign(idx(r) - idx(ui.lastRoute)) : ui.slide;
  ui.lastRoute = r; ui.slide = 0; ui.justOpened = null; ui.restored = null;
  app.innerHTML = `<div class="shell ${ui.navOpen ? '' : 'nav-closed'} ${ui.hide ? 'hide-amts' : ''}"><nav id="nav" style="--t:-${(performance.now() / 1000).toFixed(1)}s" ${ui.navOpen ? '' : 'inert'}><input class="brand" data-ch="title" value="${esc(ledgerName())}" maxlength="24" aria-label="Title of your ledger" title="Click to rename">
    ${menuGroups(link)}
    <dl class="keys small"><dt><kbd>←</kbd><kbd>→</kbd></dt><dd>Step through time</dd><dt><kbd>M</kbd><kbd>Y</kbd></dt><dd>Month or year</dd><dt><kbd>C</kbd></dt><dd>Compare</dd><dt><kbd>D</kbd></dt><dd>Display details</dd><dt><kbd>H</kbd></dt><dd>Hide amounts</dd><dt><kbd>[</kbd></dt><dd>Hide this menu</dd><dt><kbd>⌘Z</kbd></dt><dd>Undo</dd></dl>
    <div class="status" id="status"></div></nav><main><div id="banner"></div>
    <div class="topbar"><div class="tb-row">
      <div class="tb-side tb-left"><button class="navtoggle magnetic" data-act="nav" aria-expanded="${ui.navOpen}" aria-controls="nav"><span class="burger" aria-hidden="true"><i></i><i></i><i></i></span><span class="nt-label">${ui.navOpen ? 'Hide' : 'Show'} menu</span></button>${left}</div>
      <button class="pagepick" popovertarget="pages" aria-label="${esc(NAV.find((p) => p.id === r).name)}. Change page"><span>${esc(NAV.find((p) => p.id === r).name)}</span><span class="chev" aria-hidden="true"></span></button>
      <div popover id="pages" aria-label="Pages">${menuGroups((p) => link(p).replace('<a ', p.id === r ? '<a autofocus ' : '<a '))}</div>
      <div class="tb-side tb-right">${right}</div><button class="eye" data-act="hide" aria-pressed="${ui.hide}" aria-label="Hide amounts" title="${ui.hide ? 'Show' : 'Hide'} amounts (H)">${EYE}</button></div>
      ${ui.compare && PERIOD_PAGES.has(r) ? compareRow() : ''}</div>
    <div class="page-body ${fresh ? 'enter' : ''} ${dir > 0 ? 'from-right' : dir < 0 ? 'from-left' : ''}">${body}</div></main></div><div id="bubble" role="tooltip" hidden></div>
    ${ui.toast ? `<div class="toast" role="status">${ui.toast.undo ? '<svg class="tick" viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path pathLength="1" d="M4 10.500l4 4 8-9"/></svg>' : ''}<span>${esc(mask(ui.toast.text))}</span>${ui.toast.undo ? ' <button data-act="undo">Undo</button>' : ''}</div>` : ''}`;
  if (fresh) scrollTo(0, 0); // a new page starts at its top, wherever the last one was
  renderStatus();
  fitHome();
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
  const stat = (key, label, v, goodUp, cv, sub) => `<div class="card stat spot ${key === 'savings' ? 'hero' : ''}" style="--c:var(--m-${key})"><div class="label"><span class="dot"></span>${label}</div><div class="big num" data-count="${v}" data-ck="${key}">${money(v, true)}</div>
    <div class="small">${delta(v - (cv || 0), goodUp, cmp)}</div><div class="sub">${sub}</div></div>`;
  const expenseGroups = st.groups.filter((g) => g.kind !== 'income');
  const vals = expenseGroups.flatMap((g) => st.specs.filter((s) => s.group === g.id).map((s) => cur.bySpec[s.id] || 0));
  const max = Math.max(1, ...vals);
  const groupCard = (g) => {
    const rows = st.specs.filter((s) => s.group === g.id && (cur.bySpec[s.id] || 0) !== 0).sort((a, b) => cur.bySpec[b.id] - cur.bySpec[a.id]);
    const total = rows.reduce((a, s) => a + cur.bySpec[s.id], 0);
    const inc = g.kind === 'income', of = inc ? cur.income : cur.spending;
    return `<div class="card"><div class="card-head"><h2><span class="dot" style="background:${tone(g.color)}"></span>${esc(g.name)}</h2><span class="num head-total">${money(total)} <span class="muted small">${pct(total, of)}% of ${inc ? 'income' : 'spending'}</span></span></div><div class="bars">
      ${rows.length ? rows.map((s) => {
        const v = cur.bySpec[s.id], cv = c.bySpec?.[s.id] || 0, back = cur.backBySpec[s.id];
        const d = cmp.s ? v - cv : 0;
        return `<div class="row" data-flip="row-${s.id}" data-act="drill" data-spec="${s.id}" role="button" tabindex="0" ${back ? ` data-bub="${bub(`<div class="bub-head">${esc(s.name)}</div><div class="bub-row"><span>You paid</span><b class="num">${money(v + back)}</b></div><div class="bub-row"><span>Came back</span><b class="num good">${money(back)}</b></div>`)}"` : ''} aria-label="${esc(s.name)}, ${money(v)}${back ? `, after ${money(back)} of repayments` : ''}. See these transactions"><div class="name">${esc(s.name)}${back ? ' <span class="muted small" aria-hidden="true">↩</span>' : ''}</div>
          <div class="track"><i style="width:${Math.max(2, (Math.abs(v) / (inc ? Math.max(1, cur.income) : max)) * 100)}%;background:${v < 0 ? 'var(--good)' : specColor(s)}"></i></div>
          <div class="amt ${v < 0 ? 'good' : ''}">${v < 0 ? '+' + money(-v) : money(v)}</div><div class="pct">${pct(v, of)}%</div><div class="delta">${cmp.s && Math.round(d) ? `<span class="${d > 0 === inc ? 'good' : 'bad'}">${d > 0 ? '▲' : '▼'} ${short(Math.abs(d))}</span>` : ''}</div></div>`;
      }).join('') : '<p class="muted small">Nothing this period.</p>'}
      </div></div>`;
  };
  const live = isM && ui.ym === today().slice(0, 7);
  return `<div class="page-title"><h1>${esc(periodName())}</h1><div class="lede">Income ${money(cur.income, true)} · Spending ${money(cur.spending, true)}${cur.unassigned ? ` (after ${money(cur.unassigned, true)} of <button class="link" data-act="goatt">unmatched repayments</button>)` : ''}${whyPill()}${live ? showRow('forecast', 'safe') : ''}</div></div>
    <div class="fit ov"><div class="grid g3">
      ${stat('savings', 'Savings', cur.savings, true, c.savings, 'Income minus spending')}
      ${stat('discretionary', 'Left after Necessary', cur.discretionary, true, c.discretionary, 'Income minus necessary expenses')}
      ${stat('invested', 'Invested', cur.invested, true, c.invested, 'Moved to investments, minus money moved back')}
    </div>
    ${live && (showing('forecast') || showing('safe')) ? `<div class="grid ${showing('forecast') && showing('safe') ? 'g2' : ''} mt">${showing('forecast') ? `<div class="card"><h2>Where this month is heading</h2>${fcBody()}</div>` : ''}${showing('safe') ? `<div class="card"><h2>Safe to spend</h2>${safeBody()}</div>` : ''}</div>` : ''}
    <div class="grid g2 mt">${expenseGroups.map(groupCard).join('')}${st.groups.filter((g) => g.kind === 'income').map(groupCard).join('')}${savingsCard(cur, cmp, goal)}</div></div>`;
}
// The bubble in the bottom right: how much of the income stayed.
function savingsCard(cur, cmp, goal) {
  const rate = cur.income > 0 ? cur.savings / cur.income : 0, r = 52, circ = 2 * Math.PI * r;
  const nec = st.groups.find((g) => g.kind === 'necessary'), non = st.groups.find((g) => g.kind === 'nonessential');
  const parts = [[nec?.name || 'Necessary Expense', cur.necessary, nec ? tone(nec.color) : METRIC.necessary], [non?.name || 'Non Essential Expense', cur.nonessential, non ? tone(non.color) : METRIC.nonessential], ['Savings', Math.max(0, cur.savings), METRIC.savings]];
  const whole = Math.max(1, cur.income, parts.reduce((a, p) => a + Math.max(0, p[1]), 0));
  const cr = cmp.s && cmp.s.income > 0 ? Math.round((cmp.s.savings / cmp.s.income) * 100) : null;
  return `<div class="card savings-card spot"><h2><span class="dot" style="background:var(--m-savings)"></span>Savings</h2>
    <div class="ring-row"><svg viewBox="0 0 128 128" width="128" height="128" aria-hidden="true"><circle cx="64" cy="64" r="${r}" fill="none" stroke="var(--soft)" stroke-width="14"/>
      ${rate > 0 ? `<circle cx="64" cy="64" r="${r}" fill="none" stroke="var(--m-savings)" stroke-width="14" stroke-linecap="round" stroke-dasharray="${Math.max(0, Math.min(1, rate)) * circ} ${circ}" transform="rotate(-90 64 64)"/>` : ''}</svg>
      <div><div class="ring-num ${rate < 0 ? 'bad' : ''}">${cur.income > 0 ? Math.round(rate * 100) + '%' : '—'}</div>
        <p class="muted">${cur.income <= 0 ? 'No income this period.' : cur.savings >= 0 ? `of your income stayed with you: ${money(cur.savings, true)}.` : `You spent ${money(-cur.savings, true)} more than you earned.`}</p>
        ${cr !== null ? `<p class="small muted">${cr}% for ${esc(cmp.label)}</p>` : ''}</div></div>
    ${parts.some((p) => p[1] > 0) ? waffle(parts, whole, cur.income >= whole) : ''}
    ${goal > 0 ? `<div class="goal"><i style="width:${Math.min(100, Math.max(0, (cur.savings / goal) * 100))}%"></i></div><div class="small muted">${pct(Math.max(0, cur.savings), goal)}% of your ${money(goal, true)} goal</div>` : ''}
    ${cur.invested > 0 ? `<p class="small muted">${money(cur.invested, true)} of it went to investments.</p>` : ''}</div>`;
}

// Why the month or year on screen was not like your others.
function whyFor(isM, cur) {
  const spans = isM ? C.months(st) : [...new Set(C.months(st).map((m) => m.slice(0, 4)))], others = spans.filter((p) => p < cur).slice(isM ? -6 : -3), running = cur === today().slice(0, isM ? 7 : 4);
  if (others.length < (isM ? 3 : 1)) return null;
  const x = C.whyDifferent(st, fl.list, cur, others, running ? today().slice(isM ? 8 : 5) : ''); if (!x) return null;
  const loud = x.rows.filter((c) => !spec(c.id)?.quiet && Math.abs(c.d) >= 1000).slice(0, 5);
  return { ...x, loud, rest: x.d - loud.reduce((a, c) => a + c.d, 0), usual: `your last ${others.length} ${isM ? 'months' : others.length > 1 ? 'years' : 'year'}${running ? ' up to the same day' : ''}`, more: Math.abs(x.d) < 1000 ? 'About the same as usual' : `${money(Math.abs(x.d), true)} ${x.d > 0 ? 'more' : 'less'} than usual` };
}
const change = (d) => `<span style="white-space:nowrap" class="${d > 0 ? 'bad' : 'good'}">${d > 0 ? '▲' : '▼'} ${money(Math.abs(d), true)}</span>`;
const whyRows = (x) => `<ul class="list-rank">${x.loud.map((c) => pair(`${esc(spec(c.id)?.name)} <span class="muted small">${c.d > 0 && c.top && c.top.amt >= c.d * 0.4 ? `${esc(c.top.desc)}, ${money(c.top.amt, true)}` : c.v <= 0 ? 'nothing this time' : `usually ${money(c.usual, true)}`}</span>`, change(c.d))).join('')}${Math.abs(x.rest) >= 100 ? pair('Everything else', change(x.rest)) : ''}</ul>`;
function whyPill() {
  const isM = ui.period === 'month', x = whyFor(isM, isM ? ui.ym : String(ui.y)); if (!x || !x.loud.length) return '';
  return ` <button class="since why" popovertarget="why">${x.more}</button><div popover id="why" aria-label="Why it was different"><h2>Why ${isM ? monthLabel(ui.ym, { month: 'long' }) : ui.y} was different</h2><p class="muted small">Spending next to the average of ${x.usual}.</p>${whyRows(x)}</div>`;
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
    const items = st.specs.filter((x) => x.group === g.id).map((x) => ({ id: x.id, name: x.name, color: specColor(x), v: Math.max(0, s.bySpec[x.id] || 0), spec: true }))
      .filter((i) => i.v > 0).sort((a, b) => b.v - a.v);
    return { id: g.id, name: g.name, color: tone(g.color), items, v: Math.max(0, st.specs.reduce((a, x) => a + (x.group === g.id ? s.bySpec[x.id] || 0 : 0), 0)) };
  });
  const saved = Math.max(0, s.savings), inv = Math.min(saved, Math.max(0, s.invested));
  parts.push({ id: 'saved', name: 'Savings', color: METRIC.savings, v: saved, up: true,
    items: [{ id: 'inv', name: 'Invested', color: METRIC.invested, v: inv, up: true }, { id: 'kept', name: 'Cash savings', color: METRIC.savings, v: saved - inv, up: true }].filter((i) => i.v > 0) });
  return parts.filter((p) => p.v > 0);
}
function topDescs(txns, specId, n = 3) {
  const by = {}; for (const t of txns) if (t.spec === specId) by[t.desc] = (by[t.desc] || 0) + (t.type === 'back' ? -t.amt : t.amt);
  return Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, n);
}
// What the side panel or bubble says about one group or category.
function itemTip(it, part, s, txns, label, cParts) {
  const was = cParts ? cParts[it.id] || 0 : null, d = was === null ? 0 : it.v - was;
  const list = it.spec ? topDescs(txns, it.id) : it.items ? it.items.slice(0, 4).map((i) => [i.name, i.v]) : [];
  return `<div class="tip-head"><span class="dot" style="background:${it.color}"></span>${esc(it.name)}</div><div class="tip-big">${money(it.v, true)}</div>
    <p class="muted small">${label}${s.income > 0 ? ` · ${pct(it.v, s.income)}% of income` : ''}${part && part !== it ? ` · ${pct(it.v, part.v)}% of ${esc(part.name)}` : ''}</p>
    ${was !== null && Math.round(d) ? `<p class="small"><span class="${(d > 0) === (!!it.up || part?.id === 'saved') ? 'good' : 'bad'}">${d > 0 ? '▲' : '▼'} ${money(Math.abs(d), true)}</span> <span class="muted">vs ${esc(ui.cmpLabel)}</span></p>` : ''}
    ${list.length ? `<ol class="list-rank small">${list.map(([n, v]) => `<li><span>${esc(n)}</span><span class="num">${money(v, true)}</span></li>`).join('')}</ol>` : ''}
    ${it.spec ? '<p class="muted small">Click to see these transactions.</p>' : ''}`;
}
const partsById = (s) => Object.fromEntries([...mosaicParts(s).flatMap((p) => [[p.id, p.v], ...p.items.map((i) => [i.id, i.v])]), ...C.sources(st, s).map((x) => [x.id, x.v])]);
function mosaic(s, txns, key, label, cs) {
  const parts = mosaicParts(s), base = Math.max(1, s.income, parts.reduce((a, p) => a + p.v, 0));
  const cParts = cs ? partsById(cs) : null;
  const block = (it, part) => {
    const id = key + it.id; tips[id] = itemTip(it, part, s, txns, label, cParts);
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
// The flow chart: where money came from → all of it → groups → categories. Ribbon width is the amount.
function flowChart(s, txns, label, cs) {
  let GAP = 12, SLOT = 25; const N = 12; // bar width, space between bars, least room for a label
  const parts = mosaicParts(s), cParts = cs ? partsById(cs) : null, OTHER = { back: ['Repayments', '#1f9d6b'], dip: ['From earlier savings', METRIC.savings] };
  const from = C.sources(st, s).map((x) => ({ ...x, up: true, name: x.spec ? spec(x.id).name : OTHER[x.id][0], color: x.spec ? specColor(spec(x.id)) : OTHER[x.id][1] }));
  const total = from.reduce((a, x) => a + x.v, 0), tips = {}, tip = (it, part) => (tips[it.id] ||= bub(itemTip(it, part, s, txns, label, cParts)));
  // Drawn by fitHome at the size of its box: the bars take whatever height the labels leave.
  const at = (wide, room) => {
  const W = Math.max(780, wide), tall = room * W / wide; // a narrow window shrinks the drawing instead of crossing its columns
  const X = [Math.max(145, W * 0.142), Math.max(285, W * 0.328), Math.max(500, W * 0.556), Math.min(W - 230, W * 0.76)];
  const go = (bars) => {
  const k = bars / Math.max(1, total), h = (v) => Math.max(1.5, v * k);
  // Stack bars top to bottom, leaving room for each label.
  const stack = (list, y, slot = SLOT) => { let mid = -99; for (const n of list) { n.h = h(n.v); n.y = Math.max(y, mid + slot - n.h / 2); mid = n.y + n.h / 2; y = n.y + n.h + GAP; } return y; };
  let y = 20; for (const p of parts) { const list = p.items.length ? p.items : [p]; y = stack(list, y) + 16; const a = list[0], b = list[list.length - 1]; p.gross = list.reduce((n, i) => n + i.h, 0); p.gy = (a.y + b.y + b.h) / 2 - p.gross / 2; }
  let H = y - 8; const mid = H / 2 - (total * k) / 2;
  stack(from, 0, SLOT + 13); const last = from[from.length - 1], shift = Math.max(20, H / 2 - (last.y + last.h) / 2); from.forEach((n) => { n.y += shift; }); H = Math.max(H, last.y + last.h + 20);
  return { k, h, H, mid };
  };
  GAP = 12; SLOT = 25; let bars = 800, f = go(bars); while (f.H > tall && bars > 160) f = go(bars -= 10);
  if (f.H > tall) { GAP = 5; SLOT = 18; bars = 400; f = go(bars); while (f.H > tall && bars > 80) f = go(bars -= 10); } // many categories: set the labels closer
  const { k, h, H, mid } = f;
  let defs = '', g = 0;
  const ribbon = (x0, y0, x1, y1, t, c0, c1) => {
    const m = (x0 + x1) / 2, id = 'fg' + g++;
    defs += `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${x0}" x2="${x1}"><stop stop-color="${c0}"/><stop offset="1" stop-color="${c1}"/></linearGradient>`;
    return `<path class="rib" fill="url(#${id})" d="M${x0} ${y0}C${m} ${y0} ${m} ${y1} ${x1} ${y1}V${y1 + t}C${m} ${y1 + t} ${m} ${y0 + t} ${x0} ${y0 + t}Z"/>`;
  };
  const bar = (x, y, t, c) => `<rect x="${x}" y="${y}" width="${N}" height="${t}" rx="${Math.min(3, t / 2)}" fill="${c}"/>`;
  const change = (it) => { const d = cParts && it.id !== 'all' ? it.v - (cParts[it.id] || 0) : 0; return Math.abs(d) < 100 ? '' : `<tspan dx="8" class="${d > 0 === !!it.up ? 'fgood' : 'fbad'}">${d > 0 ? '▲' : '▼'} ${short(Math.abs(d))}</tspan>`; };
  const text = (x, y, it, end) => `<text x="${x}" y="${y + 4.5}"${end ? ' text-anchor="end"' : ''}><tspan class="fname">${esc(it.name)}</tspan><tspan dx="7" class="fval">${money(it.v, true)}</tspan>${change(it)}</text>`;
  const two = (x, y, it, end) => `<text x="${x}" y="${y - 3}"${end ? ' text-anchor="end"' : ''}><tspan class="fname">${esc(it.name)}</tspan><tspan x="${x}" dy="16" class="fval">${money(it.v, true)}</tspan>${change(it)}</text>`;
  const live = (it) => (it.spec ? ` data-act="drill" data-spec="${it.id}" role="button" tabindex="0" aria-label="${esc(it.name)}, ${money(it.v, true)}. See these transactions"` : '');
  const hit = (x, w, y, t) => `<rect class="fhit" x="${x}" y="${y + t / 2 - Math.max(t, 20) / 2}" width="${w}" height="${Math.max(t, 20)}"/>`; // thin ribbons are still easy to point at
  const plain = from.every((x) => x.spec), all = { id: 'all', name: plain ? 'Income' : 'Money used', color: METRIC.income, v: total };
  let inY = mid, outY = mid, left = '', right = '';
  for (const n of from) { left += `<g class="branch" data-bub="${tip(n, null)}"${live(n)}>${ribbon(X[0] + N, n.y, X[1], inY, n.h, n.color, all.color)}${bar(X[0], n.y, n.h, n.color)}${two(X[0] - 10, n.y + n.h / 2, n, true)}${hit(0, X[0] + N, n.y, Math.max(n.h, 30))}</g>`; inY += n.v * k; }
  for (const p of parts) {
    const t = h(p.v); let gy = p.gy;
    right += `<g class="branch"><g data-bub="${tip(p, p)}">${ribbon(X[1] + N, outY, X[2], p.gy, t, all.color, p.color)}${bar(X[2], p.gy, p.gross, p.color)}</g>`;
    for (const i of p.items) { right += `<g class="leaf" data-bub="${tip(i, p)}"${live(i)}>${ribbon(X[2] + N, gy, X[3], i.y, i.h, p.color, i.color)}${bar(X[3], i.y, i.h, i.color)}${text(X[3] + N + 9, i.y + i.h / 2, i)}${hit(X[3], W - X[3], i.y, i.h)}</g>`; gy += i.h; }
    right += `${two(X[2] - 10, p.gy + p.gross / 2, p, true)}</g>`; outY += p.v * k;
  }
  return `<svg class="flow" viewBox="0 ${-Math.max(0, tall - H) / 2} ${W} ${Math.max(tall, Math.ceil(H))}" width="${wide}" height="${Math.max(tall, Math.ceil(H)) * wide / W}" role="group" aria-label="Where ${esc(label)}'s money came from and went"><defs>${defs}</defs>${left}${right}
    ${bar(X[1], mid, total * k, all.color)}${two(X[1] + N + 10, mid + (total * k) / 2, all)}</svg>`;
  };
  draws.flow = at;
  return '<div class="card flow-card"><div class="flow-box"></div></div>';
}
function breakdown() {
  const txns = fl.list.filter(inPeriod()), cur = C.summarize(st, txns), cmp = comparison();
  ui.cmpLabel = cmp.label; tips = {};
  if (!txns.length) return `<div class="page-title"><h1>${esc(periodName())}</h1><p class="lede">Nothing recorded for this ${ui.period}. Pick another one above.</p></div>`;
  const parts = mosaicParts(cur), over = cur.spending - cur.income;
  const key = `${ui.period}${ui.ym}${ui.y}`, pop = ui.popKey !== key; ui.popKey = key;
  const title = `<div class="page-title"><h1><span data-count="${cur.income}" data-ck="bd-income">${money(cur.income, true)}</span> <span class="h1-sub">came in during ${esc(periodName())}</span></h1>
      <p class="lede">${over > 0 ? `You spent ${money(over, true)} more than you earned.` : `Here's where it went. ${money(cur.savings, true)} of it stayed with you.`}</p></div>
    <div class="viewpick"><div class="seg">${[['flow', 'Flow'], ['blocks', 'Blocks']].map(([v, l]) => `<button data-act="view" data-v="${v}" class="${ui.view === v ? 'on' : ''}">${l}</button>`).join('')}</div></div>`;
  if (ui.view === 'flow') return `${title}<div class="fit">${flowChart(cur, txns, periodName(), cmp.s)}
    ${notDrawn(cur)}<p class="muted small hint">Point at anything for details. Click a category to see its transactions.${cmp.s ? ` Arrows compare with ${esc(cmp.label)}.` : ''}</p></div>`;
  const main = mosaic(cur, txns, 'a', periodName(), cmp.s);
  tips.whole = `<div class="tip-head">${esc(periodName())}</div><div class="tip-big">${money(cur.income, true)}</div><p class="muted small">earned. Point at any part of the picture to see what is inside it.</p>
    <ol class="list-rank small">${parts.map((p) => `<li><span><span class="dot" style="background:${p.color}"></span>${esc(p.name)}</span><span class="num">${money(p.v, true)}</span></li>`).join('')}</ol>`;
  return `${title}
    <div class="fit"><div class="expanders">${parts.map((p) => `<span class="exp" style="--c:${p.color}"><span class="dot"></span>${esc(p.name)} <b class="num">${money(p.v, true)}</b> <span class="muted">${pct(p.v, cur.income || p.v)}%</span></span>`).join('')}</div>
    ${notDrawn(cur)}<p class="muted small hint">${ui.details ? 'Showing every piece. Untick Display details to fold them back.' : 'Point at a column to see what it is made of.'}</p>
    <div class="bd-grid"><div><div class="mosaic ${pop ? 'pop' : ''}" role="img" aria-label="Where ${esc(periodName())}'s income went">${main}</div>
      ${cmp.s ? `<p class="mosaic-label">${esc(cmp.label)}: ${money(cmp.s.income, true)} came in</p><div class="mosaic small-m">${mosaic(cmp.s, cmp.txns, 'b', cmp.label, null)}</div>` : ''}</div>
      <aside class="card tip" id="tip" aria-live="polite">${tips.whole}</aside></div></div>`;
}

// ---------- trends ----------
function chart(rows, bars, line, calm, size) { // calm: the latest month is strong, the ones before it are quiet. size: [w, h], only the drawing
  const [W, H] = size || [1000, 250], L = 52, B = 26, n = Math.max(1, rows.length);
  const vals = rows.flatMap((r) => [...bars.map((b) => r[b.k]), line ? r[line.k] : 0]);
  const max = Math.max(1, ...vals), min = Math.min(0, ...vals);
  const y = (v) => 10 + ((max - v) / (max - min)) * (H - B - 10);
  const bw = (W - L) / n, inner = (bw * 0.78) / bars.length;
  let s = '';
  for (const v of [max, max / 2, 0, min].filter((v, i, a) => a.indexOf(v) === i && (!v || v !== min || min < max * -0.06)))
    s += `<line x1="${L}" x2="${W}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${short(v)}</text>`;
  rows.forEach((r, i) => {
    const x0 = L + i * bw + bw * 0.11;
    bars.forEach((b, j) => {
      const v = r[b.k], top = Math.min(y(v), y(0)), h = Math.max(1, Math.abs(y(v) - y(0)));
      s += `<rect x="${x0 + j * inner}" y="${top}" width="${Math.max(1, inner - 1)}" height="${h}" rx="${Math.min(4, inner / 3)}" fill="${b.color}" ${r.est || (calm && i < n - 1) ? 'opacity=".45" ' : ''}pointer-events="none"/>`;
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
  if (size) return s;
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
  const series = used.filter((s) => ui.trendSpecs.has(s.id)).map((s) => ({ id: s.id, name: s.name, color: specColor(s) }));
  const sRows = sums.map((r) => ({ label: r.label, tick: r.tick, v: r.bySpec }));
  const totals = series.map((sr) => ({ ...sr, sum: sums.reduce((a, r) => a + (r.bySpec[sr.id] || 0), 0) }));
  const ys = years.map((y) => ({ y, ...C.summarize(st, fl.list.filter(C.inYear(y))) }));
  const maxSave = Math.max(1, ...ys.map((r) => Math.abs(r.savings)));
  return `<p class="lede">${ui.trend === 'all' ? 'Every month since you started tracking.' : `Month by month through ${ui.trend}.`}</p>
    <div class="card"><h2>Income vs. spending</h2>
      ${chart(sums, [{ k: 'income', label: 'Income', color: METRIC.income }, { k: 'spending', label: 'Spending', color: METRIC.spending }], { k: 'savings', label: 'Savings', color: METRIC.savings }, true)}</div>
    <div class="card mt"><h2>Compare categories</h2><div class="chips">${used.map((s) => `<button data-act="tspec" data-s="${s.id}" class="${ui.trendSpecs.has(s.id) ? 'on' : ''}" style="--c:${specColor(s)}"><span class="dot" style="background:${specColor(s)}"></span>${esc(s.name)}</button>`).join('')}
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
  const days = C.daysBetween(dates[0], dates[dates.length - 1]);
  let run = 0, longest = 0; for (const r of ms) { run = r.savings > 0 ? run + 1 : 0; longest = Math.max(longest, run); }
  const expense = fl.list.filter((t) => t.spec && C.groupOf(st, t.spec)?.kind !== 'income');
  const per = {}, cnt = {};
  for (const t of expense.filter((x) => !spec(x.spec).quiet)) { per[t.desc] = (per[t.desc] || 0) + (t.type === 'back' ? -t.amt : t.amt); if (t.type === 'n') cnt[t.desc] = (cnt[t.desc] || 0) + 1; }
  const top = Object.entries(per).sort((a, b) => b[1] - a[1]).slice(0, 8);
  const freq = Object.entries(cnt).sort((a, b) => b[1] - a[1]).slice(0, 8);
  const biggest = expense.filter((t) => t.type === 'n' && !spec(t.spec).quiet).sort((a, b) => b.amt - a.amt)[0];
  const n = ms.length, avg = (k) => money(ms.reduce((a, r) => a + r[k], 0) / n, true);
  const card = (label, big, sub) => `<div class="card hl spot"><div class="muted small">${label}</div><div class="big num">${big}</div><div class="muted small">${sub}</div></div>`;
  return `<p class="lede">The standouts from everything you have tracked.</p>${yearsCard()}<div class="grid g3 mt">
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
    const iso = C.isoDay(d);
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

// ---------- bills & subscriptions ----------
const CADENCE = { week: 'Weekly', '2 weeks': 'Every 2 weeks', month: 'Monthly', year: 'Yearly' };
function bills() {
  const all = repeats(), live = all.filter((r) => !r.stopped), ask = live.filter((r) => r.as === 'ask'), now = today();
  const yearAgo = C.addDays(now, -365), gone = all.filter((r) => r.stopped && r.as !== 'pay' && r.last.date > yearAgo).reverse();
  const quiet = Object.entries(st.bills || {}).filter(([, v]) => v === 'no').map(([d]) => d);
  const upcoming = (until) => C.upcoming(live, until);
  const soon = upcoming(C.addDays(now, 30)), sum = (pay) => soon.filter((x) => (x.r.as === 'pay') === pay).reduce((a, x) => a + x.r.amt, 0);
  const when = (r) => (r.stopped ? `Last paid ${dayLabel(r.last.date)}, ${r.last.date.slice(0, 4)}` : r.next < now ? `Expected ${dayLabel(r.next)}, not seen yet` : `Next ${dayLabel(r.next)}`);
  const btn = (r, as, l, cls = '') => `<button class="${cls}" data-act="billas" data-d="${esc(r.desc)}" data-as="${as}">${l}</button>`;
  const row = (r) => {
    const open = ui.billOpen === r.desc, other = r.as === 'sub' ? 'bill' : 'sub', paid = fl.paid[r.last.id];
    const flag = r.flags.includes('price') ? `<span class="flag">Up from ${money(r.was)}</span>` : r.flags.includes('returned') ? '<span class="flag">Came back</span>' : r.flags.includes('stopped') ? '<span class="flag">Stopped?</span>' : '';
    return `<div class="bill ${open ? 'open' : ''}" data-flip="bill-${esc(r.desc)}"><button class="bill-row" data-act="billopen" data-d="${esc(r.desc)}" aria-expanded="${open}"><span class="dot" style="background:${colorOf(r.last.spec)}"></span>
        <span class="bill-name"><b>${esc(r.desc)}</b> ${flag}<br><span class="muted small">${CADENCE[r.every]} · ${when(r)}</span></span><span class="num"><b>${money(r.amt)}</b>${paid ? `<div class="share">your share ${money(r.last.amt - paid)}</div>` : ''}</span><span class="chev" aria-hidden="true"></span></button>
      ${open ? `<div class="bill-more"><ul class="list-rank small">${[...r.items].reverse().slice(0, 6).map((t) => `<li><span>${dayLabel(t.date)}, ${t.date.slice(0, 4)}</span><span class="num">${money(t.amt)}</span></li>`).join('')}</ul>
        <div class="bill-do"><button data-act="billsee" data-d="${esc(r.desc)}">See transactions</button>${btn(r, other, `Move to ${other === 'sub' ? 'Subscriptions' : 'Bills'}`, 'link')}${btn(r, 'no', 'Don’t list this', 'link')}</div></div>` : ''}</div>`;
  };
  const card = (as, title, none) => { const l = live.filter((r) => r.as === as), m = l.reduce((a, r) => a + C.perMonth(r), 0); return `<div class="card"><div class="card-head"><h2>${title}</h2>${l.length ? `<span class="muted small num">about ${money(m, true)} a month${as === 'sub' ? `, ${money(m * 12, true)} a year` : ''}</span>` : ''}</div>${l.map(row).join('') || `<p class="muted small">${none}</p>`}</div>`; };
  return `<p class="lede">${soon.length ? `In the next 30 days: about <b class="num">${money(sum(false), true)}</b> of bills and subscriptions${sum(true) ? `, and <b class="num">${money(sum(true), true)}</b> of expected pay` : ''}.` : 'Anything you pay on a regular rhythm shows up here by itself after three payments.'}</p>
    ${ask.length ? `<div class="card ask-card"><h2>Is this a bill?</h2>${ask.map((r) => `<div class="ask-row"><span><b>${esc(r.desc)}</b> <span class="muted small">about ${money(r.amt)}, ${CADENCE[r.every].toLowerCase()}, ${esc(spec(r.last.spec)?.name)}</span></span><span class="bill-do">${btn(r, 'bill', 'Bill')}${btn(r, 'sub', 'Subscription')}${btn(r, 'no', 'Neither', 'link')}</span></div>`).join('')}</div>` : ''}
    <div class="bill-grid fit"><div class="grid">${card('bill', 'Bills', 'No regular bills found yet.')}${card('sub', 'Subscriptions', 'No subscriptions found yet.')}
      ${gone.length ? `<div class="card"><h2>Stopped in the last year</h2>${gone.map(row).join('')}</div>` : ''}</div>
      <div>${billCalendar(all.filter((r) => r.as !== 'ask'), upcoming)}${quiet.length ? `<p class="muted small hint mt">Not listed: ${quiet.map((d) => `${esc(d)} <button class="link" data-act="billundo" data-d="${esc(d)}">list again</button>`).join(', ')}</p>` : ''}</div></div>`;
}
// One month: filled marks already happened, outlined ones are expected.
function billCalendar(all, upcoming) {
  const now = today(); ui.billMonth ||= now.slice(0, 7);
  const m = ui.billMonth, [y, mo] = m.split('-').map(Number), len = new Date(y, mo, 0).getDate(), day = {};
  const put = (date, r, amt, done) => { if (date.startsWith(m)) (day[date] ||= []).push({ r, amt, done }); };
  for (const r of all) for (const t of st.txns) if (t.type === 'n' && t.desc === r.desc && t.date.startsWith(m)) put(t.date, r, t.amt, true);
  for (const { r, date } of upcoming(`${m}-${len}`)) put(date, r, r.amt, false);
  let cells = '<i></i>'.repeat(new Date(y, mo - 1, 1).getDay());
  for (let d = 1; d <= len; d++) {
    const iso = `${m}-${String(d).padStart(2, '0')}`, l = day[iso] || [];
    const tip = l.length ? ` tabindex="0" data-bub="${bub(`<div class="bub-head">${dayLabel(iso)}</div>${l.map((x) => `<div class="bub-row"><span>${esc(x.r.desc)}</span><b class="num ${x.r.as === 'pay' ? 'good' : ''}">${x.r.as === 'pay' ? '+' : ''}${money(x.amt)}</b></div><p class="muted small">${x.done ? (x.r.as === 'pay' ? 'Received' : 'Paid') : 'Expected'}</p>`).join('')}`)}" aria-label="${dayLabel(iso)}: ${esc(l.map((x) => `${x.r.desc} ${x.done ? '' : 'expected'}`).join(', '))}"` : '';
    cells += `<div class="bc-day ${iso === now ? 'today' : ''} ${l.length ? 'has' : ''}"${tip}><span>${d}</span><span class="bc-marks">${l.map((x) => `<i class="${x.r.as} ${x.done ? 'done' : ''}"></i>`).join('')}</span></div>`;
  }
  return `<div class="card bill-cal"><div class="card-head"><h2>${monthLabel(m)}</h2><div class="stepper"><button data-act="billmonth" data-n="-1" aria-label="Earlier month">‹</button><button data-act="billmonth" data-n="1" aria-label="Later month">›</button></div></div>
    <div class="bc-grid">${['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d) => `<b>${d}</b>`).join('')}${cells}</div>
    <div class="legend bc-key"><span><i class="bill done"></i>Bill</span><span><i class="sub done"></i>Subscription</span><span><i class="pay done"></i>Payday</span><span><i class="bill"></i>Expected</span></div></div>`;
}

// ---------- net worth ----------
// Lines over time. A missing value leaves a gap instead of a guess.
function lines(rows, series, draw) {
  const W = 1100, H = 300, L = 56, R = 78, B = 26, n = rows.length, vals = rows.flatMap((r) => series.map((x) => r[x.k]).filter((v) => v !== null));
  const max = Math.max(1, ...vals), min = Math.min(0, ...vals), y = (v) => 12 + ((max - v) / (max - min)) * (H - B - 12), x = (i) => L + (n > 1 ? (i / (n - 1)) * (W - L - R) : (W - L - R) / 2), step = (W - L - R) / Math.max(1, n - 1);
  let g = '', labels = [];
  for (const v of [max, max / 2, 0, min].filter((v, i, a) => a.indexOf(v) === i && (!v || v !== min || min < max * -0.06))) g += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)"/><text x="${L - 8}" y="${y(v) + 4}" text-anchor="end">${short(v)}</text>`;
  rows.forEach((r, i) => { if (i % Math.ceil(n / 14) === 0) g += `<text x="${x(i)}" y="${H - 6}" text-anchor="middle">${r.tick}</text>`; });
  g += `<g class="${draw ? 'draw' : ''}">`;
  for (const sr of series) {
    const runs = []; let run = null, end = -1; rows.forEach((r, i) => { if (r[sr.k] === null) { run = null; return; } if (!run) runs.push((run = [])); run.push([x(i).toFixed(1), y(r[sr.k]).toFixed(1)]); end = i; });
    if (end < 0) continue;
    const d = runs.map((p) => 'M' + p.join('L')).join('');
    if (sr.fill) g += `<linearGradient id="fade-${sr.k}" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${sr.color}" stop-opacity=".22"/><stop offset="1" stop-color="${sr.color}" stop-opacity="0"/></linearGradient>${runs.filter((p) => p.length > 1).map((p) => `<path fill="url(#fade-${sr.k})" d="M${p[0][0]} ${y(0)}L${p.join('L')}L${p[p.length - 1][0]} ${y(0)}Z"/>`).join('')}`;
    g += `<path d="${d}" fill="none" stroke="${sr.color}" stroke-width="2" stroke-linejoin="round" ${sr.dash ? 'stroke-dasharray="5 5"' : ''}/><circle cx="${x(end)}" cy="${y(rows[end][sr.k])}" r="4.500" fill="${sr.color}" stroke="var(--panel)" stroke-width="2"/>`;
    labels.push({ y: y(rows[end][sr.k]), x: x(end), v: rows[end][sr.k] });
  }
  g += '</g>';
  labels.sort((a, b) => a.y - b.y).forEach((l, i, a) => { if (i) l.y = Math.max(l.y, a[i - 1].y + 15); g += `<text class="bar-total" x="${l.x + 10}" y="${l.y + 4}">${short(l.v)}</text>`; });
  const hit = rows.map((r, i) => `<g class="col"><rect class="hit" x="${x(i) - step / 2}" y="0" width="${step}" height="${H - B}" data-bub="${bub(`<div class="bub-head">${r.label}</div>${series.map((x) => `<div class="bub-row"><span><span class="dot" style="background:${x.color}"></span>${x.label}</span><b class="num">${r[x.k] === null ? 'not known' : money(r[x.k], true)}</b></div>`).join('')}`)}"/><line x1="${x(i)}" x2="${x(i)}" y1="12" y2="${H - B}"/>${series.filter((s) => r[s.k] !== null).map((s) => `<circle cx="${x(i)}" cy="${y(r[s.k])}" r="5" fill="${s.color}"/>`).join('')}</g>`).join('');
  return `<div class="legend">${series.map((x) => `<span><span class="dot" style="${x.dash ? `border:2px dotted ${x.color}` : `background:${x.color}`}"></span>${x.label}</span>`).join('')}</div><svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="${series.map((x) => x.label).join(', ')} over time">${g}${hit}</svg>`;
}
const kindIcon = (d) => `<svg viewBox="0 0 20 20" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const KIND_ICON = { cash: kindIcon('<path d="M3 8l7-4 7 4zM5 8v6M10 8v6M15 8v6M3 16h14"/>'), invest: kindIcon('<path d="M3 14l4-4 3 3 7-7M13 6h4v4"/>'), card: kindIcon('<rect x="2.500" y="4.500" width="15" height="11" rx="2"/><path d="M2.500 8.500h15M5.500 12.500h3"/>') };
// How far back the Net worth graph goes: id, button, spoken name, days, days between points. Card and checking files have a balance for every day.
const SPANS = [['1m', '1M', '1 month', 30, 1], ['3m', '3M', '3 months', 91, 1], ['6m', '6M', '6 months', 182, 7], ['1y', '1Y', '1 year', 364, 7], ['all', 'All', 'All time']];
const KINDS = { cash: 'Cash', invest: 'Investments', home: 'Home', card: 'Owed' }; // Home is its value minus the mortgage (kind loan)
function networth() {
  const all = st.accounts || [], now = today(), known = all.filter((a) => C.valueAt(a.points, now)), total = C.worthAt(all, now), put = C.putIn(st, now), of = (k) => all.filter((a) => a.kind === k || (k === 'home' && a.kind === 'loan'));
  const has = (f) => known.some(f), used = st.places || {}, row = (k, icon, name, sub, act) => `<div class="fill-row">${used[k] ? mark(PLACES[k]) : `<span class="mark" aria-hidden="true">${KIND_ICON[icon]}</span>`}<span><b>${name}</b><br><span class="muted small">${sub}</span></span>${act}</div>`;
  const fill = [
    !has((a) => a.kind === 'cash') && row('cap', 'cash', 'Checking', 'What is in it today', typeBalance(['cap', 'Checking', 'cash'])),
    !has((a) => a.kind === 'invest') && row('sch', 'invest', 'Investments', used.sch ? 'Comes from your Schwab positions file, one for each account' : 'What they are worth today, all together', used.sch ? '<button data-act="goguide" data-k="sch">Show me how</button>' : typeBalance(['invest', 'Investments', 'invest'])),
    !has((a) => a.kind === 'card' && a.id !== 'onepay') && row('cap', 'card', 'Credit card', used.cap ? 'What you owe today. Type it once, then your card files keep it current' : 'What you owe today', typeBalance(['card', 'Credit card', 'card'])),
    used.one && !has((a) => a.id === 'onepay') && row('one', 'card', 'OnePay card', 'What you owe today, pending purchases included', typeBalance(['onepay', 'OnePay card', 'card'])),
  ].filter(Boolean);
  const old = known.filter((a) => !['home', 'loan'].includes(a.kind)).map((a) => ({ a, d: C.valueAt(a.points, now).date })).sort((x, z) => x.d.localeCompare(z.d))[0];
  const sum = `<div class="card nw-sum hero">${Object.entries(KINDS).filter(([k]) => k !== 'home' || of(k).length).map(([k, l], i) => { const v = C.worthAt(of(k), now); return `${i ? `<span class="op" aria-label="${k === 'card' ? 'minus' : 'plus'}">${k === 'card' ? '−' : '+'}</span>` : ''}<div><span class="muted small">${l}</span>${v === null ? '<b class="unset">Not added</b>' : `<b class="num">${k === 'home' ? signed(v) : money(Math.abs(v), true)}</b>`}</div>`; }).join('')}<span class="op" aria-label="equals">=</span><div><span class="muted small">Net worth</span><b class="num">${signed(total)}</b></div></div>`;
  const score = `<div class="card"><h2>Credit score</h2>${scoreBody()}<div class="toolbar score-form"><input id="sc-v" inputmode="numeric" placeholder="300 to 850" aria-label="Credit score" style="width:112px"><input id="sc-d" type="date" value="${now}" max="${now}" aria-label="Date of the score"><button data-act="scoreadd">Save score</button></div><p class="muted small">Your bank or card app usually shows it for free. It is kept next to your net worth, never added to it.</p></div>`;
  const form = `<details class="card mt"><summary><h2>Add something else</h2></summary><p class="muted small">A savings account, a retirement plan at work, another card, a loan.</p>
    <div class="toolbar"><input id="na-name" placeholder="Name, e.g. Savings" aria-label="Account name"><select id="na-kind" aria-label="Kind">${Object.entries({ cash: 'Cash', invest: 'Investments', card: 'Card or money you owe' }).map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select><input id="na-v" inputmode="decimal" placeholder="Value today" aria-label="Value today" style="width:130px"><button class="primary" data-act="acctadd">Add</button></div></details>`;
  const homeForm = of('home').length ? '' : `<details class="card mt"><summary><h2>Add a home</h2></summary><p class="muted small">Counts what it is worth minus what you still owe. Update either one whenever you like.</p>
    <div class="toolbar"><label>Worth today $<input id="hm-v" inputmode="decimal" style="width:120px"></label><label>Still owed on the mortgage $<input id="hm-o" inputmode="decimal" placeholder="0 if none" style="width:120px"></label></div>
    <p class="muted small">If you bought it after your other balances start, add these so the graph stays whole.</p><div class="toolbar"><label>Bought on <input id="hm-d" type="date" max="${now}"></label><label>Price $<input id="hm-p" inputmode="decimal" style="width:120px"></label><label>Borrowed $<input id="hm-b" inputmode="decimal" style="width:120px"></label><button class="primary" data-act="homeadd">Add home</button></div></details>`;
  const first = [...all.flatMap((a) => [...Object.keys(a.points), ...Object.keys(a.moves || {})]), ...st.txns.filter((t) => t.type === 'inv').map((t) => t.date)].sort()[0]?.slice(0, 7), rows = [];
  const neg = (v) => (v === null ? null : -v), point = (day, label, tick) => rows.push({ label, tick, cash: C.worthAt(of('cash'), day), invest: C.worthAt(of('invest'), day), put: C.putIn(st, day) || null, total: C.worthAt(all, day), home: of('home').length ? C.worthAt(of('home'), day) : null, owed: of('card').length ? neg(C.worthAt(of('card'), day)) : null });
  const [, , , back, every] = SPANS.find(([k]) => k === ui.nw) || SPANS[4], draw = ui.nwDraw || ui.lastRoute !== 'networth'; ui.nwDraw = false;
  if (first && back) for (let n = back; n >= 0; n -= every) { const day = C.addDays(now, -n); point(day, `${dayLabel(day)}, ${day.slice(0, 4)}`, dayLabel(day)); }
  else if (first) for (let m = first; m <= now.slice(0, 7); m = shiftMonth(m, 1)) point(m === now.slice(0, 7) ? now : m + '-31', monthLabel(m), monthLabel(m, m.endsWith('-01') || m === first ? { month: 'short', year: '2-digit' } : { month: 'short' }));
  const series = [{ k: 'total', label: 'Net worth', color: 'var(--ink)' }, { k: 'invest', label: 'Investments are worth', color: METRIC.invested }, { k: 'put', label: 'Put into investments', color: METRIC.invested, dash: true }, { k: 'cash', label: 'Cash', color: METRIC.savings, fill: true }, { k: 'home', label: 'Home, minus the mortgage', color: METRIC.discretionary }, { k: 'owed', label: 'Owed', color: METRIC.spending }].filter((x) => rows.some((r) => r[x.k] !== null) && (x.k !== 'total' || known.length > 1));
  const title = known.length ? `<h1><span data-count="${total}" data-ck="networth">${money(total, true)}</span> <span class="h1-sub">${fill.length ? 'counted so far' : 'is your net worth'}</span></h1><p class="lede">What you have, minus what you owe.${old && old.d < C.addDays(now, -14) ? ` ${esc(old.a.name)} was last updated ${dayLabel(old.d)}, so refresh it for a true total.` : ''}${of('card').length ? '' : ' What you owe on a card is not counted yet.'}</p>`
    : put > 0 ? `<h1><span data-count="${put}" data-ck="networth">${money(put, true)}</span> <span class="h1-sub">put into investments so far</span></h1><p class="lede">That much Ledger knows from your transactions. Fill in today’s balances below and this becomes your net worth.</p>` : '<h1>What you have, minus what you owe</h1><p class="lede">Fill in today’s balances to start. Ledger keeps every one, so the line grows over time.</p>';
  return `<div class="page-title">${title}</div>${known.length ? sum : ''}
    ${fill.length ? `<div class="card ${known.length ? 'mt' : ''}"><h2>${known.length ? 'Still missing from your total' : 'Fill in today’s balances'}</h2>${fill.join('')}</div>` : ''}
    ${series.length ? `<div class="card ${known.length || fill.length ? 'mt' : ''}"><div class="card-head"><h2>Over time</h2><div class="seg">${SPANS.map(([k, l, name]) => `<button data-act="nwspan" data-k="${k}" aria-label="${name}" aria-pressed="${k === ui.nw}" class="${k === ui.nw ? 'on' : ''}">${l}</button>`).join('')}</div></div>${lines(rows, series, draw)}<p class="muted small">Each line starts where your real numbers start.${put ? ' The dashed line is money you moved in, not what it was worth. It is not part of your net worth, and transfers older than your broker’s list may be missing.' : ''}${of('home').length ? ' Your home moves only on days you update it.' : ''}</p></div>` : ''}
    <div class="grid g2 mt">${Object.entries(KINDS).filter(([k]) => of(k).length).map(([k, l]) => `<div class="card"><div class="card-head"><h2>${l}</h2><span class="muted num">${k === 'home' ? `${signed(C.worthAt(of(k), now) || 0)} is yours` : money(Math.abs(C.worthAt(of(k), now) || 0), true)}</span></div>${of(k).map(acctRow).join('')}${k === 'card' ? `<div class="credit"><h3>Credit used</h3>${creditBody()}</div>` : ''}</div>`).join('')}${score}${rewardCard(Object.keys(KINDS).filter((k) => of(k).length).length % 2 === 1)}</div>
    ${form}${homeForm}`;
}
// The latest score on the 300 to 850 scale, with its history as a small line.
// Cash back and points: shown beside net worth, never inside it, until you redeem them.
const rewardIn = (v, kind) => (kind === 'pts' ? (/^\s*[\d,]+\s*$/.test(v) ? Number(v.replace(/[^\d]/g, '')) : NaN) : cents(v));
const rewardSays = (x, v) => (x.kind === 'cash' ? money(v) : `${ui.hide ? '•••' : v.toLocaleString('en-US')} points`);
function rewardBody() {
  const l = (st.rewards || []).map((x) => ({ x, p: C.rewardNow(x, today()) })).filter((r) => r.p), worth = l.filter((r) => r.p.worth !== null); if (!l.length) return none('Add your cash back or points on Net worth to see them here.');
  return `${worth.length ? `<div class="bigline num">${money(worth.reduce((a, r) => a + r.p.worth, 0))}</div><p class="muted small">waiting to be redeemed, not counted in net worth</p>` : ''}<ul class="list-rank">${l.map(({ x, p }) => pair(`${esc(x.name)} <span class="muted small">as of ${dayLabel(p.date)}</span>`, rewardSays(x, p.v))).join('')}</ul>`;
}
function rewardCard(wide) {
  const l = st.rewards || [], worth = l.map((x) => C.rewardNow(x, today())?.worth).filter((v) => v > 0);
  return `<div class="card ${wide ? 'wide' : ''}"><div class="card-head"><h2>Cash back and points</h2>${worth.length ? `<span class="muted num">${money(worth.reduce((a, v) => a + v, 0))}</span>` : ''}</div><p class="muted small">Kept beside your net worth, not in it, until you redeem.</p>
    ${l.map((x) => { const p = C.rewardNow(x, today()), id = esc(x.id); return `<div class="rew"><div class="bub-row"><span><b>${esc(x.name)}</b> <span class="muted small">as of ${dayLabel(p.date)}${x.kind === 'pts' && p.worth !== null ? `, worth ${money(p.worth)}` : ''}</span></span><b class="num">${rewardSays(x, p.v)}</b></div>
      <div class="bill-do"><span class="quick">${x.kind === 'cash' ? '$' : ''}<input inputmode="decimal" placeholder="${x.kind === 'cash' ? '0.00' : 'Points'}" aria-label="${esc(x.name)} today"><button data-act="rewsave" data-id="${id}">Update</button></span>${x.kind === 'pts' ? `<label class="small">100 points = $<input data-ch="rewper" data-id="${id}" inputmode="decimal" value="${x.per ? (x.per / 100).toFixed(2) : ''}" placeholder="?" style="width:64px"></label>` : ''}${p.v ? `<button class="link" data-act="rewused" data-id="${id}">I redeemed it</button>` : ''}<button class="link danger" data-act="rewdel" data-id="${id}">Remove</button></div></div>`; }).join('')}
    <div class="toolbar rew-new"><input id="rw-name" placeholder="Name, e.g. Travel card" aria-label="Name"><select id="rw-kind" aria-label="Kind"><option value="cash">Dollars</option><option value="pts">Points</option></select><input id="rw-v" inputmode="decimal" placeholder="How much now" aria-label="How much now" style="width:130px"><button data-act="rewadd">Add</button></div></div>`;
}
function scoreBody(more) {
  const days = Object.keys(st.score || {}).sort(), d = days[days.length - 1]; if (!d) return none('No score saved yet.');
  const n = st.score[d], was = days.length > 1 ? n - st.score[days[days.length - 2]] : 0, at = (v) => ((v - 300) / 550) * 100, stop = [...C.SCORES.map(([v]) => v), 850], band = C.scoreBand(n);
  return `<div class="bigline num">${n} <span class="muted small">${band}</span></div><p class="muted small">as of ${dayLabel(d)}, ${d.slice(0, 4)}${was ? `, ${was > 0 ? 'up' : 'down'} ${Math.abs(was)} since ${dayLabel(days[days.length - 2])}` : ''}</p>
    <div class="score" role="img" aria-label="${n} on a scale from 300 to 850, ${band}">${C.SCORES.map(([v, l], i) => `<i class="${l === band ? 'on' : ''}" style="width:${at(stop[i + 1]) - at(v)}%"><span>${v}</span></i>`).join('')}<b style="left:${at(n)}%"></b></div>${more ? scoreMore(days, n) : ''}`;
}
function scoreMore(days, n) {
  const next = C.SCORES.find(([v]) => v > n), c = C.creditUsed(st.accounts || [], today()), hist = days.slice(-24);
  return `${hist.length > 2 ? draw('Your saved scores', (w, h) => linesIn([{ pts: hist.map((d) => st.score[d] - 300), color: METRIC.savings, fill: true, dot: true }], hist.length)(w, h)) : ''}<ul class="list-rank">${next ? pair(`To reach ${next[1]}`, `${next[0] - n} points`) : pair('Already in the top range', '')}${c ? pair('Credit used', `${Math.round(c.frac * 100)}%`) : ''}${C.SCORES.map(([v, l], i) => pair(l === C.scoreBand(n) ? `<b>${l}</b> <span class="muted small">you are here</span>` : l, `${v} to ${(C.SCORES[i + 1]?.[0] ?? 851) - 1}`)).reverse().join('')}</ul>`;
}
// How much of the card limits is in use. The mark is 30%, the usual advice for a healthy score.
function creditBody(more) {
  const cards = (st.accounts || []).filter((a) => a.kind === 'card'), c = C.creditUsed(cards, today()), ask = cards.filter((a) => !a.limit && C.valueAt(a.points, today()));
  if (!cards.length) return none('Add a card on Net worth to see this.');
  return `${c ? `<div class="bigline num">${Math.round(c.frac * 100)}%</div><p class="muted small num">${money(c.used, true)} of ${money(c.limit, true)}. ${c.frac <= 0.3 ? 'Under 30% is the usual advice, and lower is better.' : `Paying ${money(c.used - c.limit * 0.3, true)} would bring it under 30%, the usual advice.`}</p>${meter(c.frac, c.frac > 0.3 ? 'var(--bad)' : METRIC.savings, 0.3, '30%')}` : ''}${more ? cards.filter((a) => a.limit && C.valueAt(a.points, today())).map((a) => { const v = Math.max(0, C.valueAt(a.points, today()).v); return `<div class="w-row"><div class="bub-row"><span>${esc(a.name)}</span><span class="num muted">${money(v, true)} of ${money(a.limit, true)}</span></div>${meter(v / a.limit, v > a.limit * 0.3 ? 'var(--bad)' : METRIC.spending, 0.3, '30%')}<span class="muted small num">${Math.round((v / a.limit) * 100)}% used, ${money(Math.max(0, a.limit - v), true)} available</span></div>`; }).join('') : ''}
    ${ask.map((a) => `<p class="limit-ask"><label><span>${esc(a.name)} limit</span> $<input data-ch="acctlimit" data-id="${esc(a.id)}" inputmode="decimal" placeholder="e.g. 5,000"></label></p>`).join('')}`;
}
const kindColor = (k) => ({ cash: METRIC.savings, invest: METRIC.invested, home: METRIC.discretionary })[k] || METRIC.spending;
const owes = (a) => a.kind === 'card' || a.kind === 'loan';
function acctRow(a) {
  const p = C.valueAt(a.points, today()), open = ui.acct === a.id, basis = p && a.basis?.[p.date], gain = basis ? p.v - basis : 0, before = p && !['home', 'loan'].includes(a.kind) && C.valueAt(a.points, C.addDays(p.date, -30)), d = before ? p.v - before.v : 0;
  return `<div class="bill ${open ? 'open' : ''}"><button class="bill-row" data-act="acct" data-id="${esc(a.id)}" aria-expanded="${open}"><span class="dot" style="background:${kindColor(a.kind)}"></span>
      <span class="bill-name"><b>${esc(a.name)}</b><br><span class="muted small">${p ? `As of ${dayLabel(p.date)}` : 'No value yet'}${Math.abs(d) >= 100 ? ` · ${d > 0 ? 'up' : 'down'} ${money(Math.abs(d), true)} in a month` : ''}${basis ? ` · ${gain >= 0 ? 'up' : 'down'} ${money(Math.abs(gain), true)} on what you paid` : ''}</span></span><span class="num"><b>${p ? money(p.v) : '–'}</b></span><span class="chev" aria-hidden="true"></span></button>
    ${open ? `<div class="bill-more"><div class="toolbar"><input type="date" value="${today()}" max="${today()}" aria-label="Date"><input inputmode="decimal" placeholder="Value that day" aria-label="Value that day" style="width:130px"><button data-act="pointadd" data-id="${esc(a.id)}">Save value</button></div>
      <ul class="list-rank small">${Object.keys(a.points).sort().reverse().slice(0, 6).map((k) => `<li><span>${dayLabel(k)}, ${k.slice(0, 4)}</span><span class="num">${money(a.points[k])} <button class="link" data-act="pointdel" data-id="${esc(a.id)}" data-k="${k}" aria-label="Remove the value for ${dayLabel(k)}">Remove</button></span></li>`).join('')}</ul>
      <div class="bill-do"><label class="small">Name <input data-ch="acctname" data-id="${esc(a.id)}" value="${esc(a.name)}"></label>${a.kind === 'card' ? `<label class="small">Credit limit $<input data-ch="acctlimit" data-id="${esc(a.id)}" inputmode="decimal" value="${a.limit ? a.limit / 100 : ''}" placeholder="optional" style="width:90px"></label><label class="small" title="Before this day the graph counts it as nothing owed">Opened <input type="date" data-ch="acctopened" data-id="${esc(a.id)}" value="${a.opened || ''}" max="${today()}"></label>` : ''}<button class="link danger" data-act="acctdel" data-id="${esc(a.id)}">Remove account</button></div></div>` : ''}</div>`;
}

// ---------- goals & limits ----------
const isIncome = (id) => C.groupOf(st, id)?.kind === 'income';
// Until you change something, three everyday categories start at your six-month average.
const targets = () => st.targets || ['s_going_out_drinks', 's_groceries', 's_dining'].filter(spec).map((id) => ({ id: 't-' + id, spec: id, per: 'month', rule: 'fixed', amt: Math.round(C.ruleAmount(fl.list, id, 'usual', today().slice(0, 7)) / 100) * 100 })).filter((t) => t.amt > 0);
const STATES = { on: ['On track', 'ok'], ahead: ['Ahead', 'ok'], done: ['Reached', 'ok'], fast: ['Going fast', 'warn'], behind: ['Behind', 'warn'], over: ['Over', 'bad'], new: ['Just started', ''], open: ['No deadline', ''], nodata: ['Needs a balance', 'warn'] };
const state = (k) => `<span class="state ${STATES[k][1]}">${STATES[k][0]}</span>`;
const meter = (frac, color, tick, says = 'Where today falls') => `<div class="meter"><i style="width:${Math.min(100, Math.max(0, frac * 100))}%;background:${color}"></i>${tick ? `<b style="left:${tick * 100}%" title="${says}"></b>` : ''}</div>`;
function goals() {
  const list = targets(), limits = list.filter((t) => spec(t.spec) && !isIncome(t.spec)), earn = list.filter((t) => spec(t.spec) && isIncome(t.spec)), save = st.goals || [];
  const section = (title, sub, kind, add, items) => `<section class="gl"><div class="card-head"><div><h2>${title}</h2><p class="muted small">${sub}</p></div><button data-act="${add}" data-kind="${kind}">+ Add</button></div>${items}</section>`;
  const editing = (kind) => ui.tf && ui.tf.kind === kind && !ui.tf.id ? targetForm() : '';
  return `<p class="lede">Limits for spending, goals for saving and earning. Everything here can be changed.</p>${showRow('forecast')}<div class="fit">
    ${section('Spending limits', st.targets ? 'The line on each bar shows where today falls.' : 'These start at your six-month average. Change any of them. The line on each bar shows where today falls.', 'limit', 'tnew', `${editing('limit')}<div class="grid g3">${limits.map(targetCard).join('')}</div>${limits.length || editing('limit') ? '' : '<p class="card muted">No limits yet.</p>'}`)}
    ${section('Savings goals', 'A trip, a cushion, a car. Follow a real balance or keep your own count.', '', 'gnew', `${ui.gf && !ui.gf.id ? goalForm() : ''}<div class="grid g3">${save.map(goalCard).join('')}</div>${save.length || ui.gf ? '' : '<p class="card muted">No savings goals yet. Add one to see how you’re doing and when you’d get there.</p>'}`)}
    ${section('Income goals', 'What you’d like to bring in.', 'earn', 'tnew', `${editing('earn')}<div class="grid g3">${earn.map(targetCard).join('')}</div>${earn.length || editing('earn') ? '' : '<p class="card muted">No income goals yet. Salary or Tips is a good place to start.</p>'}`)}</div>`;
}
function targetCard(t) {
  if (ui.tf?.id === t.id) return `<div class="wide">${targetForm()}</div>`;
  const inc = isIncome(t.spec), r = C.targetStatus(fl.list, t, today(), inc), left = r.amt - r.used, year = t.per === 'year', ym = today().slice(0, 7);
  const [y, m, d] = today().split('-').map(Number), days = new Date(y, m, 0).getDate() - d + 1;
  const past = [5, 4, 3, 2, 1, 0].map((n) => { const k = shiftMonth(ym, -n); return [k, Math.max(0, C.specTotal(fl.list, t.spec, k))]; }), top = Math.max(1, ...past.map((p) => p[1]), year ? 0 : r.amt);
  const line = inc ? (left > 0 ? `${money(left, true)} to go` : `${money(-left, true)} past it`) : left < 0 ? `${money(-left, true)} over` : `${money(left, true)} left${!year && days > 1 ? `, about ${money(left / days, true)} a day` : ''}`;
  return `<div class="card tcard spot" style="--c:${colorOf(t.spec)}" data-flip="t-${t.id}"><div class="card-head"><b>${esc(spec(t.spec).name)}</b>${state(r.state)}</div>
    <div class="tnum num"><span>${money(r.used, true)}</span> <span class="muted">of ${money(r.amt, true)}${year ? ' this year' : ''}</span></div>${meter(r.used / Math.max(1, r.amt), r.state === 'over' ? 'var(--bad)' : colorOf(t.spec), r.frac)}
    <p class="small">${line}${showing('forecast') && !year ? `<br><span class="muted">Heading for about ${money(r.used + Math.max(0, C.ruleAmount(fl.list, t.spec, 'usual', ym, inc)) * (1 - r.frac), true)} by month end</span>` : ''}</p><div class="tfoot"><span class="tbars" role="img" aria-label="Last six months">${past.map(([k, v]) => `<i class="${!year && !inc && v > r.amt ? 'hi' : ''}" style="height:${Math.max(6, (v / top) * 100)}%" data-bub="${bub(`<div class="bub-head">${monthLabel(k)}</div><div class="bub-big">${money(v, true)}</div>`)}"></i>`).join('')}</span>
      <span class="muted small">${year ? 'Yearly' : t.rule === 'fixed' ? '' : (inc ? C.EARN_RULES : C.LIMIT_RULES)[t.rule]}</span><button class="link" data-act="tedit" data-id="${t.id}">Change</button></div></div>`;
}
function targetForm() {
  const f = ui.tf, inc = f.kind === 'earn', ym = today().slice(0, 7), rules = inc ? C.EARN_RULES : C.LIMIT_RULES;
  const cats = st.specs.filter((x) => isIncome(x.id) === inc && (!x.archived || x.id === f.spec));
  return `<div class="card tform"><div class="toolbar"><select data-ch="tf" data-k="spec" aria-label="Category"><option value="">Choose a category…</option>${cats.map((x) => `<option value="${x.id}"${x.id === f.spec ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}</select>
      <select data-ch="tf" data-k="per" aria-label="How often"><option value="month">each month</option><option value="year"${f.per === 'year' ? ' selected' : ''}>this year</option></select>
      ${f.per === 'year' ? '' : `<select data-ch="tf" data-k="rule" aria-label="How much">${Object.entries(rules).map(([k, l]) => `<option value="${k}"${k === f.rule ? ' selected' : ''}>${l}${k !== 'fixed' && f.spec ? ` (${money(C.ruleAmount(fl.list, f.spec, k, ym, inc), true)})` : ''}</option>`).join('')}</select>`}
      ${f.per === 'year' || f.rule === 'fixed' ? `<span class="quick">$<input data-ch="tf" data-k="amt" inputmode="decimal" value="${f.amt ? f.amt / 100 : ''}" placeholder="Amount" aria-label="Amount"></span>` : ''}
      <button class="primary" data-act="tsave">Save</button><button data-act="tcancel">Cancel</button>${f.id ? '<button class="link danger" data-act="tdel">Remove</button>' : ''}</div>
    ${f.per === 'month' && f.rule !== 'fixed' ? '<p class="muted small">This one updates by itself every month.</p>' : ''}</div>`;
}
const TRACKS = () => [['manual', 'I’ll keep count myself'], ...(st.accounts || []).filter((a) => !owes(a)).map((a) => [a.id, `${a.name} balance`]), ['cash', 'All my cash'], ['invest', 'All my investments'], ['all', 'My net worth']];
function goalCard(g) {
  if (ui.gf?.id === g.id) return `<div class="wide">${goalForm()}</div>`;
  const r = C.goalStatus(st, g, today()), when = (d) => `${monthLabel(d.slice(0, 7), { month: 'short', year: 'numeric' })}`;
  const line = r.state === 'nodata' ? 'Add a balance on Net worth to start this one.' : r.state === 'done' ? 'You did it.' : [`${money(g.target - r.now, true)} to go`, g.by && `${money(r.perMonth, true)} a month gets you there by ${when(g.by)}`, r.finish ? `At your pace, ${when(r.finish)}` : r.state === 'new' ? 'A finish date shows after two weeks' : ''].filter(Boolean).join('. ') + '.';
  return `<div class="card tcard spot" style="--c:var(--m-savings)" data-flip="g-${g.id}"><div class="card-head"><b>${esc(g.name)}</b>${state(r.state)}</div>
    <div class="tnum num"><span>${money(r.now, true)}</span> <span class="muted">of ${money(g.target, true)}</span></div>${meter(r.frac, METRIC.savings)}<p class="small">${line}</p>
    <div class="tfoot">${g.track === 'manual' ? `<span class="quick">$<input inputmode="decimal" placeholder="Add money" aria-label="Add money to ${esc(g.name)}"><button data-act="gmoney" data-id="${g.id}">Add</button></span>` : `<span class="muted small">Follows ${esc((TRACKS().find(([k]) => k === g.track)?.[1] || 'a removed account').replace(/^All my|^My/, (x) => x.toLowerCase()))}</span>`}<button class="link" data-act="gedit" data-id="${g.id}">Change</button></div></div>`;
}
function goalForm() {
  const f = ui.gf;
  return `<div class="card tform"><div class="toolbar"><input data-ch="gf" data-k="name" value="${esc(f.name)}" placeholder="What for? e.g. Spring trip" aria-label="Goal name"><span class="quick">$<input data-ch="gf" data-k="target" inputmode="decimal" value="${f.target ? f.target / 100 : ''}" placeholder="How much" aria-label="Target"></span>
      <label>by <input type="date" data-ch="gf" data-k="by" value="${f.by || ''}" min="${today()}" aria-label="By when, optional"></label>
      <select data-ch="gf" data-k="track" aria-label="What it follows">${TRACKS().map(([k, l]) => `<option value="${esc(k)}"${k === f.track ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select>
      ${!f.id && f.track === 'manual' ? `<span class="quick">$<input data-ch="gf" data-k="saved" inputmode="decimal" value="${f.saved ? f.saved / 100 : ''}" placeholder="Saved so far" aria-label="Saved so far"></span>` : ''}
      <button class="primary" data-act="gsave">Save</button><button data-act="gcancel">Cancel</button>${f.id ? '<button class="link danger" data-act="gdrop">Remove</button>' : ''}</div><p class="muted small">The date is optional.</p></div>`;
}

// ---------- forecast ----------
const showing = (k) => !!st.settings.show?.[k];
const showRow = (...ks) => `<div class="show-row muted">${ks.map((k) => `<label class="cmpbox"><input type="checkbox" data-ch="show" data-k="${k}" ${showing(k) ? 'checked' : ''}> ${k === 'safe' ? 'Safe to spend' : 'Forecast'}</label>`).join('')}</div>`;
const ahead = (n = 0) => C.forecast(st, fl.list, repeats(), today(), n);
const monthName = () => monthLabel(today().slice(0, 7), { month: 'long' });
const signed = (v) => `<span class="${v < 0 ? 'bad' : ''}">${v < 0 ? '-' : ''}${money(Math.abs(v), true)}</span>`;
function fcBody() {
  const f = ahead();
  return `<div class="bigline num">about ${money(f.spendEnd, true)}</div><p class="muted small">of spending by the end of ${monthName()}, against ${money(f.incomeEnd, true)} of income</p>
    <div class="fc-sum num"><div><span>Spent so far</span><span>${money(f.spent, true)}</span></div><div><span>Bills still due</span><span>${money(f.bills, true)}</span></div><div><span>Usual everyday spending</span><span>${money(f.rest, true)}</span></div><div><span>Savings would be</span>${signed(f.saveEnd)}</div></div>`;
}
function safeBody() {
  const goal = (st.settings.goal || 0) * 100, x = C.safeToSpend(ahead(), goal, today()), over = x.left < 0;
  return `<div class="bigline num">${money(over ? 0 : x.perDay, true)} <span class="muted small">a day</span></div><p class="muted small">${over ? `This month’s income is already used, by ${money(-x.left, true)}. Anything more comes from earlier savings.` : `${money(x.left, true)} left for ${x.days} day${x.days > 1 ? 's' : ''}.`}</p>
    <p class="muted small w-foot">${monthName()}’s income, minus what you spent${goal ? `, bills still due and your ${money(goal, true)} savings goal` : ' and bills still due'}.</p>`;
}
// The day your cash is expected to be lowest, and the few things that get it there.
function lowestBody() {
  const x = C.lowestAhead(st, fl.list, repeats(), today()); if (!x) return none('Add your checking balance on Net worth, and this shows the tightest day coming up.');
  const { low, days } = x, i = days.indexOf(low), bit = (w) => (w.r ? dueName(w) : w.name), before = days.slice(1, i + 1).flatMap((d) => d.why.filter((w) => !w.card).map((w) => ({ ...w, date: d.date }))).reverse(), next = days.slice(i + 1).flatMap((d) => d.why.filter((w) => w.amt > 0).map((w) => ({ ...w, date: d.date })))[0];
  const line = (w) => pair(`<span class="muted">${dayLabel(w.date)}</span> ${esc(bit(w))}`, `<span class="${w.amt > 0 ? 'good' : ''}">${w.amt > 0 ? '+' : ''}${money(Math.abs(w.amt), true)}</span>`);
  const graph = (w, h) => days.map((d, j) => `<rect data-bub="${tips[j]}" x="${(j / days.length) * w}" width="${w / days.length}" height="${h}" fill="transparent"/>`).join('') + `<g pointer-events="none">${linesIn([{ pts: days.map((d) => d.v), color: METRIC.savings, fill: true, dot: i }], days.length)(w, h)}</g>`;
  const tips = days.map((d) => bub(`<div class="bub-head">${dayLabel(d.date)}</div><div class="bub-big">about ${signed(d.v)}</div>${d.why.map((w) => `<div class="bub-row"><span>${esc(bit(w))}${w.card ? ' <span class="muted">on your card</span>' : ''}</span><b class="num ${w.amt > 0 ? 'good' : ''}">${w.amt > 0 ? '+' : ''}${money(Math.abs(w.amt), true)}</b></div>`).join('')}`));
  return `<div class="bigline num">${signed(low.v)}</div><p class="muted small">about what your cash comes down to on <b>${dayLabel(low.date)}</b>${next ? `, before ${esc(bit(next))} pays you ${dayLabel(next.date)}` : ''}${iDot(`A guess: today’s balance, regular pay and bills, and ${money(x.daily, true)} a day of usual spending${x.cards ? ', taken out when your card is paid' : ''}.`)}</p>${draw(`Your cash over the next 30 days, lowest on ${dayLabel(low.date)}`, graph)}
    <ul class="list-rank spare">${before.slice(0, 6).map(line).join('')}</ul>`;
}
function forecast() {
  const f = ahead(3), now = today().slice(0, 7), past = C.months(st).filter((m) => m < now).slice(-6);
  const row = (m, x, est) => ({ label: monthLabel(m) + (est ? ' (forecast)' : ''), tick: monthLabel(m, { month: 'short' }), income: x.income, spending: x.spending, savings: x.savings, est });
  const rows = [...past.map((m) => row(m, C.summarize(st, fl.list.filter(C.inMonth(m))))), row(now, { income: f.incomeEnd, spending: f.spendEnd, savings: f.saveEnd }, true), ...f.later.map((x) => row(x.m, x, true))];
  const soon = C.upcoming(repeats(), C.addDays(today(), 30)), goal = (st.settings.goal || 0) * 100, safe = C.safeToSpend(f, goal, today());
  const bars = [{ k: 'income', label: 'Income', color: METRIC.income }, { k: 'spending', label: 'Spending', color: METRIC.spending }], box = (title, at, body) => `<div class="card w spot" data-box="${at}"><div class="card-head"><h2>${title}</h2></div><div class="w-body">${body}</div></div>`;
  if (!past.length) return '<p class="lede">A forecast needs at least one full month of transactions.</p>';
  return `<div class="page-title"><h1>${monthName()} is heading for ${money(f.spendEnd, true)} of spending</h1><p class="lede">${f.saveEnd < 0 ? `That would be ${money(-f.saveEnd, true)} more than comes in.` : `That would leave ${money(f.saveEnd, true)} saved.`} A guess from your own habits, not a promise.</p></div>
    <div class="home fc">${box('Behind you and ahead', 'f0', `<div class="legend">${bars.map((x) => `<span><span class="dot" style="background:${x.color}"></span>${x.label}</span>`).join('')}<span class="muted">Lighter bars are the forecast. Only regular paychecks count as future income.</span></div>${draw('Income and spending, six months back and three ahead', (w, h) => chart(rows, bars, null, false, [w, h]))}`)}
      ${box('Lowest day ahead', 'f1', lowestBody())}
      ${box(`How ${monthName()} adds up`, 'f2', `<div class="fc-sum num"><div><span>Spent so far</span><span>${money(f.spent, true)}</span></div><div><span>Bills still due</span><span>${money(f.bills, true)}</span></div>
        <div><span>Everyday spending <span class="muted small">${money(f.daily, true)} a day</span></span><span>${money(f.rest, true)}</span></div><div><span>By month end</span><span>${money(f.spendEnd, true)}</span></div></div>
        <p class="small muted safe-line"><b class="num">Safe to spend: ${money(Math.max(0, safe.perDay), true)} a day.</b> ${safe.left < 0 ? `This month’s income is already used, by ${money(-safe.left, true)}.` : `${money(safe.left, true)} is left for ${safe.days} day${safe.days > 1 ? 's' : ''}${goal ? ', with your savings goal set aside' : ''}.`}</p>`)}
      ${box('The next three months', 'f3', `<div class="fc-next">${f.later.map((x) => `<div><span>${monthLabel(x.m)}<br><span class="muted small">${money(x.income, true)} in, ${money(x.spending, true)} out</span></span><span class="num">${x.savings < 0 ? `short <span class="bad">${money(-x.savings, true)}</span>` : `saves ${money(x.savings, true)}`}</span></div>`).join('')}</div>`)}
      ${box('Coming up in 30 days', 'f4', `<ul class="list-rank">${soon.map(dueRow).join('') || '<li class="muted">Nothing regular is due.</li>'}</ul>`)}</div>`;
}
const dueRow = (x) => `<li><span><span class="muted">${dayLabel(x.date)}</span> ${esc(x.r.desc)}</span><span class="num ${x.r.as === 'pay' ? 'good' : ''}">${x.r.as === 'pay' ? '+' : ''}${money(x.r.amt)}</span></li>`;

// ---------- home ----------
// Every widget: title, the page it opens, and its content. Lists carry more than fits; fitHome trims them to the box.
const none = (t, link = '') => `<div class="w-none"><p class="muted">${t}</p>${link}</div>`;
// Charts that fill whatever room their box has: drawn by fitHome at the real size, so lines and corners stay crisp.
let draws = {};
const draw = (label, fn) => { const k = 'd' + Object.keys(draws).length; draws[k] = fn; return `<div class="w-chart" data-draw="${k}" role="img" aria-label="${esc(label)}"></div>`; };
// rows: {v, label, bub, color}
// The biggest bar stands out, or the last one when the bars lead up to now. Amounts sit on top where they fit.
const barsIn = (rows, last) => (w, h) => {
  const top = Math.max(1, ...rows.map((x) => x.v)), low = Math.min(0, ...rows.map((x) => x.v)), step = w / rows.length, says = step >= 44 && h >= 90, T = says ? 18 : 2, H = h - 18 - T, y = (v) => T + ((top - v) / (top - low)) * H, bw = Math.min(56, Math.max(2, step - Math.min(8, step * 0.3)));
  const hot = last ? rows.length - 1 : rows.findIndex((x) => x.v === top);
  return rows.map((x, i) => { const a = y(Math.max(0, x.v)), t = Math.max(3, Math.abs(y(x.v) - y(0))), at = x.v < 0 ? a : y(0) - t; return `<g class="${i === hot ? 'hot' : ''}" data-bub="${x.bub}"><rect x="${i * step}" width="${step}" height="${h}" fill="transparent"/><rect class="bar" x="${i * step + (step - bw) / 2}" y="${at}" width="${bw}" height="${t}" rx="${Math.min(6, bw / 2, t / 2)}" style="--c:${x.color || METRIC.spending}"/>${says && x.v > 0 ? `<text class="on-top" x="${(i + 0.5) * step}" y="${at - 5}" text-anchor="middle">${short(x.v)}</text>` : ''}<text x="${(i + 0.5) * step}" y="${h - 3}" text-anchor="middle">${x.label}</text></g>`; }).join('');
};
// lines: {pts: [value or null], color, dash, fill, dot}; n: how many steps wide
const linesIn = (lines, n) => (w, h) => {
  const all = lines.flatMap((l) => l.pts).filter((v) => v !== null), top = Math.max(1, ...all), low = Math.min(0, ...all), x = (i) => 6 + (i / Math.max(1, n - 1)) * (w - 12), y = (v) => 6 + ((top - v) / (top - low)) * (h - 12);
  return lines.map((l) => { const p = l.pts.map((v, i) => (v === null ? null : [x(i), y(v)])).filter(Boolean); if (!p.length) return ''; const d = 'M' + p.map((q) => q.map((v) => v.toFixed(1)).join(' ')).join('L'), e = p[p.length - 1];
    return `${l.fill ? `<path d="${d}L${e[0]} ${y(0)}L${p[0][0]} ${y(0)}Z" fill="${l.color}" opacity=".12"/>` : ''}<path d="${d}" fill="none" stroke="${l.color}" stroke-width="${l.dash ? 1.5 : 2.5}" stroke-linejoin="round"${l.dash ? ' stroke-dasharray="4 4"' : ''}/>${l.dot !== undefined && l.dot !== false ? `<circle cx="${(p[l.dot === true ? p.length - 1 : l.dot])[0]}" cy="${(p[l.dot === true ? p.length - 1 : l.dot])[1]}" r="4.5" fill="${l.color}" stroke="var(--panel)" stroke-width="2"/>` : ''}`; }).join('');
};
const splitBar = (parts) => { const sum = parts.reduce((a, x) => a + x[1], 0) || 1; return `<div class="split-bar" aria-hidden="true">${parts.map((x) => `<i style="width:${(x[1] / sum) * 100}%;background:${x[2]}"></i>`).join('')}</div>`; };
const splitRows = (parts) => `<ul class="list-rank">${parts.map((x) => `<li><span><span class="dot" style="background:${x[2]}"></span>${esc(x[0])}</span><span class="num">${money(x[1], true)}</span></li>`).join('')}</ul>`;
const owedRow = (x) => `<li><span>${esc(x.who)} <span class="muted small">${esc(x.t.desc)}, ${dayLabel(x.t.date)}</span></span><span class="num">${money(x.left)}</span></li>`;
const pair = (l, v) => `<li><span>${l}</span><span class="num">${v}</span></li>`;
const buy = (t) => `<li><span>${esc(t.desc)} <span class="muted small">${dayLabel(t.date)}</span></span><span class="num">${money(t.amt)}</span></li>`;
const isBuy = (t) => t.type === 'n' && t.spec && !isIncome(t.spec) && spec(t.spec) && !spec(t.spec).quiet;
const WIDGETS = {
  att: ['Needs Attention', 'transactions', () => { const l = attItems(); return l.length ? `<div class="bigline num">${l.length}</div><p class="muted small">worth a second look, newest first</p><ul class="list-rank">${l.slice(0, 12).map((x) => `<li><span>${esc(x.t.desc)} <span class="muted small">${dayLabel(x.t.date)}</span></span><span class="num">${money(x.t.amt)}</span></li>`).join('')}</ul><p class="w-foot"><button data-act="goatt">Go through them</button></p>` : none('Nothing needs you right now.'); }],
  recap: ['Weekly recap', '', recapBody],
  recapm: ['Monthly recap', '', () => periodBody(shiftMonth(today().slice(0, 7), -1))],
  recapy: ['Year in review', 'highlights', () => periodBody(thisYear())],
  credit: ['Credit used', 'networth', () => creditBody(true)],
  pace: ['This month’s pace', 'overview', paceBody],
  bills: ['Coming up', 'bills', () => { const far = C.addDays(today(), 30), all = C.upcoming(repeats(), C.addDays(today(), 60)), l = all.filter((x) => x.date <= far); return all.length ? `<ul class="list-rank">${all.slice(0, 14).map(dueRow).join('')}</ul><p class="muted small w-foot">${money(l.reduce((a, x) => a + (x.r.as === 'pay' ? 0 : x.r.amt), 0), true)} of bills in the next 30 days</p>` : none('No regular bills are due in the next 60 days.'); }],
  limits: ['Limits', 'goals', () => { const l = targets().filter((t) => spec(t.spec) && !isIncome(t.spec)); return l.length ? l.map((t) => { const r = C.targetStatus(fl.list, t, today(), false); return `<div class="w-row"><div class="bub-row"><span>${esc(spec(t.spec).name)}</span><span class="num ${r.state === 'over' ? 'bad' : 'muted'}">${money(r.used, true)} of ${money(r.amt, true)}</span></div>${meter(r.used / Math.max(1, r.amt), r.state === 'over' ? 'var(--bad)' : colorOf(t.spec), r.frac)}<span class="muted small num">${r.used > r.amt ? `${money(r.used - r.amt, true)} over` : `${money(r.amt - r.used, true)} left`}${t.per === 'year' ? ' this year' : ''}</span></div>`; }).join('') : none('No limits set yet.', '<p><a href="#goals">Set one</a></p>'); }],
  savings: ['Savings', 'overview', () => { const m = today().slice(0, 7), a = C.summarize(st, fl.list.filter(C.inMonth(m))), b = C.summarize(st, fl.list.filter(C.inMonth(shiftMonth(m, -1)))), y = C.summarize(st, fl.list.filter(C.inYear(m.slice(0, 4)))), goal = (st.settings.goal || 0) * 100;
    return `<div class="bigline num">${signed(a.savings)}</div><p class="muted small">${a.savings < 0 ? 'You spent more than came in this month.' : 'kept so far this month'}</p>${goal ? meter(a.savings / goal, METRIC.savings) + `<p class="muted small">of your ${money(goal, true)} goal</p>` : ''}${draw('What you kept each month', barsIn(C.months(st).filter((x) => x <= m).slice(-12).map((x) => { const v = C.summarize(st, fl.list.filter(C.inMonth(x))).savings; return { v, label: monthLabel(x, { month: 'short' })[0], color: v < 0 ? 'var(--bad)' : METRIC.savings, bub: bub(`<div class="bub-head">${monthLabel(x)}</div><div class="bub-big">${signed(v)}</div><p class="muted small">${v < 0 ? 'more went out than came in' : 'kept'}</p>`) }; }), true))}<ul class="list-rank">${pair('Last month', signed(b.savings))}${pair(`${m.slice(0, 4)} so far`, signed(y.savings))}</ul>`; }],
  networth: ['Net worth', 'networth', () => { const v = C.worthAt(st.accounts || [], today()), put = C.putIn(st, today()); if (v === null) return `<div class="bigline num">${money(put, true)}</div><p class="muted small">put into investments so far</p><p class="muted small w-foot">Add today’s balances to see your net worth.</p>`;
    const of = (k) => st.accounts.filter((a) => a.kind === k), days = Array.from({ length: 27 }, (_, i) => C.addDays(today(), (i - 26) * 7)), run = (l) => days.map((d) => (l.length ? C.worthAt(l, d) : null)), whole = run(st.accounts), color = Object.fromEntries(['cash', 'invest', 'home', 'loan', 'card'].map((k) => [k, kindColor(k)]));
    const lines = whole.filter((x) => x !== null).length > 7 ? [{ pts: whole, color: METRIC.savings, fill: true, dot: true, name: 'Net worth' }] : [{ pts: run(of('cash')), color: color.cash, fill: true, dot: true, name: 'Cash' }, { pts: run(of('card')), color: color.card, dot: true, name: 'Owed' }].filter((l) => l.pts.filter((x) => x !== null).length > 1); // too new for its own line: show what does have a history
    return `<div class="bigline num">${money(v, true)}</div>${splitBar(st.accounts.filter((a) => !owes(a)).map((a) => [a.name, Math.max(0, C.valueAt(a.points, today())?.v || 0), color[a.kind]]))}${lines.length ? `<p class="muted small">${lines.map((l) => `<span class="dot" style="background:${l.color}"></span>${l.name}`).join(' &nbsp; ')} &nbsp; last 6 months</p>${draw('The last six months', linesIn(lines, 27))}` : ''}
      <ul class="list-rank">${st.accounts.map((a) => { const x = C.valueAt(a.points, today()); return x ? pair(`<span class="dot" style="background:${color[a.kind]}"></span>${esc(a.name)}`, (owes(a) && x.v > 0 ? '−' : '') + money(Math.abs(x.v), true)) : ''; }).join('')}</ul>`; }],
  score: ['Credit score', 'networth', () => scoreBody(true)],
  goal: ['Savings goals', 'goals', () => (st.goals?.length ? st.goals.map((g) => { const r = C.goalStatus(st, g, today()); return `<div class="w-row"><div class="bub-row"><span>${esc(g.name)}</span>${state(r.state)}</div>${meter(r.frac, METRIC.savings)}<span class="muted small num">${money(r.now, true)} of ${money(g.target, true)}</span></div>`; }).join('') : none('No savings goals yet.', '<p><a href="#goals">Set one up</a></p>'))],
  topcats: ['Top categories', 'breakdown', () => { const s = C.summarize(st, fl.list.filter(C.inMonth(today().slice(0, 7)))), l = Object.entries(s.bySpec).filter(([id, v]) => v > 0 && !isIncome(id) && !spec(id).quiet).sort((a, b) => b[1] - a[1]); return l.length ? l.map(([id, v]) => `<div class="w-row"><div class="bub-row"><span>${esc(spec(id).name)}</span><span class="num">${money(v, true)}</span></div>${meter(v / l[0][1], colorOf(id))}</div>`).join('') : none('Nothing spent yet this month.'); }],
  paycheck: ['Where your paycheck went', '', paycheckBody],
  payday: ['Payday countdown', 'bills', () => { const p = C.upcoming(repeats().filter((r) => r.as === 'pay'), C.addDays(today(), 40))[0]; if (!p) return none('No regular paycheck found.'); const gap = C.daysBetween, n = Math.max(0, gap(today(), p.date)), last = p.r.last.date, due = C.upcoming(repeats(), p.date).filter((x) => x.r.as !== 'pay'), past = st.txns.filter((t) => t.type === 'n' && t.desc === p.r.desc && isIncome(t.spec)).slice(0, 10);
    return `<div class="bigline num">${n ? `${n} day${n > 1 ? 's' : ''}` : 'Any time now'}</div><p class="muted small">until about ${money(p.r.amt, true)} from ${esc(p.r.desc)}, ${dayLabel(p.date)}</p>${meter(gap(last, today()) / Math.max(1, gap(last, p.date)), METRIC.income)}
      <ul class="list-rank">${due.map(dueRow).join('') || '<li class="muted">No bills due before then.</li>'}</ul><h3 class="w-sub">Your last paychecks</h3><ul class="list-rank">${past.map((t) => pair(`<span class="muted">${dayLabel(t.date)}</span>`, money(t.amt))).join('')}</ul>`; }],
  nospend: ['No-spend days', '', () => { const n = C.noSpend(st, fl.list, repeats(), today()), ym = today().slice(0, 7); return n.days.length ? `<div class="bigline num">${n.free} <span class="muted small">of ${n.days.length} days this month</span></div><div class="w-dots" role="img" aria-label="${n.free} of ${n.days.length} days this month without a purchase">${n.all.map((d) => `<i class="${d.free ? 'free' : ''}${d.date < ym ? ' old' : ''}" data-bub="${bub(`<div class="bub-head">${dayLabel(d.date)}</div><p class="muted small">${d.free ? 'Nothing bought' : 'Bought something'}</p>`)}"></i>`).join('')}</div><p class="muted small w-foot">The last <span data-days></span> days, this month brightest. Best run this month: ${n.best} day${n.best === 1 ? '' : 's'}. Bills don’t count.</p>` : none('No transactions this month yet.'); }],
  onthisday: ['On this day', '', () => { const l = C.onThisDay(st, fl.list, today()); return l.length ? l.map((x) => `<div class="w-row"><b>${dayLabel(x.date)}, ${x.date.slice(0, 4)}</b><ul class="list-rank">${x.items.map((t) => pair(esc(t.desc), money(t.amt))).join('')}${pair(`<span class="muted">All of ${monthLabel(x.date.slice(0, 7), { month: 'long' })} by then</span>`, money(C.summarize(st, fl.list.filter((t) => t.date.startsWith(x.date.slice(0, 7)) && t.date <= x.date)).spending, true))}</ul></div>`).join('') : none('Nothing around this date in earlier years.'); }],
  small: ['Small stuff', '', () => { const bills = new Set(repeats().filter((r) => r.as !== 'ask').map((r) => r.desc)), all = fl.list.filter((t) => isBuy(t) && t.amt < 2000 && !bills.has(t.desc)), ym = today().slice(0, 7), l = all.filter((t) => t.date.startsWith(ym)), by = {}; for (const t of l) (by[t.desc] ||= []).push(t.amt); const sum = (a) => a.reduce((x, y) => x + y, 0); return l.length ? `<div class="bigline num">${money(sum(l.map((t) => t.amt)), true)}</div><p class="muted small">in ${l.length} purchase${l.length > 1 ? 's' : ''} under $20 this month</p>${draw('Small purchases each month', barsIn(C.months(st).filter((m) => m <= ym).slice(-8).map((m) => { const x = all.filter((t) => t.date.startsWith(m)), v = sum(x.map((t) => t.amt)); return { v, label: monthLabel(m, { month: 'short' }), bub: bub(`<div class="bub-head">${monthLabel(m)}</div><div class="bub-big">${money(v, true)}</div><p class="muted small">in ${x.length} small purchase${x.length === 1 ? '' : 's'}</p>`) }; }), true))}<ul class="list-rank">${Object.entries(by).sort((a, b) => sum(b[1]) - sum(a[1])).slice(0, 14).map(([d, a]) => `<li><span>${esc(d)}${a.length > 1 ? ` <span class="muted small">×${a.length}</span>` : ''}</span><span class="num">${money(sum(a))}</span></li>`).join('')}</ul>` : none('No purchases under $20 this month.'); }],
  rewards: ['Cash back and points', 'networth', rewardBody],
  trip: ['Latest trip', 'trips', () => { const t = [...(st.trips || [])].filter((x) => x.from <= today()).sort((a, b) => b.from.localeCompare(a.from))[0]; if (!t) return none('Add a trip on the Trips page to see what it cost.'); const x = C.tripSum(st, fl.paid, repeats(), t), l = x.by.filter(([id]) => !spec(id)?.quiet);
    return `<div class="bigline num">${money(x.total, true)}</div><p class="muted small">${esc(t.name)}, ${tripDates(t)}${x.mine.length ? `. ${money(x.perDay, true)} a day` : ''}</p>${l.map(([id, v]) => `<div class="w-row"><div class="bub-row"><span>${esc(spec(id)?.name)}</span><span class="num">${money(v, true)}</span></div>${meter(v / l[0][1], colorOf(id))}</div>`).join('')}${x.more.length ? `<p class="muted small w-foot">${x.more.length} more from those days not added yet</p>` : ''}`; }],
  owed: ['Who owes me', 'transactions', () => { const l = C.owedToYou(st, fl.paid); return l.length ? `<div class="bigline num">${money(l.reduce((a, x) => a + x.left, 0), true)}</div><p class="muted small">still to come back to you</p><ul class="list-rank">${l.map(owedRow).join('')}</ul>` : none('Nobody owes you. Open a purchase in Transactions and tick “Someone owes me for this”.'); }],
  lowest: ['Lowest day ahead', 'forecast', lowestBody],
  why: ['What changed', 'overview', () => { const x = whyFor(true, today().slice(0, 7)); return !x ? none('This needs three full months to compare with.') : `<div class="bigline num">${money(Math.abs(x.d), true)}</div><p class="muted small">${x.d > 0 ? 'more' : 'less'} than usual this month. Usual is the average of ${x.usual}.</p>${whyRows(x)}`; }],
  waiting: ['Waiting on', 'transactions', () => { const late = repeats().filter((r) => r.as !== 'ask' && !r.stopped && r.next < today()), cr = st.txns.filter((t) => fl.credit[t.id]), un = st.txns.filter((t) => t.type === 'back' && !t.spec && !t.credit && !t.links), back = st.txns.filter((t) => t.type === 'back' && t.date <= today()).slice(0, 10);
    const l = [...C.owedToYou(st, fl.paid).map(owedRow), ...late.map((r) => `<li><span>${esc(r.desc)} <span class="muted small">expected ${dayLabel(r.next)}</span></span><span class="num">${money(r.amt)}</span></li>`), ...cr.map((t) => `<li><span>${esc(t.desc)} <span class="muted small">credit to use</span></span><span class="num">${money(fl.credit[t.id])}</span></li>`), ...un.map((t) => `<li><span>${esc(t.desc)} <span class="muted small">repayment to match, ${dayLabel(t.date)}</span></span><span class="num">${money(t.amt)}</span></li>`)]; return l.length || back.length ? `${l.length ? `<ul class="list-rank">${l.join('')}</ul>` : '<p class="muted">Nothing is late, and every repayment is matched.</p>'}${back.length ? `<h3 class="w-sub">Paid back lately</h3><ul class="list-rank">${back.map((t) => pair(`${esc(t.desc)} <span class="muted small">${dayLabel(t.date)}</span>`, money(t.amt))).join('')}</ul>` : ''}` : none('Nothing is late, and every repayment is matched.'); }],
  nights: ['What a night out costs', '', () => { const id = 's_going_out_drinks', by = {}; if (!spec(id)) return none('This follows the Going Out category, which you removed.'); for (const t of fl.list) if (t.spec === id && t.date >= C.addDays(today(), -90)) by[t.date] = (by[t.date] || 0) + (t.type === 'back' ? -t.amt : t.amt); const l = Object.entries(by).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]), m = l.filter(([d]) => d.startsWith(today().slice(0, 7))).length; return l.length ? `<div class="bigline num">${money(l.reduce((a, x) => a + x[1], 0) / l.length, true)}</div><p class="muted small">on average, over ${l.length} night${l.length > 1 ? 's' : ''} in 90 days</p>${draw('Each night out in the last 90 days', barsIn([...l].reverse().sort((a, b) => a[0].localeCompare(b[0])).map(([d, v], i, all) => ({ v, label: i && all[i - 1][0].slice(0, 7) === d.slice(0, 7) ? '' : monthLabel(d.slice(0, 7), { month: 'short' }), bub: bub(`<div class="bub-head">${dayLabel(d)}</div><div class="bub-big">${money(v, true)}</div>`) }))))}<ul class="list-rank">${pair(`Priciest <span class="muted small">${dayLabel(l[0][0])}</span>`, money(l[0][1], true))}${pair(`Cheapest <span class="muted small">${dayLabel(l[l.length - 1][0])}</span>`, money(l[l.length - 1][1], true))}${pair('Nights this month', m)}</ul>` : none('No nights out in the last 90 days.'); }],
  forecast: ['Forecast', 'forecast', () => { const f = ahead(); return fcBody() + splitBar([['', f.spent, METRIC.spending], ['', f.bills, METRIC.necessary], ['', f.rest, 'var(--muted)']]); }],
  safe: ['Safe to spend', 'forecast', () => { const f = ahead(), goal = (st.settings.goal || 0) * 100, parts = [['Already spent', f.spent, METRIC.spending], ['Bills still due', f.bills, METRIC.necessary], ['Savings goal', goal, METRIC.invested], ['Left to spend', f.incomeEnd - f.spent - f.bills - goal, METRIC.savings]].filter((x) => x[1] > 0); return safeBody().replace('<p class="muted small w-foot">', `${splitBar(parts)}${splitRows(parts)}<p class="muted small w-foot">`); }],
  quickadd: ['Quick add', 'transactions', () => { const l = st.txns.filter((t) => isBuy(t) && t.date <= today()).slice(0, 10); return `${descList()}${txForm(null)}${l.length ? `<h3 class="w-sub">Your latest</h3><ul class="list-rank">${l.map(buy).join('')}</ul>` : ''}`; }],
};
// This month's spending day by day (solid) against last month's (dashed).
function paceBody() {
  const now = today(), m = now.slice(0, 7), p = shiftMonth(m, -1), run = (ym, to) => { let a = 0; return Array.from({ length: to }, (_, i) => { const d = `${ym}-${String(i + 1).padStart(2, '0')}`; a += C.summarize(st, fl.list.filter((t) => t.date === d)).spending; return a; }); };
  const day = +now.slice(8), len = (ym) => new Date(+ym.slice(0, 4), +ym.slice(5, 7), 0).getDate(), a = run(m, day), b = run(p, len(p));
  const d = a[day - 1] - b[Math.min(day, b.length) - 1];
  return `<div class="bigline num">${money(a[day - 1], true)}</div><p class="muted small">spent so far, ${Math.abs(d) < 100 ? 'the same as' : `<b class="${d > 0 ? 'bad' : 'good'}">${money(Math.abs(d), true)} ${d > 0 ? 'more' : 'less'}</b> than`} by this day last month</p>
    ${draw('Spending this month against last month', linesIn([{ pts: b, color: 'var(--muted)', dash: true }, { pts: a, color: METRIC.spending, fill: true, dot: true }], 31))}
    <p class="muted small w-foot">Dashed: ${monthLabel(p, { month: 'long' })}, which ended at ${money(b[b.length - 1], true)}</p>`;
}
function recapBody() {
  const from = C.addDays(C.monday(today()), -7);
  if (!st.txns.length) return none('Your recap appears here once you add transactions.', '<p><a href="#import">Import a file</a></p>');
  if (st.recapOff === from) return none('You’ve read last week’s recap. The next one is ready on Monday.', '<p><button class="link" data-act="recapoff" data-d="">Show it again</button></p>');
  const r = C.recap(st, fl.list, repeats(), from), newest = st.txns[0]?.date || '', d = r.spent - r.usual, up = r.cats.find((c) => c.v - c.usual >= 1000), down = [...r.cats].reverse().find((c) => c.usual - c.v >= 1000), free = r.days.filter((x) => x.quiet).length;
  const next = C.upcoming(repeats(), C.addDays(r.to, 7)).filter((x) => x.r.as !== 'pay'), b = (v) => `<b class="num">${money(v, true)}</b>`, best = r.top[0], share = best && r.spent > 0 ? pct(best.amt, r.spent) : 0;
  const facts = [
    best && `Biggest purchase: <b>${esc(best.desc)}</b>, ${b(best.amt)} on ${new Date(best.date + 'T12:00').toLocaleString('en-US', { weekday: 'long' })}${share >= 30 && share <= 100 ? `. That one was ${share}% of the week` : ''}.`,
    r.top.length > 1 && `Then ${r.top.slice(1).map((t) => `<b>${esc(t.desc)}</b>, ${b(t.amt)}`).join(' and ')}.`,
    up && `<b>${esc(spec(up.id).name)}</b> was ${b(up.v - up.usual)} above a usual week${down ? `. <b>${esc(spec(down.id).name)}</b> was ${b(down.usual - down.v)} below` : ''}.`,
    r.bills.length && `Bills paid: ${r.bills.map((t) => `${esc(t.desc)} ${b(t.amt)}`).join(', ')}.`,
    (r.income || r.back) && `Came in: ${[r.income && `${b(r.income)} of income`, r.back && `${b(r.back)} of repayments`].filter(Boolean).join(' and ')}.`,
    free && `${free} day${free > 1 ? 's' : ''} with nothing bought.`,
    next.length && `This week: ${next.map((x) => `${esc(x.r.desc)}, about ${b(x.r.amt)}, ${dayLabel(x.date)}`).join('; ')}.`,
  ].filter(Boolean);
  return `<div class="recap"><p class="muted small">${dayLabel(r.from)} to ${dayLabel(r.to)}${newest < r.to ? `. Your newest transaction is ${dayLabel(newest)}, so <a href="#import">import</a> to complete it` : ''}</p><div class="bigline num">${money(r.spent, true)} <span class="muted small">${Math.abs(d) < 500 || !r.usual ? 'spent' : `spent, ${money(Math.abs(d), true)} ${d > 0 ? 'more' : 'less'} than a usual week`}</span></div>
    ${draw('Spending each day', barsIn(r.days.map((x) => ({ v: Math.max(0, x.v), label: 'SMTWTFS'[new Date(x.date + 'T12:00').getDay()], bub: bub(`<div class="bub-head">${dayLabel(x.date)}</div><div class="bub-big">${money(x.v, true)}</div>`) }))))}
    <ul class="list-rank">${facts.map((x) => `<li><span>${x}</span></li>`).join('')}</ul></div><p class="w-foot"><button class="link" data-act="recapoff" data-d="${r.from}">Got it</button></p>`;
}
// In January the year worth looking back on is the one that just ended.
const thisYear = () => String(today().slice(0, 4) - (today().slice(5, 7) === '01'));
const versus = (v, was, than) => (Math.abs(v - was) < 500 ? `about the same as ${than}` : `${money(Math.abs(v - was), true)} ${v > was ? 'more' : 'less'} than ${than}`);
// The month before last month, or last year up to the same day.
const before = (r) => (r.p.length === 4 ? `${r.partial ? 'this time in ' : ''}${r.p - 1}` : monthLabel(shiftMonth(r.p, -1), { month: 'long' }));
function periodBody(p) {
  const r = C.review(st, fl.list, repeats(), p, today()), year = p.length === 4, name = year ? p : monthLabel(p); if (!r) return none(`No transactions in ${name}.`);
  const b = (v) => `<b class="num">${money(v, true)}</b>`, diff = r.was ? [...r.cats].sort((x, y) => y.v - y.was - (x.v - x.was)) : [], up = diff[0], down = diff[diff.length - 1], mo = (x) => monthLabel(x.from.slice(0, 7), { month: 'long' });
  const facts = [
    `Came in: ${b(r.s.income)}. ${r.s.savings >= 0 ? `You kept ${b(r.s.savings)}${r.s.income > 0 ? `, ${pct(r.s.savings, r.s.income)}% of it` : ''}` : `You spent ${b(-r.s.savings)} more than that`}.`,
    r.top[0] && `Biggest purchase: <b>${esc(r.top[0].desc)}</b>, ${b(r.top[0].amt)} on ${dayLabel(r.top[0].date)}.`,
    up && up.v - up.was >= 1000 && `<b>${esc(spec(up.id).name)}</b> grew the most, ${b(up.v - up.was)} more than ${before(r)}.`,
    down && down.was - down.v >= 1000 && `<b>${esc(spec(down.id).name)}</b> shrank the most, by ${b(down.was - down.v)}.`,
    r.best && r.best.savings > 0 && `Best month: ${mo(r.best)}, when you kept ${b(r.best.savings)}.`,
    r.s.invested > 0 && `Moved to investments: ${b(r.s.invested)}.`,
    r.often[0]?.[1] > 2 && `Most visited: <b>${esc(r.often[0][0])}</b>, ${r.often[0][1]} times.`,
  ].filter(Boolean);
  return `<div class="recap"><p class="muted small">${name}${r.partial ? ' so far' : ''}</p><div class="bigline num">${money(r.s.spending, true)} <span class="muted small">spent${r.was ? `, ${versus(r.s.spending, r.was.spending, before(r))}` : ''}</span></div>
    ${draw(year ? 'Spending each month' : 'Spending each week', barsIn(r.bars.map((x) => ({ v: Math.max(0, x.spending), label: year ? mo(x)[0] : +x.from.slice(8), bub: bub(`<div class="bub-head">${year ? mo(x) : `${dayLabel(x.from)} to ${dayLabel(x.till)}`}</div><div class="bub-big">${money(x.spending, true)}</div><p class="muted small">spent</p>`) }))))}
    <ul class="list-rank">${facts.map((x) => `<li><span>${x}</span></li>`).join('')}</ul></div>${year ? `<p class="w-foot"><button class="link" data-act="yearopen" data-y="${p}">Open the full ${p} review</button></p>` : ''}`;
}
// A year as a document you can read or save. Always built from your transactions, so every year stays available and up to date.
function yearDoc(y) {
  const r = C.review(st, fl.list, repeats(), y, today()), s = r.s, b = before(r), worth = C.worthAt(st.accounts || [], r.to), shown = r.cats.filter((x) => x.v > 0).slice(0, 10), rest = s.spending - shown.reduce((a, x) => a + x.v, 0), top = shown[0]?.v || 1;
  const num = (label, v, was) => `<div><span>${label}</span><b class="num">${signed(v)}</b>${r.was ? `<small>${versus(v, was, b)}</small>` : ''}</div>`, li = (l, v) => `<li><span>${l}</span><span class="num">${v}</span></li>`, month = (x) => monthLabel(x.from.slice(0, 7), { month: 'long' });
  const rows = r.bars.filter((x) => x.from <= r.to).map((x) => ({ ...x, label: month(x), tick: month(x).slice(0, 3) }));
  return `<header><h1>${y} in review</h1><p>${esc(ledgerName())}, ${dayLabel(r.from)} to ${dayLabel(r.to)}</p></header>
    <section class="yd-nums">${num('Came in', s.income, r.was?.income)}${num('Spent', s.spending, r.was?.spending)}${num('Kept', s.savings, r.was?.savings)}${num('Invested', s.invested, r.was?.invested)}</section>
    <section><h2>Month by month</h2>${chart(rows, [{ k: 'income', label: 'Income', color: METRIC.income }, { k: 'spending', label: 'Spending', color: METRIC.spending }], { k: 'savings', label: 'Savings', color: METRIC.savings })}</section>
    <section><h2>Where it went</h2>${shown.map((x) => `<div class="yd-cat"><span>${esc(spec(x.id).name)}</span>${meter(x.v / top, colorOf(x.id))}<b class="num">${money(x.v, true)}</b><small>${r.was ? (x.was > 0 ? `${x.v >= x.was ? '+' : '−'}${money(Math.abs(x.v - x.was), true)}` : 'new') : ''}</small></div>`).join('')}${rest > 0 ? `<div class="yd-cat"><span>Everything else</span><span></span><b class="num">${money(rest, true)}</b><small></small></div>` : ''}${r.was ? `<p class="muted small">The last column compares with ${b}.</p>` : ''}</section>
    <div class="yd-two"><section><h2>Biggest purchases</h2><ul class="list-rank">${r.top.map((t) => li(`${esc(t.desc)} <small>${dayLabel(t.date)}</small>`, money(t.amt, true))).join('')}</ul></section>
      <section><h2>Places you kept going back to</h2><ul class="list-rank">${r.often.map(([d, n]) => li(esc(d), `${n} times`)).join('')}</ul></section></div>
    <section><h2>Worth remembering</h2><ul class="list-rank">${[r.best && li(`Best month: ${month(r.best)}`, `kept ${money(r.best.savings, true)}`), r.worst && li(`Toughest month: ${month(r.worst)}`, r.worst.savings < 0 ? `${money(-r.worst.savings, true)} over` : `kept ${money(r.worst.savings, true)}`), s.income > 0 && li('Share of income you kept', `${pct(s.savings, s.income)}%`), li('Purchases, bills left out', r.n.toLocaleString()), worth !== null && li(r.partial ? 'Net worth now' : 'Net worth at the end of the year', money(worth, true))].filter(Boolean).join('')}</ul></section>`;
}
function openYear(y, save) {
  const d = document.createElement('dialog'), print = () => { const t = document.title; document.title = `${ledgerName()} ${y}`; window.print(); document.title = t; }; // Chrome names the PDF after the page title
  d.className = 'yeardoc'; d.setAttribute('aria-label', `${y} in review`); d.innerHTML = `<div class="yd-bar"><button data-do="close">Close</button><button class="primary" data-do="print">Save as PDF</button></div>${yearDoc(y)}`;
  d.onclick = (e) => { const k = e.target.dataset.do; if (k === 'print') print(); else if (k === 'close' || e.target === d) d.close(); }; d.onclose = () => d.remove();
  document.body.append(d); d.showModal(); if (save) print();
}
function yearsCard() {
  const ys = [...new Set(C.months(st).map((m) => m.slice(0, 4)))].filter((y) => y <= today().slice(0, 4)).reverse(), list = ui.allYears ? ys : ys.slice(0, 3);
  return `<div class="card"><div class="card-head"><h2>Your years in review</h2></div><ul class="list-rank years">${list.map((y) => `<li><b>${y}${y === today().slice(0, 4) ? ' <span class="muted small">so far</span>' : ''}</b><span class="muted num">${(() => { const v = C.summarize(st, fl.list.filter(C.inYear(y))).savings; return v < 0 ? `${money(-v, true)} over` : `kept ${money(v, true)}`; })()}</span><button data-act="yearopen" data-y="${y}">Open</button><button data-act="yearpdf" data-y="${y}">Save as PDF</button></li>`).join('')}</ul>${ys.length > 3 ? `<button class="link" data-act="yearsall">${ui.allYears ? 'Show fewer' : `Show ${ys.length - 3} more`}</button>` : ''}</div>`;
}
// The newest paycheck and everything since.
function paycheckBody() {
  const p = st.txns.find((t) => t.type === 'n' && /salary|wage|pay/i.test(spec(t.spec)?.name || '') && isIncome(t.spec) && t.date <= today()); if (!p) return none('No paycheck found yet.');
  const s = C.summarize(st, fl.list.filter((t) => t.date >= p.date && t.date <= today())), left = p.amt - s.spending - s.invested, cats = st.settings.payBy === 'cats', shown = Object.entries(s.bySpec).filter(([id, v]) => v > 0 && !isIncome(id) && !spec(id).quiet).sort((a, b) => b[1] - a[1]), rest = s.spending - shown.reduce((a, x) => a + x[1], 0);
  const parts = [...(cats ? [...shown.map(([id, v]) => [spec(id).name, v, colorOf(id)]), ['Everything else', rest, 'var(--muted)']] : [['Necessary', s.necessary, METRIC.necessary], ['Non Essential', s.nonessential, METRIC.nonessential]]), ['Invested', s.invested, METRIC.invested], ['Still here', left, METRIC.savings]].filter((x) => x[1] > 0);
  return `<div class="w-top"><div class="bigline num">${money(p.amt, true)}</div><div class="seg small">${[['groups', 'Groups'], ['cats', 'Categories']].map(([k, l]) => `<button data-act="payby" data-k="${k}" class="${(k === 'cats') === cats ? 'on' : ''}" aria-pressed="${(k === 'cats') === cats}">${l}</button>`).join('')}</div></div><p class="muted small">from ${esc(p.desc)} on ${dayLabel(p.date)}</p>${splitBar(parts)}${splitRows(parts)}${left < 0 ? `<p class="muted small">${money(-left, true)} more than the paycheck has gone out since.</p>` : ''}`;
}
// Three saved Homes of four boxes each; a box is a widget or two halves.
const HOMES = [{ name: 'Everyday', boxes: ['recap', 'pace', 'limits', 'bills'] }, { name: 'Big picture', boxes: ['savings', 'networth', 'goal', 'topcats'] }, { name: 'Curious', boxes: [['nospend', 'small'], 'paycheck', ['nights', 'payday'], 'onthisday'] }];
const homeState = () => st.home || { on: 0, saves: HOMES };
const getBox = (b, at) => { const [i, j] = at.split('.').map(Number); return Array.isArray(b[i]) ? b[i][j] : b[i]; };
const setBox = (b, at, w) => { const [i, j] = at.split('.').map(Number); if (Array.isArray(b[i])) b[i][j] = w; else b[i] = w; };
const places = (b) => b.flatMap((x, i) => (Array.isArray(x) ? [`${i}.0`, `${i}.1`] : [String(i)]));
// Home fits the window: a box hides the end of its list when it runs out of room, and "more" lets that box scroll.
function fitHome() {
  const fit = $('.fit'), flow = $('.flow-box');
  if (flow) flow.innerHTML = '';
  if (fit) { fit.classList.remove('tight'); if (document.documentElement.scrollHeight > innerHeight + 1) fit.classList.add('tight'); }
  if (flow) flow.innerHTML = draws.flow(flow.clientWidth, flow.clientHeight);
  app.querySelectorAll('.home:not(.editing) .w').forEach((w) => {
    const b = w.querySelector('.w-body'), at = w.dataset.box, rows = [...b.querySelectorAll('li, .w-row, .w-sub')], wide = ui.wide === at, pic = b.querySelector('.w-chart'), bar = b.querySelector('.split-bar'), over = () => b.scrollHeight > b.clientHeight + 1, hide = (x) => { x.style.display = 'none'; return x.matches('.w-sub, .w-row:has(li)') ? 0 : 1; }; w.querySelector('.w-more')?.remove(); [pic, bar, ...rows].forEach((x) => { if (x) x.style.display = ''; });
    b.classList.toggle('all', wide); let n = 0; if (!wide) { while (over() && rows.length > (b.querySelector('.spare') ? 0 : 1)) n += hide(rows.pop()); while (n && rows.at(-1)?.matches('.w-sub, .w-row:has(li)')) hide(rows.pop()); if (pic && over()) hide(pic); if (bar && over()) hide(bar); if (over()) b.classList.add('all'); } // a very small box scrolls
    if (n || wide) w.querySelector('.card-head h2').insertAdjacentHTML('afterend', `<button class="link small w-more" data-act="wmore" data-at="${at}" aria-label="${wide ? 'Show less' : `Show ${n} more`}">${wide ? 'Less' : at.includes('.') ? `+${n}` : `${n} more`}</button>`);
  });
  app.querySelectorAll('.w-chart').forEach((el) => { const w = el.clientWidth, h = el.clientHeight; if (w && h) el.innerHTML = `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true">${draws[el.dataset.draw](w, h)}</svg>`; });
  app.querySelectorAll('.w-dots').forEach((el) => { // as many whole rows of days as the box has room for, newest last
    const l = [...el.children], said = el.parentElement.querySelector('[data-days]'); said.textContent = '888'; l.forEach((x) => { x.hidden = true; }); const cols = Math.max(1, Math.floor((el.clientWidth + 8) / 24)), rows = Math.max(1, Math.floor((el.clientHeight + 8) / 24)); let k = Math.min(l.length, cols * rows); if (k > cols) k -= k % cols;
    l.slice(-k).forEach((x) => { x.hidden = false; }); said.textContent = k;
  });
}
function editHome(f) { const h = structuredClone(homeState()); f(h.saves[h.on].boxes, h.saves[h.on]); st.home = h; commit(); }
// The next seven days, with what is expected on each.
const weekAhead = () => C.upcoming(repeats(), C.addDays(today(), 6)).filter((x) => x.date >= today());
const dueName = (x) => (spec(x.r.last?.spec)?.quiet ? 'A payment' : x.r.desc);
const weekday = (d, w = 'long') => new Date(d + 'T12:00').toLocaleString('en-US', { weekday: w });
function headline() {
  if (!st.txns.length) return '';
  const due = weekAhead(), out = due.filter((x) => x.r.as !== 'pay'), pay = due.find((x) => x.r.as === 'pay'), need = C.attention(st).length, when = (d) => (d === today() ? 'today' : d === C.addDays(today(), 1) ? 'tomorrow' : weekday(d));
  return out.length > 1 ? `${out.length} payments are due in the next 7 days.` : out.length ? `${dueName(out[0])} is due ${when(out[0].date)}.` : pay ? `Payday is ${when(pay.date)}.` : need ? `${need} ${need > 1 ? 'things need' : 'thing needs'} a look.` : 'Nothing is due this week.';
}
function sinceLast() {
  const n = C.whatsNew(st, fl.list, repeats(), targets(), ui.since), day = C.isoDay(new Date(ui.since)), gap = C.daysBetween(day, today()), loud = (id) => !spec(id)?.quiet, items = [];
  if (n.fresh.length) items.push(['transactions', `${n.fresh.length} new transaction${n.fresh.length > 1 ? 's' : ''}`, n.spent ? `${money(n.spent, true)} spent` : '']);
  for (const t of n.paid) items.push(['bills', `${t.desc} paid you`, `+${money(t.amt, true)}`]);
  for (const b of n.late) items.push(['bills', `${loud(b.last.spec) ? b.desc : 'A payment'} hasn’t shown up`, `expected ${dayLabel(b.next)}`]);
  for (const t of n.over.filter((x) => loud(x.spec))) items.push(['goals', `${spec(t.spec).name} went over its limit`, '']);
  if (Math.abs(n.worth) >= 100) items.push(['networth', `Net worth went ${n.worth > 0 ? 'up' : 'down'}`, money(Math.abs(n.worth), true)]);
  if (!items.length) return '';
  const when = gap < 1 ? 'earlier today' : gap === 1 ? 'yesterday' : gap < 7 ? weekday(day) : dayLabel(day);
  return ` <button class="since" popovertarget="since">${items.length} new since ${when}</button><div popover id="since" aria-label="New since ${when}"><h2>New since you were last here</h2><ul class="list-rank">${items.map(([p, a, b]) => `<li><a href="#${p}">${esc(a)}</a><span class="num muted">${b}</span></li>`).join('')}</ul><button data-act="sincegone">Got it</button></div>`;
}
function weekStrip() {
  if (homeState().week === false || !st.txns.length) return '';
  const due = weekAhead();
  return `<div class="week" role="list" aria-label="The next seven days">${Array.from({ length: 7 }, (_, i) => {
    const d = C.addDays(today(), i), l = due.filter((x) => x.date === d);
    return `<div class="wk ${i ? '' : 'hero'}" role="listitem"><div class="wk-d"><b>${i ? weekday(d, 'short') : 'Today'}</b> ${+d.slice(8)}</div>${l.slice(0, 1).map((x) => `<div class="wk-i ${x.r.as === 'pay' ? 'pay' : ''}"><span>${esc(dueName(x))}</span><b class="num">${x.r.as === 'pay' ? '+' : ''}${money(x.r.amt, true)}</b></div>`).join('') || '<div class="wk-0">Nothing due</div>'}${l.length > 1 ? `<div class="wk-more" data-bub="${bub(l.map((x) => `<div class="bub-row"><span>${esc(dueName(x))}</span><b class="num">${money(x.r.amt)}</b></div>`).join(''))}">+${l.length - 1} more</div>` : ''}</div>`; }).join('')}</div>`;
}
function home() {
  const h = homeState(), save = h.saves[h.on], edit = ui.homeEdit, hour = new Date().getHours(), newest = st.txns[0]?.date;
  const card = (id, at, half) => {
    const w = WIDGETS[id]; if (!w) return '';
    return `<div class="card w spot" data-flip="w-${id}" data-box="${at}">${edit ? `<div class="w-edit"><button class="grip" data-swap aria-label="Drag ${esc(w[0])} to swap it" title="Drag onto another box to swap">${GRIP}</button><select data-ch="hwidget" data-at="${at}" aria-label="What this box shows">${Object.entries(WIDGETS).map(([k, x]) => `<option value="${k}"${k === id ? ' selected' : ''}>${x[0]}</option>`).join('')}</select>${at.endsWith('.1') ? '' : `<button data-act="hsplit" data-i="${parseInt(at)}">${half ? 'Make one' : 'Split'}</button>`}</div>`
      : `<div class="card-head"><h2>${w[0]}</h2>${w[1] ? `<a href="#${w[1]}" aria-label="Open ${esc(w[0])}">Open</a>` : ''}</div>`}<div class="w-body" ${edit ? 'inert' : ''}>${w[2]()}</div></div>`;
  };
  return `<div class="page-title">${edit ? `<h1>Make it yours</h1><p class="lede">Drag a box onto another to swap them, pick what each one shows, or split it in two. <label>Name <input data-ch="hname" value="${esc(save.name)}" maxlength="16" style="width:140px"></label> <label class="cmpbox"><input type="checkbox" data-ch="hweek" ${h.week === false ? '' : 'checked'}> Show the week ahead</label></p>`
    : `<h1>Good ${hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening'}${st.settings.name ? `, ${esc(st.settings.name)}` : ''}${headline() ? `. <span class="say">${esc(headline())}</span>` : ''}</h1><div class="lede">${new Date().toLocaleString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}${newest ? `. Up to date through ${dayLabel(newest)}` : ''}.${sinceLast()}</div>`}</div>
    ${edit ? '' : weekStrip()}<div class="home ${edit ? 'editing' : ''}">${save.boxes.map((b, i) => (Array.isArray(b) ? `<div class="slot two">${b.map((id, j) => card(id, `${i}.${j}`, true)).join('')}</div>` : `<div class="slot">${card(b, String(i), false)}</div>`)).join('')}</div>`;
}

// ---------- transactions ----------
const owedBy = () => Object.fromEntries(C.owedToYou(st, fl.paid).map((x) => [x.t.id, x]));
function filtered() {
  const q = ui.q.trim().toLowerCase(), owing = owedBy();
  return st.txns.filter((t) => (!ui.fMonth || t.date.startsWith(ui.fMonth)) && (!ui.fSpec || t.spec === ui.fSpec || (ui.fSpec === 'inv' && t.type === 'inv') || (ui.fSpec === 'credit' && fl.credit[t.id]) || (ui.fSpec === 'owed' && owing[t.id]) || (t.links || []).some((l) => st.txns.find((x) => x.id === l.id)?.spec === ui.fSpec)) &&
    (!ui.fGroup || spec(t.spec)?.group === ui.fGroup) && (!q || t.desc.toLowerCase().includes(q) || spec(t.spec)?.name.toLowerCase().includes(q)));
}
function txForm(t) {
  const type = t?.type || 'n', sp = t ? (t.spec ?? (type === 'back' ? 'none' : '')) : '';
  const due = t?.owe ? Math.min(t.amt, t.owe.amt) - (fl.paid[t.id] || 0) : 0; // what is still missing, not what was owed at first
  return `<div class="form" id="txform" data-id="${t?.id || ''}">
    <input type="date" name="date" aria-label="Date" value="${t?.date || today()}" required>
    <input name="desc" aria-label="Description" list="descs" placeholder="Description" value="${esc(t?.desc || '')}" data-ch="formdesc" autocomplete="off">
    <select name="type" aria-label="Type" data-ch="formtype">${typeOptions(type)}</select>
    <select name="spec" aria-label="Category">${specOptions(type, sp, st.ask[t?.desc] || [], t?.links ? 'Matched' : t?.credit ? 'Credit for later' : 'Unmatched')}</select>
    <input name="amt" aria-label="Amount" inputmode="decimal" placeholder="Amount" value="${t ? (t.amt / 100).toFixed(2) : ''}">
    <div style="display:flex;gap:8px"><button class="primary" data-act="txsave">Save</button><button data-act="txcancel">Cancel</button>${t ? '<button class="danger" data-act="txdel">Delete</button>' : ''}</div>
    <div class="hint owe" ${type === 'n' ? '' : 'hidden'}><label><input type="checkbox" name="owed" ${due > 0 ? 'checked' : ''}> Someone owes me for this</label><span class="owe-more"><input name="who" value="${esc(t?.owe?.who || '')}" placeholder="Who?" maxlength="30" aria-label="Who owes you" autocomplete="off"> <span class="quick">$<input name="owe" inputmode="decimal" value="${due > 0 ? (due / 100).toFixed(2) : ''}" placeholder="All of it" aria-label="How much they owe"></span> <span class="muted">Clears by itself when you match their repayment.</span></span>${st.trips?.length ? `<label class="on-trip">Trip <select name="trip"><option value="">None</option>${st.trips.map((x) => `<option value="${esc(x.id)}"${x.id === t?.trip ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>` : ''}</div>
    <div class="hint" id="formhint">${t?.type === 'inv' && t.amt < 0 ? '<span class="muted">The minus means money moved back from investments.</span>' : ''}${t?.type === 'back' ? `<button class="link" data-act="match" data-id="${t.id}">${t.links || t.credit || t.spec ? 'Change what this was for' : 'Match it to a purchase'}</button>${fl.credit[t.id] ? ` <span class="muted">${money(fl.credit[t.id])} is waiting as a credit.</span>` : ''}` : ''}${t && fl.paid[t.id] ? `<span class="muted">You paid ${money(t.amt)}. ${money(fl.paid[t.id])} came back, so your share is ${money(t.amt - fl.paid[t.id])}.</span>` : ''}</div></div>`;
}
function txRows() {
  const groups = C.groupNights(filtered()), owing = owedBy(), owes = (t) => (owing[t.id] ? ` <span class="badge owes">${esc(owing[t.id].who)} owes ${money(owing[t.id].left)}</span>` : '') + (tripOf(t) ? ` <span class="badge owes">${esc(tripOf(t).name)}</span>` : '');
  let h = '', month = '';
  for (const g of groups.slice(0, ui.limit)) {
    const t = g.items[0], m = t.date.slice(0, 7);
    if (m !== month) { month = m; h += `<tr class="month"><td colspan="4">${monthLabel(m)}</td></tr>`; }
    const many = g.items.length > 1, open = ui.open.has(t.id), grow = ui.justOpened === t.id ? ' grow-in' : '';
    h += `<tr class="click${g.items.some((x) => x.id === ui.restored) ? ' returning' : ''}" data-act="${many ? 'toggle' : 'edit'}" data-id="${t.id}"><td class="muted" style="width:90px">${dayLabel(g.items[g.items.length - 1].date)}${many && g.items[0].date !== g.items[g.items.length - 1].date ? '–' + new Date(t.date + 'T12:00').getDate() : ''}</td>
      <td>${esc(g.desc)}${many ? `<span class="count">×${g.items.length} ${open ? '▾' : '▸'}</span>` : ''}${g.items.map(owes).join('')}</td><td>${chip(t)}</td><td class="amt">${amountCell({ ...t, amt: g.amt }, g.items.reduce((a, x) => a + (fl.paid[x.id] || 0), 0))}</td></tr>`;
    if (ui.editing === t.id && !many) h += `<tr class="${grow}"><td colspan="4">${txForm(t)}</td></tr>`;
    if (g.items.some((x) => x.id === ui.match?.id) && !attShown().has(ui.match.id)) h += `<tr class="${grow}"><td colspan="4">${matchPanel()}</td></tr>`;
    if (many && open) for (const it of g.items) {
      h += `<tr class="click${grow}" data-act="edit" data-id="${it.id}"><td class="muted small" style="padding-left:20px">${dayLabel(it.date)}</td><td class="small">${esc(it.desc)}${owes(it)}</td><td></td><td class="amt small">${amountCell(it)}</td></tr>`;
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
    <div class="toolbar"><input type="search" placeholder="Search descriptions" aria-label="Search descriptions" value="${esc(ui.q)}" data-in="q">
      <select data-ch="fGroup" aria-label="Group">${opts(st.groups.map((g) => [g.id, g.name]), ui.fGroup, 'All groups')}</select>
      <select data-ch="fSpec" aria-label="Category">${opts([...st.specs.map((s) => [s.id, s.name]), ['inv', 'Invested'], ...(Object.keys(fl.credit).length || ui.fSpec === 'credit' ? [['credit', 'Credits for later']] : []), ...(C.owedToYou(st, fl.paid).length || ui.fSpec === 'owed' ? [['owed', 'Owed to me']] : [])], ui.fSpec, 'All categories')}</select>
      <select data-ch="fMonth" aria-label="Dates">${opts((ui.fMonth.length === 10 ? [[ui.fMonth, `${dayLabel(ui.fMonth)}, ${ui.fMonth.slice(0, 4)}`]] : []).concat(periods.flatMap((y) => [[y, y], ...C.months(st).filter((m) => m.startsWith(y)).reverse().map((m) => [m, '  ' + monthLabel(m)])])), ui.fMonth, 'All dates')}</select>
      ${ui.q || ui.fGroup || ui.fSpec || ui.fMonth ? '<button class="link" data-act="clearf">Clear filters</button>' : ''}<button class="to-end" data-act="export" ${st.txns.length ? '' : 'disabled'}>Export to spreadsheet</button></div>
    ${ui.adding ? `<div class="card" style="margin-bottom:16px"><h2>New transaction</h2>${txForm(null)}</div>` : ''}
    <div class="card" style="padding:8px 16px"><table><tbody id="txlist">${txRows()}</tbody></table></div>`;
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
  const said = (n) => f.querySelector(`[name=${n}]`).value.trim(), owes = type === 'n' && f.querySelector('[name=owed]').checked, open = amt - (fl.paid[id] || 0), owe = said('owe') ? cents(said('owe')) : open;
  if (owes && !(owe > 0 && owe <= open)) { f.querySelector('[name=owe]').classList.add('invalid'); return bad(`Enter what they owe, up to ${money(Math.max(0, open))}.`); }
  const mean = C.didYouMean(desc, C.knownDescs(st));
  if (mean && ui.hint !== desc) {
    ui.hint = desc;
    hint.innerHTML = `Did you mean <b>${esc(mean)}</b>? <button class="link" data-act="usemean" data-v="${esc(mean)}">Use ${esc(mean)}</button> · or press Save again to keep “${esc(desc)}”.`;
    return;
  }
  const i = st.txns.findIndex((x) => x.id === id);
  const t = { ...st.txns[i], id: id || C.newId('t'), date, desc, type, spec: type === 'inv' || sp === 'none' ? null : sp, amt: type === 'inv' ? amt : Math.abs(amt) };
  if (type !== 'back') { delete t.links; delete t.credit; delete t.on; } else if (t.spec) delete t.credit;
  if (owes) t.owe = { who: said('who') || 'Someone', amt: owe + (fl.paid[id] || 0) }; else delete t.owe;
  const trip = type === 'n' && f.querySelector('[name=trip]')?.value; if (trip) t.trip = trip; else delete t.trip;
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
  Object.assign(why, {
    way: () => 'Saved as a repayment, but your bank says this money went out',
    stopped: (x) => `Usually every ${x.bill.every}. Expected ${dayLabel(x.bill.next)}, nothing since. Stopped?`,
    price: (x) => `Went up from ${money(x.bill.was)} to ${money(x.bill.last.amt)}`,
    returned: () => 'Charged again after a long pause. Did you mean to restart it?',
  });
  const bill = (t, w) => `<button data-act="gobill" data-d="${esc(t.desc)}">See it</button><button class="link" data-act="attok" data-id="${t.id}" data-w="${w}">This is fine</button>`;
  const btns = {
    stopped: bill, price: bill, returned: bill,
    back: (t) => `<button data-act="match" data-id="${t.id}">${ui.match?.id === t.id ? 'Close' : 'Match it'}</button>`,
    vague: (t) => `<button data-act="attedit" data-id="${t.id}">${ui.attEdit === t.id ? 'Close' : 'Name it'}</button><button class="link" data-act="attok" data-id="${t.id}" data-w="vague">This is fine</button>`,
    way: (t) => `<button data-act="wayfix" data-id="${t.id}">Make it a purchase</button><button class="link" data-act="attok" data-id="${t.id}" data-w="way">This is fine</button>`,
    dup: (t) => `<button data-act="attdel" data-id="${t.id}">Delete this one</button><button class="link" data-act="attok" data-id="${t.id}" data-w="dup">Both are real</button>`,
  };
  const left = all.length - ui.attLimit;
  return `<section class="card att"><button class="att-head" data-act="att" aria-expanded="${ui.attOpen}"><span class="att-n num">${all.length}</span><span class="att-title">Needs Attention</span><span class="muted small">${ui.attOpen ? 'Hide' : 'Show'}</span><span class="chev" aria-hidden="true"></span></button>
    ${ui.attOpen ? `<div class="att-list">${all.slice(0, ui.attLimit).map((x) => `<div class="att-row" data-flip="att-${x.t.id}"><span class="muted">${dayLabel(x.t.date)}<br><span class="small">${x.t.date.slice(0, 4)}</span></span>
        <span class="att-what"><b>${esc(x.t.desc)}</b>${!['back', 'vague'].includes(x.why) ? '' : iDot(whereToLook(x.t))}<br><span class="muted small">${why[x.why](x)}</span></span><span class="num">${amountCell(x.t)}</span><span class="att-do">${btns[x.why](x.t, x.why)}</span></div>
      ${ui.match?.id === x.t.id ? matchPanel() : ''}${ui.attEdit === x.t.id ? `<div class="att-form">${txForm(x.t)}</div>` : ''}`).join('')}</div>
      ${left > 0 ? `<button class="link att-more" data-act="attmore">Show older (${left}) <span class="chev" aria-hidden="true"></span></button>` : ''}` : ''}</section>`;
}
// Matching: pick the purchase(s) a repayment was for, or a category and month, or keep it as credit.
// Rows still in review count too, so a repayment can be matched to a purchase from the same import.
const asTxn = (d) => ({ id: d.id, date: d.date, desc: d.desc.trim(), type: d.type, spec: d.type === 'inv' || d.spec === 'none' ? null : d.spec, amt: d.amt, raw: d.row.raw, acct: d.row.acct, ...(d.type === 'back' && Object.fromEntries(['links', 'credit', 'on'].filter((k) => d[k]).map((k) => [k, d[k]]))) });
const pool = () => (ui.drafts ? [...st.txns, ...ui.drafts.filter((d) => d.include).map(asTxn)] : st.txns);
const one = (id) => pool().find((t) => t.id === id);
const matchPaid = () => C.flow({ ...st, txns: pool().map((t) => (t.id === ui.match.id ? { ...t, links: undefined } : t)) }).paid;
const placed = () => [...ui.match.picks.values()].reduce((a, b) => a + b, 0);
function matchList() {
  const all = pool(), b = one(ui.match.id), paid = matchPaid(), q = ui.match.q.trim().toLowerCase(), full = placed() >= b.amt;
  const shares = ['', 'the full amount', 'half', 'a third', 'a quarter', 'a fifth'], near = (p) => Math.abs(Date.parse(b.date) - Date.parse(p.date));
  const found = q ? all.filter((p) => p.type === 'n' && p.spec && C.groupOf(st, p.spec)?.kind !== 'income' && (`${p.desc} ${spec(p.spec)?.name} ${(p.amt / 100).toFixed(2)}`).toLowerCase().includes(q))
    .sort((x, y) => near(x) - near(y)).slice(0, 12).map((p) => ({ p, share: 0 })) : [...C.owedToYou({ ...st, txns: all }, paid).map((x) => ({ p: x.t, share: 0 })), ...C.suggest({ ...st, txns: all }, b, paid)].filter((x, i, l) => l.findIndex((y) => y.p.id === x.p.id) === i);
  const picked = [...ui.match.picks.keys()].map(one).filter((p) => p && !found.some((x) => x.p.id === p.id)).map((p) => ({ p, share: 0 }));
  return [...picked, ...found].map(({ p, share }) => {
    const on = ui.match.picks.has(p.id), open = p.amt - (paid[p.id] || 0);
    return `<label class="m-row ${on ? 'on' : ''}"><input type="checkbox" data-ch="mpick" data-p="${p.id}" ${on ? 'checked' : ''} ${!on && (full || open <= 0) ? 'disabled' : ''}>
      <span><b>${esc(p.desc)}</b> <span class="muted small">${esc(spec(p.spec)?.name)} · ${dayLabel(p.date)}, ${p.date.slice(0, 4)}</span>${p.owe && open > 0 ? ` <span class="m-share">${esc(p.owe.who)} owes you</span>` : share ? ` <span class="m-share">${shares[share]}</span>` : ''}</span>
      <span class="num">${money(p.amt)}${open < p.amt ? `<div class="share">${money(open)} left to repay</div>` : ''}</span></label>`;
  }).join('') || `<p class="muted small">${q ? 'No purchases match that.' : 'No likely purchases near that date. Try the search above.'}</p>`;
}
function matchPanel() {
  const b = one(ui.match.id), used = placed(), left = b.amt - used, settled = b.links || b.credit || b.spec;
  return `<div class="match" id="match"><p><b>${money(b.amt)} came in on ${dayLabel(b.date)}, ${b.date.slice(0, 4)}.</b> What was it for? <span class="muted">Tick one or more purchases.</span></p>${venmoNote(b)}
    <div class="m-grid"><div><input type="search" data-in="mq" value="${esc(ui.match.q)}" placeholder="Search every purchase by name, category or amount" aria-label="Search purchases"><div id="mlist">${matchList()}</div></div>
    <div class="m-side">${ui.match.picks.size ? `${[...ui.match.picks].map(([id, amt]) => `<label class="m-amt"><span>${esc(one(id)?.desc)}</span><input data-ch="mamt" data-p="${id}" inputmode="decimal" value="${(amt / 100).toFixed(2)}"></label>`).join('')}
        <p class="small ${left ? '' : 'muted'}">${left ? `The other ${money(left)} will wait as a credit for later.` : 'All of it is placed. Lower an amount to add another purchase.'}</p>
        <button class="primary" data-act="msave">Save match</button>` : `<h3>Can’t find it?</h3><p class="muted small">Choose what it was for and the month it belongs to.</p>
        <select id="mspec" aria-label="Category">${specOptions('n', b.spec || '')}</select>
        <select id="mmonth" aria-label="Month">${[...new Set([b.on || b.date.slice(0, 7), ...C.months(st)])].sort().reverse().map((m) => `<option value="${m}"${m === (b.on || b.date.slice(0, 7)) ? ' selected' : ''}>${monthLabel(m)}</option>`).join('')}</select>
        <button data-act="mcat">Use this category</button>
        <button class="link" data-act="mcredit">Save it as a credit for a later purchase</button>`}
      ${settled ? '<button class="link danger" data-act="mclear">Make it unmatched again</button>' : ''}<button class="link" data-act="mclose">Cancel</button></div></div></div>`;
}
// What the Venmo statement says about a saved cashout.
function venmoNote(b) {
  const v = !ui.drafts && C.venmoFor(st.venmo || [], { ...b, dir: 'in' }); if (!v) return '';
  return `<p class="small">Venmo says this was ${v.parts.map((l) => `${esc(l.who)}, “${esc(l.note)}” (${money(l.amt)})`).join('; ')}.${v.parts.length > 1 && v.rest >= 0 ? ` <button class="link" data-act="msplit" data-id="${b.id}">Split it into ${v.parts.length + (v.rest ? 1 : 0)} payments</button>` : ''}</p>`;
}
function settle(fields, label) {
  const d = ui.drafts?.find((x) => x.id === ui.match.id);
  if (d) { setMatch(d, fields); ui.match = null; return render(); }
  const b = st.txns.find((t) => t.id === ui.match.id); if (!b) return;
  delete b.links; delete b.credit; delete b.on; b.spec = null; Object.assign(b, fields);
  ui.match = null; ui.editing = null; commit(label);
}

// ---------- import ----------
function setMatch(d, fields) {
  delete d.links; delete d.credit; delete d.on; Object.assign(d, { type: 'back', spec: 'none' }, fields);
  if (!d.desc.trim() && d.links) d.desc = one(d.links[0].id)?.desc || '';
}
const FILL = 'Add what this was for';
const needs = (d) => d.include && (!d.desc.trim() || (d.shot && !(d.amt > 0 && d.date)) || (d.type !== 'inv' && !d.spec));
function importPage() {
  if (ui.update) return updateReview();
  if (ui.maps.length) return mapPage(ui.maps[0]);
  if (!ui.drafts) return `<p class="lede">Drop in a file from your bank or broker, or a screenshot of your purchases or balance. Ledger works out what it is.</p>${ui.flash ? `<p class="good hint">${esc(mask(ui.flash))}</p>` : ''}
    <label class="drop" style="display:block">Drop files or screenshots here, or <span class="aslink">choose files</span>. You can also paste a screenshot with ⌘V.
      <input type="file" accept=".csv,.json,image/*" multiple hidden data-ch="files"></label>
    ${shotCards()}${ui.guide ? guideCard(ui.guide) : ''}${placesRow()}${helpCard()}`;
  const [left, inc, say, btn] = importHead(); ui.paid = C.flow({ ...st, txns: pool() }).paid;
  return `${descList()}<div class="head"><h1 class="h-mid">${inc ? `Review ${inc} new transaction${inc > 1 ? 's' : ''}` : 'Nothing new here'}</h1><span class="grow"></span>
      <span class="muted small" id="leftcount">${say}</span>
      <button data-act="impcancel">Cancel</button><button class="primary" data-act="impsave" id="impsave" ${left ? 'disabled' : ''}>${btn}</button></div>
    ${ui.flash ? `<p class="good hint">${esc(mask(ui.flash))}</p>` : ''}<label class="drop more">Add more files or screenshots, or <span class="aslink">choose files</span>. They join the list below, and nothing is saved until you press Save.
      <input type="file" accept=".csv,.json,image/*" multiple hidden data-ch="files"></label>
    <p class="muted small">${ui.skipped ? `${ui.skipped} ${ui.skipped > 1 ? 'rows' : 'row'} skipped: already imported, or card payments between your own accounts. ` : ''}Rows you untick are left out now and in future imports.</p>${shotCards()}
    <div class="card" style="padding:8px 16px"><table class="review"><thead><tr><th></th><th>Date</th><th>Bank says</th><th style="width:28%">Description</th><th>Type</th><th>Category</th><th class="amt">Amount</th></tr></thead>
    <tbody>${ui.drafts.map((d, i) => draftRow(d, i)).join('')}</tbody></table></div>`;
}
function importHead() {
  const left = ui.drafts.filter(needs).length, inc = ui.drafts.filter((d) => d.include).length;
  return [left, inc, left ? `${left} ${left > 1 ? 'need' : 'needs'} your input` : inc ? 'All set' : 'You already have everything in the list', inc ? `Save ${inc}` : 'Done'];
}
// Places files come from. Steps use [Button] for a drawn button.
const PLACES = {
  cap: { name: 'Capital One', logo: 'cap', steps: ['Sign in at capitalone.com and open one account: checking or a credit card.', 'Above the list of transactions, choose [View More] and then [Download Transactions].', 'Pick [CSV] and a date range that starts before your last import. Overlap is fine, repeats are skipped.', 'Choose [Export], then drop the file here. Do this once for each account.'], gives: 'New transactions, and your real balance on every day in the file. For a card, type what you owe once on Net worth and the files keep it current.' },
  sch: { name: 'Charles Schwab', logo: 'sch', steps: ['Sign in at schwab.com and open [Accounts], then [Positions]. Pick one account.', 'Choose [Export] near the top right and save the CSV. This is what the account is worth today.', 'Now and then, also open [History], pick the longest date range, and choose [Export]. This is the money you moved in.', 'Drop the files here without renaming them. Do this once for each account.'], gives: 'What your investments are worth, and how much you have put in.' },
  one: { name: 'OnePay', logo: 'one', steps: ['OnePay has no download I know of. Open your card at web.onepay.com and take a screenshot that shows the balance and the purchases.', 'Drop the screenshot here and check what Ledger read. Or type the balance below, with anything still pending added.'], gives: 'What you owe on the OnePay card, and its purchases.', type: ['onepay', 'OnePay card', 'card'] },
  venmo: { name: 'Venmo', mark: '⇄', steps: ['Sign in at venmo.com on a computer and open [Statements].', 'Pick a month and choose [Download CSV]. Venmo gives you one month at a time.', 'Drop it here together with your checking file, in any order.'], gives: 'Who paid you and their note, filled in on the matching bank rows. A cashout of several payments is split into one row for each.' },
  other: { name: 'Another place', mark: '+', steps: ['Find the page that lists your transactions and look for [Download] or [Export].', 'Choose [CSV]. Not PDF, Excel or QuickBooks.', 'Drop it here. The first time, you will be asked which column is which. After that Ledger remembers.'], gives: 'Transactions from any bank or card.' },
};
const place = (k) => PLACES[k] || { ...PLACES.other, name: k, mark: k.slice(0, 1).toUpperCase() };
const ago = (d) => { const n = C.daysBetween(d, today()); return n <= 0 ? 'today' : n === 1 ? 'yesterday' : n < 45 ? `${n} days ago` : monthLabel(d.slice(0, 7)); };
const mark = (p) => (p.logo ? `<img class="mark" src="logos/${p.logo}.png" alt="">` : `<span class="mark" aria-hidden="true">${esc(p.mark)}</span>`);
const typeBalance = ([id, name, kind], label = 'Balance today') => `<span class="quick">$<input inputmode="decimal" placeholder="0.00" aria-label="${esc(`${label}, ${name}`)}"><button data-act="balsave" data-id="${id}" data-name="${esc(name)}" data-kind="${kind}">Save</button></span>`;
function guideCard(k) {
  const p = place(k);
  return `<div class="card guide mt"><div class="card-head"><h2>${mark(p)}${esc(p.name)}</h2><button class="link" data-act="guide" data-k="">Close</button></div>
    <ol>${p.steps.map((x) => `<li>${esc(x).replace(/\[(.+?)\]/g, '<span class="drawn">$1</span>')}</li>`).join('')}</ol>
    ${p.type ? `<p>${typeBalance(p.type, p.type[2] === 'card' ? 'What you owe today' : undefined)}</p>` : ''}<p class="muted small">You get: ${p.gives} The buttons above are drawings, so the wording on the real site may differ a little.</p></div>`;
}
const HELP = [
  ['How do I get my transactions?', 'Sign in to your bank or card on a computer, open the account, and look for Download or Export near the list of transactions. Choose CSV, then drop the file at the top of this page. Do it once for each account.'],
  ['What if Ledger doesn’t know my bank?', 'Any bank works. The first time, Ledger shows you the file and asks which column is the date, the description and the amount. After that it remembers.'],
  ['Will I get the same transaction twice?', 'No. Anything you already imported is skipped, so it is safe to pick dates that overlap. Card payments between your own accounts are skipped too.'],
  ['How do I add balances and investments?', 'Type them on <a href="#networth">Net worth</a>. Some files, such as checking and brokerage ones, fill them in for you.'],
  ['What if there is no download?', 'Take a screenshot of the list and drop it here. Ledger reads the names, dates and amounts for you to check. You can also add purchases by hand on <a href="#transactions">Transactions</a>, and type the balance on <a href="#networth">Net worth</a>.'],
  ['How often should I do this?', 'Every week or two is plenty. The weekly recap on Home is ready on Mondays.'],
  ['Who can see my files?', 'Only you. They are read inside this browser and never uploaded. Turn on a backup folder in <a href="#settings">Settings</a> so you don’t lose them.'],
];
const helpCard = () => `<div class="card help mt"><h2>Help with importing</h2>${HELP.map(([q, a]) => `<details><summary>${q}</summary><p class="muted">${a}</p></details>`).join('')}</div>`;
function placesRow() {
  const at = st.places || {}, used = Object.keys(at).sort((a, b) => at[b].localeCompare(at[a])), rest = Object.keys(PLACES).filter((k) => !used.includes(k));
  const b = (k, sub) => `<button class="place ${ui.guide === k ? 'on' : ''}" data-act="guide" data-k="${esc(k)}">${mark(place(k))}<span><b>${esc(place(k).name)}</b><br><span class="muted small">${sub}</span></span></button>`;
  return `<div class="places">${used.length ? `<h3>Places you’ve used</h3><div>${used.map((k) => b(k, `Last import ${ago(at[k])}`)).join('')}</div>` : ''}<h3>${used.length ? 'More places' : 'Where is your money?'}</h3><div>${rest.map((k) => b(k, 'See how')).join('')}</div></div>`;
}
// First file from a new place: name it and say which column is which.
function mapPage(m) {
  const f = m.guess, two = f.amt < 0, sel = (k, none) => `<select data-ch="mapcol" data-k="${k}" aria-label="${k}"><option value="-1">${none}</option>${m.head.map((h, i) => `<option value="${i}"${f[k] === i ? ' selected' : ''}>${esc(h || `Column ${i + 1}`)}</option>`).join('')}</select>`;
  const rows = f.date >= 0 && f.desc >= 0 && (f.amt >= 0 || (f.out >= 0 && f.in >= 0)) ? C.readRows(m.body, { ...f, name: f.name || 'x' }) : [];
  return `<div class="head"><h1 class="h-mid">A new kind of file</h1><span class="grow"></span><button data-act="mapcancel">Skip this file</button><button class="primary" data-act="mapsave" ${rows.length && f.name.trim() ? '' : 'disabled'}>Continue</button></div>
    <p class="muted">Tell Ledger about <b>${esc(m.fileName)}</b> once, and it will know this place from now on.</p>
    <div class="grid g2"><div class="card mapform"><label>Where is it from? <input data-in="mapname" value="${esc(f.name)}" placeholder="e.g. Chase"></label>
      <label>Date ${sel('date', 'Choose…')}</label><label>What it was ${sel('desc', 'Choose…')}</label><label>Amount ${sel('amt', 'In two columns')}</label>
      ${two ? `<label>Money out ${sel('out', 'Choose…')}</label><label>Money in ${sel('in', 'Choose…')}</label>` : `<label class="cmpbox"><input type="checkbox" data-ch="mapflip" ${f.flip ? 'checked' : ''}> Purchases are shown as positive amounts</label>`}</div>
    <div class="card"><h2>${rows.length ? 'Does this look right?' : 'Preview'}</h2>${rows.length ? `<ul class="list-rank">${rows.slice(0, 6).map((r) => `<li><span>${dayLabel(r.date)}, ${r.date.slice(0, 4)} · ${esc(r.raw)}</span><span class="num ${r.dir === 'in' ? 'good' : ''}">${r.dir === 'in' ? '+' : '−'}${money(r.amt)}</span></li>`).join('')}</ul><p class="muted small">Money in should be green with a plus.</p>` : '<p class="muted small">Pick the date, description and amount columns to see your transactions here.</p>'}</div></div>`;
}
// A Ledger update file: transactions and matches prepared outside the app, shown before anything changes.
function updateReview() {
  const u = ui.update, has = new Set(st.txns.map((t) => t.id)), name = (id) => { const t = st.txns.find((x) => x.id === id) || u.add?.find((x) => x.id === id); return t ? `${esc(t.desc)}, ${dayLabel(t.date)}` : 'missing'; };
  const add = (u.add || []).filter((t) => !has.has(t.id)), match = (u.match || []).filter((m) => { const b = st.txns.find((t) => t.id === m.back); return C.canMatch(b, m); });
  return `<div class="head"><h1 class="h-mid">Review this update</h1><span class="grow"></span><button data-act="updcancel">Cancel</button><button class="primary" data-act="updgo">Apply update</button></div>
    <p class="muted">${esc(u.note || '')} You can undo it afterwards.</p><div class="grid g2">
    ${add.length || !u.accounts ? `<div class="card"><h2>${add.length} new transactions</h2><ul class="list-rank">${add.map((t) => `<li><span>${dayLabel(t.date)}, ${t.date.slice(0, 4)} · ${esc(t.desc)} <span class="muted small">${t.type === 'inv' ? 'Invested' : esc(spec(t.spec)?.name)}</span></span><span class="num">${money(t.amt)}</span></li>`).join('') || '<li class="muted">None, or already added.</li>'}</ul></div>` : ''}
    ${match.length || !u.accounts ? `<div class="card"><h2>${match.length} repayments matched</h2><ul class="list-rank">${match.map((m) => `<li><span>${name(m.back)} <span class="muted">→ ${m.links.map((l) => name(l.id)).join(' and ')}</span></span><span class="num">${money(st.txns.find((t) => t.id === m.back).amt)}</span></li>`).join('') || '<li class="muted">None, or already matched.</li>'}</ul></div>` : ''}
    ${u.accounts ? `<div class="card"><h2>Account values</h2><ul class="list-rank">${u.accounts.map((a) => { const p = C.valueAt(a.points || {}, '9'); return `<li><span>${esc(a.name)} <span class="muted small">${p ? `as of ${dayLabel(p.date)}, ${Object.keys(a.points).length} real balance${Object.keys(a.points).length > 1 ? 's' : ''}` : ''}</span></span><span class="num">${p ? money(p.v) : ''}</span></li>`; }).join('')}</ul></div>` : ''}</div>`;
}
function draftRow(d, i) {
  const mean = d.desc && C.didYouMean(d.desc, C.knownDescs(st)), note = d.note === FILL && d.desc.trim() ? '' : d.note, to = d.links && one(d.links[0].id);
  const hit = d.include && d.row.dir === 'in' && d.type !== 'inv' && !d.links && !d.credit && (d.type === 'n' || !d.spec || d.spec === 'none') && !/PAYROLL|INTEREST/i.test(d.row.raw) && C.likely({ ...st, txns: pool() }, { ...asTxn(d), who: d.from }, ui.paid);
  const why = hit && (hit.rank < 0 ? `${esc(hit.p.owe.who)} owes you for` : hit.rank === 0 ? 'Same amount as' : hit.rank === 1 ? 'Could be for' : `${['', '', 'Half', 'A third', 'A quarter', 'A fifth'][hit.share]} of`);
  return `<tr class="${d.include ? '' : 'off'}" data-i="${i}"><td><input type="checkbox" data-ch="dinc" ${d.include ? 'checked' : ''} aria-label="Include"></td>
    <td class="muted" style="white-space:nowrap">${d.shot ? `<input type="date" data-ch="ddate" value="${d.date}" max="${today()}" aria-label="Date">` : dayLabel(d.date)}</td><td><div class="raw" title="${esc(d.row.raw)}">${esc(d.row.raw)}</div>${d.from ? `<div class="from small">${esc(d.from)}</div>` : ''}</td>
    <td><input class="desc ${d.include && !d.desc.trim() ? 'invalid' : ''}" list="descs" value="${esc(d.desc)}" data-in="ddesc" data-ch="ddesc" aria-label="Description" placeholder="${esc(d.note || 'Description')}" autocomplete="off">
      ${note ? `<span class="badge">${esc(note)}</span>` : ''}${hit ? `<div class="hit-row small">${why} <b>${esc(hit.p.desc)}</b>, ${dayLabel(hit.p.date)} (${money(hit.p.amt)}). <button class="link" data-act="dmatch" data-p="${hit.p.id}" data-v="${Math.min(d.amt, hit.open)}">Match them</button></div>` : ''}${mean ? ` <span class="small">Did you mean <button class="link" data-act="dmean" data-v="${esc(mean)}">${esc(mean)}</button>?</span>` : ''}</td>
    <td><select data-ch="dtype" aria-label="Type">${typeOptions(d.type)}</select></td>
    <td>${to ? `<button class="chip matched" data-act="dfind" title="Change the match"><span class="dot" style="background:${colorOf(to.spec)}"></span>for ${esc(to.desc)}${d.links.length > 1 ? ` +${d.links.length - 1}` : ''}</button>` : `<select data-ch="dspec" aria-label="Category" class="${d.include && d.type !== 'inv' && !d.spec ? 'invalid' : ''}">${specOptions(d.type, d.spec, st.ask[d.desc] || [], d.credit ? 'Credit for later' : 'Unmatched')}</select>${d.type === 'back' && d.include ? `<div class="small"><button class="link" data-act="dfind">${ui.match?.id === d.id ? 'Close' : 'Match to a purchase'}</button></div>` : ''}`}</td>
    <td class="amt">${d.shot ? `<input class="num" inputmode="decimal" data-ch="damt" value="${(d.amt / 100).toFixed(2)}" aria-label="Amount" style="width:88px;text-align:right">` : d.type === 'inv' ? (d.amt < 0 ? '← ' : '→ ') + money(Math.abs(d.amt)) : money(d.amt)}</td></tr>${ui.match?.id === d.id ? `<tr class="match-row"><td colspan="7">${matchPanel()}</td></tr>` : ''}`;
}
// A balance read from a screenshot, to check before it is saved, and the picture itself.
function shotCards() {
  const l = st.accounts || [];
  return `${ui.reading ? `<p class="card shot-wait" role="status"><span class="spin" aria-hidden="true"></span>Reading ${esc(ui.reading)}. It stays on this computer.</p>` : ''}${ui.bals.map((b, i) => b.reward ? `<div class="card shot-bal" data-i="${i}"><h2>Found ${b.kind === 'pts' ? 'points' : 'cash back'}</h2><p class="muted">“${esc(b.label)}” says ${rewardSays(b, b.v)}. Check it, then choose where it belongs.</p><div class="toolbar"><input inputmode="decimal" value="${b.kind === 'pts' ? b.v : (b.v / 100).toFixed(2)}" aria-label="Amount" style="width:120px"><select aria-label="Where it belongs"><option value="">Where does it go?</option>${(st.rewards || []).filter((w) => w.kind === b.kind).map((w) => `<option value="${esc(w.id)}"${w.id === b.acct ? ' selected' : ''}>${esc(w.name)}</option>`).join('')}<option value="new">Add as new</option></select><button class="primary" data-act="shotrew">Save</button><button data-act="shotskip">Skip</button></div></div>` : `<div class="card shot-bal" data-i="${i}"><h2>Found a balance</h2><p class="muted">“${esc(b.label)}” was ${money(b.v)} on ${dayLabel(b.date)}${b.pending ? `, plus ${money(b.pending)} still pending` : ''}. Check it, then choose where it belongs.</p>
    ${l.length ? `<div class="toolbar"><label>$ <input inputmode="decimal" value="${((b.v + b.pending) / 100).toFixed(2)}" aria-label="Balance" style="width:120px"></label><select aria-label="Account"><option value="">Which account?</option>${l.map((a) => `<option value="${esc(a.id)}"${a.id === b.acct ? ' selected' : ''}>${esc(a.name)}</option>`).join('')}</select><button class="primary" data-act="shotbal">Save balance</button><button data-act="shotskip">Skip</button></div>` : '<p>Add the account on <a href="#networth">Net worth</a> first.</p>'}</div>`).join('')}
    ${ui.shots.map((x) => `<details class="card shot-pic"><summary>See ${esc(x.name)}</summary><img src="${x.url}" alt="The screenshot you added"></details>`).join('')}`;
}
async function readFiles(files) {
  files = [...files]; // a render while a picture is being read would empty the file input
  const seen = new Set([...st.seen, ...(ui.drafts || []).map((d) => d.key), ...ui.skipKeys]);
  const drafts = ui.drafts || [], errors = [], news = []; let skipped = 0, bank = false, shot = false, venmo = false;
  const used = new Set(), take = (rows) => C.importKeys(rows).forEach((key, i) => {
    if (seen.has(key)) { skipped++; return; }
    seen.add(key);
    const row = rows[i], c = C.classify(row, st), pic = row.acct === 'shot';
    if (c.skip) { skipped++; ui.skipKeys.push(key); return; }
    const has = C.twin({ ...st, txns: [...st.txns, ...drafts.filter((d) => d.include && d.row.acct !== row.acct).map(asTxn)] }, { ...c, dir: row.dir }, pic, used); if (has) used.add(has.id);
    drafts.push({ ...c, id: C.newId('t'), desc: c.desc || (pic ? row.raw : ''), spec: c.type === 'back' && !c.spec && !st.ask[c.desc] ? 'none' : c.spec ?? '', key, row, shot: pic, include: !has, note: has ? `You have this one: ${has.desc}, ${dayLabel(has.date)}` : c.note || (pic && !row.amt ? 'The amount was hard to read. Type it in' : pic && !row.dated ? 'Check the date' : '') });
  });
  for (const f of files) {
    if (/\.json$/i.test(f.name)) {
      let u = null; try { u = JSON.parse(await f.text()); } catch { /* reported below */ }
      if (u?.ledgerUpdate === 1) { ui.update = u; ui.flash = ''; return render(); }
      errors.push(`${f.name}: not a Ledger update file. To bring back a backup, use Settings.`); continue;
    }
    if (f.type.startsWith('image/')) {
      const when = new Date(f.lastModified); let text, x; ui.reading = f.name; ui.flash = ''; render();
      try { text = await (await import('./shot.js')).readImage(f); x = C.readShot(text, when); } catch { errors.push(`${f.name}: this picture could not be read. Try a PNG or JPG screenshot.`); } ui.reading = '';
      if (!x) continue;
      if (!x.rows.length && !x.balance && !x.reward) { errors.push(`${f.name}: no purchase or balance found. A close-up of just the list works best.`); continue; }
      const named = (a) => a.name.split(' ')[0].length > 3 && text.toLowerCase().includes(a.name.split(' ')[0].toLowerCase());
      if (x.balance) ui.bals.push({ ...x.balance, date: C.isoDay(when), acct: (st.accounts || []).find((a) => a.kind === x.kind && named(a))?.id });
      if (x.reward) ui.bals.push({ ...x.reward, reward: true, date: C.isoDay(when), acct: (st.rewards || []).find((w) => w.kind === x.reward.kind && named(w))?.id });
      ui.shots.push({ name: f.name, url: URL.createObjectURL(f) }); shot = true; take(x.rows); continue;
    }
    let file; const text = await f.text(); try { file = C.readCsv(text, f.name, st.formats || {}); } catch (e) { errors.push(`${f.name}: ${e.message}`); continue; }
    if (file.kind === 'venmo') { const n = C.mergeVenmo(st, file.lines); (st.places ||= {}).venmo = today(); venmo = true; news.push(n ? `Read ${n} lines from Venmo` : 'That Venmo statement was already read'); continue; }
    if (file.kind === 'unknown') { ui.maps.push({ ...file, text, fileName: f.name }); continue; }
    if (file.kind === 'positions') { const a = C.account(st, file.id, file.name, 'invest'); a.points[file.date] = file.v; a.basis[file.date] = file.basis; news.push(`${a.name} is worth ${money(file.v, true)}`); }
    if (file.kind === 'moves') { const a = C.account(st, file.id, file.name, 'invest'); Object.assign(a, { moves: { ...a.moves, ...file.moves }, until: file.until > (a.until || '') ? file.until : a.until }); news.push(`${a.name}: read ${Object.keys(file.moves).length} transfers`); }
    if (file.kind !== 'txns') { (st.places ||= {}).sch = today(); continue; }
    if (file.balances) { const a = C.account(st, file.balances.id, file.balances.name, 'cash'), n = Object.keys(a.points).length; Object.assign(a.points, file.balances.points); if (Object.keys(a.points).length > n) news.push(`${a.name}: read ${Object.keys(file.balances.points).length} daily balances`); }
    const card = file.card && ((st.accounts || []).find((a) => a.kind === 'card' && file.card.nos.includes(a.no)) || (st.accounts || []).find((a) => a.id === 'card'));
    if (card) { const was = JSON.stringify(card.points); if (C.rollCard(card, file.card) && JSON.stringify(card.points) !== was) news.push(`${card.name}: you owe ${money(C.valueAt(card.points, today()).v)}`); }
    const { rows } = file; bank = true; ui.used.add(file.place);
    take(rows);
  }
  drafts.splice(0, drafts.length, ...lineUp(drafts)); drafts.sort((a, b) => a.date.localeCompare(b.date));
  if (venmo) { const n = drafts.filter((d) => d.venmo).length; news.push(n ? `${n} ${n > 1 ? 'rows' : 'row'} below filled in from Venmo` : bank ? 'None of the new rows needed it' : 'It will fill in your Venmo rows when you add your checking file'); }
  ui.skipped += skipped; ui.flash = '';
  if (errors.length) alert(errors.join('\n'));
  if (news.length) { ui.flash = news.join('. ') + '.'; if (drafts.length) ui.drafts = drafts; commit(venmo ? 'Read your Venmo statement' : news.length > 1 ? `Updated ${news.length} accounts` : news[0]); }
  if (!drafts.length && !bank) { if (shot && skipped) ui.flash = 'Everything in that picture was already imported.'; return render(); }
  if (!drafts.length) { ui.drafts = null; ui.flash = `${news.length ? ui.flash + ' ' : ''}No new transactions: all ${skipped} were already imported or were card payments.`; stampPlaces(); st.seen.push(...ui.skipKeys); ui.skipKeys = []; return commit(); }
  ui.drafts = drafts; render();
}
function dropShots() { if (ui.bals.length) return; ui.shots.forEach((x) => URL.revokeObjectURL(x.url)); ui.shots = []; }
function stampPlaces() { for (const k of ui.used) (st.places ||= {})[k] = today(); ui.used.clear(); }
function refreshImportHead() {
  const [left, , say, btn] = importHead(), b = $('#impsave'); b.disabled = !!left; b.textContent = btn; $('#leftcount').textContent = say;
}
// Fills Venmo bank rows from the statement; a cashout of several payments becomes one row for each.
function lineUp(drafts) {
  const used = new Set(drafts.flatMap((d) => d.venmo || []));
  return drafts.flatMap((d) => {
    const v = !d.venmo && !d.shot && C.venmoFor(st.venmo || [], d.row, used); if (!v) return d;
    const ids = [...v.parts, ...(v.move ? [v.move] : [])].map((l) => l.id), said = (l) => `${l.who}${l.note ? `: “${l.note}”` : ''}`; ids.forEach((id) => used.add(id));
    const fill = (x, l) => {
      const word = /\p{L}{2}/u.test(l.note) && l.note.length <= 60 ? l.note : '', y = { ...x, venmo: ids, from: said(l) };
      return y.desc.trim() || !word ? y : guess({ ...y, desc: word });
    };
    if (v.parts.length === 1 && !v.rest) return fill(d, v.parts[0]);
    if (v.rest < 0 || d.desc.trim()) return { ...d, venmo: ids, from: v.parts.map(said).join('; ') };
    const part = (amt, l) => ({ ...d, id: C.newId('t'), amt, ...(l.amt < 0 ? { type: 'n', spec: '' } : {}) });
    return [...v.parts.map((l) => fill(part(Math.abs(l.amt), l), l)), ...(v.rest ? [{ ...part(v.rest, { amt: 1 }), venmo: ids, from: 'In Venmo from before this statement' }] : [])];
  });
}
// The usual type and category for a description, if you have not picked one.
function guess(d) {
  const u = st.ask[d.desc] ? null : C.usualFor(st, d.desc);
  if (st.ask[d.desc]) d.spec = '';
  else if (u && !d.spec) { const f = C.fitDir(st, d.row.dir, u); d.type = f.type; d.spec = f.spec ?? (f.type === 'back' ? 'none' : ''); }
  return d;
}
function saveImport() {
  let n = 0; const seen = new Set(st.seen), added = [];
  for (const d of ui.drafts) {
    if (seen.has(d.key)) continue; // another tab imported it meanwhile
    st.seen.push(d.key); // one Venmo cashout can be several rows with the same key
    if (!d.include) continue;
    const t = asTxn(d); st.txns.push(t); added.push(t); C.learn(st, d.row, t); n++;
  }
  st.seen = [...new Set(st.seen)];
  const has = new Set(st.txns.map((t) => t.id)); for (const t of added) if (t.links && !(t.links = t.links.filter((l) => has.has(l.id))).length) delete t.links; // its purchase was unticked
  st.seen.push(...ui.skipKeys); ui.skipKeys = []; stampPlaces();
  ui.drafts = null; dropShots(); ui.skipped = 0; ui.match = null; ui.flash = n ? `Saved ${n} transaction${n > 1 ? 's' : ''}.` : 'All done. You already had everything in there.';
  commit(n ? `Imported ${n} transaction${n > 1 ? 's' : ''}` : '');
}

const GRIP = `<svg viewBox="0 0 10 16" width="10" height="16" aria-hidden="true"><g fill="currentColor"><circle cx="2" cy="3" r="1.4"/><circle cx="8" cy="3" r="1.4"/><circle cx="2" cy="8" r="1.4"/><circle cx="8" cy="8" r="1.4"/><circle cx="2" cy="13" r="1.4"/><circle cx="8" cy="13" r="1.4"/></g></svg>`;
const grip = (name) => `<button class="grip" data-grip aria-label="Drag to reorder ${esc(name)}" title="Drag to reorder">${GRIP}</button>`;

// ---------- trips ----------
const tripDates = (t) => `${dayLabel(t.from)} to ${dayLabel(t.to)}, ${t.to.slice(0, 4)}`;
const tripOf = (t) => (st.trips || []).find((x) => x.id === t.trip);
const buyRow = (t, act, label) => `<li><span class="grow"><span class="muted">${dayLabel(t.date)}</span> ${esc(t.desc)} <span class="muted small">${esc(spec(t.spec)?.name)}</span></span><span class="num">${money(t.amt - (fl.paid[t.id] || 0))}</span><button class="link" data-act="${act}" data-id="${t.id}" aria-label="${label} ${esc(t.desc)}">${label}</button></li>`;
const tripShown = () => (st.trips || []).find((t) => t.id === ui.trip) || [...st.trips].sort((a, b) => b.from.localeCompare(a.from))[0];
function tripFound(trip) {
  const q = ui.tripQ.trim().toLowerCase(); if (!q) return '<p class="muted small">Flights, tickets and rooms are often paid weeks before.</p>';
  const l = st.txns.filter((t) => t.type === 'n' && t.spec && !isIncome(t.spec) && t.trip !== trip.id && `${t.desc} ${spec(t.spec)?.name} ${(t.amt / 100).toFixed(2)}`.toLowerCase().includes(q)).sort((a, b) => Math.abs(C.daysBetween(a.date, trip.from)) - Math.abs(C.daysBetween(b.date, trip.from))).slice(0, 8);
  return l.length ? `<ul class="list-rank trip-list">${l.map((t) => buyRow(t, 'tripadd', tripOf(t) ? 'Move here' : 'Add')).join('')}</ul>` : '<p class="muted small">No purchases match that.</p>';
}
function trips() {
  const all = [...(st.trips || [])].sort((a, b) => b.from.localeCompare(a.from)), on = all.find((t) => t.id === ui.trip) || all[0], adding = ui.tripNew || !all.length;
  const form = `<div class="card trip-new"><h2>New trip</h2><div class="toolbar"><input id="tr-name" placeholder="Where to? e.g. Lake weekend" maxlength="40" aria-label="Trip name" style="width:260px"><label>From <input id="tr-from" type="date"></label><label>to <input id="tr-to" type="date"></label><button class="primary" data-act="tripsave">Save trip</button>${all.length ? '<button data-act="tripnew">Cancel</button>' : ''}</div><p class="muted small">After you save, Ledger lists what you bought on those days, and you add what belongs.</p></div>`;
  const head = `<p class="lede">What each trip really cost you, bookings included and paybacks taken off.${all.length && !adding ? ' <button data-act="tripnew">+ New trip</button>' : ''}</p>${adding ? form : ''}`;
  if (!on) return head;
  const sum = (t) => C.tripSum(st, fl.paid, repeats(), t), x = sum(on);
  return `${head}<div class="grid g3 trip-cards">${all.map((t) => { const y = t === on ? x : sum(t); return `<button class="card trip-card ${t === on ? 'hero' : ''}" data-act="trip" data-id="${esc(t.id)}" aria-pressed="${t === on}"><b>${esc(t.name)}</b><span class="muted small">${tripDates(t)}</span><span class="trip-sum num">${money(y.total, true)}</span><span class="muted small">${y.mine.length ? `${money(y.perDay, true)} a day for ${y.days} day${y.days > 1 ? 's' : ''}` : 'Nothing added yet'}</span></button>`; }).join('')}</div>
    <div class="grid g2 mt"><div class="card"><div class="card-head"><h2>Where it went</h2></div>
        ${x.by.map(([id, v]) => `<div class="trip-cat"><div class="bub-row"><span>${esc(spec(id)?.name)}</span><span class="num">${money(v, true)}</span></div>${meter(v / x.by[0][1], colorOf(id))}</div>`).join('')}
        ${x.mine.length ? `<h3 class="w-sub">${x.mine.length} purchase${x.mine.length > 1 ? 's' : ''}</h3><ul class="list-rank trip-list">${x.mine.map((t) => buyRow(t, 'tripdrop', 'Remove')).join('')}</ul>` : '<p class="muted">Add its purchases from the list beside this.</p>'}
        <details class="trip-edit"><summary class="small">Change name or dates</summary><div class="toolbar"><input data-ch="tripname" data-id="${esc(on.id)}" value="${esc(on.name)}" maxlength="40" aria-label="Trip name"><input type="date" data-ch="tripday" data-k="from" data-id="${esc(on.id)}" value="${on.from}" aria-label="First day"><input type="date" data-ch="tripday" data-k="to" data-id="${esc(on.id)}" value="${on.to}" aria-label="Last day"><button class="link danger" data-act="tripdel" data-id="${esc(on.id)}">Remove trip</button></div></details></div>
      <div class="card"><div class="card-head"><h2>Bought on those days</h2>${x.more.length > 1 ? `<button data-act="tripall">Add all ${x.more.length}</button>` : ''}</div>${x.more.length ? `<ul class="list-rank trip-list">${x.more.map((t) => buyRow(t, 'tripadd', 'Add')).join('')}</ul>` : `<p class="muted">${on.from > today() ? 'The trip has not started yet.' : 'Nothing else from those days. Regular bills are left out.'}</p>`}
        <h3 class="w-sub">Booked earlier?</h3><input type="search" data-in="tripq" value="${esc(ui.tripQ)}" placeholder="Search every purchase" aria-label="Search purchases to add"><div id="trip-found">${tripFound(on)}</div></div></div>`;
}

// ---------- rules ----------
function ruleRows() {
  const q = ui.ruleQ.trim().toLowerCase(), n = {}; for (const t of st.txns) n[t.desc] = (n[t.desc] || 0) + 1;
  const l = Object.entries(st.rules).filter(([k, x]) => !q || `${k} ${x.desc} ${spec(x.spec)?.name || ''}`.toLowerCase().includes(q)).sort((a, b) => a[1].desc.localeCompare(b[1].desc)); if (!l.length) return `<p class="muted">${q ? 'No rule matches that.' : 'Nothing yet. Each import you save teaches Ledger a few.'}</p>`;
  return `${l.slice(0, ui.ruleMax).map(([k, x]) => { const past = ui.rulePast?.k === k ? rulePast() : []; return `<div class="rule-row" data-k="${esc(k)}"><span class="raw" title="${esc(k)}">${esc(k)}</span><input data-ch="rname" value="${esc(x.desc)}" aria-label="Name for ${esc(k)}"><select data-ch="rspec" aria-label="Category for ${esc(k)}">${specOptions(x.type, x.spec || (x.type === 'back' ? 'none' : ''))}</select><span class="muted small num">${n[x.desc] || 0} so far</span><button class="link danger" data-act="ruledel" aria-label="Forget ${esc(k)}">Forget</button>
      ${past.length ? `<p class="small rule-past">Saved for next time. ${past.length} past ${past.length > 1 ? 'ones are' : 'one is'} still in ${esc(spec(ui.rulePast.from)?.name)}. <button class="link" data-act="rulepast">Move ${past.length > 1 ? 'them' : 'it'} too</button></p>` : ''}</div>`; }).join('')}${l.length > ui.ruleMax ? `<button class="link" data-act="rulemore">Show more (${l.length - ui.ruleMax} left)</button>` : ''}`;
}
const rulePast = () => { const { k, from } = ui.rulePast, x = st.rules[k]; return x && spec(from) && x.spec !== from ? st.txns.filter((t) => t.desc === x.desc && t.spec === from && t.type === x.type) : []; };
function rules() {
  const own = (st.bankRules || []).map((b, i) => `<div class="rule-row own" data-i="${i}"><input data-ch="ownrule" data-k="match" value="${esc(b.match)}" aria-label="Bank text contains"><input data-ch="ownrule" data-k="desc" value="${esc(b.desc)}" list="descs" aria-label="Name it"><select data-ch="ownrule" data-k="spec" aria-label="Category">${specOptions('n', b.spec || '').replace('Choose…', 'Ask me')}</select><input data-ch="ownrule" data-k="note" value="${esc(b.note || '')}" placeholder="Note to yourself" aria-label="Note"><button class="link danger" data-act="owndel">Remove</button></div>`).join('');
  const askRows = Object.entries(st.ask).map(([d, ids]) => `<li><span><b>${esc(d)}</b> → ${ids.filter(spec).map((id) => esc(spec(id).name)).join(', ')}</span><button class="link danger" data-act="askdel" data-d="${esc(d)}">Remove</button></li>`).join('');
  return `${descList()}<p class="lede">How Ledger names and sorts what you import. Changes count from your next import on.</p>
    <div class="card"><h2>Your own rules</h2><p class="muted small">These win over everything below. Any row whose bank text contains your words gets this name.</p>${own}
      <div class="rule-row own rule-new"><input id="or-match" placeholder="Bank text contains…" aria-label="Bank text contains"><input id="or-desc" list="descs" placeholder="Name it" aria-label="Name it"><select id="or-spec" aria-label="Category">${specOptions('n', '').replace('Choose…', 'Ask me')}</select><input id="or-note" placeholder="Note (optional)" aria-label="Note"><button data-act="ownadd">Add</button></div></div>
    <div class="card mt"><h2>Always ask</h2><p class="muted small">These names never get a category picked for you. You choose each time, with these offered first.</p>
      <ul class="list-rank">${askRows || '<li class="muted">None yet.</li>'}</ul>
      <details><summary class="small">Add one</summary><div class="toolbar"><input id="askd" list="descs" placeholder="Name, e.g. Uber" aria-label="Name"><select id="asks" multiple size="5" aria-label="Categories to offer">${specOptions('n', '').replace('<option value="">Choose…</option>', '')}</select><button data-act="askadd">Add</button></div><p class="muted small">Hold ⌘ to pick several.</p></details></div>
    <div class="card mt"><div class="card-head"><h2>Learned from you</h2><span class="muted small">${Object.keys(st.rules).length} so far</span></div><input type="search" class="rule-q" data-in="ruleq" value="${esc(ui.ruleQ)}" placeholder="Search by bank text, name or category" aria-label="Search rules"><div id="rules">${ruleRows()}</div></div>`;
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
        ${grip(s.name)}
        <input type="color" value="${C.specColor(st, s)}" data-ch="scolor" data-s="${s.id}" aria-label="Color for ${esc(s.name)}">
        <input type="text" value="${esc(s.name)}" data-ch="sname" data-s="${s.id}">
        <span class="muted small">${count[s.id] || 0} txns</span>
        <label class="small"><input type="checkbox" data-ch="sarch" data-s="${s.id}" ${s.archived ? 'checked' : ''}> Archived</label>
        <label class="small"><input type="checkbox" data-ch="squiet" data-s="${s.id}" ${s.quiet ? 'checked' : ''}> Quiet</label>
        <span><button class="link" data-act="smove" data-s="${s.id}" data-n="-1" ${i ? '' : 'disabled'} aria-label="Move up">↑</button> <button class="link" data-act="smove" data-s="${s.id}" data-n="1" ${i < ss.length - 1 ? '' : 'disabled'} aria-label="Move down">↓</button></span>
        <button class="link danger" data-act="sdel" data-s="${s.id}">Delete</button></div>
        ${ui.deleting === s.id ? `<div class="banner">Move its ${count[s.id]} transactions to <select id="moveto">${specOptions('n', '').replace(`<option value="${s.id}">${esc(s.name)}</option>`, '')}</select>
          <button class="danger" data-act="sdelgo" data-s="${s.id}">Delete ${esc(s.name)}</button><button data-act="sdelno">Cancel</button></div>` : ''}`).join('')}
      <div class="cat-row"><span></span><span></span><input type="text" placeholder="New category…" id="new-${g.id}"><span></span><span></span><span></span><span></span><button data-act="sadd" data-g="${g.id}">Add</button></div></div>`;
  };
  return `${descList()}
    <p class="muted small">Renaming updates every past transaction. Archived categories keep their history but leave the pick lists. Quiet ones count in every total but are never called out in recaps and highlights.</p>
    ${st.groups.map(groupHtml).join('')}
    <div class="card"><h2>Add a group</h2><div class="toolbar"><input id="ng-name" placeholder="Name, e.g. Kids"><select id="ng-kind">${Object.entries(kinds).map(([k, l]) => `<option value="${k}">Counts as ${l}</option>`).join('')}</select><button data-act="gadd">Add group</button></div></div>
    <div class="grid g2 mt">
      <div class="card"><h2>Bulk re-tag</h2><div class="toolbar"><input type="search" placeholder="Description contains…" value="${esc(ui.rq)}" data-in="rq">
        <select data-ch="rfrom"><option value="">from any category</option>${st.specs.map((s) => `<option value="${s.id}"${s.id === ui.rfrom ? ' selected' : ''}>${esc(s.name)}</option>`).join('')}</select></div>
        <div id="retag">${retagHtml()}</div></div>
      <div class="card"><h2>Merge descriptions</h2><p class="muted small">Turns every “from” into “to”, in history and in what the import remembers.</p>
        <div class="toolbar"><input id="mfrom" list="descs" placeholder="From, e.g. Crunchy Roll"><input id="mto" list="descs" placeholder="To, e.g. Crunchyroll"><button data-act="merge">Merge</button></div></div>
    </div>`;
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
      <div class="toolbar"><label>Title <input data-ch="title" value="${esc(st.settings.title || '')}" placeholder="${esc(ledgerName())}" maxlength="24"></label></div>
      <div class="toolbar"><label>Monthly savings goal $ <input data-ch="goal" inputmode="decimal" value="${st.settings.goal || ''}" placeholder="optional" style="width:110px"></label></div></div>
    <div class="card"><h2>Backup</h2><p class="small">Folder: <b>${esc(store.folder?.name || 'none')}</b>. Every change is saved there as <code>ledger-backup.json</code>, plus a copy for each of the last 7 days and one per month.</p>
      <p class="muted small">On a new computer: open Ledger, choose the same iCloud folder, and everything comes back.</p>
      <div class="toolbar"><button data-act="backupnow">Back up now</button><button data-act="folder">Change folder</button><button class="danger" data-act="restore">Restore a backup…</button></div>
      ${ui.copies ? `<ul class="list-rank">${ui.copies.map((c) => `<li><span>${new Date(c.at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })} <span class="muted small">${c.n === null ? 'damaged, cannot be used' : `${c.n.toLocaleString()} transactions${c.name === 'ledger-backup.json' ? ', latest' : ''}`}</span></span>${c.n === null ? '' : `<button class="link" data-act="restorego" data-f="${esc(c.name)}">Use this one</button>`}</li>`).join('') || '<li class="muted">No backups in that folder yet.</li>'}</ul>` : ''}</div>
    <div class="card"><h2>Menu</h2><p class="muted small">Drag to reorder within a group. Untick a page to hide it from both menus.</p>
      ${MENU_GROUPS.map((g) => `<h3 class="menu-h">${g}</h3><div>${pages().filter((p) => p.group === g).map((p, i, l) => `<div class="page-row" data-row="page:${p.id}" data-flip="pg-${p.id}">${grip(p.name)}${p.icon}<label><input type="checkbox" data-ch="pshow" data-p="${p.id}" ${p.off ? '' : 'checked'} ${p.id === 'settings' ? 'disabled' : ''}> ${esc(p.name)}</label>
        <span><button class="link" data-act="pmove" data-p="${p.id}" data-n="-1" ${i ? '' : 'disabled'} aria-label="Move ${esc(p.name)} up">↑</button> <button class="link" data-act="pmove" data-p="${p.id}" data-n="1" ${i < l.length - 1 ? '' : 'disabled'} aria-label="Move ${esc(p.name)} down">↓</button></span></div>`).join('')}</div>`).join('')}</div>
    <div class="stack"><div class="card"><h2>Font</h2><div class="fontpick">${Object.entries(FONTS).map(([k, [n, text, head]]) => `<button class="${k === (st.settings.font || 'bricolage') ? 'on' : ''}" data-act="font" data-k="${k}"><b style='font-family:${head}'>${n} $1,204</b><span style='font-family:${text}'>Groceries, dining, rent</span></button>`).join('')}</div></div>
    <div class="card"><h2>Colors</h2><div class="swatches">${Object.entries(SCHEMES).map(([k, s]) => `<button class="swatch ${k === st.settings.scheme ? 'on' : ''}" data-act="scheme" data-k="${k}"><span class="sw-page" style="background:${s.wash}" aria-hidden="true"><i style="background:${s.side}"></i>${[...s.colors, s.more[0]].map((c, i) => `<b style="background:${c};height:${[70, 45, 58, 34][i]}%"></b>`).join('')}</span>${s.name}</button>`).join('')}</div>
      <p class="muted small">Light or dark follows your Mac. Change any single color on the Categories page.</p></div></div>
  </div>`;
}

// ---------- events ----------
const acts = {
  reconnect: async () => { if (await store.reconnect()) await store.backup(st); renderStatus(); },
  step: (el) => { const n = +el.dataset.n; ui.slide = n; if (ui.period === 'month') ui.ym = shiftMonth(ui.ym, n); else ui.y += n; render(); },
  period: (el) => { ui.period = el.dataset.p; ui.cmp = 'prev'; ui.cmpTo = ''; render(); },
  cmp: (el) => { ui.cmp = el.dataset.k; render(); },
  hy: (el) => { ui.hy = +el.dataset.y; render(); },
  hide: () => { ui.hide = !ui.hide; localStorage.setItem('ledger.hide', ui.hide ? 'yes' : 'no'); render(); },
  sincegone: () => { ui.since = Date.now(); saveVisit(); render(); },
  export: () => {
    const l = filtered(), a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\uFEFF' + C.toCsv(st, l, fl.paid)], { type: 'text/csv' })); // the mark at the start keeps accents and emoji right in Excel
    a.download = `ledger-${ui.fMonth || today()}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    toast(`Saved ${l.length.toLocaleString()} transaction${l.length === 1 ? '' : 's'} to your Downloads`); render();
  },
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
  hpick: (el) => { const h = structuredClone(homeState()); h.on = +el.dataset.i; st.home = h; save(); last = structuredClone(st); render(); },
  hedit: () => { ui.homeEdit = !ui.homeEdit; render(); },
  hreset: () => { const h = structuredClone(homeState()); h.saves[h.on] = structuredClone(HOMES[h.on]); st.home = h; commit('Reset this Home'); },
  hsplit: (el) => editHome((b) => { const i = +el.dataset.i; b[i] = Array.isArray(b[i]) ? b[i][0] : [b[i], Object.keys(WIDGETS).find((k) => !b.flat().includes(k))]; }),
  payby: (el) => { st.settings.payBy = el.dataset.k; commit(); },
  yearopen: (el) => openYear(el.dataset.y), yearpdf: (el) => openYear(el.dataset.y, true), yearsall: () => { ui.allYears = !ui.allYears; render(); },
  wmore: (el) => { ui.wide = ui.wide === el.dataset.at ? '' : el.dataset.at; render(); },
  recapoff: (el) => { st.recapOff = el.dataset.d; commit(el.dataset.d ? 'Dismissed the recap' : ''); },
  goguide: (el) => { ui.guide = el.dataset.k; location.hash = 'import'; },
  guide: (el) => { ui.guide = ui.guide === el.dataset.k ? '' : el.dataset.k; render(); $('.guide')?.scrollIntoView({ block: 'center', behavior: M.still() ? 'auto' : 'smooth' }); },
  balsave: (el) => {
    const v = cents(el.previousElementSibling.value), { id, name, kind } = el.dataset; if (!Number.isFinite(v)) return el.previousElementSibling.classList.add('invalid');
    const a = C.account(st, id, name, kind); C.setPoint(a, today(), v); if (id === 'onepay') (st.places ||= {}).one = today(); commit(`Saved ${a.name}: ${money(v)}`);
  },
  mapcancel: () => { ui.maps.shift(); render(); },
  mapsave: async () => { const m = ui.maps.shift(); (st.formats ||= {})[m.sig] = { ...m.guess, name: m.guess.name.trim() }; commit(); await readFiles([new File([m.text], m.fileName)]); },
  nwspan: (el) => { ui.nw = el.dataset.k; ui.nwDraw = true; localStorage.setItem('ledger.nw', ui.nw); render(); },
  acct: (el) => { ui.acct = ui.acct === el.dataset.id ? '' : el.dataset.id; render(); },
  acctadd: () => {
    const name = $('#na-name').value.trim(), v = cents($('#na-v').value); $('#na-name').classList.toggle('invalid', !name); $('#na-v').classList.toggle('invalid', !Number.isFinite(v)); if (!name || !Number.isFinite(v)) return;
    C.account(st, C.newId('a'), name, $('#na-kind').value).points[today()] = v; commit(`Added ${name}`);
  },
  homeadd: () => {
    const get = (id, need) => { const el = $(id), raw = el.value.trim(), v = raw ? cents(raw) : need ? NaN : null, bad = v !== null && !(v >= 0); el.classList.toggle('invalid', bad); return bad ? NaN : v; };
    const [v, owe, price, lent] = [get('#hm-v', true), get('#hm-o'), get('#hm-p'), get('#hm-b')], d = $('#hm-d'), day = d.value, late = !!day && day >= today(); d.classList.toggle('invalid', late || (!day && (price !== null || lent !== null))); if ([v, owe, price, lent].some(Number.isNaN) || late || (!day && (price !== null || lent !== null))) return;
    const add = (name, kind, now, then) => { const a = C.account(st, C.newId('a'), name, kind); a.points[today()] = now; if (day) { a.opened = day; if (then !== null) a.points[day] = then; } };
    add('Home', 'home', v, price); if (owe || lent) add('Mortgage', 'loan', owe || 0, lent); commit('Added your home');
  },
  rewadd: () => {
    const name = $('#rw-name').value.trim(), kind = $('#rw-kind').value, v = rewardIn($('#rw-v').value, kind); $('#rw-name').classList.toggle('invalid', !name); $('#rw-v').classList.toggle('invalid', !(v >= 0)); if (!name || !(v >= 0)) return;
    (st.rewards ||= []).push({ id: C.newId('w'), name, kind, points: { [today()]: v } }); commit(`Added ${name}`);
  },
  rewsave: (el) => { const x = st.rewards.find((w) => w.id === el.dataset.id), i = el.previousElementSibling, v = rewardIn(i.value, x.kind); if (!(v >= 0)) return i.classList.add('invalid'); x.points[today()] = v; commit(`Saved ${x.name}`); },
  rewused: (el) => { const x = st.rewards.find((w) => w.id === el.dataset.id); x.points[today()] = 0; commit(`${x.name} is back to zero`); },
  rewdel: (el) => { const x = st.rewards.find((w) => w.id === el.dataset.id); st.rewards = st.rewards.filter((w) => w !== x); commit(`Removed ${x.name}`); },
  scoreadd: () => {
    const v = +$('#sc-v').value, d = $('#sc-d').value, ok = Number.isInteger(v) && v >= 300 && v <= 850, when = d && d <= today(); $('#sc-v').classList.toggle('invalid', !ok); $('#sc-d').classList.toggle('invalid', !when); if (!ok || !when) return;
    (st.score ||= {})[d] = v; commit(`Saved your score: ${v}`);
  },
  acctdel: (el) => { const a = st.accounts.find((x) => x.id === el.dataset.id); st.accounts = st.accounts.filter((x) => x !== a); commit(`Removed ${a.name}`); },
  pointadd: (el) => {
    const [d, v] = [...el.parentElement.querySelectorAll('input')], n = cents(v.value); v.classList.toggle('invalid', !Number.isFinite(n)); d.classList.toggle('invalid', !d.value || d.value > today()); if (!Number.isFinite(n) || !d.value || d.value > today()) return;
    const a = st.accounts.find((x) => x.id === el.dataset.id); C.setPoint(a, d.value, n); commit(`Saved ${a.name} for ${dayLabel(d.value)}`);
  },
  pointdel: (el) => { const a = st.accounts.find((x) => x.id === el.dataset.id); delete a.points[el.dataset.k]; if (a.typed === el.dataset.k) delete a.typed; commit(`Removed the value for ${dayLabel(el.dataset.k)}`); },
  tnew: (el) => { ui.tf = { id: '', kind: el.dataset.kind, spec: '', per: 'month', rule: 'fixed', amt: 0 }; ui.gf = null; render(); $('.tform select').focus(); },
  tedit: (el) => { const t = targets().find((x) => x.id === el.dataset.id); ui.tf = { ...t, kind: isIncome(t.spec) ? 'earn' : 'limit' }; ui.gf = null; render(); },
  tcancel: () => { ui.tf = null; render(); },
  tsave: () => {
    const { kind, ...t } = ui.tf; if (t.per === 'year') t.rule = 'fixed';
    const bad = !t.spec ? 'spec' : t.rule === 'fixed' && !(t.amt > 0) ? 'amt' : ''; if (bad) return $(`.tform [data-k=${bad}]`).classList.add('invalid');
    const list = targets(), i = list.findIndex((x) => x.id === t.id); if (i >= 0) list[i] = t; else list.push({ ...t, id: C.newId('t') });
    st.targets = list; ui.tf = null; commit(`Saved ${spec(t.spec).name}`);
  },
  tdel: () => { const { id, spec: x } = ui.tf; st.targets = targets().filter((t) => t.id !== id); ui.tf = null; commit(`Removed ${spec(x).name}`); },
  gnew: () => { ui.gf = { id: '', name: '', target: 0, by: '', track: 'manual', saved: 0 }; ui.tf = null; render(); $('.tform input').focus(); },
  gedit: (el) => { ui.gf = { ...st.goals.find((x) => x.id === el.dataset.id) }; ui.tf = null; render(); },
  gcancel: () => { ui.gf = null; render(); },
  gsave: () => {
    const { saved, ...g } = ui.gf, bad = !g.name ? 'name' : !(g.target > 0) ? 'target' : ''; if (bad) return $(`.tform [data-k=${bad}]`).classList.add('invalid');
    const old = (st.goals ||= []).find((x) => x.id === g.id), now = today();
    if (!old && saved > 0) g.adds = [{ date: now, amt: saved }];
    if (!old || old.track !== g.track) g.start = { date: now, v: C.goalValue(st, g, now) || 0 }; // a new thing to follow starts its pace over
    if (old) Object.assign(old, g); else st.goals.push({ ...g, id: C.newId('g') });
    ui.gf = null; commit(`Saved ${g.name}`);
  },
  gdrop: () => { const { id, name } = ui.gf; st.goals = st.goals.filter((x) => x.id !== id); ui.gf = null; commit(`Removed ${name}`); },
  gmoney: (el) => { const i = el.previousElementSibling, v = cents(i.value); if (!v) return i.classList.add('invalid'); const g = st.goals.find((x) => x.id === el.dataset.id); (g.adds ||= []).push({ date: today(), amt: v }); commit(`Added ${money(v)} to ${g.name}`); },
  gopage: () => $('#pages').hidePopover(),
  view: (el) => { ui.view = el.dataset.v; localStorage.setItem('ledger.view', ui.view); render(); },
  billopen: (el) => { ui.billOpen = ui.billOpen === el.dataset.d ? '' : el.dataset.d; render(); },
  billas: (el) => { const d = el.dataset.d, as = el.dataset.as; (st.bills ||= {})[d] = as; ui.billOpen = ''; commit(as === 'no' ? `“${d}” won’t be listed here` : `Moved “${d}” to ${as === 'sub' ? 'Subscriptions' : 'Bills'}`); },
  billundo: (el) => { delete st.bills[el.dataset.d]; commit(`Listing “${el.dataset.d}” again`); },
  billmonth: (el) => { ui.billMonth = shiftMonth(ui.billMonth, +el.dataset.n); render(); },
  billsee: (el) => { Object.assign(ui, { q: el.dataset.d, fSpec: '', fGroup: '', fMonth: '' }); location.hash = 'transactions'; },
  gobill: (el) => { ui.billOpen = el.dataset.d; location.hash = 'bills'; },
  pmove: (el) => { const p = NAV.find((x) => x.id === el.dataset.p); dropPage(p.id, pages().filter((x) => x.group === p.group).findIndex((x) => x.id === p.id) + +el.dataset.n); },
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
      ui.flash = [n.added && `Added ${n.added} transactions.`, n.matched && `Matched ${n.matched} repayments.`, n.accounts && `Filled in ${n.accounts} accounts on Net worth.`].filter(Boolean).join(' ') || 'Nothing new in that file.'; commit('Applied the update');
    } catch (e) { st = structuredClone(last); ui.update = null; toast(e.message); render(); }
  },
  usemean: (el) => { $('#txform [name=desc]').value = el.dataset.v; ui.hint = null; saveForm(); },
  shotbal: (el) => {
    const box = el.closest('.shot-bal'), i = +box.dataset.i, v = cents(box.querySelector('input').value), a = st.accounts.find((x) => x.id === box.querySelector('select').value);
    box.querySelector('input').classList.toggle('invalid', Number.isNaN(v)); box.querySelector('select').classList.toggle('invalid', !a); if (Number.isNaN(v) || !a) return;
    C.setPoint(a, ui.bals[i].date, v); ui.bals.splice(i, 1); if (!ui.drafts) dropShots(); commit(`Saved ${money(v)} for ${a.name}`); if (ui.drafts && !ui.bals.length && !ui.drafts.some((d) => d.include)) saveImport(); // nothing left to review
  },
  shotrew: (el) => {
    const box = el.closest('.shot-bal'), i = +box.dataset.i, b = ui.bals[i], inp = box.querySelector('input'), sel = box.querySelector('select'), v = rewardIn(inp.value, b.kind); inp.classList.toggle('invalid', !(v >= 0)); sel.classList.toggle('invalid', !sel.value); if (!(v >= 0) || !sel.value) return;
    let x = (st.rewards ||= []).find((w) => w.id === sel.value); if (!x) st.rewards.push((x = { id: C.newId('w'), name: b.kind === 'pts' ? 'Points' : 'Cash back', kind: b.kind, points: {} }));
    x.points[b.date] = v; ui.bals.splice(i, 1); if (!ui.drafts) dropShots(); commit(`Saved ${x.name}`); if (ui.drafts && !ui.bals.length && !ui.drafts.some((d) => d.include)) saveImport();
  },
  shotskip: (el) => { ui.bals.splice(+el.closest('.shot-bal').dataset.i, 1); if (!ui.drafts && !ui.bals.length) dropShots(); render(); },
  impcancel: () => { ui.bals = []; ui.match = null; ui.flash = ''; dropShots(); ui.drafts = null; ui.skipped = 0; ui.skipKeys = []; ui.used.clear(); render(); },
  impsave: saveImport,
  dmatch: (el) => { setMatch(ui.drafts[+el.closest('tr').dataset.i], { links: [{ id: el.dataset.p, amt: +el.dataset.v }] }); ui.match = null; render(); },
  dfind: (el) => { const d = ui.drafts[+el.closest('tr').dataset.i]; ui.match = ui.match?.id === d.id ? null : { id: d.id, q: '', picks: new Map((d.links || []).map((l) => [l.id, l.amt])) }; render(); $('#match')?.scrollIntoView({ block: 'nearest' }); },
  msplit: (el) => {
    const i = st.txns.findIndex((t) => t.id === el.dataset.id), b = st.txns[i], v = C.venmoFor(st.venmo, { ...b, dir: 'in' });
    const rows = [...v.parts, ...(v.rest ? [{ amt: v.rest, note: '' }] : [])].map((l, k) => ({ id: k ? C.newId('t') : b.id, date: b.date, raw: b.raw, acct: b.acct, desc: /\p{L}{2}/u.test(l.note) ? l.note : `Venmo${l.who ? `, ${l.who}` : ''}`, type: l.amt < 0 ? 'n' : 'back', spec: null, amt: Math.abs(l.amt) }));
    st.txns.splice(i, 1, ...rows); ui.match = null; commit(`Split into ${rows.length} payments`);
  },
  wayfix: (el) => { const t = st.txns.find((x) => x.id === el.dataset.id); t.type = 'n'; delete t.credit; delete t.on; commit(`${t.desc} now counts as a purchase`); },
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
    for (const r of [...Object.values(st.rules), ...(st.bankRules || [])]) if (r.spec === id) r.spec = to;
    const { name } = spec(id); st.specs = st.specs.filter((s) => s.id !== id); if (st.targets) st.targets = st.targets.filter((t) => t.spec !== id); ui.deleting = null; commit(`Deleted “${name}”`);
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
    for (const r of [...Object.values(st.rules), ...(st.bankRules || [])]) if (r.desc === from) r.desc = to;
    if (st.bills?.[from]) { st.bills[to] = st.bills[from]; delete st.bills[from]; }
    if (st.ask[from]) { st.ask[to] = st.ask[from]; delete st.ask[from]; }
    commit(`Renamed ${n} “${from}” to “${to}”`);
  },
  askadd: () => {
    const d = $('#askd').value.trim(); const ids = [...$('#asks').selectedOptions].map((o) => o.value).filter(Boolean);
    if (!d || !ids.length) return alert('Type a description and pick at least one category.');
    st.ask[d] = ids; commit();
  },
  trip: (el) => { ui.trip = el.dataset.id; ui.tripQ = ''; render(); },
  tripnew: () => { ui.tripNew = !ui.tripNew; render(); $('#tr-name')?.focus(); },
  tripsave: () => {
    const [n, a, b] = ['#tr-name', '#tr-from', '#tr-to'].map($), name = n.value.trim(), bad = [!name, !a.value, !b.value || b.value < a.value]; [n, a, b].forEach((el, i) => el.classList.toggle('invalid', bad[i])); if (bad.some(Boolean)) return;
    const t = { id: C.newId('r'), name, from: a.value, to: b.value }; (st.trips ||= []).push(t); ui.trip = t.id; ui.tripNew = false; ui.tripQ = ''; commit(`Added ${name}`);
  },
  tripadd: (el) => { const t = st.txns.find((x) => x.id === el.dataset.id), to = tripShown(); t.trip = to.id; ui.tripQ = ''; commit(`Added “${t.desc}” to ${to.name}`); },
  tripall: () => { const to = tripShown(), l = C.tripSum(st, fl.paid, repeats(), to).more; for (const t of l) t.trip = to.id; commit(`Added ${l.length} purchases to ${to.name}`); },
  tripdrop: (el) => { const t = st.txns.find((x) => x.id === el.dataset.id); delete t.trip; commit(`Removed “${t.desc}” from the trip`); },
  tripdel: (el) => { const t = st.trips.find((x) => x.id === el.dataset.id); st.trips = st.trips.filter((x) => x !== t); for (const x of st.txns) if (x.trip === t.id) delete x.trip; ui.trip = ''; commit(`Removed ${t.name}. Its purchases are still here`); },
  ruledel: (el) => { const k = el.closest('[data-k]').dataset.k, { desc } = st.rules[k]; delete st.rules[k]; commit(`Forgot the rule for ${desc}`); },
  rulemore: () => { ui.ruleMax += 100; $('#rules').innerHTML = ruleRows(); },
  rulepast: () => { const l = rulePast(), to = st.rules[ui.rulePast.k].spec; for (const t of l) t.spec = to; ui.rulePast = null; commit(`Moved ${l.length} to ${spec(to).name}`); },
  ownadd: () => {
    const [m, d, c, n] = ['#or-match', '#or-desc', '#or-spec', '#or-note'].map($), match = m.value.trim(), desc = d.value.trim(); m.classList.toggle('invalid', match.length < 3); d.classList.toggle('invalid', !desc); if (match.length < 3 || !desc) return;
    (st.bankRules ||= []).push({ match, desc, ...(c.value && { spec: c.value }), ...(n.value.trim() && { note: n.value.trim() }) }); commit(`Added a rule for ${desc}`);
  },
  owndel: (el) => { const [b] = st.bankRules.splice(+el.closest('[data-i]').dataset.i, 1); commit(`Removed the rule for ${b.desc}`); },
  askdel: (el) => { delete st.ask[el.dataset.d]; commit(); },
  font: (el) => { st.settings.font = el.dataset.k; applyScheme(); commit(); },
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
  squiet: (el) => { spec(el.dataset.s).quiet = el.checked; commit(); },
  show: (el) => { st.settings.show = { ...st.settings.show, [el.dataset.k]: el.checked }; commit(); },
  hweek: (el) => { st.home = { ...structuredClone(homeState()), week: el.checked }; commit(); },
  hname: (el) => { const v = el.value.trim(); if (v) editHome((b, save) => { save.name = v; }); else render(); },
  hwidget: (el) => editHome((b) => { const now = getBox(b, el.dataset.at), at = places(b).find((p) => getBox(b, p) === el.value); if (at) setBox(b, at, now); setBox(b, el.dataset.at, el.value); }),
  pickperiod: (el) => { const cur = ui.period === 'month' ? ui.ym : String(ui.y); ui.slide = Math.sign(el.value.localeCompare(cur)); if (ui.period === 'month') ui.ym = el.value; else ui.y = +el.value; render(); },
  compare: (el) => { ui.compare = el.checked; render(); },
  cmpto: (el) => { ui.cmpTo = el.value; render(); },
  details: (el) => { ui.details = el.checked; render(); },
  mapcol: (el) => { ui.maps[0].guess[el.dataset.k] = +el.value; render(); },
  mapflip: (el) => { ui.maps[0].guess.flip = el.checked; render(); },
  acctname: (el) => { const v = el.value.trim(); if (v) st.accounts.find((a) => a.id === el.dataset.id).name = v; commit(); },
  tf: (el) => { const k = el.dataset.k; ui.tf[k] = k === 'amt' ? cents(el.value) || 0 : el.value; if (k !== 'amt') render(); }, // typing never redraws the form
  gf: (el) => { const k = el.dataset.k; ui.gf[k] = k === 'target' || k === 'saved' ? cents(el.value) || 0 : el.value.trim(); if (k === 'track') render(); },
  pshow: (el) => { const { order = [], hidden = [] } = st.settings.pages || {}; st.settings.pages = { order, hidden: el.checked ? hidden.filter((x) => x !== el.dataset.p) : [...hidden, el.dataset.p] }; commit(); },
  fullSpan: (el) => { ui.fullSpan = el.checked; render(); },
  mpick: (el) => {
    const id = el.dataset.p, picks = ui.match.picks;
    if (picks.has(id)) picks.delete(id);
    else picks.set(id, Math.min(one(ui.match.id).amt - placed(), one(id).amt - (matchPaid()[id] || 0)));
    render();
  },
  mamt: (el) => {
    const id = el.dataset.p, picks = ui.match.picks, b = one(ui.match.id), p = one(id);
    picks.set(id, Math.max(0, Math.min(cents(el.value) || 0, p.amt - (matchPaid()[id] || 0), b.amt - placed() + picks.get(id)))); render();
  },
  fGroup: (el) => { ui.fGroup = el.value; ui.limit = 250; render(); },
  fSpec: (el) => { ui.fSpec = el.value; ui.limit = 250; render(); },
  fMonth: (el) => { ui.fMonth = el.value; ui.limit = 250; render(); },
  formtype: (el) => { const f = $('#txform'); f.querySelector('.owe').hidden = el.value !== 'n'; f.querySelector('[name=spec]').innerHTML = specOptions(el.value, '', st.ask[f.querySelector('[name=desc]').value] || []); },
  formdesc: (el) => {
    const f = $('#txform'); const sel = f.querySelector('[name=spec]'); const desc = el.value.trim();
    const ask = st.ask[desc]; const u = C.usualFor(st, desc);
    if (ask) { sel.innerHTML = specOptions(f.querySelector('[name=type]').value, '', ask); return; }
    if (u && !sel.value) { f.querySelector('[name=type]').value = u.type; sel.innerHTML = specOptions(u.type, u.spec ?? (u.type === 'back' ? 'none' : '')); }
  },
  files: (el) => readFiles(el.files),
  ddate: (el) => { ui.drafts[+el.closest('tr').dataset.i].date = el.value; refreshImportHead(); },
  damt: (el) => {
    const d = ui.drafts[+el.closest('tr').dataset.i], v = cents(el.value); d.amt = v || 0; if (!(v > 0)) { el.classList.add('invalid'); return refreshImportHead(); }
    const has = C.twin(st, { ...d, dir: d.row.dir }, true); d.note = has ? `You have this one: ${has.desc}, ${dayLabel(has.date)}` : ''; if (has) d.include = false; render();
  },
  dinc: (el) => { const d = ui.drafts[+el.closest('tr').dataset.i]; d.include = el.checked; render(); },
  ddesc: (el) => {
    const i = +el.closest('tr').dataset.i, d = ui.drafts[i]; d.desc = el.value.trim();
    guess(d); fillSimilar(d); render();
  },
  dtype: (el) => { const d = ui.drafts[+el.closest('tr').dataset.i]; d.type = el.value; d.spec = el.value === 'back' ? 'none' : ''; delete d.links; delete d.credit; delete d.on; if (el.value === 'back') acts.dfind(el); else { if (ui.match?.id === d.id) ui.match = null; render(); } },
  dspec: (el) => { const d = ui.drafts[+el.closest('tr').dataset.i]; d.spec = el.value; delete d.links; delete d.credit; delete d.on; fillSimilar(d); render(); },
  tripname: (el) => { const t = st.trips.find((x) => x.id === el.dataset.id), v = el.value.trim(); if (v) t.name = v; commit(); },
  tripday: (el) => { const t = st.trips.find((x) => x.id === el.dataset.id), y = { ...t, [el.dataset.k]: el.value }; if (!el.value || y.to < y.from) return el.classList.add('invalid'); Object.assign(t, y); commit(); },
  rname: (el) => { const x = st.rules[el.closest('[data-k]').dataset.k], v = el.value.trim(); if (v) x.desc = v; commit(v ? `Next time it will be called ${v}` : ''); },
  rspec: (el) => { const k = el.closest('[data-k]').dataset.k, x = st.rules[k]; if (!el.value) return render(); ui.rulePast = { k, from: x.spec }; x.spec = el.value === 'none' ? null : el.value; commit(`${x.desc} goes to ${spec(x.spec)?.name || 'Unmatched'} from now on`); },
  ownrule: (el) => { const b = st.bankRules[+el.closest('[data-i]').dataset.i], k = el.dataset.k, v = el.value.trim(); if ((k === 'match' && v.length < 3) || (k === 'desc' && !v)) return el.classList.add('invalid'); if (v) b[k] = v; else delete b[k]; commit(); },
  rewper: (el) => { const x = st.rewards.find((w) => w.id === el.dataset.id), v = el.value.trim() ? cents(el.value) : 0; if (!(v >= 0)) return el.classList.add('invalid'); if (v) x.per = v; else delete x.per; commit(); },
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
  title: (el) => { st.settings.title = el.value.trim(); commit(); }, // empty goes back to the name
  acctlimit: (el) => { const v = el.value.trim() ? cents(el.value) : 0, a = st.accounts.find((x) => x.id === el.dataset.id); el.classList.toggle('invalid', !(v >= 0)); if (!(v >= 0)) return; a.limit = v; commit(v ? `Saved the limit for ${a.name}` : ''); },
  acctopened: (el) => { st.accounts.find((x) => x.id === el.dataset.id).opened = el.value; commit(); },
  goal: (el) => { st.settings.goal = Math.max(0, parseFloat(el.value.replace(/[$,]/g, '')) || 0); commit(); },
};
// A label typed on one row fills other blank rows from the same merchant.
function fillSimilar(d) {
  if (!d.desc || C.varies(d.row.raw)) return;
  const k = C.merchantKey(d.row.raw);
  for (const o of ui.drafts) if (o !== d && !o.desc && C.merchantKey(o.row.raw) === k) Object.assign(o, { desc: d.desc, spec: o.type === d.type ? d.spec : o.spec, note: '' });
}
const inputs = {
  mapname: (el) => { ui.maps[0].guess.name = el.value; const b = $('[data-act=mapsave]'); b.disabled = !el.value.trim() || !$('.list-rank'); },
  mq: (el) => { ui.match.q = el.value; $('#mlist').innerHTML = matchList(); },
  q: (el) => { ui.q = el.value; ui.limit = 250; $('#txlist').innerHTML = txRows(); },
  tripq: (el) => { ui.tripQ = el.value; $('#trip-found').innerHTML = tripFound(tripShown()); },
  ruleq: (el) => { ui.ruleQ = el.value; ui.ruleMax = 60; $('#rules').innerHTML = ruleRows(); },
  rq: (el) => { ui.rq = el.value; $('#retag').innerHTML = retagHtml(); },
  ddesc: (el) => { const d = ui.drafts[+el.closest('tr').dataset.i]; d.desc = el.value; el.classList.toggle('invalid', d.include && !d.desc.trim()); refreshImportHead(); },
};
// A dragged category lands at position `to` among its group's categories.
function dropSpec(id, to) {
  const s = spec(id); if (!s) return;
  const sibs = st.specs.filter((x) => x.group === s.group && x !== s); sibs.splice(to, 0, s);
  st.specs = st.specs.filter((x) => x.group !== s.group).concat(sibs); commit();
}
// A dragged page lands at position `to` within its menu group.
function dropPage(id, to) {
  const all = pages().map((p) => p.id), group = NAV.find((p) => p.id === id).group, sibs = pages().filter((p) => p.group === group && p.id !== id).map((p) => p.id);
  sibs.splice(to, 0, id); st.settings.pages = { hidden: [], ...st.settings.pages, order: [...all.filter((x) => !sibs.includes(x)), ...sibs] }; commit();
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
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('[role=button][data-act]')) { e.preventDefault(); e.target.dispatchEvent(new MouseEvent('click', { bubbles: true })); return; } // SVG shapes have no click()
  const menu = e.target.closest?.('#pages');
  if (menu && e.key.startsWith('Arrow')) { // arrows walk through the page menu
    const l = [...menu.querySelectorAll('a')], n = /Down|Right/.test(e.key) ? 1 : -1; e.preventDefault(); l[(l.indexOf(e.target) + n + l.length) % l.length].focus(); return;
  }
  if (e.key === 'ArrowDown' && e.target.matches?.('.pagepick')) { e.preventDefault(); $('#pages').showPopover({ source: e.target }); return; }
  if (e.metaKey && !e.shiftKey && e.key === 'z' && !e.target.closest?.('input, textarea')) { e.preventDefault(); undo(); return; }
  if (e.metaKey || e.ctrlKey || e.altKey || e.target.closest?.('input, select, textarea, [role=button]')) return;
  const r = route(), period = PERIOD_PAGES.has(r);
  const k = e.key.toLowerCase(), act = {
    arrowleft: () => period && acts.step({ dataset: { n: -1 } }), arrowright: () => period && acts.step({ dataset: { n: 1 } }),
    m: () => period && acts.period({ dataset: { p: 'month' } }), y: () => period && acts.period({ dataset: { p: 'year' } }),
    c: () => period && (ui.compare = !ui.compare, render()), d: () => r === 'breakdown' && ui.view === 'blocks' && (ui.details = !ui.details, render()),
    '[': () => acts.nav(), h: () => acts.hide(),
  }[k];
  if (act) { e.preventDefault(); act(); }
}
function onClick(e) { const el = e.target.closest('[data-act]'); if (!el || el.disabled) return; if (el.tagName === 'BUTTON') e.preventDefault(); acts[el.dataset.act]?.(el, e); }
function onChange(e) { const el = e.target.closest('[data-ch]'); if (el) changes[el.dataset.ch]?.(el, e); }
function onInput(e) { const el = e.target.closest('[data-in]'); if (el) inputs[el.dataset.in]?.(el, e); }
boot().catch((e) => { app.innerHTML = `<div class="welcome card"><h1>Something went wrong</h1><p class="bad">${esc(e.message)}</p></div>`; });
