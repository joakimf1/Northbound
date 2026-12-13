// Loads authored item models (public/assets/items) for src/items/item-models.ts.
// A file that fails to load leaves that item on its built-in stand-in.
import { Models } from '../assets/models.ts'
import { useItemAsset } from './item-models.ts'

const files = new Map([
  [
    'northbound:seax',
    {
      url: '/assets/items/seax.glb',
      metersPerUnit: 1,
      attribution: 'Northbound, made in Blender by tools/seax_model.py',
    },
  ],
  [
    'northbound:hand-axe',
    {
      url: '/assets/items/hand-axe.glb',
      metersPerUnit: 1,
      attribution: 'Northbound, made in Blender by tools/axe_shield_model.py',
    },
  ],
  [
    'northbound:round-shield',
    {
      url: '/assets/items/round-shield.glb',
      metersPerUnit: 1,
      attribution: 'Northbound, made in Blender by tools/axe_shield_model.py',
    },
  ],
  [
    'northbound:hunting-bow',
    {
      url: '/assets/items/bow.glb',
      metersPerUnit: 1,
      attribution: 'Northbound, made in Blender by tools/bow_model.py',
    },
  ],
  [
    'northbound:quiver',
    {
      url: '/assets/items/bow.glb',
      metersPerUnit: 1,
      attribution: 'Northbound, made in Blender by tools/bow_model.py',
    },
  ],
])

for (const [name, url] of [
  ['spear', '/assets/items/spear.glb'],
  ['sword', '/assets/items/sword.glb'],
  ['broad-axe', '/assets/items/broad-axe.glb'],
] as const) {
  files.set('northbound:' + name, {
    url, metersPerUnit: 1, attribution: 'Northbound, tools/ravnhavn_props.py',
  })
}

const models = new Models(files)

export async function loadItemAssets() {
  await Promise.all(
    [...files.keys()].map((id) =>
      models
        .instantiate(id)
        .then(({ root }) => useItemAsset(id, root))
        .catch((error) => console.warn('Item model unavailable: ' + id, error)),
    ),
  )
}
