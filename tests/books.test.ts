import { beforeEach, expect, it } from 'vitest'
import * as act from '../src/core/actions.ts'
import { exportAll, importAll } from '../src/core/backup.ts'
import { coverOf, factsOf, filled, goalOf, type GoalText, goalsFrom, habitDone, monthsFrom, onShelf, planned, planOf, readOn, tickedByBook, typeGoal, validGoals, yearOf } from '../src/core/books.ts'
import { proofsOf } from '../src/core/become.ts'
import { addDays, ymd } from '../src/core/dates.ts'
import { db, init, load } from '../src/core/db.ts'
import { find } from '../src/core/study.ts'
import { areasOf, scores } from '../src/core/wheel.ts'

const today = ymd(), ago = (n: number) => addDays(today, -n), get = async (id: string) => (await load()).items.find((i) => i.id === id)!, facts = async (id: string) => factsOf(await get(id), (await load()).ticks)
const add = async (p: Partial<act.BookEdit> = {}, state = 'now') => (await act.addBook({ title: 'The long river', chapters: 20, ...p }, state))!.id
const growth = async () => { const s = await load(); return scores(s, areasOf(), '2000-01-01', today).by.get('growth')!.points }
const cover = `data:image/jpeg;base64,${'A'.repeat(4000)}`
beforeEach(async () => { await db.delete(); await db.open(); await init() })

