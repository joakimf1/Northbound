import { dressQuay } from './quayside.ts'
import { exposed } from './weather.ts'
import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { sites } from './sites.ts'
import { random, type Land } from './cove.ts'
import { project, surface } from './grain.ts'

export function waterfront(land: Land) {
  const root = new T.Group(),
    rng = random(369)
  for (const site of sites) {
    const group = new T.Group(),
      parts: T.BufferGeometry[] = []
    group.name = site.id
    const { x, z } = site
    group.position.set(x, land.height(x, z), z)
    root.add(group)
    const masonry: T.BufferGeometry[] = []
    const timber = 0x72452a,
      oak = 0xac7040,
      iron = 0x383132
    function piece(
      g: T.BufferGeometry,
      c: number,
      x: number,
      y: number,
      z: number,
      target = parts,
    ) {
      const tone = new T.Color(c).multiplyScalar(0.79 + rng() * 0.4)
      const colors = []
      for (let i = 0; i < g.attributes.position!.count; i++)
        colors.push(...tone.toArray())
      g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
      target.push(g.translate(x, y, z))
    }
    function board(
      x: number,
      y: number,
      z: number,
      w: number,
      h: number,
      d: number,
      c = timber,
      angle = 0,
      target = parts,
    ) {
      piece(new T.BoxGeometry(w, h, d).rotateX(angle), c, x, y, z, target)
    }
    function barrel(x: number, z: number) {
      const profile = [
        [0.26, 0],
        [0.31, 0.23],
        [0.319, 0.44],
        [0.28, 0.73],
      ].map(([r, y]) => new T.Vector2(r, y))
      piece(new T.LatheGeometry(profile, 14), oak, x, 0, z)
      for (const y of [0.13, 0.58])
        piece(new T.CylinderGeometry(0.31, 0.31, 0.047, 14), iron, x, y, z)
      piece(new T.CylinderGeometry(0.28, 0.28, 0.04, 14), timber, x, 0.72, z)
    }
    if (site === sites[0]) {
      // Flush stone paving continues from the east entrance to the hearth.
      for (let ix = 0; ix < 8; ix++)
        for (let iz = 0; iz < 7; iz++)
          board(
            -1.91 + ix * 0.54,
            0.005,
            -1.59 + iz * 0.52,
            0.526,
            0.054,
            0.504,
            0x756f65,
            0,
            masonry,
          )
      // Open-fronted charcoal forge facing east.
      for (const side of [-1, 1]) {
        for (const X of [-2, 2])
          board(X, 1.15, side * 1.87, 0.23, 3.4, 0.23, oak)
        for (let j = 0; j < 10; j++)
          board(-0.58, 0.09 + j * 0.24, side * 1.89, 3.07, 0.225, 0.18)
        for (let i = 0; i < 17; i++)
          board(
            -2.41 + i * 0.3,
            3.23,
            side * 1.15,
            0.29,
            0.16,
            2.78,
            i % 2 ? 0x453631 : 0x594534,
            side * 0.53,
          )
        for (const X of [-2.45, 2.45])
          board(X, 3.2, side * 1.14, 0.14, 0.23, 2.98, oak, side * 0.53)
        board(0, 2.54, side * 2.25, 5.1, 0.22, 0.19, oak)
      }
      board(0, 3.98, 0, 5.31, 0.23, 0.25, oak)
      for (let i = 0; i < 13; i++)
        board(-2.08, 1.26, -1.8 + i * 0.3, 0.18, 3.08, 0.284)
      for (let j = 0; j < 21; j++) {
        const wide = j < 5 ? 1.9 : 1.14
        for (let i = 0; i < 3; i++)
          board(
            -0.65,
            j * 0.229,
            0.48 + ((i - 1) * wide) / 3,
            1.15,
            0.219,
            wide / 3 - 0.012,
            j < 5 ? 0x504943 : 0x6a615c,
            0,
            masonry,
          )
      }
      board(0.06, 0.89, 0.48, 0.92, 0.18, 1.58, iron)
      // Small embers leave dark charcoal between highlights and keep the
      // warm pool of light concentrated on the hearth and anvil.
      const embers: T.BufferGeometry[] = []
      const coalRandom = random(164)
      for (let i = 0; i < 42; i++) {
        const a = coalRandom() * Math.PI * 2
        const r = Math.sqrt(coalRandom())
        const glow = coalRandom() > 0.68
        const coal = new T.IcosahedronGeometry(0.055 + 0.045 * coalRandom(), 1)
        const tint = glow
          ? new T.Color(
              1.6 + coalRandom() * 0.7,
              0.25 + coalRandom() * 0.24,
              0.046,
            )
          : new T.Color(0.2, 0.067, 0.031)
        const colors = new Float32Array(coal.attributes.position!.count * 3)
        for (let k = 0; k < colors.length; k += 3) tint.toArray(colors, k)
        coal.setAttribute('color', new T.BufferAttribute(colors, 3))
        embers.push(
          coal
            .scale(1, 0.49, 1.25)
            .translate(
              0.09 + 0.37 * r * Math.cos(a),
              1.016 + 0.077 * (1 - r),
              0.48 + 0.66 * r * Math.sin(a),
            ),
        )
      }
      group.add(
        new T.Mesh(
          mergeGeometries(embers),
          new T.MeshBasicMaterial({ vertexColors: true }),
        ),
      )
      for (const ember of embers) ember.dispose()
      const glow = new T.PointLight(0xffa05c, 5.3, 4.5)
      glow.position.set(0.48, 1.36, 0.43)
      group.add(glow)
      board(1.92, 0.44, 0, 0.55, 0.93, 0.65)
      board(1.92, 0.99, 0, 0.48, 0.18, 0.94, iron)
      board(-1.88, 0.62, -0.95, 0.33, 0.1, 1.45, oak)
      for (const offset of [-1.53, -0.45])
        board(-1.89, 0.29, offset, 0.2, 0.6, 0.15, oak)
      barrel(1, -1.22)
    } else if (site === sites[1]) {
      // Scalloped wool canopy, sloped to shed water towards the rear.
      for (const s of [-1, 1]) {
        board(s * 1.52, 1.14, 0, 0.13, 3.15, 0.14, oak)
        board(0, 2.18, s * 0.99, 3.6, 0.095, 0.09, oak)
      }
      for (let j = 0; j < 11; j++) {
        const X = (j - 5) * 0.32,
          c = j % 2 ? 0x922c20 : 0xf0ce94
        for (const s of [-1, 1])
          board(X, 2.45, s * 0.52, 0.324, 0.055, 1.19, c, s * 0.47)
        board(X, 2.06, 1.045, 0.32, 0.21, 0.049, c)
        piece(
          new T.CylinderGeometry(0.16, 0.16, 0.05, 12).rotateX(Math.PI / 2),
          c,
          X,
          1.96,
          1.045,
        )
      }
      for (let j = 0; j < 13; j++)
        board(-1.44 + j * 0.24, 0.4, 0.71, 0.227, 1.11, 0.11)
      board(0, 0.98, 0.63, 3.28, 0.11, 0.74, oak)
      for (let j = 0; j < 3; j++) {
        const X = (j - 1) * 0.98
        for (const s of [-1, 1]) {
          board(X, 1.12, 0.64 + s * 0.264, 0.94, 0.16, 0.047, oak)
          board(X + s * 0.45, 1.12, 0.64, 0.045, 0.16, 0.52, oak)
        }
        for (let i = 0; i < 26; i++)
          piece(
            new T.SphereGeometry(0.084, 7, 5),
            [0x9c3524, 0xd79b38, 0x899238][j]!,
            X + (rng() - 0.5) * 0.74,
            1.16 + rng() * 0.11,
            0.64 + (rng() - 0.5) * 0.38,
          )
      }
      barrel(-1, -0.28)
      barrel(0.96, -0.29)
    } else {
      // Keel on trestles, with individually shaped frames and unfinished planking.
      for (const z of [-1.25, 1.25]) {
        board(0, 0.19, z, 1.82, 0.18, 0.24)
        for (const s of [-1, 1]) board(s * 0.58, 0.14, z, 0.21, 0.79, 0.21)
      }
      board(0, 0.44, 0, 0.16, 0.22, 4.35, oak)
      for (let j = -6; j <= 6; j++) {
        const z = j * 0.33,
          width = 0.76 - 0.016 * j * j
        for (const s of [-1, 1]) {
          const path = new T.CatmullRomCurve3([
            new T.Vector3(0, 0.46, z),
            new T.Vector3(s * width * 0.76, 0.68, z),
            new T.Vector3(s * width, 1.14 + 0.008 * j * j, z),
          ])
          piece(new T.TubeGeometry(path, 7, 0.05, 6, false), oak, 0, 0, 0)
        }
      }
      for (const s of [-1, 1])
        for (let j = 0; j < 4; j++) {
          const path = new T.CatmullRomCurve3(
            Array.from(
              { length: 13 },
              (_, i) =>
                new T.Vector3(
                  s * (0.76 - 0.016 * (i - 6) ** 2) * (0.56 + 0.11 * j),
                  0.56 + 0.104 * j,
                  (i - 6) * 0.33,
                ),
            ),
          )
          piece(new T.TubeGeometry(path, 20, 0.061, 6, false), timber, 0, 0, 0)
        }
    }
    const material = new T.MeshStandardMaterial({
      ...surface('wood'),
      vertexColors: true,
    })
    if (site === sites[2])
      exposed(material, {
        absorption: 1.22,
        damp: 0.16,
        wetRoughness: 0.19,
        poolLight: 0.27,
      })
    const mesh = new T.Mesh(project(mergeGeometries(parts), true), material)
    mesh.castShadow = mesh.receiveShadow = true
    group.add(mesh)
    if (masonry.length) {
      const stone = new T.Mesh(
        project(mergeGeometries(masonry)),
        new T.MeshStandardMaterial({ ...surface('rock'), vertexColors: true }),
      )
      stone.castShadow = stone.receiveShadow = true
      group.add(stone)
    }
    for (const part of [...parts, ...masonry]) part.dispose()
  }
  return { root, update: dressQuay(root.children[0]!, root.children[1]!) }
}
