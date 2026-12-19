# Property: land, a bigger boat, a ship share and hired help

Status: built by Claude on `claude/happy-maxwell-dldu4m` (the owner: "Kjør på, gjør det skikkelig"). **Every price, rate and chance here is PROPOSED balance** for playtesting.

## Why

The soak (docs/SOAK_REPORT.md) earns about 49 silver a game day and ends 60 days with 2,960 silver. The improvements took 145. Silver piles up with nothing to buy, so it stops meaning anything. GAME_DESIGN.md asks for land, employees, boats and trade fleets. This adds them, sized so that:

- Something is worth saving for at every stage: a few days (a hired hand, the flock), a week or two (the field, the storehouse, the færing), and a month and more (ship shares).
- Each purchase changes how the player's days go, not only how much they earn: a fuller harvest, a chest that holds a season's work, a boat that keeps fish alive, goods arriving while the player is away, a ship to wait for.
- Passive income stays below active income and is paid in goods that still have to be sold, except the ship share, which carries real risk.
- There is something to spend on every few days, without chores. Nothing breaks or starves if the player ignores it.

## What can be bought

All of these are dialogue topics with the person who sells them, offered until bought, with the price in the menu line. That is how the existing improvements work, and the same code (src/economy/improvements.ts) handles the one-off purchases.

### Land and farm (needs the smallholding)

| Purchase | From | Price | Effect |
|---|---|---|---|
| The lower field | Hallvard (`field`) | 220 silver | Every barley harvest gives 4 more sheaves. A hired hand on the field doubles his barley. |
| A storehouse | Eirik (`storehouse`) | 140 silver, 8 pine boards | The smallholding chest holds 30 stacks instead of 12. |
| Six ewes on the hill pasture | Sigrid (`flock`) | 160 silver | One wool a day into the chest, from spring to autumn. None in winter. |

Wool is a new trade good. Asmund buys it at about 3, East Landing at about 5.

### A bigger boat (needs the boat of your own)

| Purchase | From | Price | Effect |
|---|---|---|---|
| A færing with a fish well | Eirik (`faering`) | 300 silver, 12 pine boards, 2 iron bars | Three lines: the fishing ground rests a further quarter less. A well that keeps up to 36 cod alive: when the bag is full a landed cod goes into the well, and tying up empties the well into the bag as far as it has room. Cod in the well does not spoil. |

### Shares in the hall's knarr

Hallvard sells shares in the *Raven*, the hall's trading knarr (`knarr-share`). The hall keeps most of the twelve shares; the player may hold up to three.

- A share costs 300 silver. It joins the next voyage that leaves.
- The knarr sails a fixed round: five days at sea, then one day home in Ravnhavn. Voyage *n* is at sea on days 6n+1 to 6n+5 and home on day 6n+6.
- When she comes home, each share earns 300 × 12% × (1 − 0.3 per storm day at sea, at least 0.1) × a market factor between 0.75 and 1.25, all times the economy preset's reward factor (easy 1.25, normal 1, hard 0.8). That is about 32 silver a share a voyage on normal, or about 4.8 a day.
- Only a storm sinks her: a 7% chance for each storm day she is at sea. Then every share aboard is gone, and the hall builds a new knarr: no voyages, and no shares on sale, for 30 days. A share bought while she is at sea joins the next voyage, so it is not lost with her.
- The world's draw puts the first loss in the storms of the first winter (voyage 15, at sea on days 91–95). After that she is lost about one voyage in fifty-five: 7 losses in the first 400 voyages (computed with `fate(n)` in src/economy/knarr.ts).
- Nobody knows she is lost until she is overdue: until her home day she reads as at sea.
- Hallvard holds what she brought home until the player asks (`knarr-pay`). He pays out only what the bag has room for and keeps the rest. He buys a share back for 200 while she is home (`knarr-sell`), the share bought last first.
- The voyages, storms and markets are a pure function of the day number, like the weather. A loaded save or skipped time gives the same story. `fate(n)` works back only to the last run of five voyages that could not have sunk, so it is quick for any day a save can hold.

On normal a share pays for itself in about 60 game days, if she comes home. The first winter's loss takes every share aboard: the point is the wait and the risk, not easy money.

