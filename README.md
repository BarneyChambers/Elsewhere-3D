# Elsewhere 3D

Third-person survival in [Elsewhere](https://github.com/BarneyChambers/Elsewhere), solo or in an [invite-only multiplayer world](docs/Multiplayer.md). A seed generates the world. A new survivor gets a fresh start on a street in one of its settlements. Follow a weak radio signal through the town, set up camp, or take a vehicle out beyond the last houses.

[Run locally](#run-locally) · [Underground](#underground-railways) · [Outfits](#survivor-outfits-and-collectible-costumes) · [Heritage](#heritage-buildings-and-abandoned-towns) · [Bikes](#riding-motorbikes-and-bicycles) · [Co-op](#travelling-together) · [Controls](#controls)

![The Hiker sprinting past a pizzeria](docs/screens/sprint.jpg)

| [Fight through the metro](#clear-the-line) | [Climb to Brookfield Abbey](#heritage-buildings-and-abandoned-towns) | [Ride a superbike](#riding-motorbikes-and-bicycles) |
| --- | --- | --- |
| ![Rail tunnel and a stranded works car](docs/screens/metro-car.jpg) | ![The abbey courtyard and rose window](docs/screens/heritage-church.jpg) | ![Riding a superbike past a row of shops](docs/screens/riding-superbike.jpg) |

For a persistent **Multiplayer** world, open the dedicated server, choose Exploration or Survival, then **Create world → Copy invite → Enter world**. The guest selects **Join world** and keeps the invite for future visits. Both players can build, share cars and return independently. [Multiplayer and hosting](docs/Multiplayer.md) covers controls, server setup and backup recovery.

In a solo game, **J → Team** lets you meet another survivor through a direct connection. Teammates see each other and complete rallies together. Each keeps a separate simulation and save.

[Elsewhere Wiki](docs/Wiki.md) · [Code map](CODEMAP.md) · [Atlas code map](https://github.com/BarneyChambers/Elsewhere/blob/main/CODEMAP.md) · [Geography](docs/Geography.md)

## Underground railways

![An amber service entrance in the side of a dark U12 running tunnel, marked Staff Only L-25](docs/screens/metro-l25.jpg)

Two amber lamps mark a break in the cable rack. There’s a narrow doorway between them. Follow the steps down to the disused siding and look for a red stair sign on the far side of the machinery hall. The second descent leads to the steel security door. Leave some ammunition for the way back.

| **Street** · Northwick U12 | **Platform** · Finchway U12 |
| --- | --- |
| ![Glass and steel canopy, station name, directory and stairway at Northwick](docs/screens/metro-northwick.jpg) | ![Overhead directions and screen doors at Finchway](docs/screens/metro-finchway.jpg) |

### Find a way down

In a city with a metro, follow the station sign down from the pavement. Check the board in the ticket hall, pass the gates and follow the line colour to the platform. Walk through a stranded carriage, check the luggage and follow the rails out of the station. In Survival the trains have stopped. A platform can be several flights above the one you need.

For a first walk, run `pnpm build` and `node tools/underworld-atlas.mjs`. Open `dist/Underworld.html`, search for **Woodchine** and choose **Lowthorpe**. Follow U9 for one stop, then take the **↑ Street / Exit** stairs back into the city. The [field guide](docs/Underworld.md) lists more starts. With `pnpm start` running, the links below open fresh games.

| Start | Mode | What to look for |
| --- | --- | --- |
| [Northwick](http://127.0.0.1:4173/?visit=metro-street) | Exploration | Find the stair under the barrel roof and walk from street to track. |
| [Stonview](http://127.0.0.1:4173/?visit=metro-siege) | Survival | A crowded platform. Start moving as soon as you arrive. |
| [B-07](http://127.0.0.1:4173/?visit=metro-bunker) | Survival | Between Finchway and Langview on U9. Fight through the shelter to the reserve 40 m below the tracks. |
| [L-25](http://127.0.0.1:4173/?visit=metro-lab) | Exploration | A quiet tour of the isolation chambers below U12. |

![An empty carriage at Woodchine, with grab poles, long benches and luggage in the aisle](docs/screens/metro-train.jpg)

### Clear the line

![Infected close in around the Hiker on the Northwick island platform](docs/screens/metro-outbreak.jpg)

**Survival remembers each kill.** Once an infected dies it stays dead in that world. Waiting groups cannot fill newly vacant places within 48 m of the fight on that level while any player remains within 160 m horizontally. This protection survives saving and reloading. You can take time to search a body or double back to the stairs. Noise can still draw living infected from a neighbouring room, and the next floor can have its own guards.

Northwick has 75 stations with at least 100 potential infected each, before counting the tunnels or hidden sites. Up to 250 infected can occupy the nearby railway and its branches. Street crowds have a separate allowance. Choose **Survival settings → Infected presence** for a quieter run or use **Exploration** to scout without combat.

### What lies below the tracks

On the `Halcyon` seed, Northwick has **348 stations** and **310 trackside entrances** into **155 hidden sites**. Civil defence shelters, traction power plants, laboratories, freight depots, pumping stations and military communications centres each have a second way back to the railway. The minimap reveals a site when you enter it. The standalone railway atlas can reveal them in advance.

| **Isolation chambers** · L-25 | **Shelter reserve** · B-07 |
| --- | --- |
| ![Blue isolation tanks under the red service pipes in the U12 laboratory](docs/screens/metro-lab.jpg) | ![The Hiker facing the guards in the B-07 reserve room](docs/screens/metro-reserve.jpg) |

Press **F** for the torch and **E** to open doors and inspect supplies. Check both reserve cases. **Thermal field rations** appear only at 32 or 40 m below rail level. **Trauma capsules** are exclusive to the 40 m reserves. There are 21 of those on the Northwick network. Some ticket halls also hide smaller civil defence dormitories with their own rescue and armoury cases.

## Survivor outfits and collectible costumes

[![Firefighter, medieval knight, zombie hunter, hazmat responder, inflatable T-Rex and harlequin jester in the Wardrobe studio](docs/screens/wardrobe-lineup.jpg)](docs/Outfits.md)

Start as the Hiker, Mechanic or Fisherman. Open **J → Condition → Wardrobe** to wear a preset or mix individual pieces. Try the zombie hunter’s mask with a different coat, change the fabric or dye just one boot. Your equipped gear determines protection and carrying capacity.

The [illustrated catalogue](docs/Outfits.md) shows **all 140 outfits** and lists the pieces in each. The first 120 are available immediately. To wear one of the [20 rare costumes](docs/Outfits.md#rare-costumes), search a fallen infected wearing it, take the set and choose **Wear costume** in your backpack. Keep the set with you to use its pieces.

Choose **Open in Wardrobe** to preview all 369 pieces, compare looks and watch the same face change through six stages of infection. You can also run `pnpm wardrobe` and open `dist/Wardrobe.html`. With the game server running, visit [/wardrobe](http://127.0.0.1:4173/wardrobe). See the [studio controls](docs/Wardrobe.md).

## Heritage buildings and abandoned towns

![Brookfield Abbey at sunrise above the last flight of stone steps](docs/screens/heritage-abbey.jpg)

Open **Postcards → Mainland → Water & stone** for either walk. Already in `Halcyon`? Press **N → Places → Heritage** to pick a stop on the [site plans](https://github.com/BarneyChambers/Elsewhere/blob/main/docs/Heritage.md).

| **Pilgrim Way** · Brookfield Abbey | **The last shift** · Hauty Brickworks |
| --- | --- |
| ![The rose window of Brookfield Abbey Church above the herb gardens](docs/screens/heritage-church.jpg) | ![A clay wagon on the disused tramway between the hopper and the old brickworks](docs/screens/heritage-hauty.jpg) |
| From the lodge, climb **975 steps** in 13 flights up the limestone cliff. Cross the bridge into the cloister and follow the path between the herb gardens to the rose window. A second stair leads down to the hermitage. | Follow the narrow-gauge tramway past the hopper to the clay pit. Turn back towards the water tower to find the company store and the roofless cottages of Kiln Row. Select a ruin in the atlas to see how old it is and what survives. |

On other seeds, look for monasteries on limestone towers and deserted company towns near old quarries or brickworks. Some regions have neither. In **Postcards → Outer Isles**, try **Old town → Weavers crossing** to walk the glazed bridge between workshops, or **Upstairs → An orchard on the roof** to climb to a garden above the street.

## Trails and trades

Open **J → Trades** on dry ground to gather workshop supplies. Watch a lesson beside a television or spend a field manual to unlock a trade. Search **B → Trades** for a new way to make a satchel, fit glass, store water or reuse electronics.

Try **J → Shelter** in a bedroom or near an outdoor bedroll. Monitor up to four sites as they age. In **J → Herd**, pair two fed adults in a watered pasture. Use **J → Condition** to wash and mend outdoor clothes.

**J → Add-ons** accepts a local JSON trail from **Export → Trail packs** in the atlas. Use **Example from notes** to make an editable pack with your own route and a workshop recipe. [The guide](docs/Wiki.md#trail-packs) covers the file format, activation and removal.

## Fieldwork

Start **New game → Survival** and expand **Survival settings**. Choose **After the grid** to start with household services already off. In **J → Field**, listen to the current programme and check the forecast. In **J → Skills**, preview an optional background and trait. Use **M → Field notes** to mark water, food, camps and routes.

Use **S** in the standalone atlas or **L** in 3D to check what the surrounding land can support. The atlas supplies the land survey. The survivor save owns each harvest, the remaining fish, stored food and household services. The [player guide](docs/Wiki.md#living-off-the-land) covers local controls and the clocks behind them.

Both main branches have a read-only published pair check on push and daily. It compares the published Elsewhere commit with the game's exact pin after a short grace period. Release changes together with the paired publisher. Neither standalone page contacts GitHub to start.

## Postcards

![The Postcards album with six places to try the cars](docs/screens/postcards.jpg)

Select **Postcards** at the title screen. Choose a picture, then select **Start here**. Each visit starts a separate save in the full world, with its own local inventory. **Exploration** lets you roam in peace. **Survival** adds needs, the infected, local relay objectives and changing weather. **New game** still chooses a random settlement unless you supply a location.

| On the road | Local life |
| --- | --- |
| **Motor Club** has six classics outside the pub. | **Forest watch** starts near deer with a camera and field glasses. |
| **Green Road** puts you in the Vesper S. | **The dairy** has grazing cows, greens and bottles. |
| **Tuning day** starts at Sunray in a Mistral GT. | **The Puffin** lets you camp in a caravan beside the road. |
| **Meadow Way** has a breakable fence in front of a rally car. | **Special orders** starts at Sunray Motors with a shop directory. |
| **The spare** has a low front tyre and a replacement in the boot. | **Prince Road** has a market counter and goods to sell. |
| **Briar Pass** starts with a van sliding into a guardrail. | **Lunch break** starts at a working canteen hob with ingredients. |
| **The open garage** starts beside a parked car in Wrenwall. | **Morning rush** puts you on the pavement at 8 am in Loma Alta. |
| **Through the pass** starts in an Acorn Mini on the N-297 viaduct, facing the tunnel. | **First broadcast** starts on Prince Road with ordinary supplies. Choose Survival for the rescue. |

![Twelve city stops in ten regions of Salt-1XQQGTC](docs/screens/city-walks.jpg)

The two city albums start on foot with a camera. Each photograph comes from the playable world. Press **U** in Exploration to fly above a street and **K** for Photo mode.

| City walks | Side streets |
| --- | --- |
| **Neon rain** · `lanterns` · wet shopfronts in Gaowan | **Timber row** · `gables` · the painted houses of Säveköping |
| **Blue hour** · `bluehour` · snowy apartments in Malinka | **Copper Kettle** · `bricklane` · a café on Grove Road |
| **Glass towers** · `highline` · stepped offices in Muruj al-Raml | **The red tower** · `dial` · a school clock that keeps game time |
| **Cut stone** · `arcades` · iron balconies in Louvault | **Morning bread** · `greenway` · a bakery in Banyu Tinggi |
| **Market square** · `centre` · stalls and a fountain in Govind Vihar | **Winter sun** · `winds` · shaded screens in Burj al-Raml |
| **Blue tiles** · `porcelain` · patterned paving in Canto do Campo | **Tea lane** · `spice` · the café district of Govind Vihar |

**River bends** opens the Marstead braids, oxbow and flood meadows, then the tidal Birchway Estuary. **Sea inlets** starts on a ledge above Kaldvik Fjord, the dune at Birchway Lagoon, the rock tied to shore by a tombolo or the marsh above the tidal creeks. Press **L** to inspect the terrain. In the atlas select **Places → Landforms** to compare low and high water.

**High & low** opens six places on the same seed, `Halcyon`. Start with **The hanging train** at Wickhaven. Press **E** at lift A for the underground arcade or the S1 platform. **The garden stair** starts at number 64 and **Chapel Way** at an elevated street. For a walk away from town, choose **The lost stream**, **Six channels** or **Beyond the lagoon**.

**Port & quad** adds six more Halcyon visits. Walk along the quay beside **Millham Trader**, look up at the gantries and follow the wagons to the rail shed. At **Northwick University** head for the clock, follow the covered walk or explore the library. Use **L** inside to compare routes from four gates. In the atlas, choose **Places → Infrastructure** for the plans of the port and the campus.

**Outer Isles** adds 64 starts across eight islands. Choose **Up the incline** for a working funicular, **The underground market** for Meridian’s lower streets, or **Inside the paddock** for a dairy yard. [Tour the islands](docs/Geography.md#outer-isles)

**Canyons** has six starts at Niederstadt Narrows and Banyu Raya Gorge. Walk through the slot, compare both rims in the atlas and swim across the river. Open **M** to check the trail or press **L** to measure the walls. [Read the terrain notes](docs/Geography.md#slots-and-gorges).

**Waterfalls** takes you to a cascade, a plunge, a horsetail, tiered falls, a wide curtain and a steep single drop. Start with **Granite staircase**. Press **L** near the pool to inspect the lip and foot elevations, **M** for the channel or **N → Places → Landforms** for the section view. The field guide opens the game in drag-to-look mode.

**Water & stone** starts on Yorkhead Dam, by the drainage mill, at West Gate, outside the fish market, at the foot of Pilgrim Way or beside the abandoned brickworks in Hauty. For the waterbus, choose **Exploration → Start here** at West Gate. Press **E**, pick **Weavers Steps** and select **Ride W1**. For the two historic sites use **N → Places → Heritage**.

A link such as `?postcard=wickhaven`, `?postcard=gt` or `?postcard=market&survival` opens the corresponding picture. You can still change the selection before playing. Postcards use the same seeded geography and streamed tiles as any other survivor. The starting positions, vehicles and items are curated.

## Studios and reference guides

Run `pnpm wiki` to build the searchable **Elsewhere Wiki** in `dist/Elsewhere Wiki.html`. Open it offline, or run `pnpm wiki --serve` for [the local wiki](http://127.0.0.1:4176/). It pairs player guides with sources and tests in both projects. The car, bike, item and occupation pages come from game data. The feature log and both code maps supply the implementation index. Rebuilding the production review also refreshes the wiki.

For a searchable offline map of both projects run `pnpm codemap` after installing dependencies in a recursive checkout. Open `dist/Code map.html` to explore a system, follow a change from the atlas into 3D, or look up a file, symbol or test.

**[Motor Pool](docs/Motor-pool.md)** builds and previews procedural vehicles. Run `pnpm build` and open `dist/Motor Pool.html`, or visit [/motors](http://127.0.0.1:4173/motors) on the local game server. Choose from 100 cars and commercial vehicles, 60 motorbikes and 30 bicycles. Use **Customise → Fittings → Owner history** to choose a factory finish, repairs, club colours or signs of long service. Reroll compares the fitted bodies and keeps your manual choices. Send any build straight to Exploration.

Run `pnpm build` and then `node tools/architecture-lab.mjs`. Open **dist/Architecture.html** to rotate a generated building, change its climate, search a Getty branch or save a PNG. Try AAT `300005694` from seed 0 to find a ger. Use **Overhead** at seed 439 to see a riad garden. The links underneath the filters open Getty records. Hover over a term for its scope note. The viewer runs offline.

**Visit a building** lists 21 examples in generated towns. These are separate from the single-parcel studies. Choose an address and open the atlas or the 3D exploration start. Keep all three HTML files together. The lab build checks each address against its named world, including the actual entrance, and stops if a site needs review.

For reproducible exports, run `node tools/architecture-study.mjs house.png --seed 104` or intersect Getty branches with `node tools/architecture-study.mjs house.png 300005694 300014107`. Parcel seeds describe individual designs. See [the shared schema, coverage and construction references](https://github.com/BarneyChambers/Elsewhere/blob/main/architecture/Architecture.md). The atlas pin check, integration tests and 4,096 image comparisons run in the atlas parity workflow.

## Production review

The [release assessment](docs/Production-readiness.md) and [worklist](docs/Production-backlog.json) cover 230 items across 29 disciplines. The first 221 findings use game revision `0b28c92`. Run `pnpm review` after installing dependencies to build a self-contained, searchable review in `dist/Elsewhere 3D - Production Review.html`. Filter by milestone, evidence or owner, open a work item for linked dependencies, and export a filtered CSV. **Follow-ups** shows later work against the original findings. A check mark records a personal review on this browser.

In **Feature log**, search for **Geography Halcyon** to see all 100 features from the [geography index](https://github.com/BarneyChambers/Elsewhere/blob/main/docs/Feature-map.md). **Start at Postcard** opens a playable starting point with drag-to-look enabled for that visit.

Search for **building interiors** to see the five tasks added against `aa07870` and the original access checks. Open any of these tasks and expand **Compare interiors** to see the [12-stop sample](docs/Interior-sample.json). Run `pnpm review:interiors` to measure the current generator without overwriting that baseline.

With `pnpm start` running, [start outside the five-storey clinic](http://127.0.0.1:4173/?capture=off#seed=Salt-1XQQGTC&x=13.594418&y=132.054403) in Exploration. Choose **Start game**, face the door and press **E**. For a timed camera sweep, open the [clinic benchmark](http://127.0.0.1:4173/?capture=off&benchmark=workplace&interior=clinic). The [interior handoff](docs/Architecture-handoff.md) includes more workplace tests, study views, results and remaining work.

To visit a street from the review, keep the two HTML files from `pnpm build` and `pnpm review` in the same folder. For local servers, start the game with `pnpm start` and run `pnpm review --serve` in a second terminal. The [interiors review](http://127.0.0.1:4175/#search=building+interiors&item=WLD-10) then opens postcards on port 4173.

The [outfit review](http://127.0.0.1:4175/#search=zombie+outfits&item=ART-12) includes [200 playable occupations and loot tables](docs/Zombie-outfits.json). Open any of its four tasks to filter by setting, inspect the eight super-rare encounters or export a CSV. The original audit statuses record the baseline. Follow-up notes point to the implementation.

## Run locally

The **Build** code in the lower left of the title screen identifies the game and atlas used for multiplayer. To update a clean checkout on `main`, run `git pull --ff-only`, `git submodule update --init --recursive`, `pnpm install --frozen-lockfile` and `pnpm build`. Reopen `dist/Elsewhere 3D.html` and compare the code with your teammates. The build also writes the Wardrobe and Motor Pool beside the game.

Use a desktop browser with hardware-accelerated WebGL 2, a mouse and keyboard. The build uses Node.js 22 or newer and pnpm. The processed game assets are in Git.

```sh
git clone --recurse-submodules --shallow-submodules https://github.com/BarneyChambers/Elsewhere-3D.git
cd Elsewhere-3D
pnpm install --frozen-lockfile
pnpm build
pnpm start
```

Open [localhost:4173](http://localhost:4173/). The build also writes a self-contained `dist/Elsewhere 3D.html`. For reliable local saves, play on the same browser and origin each time. A different hostname, port or local file may have separate storage.

**Utilities Way** has ten new starting points. Choose **Postcards → Power & radio** for the turbines, overhead lines, switchyard, solar farm and communications station. Choose **Service yards** for drinking water, wastewater, district heat, glasshouses and recycling. The two sides of the street join at Wrenington Avenue on Halcyon. Press **L** for the site survey and **N** for the atlas.

For the offline **High & low** tour, run `pnpm guide`. Keep `Field guide.html`, `Elsewhere.html` and `Elsewhere 3D.html` together in `dist`. Open **Field guide.html** and choose a station on S1, board W1 or start a 3D visit at any of 112 locations. The guide reads the pinned generator and checks that each Postcard is still near the right place.

If you already cloned the repository, run `git submodule update --init --recursive` to fetch the pinned world generator. `pnpm dev` watches the game source. Refresh the page after a rebuild. `pnpm lint` and `pnpm test` check the code and simulations.

Run `pnpm atlas:check` to compare the local generator with the committed pin, the staged revision and its save identity. Add `--remote` to compare the default Elsewhere branch as well. Both checks are read-only. See [shared world data](docs/Geography.md#shared-world-data) before changing the pin.

## First expedition

In **Survival settings**, choose **Cross country**, **Open roads**, **Last light** or **After the grid**. You can also set how long mains power and water last, how fast hunger and thirst build, how quickly you learn and how many infected inhabit the world. Those choices stay with your survivor.

Choose **New game** and preview the Hiker, Mechanic or Fisherman. Enter a seed, leave it random or paste an Elsewhere view link to request a particular start. Share a seed for the same geography. Share a link for the same location. Export a save for the same survivor.

- **Survival** follows a supply trail to a damaged radio relay. Pick up the marked supplies, restore the signal, defend the relay and follow the voice on the other end. Search buildings for equipment and materials. Carrying weight, exposure, thirst, hunger, energy, bleeding and infection affect the journey. After travelling over 2 km from the current signal, open **J**. **Locate signal** shows the original destination in the atlas. **Tune local relay** chooses a nearby mast until you activate one. It keeps your items and leaves already searched supplies behind. **J** lists nearby supplies you dropped or stored. If the marked cache runs out, follow the objective to the mast. Press **E** to open its service panel, then **E** again to start the broadcast. The spares stay at that mast.
- **Horde** starts with up to 250 infected in pursuit and equipment ready. Each infected gets its own pursuit speed between 20% and 99% of your healthy sprint (1.14–5.63 m/s). It keeps that pace after dark and across saves. Fatigue and injuries can cost you the lead. Clear the streets and start the next round. Fallen supplies last through the following round. If your starting point has no reachable opponents, the game looks for a dry street in the same world before the round begins. Moving during a round preserves the number of surviving opponents. The counter shows this round’s defeats.
- **Exploration** lets you walk, swim and drive without infected or lethal survival needs. Open the world atlas to travel. Try [the pickup in Wrenwall](http://localhost:4173/#seed=Hollow-18PWFT0&x=-3721091.5&y=8773036.3&z=17) or [the vault beside Kirkbridge Close](http://localhost:4173/#seed=Hollow-18PWFT0&x=-3721037.3055&y=8773145.3245&z=17) on a running local server.

### First broadcast in Wrenwall

Choose **Postcards → Local life → First broadcast → Survival**, then **Start here**. Each attempt gets a separate slot, the same wet morning on Prince Road and the standard Cross country rules. There is no field kit. Stand beside the marked letterbox and open **Tab** to take the fuse and battery. At the mast, stay within 40 metres for one minute. Keep a bottle of water for the survivor who answers.

<details>
<summary>Route and save checks for the expedition</summary>

The [automated expedition](tests/survival-expedition.test.mjs) follows Prince Road to Hill Lane. It shelters in a parked car, answers the call, exports and reopens the file, and collects the reward. Meet Vik at 19 Hill Lane, offer water and drive together to 17 Ashmouth Way. Leave something in the boot and walk to the door together to recover the pack.

For the rail leg, use the atlas to visit Monkhaven Station at east −3731786.76 and south 8774952.95. Choose the train to Fairhead at the platform. The journey advances the clock by 26 minutes. Save in Fairhead, reload and return to Ashmouth Way in the atlas. Vik, the pack and the parked car with its cargo should all be there.

Run `node --test tests/survival-expedition.test.mjs` to repeat the journey with the shipped start, game inputs and native world files. The test generates the starting neighbourhood and station sectors without a graphics device.

</details>

### Live streets

Start [in Loma Alta at the morning peak](http://localhost:4173/#seed=Briar-AFCQWT&x=11945503.376&y=6504345.685&z=18.1) in Exploration. Drivers follow the generated streets, negotiate junctions and pull into surveyed bays. Watch the signals when you cross. Press **M** and zoom in to see traffic direction, or press **N** and select **Live streets** to inspect the paused vehicles and walkers. In the standalone atlas, press **T** to compare rush hour with the same roads at night.

Survival has fewer drivers, more breakdowns and the usual roadside wrecks. Orange markers identify stranded vehicles. Refuel an abandoned car or repair a broken one before driving it. A collision transfers the car to the normal vehicle physics. The game saves recovered vehicles along with nearby traffic and queues. Horde and the performance benchmark keep their existing populations.

![Infected converging on a city street](docs/screens/horde.jpg)

## Infected in the sandbox

![A paramedic at seven stages from civilian to long-term infection](docs/screens/wardrobe-infection.jpg)

Clouded eyes, a slack jaw and curled fingers give away even a fresh infection. Watch the shoulders as a group approaches. Some stagger with one foot dragging, others pitch forward and reach. Fast runners veer around the pack, then straighten for the bite. A doorway can still funnel them. Give them room and they can come around both sides.

**Lose a pack.** Break sight at a corner, crouch and change direction. The infected search around the last place they saw or heard you. Walls muffle footsteps. A gunshot, a crash or a running engine can bring them back.

**Draw them away.** Press **Q** to call out or **Shift+G** to throw a lure when you have one. Wait for them to turn before crossing the opening. A lure can pull a visible pursuer away, but one already within 3.6 m can stay focused on you.

Close impacts from the Grouse, Warden or Falcon can knock infected off their feet. A fallen infected can get back up. A lost arm changes its reach and gait, one remaining leg forces a hobble, and losing both legs forces it to pull itself along the ground. The head can be destroyed. Fallen bodies still yield their belongings once they settle. A save remembers injuries, health and loot, while airborne fragments and stains are temporary.

**Settings → Blood effects** switches off blood spray, stains and loose fragments. The remaining silhouette, movement and hit areas still reflect the injuries.

## Windows and shelter

A hit at arm’s length or a shot can break the glass on any playable floor. A pursuing infected can also batter a pane until it gives way. Clear ground-floor windows admit one infected at a time. It takes a few seconds to climb over the sill, giving you time to move. Furniture can block a landing.

Aim at the broken opening from either side and press **E** to seal it with one piece of timber. If you have no timber, you can use door boards. Wait until the sill is clear. Press **E** on your patch to recover the material. The glass stays broken. Both shattered panes and repairs survive saving and leaving the area.

Choose **New game → Horde → Start inside at a window** or try [the shop on Kirkbridge Close](http://127.0.0.1:4173/?siege#seed=Hollow-18PWFT0&x=-3721058.57574&y=8773134.6031&z=17). Press **Start game**. The first group approaches the storefront while the rest spread across the streets outside. For a different location, remove the pin or [choose a random town](http://127.0.0.1:4173/?siege). If the area has no usable ground-floor opening, the round starts outdoors. Later waves leave the survivor where they are.

The survivor still uses doors. You can fire through a clear opening. Walls, sills and your boards give cover.

## Armoury

Press **Tab → Armoury** on foot. Search by name or category, select a row, drag the model to turn it and scroll to zoom. The first 190 entries comprise 100 firearms, 50 melee weapons, 25 explosives and throwables and 15 heavy or specialist weapons. **Originals** shows the six earlier guns. The Wayfarer sword and Orchard grenade remain available in the pack.

With **Combat kit & Armoury loans** enabled, borrow one selection at a time. A new loan replaces the last one and draws on the existing ammo pouch. Selecting a throwable assigns **G** and gives a stack of three. Without the kit, search the world and use **Equip** for weapons already in the pack. The search and model viewer are available in either mode.

Select a compatible weapon and choose an **Optic** below its preview. The model changes immediately. Iron sights, a red dot, a 4× scope and an 8× scope are available depending on the weapon. Choices are free and saved separately for each gun. Tap **Y** or the right mouse button to look through the fitted sight. The 4× glass has an open circle and the 8× has a fine graduated crosshair. Reloading lowers the scope until the weapon is ready.

Tap **Y** or the right mouse button for first person. Hold for shoulder aim or to guard with a melee weapon. Moving and sustained fire open the reticle. Crouching, taking aim and letting the weapon settle tighten it. **R** reloads and **X** frees your hands. The current loan, remaining rounds and key bindings are saved.

Hold **Shift** while aiming through any sight or over your shoulder to stop sway for up to eight seconds. Each second costs half a point of energy. Watch the eight segments above your ammo and the energy percentage alongside them. Release **Shift** early and the breath meter starts refilling right away. If you use the full eight seconds, release **Shift** and wait 3.5 seconds before holding again.

## Pockets and looting

**Tab** and **E** show the price a trader normally pays for one item. A nearby counter includes its current bonus. A dash means the item has no buyer. **Value** sorts by coins each and **Per kg** puts the best return for the weight first within each container. Select a stack in your pockets to see its resale total. A till can run out of money.

Gold marks valuables and local requests. Green marks immediate needs or extra storage compared with what you wear. Orange warns about unsafe food and water. A low resale price can still be a good find when you're hungry, hurt or short of crafting materials.

Start [next to two travel cases](http://127.0.0.1:4173/#seed=Hollow-18PWFT0&x=-3721048.69&y=8773204.64&z=17), choose Survival or Exploration and press **Tab**. Vicinity in the upper left shows reachable items grouped by source. Click to take a stack, Shift-click for one, or press **F** to collect what fits. A closed door or a different floor can put items out of reach. Look for bags, cupboards, parked cars and supplies left on the ground.

Look for **Clock market** or **Street market** on the local map in town. Zoom in for individual stalls. At a counter press **E** to search it or trade, or **Tab** to see what's within reach. The stalls carry different stock. Fill an empty bottle at the fountain, sit on benches and check the town clock from any side. Market layouts follow the open space behind the shops, leaving the surrounding buildings and streets in place.

New survivors get 12 pocket slots and a 17 kg initial limit. The optional test kit leaves three slots free in Survival. New test characters start with 360 shared ammo in Survival and Exploration, or 540 in Horde. A pouch holds 600. Existing saves retain their own supplies. Sprinting now uses one tenth of its original stamina per second on level ground and stairs. Wear the canvas satchel straight from Vicinity to gain six slots, even when every pocket is full. Cargo trousers, a field jacket and an expedition pack together bring the total to 54 slots. Horde starts with a vest. Exploration leaves camping supplies near the starting point.

Scroll below the pockets in Tab to reach the playtest rack. It holds the original five rack items and your current loan separately. With the test kit off, the same items can turn up in ordinary supplies and use regular inventory space. Older test saves gain the rack once. Discarded items stay discarded on reload.

An explosion can also hurt the survivor. The game tracks released objects across saves, including ones still in flight.

Drag between a nearby source, worn gear and pockets. Drag to the bottom of Vicinity to drop an item. Select a stack for details, or right-click to use it. Storage pieces can only come off when the remaining load fits. Older saves retain excess items in an overflow section.

## Shopping and making a home

Walk past the front gardens. Where there’s space by the gate, residents have left a book exchange, farm stand, potting bench, pair of trunks, tape table or clothes rail. Check the shelves with **Tab** or use **E** at the counter. You can leave things in them and collect them later. A house with a tape table has a different sort of clutter inside than a house with a potting bench. Roof windows, chimney pots, aerials, shallow balconies, trusses and awnings vary with the home and its street. Dormers are exterior details above the mapped storeys.

Unassigned commercial lots can host eight local businesses. Look for the painted rooftop adverts, follow the address to the main counter or go around the back to check for a delivery. For example, Sunray Motors carries spares and Night Owl Radio carries electronics. A loading shutter is a solid wall. Find the entrance on the street. Some cafés have a bench out front, and in a wide enough yard there may be a stack of luggage, a tyre stand or a crate of fruit.

**J → Shops** and **M → Local shops** show nearby locations and remember the last entrance you visited for each business. Select a distance to mark a door. The arrow cycles through other branches. Right-click a Sunray road atlas in your backpack to extend the search to 1.5 km.

| Stop | What to look for |
| --- | --- |
| Sunray Motors | A road atlas and a toolbox with a repair kit, parts and scrap. |
| Petrel Air Tours | A flight bag adds 18 slots and 10 kg. Parachute silk can become a bag or be salvaged. |
| Comet Cycle Works | A reusable bell draws infected to the spot you rang it. Unroll the tool kit to get a wrench, tape and wire. |
| Copper Kettle | Share out a biscuit tin or make a single coffee on the road with a flask, coffee and water. A fire gives you two cups. |
| Starling Photo | Mounted slides point to hidden supplies. Carry a camera and telephoto lens together to zoom down to 12 degrees. |
| Northline Freight | A leather satchel adds 12 slots and 6 kg. Unclaimed parcels contain one of nine assortments. |
| Daybreak Fruit Co. | Take an orange or risk carrying a crate of five. Unpacking preserves the expiry date. |
| Night Owl Radio | Turn a valve, wire and parts into a radio. Wind a hand generator to trade five energy for 35% torch charge. |

Walk up to a laid table. A camera beside a road map, a loaf by a set of scales or a tin by a sewing machine can be taken with **E** or from **Tab**. Taking the item leaves the rest of the scene in place. Grocers carry produce, cafés have coffee, florists have seeds and garages have vehicle supplies. Homes have sixteen different sets of interests. Placement and stock follow the seed and the address.

- **The works**. Follow the roofline to find supplies in town. Look for a street cabinet at the foot of the riser pipe. A water tower offers a tap for an empty bottle. A brick chimney marks a canteen hob for cooking. A radio mast marks a torch charger. Sawtooth factory roofs have a maintenance locker. Each service needs a clear spot on an outside wall, so some cramped sites have none.
- **Freight**. Check the loading bays beside warehouses. Read the company marks to choose a delivery to search. Use **Tab** or **E** at the short end of a sealed container. If the doors are open, walk inside to reach the crate. Look for fuel at oil drums, wire on cable reels and wood on timber skids.
- **Correspondence**. Pick up a diary, postcard, letter, ticket or set of slides and open **J → Finds**. Where there is an unsearched address nearby, the note includes a map button. Go through that door and search the main shelf for a parcel. The copy stays with you even if you sell the paper. The journal keeps 48 entries and gives priority to unresolved addresses when making room.
- **Exchange**. Look for red enamel scales on a shop cabinet. Stand beside it and use **Tab → Trade at the counter**, or press **E** to search and trade. Click a row to buy or sell one item. Each cabinet has a cash limit, one item wanted at a premium and six lines of goods. They change at midnight. Right-click coins away from the cabinet to locate exchanges in the surrounding streets.
- **Kitchen**. Open **B → Cooking**. Cooking at a lit fire or a canteen hob allows hot dishes, while sandwiches and lemonade travel well. Select an ingredient in the backpack to see how to use it. Check the effects, portions and spoilage time before filling a pack.
- **Field kit**. Right-click a compass to remember home, then mark it in **J → Finds**. With field glasses in the pack use **Shift B**, scroll to zoom, **E** to mark what you can see and **X** to lower them. A camera enables **Keep print** in **K** photo mode. Open **J → Album** to revisit up to twelve locations or remove a print. **Save photo** always exports a full-sized picture.
- **Comfort**. Carry a pocket watch and set an alarm to finish a rest early. Wear a wool scarf with a coat, use perfume or flowers for a lift, or play a cassette. A sewing tin can become twine or go into a scarf. A clinic tin unpacks into two bandages and pain relief.
- **Breakdowns**. A workshop wrench and one scrap can recover up to 14 points of condition on a stationary vehicle, up to 65%. The wrench stays in the pack. A repair kit can restore the remaining condition.

## Watching wildlife

![Two roe deer in the grass at Briar Pass](docs/screens/deer.jpg)

Look for crows on the roadside, foxes in gardens and roe deer in forest clearings. Reindeer favour cold uplands. Bats come out as the sun sets. Running, a passing car, nearby infected or a loud call can scatter a group. Crouch to get closer. The same seed, day and area determine which animals you can find. Their exact poses and paths are local to a visit.

If you have **Field glasses**, press **Shift+B** and zoom with the wheel. Centre an animal and press **E** to record its behaviour, time and position. **K** opens Photo mode at that magnification. **Keep print** also records a sighting when an animal is in focus. Open **J → Wildlife** to browse ten illustrated plates and map the last sighting. The pin marks the spot where you saw it. Animals can move away.

![Field guide with a sighting in the journal](docs/screens/field-guide.jpg)

Bring greens, carrots, apples or pears to a farm. Stand still near a calm cow, pig or sheep and use **E**. A cow fills an empty bottle with whole milk. A pig uncovers two mushrooms and loose sheep fleece gives two reels of thread. Each animal accepts one snack per game day. Your journal and feeding history travel with the save.

In **Postcards → Outer Isles → Rime ice → The high table**, you start on the snowy plateau near a reindeer herd and a red pickup. All ten species can be hit in the game. Shots follow the animal’s animated shape, including reindeer on distant snowfields. Cars and trailers can catch a crossing animal in either direction. Birds and bats can clear the roof. [Wildlife interactions](docs/Wiki.md#wildlife)

[Visit the flock](http://127.0.0.1:4173/#seed=barney&x=19231.9&y=20497.6&z=17&agl=2.15&yaw=265&pitch=-8&clock=604&sky=Clear&fov=41) in Exploration. Choose **Start game** and press **U** to land near five sheep. A hit scatters the flock. Look in **Tab → Vicinity** beside a fallen sheep for one raw steak and one reel of thread. If you already gathered its wool that day, only the steak remains.

An injured cow can scatter a herd. A fallen cow leaves two raw steaks. Cook them with potatoes and carrots for Sunday dinner. Sheep and cattle remember injuries for the day. Uncollected food can spoil while you're away.

## Road tapes

Look in car boots, on Night Owl Radio shelves and at tape exchanges outside homes. Each painted sleeve holds one of nine instrumentals. Pick a tape in the inventory or open **Shift+J**. You can play it on foot. In a car, the stereo also plays any tapes stored in that particular boot. Carry a favourite in your pack if you want to keep listening when you get out.

The journal remembers sleeves you found, even when the recording is back at camp. Move the position slider to seek. Choose **Repeat off** to stop after the final tape in your current collection, **Repeat all** to wrap or **Repeat track** for a single recording. The deck has its own level and follows the Music setting. The pause menu suspends playback. Saves include the recording, position, volume and repeat mode.

The pieces, credited to fictional in-world bands, were arranged and mixed for the game. Instrument samples are from the [Versilian Community Sample Library](https://versilian-studios.com/vcsl/) and [VSCO 2 Community Edition](https://github.com/sgossner/VSCO-2-CE). The game includes the finished MP3s. No network access, Python or audio tools are needed to play. For the optional score build, install Python with NumPy, SciPy, SoundFile and imageio-ffmpeg. Run `python tools/audio/instruments.py .cache/samples` to download the pinned CC0 takes, then `python tools/audio/tapes.py .cache/samples assets/audio/tapes` to render all nine tracks. Append a zero-based track number to render just that track.

## Travelling together

After you answer the broadcast in Survival, look for the person at the address they give you. In Exploration you can meet someone immediately in town. Try [Prince Road in Wrenwall](http://localhost:4173/#seed=Hollow-18PWFT0&x=-3721091.5&y=8773036.3&z=17) as the Hiker. Walk straight ahead for about four seconds and turn slightly right. Press **E** to talk to Vik, give him water and escort him to his pack. Open **J → Crew** to locate him or plan a route. Try the [shorter walk from Green Lane](http://localhost:4173/#seed=Hollow-18PWFT0&x=-3720925.46&y=8773078.94&z=17) for a different destination.

A companion can travel with you, wait, carry 12 kg, fight nearby infected and ride in the passenger seat. Give them a bandage if they go down. Recover their pack to unlock supplies once a day. A companion waiting at a location stays there when you travel. A follower needs to be close to join a trip. If they get separated, go back and check for closed doors.

![Two survivors in the pickup on Prince Road](docs/screens/passenger.jpg)

Try [meeting Ari on the Rye seed](http://localhost:4173/#seed=Rye&x=-3959355.630661837&y=-10468819.43841956&z=17). Walk forward, press **E** to talk and **K** after the conversation. In Photo mode, the **Frame** menu can centre a portrait on either survivor or frame both of you. Adjust **Depth blur** to soften the background.

![Ari outside a shop in the Rye world](docs/screens/ari.jpg)

## Controls

| Input | Action |
| --- | --- |
| WASD, mouse or arrow keys | Move and look around. Turn off **Settings → Capture mouse** to drag instead. Switching windows releases the cursor. |
| Shift, Z, C | Sprint, slow walk, toggle crouch. Hold Shift while crouched to sprint low. You spend stamina and make more noise than a crouch walk. |
| Space, double-tap a direction | Jump, vault a fence, climb a parked vehicle or a clear solid surface up to 1.25 m high, or dodge |
| Right mouse or Y, V | Tap to toggle first person with a ranged item, hold for shoulder view or guard with empty hands, V changes shoulders |
| Hold Shift while aiming | Hold your breath to stop sway. Release to recover. |
| E, F in a container | Interact, take all |
| Left mouse or T | Attack |
| 1–0, −, =, G | Use an assigned action. In Tab, select an item and press its slot key or drag it onto the bar. Right-click or Shift+key clears a slot. New weapon pickups fill empty slots in order. |
| X | Empty hands or last selection |
| R, Shift+R | Reload the equipped item, dress a wound |
| F, Q, Shift+G | Torch, call out, use lure |
| Tab or I, B, J | Vicinity and inventory, crafting and construction, journal |
| Shift+B with field glasses, E, K | Look through the glasses, record a sighting, photograph it |
| Shift+J, / | Open Road tapes, play or pause |
| Semicolon, apostrophe | Previous or next tape |
| M, N, L | Local map and route planning, full Elsewhere atlas, location details |
| E, O in a car | Enter or get out, open the boot when stopped |
| Shift+O in a parked car | Rest for up to two hours without burning fuel |
| W, S, A/D, Z in a car | Accelerate, brake into reverse, steer, creep |
| Space in a car | Hold the handbrake to stop, or tap during a turn for a slide |
| W + S or W + Space | Hold at low speed for a burnout. Release S or Space to launch. On a gamepad, hold both triggers or RT + A. |
| X in a car | Switch between automatic and manual |
| [ and ] in a car | Shift down or up. In manual you can also scroll |
| C, F, Q in a car | Hold to look back, toggle headlights, sound the horn |
| Shift + V | Open the Motor Book from play. Use the Cars page of the journal on foot or in a car |
| Shift + P in a car | Toggle wheel instruments. In Survival, read a driver’s handbook first |
| V, Shift + F in a car | Switch between the driver's seat and chase view, switch high beams |
| Comma, period, G in a car | Indicate left or right, flash the hazards |
| R or E after a rollover | Right the vehicle or climb out once it stops |
| T between pumps, E on foot | Stop for workshop service or collect a fuel can |
| T at rest, Shift + T at a pump | Hitch or unhitch a caravan |
| K, H, P | Photo mode, toggle HUD, show performance |
| U | Toggle noclip flight or land |
| Esc | Back or pause |

Beds and bedrolls allow up to four hours of sleep. A seated rest lasts up to 30 minutes. Hunger and thirst pause while you sleep. Eat or drink before resting if either meter is at 12% or below. Cold or infection can still wake you early. The journal records why you woke. At rest while awake, food drops by about 0.46 percentage points per game hour and water by 0.61. Exertion and hot weather increase consumption. Fishing and travel also advance the clock. A fatal trip ends at the departure point. Fishing uses bait when you cast and awards a catch only if you survive.

Try [climbing a pickup](http://127.0.0.1:4173/#seed=Hollow-18PWFT0&x=-3720931.498&y=8773088.138&z=17) or [looking down on the Briar pass](http://127.0.0.1:4173/#seed=Briar-T5MRB6&x=1356352.6&y=3167378.3&z=17&alt=1418.3&yaw=2&pitch=-23&sky=Cloudy&clock=536&level=1). The same movement checks let infected and companions clamber after you.

### Try a high-speed drive

Choose **Postcards → Outer Isles → Old town → The buried crossroads**. You start in an Acorn Mini facing the tunnel entrance in Meridian. Follow the blue stripe beneath Upper Avenue. Cross the chequered stripe at the west portal to start the clock. Stay on S1 for a 3.56 km loop with two sweeping coastal bends and a long straight past the airport. The junction below the park has exits to the terminal and the old town.

### Opening a home garage

About seven in ten home garages with enough clearance contain a drivable car. **Postcards → Mainland → On the road → The open garage** starts at an open shutter. Press **E** beside the car and drive out. [How garage parking works](docs/Wiki.md#cars-in-garages)

## Riding motorbikes and bicycles

| **Superbike** · Motor Pool seed `2` | **City bicycle** · Motor Pool seed `5` |
| --- | --- |
| ![The Hiker riding a blue and white number 37 Superbike](docs/screens/riding-superbike.jpg) | ![The Hiker pedalling a turquoise city bicycle with a front basket](docs/screens/riding-city.jpg) |

In **Survival**, look along town streets and country verges. Open the **Motor Book** with **Shift + V** to mark the nearest usable motorbike or bicycle in the loaded area. Petrol engines need fuel. Electric bikes recover some energy under braking and take spare batteries. On a bicycle, coast between climbs and sprints to recover stamina. Baskets, panniers and cargo boxes change how much loot you can carry.

In **Exploration**, build one of **60 motorbike styles** or **30 bicycles** in **Motor Pool**. Choose **Customise** to change bodywork, forks, tyres and luggage. Select a rider, spin the wheels or pedals, then choose **Ride → Open Elsewhere 3D**. In an existing game, use **Shift + V → Model guide**, paste the build code and press **Apply**. Face a clear stretch of road and choose **Spawn in front of me**.

![A selection of generated motorcycles and bicycles from Motor Pool](docs/screens/bikes.jpg)

**Picking up a bike.** Press **E** beside a fallen bike. Your rider takes the bars, lifts the frame and swings a leg over. Heavier bikes take longer. Press **E** again during the lift to let go. At a stop, **Shift + E** puts the bike on its stand. Plain **E** lets it tip over if there's room. To practise, choose **On its side** in the Model guide or scrub through **Fall & lift** in Motor Pool.

| Key | Action |
| --- | --- |
| **W** / **A** / **D** | Pedal or open the throttle / steer left / steer right |
| **Shift** | Sprint while pedalling |
| **S** / **Space** | Brake, then walk backwards if held / hold the brakes |
| **E** / **Shift + E** | Mount or dismount / park on the stand, or board another player's sidecar |
| **Q** / **F** | Bell or horn / lights |
| **V** / **C** | Switch rider and chase views / look back |
| **O** | Open luggage at rest to store items, repair, refuel or fit a battery |
| **X** / **[ ]** or mouse wheel | Toggle manual gears / shift on a geared bike |
| **Shift + P** | Check grade, lean, grip and timers |
| **Shift + V** | Model guide, saved rides and road tests |

A **Touring sidecar** or **Military sidecar** seats a companion or co-op passenger. Other bikes carry one rider and lean into turns. The Motor Book saves the start, route and personal best for each **100 m bicycle sprint** or **400 m motorbike run**. **J** tracks cycling and motorbike distances separately. See [Motor Pool](docs/Motor-pool.md) for more seeds and animated exports.

## The Motor Book

![A generated vehicle in the Motor Book](docs/screens/motor-book.jpg)

Press **Shift + V**. Under **Model guide**, select a car, open **Classifieds** and pick **Locate**. Choose a walking or driving route on the map, then close it for directions. The car button brings you back to the same listing. Check the registration when you arrive. A second car can have the same plate elsewhere.

The ads cover street parking within 1.5 km. Listings match the selected chassis and name the actual body. The local edition skips cars you have driven, those already displaced by a crash and disabled vehicles. Explore includes the listings. In Survival, find a Sunray road atlas and carry it in your pack or the current car’s open boot.

**My cars** keeps the exact cars you drive, even if you leave town. Drag the picture to turn the car, give it a nickname, star it and check condition, fuel, last location, your distance, peak speed and the contents of a boot you have opened. The odometer includes the previous owner’s mileage.

![A selection of seeded Motor Pool builds](docs/screens/motor-pool.jpg)

In **Exploration**, open **Shift + V → Model guide**. Choose a body and click the dice, enter a seed, or paste a Motor Pool code and press **Apply**. Face a clear road or dry ground and choose **Spawn in front of me**. The car drops a short distance, lands facing forward and stays in the save. It arrives with a full tank and an empty boot. Stop first if you're already driving. In free flight, press **U** to land nearby.

The [Motor Pool](docs/Motor-pool.md) builds the body from a seed. Its 100 car styles each have four profiles, with independent variations in dimensions, glazing, lighting, trim, wheels and equipment. **My cars → Motor Pool** opens a vehicle you have driven for editing. Road and off-road scores still compare the 300 mechanical variants in the original ten families. Actual speed depends on tyres, surface, fuel, luggage and condition.

Private street variants roll a factory finish separately from the body. Across 52 paints, the odds are 64% common, 23% uncommon, 9.5% rare, 3% epic and 0.5% legendary. Specialist vehicles have their own palettes. Company cars carry their employer’s markings. A garage respray covers the factory finish. Your saved car keeps its original roll.

In **Shift+V → Model guide**, **Dry road** shows the peak speed reached on a level two-kilometre run from rest. All 300 variants use the same test with factory tyres, automatic gears and an empty boot. The guide also shows the time to 100 km/h for every car that reaches it. After a physics change, run `node tools/road-ratings.mjs --write` to repeat the tests and refresh the figures.

The condition of the roads, the gear you bring and how far you need to go all influence the choice. Both 4×4s come with trail tyres. The Vesper S is scarce and has just 15 kg of boot space. Check the boot for things the previous driver left behind. A luggage rack at a Sunray service station buys extra capacity.

| Car | Character | Dry road speed (km/h) | Boot (kg) | With rack (kg) |
| --- | --- | ---: | ---: | ---: |
| Vesper S | Mid-engine sports car | 241 | 15 | 26 |
| Mistral GT | V8 fastback | 219 | 31 | 48 |
| Finch Rally | Front-wheel drive hatchback | 206 | 25 | 39 |
| Sedan | Rear-wheel drive saloon | 191 | 28 | 46 |
| Estate | Family wagon | 185 | 47 | 71 |
| Acorn Mini | Economy hatchback | 180 | 25 | 39 |
| Wildland 4×4 | Expedition wagon | 170 | 82 | 114 |
| Pickup | Open bed | 163 | 72 | 98 |
| Crown Deluxe | Two-tone cruiser | 160 | 51 | 72 |
| Karoo Scout | Short-wheelbase utility | 151 | 57 | 87 |
| Cargo van | High-roof van | 143 | 86 | 118 |

At 107 km/h the stock Acorn Mini is still in fourth under full throttle. Sixth is for the open road. Steering becomes more gradual at speed and recentres after a bend. A handbrake turn still lets the rear slide.

Weather, road surface, damage, passengers, luggage and gradient affect handling. The instrument strip reports speed, gear, surface or traction state, engine revs, fuel and condition. Slow down before accessing the boot or getting out. A vehicle repair kit restores up to 45 points of condition and reduces dents. Damage to both cars survives a save. Tyre tracks, spray and fragments fade during play.

A parking tap leaves another car in place. Hit it harder and the bumper overlap, cargo weight and mass of each vehicle determine how far they slide or spin. Displaced wrecks can hit other cars and infected. Their boot contents and climbable roofs follow their new position, even after leaving town or reloading. Up to eight unoccupied vehicles can slide at once. A hard sideways impact can tip the car onto its side or roof. The live roll simulation applies to the driven vehicle without a caravan. Parked cars and trailers stay upright. Body panels deform but remain attached.

At low speed a garden fence can stop you. Hit a timber rail, a picket fence or a hedge hard enough and individual sections give way. An impact costs momentum and condition, and can draw the infected. You and anyone following you can use the new opening. Save and return to find it in the same place. Masonry, iron and roadside guardrails stay solid.

Cars can knock over bins, newspaper boxes, supply crates, striped work barriers and hydrants. Cargo tumbles and comes to rest on nearby ground. Look for it with **Tab** where it landed. Its contents travel with it across further impacts and saves. A broken hydrant leaves a temporary jet of water. Stand near the base with an empty bottle and press **E** while water is still flowing. Rest or fast travel can run out the clock.

Metal streetlamps bend on impact and go dark. A harder strike can fold the column to the ground. The car loses speed, the lens breaks and the sound can attract infected. Posts without room to fall stay upright at an angle. Power lines, traffic signals and telegraph poles stay in place.

![Finch Rally through a garden fence on Meadow Way](docs/screens/fence.jpg)

![A van resting on its roof on Briar Pass](docs/screens/rollover.jpg)

Wait for the car to settle. Press **R** to right it or **E** to climb out. Stand beside an overturned car and press **E** to put it back on its wheels. Damage, fuel and cargo carry through recovery. Use **Shift + R** for first aid in an overturned car. The camera stays in chase view during a rollover, even if you were driving from inside.

Automatic is the default. In manual, use the amber shift light and tachometer. Lift off in a lower gear for extra engine braking. The clutch works automatically and **S** still brakes into reverse. If the next lower gear would over-rev the engine, the driver holds the current gear and shows the speed to aim for.

During driving, a standard gamepad can steer and look with the two sticks. Use RT and LT for throttle and brake, A for the handbrake, B to creep, X for the transmission, LB and RB to shift and Y for the camera. Click the left stick for the horn and hold the right stick to look back. The D-pad controls the headlights, indicators and hazards. Use the keyboard and mouse to board, leave and use menus.

Look for the winged sun on a parked caravan, or buy one at a service station for six coins and a spare part. Leave room behind the car. Stop and press **Backspace** to detach it. The original **T** shortcut still works away from pumps. Reverse slowly towards the socket with **Z** held to creep. Stop and press **T** once the coupling prompt appears. Use **Shift + T** between the pumps. The angle gauge turns red as the caravan folds towards the car. Pull forward to straighten out. The extra axle and up to 124 kg of supplies add weight, so allow more room to brake and swing wide on tight corners.

Once parked, get out and walk up to the caravan. The kitchen hatch and striped awning open where there’s room. Press **E** to open the locker, cook, sleep for four hours or mark your camp. The caravan works with or without the car. Its supplies and position stay with it if you come back in a different vehicle.

Press **M** and use the fuel pump button to find a garage within 2.1 km. Sunray, Petrel and Comet use suitable commercial parking areas on the Elsewhere map. Pull into the middle lane and stop. The pumps share a finite reserve. A can takes 44% of a tank. You can use the pumps on foot too. Check the service trolley for supplies.

The workshop draws from the boot before your pack. Restore a dented car with scrap and a spare part while the workshop still has repairs available. Make a luggage rack from two timber, two wire and one scrap to add 18 to 32 kg of storage. It affects vehicle weight and raises the centre of gravity. All-terrain tyres trade road speed for traction in snow and dirt. You can swap back to road tyres for free. Try eight colours with three paint patterns or the eight shop designs. Drag the preview to turn the car. Each site has one free coat, then charges two coins.

Commercial cars and some wrecks carry painted advertisements. A Northline van might carry mail, a Starling estate might have a telephoto lens, and a Daybreak truck carries produce. Stop and press **O** to open a drivable vehicle’s boot. Search a wreck on foot. Visiting a shop unlocks its colours and artwork at any workshop. You can also keep a vehicle’s original sign when you repaint it. Resprays leave its cargo alone.

Each model has its own [engine sound](docs/Audio.md#road-test). Lift off at high revs, dip into reverse, or switch to the cabin to hear how the sound changes. Music, weather and action levels are separate under Settings.

The wheels carry different loads when cornering, braking and climbing. Braking across the verge can pull you toward the grippier side. The steering angles and wheel speeds vary inside and outside a bend. Mud and snow collect separately on each side. Rain rinses the body, warm weather thaws ice and **Wash bodywork** at a workshop clears both for free.

From the driver's seat you can turn your head with the mouse or arrow keys. Release to look forward again. Each cabin has live instruments. Their mirrors share one wide rear view updated at a lower frame rate. Rain and snow drive the wipers. Headlights cast shadows on medium and high settings. The indicators cancel when you straighten up, and a hard crash starts twelve seconds of hazard lights.

### Tune a car and measure it

![Mistral GT with a preview of the Drift setup](docs/screens/handling.jpg)

Stop between the pumps and press **T**, or **Shift + T** with a caravan attached. Open **Handling** and try **Gravel**, **Sprint**, **Drift** or **Touring**. You can also move any of the five sliders. Short gearing improves launches at the expense of top speed. Firmer springs reduce roll while heavier damping slows rebound. Quicker steering and a looser rear make it easier to start a slide.

An empty car on road tyres runs two simulations on dry asphalt. One measures acceleration to 80 km/h. The other measures roll and slide during a 60 km/h turn with a brief handbrake pull. The amber line previews your changes and the dashed blue line shows the fitted setup. **Revert** cancels your preview. **Fit** saves the changes to this car for free. To undo a change later, choose **Factory** and fit it.

![The Motor Book keeps the best runs for each car](docs/screens/road-tests.jpg)

On the road, **Shift + P** shows current measurements. **Shift + V → My cars → Road tests** shows each vehicle’s personal bests. Pick a result to see the path on the map and plan a route back to the start. Runs are recorded even when the instruments are hidden.

* For a launch, accelerate from rest through 80 km/h.
* For a braking distance, hold the service brake from above 80 km/h to a stop.
* For a drift, start a slide and straighten up while moving. A collision, spin or jump interrupts the measurement.
* For a lap, stay on S1 and return to the west portal in either direction. The clock shows four sectors. If you set your record in the same direction, it also shows how far ahead or behind you are at each split. Leaving the road, damaging the car, reversing or reloading interrupts the lap. Completed records survive a save.

Courses, gradients, fuel, damage, loads and tyre choice vary during play. The Motor Book records actual runs and keeps the setup, date and location of each best result.

### Roadside repairs

![The Scout at Sunray with wheel instruments enabled and dice over the dashboard](docs/screens/roadside.jpg)

Check the boot with **O** when stopped. A heavy hit near a wheel can puncture it. Look for the amber wheel code, listen for the thump and watch the pressure fall with **Shift + P**. A spare replaces the worst tyre. A vehicle repair kit also fixes one flat. A full workshop repair or a new set of tyres clears all four. Swapping between sets you already own preserves existing punctures.

Carry a scissor jack and search an abandoned wreck for a spare. Each wreck has one. Check workshops, vehicle boots and parts shops for motoring supplies. You can also craft a jack or snow chains. Chains improve grip on snow and cap speed at 76 km/h. Take them off on clear roads.

Hang a charm on the mirror and switch to **V** to see it swing. Twin air horns draw infected from farther away. Wax cleans and protects a car for eight kilometres. Parts belong to the car you fitted them to. Remove them from the boot menu if you change cars.

## Interiors, weather and shelter

To report a map issue, press **M** and choose **Copy view**, or press **V** in noclip. The link carries the exact seed, camera position, direction, field of view, game time and weather. Paste it into New game to inspect the same place in Exploration. It omits survivors, altered scenery, inventory and saved progress.

The [visual review](docs/Visual-review.md) compares the original Wrenwall routes against the reference. Local terrain now samples a 16 m lattice, with a finer 2 m mesh. Village grading tapers inside the extent, rural detours cut across slopes and exposed bends have steel rails. Map coordinates and road paths are unchanged.

Local temperature and moisture affect rainfall, snow, thirst and cold exposure. Wear a coat, rest by a fire or find shelter to regain warmth. [Walk through snow on an alpine plateau](http://localhost:4173/#seed=Ember-Field&x=136000&y=1576000&z=17). The temperature in degrees Celsius is a game estimate from the map’s climate, time of day and weather.

Press **E** while standing to approach the latch and open the door. On the run, doors respond immediately. A stationary search brings your survivor to the container. Move to interrupt it.

Walk or sprint up and down stairs with the movement keys. Steer around the landing and turn onto the next flight. Infected can follow you. Point the centre of the screen at the door panel or handle and press **E**. When the door swings open, aim at its new position to close it. Looking through the doorway lets you select supplies beyond it. Stairs leave **E** free even while you're on the steps.

Try [18 Ash Street in Wrenwall](http://localhost:4173/#seed=Hollow-18PWFT0&x=-3720890.754694446&y=8773177.246682482&z=17). Open the door, take the right-hand flight and double back at the landing to reach the second floor.

| Stairwell | Second floor |
| --- | --- |
| ![Mechanic on the stairs](docs/screens/stairs.jpg) | ![Hiker searching an upstairs desk](docs/screens/upstairs.jpg) |

Check upstairs bathrooms for a working shower. With mains water and soap you can wash dirty clothing without spending bottled water. Dry it indoors or near a fire. Use cloth or linen and twine to mend worn garments.

Close doors, board them up and build walls, stashes, bedrolls, campfires, rain collectors, garden plots and snares. Food can spoil. Improve eight skills through use. At a bench, chair or sofa, press **E** to sit, **Space** to rest for 30 minutes and **E** to stand. Each vehicle has a fitted interior. Get in from beside the door to see the full animation. Accelerating or moving off on foot takes priority. The survivor's hands follow the steering wheel and the driver's head follows the turn. Press **K** to freeze a pose and orbit the cab. A vehicle's boot keeps cargo when you park. Stop beside the car to access it on foot.

| [The Mechanic](docs/screens/mechanic.jpg) | [The Fisherman](docs/screens/fisherman.jpg) |
| --- | --- |
| ![Mechanic](docs/screens/mechanic.jpg) | ![Fisherman](docs/screens/fisherman.jpg) |
| ![Sitting at a bus stop](docs/screens/rest.jpg) | ![Drinking water](docs/screens/drink.jpg) |
| ![Opening the latch](docs/screens/latch.jpg) | ![At the ferry](docs/screens/ferry.jpg) |
| ![Steering through Wrenwall](docs/screens/driver.jpg) | ![Closing in](docs/screens/chase.jpg) |
| ![Vault](docs/screens/vault.jpg) | ![Travel cases in the pickup](docs/screens/pickup.jpg) |

[Start at the water’s edge](http://localhost:4173/#seed=Ember-Field&x=136035&y=1576004&z=17) and hold W to wade and then swim.

| [Wading into deep water](docs/screens/swim.jpg) | [A sprint back through the snow](docs/screens/alpine.jpg) |
| --- | --- |
| ![Hiker swimming](docs/screens/swim.jpg) | ![Boot tracks in the snow](docs/screens/alpine.jpg) |

## Fly an aircraft

Open **M** and choose the plane symbol. Look for a **Lark 4** or **Tern Twin** on the apron at smaller airfields. **Find airliners** locates a terminal with larger aircraft such as the **Prism 70** or **Solstice 200**. In Exploration, **Travel to stand** takes you to the plane.

1. Approach the plane on foot. Aim at its body and press **E** to board.
2. Press **T** to push back and taxi to the indicated runway. Press **T** again to pause or resume. Steer with **A** and **D** when driving manually. Use **Z** to reverse.
3. Hold **W** on the runway. Move the mouse up or hold **Space** to lift off at the displayed speed. Once airborne, move left or right to bank and up or down to pitch. The amber dot shows the stick position. **R** centres it and the camera.
4. Scroll to set cruise power in flight. Hold **W** for full power or **S** to slow down. **V** changes between chase and nose views. Hold the right mouse button to look around without steering.
5. Line up with the runway, reduce speed with **S** and move the mouse down or hold **C** to descend. Centre the stick and ease the nose up before touchdown. Brake to a stop, then press **E** to exit.

**Settings → Aircraft controls** lets you reverse the pitch direction or keep the mouse for looking around. **A/D** bank in the air, and **Space/C** climb or descend. Pressing a keyboard control clears the mouse command on that axis.

| Runway 30 at Foz do Monte | Taking off in the Prism 70 |
| --- | --- |
| ![White threshold bars and landing lights](docs/screens/runway.jpg) | ![A regional jet climbing away from the runway](docs/screens/airliner.jpg) |

## Fly over your seed

Press **U** in play or choose **Noclip** in the pause menu. The camera can move through walls, roofs and terrain. Survival needs, combat and the clock pause. Your save remembers where you are in the air.

* Steer with the mouse or arrow keys. **WASD** flies in the direction you look. **R** toggles level flight so you can look down and fly forward without losing altitude.
* **Space** or **E** climbs, **C** or **Q** descends. Hold **Shift** to boost from 38 to 192 m/s. Scroll or use **+ / −** to scale your speed up to 768 m/s with boost. Hold **Z** for precise movement at 5 m/s.
* **Home** returns you to takeoff. **K** frames an aerial photo. **U** lands on a clear surface at your chosen height. Fly just above a roof, into a room or down to a specific underground platform. If that level is blocked, move a little and try again. If the landing area is still loading, press **U** again to cancel.
* Vehicles stay parked where you took off. A travelling companion meets you when you land.

![The Hiker on a Northwick rooftop after landing from noclip](docs/screens/metro-roof.jpg)

## Worlds and saves

Explore **N → Places → Landforms** on `Halcyon` to visit [Brookfield Pinnacle and the disappearing stream](docs/Geography.md#limestone-karst) or the [six tidal channels and barrier islands of Brierwood Delta](docs/Geography.md#river-deltas-and-barrier-islands).

Try **N → Places → City levels** on `Halcyon`. Choose **138 Kirkden Street** and **Travel here**. Follow the two flights through the split-level house to the raised garden, or inspect the [shared elevation model](https://github.com/BarneyChambers/Elsewhere/blob/main/docs/Elevations.md) and the map section.

At **Wickhaven**, press **E** at lift A. Visit the underground shops or take the lift up to **S1 platform**. Press **E** again and pick a stop. In Exploration, **Ride S1** follows the moving train through Northwick. Switch cameras with **V**, cycle through 1×, 3× and 6× with **R**, pause with **Esc** or finish immediately with **Space**. **Fast travel** takes the same route in one jump. [Chapel Way and the four station lifts](docs/Geography.md#city-levels) share the atlas's surveyed street heights.

The [map integration](docs/Geography.md) uses the pinned [Elsewhere submodule](Elsewhere) in both the 3D world worker and the bundled 2D viewer. The local map and atlas use the survivor's coordinates. Use **Saved games** to resume a different survivor. **Export save** in the pause menu makes a portable Elsewhere world file with a 3D progress record. **New game → Load file** accepts that file or an Elsewhere save without a survivor. Death ends the current local run.

**Save and quit** waits for a confirmed write. If saving fails, you can resume, retry or export before leaving. **Continue** checks both the local checkpoint and the saved games list for the latest revision. If another tab has the survivor open, storage is only partly readable or the browser cannot lock the save, you can open a separate copy. Close the other tab and reopen the original to continue in the same slot.

**Load file** offers to open the survivor as a separate copy. This also works for a backup exported before death. **Explore world only** starts a fresh character at the file’s map location. If the map opens but the survivor data is incompatible, you can choose to explore or cancel. Your existing survivors stay intact.

Keep a copy of the game and atlas with your exported world. Each file records its world generator version. If the game asks for a matching build, open the saved HTML from that version and use **New game → Load file**. New local saves remember their map version. If you choose **Continue** after a map update, you can play a separate copy on the new map or keep the original for the matching game version. Older local saves without a recorded version still open on the current map.

At an operating rail platform, ferry terminal or established metro tour stop in Exploration, press **E** for departures. Underground trains in Survival stay where they stopped. At a metro board, **E** opens the map. Choose a destination to see distance, travel time and arrival time. [Try the ferry crossing](http://localhost:4173/#seed=Ember-Field&x=212480.5938464&y=-146300.2535077&z=17). Passenger journeys advance the world clock and load the corresponding destination. Vehicles stay where they are parked.

## Performance

Press **P** during play to record the latest 300 frames. Reproduce a hitch, then use **Esc → Export timings**. The JSON stays on your computer. Run [the 20-second horde benchmark](http://127.0.0.1:4173/?benchmark=Ember-Field&capture=off) at a fixed window size. It reports FPS, 1% low, frame timings and crowd counts. Use **Export timings** on the results screen to keep the full run. The active count includes off-screen actors. Results depend on display refresh rate, renderer, resolution and settings. Adaptive resolution is suspended for the test. For slower machines, select **Balanced** or **Performance** in Settings. See [timings and limits](docs/Performance.md) for the comparison and how to read **P**.

The terrain worker streams 128 m sectors. Instanced cars, scenery and infected share meshes. The survivor uses blended skeletal animation with foot placement and hand adjustments. The crowd samples precomputed bone transforms on the GPU and shares navigation work. See the [art, motion and sound sources](docs/Art.md).

This is a playable single-player prototype. The animation, interior and survival systems are works in progress. Its scope is smaller than a full commercial survival simulation.
