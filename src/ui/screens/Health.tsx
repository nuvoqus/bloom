'use client'
import { useState, type FormEvent, type ReactNode } from 'react'
import * as act from '../../core/actions.ts'
import { addDays, fromYmd } from '../../core/dates.ts'
import { bleeds, blankCheckIn, cycles, dosesOn, mentions, PARTS, reminderFile, summary, SYMPTOMS, takingOn, type Part } from '../../core/health.ts'
import type { Bleeding, CheckIn, LabResult, Med } from '../../core/types.ts'
import { run, useBloom } from '../ctx.tsx'
import { handOver } from '../files.ts'
import { Choice, Field, Fold } from '../parts.tsx'

const short = (d: string) => fromYmd(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
type Scale = 'energy' | 'mood' | 'stress' | 'focus' | 'food'
const scales: [Scale, string, [string, string, string]][] = [['energy', 'Energy', ['Low', 'Okay', 'High']], ['mood', 'Mood', ['Low', 'Okay', 'Good']], ['stress', 'Stress', ['Little', 'Some', 'A lot']], ['focus', 'Focus', ['Hard', 'Okay', 'Easy']]]
const flow: { value: Bleeding; label: string }[] = [{ value: 'none', label: 'None' }, { value: 'spotting', label: 'Spotting' }, { value: 'light', label: 'Light' }, { value: 'medium', label: 'Medium' }, { value: 'heavy', label: 'Heavy' }]
const much = ['', 'a little', 'some', 'a lot']

/** Tapping the chosen answer again takes it back. */
function Level({ c, k, label, words }: { c: CheckIn; k: Scale; label: string; words: [string, string, string] }) {
  return <Choice<number> label={label} value={c[k] ?? 0} options={words.map((w, i) => ({ value: i + 1, label: w }))} onPick={(v) => run(act.checkIn(c.id, { [k]: v === c[k] ? null : v }))} />
}
/** Saves when the person leaves the box, so half a number is never kept. */
function Amount({ label, value, max, step, onSave }: { label: string; value: number | null; max: number; step?: string; onSave: (n: number | null) => void }) {
  return <label className="flex flex-col gap-1.5"><span className="font-title text-lg">{label}</span><input key={value ?? 'none'} className="field max-w-40" type="number" inputMode="decimal" min={0} max={max} step={step ?? '1'} defaultValue={value ?? ''} onBlur={(e) => { const t = e.target.value, n = Number(t); if (!e.target.validity.badInput && (t === '' ? null : n) !== value && n >= 0 && n <= max) onSave(t === '' ? null : n) }} /></label>
}
function CheckInForm({ date }: { date: string }) {
  const { snap } = useBloom(), c = snap.checkins.find((x) => x.id === date) ?? blankCheckIn(date), { track, symptoms } = snap.prefs.health, on = (t: string) => track.includes(t)
  const shown = [...new Set([...symptoms, ...Object.keys(c.symptoms)])]
  return (
    <div className="flex flex-col gap-4">
      {on('daily') && scales.map(([k, label, w]) => <Level key={k} c={c} k={k} label={label} words={w} />)}
      {on('sleep') && <Amount label="Hours slept last night" value={c.sleep} max={24} step="0.25" onSave={(sleep) => run(act.checkIn(date, { sleep }))} />}
      {on('bleeding') && <Choice<Bleeding | ''> label="Bleeding" value={c.bleeding ?? ''} options={flow} onPick={(v) => run(act.checkIn(date, { bleeding: v === c.bleeding || !v ? null : v }))} />}
      {on('symptoms') && shown.length > 0 && <fieldset><legend className="font-title text-lg">Symptoms</legend><p className="mb-1.5 text-[15px] text-soft">Tap again for more: a little, some, a lot, then off.</p>
        <div className="flex flex-wrap gap-2">{shown.map((s) => { const n = c.symptoms[s] ?? 0; return <button key={s} type="button" aria-pressed={n > 0} className={`btn ${n ? 'btn-on' : 'btn-soft'}`} onClick={() => { const next = { ...c.symptoms }; if (n === 3) delete next[s]; else next[s] = (n + 1) as 1 | 2 | 3; void run(act.checkIn(date, { symptoms: next })) }}>{s}{n > 0 && `: ${much[n]}`}</button> })}</div></fieldset>}
      {on('food') && <Level c={c} k="food" label="Eating" words={['Hard', 'Okay', 'Good']} />}
      {on('movement') && <Amount label="Minutes of movement" value={c.movement} max={1440} onSave={(movement) => run(act.checkIn(date, { movement }))} />}
      {on('weight') && <Amount label="Weight in kg" value={c.weight} max={500} step="0.1" onSave={(weight) => run(act.checkIn(date, { weight }))} />}
      <label className="flex flex-col gap-1.5"><span className="font-title text-lg">Anything else?</span><textarea key={`${date}${c.note}`} rows={2} className="field" maxLength={2000} defaultValue={c.note} onBlur={(e) => { const note = e.target.value.trim(); if (note !== c.note) void run(act.checkIn(date, { note })) }} /></label>
    </div>
  )
}

/** On Today. Two taps are enough, and leaving it empty is fine. */
export function CheckInBlock() {
  const { snap, today, day, open } = useBloom(), c = snap.checkins.find((x) => x.id === today) ?? blankCheckIn(today), h = snap.prefs.health
  return (
    <section className="card" aria-label="Check-in"><h2 className="text-xl">How are you today?</h2><p className="text-[15px] text-soft">Skip it any time.</p>
      <div className="mt-2 flex flex-col gap-3"><Level c={c} k="energy" label="Energy" words={['Low', 'Okay', 'High']} /><Level c={c} k="mood" label="Mood" words={['Low', 'Okay', 'Good']} /></div>
      {h.lighter && c.energy === 1 && day.energy !== 'low' && !day.survival && <div className="mt-3 rounded-2xl bg-rest p-3"><p>You said your energy is low. Want an easier day?</p><button className="btn btn-main mt-2" onClick={() => run(act.setEnergy('low'))}>Make it a Misty day</button></div>}
      <button className="btn-text mt-1 -ml-2.5" onClick={() => open({ kind: 'page', id: 'body' })}>Add more</button>
    </section>
  )
}
function DoseRows({ date }: { date: string }) {
  const { snap } = useBloom()
  return <ul className="flex flex-col gap-1">{dosesOn(snap, date).map(({ med, time, taken }) => <li key={`${med.id}${time}`}><button aria-pressed={taken} className="flex min-h-13 w-full items-center gap-3 text-left" onClick={() => run(act.tickDose(med.id, date, time))}><span aria-hidden="true" className={`grid h-9 w-9 flex-none place-items-center rounded-full text-xl ${taken ? 'bg-main' : 'border-2 border-dashed border-line'}`}>{taken ? '✓' : ''}</span><span className="min-w-0 flex-1 break-words"><span className="block font-extrabold">{med.name}</span>{med.dose && <span className="block text-[15px] text-soft">{med.dose}</span>}</span><span className="text-[15px] text-soft">{taken ? 'Taken' : time}</span></button></li>)}</ul>
}
export function MedsToday() { const { today } = useBloom(); return <section className="card" aria-label="Medicine today"><h2 className="mb-1 text-xl">Medicine today</h2><DoseRows date={today} /></section> }


export function HealthSpace() {
  const { snap, today } = useBloom(), [date, setDate] = useState(today), h = snap.prefs.health, say = mentions(snap.checkins, today).filter((m) => !h.hushed.includes(m.id))
  return (
    <div className="flex flex-col gap-3">
      <p className="text-soft">A journal of what you notice. Everything is optional, and it stays on this device. It is not medical advice.</p>
      {say.length > 0 && <section className="card" aria-labelledby="mention"><h3 id="mention" className="text-xl">Worth mentioning to a clinician</h3><ul className="mt-1 flex flex-col gap-3">{say.map((m) => <li key={m.id}><p>{m.text}</p><div className="flex flex-wrap"><button className="btn-text -ml-2.5" onClick={() => run(act.saveQuestion(null, { text: m.text }).then(() => act.setHealth({ hushed: [...h.hushed, m.id] })))}>Add to my questions</button><button className="btn-text" onClick={() => run(act.setHealth({ hushed: [...h.hushed, m.id] }))}>I know about this</button></div></li>)}</ul>
        <p className="text-[15px] text-soft">Based on the <a className="underline" href="https://www.monash.edu/medicine/mchri/pcos/guideline" target="_blank" rel="noreferrer">international PCOS (now also PMOS) guideline</a> and the <a className="underline" href="https://www.nhs.uk/conditions/heavy-periods/" target="_blank" rel="noreferrer">NHS</a>. Some contraception, pregnancy and the years around menopause change what is usual. Bloom only counts what you recorded. For bleeding that soaks through very quickly, fainting or severe pain, get medical help now.</p></section>}
      <Fold title="Check in" open><label className="flex flex-col gap-1.5"><span className="font-title text-lg">Day</span><input type="date" className="field" max={today} value={date} onChange={(e) => { if (e.target.value && e.target.value <= today) setDate(e.target.value) }} /></label><CheckInForm key={date} date={date} /></Fold>
      <Fold title="Medicines"><Medicines /></Fold>
      <Fold title="My timeline"><Timeline onPick={setDate} /></Fold>
      <Fold title="Questions for an appointment"><Questions /></Fold>
      <Fold title="Test results"><Results /></Fold>
      <Fold title="Summary to share"><Summary /></Fold>
      <Fold title="Choose what to track"><Tracking /></Fold>
    </div>
  )
}

function Medicines() {
  const { snap, today } = useBloom(), [edit, setEdit] = useState<Med | 'new' | null>(null), [names, setNames] = useState(false), list = [...snap.meds].sort((a, b) => Number(!takingOn(a, today)) - Number(!takingOn(b, today)) || a.name.localeCompare(b.name)), timed = list.filter((m) => m.times.length && !m.stoppedOn)
  if (edit) return <MedForm m={edit === 'new' ? null : edit} onClose={() => setEdit(null)} />
  return (
    <>
      <DoseRows date={today} />
      {list.length > 0 && <ul className="divide-y divide-rest">{list.map((m) => <li key={m.id}><button className="flex min-h-12 w-full items-center justify-between gap-3 py-2 text-left" onClick={() => setEdit(m)}><span className="min-w-0 break-words"><span className="font-extrabold">{m.name}</span> {m.dose}</span><span className="flex-none text-[15px] text-soft">{m.stoppedOn ? `Stopped ${short(m.stoppedOn)}` : m.times.join(', ') || 'No set time'}</span></button></li>)}</ul>}
      <button className="btn btn-soft self-start" onClick={() => setEdit('new')}>Add a medicine</button>
      {timed.length > 0 && <div><p className="font-extrabold">Reminders on your phone</p><p className="text-[15px] text-soft">Bloom can’t ring while it’s closed, so it makes a daily alarm for your calendar app. Open the file on your phone and choose Add. If a time changes, or you stop, delete the old alarm there.</p>
        <label className="mt-1 flex min-h-11 items-center gap-3"><input type="checkbox" className="h-5 w-5 accent-(--accent)" checked={names} onChange={(e) => setNames(e.target.checked)} />Show the medicine’s name in the alarm</label>
        <div className="flex flex-wrap gap-2">{timed.map((m) => <button key={m.id} className="btn btn-soft" onClick={() => void handOver('bloom-reminder.ics', reminderFile(m, names, today), 'text/calendar')}>Alarm for {m.name}</button>)}</div></div>}
      <p className="text-[15px] text-soft">Write down what you were prescribed. Talk to a doctor or pharmacist before changing anything.</p>
    </>
  )
}
function MedForm({ m, onClose }: { m: Med | null; onClose: () => void }) {
  const { today } = useBloom(), [v, set] = useState({ name: m?.name ?? '', dose: m?.dose ?? '', times: m?.times ?? ['08:00'], startedOn: m?.startedOn ?? today, stoppedOn: m?.stoppedOn ?? null, note: m?.note ?? '' }), [ask, setAsk] = useState(false)
  const go = async (e: FormEvent) => { e.preventDefault(); if (v.name.trim() && await run(act.saveMed(m?.id ?? null, { ...v, times: v.times.filter(Boolean) }))) onClose() }
  return (
    <form className="flex flex-col gap-3" onSubmit={(e) => void go(e)}>
      <Field label="Name"><input className="field" required maxLength={120} value={v.name} onChange={(e) => set({ ...v, name: e.target.value })} /></Field>
      <Field label="Dose, as written on the box"><input className="field" maxLength={120} placeholder="500 mg" value={v.dose} onChange={(e) => set({ ...v, dose: e.target.value })} /></Field>
      <fieldset><legend className="font-title text-lg">Times each day</legend><div className="mt-1.5 flex flex-col gap-2">{v.times.map((t, i) => <div key={i} className="flex items-center gap-2"><input type="time" aria-label={`Time ${i + 1}`} className="field max-w-40" value={t} onChange={(e) => set({ ...v, times: v.times.map((x, j) => (j === i ? e.target.value : x)) })} /><button type="button" className="btn-text" aria-label={`Remove time ${i + 1}`} onClick={() => set({ ...v, times: v.times.filter((_, j) => j !== i) })}>Remove</button></div>)}
        {v.times.length < 8 && <button type="button" className="btn-text -ml-2.5 self-start" onClick={() => set({ ...v, times: [...v.times, '20:00'] })}>Add a time</button>}{!v.times.length && <p className="text-[15px] text-soft">No set time, for something taken only when needed.</p>}</div></fieldset>
      <Field label="Since"><input type="date" required className="field" value={v.startedOn} onChange={(e) => set({ ...v, startedOn: e.target.value })} /></Field>
      <Field label="Last day, if it has ended"><input type="date" className="field" min={v.startedOn} value={v.stoppedOn ?? ''} onChange={(e) => set({ ...v, stoppedOn: e.target.value || null })} /></Field>
      <Field label="Note"><textarea className="field" rows={2} maxLength={1000} value={v.note} onChange={(e) => set({ ...v, note: e.target.value })} /></Field>
      <div className="flex flex-wrap gap-2.5"><button className="btn btn-main">Save</button><button type="button" className="btn btn-soft" onClick={onClose}>Never mind</button>{m && <button type="button" className="btn-text" onClick={() => (ask ? void run(act.removeMed(m.id)).then((ok) => ok && onClose()) : setAsk(true))}>{ask ? 'Yes, delete it and its ticks' : 'Delete'}</button>}</div>
    </form>
  )
}

const tint: Record<Bleeding, string> = { none: 'transparent', spotting: 'var(--pink)', light: '#f3bfd1', medium: '#e895b2', heavy: '#b04873' }
function Timeline({ onPick }: { onPick: (d: string) => void }) {
  const { snap, today } = useBloom(), [n, more] = useState(14), by = new Map(snap.checkins.map((c) => [c.id, c])), list = [...snap.checkins].sort((a, b) => b.id.localeCompare(a.id)), b = bleeds(snap.checkins), gaps = cycles(b), days = Array.from({ length: 42 }, (_, i) => addDays(today, i - 41))
  const line = (c: CheckIn) => [...scales.map(([k, l, w]) => c[k] && `${l.toLowerCase()} ${w[c[k]! - 1]!.toLowerCase()}`), c.sleep !== null && `${c.sleep} h sleep`, c.bleeding && c.bleeding !== 'none' && `${c.bleeding} ${c.bleeding === 'spotting' ? '' : 'bleeding'}`.trim(), ...Object.entries(c.symptoms).map(([k, v]) => `${k.toLowerCase()}, ${much[v]}`), c.food && `eating ${['hard', 'okay', 'good'][c.food - 1]}`, c.movement !== null && `${c.movement} min movement`, c.weight !== null && `${c.weight} kg`, c.note].filter(Boolean).join(' · ')
  return (
    <>
      <div><p className="font-extrabold">The last six weeks</p><div className="mt-1.5 grid grid-cols-7 gap-1" role="img" aria-label={`Bleeding in the last six weeks: ${days.filter((d) => { const x = by.get(d)?.bleeding; return x && x !== 'none' }).map((d) => `${short(d)} ${by.get(d)!.bleeding}`).join(', ') || 'none recorded'}`}>{days.map((d) => { const c = by.get(d); return <span key={d} className={`grid h-9 place-items-center rounded-lg text-[13px] ${c ? 'ring-1 ring-line' : 'text-soft'}`} style={{ background: c?.bleeding ? tint[c.bleeding] : undefined, color: c?.bleeding && c.bleeding !== 'none' && c.bleeding !== 'spotting' ? (c.bleeding === 'heavy' ? '#fff' : '#40304f') : undefined, fontWeight: 800 }}>{Number(d.slice(8))}</span> })}</div><p className="mt-1.5 text-[15px] text-soft">Pink means bleeding, darker is heavier. An outline means you checked in. A plain day is unknown.</p></div>
      {gaps.length > 0 && <p>Days between starts: {gaps.slice(-6).join(', ')}. Yours don’t need to match a 28-day pattern, and Bloom won’t guess the next one.</p>}
      {list.length ? <ul className="divide-y divide-rest">{list.slice(0, n).map((c) => <li key={c.id} className="py-2"><p className="break-words"><span className="font-extrabold">{short(c.id)}</span> {line(c)}</p><div className="flex"><button className="btn-text -ml-2.5" aria-label={`Change ${short(c.id)}`} onClick={() => { onPick(c.id); document.querySelector('dialog')?.scrollTo({ top: 0 }) }}>Change</button><button className="btn-text" aria-label={`Delete ${short(c.id)}`} onClick={() => run(act.removeCheckIn(c.id))}>Delete</button></div></li>)}</ul> : <p className="text-soft">Nothing yet.</p>}
      {list.length > n && <button className="btn-text self-start" onClick={() => more(n + 30)}>Show earlier days</button>}
    </>
  )
}
function Questions() {
  const { snap } = useBloom(), [text, set] = useState(''), list = [...snap.questions].sort((a, b) => Number(a.asked) - Number(b.asked) || a.createdAt - b.createdAt)
  return (
    <>
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (text.trim()) void run(act.saveQuestion(null, { text: text.trim() })).then((ok) => ok && set('')) }}><input className="field" aria-label="A question to ask" placeholder="What do you want to ask?" maxLength={500} value={text} onChange={(e) => set(e.target.value)} /><button className="btn btn-main flex-none">Add</button></form>
      <ul className="divide-y divide-rest">{list.map((q) => <li key={q.id} className="py-2"><label className="flex min-h-11 items-center gap-3"><input type="checkbox" className="h-5 w-5 flex-none accent-(--accent)" checked={q.asked} onChange={() => run(act.saveQuestion(q.id, { asked: !q.asked }))} /><span className="min-w-0 break-words">{q.text}</span></label>
        {q.asked && <textarea aria-label={`What they said about: ${q.text}`} placeholder="What they said" rows={2} className="field" maxLength={2000} defaultValue={q.answer} onBlur={(e) => { if (e.target.value !== q.answer) void run(act.saveQuestion(q.id, { answer: e.target.value })) }} />}<button className="btn-text -ml-2.5" aria-label={`Delete question: ${q.text}`} onClick={() => run(act.removeQuestion(q.id))}>Delete</button></li>)}</ul>
    </>
  )
}
function Results() {
  const { snap, today } = useBloom(), blank = { date: today, name: '', value: '', unit: '', range: '', source: '' }, [v, set] = useState<(typeof blank & { id?: string }) | null>(null), list = [...snap.results].sort((a, b) => b.date.localeCompare(a.date))
  const put = (k: keyof typeof blank) => ({ className: 'field', maxLength: 120, value: v?.[k] ?? '', onChange: (e: { target: { value: string } }) => set({ ...v!, [k]: e.target.value }) })
  if (v) return (
    <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); const { id, ...rest } = v; void run(act.saveResult(id ?? null, rest)).then((ok) => ok && set(null)) }}>
      <Field label="Test"><input {...put('name')} required placeholder="Vitamin D" /></Field><Field label="Result, as written"><input {...put('value')} required /></Field><Field label="Unit"><input {...put('unit')} placeholder="nmol/L" /></Field><Field label="The lab’s range"><input {...put('range')} /></Field><Field label="Date"><input {...put('date')} type="date" required /></Field><Field label="Where it came from"><input {...put('source')} placeholder="Clinic or lab" /></Field>
      <div className="flex flex-wrap gap-2.5"><button className="btn btn-main">Save</button><button type="button" className="btn btn-soft" onClick={() => set(null)}>Never mind</button>{v.id && <button type="button" className="btn-text" onClick={() => void run(act.removeResult(v.id!)).then((ok) => ok && set(null))}>Delete</button>}</div>
    </form>
  )
  return (
    <>
      <p className="text-[15px] text-soft">Copy them as the lab wrote them. Bloom doesn’t say what they mean.</p>
      {list.length > 0 && <ul className="divide-y divide-rest">{list.map((r: LabResult) => <li key={r.id}><button className="flex min-h-12 w-full items-center justify-between gap-3 py-2 text-left" onClick={() => set(r)}><span className="min-w-0 break-words"><span className="font-extrabold">{r.name}</span> {r.value} {r.unit}{r.range && <span className="block text-[15px] text-soft">Lab range {r.range}</span>}</span><span className="flex-none text-[15px] text-soft">{short(r.date)}</span></button></li>)}</ul>}
      <button className="btn btn-soft self-start" onClick={() => set(blank)}>Add a result</button>
    </>
  )
}
function Summary() {
  const { snap, today } = useBloom(), [from, setFrom] = useState(addDays(today, -89)), [to, setTo] = useState(today), [parts, setParts] = useState<Part[]>(['bleeding', 'symptoms', 'meds', 'results', 'questions']), ok = from <= to, text = ok && parts.length ? summary(snap, from, to, parts) : ''
  return (
    <>
      <p className="text-[15px] text-soft">Choose the days and what goes in. Read it first. It’s only shared if you share it.</p>
      <div className="grid grid-cols-2 gap-2"><Field label="From"><input type="date" className="field" max={to} value={from} onChange={(e) => { if (e.target.value) setFrom(e.target.value) }} /></Field><Field label="To"><input type="date" className="field" min={from} max={today} value={to} onChange={(e) => { if (e.target.value) setTo(e.target.value) }} /></Field></div>
      <fieldset><legend className="font-title text-lg">Include</legend>{PARTS.map(([id, label]) => <label key={id} className="flex min-h-11 items-center gap-3"><input type="checkbox" className="h-5 w-5 accent-(--accent)" checked={parts.includes(id)} onChange={() => setParts(parts.includes(id) ? parts.filter((p) => p !== id) : [...parts, id])} />{label}</label>)}</fieldset>
      {text && <><pre tabIndex={0} aria-label="Summary preview" className="max-h-80 overflow-auto rounded-2xl bg-rest p-3 font-body text-[15px] whitespace-pre-wrap">{text}</pre><button className="btn btn-main self-start" onClick={() => void handOver(`health-summary-${to}.txt`, text)}>Save or share this summary</button></>}
    </>
  )
}
const TRACK = [['daily', 'Energy, mood, stress and focus'], ['sleep', 'Sleep'], ['bleeding', 'Bleeding'], ['symptoms', 'Symptoms'], ['food', 'Eating'], ['movement', 'Movement'], ['weight', 'Weight']] as const
function Tracking() {
  const { snap } = useBloom(), h = snap.prefs.health, [own, setOwn] = useState(''), flip = (list: string[], x: string) => (list.includes(x) ? list.filter((y) => y !== x) : [...list, x])
  const pinned = snap.prefs.pins.includes('checkin')
  return (
    <>
      <fieldset><legend className="font-title text-lg">Show in the check-in</legend>{TRACK.map(([id, label]) => <label key={id} className="flex min-h-11 items-center gap-3"><input type="checkbox" className="h-5 w-5 accent-(--accent)" checked={h.track.includes(id)} onChange={() => run(act.setHealth({ track: flip(h.track, id) }))} />{label}</label>)}</fieldset>
      <fieldset><legend className="font-title text-lg">My symptoms</legend><div className="mt-1.5 flex flex-wrap gap-2">{[...new Set([...SYMPTOMS, ...h.symptoms])].map((s) => <button key={s} type="button" aria-pressed={h.symptoms.includes(s)} className={`btn ${h.symptoms.includes(s) ? 'btn-on' : 'btn-soft'}`} onClick={() => run(act.setHealth({ symptoms: flip(h.symptoms, s) }))}>{s}</button>)}</div></fieldset>
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); const t = own.trim(); if (t && !h.symptoms.includes(t)) void run(act.setHealth({ symptoms: [...h.symptoms, t].slice(-30) })).then(() => setOwn('')) }}><input className="field" aria-label="Another symptom" placeholder="Something else" maxLength={40} value={own} onChange={(e) => setOwn(e.target.value)} /><button className="btn btn-soft flex-none">Add</button></form>
      <label className="flex min-h-11 items-center gap-3"><input type="checkbox" className="h-5 w-5 flex-none accent-(--accent)" checked={pinned} onChange={() => run(act.togglePin('checkin'))} />Keep a short check-in on Today</label>
      <label className="flex min-h-11 items-center gap-3"><input type="checkbox" className="h-5 w-5 flex-none accent-(--accent)" checked={h.lighter} onChange={() => run(act.setHealth({ lighter: !h.lighter }))} />When I say my energy is low, offer an easier day</label>
      <p className="text-[15px] text-soft">Removing something from the check-in keeps what you already wrote.</p>
    </>
  )
}
