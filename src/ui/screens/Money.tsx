'use client'
import { useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { guess, lines, parse, toCsv, twin, type Columns } from '../../core/csv.ts'
import { addDays, daysBetween, fromYmd, ymd } from '../../core/dates.ts'
import * as act from '../../core/ledger.ts'
import { AVOID, avoidable, balance, billsDue, CATEGORIES, CURRENCIES, DIGITS, held, monthStart, plain, propose, read, safe, show, spent, STALE, TIPS, toReview, usual, weigh } from '../../core/money.ts'
import type { Account, AccountKind, Avoid, Bill, Currency, Entry, Pot, Wish } from '../../core/types.ts'
import { run, useBloom } from '../ctx.tsx'
import { handOver } from '../files.ts'
import { Capture, Choice, Dialog, Field, Fold } from '../parts.tsx'

const short = (d: string) => fromYmd(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
const useShow = () => { const { snap } = useBloom(); return (n: number, c: Currency = snap.prefs.money.currency, sign = false) => (snap.prefs.money.hide ? `••• ${c}` : show(n, c, sign)) }
const KINDS: { value: AccountKind; label: string }[] = [{ value: 'cash', label: 'Cash' }, { value: 'mobile', label: 'Mobile money' }, { value: 'bank', label: 'Bank' }, { value: 'savings', label: 'Savings' }, { value: 'debt', label: 'Money I owe' }]
const openAccounts = (l: Account[]) => l.filter((a) => !a.closed).sort((a, b) => KINDS.findIndex((k) => k.value === a.kind) - KINDS.findIndex((k) => k.value === b.kind) || a.createdAt - b.createdAt)

/** An amount typed as people write it. Says so when it cannot be read, instead of guessing. */
function Money({ label, value, onText, cur, minus, optional, hint }: { label: string; value: string; onText: (t: string) => void; cur: Currency; minus?: boolean; optional?: boolean; hint?: string }) {
  const id = useId(), n = read(value, cur), bad = value.trim() !== '' && (n === null || (!minus && n < 0))
  return <div className="flex flex-col gap-1.5"><label htmlFor={id} className="font-title text-lg">{label}</label><div className="flex items-center gap-2"><input id={id} className="field" inputMode={minus ? 'text' : 'decimal'} autoComplete="off" required={!optional} value={value} aria-invalid={bad} aria-describedby={bad || hint ? `${id}-h` : undefined} onChange={(e) => onText(e.target.value)} /><span className="flex-none font-extrabold">{cur}</span></div>{(bad || hint) && <p id={`${id}-h`} className="text-[15px] text-soft">{bad ? `Write it like ${show(1250000, cur).replace(` ${cur}`, '')}.` : hint}</p>}</div>
}
const good = (t: string, c: Currency, min = 1) => { const n = read(t, c); return n !== null && n >= min ? n : null }
function Pick({ label, value, onPick, children }: { label: string; value: string; onPick: (v: string) => void; children: ReactNode }) { return <Field label={label}><select className="field" value={value} onChange={(e) => onPick(e.target.value)}>{children}</select></Field> }
const AccountOptions = ({ list }: { list: Account[] }) => <>{list.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</>
function Category({ value, onPick }: { value: string; onPick: (v: string) => void }) {
  const { snap } = useBloom(), id = useId(), all = [...new Set([...CATEGORIES, ...snap.entries.map((e) => e.category).filter(Boolean)])]
  return <Field label="What kind?"><input className="field" list={id} maxLength={40} placeholder="Optional" value={value} onChange={(e) => onPick(e.target.value)} /><datalist id={id}>{all.map((c) => <option key={c} value={c} />)}</datalist></Field>
}
const Check = ({ on, flip, children }: { on: boolean; flip: () => void; children: ReactNode }) => <label className="flex min-h-11 items-center gap-3"><input type="checkbox" className="h-5 w-5 flex-none accent-(--accent)" checked={on} onChange={flip} /><span>{children}</span></label>
const Buttons = ({ save = 'Save', off, onClose, children }: { save?: string; off?: boolean; onClose?: () => void; children?: ReactNode }) => <div className="flex flex-wrap gap-2.5"><button className="btn btn-main" disabled={off}>{save}</button>{onClose && <button type="button" className="btn btn-soft" onClick={onClose}>Never mind</button>}{children}</div>
const Rows = ({ children }: { children: ReactNode }) => <ul className="divide-y divide-hair">{children}</ul>
const Row = ({ title, about, side, onClick }: { title: string; about?: string; side: ReactNode; onClick?: () => void }) => { const inner = <><span className="min-w-0 break-words"><span className="font-extrabold">{title}</span>{about && <span className="block text-[15px] text-soft">{about}</span>}</span><span className="flex-none text-right tabular-nums">{side}</span></>; return <li>{onClick ? <button className="flex min-h-12 w-full items-center justify-between gap-3 py-2 text-left" onClick={onClick}>{inner}</button> : <div className="flex min-h-12 items-center justify-between gap-3 py-2">{inner}</div>}</li> }

/** The one number, with everything it is made of a tap away. */
function SafeCard({ full }: { full?: boolean }) {
  const { snap, today } = useBloom(), r = safe(snap, today), money = useShow(), m = snap.prefs.money; if (!r) return null
  const line = (label: string, n: number) => <li className="flex justify-between gap-3 py-1"><span>{label}</span><span className="flex-none tabular-nums">{money(n)}</span></li>
  return (
    <section className={full ? 'card' : ''} aria-label="Good to spend">
      <p className="text-[15px] text-soft">{r.amount < 0 ? 'Short' : 'Good to spend'} until {short(r.until)}{r.sure ? '' : ', an estimate'}</p>
      <p className="font-title text-[32px] leading-tight break-words tabular-nums">{r.sure ? '' : 'About '}{money(Math.abs(r.amount))}</p>
      {!r.sure && <p className="text-[15px] text-soft">Estimate because: {r.doubts.join('; ')}.</p>}
      {r.amount < 0 && <p className="mt-1">Nothing is broken. See which bill could move, or what could come out of a pot.</p>}
      <details open={full && r.amount < 0}><summary className="btn-text -ml-2.5 inline-flex cursor-pointer items-center">How this is worked out</summary>
        <ul className="mt-1">{line('In cash, mobile money and bank', r.have)}{r.bills > 0 && line('Bills before then', -r.bills)}{r.pending > 0 && line('Payments on their way', -r.pending)}{r.pots > 0 && line('Kept in pots', -r.pots)}{r.buffer > 0 && line('Your cushion', -r.buffer)}</ul>
        {r.billsList.length > 0 && <p className="text-[15px] text-soft">Bills counted: {r.billsList.slice(0, 12).map((b) => `${b.bill.name} (${short(b.date)})`).join(', ')}{r.billsList.length > 12 && ' and more'}.</p>}
        <p className="text-[15px] text-soft">Money you expect is never counted before it arrives. Savings accounts and debts are not in this number{snap.accounts.some((a) => !a.closed && a.currency !== m.currency) ? ', and neither are accounts in other currencies' : ''}.</p>
      </details>
    </section>
  )
}
export function MoneyToday() {
  const { open } = useBloom()
  return <section className="card" aria-label="Money today"><SafeCard /><div className="mt-1 flex flex-wrap gap-2.5"><button className="btn btn-main" onClick={() => open({ kind: 'spend', id: null })}>Add spending</button><button className="btn btn-soft" onClick={() => open({ kind: 'page', id: 'money' })}>Open Money</button></div></section>
}

export function SpendSheet({ id }: { id: string | null }) {
  const { snap, today, open } = useBloom(), e = snap.entries.find((x) => x.id === id)
  if (e && (e.pairId || e.kind === 'correct')) return <Dialog title={e.what} onClose={() => open(null)}><p>{short(e.date)}, {show(e.amount, snap.accounts.find((a) => a.id === e.accountId)!.currency, true)}</p>{e.pairId && !e.gone && <button className="btn btn-soft self-start" onClick={() => run(act.removeEntry(e.id)).then(() => open(null))}>Remove this move</button>}</Dialog>
  return <Dialog title={e ? 'Change this' : 'Add spending'} onClose={() => open(null)}><EntryForm key={id} e={e} today={today} onDone={() => open(null)} /></Dialog>
}
function EntryForm({ e, today, onDone, start }: { e?: Entry; today: string; onDone: () => void; start?: Partial<act.EntryInput> }) {
  const { snap } = useBloom(), list = openAccounts(snap.accounts), all = e ? [...new Set([...list, ...snap.accounts.filter((a) => a.id === e.accountId)])] : list
  const last = [...snap.entries].filter((x) => x.kind === 'spend' && !x.review && list.some((a) => a.id === x.accountId)).sort((a, b) => b.createdAt - a.createdAt)[0]
  const [v, set] = useState<act.EntryInput>(() => ({ accountId: e?.accountId ?? last?.accountId ?? list[0]?.id ?? '', date: today, amount: 0, kind: 'spend', what: '', category: '', pending: false, potId: null, oops: null, ...start, ...(e && { date: e.date, kind: e.kind as 'spend', what: e.what, category: e.category, pending: e.pending, potId: e.potId, oops: e.oops }) }))
  const a = all.find((x) => x.id === v.accountId), cur = a?.currency ?? snap.prefs.money.currency, [t, setT] = useState(e ? plain(Math.abs(e.amount), cur) : ''), n = good(t, cur), pots = snap.pots.filter((p) => !p.ended && p.currency === cur && !p.apart)
  if (!a) return <p>First add an account, such as Cash, on the Money page.</p>
  return (
    <form className="flex flex-col gap-3" onSubmit={(ev: FormEvent) => { ev.preventDefault(); if (n) void run(act.saveEntry(e?.id ?? null, { ...v, amount: n })).then((ok) => ok && onDone()) }}>
      <Choice label="Which way?" value={v.kind} options={[{ value: 'spend', label: 'Spent' }, { value: 'income', label: 'Came in' }, { value: 'refund', label: 'Refund' }]} onPick={(kind) => set({ ...v, kind })} />
      <Money label="How much?" value={t} onText={setT} cur={cur} />
      <Field label="On what?"><input className="field" maxLength={200} placeholder="Optional" value={v.what} onChange={(x) => set({ ...v, what: x.target.value })} /></Field>
      <Pick label="Account" value={v.accountId} onPick={(accountId) => set({ ...v, accountId, potId: null })}><AccountOptions list={all} /></Pick>
      <details open={!!e}><summary className="btn-text -ml-2.5 inline-flex cursor-pointer items-center">More about it</summary><div className="mt-2 flex flex-col gap-3">
        <Category value={v.category} onPick={(category) => set({ ...v, category })} />
        <Field label="Day"><input type="date" required className="field" value={v.date} onChange={(x) => set({ ...v, date: x.target.value })} /></Field>
        {pots.length > 0 && v.kind !== 'income' && <Pick label="From a pot?" value={v.potId ?? ''} onPick={(p) => set({ ...v, potId: p || null })}><option value="">No</option>{pots.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Pick>}
        <Check on={v.pending} flip={() => set({ ...v, pending: !v.pending })}>Still on its way</Check>
        {v.kind === 'spend' && <Pick label="Could this one have been avoided?" value={v.oops ?? ''} onPick={(o) => set({ ...v, oops: (o || null) as Avoid | null })}><option value="">Not marked</option>{(Object.keys(AVOID) as Avoid[]).map((k) => <option key={k} value={k}>{AVOID[k]}</option>)}</Pick>}
      </div></details>
      {e && e.fixes.length > 0 && <p className="text-[15px] text-soft">Before: {e.fixes.map((f) => `${show(Math.abs(f.amount), cur)}, ${short(f.date)}${f.what ? `, ${f.what}` : ''}`).join('; ')}.</p>}
      <Buttons off={!n} onClose={onDone}>{e && !e.gone && <button type="button" className="btn-text" onClick={() => run(act.removeEntry(e.id)).then((ok) => ok && onDone())}>Remove</button>}</Buttons>
    </form>
  )
}

export function MoneySpace() {
  const { snap, today, open } = useBloom(), m = snap.prefs.money, list = openAccounts(snap.accounts), waiting = snap.entries.filter((e) => e.review && !e.gone), [last, setLast] = useState(false)
  const lately = snap.entries.some((e) => e.kind === 'income' && !e.review && !e.gone && daysBetween(e.date, today) <= 3 && e.date <= today)
  if (!list.length) return <><p className="text-soft">Bloom keeps the records and does the sums. It never connects to your bank and never moves money. Everything stays on this device.</p><section className="card"><h3 className="text-xl">Start with one account</h3><p className="mb-3 text-[15px] text-soft">Cash is a good one. What is in it right now is all Bloom needs. No old records.</p><AccountForm /></section></>
  const longAgo = list.every((a) => daysBetween(a.countedOn, today) > 45)
  return (
    <div className="flex flex-col gap-3">
      <SafeCard full />
      <div className="flex flex-wrap gap-2.5"><button className="btn btn-main" onClick={() => open({ kind: 'spend', id: null })}>Add spending</button><button className="btn btn-soft" aria-pressed={m.hide} onClick={() => run(act.setMoney({ hide: !m.hide }))}>{m.hide ? 'Show amounts' : 'Hide amounts'}</button></div>
      {longAgo && <FreshStart />}
      {waiting.length > 0 && <Fold title={`Check bank lines (${waiting.length})`} open><Review /></Fold>}
      {lately && <Fold title="Money came in. Share it out?"><Share /></Fold>}
      <Fold title="Accounts"><Accounts /></Fold>
      <Fold title="Bills and income"><Bills /></Fold>
      <Fold title="Pots"><Pots /></Fold>
      <Fold title="Do I still want this?"><Wishes /></Fold>
      <Fold title="A five-minute money date"><MoneyDate /></Fold>
      <Fold title="Where it went"><Went /></Fold>
      <Fold title="Everything written down"><List more={last} setMore={setLast} /></Fold>
      <Fold title="Bring in a bank file"><Import /></Fold>
      <Fold title="Money settings"><Settings /></Fold>
    </div>
  )
}

function AccountForm({ onDone }: { onDone?: () => void }) {
  const { snap } = useBloom(), [v, set] = useState({ name: '', kind: 'cash' as AccountKind, currency: snap.prefs.money.currency }), [t, setT] = useState(''), n = read(t, v.currency)
  return (
    <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); if (n !== null) void run(act.addAccount({ ...v, name: v.name.trim() || KINDS.find((k) => k.value === v.kind)!.label, counted: n })).then((ok) => ok && onDone?.()) }}>
      <Choice label="What is it?" value={v.kind} options={KINDS} onPick={(kind) => set({ ...v, kind })} />
      <Field label="Name"><input className="field" maxLength={80} placeholder={KINDS.find((k) => k.value === v.kind)!.label} value={v.name} onChange={(e) => set({ ...v, name: e.target.value })} /></Field>
      <Pick label="Currency" value={v.currency} onPick={(c) => set({ ...v, currency: c as Currency })}>{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</Pick>
      <Money label={v.kind === 'debt' ? 'How much is still owed?' : 'How much is in it now?'} value={t} onText={setT} cur={v.currency} minus={v.kind === 'bank'} />
      <Buttons save="Add account" off={n === null} onClose={onDone} />
    </form>
  )
}
function Accounts() {
  const { snap, today } = useBloom(), money = useShow(), [on, setOn] = useState<string | null>(null), list = openAccounts(snap.accounts), shut = snap.accounts.filter((a) => a.closed), a = list.find((x) => x.id === on)
  if (on === 'new') return <AccountForm onDone={() => setOn(null)} />
  if (on === 'move') return <MoveForm onDone={() => setOn(null)} />
  if (a) return <AccountEdit key={a.id} a={a} onDone={() => setOn(null)} />
  return (
    <>
      <Rows>{list.map((x) => { const age = daysBetween(x.countedOn, today); return <Row key={x.id} title={x.name} about={age === 0 ? 'Checked today' : `Checked ${short(x.countedOn)}${age > STALE ? ', worth another look' : ''}`} side={money(balance(x, snap.entries, today), x.currency)} onClick={() => setOn(x.id)} /> })}</Rows>
      <div className="flex flex-wrap gap-2.5"><button className="btn btn-soft" onClick={() => setOn('new')}>Add an account</button>{list.length > 1 && <button className="btn btn-soft" onClick={() => setOn('move')}>Moved between accounts</button>}</div>
      {shut.length > 0 && <p className="text-[15px] text-soft">Closed: {shut.map((x) => <button key={x.id} className="btn-text" onClick={() => run(act.closeAccount(x.id, false))}>Open {x.name} again</button>)}</p>}
    </>
  )
}
function AccountEdit({ a, onDone }: { a: Account; onDone: () => void }) {
  const { snap, today } = useBloom(), debt = a.kind === 'debt', now = balance(a, snap.entries, today), [t, setT] = useState(''), [name, setName] = useState(a.name), n = read(t, a.currency), real = n === null ? null : debt ? -Math.abs(n) : n
  return (
    <div className="flex flex-col gap-3">
      <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); if (real !== null) void run(act.countAccounts([{ id: a.id, amount: real }])).then((ok) => ok && onDone()) }}>
        <p>Bloom makes it {show(Math.abs(now), a.currency)}{now < 0 ? (debt ? ' still owed' : ' below zero') : ''}.</p>
        <Money label={debt ? 'What is really still owed?' : `What is really in ${a.name}?`} value={t} onText={setT} cur={a.currency} minus={!debt} hint="Bloom counts on from this number." />
        {real !== null && real !== now && <p className="text-[15px] text-soft">A difference of {show(Math.abs(real - now), a.currency)}. That’s normal, and you don’t have to find it.</p>}
        <Buttons save="Use this amount" off={real === null} onClose={onDone} />
      </form>
      <form className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); void run(act.renameAccount(a.id, name)) }}><Field label="Name"><input className="field" required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} /></Field><button className="btn btn-soft flex-none" disabled={name.trim() === a.name}>Rename</button></form>
      <button className="btn-text -ml-2.5 self-start" onClick={() => run(act.closeAccount(a.id, true)).then((ok) => ok && onDone())}>Close this account</button>
    </div>
  )
}
function MoveForm({ onDone }: { onDone: () => void }) {
  const { snap, today } = useBloom(), list = openAccounts(snap.accounts), [v, set] = useState({ from: list[0]!.id, to: list[1]!.id, date: today, pending: false }), [t, setT] = useState(''), [t2, setT2] = useState(''), a = list.find((x) => x.id === v.from)!, b = list.find((x) => x.id === v.to)!, same = a.currency === b.currency, out = good(t, a.currency), into = same ? out : good(t2, b.currency)
  return (
    <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); if (out && into) void run(act.transfer({ ...v, out, in: into })).then((ok) => ok && onDone()) }}>
      <p className="text-[15px] text-soft">For money you already moved, such as bank to mobile money or paying off a debt. It isn’t counted as spending.</p>
      <Pick label="From" value={v.from} onPick={(from) => set({ ...v, from })}><AccountOptions list={list} /></Pick><Pick label="To" value={v.to} onPick={(to) => set({ ...v, to })}><AccountOptions list={list} /></Pick>
      <Money label={same ? 'How much?' : 'How much left?'} value={t} onText={setT} cur={a.currency} />{!same && <Money label="How much arrived?" value={t2} onText={setT2} cur={b.currency} />}
      <Field label="Day"><input type="date" required className="field" value={v.date} onChange={(e) => set({ ...v, date: e.target.value })} /></Field><Check on={v.pending} flip={() => set({ ...v, pending: !v.pending })}>Still on its way</Check>
      <p className="text-[15px] text-soft">If there was a fee, add it as spending.</p>
      <Buttons off={!out || !into || a.id === b.id} onClose={onDone} />
    </form>
  )
}

