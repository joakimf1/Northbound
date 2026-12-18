import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import {
  Dialogue,
  farewellId,
  metFlag,
  type DialogueView,
} from '../src/npc/dialogue.ts'
import { conversationFor, conversations, elkHunt } from '../src/npc/conversations.ts'
import { reach, talkTarget } from '../src/npc/interaction.ts'
import { Standing, friendAt, type Effect } from '../src/npc/standing.ts'
import { residents } from '../src/world/roster.ts'

/** Read through a function so assertions do not narrow `d.view` for good. */
const see = (d: Dialogue): DialogueView => d.view
const menu = (d: Dialogue) => {
  const view = d.view
  assert.equal(view.kind, 'menu')
  return view.kind === 'menu' ? view.options.map((o) => o.id) : []
}
const skipLines = (d: Dialogue) => {
  while (d.view.kind === 'line') d.advance()
}

test('every resident has a well-formed conversation', () => {
  assert.equal(conversations.length, residents.length)
  for (const r of residents) {
    const c = conversationFor(r.id)
    assert.ok(c, r.id + ' has nothing to say')
    assert.ok(c.greeting.length > 0 && c.farewell.length > 0)
    const ids = c.topics.map((t) => t.id)
    assert.equal(new Set(ids).size, ids.length, r.id + ' repeats a topic id')
    assert.ok(!ids.includes(farewellId))
    for (const t of c.topics) {
      assert.ok(t.lines.length > 0 && t.prompt.length > 0, r.id + ' ' + t.id)
      for (const line of [...t.lines, t.prompt])
        assert.ok(line.length < 200, r.id + ' ' + t.id + ' line too long')
    }
  }
})

test('a conversation runs greeting, topics, farewell, then closes', () => {
  // No need today, no quest under way and no talk yet: the game hides those
  // topics through `offers` (requests.ts, missing-boat.ts, rumours.ts).
  const d = new Dialogue(
    conversationFor('ravnhavn:npc/smith')!,
    undefined,
    undefined,
    undefined,
    (_, topic) => !topic.includes('need') && topic !== 'burner' && topic !== 'gossip',
  )
  assert.equal(see(d).kind, 'line')
  assert.ok(d.speaking)
  skipLines(d)
  assert.deepEqual(menu(d), ['work', 'iron', 'trade', farewellId])
  assert.ok(!d.speaking)
  d.choose('work')
  assert.equal(see(d).kind, 'line')
  skipLines(d)
  const view = see(d)
  assert.ok(view.kind === 'menu' && view.options[0]!.asked)
  d.choose('no-such-topic')
  assert.equal(see(d).kind, 'menu')
  d.choose(farewellId)
  const last = see(d)
  assert.ok(last.kind === 'line' && !last.more)
  d.advance()
  assert.ok(d.closed)
  assert.equal(see(d).kind, 'closed')
})

test('meeting again and friendship change the greeting', () => {
  const standing = new Standing()
  const chieftain = conversationFor('ravnhavn:npc/chieftain')!
  const first = new Dialogue(chieftain, standing)
  assert.ok(standing.has(metFlag(chieftain.speaker)))
  assert.equal((first.view as { text: string }).text, chieftain.greeting[0])
  const again = new Dialogue(chieftain, standing)
  assert.equal((again.view as { text: string }).text, chieftain.again![0])
  standing.apply(chieftain.speaker, { kind: 'friendship', delta: friendAt })
  assert.equal(standing.attitude(chieftain.speaker), 'friend')
  const friend = new Dialogue(chieftain, standing)
  assert.equal((friend.view as { text: string }).text, chieftain.friend![0])
})

test('rudeness turns a resident into a rival', () => {
  const standing = new Standing()
  const guard = 'ravnhavn:npc/guard'
  for (let i = 0; i < 2; i++) {
    const d = new Dialogue(conversationFor(guard)!, standing)
    skipLines(d)
    d.choose('mind')
  }
  assert.equal(standing.friendshipWith(guard), -30)
  assert.equal(standing.attitude(guard), 'rival')
  const d = new Dialogue(conversationFor(guard)!, standing)
  assert.equal(
    (d.view as { text: string }).text,
    conversationFor(guard)!.rival![0],
  )
})

