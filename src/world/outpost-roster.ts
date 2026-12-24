// Who lives along the fjord: the two harbour and mining villages, and the
// small sites between them. Each has a body and clothes of their own
// (src/character/outfits.ts) and a round to walk.
import { cast, figureRig, type Person } from '../character/figures.ts'
import { benches, type Bench } from '../character/benches.ts'
import { iron, sites, vik } from './hrafnfjord.ts'
import type { Resident, RoutineStep, Stop } from './roster.ts'

type Place = { x: number; z: number }
export type Post = [x: number, z: number, lookX: number, lookZ: number, clip?: Clip, seconds?: number]
export type Clip = 'Idle' | 'Talk' | 'Wipe_Brow' | 'Kneel' | 'Hammer'
/** What the hands do, at work and when standing about (src/character/stances.ts). */
type Trade = 'merchant' | 'smith' | 'shipwright' | 'guard' | 'hunter' | 'labourer' | 'goodwife' | 'wise-woman'

/** People look about them before they start on something, and after it. */
function routineOf(clip: Clip, seconds: number): RoutineStep[] {
  switch (clip) {
    case 'Idle': return [{ clip, seconds }]
    case 'Hammer': return [{ clip, seconds }, { clip: 'Idle', seconds: 4 }]
    case 'Kneel': return [{ clip: 'Idle', seconds: 2 }, { clip, seconds }, { clip: 'Idle', seconds: 3 }]
    // A call to the customers, or a hand across the brow, now and then.
    default: return [{ clip: 'Idle', seconds: 6 }, { clip, seconds: 3 }, { clip: 'Idle', seconds }]
  }
}

// Positions are local metres. The last, optional destination is a doorway
// reached from the first post. Night watch and trading posts remain staffed.
export function local(place: Place, name: string, role: string, trade: Trade, person: Person, line: string | readonly string[],
  posts: Post[], home: [number, number][] = [], bench?: Bench, land = 'hrafnfjord') {
  const stops: Stop[] = posts.map(([x, z, dx, dz, clip = 'Idle', seconds = 5]) => ({
    x: place.x + x, z: place.z + z,
    facing: { x: place.x + x + dx, z: place.z + z + dz },
    routine: routineOf(clip, seconds),
  }))
  const day = stops.length
  const approach = home.map(([dx, dz], i): Stop => {
    const x = place.x + dx, z = place.z + dz
    return { x, z, facing: { x, z: z + 1 }, indoors: i === home.length - 1,
      routine: [{ clip: 'Idle', seconds: 1 }] }
  })
  stops.push(...approach, ...approach.slice(0, -1).reverse())
  const { file, stature, walkCycle } = cast(person)
  const resident: Resident = {
    id: land + ':npc/' + name.toLowerCase(), name, role, file, rig: figureRig, stature, walkCycle, stops, day,
    ...(home.length ? {
      bed: day + home.length - 1,
      routes: [{ from: 0, start: day, end: stops.length - 1 }],
    } : {}),
  }
  return { place, resident, person, trade, bench, line }
}

