// Run: node --test test/   (fixtures are made up; never put real data in this repo)
import test from 'node:test';
import assert from 'node:assert/strict';
import { tripSum, rewardNow, owedToYou, lowestAhead, whyDifferent, toCsv, whatsNew, likely, mergeVenmo, venmoFor, fitDir, readShot, twin, review, creditUsed, rollCard, setPoint, scoreBand, defaultState, parseBankCsv, importKeys, classify, learn, merchantKey, summarize, didYouMean, groupNights, toCents, slug, flow, suggest, attention, applyUpdate, isState, isoDay, repeats, nextDate, sources, readCsv, readRows, toDate, valueAt, worthAt, putIn, ruleAmount, targetStatus, goalStatus, account, addDays, monday, upcoming, forecast, safeToSpend, recap, noSpend, onThisDay } from '../js/core.js';

const CHK = `Account Number,Transaction Description,Transaction Date,Transaction Type,Transaction Amount,Balance
1111,Deposit from ACME CO PAYROLL,12/18/26,Credit,1000.50,2000
1111,Withdrawal from CAPITAL ONE CRCARDPMT,12/11/26,Debit,300,1000
1111,Withdrawal from SCHWAB BROKERAGE MONEYLINK,12/10/26,Debit,500,1300
1111,Deposit from VENMO CASHOUT,12/09/26,Credit,40,1800
1111,Deposit from Example Savings XXXXXX0000,12/08/26,Credit,100,1760
1111,Monthly Interest Paid,11/30/26,Credit,0.15,1660`;
const CARD = `Transaction Date,Posted Date,Card No.,Description,Category,Debit,Credit
2026-12-12,2026-12-13,9999,TST*THE PUB 42,Dining,20.00,
2026-12-12,2026-12-13,9999,TST*THE PUB 42,Dining,20.00,
2026-12-13,2026-12-14,9999,CAPITAL ONE AUTOPAY PYMT,Payment/Credit,,300.00
2026-12-14,2026-12-15,9999,SHOE STORE,Merchandise,,15.00`;

test('parses both Capital One formats', () => {
  const c = parseBankCsv(CHK), k = parseBankCsv(CARD);
  assert.equal(c[0].date, '2026-12-18'); assert.equal(c[0].amt, 100050); assert.equal(c[0].dir, 'in');
  assert.equal(k[0].amt, 2000); assert.equal(k[3].dir, 'in');
  assert.throws(() => parseBankCsv('a,b\n1,2'));
});

test('identical same-day charges get distinct keys', () => {
  const keys = importKeys(parseBankCsv(CARD));
  assert.notEqual(keys[0], keys[1]);
});

test('classify: skips payments, tracks investments, blanks Venmo, follows your own rules', () => {
  const st = defaultState(); st.bankRules = [{ match: 'Example Savings', desc: 'From Family', note: 'Gift?' }]; st.ask['From Family'] = [slug('Gift Received')]; const c = parseBankCsv(CHK); const k = parseBankCsv(CARD);
  assert.ok(classify(c[1], st).skip); assert.ok(classify(k[2], st).skip);
  assert.deepEqual([classify(c[2], st).type, classify(c[2], st).amt], ['inv', 50000]);
  const v = classify(c[3], st); assert.equal(v.desc, ''); assert.equal(v.type, 'back');
  assert.equal(classify(c[4], st).spec, ''); assert.equal(classify(c[4], st).desc, 'From Family');
  assert.equal(classify(c[5], st).spec, slug('Investment Income'));
  assert.equal(classify(c[0], st).spec, slug('Salary'));
  assert.equal(classify(k[3], st).type, 'back');
});

test('learn then classify uses the remembered label; Venmo never learned', () => {
  const st = defaultState(); const k = parseBankCsv(CARD); const c = parseBankCsv(CHK);
  learn(st, k[0], { desc: 'The Pub', spec: slug('Going Out (Drinks)'), type: 'n' });
  assert.equal(classify(k[1], st).desc, 'The Pub');
  learn(st, c[3], { desc: 'pizza', spec: slug('Dining'), type: 'back' });
  assert.equal(classify(c[3], st).desc, '');
  assert.equal(merchantKey('Debit Card Purchase - TST* THE ANCHOR SP 123'), 'THE ANCHOR SP');
});

test('summarize: repayments reduce spending, not income', () => {
  const st = defaultState();
  const t = (spec, amt, type = 'n') => ({ date: '2026-01-05', spec: spec && slug(spec), amt, type, desc: 'x' });
  const r = summarize(st, [t('Salary', 100000), t('Housing', 40000), t('Dining', 10000), t('Dining', 3000, 'back'), t(null, 1000, 'back'), { ...t(null, 20000, 'inv') }]);
  assert.equal(r.income, 100000);
  assert.equal(r.bySpec[slug('Dining')], 7000);
  assert.equal(r.spending, 40000 + 7000 - 1000);
  assert.equal(r.savings, 100000 - 46000);
  assert.equal(r.discretionary, 60000);
  assert.equal(r.invested, 20000);
});

test('didYouMean and groupNights', () => {
  assert.equal(didYouMean('Crunchy roll', ['Crunchyroll', 'Chick-fil-A']), 'Crunchyroll');
  assert.equal(didYouMean('Crunchyroll', ['Crunchyroll']), null);
  assert.equal(didYouMean('Bar', ['Bar Q']), null);
  const g = groupNights([{ desc: 'Pub', spec: 'a', type: 'n', amt: 1, date: '2026-01-02' }, { desc: 'Pub', spec: 'a', type: 'n', amt: 2, date: '2026-01-01' }, { desc: 'Pub', spec: 'a', type: 'n', amt: 3, date: '2025-12-20' }]);
  assert.deepEqual(g.map((x) => x.amt), [3, 3]);
  assert.equal(toCents(' $ 1,165.00 '), 116500);
});