test('topics unlock from earlier answers and can be asked only once', () => {
  const standing = new Standing()
  const wise = conversationFor('ravnhavn:npc/wise-woman')!
  const d = new Dialogue(wise, standing)
  skipLines(d)
  assert.ok(!menu(d).includes('ravens'))
  d.choose('fjord')
  skipLines(d)
  assert.ok(menu(d).includes('ravens'))
  d.choose('ravens')
  assert.equal(standing.friendshipWith(wise.speaker), 10)
  skipLines(d)
  assert.ok(!menu(d).includes('ravens'))
  // Still gone in a later conversation.
  const later = new Dialogue(wise, standing)
  skipLines(later)
  assert.ok(!menu(later).includes('ravens'))
})

test('quest and trade hooks reach listeners', () => {
  const standing = new Standing()
  const heard: Effect[] = []
  standing.listen((_, e) => heard.push(e))
  const hunter = new Dialogue(conversationFor('ravnhavn:npc/hunter')!, standing)
  skipLines(hunter)
  assert.ok(!menu(hunter).includes('hunt'))
  hunter.choose('tracks')
  skipLines(hunter)
  hunter.choose('hunt')
  assert.equal(standing.quest(elkHunt), 'offered')
  skipLines(hunter)
  assert.ok(!menu(hunter).includes('hunt'), 'offered twice')
  const merchant = new Dialogue(conversationFor('ravnhavn:npc/merchant')!, standing)
  skipLines(merchant)
  merchant.choose('trade')
  assert.ok(heard.some((e) => e.kind === 'trade'))
  assert.ok(heard.some((e) => e.kind === 'quest' && e.id === elkHunt))
})

test('standing survives a JSON round trip and rejects bad data', () => {
  const s = new Standing()
  s.apply('a', { kind: 'friendship', delta: 250 })
  s.apply('b', { kind: 'friendship', delta: -12 })
  s.apply('a', { kind: 'flag', id: 'x' })
  s.apply('a', { kind: 'quest', id: 'q', state: 'active' })
  const copy = Standing.from(JSON.parse(JSON.stringify(s)))
  assert.equal(copy.friendshipWith('a'), 100)
  assert.equal(copy.friendshipWith('b'), -12)
  assert.ok(copy.has('x'))
  assert.equal(copy.quest('q'), 'active')
  const junk = Standing.from({
    friendship: { a: Number.NaN, b: 5 },
    flags: [3 as unknown as string],
    quests: { q: 'lost' as 'done' },
  })
  assert.equal(junk.friendshipWith('a'), 0)
  assert.equal(junk.friendshipWith('b'), 5)
  assert.equal(junk.quest('q'), 'none')
  assert.equal(Standing.from(undefined).toJSON().flags.length, 0)
})

test('the talk target is the closest resident in reach and in view', () => {
  const player = { x: 0, z: 0 }
  const ahead = { id: 'ahead', x: 0, z: -2 } // yaw 0 looks toward -Z
  const near = { id: 'near', x: 0.5, z: -1.2 }
  const behind = { id: 'behind', x: 0, z: 1.8 }
  const beside = { id: 'beside', x: 0.9, z: 0.1 }
  const far = { id: 'far', x: 0, z: -(reach + 0.1) }
  assert.equal(talkTarget(player, 0, [ahead, far])?.id, 'ahead')
  assert.equal(talkTarget(player, 0, [ahead, near])?.id, 'near')
  assert.equal(talkTarget(player, 0, [behind]), undefined)
  assert.equal(talkTarget(player, 0, [far]), undefined)
  // Within a metre the view direction does not matter.
  assert.equal(talkTarget(player, 0, [beside])?.id, 'beside')
  // Turning the camera around picks the one behind.
  assert.equal(talkTarget(player, Math.PI, [ahead, behind])?.id, 'behind')
})
