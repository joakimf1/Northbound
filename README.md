# Northbound

A third-person, semi-realistic, Viking-inspired open-world sandbox RPG for desktop browsers. Singleplayer first; co-op and mobile later.

Start in Ravnhavn, a coastal settlement in Hrafnfjord, and expand gradually. Exploration and seafaring, economy and ownership, and combat and influence are equally important. Mythic realism, no personal hunger or thirst, no aging.

## Development principles

Northbound is an original game. Before developing unfamiliar features, all implementing agents research comparable maintained open-source GitHub projects, compare designs, dependencies and known issues, and verify licenses and provenance before reuse. Useful patterns inform independent implementations; incompatible or untraceable code/assets must not be copied. Document decisions in the PR and shared handoff. See [development workflow](docs/DEVELOPMENT_WORKFLOW.md).

## Your first day
New Game brings you ashore at Ravnhavn's pier with a letter from your kinsman Ragnar to Hallvard, the chieftain. A short card tells you who you are and the keys you need, and asks who you were before you came north: a farmhand (seed barley, a start at farming, Sigrid's goodwill), a hunter's child (ten more arrows, a start at archery, Ketil's goodwill) or a trader's runner (fifteen silver, Asmund's goodwill). Hallvard reads it in Ragnar's letter. **Step ashore** starts a five-step guide, or **I know Ravnhavn** skips it. A brass ! over someone's head means they have a task for you, and a ? means you can hand something in or move a task on with them. The line under the compass says what to do now and the compass points to the person to see: ask Ulf the guard for Hallvard, give Hallvard the letter, carry Sigrid's barley to Asmund, catch a cod and sell it, then earn your smallholding from Hallvard. Steps can be done in any order. The journal (L) shows the step under **Now** and where everyone you have met is usually found. Settings → Objective line turns the line off. Starts with a test hash (`#market` and the rest) skip all of this. Design: docs/FIRST_DAY.md.

The first time something new happens, a tip appears low on the left for a few seconds: the first night, rain, a gale, a boat, a full bag, a drawn blade, the bow, wolves, winter, fresh cod, silver to spend, your smallholding, and after a few minutes the journal and the map. Each shows once per game, at most one every 20 seconds of play. Settings → Tips turns them off.

To find people, ask anyone **“Who else should I know here?”**: they name two people you have not met, with their trade and where to find them. Everyone you have met or heard of is on the map (M): open “Follow on compass” beside it to see where they are right now, dark dots for people you have spoken to and pale ones for people you have only heard of. Click a dot or a name, and the compass follows that person until you reach them. On the first day a red ring marks the step under way. The journal lists people heard of as “not met yet”.

## Pack, journal and map

Press I to see the traveller and carried items. Filter by Gear or Supplies, then select an item for its actions. L opens the journal at Tasks; choose People or Skills & estate for the other records. On the local map (M), expand Follow on compass to choose a person. Select the same person again to stop following.

## Weather on the road

Wheel ruts trace the main trail and the graded roads between settlements. Rain collects in low, level patches and in the ruts. Mud and snow hold alternating boot prints. At the waterline, wind drives the swash and foam. For review, try New Game at `#view-pier` in a downpour or `#view-sailboat` at sunset.

Look for low morning mist between the trees and small clusters of leaves around rocks. Gusts lift whitecaps on the fjord and carry smoke away from campfires. See [weather views](docs/review/fjord-weather/README.md).

Rain darkens wool and weighs down the cloak. Walking through mud soils the boots. Wade through water to rinse them and watch the hem dry on the bank. Sprinting and fighting change the traveller’s breathing and expression. See [dry and wet clothing](docs/review/traveller-wear/README.md).

## Moving through rough ground

Press 1 once to sneak, again to crawl and a third time to stand. Shift stands up and sprints. C still toggles careful walking. Staying low reduces noise and lets you approach game more closely. Brush bends as you pass and slows you down.

Move toward a low boulder, fallen log or yard rail and press Space at arm’s length. The traveller can step up onto a rock or cross a log or rail if the landing and overhead space are clear. Crawling and climbing put weapons away. Space jumps on open ground. In the shallows the traveller rises from a crawl and slows with depth. The deep-water rescue still applies.

