import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { Agent } from '../src/npc/agent.ts'
import { Village } from '../src/npc/village.ts'
import { residents, type Resident } from '../src/world/roster.ts'

const STEP = 1 / 60
const flat = () => 1
const durations = new Map([
  ['Idle', 2],
  ['Walking', 1],
  ['Wave', 1.5],
  ['Sitting_Talk', 4],
  ['Talk', 3],
])

const walker: Resident = {
  id: 'test:npc/walker',
  name: 'Walker',
  role: 'Tester',
  file: 'walker.glb',
  rig: 'meshy-humanoid-v1',
  stature: 1.8,
  walkCycle: 1.2,
  stops: [
    { x: 0, z: 0, facing: { x: 0, z: -5 }, routine: [{ clip: 'Idle', seconds: 2 }] },
    { x: 0, z: 8, facing: { x: 0, z: 20 }, routine: [{ clip: 'Wave', seconds: 3 }] },
  ],
}

function run(agent: Agent, seconds: number, player?: { x: number; z: number }) {
  const others = player ? [{ id: 'player', ...player, walking: false }] : []
  for (let t = 0; t < seconds; t += STEP) agent.step(STEP, others)
}

test('a walker strolls to the next stop at its clip pace and arrives', () => {
  const agent = new Agent(walker, flat, durations)
  let fastest = 0
  let walked = false
  for (let t = 0; t < 30 && !(walked && !agent.walking); t += STEP) {
    agent.step(STEP)
    fastest = Math.max(fastest, agent.current.speed)
    walked ||= agent.walking
  }
  assert.ok(walked, 'never set off')
  assert.ok(Math.abs(agent.current.z - 8) < 0.05, 'stopped at ' + agent.current.z)
  // 95% of walkCycle per Walking loop: 0.95 × 1.2 m / 1 s.
  assert.ok(Math.abs(fastest - 1.14) < 0.02, 'top speed ' + fastest)
  assert.equal(agent.current.y, 1)
})

test('the walk loop phase follows the distance walked', () => {
  const agent = new Agent(walker, flat, durations)
  let previous = agent.sample(1)
  let travelled = 0
  let phase = 0
  for (let t = 0; t < 20; t += STEP) {
    agent.step(STEP)
    const s = agent.sample(1)
    travelled += Math.hypot(s.x - previous.x, s.z - previous.z)
    phase += (((s.walked - previous.walked) % 1) + 1) % 1
    previous = s
  }
  assert.ok(travelled > 7)
  assert.ok(Math.abs(phase - travelled / 1.2) < 0.01)
})

test('a walker waits for, then steps around, a player on its path', () => {
  const agent = new Agent(walker, flat, durations)
  const player = { id: 'player', x: 0.1, z: 4, walking: false }
  let closest = Infinity
  let arrived = false
  let set = false
  for (let t = 0; t < 30 && !arrived; t += STEP) {
    agent.step(STEP, [player])
    const { x, z } = agent.current
    closest = Math.min(closest, Math.hypot(x - player.x, z - player.z))
    set ||= agent.walking
    arrived = set && !agent.walking
  }
  assert.ok(arrived, 'never got past')
  assert.ok(closest > 0.6, 'brushed the player at ' + closest)
  assert.ok(Math.abs(agent.current.z - 8) < 0.05 && Math.abs(agent.current.x) < 0.05)
})

test('routine clips start on loop boundaries and steps vary between visits', () => {
  const agent = new Agent(walker, flat, durations)
  let last = ''
  let starts = 0
  for (let t = 0; t < 120; t += STEP) {
    agent.step(STEP)
    const s = agent.sample(1)
    if (s.clip === 'Wave' && last !== 'Wave') {
      starts++
      assert.ok(s.clipTime < 2 * STEP, 'Wave started mid-loop at ' + s.clipTime)
    }
    last = s.clip
  }
  assert.ok(starts >= 2, 'visited the second stop ' + starts + ' times')
})

test('a seated resident stays on the seat and talks from it', () => {
  const wise = residents.find((r) => r.id === 'ravnhavn:npc/wise-woman')!
  const agent = new Agent(wise, flat, durations)
  const start = { ...agent.current }
  agent.talkTo({ x: start.x + 3, z: start.z }, true)
  run(agent, 5)
  assert.equal(agent.current.yaw, start.yaw, 'turned on the bench')
  assert.equal(agent.current.x, start.x)
  assert.equal(agent.sample(1).clip, 'Sitting_Talk')
  assert.ok(agent.sample(1).seated)
})

test('a resident turns to face whoever talks to them', () => {
  const agent = new Agent({ ...walker, stops: [walker.stops[0]!] }, flat, durations)
  agent.talkTo({ x: 5, z: 0 }, false)
  run(agent, 3)
  // Facing +X means yaw -π/2 for a -Z forward.
  assert.ok(Math.abs(agent.current.yaw + Math.PI / 2) < 0.02)
  agent.talkTo(undefined)
  run(agent, 3)
  assert.ok(Math.abs(agent.current.yaw) < 0.02, 'did not return to the post')
})

test('the village gives walkers way to each other and reports bodies', () => {
  const opposite: Resident = {
    ...walker,
    id: 'test:npc/opposite',
    stops: [...walker.stops].reverse(),
  }
  const village = new Village([walker, opposite], flat, () => durations)
  let closest = Infinity
  for (let t = 0; t < 60; t += STEP) {
    village.step(STEP)
    const [a, b] = village.agents
    closest = Math.min(
      closest,
      Math.hypot(a!.current.x - b!.current.x, a!.current.z - b!.current.z),
    )
  }
  // Head-on on the same line they cannot pass, but they never overlap and
  // one of them always waits instead of both freezing.
  assert.ok(closest > 0.56, 'overlapped: ' + closest)
  assert.equal(village.bodies().length, 2)
  assert.equal(village.bodies()[0]!.stature, 1.8)
})