const EVERY: { value: Bill['every']; label: string }[] = [{ value: 'month', label: 'Every month' }, { value: 'week', label: 'Every week' }, { value: 'quarter', label: 'Every 3 months' }, { value: 'year', label: 'Every year' }, { value: 'once', label: 'Just once' }]
function Bills() {
  const { snap, today } = useBloom(), money = useShow(), [on, setOn] = useState<{ id: string | null; pay?: boolean } | null>(null), list = snap.bills.filter((b) => !b.ended).sort((a, b) => (a.next ?? '').localeCompare(b.next ?? '')), b = list.find((x) => x.id === on?.id)
  if (on && b && on.pay) return <PayForm b={b} onDone={() => setOn(null)} />
  if (on) return <BillForm key={on.id} b={b} onDone={() => setOn(null)} />
  return (
    <>
      {list.length ? <Rows>{list.map((x) => <li key={x.id} className="py-2"><div className="flex items-center justify-between gap-3"><span className="min-w-0 break-words"><span className="font-extrabold">{x.name}</span><span className="block text-[15px] text-soft">{x.next && x.next < today ? 'Was due' : x.kind === 'income' ? 'Expected' : 'Due'} {x.next && short(x.next)}{x.kind === 'subscription' && ', subscription'}</span></span><span className="flex-none tabular-nums">{x.amount ? money(x.kind === 'income' ? x.amount : -x.amount, x.currency, true) : 'Varies'}</span></div><div className="flex flex-wrap"><button className="btn-text -ml-2.5" aria-label={`${x.kind === 'income' ? 'It arrived' : 'I paid it'}: ${x.name}`} onClick={() => setOn({ id: x.id, pay: true })}>{x.kind === 'income' ? 'It arrived' : 'I paid it'}</button><button className="btn-text" aria-label={`Skip ${x.name} once`} onClick={() => run(act.skipBill(x.id))}>Skip</button><button className="btn-text" aria-label={`Change ${x.name}`} onClick={() => setOn({ id: x.id })}>Change</button></div></li>)}</Rows> : <p className="text-soft">Add rent, internet, your salary or anything that comes round. Bills show on Today three days before they’re due.</p>}
      <button className="btn btn-soft self-start" onClick={() => setOn({ id: null })}>Add a bill or income</button>
      <p className="text-[15px] text-soft">Bloom never pays anything. “I paid it” only writes it down.</p>
    </>
  )
}
function BillForm({ b, onDone }: { b?: Bill; onDone: () => void }) {
  const { snap, today } = useBloom(), [v, set] = useState({ name: b?.name ?? '', kind: b?.kind ?? ('bill' as Bill['kind']), currency: b?.currency ?? snap.prefs.money.currency, accountId: b?.accountId ?? null, every: b?.every ?? ('month' as Bill['every']), category: b?.category ?? '', next: b?.next ?? today }), [t, setT] = useState(b?.amount ? plain(b.amount, b.currency) : ''), n = t.trim() ? good(t, v.currency, 0) : 0
  return (
    <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); if (n !== null) void run(act.saveBill(b?.id ?? null, { ...v, amount: n })).then((ok) => ok && onDone()) }}>
      <Choice label="What is it?" value={v.kind} options={[{ value: 'bill', label: 'Bill' }, { value: 'subscription', label: 'Subscription' }, { value: 'income', label: 'Income' }]} onPick={(kind) => set({ ...v, kind })} />
      <Field label="Name"><input className="field" required maxLength={120} value={v.name} onChange={(e) => set({ ...v, name: e.target.value })} /></Field>
      <Money label="How much?" optional value={t} onText={setT} cur={v.currency} hint="Leave it empty if it changes each time." />
      <Pick label="Currency" value={v.currency} onPick={(c) => set({ ...v, currency: c as Currency })}>{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</Pick>
      <Pick label="How often?" value={v.every} onPick={(x) => set({ ...v, every: x as Bill['every'] })}>{EVERY.map((x) => <option key={x.value} value={x.value}>{x.label}</option>)}</Pick>
      <Field label="Next date"><input type="date" required className="field" value={v.next} onChange={(e) => set({ ...v, next: e.target.value })} /></Field>
      {v.kind !== 'income' && <Category value={v.category} onPick={(category) => set({ ...v, category })} />}
      <Buttons off={n === null || !v.name.trim() || !v.next} onClose={onDone}>{b && <button type="button" className="btn-text" onClick={() => run(act.endBill(b.id)).then((ok) => ok && onDone())}>It has ended</button>}</Buttons>
    </form>
  )
}
function PayForm({ b, onDone }: { b: Bill; onDone: () => void }) {
  const { snap, today } = useBloom(), list = openAccounts(snap.accounts), [acc, setAcc] = useState(list.find((a) => a.id === b.accountId)?.id ?? [...snap.entries].reverse().find((e) => e.billId === b.id && list.some((a) => a.id === e.accountId))?.accountId ?? list.find((a) => a.currency === b.currency)?.id ?? list[0]?.id ?? ''), a = list.find((x) => x.id === acc), cur = a?.currency ?? b.currency
  const [t, setT] = useState(b.amount && cur === b.currency ? plain(b.amount, cur) : ''), [date, setDate] = useState(today), n = good(t, cur)
  return (
    <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); if (n) void run(act.settleBill(b.id, { accountId: acc, amount: n, date })).then((ok) => ok && onDone()) }}>
      <p className="font-title text-lg">{b.name}</p><Pick label={b.kind === 'income' ? 'Into' : 'From'} value={acc} onPick={setAcc}><AccountOptions list={list} /></Pick><Money label="How much?" value={t} onText={setT} cur={cur} /><Field label="Day"><input type="date" required className="field" max={today} value={date} onChange={(e) => setDate(e.target.value)} /></Field>
      <Buttons save="Write it down" off={!n} onClose={onDone} />
    </form>
  )
}

