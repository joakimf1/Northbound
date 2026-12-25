// Test and review starts by URL hash (#market, #outlaw, #view-hall…). New
// Game runs them again, so a reload or a new game starts in the same place.
// Browser tests and review screenshots depend on these: keep every hash.

import { farmReview } from './farm-review.ts'
import { yard } from '../character/sparring-partner.ts'
import { nextNightOut } from '../combat/outlaw.ts'
import { lines } from '../economy/caravans.ts'
import type { GameState } from '../save/session.ts'
import { ferryStops } from '../seafaring/crossing-layout.ts'
import { iceTop } from '../seafaring/ice.ts'
import { sailingLanding } from '../seafaring/sailing-trip.ts'
import { SECONDS_PER_DAY } from '../simulation/calendar.ts'
import { deck } from '../world/course.ts'
import { regionHeight } from '../world/region.ts'
import { warGear } from '../items/war-gear.ts'
import { beginElkHunt, elkGround } from '../npc/elk-hunt.ts'
import { thingDay } from '../npc/thing-time.ts'
import { goAshore } from '../westreach/passage.ts'
import { ashore } from '../westreach/spots.ts'
import { chief, claimReply } from '../world/holding-state.ts'

export interface StartHost {
  game: GameState
  /** Puts the traveller at a spot on the ground (Motor.reset). */
  place(at: { x: number; z: number }, y: number, yaw?: number): void
  aim(yaw: number, pitch: number): void
  /** The cove's ground (vale.land.height). */
  height(x: number, z: number): number
}

/** Fixed views; the traveller faces away from the camera. */
export const reviewViews: Record<
  string,
  { x: number; y?: number; z: number; yaw: number; pitch: number }