const buy = (id, date, spec, amt, desc = id) => ({ id, date, spec: slug(spec), amt, desc, type: 'n' });
const back = (id, date, amt, more = {}) => ({ id, date, spec: null, amt, desc: 'Venmo', type: 'back', ...more });

test('a matched repayment counts in the purchase month and category', () => {
  const st = defaultState();
  st.txns = [buy('dinner', '2026-10-30', 'Dining', 12000), back('r', '2026-11-04', 6000, { links: [{ id: 'dinner', amt: 6000 }] })];
  const { list, paid } = flow(st), oct = summarize(st, list.filter((t) => t.date.startsWith('2026-10'))), nov = list.filter((t) => t.date.startsWith('2026-11'));
  assert.equal(oct.bySpec[slug('Dining')], 6000); assert.equal(oct.spending, 6000); assert.equal(nov.length, 0); assert.equal(paid.dinner, 6000);
});

test('one repayment over several purchases, several over one, extra becomes credit', () => {
  const st = defaultState();
  st.txns = [buy('a', '2026-10-01', 'Dining', 1000), buy('b', '2026-10-02', 'Shopping', 2000),
    back('r1', '2026-10-05', 2500, { links: [{ id: 'a', amt: 1000 }, { id: 'b', amt: 1500 }] }), back('r2', '2026-10-06', 900, { links: [{ id: 'b', amt: 900 }] })];
  const { list, paid, credit } = flow(st), r = summarize(st, list);
  assert.deepEqual(paid, { a: 1000, b: 2000 }); assert.deepEqual(credit, { r2: 400 }); assert.equal(r.spending, 0); assert.equal(r.unassigned, 0);
});

test('unmatched repayments, credits, chosen months and deleted purchases', () => {
  const st = defaultState();
  st.txns = [back('u', '2026-11-01', 100), back('c', '2026-11-01', 200, { credit: true }), back('m', '2026-11-01', 300, { spec: slug('Dining'), on: '2026-09' }), back('gone', '2026-11-02', 400, { links: [{ id: 'nope', amt: 400 }] })];
  const { list, credit } = flow(st);
  assert.equal(summarize(st, list).unassigned, 500); assert.deepEqual(credit, { c: 200 });
  assert.equal(list.find((t) => t.id === 'm').date, '2026-09-01');
  assert.deepEqual(attention(st).map((x) => x.t.id).sort(), ['gone', 'u']);
});

test('suggestions put exact shares first and skip repaid purchases', () => {
  const st = defaultState();
  st.txns = [buy('big', '2026-11-03', 'Dining', 9900), buy('half', '2026-10-20', 'Dining', 8000), buy('done', '2026-11-03', 'Dining', 4000), buy('old', '2026-01-01', 'Dining', 8000)];
  assert.deepEqual(suggest(st, back('r', '2026-11-04', 4000), { done: 4000 }).map((x) => [x.p.id, x.share]), [['half', 2], ['big', 0]]);
});

test('attention finds vague names and possible duplicates until marked fine', () => {
  const st = defaultState();
  st.txns = [buy('v', '2026-11-01', 'Dining', 500, 'Venmo'), buy('d1', '2026-11-03', 'Dining', 700, 'Pub'), buy('d2', '2026-11-04', 'Dining', 700, 'Pub')];
  assert.deepEqual(attention(st).map((x) => [x.t.id, x.why]), [['d2', 'dup'], ['v', 'vague']]);
  st.txns[0].ok = ['vague']; st.txns[2].ok = ['dup']; assert.equal(attention(st).length, 0);
});

test('update files apply once and reject bad data', () => {
  const st = defaultState(); st.txns = [back('r', '2026-11-04', 500)];
  const u = { add: [buy('n1', '2026-11-01', 'Dining', 500)], match: [{ back: 'r', links: [{ id: 'n1', amt: 500 }] }], bankRules: [{ match: 'X', desc: 'Y' }] };
  assert.deepEqual(applyUpdate(st, structuredClone(u)), { added: 1, matched: 1, rules: 1, skipped: 0 });
  assert.deepEqual(applyUpdate(st, structuredClone(u)), { added: 0, matched: 0, rules: 0, skipped: 2 });
  assert.throws(() => applyUpdate(st, { add: [{ id: 'z', date: 'soon', amt: 1, type: 'n' }] }));
  assert.ok(isState(st)); assert.ok(!isState({ txns: [] })); assert.ok(!isState(null));
});

test('isoDay is the local day, even late in the evening', () => {
  assert.equal(isoDay(new Date(2026, 11, 21, 23, 30)), '2026-12-21');
});