function Pots() {
  const { snap } = useBloom(), money = useShow(), [on, setOn] = useState<string | null>(null), list = snap.pots.filter((p) => !p.ended), p = list.find((x) => x.id === on)
  if (on) return <PotForm key={on} p={p} onDone={() => setOn(null)} />
  return (
    <>
      <p className="text-[15px] text-soft">A pot keeps part of your money out of “good to spend”. It stays in the same account.</p>
      {list.length > 0 && <Rows>{list.map((x) => { const n = held(x, snap.entries); return <li key={x.id}><button className="w-full py-2 text-left" onClick={() => setOn(x.id)}><span className="flex justify-between gap-3"><span className="min-w-0 font-extrabold break-words">{x.name}</span><span className="flex-none tabular-nums">{money(n, x.currency)}</span></span>{x.target ? <><span className="mt-1.5 block h-2.5 overflow-hidden rounded-full bg-rest"><span className="block h-full rounded-full bg-main" style={{ width: `${Math.max(0, Math.min(100, (n / x.target) * 100))}%` }} /></span><span className="text-[15px] text-soft">of {money(x.target, x.currency)}{x.by && ` by ${short(x.by)}`}</span></> : <span className="text-[15px] text-soft">{x.fun ? 'For enjoying, no questions asked' : 'No goal set'}</span>}</button></li> })}</Rows>}
      <button className="btn btn-soft self-start" onClick={() => setOn('new')}>Add a pot</button>
    </>
  )
}
function PotForm({ p, onDone }: { p?: Pot; onDone: () => void }) {
  const { snap } = useBloom(), cur = p?.currency ?? snap.prefs.money.currency, [v, set] = useState({ name: p?.name ?? '', fun: p?.fun ?? false, by: p?.by ?? '', apart: p?.apart ?? false }), [t, setT] = useState(p?.target ? plain(p.target, cur) : ''), [add, setAdd] = useState(''), n = t.trim() ? good(t, cur) : null, more = good(add, cur), inside = p ? held(p, snap.entries) : 0
  return (
    <div className="flex flex-col gap-4">
      {p && <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); if (more) void run(act.fillPots([{ id: p.id, amount: more }])).then((ok) => ok && setAdd('')) }}><p>{show(inside, cur)} in {p.name}.</p><Money label="Add or take out" value={add} onText={setAdd} cur={cur} /><div className="flex flex-wrap gap-2.5"><button className="btn btn-main" disabled={!more}>Keep this aside</button><button type="button" className="btn btn-soft" disabled={!more || more > inside} onClick={() => run(act.fillPots([{ id: p.id, amount: -more! }])).then((ok) => ok && setAdd(''))}>Take this out</button></div></form>}
      <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); void run(act.savePot(p?.id ?? null, { ...v, by: v.by || null, target: n, currency: cur })).then((ok) => ok && onDone()) }}>
        <Field label="What is it for?"><input className="field" required maxLength={80} placeholder="Laptop, school fees, a new hobby" value={v.name} onChange={(e) => set({ ...v, name: e.target.value })} /></Field>
        <Money label="Goal" optional value={t} onText={setT} cur={cur} hint="Optional." /><Field label="By when?"><input type="date" className="field" value={v.by} onChange={(e) => set({ ...v, by: e.target.value })} /></Field>
        <Check on={v.fun} flip={() => set({ ...v, fun: !v.fun })}>This is fun money</Check><Check on={v.apart} flip={() => set({ ...v, apart: !v.apart })}>It already sits in a savings account</Check>
        <Buttons off={!v.name.trim() || (t.trim() !== '' && n === null)} onClose={onDone}>{p && <button type="button" className="btn-text" onClick={() => run(act.endPot(p.id)).then((ok) => ok && onDone())}>Close this pot</button>}</Buttons>
      </form>
    </div>
  )
}
function Share() {
  const { snap, today } = useBloom(), plan = propose(snap, today), cur = snap.prefs.money.currency, [t, set] = useState<Record<string, string>>({}), r = safe(snap, today), val = (id: string, n: number) => t[id] ?? plain(n, cur), sums = plan.map((x) => read(val(x.pot.id, x.amount) || '0', cur)), bad = sums.some((n) => n === null || n < 0), total = sums.reduce<number>((a, b) => a + (b ?? 0), 0)
  if (!r) return null
  if (!plan.length) return <p>{r.amount <= 0 ? 'Bills come first this time. Nothing needs to go into a pot.' : 'Bills before your next payday are already kept back. Add a pot with a goal and Bloom will suggest an amount for it here.'}</p>
  return (
    <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); void run(act.fillPots(plan.map((x, i) => ({ id: x.pot.id, amount: sums[i]! })).filter((x) => x.amount))) }}>
      <p>Bills until {short(r.until)} are already kept back. This is only an idea, so change any number.</p>
      {plan.map((x) => <Money key={x.pot.id} label={x.pot.name} value={val(x.pot.id, x.amount)} onText={(v) => set({ ...t, [x.pot.id]: v })} cur={cur} optional />)}
      <p>{total > r.amount ? 'That’s more than there is.' : `Leaves ${show(r.amount - total, cur)} good to spend.`}</p><Buttons save="Keep these aside" off={bad || total <= 0 || total > r.amount} />
    </form>
  )
}

