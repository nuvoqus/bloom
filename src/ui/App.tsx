'use client'
import { BecomeSheet, NewBecoming } from './screens/Become.tsx'
import { WheelSheet } from './screens/Wheel.tsx'
import { useLiveQuery } from 'dexie-react-hooks'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { init, load } from '../core/db.ts'
import { blankDay, liveSession, todayOf } from '../core/day.ts'
import { daysBetween, ymd } from '../core/dates.ts'
import type { MusicLink } from '../core/types.ts'
import { leaveNotice, say } from '../core/change.ts'
import { learn, ownWords } from '../core/words.ts'
import { finishCalendar, seen, sync } from '../calendar/link.ts'
import { together } from '../calendar/plan.ts'
import { finishLink } from '../music/spotify.ts'
import { shapeOf } from '../core/shape.ts'
import { onSupport } from '../safety/index.ts'
import { BloomContext, useDevice, useNow, useTab, type Sheet, type Tab } from './ctx.tsx'
import { MusicDock } from './Music.tsx'
import { SpendSheet } from './screens/Money.tsx'
import { celebrate, Sky } from './Sky.tsx'
import { BlocksSheet } from './screens/Blocks.tsx'
import { GoalSheet, PlantSheet } from './screens/Year.tsx'
import { TargetSheet } from './screens/Dash.tsx'
import { Toast } from './parts.tsx'
import { PartSheet } from './screens/Part.tsx'
import { parted } from '../core/guess.ts'
import { areaOfTask, areasOf } from '../core/wheel.ts'
import { Icon, type IconName } from './art.tsx'
import { Calendar, EventSheet, SearchSheet } from './screens/Calendar.tsx'
import { AssessmentSheet, CourseSheet, NewAssessmentSheet } from './screens/Study.tsx'
import { CardsSheet } from './screens/Cards.tsx'
import { ItemSheet } from './screens/Space.tsx'
import { Now } from './screens/Now.tsx'
import { PlanSheet } from './screens/Deck.tsx'
import { Reset } from './screens/Reset.tsx'
import { PickSheet, CaptureSheet, StuckSheet, SupportSheet, TaskSheet, Welcome } from './screens/Sheets.tsx'
import { Settings } from './screens/Settings.tsx'
import { GearChime } from './screens/Tools.tsx'
import { Back, Still } from './screens/Still.tsx'
import { HabitNudge } from './screens/Habits.tsx'
import { Running, useAwake } from './screens/Clock.tsx'
import { AdjustSheet, Today } from './screens/Today.tsx'
import { Began, Rest, Step } from './screens/Begin.tsx'
import { Finish } from './screens/Finish.tsx'
import { Life } from './screens/Life.tsx'
import { BringSheet, UnderSheet } from './screens/Under.tsx'
import { ProgrammeSheet } from './screens/Learn.tsx'

const nav: { id: Tab; label: string; icon: IconName }[] = [{ id: 'today', label: 'Today', icon: 'home' }, { id: 'now', label: 'Now', icon: 'play' }, { id: 'plan', label: 'Plan', icon: 'plan' }, { id: 'life', label: 'My Life', icon: 'grid' }]