test('bills: rhythm, price rise, stopped, came back, asked', () => {
  const st = defaultState(); let n = 0;
  const add = (desc, spec, amt, ...dates) => dates.forEach((date) => st.txns.push({ id: 'x' + n++, date, spec, desc, amt, type: 'n' }));
  add('Stream', 's_subscriptions', 800, '2026-08-17', '2026-09-17', '2026-10-17'); add('Stream', 's_subscriptions', 1000, '2026-11-17');
  add('Rent', 's_housing', 110000, '2026-08-31', '2026-09-30', '2026-10-31');
  add('Gym', 's_health', 1000, '2026-09-17', '2026-10-19', '2026-11-17'); add('Gym', 's_health', 4900, '2026-11-02');
  add('App', 's_subscriptions', 500, '2026-03-01', '2026-04-01', '2026-05-01', '2026-11-20');
  add('Store', 's_groceries', 3000, '2026-11-01'); add('Store', 's_groceries', 9000, '2026-11-09'); add('Store', 's_groceries', 500, '2026-11-12');
  add('Job', 's_salary', 120000, '2026-11-06', '2026-11-20', '2026-12-04'); add('Coffee', 's_dining', 400, '2026-12-12');
  const r = Object.fromEntries(repeats(st, '2026-12-12').map((x) => [x.desc, x]));
  assert.deepEqual(Object.keys(r).sort(), ['App', 'Gym', 'Job', 'Rent', 'Stream']);
  assert.deepEqual([r.Stream.as, r.Stream.was, r.Stream.next, r.Stream.flags], ['sub', 800, '2026-12-17', ['price']]);
  assert.deepEqual([r.Rent.as, r.Rent.next, r.Rent.flags], ['bill', '2026-11-30', ['stopped']]);
  assert.deepEqual([r.Gym.as, r.Gym.amt, r.App.flags, r.Job.as, r.Job.next], ['ask', 1000, ['returned'], 'pay', '2026-12-18']);
  st.bills = { Gym: 'no' }; assert.ok(!repeats(st, '2026-12-12').some((x) => x.desc === 'Gym'));
  assert.equal(nextDate('2026-01-31', 'month'), '2026-02-28');
});
test('money sources always equal groups plus savings', () => {
  const st = defaultState(), T = (spec, amt, type = 'n') => ({ id: 'q' + spec + amt, date: '2026-01-01', spec, desc: 'x', amt, type });
  for (const list of [[T('s_salary', 1000), T('s_housing', 300)], [T('s_salary', 100), T('s_housing', 900), T(null, 50, 'back')], [T('s_salary', 100), T('s_dining', 40, 'back'), T('s_housing', 10)]]) {
    const s = summarize(st, list), sum = (a) => a.reduce((x, y) => x + y, 0);
    assert.equal(sum(sources(st, s).map((x) => x.v)), Math.max(0, s.necessary) + Math.max(0, s.nonessential) + Math.max(0, s.savings));
  }
});
test('an update can correct an earlier match once', () => {
  const st = defaultState(); st.txns = [{ id: 'p', date: '2026-01-01', spec: 's_dining', desc: 'a', amt: 500, type: 'n' }, { id: 'b', date: '2026-01-02', spec: null, desc: 'b', amt: 500, type: 'back', links: [{ id: 'p', amt: 100 }] }];
  const m = { back: 'b', links: [{ id: 'p', amt: 500 }] };
  assert.equal(applyUpdate(st, { match: [m] }).matched, 0); assert.equal(applyUpdate(st, { match: [{ ...m, replace: true }] }).matched, 1); assert.equal(applyUpdate(st, { match: [{ ...m, replace: true }] }).matched, 0);
});

test('readCsv recognises bank, broker and unknown files', () => {
  const chk = readCsv('Account Number,Transaction Description,Transaction Date,Transaction Type,Transaction Amount,Balance\n0011,B,12/18/26,Debit,5,95\n0011,A,12/18/26,Credit,100,100\n0011,Z,12/01/26,Debit,1,0', 'x.csv');
  assert.deepEqual([chk.kind, chk.balances.id, chk.balances.points], ['txns', 'cap-0011', { '2026-12-01': 0, '2026-12-18': 9500 }]);
  const pos = readCsv('"Positions for account Roth IRA ...123 as of 11:20 PM ET, 2026/12/20"\n\n"Symbol","Mkt Val (Market Value)","Cost Basis"\n"A","$1.00","$1.00"\n"Positions Total","$5,000.25","$4,000.50"', 'x.csv');
  assert.deepEqual(pos, { kind: 'positions', id: 'sch-123', name: 'Roth IRA', date: '2026-12-20', v: 500025, basis: 400050 });
  const H = '"Date","Action","Symbol","Description","Quantity","Price","Fees & Comm","Amount"\n"12/18/2026","Buy","A","A","1","","","-$5.00"\n"01/17/2023 as of 01/15/2023","MoneyLink Transfer","","T","","","","$900.00"';
  const mv = readCsv(H, 'Roth_IRA_XXX123_Transactions_1.csv'); assert.deepEqual([mv.id, mv.moves, mv.until], ['sch-123', { '2023-01-17': 90000 }, '2026-12-18']);
  assert.throws(() => readCsv(H, 'renamed.csv'), /file name/);
  const csv = 'Posted Date,Payee,Amount\n01/05/2026,Cafe,-4.50\n01/06/2026,Pay,100.00\nTotal,,5', un = readCsv(csv, 'b.csv');
  assert.deepEqual([un.kind, un.guess.date, un.guess.desc, un.guess.amt], ['unknown', 0, 1, 2]);
  const again = readCsv(csv, 'b.csv', { [un.sig]: { ...un.guess, name: 'My Bank' } });
  assert.deepEqual(again.rows.map((r) => [r.date, r.amt, r.dir, r.acct]), [['2026-01-05', 450, 'out', 'x-my_bank'], ['2026-01-06', 10000, 'in', 'x-my_bank']]);
  assert.deepEqual(readRows([['2026-01-05', 'a', '4.50', '']], { name: 'b', date: 0, desc: 1, amt: -1, out: 2, in: 3 })[0].dir, 'out');
  assert.deepEqual(['1/5/26', '2026/1/5', 'Jan 5, 2026', '13/40/2026', 'x'].map(toDate), ['2026-01-05', '2026-01-05', '2026-01-05', '', '']);
});
test('net worth uses real values only', () => {
  const a = [{ kind: 'cash', points: { '2026-01-01': 100, '2026-02-01': 300 } }, { kind: 'card', points: { '2026-01-15': 50 } }, { kind: 'cash', points: {} }];
  assert.deepEqual([worthAt(a, '2026-01-10'), worthAt(a, '2026-01-20'), worthAt(a, '2026-03-01'), valueAt(a[0].points, '2025-01-01')], [null, 50, 250, null]);
  const st = { ...defaultState(), accounts: [{ kind: 'invest', points: {}, moves: { '2023-01-01': 100, '2026-01-01': 50 }, until: '2026-06-01' }], txns: [{ type: 'inv', date: '2026-01-01', amt: 50 }, { type: 'inv', date: '2026-07-01', amt: 7 }] };
  assert.deepEqual([putIn(st, '2025-01-01'), putIn(st, '2026-12-01')], [100, 157]);
});
test('limits, income goals and savings goals', () => {
  const T = (date, spec, amt, type = 'n') => ({ date, spec, amt, type }), list = [T('2026-08-01', 'd', 100), T('2026-09-02', 'd', 300), T('2026-10-02', 'd', 250), T('2026-10-09', 'd', 50, 'back'), T('2026-11-05', 'd', 90)];
  const r = (rule, inc) => ruleAmount(list, 'd', rule, '2026-11', inc);
  assert.deepEqual([r('usual'), r('less10'), r('last'), r('lastyear'), r('best'), r('best', true)], [200, 180, 200, 0, 100, 300]);
  const s = (amt, now, inc) => targetStatus(list, { spec: 'd', per: 'month', rule: 'fixed', amt }, now, inc).state;
  assert.deepEqual([s(80, '2026-11-10'), s(100, '2026-11-10'), s(200, '2026-11-28'), s(90, '2026-11-06', true), s(300, '2026-11-20', true)], ['over', 'fast', 'on', 'done', 'behind']);
  const st = defaultState(), g = { target: 1000, by: '2026-12-31', track: 'manual', start: { date: '2026-01-01', v: 0 }, adds: [{ date: '2026-02-01', amt: 600 }] };
  const day = (d) => goalStatus(st, g, d); assert.deepEqual([day('2026-01-10').state, day('2026-07-01').state, day('2026-12-01').state, day('2026-07-01').finish], ['new', 'ahead', 'behind', '2026-10-30']);
  assert.equal(goalStatus(st, { ...g, track: 'nope' }, '2026-07-01').state, 'nodata');
});