function Wishes() {
  const { snap, today } = useBloom(), money = useShow(), [on, setOn] = useState<string | null>(null), [buy, setBuy] = useState(false), list = snap.wishes.filter((w) => w.state === 'want').sort((a, b) => (a.until ?? '').localeCompare(b.until ?? '')), w = list.find((x) => x.id === on)
  if (on === 'new') return <WishForm onDone={() => setOn(null)} />
  if (w && buy) return <BuyForm w={w} onDone={() => { setBuy(false); setOn(null) }} />
  if (w) return <><Weigh w={w} />{w.why && <p>You said: {w.why}</p>}<p className="text-[15px] text-soft">On your list since {short(ymd(w.createdAt))}.</p><div className="flex flex-wrap gap-2.5"><button className="btn btn-soft" onClick={() => setBuy(true)}>I bought it</button><button className="btn btn-soft" onClick={() => run(act.setWish(w.id, { until: addDays(today, 7) })).then(() => setOn(null))}>Ask me in a week</button><button className="btn btn-soft" onClick={() => run(act.setWish(w.id, { state: 'gone' })).then(() => setOn(null))}>I don’t want it now</button><button className="btn-text" onClick={() => setOn(null)}>Back</button></div></>
  return (
    <>
      <p className="text-[15px] text-soft">For something that caught your eye. It’s a place to think, not a rule. You can skip it any time.</p>
      {list.length > 0 && <Rows>{list.map((x) => <Row key={x.id} title={x.name} about={!x.until || x.until <= today ? 'Ready to look at again' : `Waiting until ${short(x.until)}`} side={money(x.price, x.currency)} onClick={() => setOn(x.id)} />)}</Rows>}
      <button className="btn btn-soft self-start" onClick={() => setOn('new')}>Something caught my eye</button>
    </>
  )
}
function Weigh({ w }: { w: Pick<Wish, 'name' | 'price' | 'currency'> }) {
  const { snap, today } = useBloom(), x = weigh(w, snap, today), c = snap.prefs.money.currency
  return <div className="rounded-2xl bg-rest p-3"><p className="font-title text-xl break-words">{w.name}</p><p>{show(w.price, w.currency)}</p>{x.left !== null && <p className="mt-1">{x.left >= 0 ? `You’d have ${show(x.left, c)} left to spend after it.` : `It’s ${show(-x.left, c)} more than is good to spend now.`}</p>}{x.fun && <p>{x.fun.left >= 0 ? `Your ${x.fun.name} pot covers it.` : `Your ${x.fun.name} pot covers part of it.`}</p>}{x.goal && x.goal.share > 0 && <p>It’s about {x.goal.share}% of your goal for {x.goal.name}.</p>}{x.price === null && <p>Add an exchange rate in Money settings to compare it.</p>}</div>
}
function WishForm({ onDone }: { onDone: () => void }) {
  const { snap, today } = useBloom(), [v, set] = useState({ name: '', currency: snap.prefs.money.currency, why: '', mood: null as Wish['mood'] }), [t, setT] = useState(''), [buy, setBuy] = useState(false), n = good(t, v.currency), save = (until: string | null) => { if (n && v.name.trim()) void run(act.saveWish({ ...v, price: n, until })).then((ok) => ok && onDone()) }
  if (buy && n) return <BuyForm w={{ id: null, ...v, price: n }} onDone={onDone} />
  return (
    <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); save(addDays(today, 1)) }}>
      <Field label="What is it?"><input className="field" required maxLength={120} value={v.name} onChange={(e) => set({ ...v, name: e.target.value })} /></Field><Money label="Price" value={t} onText={setT} cur={v.currency} /><Pick label="Currency" value={v.currency} onPick={(c) => set({ ...v, currency: c as Currency })}>{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</Pick>
      <Field label="Why do I want it?"><textarea className="field" rows={2} maxLength={500} placeholder="Optional" value={v.why} onChange={(e) => set({ ...v, why: e.target.value })} /></Field>
      <Choice<number> label="How do I feel right now? Optional" value={v.mood ?? 0} options={[{ value: 1, label: 'Low' }, { value: 2, label: 'Okay' }, { value: 3, label: 'Excited' }]} onPick={(m) => set({ ...v, mood: (m === v.mood ? null : m) as Wish['mood'] })} />
      {n && v.name.trim() && <Weigh w={{ ...v, price: n }} />}
      <div className="flex flex-wrap gap-2.5"><button className="btn btn-main" disabled={!n || !v.name.trim()}>Wait a day</button><button type="button" className="btn btn-soft" disabled={!n || !v.name.trim()} onClick={() => save(addDays(today, 7))}>Wait a week</button><button type="button" className="btn btn-soft" disabled={!n || !v.name.trim()} onClick={() => save(null)}>Just keep it on the list</button><button type="button" className="btn btn-soft" disabled={!n || !v.name.trim()} onClick={() => setBuy(true)}>I’m buying it</button><button type="button" className="btn-text" onClick={onDone}>Never mind</button></div>
    </form>
  )
}
function BuyForm({ w, onDone }: { w: Pick<Wish, 'name' | 'price' | 'currency'> & { id: string | null }; onDone: () => void }) {
  const { snap, today } = useBloom(), list = openAccounts(snap.accounts), [acc, setAcc] = useState(list.find((a) => a.currency === w.currency)?.id ?? list[0]!.id), cur = list.find((a) => a.id === acc)!.currency, [t, setT] = useState(cur === w.currency ? plain(w.price, cur) : ''), [pot, setPot] = useState(''), n = good(t, cur), pots = snap.pots.filter((p) => !p.ended && !p.apart && p.currency === cur)
  return <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); if (n) void run(act.buyWish(w.id, { accountId: acc, date: today, amount: n, kind: 'spend', what: w.name, category: '', pending: false, potId: pot || null, oops: null })).then((ok) => ok && onDone()) }}><p>Enjoy it.</p><Money label="What did it cost?" value={t} onText={setT} cur={cur} /><Pick label="Paid from" value={acc} onPick={(v) => { setAcc(v); setPot('') }}><AccountOptions list={list} /></Pick>{pots.length > 0 && <Pick label="From a pot?" value={pot} onPick={setPot}><option value="">No</option>{pots.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Pick>}<Buttons save="Write it down" off={!n} onClose={onDone} /></form>
}

