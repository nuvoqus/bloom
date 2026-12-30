// Every write to the money records. Entries are never rewritten in silence: a changed amount keeps what it said before, and a removed one stays on file as removed.
import type { Account, AccountKind, Avoid, Bill, Currency, Entry, MoneyPrefs, Pot, Wish } from './types.ts'
import { change, type Writer } from './change.ts'
import { categoryFor, twin, type Line } from './csv.ts'
import { addDays, fromYmd, ymd } from './dates.ts'
import { db, freshPrefs } from './db.ts'
import { balance, nextDate } from './money.ts'
import { vetted } from '../safety/index.ts'

const uid = () => crypto.randomUUID()
const tidy = (s: string, max = 200) => s.replace(/\s+/g, ' ').trim().slice(0, max)
const stamp = (had: { id: string; createdAt: number } | undefined, now: number) => ({ id: had?.id ?? uid(), createdAt: had?.createdAt ?? now, updatedAt: now })
const must = <T>(v: T | undefined): T => { if (!v) throw new Error('That is not here any more.'); return v }
/** Money is on record, so the page opens by itself. */
const openPage = async (w: Writer, now: number) => { const m = await db.modules.get('money'); if (m?.size !== 'simple') await w.put('modules', { id: 'money', size: 'simple', changedAt: now }) }
const blank = (now: number): Omit<Entry, 'accountId' | 'date' | 'amount' | 'kind'> => ({ ...stamp(undefined, now), what: '', category: '', pending: false, clearedAt: null, review: false, gone: false, pairId: null, billId: null, potId: null, oops: null, key: null, fixes: [] })

export const setMoney = (p: Partial<MoneyPrefs>) => change(null, async (w) => { const had = { ...freshPrefs(), ...(await db.prefs.get('prefs')) }; await w.put('prefs', { ...had, money: { ...had.money, ...p } }) })

export const addAccount = (p: { name: string; kind: AccountKind; currency: Currency; counted: number }, now = Date.now()) => vetted([p.name], () => change('Account added', async (w) => {
  const a: Account = { ...p, name: tidy(p.name, 80), counted: p.kind === 'debt' ? -Math.abs(p.counted) : p.counted, countedOn: ymd(now), countedAt: now, closed: false, ...stamp(undefined, now) }
  await w.put('accounts', a); await openPage(w, now); return a.id
}))
export const renameAccount = (id: string, name: string, now = Date.now()) => vetted([name], () => change('Renamed', async (w) => { const a = must(await db.accounts.get(id)); if (tidy(name)) await w.put('accounts', { ...a, name: tidy(name, 80), updatedAt: now }) }))
export const closeAccount = (id: string, closed: boolean, now = Date.now()) => change(closed ? 'Account closed. Its history stays.' : 'Account opened again', async (w) => { const a = must(await db.accounts.get(id)); await w.put('accounts', { ...a, closed, updatedAt: now }) })
/** The person looked and says what is really there. From here on only later entries move it. Any difference is written down, not hidden. */
export const countAccounts = (counts: { id: string; amount: number }[], now = Date.now()) => change(counts.length === 1 ? 'Balance checked' : 'Balances checked', async (w) => {
  const today = ymd(now), all = await db.entries.toArray()
  for (const { id, amount } of counts) {
    const a = must(await db.accounts.get(id)), off = amount - balance(a, all, today)
    if (off) await w.put('entries', { ...blank(now), accountId: id, date: today, amount: off, kind: 'correct', what: 'Difference found at a balance check' })
    await w.put('accounts', { ...a, counted: amount, countedOn: today, countedAt: now, updatedAt: now })
  }
})

