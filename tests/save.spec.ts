import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'
import { test, expect, type Page } from '@playwright/test'

// Exercises the IndexedDB store in a real browser. The save modules are not
// part of a page yet, so the test bundles them with Vite's esbuild and injects
// them into the served origin.
async function bundle() {
  const entry = fileURLToPath(new URL('./save-harness.ts', import.meta.url))
  const result = await build({
    entryPoints: [entry],
    bundle: true,
    format: 'iife',
    globalName: 'NorthboundSave',
    write: false,
    target: 'es2022',
  })
  return result.outputFiles[0]!.text
}

// A blank page on the game's origin: IndexedDB is per origin, and loading
// the whole game here only made the reload race its asset downloads on
// slow CI runners (ERR_ABORTED, timeouts).
async function blank(page: Page, script: string) {
  await page.route('**/save-test', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><title>save test</title>',
    }),
  )
  await page.goto('/save-test')
  await page.addScriptTag({ content: script })
}

test('saves persist in IndexedDB across reloads', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  const script = await bundle()
  await blank(page, script)
  const written = await page.evaluate(async () => {
    const api = (
      window as unknown as {
        NorthboundSave: typeof import('./save-harness.ts')
      }
    ).NorthboundSave
    const store = new api.IndexedDbSaveStore('northbound-test')
    await store.write(api.sample('auto', '2026-12-12T09:00:00Z'))
    await store.write(api.sample('manual-1', '2026-12-12T11:00:00Z'))
    store.close()
    return true
  })
  expect(written).toBe(true)

  await page.reload()
  await page.addScriptTag({ content: script })
  const after = await page.evaluate(async () => {
    const api = (
      window as unknown as {
        NorthboundSave: typeof import('./save-harness.ts')
      }
    ).NorthboundSave
    const store = new api.IndexedDbSaveStore('northbound-test')
    const list = await store.list()
    const file = await store.read('manual-1')
    const live = api.restore(file!)
    await store.remove('auto')
    const remaining = (await store.list()).map((entry) => entry.id)
    let refused = ''
    try {
      await store.write({ ...file!, version: 99 })
    } catch (error) {
      refused = (error as Error).message
    }
    store.close()
    return {
      ids: list.map((entry) => entry.id),
      gameDate: file?.gameDate,
      fish: live.inventory.count('northbound:dried-fish'),
      tree: live.deltas.get('ravnhavn:tree/0042'),
      remaining,
      refused,
    }
  })
  expect(after).toEqual({
    ids: ['manual-1', 'auto'],
    gameDate: 'Day 4 of Summer, Year 2, 15:30',
    fish: 6,
    tree: { felled: true },
    remaining: ['manual-1'],
    refused: 'Save version 99 is newer than this game (3)',
  })
  expect(errors).toEqual([])
})

/** In the page: a running game of so many hours, saving to one database. */
function play(hours: number) {
  const { IndexedDbSaveStore, Saver, newGame, snapshot } = (
    window as unknown as { NorthboundSave: typeof import('./save-harness.ts') }
  ).NorthboundSave
  const game = newGame(), store = new IndexedDbSaveStore('northbound-tabs')
  game.playSeconds = hours * 3600
  const saver = new Saver(store, (slot, label) => snapshot(game, undefined, slot, label))
  const slots = async () =>
    Object.fromEntries((await store.list()).map((s) => [s.id, 'playSeconds' in s ? s.playSeconds / 3600 : s.error]))
  return Object.assign(window, { tab: { game, store, saver, slots } })
}
type Tab = Window & ReturnType<typeof play>

test('two tabs keep both games, and a dropped connection is opened again', async ({ page, context }) => {
  const script = await bundle(), other = await context.newPage()
  for (const [tab, hours] of [[page, 3], [other, 10]] as const) {
    await blank(tab, script)
    await tab.evaluate(play, hours)
    expect(await tab.evaluate(() => (window as unknown as Tab).tab.saver.autosave())).toBe(true)
  }
  const slots = () => page.evaluate(() => (window as unknown as Tab).tab.slots())
  expect(await slots()).toEqual({ auto: 10 })
  await page.evaluate(() => (window as unknown as Tab).tab.saver.autosave())
  expect(await slots()).toEqual({ auto: 3, 'kept-1': 10 })

  // As iOS does to a page in the background: the connection is gone, unasked.
  const after = await page.evaluate(async () => {
    const { store, saver } = (window as unknown as Tab).tab
    ;(await (store as unknown as { database: Promise<IDBDatabase> }).database).close()
    return { saved: await saver.autosave(), error: saver.error }
  })
  expect(after).toEqual({ saved: true, error: undefined })

  // A save from a later version of the game, in the way of this one.
  await page.evaluate(async () => {
    const { store } = (window as unknown as Tab).tab
    const db = await (store as unknown as { database: Promise<IDBDatabase> }).database
    const file = { ...(await store.read('auto'))!, version: 99, savedAt: '2027-01-01T00:00:00.000Z' }
    await new Promise((done) => (db.transaction('saves', 'readwrite').objectStore('saves').put(file).onsuccess = done))
    await (window as unknown as Tab).tab.saver.autosave()
  })
  expect(await slots()).toEqual({ auto: 3, 'kept-1': 10, 'kept-2': 'Save version 99 is newer than this game (3)' })
})

test('full storage fails the save and says so', async ({ page, context }) => {
  await blank(page, await bundle())
  await page.evaluate(play, 1)
  const browser = await context.newCDPSession(page), origin = new URL(page.url()).origin
  // Before the first save: Chromium asks for the quota only now and then.
  await browser.send('Storage.overrideQuotaForOrigin', { origin, quotaSize: 1 })
  const save = () =>
    page.evaluate(async () => {
      const { saver, slots } = (window as unknown as Tab).tab
      return { saved: await saver.autosave(), error: saver.error, slots: await slots() }
    })
  expect(await save()).toEqual({ saved: false, error: 'Save storage is full', slots: {} })
  await browser.send('Storage.overrideQuotaForOrigin', { origin })
  await expect.poll(save).toEqual({ saved: true, error: undefined, slots: { auto: 1 } })
})