Run downhill on a sustained steep grade and you can stumble. Walk for a steadier descent. A hard landing, a bite or a blow to the legs causes a temporary limp. Head and torso hits have their own protective gestures when your hands are free. These effects fade in play.

Try New Game at `#view-rail` or `#view-log` and press W and Space together. At `#view-ford`, follow the stream toward the fjord. See the [movement study](docs/review/traversal/README.md).

## Rest and provisions

Press 6 near a free bench, a low rock or a fallen log to sit. Away from a seat the traveller sits on the ground and warms both hands near a campfire. Press 6 again or move to rise. Standing idle in cold weather or after rain can trigger a short gesture.

Press 7 at the creek to scoop water or elsewhere to drink from a horn. Shift + 7 uses a waterskin. Drinking and weather gestures are visual. Open the pack with I, select dried fish, smoked game or barley stew and choose Eat. The proposed well-fed bonus is 8% movement speed for 30, 60 or 90 seconds of play respectively. Eating uses one portion immediately.

For review, start New Game at `#view-bench`, `#view-rock`, `#view-log`, `#view-fire`, `#view-ford` or `#view-tracks`.

## The inventory

I opens it. The traveller stands in the middle with what he wears: drag to turn him, H hides his gear. Frames on both sides show each place on the body, the quiver and the food are on the left and the bag on the right, with your silver, iron, boards and leather counted under it. A click on a frame shows what you have for it, and B opens the whole bag. Choose an item to read about it, then Equip, Unequip or Eat, or double-click. A worn item with several finishes shows them as coloured dots. The frames for torso, legs and cloak also hold the clothes he can always choose: Wear puts one on, and Choose dye opens its colours. The arrow keys go from frame to frame, Escape goes one step back. A bar across the off hand means that the weapon takes both hands. Appearance, the map (M) and the journal (L) are along the top. On a touch screen the drawer comes up from below.

## Ravnhavn armoury

Visit Torstein at the forge to buy a bearded axe, Dane axe, hunting spear or throwing spear. The sword and round shield are in the starting pack. The Dane axe and hunting spear take both hands, so neither can be used with a shield: equipping one puts the shield back in the bag, and the other way round. In a new game at `#armoury` the four smith weapons are already in the bag for review.

Helmets, shields and guards for forearms and shins are for sale too. Torstein has a nasal helmet, a spectacle helmet, an iron-bound shield and splinted bracers and greaves. Eirik sells ship shields, Ketil a leather cap, leather bracers and a hide targe, and Asmund a battered shield. On market days Kolbein brings fur-trimmed hats and Hroald a mail coif, a crested helmet and a gilded shield. Guards go over sleeves and leg wraps, and the shields take the same colours as the round one. They differ in looks, weight and price, not yet in how well they protect. In a new game at `#war-gear` all fourteen are in the bag. See [the pictures](docs/review/war-gear/README.md).

Use I to open the inventory and equip a weapon. X draws or stows it. Short weapons hang at the belt, while the Dane axe and spears travel on the back. Press 5 with melee gear equipped for a close front kick. Hold B or the right mouse button to guard. A and D angle the guard toward the sidestep. Face the incoming blow and raise the guard just before impact to parry and press Z within 0.72 seconds for a fast counter. B plus Z with a shield bashes unless a counter is available. A shield alone can guard and bash.

The traveller tracks a nearby opponent during the wind-up and lowers the weapon against predators. Long points draw back for close thrusts. With a blade out the camera keeps a nearby opponent in sight from the side, W goes toward them and A and D go round them. Drag to adjust the view. Watch for the exclamation mark over an opponent who is winding up. The bar over his head and your own at the foot of the view show how much each can still take in this encounter; in a friendly bout they count touches, and yours is only there while it matters. See [helmet and combat review](docs/review/combat-spacing/README.md).

Blood on clothing and steel fades faster in rain. Practising with Brand leaves no stains. See [strike poses](docs/review/combat-weight/README.md).

**Strings.** Press Z or click again during a stroke and the next one takes over where it left the weapon. Every weapon has its own order of four or five strokes: a sword hews, comes back, sweeps, crosses and ends with a felling blow, while a spear thrusts from the hip and beside the ear. The inventory lists the strokes of each weapon.

**Heavy blows.** Hold the click for a moment, or press 3. What you get depends on how many quick strokes led up to it: a felling blow from standing, a rising cut or a sweep after one, a leap after two or more. The mighty ones wound twice, go through a guard and end the string.

