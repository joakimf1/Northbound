// Loads a packed character for a test, without its pictures.
import { readFileSync } from 'node:fs'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'

export async function bodyOf(name: string) {
  const file = readFileSync('public/assets/characters/' + name)
  const size = file.readUInt32LE(12)
  const json = JSON.parse(file.toString('utf8', 20, 20 + size))
  json.materials = json.materials.map(() => ({}))
  delete json.images
  delete json.textures
  const header = Buffer.from(JSON.stringify(json))
  file.fill(32, 20, 20 + size)
  header.copy(file, 20)
  return new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(Uint8Array.from(file).buffer, '')
}
