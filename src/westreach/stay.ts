// Going to Westreach and being there. Hrafnfjord and Westreach are never in
// the scene together: the ship's days at sea (ui/voyage.ts) hide the one
// being put away and the other being made, and when the traveller sails home
// everything made for Westreach is let go again. main.ts asks this module
// which body moves, and calls it once a tick and once a frame.
import type { Object3D, PerspectiveCamera } from 'three'
import type { Lamplight } from '../core/lamplight.ts'
import { realLamp } from '../core/lamplight.ts'
import { Motor, type Pose } from '../character/motor.ts'
import { outpostLife } from '../character/outpost-life.ts'
import { quests } from '../npc/missing-boat.ts'
import { anchorage } from '../seafaring/berths.ts'
import { stageOf } from '../npc/quests.ts'
import type { GameState } from '../save/session.ts'
import type { Target } from '../ui/compass.ts'
import type { MapPerson } from '../ui/map/marks.ts'
import { voyageScreen } from '../ui/voyage.ts'
import type { Listener } from '../world/animals.ts'
import { snowOnGround } from '../world/weather.ts'
import type { Job } from '../world/road-jobs.ts'
import type { Elsewhere } from '../world/weather.ts'
import { nameOf, soundsOf, sources, surfAt, underfoot } from './ambience.ts'
import { boards } from './fossavik.ts'
import { knarrView, shipsBoatView } from './knarr.ts'
import { places } from './land.ts'
import { comeHome, daysAtSea, depart, keepStay, offer, refusal, stayOf, straightId } from './passage.ts'
import { raise, type Host, type Westreach } from './realm.ts'
import { hjaltiAtHome, westerners } from './roster.ts'
import { beach, gangway, logs, vein } from './spots.ts'
import { realm } from './solids.ts'
import { beaconHill, cael, seam, sunstone, thorhalla } from './sunstone.ts'
import { westHall, westRacks } from '../economy/west-trade.ts'
import { wildlife } from './wildlife.ts'

export interface StayHost extends Host {
  game: GameState
  camera: PerspectiveCamera
  lamps(): Lamplight
  /** Things in the scene that go wherever the traveller goes. */
  travels(thing: Object3D): boolean
  /** The body that moves from now on; undefined is home, on the beach. */
  land(motor: Motor | undefined): void
  clearInput(): void
}
type Spot = { x: number; z: number }

const outward = [
  'The skerries of Hrafnfjord sink astern. Hjalti sets the sail and leaves it.',
  'Grey sea and a long swell. A whale breathes to starboard, twice.',
  'A smoke stands in the west where no ship could be. “That is our mark,” says Hjalti.',
]
const atTheOar = 'Grey sea and a long swell. Your hands learn the oar before your back does.'
const bySunstone = 'Cloud from edge to edge. Hjalti turns the clear stone, nods, and holds his course.'
const homeward = [
  'The smoking mountain goes down into the sea behind you, the smoke last of all.',
  'Rain in the night. You bail, sleep, and bail.',
  'Fulmars, then gulls, then the skerries. Someone smells pine before anyone sees it.',
]

