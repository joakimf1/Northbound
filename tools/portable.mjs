// Package only the generated release. Development keeps models and modules separate.
import { readFileSync, writeFileSync } from 'node:fs'
const read = (path) => readFileSync('dist/' + path, 'utf8')
const html = read('index.html')
const asset = readFileSync('dist/assets/traveller.glb').toString('base64')
const meshyUrl = '/assets/characters/meshy-traveller-male.glb'
const meshy = readFileSync('dist' + meshyUrl).toString('base64')
const seaxUrl = '/assets/items/seax.glb'
const seax = readFileSync('dist' + seaxUrl).toString('base64')
const armsUrls = ['/assets/items/village-goods.glb', '/assets/items/hand-axe.glb', '/assets/items/round-shield.glb',
  '/assets/items/spear.glb', '/assets/items/sword.glb', '/assets/items/broad-axe.glb', '/assets/items/war-gear.glb']
const arms = armsUrls.map((url) => readFileSync('dist' + url).toString('base64'))
const dummyUrl = '/assets/props/training-dummy.glb'
const archeryUrls = ['/assets/items/bow.glb', '/assets/props/archery-target.glb']
const archeryData = archeryUrls.map((url) => readFileSync('dist' + url).toString('base64'))
const dummy = readFileSync('dist' + dummyUrl).toString('base64')
const sheetUrls = ['/assets/items/pictures.webp', '/assets/items/clothes.webp']
const sheets = sheetUrls.map((url) => readFileSync('dist' + url).toString('base64'))
const musicUrl = '/assets/music/players.bin'
const music = readFileSync('dist' + musicUrl).toString('base64')
const page = html
  .replace(
    /<link rel="stylesheet"[^>]*href="\/([^"]+)"[^>]*>/,
    (_, css) => '<style>' + read(css) + '</style>',
  )
  .replace(
    /<script type="module"[^>]*src="\/([^"]+)"[^>]*><\/script>/,
    (_, js) => {
      let code = read(js)
        .replace(
          '/assets/traveller.glb',
          'data:model/gltf-binary;base64,' + asset,
        )
        .replace(meshyUrl, 'data:model/gltf-binary;base64,' + meshy)
        .replace(seaxUrl, 'data:model/gltf-binary;base64,' + seax)
        .replace(dummyUrl, 'data:model/gltf-binary;base64,' + dummy)
        .replace(musicUrl, 'data:application/octet-stream;base64,' + music)
        // The residents and his other clothes stay separate files (31 MB),
        // fetched by relative path.
        // Hosts that serve dist/assets beside the page (an artifact published
        // from files, `vite preview`) show them; a bare file:// page skips them.
        .replace('"/assets/characters/"', '"assets/characters/"')
      armsUrls.forEach((url, i) => {
        code = code.replace(url, 'data:model/gltf-binary;base64,' + arms[i])
      })
      sheetUrls.forEach((url, i) => {
        code = code.replace(url, 'data:image/webp;base64,' + sheets[i])
      })
      // The bow file is read by the item models and the archery view.
      archeryUrls.forEach((url, i) => {
        code = code.replaceAll(url, 'data:model/gltf-binary;base64,' + archeryData[i])
      })
      if (archeryData.some((data) => !code.includes(data)))
        throw new Error('Archery URL not found')
      if (!code.includes(asset) || !code.includes(meshy) || !code.includes(seax) ||
        !code.includes(dummy) || !code.includes(music) || [...sheets, ...arms].some((data) => !code.includes(data)))
        throw new Error('Model URL not found')
      if (!code.includes('"assets/characters/"'))
        throw new Error('Residents path not found')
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
