import { beforeEach, expect, it } from 'vitest'
import * as act from '../src/core/actions.ts'
import { exportAll, importAll } from '../src/core/backup.ts'
import { addDays, ymd } from '../src/core/dates.ts'
import { db, init, load } from '../src/core/db.ts'
import { onTrack, terms, trackOf } from '../src/core/learn.ts'
import { academicWeek } from '../src/core/study.ts'
import type { Course } from '../src/core/types.ts'
import { areasOf, scores } from '../src/core/wheel.ts'

const today = ymd(), c = (p: Partial<Course>): Course => ({ id: 'c', name: 'Pots', term: '', credits: null, teacher: '', finished: false, createdAt: 1, updatedAt: 1, ...p }), get = async (name: string) => (await db.courses.toArray()).find((x) => x.name === name)!
beforeEach(async () => { await db.delete(); await db.open(); await init() })

it('puts courses from before on the side they plainly belong to', () => {
  expect(trackOf(c({}))).toBe('degree'); expect(trackOf(c({ term: 'Semester 1', parts: [{ id: 'p', name: 'x' }] }))).toBe('degree'); for (const p of [{ group: 'Garden' }, { hours: 3 }, { url: 'x.org' }, { parts: [{ id: 'p', name: 'x' }] }] as Partial<Course>[]) expect(trackOf(c(p))).toBe('career'); expect(trackOf(c({ group: 'Garden', track: 'degree' }))).toBe('degree'); expect(trackOf(c({ parts: [] }))).toBe('degree')
})
it('keeps an old course on its side when it gains modules or a teacher', async () => {
  await db.courses.bulkPut([c({ id: 'a', name: 'History' }), c({ id: 'b', name: 'Soil', hours: 4 })]); await act.addParts('a', [{ name: 'Rome', hours: 2 }]); await act.saveCourse('b', { teacher: 'Dr Moss' }); expect([(await db.courses.get('a'))!.track, (await db.courses.get('b'))!.track]).toEqual(['degree', 'career'])
})
it('moves a programme as a whole, and a course takes the side of the programme it joins', async () => {
  await act.addLearning({ name: 'Garden', rows: [{ name: 'Soil', hours: 1 }, { name: 'Seeds', hours: 1 }], programme: true }); expect(onTrack((await load()).courses, 'career')).toHaveLength(2); await act.setTrack((await get('Soil')).id, 'degree'); expect(onTrack((await load()).courses, 'degree')).toHaveLength(2)
  await act.setTrack((await get('Soil')).id, 'career'); const [id] = await act.addDegreeCourses({ names: ['Statistics'], term: '' }); await act.putInProgramme(id!, 'Garden'); expect((await get('Statistics')).track).toBe('career'); const text = await exportAll(); await db.courses.clear(); await importAll(text); expect((await get('Seeds')).track).toBe('career')
})
it('adds many degree courses at once and sorts them by semester', async () => {
  expect(await act.addDegreeCourses({ names: ['Methods', 'Methods', ' Statistics ', ''], term: 'Semester 2', credits: 10 })).toHaveLength(2); await act.addDegreeCourses({ names: ['Ethics'], term: 'Semester 10' }); const [e] = await act.addDegreeCourses({ names: ['Writing'], term: 'Semester 1', teacher: 'Dr Moss' }); await act.addDegreeCourses({ names: ['Open'], term: '' }); await act.finishCourse(e!)
  const s = await load(); expect(terms(onTrack(s.courses, 'degree')).map((t) => [t.term, t.list.length, t.over])).toEqual([['Semester 1', 1, true], ['Semester 2', 2, false], ['Semester 10', 1, false], ['', 1, false]]); expect((await get('Statistics')).credits).toBe(10)
})
it('counts certificates for Career and degree courses for Growth', async () => {
  await act.addLearning({ name: 'Soil', rows: [{ name: 'Clay', hours: 1 }, { name: 'Sand', hours: 1 }], programme: false }); const soil = await get('Soil'); await act.tickPart(soil.id, soil.parts![0]!.id); const [id] = await act.addDegreeCourses({ names: ['Methods'], term: '' }); await act.addParts(id!, [{ name: 'Surveys', hours: null }, { name: 'Interviews', hours: null }]); await act.tickPart(id!, (await get('Methods')).parts![0]!.id)
  const s = await load(), by = (areas = areasOf()) => scores(s, areas, today, today).by; expect(by().get('career')!.filled.map((f) => f.text)).toEqual(['Clay']); expect(by().get('growth')!.filled.map((f) => f.text)).toEqual(['Surveys']); expect(by(areasOf([{ id: 'career', off: true }])).get('growth')!.filled).toHaveLength(2)
})
it('shows the classes, exams and deadlines of the next seven days', async () => {
  const [id] = await act.addDegreeCourses({ names: ['Methods'], term: '' }); await act.saveAssessment(null, { title: 'Exam', kind: 'exam', courseId: id!, due: addDays(today, 6) }); await act.saveAssessment(null, { title: 'Later', due: addDays(today, 7) }); await db.events.bulkPut([{ id: 'e', title: 'Lecture', date: addDays(today, -6), start: '10:00', end: null, weekly: true, until: null, courseId: id!, note: '', createdAt: 1, updatedAt: 1 }, { id: 'f', title: 'Dentist', date: today, start: null, end: null, weekly: false, until: null, courseId: null, note: '', createdAt: 1, updatedAt: 1 }])
  expect(academicWeek(await load(), today).map((d) => [d.date, d.list.map((i) => i.title)])).toEqual([[addDays(today, 1), ['Lecture']], [addDays(today, 6), ['Exam']]])
})