> = {
  'fox-howe': { x:70,z:15.35,yaw:Math.PI,pitch:.16 },
  'view-ash-fold': { x:78,z:25.4,yaw:Math.PI,pitch:.2 },
  'view-drowned': { x:88,y:4.1,z:39,yaw:-Math.PI/2,pitch:.17 },
  'stone-duel': { x:99.42,y:4.1,z:49.32,yaw:Math.PI,pitch:.065 },
  'view-coffer': { x:87.7,y:4.1,z:56.4,yaw:-2.9,pitch:.28 },
  'fox-lock': { x:83.69,y:4.1,z:57.35,yaw:Math.PI,pitch:.23 },
  'whale-lock': { x:101.72,y:4.1,z:32.64,yaw:0,pitch:.23 },
  'view-troll': { x:97.7,y:4.1,z:46.7,yaw:-3.13,pitch:.08 },
  'view-huldra': { x:90,z:21,yaw:-2.94,pitch:.18 },
  'view-warden': { x:82.25,y:4.1,z:39.5,yaw:Math.PI,pitch:.2 },
  'view-fire': { x:697.85,z:316.5,yaw:-1.98,pitch:.28 },
  'view-rock': { x:66.996,z:29.825,yaw:0,pitch:.24 },
  'view-bench': { x:20,z:17.16,yaw:0,pitch:.24 },
  'view-tracks': { x:-2,z:104.63,yaw:0,pitch:.32 },
  'view-rail': { x:1171,z:30.75,yaw:0,pitch:.21 },
  'view-ford': { x:9.7,z:40,yaw:0,pitch:.23 },
  'view-log': { x:12.269,z:22.864,yaw:-3.1,pitch:.26 },
  snare: { x:-3.5, z:93.8, yaw:0, pitch:.4 },
  wolves: { x:-14, z:112, yaw:Math.PI/2, pitch:.14 },
  bear: { x:-11, z:139, yaw:Math.PI/2, pitch:.14 },
  hunt: { x: -8, z: 115, yaw: 0, pitch: .272 },
  // On the trail by Ketil's bull, with the hunt under way (`starts.elk`).
  elk: { x: -9, z: elkGround.z - 2.5, yaw: Math.PI / 2 - .3, pitch: .12 },
  waypost: { x:203.6, z:515.4, yaw:.65, pitch:.1 },
  'harbour-dusk': { x:1160,z:10,yaw:Math.PI+.25,pitch:.08 },
  caravan: { x:1.3, z:31.5, yaw: Math.PI, pitch: .16 },
  ambush: { x:-1.6, z:282, yaw: Math.PI+.35, pitch: .14 },
  ferry: { ...ferryStops[0].landing, yaw: 0, pitch: 0.12 },
  'east-landing': { ...ferryStops[1].landing, yaw: Math.PI, pitch: 0.16 },
  sailboat: { ...sailingLanding, y: deck, yaw: 0, pitch: 0.12 },
  'view-sailboat': { x: 0, y: deck, z: -0.5, yaw: -0.2, pitch: 0.08 },
  // Along the pier → market → holding route (docs/RAVNHAVN_LAYOUT.md).
  'view-pier': { x: 0, z: 3, yaw: Math.PI, pitch: 0.21 },
  'view-market': { x: 0, z: 9, yaw: -2.53, pitch: 0.25 },
  farmstead: { x: -5.15, z: 64.45, yaw: Math.PI, pitch: .3 },
  'view-farmstead': { x: -21.8, z: 70, yaw: 2.92, pitch: .19 },
  'view-wharf': { x: -12.8, z: 2.7, yaw: .08, pitch: .32 },
  'view-holding': { x: -5.9, z: 63.85, yaw: 2.76, pitch: 0.25 },
  // Over the footbridge toward the longhouse, and inside by the hearth.
  'view-hall': { x: 5.2, z: 14.2, yaw: -1.35, pitch: 0.12 },
  'view-hall-inside': { x: 17.6, z: 15.9, yaw: -1.62, pitch: 0.46 },
  // The burial mound and ship setting, and the ledge above the falls.
  'view-mound': { x: 77.5, z: 3.4, yaw: -1.45, pitch: 0.18 },
  // At the shooting mark, facing the straw target 15 m east.
  'view-range': { x: 18, z: 22, yaw: -Math.PI / 2, pitch: -0.06 },
  'view-cascade': { x: 10.25, z: 220.6, yaw: -2.75, pitch: -0.09 },
  'vikstrand': { x: 1160, z: 7, yaw: Math.PI, pitch: .15 },
  'ironwood': { x: 610, z: 1162, yaw: Math.PI, pitch: .17 },
  'iron-mine': { x: 610, z: 1195, yaw: Math.PI, pitch: .13 },
  'view-falls': { x: 8.4, z: 228.2, yaw: -0.9, pitch: 0.32 },
  // The sheep on the slope west of the smallholding, the hens in its yard.
  'view-pasture': { x: -16.2, z: 63.2, yaw: 2.09, pitch: 0.16 },
  'view-yard': { x: -4.4, z: 62.4, yaw: 2.3, pitch: 0.34 },
  // On the trail through the hunting camp, by the smoking rack.
  'view-camp': { x: -0.4, z: 78.4, yaw: 1.05, pitch: 0.1 },
  // Toward the netmaker's cottage, where a raven usually sits.
  'view-raven': { x: 3.6, z: 20.5, yaw: -3.07, pitch: -0.12 },
  // The fronts of the hearth-house and the cottage at the wood's edge.
  'view-houses': { x: -9.3, z: 24.6, yaw: 2.71, pitch: 0.08 },
}