export function westreach(host: StayHost) {
  const { game, scene } = host
  const screen = voyageScreen(host.clearInput)
  // While the traveller is home, the ship and her skipper are too.
  const ashore = outpostLife([hjaltiAtHome]), anchored = knarrView(anchorage)
  scene.add(ashore.root, anchored.root, shipsBoatView())
  let clock = 0

  let land: Westreach | undefined, motor: Motor | undefined
  let life: ReturnType<typeof outpostLife> | undefined, animals: ReturnType<typeof wildlife> | undefined
  /** What was put away of home, to be put back in the same order. */
  let stowed: Object3D[] = []
  /** Frames to draw behind the chart before it is taken away. */
  let rehearse = 0, made = 0
  let raising: Generator<number, Westreach> | undefined

  function stow() {
    for (const thing of [...scene.children]) {
      if (host.travels(thing) || thing === land?.root || thing.name === realLamp || stowed.includes(thing)) continue
      host.lamps().drop(thing)
      scene.remove(thing)
      stowed.push(thing)
    }
  }
  function unstow() {
    for (const thing of stowed) {
      scene.add(thing)
      host.lamps().add(thing)
    }
    stowed = []
  }
  /** Lets go of everything made for Westreach. */
  function letGo() {
    raising = undefined
    if (land) {
      host.lamps().drop(land.root)
      land.leave()
    }
    motor?.leave()
    land = motor = life = animals = undefined
    unstow()
  }
  /** Some of the work of making the land; how far it has come, 0–1. */
  function make(ms: number) {
    const until = performance.now() + ms
    while (raising && performance.now() < until) {
      const { done, value } = raising.next()
      if (!done) { made = value * 0.94; continue }
      raising = undefined
      land = value
      const ground = (x: number, z: number) => boards(x, z) ?? value.ground.at(x, z)
      life = outpostLife(westerners, { height: ground })
      animals = wildlife(value.ground)
      value.root.add(life.root, animals.root)
      host.lamps().add(value.root)
      motor = new Motor(undefined, realm(value.ground, value.pillars, value.growth))
      const stay = stayOf(game)
      if (stay) motor.reset({ x: stay.x, z: stay.z }, stay.y, stay.yaw)
      stow()
      host.land(motor)
      rehearse = 4
      made = 0.96
    }
    // A few pictures behind the chart, so that everything is on the card.
    if (!raising && rehearse > 0 && --rehearse === 0) made = 1
    return made
  }
  function begin() {
    made = 0
    raising = raise(host)
  }

  function goAbroad() {
    const no = refusal(game)
    if (no) return no
    const days = daysAtSea(game)
    const paid = depart(game), [first, second, third] = outward
    const log = paid === 'free' ? [first!, bySunstone] : [first!, paid === 'oar' ? atTheOar : second!, third!]
    begin()
    screen.begin({ out: true, days, log, landfall: 'Fossavik, in Westreach', work: make, done() {} })
    return undefined
  }
  function goHome() {
    const no = refusal(game)
    if (no) return no
    const days = daysAtSea(game)
    comeHome(game)
    letGo()
    host.land(undefined)
    made = 0.5
    rehearse = 4
    screen.begin({ out: false, days, log: days < 3 ? homeward.slice(1) : homeward, landfall: 'Ravnhavn, in Hrafnfjord', work: make, done() {} })
    return undefined
  }

  const near = (id: string, at: Spot, reach = 2.5) => {
    const who = life?.actor(id)
    return !!who && who.visible && !!who.parent?.visible && Math.hypot(who.position.x - at.x, who.position.z - at.z) < reach
  }
  /** A step of an errand here, else what else there is to do. */
  const errand = (place: string, at: Spot, label: string): Job | undefined => {
    const prompt = quests.placePrompt(game, place)
    return prompt ? { id: place, ...at, label: prompt.replace(/^N · /, ''), reply: '', act: () => quests.placeWork(game, place) } : undefined
  }
  const by = (p: Spot, at: Spot, reach: number) => Math.hypot(p.x - at.x, p.z - at.z) < reach
  function job(at: Spot): Job | undefined {
    if (!motor) {
      if (!by(beach, at, 3)) return undefined
      return { id: 'westreach', ...beach, label: offer(game), reply: '', act: goAbroad }
    }
    if (by(gangway, at, 3.2)) return { id: 'westreach-home', ...gangway, label: `Sail home to Ravnhavn with the Fulmar · ${daysAtSea(game)} days`, reply: '', act: goHome }
    if (near(thorhalla, at)) return errand(thorhalla, at, '') ?? { id: 'west-hall', ...at, label: 'Trade with Thorhalla', reply: '', market: westHall }
    if (near(westRacks, at)) return { id: 'west-racks', ...at, label: 'Trade with Finn', reply: '', market: westRacks }
    if (near(cael, at)) return errand(cael, at, '')
    if (by(vein, at, 3)) return errand(seam, at, '')
    if (by(places.beacon, at, 4.6)) return errand(beaconHill, at, '')
    return finds.find((f) => by(f, at, f.reach))
  }
  // Small things the land gives. Daily amounts are PROPOSED balance.
  const finds: readonly (Job & { reach: number })[] = [
    { id: 'west-driftwood', x: logs[0].x, z: logs[0].z, reach: 3.6, label: 'Drag a log up from the tide line', daily: 1, reward: ['pine-timber', 1], reply: 'Pine, from no forest anyone here has seen. It will do for a roof beam.' },
    { id: 'west-turning', x: -53.6, z: 45.6, reach: 3, label: 'Turn the fish on Finn’s racks', daily: 1, reward: ['dried-fish', 3], reply: 'An hour of cold fingers. Finn pays in what there is.' },
    { id: 'west-down', x: places.cliffs.x, z: places.cliffs.z, reach: 8, label: 'Gather down from the empty nests', reward: ['eiderdown', 1], reply: 'You take the lining of the nests the birds have left. It weighs nothing at all.' },
    { id: 'west-spring', x: places.spring.x + 4.2, z: places.spring.z + 3.2, reach: 3, label: 'Bathe in the warm spring · an hour', reply: '', act() {
      game.clock.skip(3600)
      return 'You lie in the warm water until your fingers wrinkle, and look at the sky. An hour has passed.'
    } },
  ]

  const elsewhere: Elsewhere = { ground: (x, z) => land?.ground.at(x, z) ?? 0, life: 0.35, shore: 0, stream: 0 }
  return {
    /** The body that walks in Westreach; undefined at home. */
    get motor() {
      return motor
    },
    get voyaging() {
      return screen.active
    },
    /** The world need not be drawn. */
    get hidden() {
      return screen.covers && rehearse === 0
    },
    job, name: ({ x, z }: Spot) => nameOf(x, z),
    neighbour: (at: Spot, greet?: boolean) => (motor ? life?.neighbour(at, greet) : ashore.neighbour(at, greet)),
    bodies: () => (motor ? life?.bodies() ?? [] : ashore.bodies()),
    actor: (id: string) => (motor ? life?.actor(id) : ashore.actor(id)),

    /** One tick of whoever is out and about. */
    step(dt: number, player: Pose, seconds: number) {
      if (!motor) return ashore.step(dt, player, seconds)
      life!.step(dt, player, seconds)
      motor.setResidents(life!.bodies())
    },
    /** First in every frame: the days at sea, which may change what the
     * traveller stands on before anything asks where that is. */
    advance: (dt: number) => screen.update(dt),
    /** Every frame: the ship, the land and those in it. */
    update(dt: number, alpha: number, pose: Pose, wind: number, settings: { grass: number; trees: number }) {
      clock += dt
      if (!motor || !land) {
        anchored.update(clock, wind)
        ashore.update(alpha, pose, dt)
        return
      }
      // What was still being loaded at home when the traveller left it.
      if (scene.children.some((c) => c !== land!.root && c.name !== realLamp && !host.travels(c))) stow()
      land.update(pose.x, pose.z, settings, dt, wind)
      life!.update(alpha, pose, dt)
      elsewhere.shore = surfAt(pose.x, pose.z)
      elsewhere.stream = Math.min(1, land.water(pose.x, pose.z))
    },
    /** Beasts and birds, with where the ears are. */
    listen(dt: number, seconds: number, pose: Pose, ears: Listener) {
      animals?.update(dt, seconds, pose, ears)
    },
    look: (camera: PerspectiveCamera, mirror: boolean) => land?.look(camera, mirror),
    /** For the weather, the sounds and the steps. */
    elsewhere,
    sounds: (x: number, y: number, z: number, hour: number) => ({ mix: soundsOf(x, y, z, hour), from: sources }),
    underfoot: (x: number, z: number, wet: number) => underfoot(x, z, wet, snowOnGround.value),
    inland: (x: number, z: number) => land?.inland(x, z) ?? 0,

    people: (): MapPerson[] => westerners.flatMap(({ resident }) => {
      const who = life?.actor(resident.id)
      return who ? [{ id: resident.id, name: resident.name, met: true, x: who.position.x, z: who.position.z, indoors: !who.visible }] : []
    }),
    /** What the compass points at: the errand under way, and the ship. */
    targets(): Target[] {
      const stage = stageOf(game, sunstone), at = (id: string) => life?.actor(id)?.position
      const spot = stage === 'hermit' ? at(cael) ?? places.hermit : stage === 'seam' ? vein : stage === 'proof' ? places.beacon : stage === 'back' ? at(thorhalla) ?? places.hall : undefined
      return [
        { x: gangway.x, z: gangway.z, kind: 'home', label: 'The Fulmar' },
        ...(spot ? [{ x: spot.x, z: spot.z, kind: 'quest' as const, label: sunstone.title }] : []),
      ]
    },

    /** Before a save is written. */
    save() {
      if (motor) keepStay(game, { x: motor.current.x, y: motor.current.y, z: motor.current.z, yaw: motor.current.yaw })
    },
    /** After a save is loaded, or for a start by hash: back to Westreach if that is where one was. */
    resume() {
      if (!stayOf(game)) return
      begin()
      screen.begin({ out: true, days: 1, log: outward, landfall: 'Fossavik, in Westreach', still: true, work: make, done() {} })
    },
    /** Home at once, without a voyage: another game, or the training course. */
    leave() {
      screen.stop()
      if (motor || raising) letGo()
    },
    straight: () => game.deltas.get(straightId) === true,
  }
}
