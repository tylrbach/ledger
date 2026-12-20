// Pure logic shared by the app and the one-time conversion script. No DOM here.

// ---------- default categories (also the starting set for new users) ----------
const DEFAULT_GROUPS = [
  { id: 'inc', name: 'Income', kind: 'income', color: '#2f9e6e' },
  { id: 'nec', name: 'Necessary Expense', kind: 'necessary', color: '#3b6fd6' },
  { id: 'non', name: 'Non Essential Expense', kind: 'nonessential', color: '#e07a3f' },
];
const DEFAULT_SPECS = {
  inc: ['Salary', 'Tips', 'Bonus', 'Gift Received', 'Investment Income', 'Other'],
  nec: ['Housing', 'Utilities', 'Transportation', 'Groceries', 'Health', 'Education', 'Gift Given', 'Insurance', 'Necessary Other'],
  non: ['Dining', 'Shopping', 'Going Out (Drinks)', 'Leisure', 'Subscriptions', 'Entertainment', 'Golf/Sports', 'Travel / Vacation', 'Non Essential Other'],
};

export const slug = (s) => 's_' + s.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
export const newId = (p = 'x') => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

export function defaultState() {
  const specs = [];
  for (const g of DEFAULT_GROUPS) for (const name of DEFAULT_SPECS[g.id]) specs.push({ id: slug(name), name, group: g.id, color: null, archived: false });
  const id = (n) => slug(n);
  return {
    v: 1,
    settings: { name: '', scheme: 'harbor', goal: 0 },
    groups: DEFAULT_GROUPS.map((g) => ({ ...g })),
    specs,
    txns: [], // {id, date:'YYYY-MM-DD', spec, desc, amt (cents, >0; 'inv' may be <0), type:'n'|'back'|'inv'}
    rules: {}, // merchantKey -> {desc, spec, type}
    ask: { Uber: [id('Going Out (Drinks)'), id('Travel / Vacation'), id('Transportation')], 'From Mom': [id('Gift Received')] },
    seen: [], // import keys already handled
  };
}

// ---------- lookups ----------
export const specById = (st, id) => st.specs.find((s) => s.id === id);
export const specByName = (st, name) => st.specs.find((s) => s.name.toLowerCase() === name.toLowerCase());
export const groupOf = (st, specId) => { const s = specById(st, specId); return s && st.groups.find((g) => g.id === s.group); };

// ---------- money ----------
export const toCents = (s) => {
  const t = String(s).replace(/[$,\s]/g, '');
  const neg = /^\(.*\)$/.test(t) || t.startsWith('-');
  const n = Math.round(parseFloat(t.replace(/[()-]/g, '')) * 100);
  return Number.isFinite(n) ? (neg ? -n : n) : 0;
};
export const money = (c, opts = {}) =>
  (c / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: opts.whole ? 0 : 2, minimumFractionDigits: opts.whole ? 0 : 2 });

// ---------- CSV ----------
export function parseCsv(text) {
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((c) => c.trim() !== ''));
}

// Capital One checking or credit-card export -> normalized rows
export function parseBankCsv(text) {
  const rows = parseCsv(text.replace(/^\uFEFF/, ''));
  const h = rows[0].map((x) => x.trim());
  const col = (n) => h.indexOf(n);
  if (col('Transaction Description') >= 0 && col('Transaction Type') >= 0) {
    return rows.slice(1).map((r) => {
      const [m, d, y] = r[col('Transaction Date')].trim().split('/');
      return { acct: 'chk', date: `${y.length === 2 ? '20' + y : y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`, raw: r[col('Transaction Description')].trim(),
        amt: Math.abs(toCents(r[col('Transaction Amount')])), dir: /credit/i.test(r[col('Transaction Type')]) ? 'in' : 'out', cat: '' };
    });
  }
  if (col('Card No.') >= 0 && col('Debit') >= 0) {
    return rows.slice(1).map((r) => {
      const debit = r[col('Debit')].trim();
      return { acct: 'card', date: r[col('Transaction Date')].trim(), raw: r[col('Description')].trim(),
        amt: Math.abs(toCents(debit || r[col('Credit')])), dir: debit ? 'out' : 'in', cat: r[col('Category')].trim() };
    });
  }
  throw new Error('This file is not a Capital One checking or credit card export.');
}

