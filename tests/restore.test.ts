import { beforeEach, expect, it } from 'vitest'
import * as act from '../src/core/actions.ts'
import { exportAll, importAll } from '../src/core/backup.ts'
import { db, init, load } from '../src/core/db.ts'

const wipe = async () => { await db.delete(); await db.open(); await init() }
beforeEach(wipe)
// The only way to a backup file is through the welcome, so these go that way.
it('brings settings back after the welcome', async () => {
  await act.finishWelcome(null); await act.setLook({ theme: 'mint', size: 'large', weekends: true }); await act.setWheel([{ id: 'own-a', name: 'My dog' }, { id: 'home', off: true }]); await act.setFocus('calm', true); await act.setSetup(['Water']); await act.setTimerMin(37)
  const was = (await load()).prefs, file = await exportAll(); await wipe(); await act.finishWelcome(null); await importAll(file); const now = (await load()).prefs
  for (const k of ['theme', 'size', 'weekends', 'wheel', 'setup', 'timerMin', 'timerByHand'] as const) expect(now[k]).toEqual(was[k])
})
it('keeps what was chosen on this device', async () => {
  await act.finishWelcome(null); await act.setLook({ theme: 'mint', size: 'large' }); await act.setTimerMin(37); await act.setStill({ back: 20 }); const file = await exportAll()
  await wipe(); await act.finishWelcome(null); await act.setLook({ theme: 'sky' }); await act.setTimerMin(12); await act.setStill({ every: 45 }); await importAll(file)
  expect((await load()).prefs).toMatchObject({ theme: 'sky', size: 'large', timerMin: 12, still: { every: 45, back: 20 } })
})
it('leaves out kinds it does not know, without losing them', async () => {
  await act.addDream('Sea', null); const [i] = await db.items.toArray(); await db.items.put({ ...i!, id: 'later', kind: 'from-the-future' }); expect((await load()).items.map((x) => x.title)).toEqual(['Sea']); expect((await load()).items).toHaveLength(1); expect(await exportAll()).toContain('from-the-future')
})
