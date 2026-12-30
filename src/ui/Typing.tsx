'use client'
import { useEffect, useMemo, useState } from 'react'
import { ending } from '../ai/client.ts'
import { finish } from '../core/words.ts'
import { useBloom, useDevice } from './ctx.tsx'

const lastLine = (t: string) => t.slice(t.lastIndexOf('\n') + 1).trimStart()
/** Endings from the person's own words at once; one from Claude after a pause, if they turned that on. */
export function useEndings(text: string, on: boolean) {
  const { words } = useBloom(), d = useDevice(), [hidden, hide] = useState(''), [far, setFar] = useState({ line: '', end: '' }), line = lastLine(text)
  const near = useMemo(() => (on && words ? finish(text, words) : []), [text, on, words])
  useEffect(() => {
    if (!on || !d.typing || !line) return
    const stop = new AbortController(), t = setTimeout(() => { void ending(line, stop.signal).then((end) => { if (!stop.signal.aborted) setFar({ line, end }) }) }, 600)
    return () => { clearTimeout(t); stop.abort() }
  }, [line, on, d.typing])
  const best = on && far.line === line && far.end.trim() ? [far.end] : []
  const offers = hidden === text ? [] : [...best, ...near.filter((n) => n.toLowerCase() !== best[0]?.toLowerCase())].slice(0, 3)
  return { offers, clear: () => hide(text) }
}
/** Each button shows the word being typed and how it would end. Right arrow takes the first. */
export function Endings({ text, offers, take }: { text: string; offers: string[]; take: (e: string) => void }) {
  if (!offers.length) return null
  const part = /\S*$/.exec(lastLine(text))![0]
  return (
    <div role="group" aria-label="Finish your words" className="mt-2 flex flex-wrap gap-2">
      {offers.map((o) => <button key={o} type="button" className="min-h-11 max-w-full rounded-2xl bg-rest px-3.5 py-1.5 text-left break-words" onClick={() => take(o)}><span className="text-soft">{part}</span>{o}</button>)}
    </div>
  )
}