export function App() {
  const [boot, setBoot] = useState<{ last: string } | 'broken' | null>(null)
  const snap = useLiveQuery(async () => (boot && boot !== 'broken' ? load() : undefined), [boot])
  const { tab, part, from, go } = useTab(), [sheet, setSheet] = useState<Sheet>(null), [player, listen] = useState<MusicLink | null>(null), [help, setHelp] = useState<{ retry: () => void; own: boolean } | null>(null)
  // A space is a screen of its own, so asking for one goes there.
  const open = useCallback((s: Sheet) => { if (s?.kind === 'page') { setSheet(null); go('life', s.id) } else setSheet(s) }, [go])
  const live = snap && liveSession(snap.sessions), now = useNow(!!live && live.leftMs === null), today = ymd(now), main = useRef<HTMLElement>(null), first = useRef<string>(undefined)
  useEffect(() => {
    let gone = false
    init().then((last) => { if (!gone) setBoot((b) => b ?? { last }) }, () => { if (!gone) setBoot('broken') })
    // A calendar sign-in and a Spotify one come back to the same address; each knows its own.
    void finishCalendar().then((line) => { if (line) { go('settings', 'calendar'); say(line); return } return finishLink().then((l) => { if (l) { go('now'); say(l) } }) })
    onSupport((_, retry, own) => setHelp({ retry, own }))
    if ('serviceWorker' in navigator && process.env.NODE_ENV === 'production') void navigator.serviceWorker.register('/sw.js').catch(() => {})
    return () => { gone = true; onSupport(null) }
  }, [])
  const cal = useDevice().calendar, calId = cal?.id, others = !!cal?.others, readAt = cal?.syncedAt, mark = snap && calId ? `${snap.events.length}:${snap.events.reduce((n, e) => Math.max(n, e.updatedAt), 0)}` : ''
  // The linked calendar is looked at when Bloom opens or comes back, every ten minutes while open, and a moment after a change here, so Undo still has time.
  useEffect(() => { if (!mark) return; const t = setTimeout(() => void sync(), first.current === calId ? 6000 : 300); first.current = calId; return () => clearTimeout(t) }, [mark, calId])
  useEffect(() => {
    if (!calId) return
    let last = Date.now(); const back = (e?: Event) => { if (document.visibilityState === 'visible' && (e?.type === 'online' || Date.now() - last > 120_000)) { last = Date.now(); void sync() } }, t = setInterval(back, 600_000)
    document.addEventListener('visibilitychange', back); window.addEventListener('online', back); return () => { clearInterval(t); document.removeEventListener('visibilitychange', back); window.removeEventListener('online', back) }
  }, [calId])
  const look = snap?.prefs
  useAwake(!!useDevice().awake && (!!live || !!look?.rest))
  useEffect(() => { if (!look) return; const d = document.documentElement.dataset; d.theme = look.theme; d.mode = look.mode; d.letters = look.letters; d.size = look.size; d.calm = String(look.calm); d.hold = String(look.moving === false) }, [look])
  useEffect(() => { window.scrollTo(0, 0); leaveNotice() }, [tab, part])
  const wheel = useMemo(() => { if (!snap) return null; const areas = areasOf(snap.prefs.wheel), items = new Map(snap.items.map((i) => [i.id, i])); return { areas, partOf: (t: Parameters<typeof areaOfTask>[0]) => areaOfTask(t, areas, items) } }, [snap])
  const value = useMemo(() => {
    if (!snap || !boot || boot === 'broken') return null
    // Only for showing. What is saved, backed up and learned from stays Bloom's own.
    const day = snap.days.find((d) => d.id === today) ?? blankDay(today), split = parted(snap.tasks, (id) => id === live?.taskId || id === snap.prefs.nowTaskId || day.plan.includes(id)), all = { ...snap, ...split, ...(calId && { events: together(snap.events, seen(), others) }) }, list = todayOf(split.tasks, day, live?.taskId ?? snap.prefs.nowTaskId), nowTask = list.next ?? undefined
    return { snap: all, today, now, day, live, list, nowTask, ...wheel!, shape: shapeOf(all, day, now), awayDays: daysBetween(boot.last, today) }
  }, [snap, wheel, boot, today, now, live, calId, others, readAt])

  // Finishing something is worth a small burst, whichever button did it. Nothing bursts on opening the app or on a new day.
  const did = value?.list.done.length, had = useRef<{ day: string; n: number }>(undefined)
  useEffect(() => { if (did === undefined) return; const was = had.current; had.current = { day: today, n: did }; if (was?.day === today && did > was.n) celebrate() }, [did, today])

  const words = useMemo(() => (snap && value?.shape.typing ? learn(ownWords(snap)) : null), [snap, value?.shape.typing])

  if (boot === 'broken') return <main className="mx-auto max-w-xl p-8"><h1 className="text-3xl">Bloom can’t save here</h1><p className="mt-3">This browser is blocking storage, often because of a private window. Open Bloom in a normal window, then try again.</p><button className="btn btn-main mt-4" onClick={() => location.reload()}>Try again</button></main>
  if (!value) return <main className="grid min-h-dvh place-items-center" aria-busy="true"><p className="text-soft">Opening your planner</p></main>
  if (!value.snap.prefs.welcomed) return <Welcome />
  const Screen = { today: Today, now: Now, plan: Calendar, life: Life, reset: Reset, settings: Settings, step: Step, began: Began, rest: Rest, finish: Finish }[tab]
  /** Beginning a step fills the screen: no menu, no clock, one thing. */
  const alone = ['step', 'began', 'rest', 'finish'].includes(tab), at = tab === 'reset' || tab === 'settings' ? from : tab
  const link = (n: (typeof nav)[number]) => <a key={n.id} href={`#${n.id}`} aria-current={at === n.id ? 'page' : undefined} className={`flex min-h-14 min-w-0 max-w-28 flex-1 flex-col items-center justify-center gap-1 rounded-[18px] text-[13px] sm:text-sm lg:max-h-24 ${at === n.id ? 'font-extrabold text-accent' : 'text-ink'}`}><Icon name={n.icon} size={24} bold={at === n.id} />{n.label}</a>
  return (
    <BloomContext value={{ ...value, tab, part, from, go, sheet, open, words, player, listen }}>
      <div aria-hidden="true" className="pointer-events-none fixed inset-x-0 top-0 z-20 h-[calc(18px+env(safe-area-inset-top))]" style={{ background: 'linear-gradient(var(--top) env(safe-area-inset-top), transparent)' }} />
      <Sky now={now} weather={value.day.survival ? 'low' : value.day.energy} moving={value.snap.prefs.moving !== false} />
      <nav aria-label="Main" hidden={alone} className="fixed inset-x-0 bottom-0 z-30 flex justify-center border-t border-hair bg-rail px-1.5 pt-1.5 pb-(--under) [&[hidden]]:hidden lg:border lg:inset-x-auto lg:inset-y-6 lg:left-6 lg:w-24 lg:flex-col lg:justify-start lg:self-start lg:rounded-3xl lg:p-1.5">
        {nav.slice(0, 2).map(link)}
        <button aria-label="Capture" className="grid min-h-14 min-w-0 max-w-28 flex-1 place-items-center rounded-[18px] lg:max-h-24" onClick={() => open({ kind: 'capture' })}><span className="grid size-[54px] place-items-center rounded-full bg-accent text-bg"><Icon name="plus" size={28} bold /></span></button>
        {nav.slice(2).map(link)}
      </nav>
      <main ref={main} className={`mx-auto flex max-w-xl flex-col gap-5 px-5 pt-[calc(22px+env(safe-area-inset-top))] pb-[calc(var(--bar)+7rem)] lg:pb-24 ${['now', 'reset', 'settings', 'step', 'began', 'rest', 'finish'].includes(tab) ? '' : 'lg:max-w-[min(62rem,calc(100vw-17rem))]'}`}>{!alone && tab !== 'now' && tab !== 'today' && <Running />}{!alone && <HabitNudge />}<Screen />{player && <MusicDock key={player.id} link={player} />}</main>
      {sheet?.kind === 'stuck' && <StuckSheet />}{sheet?.kind === 'capture' && <CaptureSheet />}{sheet?.kind === 'part' && <PartSheet key={sheet.id} id={sheet.id} />}{sheet?.kind === 'target' && <TargetSheet key={sheet.role} role={sheet.role} />}{sheet?.kind === 'goal' && <GoalSheet key={sheet.id} id={sheet.id} />}{sheet?.kind === 'become' && <BecomeSheet key={sheet.id} id={sheet.id} />}{sheet?.kind === 'becoming' && <NewBecoming from={sheet.from} area={sheet.area} />}{sheet?.kind === 'wheel' && <WheelSheet />}{sheet?.kind === 'blocks' && <BlocksSheet />}{sheet?.kind === 'plant' && <PlantSheet slot={sheet.slot} />}{sheet?.kind === 'adjust' && <AdjustSheet />}{sheet?.kind === 'pick' && <PickSheet to={sheet.for} />}{sheet?.kind === 'task' && <TaskSheet key={sheet.id} id={sheet.id} />}
      {sheet?.kind === 'assessment' && (sheet.id ? <AssessmentSheet key={sheet.id} id={sheet.id} /> : <NewAssessmentSheet courseId={sheet.courseId} />)}{sheet?.kind === 'bring' && <BringSheet key={sheet.id} id={sheet.id} />}{sheet?.kind === 'under' && <UnderSheet key={sheet.id} id={sheet.id} />}{sheet?.kind === 'course' && <CourseSheet key={sheet.id} id={sheet.id} track={sheet.track} group={sheet.group} />}{sheet?.kind === 'programme' && <ProgrammeSheet key={sheet.name} name={sheet.name} />}{sheet?.kind === 'event' && <EventSheet key={sheet.id} id={sheet.id} date={sheet.date} courseId={sheet.courseId} />}{sheet?.kind === 'search' && <SearchSheet />}{sheet?.kind === 'plan' && <PlanSheet />}{sheet?.kind === 'item' && <ItemSheet key={sheet.id} id={sheet.id} />}{sheet?.kind === 'cards' && <CardsSheet topic={sheet.topic} />}{sheet?.kind === 'spend' && <SpendSheet key={sheet.id} id={sheet.id} />}
      {help && <SupportSheet own={help.own} onClose={() => setHelp(null)} onOther={() => { const r = help.retry; setHelp(null); r() }} />}
      {!sheet && !help && <><Still /><Back /></>}
      <GearChime />
      {!sheet && <Toast />}
    </BloomContext>
  )
}
