import { beforeEach, expect, it } from 'vitest'
import * as act from '../src/core/actions.ts'
import { exportAll, importAll } from '../src/core/backup.ts'
import { addDays, ymd } from '../src/core/dates.ts'
import { db, init, load } from '../src/core/db.ts'
import { dropsOf } from '../src/core/jar.ts'
import { learntOn, nextUp, percent, programmes, readPage, sayFar, settle, shareOf, shareOfAll, stones } from '../src/core/learn.ts'
import type { Course } from '../src/core/types.ts'

const today = ymd(), ago = (n: number) => addDays(today, -n), rows = (...l: [string, number | null][]) => l.map(([name, hours]) => ({ name, hours }))
const c = (p: Partial<Course>): Course => ({ id: 'c', name: 'Pots', term: '', credits: null, teacher: '', finished: false, createdAt: 1, updatedAt: 1, ...p }), parts = (...l: [number | undefined, string?][]) => l.map(([hours, on], n) => ({ id: `p${n}`, name: `M${n}`, ...(hours && { hours }), ...(on && { on }) }))
beforeEach(async () => { await db.delete(); await db.open(); await init() })

const PROGRAMME = `19:04
coursera.org
Garden Planning
Specialization
Learn to plan a garden. Grow it from a seed with people who know.
Enroll for free
Starts Jan 1
Garden Planning: Modern
Fundamentals
Course 1 • 11 hours
Soil Meets Design
Thinking
Course 2 • 9 hours
Seed-Driven Growing
Course 3 • 1 hour
Earn a career certificate
Enroll for free
Starts Jan 1`
const MODULES = `There are 4 modules in this course
You will learn how a garden is planned, and why some plans never leave the paper they were drawn on.
Show more
Finding Your Spot and #Sunlight
Module 1 • 3 hours to complete
Applying Today's Planting Methods
Module 2 • 3 hours to complete
Exploring a New
Bed Idea
Module 3 • 2 hours to complete
Growing an Existing Bed
Module 4 • 2 hours to complete
Enroll for free`
it('reads names and hours from a copied course page', () => {
  expect(readPage(PROGRAMME)).toEqual({ what: 'course', title: 'Garden Planning Specialization', rows: rows(['Garden Planning: Modern Fundamentals', 11], ['Soil Meets Design Thinking', 9], ['Seed-Driven Growing', 1]) })
  expect(readPage(MODULES)).toEqual({ what: 'module', title: '', rows: rows(['Finding Your Spot and #Sunlight', 3], ["Applying Today's Planting Methods", 3], ['Exploring a New Bed Idea', 2], ['Growing an Existing Bed', 2]) })
})
it('reads other styles and plain lines', () => {
  expect(readPage('Week 1: Clay\nWeek 2: Glaze (90 min)').rows).toEqual(rows(['Clay', null], ['Glaze', 1.5])); expect(readPage('Module 1\nClay\n2 hours to complete\nModule 2\nGlaze\n3 hours to complete').rows).toEqual(rows(['Clay', 2], ['Glaze', 3])); expect(readPage('Clay\n\nGlaze, 2 hours\nFiring').rows.map((r) => r.name.replace(/,$/, ''))).toEqual(['Clay', 'Glaze', 'Firing']); expect(readPage('').rows).toEqual([]); expect(readPage('Garden Planning\nSpecialization')).toMatchObject({ title: 'Garden Planning Specialization', rows: [] })
})
it('counts hours when they are all known, modules when not, and never rounds up to done', () => {
  const a = c({ parts: parts([3, today], [1]) }), b = c({ id: 'd', parts: parts([3, today], [undefined]), hours: 12 }); expect(shareOf(a)).toBe(.75); expect(shareOf(b)).toBe(.5); expect(shareOfAll([a, b])).toBeCloseTo(9 / 16); expect(sayFar([a])).toBe('1 of 2 modules, 3 of 4 hours'); expect(percent(.999)).toBe(99); expect(percent(.001)).toBe(1); expect(percent(0)).toBe(0); expect(shareOf(c({ finished: true }))).toBe(1); expect(shareOfAll([])).toBe(0)
  expect(nextUp([c({ finished: true }), a])).toMatchObject({ part: { id: 'p1' }, n: 2 }); expect(settle(c({ parts: parts([1, ago(3)], [1, ago(1)]) }))).toMatchObject({ finished: true, ended: ago(1) }); const many = stones([c({ parts: parts(...Array.from({ length: 80 }, (_, n): [number, string?] => [1, n < 79 ? today : undefined])) })]); expect(many).toHaveLength(48); expect(many.at(-1)!.done).toBe(false)
})
it('keeps a programme, ticks it through, and comes back from a backup', async () => {
  await act.addLearning({ name: 'Garden Planning', rows: rows(['Soil', 3], ['Seeds', 1]), programme: true }); await act.addLearning({ name: 'Garden Planning', rows: rows(['soil', 9], ['Water', 2]), programme: true }); let list = programmes((await load()).courses)[0]!.list; expect(list.map((x) => [x.name, x.hours])).toEqual([['Soil', 3], ['Seeds', 1], ['Water', 2]])
  const id = list[0]!.id; await act.addParts(id, rows(['Clay', 1], ['Sand', 2])); const [clay, sand] = (await db.courses.get(id))!.parts!; expect(await act.tickPart(id, clay!.id, ago(2))).toBe(false); expect(await act.tickPart(id, sand!.id)).toBe(true); expect(await db.courses.get(id)).toMatchObject({ finished: true, ended: today })
  const s = await load(); expect(learntOn(s.courses, today).map((l) => l.text)).toEqual(['Sand', 'Finished Soil']); expect(learntOn(s.courses, ago(2)).map((l) => l.text)).toEqual(['Clay']); expect(dropsOf(s).map((x) => x.kind)).toEqual(['module', 'module', 'course']); expect(sayFar(programmes(s.courses)[0]!.list)).toBe('1 of 3 courses, 3 of 6 hours')
  const text = await exportAll(); await db.courses.clear(); await importAll(text); expect((await load()).courses.sort((a, b) => a.rank! - b.rank!)).toEqual(s.courses.sort((a, b) => a.rank! - b.rank!))
  await act.tickPart(id, clay!.id, null); expect(await db.courses.get(id)).toMatchObject({ finished: false, parts: [{ name: 'Clay' }, { name: 'Sand', on: today }] }); expect((await db.courses.get(id))!.ended).toBeUndefined()
  list = programmes((await load()).courses)[0]!.list; await act.orderCourses([list[2]!.id, list[0]!.id, list[1]!.id]); await act.nameProgramme('Garden Planning', 'My garden'); expect(programmes((await load()).courses)).toMatchObject([{ name: 'My garden', list: [{ name: 'Water' }, { name: 'Soil' }, { name: 'Seeds' }] }]); await act.putInProgramme(id, null); expect((await db.courses.get(id))!.group).toBeUndefined(); await act.removeProgramme('My garden'); expect((await load()).courses.map((x) => x.name)).toEqual(['Soil'])
})
it('keeps a course made by hand as it was, and never removes a programme that holds an assignment', async () => {
  const id = (await act.saveCourse(null, { name: 'History' }))!; expect((await db.courses.get(id))!.parts).toBeUndefined(); await act.putInProgramme(id, 'Degree'); await act.saveAssessment(null, { title: 'Essay', courseId: id }); await expect(act.removeProgramme('Degree')).rejects.toThrow(); await act.finishCourse(id, ago(1)); expect(await db.courses.get(id)).toMatchObject({ finished: true, ended: ago(1), group: 'Degree' }); await act.finishCourse(id, null); expect((await db.courses.get(id))!.finished).toBe(false)
})
