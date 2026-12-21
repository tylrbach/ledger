import * as C from './core.js';
import { store } from './store.js';

const app = document.getElementById('app');
let st = null;
const ui = {
  period: 'month', ym: '', y: 0, cmp: 'prev',
  q: '', fGroup: '', fSpec: '', fMonth: '', limit: 250, open: new Set(), editing: null, adding: false, hint: null,
  drafts: null, skipKeys: [], skipped: 0, flash: '',
  trend: 'all', trendSpec: null, deleting: null, rq: '', rfrom: '',
};
const SCHEMES = {
  harbor: { name: 'Harbor', colors: ['#2f9e6e', '#3b6fd6', '#e07a3f'], accent: '#3b6fd6' },
  meadow: { name: 'Meadow', colors: ['#3f8f5b', '#5b7f95', '#c9a227'], accent: '#3f8f5b' },
  dusk: { name: 'Dusk', colors: ['#4aa3a2', '#6c5ce7', '#e17093'], accent: '#6c5ce7' },
  ember: { name: 'Ember', colors: ['#2e8b57', '#b5543c', '#e3a33b'], accent: '#b5543c' },
  slate: { name: 'Slate', colors: ['#5f8f72', '#5a6b84', '#9a7b5f'], accent: '#5a6b84' },
};
const NAV = [['overview', 'Overview'], ['trends', 'Trends'], ['highlights', 'Highlights'], ['transactions', 'Transactions'], ['import', 'Import'], ['categories', 'Categories'], ['settings', 'Settings']];
const TYPES = { n: 'Regular', back: 'Got back', inv: 'Invested' };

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
function commit() { sortTxns(); store.save(st); render(); }
const sumOf = (filter) => { const t = st.txns.filter(filter); return t.length ? C.summarize(st, t) : null; };

