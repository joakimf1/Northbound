import { seedGift } from '../world/barley-state.ts'
import { ownHolding } from '../world/holding-state.ts'
// What Ravnhavn's residents say. Placeholder writing for the first village
// test: grounded, short, and careful not to promise systems that do not exist
// yet (trade, jobs, boats). Choices nudge friendship a little; rudeness
// costs more than kindness earns. Names and places are working names from
// docs/WORLD_LORE.md and the roster; none of it is approved lore.
import { deliveryId } from './market-job.ts'
import type { Conversation, Topic } from './dialogue.ts'

/** The hunter's elk: offered here, run by src/npc/elk-hunt.ts. */
export const elkHunt = 'ravnhavn:quest/elk-hunt'

/** Everyone can pass on what they have heard (src/npc/rumours.ts). */
const gossip: Topic = {
  id: 'gossip',
  prompt: 'What is the talk in the village?',
  lines: ['Nothing worth repeating.'],
}

/** Everyone can name the neighbours you have not met (src/npc/whereabouts.ts). */
const whoElse: Topic = {
  id: 'who-else',
  prompt: 'Who else should I know here?',
  lines: ['You know everyone here already.'],
}

const roads:Topic={
  id:'road-news',prompt:'Any word from the roads?',lines:['Ask again when the next cart comes in.'],
}

