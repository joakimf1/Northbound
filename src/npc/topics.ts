// Which dialogue topics residents offer, how they answer and what the menu
// line says, across every system that adds topics. Pure: main.ts hands these
// to the talk panel, and the save fuzz test runs them against damaged saves.
// To add a system's topics, add it to each chain here, in priority order.
import type { GameState } from '../save/session.ts'
import { roadNews } from './road-news.ts'
import { gossipReply, offersGossip } from './rumours.ts'
import { quests } from './missing-boat.ts'
import { improvementPrompt, improvementReply, offersImprovement } from '../economy/improvements.ts'
import { needPrompt, needReply, offersTopic } from '../economy/requests.ts'
import { curingReply, offersCuring } from '../economy/curing.ts'
import { claimReply } from '../world/holding-state.ts'
import { barleyReply } from '../world/barley-state.ts'
import { marketReply } from './market-job.ts'
import { fishingReply } from '../seafaring/fishing.ts'
import { ottarOnIce } from '../seafaring/ice-fishing.ts'
import { asmundOnFair } from './fair.ts'
import { offersOutlaw, outlawReply } from '../combat/outlaw.ts'
import { knarrPrompt, knarrReply, offersKnarr } from '../economy/knarr.ts'
import { handPrompt, handReply, offersHand } from '../economy/farmhand.ts'
import { levyPrompt, levyReply, offersLevy } from '../economy/levy.ts'
import { longhousePrompt, longhouseReply, offersLonghouse } from '../economy/longhouse.ts'
import { oathReply, offersOath } from '../economy/rank.ts'
import { guideReply, offersGuide } from './first-day.ts'
import { offersWhoElse, whoElseReply } from './whereabouts.ts'
import { hailFor } from './rank-talk.ts'
import { offersThing, thingPrompt, thingReply } from './thing.ts'
import { offersRansom, ransomPrompt, ransomReply } from '../combat/ransom.ts'
import { offersVoyage, voyagePrompt, voyageReply } from '../economy/voyage.ts'

/** A system outside the game state, such as Ketil's archery contest. */
export interface TopicSource {
  reply(speaker: string, topic: string): string | undefined
  prompt(speaker: string, topic: string): string | undefined
}

export function topics(game: GameState, contest?: TopicSource) {
  return {
    /** Lines that replace the topic's written ones, or undefined. */
    respond: (speaker: string, topic: string) =>
      (topic==='road-news'?roadNews(game):undefined) ??
      gossipReply(game, speaker, topic) ??
      whoElseReply(game, speaker, topic) ??
      thingReply(game, speaker, topic) ??
      ransomReply(game, speaker, topic) ??
      voyageReply(game, speaker, topic) ??
      contest?.reply(speaker, topic) ??
      // Before the smallholding: while the guide runs, Hallvard wants your keep earned.
      guideReply(game, speaker, topic) ??
      quests.reply(game, speaker, topic) ??
      outlawReply(game, speaker, topic) ??
      // Before any sale: Hallvard sells nothing while the hall is owed.
      levyReply(game, speaker, topic) ??
      improvementReply(game, speaker, topic) ??
      knarrReply(game, speaker, topic) ??
      handReply(game, speaker, topic) ??
      longhouseReply(game, speaker, topic) ??
      oathReply(game, speaker, topic) ??
      needReply(game, speaker, topic) ??
      curingReply(game, speaker, topic) ??
      claimReply(game, speaker, topic) ??
      barleyReply(game, speaker, topic) ??
      marketReply(game, speaker, topic) ??
      fishingReply(game, speaker, topic) ??
      (topic === 'ice' ? ottarOnIce(game.clock.state.seconds) : undefined) ??
      (topic === 'fair' ? asmundOnFair(game.clock.state.seconds) : undefined),
    /** The menu line, when it depends on the game. */
    prompt: (speaker: string, topic: string) =>
      contest?.prompt(speaker, topic) ??
      needPrompt(game, speaker, topic) ??
      improvementPrompt(game, speaker, topic) ??
      knarrPrompt(game, speaker, topic) ??
      levyPrompt(game, speaker, topic) ??
      thingPrompt(game, speaker, topic) ??
      ransomPrompt(game, speaker, topic) ??
      voyagePrompt(game, speaker, topic) ??
      longhousePrompt(game, speaker, topic) ??
      handPrompt(game, speaker, topic),
    /** False hides the topic. */
    offers: (speaker: string, topic: string) =>
      offersTopic(game, speaker, topic) &&
      offersCuring(game, speaker, topic) &&
      (topic !== 'ice' || game.clock.date.season === 'winter') &&
      quests.offers(game, speaker, topic) &&
      offersGossip(game, speaker, topic) &&
      offersImprovement(game, speaker, topic) &&
      offersKnarr(game, speaker, topic) &&
      offersHand(game, speaker, topic) &&
      offersLevy(game, speaker, topic) &&
      offersLonghouse(game, speaker, topic) &&
      offersOath(game, speaker, topic) &&
      offersOutlaw(game, speaker, topic) &&
      offersGuide(game, speaker, topic) &&
      offersWhoElse(game, speaker, topic) &&
      offersThing(game, speaker, topic) &&
      offersRansom(game, speaker, topic) &&
      offersVoyage(game, speaker, topic),
    /** A line in place of the greeting: what the resident makes of your rank. */
    hail: (speaker: string) => hailFor(game, speaker),
  }
}
