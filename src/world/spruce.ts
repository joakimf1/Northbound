import * as T from 'three'
import { canopy, shoots } from './boughs.ts'
import { fadeLevels, type Species } from './grove.ts'
import { pineBark, pineStem } from './tree-bark.ts'
import { vegetationDepth, vegetationWind } from './vegetation-wind.ts'

export function spruce(): Species {
  const bark = pineBark()
  const leaves = new T.MeshLambertMaterial({
    vertexColors: true,
    side: T.DoubleSide,
    map: shoots(),
    alphaTest: 0.34,
  })
  leaves.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_begin>',
      '#include <normal_fragment_begin>\n normal *= faceDirection;',
    )
  }
  fadeLevels(leaves)
  vegetationWind(bark, 0.034)
  vegetationWind(leaves, 0.034)
  return {
    crown: [canopy(), canopy(14, 6, 1)],
    stem: [pineStem(), pineStem(6, 2)],
    leaves,
    bark,
    leafDepth: vegetationDepth(0.034, leaves.map!),
    barkDepth: vegetationDepth(0.034),
  }
}