/** Several balances at once. Empty boxes are left as they are. */
function CountForm({ list, save, onSave }: { list: Account[]; save: string; onSave: (c: { id: string; amount: number }[]) => Promise<unknown> }) {
  const [t, set] = useState<Record<string, string>>({}), got = list.filter((a) => t[a.id]?.trim()).map((a) => { const n = read(t[a.id]!, a.currency); return { id: a.id, amount: n === null ? NaN : a.kind === 'debt' ? -Math.abs(n) : n } })
  return <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); void run(onSave(got)) }}>{list.map((a) => <Money key={a.id} label={a.kind === 'debt' ? `${a.name}, still owed` : a.name} optional minus={a.kind === 'bank'} value={t[a.id] ?? ''} onText={(v) => set({ ...t, [a.id]: v })} cur={a.currency} />)}<Buttons save={save} off={!got.length || got.some((g) => Number.isNaN(g.amount))} /></form>
}
function FreshStart() {
  const { snap, today } = useBloom(), late = snap.bills.filter((b) => !b.ended && b.every !== 'once' && b.next && b.next < today)
  return <section className="card"><h3 className="text-xl">Been a while? Start from today</h3><p>Say what’s in each account now. Nothing old needs sorting.</p>{late.length > 0 && <p className="mt-1">These bills will move to their next date: {late.map((b) => b.name).join(', ')}. If one is still unpaid, add it again as “Just once”.</p>}<div className="mt-3"><CountForm list={openAccounts(snap.accounts)} save="Start from today" onSave={act.freshStart} /></div></section>
}
function MoneyDate() {
  const { snap, today } = useBloom(), money = useShow(), [step, setStep] = useState(0), list = openAccounts(snap.accounts), old = list.filter((a) => daysBetween(a.countedOn, today) > 6), soon = billsDue(snap, today, 14), subs = toReview(snap, today), on = snap.entries.filter((e) => e.pending && !e.gone && !e.review && e.amount < 0)
  const next = <button className="btn btn-soft self-start" onClick={() => setStep(step + 1)}>Next</button>, head = (t: string) => <p className="font-title text-lg">{step + 1} of 5. {t}</p>
  if (step === 0) return <>{head('What is in each account?')}{old.length ? <CountForm list={old} save="Save these" onSave={act.countAccounts} /> : <p>All checked this week.</p>}{next}</>
  if (step === 1) return <>{head('What is still on its way?')}{on.length ? <Rows>{on.map((e) => <li key={e.id} className="flex items-center justify-between gap-3 py-2"><span className="min-w-0 break-words">{e.what || e.category || 'Payment'}, {money(-e.amount, snap.accounts.find((a) => a.id === e.accountId)?.currency)}</span><button className="btn btn-soft flex-none" aria-label={`${e.what || 'Payment'} went through`} onClick={() => run(act.clearEntry(e.id))}>Went through</button></li>)}</Rows> : <p>Nothing waiting.</p>}{next}</>
  if (step === 2) return <>{head('What is coming in two weeks?')}{soon.length ? <Rows>{soon.map((b) => <Row key={b.id} title={b.name} about={short(b.next!)} side={b.amount ? money(b.amount, b.currency) : 'Varies'} />)}</Rows> : <p>Nothing on the list.</p>}{next}</>
  if (step === 3) return <>{head('Do I still use these?')}{subs.length ? <Rows>{subs.map((b) => <li key={b.id} className="py-2"><p><span className="font-extrabold">{b.name}</span>, {money(b.amount, b.currency)}</p><div className="flex flex-wrap gap-2.5"><button className="btn btn-soft" onClick={() => run(act.keepSub(b.id))}>Keep it</button><button className="btn btn-soft" onClick={() => run(act.endBill(b.id))}>I cancelled it</button></div></li>)}</Rows> : <p>No subscription needs a look. Bloom asks every three months.</p>}{next}</>
  if (step === 4) return <>{head('One small thing for your money?')}<p className="text-soft">Optional. It goes on your list like anything else.</p><Capture label="One small money step" placeholder="Set one bill to pay itself" button="Add" more={{ areaId: 'money' }} /><button className="btn btn-main self-start" onClick={() => run(act.setMoney({ dateOn: today })).then(() => setStep(5))}>Finish</button></>
  return <><p>That’s it. Your numbers are fresh.</p><button className="btn-text -ml-2.5 self-start" onClick={() => setStep(0)}>Go round again</button></>
}