it('needs only a name', async () => { expect(await act.addBook({ title: '  ' })).toBeNull(); const i = (await act.addBook({ title: 'A book' }))!; expect(i).toMatchObject({ state: 'now', fields: {} }); expect(await facts(i.id)).toMatchObject({ at: null, of: null, days: 0, span: null, left: null }) })
it('keeps one chapter a day, on any day, and says how long it takes', async () => {
  const id = await add({}, 'want'); await act.logChapter(id, 2, ago(8)); expect((await get(id)).state).toBe('now'); await act.logChapter(id, 4, ago(5)); await act.logChapter(id, 7); await act.logChapter(id, 8)
  expect(await facts(id)).toMatchObject({ at: 8, of: 20, days: 3, from: ago(8), span: null, left: 4 }); await act.logChapter(id, 99); expect((await facts(id)).at).toBe(20)
  await act.logChapter(id, 8); await act.finishBook(id); expect(await facts(id)).toMatchObject({ at: 20, days: 3, span: 9, to: today, left: null }); expect((await get(id)).state).toBe('done')
  await act.finishBook(id, ago(2)); expect(await facts(id)).toMatchObject({ at: 20, days: 3, span: 7, to: ago(2) })
  await act.setBookState(id, 'now'); expect((await get(id)).fields.ended).toBeUndefined(); await act.dropLog(id, ago(2)); expect((await facts(id)).at).toBe(4)
})
it('a book half read before it was added does not look fast', async () => { const id = await add(); await act.logChapter(id, 12, ago(4)); await act.logChapter(id, 13, ago(2)); expect((await facts(id)).left).toBeNull(); await act.logChapter(id, 14); expect((await facts(id)).left).toBe(6) })
it('a finished book with no log says nothing it does not know', async () => { const id = await add({ ended: ago(3) }, 'done'); expect(await facts(id)).toMatchObject({ days: 0, span: null }); await act.editBook(id, { began: ago(12) }); expect((await facts(id)).span).toBe(10); await act.editBook(id, { began: ago(1) }); expect((await facts(id)).span).toBeNull() })
it('logs reading once: the habit, the becoming board and the wheel each count a day one time', async () => {
  await act.plantHabits([{ title: 'Read a book', fields: { unit: 'pages' } }]); const h = (await load()).items.find((i) => i.kind === 'habit')!, a = await add(), b = await add({ title: 'Small hills' })
  await act.logChapter(a, 3); await act.logChapter(b, 1); let s = await load(); expect(habitDone(h, s, today)).toBe(true); expect(tickedByBook(h, s, today)).toBe(true); expect(habitDone(h, s, ago(1))).toBe(false); expect(await growth()).toBe(1); expect(readOn(s, today)).toHaveLength(2)
  await act.addCount(h.id, 12); s = await load(); expect(tickedByBook(h, s, today)).toBe(false); expect(await growth()).toBe(1); await act.finishBook(a); expect(await growth()).toBe(2)
  const line = (await act.addBecoming({ who: 'reads', area: 'growth', day: '', from: null, pic: null }))!; await act.linkItems(line.id, h.id, true); await act.logChapter(b, 2, ago(1)); s = await load(); expect(proofsOf(s.items.find((i) => i.id === line.id)!, s).map((p) => p.date)).toEqual([today, ago(1)])
  await act.plantHabits([{ title: 'Drink water' }]); s = await load(); expect(habitDone(s.items.find((i) => i.title === 'Drink water')!, s, today)).toBe(false)
})
it('adds up a year', async () => {
  const y = today.slice(0, 4), one = async (title: string, d: string, chapters: number, author: string, stars: number) => { const id = await add({ title, chapters, author, form: 'Kindle' }); await act.logChapter(id, 1, `${d.slice(0, 8)}01`); await act.finishBook(id, d); await act.editBook(id, { stars }); return id }
  await one('A', '2025-03-05', 10, 'Ann Lee', 4); await one('B', '2025-03-11', 30, 'ann lee', 5); await one('C', '2025-07-02', 5, 'Bo', 3); await add({ title: 'D', ended: '2024-07-02' }, 'done')
  const r = yearOf(await load(), '2025'); expect(r.list.map((i) => i.title)).toEqual(['C', 'B', 'A']); expect(r.months.map((m) => m.length)).toEqual([0, 0, 2, 0, 0, 0, 1, 0, 0, 0, 0, 0]); expect(r.span).toBe(6); expect(r.days).toBe(2); expect(r.chapters).toBe(15); expect(r.stars).toBe(4); expect(r.author).toMatchObject({ n: 2 }); expect(r.longest).toMatchObject({ n: 30 }); expect(r.forms).toEqual([{ name: 'Kindle', n: 3 }])
  await act.setBookGoals(y, { all: 12 }); expect((await load()).prefs.books).toEqual({ [y]: 12 }); await act.setBookGoals(y, { all: null }); expect((await load()).prefs.books).toEqual({}); expect(validGoals({ 2025: 4, x: 3, 2026: -1, 2027: 'a' })).toEqual({ 2025: 4 }); expect(validGoals(null)).toEqual({})
})
it('brings the log, the goal and the cover back from a backup', async () => {
  const id = await add({ cover, author: 'Ann' }); await act.logChapter(id, 3, ago(1)); await act.logChapter(id, 5); await act.setBookGoals('2027', { all: 9 }); const file = await exportAll(), was = await get(id)
  await db.delete(); await db.open(); await init(); await importAll(file); expect(await get(id)).toMatchObject({ fields: was.fields, state: 'now' }); expect(coverOf(await get(id))).toBe(cover); expect(await facts(id)).toMatchObject({ at: 5, days: 2 }); expect((await load()).prefs.books).toEqual({ 2027: 9 })
})
it('shows only its own small pictures, and never searches inside one', async () => {
  for (const bad of ['https://example.com/a.jpg', 'data:image/svg+xml;base64,AAAA', 'data:image/jpeg;base64,A" onerror="x']) expect(coverOf({ fields: { cover: bad } })).toBeNull()
  const id = await add({ cover }); expect(find(await load(), 'aaaa')).toEqual([]); expect(find(await load(), 'river')).toHaveLength(1); await act.editBook(id, { cover: 'x'.repeat(60_000) }); expect(coverOf(await get(id))).toBe(cover); await act.editBook(id, { cover: '' }); expect((await get(id)).fields.cover).toBeUndefined()
})
it('turns a saved title into a book, and deletes a book with its log', async () => {
  const i = (await act.newItem('reading', { title: 'Saved', fields: { url: 'https://example.com', why: 'A friend' } }))!; await act.makeBook(i.id); expect(await get(i.id)).toMatchObject({ kind: 'book', state: 'want', fields: { why: 'A friend' } })
  await act.logChapter(i.id, 2); await act.removeItem(i.id); expect((await load()).ticks).toEqual([])
})
it('fills a cover as far as the book is read, and keeps an unfinished book on this month’s shelf', async () => {
  const a = await add(), b = await add({ title: 'No number', chapters: null }), up = async (id: string) => filled(await get(id), (await load()).ticks); expect(await up(a)).toBe(0); await act.logChapter(a, 5, ago(60)); expect(await up(a)).toBe(.25); await act.logChapter(a, 20); expect(await up(a)).toBe(1)
  await act.logChapter(b, 3); const low = await up(b); await act.logChapter(b, 300); expect(await up(b)).toBe(.85); expect(low).toBeGreaterThan(0); expect(low).toBeLessThan(.3); const names = async (m: string, now = false) => onShelf((await load()).items, m, now).map((i) => i.title)
  expect(await names(today.slice(0, 7), true)).toHaveLength(2); expect(await names(ago(60).slice(0, 7))).toEqual([]); await act.finishBook(b, ago(60)); expect(await up(b)).toBe(1); expect(await names(ago(60).slice(0, 7))).toEqual(['No number']); expect(await names(today.slice(0, 7), true)).toEqual(['The long river'])
})
it('plans a book for a month, and lets a month go by without a word', async () => {
  const a = await add({ plan: '2027-03' }, 'want'), b = await add({ title: 'B', plan: '2027-01' }, 'want'), c = await add({ title: 'C' }, 'want'), names = async (day: string) => [...planned((await load()).items, day)].map(([m, l]) => [m, l.map((i) => i.title)])
  expect(await names('2027-01-10')).toEqual([['2027-01', ['B']], ['2027-03', ['The long river']]]); expect(await names('2027-03-01')).toEqual([['2027-03', ['B', 'The long river']]]); expect(await names('2027-06-30')).toEqual([['2027-06', ['B', 'The long river']]]); expect(planOf(await get(c), today)).toBeNull()
  await act.editBook(a, { plan: '' }); expect((await get(a)).fields.plan).toBeUndefined(); await act.editBook(c, { plan: '2031-13' }); expect(planOf(await get(c), today)).toBeNull(); await act.logChapter(b, 1); expect(planOf(await get(b), today)).toBeNull()
  expect(monthsFrom('2027-11-30', 4)).toEqual(['2027-11', '2027-12', '2028-01', '2028-02']); await act.editBook(a, { plan: '2027-05' }); const file = await exportAll(); await db.delete(); await db.open(); await init(); await importAll(file); expect((await get(a)).fields.plan).toBe('2027-05')
})
it('splits a year into fiction and non-fiction, each with a goal of its own', async () => {
  const a = await add({ ended: '2025-02-01', genre: 'Fiction' }, 'done'), b = await add({ title: 'B', ended: '2025-02-02' }, 'done'); await add({ title: 'C', genre: 'Fiction' }); let y = yearOf(await load(), '2025'); expect(y.genres).toEqual([{ name: 'Fiction', n: 1 }, { name: 'Non-fiction', n: 0 }]); expect(y.unmarked).toBe(1)
  await act.editBook(b, { genre: 'Non-fiction' }); await act.editBook(a, { genre: '' }); y = yearOf(await load(), '2025'); expect(y.genres.map((g) => g.n)).toEqual([0, 1]); expect(y.unmarked).toBe(1)
  await act.setBookGoals('2026', { all: 20 }); await act.setBookGoals('2027', { all: null, Fiction: 12, 'Non-fiction': 6 }); const books = { 2026: 20, '2027/Fiction': 12, '2027/Non-fiction': 6 }; expect((await load()).prefs.books).toEqual(books); const file = await exportAll(); await db.delete(); await db.open(); await init(); await importAll(file); expect((await load()).prefs.books).toEqual(books); expect((await get(b)).fields.genre).toBe('Non-fiction')
  await act.setBookGoals('2027', { Fiction: null, 'Non-fiction': 7 }); expect((await load()).prefs.books).toEqual({ 2026: 20, '2027/Non-fiction': 7 }); expect(validGoals({ '2027/Poetry': 3 })).toEqual({})
})
it('adds fiction and non-fiction up to a total, unless a bigger one is typed', () => {
  const none: GoalText = { all: '', Fiction: '', 'Non-fiction': '' }; let g = typeGoal(none, 'Fiction', '12'); expect(g.all).toBe(''); g = typeGoal(g, 'Non-fiction', '6'); expect(g.all).toBe('18'); g = typeGoal(g, 'Fiction', '1'); expect(g.all).toBe('7'); g = typeGoal(g, 'Fiction', '10'); expect(g.all).toBe('16'); expect(goalsFrom(g)).toEqual({ all: null, Fiction: 10, 'Non-fiction': 6 }); expect(typeGoal(g, 'Fiction', '').all).toBe('')
  const big = typeGoal(g, 'all', '30'); expect(typeGoal(big, 'Non-fiction', '8').all).toBe('30'); expect(goalsFrom(big).all).toBe(30); expect(typeGoal(big, 'Non-fiction', '40').all).toBe('50'); expect(goalsFrom(typeGoal(none, 'all', '20'))).toEqual({ all: 20, Fiction: null, 'Non-fiction': null }); expect(typeGoal({ ...none, all: '20' }, 'Fiction', '5').all).toBe('20')
  expect(goalOf({ '2027/Fiction': 12, '2027/Non-fiction': 6 }, '2027')).toBe(18); expect(goalOf({ 2027: 30, '2027/Fiction': 12, '2027/Non-fiction': 6 }, '2027')).toBe(30); expect(goalOf({ '2027/Fiction': 12 }, '2027')).toBeNull(); expect(goalOf(undefined, '2027')).toBeNull()
})
