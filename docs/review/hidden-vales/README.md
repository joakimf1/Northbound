# The Drowned Halls

Leave the hall by the coast door. At the ship setting turn inland. Look for axe marks, spent arrows and a forked rune in the charred timbers. The journal (L) keeps the clues you have found.

## A walk through the hills

- At Ash Fold or Riven Farm, walk inside the broken doorway and press N to inspect the wreckage.
- Search the north face of each burial mound. Press N to move the slab, then N again to descend. You can also click the prompt. Look back into the passage and follow the blue light to the pools.
- Both ladders stand against the north wall under amber lights. At either ladder, press N to climb out. The other shaft also opens from below. A wreck in the southeast holds a silver ring.
- To review the sites directly, use New Game with `#view-ash-fold`, `#fox-howe` or `#view-drowned` at the end of the game URL.

![The burned farm at Ash Fold](ash-fold.jpg)
![Roots and stone over the Fox Howe shaft](fox-howe.jpg)
![The underground ford](drowned.jpg)

## Three witnesses

The following timing and rewards are proposed balance. Each witness appears on day 1 and every three days after that. One dried fish can call a witness during the next two-hour window, including a window already in progress. Read the stone or grave to learn the hour. Press N near the figure to hear their account and take the gift. Each encounter resolves once per save. The existing fight at the coastal memorial is independent.

| Witness | Sign | Meeting | Review start |
| --- | --- | --- | --- |
| Huldra | Split stone | East of the stone, 05–07 | `#view-huldra` |
| Stone troll | Antler stone | Underground, south of the main pool, 19–21 | `#view-troll` |
| Drowned draug | Grave by the west wall | At the grave, 00–02 | `#view-warden` |

![Huldra beyond the split stone](huldra.jpg)
![Stone troll near the smaller pool](troll.jpg)
![The drowned draug at the western grave](warden.jpg)

## Implementation and checks

The entrances change position within the existing physics world. The visible riverbed shares its triangles with Rapier. Above the vault the farms and mounds use the same elevation grid as the forest. The three characters use the project's existing rigs with new treatments. No external assets or dependencies were added.

- `tests/access.test.ts` drives the player capsule at walking pace, including all 375 metres of the inland trail, the village lanes, hall bridge, doors, training stairs, outpost approaches, both tombs and both underground routes. Solid houses are checked up to the threshold.
- `tests/hrafnfjord.test.ts` samples the four longer roads at one-metre intervals for grades and structures. These checks do not cover every wild hillside or every arrangement of moving characters.
- `tests/hollows.test.ts` covers discovery, saving, offerings, inventory limits and both layers. `tests/hollows.spec.ts` exercises the entrance and return in Chromium.

Design references were [Recast's ledge filtering](https://github.com/recastnavigation/recastnavigation/blob/main/Recast/Source/RecastFilter.cpp) and [OpenMW's scene transitions](https://github.com/OpenMW/openmw/blob/master/apps/openmw/mwworld/scene.cpp). Northbound uses its own controller for route verification and keeps the shafts in its existing save coordinate system. No code was copied.
