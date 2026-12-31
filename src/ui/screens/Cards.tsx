'use client'
import { useState } from 'react'
import * as act from '../../core/actions.ts'
import { readCards, round, type Recall } from '../../core/items.ts'
import type { Card } from '../../core/types.ts'
import { run, useBloom } from '../ctx.tsx'
import { Dialog, Field, Fold } from '../parts.tsx'

/** Question cards on the Study page. */
export function CardsFold() {
  const { snap, today, open } = useBloom(), ready = snap.cards.filter((c) => c.due <= today).length, topics = [...new Set(snap.cards.map((c) => c.topic))].sort(), [topic, setTopic] = useState(''), [front, setFront] = useState(''), [back, setBack] = useState(''), [many, setMany] = useState(''), [q, find] = useState(''), [fix, setFix] = useState<Card | null>(null)
  const found = q.trim() ? snap.cards.filter((c) => `${c.front} ${c.back} ${c.topic}`.toLowerCase().includes(q.trim().toLowerCase())).slice(0, 20) : [], n = readCards(many).length
  const add = () => run(act.saveCard(fix?.id ?? null, { topic, front, back })).then((ok) => { if (ok) { setFront(''); setBack(''); setFix(null) } })
  return (
    <Fold title={`Practice cards${snap.cards.length ? ` (${snap.cards.length})` : ''}`}>
      <p className="text-soft">{!snap.cards.length ? 'Trying to remember helps more than reading again. Write a question, then practise in short rounds.' : ready ? `${ready} ready to practise. A round is ten at most.` : 'None are waiting. They come back a little later each time you know them.'}</p>
      {ready > 0 && <button className="btn btn-main self-start" onClick={() => open({ kind: 'cards', topic: null })}>Practise now</button>}
      {ready > 0 && topics.length > 1 && <div className="flex flex-wrap gap-2">{topics.filter((t) => snap.cards.some((c) => c.topic === t && c.due <= today)).map((t) => <button key={t} className="btn btn-soft" onClick={() => open({ kind: 'cards', topic: t })}>{t || 'No topic'}</button>)}</div>}
      <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); void add() }}><Field label="Question"><textarea required className="field [field-sizing:content]" rows={1} maxLength={1000} value={front} onChange={(e) => setFront(e.target.value)} /></Field><Field label="Answer"><textarea required className="field [field-sizing:content]" rows={1} maxLength={2000} value={back} onChange={(e) => setBack(e.target.value)} /></Field><Field label="Topic, if you like"><input className="field" list="topics" maxLength={80} value={topic} onChange={(e) => setTopic(e.target.value)} /></Field><datalist id="topics">{topics.map((t) => <option key={t} value={t} />)}</datalist><button className="btn btn-soft self-start">{fix ? 'Save the change' : 'Add the card'}</button></form>
      <details><summary className="btn-text -ml-2.5 inline-flex cursor-pointer items-center">Add many at once</summary><div className="mt-1 flex flex-col gap-2"><Field label="One on each line, as question :: answer"><textarea className="field max-h-60" rows={4} value={many} onChange={(e) => setMany(e.target.value)} /></Field><button className="btn btn-soft self-start" disabled={!n} onClick={() => run(act.addCards(many, topic)).then((ok) => ok && setMany(''))}>{n ? `Add ${n}` : 'Add'}</button></div></details>
      {snap.cards.length > 0 && <><input type="search" className="field" aria-label="Find a card" placeholder="Find a card to change" value={q} onChange={(e) => find(e.target.value)} />{found.length > 0 && <ul className="divide-y divide-hair">{found.map((c) => <li key={c.id} className="flex items-center justify-between gap-2 py-1"><span className="min-w-0 break-words">{c.front}</span><span className="flex flex-none"><button className="btn-text" onClick={() => { setFix(c); setTopic(c.topic); setFront(c.front); setBack(c.back) }}>Change</button><button className="btn-text" onClick={() => run(act.removeCard(c.id))}>Delete</button></span></li>)}</ul>}</>}
    </Fold>
  )
}

/** Remember first, then look. Stopping at any card keeps every answer given. */
export function CardsSheet({ topic }: { topic: string | null }) {
  const { snap, today, open } = useBloom(), [list] = useState(() => round(snap.cards, today, topic)), [at, setAt] = useState(0), [shown, show] = useState(false), c = list[at], back = () => open(null)
  const say = (how: Recall) => { if (c) void run(act.answerCard(c.id, how)).then((ok) => { if (ok) { setAt(at + 1); show(false) } }) }
  return (
    <Dialog title={topic || 'Practice'} onClose={back}>
      {!c ? <><p className="text-xl">That’s the round. {at} {at === 1 ? 'card' : 'cards'} practised.</p><button className="btn btn-main self-start" onClick={back}>Back to Learning</button></> : <>
        <p className="text-[15px] text-soft">{at + 1} of {list.length}{c.topic && !topic ? `, ${c.topic}` : ''}</p>
        <div className="card flex min-h-44 flex-col justify-center gap-3 text-center" aria-live="polite"><p className="font-title text-2xl break-words whitespace-pre-wrap">{c.front}</p>{shown && <p className="border-t border-rest pt-3 text-xl break-words whitespace-pre-wrap">{c.back}</p>}</div>
        {!shown ? <><p className="text-center text-soft">Say or write your answer first, even a guess.</p><button className="btn btn-main" onClick={() => show(true)}>Show the answer</button></> : <div className="flex gap-2">{([['again', 'Not yet'], ['nearly', 'Nearly'], ['yes', 'I knew it']] as const).map(([v, l]) => <button key={v} className="btn btn-soft flex-1 px-1" onClick={() => say(v)}>{l}</button>)}</div>}
        <button className="btn-text self-center" onClick={back}>Stop here</button></>}
    </Dialog>
  )
}
