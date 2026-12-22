import { iron, sites, vik } from './hrafnfjord.ts'
import { residents, type Resident, type Stop } from './roster.ts'

type Place = { x: number; z: number }
export type Post = [x: number, z: number, lookX: number, lookZ: number, clip?: string, seconds?: number]
type Job = 'merchant' | 'smith' | 'shipwright' | 'fisherman' | 'farmer-woman' | 'hunter' | 'guard' | 'wise-woman' | 'labourer'

// Positions are local metres. The last, optional destination is a doorway
// reached from the first post. Night watch and trading posts remain staffed.
export function local(place: Place, name: string, role: string, job: Job, dye: number, line: string | readonly string[],
  posts: Post[], home: [number, number][] = []) {
  const model = residents.find(r => r.id === 'ravnhavn:npc/' + job)!
  const stops: Stop[] = posts.map(([x, z, dx, dz, clip = 'Idle', seconds = 5]) => ({
    x: place.x + x, z: place.z + z,
    facing: { x: place.x + x + dx, z: place.z + z + dz },
    routine: [{ clip, seconds }, { clip: 'Idle', seconds: 2 }],
  }))
  const day = stops.length
  const approach = home.map(([dx, dz], i): Stop => {
    const x = place.x + dx, z = place.z + dz
    return { x, z, facing: { x, z: z + 1 }, indoors: i === home.length - 1,
      routine: [{ clip: 'Idle', seconds: 1 }] }
  })
  stops.push(...approach, ...approach.slice(0, -1).reverse())
  const resident: Resident = {
    id: 'hrafnfjord:npc/' + name.toLowerCase(), name, role, file: model.file,
    rig: model.rig, stature: model.stature, walkCycle: model.walkCycle, stops, day,
    ...(home.length ? {
      bed: day + home.length - 1,
      routes: [{ from: 0, start: day, end: stops.length - 1 }],
    } : {}),
  }
  return { place, model, resident, dye, line }
}