function chip(t) {
  if (t.type === 'inv') return '<span class="chip"><span class="dot" style="background:var(--accent)"></span>Invested</span>';
  if (!t.spec) return '<span class="chip"><span class="dot" style="background:var(--muted)"></span>Unassigned</span>';
  return `<span class="chip"><span class="dot" style="background:${colorOf(t.spec)}"></span>${esc(spec(t.spec)?.name)}</span>`;
}
function amountCell(t) {
  const kind = C.groupOf(st, t.spec)?.kind;
  if (t.type === 'inv') return `<span class="muted">${t.amt < 0 ? '← ' : '→ '}${money(Math.abs(t.amt))}</span>`;
  if (t.type === 'back') return `<span class="good">+${money(t.amt)} back</span>`;
  return kind === 'income' ? `<span class="good">+${money(t.amt)}</span>` : money(t.amt);
}
function specOptions(type, sel, suggested = []) {
  if (type === 'inv') return '<option value="">—</option>';
  const o = (id) => `<option value="${id}"${id === sel ? ' selected' : ''}>${esc(spec(id)?.name)}</option>`;
  let h = '<option value="">Choose…</option>';
  if (type === 'back') h += `<option value="none"${sel === 'none' ? ' selected' : ''}>Unassigned</option>`;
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
function applyScheme() { document.documentElement.style.setProperty('--accent', (SCHEMES[st.settings.scheme] || SCHEMES.harbor).accent); }

// ---------- boot ----------
async function boot() {
  if (!window.showDirectoryPicker) {
    app.innerHTML = '<div class="welcome card"><h1>Please open this in Chrome or Edge</h1><p class="muted">Ledger saves an automatic backup into a folder on your computer, and only Chrome and Edge allow that.</p></div>';
    return;
  }
  st = await store.init();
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
  sortTxns();
  const ms = C.months(st); const last = ms[ms.length - 1] || new Date().toISOString().slice(0, 7);
  ui.ym = last; ui.y = +last.slice(0, 4);
  applyScheme();
  render();
  if (start.done) return; // listeners only once (restore calls start again)
  start.done = true;
  window.onhashchange = render;
  document.addEventListener('backup', renderStatus);
  app.addEventListener('click', onClick); app.addEventListener('change', onChange); app.addEventListener('input', onInput);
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
const PAGES = { overview, trends, highlights, transactions, import: importPage, categories, settings };
function render() {
  const r = PAGES[route()] ? route() : 'overview';
  const title = st.settings.name ? `${esc(st.settings.name)}'s Ledger` : 'Ledger';
  app.innerHTML = `<div class="shell"><nav><div class="brand">${title}</div>
    ${NAV.map(([id, l]) => `<a href="#${id}" class="${id === r ? 'on' : ''}">${l}</a>`).join('')}
    <div class="status" id="status"></div></nav><main><div id="banner"></div>${PAGES[r]()}</main></div>`;
  renderStatus();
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
function comparison() {
  const ms = C.months(st);
  if (ui.period === 'month') {
    if (ui.cmp === 'prev') return { label: 'last month', s: sumOf(C.inMonth(shiftMonth(ui.ym, -1))) };
    if (ui.cmp === 'lastyear') return { label: 'same month last year', s: sumOf(C.inMonth(shiftMonth(ui.ym, -12))) };
    return { label: 'your monthly average', s: avgOf(ms.filter((m) => m !== ui.ym).map((m) => sumOf(C.inMonth(m)))) };
  }
  if (ui.cmp === 'prev') return { label: 'last year', s: sumOf(C.inYear(ui.y - 1)) };
  const years = [...new Set(ms.map((m) => +m.slice(0, 4)))].filter((y) => y !== ui.y);
  return { label: 'your yearly average', s: avgOf(years.map((y) => sumOf(C.inYear(y)))) };
}
function delta(d, goodUp, cmp) {
  if (!cmp.s) return `<span class="muted">no data for ${cmp.label}</span>`;
  if (Math.round(d) === 0) return `<span class="muted">same as ${cmp.label}</span>`;
  const good = d > 0 === goodUp;
  return `<span class="${good ? 'good' : 'bad'}">${d > 0 ? '▲' : '▼'} ${money(Math.abs(d), true)}</span> <span class="muted">vs ${cmp.label}</span>`;
}
function overview() {
  const isM = ui.period === 'month';
  const cur = C.summarize(st, st.txns.filter(isM ? C.inMonth(ui.ym) : C.inYear(ui.y)));
  const cmp = comparison(); const c = cmp.s || {};
  const goal = (st.settings.goal || 0) * 100 * (isM ? 1 : 12);
  const rate = cur.income > 0 ? Math.round((cur.savings / cur.income) * 100) : null;
  const cmpOpts = isM ? [['prev', 'vs last month'], ['lastyear', 'vs same month last year'], ['avg', 'vs your average']] : [['prev', 'vs last year'], ['avg', 'vs your average']];
  const stat = (label, v, goodUp, cv, sub, extra = '') => `<div class="card stat"><div class="label">${label}</div><div class="big num ${v < 0 ? 'bad' : ''}">${money(v, true)}</div>
    <div class="small">${delta(v - (cv || 0), goodUp, cmp)}</div><div class="sub">${sub}</div>${extra}</div>`;
  const expenseGroups = st.groups.filter((g) => g.kind !== 'income');
  const vals = expenseGroups.flatMap((g) => st.specs.filter((s) => s.group === g.id).map((s) => cur.bySpec[s.id] || 0));
  const max = Math.max(1, ...vals);
  const groupCard = (g) => {
    const rows = st.specs.filter((s) => s.group === g.id && (cur.bySpec[s.id] || 0) !== 0).sort((a, b) => cur.bySpec[b.id] - cur.bySpec[a.id]);
    const total = rows.reduce((a, s) => a + cur.bySpec[s.id], 0);
    const inc = g.kind === 'income';
    return `<div class="card"><h2><span class="dot" style="background:${g.color}"></span>${esc(g.name)}</h2><div class="bars">
      ${rows.length ? rows.map((s) => {
        const v = cur.bySpec[s.id], cv = c.bySpec?.[s.id] || 0, back = cur.backBySpec[s.id];
        const d = cmp.s ? v - cv : 0;
        return `<div class="row" data-act="drill" data-spec="${s.id}" title="See these transactions"><div>${esc(s.name)}</div>
          <div class="track"><i style="width:${Math.max(2, (Math.abs(v) / (inc ? Math.max(1, cur.income) : max)) * 100)}%;background:${C.specColor(st, s)}"></i></div>
          <div class="amt">${money(v)}</div><div class="delta">${cmp.s && Math.round(d) ? `<span class="${d > 0 === inc ? 'good' : 'bad'}">${d > 0 ? '▲' : '▼'} ${short(Math.abs(d))}</span>` : ''}</div>
          ${back ? `<div class="note">${money(back)} paid back to you</div>` : ''}</div>`;
      }).join('') : '<p class="muted small">Nothing this period.</p>'}
      </div><div class="total"><span>Total</span><span class="num">${money(total)}</span></div></div>`;
  };
  return `<div class="head"><h1>${isM ? monthLabel(ui.ym) : ui.y}</h1>
      <button data-act="step" data-n="-1" aria-label="Previous">‹</button><button data-act="step" data-n="1" aria-label="Next">›</button>
      <span class="grow"></span>
      <div class="seg"><button data-act="period" data-p="month" class="${isM ? 'on' : ''}">Month</button><button data-act="period" data-p="year" class="${isM ? '' : 'on'}">Year</button></div>
      <select data-ch="cmp">${cmpOpts.map(([k, l]) => `<option value="${k}"${k === ui.cmp ? ' selected' : ''}>${l}</option>`).join('')}</select></div>
    <div class="grid g3">
      ${stat('Savings', cur.savings, true, c.savings, rate === null ? 'Income minus spending' : `${rate}% of income saved`,
        goal > 0 ? `<div class="goal"><i style="width:${Math.min(100, Math.max(0, (cur.savings / goal) * 100))}%"></i></div><div class="sub">Goal ${money(goal, true)}</div>` : '')}
      ${stat('Discretionary Income', cur.discretionary, true, c.discretionary, 'Income minus necessary expenses')}
      ${stat('Invested', cur.invested, true, c.invested, 'Moved to Schwab, minus money moved back')}
    </div>
    <p class="muted small">Income ${money(cur.income)} · Spending ${money(cur.spending)}${cur.unassigned ? ` · includes ${money(cur.unassigned)} of unassigned repayments` : ''}</p>
    <div class="grid g2 mt">${expenseGroups.map(groupCard).join('')}${st.groups.filter((g) => g.kind === 'income').map(groupCard).join('')}</div>`;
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
      s += `<rect x="${x0 + j * inner}" y="${top}" width="${Math.max(1, inner - 1)}" height="${h}" rx="2" fill="${b.color}"><title>${r.label} · ${b.label} ${money(v)}</title></rect>`;
    });
    const every = Math.ceil(n / 18);
    if (i % every === 0) s += `<text x="${L + i * bw + bw / 2}" y="${H - 8}" text-anchor="middle">${r.tick}</text>`;
  });
  if (line) {
    const pts = rows.map((r, i) => `${L + i * bw + bw / 2},${y(r[line.k])}`);
    s += `<polyline points="${pts.join(' ')}" fill="none" stroke="${line.color}" stroke-width="2"/>`;
    rows.forEach((r, i) => { s += `<circle cx="${L + i * bw + bw / 2}" cy="${y(r[line.k])}" r="3" fill="${line.color}"><title>${r.label} · ${line.label} ${money(r[line.k])}</title></circle>`; });
  }
  const legend = [...bars, ...(line ? [line] : [])].map((b) => `<span><span class="dot" style="background:${b.color}"></span>${b.label}</span>`).join('');
  return `<div class="legend">${legend}</div><svg viewBox="0 0 ${W} ${H}" width="100%" role="img">${s}</svg>`;
}
function trends() {
  const all = C.months(st); const years = [...new Set(all.map((m) => +m.slice(0, 4)))];
  const ms = ui.trend === 'all' ? all : all.filter((m) => m.startsWith(ui.trend));
  const rows = ms.map((m) => ({ ...C.summarize(st, st.txns.filter(C.inMonth(m))), label: monthLabel(m), tick: m.endsWith('-01') || m === ms[0] ? monthLabel(m, { month: 'short', year: '2-digit' }) : monthLabel(m, { month: 'short' }) }));
  const inc = st.groups.find((g) => g.kind === 'income')?.color || '#2f9e6e';
  const spendColor = st.groups.find((g) => g.kind === 'nonessential')?.color || '#e07a3f';
  const used = st.specs.filter((s) => C.groupOf(st, s.id)?.kind !== 'income' && st.txns.some((t) => t.spec === s.id));
  const sel = spec(ui.trendSpec) ? ui.trendSpec : used[0]?.id;
  const specRows = ms.map((m) => ({ v: C.summarize(st, st.txns.filter((t) => t.spec === sel && t.date.startsWith(m))).bySpec[sel] || 0, label: monthLabel(m), tick: rows.find((r) => r.label === monthLabel(m)).tick }));
  const specAvg = specRows.reduce((a, r) => a + r.v, 0) / Math.max(1, specRows.length);
  const ys = years.map((y) => ({ y, ...C.summarize(st, st.txns.filter(C.inYear(y))) }));
  const maxSave = Math.max(1, ...ys.map((r) => Math.abs(r.savings)));
  return `<div class="head"><h1>Trends</h1><span class="grow"></span><div class="seg">
      ${['all', ...years.map(String)].map((k) => `<button data-act="trend" data-k="${k}" class="${String(ui.trend) === k ? 'on' : ''}">${k === 'all' ? 'All time' : k}</button>`).join('')}</div></div>
    <div class="card"><h2>Income vs. spending, month by month</h2>
      ${chart(rows, [{ k: 'income', label: 'Income', color: inc }, { k: 'spending', label: 'Spending', color: spendColor }], { k: 'savings', label: 'Savings', color: 'var(--ink)' })}</div>
    <div class="card mt"><h2>Year by year</h2><table><thead><tr><th>Year</th><th class="amt">Income</th><th class="amt">Spending</th><th class="amt">Savings</th><th class="amt">Saved %</th><th class="amt">Invested</th><th style="width:30%"></th></tr></thead><tbody>
      ${ys.map((r) => `<tr><td>${r.y}</td><td class="amt">${money(r.income, true)}</td><td class="amt">${money(r.spending, true)}</td><td class="amt ${r.savings < 0 ? 'bad' : ''}">${money(r.savings, true)}</td>
        <td class="amt">${r.income > 0 ? Math.round((r.savings / r.income) * 100) + '%' : '—'}</td><td class="amt">${money(r.invested, true)}</td>
        <td><div class="bars"><div class="track"><i style="width:${(Math.max(0, r.savings) / maxSave) * 100}%;background:${inc}"></i></div></div></td></tr>`).join('')}
      </tbody></table></div>
    <div class="card mt"><h2>One category over time</h2><div class="chips">${used.map((s) => `<button data-act="tspec" data-s="${s.id}" class="${s.id === sel ? 'on' : ''}"><span class="dot" style="background:${C.specColor(st, s)}"></span>${esc(s.name)}</button>`).join('')}</div>
      ${sel ? `<p class="muted small">Average ${money(specAvg)} a month</p>${chart(specRows, [{ k: 'v', label: spec(sel).name, color: colorOf(sel) }])}` : ''}</div>`;
}

