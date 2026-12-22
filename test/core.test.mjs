// Run: node --test test/   (fixtures are made up; never put real data in this repo)
import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultState, parseBankCsv, importKeys, classify, learn, merchantKey, summarize, didYouMean, groupNights, toCents, slug, flow, suggest, attention, applyUpdate, isState, isoDay } from '../js/core.js';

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
  assert.equal(merchantKey('Debit Card Purchase - TST* THE LIBRARY SP 123'), 'THE LIBRARY SP');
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
  assert.equal(didYouMean('Bar', ['Bar W']), null);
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