export interface EntryInput { accountId: string; date: string; amount: number; kind: 'spend' | 'income' | 'refund'; what: string; category: string; pending: boolean; potId: string | null; oops: Avoid | null }
const signed = (kind: Entry['kind'], amount: number) => (kind === 'spend' ? -Math.abs(amount) : Math.abs(amount))
export const saveEntry = (id: string | null, p: EntryInput, now = Date.now()) => vetted([p.what], () => change(id ? 'Changed. What it said before is kept.' : p.kind === 'income' ? 'Money in saved' : p.kind === 'refund' ? 'Refund saved' : 'Spending saved', async (w) => {
  const had = id ? must(await db.entries.get(id)) : undefined, amount = signed(p.kind, p.amount), what = tidy(p.what); must(await db.accounts.get(p.accountId))
  if (had?.pairId) throw new Error('A move between accounts can only be removed.')
  const altered = had && (had.amount !== amount || had.date !== p.date || had.what !== what)
  const e: Entry = { ...blank(now), ...had, ...p, what, amount, category: tidy(p.category, 40), ...(had?.pending && !p.pending ? { clearedAt: now } : p.pending ? { clearedAt: null } : {}), fixes: altered ? [...had.fixes, { at: now, amount: had.amount, date: had.date, what: had.what }].slice(-20) : had?.fixes ?? [], updatedAt: now }
  await w.put('entries', e); await openPage(w, now); return e.id
}))
const halves = async (e: Entry) => (e.pairId ? db.entries.where('pairId').equals(e.pairId).toArray() : [e])
export const removeEntry = (id: string, now = Date.now()) => change('Removed. A record of it is kept.', async (w) => { for (const e of await halves(must(await db.entries.get(id)))) await w.put('entries', { ...e, gone: true, updatedAt: now }) })
export const returnEntry = (id: string, now = Date.now()) => change('Put back', async (w) => { for (const e of await halves(must(await db.entries.get(id)))) await w.put('entries', { ...e, gone: false, updatedAt: now }) })
export const clearEntry = (id: string, now = Date.now()) => change('Marked as gone through', async (w) => { for (const e of await halves(must(await db.entries.get(id)))) await w.put('entries', { ...e, pending: false, clearedAt: now, updatedAt: now }) })
/** One movement, two halves. The amounts may differ when the currencies do. */
export const transfer = (p: { from: string; to: string; out: number; in: number; date: string; pending: boolean }, now = Date.now()) => change('Move saved', async (w) => {
  if (p.from === p.to) throw new Error('Choose two different accounts.')
  const a = must(await db.accounts.get(p.from)), b = must(await db.accounts.get(p.to)), pairId = uid(), same = { date: p.date, kind: 'transfer' as const, pending: p.pending, pairId }
  await w.put('entries', { ...blank(now), ...same, accountId: a.id, amount: -Math.abs(p.out), what: `To ${b.name}` }); await w.put('entries', { ...blank(now), ...same, accountId: b.id, amount: Math.abs(p.in), what: `From ${a.name}` })
})

export type BillInput = Pick<Bill, 'name' | 'kind' | 'amount' | 'currency' | 'accountId' | 'every' | 'category'> & { next: string }
export const saveBill = (id: string | null, p: BillInput, now = Date.now()) => vetted([p.name], () => change('Saved', async (w) => { const had = id ? must(await db.bills.get(id)) : undefined; await w.put('bills', { seenOn: ymd(now), ended: false, ...had, ...p, name: tidy(p.name, 120), category: tidy(p.category, 40), day: had && had.next === p.next ? had.day : fromYmd(p.next).getDate(), ...stamp(had, now) }); await openPage(w, now) }))
/** Writes down that a bill was paid, or income arrived, and moves it to its next date. It pays nothing. */
export const settleBill = (id: string, p: { accountId: string; amount: number; date: string }, now = Date.now()) => change((b: Bill) => (b.kind === 'income' ? 'Written down as received' : 'Written down as paid'), async (w) => {
  const b = must(await db.bills.get(id)), next = b.next ? nextDate(b, b.next) : null; must(await db.accounts.get(p.accountId))
  await w.put('entries', { ...blank(now), accountId: p.accountId, date: p.date, amount: signed(b.kind === 'income' ? 'income' : 'spend', p.amount), kind: b.kind === 'income' ? 'income' : 'spend', what: b.name, category: b.category, billId: b.id })
  await w.put('bills', { ...b, next, ended: next === null, updatedAt: now }); return b
})
export const skipBill = (id: string, now = Date.now()) => change('Skipped to the next one', async (w) => { const b = must(await db.bills.get(id)), next = b.next ? nextDate(b, b.next) : null; await w.put('bills', { ...b, next, ended: next === null, updatedAt: now }) })
export const endBill = (id: string, now = Date.now()) => change('Ended here. If it is a subscription, cancel it with the company too.', async (w) => w.put('bills', { ...must(await db.bills.get(id)), ended: true, updatedAt: now }))
export const keepSub = (id: string, now = Date.now()) => change('Kept', async (w) => w.put('bills', { ...must(await db.bills.get(id)), seenOn: ymd(now), updatedAt: now }))

export const savePot = (id: string | null, p: Pick<Pot, 'name' | 'fun' | 'target' | 'by' | 'currency' | 'apart'>, now = Date.now()) => vetted([p.name], () => change('Saved', async (w) => { const had = id ? must(await db.pots.get(id)) : undefined; await w.put('pots', { put: 0, ended: false, ...had, ...p, name: tidy(p.name, 80), ...stamp(had, now) }); await openPage(w, now) }))
export const fillPots = (list: { id: string; amount: number }[], now = Date.now()) => change((n: number) => (n < 0 ? 'Taken out of the pot' : 'Kept aside'), async (w) => { let sum = 0; for (const x of list) { const p = must(await db.pots.get(x.id)); sum += x.amount; await w.put('pots', { ...p, put: p.put + x.amount, updatedAt: now }) } return sum })
export const endPot = (id: string, now = Date.now()) => change('Pot closed. Its money is free again.', async (w) => w.put('pots', { ...must(await db.pots.get(id)), ended: true, updatedAt: now }))

