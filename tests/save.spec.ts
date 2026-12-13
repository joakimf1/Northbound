import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'
import { test, expect } from '@playwright/test'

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

test('saves persist in IndexedDB across reloads', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  const script = await bundle()
  // A blank page on the game's origin: IndexedDB is per origin, and loading
  // the whole game here only made the reload race its asset downloads on
  // slow CI runners (ERR_ABORTED, timeouts).
  await page.route('**/save-test', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><title>save test</title>',
    }),
  )
  await page.goto('/save-test')
  await page.addScriptTag({ content: script })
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
