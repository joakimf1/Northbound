import { hollowNotes } from '../hollows/lore.ts'
// What the journal shows: the date, the player's purse, every job they have
// taken on, a nudge toward what to do next, and how Ravnhavn's people regard
// them. Pure: reads the game state and returns plain text for ui/journal.ts.
import { objective, steps } from './first-day.ts'
import { known, strangersLeft } from './whereabouts.ts'
import { bestId } from '../combat/contest.ts'
import { requestNotes } from '../economy/requests.ts'
import type { GameState } from '../save/session.ts'
import { freightId, freightJobId } from '../seafaring/fjord-crossing.ts'
import { dateOf, formatDate } from '../simulation/calendar.ts'
import { weatherNote } from '../simulation/weather.ts'
import { curingNotes, onRacks } from '../economy/curing.ts'
import { outlawNotes } from '../combat/outlaw.ts'
import { ransomNotes } from '../combat/ransom.ts'
import { voyageNotes } from '../economy/voyage.ts'
import { missingBoat, quests } from './missing-boat.ts'
import { asmundTally, bogIron, gunnarTrade } from './village-quests.ts'
import { stageOf } from './quests.ts'
import { improvementNotes, improvements, available } from '../economy/improvements.ts'
import { complete, flock, nursing, plans, project, shiftsLeft } from '../economy/farm.ts'
import { ledgerNotes } from '../economy/estate.ts'
import { contractDays, hand, handNote, wage } from '../economy/farmhand.ts'
import { knarrAt, knarrNotes, maxShares, sharePrice, shares } from '../economy/knarr.ts'
import { inWell } from '../seafaring/fishing.ts'
import { SECONDS_PER_DAY } from '../simulation/calendar.ts'
import { chestInventory } from '../world/holding-state.ts'
import { levyNote } from '../economy/levy.ts'
import { canFeast, longhouseNotes } from '../economy/longhouse.ts'
import { rank, rankNames } from '../economy/rank.ts'
import { skillViews, type SkillView } from '../simulation/skills.ts'
import { barleyStatus } from '../world/barley-state.ts'
import { hasHolding, roofCost, roofFixed } from '../world/holding-state.ts'
import { elkHunt } from './conversations.ts'
import { feastNote } from './feast.ts'
import { deliveryId } from './market-job.ts'
import { thingIdea } from './thing.ts'
import { fairIdea } from './fair.ts'
import { iceOn } from '../seafaring/ice.ts'
import { landIdeas, shipIdea } from '../westreach/ideas.ts'

export interface Acquaintance {
  name: string
  role: string
  /** Where they are usually found (src/npc/first-day.ts). */
  where: string
  friendship: number
  attitude: 'friend' | 'neutral' | 'rival'
  /** Spoken to; otherwise only heard of (src/npc/whereabouts.ts). */
  met: boolean
}

export interface JournalView {
  date: string
  /** The same date in parts, for a heading: "Day 3 of Summer", "Year 1", "14:05". */
  day: string
  year: string
  time: string
  /** The sky now and tomorrow's outlook (src/simulation/weather.ts). */
  weather: string
  /** Improvements the player owns (src/economy/improvements.ts). */
  kit: string[]
  /** The hired hand, the knarr, the fish well, the chest and the recent ledger (src/economy/estate.ts). */
  estate: string[]
  /** Where the player stands: traveller, cottar, freeholder or hersir (src/economy/rank.ts). */
  rank: string
  silver: number
  jobs: string[]
  /** Suggestions when there is little on hand. */
  ideas: string[]
  /** The first day's step under way (src/npc/first-day.ts), while the guide runs. */
  now?: { heading: string; text: string }
  people: Acquaintance[]
  skills: SkillView[]
}