// Six months of rent on the 1st, pay every two weeks and $10 of groceries a day.
function steady() {
  const st = defaultState(); let n = 0; const add = (date, desc, spec, amt, x = {}) => st.txns.push({ id: 'z' + n++, date, desc, spec, amt, type: 'n', ...x });
  for (let d = '2026-01-01'; d <= '2026-07-15'; d = addDays(d, 1)) { add(d, 'Market', 's_groceries', 1000); if (d.endsWith('-01')) add(d, 'Rent', 's_housing', 90000); }
  for (let d = '2026-01-02'; d <= '2026-07-15'; d = addDays(d, 14)) add(d, 'Acme', 's_salary', 100000);
  return { st, add };
}
test('forecast adds bills, paydays and the usual everyday spending still to come', () => {
  const { st } = steady(), list = flow(st).list, reps = repeats(st, '2026-07-15'), f = forecast(st, list, reps, '2026-07-15', 1);
  assert.deepEqual([f.daily, f.spent, f.bills, f.rest, f.spendEnd], [1000, 105000, 0, 16000, 121000]);
  assert.deepEqual([f.income, f.pay, f.saveEnd], [100000, 200000, 179000]); // July 3 happened; July 17 and 31 are due
  assert.deepEqual(f.later, [{ m: '2026-08', income: 200000, spending: 121000, savings: 79000, bills: 90000 }]);
  assert.deepEqual(safeToSpend(f, 10000, '2026-07-15'), { left: 185000, days: 17, perDay: 10882 });
  assert.equal(safeToSpend({ ...f, incomeEnd: 0 }, 0, '2026-07-15').perDay, 0);
  assert.deepEqual(forecast(defaultState(), [], [], '2026-07-15', 2).later.map((x) => x.spending), [0, 0]);
});
test('weekly recap names purchases, not bills or quiet categories', () => {
  const { st, add } = steady(); add('2026-07-08', 'Guitar', 's_shopping', 25000); add('2026-07-09', 'Diner', 's_dining', 50000); add('2026-07-10', 'Pal', 's_shopping', 500, { type: 'back' });
  st.specs.find((x) => x.id === 's_dining').quiet = true;
  const r = recap(st, flow(st).list, repeats(st, '2026-07-15'), monday('2026-07-12'));
  assert.deepEqual([r.from, r.to, r.spent, r.back], ['2026-07-06', '2026-07-12', 7000 + 25000 + 50000 - 500, 500]);
  assert.equal(r.top[0].desc, 'Guitar'); assert.ok(!r.cats.some((c) => c.id === 's_dining')); assert.deepEqual([r.cats[0].id, r.cats[0].v, r.cats[0].usual], ['s_shopping', 24500, 0]);
  assert.equal(r.days.reduce((a, d) => a + d.v, 0), r.spent);
  assert.equal(monday('2026-07-06'), '2026-07-06');
});
test('no-spend days and on this day', () => {
  const st = defaultState(), T = (date, desc = 'A', spec = 's_dining') => st.txns.push({ id: date + desc, date, desc, spec, amt: 100, type: 'n' });
  ['2024-07-04', '2025-07-03', '2026-07-02', '2026-07-06'].forEach((d) => T(d)); const n = noSpend(st, st.txns, [], '2026-07-20');
  assert.deepEqual([n.days.length, n.free, n.best], [6, 4, 3]);
  assert.deepEqual(onThisDay(st, st.txns, '2026-07-04').map((x) => [x.date, x.off]), [['2025-07-03', -1], ['2024-07-04', 0]]);
});
test('a typed checking balance joins the imported account', () => {
  const st = defaultState(); account(st, 'cap', 'Checking', 'cash').points['2026-01-01'] = 5; account(st, 'cap-1', 'Checking', 'cash').points['2026-01-02'] = 6;
  assert.deepEqual([st.accounts.length, st.accounts[0].id, st.accounts[0].points], [1, 'cap-1', { '2026-01-01': 5, '2026-01-02': 6 }]);
});