const site = (id: string) => sites.find(s => s.id === id)!
export const locals = [
  local(vik, 'Eydis', 'Fish curer', 'farmer-woman', 0x557a73,
    'Keep the bellies apart on the rack. Two fish touching will spoil together.',
    [[-6,-4.6,0,-1,'Wipe_Brow'],[-3,-4.4,-1,-1,'Kneel']], [[-7.7,-5.4],[-11.55,-5.2]]),
  local(vik, 'Torleif', 'Salt trader', 'merchant', 0x8e382a,
    'I can sell every iron bar you bring. The shipyard eats rivets.', [[5,-4.8,0,-1,'Talk']]),
  local(vik, 'Aslak', 'Boat builder', 'shipwright', 0x885029,
    'See that split by the keel? She hit the shoal coming home in fog.',
    [[12.1,-11.6,1,0,'Hammer',12],[11,-10,1,-1,'Wipe_Brow']], [[11,-9],[10.5,-3.75]]),
  local(vik, 'Bera', 'Net maker', 'wise-woman', 0x364e61,
    'The little stones keep the net down. My daughter ties the floats.',
    [[-6.2,1,-1,0,'Kneel'],[-5,1.4,0,1,'Talk']], [[-5.9,-2.6],[-7.6,-5.4],[-11.55,-5.2]]),
  local(vik, 'Ormr', 'Fish seller', 'fisherman', 0x8a6035,
    'The early cart takes our best fish inland. Follow the wheel marks.',
    [[-4,4.25,0,-1,'Talk'],[-2.7,4.3,1,0,'Wipe_Brow']]),
  local(vik, 'Liv', 'Wool seller', 'farmer-woman', 0x943e32,
    'I trade a fleece for enough salt to keep us through the winter.',
    [[5.8,-1,1,0,'Idle',2],[2.2,-1,-1,0,'Idle',1],[-2.6,2,0,1,'Talk']], [[6.15,-3.5],[10.5,-3.75]]),
  local(vik, 'Sigurd', 'Harbour watch', 'guard', 0x45594c,
    'In a gale, stay ashore. The skipper takes no passengers until it clears.',
    [[-1.6,-10,0,-1,'Idle',2],[-1.6,-2,1,0,'Idle',1],[-.9,7,0,1,'Idle',2]]),
  local(vik, 'Aud', 'Herbalist', 'hunter', 0x65602c,
    'The high pass is cold even in summer. Take stew before you climb.',
    [[5,10,0,1,'Kneel'],[3,5,-1,0,'Idle',2],[1,4,-1,0,'Talk']], [[6,12.7]]),
  local(iron, 'Stein', 'Bloom smith', 'smith', 0x69382a,
    'Two loads of ore for a bar. A good bloom rings under the hammer.',
    [[-4.3,0,0,-1,'Hammer',14],[-4.2,1.5,-1,0,'Wipe_Brow']], [[-3.3,0],[-3.3,-3.8],[-8,-4.5],[-16.8,-.25]]),
  local(iron, 'Runa', 'Provisioner', 'merchant', 0x456046,
    'Bring dried fish up from Vikstrand. The miners take it down the shaft.', [[6,1.2,0,-1,'Talk']]),
  local(iron, 'Toke', 'Timber hauler', 'labourer', 0x786240,
    'Leave the straight trunks for boat planks. The crooked ones go to the kilns.',
    [[3.6,-11,1,0,'Idle_02',3],[3.6,-5,1,0,'Idle_02',2],[2,-3,-1,0,'Idle_02',2]]),
  local(iron, 'Inga', 'Cook', 'farmer-woman', 0x355e64,
    'I count the lamps coming out at dusk. One bowl for every lamp.',
    [[9,1.4,1,0,'Kneel'],[6,3,0,-1,'Talk'],[3,2,0,-1,'Idle',2]], [[10,.1],[15.8,.1],[15.8,1.3]]),
  local(iron, 'Haki', 'Pit watch', 'guard', 0x534254,
    'Stay between the lamps. The roof is shored up all the way to the seam.',
    [[1,14,0,1,'Idle',2],[.8,23,0,1,'Idle',3]]),
  local(iron, 'Vali', 'Ore sorter', 'hunter', 0x815839,
    'See the red streak? That is the stone we want.',
    [[-3,9,0,1,'Kneel'],[-2,5,-1,-1,'Idle',1],[-4,3,-1,-1,'Talk']], [[-5,9],[-5,12.2],[-9,12.2]]),
  local(iron, 'Dag', 'Sawyer', 'shipwright', 0x395857,
    'A straight cut pays better than a quick one. Take your time at the saw.',
    [[-4.3,-10,-1,0,'Hammer',9],[-4.1,-7,-1,0,'Wipe_Brow']], [[-4.3,-14],[-10.5,-12.8]]),
  local(iron, 'Yrsa', 'Charcoal buyer', 'wise-woman', 0x83443a,
    'The charcoal comes by the lower track. Look for the smoke at Black Kilns.',
    [[-3,-4,-1,0,'Idle',2],[-1,-2,-1,1,'Talk'],[4,-1,1,1,'Idle',2]], [[-2.35,-7],[-2.35,-14],[-10.5,-12.8]]),
  local(site('sheep'), 'Egil', 'Shepherd', 'hunter', 0x695437,
    'A stray ewe will follow the bell. A stray traveller should follow the oars.', [[1,-2.3,-1,0,'Idle'],[1.5,-1.9,-1,0,'Talk']]),
  local(site('black'), 'Kol', 'Charcoal burner', 'smith', 0x433b35,
    'Watch the smoke. If it thins too soon, the whole stack can catch.', [[-1,-1.9,1,1,'Wipe_Brow']]),
  local(site('nets'), 'Rannveig', 'Twine seller', 'farmer-woman', 0x655279,
    'Give wet twine room to shrink. Tight knots cut the mesh.', [[-1,-1.3,0,1,'Kneel'],[1,-1.3,0,1]]),
  local(site('trail'), 'Odd', 'Forester', 'labourer', 0x4b6051,
    'Timber goes downhill. It is a long pull back with a cart full of salt.', [[-1,-1,0,1,'Idle_02'],[1,-1,0,1,'Idle_02']]),
  local(site('kiln'), 'Vigdis', 'Burner', 'wise-woman', 0x68522e,
    'We close the kiln with turf before the night wind gets up.', [[-1,-1.9,1,1,'Kneel']]),
]
export type Local = typeof locals[number]
