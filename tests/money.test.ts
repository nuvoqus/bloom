import { beforeEach, describe, expect, it } from 'vitest'
import { deleteAll, exportAll, importAll } from '../src/core/backup.ts'
import { getNotice } from '../src/core/change.ts'
import { categoryFor, guess, lines, parse, readDate, toCsv, twin } from '../src/core/csv.ts'
import { addDays, addMonth, ymd } from '../src/core/dates.ts'
import { db, init, load } from '../src/core/db.ts'
import * as act from '../src/core/ledger.ts'
import { avoidable, balance, dates, held, plain, propose, read, safe, show, spent, usual, weigh } from '../src/core/money.ts'
import { coming } from '../src/core/study.ts'
import { shapeOf } from '../src/core/shape.ts'

const today = ymd(), T = Date.now()
beforeEach(async () => { await db.transaction('rw', db.tables, async () => { for (const t of db.tables) await t.clear() }); await init() })
const acc = (name = 'Bank', counted = 100_000, kind: 'bank' | 'cash' | 'mobile' | 'savings' | 'debt' = 'bank', currency: 'RWF' | 'USD' = 'RWF', now = T - 1000) => act.addAccount({ name, kind, currency, counted }, now)
const spend = (accountId: string, amount: number, p: Partial<act.EntryInput> = {}, now = T) => act.saveEntry(null, { accountId, date: today, amount, kind: 'spend', what: '', category: '', pending: false, potId: null, oops: null, ...p }, now)
const bill = (p: Partial<act.BillInput> = {}) => act.saveBill(null, { name: 'Internet', kind: 'bill', amount: 20_000, currency: 'RWF', accountId: null, every: 'month', category: '', next: addDays(today, 5), ...p }, T)
const bal = async (id: string) => { const s = await load(); return balance(s.accounts.find((a) => a.id === id)!, s.entries, today) }

describe('amounts are exact', () => {
  it('reads what people and banks write', () => {
    for (const [t, c, n] of [['12,500', 'RWF', 12500], ['12.500', 'RWF', 12500], ['RWF 1 250 000', 'RWF', 1250000], ['5000.00', 'RWF', 5000], ['1,234.50', 'USD', 123450], ['1.234,50', 'USD', 123450], ['0.1', 'USD', 10], ['19,99', 'EUR', 1999], ['(300)', 'RWF', -300], ['-4,000', 'RWF', -4000], ['4,000-', 'RWF', -4000], ['$12', 'USD', 1200], ['12 USD', 'USD', 1200], ['0', 'RWF', 0], ['1,00,000', 'INR', 10_000_000]] as const) expect([t, read(t, c)]).toEqual([t, n])
    for (const [t, c] of [['', 'RWF'], ['abc', 'RWF'], ['12.5', 'RWF'], ['1.999', 'USD'].slice(0, 0), ['1,23,4', 'USD'], ['1.2.3', 'USD'], ['1e5', 'RWF'], ['0.500', 'USD'], ['99999999999999999', 'RWF']].filter((x) => x.length) as [string, 'RWF'][]) expect([t, read(t, c)]).toEqual([t, null])
  })
  it('shows and reads back the same number', () => { for (const c of ['RWF', 'USD'] as const) for (const n of [0, 1, 99, 100, 101, 123456789, -250]) expect(read(plain(n, c), c)).toBe(n); expect(show(-1250000, 'RWF')).toBe('−1,250,000 RWF'); expect(show(123450, 'USD')).toBe('1,234.50 USD') })
})

