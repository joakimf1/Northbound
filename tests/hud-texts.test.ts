import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { manners } from '../src/combat/manners.ts'
import { objective, arrive } from '../src/npc/first-day.ts'
import { newGame } from '../src/save/session.ts'
import { actions } from '../src/ui/keymap.ts'
import { codeOf, parts, plain } from '../src/ui/keys.ts'
import { Arrivals, nameRests } from '../src/ui/place-name.ts'
import { stops } from '../src/world/hrafnfjord.ts'
import { jobs } from '../src/world/road-jobs.ts'

// What lies over the world in play stays small: the owner asked for far less
// text on the screen ("Trenger en virkelig så mye tekst?").

/** The most letters of a message, and of what a key does here. */
const message = 60, prompt = 40

const sources = (folder: string): string[] =>
  readdirSync(folder, { withFileTypes: true }).flatMap((f) =>
    f.isDirectory() ? sources(join(folder, f.name)) : f.name.endsWith('.ts') ? [join(folder, f.name)] : [])
const files = sources('src').map((path) => ({ path, text: readFileSync(path, 'utf8') }))
/** Letters of a literal, with `${…}` counted as a number or a short name. */
const letters = (literal: string) => plain(literal.replace(/\$\{[^}]*\}/g, 'xxxx').replace(/\\(.)/g, '$1'))

test('a key stands in brackets before its words', () => {
  assert.deepEqual(parts('[F] Board  [Shift+P] Rob'), [
    { keys: ['F'], text: 'Board' },
    { keys: ['Shift+P'], text: 'Rob' },
  ])
  assert.deepEqual(parts('[W] [S] Row  [J] Raise sail')[0], { keys: ['W', 'S'], text: 'Row' })
  assert.deepEqual(parts('Cutting a hole'), [{ keys: [], text: 'Cutting a hole' }])
  assert.equal(plain('Red deer down  [N] Dress'), 'Red deer down  N Dress')
  assert.deepEqual(parts(''), [])
  assert.equal(codeOf('F'), 'KeyF')
  assert.equal(codeOf('5'), 'Digit5')
  assert.equal(codeOf('Space'), 'Space')
  assert.equal(codeOf('Shift+P'), undefined)
})

test('every key named over the world is one the game has', () => {
  // O is the developers' own (flying), and has no place among the settings.
  const others = new Set(['Click', 'Right click', 'Esc', 'Shift', 'O'])
  const known = (key: string) => key.split('+').every((k) => others.has(k) || codeOf(k) !== undefined)
  let seen = 0
  for (const { path, text } of files)
    for (const [, literal] of text.matchAll(/['"`]((?:[^'"`\n\\]|\\.)*\[(?:Shift\+)?(?:[A-Z]|\d|Space|Click|Right click|Esc)\][^'"`\n]*)['"`]/g))
      for (const key of parts(literal!).flatMap((p) => p.keys)) {
        if (!/^(Shift\+)?([A-Z]|\d|[A-Z][a-z]+( [a-z]+)?)$/.test(key)) continue
        seen++
        assert.ok(known(key), `${path}: [${key}] in ${literal}`)
      }
  assert.ok(seen > 40, `${seen} keys found`)
  assert.ok(actions.length > 30)
})

test('what is said over the world fits one short line', () => {
  let said = 0
  for (const { path, text } of files)
    for (const [, , , literal] of text.matchAll(/\b(say|report|end)\(\s*(?:[\w.!()]+ (?:\?|&&) )?(['"`])((?:(?!\2)[^\n\\]|\\.)*)\2/g)) {
      said++
      const n = letters(literal!).length
      assert.ok(n <= message, `${path}: ${n} letters in ${literal}`)
    }
  assert.ok(said > 40, `${said} messages found`)
})

test('goals, work, stories and advice are short', () => {
  for (const job of jobs) {
    assert.ok(job.label.length <= 34, job.label)
    assert.ok((job.reply ?? '').length <= message, job.reply)
  }
  for (const [, name, , , , story] of stops) assert.ok(story.length <= message, name)
  for (const m of Object.values(manners)) assert.ok(plain(m.advice).length <= 46, m.advice)
  const game = newGame()
  arrive(game)
  assert.ok(objective(game)!.short.length <= prompt)
  for (const [, short] of readFileSync('src/npc/first-day.ts', 'utf8').matchAll(/\bat\('([^']+)'/g))
    assert.ok(short!.length <= 30, short)
})

test('a place tells its name on arrival, and not again for going back and forth', () => {
  const names = new Arrivals()
  assert.equal(names.enter('Ravnhavn', 10), 'Ravnhavn')
  assert.equal(names.enter('Ravnhavn', 11), undefined)
  assert.equal(names.enter('Hrafnfjord', 40), 'Hrafnfjord')
  assert.equal(names.enter('Ravnhavn', 50), undefined)
  assert.equal(names.enter('Hrafnfjord', 60), undefined)
  assert.equal(names.enter('Ravnhavn', 10 + nameRests), 'Ravnhavn')
  names.forget()
  assert.equal(names.enter('Ravnhavn', 10 + nameRests + 1), 'Ravnhavn')
})