function Went() {
  const { snap, today } = useBloom(), money = useShow(), m = snap.prefs.money, now = spent(snap, monthStart(today), today), u = usual(snap, today), names = [...new Set([...Object.keys(now), ...Object.keys(m.budgets)])].sort((a, b) => (now[b] ?? 0) - (now[a] ?? 0)), av = avoidable(snap, today), pays = snap.bills.some((b) => b.kind === 'income' && !b.ended)
  return (
    <>
      <p className="font-extrabold">This month so far</p>
      {names.length ? <Rows>{names.map((k) => { const n = now[k] ?? 0, b = m.budgets[k], d = u?.before[k]; return <li key={k} className="py-2"><p className="flex justify-between gap-3"><span className="min-w-0 break-words">{k}</span><span className="flex-none tabular-nums">{money(n)}</span></p>{b && <><span className="mt-1 block h-2.5 overflow-hidden rounded-full bg-rest"><span className="block h-full rounded-full bg-deep" style={{ width: `${Math.max(0, Math.min(100, (n / b) * 100))}%` }} /></span><span className="text-[15px] text-soft">{n <= b ? `${money(b - n)} left of ${money(b)}` : `${money(n - b)} past ${money(b)}`}</span></>}{d !== undefined && <span className="block text-[15px] text-soft">Usually about {money(d)} by now</span>}</li> })}</Rows> : <p className="text-soft">Nothing yet this month.</p>}
      <p className="text-[15px] text-soft">{u ? `“Usually” is your own average for the same days in ${u.months} earlier months.${pays ? ' Paydays and trips move it around.' : ''}` : 'After two fuller months, this also shows what’s usual for you.'} Moves between accounts aren’t spending.</p>
      {av.length > 0 && <><p className="font-extrabold">Costs you marked, last 12 months</p><Rows>{av.map((x) => <li key={x.kind} className="py-2"><p className="flex justify-between gap-3"><span>{AVOID[x.kind]} ({x.count})</span><span className="flex-none tabular-nums">{money(x.total)}</span></p><p className="text-[15px] text-soft">{TIPS[x.kind]}</p></li>)}</Rows></>}
    </>
  )
}
function List({ more, setMore }: { more: boolean; setMore: (b: boolean) => void }) {
  const { snap, open } = useBloom(), money = useShow(), acc = new Map(snap.accounts.map((a) => [a.id, a])), all = snap.entries.filter((e) => !e.review && !e.gone).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt), gone = snap.entries.filter((e) => e.gone && !(e.pairId && e.amount > 0)).sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 50)
  const save = () => void handOver('bloom-money.csv', '\ufeff' + toCsv([['Date', 'Account', 'Currency', 'Amount', 'Kind', 'What', 'Category', 'Still on its way', 'Removed'], ...snap.entries.filter((e) => !e.review).sort((a, b) => a.date.localeCompare(b.date)).map((e) => { const c = acc.get(e.accountId)!.currency; return [e.date, acc.get(e.accountId)!.name, c, e.amount / 10 ** DIGITS[c], e.kind, e.what, e.category, e.pending ? 'yes' : '', e.gone ? 'yes' : ''] })]), 'text/csv')
  return (
    <>
      {all.length ? <Rows>{all.slice(0, more ? 500 : 15).map((e) => <Row key={e.id} title={e.what || e.category || (e.amount < 0 ? 'Spending' : 'Money in')} about={`${short(e.date)}, ${acc.get(e.accountId)?.name}${e.category && e.what ? `, ${e.category}` : ''}${e.pending ? ', on its way' : ''}`} side={money(e.amount, acc.get(e.accountId)?.currency, true)} onClick={() => open({ kind: 'spend', id: e.id })} />)}</Rows> : <p className="text-soft">Nothing yet.</p>}
      <div className="flex flex-wrap gap-2.5">{!more && all.length > 15 && <button className="btn btn-soft" onClick={() => setMore(true)}>Show more</button>}{all.length > 0 && <button className="btn btn-soft" onClick={save}>Save as a spreadsheet file</button>}</div>
      {all.length > 0 && <p className="text-[15px] text-soft">The file isn’t locked, so keep it somewhere private.</p>}
      {gone.length > 0 && <details><summary className="btn-text -ml-2.5 inline-flex cursor-pointer items-center">Removed</summary><Rows>{gone.map((e) => <li key={e.id} className="flex items-center justify-between gap-3 py-2"><span className="min-w-0 break-words">{short(e.date)}, {e.what || 'No name'}, {money(e.amount, acc.get(e.accountId)?.currency, true)}</span><button className="btn btn-soft flex-none" aria-label={`Put back ${e.what}`} onClick={() => run(act.returnEntry(e.id))}>Put back</button></li>)}</Rows></details>}
    </>
  )
}