export const saveWish = (p: Pick<Wish, 'name' | 'price' | 'currency' | 'why' | 'mood' | 'until'>, now = Date.now()) => vetted([p.name, p.why], () => change('On your wishlist', async (w) => { await w.put('wishes', { ...p, name: tidy(p.name, 120), why: p.why.trim().slice(0, 500), state: 'want', ...stamp(undefined, now) }); await openPage(w, now) }))
export const setWish = (id: string, p: Partial<Pick<Wish, 'state' | 'until'>>, now = Date.now()) => change(p.state === 'gone' ? 'Let go' : p.state === 'bought' ? 'Marked as bought' : 'Changed', async (w) => w.put('wishes', { ...must(await db.wishes.get(id)), ...p, updatedAt: now }))
/** Bought: the wish and the spending in one step, so Undo takes back both. */
export const buyWish = (id: string | null, p: EntryInput, now = Date.now()) => vetted([p.what], () => change('Bought and written down', async (w) => {
  must(await db.accounts.get(p.accountId)); if (id) await w.put('wishes', { ...must(await db.wishes.get(id)), state: 'bought', updatedAt: now })
  await w.put('entries', { ...blank(now), ...p, what: tidy(p.what), category: tidy(p.category, 40), amount: -Math.abs(p.amount) })
}))

/** Puts new lines in the queue. Lines seen before are left out. Nothing counts until it is accepted. */
export const importLines = (accountId: string, list: Line[], now = Date.now()) => change((r: { added: number; known: number }) => (r.added === 1 ? '1 line to check' : `${r.added} lines to check`), async (w) => {
  must(await db.accounts.get(accountId)); const all = await db.entries.toArray(), had = new Set(all.filter((e) => e.accountId === accountId && e.key).map((e) => e.key)); let added = 0
  for (const l of list) { if (had.has(l.key)) continue; added++; await w.put('entries', { ...blank(now), accountId, date: l.date, amount: l.amount, kind: l.amount < 0 ? 'spend' : 'income', what: l.what, category: categoryFor(l.what, all), review: true, key: l.key }) }
  return { added, known: list.length - added }
})
export type Answer = 'keep' | 'same' | 'refund' | 'leave' | { move: string }
/** keep: it counts. same: it is one the person typed, so only that one counts. leave: not wanted. move: it went to, or came from, another of their accounts. */
export const answerLines = (ids: string[], how: Answer, category?: string, now = Date.now()) => change(ids.length === 1 ? 'Checked' : `${ids.length} checked`, async (w) => {
  for (const id of ids) {
    const e = must(await db.entries.get(id)); if (!e.review || e.gone) continue
    const kept: Entry = { ...e, review: false, updatedAt: now, category: tidy(category ?? e.category, 40) }
    if (how === 'leave') await w.put('entries', { ...e, gone: true, review: false, updatedAt: now })
    else if (how === 'same') { const t = twin(e, await db.entries.where('accountId').equals(e.accountId).toArray()); if (!t) { await w.put('entries', kept); continue } await w.put('entries', { ...t, key: e.key, pending: false, clearedAt: t.pending ? now : t.clearedAt, updatedAt: now }); await w.remove('entries', e.id) }
    else if (typeof how === 'object') {
      const other = must(await db.accounts.get(how.move)), mine = must(await db.accounts.get(e.accountId)), pairId = uid(); if (other.id === mine.id || other.currency !== mine.currency) throw new Error('Choose another account in the same currency.')
      // The other bank may have listed the same move already.
      const back = (await db.entries.where('accountId').equals(other.id).toArray()).find((x) => !x.gone && !x.pairId && x.key && x.amount === -e.amount && x.date >= addDays(e.date, -3) && x.date <= addDays(e.date, 3))
      await w.put('entries', { ...kept, kind: 'transfer', pairId, category: '' }); await w.put('entries', { ...blank(now), date: e.date, ...back, accountId: other.id, amount: -e.amount, kind: 'transfer', pairId, category: '', review: false, what: back?.what ?? `${e.amount < 0 ? 'From' : 'To'} ${mine.name}`, updatedAt: now })
    } else await w.put('entries', how === 'refund' ? { ...kept, kind: 'refund' } : kept)
  }
})
/** A fresh start: what is really there today, late bills moved to their next date, waiting bank lines put away. Old records stay as they are. */
export const freshStart = (counts: { id: string; amount: number }[], now = Date.now()) => change('A fresh start from today', async (w) => {
  const today = ymd(now)
  for (const { id, amount } of counts) await w.put('accounts', { ...must(await db.accounts.get(id)), counted: amount, countedOn: today, countedAt: now, updatedAt: now })
  for (const e of await db.entries.filter((x) => x.review && !x.gone).toArray()) await w.put('entries', { ...e, gone: true, review: false, updatedAt: now })
  for (const b of await db.bills.filter((x) => !x.ended && x.every !== 'once' && x.next !== null && x.next < today).toArray()) { let next: string | null = b.next; while (next && next < today) next = nextDate(b, next); await w.put('bills', { ...b, next, updatedAt: now }) }
  const p = { ...freshPrefs(), ...(await db.prefs.get('prefs')) }; await w.put('prefs', { ...p, money: { ...p.money, dateOn: today } })
})
