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
    bankRules: [], // your own import rules: {match, desc, spec, note}, matched against the bank's text before anything remembered
    trips: [], // {id, name, from, to}; a purchase belongs to one through its own trip id
    rewards: [], // cash back and points, kept out of net worth: {id, name, kind: 'cash'|'pts', per (cents 100 points are worth), points {date: cents or points}}
    bills: {}, // description -> 'bill' | 'sub' | 'no', your answer to "is this a bill?"
    score: {}, // credit scores you typed: date -> number
    accounts: [], // {id, name, kind: 'cash'|'invest'|'home'|'loan'|'card', points {date: cents}, basis {date: cents}, moves {date: cents put in}}; card and loan (mortgage) points are what you owe
    places: {}, // where imports came from -> date of the last one
    formats: {}, // header line -> how to read that file
    goals: [], // {id, name, target, by, track, start {date, v}, adds [{date, amt}]}
    // home: {on, saves [{name, boxes [widget id | [id, id]]}]}, missing until you customize; recapOff: Monday of the last recap you dismissed
    // a category may carry quiet: true (counted everywhere, never named in recaps and highlights)
    // targets: spending limits and income goals {id, spec, per, rule, amt}; missing until you change the starting set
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
  const h = (rows[0] || []).map((x) => x.trim());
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

// Any date a bank is likely to write -> 'YYYY-MM-DD', or '' if it is not one.
export function toDate(s) {
  const t = String(s).trim(); let m = t.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/), y, mo, d;
  if (m) [, y, mo, d] = m; else if ((m = t.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4}|\d{2})\b/))) { [, mo, d, y] = m; if (y.length === 2) y = '20' + y; }
  else if (/[a-z]{3}/i.test(t) && /\d{4}/.test(t) && !Number.isNaN(Date.parse(t))) return isoDay(new Date(t)); else return '';
  return +mo >= 1 && +mo <= 12 && +d >= 1 && +d <= 31 ? `${y}-${mo.padStart(2, '0')}-${d.padStart(2, '0')}` : '';
}
// Works out what a dropped file is: {kind: 'txns', place, rows, balances?} | 'positions' | 'moves' | 'unknown' (needs its columns named once).
export function readCsv(text, fileName, formats = {}) {
  const all = parseCsv(text.replace(/^\uFEFF/, '')); if (!all.length) throw new Error('This file is empty.');
  const h = all[0].map((x) => x.trim()), title = h[0].match(/^Positions for account (.+?) \.\.\.(\d+) .*?(\d{4})\/(\d\d)\/(\d\d)/);
  if (title) { // Schwab positions: what the account is worth today
    const head = all[1].map((x) => x.trim()), col = (n) => head.findIndex((x) => x.startsWith(n)), total = all.find((r) => /^(Positions|Account) Total/.test(r[0]));
    if (!total) throw new Error('This Schwab file has no total line, so nothing was read.');
    return { kind: 'positions', id: 'sch-' + title[2], name: title[1], date: title.slice(3).join('-'), v: toCents(total[col('Mkt Val')]), basis: toCents(total[col('Cost Basis')]) };
  }
  if (h.includes('Action') && h.includes('Fees & Comm')) { // Schwab history: only money moved in or out from outside
    const n = fileName.match(/^(.+?)_X+(\d+)_Transactions/); if (!n) throw new Error('Keep the file name Schwab gave it, because that is the only place the account is named.');
    const moves = {}, c = (x) => h.indexOf(x);
    for (const r of all.slice(1)) if (/^(MoneyLink|Wire|Funds Received|Journal)/.test(r[c('Action')])) { const d = toDate(r[c('Date')]); if (d) moves[d] = (moves[d] || 0) + toCents(r[c('Amount')]); }
    return { kind: 'moves', id: 'sch-' + n[2], name: n[1].replaceAll('_', ' '), moves, until: toDate(all[1]?.[0] || '') };
  }
  const vh = all.findIndex((r) => r.includes('Datetime') && r.includes('Funding Source'));
  if (vh >= 0) return { kind: 'venmo', lines: readVenmo(all.slice(vh + 1), all[vh].map((x) => x.trim())) };
  if (h.includes('Transaction Description') || h.includes('Card No.')) {
    const rows = parseBankCsv(text), out = { kind: 'txns', place: 'cap', rows }, b = h.indexOf('Balance');
    if (b >= 0 && rows.length) { // the day's last balance: the first line of a day when newest comes first
      const newest = rows[0].date >= rows[rows.length - 1].date, points = {}, list = rows.map((r, i) => [r.date, toCents(all[i + 1][b])]);
      for (const [d, v] of newest ? list.reverse() : list) points[d] = v;
      const last4 = all[1][h.indexOf('Account Number')]?.slice(-4) || '';
      out.balances = { id: 'cap-' + last4, name: 'Checking', points };
    } else if (rows.length) { // what each posting day added to the card's balance
      const col = (n) => h.indexOf(n), change = {}, body = all.slice(1).filter((r) => r[col('Posted Date')]), nos = [...new Set(body.map((r) => r[col('Card No.')]))];
      for (const r of body) { const d = r[col('Posted Date')].trim(); change[d] = (change[d] || 0) + (toCents(r[col('Debit')] || '0') || 0) - (toCents(r[col('Credit')] || '0') || 0); }
      out.card = { nos, change };
    }
    return out;
  }
  const at = all.findIndex((r) => r.filter((x) => /date|amount|description|debit|credit|payee|memo/i.test(x)).length >= 2), start = Math.max(0, at), head = all[start].map((x) => x.trim()), sig = head.join('|'), f = formats[sig];
  if (f) return { kind: 'txns', place: f.name, rows: readRows(all.slice(start + 1), f) };
  const find = (re) => head.findIndex((x) => re.test(x));
  return { kind: 'unknown', sig, head, body: all.slice(start + 1), guess: { name: '', date: find(/date/i), desc: find(/desc|payee|merchant|name|memo/i), amt: find(/amount|value/i), out: find(/debit|withdraw|money out|paid out/i), in: find(/credit|deposit|money in|paid in/i), flip: false } };
}
// Venmo statement lines: {id, at, who, note, amt (+ is money to you)}. bank: paid straight from your bank; move: Venmo balance sent to your bank.
function readVenmo(body, head) {
  const c = (n) => head.findIndex((x) => x.startsWith(n)), at = { id: c('ID'), t: c('Datetime'), type: c('Type'), st: c('Status'), note: c('Note'), from: c('From'), to: c('To'), amt: c('Amount (total)'), fund: c('Funding Source') };
  return body.filter((r) => toDate(r[at.t] || '') && /complete|issued/i.test(r[at.st])).map((r) => {
    const amt = toCents(r[at.amt].replace(/\s/g, '').replace('+', '')), type = r[at.type], fund = (r[at.fund] || '').trim(), asked = /charge/i.test(type);
    return { id: r[at.id].replace(/\W/g, ''), at: r[at.t].trim(), who: (r[asked === amt > 0 ? at.to : at.from] || '').trim(), note: (r[at.note] || '').trim(), amt, ...(/transfer/i.test(type) ? { move: true } : amt < 0 && fund && !/venmo balance/i.test(fund) ? { bank: true } : {}) };
  });
}
// Keeps every line once, so statements and bank files can come in any order.
export function mergeVenmo(st, lines) {
  const has = new Set((st.venmo ||= []).map((l) => l.id)), fresh = lines.filter((l) => !has.has(l.id));
  st.venmo.push(...fresh); st.venmo.sort((a, b) => a.at.localeCompare(b.at)); return fresh.length;
}
// The Venmo lines behind one bank row: {parts, move?, rest}. A cashout is everything since the cashout before it; rest is what those lines do not explain.
export function venmoFor(lines, row, used = new Set()) {
  if (!/VENMO/i.test(row.raw || '')) return null;
  const gap = (l) => daysBetween(l.at.slice(0, 10), row.date), pick = (key) => lines.filter((l) => l[key] && !used.has(l.id) && l.amt === -row.amt && gap(l) >= -1 && gap(l) <= 7).sort((a, b) => gap(a) - gap(b))[0];
  if (row.dir === 'out') { const l = pick('bank'); return l ? { parts: [l], rest: 0 } : null; }
  const move = pick('move'); if (!move) return null;
  const i = lines.indexOf(move), from = lines.slice(0, i).findLastIndex((l) => l.move) + 1, parts = lines.slice(from, i).filter((l) => !l.bank);
  return parts.length ? { parts, move, rest: row.amt - parts.reduce((a, l) => a + l.amt, 0) } : null;
}
// f: column numbers for date, desc and either amt or out/in; flip when purchases are written as positive amounts.
export function readRows(body, f) {
  return body.map((r) => {
    const date = toDate(r[f.date] ?? ''), paid = f.amt >= 0 ? toCents(r[f.amt]) * (f.flip ? -1 : 1) : Math.abs(toCents(r[f.in] ?? '')) - Math.abs(toCents(r[f.out] ?? ''));
    return { acct: 'x-' + slug(f.name).slice(2), date, raw: (r[f.desc] ?? '').trim(), amt: Math.abs(paid), dir: paid > 0 ? 'in' : 'out', cat: '' };
  }).filter((r) => r.date && r.amt);
}

