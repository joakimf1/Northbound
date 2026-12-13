"""Original character props. Run blender -b -t 2 -P tools/ravnhavn_props.py."""
import os
import sys
import bpy
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from blender_kit import empty, export, join, lathe, loft, material, noise, to_image


def palette():
    def finish(name, color, gloss, grain, metallic):
        streaks = noise(256, 128, 5, grain, seed=grain)
        flecks = noise(256, 128, 75, 60, seed=42)
        rgb = np.array(color) * (.50 + .70 * streaks + .30 * flecks)[..., None]
        return material(name, base=to_image(name, rgb), rough=gloss, metal=metallic)

    return (finish('Storm iron', (.56, .61, .65), .39, 16, .48),
            finish('Honey ash', (.52, .31, .16), .74, 45, 0),
            finish('Oxblood', (.37, .105, .068), .69, 6, 0),
            finish('Old gold', (.86, .6, .27), .43, 8, .53))


def band(y, radius, depth, mat, ratio=1):
    return lathe('Braid', [(radius * .88, y-depth), (radius, y-depth*.65),
                           (radius, y+depth*.65), (radius*.88, y+depth)], mat, ratio, 16)


def leaf(rows, mat):
    profile = [(-1, 0), (-.68, .64), (-.17, 1), (0, .68), (.17, 1),
               (.68, .64), (1, 0), (.68, -.64), (.17, -1), (0, -.68),
               (-.17, -1), (-.68, -.64)]
    rings = [[(x * w, y, z * d) for x, z in profile] for y, w, d in rows]
    return loft('Facets', rings, mat, cap_start=(0, rows[0][0], 0),
                cap_end=(0, rows[-1][0], 0), sharp=12)


def make(name):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    iron, wood, red, gold = palette()
    if name == 'sword':
        parts = [leaf([(.095, .032, .009), (.16, .034, .009),
                       (.69, .025, .006), (.79, .019, .005), (.88, .0004, .0003)], iron),
                 band(.088, .024, .019, iron, 4.6),
                 band(.089, .025, .005, gold, 4.6),
                 band(-.092, .027, .015, gold, 1.8),
                 band(-.118, .026, .019, iron, 1.45),
                 band(-.137, .016, .007, gold, 1.3)]
    elif name == 'spear':
        parts = [lathe('Ash', [(.021, -.43), (.018, -.4), (.017, .96),
                               (.022, 1.02)], wood, 1),
                 leaf([(1, .016, .013), (1.06, .023, .012),
                       (1.12, .051, .01), (1.19, .042, .008),
                       (1.38, .0003, .0003)], iron),
                 band(-.425, .023, .023, iron),
                 band(.96, .022, .042, red)]
        parts.extend(band(y, .023, .006, gold) for y in (-.4, .92, .94, .99, 1.01))
    else:
        parts = [lathe('Ash', [(.025, -.195), (.019, -.16), (.018, .29),
                               (.023, .46), (.021, .57)], wood, .91)]
        rings = []
        for z, top, bottom, w in [(.064, .54, .46, .018), (.03, .56, .45, .032),
                                  (-.04, .55, .45, .029), (-.094, .56, .42, .017),
                                  (-.155, .595, .338, .009), (-.178, .61, .31, .002)]:
            rings.append([(x*w, top-(top-bottom)*t, z-.016*(1-(2*t-1)**2))
                          for x, t in [(-.7, 0), (.7, 0), (1, .15), (1, .85),
                                       (.65, 1), (-.65, 1), (-1, .85), (-1, .15)]])
        parts.append(loft('Raven', rings, iron, cap_start=(0,.5,.064),
                          cap_end=(0,.46,-.196), sharp=20))
        parts.extend([band(.412, .024, .03, red), band(-.18,.026,.008,gold),
                      band(.437, .025, .006, gold), band(.383, .024, .006, gold)])
    parts.extend(band(i*.012, .021, .0065, red, .93) for i in range(-5, 6))
    parts.extend(band(y, .022, .005, gold) for y in (-.07, .07))
    root = empty(name)
    join('Ornament', parts).parent = root
    export(os.path.abspath('public/assets/items/' + name + '.glb'))


for prop in ['spear', 'sword', 'broad-axe']:
    make(prop)