**Feet.** Holding A or D, running in or coming out of a dodge changes the opening stroke. With a weapon out and an opponent within a few steps, Space steps aside instead of jumping, and an attack pressed during the step follows straight out of it. You can walk out of a stroke once the blade is through.

**Opponents** answer with a chop, a quick cut, a double stroke that comes back the same way, a string from low and high, and a kick that opens your guard if you only hide behind it. Brand, struck, is held there by the rest of your string, but then lifts his shield at the next one; a heavy blow or a kick goes through. The raiders on the roads take five wounds and the draug eight. When he catches a weapon in guard it recoils, and that stroke can no longer hit anyone behind the guard. All of these numbers are proposed balance.

Away from a fight, hold a direction and press 8 to sidestep or Shift + 8 to roll. With no direction the traveller retreats. Both moves use normal terrain collision. Rolling lowers the target for incoming axe blows. A low cut can still connect.

Start a new game at `#yard`, equip the sword and draw with X to challenge Brand. The same moves work against the outlaw on the holding lane. Face him within two metres and press 9 to close and shove. Once he loses balance press Shift + 9 to grapple and throw him or 0 to wrench the axe free. Either follow-up scores one touch. A parry or crossed weapons also gives an opening. Blades must meet during both swings before a body hit to stop the cuts. A shove can be interrupted by his axe. He recovers a dropped axe after about three seconds. At three touches the loser falls and the bout ends. See the [motion review](docs/review/close-quarters/README.md).

Equip the throwing spear and press 4 outdoors to throw along the view. Press 4 within three metres of the landed spear to recover it. Only one spear can be out at once. Beyond 50 metres, 4 returns a lost spear to your pack. On loading a mid-flight save the spear waits at the release point.

Follow the cliff path from the hall to the memorial stone between 21:00 and 05:00. Watch for two ravens. Defeat the draug in melee and press N at the stone for Ravnebitt, a blackened axe inlaid with silver ravens. A mighty blow takes two of its eight wounds. Losing costs eight hours. The unique axe adds 0.09 seconds to the parry window. New Game at `#barrow` starts near the mound at night.

## The Drowned Halls

Turn inland at the ship stones east of the hall. Examine the burned farms with N and check the journal (L) for clues. Look beneath the roots on the north face of each mound. Press N to move the slab, again to descend, and at either amber-lit ladder to climb out. New Game at `#fox-howe` starts at the first shaft. See the [walkthrough and encounter times](docs/review/hidden-vales/README.md).

At dawn, walk slowly toward [Huldra](docs/review/huldra/README.md) with weapons put away. Stay near the lights for five seconds to see her turn. If she disappears, stand still near the lights. At dusk, draw a blade at the troll’s ledge and press N for a duel, or speak with the blade put away. Look for two verse locks among the rune stones below ground. [Duel, ring powers and optional puzzle solutions](docs/review/oaths/README.md). For a quick start, use `#stone-duel` and press X, then N.

## Hunting
Follow the trail inland beyond the smallholding. Check the west side for prints and broken twigs. Press N to kneel and identify the animal and its direction. A red stag feeds in the first clearing, a wild boar farther inland. Walk with C to approach quietly. Press 2 to equip the bow, hold the right mouse button to draw and press Z or click to shoot. The right hand takes a shaft from the equipped stack, sets it on the string and draws to the cheek. Allow for arrow drop. New Game at `#hunt` starts near the stag.

Approach a downed animal and press N before midnight. Wait for the knife work to finish. Movement cancels the action. Leave space for meat, a hide and, for red deer, a set of antlers. Asmund buys venison and boar meat at the market. Ketil buys hides and stag antlers and sells arrows. A hit gives archery practice. Each clearing replenishes at midnight.

On the way inland, look for the smoke rack, tanning frame and red snare flag, in that order. Press N at the snare, then return in 30 game minutes to collect the hare before midnight. Shooting it uses the same daily catch. Use N at each frame to turn one raw portion into smoked game for Asmund or one hide into leather for Ketil.