/** Starts that set a time or a place of their own; a review view may follow. */
export const starts: Record<string, (host: StartHost) => void> = {
  farmstead: ({ game }) => farmReview(game),
  'view-farmstead': ({ game }) => farmReview(game, true),
  'view-wharf': ({ game }) => farmReview(game, true),
  armoury: ({game,place,height,aim})=>{
    for(const name of ['bearded-axe','dane-axe','hunting-spear','javelin'])
      game.bag.inventory.addAll({item:'northbound:'+name,count:1})
    place({x:74,z:3.5},height(74,3.5),-Math.PI/2)
    aim(-Math.PI/2,.12)
  },
  barrow: ({game,place,height,aim})=>{
    game.clock.state.seconds=21.15*3600
    place({x:75,z:3},height(75,3),-Math.PI/2)
    aim(-Math.PI/2,.12)
  },
  'stone-duel': ({game})=>{
    game.clock.state.seconds=19.5*3600
    const slot=game.bag.inventory.entries().find(({stack})=>stack.item==='northbound:sword')
    if(slot)game.bag.equipment.equip(game.bag.inventory,slot.index)
  },
  'view-troll': ({game})=>{game.clock.state.seconds=19.5*3600},
  'view-huldra': ({game})=>{game.clock.state.seconds=5.75*3600},
  'view-warden': ({game})=>{game.clock.state.seconds=3600},
  'harbour-dusk': ({ game }) => {
    game.clock.state.seconds = 20.5 * 3600
  },
  ambush: ({ game }) => {
    game.clock.state.seconds = lines[0]!.raid - 58
  },
  elk: ({ game }) => void beginElkHunt(game),
  // Outside the hall as the first Thing gathers (Day 10 of Spring, 12:15),
  // holding the smallholding so the player may speak.
  thing: ({ game, place, height, aim }) => {
    game.clock.state.seconds = (thingDay - 1) * SECONDS_PER_DAY + 12.25 * 3600
    claimReply(game, chief, 'take-smallholding')
    const at = reviewViews['view-hall']!
    place(at, height(at.x, at.z), at.yaw)
    aim(at.yaw, at.pitch)
  },
  uplands: ({ place }) => place({ x: 0, z: 260 }, regionHeight(0, 260)),
  market: ({ place, height }) => place({ x: 3.8, z: 18.9 }, height(3.8, 18.9)),
  // Market day (Day 5 of Spring, 11:00), at the lower end of the stalls.
  fair: ({ game, place, height, aim }) => {
    game.clock.state.seconds = 4 * SECONDS_PER_DAY + 11 * 3600
    place({ x: -0.7, z: 17.4 }, height(-0.7, 17.4), Math.PI)
    aim(Math.PI, 0.14)
  },
  // Out on the winter ice by Ottar's sledge, late morning.
  ice: ({ game, place, aim }) => {
    game.clock.state.seconds = (3 * 30 + 11) * SECONDS_PER_DAY + 11 * 3600
    place({ x: 12.6, z: -4.6 }, iceTop, 0.35)
    aim(0.35, 0.24)
  },
  yard: ({ place, height }) =>
    place({ x: yard.x, z: yard.z - 3.2 }, height(yard.x, yard.z - 3.2), Math.PI),
  forge: ({ place, height }) => place({ x: -11.4, z: 25 }, height(-11.4, 25)),
  // Every helmet, shield and guard in the bag, by the forge. What they are not tried with makes room.
  'war-gear': ({ game, place, height }) => {
    const { inventory } = game.bag
    for (const name of ['dried-fish', 'iron-bar', 'fishing-line', 'hunting-bow', 'arrow', 'broad-axe'])
      inventory.take('northbound:' + name, inventory.count('northbound:' + name))
    for (const { id } of warGear) inventory.addAll({ item: id, count: 1 })
    place({ x: -11.4, z: 25 }, height(-11.4, 25))
  },
  // At the fork below the holding lane, 21:00 on a night the outlaw is out.
  outlaw: ({ game, place, aim, height }) => {
    game.clock.state.seconds = nextNightOut(1) * SECONDS_PER_DAY + 21 * 3600
    place({ x: 0.3, z: 54 }, height(0.3, 54), 2.61)
    aim(2.61, 0.12)
  },
  // By the skipper on the beach, and ashore on the jetty in Westreach
  // (src/westreach/stay.ts reads where the save puts the traveller).
  hjalti: ({ place, aim }) => {
    place(ashore, regionHeight(ashore.x, ashore.z), 0.85)
    aim(0.85, 0.08)
  },
  westreach: ({ game }) => {
    game.clock.state.seconds = 3 * SECONDS_PER_DAY + 9.5 * 3600
    goAshore(game)
  },
}

/**
 * Where to stand at a view: its set height, else the region's ground beyond
 * the cove (the falls ledge), else the cove's (`height`).
 */
export function groundFor(at: { x: number; y?: number; z: number }, height: (x: number, z: number) => number) {
  return (
    at.y ??
    (Math.max(Math.abs(at.x), Math.abs(at.z)) > 140 ? regionHeight(at.x, at.z) + 0.2 : height(at.x, at.z))
  )
}

/** Runs the start for `hash` ('#market'), if there is one. */
/** Whether `hash` names a test start or a review view; a plain start has none. */
export const isStart = (hash: string) => {
  const name = hash.slice(1)
  return name in starts || name in reviewViews
}

export function hashStart(hash: string, host: StartHost) {
  const name = hash.slice(1)
  starts[name]?.(host)
  const review = reviewViews[name]
  if (!review) return
  host.place(review, groundFor(review, host.height), review.yaw)
  host.aim(review.yaw, review.pitch)
}
