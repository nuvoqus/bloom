'use client'
import type { ReactNode } from 'react'
import { Icon } from './art.tsx'
import { useBloom } from './ctx.tsx'

/** The same on every main screen: its name, Search and "I'm stuck", always in the same places. Settings sits on My Life. */
export function Top({ title, sub, gear = false }: { title: string; sub?: ReactNode; gear?: boolean }) {
  const { open, go } = useBloom()
  return (
    <header className="flex items-center justify-between gap-2">
      <div className="min-w-0"><h1 className="text-[clamp(22px,7vw,28px)]">{title}</h1>{sub && <p className="text-[15px] break-words text-soft">{sub}</p>}</div>
      <div className="flex flex-none items-center"><button className="grid size-11 place-items-center rounded-2xl" aria-label="Search" onClick={() => open({ kind: 'search' })}><Icon name="search" size={23} /></button>
        {gear && <button className="grid size-11 place-items-center rounded-2xl" aria-label="Settings" onClick={() => go('settings')}><Icon name="gear" size={23} /></button>}
        <button className="btn min-h-11 bg-lav px-3.5 whitespace-nowrap" onClick={() => open({ kind: 'stuck' })}>I’m stuck</button></div>
    </header>
  )
}
/** Screens one step in: a way back, and what this is. */
export function TopBack({ title, to, label }: { title: string; to: string; label: string }) {
  return <header className="flex items-center gap-1"><a href={`#${to}`} aria-label={`Back to ${label}`} className="-ml-3 grid size-11 flex-none place-items-center rounded-2xl"><Icon name="back" size={26} /></a><h1 className="min-w-0 flex-1 pr-8 text-center text-xl">{title}</h1></header>
}