// ---------- highlights ----------
function highlights() {
  if (!st.txns.length) return '<h1>Highlights</h1><p class="muted">Add some transactions first.</p>';
  const ms = C.months(st).map((m) => ({ m, ...C.summarize(st, st.txns.filter(C.inMonth(m))) }));
  const all = C.summarize(st, st.txns);
  const by = (k, dir = 1) => [...ms].sort((a, b) => dir * (b[k] - a[k]))[0];
  const best = by('savings'), worst = by('savings', -1), spendiest = by('spending');
  const dates = st.txns.map((t) => t.date).sort();
  const days = Math.round((Date.parse(dates[dates.length - 1]) - Date.parse(dates[0])) / 864e5);
  let run = 0, longest = 0; for (const r of ms) { run = r.savings > 0 ? run + 1 : 0; longest = Math.max(longest, run); }
  const expense = st.txns.filter((t) => t.spec && C.groupOf(st, t.spec)?.kind !== 'income');
  const per = {}, cnt = {};
  for (const t of expense) { per[t.desc] = (per[t.desc] || 0) + (t.type === 'back' ? -t.amt : t.amt); if (t.type === 'n') cnt[t.desc] = (cnt[t.desc] || 0) + 1; }
  const top = Object.entries(per).sort((a, b) => b[1] - a[1]).slice(0, 8);
  const freq = Object.entries(cnt).sort((a, b) => b[1] - a[1]).slice(0, 8);
  const biggest = expense.filter((t) => t.type === 'n').sort((a, b) => b.amt - a.amt)[0];
  const n = ms.length;
  const card = (label, big, sub) => `<div class="card hl"><div class="muted small">${label}</div><div class="big num">${big}</div><div class="muted small">${sub}</div></div>`;
  return `<div class="head"><h1>Highlights</h1></div><div class="grid g3">
    ${card('Tracking for', `${Math.floor(days / 365)} yrs, ${days % 365} days`, `${st.txns.length.toLocaleString()} transactions since ${dayLabel(dates[0])}, ${dates[0].slice(0, 4)}`)}
    ${card('Saved, all time', money(all.savings, true), `${all.income > 0 ? Math.round((all.savings / all.income) * 100) : 0}% of everything you earned`)}
    ${card('Invested, all time', money(all.invested, true), 'Net moved to Schwab')}
    ${card('Best month', money(best.savings, true), `saved in ${monthLabel(best.m)}`)}
    ${card('Toughest month', money(worst.savings, true), `in ${monthLabel(worst.m)}`)}
    ${card('Biggest spending month', money(spendiest.spending, true), monthLabel(spendiest.m))}
    ${card('A typical month', money(all.savings / n, true) + ' saved', `${money(all.income / n, true)} in · ${money(all.spending / n, true)} out`)}
    ${card('Months in a row saving', `${run} now`, `Longest streak: ${longest} months`)}
    ${biggest ? card('Largest single purchase', money(biggest.amt, true), `${esc(biggest.desc)} · ${dayLabel(biggest.date)}, ${biggest.date.slice(0, 4)}`) : ''}
  </div><div class="grid g2 mt">
    <div class="card"><h2>Where the most went</h2><ol class="list-rank">${top.map(([d, v]) => `<li><span>${esc(d)}</span><span class="num">${money(v, true)}</span></li>`).join('')}</ol></div>
    <div class="card"><h2>Most frequent</h2><ol class="list-rank">${freq.map(([d, c]) => `<li><span>${esc(d)}</span><span class="num">${c} times</span></li>`).join('')}</ol></div>
  </div>`;
}