const site = (id: string) => sites.find(s => s.id === id)!
export const locals = [
  local(vik, 'Eydis', 'Fish curer', 'goodwife', 'settler-maid/curer',
    'Keep the bellies apart on the rack. Two fish touching will spoil together.',
    [[-6,-4.6,0,-1,'Wipe_Brow'],[-3,-4.4,-1,-1,'Kneel']], [[-7.7,-5.4],[-11.55,-5.2]]),
  local(vik, 'Torleif', 'Salt trader', 'merchant', 'raider-chief/headman',
    'I can sell every iron bar you bring. The shipyard eats rivets.', [[5,-4.8,0,-1,'Talk',9],[5.9,-4.5,-.3,-1,'Idle',11]]),
  local(vik, 'Aslak', 'Boat builder', 'shipwright', 'settler-smith/boatbuilder',
    'See that split by the keel? She hit the shoal coming home in fog.',
    [[12.83,-11.6,1,-.22,'Kneel'],[11,-10,1,-1,'Wipe_Brow']], [[11,-9],[10.5,-3.75]]),
  local(vik, 'Bera', 'Net maker', 'wise-woman', 'settler-widow/own',
    'The little stones keep the net down. My daughter ties the floats.',
    [[-6.5,1,-1,0,'Kneel'],[-5,1.4,0,1,'Talk']], [[-5.9,-2.6],[-7.6,-5.4],[-11.55,-5.2]]),
  local(vik, 'Ormr', 'Fish seller', 'merchant', 'outlaw/drover',
    'The early cart takes our best fish inland. Follow the wheel marks.',
    [[-4,4.25,0,-1,'Talk'],[-2.7,4.3,1,0,'Wipe_Brow']]),
  local(vik, 'Liv', 'Wool seller', 'goodwife', 'settler-wife/own',
    'I trade a fleece for enough salt to keep us through the winter.',
    [[5.8,-1,1,0,'Idle',2],[2.2,-1,-1,0,'Idle',1],[-2.6,2,0,1,'Talk']], [[6.15,-3.5],[10.5,-3.75]]),
  local(vik, 'Sigurd', 'Harbour watch', 'guard', 'settler-woodsman/watchman',
    'In a gale, stay ashore. The skipper takes no passengers until it clears.',
    [[-1.6,-10,0,-1,'Idle',2],[-1.6,-2,1,0,'Idle',1],[-.9,7,0,1,'Idle',2]]),
  local(vik, 'Aud', 'Herbalist', 'wise-woman', 'settler-widow/herbalist',
    'The high pass is cold even in summer. Take stew before you climb.',
    [[5,10,0,1,'Kneel'],[3,5,-1,0,'Idle',2],[1,4,-1,0,'Talk']], [[6,12.7]]),
  local(iron, 'Stein', 'Bloom smith', 'smith', 'settler-smith/own',
    'Two loads of ore for a bar. A good bloom rings under the hammer.',
    [[-4.3,-.16,0,-1,'Hammer',14],[-4.2,1.5,-1,0,'Wipe_Brow']], [[-3.3,0],[-3.3,-3.8],[-8,-4.5],[-16.8,-.25]], benches.smith),
  local(iron, 'Runa', 'Provisioner', 'goodwife', 'settler-wife/provisioner',
    'Bring dried fish up from Vikstrand. The miners take it down the shaft.', [[6,1.2,0,-1,'Talk',8],[5.2,1.5,.2,-1,'Idle',12]]),
  local(iron, 'Toke', 'Timber hauler', 'labourer', 'settler-hand/own',
    'Leave the straight trunks for boat planks. The crooked ones go to the kilns.',
    [[3.6,-11,1,0,'Idle',7],[3.6,-5,1,0,'Idle',3],[2,-3,-1,0,'Idle',5]]),
  local(iron, 'Inga', 'Cook', 'goodwife', 'settler-maid/cook',
    'I count the lamps coming out at dusk. One bowl for every lamp.',
    [[9,1.4,1,0,'Kneel'],[6,3,0,-1,'Talk'],[3,2,0,-1,'Idle',2]], [[10,.1],[15.8,.1],[15.8,1.3]]),
  local(iron, 'Haki', 'Pit watch', 'guard', 'settler-woodsman/own',
    'Stay between the lamps. The roof is shored up all the way to the seam.',
    [[1,14,0,1,'Idle',2],[.8,23,0,1,'Idle',3]]),
  local(iron, 'Vali', 'Ore sorter', 'hunter', 'outlaw/farmhand',
    'See the red streak? That is the stone we want.',
    [[-3,9,0,1,'Kneel'],[-2,5,-1,-1,'Idle',1],[-4,3,-1,-1,'Talk']], [[-5,9],[-5,12.2],[-9,12.2]]),
  local(iron, 'Dag', 'Sawyer', 'shipwright', 'settler-woodsman/sawyer',
    'A straight cut pays better than a quick one. Take your time at the saw.',
    [[-4.34,-10,-1,0,'Hammer',9],[-4.1,-7,-1,0,'Wipe_Brow']], [[-4.3,-14],[-10.5,-12.8]], benches.shipwright),
  local(iron, 'Yrsa', 'Charcoal buyer', 'wise-woman', 'settler-widow/dealer',
    'The charcoal comes by the lower track. Look for the smoke at Black Kilns.',
    [[-3,-4,-1,0,'Idle',2],[-1,-2,-1,1,'Talk'],[4,-1,1,1,'Idle',2]], [[-2.35,-7],[-2.35,-14],[-10.5,-12.8]]),
  local(site('sheep'), 'Egil', 'Shepherd', 'hunter', 'settler-elder/own',
    'A stray ewe will follow the bell. A stray traveller should follow the oars.', [[1,-2.3,-1,0,'Idle',11],[1.5,-1.9,-1,0,'Idle',9]]),
  local(site('black'), 'Kol', 'Charcoal burner', 'hunter', 'outlaw/charcoal',
    'Watch the smoke. If it thins too soon, the whole stack can catch.', [[-1,-1.9,1,1,'Wipe_Brow',7],[-1.7,-.9,1,.5,'Idle',12]]),
  local(site('nets'), 'Rannveig', 'Twine seller', 'goodwife', 'settler-wife/spinner',
    'Give wet twine room to shrink. Tight knots cut the mesh.', [[-1,-1.3,0,1,'Kneel'],[1,-1.3,0,1,'Idle',8]]),
  local(site('trail'), 'Odd', 'Forester', 'labourer', 'settler-hand/forester',
    'Timber goes downhill. It is a long pull back with a cart full of salt.', [[-1,-1,0,1,'Wipe_Brow'],[1,-1,0,1,'Idle',9]]),
  local(site('kiln'), 'Vigdis', 'Burner', 'goodwife', 'settler-maid/burner',
    'We close the kiln with turf before the night wind gets up.', [[-1,-1.9,1,1,'Kneel'],[-1.6,-1,1,.4,'Idle',9]]),
]
export type Local = typeof locals[number]
