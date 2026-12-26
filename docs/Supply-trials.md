# Food and water on the road

Seven starts, two ways to travel and two sets of rules give 28 unopposed journeys. All 28 reached day 96 in this sample. **Cross country** walkers made 667 handovers and found just four portable fuel items in 4,174 outdoor sites at their daily stops. They also saw 60 distinct nearest donor cars across the seven runs. That gap is why a driver stranded near a street should check **Roadside** as well as look for a can.

## Repeating the comparison

From the 3D checkout, use a Node version supported by this project. Each line below launches a separate comparison. A seven-day run is the default.

```sh
node tools/supply-trial.mjs --start farm --route home --detail
node tools/supply-trial.mjs --days 96 --json
node tools/supply-trial.mjs --days 96 --route home --skip rack --json
node tools/supply-trial.mjs --days 96 --journey "Last light" --json
node tools/supply-trial.mjs --days 96 --journey "Last light" --route home --skip rack --json
```

The starts are Farm and the Orchard, Horsetail, Fish and Ponor postcards, plus the streets of Briar and Hollow. The first five share a world seed. The script reports the seed, spawn, nonce and clock. Use comma-separated names for a smaller selection. The comparison creates in-memory snapshots and reloads them on days 1, 3, 7, 14, 21 and the final day if the survivor is alive.

* **Home** opens a post, searches nearby, signs local orders or covers a shift. The survivor tries to build a bedroll, a plot and a barrel as supplies allow. A settled camp can fish, boil water and use the rack for two surplus greens, keeping fresh food for today. A small dry reserve lets the next crop stay on the plant longer.
* **Walk** carries a dispatch towards a new stop each day, packing up a bedroll or cold hearth when possible. It keeps a failed dispatch overnight and may withdraw it and redirect the home post after a second failure.
* **Comparison switches** let a survivor decline the rack, yard work and purchased timber, automatic pack sorting, a post survey, post relocation, the curved part of a sketch or ladder exits. Use `--skip rack,yard,sort,survey,move,contour,ladder` to decline all seven. None of these changes the rules of the game itself.

## What the figures mean

Each row adds up **seven runs through the named day**, including earlier days. Food and water are points regained across logged actions, net of any losses during each action, rounded once per run. They exclude the opening supply and the contents of unclaimed containers. The snapshot includes remaining safe portions, care, salvage, other supplies, portable fuel, actions, resource use, handovers, stamps, room to carry a harvest and spoiled food. Use `--detail` to include pack contents and successful action deltas. Day records are cumulative except for today's minima, success flag and action list. Last-day values must not be added to earlier totals.

| Rules | Route | Day | km | Handovers | Food | Water | Harvested | Dried | Spoiled |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Cross country | Home | 1 | 0.83 | 7 | 0 | 0 | 0 | 0 | 0 |
| Cross country | Walk | 1 | 1.15 | 7 | 0 | 0 | 0 | 0 | 0 |
| Cross country | Home | 7 | 5.17 | 45 | 354 | 491 | 21 | 2 | 3 |
| Cross country | Walk | 7 | 16.70 | 49 | 238 | 522 | 0 | 0 | 0 |
| Cross country | Home | 96 | 27.33 | 582 | 4,909 | 7,039 | 319 | 57 | 37 |
| Cross country | Walk | 96 | 321.42 | 667 | 5,037 | 7,345 | 0 | 0 | 0 |
| Last light | Home | 1 | 0.83 | 7 | 0 | 0 | 0 | 0 | 0 |
| Last light | Walk | 1 | 1.15 | 7 | 0 | 0 | 0 | 0 | 0 |
| Last light | Home | 7 | 4.83 | 45 | 512 | 741 | 25 | 3 | 1 |
| Last light | Walk | 7 | 17.78 | 49 | 428 | 678 | 0 | 0 | 0 |
| Last light | Home | 96 | 28.37 | 578 | 7,356 | 10,539 | 487 | 80 | 14 |
| Last light | Walk | 96 | 366.42 | 664 | 7,698 | 11,273 | 0 | 0 | 0 |

### What changed at camp

At day 96, declining the rack on Cross country gave 149 spoiled units from 408 harvested portions across seven homes. With the rack and later picking, the same starts saw 37 spoiled units and 319 harvested portions. That routine also walked 4.41 km further and restored 187 more water points. On Last light the comparison was 57 versus 14 spoiled units, 443 versus 487 harvested, and 291 more water points restored. The spoilage count includes any new spoiled item in the pack, including fish. A dry portion can cost more water than a fresh one. The comparison includes differences in picking, firewood, supply visits and meal timing.

### Outdoor opportunities at day 96

| Rules | Route | Outdoor sites | Care | Supplies | Salvage | Fuel | Donor cars |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Cross country | Home | 78 | 2 | 111 | 4 | 1 | 7 |
| Cross country | Walk | 4,174 | 31 | 1,872 | 15 | 4 | 60 |
| Last light | Home | 78 | 2 | 111 | 4 | 1 | 7 |
| Last light | Walk | 4,334 | 25 | 1,903 | 16 | 6 | 42 |

At the start and end of each day the census counts each outdoor container within 60 metres once per run. Homes, player crates and drops are excluded. Donors use the Roadside locator's nearest eligible car within 180 metres, counted once per car per run. This records opportunities on loaded terrain. A search, clear path, available tin and actual transfer still matter. The trial does not syphon petrol. Safe points exclude ingredients, unsafe water and risky food. Portable fuel is separate from supplies. Outdoor stock and gathered resources overlap.

## Limits and follow-up

The simulation uses live terrain, stock, walking input at 30 Hz, reach, load, recipes, post offers, rest and temperature. Most quiet hours advance in chunks of up to 90 game minutes. Daily low readings sample the start, end and edges of logged actions. The actor can plan with advance knowledge of outside stock. Population and traffic are off. The script has no renderer, combat, injury workload or motor journey. These numbers cannot estimate a new player's chance of survival or the overall odds of finding petrol.

An early Last light run reached a steep shoulder near the Orchard route on day 86. A grid-only walk could not reach a legal post site. The route now searches along the hillside and checks every section with the same dry walking rules. The regression in `tests/ground-contour.test.mjs` starts at that precise location and covers a save during the walk at 30, 60 and 120 Hz. The current oldest-first food routine can send an entire run along a different route, so use that fixture for the stranded case.
