# The long road: from cottar to hersir

Status: built by Claude on `claude/happy-maxwell-dldu4m`. The owner said "start på langsiktig mål" after the property work (docs/PROPERTY.md). **Every price, rate and requirement here is PROPOSED balance** for playtesting.

## Why

With property, the soak bot owns everything by day 41. After that, silver piles up again: about 4,800 by day 120 on normal. Three things are missing:

- **A goal to save towards** that takes most of a year and changes how the player stands in Ravnhavn.
- **Running costs** that grow with what the player owns, so a large estate is not free money.
- **Repeatable uses** that are worth something: friendship, standing, and a reason to keep the chest full.

Nothing here punishes a player who ignores it. Property is never taken away. Debts make people cooler and close some doors until they are paid.

## The ladder

The player's rank comes from what they have done. Only the hersir oath is a stored flag; the rest is read from other state. The journal header shows the rank.

| Rank | How | What changes |
|---|---|---|
| Traveller | The start. | Nothing owed. |
| Cottar | Take the smallholding (Hallvard). | Rent to the hall each season. |
| Freeholder | Buy the freehold from Hallvard. | Levy instead of rent, scaled to what you own. You may build a longhouse. |
| Hersir | Swear to Hallvard, once the longhouse stands, a Yule feast has been held in it, and Hallvard is a friend. | Half levy. Your feasts warm the village more. The journal calls you hersir. |

### The freehold

`freehold`, with Hallvard: **600 silver**. It needs the smallholding, the lower field and friendship 20 with Hallvard. It is an improvement like the others (src/economy/improvements.ts), so it shows in the journal and the soak buys it the same way.

## Rent and levy (src/economy/levy.ts)

Each season the hall asks for what is due, from day 1. Pay Hallvard (`levy`) at any time in the season.

- **Rent** as a cottar: 10 silver a season.
- **Levy** as a freeholder, *leiðangr*: what the hall can call on if raiders come. That is 15 for the land, 5 for the lower field, 10 for each boat (your own boat, the færing), and 5 for each knarr share. A full estate with three shares pays 55 a season. A hersir pays half, rounded up.
- The first season after taking the smallholding is free.
- **Day 15 of the season** is the reckoning. If it is unpaid then:
  - Hallvard loses 4 friendship.
  - A rumour goes round ("… has not paid what is owed to the hall", −1 with everyone who hears it).
  - Hallvard sells you nothing (land, shares, the freehold) until you have paid.
- An unpaid season carries over into the next, so the debt grows, and each reckoning day costs the friendship and the rumour again.
- The journal lists what is due under "On hand" until it is paid.

## The longhouse (src/economy/longhouse.ts)

A freeholder can ask Eirik to build a longhouse at the holding (`longhouse`). It goes up in four stages, one at a time. Each stage is paid in silver when it starts. Its materials are taken from the bag first, then from the smallholding chest. The crew then works for some days, settled with the rest of the estate (src/economy/estate.ts).

| Stage | Silver | Materials | Days |
|---|---|---|---|
| Footings and sill beams | 80 | 20 pine timber | 4 |
| Posts and frame | 140 | 30 pine timber, 6 iron bars | 6 |
| Walls and roof | 160 | 60 pine boards | 8 |
| Hearth, benches and door | 120 | 20 pine boards, 4 iron bars, 10 wool | 5 |

That is 500 silver, 50 timber, 80 boards, 10 iron and 10 wool. In bought goods it comes to roughly 850 silver and a few days on the road to the Ironwood saw. Arne's timber and the flock's wool feed it straight from the chest, which is the point.

### Hall furnishings

Once the longhouse stands, three furnishings can be bought, each once. Each one adds 1 to the friendship every feast in your hall gives.

| Furnishing | From | Price |
|---|---|---|
| A carved high seat | Eirik | 220 silver, 10 boards |
| Wall hangings of woven wool | Sigrid | 90 silver, 20 wool |
| Silver-mounted drinking horns | Torstein | 180 silver, 2 iron bars |

## Feasts in your hall

With the longhouse built, ask Hallvard to proclaim a feast in your hall (`hold-feast`), once a season. The feast takes:

- 60 silver for mead and ale.
- From the bag and chest: 10 dried fish, 10 barley, and 6 venison or boar meat. If you have no meat, 6 more dried fish will do, and the table is poorer: 1 less friendship.