test('one typed card balance and its file give the balance on every posting day', () => {
  const file = (rows) => readCsv('Transaction Date,Posted Date,Card No.,Description,Category,Debit,Credit\n' + rows.join('\n'), 'x.csv').card;
  const a = account(defaultState(), 'card', 'Card', 'card'); setPoint(a, '2026-01-10', 10000);
  assert.ok(rollCard(a, file(['2026-01-12,2026-01-12,11,Pay,,,60.00', '2026-01-10,2026-01-10,11,A,,30.00,', '2026-01-04,2026-01-05,11,B,,20.00,'])));
  assert.deepEqual(a.points, { '2026-01-05': 7000, '2026-01-10': 10000, '2026-01-12': 4000 });
  assert.equal(rollCard(a, file(['2026-02-01,2026-02-01,22,Other card,,5.00,'])), false);
  assert.equal(rollCard(a, file(['2026-02-01,2026-02-01,11,After a gap,,5.00,'])), false);
  rollCard(a, file(['2026-01-14,2026-01-14,11,Later,,1.00,', '2026-01-12,2026-01-12,11,Pay,,,60.00', '2026-01-12,2026-01-12,11,Late,,2.00,', '2026-01-09,2026-01-09,11,C,,0.00,']));
  assert.deepEqual([a.points['2026-01-12'], a.points['2026-01-14']], [4200, 4300]);
  setPoint(a, '2026-01-15', 500); assert.equal(a.typed, '2026-01-15');
});
test('score bands and typed investments that become an imported account', () => {
  assert.deepEqual([300, 579, 580, 739, 740, 850].map(scoreBand), ['Poor', 'Poor', 'Fair', 'Good', 'Very good', 'Exceptional']);
  const st = defaultState(); account(st, 'invest', 'Investments', 'invest').points['2026-01-01'] = 5; account(st, 'sch-1', 'IRA', 'invest');
  assert.deepEqual(st.accounts.map((a) => [a.id, a.name]), [['sch-1', 'IRA']]);
});
test('credit used counts only cards with a limit, and a new card owes nothing before it was opened', () => {
  const card = (id, v, limit, opened) => ({ id, kind: 'card', limit, opened, points: { '2026-03-05': v } }), l = [card('a', 30000, 100000), card('b', -500, 100000), card('loan', 900000)];
  assert.deepEqual(creditUsed(l, '2026-03-06'), { used: 30000, limit: 200000, frac: 0.15 }); assert.equal(creditUsed([l[2]], '2026-03-06'), null);
  assert.equal(worthAt([card('a', 10, 0, '2026-03-04')], '2026-03-04'), 0); assert.equal(worthAt([card('a', 10)], '2026-03-04'), null);
});
test('month and year reviews compare with the same stretch before and leave quiet categories unnamed', () => {
  const st = defaultState(), add = (date, desc, spec, amt) => st.txns.push({ id: date + desc, date, desc, spec, amt, type: 'n' }), go = (p, now) => review(st, st.txns, [], p, now);
  st.specs.find((x) => x.id === 's_dining').quiet = true;
  add('2025-01-10', 'Pay', 's_salary', 100000); add('2025-02-01', 'Shoes', 's_shopping', 20000); add('2025-11-01', 'Late', 's_shopping', 70000);
  add('2026-01-10', 'Pay', 's_salary', 200000); add('2026-01-31', 'Coat', 's_shopping', 50000); add('2026-02-03', 'Diner', 's_dining', 90000); add('2026-03-02', 'Hat', 's_shopping', 3000);
  const y = go('2026', '2026-03-10');
  assert.deepEqual([y.partial, y.to, y.s.spending, y.was.spending], [true, '2026-03-10', 143000, 20000]); // November 2025 has not come round yet
  assert.deepEqual([y.top.map((x) => x.desc), y.cats.map((x) => x.id)], [['Coat', 'Hat'], ['s_shopping']]);
  assert.deepEqual([y.bars.length, y.best.from, y.worst.from], [12, '2026-01-01', '2026-02-01']);
  assert.equal(y.bars.reduce((a, b) => a + b.spending, 0), y.s.spending);
  assert.equal(go('2025', '2026-03-10').was, null); assert.equal(go('2024', '2026-03-10'), null);
  const f = go('2026-02', '2026-03-10'); assert.deepEqual([f.partial, f.to, f.bars.length, f.s.spending, f.was.spending], [false, '2026-02-28', 4, 90000, 50000]);
  const j = go('2026-01', '2026-03-10'); assert.equal(j.bars.reduce((a, b) => a + b.spending, 0), 50000);
});
test('a screenshot gives purchases with their dates, and the balance with pending purchases beside it', () => {
  const now = new Date(2026, 4, 10, 9, 0), read = (l) => readShot(l.join('\n'), now), short = (r) => r.rows.map((x) => [x.raw, x.amt, x.date, x.dir]);
  const below = read(['Current balance', '$10.00', 'Available credit $490 ®', 'This month', '$0.00', '& Corner Shop $18.40 >', 'Pending', '12 hours ago', '@ Book Barn $1,204.30 >', 'Yesterday', 'Home Rewards']);
  assert.deepEqual(short(below), [['Corner Shop', 1840, '2026-05-09', 'out'], ['Book Barn', 120430, '2026-05-09', 'out']]);
  assert.deepEqual([below.kind, below.balance], ['card', { label: 'Current balance', v: 1000, pending: 1840 }]);
  const above = read(['Available balance $80.00', 'Friday, May 8', 'Corner Shop -$4.00', 'Dec 30', 'Refund Book Barn $9.99', 'Pay Co +$500.00 $580.00', 'Total $5.00']);
  assert.deepEqual(short(above), [['Corner Shop', 400, '2026-05-08', 'out'], ['Refund Book Barn', 999, '2025-12-30', 'in'], ['Pay Co', 50000, '2025-12-30', 'in']]);
  assert.deepEqual(short(read(['05/02/26 8-Ball Cafe 3.50', 'Corner Shop', '$8.00'])), [['8-Ball Cafe', 350, '2026-05-02', 'out'], ['Corner Shop', 800, '2026-05-10', 'out']]);
  assert.deepEqual([read(['hello', '12:30']).rows, read(['hello']).balance], [[], undefined]);
});
test('a purchase seen in a screenshot is matched to the same one from a file, once', () => {
  const st = defaultState(), used = new Set(), d = { amt: 500, date: '2026-05-03', type: 'n' }; st.txns.push({ id: 'a', amt: 500, date: '2026-05-01', type: 'n', acct: 'card' });
  assert.equal(twin(st, d, true).id, 'a'); assert.equal(twin(st, d, false), undefined); used.add('a'); assert.equal(twin(st, d, true, used), undefined);
  delete st.txns[0].acct; assert.equal(twin(st, d, false).id, 'a'); // typed by hand, then imported from the bank
  assert.equal(twin(st, { ...d, dir: 'in' }, false), undefined); st.txns[0].type = 'back'; assert.equal(twin(st, { ...d, dir: 'in' }, false).id, 'a'); st.txns[0].type = 'n'; // the payback for it is not a repeat
  st.txns[0].acct = 'shot'; assert.equal(twin(st, d, false).id, 'a'); assert.equal(twin(st, { ...d, date: '2026-05-09' }, true), undefined);
});
test('a file with ids or colors that could carry page code is refused', () => {
  const ok = defaultState(); ok.txns.push({ id: 't1', amt: 500, date: '2026-05-01', type: 'n' }); assert.ok(isState(ok));
  const bad = (f) => { const s = structuredClone(ok); f(s); return isState(s); };
  assert.ok(!bad((s) => { s.txns[0].id = '"><img src=x onerror=alert(1)>'; })); assert.ok(!bad((s) => { s.specs[0].id = 'a b'; })); assert.ok(!bad((s) => { s.groups[0].color = 'red" x="'; }));
});