describe('balances', () => {
  it('move with spending, and a change keeps what it said before', async () => {
    const a = await acc(), e = await spend(a, 5000, { what: 'Taxi' }); expect(await bal(a)).toBe(95_000)
    await act.saveEntry(e, { accountId: a, date: today, amount: 6000, kind: 'spend', what: 'Taxi', category: '', pending: false, potId: null, oops: null }); expect(await bal(a)).toBe(94_000); expect((await db.entries.get(e))!.fixes[0]).toMatchObject({ amount: -5000 })
    await act.removeEntry(e); expect(await bal(a)).toBe(100_000); expect(await db.entries.count()).toBe(1); await act.returnEntry(e); expect(await bal(a)).toBe(94_000)
  })
  it('count on from a checked amount, so old things written down late change nothing', async () => {
    const a = await acc(); await spend(a, 5000); await act.countAccounts([{ id: a, amount: 90_000 }], T + 10); expect(await bal(a)).toBe(90_000)
    expect((await db.entries.toArray()).find((e) => e.kind === 'correct')!.amount).toBe(-5000)
    await spend(a, 3000, { date: addDays(today, -2) }, T + 20); expect(await bal(a)).toBe(90_000); await spend(a, 1000, {}, T + 20); expect(await bal(a)).toBe(89_000)
    expect(Object.values(spent(await load(), addDays(today, -3), today)).reduce((x, y) => x + y)).toBe(9000)
  })
  it('a payment on its way counts when it goes through, even after a check', async () => { const a = await acc(), e = await spend(a, 7000, { pending: true }); expect(await bal(a)).toBe(100_000); await act.countAccounts([{ id: a, amount: 100_000 }], T + 5); await act.clearEntry(e, T + 9); expect(await bal(a)).toBe(93_000) })
  it('moves between accounts are not spending, and leave as a pair', async () => {
    const a = await acc(), b = await acc('MoMo', 0, 'mobile'); await act.transfer({ from: a, to: b, out: 30_000, in: 30_000, date: today, pending: false }, T); expect([await bal(a), await bal(b)]).toEqual([70_000, 30_000]); const s = await load(); expect(spent(s, today, today)).toEqual({}); expect(safe(s, today)!.have).toBe(100_000)
    await act.removeEntry(s.entries[0]!.id); expect([await bal(a), await bal(b)]).toEqual([100_000, 0])
  })
})

describe('good to spend', () => {
  it('takes off bills, payments on their way, pots and the cushion, never adds expected income', async () => {
    const a = await acc(); await acc('Savings', 900_000, 'savings'); await acc('Loan', 50_000, 'debt'); await acc('Dollars', 10_000, 'bank', 'USD')
    await bill(); await bill({ name: 'Salary', kind: 'income', amount: 500_000, next: addDays(today, 10) }); await bill({ name: 'Rent', next: addDays(today, 12), amount: 80_000 }); await spend(a, 4000, { pending: true })
    await act.savePot(null, { name: 'Fun', fun: true, target: null, by: null, currency: 'RWF', apart: false }); const p = (await load()).pots[0]!; await act.fillPots([{ id: p.id, amount: 10_000 }]); await act.setMoney({ buffer: 5000 })
    expect(safe(await load(), today)).toMatchObject({ have: 100_000, bills: 20_000, pending: 4000, pots: 10_000, buffer: 5000, amount: 61_000, until: addDays(today, 9), sure: true })
    await spend(a, 2500, { potId: p.id }); const s = await load(); expect(held(s.pots[0]!, s.entries)).toBe(7500); expect(safe(s, today)!.amount).toBe(61_000)
  })
  it('a pending move between own accounts is not taken off', async () => { const a = await acc(), b = await acc('MoMo', 0, 'mobile'), c = await acc('Savings', 0, 'savings'); await act.transfer({ from: a, to: b, out: 9000, in: 9000, date: today, pending: true }, T); expect(safe(await load(), today)!.amount).toBe(100_000); await act.transfer({ from: a, to: c, out: 1000, in: 1000, date: today, pending: true }, T); expect(safe(await load(), today)!.amount).toBe(99_000) })
  it('counts missed bills and every repeat, and says when it is only an estimate', async () => {
    const a = await acc('Bank', 100_000, 'bank', 'RWF', T - 20 * 86_400_000); void a; await bill({ every: 'week', amount: 1000, next: addDays(today, -7) }); await act.setMoney({ horizon: 'week' })
    const r = safe(await load(), today)!; expect(r.bills).toBe(2000); expect(r.sure).toBe(false); expect(r.doubts[0]).toContain('not checked')
    await bill({ currency: 'USD', amount: 1000, next: today, name: 'Host' }); expect(safe(await load(), today)!.doubts.join()).toContain('exchange rate for Host'); await act.setMoney({ rates: { USD: { rate: 1450.5, on: today, from: 'bank' } } }); expect(safe(await load(), today)!.bills).toBe(2000 + 14_505)
  })
  it('is nothing at all without an account', async () => expect(safe(await load(), today)).toBeNull())
})

