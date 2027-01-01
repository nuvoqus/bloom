import { beforeEach, expect, it } from 'vitest'
import * as act from '../src/core/actions.ts'
import { exportAll, importAll } from '../src/core/backup.ts'
import { db, init, load } from '../src/core/db.ts'
import { inOrder, keepOrder, moved, validOrder } from '../src/core/order.ts'

const same = (x: string) => x
it('puts the named ones first and leaves the rest as they were', () => {
  expect(inOrder(['home', 'me', 'work', 'trips'], same, ['work', 'gone', 'home'])).toEqual(['work', 'home', 'me', 'trips']); expect(inOrder(['b', 'a'], same, undefined)).toEqual(['b', 'a']); expect(moved(['a', 'b', 'c'], 2, 0)).toEqual(['c', 'a', 'b']); expect(moved(['a', 'b', 'c'], 0, 2)).toEqual(['b', 'c', 'a']); expect(moved(['a'], 0, 4)).toEqual(['a'])
})
it('keeps the place of a hidden box, and throws out what is not an order', () => { expect(keepOrder(['c', 'a'], ['a', 'x', 'c'])).toEqual(['c', 'a', 'x']); expect(keepOrder(['b', 'a'], ['z', 'a'])).toEqual(['z', 'b', 'a']); expect(validOrder(['a', 'a', 3, '<b>', 'own-1'])).toEqual(['a', 'own-1']); expect(validOrder('x')).toEqual([]) })
beforeEach(async () => { await db.delete(); await db.open(); await init() })
it('saves the order of the boxes, brings it back from a backup and can go back to the usual one', async () => {
  await act.orderTiles(['work', 'home', 'me']); const file = await exportAll(); await db.delete(); await db.open(); await init(); await importAll(file); expect((await load()).prefs.tiles).toEqual(['work', 'home', 'me']); await act.orderTiles(null); expect('tiles' in (await load()).prefs).toBe(false)
})