const VEN = `Account Statement - (@Example) ,,,,,,,,,,,,,,,,,,,,,
Account Activity,,,,,,,,,,,,,,,,,,,,,
,ID,Datetime,Type,Status,Note,From,To,Amount (total),Amount (tip),Amount (tax),Amount (fee),Tax Rate,Tax Exempt,Funding Source,Destination,Beginning Balance
,,,,,,,,,,,,,,,,$5.00
,1,2026-03-01T10:00:00,Payment,Complete,Pizza,Ann Example,Me Example,+ $12.00,,0,,0,,,Venmo balance,
,2,2026-03-02T10:00:00,Charge,Complete,Tacos,Me Example,Bob Example,+ $20.00,,0,,0,,,Venmo balance,
,3,2026-03-02T11:00:00,Payment,Complete,Gum,Me Example,Cy Example,- $2.00,,0,,0,,Venmo balance,,
,4,2026-03-02T12:00:00,Standard Transfer,Issued,,,,- $35.00,,,,,,,BANK,
,5,2026-03-04T09:00:00,Payment,Complete,Lamp,Me Example,Dee Example,- $40.00,,0,,0,,BANK Checking,,
,6,2026-03-05T09:00:00,Payment,Complete,Late,Ann Example,Me Example,+ $7.00,,0,,0,,,Venmo balance,
,,,,,,,,,,,,,,,,,$7.00`;
test('Venmo statement lines up with bank rows, whatever order they come in', () => {
  const st = defaultState(), f = readCsv(VEN, 'v.csv'); assert.equal(f.kind, 'venmo'); assert.equal(f.lines.length, 6);
  assert.equal(mergeVenmo(st, f.lines), 6); assert.equal(mergeVenmo(st, readCsv(VEN, 'v.csv').lines), 0);
  const cash = venmoFor(st.venmo, { raw: 'Deposit from VENMO CASHOUT', dir: 'in', amt: 3500, date: '2026-03-03' });
  assert.deepEqual(cash.parts.map((l) => [l.who, l.amt]), [['Ann Example', 1200], ['Bob Example', 2000], ['Cy Example', -200]]); assert.equal(cash.rest, 500); // $5 was there before
  const paid = { raw: 'Withdrawal from VENMO PAYMENT', dir: 'out', amt: 4000, date: '2026-03-06' };
  assert.equal(venmoFor(st.venmo, paid).parts[0].note, 'Lamp'); assert.equal(venmoFor(st.venmo, paid, new Set(['5'])), null);
  assert.equal(venmoFor(st.venmo, { ...paid, date: '2026-04-06' }), null); assert.equal(venmoFor(st.venmo, { ...paid, raw: 'OTHER' }), null);
});
test('a remembered label follows the direction of the money', () => {
  const st = defaultState(), row = (raw, dir) => ({ acct: 'card', date: '2026-03-01', raw, amt: 100, dir, cat: '' });
  learn(st, row('CITY POWER', 'in'), { desc: 'Power', spec: slug('Utilities'), type: 'back' });
  assert.equal(classify(row('CITY POWER', 'out'), st).type, 'n'); assert.equal(classify(row('CITY POWER', 'in'), st).type, 'back');
  assert.deepEqual(fitDir(st, 'out', { type: 'n', spec: slug('Salary') }), { type: 'n', spec: '' }); assert.equal(fitDir(st, 'in', { type: 'n', spec: slug('Shopping') }).type, 'back');
  learn(st, row('Check Deposit (Mobile)', 'in'), { desc: 'Gift', spec: slug('Gift Received'), type: 'n' }); assert.equal(classify(row('Check Deposit (Mobile)', 'in'), st).desc, '');
  st.txns.push({ id: 'a', date: '2026-03-01', desc: 'Power', type: 'back', spec: slug('Utilities'), amt: 100, raw: 'CITY POWER', acct: 'card' }); st.seen.push('card|2026-03-01|CITY POWER|100|out#1');
  assert.equal(attention(st)[0].why, 'way'); st.txns[0].type = 'n'; assert.equal(attention(st).length, 0);
});
test('likely finds the purchase a payment was for', () => {
  const st = defaultState(), buy = (id, desc, amt, date) => st.txns.push({ id, desc, amt, date, type: 'n', spec: slug('Shopping') }), hit = (desc, amt) => likely(st, { desc, amt, date: '2026-03-10' }, {})?.p.id;
  buy('a', 'Concert', 9000, '2026-03-01'); buy('b', 'Camping tent', 12000, '2026-03-02'); buy('c', 'Dinner', 8642, '2026-03-05');
  assert.equal(hit('', 9000), 'a'); assert.equal(hit('Tent', 5000), 'b'); assert.equal(hit('', 4321), 'c'); assert.equal(hit('', 4500), undefined);
  assert.equal(likely(st, { desc: '', amt: 9000, date: '2026-03-10' }, { a: 9000 }), null);
});
test('screenshots: an ad is not a purchase, and an unreadable amount is asked about', () => {
  const r = readShot('Big Bank Card, earn up to $900 in travel value 6.10\nCorner Shop $8S.40\nMarch 3\nCorner Shop $4.20\nMarch 2', new Date(2026, 2, 5));
  assert.deepEqual(r.rows.map((x) => [x.raw, x.amt, x.date]), [['Corner Shop', 0, '2026-03-03'], ['Corner Shop', 420, '2026-03-02']]);
});
test('spreadsheet export: signs, quotes, and nothing that runs as a formula', () => {
  const st = defaultState(); st.txns = [{ id: 'a', date: '2026-03-01', desc: '=SUM(A1)', type: 'n', spec: slug('Shopping'), amt: 1050, raw: 'SHOP, "BIG"' }, { id: 'b', date: '2026-03-02', desc: 'Sam', type: 'back', spec: '', amt: 500, links: [{ id: 'a', amt: 500 }] }, { id: 'c', date: '2026-03-03', desc: 'Pay', type: 'n', spec: slug('Salary'), amt: 9900 }];
  const [head, a, b, c] = toCsv(st, st.txns, { a: 500 }).split('\r\n'); assert.equal(head.split(',').length, 10);
  assert.match(a, /^2026-03-01,'=SUM\(A1\),Regular,Shopping,.*,-10\.5,5,,,"SHOP, ""BIG"""$/); assert.match(b, /,Repayment,,,5,,'=SUM\(A1\),,$/); assert.match(c, /,99,,,,$/);
});
test('new since last time: only what was added, passed or missed after it', () => {
  const st = defaultState(), at = Date.now() - 864e5, id = (ms) => 't' + ms.toString(36) + 'abcd', now = '2026-03-10', food = slug('Groceries');
  st.txns = [{ id: id(at - 5000), date: '2026-03-01', desc: 'Old', type: 'n', spec: food, amt: 6000 }, { id: id(at + 5000), date: '2026-03-02', desc: 'New', type: 'n', spec: food, amt: 5000 }];
  const lim = { spec: food, per: 'month', rule: 'fixed', amt: 10000 }, n = whatsNew(st, st.txns, [], [lim], at, now);
  assert.deepEqual([n.fresh.map((t) => t.desc), n.spent, n.over.length], [['New'], 5000, 1]);
  assert.equal(whatsNew(st, st.txns, [], [{ ...lim, amt: 5500 }], at, now).over.length, 0); // it was already over
});
test('who owes you: shrinks with each repayment, clears when paid, and is suggested first', () => {
  const st = defaultState(); st.txns = [{ id: 'a', date: '2026-01-05', desc: 'Cabin', type: 'n', spec: slug('Shopping'), amt: 20000, owe: { who: 'Ann', amt: 15000 } }, { id: 'b', date: '2026-03-01', desc: 'Lamp', type: 'n', spec: slug('Shopping'), amt: 7000 }];
  assert.equal(owedToYou(st, {})[0].left, 15000); assert.equal(owedToYou(st, { a: 6000 })[0].left, 9000); assert.equal(owedToYou(st, { a: 15000 }).length, 0);
  const back = { desc: '', amt: 7000, date: '2026-03-02' };
  assert.equal(likely(st, { ...back, who: 'Ann Example: “cabin”' }, {}).p.id, 'a'); assert.equal(likely(st, back, {}).p.id, 'b'); assert.equal(likely(st, { ...back, amt: 15000 }, {}).p.id, 'a');
});
test('lowest day: bills leave on their day, card spending on the day the card is paid', () => {
  const st = defaultState(); st.accounts = [{ id: 'c', kind: 'cash', points: { '2026-03-01': 100000 } }, { id: 'k', kind: 'card', points: { '2026-03-01': 20000 } }];
  const rep = (desc, as, next, amt, acct) => ({ desc, as, next, amt, every: 'month', last: { acct } }), reps = [rep('Rent', 'bill', '2026-03-05', 70000), rep('Net', 'bill', '2026-03-04', 3000, 'card'), rep('Job', 'pay', '2026-03-12', 90000)];
  let x = lowestAhead(st, [], reps, '2026-03-01', 20); assert.deepEqual([x.low.date, x.low.v], ['2026-03-05', 7000]); // no card payments seen: what you owe counts right away
  st.seen = ['2026-01-24', '2026-02-07', '2026-02-21'].map((d) => `card|${d}|AUTOPAY PYMT|5000|in#1`);
  x = lowestAhead(st, [], reps, '2026-03-01', 20); assert.deepEqual([x.low.date, x.low.v, x.days[6].v, x.days[11].v], ['2026-03-07', 7000, 7000, 97000]);
  assert.equal(lowestAhead({ ...st, accounts: [] }, [], reps, '2026-03-01'), null);
});
test('why a month was different: adds up, and stops at the same day', () => {
  const st = defaultState(), t = (date, spec, amt, type = 'n') => ({ id: date + spec, date, desc: 'x', type, spec: slug(spec), amt });
  const list = [t('2026-01-03', 'Groceries', 4000), t('2026-01-20', 'Dining', 9000), t('2026-02-03', 'Groceries', 6000), t('2026-03-02', 'Shopping', 30000), t('2026-03-02', 'Shopping', 10000, 'back'), t('2026-03-04', 'Groceries', 5000)];
  const x = whyDifferent(st, list, '2026-03', ['2026-01', '2026-02'], '10'); assert.deepEqual(x.rows.map((r) => [r.id, r.d]), [[slug('Shopping'), 20000]]); assert.equal(x.d, 20000);
  assert.equal(whyDifferent(st, list, '2026-03', ['2026-01', '2026-02']).d, 25000 - 9500); assert.equal(whyDifferent(st, list, '2026-03', []), null);
});
test('a trip: costs what is left after repayments, and offers the rest of those days without bills', () => {
  const st = defaultState(), t = (id, date, desc, spec, amt, trip) => ({ id, date, desc, type: 'n', spec: slug(spec), amt, ...(trip && { trip }) }), trip = { id: 'x', name: 'Lake', from: '2026-05-01', to: '2026-05-04' };
  st.txns = [t('a', '2026-03-02', 'Plane', 'Travel / Vacation', 30000, 'x'), t('b', '2026-05-02', 'Pizza', 'Dining', 4000, 'x'), t('c', '2026-05-03', 'Boat', 'Shopping', 5000), t('d', '2026-05-01', 'Flat', 'Housing', 90000), t('e', '2026-05-05', 'Late', 'Dining', 1000), t('f', '2026-05-02', 'Job', 'Salary', 1000)];
  const x = tripSum(st, { a: 10000 }, [{ as: 'bill', desc: 'Flat' }], trip);
  assert.deepEqual([x.total, x.days, x.perDay, x.more.map((m) => m.id)], [24000, 4, 6000, ['c']]); assert.deepEqual(x.by, [[slug('Travel / Vacation'), 20000], [slug('Dining'), 4000]]);
});
test('home minus mortgage counts in net worth, cash back stays out, points have no made-up value', () => {
  const at = (v) => ({ '2026-01-01': v }), home = [{ kind: 'home', points: at(30000000), opened: '2026-01-01' }, { kind: 'loan', points: at(20000000), opened: '2026-01-01' }];
  assert.equal(worthAt(home, '2026-02-01'), 10000000); assert.equal(worthAt(home, '2025-12-01'), 0);
  assert.equal(rewardNow({ kind: 'pts', points: at(1200) }, '2026-02-01').worth, null); assert.equal(rewardNow({ kind: 'pts', per: 50, points: at(1200) }, '2026-02-01').worth, 600); assert.equal(rewardNow({ kind: 'cash', points: at(1200) }, '2025-02-01'), null);
});
test('your own rule can carry a category', () => {
  const st = defaultState(); st.bankRules = [{ match: 'corner', desc: 'Corner shop', spec: slug('Groceries') }];
  const d = classify({ acct: 'card', date: '2026-01-01', raw: 'THE CORNER 12', amt: 500, dir: 'out', cat: '' }, st); assert.deepEqual([d.desc, d.spec, d.type], ['Corner shop', slug('Groceries'), 'n']);
});
test('a rewards screen: the balance, never the offers', () => {
  const read = (x) => { const r = readShot(x).reward; return r && [r.kind, r.v]; };
  assert.deepEqual(read('Rewards\n$12.34\nEarn 3% cash back on dining'), ['cash', 1234]); assert.deepEqual(read('Available cash back $1,012.30'), ['cash', 101230]);
  assert.deepEqual(read('Hello\n1,250 points'), ['pts', 1250]); assert.deepEqual(read('Points balance\n980'), ['pts', 980]); assert.equal(read('Earn 5,000 bonus points\nGet $20 cash back'), null);
});