// ---------- screenshots ----------
const MONTHS = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' '), DAYS = 'sun mon tue wed thu fri sat'.split(' ');
// The date written in a line of a screenshot: {date, rest: the line without it}, or null. now is when the picture was taken.
function shotDate(line, now) {
  const back = (n) => isoDay(new Date(now.getFullYear(), now.getMonth(), now.getDate() - n)), hit = (m, date) => date && { date, rest: line.replace(m[0], ' ') };
  const near = (mo, d, y) => { if (y) return toDate(`${mo}/${d}/${y}`); const t = toDate(`${mo}/${d}/${now.getFullYear()}`); return t > back(-1) ? toDate(`${mo}/${d}/${now.getFullYear() - 1}`) : t; };
  let m = line.match(/\b(\d+)\s*(min|minute|hour|hr|day|week)s?\s+ago\b/i); if (m) return hit(m, isoDay(new Date(now - m[1] * { m: 6e4, h: 36e5, d: 864e5, w: 6048e5 }[m[2][0].toLowerCase()])));
  if ((m = line.match(/\b(?:(?:sun|mon|tue|wed|thu|fri|sat)[a-z]*\.?,?\s+)?(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?\b(?:,?\s+(\d{4})\b)?/i))) return hit(m, near(MONTHS.indexOf(m[1].toLowerCase()) + 1, m[2], m[3]));
  if ((m = line.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{4}|\d{2}))?\b/))) return hit(m, near(m[1], m[2], m[3]));
  if ((m = line.match(/^\W*(today|yesterday)\b/i))) return hit(m, back(/^t/i.test(m[1]) ? 0 : 1));
  if ((m = line.match(/^\W*(sun|mon|tues?|wed|thu|fri|sat)[a-z]*day\W*$/i))) return hit(m, back((now.getDay() - DAYS.indexOf(m[1].slice(0, 3).toLowerCase()) + 7) % 7 || 7));
  return null;
}
const SUMMARY = /balance|available|credit limit|\btotal\b|subtotal|\bdue\b|minimum|this (week|month|year)|last (week|month|year)|\bspen[dt]\b|rewards? (earned|balance)|cash ?back|\blimit\b|you owe|account value/i;
// The words of a screenshot -> {rows: purchases, like the rows of a bank file, balance: {label, v, pending}, kind}. A line with an amount is a purchase
// named by the words before it (or the line above); its date is the heading above it, or else the lines below it.
export function readShot(text, now = new Date()) {
  const lines = text.split('\n').map((x) => x.trim()).filter(Boolean), found = [], balances = [];
  const clean = (x) => { const w = x.trim().split(/\s+/); while (w.length > 1 && /^([^A-Za-z0-9]+|[a-z])$/.test(w[0])) w.shift(); return w.join(' ').replace(/[^A-Za-z0-9.)]+$/, ''); }, words = (x) => (x.match(/[A-Za-z]/g) || []).length >= 2;
  const amount = (l) => l.match(/(^|[\s(])([+\-−–]?)\s?\$?\s?([+\-−–]?)(\d{1,3}(?:,\d{3})+|\d+)\.(\d{2})(?![\d.])/);
  const unread = (l) => l.match(/(^|\s)(-?)()\$\s?(?=[\d,]*[A-Za-z|])([\dA-Za-z|,]{1,7})\.(\d{2})(?![\d.])/); // the reader mistook a digit for a letter
  lines.forEach((l, i) => {
    const m = amount(l) || unread(l); if (!m) return;
    const v = amount(l) ? toCents(m[4] + '.' + m[5]) : 0, own = shotDate(l.slice(0, m.index), now); let label = clean(own ? own.rest : l.slice(0, m.index));
    if (!words(label)) { const up = lines[i - 1] || ''; label = i && !amount(up) && !shotDate(up, now) ? clean(up) : ''; }
    if (!words(label) || label.includes('$') || label.split(/\s+/).length > 8) return; // an ad or a sentence, not a purchase
    if (SUMMARY.test(label)) { if (v && /balance|you owe|account value/i.test(label)) balances.push({ label, v: /[-−–]/.test(m[2] + m[3]) ? -v : v }); return; }
    if (v || !amount(l)) found.push({ i, raw: label, amt: v, dir: (m[2] + m[3]).includes('+') || /refund|deposit|payroll/i.test(label) ? 'in' : 'out', date: own?.date });
  });
  const heads = lines.map((l, i) => { const d = !amount(l) && shotDate(l, now); return d && !words(d.rest.replace(/\b(pending|posted|at|am|pm)\b/gi, '')) ? { i, date: d.date } : null; }).filter(Boolean), above = found.length && heads.some((h) => h.i < found[0].i);
  const rows = found.map((f, n) => {
    const below = lines.slice(f.i + 1, found[n + 1]?.i ?? f.i + 5), date = f.date || (above ? heads.filter((h) => h.i < f.i).pop()?.date : below.map((l) => shotDate(l, now)?.date).find(Boolean));
    return { acct: 'shot', date: date || isoDay(now), dated: !!date, raw: f.raw, amt: f.amt, dir: f.dir, cat: '', pending: [lines[f.i], ...below].some((l) => /\bpending\b/i.test(l)) };
  });
  const rank = (b) => (/current/i.test(b.label) ? 0 : /available|statement/i.test(b.label) ? 2 : 1), balance = balances.sort((x, y) => rank(x) - rank(y))[0], kind = /credit/i.test(text) ? 'card' : /brokerage|invest|portfolio/i.test(text) ? 'invest' : 'cash';
  if (balance) balance.pending = kind === 'card' ? rows.reduce((t, x) => t + (x.pending ? (x.dir === 'out' ? x.amt : -x.amt) : 0), 0) : 0; // cards leave pending purchases out of the balance
  return { rows, balance, kind, reward: readReward(lines) };
}
// Cash back or points on a rewards screen: the number beside the words, or on the line above or below them. Offers and rates are not balances.
function readReward(lines) {
  const offer = /earn|bonus|offer|up to|%|per \$|\bget\b|redeem \d/i, num = (l) => l.match(/(\$\s?)?(\d{1,3}(?:,\d{3})+|\d+)(\.\d{2})?(?![\d.%])/), bare = (l = '') => /^\$?\s?[\d,]+(\.\d{2})?$/.test(l) && !offer.test(l) && num(l);
  for (const [i, l] of lines.entries()) {
    const word = l.match(/cash ?back|rewards?|\bpoints\b|\bpts\b/i); if (!word || offer.test(l) || l.split(/\s+/).length > 7) continue;
    const m = num(l) || bare(lines[i + 1]) || bare(lines[i - 1]); if (!m) continue;
    const pts = /points|pts/i.test(l) && !m[1]; if (!pts && !m[1] && !m[3]) continue;
    return { label: l, kind: pts ? 'pts' : 'cash', v: pts ? Number(m[2].replace(/,/g, '')) : toCents(m[2] + (m[3] || '')) };
  }
  return null;
}
// A transaction you already have that looks like this one, when either of them was typed by hand or came from a screenshot (bank rows carry acct 'chk', 'card' or 'x-…').
// Money in never matches money out: a payback often has the same amount as the purchase it is for.
const comesIn = (st, t) => t.type === 'back' || groupOf(st, t.spec)?.kind === 'income';
export const twin = (st, d, shot, used = new Set()) => st.txns.find((t) => !used.has(t.id) && t.amt === d.amt && (shot || !t.acct || t.acct === 'shot') && Math.abs(daysBetween(t.date, d.date)) <= 4 && (t.type === 'inv') === (d.type === 'inv') && (t.type === 'inv' || comesIn(st, t) === (d.dir === 'in')));

