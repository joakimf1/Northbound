// Package only the generated release. Development keeps models and modules separate.
import { readFileSync, writeFileSync } from 'node:fs'
const read = (path) => readFileSync('dist/' + path, 'utf8')
const html = read('index.html')
const asset = readFileSync('dist/assets/traveller.glb').toString('base64')
const meshyUrl = '/assets/characters/meshy-traveller-male.glb'
const meshy = readFileSync('dist' + meshyUrl).toString('base64')
const page = html
  .replace(
    /<link rel="stylesheet"[^>]*href="\/([^"]+)"[^>]*>/,
    (_, css) => '<style>' + read(css) + '</style>',
  )
  .replace(
    /<script type="module"[^>]*src="\/([^"]+)"[^>]*><\/script>/,
    (_, js) => {
      const code = read(js)
        .replace(
          '/assets/traveller.glb',
          'data:model/gltf-binary;base64,' + asset,
        )
        .replace(meshyUrl, 'data:model/gltf-binary;base64,' + meshy)
      if (!code.includes(asset) || !code.includes(meshy))
        throw new Error('Model URL not found')
      return (
        '<script type="module">' +
        code.replaceAll('</script', '<\\/script') +
        '</script>'
      )
    },
  )
if (!page.includes(asset) || page.includes('href="/assets/'))
  throw new Error('Unresolved asset')
writeFileSync('dist/Northbound.html', page)