function Import() {
  const { snap } = useBloom(), list = openAccounts(snap.accounts), input = useRef<HTMLInputElement>(null), [acc, setAcc] = useState(list[0]!.id), [rows, setRows] = useState<string[][] | null>(null), [c, setC] = useState<Columns | null>(null), [note, say] = useState(''), cur = list.find((a) => a.id === acc)!.currency
  const take = async (f: File | undefined) => {
    if (!f) return; say(''); setRows(null)
    if (f.size > 8_000_000) return say('That file is too large. Export a shorter time from your bank.')
    const bytes = new Uint8Array(await f.arrayBuffer()); if (/\.(xlsx?|pdf)$/i.test(f.name) || (bytes[0] === 0x50 && bytes[1] === 0x4b) || bytes[0] === 0x25) return say('This looks like Excel or PDF. In your bank or in Excel, save it as CSV and choose that file.')
    let text: string; try { text = new TextDecoder('utf-8', { fatal: true }).decode(bytes) } catch { text = new TextDecoder('windows-1252').decode(bytes) }
    const r = parse(text); if (r.length < 2) return say('No lines found in that file.')
    setRows(r); setC(guess(r))
  }
  const got = rows && c ? lines(rows, c, cur) : null, head = rows && c ? rows[c.head]! : [], col = (label: string, k: 'date' | 'what' | 'amount' | 'out' | 'in' | 'ref') => <Pick label={label} value={String(c![k])} onPick={(v) => setC({ ...c!, [k]: Number(v) })}><option value="-1">Not in this file</option>{head.map((h, i) => <option key={i} value={i}>{h || `Column ${i + 1}`}</option>)}</Pick>
  return (
    <>
      <p className="text-[15px] text-soft">Export a CSV file from your bank or mobile money and choose it here. It’s read on this device. Nothing counts until you’ve checked it, and lines you brought in before are left out.</p>
      <Pick label="Which account is it for?" value={acc} onPick={setAcc}><AccountOptions list={list} /></Pick>
      <button className="btn btn-soft self-start" onClick={() => input.current?.click()}>Choose a CSV file</button><input ref={input} type="file" accept=".csv,.txt,.tsv,text/csv,text/plain" className="sr-only" tabIndex={-1} aria-label="Bank file" onChange={(e) => { void take(e.target.files?.[0]); e.target.value = '' }} />
      <p role="status">{note}</p>
      {got && c && <><p className="font-extrabold">{got.lines.length} lines read{got.bad > 0 && `, ${got.bad} left out because the date or amount wasn’t clear`}</p>
        <Rows>{got.lines.slice(0, 4).map((l) => <Row key={l.key} title={l.what || 'No name'} about={fromYmd(l.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })} side={show(l.amount, cur, true)} />)}</Rows>
        <p>Do these look right? Money out should have a minus.</p>
        <details open={!got.lines.length || !c.sure}><summary className="btn-text -ml-2.5 inline-flex cursor-pointer items-center">Fix the columns</summary><div className="mt-2 flex flex-col gap-3">{!c.sure && <p>The dates could be read two ways. Please check the months above.</p>}<Choice label="Dates are written" value={c.order} options={[{ value: 'dmy', label: 'Day first' }, { value: 'mdy', label: 'Month first' }]} onPick={(order) => setC({ ...c, order })} />{col('Date', 'date')}{col('Words', 'what')}{col('Amount', 'amount')}{c.amount < 0 && col('Money out', 'out')}{c.amount < 0 && col('Money in', 'in')}{col('Reference number', 'ref')}</div></details>
        <div className="flex flex-wrap gap-2.5"><button className="btn btn-main" disabled={!got.lines.length} onClick={() => run(act.importLines(acc, got.lines).then((r) => { setRows(null); say(r.added ? `${r.added} lines are waiting at the top to be checked.${r.known ? ` ${r.known} were here already.` : ''}` : 'Every line in that file is already here.') }))}>Yes, bring them in</button><button className="btn btn-soft" onClick={() => setRows(null)}>Never mind</button></div></>}
    </>
  )
}
function Review() {
  const { snap } = useBloom(), list = snap.entries.filter((e) => e.review && !e.gone).sort((a, b) => a.date.localeCompare(b.date) || a.key!.localeCompare(b.key!)), e = list[0]!, a = snap.accounts.find((x) => x.id === e.accountId)!, t = twin(e, snap.entries), easy = list.filter((x) => !twin(x, snap.entries))
  return (
    <>
      <Line key={e.id} e={e} a={a} typed={t} />
      {easy.length > 1 && <details><summary className="btn-text -ml-2.5 inline-flex cursor-pointer items-center">Do them all at once</summary><Rows>{easy.slice(0, 200).map((x) => <Row key={x.id} title={x.what || 'No name'} about={`${short(x.date)}${x.category ? `, ${x.category}` : ''}`} side={show(x.amount, snap.accounts.find((y) => y.id === x.accountId)!.currency, true)} />)}</Rows><p className="text-[15px] text-soft">Money moved between your own accounts would count as spending this way. Check those one by one.</p><button className="btn btn-soft mt-2" onClick={() => run(act.answerLines(easy.slice(0, 200).map((x) => x.id), 'keep'))}>These {Math.min(200, easy.length)} are right</button></details>}
    </>
  )
}
function Line({ e, a, typed }: { e: Entry; a: Account; typed?: Entry }) {
  const { snap } = useBloom(), [cat, setCat] = useState(e.category), [move, setMove] = useState(''), others = openAccounts(snap.accounts).filter((x) => x.id !== a.id && x.currency === a.currency), go = (h: act.Answer) => void run(act.answerLines([e.id], h, cat))
  return (
    <div className="flex flex-col gap-3 rounded-2xl bg-rest p-3">
      <p><span className="font-title text-xl break-words">{e.what || 'No name'}</span><span className="block">{show(e.amount, a.currency, true)}, {short(e.date)}, {a.name}</span></p>
      {typed && <p>You wrote down {typed.what || 'something'} for the same amount on {short(typed.date)}. Is it the same one?</p>}
      {typed && <button className="btn btn-main self-start" onClick={() => go('same')}>Yes, count it once</button>}
      <Category value={cat} onPick={setCat} />
      <div className="flex flex-wrap gap-2.5"><button className={`btn ${typed ? 'btn-soft' : 'btn-main'}`} onClick={() => go('keep')}>{typed ? 'No, it’s another one' : 'That’s right'}</button>{e.amount > 0 && <button className="btn btn-soft" onClick={() => go('refund')}>It’s a refund</button>}<button className="btn btn-soft" onClick={() => go('leave')}>Leave it out</button></div>
      {others.length > 0 && <div className="flex items-end gap-2"><div className="min-w-0 flex-1"><Pick label={e.amount < 0 ? 'I moved it to' : 'I moved it from'} value={move} onPick={setMove}><option value="">Not a move</option><AccountOptions list={others} /></Pick></div><button className="btn btn-soft flex-none" disabled={!move} onClick={() => go({ move })}>Save move</button></div>}
    </div>
  )
}