const written: readonly Conversation[] = [
  {
    speaker: 'ravnhavn:npc/chieftain',
    greeting: [
      'A new face off the boat. I am Hallvard; Ravnhavn answers to me, when it answers at all.',
    ],
    again: ['Still with us? Good. What is it?'],
    friend: ['Ah, our traveller. Sit with us a while, if you have the time.'],
    rival: ['You again. Say what you came to say.'],
    topics: [
      {
        // The first day (src/npc/first-day.ts): while the letter is in the bag.
        id: 'ragnar-letter',
        prompt: 'I bring a letter from your kinsman Ragnar.',
        lines: ['A letter?'],
      },
      {
        id: 'need',
        prompt: 'Is there anything you need?',
        lines: ['Not today.'],
      },
      {
        id: 'deliver-need',
        prompt: 'I have what you asked for.',
        lines: ['Let’s see.'],
      },
      {
        id: 'gift',
        prompt: 'I would give a gift to the hall.',
        lines: ['A gift?'],
      },
      {
        id: 'field',
        prompt: 'Would you sell me the field below my house?',
        lines: ['The lower field?'],
      },
      {
        id: 'knarr',
        prompt: 'Tell me about the hall’s ship.',
        lines: [
          'The Raven. A knarr, broad in the beam, twelve shares. The hall holds most of them.',
          'Five days down the coast with fish and wool, home with salt, iron and news. Storms take a share of every voyage, and now and then all of it.',
          'If you have silver lying idle, a share of her is a better place for it than a hole under your floor. Up to three, for a friend of the hall.',
        ],
      },
      {
        id: 'knarr-share',
        prompt: 'I would buy a share in the hall’s knarr.',
        lines: ['A share?'],
      },
      {
        id: 'knarr-pay',
        prompt: 'What did the Raven bring home for me?',
        lines: ['Let me look.'],
      },
      {
        id: 'knarr-sell',
        prompt: 'Would you buy back a share of the Raven?',
        lines: ['Sell?'],
      },
      {
        id: 'levy',
        prompt: 'I have come to pay what I owe the hall.',
        lines: ['Good.'],
      },
      {
        id: 'freehold',
        prompt: 'Would you sell me the freehold of my land?',
        lines: ['The freehold?'],
      },
      {
        id: 'hold-feast',
        prompt: 'Proclaim a feast in my hall.',
        lines: ['A feast?'],
      },
      {
        id: 'standing',
        prompt: 'What does a household owe the hall here?',
        lines: [
          'A cottar on the hall’s land pays rent each season, ten silver, by the fifteenth day. That is all.',
          'A freeholder owns the land and pays the levy instead: for the land, for every boat, for every share in the Raven. If raiders come, the hall calls on what they have.',
          'And a freeholder with a hall of their own, who keeps Yule in it and stands with me, I can make hersir. There has been none since my father’s time.',
        ],
      },
      {
        id: 'hersir',
        prompt: 'I would swear to you, and hold my land as hersir.',
        lines: ['Would you?'],
      },
      // The Thing (src/npc/thing.ts): only while it is gathered; prompts and
      // answers come from the case of the season.
      { id: 'thing', prompt: 'Hear the case before the Thing.', lines: ['Listen, then.'] },
      { id: 'thing-a', prompt: 'Speak for the one who brings it.', lines: ['The Thing hears you.'] },
      { id: 'thing-b', prompt: 'Speak for the one it is brought against.', lines: ['The Thing hears you.'] },
      { id: 'thing-settle', prompt: 'Pay the compensation yourself.', lines: ['So be it.'] },
      // Capture and ransom (src/combat/ransom.ts): while the debt stands.
      { id: 'ransom', prompt: 'Repay my ransom.', lines: ['Well?'] },
      {
        id: 'take-smallholding',
        prompt: 'Is there a place I could make my home?',
        when: { notFlag: ownHolding },
        lines: [
          'There’s a vacant smallholding up past the fields. You can make it yours.',
        ],
      },
      {
        id: 'ravnhavn',
        prompt: 'Tell me about Ravnhavn.',
        lines: [
          'Deep water, a sheltered harbour and the only good landing for a day in either direction. That is why we are here.',
          'Fish, timber and iron pass through. Some of it even stays.',
        ],
      },
      {
        id: 'law',
        prompt: 'What are the rules here?',
        lines: [
          'Keep your blade sheathed in the village, pay what you owe and settle quarrels at the ting, not in the mud.',
          'Ulf keeps the peace. He has less patience than I do.',
        ],
      },
      {
        id: 'ragnhild',
        prompt: 'Who are you speaking with?',
        lines: [
          'Ragnhild. She remembers what everyone else has forgotten, which makes her the most useful and least comfortable person in the fjord.',
        ],
      },
    ],
    farewell: 'Go well. Mind the tide on the pier steps.',
  },
  {
    speaker: 'ravnhavn:npc/wise-woman',
    greeting: [
      'You walk like someone who has been at sea too long. Sit, if you like. The stones do not charge.',
    ],
    topics: [
      {
        id: 'fjord',
        prompt: 'What is this fjord called?',
        lines: [
          'Hrafnfjord. The ravens were here before us and they will be here after.',
          'Count them in the morning. My grandmother said three over the hall means visitors. Today there were four.',
        ],
      },
      {
        id: 'ravens',
        prompt: 'Tell me more about the ravens.',
        when: { flag: 'asked:ravnhavn:npc/wise-woman:fjord' },
        effects: [{ kind: 'friendship', delta: 10 }],
        once: true,
        lines: [
          "You listened. Few do. The ravens are Odin's eyes, the old songs say, and they never forget a face.",
          'Treat them kindly and you will find that the fjord treats you kindly too. Mostly.',
        ],
      },
      {
        id: 'ruins',
        prompt: 'Is there anything old around here?',
        lines: [
          'Up past the high pastures there are stones set by hands older than ours. Folk call the place the Old Ruins and leave it alone.',
          'I would not tell you to go. I would not tell you not to, either.',
        ],
      },
    ],
    farewell: 'Keep your eyes open on the high paths.',
  },
  {
    speaker: 'ravnhavn:npc/guard',
    greeting: ['Stranger. State your business, or keep walking.'],
    again: ['You again. Staying out of trouble?'],
    rival: ['Keep your hands where I can see them.'],
    topics: [
      {
        // The first day (src/npc/first-day.ts): only while the guide runs.
        id: 'hallvard-letter',
        prompt: 'I carry a letter for Hallvard. Where do I find him?',
        lines: ['Hallvard?'],
      },
      {
        id: 'business',
        prompt: 'Just passing through.',
        lines: [
          'Everyone is just passing through, until they owe somebody money.',
          'Stay on the paths and out of the hall unless you are asked in.',
        ],
      },
      {
        id: 'mind',
        prompt: 'Mind your own business.',
        effects: [{ kind: 'friendship', delta: -15 }],
        lines: [
          'This village is my business. I will be watching you, stranger.',
        ],
      },
      {
        id: 'boat-night',
        prompt: 'Did anyone come by the boatyard last night?',
        lines: ['Nobody I did not know.'],
      },
      {
        id: 'danger',
        prompt: 'Is it dangerous here?',
        lines: [
          'In the village? Only the smith, when his iron goes wrong.',
          'Beyond the meadow, wolves in a hard winter and worse men in a good summer. I walk this path so you do not meet either.',
          'Some nights an outlaw waits on the lane up to the old smallholding. Walk it after dark with a light purse, or a drawn blade.',
        ],
      },
      {
        id: 'outlaw',
        prompt: 'About the outlaw on the holding lane…',
        lines: ['What about him?'],
      },
    ],
    farewell: 'Hm. Behave.',
  },
  {
    speaker: 'ravnhavn:npc/smith',
    greeting: ['Careful, sparks. What do you want? I have a fire to keep.'],
    topics: [
      {
        id: 'need',
        prompt: 'Is there anything you need?',
        lines: ['Not today.'],
      },
      {
        id: 'deliver-need',
        prompt: 'I have what you asked for.',
        lines: ['Let’s see.'],
      },
      {
        id: 'burner',
        prompt: 'Who burns your charcoal up in Ironwood?',
        lines: ['Burners. Why?'],
      },
      {
        // "Bog iron" (src/npc/village-quests.ts): shown only while a step is open.
        id: 'cold-forge',
        prompt: 'Your forge looks hungry. Are you short of iron?',
        lines: ['Short?'],
      },
      {
        id: 'ore-bring',
        prompt: 'Here is bog ore from Ironwood.',
        lines: ['Let me see it.'],
      },
      {
        id: 'hooks',
        prompt: 'Could you forge me iron hooks?',
        lines: ['I could.'],
      },
      {
        id: 'horns',
        prompt: 'Would you make me drinking horns mounted in silver?',
        lines: ['Horns?'],
      },
      {
        id: 'plough',
        prompt: 'Could you make me a plough share?',
        lines: ['I could.'],
      },
      {
        id: 'work',
        prompt: 'What are you making?',
        lines: [
          'Nails for Eirik, mostly. A ship eats more iron than you would think.',
          'Bearded axes, long Dane axes, hunting spears and throwing spears. Show me your silver.',
          'For a silver raven on black iron, follow the coast path from the hall. They say a draug walks there after nine at night.',
        ],
      },
      {
        id: 'iron',
        prompt: 'Where does your iron come from?',
        lines: [
          'Bog ore from Ironwood, carried down the valley. Good iron, if you burn the bad out of it.',
        ],
      },
      {
        id: 'trade',
        prompt: 'Do you buy or sell anything?',
        effects: [{ kind: 'trade' }],
        lines: ['I buy pine for the charcoal clamp. I sell axes, spears and iron bars.'],
      },
    ],
    farewell: 'Mind the anvil on your way out.',
  },
  {
    speaker: 'ravnhavn:npc/shipwright',
    greeting: [
      'Hello there. Do not lean on that strake, it is not pegged yet.',
    ],
    topics: [
      {
        id: 'need',
        prompt: 'Is there anything you need?',
        lines: ['Not today.'],
      },
      {
        id: 'deliver-need',
        prompt: 'I have what you asked for.',
        lines: ['Let’s see.'],
      },
      {
        // "Gunnar's trade" (src/npc/village-quests.ts).
        id: 'gunnar-apprentice',
        prompt: 'Would you take Gunnar on as your apprentice?',
        lines: ['Gunnar?'],
      },
      {
        id: 'gunnar-keep',
        prompt: 'I will pay Gunnar’s keep (20 silver).',
        lines: ['Will you?'],
      },
      {
        id: 'gunnar-boards',
        prompt: 'Here are six planed boards for Gunnar’s keep.',
        lines: ['Let me see them.'],
      },
      {
        id: 'lost-boat',
        prompt: 'You look troubled.',
        lines: ['I am.'],
      },
      {
        id: 'boat-back',
        prompt: 'Ottar’s boat is coming back on the ferry.',
        lines: ['Is she?'],
      },
      {
        id: 'own-boat',
        prompt: 'Would you build me a boat of my own?',
        lines: ['Perhaps.'],
      },
      {
        // A ship of your own (src/economy/voyage.ts): for a freeholder.
        id: 'own-knarr',
        prompt: 'Would you build me a trading ship?',
        lines: ['Perhaps.'],
      },
      {
        id: 'faering',
        prompt: 'Would you build me a bigger boat?',
        lines: ['Bigger?'],
      },
      {
        id: 'storehouse',
        prompt: 'Would you build me a storehouse at my holding?',
        lines: ['A storehouse?'],
      },
      {
        id: 'longhouse',
        prompt: 'Would you build me a longhouse?',
        lines: ['A longhouse?'],
      },
      {
        id: 'high-seat',
        prompt: 'Would you carve me a high seat for my hall?',
        lines: ['A high seat?'],
      },
      {
        id: 'boat',
        prompt: 'What are you building?',
        lines: [
          'A rowing boat for Ottar. His old one has more tar than wood left in her.',
          'Oak for the keel, pine for the planks, and patience for everything between.',
        ],
      },
      {
        id: 'passage',
        prompt: 'Can I get passage out of here?',
        lines: [
          'Not on anything of mine yet. Traders call in when the weather allows; ask on the pier.',
        ],
      },
      {
        id: 'trade',
        prompt: 'Do you need any materials?',
        effects: [{ kind: 'trade' }],
        lines: ['Boards, timber and iron for nails. Always.'],
      },
    ],
    farewell: 'Fair winds.',
  },
  {
    speaker: 'ravnhavn:npc/fisherman',
    greeting: [
      'Shh. No, go on, they are not biting anyway. Ottar. You came in on the morning boat?',
    ],
    topics: [
      {
        id: 'need',
        prompt: 'Is there anything you need?',
        lines: ['Not today.'],
      },
      {
        id: 'deliver-need',
        prompt: 'I have what you asked for.',
        lines: ['Let’s see.'],
      },
      {
        id: 'boat-dawn',
        prompt: 'Did you see a boat go out this morning?',
        lines: ['Only my own.'],
      },
      {
        id: 'hang-cod',
        prompt: 'Could I hang cod on your racks?',
        lines: ['Hang it high where the wind gets at it.'],
      },
      {
        id: 'collect-fish',
        prompt: 'Is my fish dry?',
        lines: ['Let me look.'],
      },
      {
        id: 'borrow-line',
        prompt: 'Can I take the skiff out?',
        lines: ['Keep an eye on the cork buoy.'],
      },
      {
        id: 'ice',
        prompt: 'Does the ice bear?',
        lines: ['Ask me again in winter.'],
      },
      {
        id: 'fish',
        prompt: 'How is the fishing?',
        lines: [
          'Cod in the deep water past the point, herring when it runs, nothing at all when Hallvard is shouting on the shore.',
        ],
      },
      {
        id: 'weather',
        prompt: 'Will the weather hold?',
        lines: [
          'See the cloud sitting on the western peaks? While it sits, it holds. When it starts to move, so do I.',
        ],
      },
      {
        id: 'trade',
        prompt: 'Do you buy or sell anything?',
        effects: [{ kind: 'trade' }],
        lines: ['Salt, if you have it. Fish needs salt and I never have enough.'],
      },
    ],
    farewell: 'Watch your step. The boards are slick.',
  },
  {
    speaker: 'ravnhavn:npc/merchant',
    greeting: [
      'Asmund, at your service. There’s hot barley stew if you’re hungry.',
    ],
    topics: [
      {
        id: 'need',
        prompt: 'Is there anything you need?',
        lines: ['Not today.'],
      },
      {
        id: 'deliver-need',
        prompt: 'I have what you asked for.',
        lines: ['Let’s see.'],
      },
      {
        id: 'barrel',
        prompt: 'Do you have a salt barrel for my catch?',
        lines: ['I do.'],
      },
      {
        // "Asmund's tally" (src/npc/village-quests.ts).
        id: 'tally',
        prompt: 'You keep looking across the fjord. Is something owed you?',
        lines: ['Owed?'],
      },
      {
        id: 'tally-back',
        prompt: 'The reeve paid. Here is your silver.',
        lines: ['Is it all there?'],
      },
      {
        id: 'goods',
        prompt: 'What do you deal in?',
        lines: [
          'Salt, dried fish, seed barley and a pot of stew. The rest is on a knarr somewhere between Saltvik and here, I hope.',
          'I buy fish landed today and good barley, until my stores are full. Fair prices, mostly.',
        ],
      },
      {
        // src/npc/fair.ts knows the day.
        id: 'fair',
        prompt: 'When is the next market day?',
        lines: ['Three times a season, if the wind allows.'],
      },
      {
        id: 'deliver-barley',
        prompt: 'Here is Sigrid’s barley.',
        when: { quest: { id: deliveryId, state: 'active' } },
        lines: ['Let’s see the basket.'],
      },
      {
        id: 'trade',
        prompt: 'Let’s trade.',
        effects: [{ kind: 'trade' }],
        lines: ['Fish, barley, salt and stew. Let’s see what you have.'],
      },
      // A ship of your own (src/economy/voyage.ts): while your knarr is home.
      { id: 'voyage-south', prompt: 'Send my knarr south.', lines: ['South, then.'] },
      { id: 'voyage-north', prompt: 'Send my knarr north.', lines: ['North, then.'] },
      {
        id: 'news',
        prompt: 'Any news from the coast?',
        lines: [
          'Vikstrand had a fat herring year. Highhall is arguing about who sits where, as Highhall always is.',
        ],
      },
    ],
    farewell: 'Remember Asmund when the knarr comes in!',
  },
  {
    speaker: 'ravnhavn:npc/farmer-woman',
    greeting: [
      'Good day. You will be wanting the hall, I suppose? Everyone does.',
    ],
    topics: [
      {
        id: 'barley-job',
        prompt: 'Can I carry anything to the market?',
        when: { quest: { id: deliveryId, state: 'none' } },
        lines: ['I have barley for Asmund at the market.'],
      },
      {
        id: 'seed-barley',
        prompt: 'Do you have barley I could sow at my holding?',
        when: { flag: ownHolding, notFlag: seedGift },
        lines: ['Take a little seed barley for your plot.'],
      },
      {
        id: 'flock',
        prompt: 'Would you sell me a few of your sheep?',
        when: { flag: ownHolding },
        lines: ['Sheep?'],
      },
      {
        id: 'hangings',
        prompt: 'Would you weave hangings for my hall from my wool?',
        lines: ['Hangings?'],
      },
      {
        id: 'farm',
        prompt: 'Do you farm nearby?',
        lines: [
          'Up on the slope behind the village. Barley, a few sheep and a goat with opinions.',
          'The soil is thin and the summer is short, so we make the most of both.',
        ],
      },
      {
        id: 'asmund',
        prompt: 'Is the merchant honest?',
        lines: [
          'Asmund? He is honest about being a merchant. Count your coins twice.',
        ],
      },
    ],
    farewell: 'Good day to you.',
  },
  {
    speaker: 'ravnhavn:npc/hunter',
    greeting: [
      'Quiet steps, friend. Something came down to the meadow last night.',
    ],
    topics: [
      {
        id: 'tracks',
        prompt: 'What kind of something?',
        lines: [
          'Elk, by the tracks. A big bull, walking slow. He will be up in the western wood by now.',
        ],
      },
      {
        id: 'hunt',
        prompt: 'Could I help you track him?',
        when: {
          flag: 'asked:ravnhavn:npc/hunter:tracks',
          quest: { id: elkHunt, state: 'none' },
        },
        effects: [
          { kind: 'quest', id: elkHunt, state: 'offered' },
          { kind: 'friendship', delta: 5 },
        ],
        lines: [
          'Not with those boots. But I will remember you asked.',
          'Learn the bow first: my straw on the meadow beyond the hall, or a deer west of the inland trail. Then come and find me.',
        ],
      },
      {
        // Ketil's elk (src/npc/elk-hunt.ts): shown only while a step is open.
        id: 'elk',
        prompt: 'I can shoot now. Shall we go after the elk?',
        lines: ['The elk?'],
      },
      {
        id: 'elk-where',
        prompt: 'Where was the elk again?',
        lines: ['West of the trail.'],
      },
      {
        id: 'elk-down',
        prompt: 'The bull elk is down.',
        lines: ['Is he?'],
      },
      {
        id: 'contest',
        prompt: 'Care to test your aim against mine?',
        lines: [
          'Six arrows each at the straw on the meadow beyond the hall. Bring a bow and six arrows.',
        ],
      },
      {
        id: 'woods',
        prompt: 'What is in the woods?',
        lines: [
          'Follow the inland trail past the smallholding. Look west for hoofprints. Red deer feed there, and boar a little farther uphill.',
          'Walk quietly. The wolves west of the deer hunt together. Stay on the trail past the boar if you want to avoid the bear.',
          'Try the hare snare by the red flag. Smoke the meat and tan the hides at the frames above the smallholding. Asmund buys meat, I buy leather.',
        ],
      },
      {
        id: 'trade',
        prompt: 'Trade hides and arrows?',
        effects: [{ kind: 'trade' }],
        lines: ['I buy sound hides. There are fresh arrows in the bundle, too.'],
      },
    ],
    farewell: 'Keep downwind.',
  },
  {
    speaker: 'ravnhavn:npc/labourer',
    greeting: [
      'Gunnar. If you are looking for work, there is always wood to carry. If you are looking for Ulf, he is never where you left him.',
    ],
    again: ['Back again? I have not stopped walking since you left.'],
    topics: [
      {
        id: 'work',
        prompt: 'What do you do here?',
        lines: [
          'Whatever needs doing. Wood to the hall, nails to the boat, fish to the smokehouse.',
          'Everyone here has a trade but me. I have legs.',
        ],
      },
      {
        id: 'see',
        prompt: 'Anything worth seeing?',
        lines: [
          'The pier at dusk, when the water goes still and the mountains stand in it upside down.',
          "And Torstein's face when Eirik asks for more nails.",
        ],
      },
      {
        // "Gunnar's trade" (src/npc/village-quests.ts).
        id: 'gunnar-dream',
        prompt: 'If you could choose a trade, what would it be?',
        lines: ['A trade?'],
      },
      {
        id: 'gunnar-news',
        prompt: 'Eirik will take you on as his apprentice.',
        lines: ['He will?'],
      },
      {
        id: 'gunnar-yard',
        prompt: 'How is the boatyard treating you?',
        when: { quest: { id: 'ravnhavn:quest/gunnar-trade', state: 'done' } },
        lines: [
          'Eirik makes me plane the same board three times and calls it teaching. I have never been happier.',
          'Ulf still asks me to carry things. I tell him I am a boatwright now. He carries them himself.',
        ],
      },
      {
        id: 'thanks',
        prompt: 'You work hard. Thank you.',
        once: true,
        effects: [{ kind: 'friendship', delta: 10 }],
        lines: ['Hm. Nobody has said that in a while. Thank you, traveller.'],
      },
      {
        id: 'trade',
        prompt: 'Could I buy some timber?',
        effects: [{ kind: 'trade' }],
        lines: ['Pine from the stormfall. I carry it, you pay for the carrying.'],
      },
      {
        id: 'hand',
        prompt: 'Do you know anyone who would work for me?',
        when: { flag: ownHolding },
        lines: ['Work?'],
      },
      {
        id: 'hand-field',
        prompt: 'Have Arne work my field.',
        lines: ['The field it is.'],
      },
      {
        id: 'hand-fish',
        prompt: 'Have Arne fish with my boat.',
        lines: ['Fishing it is.'],
      },
      {
        id: 'hand-timber',
        prompt: 'Have Arne fell timber.',
        lines: ['Timber it is.'],
      },
    ],
    farewell: 'Mind the woodpile.',
  },
]

export const conversations: readonly Conversation[] = written.map((c) => ({
  ...c,
  topics: [...c.topics, ...(['ravnhavn:npc/guard','ravnhavn:npc/merchant'].includes(c.speaker)?[roads]:[]), whoElse, gossip],
}))

export const conversationFor = (speaker: string) =>
  conversations.find((c) => c.speaker === speaker)
