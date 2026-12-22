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
    // A repayment ('back') may also carry: links [{id, amt}] to purchases, on 'YYYY-MM' (month its category applies to), credit true (saved for later).
    // Any transaction may carry: ok ['vague'|'dup'] (reviewed), raw (the bank's text), acct ('chk'|'card').
    rules: {}, // merchantKey -> {desc, spec, type}
    ask: { Uber: [id('Going Out (Drinks)'), id('Travel / Vacation'), id('Transportation')] },
    bankRules: [], // your own import rules: {match, desc, note}, matched against the bank's text
    bills: {}, // description -> 'bill' | 'sub' | 'no', your answer to "is this a bill?"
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
  const broker = R.match(/SCHWAB|FIDELITY|VANGUARD|ROBINHOOD|BROKERAGE/);
  if (broker) return { ...draft, type: 'inv', spec: null, desc: titleCase(broker[0]), amt: row.dir === 'out' ? row.amt : -row.amt };
  if (/MONTHLY INTEREST PAID/.test(R)) return { ...draft, desc: 'Interest', spec: sp('Investment Income') };
  const own = (st.bankRules || []).find((b) => R.includes(b.match.toUpperCase()));
  if (own) return withAsk({ ...draft, desc: own.desc, note: own.note || '' }, st);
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

// ---------- dates ----------
// The local calendar day; toISOString() is UTC and turns into tomorrow every evening in the US.
export const isoDay = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

// ---------- repayments ----------
const isPurchase = (st, t) => t?.type === 'n' && t.spec && groupOf(st, t.spec)?.kind !== 'income';
// The transactions every total is built from. A repayment matched to a purchase counts in that purchase's month, category and name;
// money beyond what the purchases cost waits as credit and is left out until it is used.
// Returns list, paid {purchaseId: cents repaid}, credit {repaymentId: cents waiting}.
export function flow(st) {
  const byId = new Map(st.txns.map((t) => [t.id, t])), list = [], paid = {}, credit = {};
  for (const t of st.txns) {
    if (t.type !== 'back') { list.push(t); continue; }
    let left = t.amt, linked = false;
    for (const l of t.links || []) {
      const p = byId.get(l.id); if (!isPurchase(st, p)) continue; // purchase deleted or recategorized: that part is unmatched again
      linked = true;
      const amt = Math.min(l.amt, left, p.amt - (paid[p.id] || 0)); if (amt <= 0) continue;
      paid[p.id] = (paid[p.id] || 0) + amt; left -= amt;
      list.push({ ...t, date: p.date, spec: p.spec, desc: p.desc, amt });
    }
    if (!left) continue;
    if (t.spec) list.push({ ...t, date: t.on ? t.on + '-01' : t.date, amt: left });
    else if (t.credit || linked) credit[t.id] = left;
    else list.push({ ...t, amt: left });
  }
  return { list, paid, credit };
}
// Purchases a repayment may belong to: exact shares (all, 1/2 ... 1/5) first, then the closest in time that are big enough.
export function suggest(st, back, paid, n = 6) {
  const out = [];
  for (const p of st.txns) {
    if (!isPurchase(st, p)) continue;
    const days = (Date.parse(back.date) - Date.parse(p.date)) / 864e5, open = p.amt - (paid[p.id] || 0);
    if (days < -7 || days > 60 || open <= 0) continue;
    const share = [1, 2, 3, 4, 5].find((k) => Math.abs(p.amt / k - back.amt) <= (k === 1 ? 5 : 50)) || 0;
    if (!share && open < back.amt) continue;
    out.push({ p, share, score: (share ? 0 : 100) + Math.abs(days) + (p.desc === back.desc ? -50 : 0) });
  }
  return out.sort((a, b) => a.score - b.score).slice(0, n);
}
const VAGUE_RE = /^(venmo|cash app|apple cash|zelle|check|paypal)$/i;
// Everything worth a second look, newest first: [{t, why: 'back'|'vague'|'dup', other?}]
export function attention(st) {
  const out = [], last = {};
  for (const t of [...st.txns].sort((a, b) => a.date.localeCompare(b.date))) {
    if (t.type === 'back') { if (!t.spec && !t.credit && !(t.links || []).some((l) => isPurchase(st, st.txns.find((x) => x.id === l.id)))) out.push({ t, why: 'back' }); continue; }
    if (t.type !== 'n') continue;
    const key = t.desc + '|' + t.amt + '|' + t.spec, prev = last[key]; last[key] = t;
    if (VAGUE_RE.test(t.desc)) { if (!t.ok?.includes('vague')) out.push({ t, why: 'vague' }); }
    else if (prev && Date.parse(t.date) - Date.parse(prev.date) <= 2 * 864e5 && !t.ok?.includes('dup')) out.push({ t, why: 'dup', other: prev });
  }
  for (const r of repeats(st)) for (const why of r.flags) if (!r.last.ok?.includes(why)) out.push({ t: r.last, why, bill: r });
  return out.reverse().sort((a, b) => b.t.date.localeCompare(a.t.date));
}