Hares and foxes bolt into cover. Black grouse take flight near the trail and are scenery. Foxes and wolves yield hides only. Two grey wolves hunt together west of the deer clearing. A brown bear guards the woods beyond the boar. Retreat to the trail or fight with the bow or a drawn blade. Hold B with a drawn blade to guard. Three unguarded hits send you back to Ravnhavn and cost half an hour. New Game at `#snare`, `#wolves` or `#bear` starts by each encounter.

**Ketil's elk.** Ask Ketil about the tracks he found and offer to help. He wants to see you shoot first: a few rounds at his archery mark or a couple of deer. Then ask “Shall we go after the elk?” and a bull elk comes to feed west of the inland trail, above the fox and below the boar; the compass marks his ground. He is warier than a deer, so walk quietly, and it takes three arrows. Dress him for five portions of venison and a hide, then tell Ketil: 12 silver, his friendship and more archery (proposed balance). The elk is a temporary procedural model, like the other woodland animals.

## Over the sea to Westreach

A broad ship, the Fulmar, rides at anchor off Ravnhavn’s pier, and Hjalti, her skipper, waits by her boat on the beach west of it. Press N there, or tap the offer on a phone, to sail to Westreach, a land of its own three days out: twelve silver there and back, or an oar to pull if your purse is short (proposed balance). He does not sail in a gale. Enter, Space or a tap hurries the voyage along.

Fossavik lies on a coast of black sand, under a scarp with a waterfall. Beyond it are warm springs, a lake, basalt cliffs, a lava field and a mountain that smokes. Timber, boards, barley and iron sell dear there: press N by Thorhalla at the hall. Her homespun, eiderdown and walrus ivory sell dear at home, to Asmund and at East Landing. She has an errand for you as well, and whoever completes it sails faster and for nothing. Press M for maps of the new land, and N by Hjalti on the jetty to go home.

The fjord and Westreach are never loaded together, so the one costs nothing while you are in the other. Saves work in both. For review, start a new game at `#hjalti` (beside the skipper) or `#westreach` (on the jetty in Fossavik).

## Development status
Borrow Ottar’s skiff from the west side of the pier with F. M marks the cod grounds and the skiff’s mooring. Row with W/S and steer with A/D. Stop near the cork buoy, press F to cast the starter fishing line, then press F as the float dips. Ease back to the mooring and press F to tie up. Sell fresh cod to Asmund at the market. A save made aboard resumes aboard.

From Day 5 to Day 28 of winter the ice in the bight east of the creek mouth bears. Walk out from the beach to Ottar’s sledge, press N to cut a hole with his chisel, F to lower your line and F again when it jerks. Keep inside the spruce tops: beyond them the ice gives way. Ask Ottar about it, or start a new game at `#ice`.

On Days 5, 15 and 25 of every season it is market day in Ravnhavn, unless a gale keeps the traders away. From 9:00 to 16:00 four strangers trade along the trail above Asmund’s stall: Gyda has food and wool, Thorgils salt, Kolbein buys hides and antlers and Hroald sells iron. Press N at a counter to trade and F to talk. Asmund and the journal tell when the next market is. Start a new game at `#fair` to see it.

Take the sailboat from the east side of the pier with F. Row with W/S, steer with A/D, and raise or lower the square sail with J. Wind drives the boat while the sail is raised. Lower it to row back to the east berth, line up with the bow facing the fjord, slow down and press F to tie up. Saves preserve your position and sail setting aboard. Use `#sailboat` to start beside the east berth in a new game.

Each game day one freight job waits at a ferry pier: on even days at the seaward end of Ravnhavn’s pier, on odd days at East Landing’s. Press K there to accept it and collect a two-silver fare advance. Press F when the ferry is alongside to pay one silver for the crossing, then F to step ashore. You can also take your own sailboat. Approach the west side of the East Landing pier with the sail down and the bow facing the fjord, then press F to tie up. Walk to the seaward end and press K to deliver the freight (or deliver iron from East Landing at Ravnhavn’s pier). M shows the ferry route and the East Landing marker. For a new game beside the ferry, open `#ferry`.

After claiming the smallholding, ask Sigrid for seed barley. Use F by the plot to sow and harvest, then sell the crop to Asmund at the market.