### A hired hand

Gunnar's nephew Arne will work for the player (`hand`, with Gunnar; needs the smallholding).

- Ten days at a time, paid up front: 60 silver (6 a day). Asking again while he works adds ten more days.
- The player sets his work with Gunnar: the field (`hand-field`), fishing (`hand-fish`, needs a boat of your own) or timber (`hand-timber`).
- At the end of each day he works, his goods go into the smallholding chest:
  - Field: barley, 3 in spring, 4 in summer, 6 in autumn, twice that with the lower field. In winter the ground is frozen and he fells 2 timber instead.
  - Fishing: dried fish, 6 a day scaled by the day's weather (the village catch factors: fair 1.3 to storm 0.25), 3 more with the færing. Without a boat he fells timber instead.
  - Timber: 3 pine timber, 1 in a storm.
- A chest without room loses what does not fit, and the ledger says so. That is a reason for the storehouse, not a punishment.

## The ledger

`settleEstate` (src/economy/estate.ts) runs every two seconds of play with the rumours and spoilage (src/simulation/play-tick.ts). It settles each whole game day since it last ran, at most 120 at a time: the flock, the hand and the knarr. The first call in a new game or an older save only marks the day. It keeps the last eight ledger entries. It returns at most two lines for the caption bar, news of the knarr first, for example "The Raven is home. Hallvard holds 92 silver for you." or "Your smallholding: 6 barley and 1 wool into the chest."

The journal gets an **Estate** section: the hand's paid days left, the shares and where the knarr is and when she is due, what Hallvard holds, live cod in the well, how full the chest is, and the recent ledger with day labels. A knarr share and Arne appear under Ideas when the purse can pay for them. Owned purchases are listed with the other improvements.

## Saves

All state is in the world deltas, so `SaveData` and `CURRENT_VERSION` do not change:

| Delta | Holds |
|---|---|
| `ravnhavn:player/improvements` | The existing owned list. It now also takes `lower-field`, `storehouse`, `flock` and `faering`. |
| `ravnhavn:player/estate-day` | The last day settled. |
| `ravnhavn:player/estate-ledger` | The last eight `[day, text]` entries. |
| `ravnhavn:player/hand` | `[first paid day, last paid day, job]`. |
| `ravnhavn:hall/knarr-shares` | For each share, the first voyage it sails on. |
| `ravnhavn:hall/knarr-owed` | Silver Hallvard holds for the player. |
| `ravnhavn:player/fish-well` | Live cod in the færing's well. |

A damaged value reads as nothing owned, no hand and no shares, never as an error (tests/save-fuzz.test.ts covers it).

## Not done: left for Codex or later

- Models. Nothing new is drawn: no fence for the field, no storehouse building, no færing hull, no knarr in the fjord, and Arne has no body. The state to read is `owns(game, id)` (src/economy/improvements.ts), `hand(game)` and `works(game, day)` (src/economy/farmhand.ts), and `knarrAt(day)` (src/economy/knarr.ts). Codex has first call on this.
- Ordering goods from the south with a share, and a bigger ship of the player's own, crew and repairs.
- Land tax or upkeep. Wages are the only running cost for now, so silver piles up again once everything is bought (see the soak below).

## What the soak shows

tools/soak.ts now plays an owner too (docs/SOAK_REPORT.md has the 60-day table). On normal it owns everything by day 41, has spent about 62% of what it earned (1,115 on improvements and property, 900 on shares, 360 on wages) and ends day 60 with about 1,400 silver instead of 2,960. The estate brings in about 25–30 silver a day in autumn against about 45 from the player's own work. In the first winter the Raven sinks with the bot's three shares.

- Boards cannot be bought; they are sawn at Ironwood. The bot spends three days on the road for them.
- Ravnhavn cannot sell everything a hand makes. Asmund takes only a few dried fish a day, so a hand who only fishes fills the chest. The bot moves Arne to the field or timber when the chest holds 20 of a good. A player can carry the surplus to East Landing, which pays more for fish, barley and wool.
- After day 45 there is nothing left to buy, and silver piles up again: about 3,400 by day 90 and 4,800 by day 120 on normal. A recurring cost or a larger long-term goal is the next owner decision.