function Settings() {
  const { snap, today } = useBloom(), m = snap.prefs.money, [cushion, setCushion] = useState(m.buffer ? plain(m.buffer, m.currency) : ''), b = cushion.trim() ? good(cushion, m.currency, 0) : 0, [cat, setCat] = useState(''), [lim, setLim] = useState(''), limit = good(lim, m.currency), [r, setR] = useState({ c: (m.currency === 'USD' ? 'EUR' : 'USD') as Currency, rate: '', from: '' }), rate = Number(r.rate.replace(',', '.')), used = snap.accounts.length > 0
  return (
    <>
      <Choice label="Good to spend looks ahead" value={m.horizon} options={[{ value: 'payday', label: 'Until payday' }, { value: 'week', label: 'A week' }, { value: 'month', label: '30 days' }]} onPick={(horizon) => run(act.setMoney({ horizon }))} />
      {m.horizon === 'payday' && !snap.bills.some((x) => x.kind === 'income' && !x.ended) && <p className="text-[15px] text-soft">Add your income under Bills so Bloom knows your payday. Until then it looks 30 days ahead.</p>}
      <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); if (b !== null) void run(act.setMoney({ buffer: b })) }}><Money label="Cushion to always keep" optional value={cushion} onText={setCushion} cur={m.currency} /><Buttons save="Save cushion" off={b === null || b === m.buffer} /></form>
      <Pick label="Main currency" value={m.currency} onPick={(c) => { if (!used || (!m.buffer && !Object.keys(m.budgets).length)) void run(act.setMoney({ currency: c as Currency, rates: {} })) }}>{CURRENCIES.map((c) => <option key={c} disabled={c !== m.currency && used && (!!m.buffer || Object.keys(m.budgets).length > 0)}>{c}</option>)}</Pick>
      <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); if (limit && cat.trim()) void run(act.setMoney({ budgets: { ...m.budgets, [cat.trim()]: limit } })).then(() => { setCat(''); setLim('') }) }}><p className="font-title text-lg">Monthly amounts to aim for</p>{Object.entries(m.budgets).map(([k, n]) => <div key={k} className="flex items-center justify-between gap-3"><span className="min-w-0 break-words">{k}, {show(n, m.currency)}</span><button type="button" className="btn-text" aria-label={`Remove ${k}`} onClick={() => run(act.setMoney({ budgets: Object.fromEntries(Object.entries(m.budgets).filter(([x]) => x !== k)) }))}>Remove</button></div>)}<Category value={cat} onPick={setCat} /><Money label="Each month" value={lim} onText={setLim} cur={m.currency} optional /><Buttons save="Add amount" off={!limit || !cat.trim()} /></form>
      <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); if (rate > 0 && r.c !== m.currency) void run(act.setMoney({ rates: { ...m.rates, [r.c]: { rate, on: today, from: r.from.trim().slice(0, 80) } } })).then(() => setR({ ...r, rate: '', from: '' })) }}><p className="font-title text-lg">Exchange rates</p>{Object.entries(m.rates).map(([k, x]) => <p key={k}>1 {k} = {x.rate} {m.currency}<span className="block text-[15px] text-soft">{x.from ? `From ${x.from}, ` : 'Typed by you, '}{short(x.on)}</span></p>)}<Pick label="Currency" value={r.c} onPick={(c) => setR({ ...r, c: c as Currency })}>{CURRENCIES.filter((c) => c !== m.currency).map((c) => <option key={c}>{c}</option>)}</Pick><Field label={`1 ${r.c} in ${m.currency}`}><input className="field" inputMode="decimal" value={r.rate} onChange={(e) => setR({ ...r, rate: e.target.value })} /></Field><Field label="Where is this rate from?"><input className="field" maxLength={80} placeholder="My bank" value={r.from} onChange={(e) => setR({ ...r, from: e.target.value })} /></Field><Buttons save="Save rate" off={!(rate > 0 && rate < 1e9)} /></form>
    </>
  )
}
