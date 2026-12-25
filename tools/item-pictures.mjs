// Renders the picture of every item for the inventory, on one sheet:
//
//   node tools/item-pictures.mjs [--sheet clothes] [--only id,id --to folder]
//
// writes public/assets/items/pictures.webp and src/items/pictures.json, or
// clothes.webp and clothes.json with the clothes he can choose. The
// weapons and the shield are the game's own models, clothes are cut from the
// figures, and food and goods are modelled in tools/item-pictures/goods.ts
// with CC0 textures, a bowl and gloves from Poly Haven, which are fetched to a
// temporary folder and never shipped. Needs Chromium (CHROMIUM_PATH, or the
// one Playwright finds).
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { chromium } from '@playwright/test'
import { createServer } from 'vite'

const option = (name) => { const i = process.argv.indexOf('--' + name); return i < 0 ? undefined : process.argv[i + 1] }
const only = option('only')?.split(','), to = option('to'), of = option('sheet') ?? 'pictures'
const cache = join(tmpdir(), 'northbound-polyhaven')

async function fetched(path, url) {
  const file = join(cache, path)
  if (!existsSync(file)) {
    const answer = await fetch(url)
    if (!answer.ok) throw new Error(url + ': ' + answer.status)
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, Buffer.from(await answer.arrayBuffer()))
  }
  return file
}
const about = async (asset) => JSON.parse(readFileSync(await fetched(asset + '.json', 'https://api.polyhaven.com/files/' + asset), 'utf8'))
/** `/ph/<texture>/<Diffuse|nor_gl|Rough>.jpg`, or a file of a model. */
async function polyHaven(path) {
  const [asset, ...rest] = path.split('/'), name = rest.join('/'), files = await about(asset)
  const map = files[name.replace('.jpg', '')]
  if (map) return fetched(path, map['1k'].jpg.url)
  const { gltf } = files.gltf['1k']
  return fetched(path, name.endsWith('.gltf') ? gltf.url : gltf.include[name].url)
}

const server = await createServer({ configFile: false, root: process.cwd(), logLevel: 'error', server: { port: 0, host: '127.0.0.1' } })
await server.listen()
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] })
try {
  const page = await browser.newPage()
  page.on('pageerror', (error) => console.error(error.message))
  page.on('console', (m) => m.type() === 'error' && console.error(m.text()))
  await page.route('**/ph/**', async (route) => route.fulfill({ path: await polyHaven(new URL(route.request().url()).pathname.slice(4)) }))
  await page.route('**/pictures.html', (route) => route.fulfill({ contentType: 'text/html', body: '<script type=module src="/tools/item-pictures/page.ts"></script>' }))
  await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/pictures.html`)
  await page.waitForFunction('window.ready', null, { timeout: 60_000 })
  if (only) {
    mkdirSync(to, { recursive: true })
    for (const id of only) writeFileSync(join(to, id + '.png'), Buffer.from((await page.evaluate((id) => window.picture(id), id)).split(',')[1], 'base64'))
  } else {
    const { sheet, columns, rows, names } = await page.evaluate((of) => window.sheet(of), of)
    writeFileSync(`public/assets/items/${of}.webp`, Buffer.from(sheet.split(',')[1], 'base64'))
    writeFileSync(`src/items/${of}.json`, JSON.stringify({ columns, rows, names }, null, 1) + '\n')
    console.log(names.length + ' pictures')
  }
} finally {
  await browser.close()
  await server.close()
}