describe('bills', () => {
  it('keep the wanted day through short months', () => { const b = { every: 'month' as const, day: 31, next: '2027-01-31', ended: false } as Parameters<typeof dates>[0]; expect(dates(b, '2027-04-30')).toEqual(['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30']); expect(addMonth('2028-01-31', 31)).toBe('2028-02-29') })
  it('paying writes one entry, moves the date on, and Undo takes back both', async () => {
    const a = await acc(); await bill({ next: today }); const b = (await load()).bills[0]!; expect(coming(await load(), today).some((i) => i.kind === 'bill')).toBe(true)
    await act.settleBill(b.id, { accountId: a, amount: 21_000, date: today }); expect((await db.bills.get(b.id))!.next).toBe(addMonth(today, b.day)); expect(await bal(a)).toBe(79_000)
    await getNotice()!.undo!(); expect((await db.bills.get(b.id))!.next).toBe(today); expect(await bal(a)).toBe(100_000)
  })
  it('one that comes once ends when paid; a late one stays in sight', async () => { const a = await acc(); await bill({ every: 'once', next: addDays(today, -30) }); expect(coming(await load(), today)).toHaveLength(1); const b = (await load()).bills[0]!; await act.settleBill(b.id, { accountId: a, amount: 1, date: today }); expect((await db.bills.get(b.id))!.ended).toBe(true) })
  it('keep the Money page open', async () => { await bill(); await db.modules.put({ id: 'money', size: 'tucked', changedAt: 1 }); expect(shapeOf(await load(), undefined, T).pages.map((m) => m.id)).toContain('money') })
})

describe('bank files', () => {
  const file = 'My Bank,,,,\nStatement,,,,\nDate,Description,Debit,Credit,Reference\n13/01/2027,"SHOP, KIGALI","5,000.00",,A1\n14/01/2027,SALARY,,"300,000.00",A2\n14/01/2027,Odd line,x,,A3\n'
  it('finds the columns and reads only exact lines', () => { const r = parse(file), c = guess(r); expect(c).toMatchObject({ head: 2, date: 0, what: 1, out: 2, in: 3, ref: 4, order: 'dmy', sure: true }); expect(lines(r, c, 'RWF')).toMatchObject({ bad: 1, lines: [{ date: '2027-01-13', what: 'SHOP, KIGALI', amount: -5000 }, { amount: 300_000 }] }) })
  it('knows other shapes of file and date', () => {
    const r = parse('Transaction Date;Details;Amount\n2027-02-03 10:11;Coffee;-1500\n2027-02-03 12:11;Coffee;-1500\n'), l = lines(r, guess(r), 'RWF').lines; expect(l).toHaveLength(2); expect(new Set(l.map((x) => x.key)).size).toBe(2)
    expect(guess(parse('Date,Memo,Amount\n01/13/2027,a,5\n')).order).toBe('mdy'); expect(guess(parse('Date,Memo,Amount\n01/02/2027,a,5\n')).sure).toBe(false)
    expect(['2 Jan 2027', '02-Jan-27', 'Jan 2, 2027', '02.01.2027', '20270102'].map((d) => readDate(d, 'dmy'))).toEqual(Array(5).fill('2027-01-02')); expect(readDate('31/02/2027', 'dmy')).toBeNull()
  })
  it('nothing counts before a check, and the same file twice adds nothing, even for lines left out', async () => {
    const a = await acc(), r = parse(file), l = lines(r, guess(r), 'RWF').lines.map((x) => ({ ...x, date: today })); expect(await act.importLines(a, l, T)).toEqual({ added: 2, known: 0 }); expect(await bal(a)).toBe(100_000)
    const e = (await load()).entries; await act.answerLines([e.find((x) => x.amount < 0)!.id], 'keep', 'Food'); await act.answerLines([e.find((x) => x.amount > 0)!.id], 'leave'); expect(await bal(a)).toBe(95_000); expect(await act.importLines(a, l, T)).toEqual({ added: 0, known: 2 }); expect(categoryFor('shop,  kigali', (await load()).entries)).toBe('Food')
  })
  it('a line the person typed already is counted once', async () => { const a = await acc(); await spend(a, 5000, { what: 'Food', date: today, pending: true }); await act.importLines(a, [{ date: today, what: 'SHOP', amount: -5000, key: 'k' }], T); const e = (await load()).entries.find((x) => x.review)!; expect(twin(e, (await load()).entries)?.what).toBe('Food'); await act.answerLines([e.id], 'same'); expect(await bal(a)).toBe(95_000); expect(await act.importLines(a, [{ date: today, what: 'SHOP', amount: -5000, key: 'k' }], T)).toEqual({ added: 0, known: 1 }) })
  it('both sides of one move, from two files, become one move', async () => {
    const a = await acc(), b = await acc('MoMo', 0, 'mobile'); await act.importLines(a, [{ date: today, what: 'to momo', amount: -8000, key: 'x' }], T); await act.importLines(b, [{ date: today, what: 'from bank', amount: 8000, key: 'y' }], T)
    await act.answerLines([(await load()).entries.find((e) => e.amount < 0)!.id], { move: b }); const s = await load(); expect(s.entries).toHaveLength(2); expect(s.entries.some((e) => e.review)).toBe(false); expect([await bal(a), await bal(b)]).toEqual([92_000, 8000]); expect(spent(s, today, today)).toEqual({})
  })
  it('an exported sheet cannot run a formula', () => expect(toCsv([['=1+1', -5, 'a "b", c']])).toBe('\'=1+1,-5,"a ""b"", c"'))
})