Trade by talking to Asmund (market), Ottar (pier), Torstein (forge), Eirik (boatyard) or Ketil (hunter) and choosing their trade topic. The trade panel lists what they buy and sell at today’s price. Every trader has finite stock and a purse that refills slowly, so prices fall as their stores fill and recover over the game day. Carrying goods pays while stocks are out of balance. For example, buy salt from Asmund for Ottar, iron bars from Torstein for Eirik, or plane timber into boards for Eirik. Prices also follow the season, and friends trade on better terms. Residents sometimes run short of something; ask them whether they need anything and deliver by the next evening for better pay. At the end of the East Landing pier, K trades with the harbour, which pays more for fish and grain and sells salt and iron cheaper. The village works to the weather: after a gale no boat has been out, so cod is short and dear and Asmund asks for it; Gunnar fells little in a storm; Eirik wants boards in dry building weather. Traders say so in the trade panel. What you do gets talked about: a returned boat, a resident helped or let down, or a sharp word to Ulf spreads from household to household and nudges how people regard you. Ask anyone “What is the talk in the village?”. On Day 10 of every season the Thing meets in Hallvard’s hall from midday: ask him to hear the case, and if you hold land you may speak for one side, or pay the compensation yourself so both are content. Your voice weighs more as your rank rises. Your rank is news too: when you take the smallholding, buy the freehold or swear to Hallvard, word spreads, and each resident has something to say about it the next time you speak. From the second day, Eirik at the boatyard looks troubled: “The new boat” is the first story quest. Ask around the village, cross the fjord, and find out who took Ottar’s new boat. Three shorter quests: Asmund has a debt to collect from the harbour reeve at East Landing (“Asmund’s tally”); from the second day Torstein is out of iron and wants bog ore from the Ironwood pit (“Bog iron”), and Gunnar would rather build boats than carry for them, if someone speaks to Eirik and pays his keep in silver or boards (“Gunnar’s trade”). The journal suggests each one. Silver buys improvements from the people who make them: iron hooks from Torstein (25), a plough share for your plot (30 and two iron bars), a salt barrel from Asmund (20), a boat of your own from Eirik once Ottar’s boat is home (120 and ten boards), or a gift to Hallvard’s hall once a season (50). A freeholder can go further: Eirik builds a knarr of your own (900 silver, 30 boards and 6 iron bars), and Asmund sends her to market with the dried fish, wool and boards in your chest, south to Kaupang or north to the fairs. She comes home with silver in your chest, unless a storm costs the cargo. Walk the lane up to the smallholding after dark and, some nights, an outlaw steps out of the trees and names his toll: F pays it, a drawn blade or pushing past him starts a bout to three touches, and running past the fork gets you away. Beat him and he drops his purse and anything he took, and Ulf pays a bounty. Lose and he robs you: a share of your silver (a quarter on Easy, half on Normal, three quarters on Hard) and, except on Easy, your most valuable goods. You come to at the foot of the village trail. If you carry too little to be worth robbing, he keeps you bound in the woods overnight instead, and Hallvard pays your ransom; you owe it to him, and the village talks. Beat the outlaw later and the ransom is yours. Nobody dies. Fresh cod keeps three game days (two on Hard, forever on Easy). Ask Ottar to hang it on his racks, and it dries into dried fish over a dry day and night, or half that with a sack of salt per ten cod. Rain stops the drying, and Ottar keeps one fish in six. Click Journal in the upper right or press L to see your jobs, ideas and how people regard you. Prices are proposed balance for playtesting.
Speak to Hallvard to claim the smallholding above the farms. Follow the mark on M. Its chest, workbench and repairable shed use F.

