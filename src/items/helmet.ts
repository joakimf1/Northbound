import {
  BufferGeometry,
  DataTexture,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshStandardMaterial,
  RepeatWrapping,
  SphereGeometry,
  LatheGeometry,
  Vector2,
  LinearMipmapLinearFilter,
  LinearFilter,
  SRGBColorSpace,
  TubeGeometry,
  CatmullRomCurve3,
  Vector3,
} from 'three'
import type { HairShell } from '../character/tuck.ts'

// Periodic hammer marks and fine scratches. Shared maps also drive the relief.
function finish(bronze: boolean) {
  const size = 256,
    data = new Uint8Array(size * size * 4)
  let seed = 24731
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const grid = Float32Array.from({ length: 64 * 64 }, random)
  function grain(x: number, y: number, n: number) {
    const u = (x * n) / size,
      v = (y * n) / size,
      i = Math.floor(u),
      j = Math.floor(v)
    const f = (a: number, b: number) => grid[(a % n) + 64 * (b % n)]!
    return (
      ((1 - u + i) * f(i, j) + (u - i) * f(i + 1, j)) * (1 - v + j) +
      ((1 - u + i) * f(i, j + 1) + (u - i) * f(i + 1, j + 1)) * (v - j)
    )
  }
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const k = (x + size * y) * 4
      const tone =
        0.61 +
        0.36 * grain(x, y, 9) +
        0.29 * grain(x, y, 42) +
        0.14 * random() +
        (grain(x + Math.floor(y / 5), y, 64) > 0.83 ? 0.12 : 0)
      const base = bronze ? [169, 122, 70] : [89, 94, 99]
      for (let c = 0; c < 3; c++) data[k + c] = Math.min(255, base[c]! * tone)
      data[k + 3] = 255
    }
  const tex = new DataTexture(data, size, size)
  tex.wrapS = tex.wrapT = RepeatWrapping
  tex.magFilter = LinearFilter
  tex.minFilter = LinearMipmapLinearFilter
  tex.generateMipmaps = true
  tex.colorSpace = SRGBColorSpace
  tex.repeat.set(3, 1)
  tex.needsUpdate = true
  return new MeshStandardMaterial({
    map: tex,
    bumpMap: tex,
    bumpScale: 0.0008,
    metalness: bronze ? 0.53 : 0.4,
    roughness: bronze ? 0.44 : 0.58,
    side: DoubleSide,
  })
}

