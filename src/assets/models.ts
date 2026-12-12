import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js'
import { clone } from 'three/addons/utils/SkeletonUtils.js'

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
  }

  async instantiate(id: string) {
    const spec = this.manifest.get(id)
    if (!spec) throw new Error('Unregistered model: ' + id)
    if (!(spec.metersPerUnit > 0 && Number.isFinite(spec.metersPerUnit))) {
      throw new Error('Invalid model scale: ' + id)
    }
    let source = this.cache.get(id)
    if (!source) {
      source = this.loader.loadAsync(spec.url).catch((cause) => {
        this.cache.delete(id)
        throw new Error('Cannot load ' + id, { cause })
      })
      this.cache.set(id, source)
    }
    const asset = await source
    const root = clone(asset.scene)
    root.scale.multiplyScalar(spec.metersPerUnit)
    return { root, clips: asset.animations, rigId: spec.rigId }
  }
}