// ---------- bills, subscriptions and paydays ----------
const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
const median = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
const EVERY = [['week', 7, 1], ['2 weeks', 14, 2], ['month', 30.4, 5], ['year', 365, 15]]; // name, days, how far off it may be
// The next time something that repeats is due after a date.
export function nextDate(date, every) {
  const [y, m, d] = date.split('-').map(Number);
  if (every === 'week' || every === '2 weeks') return isoDay(new Date(y, m - 1, d + (every === 'week' ? 7 : 14)));
  const n = m - 1 + (every === 'year' ? 12 : 1);
  return isoDay(new Date(y, n, Math.min(d, new Date(y, n + 1, 0).getDate())));
}
function rhythm(items) {
  if (items.length < 3) return null;
  const gaps = items.slice(1).map((t, i) => daysBetween(items[i].date, t.date)), mid = median(gaps), e = EVERY.find(([, d, off]) => Math.abs(mid - d) <= off);
  if (!e) return null;
  const near = gaps.filter((g) => g <= mid * 1.6), hits = near.filter((g) => Math.abs(g - e[1]) <= e[2]).length; // one long pause does not break the rhythm
  return hits >= 2 && hits / near.length >= 0.7 ? { every: e[0], days: e[1], items } : null;
}
// Everything that repeats: [{desc, as: 'bill'|'sub'|'pay'|'ask', every, items, last, amt, next, late, stopped, was?, flags}].
// Lateness is measured from your newest transaction, so an overdue import does not make every bill look stopped.
export function repeats(st, now = isoDay()) {
  const by = {}, out = []; let ref = '';
  for (const t of [...st.txns].sort((a, b) => a.date.localeCompare(b.date))) {
    if (t.date <= now) ref = t.date;
    if (t.type !== 'n' || !t.spec || VAGUE_RE.test(t.desc)) continue;
    const l = (by[t.desc] ||= []); if (!l.length || daysBetween(l[l.length - 1].date, t.date) > 3) l.push(t); // a split payment counts once
  }
  for (const [desc, all] of Object.entries(by)) {
    const said = st.bills?.[desc]; if (said === 'no') continue;
    const list = all.slice(-12), mid = median(list.slice(-6).map((t) => t.amt)), like = (f) => (t) => Math.abs(t.amt - mid) <= mid * f;
    const usual = rhythm(list.filter(like(0.4))), whole = rhythm(list); // the usual amounts alone, so a yearly fee does not hide a monthly bill
    const r = usual && (usual.items[usual.items.length - 1] === all[all.length - 1] || !whole) ? usual : whole; if (!r) continue;
    const { items } = r, last = items[items.length - 1], prev = items[items.length - 2], name = specById(st, last.spec)?.name || '';
    const income = groupOf(st, last.spec)?.kind === 'income';
    if (income && !/salary|wage|pay/i.test(name)) continue;
    const as = income ? 'pay' : said || (/subscri/i.test(name) ? 'sub' : /housing|rent|utilit|insur/i.test(name) ? 'bill' : 'ask');
    const next = nextDate(last.date, r.every), late = daysBetween(next, ref), stopped = late >= 10;
    if (as === 'ask' && (stopped || items.filter(like(0.15)).length < items.length * 0.6)) continue;
    const recent = items.slice(-3), fixed = items.length > 3 && items[items.length - 3].amt === prev.amt, up = fixed && last.amt > prev.amt * 1.03 && last.amt - prev.amt >= 50;
    const fresh = daysBetween(last.date, ref) <= 45, flags = [];
    if (as === 'bill' || as === 'sub') {
      if (stopped && late <= 60) flags.push('stopped');
      if (up && fresh) flags.push('price');
      if (fresh && items.length > 3 && daysBetween(prev.date, last.date) > r.days * 2 + 10) flags.push('returned');
    }
    out.push({ desc, as, every: r.every, items, last, next, late, stopped, flags, was: up ? prev.amt : 0,
      amt: last.amt === prev.amt || up ? last.amt : Math.round(recent.reduce((a, t) => a + t.amt, 0) / recent.length) });
  }
  return out.sort((a, b) => a.next.localeCompare(b.next));
}
export const perMonth = (r) => Math.round(r.amt * { week: 52 / 12, '2 weeks': 26 / 12, month: 1, year: 1 / 12 }[r.every]);

