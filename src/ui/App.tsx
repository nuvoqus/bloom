'use client'
import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useMemo, useRef, useState } from 'react'
import { init, load } from '../core/db.ts'
import { anchorsOn, blankDay, capOf, liveSession, splitAnchors } from '../core/day.ts'
import { daysBetween, ymd } from '../core/dates.ts'
import type { MusicLink } from '../core/types.ts'
import { say } from '../core/change.ts'
import { learn, ownWords } from '../core/words.ts'
import { finishLink } from '../music/spotify.ts'
import { shapeOf } from '../core/shape.ts'
import { onSupport } from '../safety/index.ts'
import { BloomContext, useNow, useTab, type Sheet, type Tab } from './ctx.tsx'
import { MusicDock } from './Music.tsx'
import { SpendSheet } from './screens/Money.tsx'
import { Toast } from './parts.tsx'
import { Sticker, type StickerName } from './stickers.tsx'
import { Calendar, EventSheet, SearchSheet } from './screens/Calendar.tsx'
import { AssessmentSheet, CourseSheet, NewAssessmentSheet } from './screens/Study.tsx'
import { Now } from './screens/Now.tsx'
import { PlanSheet } from './screens/Deck.tsx'
import { Reset } from './screens/Reset.tsx'
import { FitsSheet, PageSheet, PickSheet, StuckSheet, SupportSheet, TaskSheet, Welcome } from './screens/Sheets.tsx'
import { Today } from './screens/Today.tsx'
import { Vault } from './screens/Vault.tsx'

const nav: { id: Tab; label: string; sticker: StickerName }[] = [{ id: 'today', label: 'Today', sticker: 'sun' }, { id: 'now', label: 'Now', sticker: 'star' }, { id: 'calendar', label: 'Calendar', sticker: 'calendar' }, { id: 'vault', label: 'Vault', sticker: 'book' }, { id: 'reset', label: 'Reset', sticker: 'flower' }]

export function App() {
  const [boot, setBoot] = useState<{ last: string } | 'broken' | null>(null)
  const snap = useLiveQuery(async () => (boot && boot !== 'broken' ? load() : undefined), [boot])
  const [tab, go] = useTab(), [sheet, open] = useState<Sheet>(null), [player, listen] = useState<MusicLink | null>(null), [help, setHelp] = useState<{ retry: () => void } | null>(null)
  const live = snap && liveSession(snap.sessions), now = useNow(!!live && live.leftMs === null), today = ymd(now), main = useRef<HTMLElement>(null)
  useEffect(() => {
    let gone = false
    init().then((last) => { if (!gone) setBoot((b) => b ?? { last }) }, () => { if (!gone) setBoot('broken') })
    void finishLink().then((line) => { if (line) { go('now'); say(line) } })
    onSupport((_, retry) => setHelp({ retry }))
    if ('serviceWorker' in navigator && process.env.NODE_ENV === 'production') void navigator.serviceWorker.register('/sw.js').catch(() => {})
    return () => { gone = true; onSupport(null) }
  }, [])
  const look = snap?.prefs
  useEffect(() => { if (!look) return; const d = document.documentElement.dataset; d.theme = look.theme; d.mode = look.mode; d.letters = look.letters; d.size = look.size; d.calm = String(look.calm) }, [look])
  useEffect(() => { window.scrollTo(0, 0) }, [tab])
  const value = useMemo(() => {
    if (!snap || !boot || boot === 'broken') return null
    const day = snap.days.find((d) => d.id === today) ?? blankDay(today), id = live?.taskId ?? snap.prefs.nowTaskId, open1 = splitAnchors(anchorsOn(snap.tasks, today), capOf(day)).active.find((t) => t.status === 'open')
    const nowTask = snap.tasks.find((t) => t.id === id && t.status === 'open') ?? open1
    return { snap, today, now, day, live, nowTask, shape: shapeOf(snap, day, now), awayDays: daysBetween(boot.last, today) }
  }, [snap, boot, today, now, live])

  const words = useMemo(() => (snap && value?.shape.typing ? learn(ownWords(snap)) : null), [snap, value?.shape.typing])

  if (boot === 'broken') return <main className="mx-auto max-w-xl p-8"><h1 className="text-3xl">Bloom can’t save here</h1><p className="mt-3">This browser is blocking storage, often because of a private window. Open Bloom in a normal window, then try again.</p><button className="btn btn-main mt-4" onClick={() => location.reload()}>Try again</button></main>
  if (!value) return <main className="grid min-h-dvh place-items-center" aria-busy="true"><p className="text-soft">Opening your planner</p></main>
  if (!value.snap.prefs.welcomed) return <Welcome />
  const Screen = { today: Today, now: Now, calendar: Calendar, vault: Vault, reset: Reset }[tab]
  return (
    <BloomContext value={{ ...value, tab, go, sheet, open, words, player, listen }}>
      <div aria-hidden="true" className="pointer-events-none fixed inset-x-0 top-0 z-20 h-[calc(18px+env(safe-area-inset-top))]" style={{ background: 'linear-gradient(var(--bg) env(safe-area-inset-top), transparent)' }} />
      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-30 flex justify-center bg-rail px-1.5 pt-1.5 pb-(--under) lg:inset-x-auto lg:inset-y-6 lg:left-6 lg:w-24 lg:flex-col lg:justify-start lg:self-start lg:rounded-3xl lg:p-1.5">
        {nav.map((n) => <a key={n.id} href={`#${n.id}`} aria-current={tab === n.id ? 'page' : undefined} className={`flex min-h-14 min-w-0 max-w-28 flex-1 flex-col items-center justify-center gap-0.5 rounded-[18px] text-[13px] sm:text-sm font-extrabold lg:max-h-24 ${tab === n.id ? 'bg-card text-ink' : 'text-ink'}`}><Sticker name={n.sticker} size={28} />{n.label}</a>)}
      </nav>
      <main ref={main} className={`mx-auto flex max-w-xl flex-col gap-5 px-5 pt-[calc(22px+env(safe-area-inset-top))] pb-[calc(var(--bar)+80px)] lg:pb-24 ${tab === 'now' || tab === 'reset' ? '' : 'lg:max-w-[min(62rem,calc(100vw-17rem))]'}`}><Screen />{player && <MusicDock key={player.id} link={player} />}</main>
      {sheet?.kind === 'stuck' && <StuckSheet />}{sheet?.kind === 'fits' && <FitsSheet />}{sheet?.kind === 'pick' && <PickSheet to={sheet.for} />}{sheet?.kind === 'task' && <TaskSheet key={sheet.id} id={sheet.id} />}{sheet?.kind === 'page' && <PageSheet id={sheet.id} />}
      {sheet?.kind === 'assessment' && (sheet.id ? <AssessmentSheet key={sheet.id} id={sheet.id} /> : <NewAssessmentSheet courseId={sheet.courseId} />)}{sheet?.kind === 'course' && <CourseSheet key={sheet.id} id={sheet.id} />}{sheet?.kind === 'event' && <EventSheet key={sheet.id} id={sheet.id} date={sheet.date} courseId={sheet.courseId} />}{sheet?.kind === 'search' && <SearchSheet />}{sheet?.kind === 'plan' && <PlanSheet />}{sheet?.kind === 'spend' && <SpendSheet key={sheet.id} id={sheet.id} />}
      {help && <SupportSheet onClose={() => setHelp(null)} onOther={() => { const r = help.retry; setHelp(null); r() }} />}
      {!sheet && <Toast />}
    </BloomContext>
  )
}