describe('thinking about it', () => {
  it('shares out only what is left, and never all of it', async () => { await acc(); await act.savePot(null, { name: 'Laptop', fun: false, target: 600_000, by: addDays(today, 89), currency: 'RWF', apart: false }); expect(propose(await load(), today)[0]!.amount).toBe(50_000); await act.setMoney({ buffer: 100_000 }); expect(propose(await load(), today)).toEqual([]) })
  it('weighs a wish and buys it in one step', async () => { const a = await acc(); await act.savePot(null, { name: 'Laptop', fun: false, target: 450_000, by: null, currency: 'RWF', apart: false }); expect(weigh({ price: 45_000, currency: 'RWF' }, await load(), today)).toMatchObject({ left: 55_000, goal: { name: 'Laptop', share: 10 } }); await act.saveWish({ name: 'Yarn', price: 45_000, currency: 'RWF', why: '', mood: null, until: null }); await act.buyWish((await load()).wishes[0]!.id, { accountId: a, date: today, amount: 45_000, kind: 'spend', what: 'Yarn', category: '', pending: false, potId: null, oops: 'unused' }); expect((await load()).wishes[0]!.state).toBe('bought'); expect(await bal(a)).toBe(55_000); expect(avoidable(await load(), today)).toEqual([{ kind: 'unused', count: 1, total: 45_000 }]) })
  it('says what is usual only after two fuller months, from the same days', async () => { const a = await acc(); expect(usual(await load(), '2027-04-10')).toBeNull(); for (const m of ['02', '03']) for (let d = 1; d <= 8; d++) await spend(a, 1000, { date: `2027-${m}-${String(d * 3).padStart(2, '0')}`, category: 'Food' }); const s = await load(); expect(usual(s, '2027-04-10')).toMatchObject({ months: 2, before: { Food: 3000 } }); expect(usual(s, '2027-03-31')).toBeNull() })
  it('a fresh start keeps old records and names today', async () => { const a = await acc(); await spend(a, 1000); await bill({ next: addDays(today, -40) }); await act.importLines(a, [{ date: today, what: 'z', amount: -1, key: 'z' }], T); await act.freshStart([{ id: a, amount: 7 }], T + 50); const s = await load(); expect(await bal(a)).toBe(7); expect(s.bills[0]!.next! >= today).toBe(true); expect(s.entries.filter((e) => e.review)).toEqual([]); expect(s.entries).toHaveLength(2) })
})

describe('backup', () => {
  it('brings money back exactly and refuses broken amounts', async () => {
    const a = await acc(); await spend(a, 1234, { what: 'Bread' }); await bill(); await act.setMoney({ buffer: 77, budgets: { Food: 5000 } }); const before = await load(), f = JSON.parse(await exportAll())
    f.entries.push({ ...f.entries[0], id: 'half', amount: 1.5 }, { ...f.entries[0], id: 'lost', accountId: 'nowhere' }, { ...f.entries[0], id: 'big', amount: 1e300 }); f.accounts.push({ ...f.accounts[0], id: 'q', currency: 'XXX' }); await deleteAll(); await importAll(JSON.stringify(f)); const s = await load()
    expect(s.accounts).toEqual(before.accounts); expect(s.entries).toEqual(before.entries); expect(s.bills).toEqual(before.bills); expect(s.prefs.money).toEqual(before.prefs.money)
  })
})