// ---------- transactions ----------
function filtered() {
  const q = ui.q.trim().toLowerCase();
  return st.txns.filter((t) => (!ui.fMonth || t.date.startsWith(ui.fMonth)) && (!ui.fSpec || t.spec === ui.fSpec || (ui.fSpec === 'inv' && t.type === 'inv')) &&
    (!ui.fGroup || spec(t.spec)?.group === ui.fGroup) && (!q || t.desc.toLowerCase().includes(q) || spec(t.spec)?.name.toLowerCase().includes(q)));
}
function txForm(t) {
  const type = t?.type || 'n', sp = t ? (t.spec ?? (type === 'back' ? 'none' : '')) : '';
  return `<div class="form" id="txform" data-id="${t?.id || ''}">
    <input type="date" name="date" value="${t?.date || new Date().toISOString().slice(0, 10)}" required>
    <input name="desc" list="descs" placeholder="Description" value="${esc(t?.desc || '')}" data-ch="formdesc" autocomplete="off">
    <select name="type" data-ch="formtype">${typeOptions(type)}</select>
    <select name="spec">${specOptions(type, sp, st.ask[t?.desc] || [])}</select>
    <input name="amt" inputmode="decimal" placeholder="Amount" value="${t ? (Math.abs(t.amt) / 100).toFixed(2) : ''}">
    <div style="display:flex;gap:6px"><button class="primary" data-act="txsave">Save</button><button data-act="txcancel">Cancel</button>${t ? '<button class="danger" data-act="txdel">Delete</button>' : ''}</div>
    <div class="hint" id="formhint">${t?.type === 'inv' && t.amt < 0 ? '<span class="muted">This is money moved back from Schwab.</span>' : ''}</div></div>`;
}
function txRows() {
  const groups = C.groupNights(filtered());
  let h = '', month = '';
  for (const g of groups.slice(0, ui.limit)) {
    const t = g.items[0], m = t.date.slice(0, 7);
    if (m !== month) { month = m; h += `<tr class="month"><td colspan="4">${monthLabel(m)}</td></tr>`; }
    const many = g.items.length > 1, open = ui.open.has(t.id);
    h += `<tr class="click" data-act="${many ? 'toggle' : 'edit'}" data-id="${t.id}"><td class="muted" style="width:90px">${dayLabel(g.items[g.items.length - 1].date)}${many && g.items[0].date !== g.items[g.items.length - 1].date ? '–' + new Date(t.date + 'T12:00').getDate() : ''}</td>
      <td>${esc(g.desc)}${many ? `<span class="count">×${g.items.length} ${open ? '▾' : '▸'}</span>` : ''}</td><td>${chip(t)}</td><td class="amt">${amountCell({ ...t, amt: g.amt })}</td></tr>`;
    if (ui.editing === t.id && !many) h += `<tr><td colspan="4">${txForm(t)}</td></tr>`;
    if (many && open) for (const it of g.items) {
      h += `<tr class="click" data-act="edit" data-id="${it.id}"><td class="muted small" style="padding-left:20px">${dayLabel(it.date)}</td><td class="small">${esc(it.desc)}</td><td></td><td class="amt small">${amountCell(it)}</td></tr>`;
      if (ui.editing === it.id) h += `<tr><td colspan="4">${txForm(it)}</td></tr>`;
    }
  }
  if (!groups.length) h = '<tr><td colspan="4" class="muted">No transactions match.</td></tr>';
  if (groups.length > ui.limit) h += `<tr><td colspan="4"><button class="link" data-act="more">Show more (${groups.length - ui.limit} left)</button></td></tr>`;
  return h;
}
function transactions() {
  const periods = [...new Set(st.txns.map((t) => t.date.slice(0, 4)))].sort().reverse();
  const opts = (list, sel, all) => `<option value="">${all}</option>` + list.map(([v, l]) => `<option value="${v}"${v === sel ? ' selected' : ''}>${esc(l)}</option>`).join('');
  return `${descList()}<div class="head"><h1>Transactions</h1><span class="grow"></span><button class="primary" data-act="add">+ Add transaction</button></div>
    <div class="toolbar"><input type="search" placeholder="Search descriptions" value="${esc(ui.q)}" data-in="q">
      <select data-ch="fGroup">${opts(st.groups.map((g) => [g.id, g.name]), ui.fGroup, 'All categories')}</select>
      <select data-ch="fSpec">${opts([...st.specs.map((s) => [s.id, s.name]), ['inv', 'Invested']], ui.fSpec, 'All specificities')}</select>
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
  if (type !== 'inv' && !sp) { f.querySelector('[name=spec]').classList.add('invalid'); return bad('Pick a specificity.'); }
  if (!amt || (type !== 'inv' && amt < 0)) { f.querySelector('[name=amt]').classList.add('invalid'); return bad('Enter an amount above zero.'); }
  const mean = C.didYouMean(desc, C.knownDescs(st));
  if (mean && ui.hint !== desc) {
    ui.hint = desc;
    hint.innerHTML = `Did you mean <b>${esc(mean)}</b>? <button class="link" data-act="usemean" data-v="${esc(mean)}">Use ${esc(mean)}</button> · or press Save again to keep “${esc(desc)}”.`;
    return;
  }
  const t = { id: id || C.newId('t'), date, desc, type, spec: type === 'inv' || sp === 'none' ? null : sp, amt: type === 'inv' ? amt : Math.abs(amt) };
  const i = st.txns.findIndex((x) => x.id === id);
  if (i >= 0) st.txns[i] = t; else st.txns.push(t);
  ui.editing = null; ui.adding = false; ui.hint = null;
  commit();
}

// ---------- import ----------
const needs = (d) => d.include && (!d.desc.trim() || (d.type !== 'inv' && !d.spec));
function importPage() {
  if (!ui.drafts) return `<div class="head"><h1>Import</h1></div>${ui.flash ? `<p class="good">${ui.flash}</p>` : ''}
    <label class="drop" style="display:block">Drop Capital One CSV files here, or <span style="color:var(--accent)">choose files</span>
      <input type="file" accept=".csv" multiple hidden data-ch="files"></label>
    <div class="card mt small muted"><b>Getting the files:</b> in Capital One, open each account (checking and credit card) → <b>View more transactions</b> / <b>Download transactions</b> → choose <b>CSV</b> and a date range that covers everything since your last import. Overlap is fine: anything already imported is skipped.</div>`;
  const left = ui.drafts.filter(needs).length, inc = ui.drafts.filter((d) => d.include).length;
  return `${descList()}<div class="head"><h1>Review ${ui.drafts.length} new transactions</h1><span class="grow"></span>
      <span class="muted small" id="leftcount">${left ? `${left} need your input` : 'All set'}</span>
      <button data-act="impcancel">Cancel</button><button class="primary" data-act="impsave" id="impsave" ${left ? 'disabled' : ''}>Save ${inc}</button></div>
    <p class="muted small">${ui.skipped} rows skipped (already imported, or card payments between your own accounts). Unchecked rows are ignored now and in future imports.</p>
    <div class="card" style="padding:6px 10px"><table class="review"><thead><tr><th></th><th>Date</th><th>Bank says</th><th style="width:28%">Description</th><th>Type</th><th>Specificity</th><th class="amt">Amount</th></tr></thead>
    <tbody>${ui.drafts.map((d, i) => draftRow(d, i)).join('')}</tbody></table></div>`;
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
    let rows; try { rows = C.parseBankCsv(await f.text()); } catch (e) { errors.push(`${f.name}: ${e.message}`); continue; }
    C.importKeys(rows).forEach((key, i) => {
      if (seen.has(key)) { skipped++; return; }
      seen.add(key);
      const c = C.classify(rows[i], st);
      if (c.skip) { skipped++; ui.skipKeys.push(key); return; }
      drafts.push({ ...c, spec: c.spec === null && c.type === 'back' ? 'none' : c.spec ?? '', key, row: rows[i], include: true });
    });
  }
  drafts.sort((a, b) => a.date.localeCompare(b.date));
  ui.skipped += skipped; ui.flash = '';
  if (errors.length) alert(errors.join('\n'));
  if (!drafts.length) { ui.drafts = null; ui.flash = `Nothing new: all ${skipped} rows were already imported or were card payments.`; markSkipped(); return render(); }
  ui.drafts = drafts; render();
}
function markSkipped() { if (ui.skipKeys.length) { st.seen.push(...ui.skipKeys); ui.skipKeys = []; store.save(st); } }
function refreshImportHead() {
  const left = ui.drafts.filter(needs).length; const b = $('#impsave');
  b.disabled = !!left; b.textContent = `Save ${ui.drafts.filter((d) => d.include).length}`;
  $('#leftcount').textContent = left ? `${left} need your input` : 'All set';
}
function saveImport() {
  let n = 0;
  for (const d of ui.drafts) {
    st.seen.push(d.key);
    if (!d.include) continue;
    const t = { id: C.newId('t'), date: d.date, desc: d.desc.trim(), type: d.type, spec: d.type === 'inv' || d.spec === 'none' ? null : d.spec, amt: d.amt };
    st.txns.push(t); C.learn(st, d.row, t); n++;
  }
  markSkipped();
  ui.drafts = null; ui.skipped = 0; ui.flash = `Saved ${n} transactions.`;
  commit();
}

// ---------- categories ----------
function categories() {
  const count = {}; for (const t of st.txns) count[t.spec] = (count[t.spec] || 0) + 1;
  const kinds = { income: 'Income', necessary: 'Necessary', nonessential: 'Non essential' };
  const groupHtml = (g) => {
    const ss = st.specs.filter((s) => s.group === g.id);
    return `<div class="cat-group card"><div class="gh"><input type="color" value="${g.color}" data-ch="gcolor" data-g="${g.id}" aria-label="Group color">
        <input type="text" value="${esc(g.name)}" data-ch="gname" data-g="${g.id}" style="font-weight:600;width:240px"><span class="muted small">counts as ${kinds[g.kind]}</span>
        ${ss.length ? '' : `<button class="link danger" data-act="gdel" data-g="${g.id}">Remove group</button>`}</div>
      ${ss.map((s, i) => `<div class="cat-row ${s.archived ? 'archived' : ''}">
        <input type="color" value="${C.specColor(st, s)}" data-ch="scolor" data-s="${s.id}" aria-label="Color for ${esc(s.name)}">
        <input type="text" value="${esc(s.name)}" data-ch="sname" data-s="${s.id}">
        <span class="muted small">${count[s.id] || 0} txns</span>
        <label class="small"><input type="checkbox" data-ch="sarch" data-s="${s.id}" ${s.archived ? 'checked' : ''}> Archived</label>
        <span><button class="link" data-act="smove" data-s="${s.id}" data-n="-1" ${i ? '' : 'disabled'} aria-label="Move up">↑</button> <button class="link" data-act="smove" data-s="${s.id}" data-n="1" ${i < ss.length - 1 ? '' : 'disabled'} aria-label="Move down">↓</button></span>
        <button class="link danger" data-act="sdel" data-s="${s.id}">Delete</button></div>
        ${ui.deleting === s.id ? `<div class="banner">Move its ${count[s.id]} transactions to <select id="moveto">${specOptions('n', '').replace(`<option value="${s.id}">${esc(s.name)}</option>`, '')}</select>
          <button class="danger" data-act="sdelgo" data-s="${s.id}">Delete ${esc(s.name)}</button><button data-act="sdelno">Cancel</button></div>` : ''}`).join('')}
      <div class="cat-row"><span></span><input type="text" placeholder="New specificity" id="new-${g.id}"><span></span><span></span><span></span><button data-act="sadd" data-g="${g.id}">Add</button></div></div>`;
  };
  const askRows = Object.entries(st.ask).map(([d, ids]) => `<li><span><b>${esc(d)}</b> → ${ids.filter(spec).map((id) => esc(spec(id).name)).join(', ')}</span><button class="link danger" data-act="askdel" data-d="${esc(d)}">Remove</button></li>`).join('');
  return `${descList()}<div class="head"><h1>Categories</h1></div>
    <p class="muted small">Renaming updates every past transaction. Archived specificities keep their history but leave the pick lists.</p>
    ${st.groups.map(groupHtml).join('')}
    <div class="card"><h2>Add a category group</h2><div class="toolbar"><input id="ng-name" placeholder="Name, e.g. Kids"><select id="ng-kind">${Object.entries(kinds).map(([k, l]) => `<option value="${k}">Counts as ${l}</option>`).join('')}</select><button data-act="gadd">Add group</button></div></div>
    <div class="grid g2 mt">
      <div class="card"><h2>Bulk re-tag</h2><div class="toolbar"><input type="search" placeholder="Description contains…" value="${esc(ui.rq)}" data-in="rq">
        <select data-ch="rfrom"><option value="">from any specificity</option>${st.specs.map((s) => `<option value="${s.id}"${s.id === ui.rfrom ? ' selected' : ''}>${esc(s.name)}</option>`).join('')}</select></div>
        <div id="retag">${retagHtml()}</div></div>
      <div class="card"><h2>Merge descriptions</h2><p class="muted small">Turns every “from” into “to”, in history and in what the import remembers.</p>
        <div class="toolbar"><input id="mfrom" list="descs" placeholder="From, e.g. Crunchy Roll"><input id="mto" list="descs" placeholder="To, e.g. Crunchyroll"><button data-act="merge">Merge</button></div></div>
    </div>
    <div class="card mt"><h2>Always ask</h2><p class="muted small">These descriptions never get a specificity picked for you. You choose each time, with these offered first.</p>
      <ul class="list-rank">${askRows || '<li class="muted">None yet.</li>'}</ul>
      <div class="toolbar mt"><input id="askd" list="descs" placeholder="Description, e.g. Uber"><select id="asks" multiple size="5">${specOptions('n', '').replace('<option value="">Choose…</option>', '')}</select><button data-act="askadd">Add</button></div>
      <p class="muted small">Hold ⌘ to pick several.</p></div>`;
}
function retagMatches() { const q = ui.rq.trim().toLowerCase(); return q || ui.rfrom ? st.txns.filter((t) => t.type !== 'inv' && (!q || t.desc.toLowerCase().includes(q)) && (!ui.rfrom || t.spec === ui.rfrom)) : []; }
function retagHtml() {
  const m = retagMatches(); if (!m.length) return '<p class="muted small">Type part of a description to find transactions.</p>';
  const by = {}; for (const t of m) by[t.desc] = (by[t.desc] || 0) + 1;
  return `<p class="small">${m.length} matches: ${Object.entries(by).slice(0, 12).map(([d, c]) => `${esc(d)} (${c})`).join(', ')}${Object.keys(by).length > 12 ? '…' : ''}</p>
    <div class="toolbar">Move to <select id="rto">${specOptions('n', '')}</select><button class="primary" data-act="retag">Move ${m.length}</button></div>`;
}

// ---------- settings ----------
function settings() {
  return `<div class="head"><h1>Settings</h1></div><div class="grid g2">
    <div class="card"><h2>You</h2><div class="toolbar"><label>Name <input data-ch="name" value="${esc(st.settings.name)}" placeholder="Your first name"></label></div>
      <div class="toolbar"><label>Monthly savings goal $ <input data-ch="goal" inputmode="decimal" value="${st.settings.goal || ''}" placeholder="optional" style="width:110px"></label></div></div>
    <div class="card"><h2>Backup</h2><p class="small">Folder: <b>${esc(store.folder?.name || 'none')}</b>. Every change is saved there as <code>ledger-backup.json</code>, plus one copy per month.</p>
      <p class="muted small">On a new computer: open Ledger, choose the same iCloud folder, and everything comes back.</p>
      <div class="toolbar"><button data-act="backupnow">Back up now</button><button data-act="folder">Change folder</button><button class="danger" data-act="restore">Restore from backup</button></div></div>
    <div class="card"><h2>Colors</h2><div class="swatches">${Object.entries(SCHEMES).map(([k, s]) => `<button class="swatch ${k === st.settings.scheme ? 'on' : ''}" data-act="scheme" data-k="${k}">${s.colors.map((c) => `<span style="background:${c}"></span>`).join('')} ${s.name}</button>`).join('')}</div>
      <p class="muted small">Light or dark follows your Mac. Change any single color on the Categories page.</p></div>
  </div>`;
}

// ---------- events ----------
const acts = {
  reconnect: async () => { if (await store.reconnect()) await store.backup(st); renderStatus(); },
  step: (el) => { const n = +el.dataset.n; if (ui.period === 'month') ui.ym = shiftMonth(ui.ym, n); else ui.y += n; render(); },
  period: (el) => { ui.period = el.dataset.p; ui.cmp = 'prev'; render(); },
  drill: (el) => { Object.assign(ui, { fSpec: el.dataset.spec, fGroup: '', q: '', fMonth: ui.period === 'month' ? ui.ym : String(ui.y) }); location.hash = 'transactions'; },
  trend: (el) => { ui.trend = el.dataset.k; render(); },
  tspec: (el) => { ui.trendSpec = el.dataset.s; render(); },
  add: () => { ui.adding = true; ui.editing = null; ui.hint = null; render(); $('#txform [name=desc]').focus(); },
  edit: (el) => { ui.editing = ui.editing === el.dataset.id ? null : el.dataset.id; ui.adding = false; ui.hint = null; render(); },
  toggle: (el) => { const id = el.dataset.id; ui.open.has(id) ? ui.open.delete(id) : ui.open.add(id); render(); },
  more: () => { ui.limit += 250; $('#txlist').innerHTML = txRows(); },
  clearf: () => { Object.assign(ui, { q: '', fGroup: '', fSpec: '', fMonth: '' }); render(); },
  txsave: saveForm,
  txcancel: () => { ui.editing = null; ui.adding = false; render(); },
  txdel: () => { const { id, desc } = readForm(); if (confirm(`Delete “${desc}”? This cannot be undone.`)) { st.txns = st.txns.filter((t) => t.id !== id); ui.editing = null; commit(); } },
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
    if (!st.txns.some((t) => t.spec === id)) { if (confirm(`Delete “${spec(id).name}”?`)) { st.specs = st.specs.filter((s) => s.id !== id); commit(); } return; }
    ui.deleting = id; render();
  },
  sdelgo: (el) => {
    const id = el.dataset.s, to = $('#moveto').value; if (!to) return alert('Pick where its transactions should go.');
    for (const t of st.txns) if (t.spec === id) t.spec = to;
    for (const r of Object.values(st.rules)) if (r.spec === id) r.spec = to;
    st.specs = st.specs.filter((s) => s.id !== id); ui.deleting = null; commit();
  },
  sdelno: () => { ui.deleting = null; render(); },
  gadd: () => {
    const name = $('#ng-name').value.trim(); if (!name) return;
    st.groups.push({ id: C.newId('g'), name, kind: $('#ng-kind').value, color: '#8a8f98' }); commit();
  },
  gdel: (el) => { st.groups = st.groups.filter((g) => g.id !== el.dataset.g); commit(); },
  retag: () => {
    const to = $('#rto').value; if (!to) return alert('Pick a specificity to move them to.');
    const m = retagMatches(); if (!confirm(`Move ${m.length} transactions to ${spec(to).name}?`)) return;
    for (const t of m) t.spec = to; ui.rq = ''; ui.rfrom = ''; commit();
  },
  merge: () => {
    const from = $('#mfrom').value.trim(), to = $('#mto').value.trim(); if (!from || !to || from === to) return;
    const n = st.txns.filter((t) => t.desc === from).length; if (!n) return alert(`No transactions are described as “${from}”.`);
    if (!confirm(`Rename ${n} “${from}” transactions to “${to}”?`)) return;
    for (const t of st.txns) if (t.desc === from) t.desc = to;
    for (const r of Object.values(st.rules)) if (r.desc === from) r.desc = to;
    if (st.ask[from]) { st.ask[to] = st.ask[from]; delete st.ask[from]; }
    commit();
  },
  askadd: () => {
    const d = $('#askd').value.trim(); const ids = [...$('#asks').selectedOptions].map((o) => o.value).filter(Boolean);
    if (!d || !ids.length) return alert('Type a description and pick at least one specificity.');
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
    const b = await store.readBackup(); if (!b) return alert('No ledger-backup.json in that folder.');
    if (!confirm(`Replace what is in this browser with the backup (${b.txns.length} transactions)?`)) return;
    st = b; applyScheme(); store.save(st); start();
  },
};
const changes = {
  cmp: (el) => { ui.cmp = el.value; render(); },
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
  dtype: (el) => { const d = ui.drafts[+el.closest('tr').dataset.i]; d.type = el.value; d.spec = ''; render(); },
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
  q: (el) => { ui.q = el.value; ui.limit = 250; $('#txlist').innerHTML = txRows(); },
  rq: (el) => { ui.rq = el.value; $('#retag').innerHTML = retagHtml(); },
  ddesc: (el) => { const d = ui.drafts[+el.closest('tr').dataset.i]; d.desc = el.value; el.classList.toggle('invalid', d.include && !d.desc.trim()); refreshImportHead(); },
};
function onClick(e) { const el = e.target.closest('[data-act]'); if (!el || el.disabled) return; if (el.tagName === 'BUTTON') e.preventDefault(); acts[el.dataset.act]?.(el, e); }
function onChange(e) { const el = e.target.closest('[data-ch]'); if (el) changes[el.dataset.ch]?.(el, e); }
function onInput(e) { const el = e.target.closest('[data-in]'); if (el) inputs[el.dataset.in]?.(el, e); }
boot().catch((e) => { app.innerHTML = `<div class="welcome card"><h1>Something went wrong</h1><p class="bad">${esc(e.message)}</p></div>`; });