// Stable key per bank row; the counter keeps identical same-day charges distinct.
export function importKeys(rows) {
  const n = {};
  return rows.map((r) => { const b = `${r.acct}|${r.date}|${r.raw}|${r.amt}|${r.dir}`; n[b] = (n[b] || 0) + 1; return `${b}#${n[b]}`; });
}

// "Debit Card Purchase - TST* THE LIBRARY SP 123" -> "THE LIBRARY SP"
export function merchantKey(raw) {
  return raw.toUpperCase()
    .replace(/^(DEBIT CARD PURCHASE|DIGITAL CARD PURCHASE|WITHDRAWAL FROM|DEPOSIT FROM)\s*-?\s*/, '')
    .replace(/^(TST|SQ|SP|PY|DD|BT|PAR|IC|PP)\s*\*\s*/, '')
    .replace(/[^A-Z' ]+/g, ' ').replace(/\s+/g, ' ').trim()
    .split(' ').slice(0, 3).join(' ');
}

const BLANK_RE = /VENMO|CASH APP|APPLE CASH|ZELLE/; // descriptions vary per payment: never remembered
const titleCase = (s) => s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());

// One bank row -> {skip: reason} or a draft transaction for the review table.
export function classify(row, st) {
  const R = row.raw.toUpperCase();
  const sp = (name) => specByName(st, name)?.id || '';
  const draft = { date: row.date, amt: row.amt, desc: '', spec: '', type: row.dir === 'in' && row.acct === 'card' ? 'back' : 'n', note: '' };
  // shortcut: OnePay pattern is a guess until a real OnePay payment shows up in a checking export.
  if (/CRCARDPMT|AUTOPAY PYMT|MOBILE PYMT|ONEPAY|ONE PAY/.test(R) || (row.cat === 'Payment/Credit' && /PYMT|PAYMENT/.test(R)))
    return { skip: 'Card payment (money moving between your own accounts)' };
  if (/SCHWAB/.test(R)) return { ...draft, type: 'inv', spec: null, desc: 'Schwab', amt: row.dir === 'out' ? row.amt : -row.amt };
  if (/MONTHLY INTEREST PAID/.test(R)) return { ...draft, desc: 'Interest', spec: sp('Investment Income') };
  if (/SIMPLY CHECKING/.test(R)) return withAsk({ ...draft, desc: 'From Mom', note: 'Gift, or paying you back?' }, st);
  if (BLANK_RE.test(R)) return { ...draft, type: row.dir === 'in' ? 'back' : 'n', note: 'Add what this was for' };
  const rule = st.rules[merchantKey(row.raw)];
  if (rule && (!rule.spec || specById(st, rule.spec))) return withAsk({ ...draft, desc: rule.desc, spec: rule.spec, type: rule.type }, st);
  if (/PAYROLL|DIRECT DEP/.test(R)) return { ...draft, spec: sp('Salary'), desc: titleCase(merchantKey(row.raw).replace(/ PAYROLL.*| DIRECT.*/, '')) };
  if (/TREAS/.test(R)) return { ...draft, spec: sp('Other'), desc: 'Tax Refund' };
  return draft;
}
function withAsk(d, st) { return st.ask[d.desc] ? { ...d, spec: '', note: d.note || 'Pick one' } : d; }

// Remember what the user chose for this merchant.
export function learn(st, row, t) {
  if (BLANK_RE.test(row.raw.toUpperCase()) || t.type === 'inv') return;
  st.rules[merchantKey(row.raw)] = { desc: t.desc, spec: t.spec, type: t.type };
}

// ---------- descriptions ----------
const norm = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
function lev(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}
// "Crunchy roll" -> "Crunchyroll" when a near-identical description already exists.
export function didYouMean(desc, known) {
  if (known.includes(desc)) return null;
  const n = norm(desc); if (n.length < 4) return null;
  let best = null, bestD = 99;
  for (const k of known) {
    const m = norm(k);
    const dist = m === n ? 0 : Math.abs(m.length - n.length) > 2 ? 99 : lev(n, m);
    if (dist < bestD) { best = k; bestD = dist; }
  }
  return bestD <= (n.length >= 8 ? 2 : 1) ? best : null;
}
export const knownDescs = (st) => [...new Set(st.txns.map((t) => t.desc))].sort((a, b) => a.localeCompare(b));
// Most-used spec/type for a description, to pre-fill manual entries.
export function usualFor(st, desc) {
  if (st.ask[desc]) return null;
  const c = {};
  for (const t of st.txns) if (t.desc === desc) { const k = t.type + '|' + t.spec; c[k] = (c[k] || 0) + 1; }
  const top = Object.entries(c).sort((a, b) => b[1] - a[1])[0];
  if (!top) return null;
  const [type, spec] = top[0].split('|');
  return { type, spec: spec === 'null' ? null : spec };
}

// ---------- numbers ----------
// Savings = income - net spending; Discretionary Income = income - necessary; Invested = Schwab out - back.
export function summarize(st, txns) {
  const kindOf = {}; for (const s of st.specs) kindOf[s.id] = st.groups.find((g) => g.id === s.group)?.kind;
  const r = { income: 0, necessary: 0, nonessential: 0, unassigned: 0, invested: 0, bySpec: {}, backBySpec: {} };
  for (const t of txns) {
    if (t.type === 'inv') { r.invested += t.amt; continue; }
    if (t.type === 'back' && !t.spec) { r.unassigned += t.amt; continue; }
    const k = kindOf[t.spec]; if (!k) continue;
    const v = t.type === 'back' ? -t.amt : t.amt;
    r.bySpec[t.spec] = (r.bySpec[t.spec] || 0) + v;
    if (t.type === 'back') r.backBySpec[t.spec] = (r.backBySpec[t.spec] || 0) + t.amt;
    if (k === 'income') r.income += v; else r[k] += v;
  }
  r.spending = r.necessary + r.nonessential - r.unassigned;
  r.savings = r.income - r.spending;
  r.discretionary = r.income - r.necessary;
  return r;
}
export const inMonth = (ym) => (t) => t.date.startsWith(ym);
export const inYear = (y) => (t) => t.date.startsWith(String(y));
export function months(st) { return [...new Set(st.txns.map((t) => t.date.slice(0, 7)))].sort(); }

// Collapse same-description charges on the same or next day ("The Library x5").
export function groupNights(sorted) {
  const out = [];
  for (const t of sorted) {
    const g = out[out.length - 1];
    if (g && g.desc === t.desc && g.spec === t.spec && g.type === t.type && t.type !== 'inv' &&
        Math.abs(Date.parse(g.items[g.items.length - 1].date) - Date.parse(t.date)) <= 864e5) { g.items.push(t); g.amt += t.amt; }
    else out.push({ desc: t.desc, spec: t.spec, type: t.type, amt: t.amt, items: [t] });
  }
  return out;
}

// Spec colors: explicit color, else a shade of the group color.
export function specColor(st, spec) {
  if (spec.color) return spec.color;
  const g = st.groups.find((x) => x.id === spec.group); const sibs = st.specs.filter((s) => s.group === spec.group);
  const i = sibs.indexOf(spec);
  return shade(g?.color || '#888888', (i / Math.max(1, sibs.length - 1)) * 0.55 - 0.2);
}
function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16); const ch = [n >> 16, (n >> 8) & 255, n & 255]
    .map((c) => Math.round(f < 0 ? c * (1 + f) : c + (255 - c) * f));
  return '#' + ch.map((c) => c.toString(16).padStart(2, '0')).join('');
}
