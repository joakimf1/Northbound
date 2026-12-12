// Packs resident character GLBs with gltfpack: meshopt compression,
// quantized vertices and 30 Hz animation, keeping node, material and extras
// names. Three.js decodes them through Models (src/assets/models.ts).
// Usage: node tools/pack-characters.mjs public/assets/characters/npc-*.glb
//
// Packing is lossy and done once per file: a file that is already packed is
// skipped. tools/retarget-clips.mjs reads unpacked files only, so to add
// clips to a character, start from its unpacked file (git history or the
// owner's export), retarget, then pack again.
import { execFileSync } from 'node:child_process'
import { readFileSync, renameSync, statSync } from 'node:fs'

const files = process.argv.slice(2)
if (!files.length) throw new Error('No files given')
for (const file of files) {
  const glb = readFileSync(file)
  const json = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)).toString())
  if ((json.extensionsUsed ?? []).includes('EXT_meshopt_compression')) {
    console.log('already packed:', file)
    continue
  }
  const before = statSync(file).size
  const out = file + '.packed.glb'
  execFileSync(
    'npx',
    ['gltfpack', '-i', file, '-o', out, '-cc', '-kn', '-km', '-ke', '-ar', '16'],
    { stdio: 'inherit' },
  )
  renameSync(out, file)
  const after = statSync(file).size
  console.log(`${file}: ${(before / 1e6).toFixed(2)} → ${(after / 1e6).toFixed(2)} MB`)
}