// Stable key per bank row; the counter keeps identical same-day charges distinct.
export function importKeys(rows) {
  const n = {};
  return rows.map((r) => { const b = `${r.acct}|${r.date}|${r.raw}|${r.amt}|${r.dir}`; n[b] = (n[b] || 0) + 1; return `${b}#${n[b]}`; });
}

// "Debit Card Purchase - TST* THE ANCHOR SP 123" -> "THE ANCHOR SP"
export function merchantKey(raw) {
  return raw.toUpperCase()
    .replace(/^(DEBIT CARD PURCHASE|DIGITAL CARD PURCHASE|WITHDRAWAL FROM|DEPOSIT FROM)\s*-?\s*/, '')
    .replace(/^(TST|SQ|SP|PY|DD|BT|PAR|IC|PP)\s*\*\s*/, '')
    .replace(/[^A-Z' ]+/g, ' ').replace(/\s+/g, ' ').trim()
    .split(' ').slice(0, 3).join(' ');
}

const BLANK_RE = /VENMO|CASH APP|APPLE CASH|ZELLE|CHECK DEPOSIT|MOBILE DEPOSIT/; // descriptions vary per payment: never remembered
export const varies = (raw) => BLANK_RE.test(raw.toUpperCase());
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
  if (own) return withAsk({ ...draft, desc: own.desc, note: own.note || '', ...(specById(st, own.spec) && fitDir(st, row.dir, { type: 'n', spec: own.spec })) }, st);
  if (BLANK_RE.test(R)) return { ...draft, type: row.dir === 'in' && !/DEPOSIT\b(?! FROM)/.test(R) ? 'back' : 'n', note: 'Add what this was for' };
  const rule = st.rules[merchantKey(row.raw)];
  if (rule && (!rule.spec || specById(st, rule.spec))) return withAsk({ ...draft, desc: rule.desc, ...fitDir(st, row.dir, rule) }, st);
  if (/PAYROLL|DIRECT DEP/.test(R)) return { ...draft, spec: sp('Salary'), desc: titleCase(merchantKey(row.raw).replace(/ PAYROLL.*| DIRECT.*/, '')) };
  if (/TREAS/.test(R)) return { ...draft, spec: sp('Other'), desc: 'Tax Refund' };
  return draft;
}
// A remembered type and category, corrected for which way the money went: a refund from a store is not a purchase, and a bill is never a repayment.
export function fitDir(st, dir, { type, spec }) {
  const income = groupOf(st, spec)?.kind === 'income';
  if (dir === 'out' && type === 'back') return { type: 'n', spec: income ? '' : spec || '' };
  if (dir === 'out' && income) return { type: 'n', spec: '' };
  if (dir === 'in' && type === 'n' && spec && !income) return { type: 'back', spec };
  return { type, spec };
}
function withAsk(d, st) { return st.ask[d.desc] ? { ...d, spec: '', note: d.note || 'Pick one' } : d; }

// Remember what the user chose for this merchant.
export function learn(st, row, t) {
  if (varies(row.raw) || t.type === 'inv') return;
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
// The one purchase a payment to you is most likely for, or null: the exact amount, then a shared word, then an even split.
export function likely(st, back, paid) {
  const words = (s) => (s || '').toLowerCase().match(/[a-z]{4,}/g) || [], mine = new Set(words(back.desc)), said = ` ${back.who || ''} ${back.desc || ''} `.toLowerCase(); let best = null;
  for (const p of st.txns) {
    if (!isPurchase(st, p)) continue;
    const days = daysBetween(p.date, back.date), open = p.amt - (paid[p.id] || 0), due = p.owe ? p.owe.amt - (paid[p.id] || 0) : 0; if (days < -3 || days > (due > 0 ? 365 : 60) || open <= 0) continue;
    const waited = due > 0 && (due === back.amt || (p.owe.who.toLowerCase().match(/\p{L}{3,}/gu) || []).some((w) => said.includes(w))); // you marked it as waiting on payback
    const share = back.amt % 100 ? [2, 3, 4, 5].find((k) => Math.abs(p.amt / k - back.amt) <= 2) : 0;
    const rank = waited ? (due === back.amt ? -2 : -1) : open === back.amt ? 0 : open * 1.1 >= back.amt && words(p.desc).some((w) => mine.has(w)) ? 1 : share && open >= back.amt - 2 ? 2 : 3;
    if (rank < 3 && (!best || rank < best.rank || (rank === best.rank && Math.abs(days) < best.days))) best = { p, open, rank, days: Math.abs(days), share: rank === 2 ? share : 0 };
  }
  return best;
}
const VAGUE_RE = /^(venmo|cash app|apple cash|zelle|check|paypal)$/i;
// Everything worth a second look, newest first: [{t, why: 'back'|'vague'|'dup'|'way', other?}]
export function attention(st) {
  const out = [], last = {}, sent = new Set(st.seen.filter((k) => /\|out#\d+$/.test(k)).map((k) => k.replace(/#\d+$/, '')));
  for (const t of [...st.txns].sort((a, b) => a.date.localeCompare(b.date))) {
    if (t.type === 'back' && t.raw && !t.links && !t.ok?.includes('way') && sent.has(`${t.acct}|${t.date}|${t.raw}|${t.amt}|out`)) { out.push({ t, why: 'way' }); continue; }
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
export const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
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
// Ids and colors go straight into the page, so a file with anything else in them is refused.
const plainId = (x) => /^[\w-]+$/.test(x?.id), plainColor = (x) => !x.color || /^#[0-9a-f]{6}$/i.test(x.color);
export const isState = (b) => !!b && typeof b === 'object' && ['groups', 'specs', 'txns', 'seen'].every((k) => Array.isArray(b[k])) && !!b.settings && !!b.rules && !!b.ask
  && [...b.groups, ...b.specs].every((x) => plainId(x) && plainColor(x))
  && b.txns.every((t) => plainId(t) && /^\d{4}-\d\d-\d\d$/.test(t.date) && Number.isInteger(t.amt) && ['n', 'back', 'inv'].includes(t.type));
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
  for (const a of u.accounts || []) { const t = account(st, a.id, a.name, a.kind); for (const k of ['points', 'basis', 'moves']) t[k] = { ...a[k], ...t[k] }; if (a.until) t.until = a.until; if (a.typed) Object.assign(t, { kind: a.kind, typed: a.typed, no: a.no }); if (a.opened) t.opened ||= a.opened; n.accounts = (n.accounts || 0) + 1; }
  for (const id of u.quiet || []) { const s = specById(st, id); if (s) s.quiet = true; }
  if (u.score) st.score = { ...u.score, ...st.score };
  for (const [k, d] of Object.entries(u.places || {})) if (((st.places ||= {})[k] || '') < d) st.places[k] = d;
  for (const r of u.bankRules || []) if (!(st.bankRules ||= []).some((x) => x.match === r.match)) { st.bankRules.push(r); n.rules++; }
  return n;
}

// ---------- net worth ----------
// Card files carry no balance. From one balance you typed, their postings give the exact balance on every other day they cover.
export function rollCard(a, { nos, change }) {
  const days = Object.keys(change).sort(), first = days[0]; if (!first || (a.no && !nos.includes(a.no))) return false; // another card's file
  const from = a.typed >= first ? a.typed : Object.keys(a.points).filter((d) => d >= first).sort()[0]; if (!from) return false; // a gap between the balance and the file
  const base = a.points[from]; a.no = nos[0];
  let v = base; for (const d of days) if (d > from) a.points[d] = v += change[d];
  v = base - (change[from] || 0); for (const d of days.filter((x) => x < from).reverse()) { a.points[d] = v; v -= change[d]; }
  return true;
}
// A balance you typed yourself.
export function setPoint(a, day, v) { a.points[day] = v; if (a.kind === 'card' && !(a.typed > day)) a.typed = day; }
// Credit scores: the usual FICO bands.
export const SCORES = [[300, 'Poor'], [580, 'Fair'], [670, 'Good'], [740, 'Very good'], [800, 'Exceptional']];
export const scoreBand = (n) => SCORES.filter(([from]) => n >= from).pop()[1];
export function account(st, id, name, kind) {
  let a = (st.accounts ||= []).find((x) => x.id === id);
  const typed = { 'cap-': 'cap', 'sch-': 'invest' }[id.slice(0, 4)]; if (!a && typed) { a = st.accounts.find((x) => x.id === typed); if (a) Object.assign(a, { id, name }); } // a balance you typed becomes the imported account
  if (!a) st.accounts.push((a = { id, name, kind, points: {}, basis: {}, moves: {} }));
  return a;
}
// The last real value on or before a day: {date, v} or null. Never estimated.
export function valueAt(points, day) {
  let best = ''; for (const d in points) if (d <= day && d > best) best = d;
  return best ? { date: best, v: points[best] } : null;
}
// Total of the accounts that have any value. null while one of them has none yet for that day.
export function worthAt(accounts, day) {
  const list = accounts.filter((a) => Object.keys(a.points).length); if (!list.length) return null;
  let sum = 0; for (const a of list) { const p = valueAt(a.points, day) || (day <= a.opened && { v: 0 }); if (!p) return null; sum += ['card', 'loan'].includes(a.kind) ? -p.v : p.v; }
  return sum;
}
// How much of your card limits is in use. Accounts without a limit (a loan, or one you have not filled in) are left out.
export function creditUsed(accounts, day) {
  const l = accounts.filter((a) => a.kind === 'card' && a.limit > 0 && valueAt(a.points, day)); if (!l.length) return null;
  const used = l.reduce((s, a) => s + Math.max(0, valueAt(a.points, day).v), 0), limit = l.reduce((s, a) => s + a.limit, 0);
  return { used, limit, frac: used / limit };
}
// Money put into investments up to a day: the broker's own transfer list, then your Invested transactions after that list ends.
export function putIn(st, day) {
  const inv = (st.accounts || []).filter((a) => a.kind === 'invest' && Object.keys(a.moves || {}).length), until = inv.map((a) => a.until || Object.keys(a.moves).sort().pop()).sort()[0] || '';
  let sum = 0; for (const a of inv) for (const [d, v] of Object.entries(a.moves)) if (d <= day && d <= until) sum += v;
  for (const t of st.txns) if (t.type === 'inv' && t.date > until && t.date <= day) sum += t.amt;
  return sum;
}

// ---------- goals and limits ----------
export const addMonths = (ym, n) => { const d = new Date(+ym.slice(0, 4), +ym.slice(5, 7) - 1 + n, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
export const LIMIT_RULES = { fixed: 'My own amount', usual: 'My usual', less10: '10% less than usual', last: 'No more than last month', lastyear: 'Same month last year', best: 'My best recent month' };
export const EARN_RULES = { fixed: 'My own amount', usual: 'My usual', more10: '10% more than usual', last: 'At least last month', lastyear: 'Same month last year', best: 'My best recent month' };
const net = (t) => (t.type === 'back' ? -t.amt : t.amt);
export const specTotal = (list, spec, prefix, to = '9') => list.reduce((a, t) => a + (t.spec === spec && t.date.startsWith(prefix) && t.date <= to ? net(t) : 0), 0);
// What a rule comes to for a month. list is flow().list. "Usual" is the average of the six full months before it.
export function ruleAmount(list, spec, rule, ym, income) {
  const first = list.reduce((a, t) => (t.date < a ? t.date : a), '9').slice(0, 7), six = [1, 2, 3, 4, 5, 6].map((n) => addMonths(ym, -n)).filter((m) => m >= first).map((m) => specTotal(list, spec, m));
  const usual = six.length ? six.reduce((a, b) => a + b, 0) / six.length : 0, some = six.filter((v) => v > 0);
  return Math.max(0, Math.round({ usual, less10: usual * 0.9, more10: usual * 1.1, last: specTotal(list, spec, addMonths(ym, -1)), lastyear: specTotal(list, spec, addMonths(ym, -12)), best: some.length ? (income ? Math.max(...some) : Math.min(...some)) : 0 }[rule] || 0));
}
// How a limit or income goal is going today: {used, amt, frac (of the period gone), state}.
export function targetStatus(list, t, now, income) {
  const year = t.per === 'year', prefix = now.slice(0, year ? 4 : 7), used = specTotal(list, t.spec, prefix, now), amt = t.rule === 'fixed' || year ? t.amt || 0 : ruleAmount(list, t.spec, t.rule, prefix, income);
  const [y, m, d] = now.split('-').map(Number), frac = year ? (daysBetween(`${y}-01-01`, now) + 1) / (daysBetween(`${y}-01-01`, `${y + 1}-01-01`)) : d / new Date(y, m, 0).getDate();
  const pace = amt * frac, state = income ? (used >= amt ? 'done' : used >= pace * 0.95 ? 'on' : 'behind') : used > amt ? 'over' : used > pace * 1.1 ? 'fast' : 'on';
  return { used, amt, frac, state };
}
// What a savings goal follows: a typed total, one account, all cash, all investments, or everything.
export function goalValue(st, g, day) {
  if (g.track === 'manual') return (g.adds || []).reduce((a, x) => a + (x.date <= day ? x.amt : 0), 0);
  const all = st.accounts || []; return worthAt(g.track === 'all' ? all : ['cash', 'invest'].includes(g.track) ? all.filter((a) => a.kind === g.track) : all.filter((a) => a.id === g.track), day);
}
// {now, frac, state: 'done'|'new'|'ahead'|'on'|'behind'|'open'|'nodata', perMonth needed, finish date at your pace}
export function goalStatus(st, g, today) {
  const now = goalValue(st, g, today); if (now === null) return { now: 0, frac: 0, state: 'nodata' };
  const days = daysBetween(g.start.date, today), gained = now - g.start.v, left = g.target - now, r = { now, frac: Math.max(0, Math.min(1, now / g.target)) };
  if (left <= 0) return { ...r, state: 'done' };
  if (g.by) r.perMonth = Math.round(left / Math.max(1, daysBetween(today, g.by) / 30.4));
  if (days < 14) return { ...r, state: 'new' }; // too soon to judge a pace
  if (gained > 0 && (left / gained) * days < 365 * 50) { const [y, m, d] = today.split('-').map(Number); r.finish = isoDay(new Date(y, m - 1, d + Math.ceil((left / gained) * days))); }
  if (!g.by) return { ...r, state: 'open' };
  const due = (g.target - g.start.v) * Math.min(1, days / Math.max(1, daysBetween(g.start.date, g.by)));
  return { ...r, state: gained >= due * 1.05 ? 'ahead' : gained >= due * 0.95 ? 'on' : 'behind' };
}

// ---------- looking ahead and looking back ----------
export const addDays = (d, n) => { const [y, m, x] = d.split('-').map(Number); return isoDay(new Date(y, m - 1, x + n)); };
export const monday = (d) => addDays(d, -((new Date(d + 'T12:00').getDay() + 6) % 7));
const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
const isSpend = (st, t) => t.type !== 'inv' && !!t.spec && !!groupOf(st, t.spec) && groupOf(st, t.spec).kind !== 'income';
const named = (st, t) => t.type === 'n' && isSpend(st, t) && !specById(st, t.spec).quiet; // purchases that may be called out by name
const billNames = (reps) => new Set(reps.filter((r) => r.as === 'bill' || r.as === 'sub').map((r) => r.desc));
// Every repeat still to come up to a day, following each rhythm: [{r, date}].
export function upcoming(reps, until) {
  return reps.filter((r) => r.as !== 'ask' && !r.stopped).flatMap((r) => { const out = []; for (let d = r.next; d <= until; d = nextDate(d, r.every)) out.push({ r, date: d }); return out; }).sort((a, b) => a.date.localeCompare(b.date));
}
const total = (due, pay) => due.reduce((a, x) => a + ((x.r.as === 'pay') === pay ? x.r.amt : 0), 0);
// Where this month is heading: what already happened + bills and paydays still due + your usual everyday spending for the days left.
// daily: the middle one of your last six full months, bills left out, so a single big month does not steer it.
export function forecast(st, list, reps, now, ahead = 0) {
  const ym = now.slice(0, 7), days = (m) => new Date(+m.slice(0, 4), +m.slice(5, 7), 0).getDate(), skip = billNames(reps), first = list.reduce((a, t) => (t.date < a ? t.date : a), '9').slice(0, 7);
  const past = [1, 2, 3, 4, 5, 6].map((n) => addMonths(ym, -n)).filter((m) => m >= first), everyday = (m) => list.reduce((a, t) => a + (t.date.startsWith(m) && isSpend(st, t) && !skip.has(t.desc) ? net(t) : 0), 0) / days(m);
  const daily = past.length ? Math.max(0, median(past.map(everyday))) : 0, s = summarize(st, list.filter((t) => t.date.startsWith(ym) && t.date <= now));
  const newest = list.reduce((a, t) => (t.date <= now && t.date > a ? t.date : a), ''), known = newest.startsWith(ym) ? +newest.slice(8) : 0; // days after your newest transaction are not known yet
  const all = upcoming(reps, addMonths(ym, ahead) + '-31'), due = all.filter((x) => x.date.slice(0, 7) <= ym), rest = Math.round(daily * (days(ym) - known)), bills = total(due, false), pay = total(due, true);
  const spendEnd = s.spending + bills + rest, incomeEnd = s.income + pay;
  const later = Array.from({ length: ahead }, (_, i) => { const m = addMonths(ym, i + 1), d = all.filter((x) => x.date.startsWith(m)), spending = total(d, false) + Math.round(daily * days(m)), income = total(d, true); return { m, income, spending, savings: income - spending, bills: total(d, false) }; });
  return { spent: s.spending, income: s.income, bills, pay, rest, daily: Math.round(daily), due, spendEnd, incomeEnd, saveEnd: incomeEnd - spendEnd, later };
}
// What is left of this month's income once bills still due and the savings goal are set aside, and per day.
export function safeToSpend(f, goal, now) {
  const left = f.incomeEnd - f.spent - f.bills - goal, days = new Date(+now.slice(0, 4), +now.slice(5, 7), 0).getDate() - +now.slice(8) + 1;
  return { left, days, perDay: Math.max(0, Math.round(left / days)) };
}
// One Monday to Sunday week, against the eight weeks before it.
export function recap(st, list, reps, from) {
  const skip = billNames(reps), first = list.reduce((a, t) => (t.date < a ? t.date : a), '9'), week = (a) => { const b = addDays(a, 6); return list.filter((t) => t.date >= a && t.date <= b); };
  const sum = (l, f = () => true) => l.reduce((a, t) => a + (isSpend(st, t) && f(t) ? net(t) : 0), 0), now = week(from), before = Array.from({ length: 8 }, (_, i) => addDays(from, -7 * (i + 1))).filter((d) => d >= first).map(week);
  const cats = [...new Set([now, ...before].flat().filter((t) => isSpend(st, t) && !specById(st, t.spec).quiet).map((t) => t.spec))].map((id) => { const f = (t) => t.spec === id && !skip.has(t.desc); return { id, v: sum(now, f), usual: Math.round(mean(before.map((w) => sum(w, f)))) }; }); // monthly bills would look like a quiet week three times out of four
  const buys = now.filter((t) => named(st, t)), days = Array.from({ length: 7 }, (_, i) => { const date = addDays(from, i), l = now.filter((t) => t.date === date); return { date, v: sum(l), quiet: !l.some((t) => t.type === 'n' && isSpend(st, t) && !skip.has(t.desc)) }; });
  return { from, to: addDays(from, 6), spent: sum(now), usual: Math.round(mean(before.map((w) => sum(w)))), n: buys.length, days, cats: cats.sort((a, b) => b.v - b.usual - (a.v - a.usual)),
    top: buys.filter((t) => !skip.has(t.desc)).sort((a, b) => b.amt - a.amt).slice(0, 3), bills: now.filter((t) => t.type === 'n' && skip.has(t.desc) && isSpend(st, t)),
    income: now.reduce((a, t) => a + (t.type === 'n' && groupOf(st, t.spec)?.kind === 'income' ? t.amt : 0), 0),
    back: st.txns.reduce((a, t) => a + (t.type === 'back' && t.date >= from && t.date <= addDays(from, 6) ? t.amt : 0), 0) };
}
// One month ('2026-11') or year ('2026'), against the one before it up to the same day.
export function review(st, list, reps, p, now) {
  const year = p.length === 4, end = year ? p + '-12-31' : addDays(addMonths(p, 1) + '-01', -1), to = end < now ? end : now, partial = to < end, l = list.filter((t) => t.date.startsWith(p) && t.date <= to); if (!l.length) return null;
  const q = year ? String(p - 1) : addMonths(p, -1), qTo = partial ? q + to.slice(p.length) : q + '-99', first = list.reduce((a, t) => (t.date < a ? t.date : a), '9');
  const was = first <= addDays(q + (year ? '-01-01' : '-01'), year ? 31 : 7) ? summarize(st, list.filter((t) => t.date.startsWith(q) && t.date <= qTo)) : null; // no comparison with a period you only partly tracked
  const s = summarize(st, l), skip = billNames(reps), buys = l.filter((t) => named(st, t) && !skip.has(t.desc)), count = {}; for (const t of buys) count[t.desc] = (count[t.desc] || 0) + 1;
  const cats = st.specs.filter((x) => !x.quiet && groupOf(st, x.id)?.kind !== 'income').map((x) => ({ id: x.id, v: s.bySpec[x.id] || 0, was: was?.bySpec[x.id] || 0 })).filter((x) => x.v > 0 || x.was > 0).sort((x, y) => y.v - x.v);
  const parts = year ? Array.from({ length: 12 }, (_, i) => { const m = `${p}-${String(i + 1).padStart(2, '0')}`; return [m + '-01', m + '-31']; }) : [1, 8, 15, 22, 29].map((d) => [`${p}-${String(d).padStart(2, '0')}`, `${p}-${String(d === 29 ? 31 : d + 6).padStart(2, '0')}`]).filter(([d]) => d <= end);
  const bars = parts.map(([from, till]) => ({ from, till: till < end ? till : end, ...summarize(st, l.filter((t) => t.date >= from && t.date <= till)) }));
  const done = year ? bars.filter((b) => b.from.slice(0, 7) < now.slice(0, 7) && b.from >= first.slice(0, 7)).sort((x, y) => y.savings - x.savings) : [];
  return { p, from: year ? p + '-01-01' : p + '-01', to, partial, s, was, cats, bars, n: buys.length, top: [...buys].sort((x, y) => y.amt - x.amt).slice(0, 5), often: Object.entries(count).sort((x, y) => y[1] - x[1]).slice(0, 5), best: done[0], worst: done.length > 1 ? done[done.length - 1] : undefined };
}
// Days this month without a purchase, bills aside, up to your newest transaction.
export function noSpend(st, list, reps, now) {
  const skip = billNames(reps), ym = now.slice(0, 7), newest = list.reduce((a, t) => (t.date <= now && t.date > a ? t.date : a), ''), spent = new Set(list.filter((t) => t.type === 'n' && isSpend(st, t) && !skip.has(t.desc)).map((t) => t.date));
  const days = []; for (let d = ym + '-01'; d <= newest; d = addDays(d, 1)) days.push({ date: d, free: !spent.has(d) });
  let run = 0, best = 0; for (const d of days) { run = d.free ? run + 1 : 0; best = Math.max(best, run); }
  const since = list.reduce((a, t) => (t.date < a ? t.date : a), '9'), all = []; for (let d = newest; d && d >= since && all.length < 400; d = addDays(d, -1)) all.unshift({ date: d, free: !spent.has(d) });
  return { days, all, free: days.filter((d) => d.free).length, best };
}
// Purchases on this date in earlier years, or the nearest day within three when there were none.
export function onThisDay(st, list, now) {
  const out = [], l = list.filter((t) => named(st, t)), first = l.reduce((a, t) => (t.date < a ? t.date : a), '9');
  for (let y = +now.slice(0, 4) - 1; y >= +first.slice(0, 4); y--) for (const off of [0, -1, 1, -2, 2, -3, 3]) {
    const d = addDays(y + now.slice(4), off), hit = l.filter((t) => t.date === d).sort((a, b) => b.amt - a.amt); if (hit.length) { out.push({ date: d, off, items: hit.slice(0, 3) }); break; }
  }
  return out;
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

// Collapse same-description charges on the same or next day ("The Anchor x5").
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

// What changed since a moment (ms): transactions added, paydays in, bills that never showed up, limits passed, net worth.
export function whatsNew(st, list, reps, targets, at, now = isoDay()) {
  const day = isoDay(new Date(at)), added = (t) => { const ms = parseInt(t.id.slice(1, 9), 36); return t.id.length > 11 && ms > at && ms <= Date.now(); }; // ids carry the time they were made
  const fresh = st.txns.filter(added), ids = new Set(fresh.map((t) => t.id)), before = list.filter((t) => !ids.has(t.id));
  const over = (l, t) => targetStatus(l, t, now, false).state === 'over', was = worthAt(st.accounts || [], day), is = worthAt(st.accounts || [], now);
  return {
    fresh, spent: fresh.reduce((a, t) => a + (t.type === 'n' && isSpend(st, t) ? t.amt : 0), 0),
    paid: reps.filter((r) => r.as === 'pay' && ids.has(r.last.id)).map((r) => r.last),
    late: reps.filter((r) => r.as !== 'pay' && r.as !== 'ask' && !r.stopped && r.next >= day && r.next < now),
    over: targets.filter((t) => groupOf(st, t.spec) && groupOf(st, t.spec).kind !== 'income' && over(list, t) && !over(before, t)),
    worth: was !== null && is !== null ? is - was : 0,
  };
}

// The transactions as a spreadsheet. Text a spreadsheet would run as a formula is kept as text.
export function toCsv(st, txns, paid = {}) {
  const cell = (v) => { let x = String(v ?? ''); if (typeof v === 'string' && /^[=+\-@\t\r]/.test(x)) x = "'" + x; return /[",\n\r]/.test(x) ? `"${x.replace(/"/g, '""')}"` : x; };
  const name = new Map(st.txns.map((t) => [t.id, t.desc])), kinds = { n: 'Regular', back: 'Repayment', inv: 'Invested' };
  const rows = txns.map((t) => {
    const g = groupOf(st, t.spec), plus = t.type === 'back' || g?.kind === 'income', c = (v) => Number((v / 100).toFixed(2));
    return [t.date, t.desc, kinds[t.type], specById(st, t.spec)?.name || '', t.type === 'inv' ? '' : g?.name || '', c(plus ? t.amt : -t.amt), paid[t.id] ? c(paid[t.id]) : '', (t.links || []).map((l) => name.get(l.id)).filter(Boolean).join('; '), (st.trips || []).find((x) => x.id === t.trip)?.name || '', t.raw || ''];
  });
  return [['Date', 'Description', 'Type', 'Category', 'Group', 'Amount', 'Paid back to you', 'Repayment for', 'Trip', 'Bank text'], ...rows].map((x) => x.map(cell).join(',')).join('\r\n');
}

// Purchases you marked as waiting on payback, with what is still missing. A matched repayment lowers it, and it drops off at zero.
export const owedToYou = (st, paid) => st.txns.filter((t) => t.owe && isPurchase(st, t)).map((t) => ({ t, who: t.owe.who, left: Math.min(t.amt, t.owe.amt) - (paid[t.id] || 0) })).filter((x) => x.left > 0).sort((a, b) => a.t.date.localeCompare(b.t.date));

// Your cash for the next n days: paychecks in, bills out, and card spending out on the day the card is paid.
// shortcut: every card is paid off in full on the same day; split them once a second card's payments are in the data.
export function lowestAhead(st, list, reps, now, n = 30) {
  const cash = (st.accounts || []).filter((a) => a.kind === 'cash').map((a) => valueAt(a.points, now)).filter(Boolean); if (!cash.length) return null;
  const cards = (st.accounts || []).filter((a) => a.kind === 'card'), end = addDays(now, n), { daily } = forecast(st, list, reps, now);
  const pays = [...new Set(st.seen.filter((k) => /^card\|.*(PYMT|PAYMENT).*\|in#/i.test(k)).map((k) => k.split('|')[1]))].sort().slice(-7), gap = pays.length > 2 ? median(pays.slice(1).map((d, i) => daysBetween(pays[i], d))) : 0;
  let next = gap ? pays[pays.length - 1] : ''; while (gap && next <= now) next = addDays(next, gap);
  let v = cash.reduce((a, p) => a + p.v, 0), owed = cards.reduce((a, c) => a + (valueAt(c.points, now)?.v || 0), 0);
  const due = upcoming(reps, end).filter((x) => x.r.as !== 'pay' || x.date > now), days = [{ date: now, v, why: [] }];
  if (!gap) { v -= owed; owed = 0; } // no payments seen yet: count what you owe as gone, so the guess is on the careful side
  for (let i = 1; i <= n; i++) {
    const date = addDays(now, i), why = [];
    for (const x of due) if (x.date === date || (i === 1 && x.date <= now)) { // a late bill could land any day
      if (x.r.as === 'pay') v += x.r.amt; else if (gap && x.r.last.acct === 'card') owed += x.r.amt; else v -= x.r.amt;
      why.push({ name: x.r.desc, amt: x.r.as === 'pay' ? x.r.amt : -x.r.amt, r: x.r, card: x.r.as !== 'pay' && !!gap && x.r.last.acct === 'card' });
    }
    if (gap) owed += daily; else v -= daily;
    if (date === next) { v -= owed; why.push({ name: 'Card payment', amt: -owed }); owed = 0; next = addDays(next, gap); }
    days.push({ date, v, why });
  }
  return { days, low: days.slice(1).reduce((a, d) => (d.v < a.v ? d : a)), daily, cards: !!gap };
}

// What made a month or year different from usual. others: the periods to average; cut: only days up to this one (for a period still running).
export function whyDifferent(st, list, cur, others, cut = '') {
  if (!others.length) return null;
  const at = cur.length + 1, sum = (p) => { const by = {}; for (const t of list) if (t.date.startsWith(p) && (!cut || t.date.slice(at) <= cut) && isSpend(st, t)) by[t.spec] = (by[t.spec] || 0) + net(t); return by; };
  const mine = sum(cur), past = others.map(sum), top = {};
  for (const t of list) if (t.type === 'n' && t.date.startsWith(cur) && (!cut || t.date.slice(at) <= cut) && t.amt > (top[t.spec]?.amt || 0)) top[t.spec] = t;
  const rows = [...new Set([mine, ...past].flatMap(Object.keys))].map((id) => { const v = mine[id] || 0, usual = Math.round(past.reduce((a, b) => a + (b[id] || 0), 0) / past.length); return { id, v, usual, d: v - usual, top: top[id] }; }).filter((x) => x.d).sort((a, b) => Math.abs(b.d) - Math.abs(a.d));
  return { rows, d: rows.reduce((a, x) => a + x.d, 0) };
}

// One trip: its purchases, what they cost you after repayments, and what else you bought on those days (regular bills left out).
export function tripSum(st, paid, reps, trip) {
  const mine = st.txns.filter((t) => t.trip === trip.id && isPurchase(st, t)), share = (t) => t.amt - (paid[t.id] || 0), by = {}, bills = new Set(reps.filter((r) => ['bill', 'sub'].includes(r.as)).map((r) => r.desc));
  for (const t of mine) by[t.spec] = (by[t.spec] || 0) + share(t);
  const total = mine.reduce((a, t) => a + share(t), 0), days = daysBetween(trip.from, trip.to) + 1;
  return { mine, total, days, perDay: total / days, by: Object.entries(by).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]), more: st.txns.filter((t) => !t.trip && t.date >= trip.from && t.date <= trip.to && isPurchase(st, t) && !bills.has(t.desc)) };
}

// A cash back or points balance today, and what it is worth: nothing is guessed for points until you say what 100 are worth.
export function rewardNow(r, day) {
  const p = valueAt(r.points, day); if (!p) return null;
  return { ...p, worth: r.kind === 'cash' ? p.v : r.per ? Math.round((p.v / 100) * r.per) : null };
}