At the chest or bench select **Manage farm**. Raise a storehouse, smithy and stable above the sheep pasture and a fishing pier west of the harbour. Hire Arne to gather goods or Inga to speed construction. Buy ewes, house a ram and raise a lamb. Once you own the freehold, have all four buildings and have raised a young ewe, open **Settlement** to found Birch Haven. See [property and building costs](docs/PROPERTY.md#expanding-the-holding).

You can take Sigrid’s barley to Ravnhavn’s market. Use F to speak with residents and M to see the local map and active delivery.

M3.1 extends Ravnhavn with three houses, two farmsteads and a walk-in smithy. Follow the signs from the harbour or see [the layout](docs/RAVNHAVN_LAYOUT.md).

M2.9 adds wildlife around Ravnhavn. Press R to visit the pier in clear daylight and watch either side of the deck for fish rising and leaving ripples. The woodland has small flying insects in mild daylight. Esc → View → Nature and weather controls the ambient sound, including birds, shore and stream. Audio starts after interaction.

The game autosaves every minute of play. Every ten minutes the previous autosave is also kept as a backup. If the newest save will not load, Continue uses the next one and says so. In the pause menu (Esc), Export save downloads the game as a JSON file. Import save on the main menu loads such a file, including saves from earlier versions, and keeps it as your manual save.

M2.5 opens on a spring morning at 07:45. One day takes 48 minutes at normal speed. Use Esc → View → Clock to pause the calendar, then drag Time or switch Season. Try 23:00 with Clear weather and press R for the pier. Look up across the fjord. Weather and movement continue while the calendar is paused. Reloading resets the clock.

The watch covers one or two crossings each day. The calendar fixes the patrol route and ambush timing, including on reload. Ask Ulf or Asmund for road news, or check the counters at Vikstrand and Ironwood. The Three Oars and Wind Gate show distances along the wagon roads. Use #waypost or #harbour-dusk with New Game to review the signs and dusk lights. Nature and weather controls woodland birds, leaves, the quay and forge. The separate footsteps setting covers wood, earth, stone, gravel, mud and snow.

Three daily handcarts link the settlements. Salt leaves Ravnhavn at 07:45, dried fish leaves Vikstrand at 08:15 and iron leaves Ironwood at 09:30. L lists road conditions. On the map of Hrafnfjord green marks a wagon and blue a patrol; raiders are not shown. Approach within four metres. Press Y to trade, P to escort or Shift+P to rob. Escort pay requires walking within 13 m for at least 120 m and arriving within 16 m of the destination with goods remaining. A robbery costs standing at the source and the watch pursues the player near crossings for one day. Press Y to claim deferred pay with space in the pack.

Use a blade or arrows against raiders. B guards with a drawn blade. They do not all fight the same way: one presses with an axe, a spearman keeps you at the end of his point, one waits behind a shield and strikes from it, and one with a knife goes round for your back. The first time you meet each, one line says what gets past him: get inside the spear, open the shield with a kick, a shove or a heavy blow, and turn with the knife or sweep wide. Who waits at a camp changes from day to day, and on the High road between Vikstrand and Ironwood there are two at a time. A wounded survivor may surrender. Clearing the camp earns nine silver once and protects the road for a day. Three hits cost the traveller up to six silver. A lost fish shipment cuts Ironwood's smelting allowance from five to two. Sell dried fish to Runa until there are six in stock to restore the full shift. Review starts: #caravan and #ambush with New Game.

Hrafnfjord covers 4 × 4 km including sea. M opens the map, north up: drag it, and scroll or pinch from the houses of a village out to the whole country. It shows heights, crags, rivers, woods, marsh, roads and depths, and names more places the closer you come. The pages over it lead to the village you live in, the country, and the chart of the known world. Tap a stop by the road to put a marker on it. Follow the trail past the falls to the fork. The higher road links the two new settlements.

Press N near the shore end of Ravnhavn’s pier to work a 45-minute passage to Vikstrand. Use N there for the return trip. For manual sailing, head offshore to z = −86, sail east along the charted lane and bring the sailboat alongside the east face of the Vikstrand pier with its bow facing out. Use F to tie up. The original skiff and East Landing ferry keep their local routes.

Approach a local and press F when their name appears to hear a short remark. Watch for Sigurd on his harbour round, Eydis by the fish racks and Stein at the anvil. Some residents go home late at night. Traders and the watch remain at work. There are also people at Ashburn Camp, Shepherd’s Fold, Netmakers’ Rest, Black Kilns and Sawyers’ Yard. The hens and grazing sheep react to your approach.

Use N at the drying racks, market counters, sawyers, mine and furnace. Carry dried fish to Ironwood and iron bars back to Vikstrand. Work resets daily. Prices follow inventory, season and reputation. Roadside finds can be searched once. For review, start a new game at `#vikstrand`, `#ironwood` or `#iron-mine`.

The original cove remains at the centre. Append #uplands to the page URL and reload for a forest start 260 m inland. H returns to Ravnhavn.
M2.3 and M2.4 add woodland, upper falls and weather. Select Esc → View → Weather for manual previews. Auto now follows the world clock: each game day has its own weather, fair, misty, changeable, wet or a gale, changing every three game hours. A gale stops the ferry, Ottar’s skiff and the sailboat. Rain brings the cod to the line sooner. Ask Ottar whether the weather will hold, or look at the journal (L) for tomorrow’s outlook. Reload with #market or #forge for the first M3 work sites. H returns to the trail. The new structures are exterior fixtures.
M1.7 opens on the cabin trail in a 300 × 300 m cove. Walk downhill to the pier or follow the stream inland. The traveller is a temporary Meshy-generated character (add #procedural to the URL for the original fixture); the exterior-only cabin and horizon are visual development fixtures. The main settlement and streaming region come later.

| Control | Action |
| --- | --- |
| WASD / C / Shift | Move relative to camera / toggle walking / hold to sprint |
| 1 | Cycle sneak, crawl and stand |
| 6 | Sit or rise |
| 7 / Shift + 7 | Drink at the creek or from a horn / use the waterskin |
| N at a trail or carcass | Inspect tracks or dress game |
| Space / G | Jump or climb while moving into an obstacle / toggle auto-run (W, S or Escape cancels) |
| Drag / wheel | Orbit / zoom |
| V / Esc → View | Cycle centred and shoulder cameras / change field of view, motion and post-processing |
| Esc → View → Graphics | Low, Medium, High or Ultra. Desktop starts on High, a phone on Low and a tablet on Medium, with post-processing off on both; a frame-rate watchdog steps down once if a device stays under about 24 fps until you pick a setting yourself. Camera and sound settings remain independent. |
| U / Escape | Hide everything that lies over the world / show it again |
| Esc → View | Toggle footsteps or enter fullscreen where supported |
| Esc → View → Music | How loud the music is, from Off to 100%. Calm tunes come and go in the villages, on the road and at sea, with long silences; a fight brings drums and horns. |
| Create character | Open it from the main menu before a new game. Hair and beard: 14 cuts of each and ten colours, the beard as his hair or in a colour of its own. Face and build: skin, eyes and four builds. Clothes: seven tunics, six pairs of trousers with their shoes, and a fur or leather mantle, one of three long cloaks or nothing over his shoulders, as they were made or in one of ten dyes. The cloaks fall over what he wears and carries, and move with the wind, your stride and your rowing pose. |
| I | Equip a spear, sword, broad axe or round shield from a new game’s bag. Select a worn item and choose one of 15 styles under Finish. Each copy keeps its own appearance in the save. |
| X / Z or click / B | Draw or stow / attack / guard. Press attack again during a stroke to chain a diagonal sword cut, overhead axe blow or high spear thrust. Press 5 to kick. B and Z together use the shield when equipped, unless a counter is ready. |
| I → Appearance | The same choices while you play, in portrait or full view. Turn the figure, then Apply or Cancel. The browser remembers one look across saves. |
| Touch screen | Tap an offer to act on it. A thumb on the left half moves (a light push walks); drag elsewhere to turn the view, pinch to zoom. Buttons: Jump, Strike, Guard (hold), Use (F), Draw (X), Bow (2), Run (toggle); Map, Bag and Journal at the top, Back closes a panel. What else you can do where you stand is written at the foot of the view, and the words are the button. Hold Strike for a heavy blow. Tap a conversation to move it on. |
| X / click | Draw or sheathe the seax when it is equipped (I opens the inventory) / stab with it (a click while sheathed draws first). The straw dummy on the course (T) is for practice; Brand, west of the trailhead, spars to three touches when you come close with the seax drawn (append #yard to start beside him). |
| M, then click | Map (drag, scroll or pinch, + − and the arrow keys move it): click the sheet to set or remove a gold marker (up to 5), or click a person (or their name under the map) to follow them; the compass strip at the top of the view shows markers, the person you follow, the active barley delivery and your smallholding with distances. |
| 2, right button, Z | Bow. At the range (#view-range) ask Ketil to "test your aim" for a six-arrow contest from the mark; arrows stay in the straw until you pull them with F. |
| T / R / H | Training course / reset to pier / return to cabin trail |
| Esc → View → Pose | Inspect or freeze a gait in place. Choose Live or close the panel to resume |
| F3 | Frame and renderer counters |
| Settings (main or pause menu) | Rebind any game key (a key in use swaps places; Esc, Tab, Enter and F-keys stay fixed), set the interface size from 85% to 150%, and turn on captions for sounds (blows, the forge, the falls, gulls, music). The browser keeps these across saves. Camera shake follows Esc → View → Camera motion. |
| Esc → Settings → Developer | Developer tools, only in `npm run dev`, in a Codespace or with `?dev` in the address, and only from the pause menu: flight, speed ×1 to ×10 for walking and flying, immortality (wolves, the bear, the draug, road raiders and the outlaw cannot wound you; Brand's bouts stay fair), silver, any item, time skips, a jump to the next market day or to the winter ice, travel to 18 places, a fight with any of the road raiders, befriend everyone, own every improvement, a finished longhouse and the hersir oath. Changes are real game state; a save keeps them. |
| O (developer) | Fly or land. In flight Space rises, C sinks and Shift is fast; you pass through anything. Landing drops you onto the ground below. |

From T, the left lane is a 22° incline, the center lane has eight steps, and the right lane is a 50° slope that should block ascent. Walk off the deck to test automatic recovery. Swimming comes later.

## Run locally
Use Node 24 and npm. Run `npm ci`, then `npm run dev` and open the printed local URL.

For a portable desktop demo, run `npm run portable` and open `dist/Northbound.html` directly in a WebGL 2 browser. This extra build inlines the traveller and bundled code only in the disposable export. The nine Ravnhavn residents stay separate files in `dist/assets/characters/` and appear when the page is served from `dist` (for example `npm run preview`); opened as a bare file the game starts without them. Use the regular build for hosting.

## Verify
```sh
npm run typecheck
npm test
npm run build
npx playwright install chromium --only-shell
npm run smoke
```
The smoke test serves the production build on port 4173. Set CHROMIUM_PATH to an installed Chromium executable to use it instead of the downloaded shell. CI uses software WebGL and uploads screenshots from test-results. Use a desktop GPU for performance measurements.

## Static deployment
Choose one path. For Git integration, connect the repository to Cloudflare Pages, use the repository root, set NODE_VERSION to 24, build with `npm run build` and publish only `dist`. Use a branch preview first. Verify the sky, water, camera and F3 panel before promoting main. No server functions or secrets are needed by the game.

Alternatively, the checks workflow can publish a verified main push to an existing Cloudflare Pages Direct Upload project. Configure GitHub Actions secrets CLOUDFLARE_API_TOKEN (Pages edit access) and CLOUDFLARE_ACCOUNT_ID, then set the repository variable NORTHBOUND_PAGES_PROJECT to the project name. Leave it unset for Git integration. Pull requests never run the publish step. See [Cloudflare CI guide](https://developers.cloudflare.com/pages/how-to/use-direct-upload-with-continuous-integration/).

## Credits

The music is Northbound's own, played by recordings from two free libraries (CC0 1.0): the [Versilian Community Sample Library](https://github.com/sgossner/VCSL) by Versilian Studios, and [VSCO 2: Community Edition](https://github.com/sgossner/VSCO-2-CE), recorded by Sam Gossner (Versilian Studios) and Simon Dalzell (Ivy Audio). Where everything else comes from is written in docs/ASSET_INTAKE.md.

## Read first
- [AGENTS.md](AGENTS.md): development rules and workflow.
- [Game design](docs/GAME_DESIGN.md): approved mechanics and proposed details.
- [Roadmap](docs/ROADMAP.md): milestones and first Codex task.
- [Architecture](docs/ARCHITECTURE.md): proposed technical foundation.
- [Asset pipeline](docs/ASSET_PIPELINE.md): modular characters, equipment and animation requirements.
- [World design](docs/WORLD_LORE.md): starting settlement and expansion.
- [AI handoff](docs/AI_HANDOFF.md): current status and next action.
- [First playable audit](docs/FIRST_PLAYABLE_AUDIT.md): acceptance checklist, evidence and gaps.
- [Economy balance](docs/ECONOMY_BALANCE.md): generated trade loops and silver per hour.
- [Soak report](docs/SOAK_REPORT.md): a year of scripted play and what it found.
- [Splitting main.ts](docs/MAIN_SPLIT.md): a proposed, step-by-step split of the composition root (PROPOSED).

All game text, code and documentation in English; communicate with the owner in Norwegian.
