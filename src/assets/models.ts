import { TextureLoader } from 'three'
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { fitTextures } from './texture-size.ts'

export interface ModelSpec {
  url: string
  metersPerUnit: number
  attribution: string
  rigId?: string
}

// One cache per scene. Instances share immutable geometry, materials and clips.
export class Models {
  private readonly cache = new Map<string, Promise<GLTF>>()

  private readonly loader: GLTFLoader
  private readonly manifest: ReadonlyMap<string, ModelSpec>
  constructor(
    manifest: ReadonlyMap<string, ModelSpec>,
    loader = new GLTFLoader(),
  ) {
    this.manifest = manifest
    this.loader = loader
    // Resident GLBs are packed with gltfpack (meshopt compression and
    // quantization; tools/pack-characters.mjs). The decoder is plain JS
    // with its WebAssembly inlined, so the portable build needs no file.
    loader.setMeshoptDecoder(MeshoptDecoder)
    // Embedded textures load through <img> instead of fetch(): GLTFLoader's
    // default decodes them from a blob: URL with fetch(), which sandboxed
    // previews (and any connect-src policy) block. <img> is governed by img-src.
    loader.register((parser) => {
      parser.textureLoader = new TextureLoader(parser.options.manager)
      return { name: 'northbound_img_textures' }
    })
  }

  async instantiate(id: string) {
    const { spec, asset } = await this.source(id)
    const root = clone(asset.scene)
    root.scale.multiplyScalar(spec.metersPerUnit)
    return { root, clips: asset.animations, rigId: spec.rigId }
  }

  /** The shared original, to read and never to change. */
  async source(id: string) {
    const spec = this.manifest.get(id)
    if (!spec) throw new Error('Unregistered model: ' + id)
    if (!(spec.metersPerUnit > 0 && Number.isFinite(spec.metersPerUnit))) {
      throw new Error('Invalid model scale: ' + id)
    }
    let source = this.cache.get(id)
    if (!source) {
      source = this.fetch(spec.url).then(
        (asset) => {
          fitTextures(asset.scene)
          return asset
        },
        (cause) => {
          this.cache.delete(id)
          throw new Error('Cannot load ' + id, { cause })
        },
      )
      this.cache.set(id, source)
    }
    return { spec, asset: await source }
  }

  // The portable export inlines models as base64 data URLs. Decode them here
  // rather than fetching, because sandboxed previews block fetch() by policy.
  private fetch(url: string) {
    const marker = ';base64,'
    const start = url.startsWith('data:') ? url.indexOf(marker) : -1
    if (start < 0) return this.loader.loadAsync(url)
    return Promise.resolve().then(() => {
      const text = atob(url.slice(start + marker.length))
      const bytes = new Uint8Array(text.length)
      for (let i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i)
      return this.loader.parseAsync(bytes.buffer, '')
    })
  }
}
