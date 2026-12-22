import * as T from 'three'
import { leafShadow } from '../core/shadow-filter.ts'
import { canopy, canopyShade, shoots } from './boughs.ts'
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
  leafShadow(leaves)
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
    shade: canopyShade(),
    shadeLook: new T.MeshBasicMaterial({ side: T.DoubleSide }),
    stem: [pineStem(), pineStem(6, 2)],
    leaves,
    bark,
    leafDepth: vegetationDepth(0.034),
    barkDepth: vegetationDepth(0.034),
  }
}
