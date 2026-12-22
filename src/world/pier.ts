import * as T from 'three'
import { crafted } from './craft.ts'
import { deck, posts } from './course.ts'
import { buoy, jetty } from './jetty.ts'
import { markerId } from './physics.ts'

/** Ravnhavn's pier, and the marker in the channel, which is returned. */
export function addPier(scene: T.Scene, bed: (x: number, z: number) => number) {
  scene.add(
    crafted(5401, (j) => {
      jetty(j, {
        x: 0, width: 2.66, south: -6.08, north: 4.15, top: deck, spread: Math.abs(posts[0]!.x), rise: 0.73, roped: true,
        piles: [...new Set(posts.map(({ z }) => z))],
      }, bed)
    }, { name: 'ravnhavn:pier' }),
  )
  const marker = new T.Group()
  marker.name = markerId
  marker.position.set(-5.7, 0, -12)
  marker.add(crafted(5402, buoy, { name: 'ravnhavn:buoy', reach: 40 }))
  scene.add(marker)
  return marker
}