export function journal(game: GameState): JournalView {
  const { standing } = game
  const feast = feastNote(game)
  const levy = levyNote(game)
  const jobs = [
    ...(levy ? [levy] : []),
    ...quests.notes(game),
    ...(feast ? [feast] : []),
    ...requestNotes(game),
    ...curingNotes(game),
    ...outlawNotes(game),
    ...ransomNotes(game),
  ]
  if (standing.quest(deliveryId) === 'active')
    jobs.push('Sigrid · Take her barley basket to Asmund at the market (4 silver).')
  if (standing.quest(freightId) === 'active') {
    const job = game.deltas.get(freightJobId)
    const toRavnhavn = Array.isArray(job) && job[1] === 1
    jobs.push(
      toRavnhavn
        ? 'Ferryman · Deliver the Ironwood iron at Ravnhavn’s ferry pier (K, 6 silver).'
        : 'Ferryman · Deliver the sealed freight at the East Landing pier (K, 6 silver).',
    )
  }
  if (hasHolding(game)) {
    if (!roofFixed(game))
      jobs.push(`Smallholding · The shed roof needs ${roofCost} pine boards (workbench).`)
    jobs.push('Barley plot · ' + barleyStatus(game) + '.')
  }

  const ideas: string[] = hollowNotes(game)
  if (!hasHolding(game)) ideas.push('Ask Hallvard whether there is a place to make your home.')
  if (strangersLeft(game))
    ideas.push('Ask anyone “Who else should I know here?” to hear of people you have not met. They appear on your map (M).')
  if (standing.quest(deliveryId) === 'none')
    ideas.push('Sigrid may have something to carry to the market.')
  if (stageOf(game, missingBoat) === 'none' && game.clock.state.seconds >= 86400)
    ideas.push('Eirik at the boatyard looks troubled.')
  // The village quests (src/npc/village-quests.ts), from the second day but Asmund's.
  if (stageOf(game, asmundTally) === 'none')
    ideas.push('Asmund keeps looking across the fjord, as if something were owed him.')
  if (stageOf(game, bogIron) === 'none' && game.clock.state.seconds >= 86400)
    ideas.push('Torstein’s forge looks short of iron.')
  if (stageOf(game, gunnarTrade) === 'none' && game.clock.state.seconds >= 86400)
    ideas.push('Gunnar carries for everyone and has no trade of his own. Ask him what he would choose.')
  const thing = thingIdea(game)
  if (thing) ideas.push(thing)
  const fair = fairIdea(game)
  if (fair) ideas.push(fair)
  ideas.push('Ask people whether they need anything; needs change from day to day.')
  ideas.push('The ferry pier has freight to carry across the fjord each day (K).')
  ideas.push('East of the hall, follow the cliff path to the ship stones. Look inland for burned farms and ochre runes.')
  ideas.push('Beyond the smallholding, follow the smoke rack, tanning frame and red snare flag (N). Walk quietly (C), hunt with the bow (2) and dress game before midnight (N). Beware of wolves and a bear west of the trail.')
  ideas.push('Borrow Ottar’s line and skiff and sell the cod to Asmund.')
  const ice = iceOn(game.clock.state.seconds)
  if (ice === 'firm') ideas.push('The bight past the creek is frozen. Walk out inside the spruce twigs, cut a hole (N) and fish for cod (F), even in a gale.')
  else if (ice === 'breaking') ideas.push('The ice past the creek is breaking up. Stay off it.')
  if (game.bag.inventory.count('northbound:fresh-cod') && !onRacks(game))
    ideas.push('Fresh cod keeps only a few days. Ottar lets you dry it on his racks; salt halves the time.')
  ideas.push('East Landing’s harbour pays more for fish and grain and sells salt and iron cheaper (K at the end of its pier).')
  ideas.push(shipIdea(game))
  if (standing.quest(elkHunt) === 'offered')
    ideas.push('Ketil will send you after his elk once you can shoot: try his archery mark beyond the hall, or a deer west of the inland trail.')
  // Improvements the player could afford now.
  const purse = game.bag.inventory.count('northbound:silver-penny')
  const offered = improvementNotes(game).offered
  improvements
    .filter((i) => available(game, i))
    .forEach((i, n) => {
      if (purse >= i.silver) ideas.push(offered[n]!)
    })
  const today = Math.floor(game.clock.state.seconds / SECONDS_PER_DAY)
  if (purse >= sharePrice && shares(game).length < maxShares && knarrAt(today).at !== 'building')
    ideas.push(`Hallvard · A share in the hall’s knarr, the Raven (${sharePrice} silver): she pays out each time she comes home, if the storms spare her.`)
  const working = hand(game)
  if (hasHolding(game) && purse >= wage * contractDays && !(working && working.through >= today))
    ideas.push(`Gunnar · His nephew Arne would work for you (${wage * contractDays} silver for ${contractDays} days) and leave what he makes in your chest.`)
  if (canFeast(game))
    ideas.push('Hallvard · Ask him to proclaim a feast in your hall this season: silver for mead, and fish, barley and meat from your chest.')
  const best = game.deltas.get(bestId)
  ideas.push(
    typeof best === 'number'
      ? `Your best score at Ketil’s archery mark is ${best}.`
      : 'Ketil will shoot six arrows against you at the range beyond the hall.',
  )

  const people = known(game)
    .map((r) => ({
      name: r.name,
      role: r.role,
      where: r.where,
      friendship: standing.friendshipWith(r.id),
      attitude: standing.attitude(r.id),
      met: r.met,
    }))
    .sort((a, b) => +b.met - +a.met || b.friendship - a.friendship || a.name.localeCompare(b.name))

  const date = formatDate(dateOf(game.clock.state.seconds))
  const [day = date, year = '', time = ''] = date.split(', ')
  const step = objective(game)
  return {
    ...(step ? { now: { heading: `First day · step ${step.number} of ${steps.length} · ${step.step.title}`, text: step.text } } : {}),
    date,
    day,
    year,
    time,
    weather: weatherNote(game.clock.state.seconds),
    kit: improvementNotes(game).owned,
    estate: estateNotes(game),
    rank: rankNames[rank(game)],
    silver: game.bag.inventory.count('northbound:silver-penny'),
    jobs,
    // Nothing of home can be done from over the sea.
    ideas: landIdeas(game) ?? ideas,
    people,
    skills: skillViews(game),
  }
}

/** The estate's state for the journal, then the recent ledger. */
function estateNotes(game: GameState) {
  const notes: string[] = []
  if (hasHolding(game)) {
    const work = project(game), days = shiftsLeft(game), sheep = flock(game)
    if (work) notes.push(plans[work.id].name + ' · Building shifts left · ' + work.left)
    if (days) notes.push('Inga · Paid days left · ' + days)
    if (sheep.days > nursing) notes.push('Ewe in lamb · Days until birth · ' + (sheep.days - nursing))
    else if (sheep.days) notes.push('Nursing lamb · Days to weaning · ' + sheep.days)
    if (complete(game, 'hamlet')) notes.push('Birch Haven · Two households above the pasture pay five silver daily.')
  }
  const arne = handNote(game)
  if (arne) notes.push(arne)
  notes.push(...longhouseNotes(game))
  notes.push(...knarrNotes(game))
  notes.push(...voyageNotes(game))
  const live = inWell(game)
  if (live) notes.push(`Your færing · ${live} cod alive in the well.`)
  if (hasHolding(game) && notes.length + ledgerNotes(game).length) {
    try {
      const chest = chestInventory(game)
      notes.push(`Smallholding chest · ${chest.capacity - chest.freeSlots()} of ${chest.capacity} stacks used.`)
    } catch {
      // An unreadable chest says so in the holding panel.
    }
  }
  return [...notes, ...ledgerNotes(game)]
}
