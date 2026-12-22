// The people who come on market days (src/npc/fair-time.ts): four traders at
// their pitches and two from the hill farms who look at everything. They
// lodge in the house by the trail. Names and lines are working text.
import { fairGround, fromPitch, pitches, type Pitch } from './fair-places.ts'
import { local, type Clip, type Local, type Post } from './outpost-roster.ts'

type Way = [number, number][]
const at = (x: number, z: number): [number, number] => [x - fairGround.x, z - fairGround.z]
/** The lodge door, and the lane before it. */
const door: Way = [at(-4.9, 17.1), at(-7, 16.9), at(-7, 15.7)]
const pitch = (id: Pitch['id']) => pitches.find((p) => p.id === id)!

/** A place in the pitch's own frame. */
function beside(id: Pitch['id'], x: number, z: number): [number, number] {
  const a = fromPitch(pitch(id), x, z)
  return at(a.x, a.z)
}
/** Behind the counter, `along` it, looking over it. */
function behind(id: Pitch['id'], along: number, clip: Clip, seconds: number, z = -0.32): Post {
  const p = pitch(id), a = fromPitch(p, along, z)
  return [a.x - fairGround.x, a.z - fairGround.z, Math.sin(p.yaw), Math.cos(p.yaw), clip, seconds]
}
/** In front of the counter, looking at the goods. */
function before(id: Pitch['id'], along: number, clip: Clip, seconds: number): Post {
  const p = pitch(id), a = fromPitch(p, along, 1.75)
  return [a.x - fairGround.x, a.z - fairGround.z, -Math.sin(p.yaw), -Math.cos(p.yaw), clip, seconds]
}
const point = (x: number, z: number, dx: number, dz: number, clip: Clip, seconds: number): Post => [...at(x, z), dx, dz, clip, seconds]

export const visitors: readonly Local[] = [
  local(fairGround, 'Gyda', 'Hill farms · Food and wool', 'goodwife', 'settler-wife/farmer',
    ['The round ones are barley, the dark ones have blood in them. Eat it while it is soft.',
      'Three farms sent wool with me. I am not carrying it back up.',
      'Salt I will always take. Cheese does not keep on good intentions.'],
    [behind('gyda', 0.1, 'Talk', 9)], [beside('gyda', -1.9, -0.16), at(2.7, 17.75), at(0.3, 17.7), at(-2.4, 17.6), ...door]),
  local(fairGround, 'Thorgils', 'Vikstrand · Salt and fish', 'merchant', 'settler-hand/fisher',
    ['Pan salt, white all through. Taste it, but only once.',
      'Boards and smoked game I take to the shipyard. They pay for me to know a good knot from a bad one.',
      'We came on the morning tide and we leave on the next, sold out or not.'],
    [behind('thorgils', -0.1, 'Talk', 8)], [beside('thorgils', 1.9, -0.18), at(-6.35, 18.7), at(-6.6, 17.2), at(-7, 15.7)]),
  local(fairGround, 'Kolbein', 'High pass · Furs and skins', 'hunter', 'raider-chief/trapper',
    ['Feel that. Winter fox. You could sleep on the pass in it.',
      'Bring me hides without holes. One clean shot is worth more than three.',
      'Your Ketil knows animals. I know what people pay for them.'],
    [behind('kolbein', -0.1, 'Talk', 7)], [beside('kolbein', 0.9, -0.8), beside('kolbein', 2.15, -0.8), beside('kolbein', 2.15, 1.5), at(0.7, 25), at(0.6, 21), at(-0.4, 18), at(-2.6, 17.4), ...door]),
  local(fairGround, 'Hroald', 'Ironwood · Iron', 'smith', 'settler-smith/ironmonger',
    ['Ring it with your knuckle. If it sings, there is no slag left in it.',
      'The pit eats fish. Bring me all you can dry.',
      'A kettle outlives the marriage it was bought for.'],
    [behind('hroald', 0.1, 'Wipe_Brow', 6)], [beside('hroald', 1.95, -0.42), beside('hroald', 1.95, 0.9), at(-3, 30.3), at(-1.9, 27.4), at(-1.2, 24.2), at(-1.4, 19.2), at(-3, 17.5), ...door]),
  local(fairGround, 'Embla', 'Hill farms', 'wise-woman', 'settler-widow/hillwife',
    ['Look at everything, touch half of it, buy the one thing you came for.',
      'I walked since before light. My feet say it had better be good salt.'],
    [before('thorgils', 0.5, 'Talk', 9), point(-2.5, 23.6, 1, 0.1, 'Idle', 1), before('kolbein', 0.2, 'Idle', 9),
      point(0.7, 23, 0, -1, 'Idle', 1), before('gyda', -0.5, 'Talk', 11), point(-0.9, 21.3, -1, 0, 'Idle', 3)],
    [at(-2.6, 20.4), at(-2.9, 18.2), ...door]),
  local(fairGround, 'Skapti', 'Hill farms', 'labourer', 'outlaw/pedlar',
    ['I need one axe. I have been looking at axes since morning.',
      'My wife said salt. She did not say how much I could spend on the way.'],
    [before('hroald', 0.3, 'Idle', 12), point(-1.5, 28.4, 0, -1, 'Idle', 1), before('kolbein', -0.7, 'Talk', 8),
      point(-0.4, 25.8, 0, 1, 'Idle', 2)],
    [at(-1.6, 28), at(-1.1, 24.6), at(-1.3, 19), at(-2.9, 17.5), ...door]),
]
