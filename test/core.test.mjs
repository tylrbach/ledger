// Run: node --test test/   (fixtures are made up; never put real data in this repo)
import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultState, parseBankCsv, importKeys, classify, learn, merchantKey, summarize, didYouMean, groupNights, toCents, slug } from '../js/core.js';

const CHK = `Account Number,Transaction Description,Transaction Date,Transaction Type,Transaction Amount,Balance
1111,Deposit from ACME CO PAYROLL,12/18/26,Credit,1000.50,2000
1111,Withdrawal from CAPITAL ONE CRCARDPMT,12/11/26,Debit,300,1000
1111,Withdrawal from SCHWAB BROKERAGE MONEYLINK,12/10/26,Debit,500,1300
1111,Deposit from VENMO CASHOUT,12/09/26,Credit,40,1800
1111,Deposit from Simply Checking XXXXXX0000,12/08/26,Credit,100,1760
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

test('classify: skips payments, tracks Schwab, blanks Venmo, asks for Mom', () => {
  const st = defaultState(); const c = parseBankCsv(CHK); const k = parseBankCsv(CARD);
  assert.ok(classify(c[1], st).skip); assert.ok(classify(k[2], st).skip);
  assert.deepEqual([classify(c[2], st).type, classify(c[2], st).amt], ['inv', 50000]);
  const v = classify(c[3], st); assert.equal(v.desc, ''); assert.equal(v.type, 'back');
  assert.equal(classify(c[4], st).spec, ''); assert.equal(classify(c[4], st).desc, 'From Mom');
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
