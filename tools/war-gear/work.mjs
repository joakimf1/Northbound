// One thread of build.mjs: shapes and shades an item, or draws a surface.
import { parentPort } from 'node:worker_threads'
import { items } from './items.mjs'
import * as faces from './faces.mjs'
import * as materials from './materials.mjs'
import { finish } from './mesh.mjs'

parentPort.on('message', async ({ shape, picture }) => {
  if (picture) return parentPort.postMessage(await { ...materials, ...faces }[picture]())
  const { model, extras, pair, ...how } = items[shape]()
  parentPort.postMessage({ name: shape, extras, pair, triangles: model.triangles, parts: finish(model, how) })
})