// ---------- files ----------
export const isState = (b) => !!b && typeof b === 'object' && ['groups', 'specs', 'txns', 'seen'].every((k) => Array.isArray(b[k])) && !!b.settings && !!b.rules && !!b.ask
  && b.txns.every((t) => t && t.id && /^\d{4}-\d\d-\d\d$/.test(t.date) && Number.isInteger(t.amt) && ['n', 'back', 'inv'].includes(t.type));
// m.replace lets an update correct an earlier match.
export const canMatch = (b, m) => b?.type === 'back' && (!b.links || (!!m.replace && JSON.stringify(b.links) !== JSON.stringify(m.links)));
// An update file adds transactions, matches repayments and adds import rules. Applying it twice changes nothing.
export function applyUpdate(st, u) {
  const has = new Set(st.txns.map((t) => t.id)), n = { added: 0, matched: 0, rules: 0, skipped: 0 };
  for (const t of u.add || []) {
    if (has.has(t.id)) { n.skipped++; continue; }
    if (!isState({ ...st, txns: [t] }) || (t.spec && !specById(st, t.spec))) throw new Error(`The update has a transaction Ledger cannot read: ${t.desc || t.id}`);
    st.txns.push(t); has.add(t.id); n.added++;
  }
  for (const m of u.match || []) {
    const b = st.txns.find((t) => t.id === m.back);
    if (!canMatch(b, m) || !m.links.every((l) => has.has(l.id) && l.amt > 0)) { n.skipped++; continue; }
    b.links = m.links; b.spec = null; n.matched++;
  }
  for (const r of u.bankRules || []) if (!(st.bankRules ||= []).some((x) => x.match === r.match)) { st.bankRules.push(r); n.rules++; }
  return n;
}

// ---------- numbers ----------
// Savings = income - net spending; Left after Necessary (discretionary) = income - necessary; Invested = moved to investments - moved back.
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
// Where the period's money came from. Always adds up to the expense groups (net of repayments, never below zero) plus savings.
export function sources(st, s) {
  const out = st.specs.filter((x) => groupOf(st, x.id)?.kind === 'income' && s.bySpec[x.id] > 0).map((x) => ({ id: x.id, v: s.bySpec[x.id], spec: true })).sort((a, b) => b.v - a.v);
  const ahead = st.groups.filter((g) => g.kind !== 'income').reduce((a, g) => a + Math.max(0, -st.specs.reduce((n, x) => n + (x.group === g.id ? s.bySpec[x.id] || 0 : 0), 0)), 0);
  if (s.unassigned + ahead > 0) out.push({ id: 'back', v: s.unassigned + ahead });
  if (s.savings < 0) out.push({ id: 'dip', v: -s.savings });
  return out;
}
export const inMonth = (ym) => (t) => t.date.startsWith(ym);
export const inYear = (y) => (t) => t.date.startsWith(String(y));
export function months(st) { return [...new Set(st.txns.map((t) => t.date.slice(0, 7)))].sort(); }

// Collapse same-description charges on the same or next day ("The Library x5").
export function groupNights(sorted) {
  const out = [];
  for (const t of sorted) {
    const g = out[out.length - 1];
    if (g && !t.links && !g.items[0].links && g.desc === t.desc && g.spec === t.spec && g.type === t.type && t.type !== 'inv' &&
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