Everyone in Ravnhavn gains 2 friendship, plus 1 for each furnishing, and Hallvard 2 more. A feast in winter is a **Yule feast**: the first one counts towards the hersir oath, and every Yule feast gives 2 more friendship.

## Winter fodder

The flock eats one barley a day from the chest in winter. A day with no barley is a lean day. If the flock has 10 lean days in a winter, the ewes are thin: no wool in the following spring. The ledger and the journal say so. This ties the field (and Arne on it in autumn) to the flock.

## Saves

All state lives in world deltas; `SaveData` does not change.

| Delta | Holds |
|---|---|
| `ravnhavn:player/improvements` | Also takes `freehold`, `high-seat`, `hangings` and `horns`. |
| `ravnhavn:hall/levy` | `[first season owed, reckonings already noted through season]`. |
| `ravnhavn:player/longhouse` | `[stage reached 0–4, day the current stage is done]`. |
| `ravnhavn:player/feast` | `[last season a feast was held, Yule feasts held]`. |
| `ravnhavn:player/flock-lean` | `[year, lean days that winter]`. |
| standing flag `ravnhavn:player/hersir` | The oath is sworn. |

A damaged value reads as nothing owed, nothing built and no feast held, never as an error.

Every improvement (src/economy/improvements.ts), not only the furnishings, now takes its materials from the bag first and then the smallholding chest, like the longhouse stages. A færing's boards can wait in the chest.

## Balance targets (normal, soak bot)

- Freehold by about day 55, the longhouse by about day 80, a Yule feast in the first winter (days 90–119), hersir in the first winter if Hallvard is a friend.
- Silver at day 120 well under the 4,200–4,800 it was with property alone, with the levy and feasts taking a steady share every season.
- A real player gets there later than the bot. That is fine: this is the first year's goal.

## Soak results

`node --experimental-strip-types tools/soak.ts 120 <level>`; docs/SOAK_REPORT.md has the normal table. The bot pays the hall on the first day of each season and is never overdue. Before winter it keeps Arne on the field until the chest holds the flock's 30 barley and 10 for a feast. It buys timber from Gunnar and iron from Torstein ahead of each stage, and saws boards on the road.

| | Easy | Normal | Hard |
|---|---|---|---|
| Freehold bought | day 55 | day 49 | day 66 |
| Longhouse stands | day 80 | day 75 | day 99 |
| Yule feast and oath | day 90 | day 90 | day 99 |
| Days on the road | 12 | 14 | 12 |
| Knarr of your own | day 88 | day 94 | not within the year |
| Silver on day 120 | 2,121 | 1,512 | 800 |

On normal the silver on day 120 is down from about 4,200 with property alone. That year the bot paid:
- 120 to the hall in rent and levy;
- 620 for the longhouse and two feasts;
- 490 for the furnishings;
- 297 for the longhouse's timber and iron.

On hard the bot has no wool to spare for the hangings within the year. The flock had no lean days on any preset. After the oath the bot still earns about 45 silver a day (days 90–119 on normal). The only steady costs then are the hersir's half levy (28 a season) and a feast each season (60 silver plus food). Since night list item 12 (2026-12-20) the bot also buys a knarr of its own and sends her south whenever she is home (docs/SYSTEMS.md, "A ship of your own"); on normal she costs 900 and brings home 528 in her first two voyages, so she pays back in about four. That is why silver on day 120 fell from 2,505 to 1,512 on normal. On hard the bot cannot afford her within the year. The Thing costs nothing; it moves friendship a little each season.

tests/soak.test.ts runs the year on every preset. The freehold must come before day 75, the longhouse before day 100, and the oath within the year, with no overdue levy and no hungry winter. Normal must end under 3,500 silver.

## Not done: left for Codex or later

- **Models.** Nothing new is drawn yet: no longhouse at the holding, no furnishings, no feast crowd. The state to read is `stagesDone(game)` (0–4), `building(game)`, `hallBuilt(game)` and `rank(game)`, all in src/economy/longhouse.ts and rank.ts. Codex has first call.
- **NPC reactions.** Residents could greet a hersir differently.
- **The Thing.** Levy disputes and fines.
- **A ship of your own.**
