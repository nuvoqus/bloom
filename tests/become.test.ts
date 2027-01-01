import { beforeEach, describe, expect, it } from 'vitest'
import * as act from '../src/core/actions.ts'
import { exportAll, importAll } from '../src/core/backup.ts'
import { grownFrom, lineFor, linesOf, onlyWho, pictureOf, proofsOf, wishOf } from '../src/core/become.ts'
import { getNotice } from '../src/core/change.ts'
import { addDays, ymd } from '../src/core/dates.ts'
import { db, init, load } from '../src/core/db.ts'

beforeEach(async () => { await db.delete(); await db.open(); await init() })
const pic = { name: 'sea.jpg', mime: 'image/jpeg', data: new Uint8Array([1, 2, 3]).buffer as ArrayBuffer }, today = ymd(), undo = () => getNotice()!.undo!()

describe('the becoming board', () => {
  it('does not say the beginning twice', () => {
    for (const x of ['rests early', 'I’m becoming someone who rests early.', "I'm someone who rests early", 'someone who rests early', 'who rests early', 'I am becoming a person who rests early']) expect(onlyWho(x)).toBe('rests early')
    expect(onlyWho('whole days off')).toBe('whole days off')
  })
  it('starts from a wish with a picture, and changes nothing about the wish', async () => {
    await act.addDream('A week by the sea', pic); const before = await load(), dream = before.items[0]!
    const i = (await act.addBecoming({ area: 'health', who: 'takes real breaks', day: 'Sit outside after lunch', from: dream.id }))!, s = await load()
    expect(s.items.find((x) => x.id === dream.id)).toEqual(dream); expect(s.files).toEqual(before.files); expect((await db.blobs.toArray()).length).toBe(1)
    expect(wishOf(i, s.items)?.id).toBe(dream.id); expect(pictureOf(i, s)?.itemId).toBe(dream.id)
    await act.addFile(i.id, { ...pic, name: 'mine.jpg' }); expect(pictureOf(i, await load())?.name).toBe('mine.jpg')
    await undo(); await act.removeItem(i.id); expect((await load()).items).toEqual([dream]); expect((await load()).files).toEqual(before.files)
  })
  it('grows one line in each part of life; a second one is saved and waits', async () => {
    await act.addBecoming({ area: 'fun', who: 'a' }); await act.addBecoming({ area: 'fun', who: 'b' }); await act.addBecoming({ area: 'home', who: 'c' }); let l = linesOf((await load()).items); const b = l.rest[0]!
    expect([l.on.map((i) => i.title).sort(), b.title]).toEqual([['a', 'c'], 'b']); await act.setBecoming(b.id, 'on'); expect(linesOf((await load()).items).rest.length).toBe(1)
    await act.setBecoming(l.on.find((i) => i.title === 'a')!.id, 'rest'); await act.setBecoming(b.id, 'on'); l = linesOf((await load()).items); expect(l.on.map((i) => i.title).sort()).toEqual(['b', 'c'])
  })
  it('gathers proof from taps, habits and things written down, once each', async () => {
    const i = (await act.addBecoming({ area: 'health', who: 'rests early', day: 'Lights out at ten' }))!; await act.tick(i.id); await act.tick(i.id, addDays(today, -3))
    await act.capture('Left the party when I was tired', { areaId: 'dreams', itemId: i.id, doneOn: today }); await act.capture('Buy curtains', { areaId: 'dreams', itemId: i.id })
    let s = await load(); expect(proofsOf(i, s).map((p) => p.text).sort()).toEqual(['Left the party when I was tired', 'Lights out at ten', 'Lights out at ten'])
    await act.growHabit(i.id); s = await load(); const now = s.items.find((x) => x.id === i.id)!, h = grownFrom(now, s.items)!; expect(h.title).toBe('Lights out at ten'); expect(s.ticks.some((t) => t.itemId === h.id && t.date === today)).toBe(true); expect(proofsOf(now, s).length).toBe(3)
    await act.growHabit(i.id); expect((await load()).items.filter((x) => x.kind === 'habit').length).toBe(1)
    await act.removeItem(h.id); s = await load(); expect(proofsOf(s.items[0]!, s).length).toBe(2)
  })
  it('says one line a day, and comes back from a backup', async () => {
    expect(lineFor([], today)).toBeNull(); const i = (await act.addBecoming({ area: 'people', who: 'asks for help', day: 'Send one message' }))!; await act.editItem(i.id, { fields: { ...i.fields, hard: 'I feel silly', then: 'send a wave' } }); await act.tick(i.id)
    const s = await load(), kept = s.items; expect(lineFor(kept, today)?.id).toBe(i.id); const text = JSON.stringify(await exportAll()); await db.delete(); await db.open(); await init(); await importAll(JSON.parse(text)); const back = await load(); expect(back.items).toMatchObject(kept); expect(proofsOf(back.items[0]!, back).length).toBe(1)
  })
  it('saves nothing without words', async () => { await act.addBecoming({ area: 'fun', who: '  ' }); expect((await load()).items).toEqual([]) })
})