let master: Group | undefined
export function ironHelmet() {
  if (master) return master.clone()
  const g = new Group(),
    iron = finish(false),
    brass = finish(true)
  const pin = new MeshStandardMaterial({ color: 0xc9a166, metalness: 0.54, roughness: 0.38 })
  const lining = new MeshStandardMaterial({ color: 0x4d3a2a, roughness: 0.95 })
  // Metres from the joint of his head, and a centimetre from his bare skull,
  // which is widest behind the ears. The rim is just over his brows and ears
  // and lower at the back.
  const rim = 0.138,
    centre = -0.035,
    high = 0.107,
    width = 0.091,
    front = 0.118,
    back = 0.09
  const lower = (c: number) => 0.024 * ((1 - c) / 2) ** 3.2
  const profile = (angle: number, t: number, extra = 0) => {
    const c = Math.cos(angle),
      s = Math.sin(angle)
    // Round, with a hint of a point.
    const r = 0.7 * Math.cos(t) + 0.3 * (1 - Math.sin(t) ** 1.85)
    return new Vector3(
      s * (width * r + extra),
      rim + high * Math.sin(t) - lower(c) * r * r,
      centre + 0.006 * (1 - r) + c * (r * (c > 0 ? front : back) + extra),
    )
  }
  function sheet(
    mat: MeshStandardMaterial,
    cols: number,
    rows: number,
    point: (u: number, v: number) => Vector3,
  ) {
    const pos: number[] = [],
      uv: number[] = [],
      faces: number[] = []
    for (let j = 0; j <= rows; j++)
      for (let i = 0; i <= cols; i++) {
        const u = i / cols,
          v = j / rows
        pos.push(...point(u, v).toArray())
        uv.push(u, v)
        const k = j * (cols + 1) + i
        if (j && i) faces.push(k - cols - 2, k - cols - 1, k, k - cols - 2, k, k - 1)
      }
    const geo = new BufferGeometry()
    geo.setAttribute('position', new Float32BufferAttribute(pos, 3))
    geo.setAttribute('uv', new Float32BufferAttribute(uv, 2))
    geo.setIndex(faces)
    geo.computeVertexNormals()
    g.add(new Mesh(geo, mat))
  }
  const tau = Math.PI * 2
  sheet(iron, 96, 32, (u, v) => profile(u * tau, (v * Math.PI) / 2))
  const band = (a: number, h: number) => profile(a, 0, 0.0028).add(new Vector3(0, h, 0))
  sheet(brass, 96, 3, (u, v) => band(tau * u, 0.019 * v - 0.003))
  function piping(points: Vector3[], radius: number, closed = false, mat = pin) {
    g.add(
      new Mesh(
        new TubeGeometry(new CatmullRomCurve3(points, closed), points.length, radius, 8, closed),
        mat,
      ),
    )
  }
  // What it rests on: a roll of leather all round inside the rim.
  piping(
    Array.from({ length: 96 }, (_, i) => profile((i * tau) / 96, 0, -0.0062).add(new Vector3(0, 0.0018, 0))),
    0.0066,
    true,
    lining,
  )
  for (const y of [-0.003, 0.016])
    piping(
      Array.from({ length: 96 }, (_, i) => band((i * tau) / 96, y)),
      0.0017,
      true,
    )
  const stud = new SphereGeometry(0.0034, 14, 9)
  function rivet(point: Vector3) {
    const mesh = new Mesh(stud, pin)
    mesh.position.copy(point)
    g.add(mesh)
  }
  for (let i = 0; i < 24; i++) rivet(band((i * tau) / 24, 0.0065))
  for (let i = 0; i < 4; i++) {
    const a = (tau * i) / 4
    // Its edges lie on the iron.
    const rib = (t: number, side: number) => {
      const lift = 0.0019 * (1 - Math.abs(side / 0.0075) ** 6)
      return profile(a, t, lift * Math.cos(t)).add(
        new Vector3(Math.cos(a) * side, lift * Math.sin(t) + 0.0002, -Math.sin(a) * side),
      )
    }
    sheet(brass, 8, 26, (u, v) => rib(v * 1.42, (u - 0.5) * 0.015))
    for (const t of [0.23, 0.66, 1.11]) rivet(rib(t, 0))
  }
  // Where the ribs meet: a cap over the point, with a button on it.
  sheet(brass, 48, 8, (u, v) => profile(u * tau, 1.12 + v * (Math.PI / 2 - 1.12), 0.0012).add(new Vector3(0, 0.0024, 0)))
  const button = new Mesh(
    new LatheGeometry(
      [
        [0.0052, -0.002],
        [0.004, 0.001],
        [0.0052, 0.0035],
        [0.0036, 0.0062],
        [0, 0.007],
      ].map(([r, y]) => new Vector2(r, y)),
      24,
    ),
    pin,
  )
  button.position.copy(profile(0, Math.PI / 2)).add(new Vector3(0, 0.0022, 0))
  g.add(button)
  // Flared root at the brow, narrow along the nose and a few millimetres from
  // it, rounded at the end.
  const nose = (u: number, v: number) =>
    new Vector3(
      (u - 0.5) * (0.013 + 0.021 * v ** 6 + 0.004 * (1 - v) ** 6),
      0.071 + v * 0.081 + 0.004 * Math.abs(2 * u - 1) ** 3,
      centre + front + 0.0036 + 0.011 * (1 - v) ** 1.5 + 0.0028 * (1 - Math.abs(2 * u - 1)),
    )
  sheet(brass, 8, 18, nose)
  for (const side of [0, 1])
    piping(
      Array.from({ length: 19 }, (_, i) => nose(side, i / 18)),
      0.0011,
    )
  rivet(nose(0.5, 0.91))
  const shell: HairShell = {
    centre: [0, rim, centre],
    radii: { x: width - 0.005, up: 0.094, front: front - 0.0055, back: back - 0.004 },
    above: rim - 0.005,
    drop: 0.022,
    dropAt: back,
    ease: 0.034,
  }
  g.userData.hairShell = shell
  master = g
  return g.clone()
}
