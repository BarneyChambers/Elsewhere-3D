# Elsewhere 3D production readiness

**Recommendation • Keep this build in development. Fund and test one complete expedition before scaling content or taking a paid release candidate to market.**

The game already has a distinctive premise. An address in a generated atlas can become the street where the player starts, the house they search, the place they meet a survivor and the route they follow out of town. The strongest demonstration would show that continuity under pressure, with a large pursuing crowd, a change in weather and a save that still works after the player leaves.

The most immediate risk is **trust in the player's progress**. A recruited companion can prevent export. A valid ocean location can create a Horde round with no opponents and no victory. Several inventory and time-skip interactions disagree with the player's apparent state. Strong simulation tests coexist with these findings. The other major unknowns are sustained performance on real hardware, depth after the first objective, consistency of generated locations and the arrangements needed to deliver and maintain a paid copy.

The companion [production backlog](Production-backlog.json) contains **237 individually testable work items** across **29 categories**. Use it to assign and close work. This document explains why the work matters, what the audit actually established and which decisions should come first.

## Regional architecture · 23 December update

**In progress for Alpha.** Walk 18 real streets from **Postcards → Districts** at noon or midnight. [The neighbourhood plan](Regional-architecture.md) now connects atlas parcels to regional building families in the game. In the original Chinese city sample the tallest building had eight floors. In the wider 30-city Chinese sample we now count 429 glass offices of 20 or more floors, including 144 of at least 30.

Search **Regional architecture** in the production review for the seven P1 tasks and their updates. The original evidence remains available alongside each update. Check atlas agreement, play, saves and performance under WLD-13. In the [fourth recognition study](Regional-architecture.md#fourth-masked-study), five sessions of the same AI model made 588 correct identifications in 600 attempts. All six groups reached 90%. QA-11 remains open for a five-person playtest using fresh routes.

## Zombie outfits and loot · 15 December update

Four core P1 tasks for Alpha cover **200 different outfits**. A zombie's clothes should tell you who they used to be and what they might carry. The job changes appearance and loot only. Existing zombie abilities and health stay the same.

| Work item | How to check it |
| --- | --- |
| ART-12 · Character art | Review 200 distinct silhouettes, including doctors, police officers, chefs, office workers and mechanics. Colour swaps alone do not count. |
| INF-09 · World design | Sample workplaces, commutes and outlying neighbourhoods. Check that uniforms suit the region and stay with each zombie on return. |
| SRV-11 · Systems design | Give each outfit its own loot table. Leaving, reloading or taking part of a drop must preserve the remaining items. |
| INF-10 · Gameplay engineering | Make super-rare outfits recognisable, with a guaranteed exclusive reward for each one. |

The [outfit and loot draft](Zombie-outfits.json) groups 200 roles by setting. Open ART-12 in the production review to search by job, clothing, location or item and export a selection. Regular items refer to IDs in [the game catalogue](../src/items.js). Each table proposes one roll across three items at 50%, 35% and 15% respectively.

The draft reserves **eight of the 200** for super-rare encounters. Try one shared chance of **1 in 1,000** per newly spawned zombie in an eligible area. On success choose one locally appropriate rare role. A lighthouse keeper, for example, carries a brass scope that marks a harbour on the map. This bonus comes in addition to the ordinary roll. The rate, weights and rewards are proposals for playtesting. Outfit art and drops remain future work.

## Building interiors · 15 December update

The original 221 items include **WLD-05**, which checks access and usable routes. The five additions below address how places look and feel from inside. They are core P1 work for Alpha. The evidence comes from `aa07870`. The review counts include the new records. The original audit observations and release recommendation still refer to the builds noted below.

| ID | What a player should notice | How to review it |
| --- | --- | --- |
| WLD-10 | A studio, shared house and family flat each have a usable plan. | Walk 30 homes. Compare ten similar footprints, ignoring mirrored plans and decoration. |
| WLD-11 | The doorway tells you what a business did and where to look for supplies. | Identify 18 workplaces without signs, then walk both public and staff routes. |
| ART-09 | The architecture continues indoors. | Compare homes and workplaces across ten city styles without looking outside. |
| ART-10 | Objects tell a consistent story about the last occupants. | Walk 20 neighbouring addresses. Revisit after looting and saving. |
| ART-11 | Furniture sits on the floor, fixtures fit the room and daylight comes from real openings. | Compare 24 interiors by day and night at standing and seated heights. |

### Measuring the current rooms

The [updated sample](Interior-current.json) from `72eefd7` uses the same 12 stops. The 1,035 residential floors include nine layouts and 16 household themes. Each home has a bed or cot, a kitchen or compact cooking unit and a wash fixture. Of these, 701 have showers. The 276 remaining floors use 13 workplace layouts. Shops now have 97 non-residential floors above them. The same sample contains 38 built-in garages.

The walkability grid checks stairs and approach positions after furniture placement, accounting for reserved garage space. All 1,311 checks passed. These checks measure reachability. The walkthrough still needs to judge crowding, variety and visual clarity.

The [original 12-stop sample](Interior-sample.json) from game build `ee68cad` covers one 128 m sector at each city postcard in `Salt-1XQQGTC`. It counts a building ID once and visits every floor for which the game generates a plan, including the upper floors served by stairs. It covers 405 furnished buildings and 1,311 floor plans.

- 1,085 of 1,100 residential floors start with a shelf, bed and kitchen in the furniture list. Positions can vary. The three types measure repetition in the selection process.
- None of the sampled residential plans has a bath, toilet, shower or washbasin fitting. A kitchen sink is part of the kitchen.
- 874 of 906 upper floors are residential, including 371 of the 403 upper floors above businesses. Review where a flat fits and where the use downstairs should continue upstairs.

Run `pnpm review:interiors` to print a fresh sample without writing to either report. Compare the results alongside the walkthroughs. A reordered furniture list does not qualify as a different floor plan. These curated locations share one world seed. They do not establish how often a problem occurs across the whole world.

Search for **building interiors** in the interactive review to see the six linked records. Capture failures with the seed, camera coordinates, floor, address and build so the same room can be checked again.

## Decision at a glance

| Question | Evidence today | Next decision or proof |
| --- | --- | --- |
| Can a player already have a substantial session? | Yes. Three modes, third-person traversal, interiors, survival, a radio mission, a recruitable companion, driving, transit, maps and photo tools exist. | Observe unfamiliar players completing a whole expedition without developer assistance. |
| Is the world one-to-one with Elsewhere? | Horizontal coordinates and source identities are shared. Ground grading, inferred widths, heights, interiors, occupancy and some infrastructure are interpretations. | Publish a fidelity contract and demonstrate it against the pinned generator across a representative corpus. |
| Are 250 infected real? | Two generated settlement probes produced 250 living, alerted actors each. The shared navigation and GPU animation implementations are present. | Verify sustained pursuit, behavior, frames and actual render resolution on named target devices. |
| Can the game take care of a long-lived survivor? | Multiple local records, a checkpoint, a portable format and death handling exist. Direct probes exposed export, inventory and time-skip problems. | Fix and regress the reproduced failures, rehearse storage loss and qualify migrations and large saves. |
| Is the production presentation complete? | Illustrated branding, painted item art, rigged characters, custom shaders, procedural audio and animation tooling provide a clear base. | Approve a reference reel, playable art standard, mix, encounter variety and accessibility results across all tiers. |
| Could this build be offered for sale now? | A self-contained HTML build path exists. Fulfillment, buyer experience, release authority, rights review, hardware results and support arrangements remain unverified. | Obtain evidence from the responsible people and test the exact staged customer copy before a sale decision. |

## Audit boundary and method

This is a point-in-time engineering and production review dated **14 December 2026**. It treats premium desktop-browser single-player survival as the working product and preserves Exploration, Horde, the Elsewhere atlas and the vintage illustrated adventure direction. The target channel, price, hardware tiers, launch locales, staffing and release date are open. Proposed test thresholds below are starting points for the team to approve. The team should ratify them against named hardware and the intended offer.

- **Source.** The initial reference was game commit `ac66084`. The reviewed update is `0b28c92`, including `cb90cb9` for shared snow cover and flight links. Both use the Elsewhere submodule at `0de78731029fcacacef134b6a356c0db43033056`. The game [package](../package.json) is 0.2.0. The [generator](../Elsewhere/src/world.js) is 1.4.0 and has a separate [revision identity](../Elsewhere/src/revision.js). Later edits in the working tree are treated as work in progress until retested.
- **Isolation.** The checks used separate Git archive snapshots, the pinned generator source and vendor files, and the existing installed dependencies. On Node 24.22.3, `node --test --test-concurrency=2 tests/*.test.mjs` passed **159 of 159** on the initial reference and **170 of 170** across **25 test files** on the reviewed update, with no skipped or canceled tests. ESLint passed on `src`, `tests` and `tools` for both. This did not exercise a fresh dependency installation or the upstream project's full test suite.
- **Additional checks.** The audit inspected the game, tests, converters, build and server scripts, asset inventory, available documentation and representative checked-in screenshots. It also ran focused Node simulations for export, survival, equipment, objective state, real-world spawning and save growth. The probes below used the same code paths as the game where stated.
- **Limits.** No browser, live graphics or audio session, store account, third-party rights archive, player panel, monitoring dashboard or commercial agreement was inspected. No clean release build or real purchase was performed. A local development HTML file observed during review was about 41.7 MiB. That figure describes one file on disk and says nothing about transfer compression, actual peak memory or the eventual package.
- **Interpretation.** A source reference proves that an implementation exists. A passing test supports its stated cases. A missing document in this checkout establishes an evidence gap. External production, contractual, regulatory, platform and financial decisions remain with the responsible specialists. This assessment makes no determination of ownership, legal sufficiency, price or expected revenue.

## Use the backlog

Each record has a stable ID, category, title, status, priority, target phase, accountable discipline, source evidence, gap, acceptance test, dependency IDs and scope. Evidence follows `repository/path#symbol` where a symbol is useful. Search for the named function, class or identifier in that file. The suffix is a source lookup hint. The **35 discipline labels** can be combined under a smaller set of people.

| Classification | Count | How to use it |
| --- | ---: | --- |
| Core | 214 | Proposed work for the stated target, including 211 pre-launch records and three support activities. A decision can close by narrowing a promise and updating every affected surface. |
| Conditional | 11 | Activate only if the selected platform, distribution method, regional edition or public promise triggers it. |
| Optional | 12 | Separate expansion candidates. None is a prerequisite of core work. |

**Status describes the evidence at review time.** Partial means an implementation exists and has an identified limitation or defect (126). Gap means a needed capability, artifact or process was absent from the reviewed tree (38). Verify means implementation or external activity may already be sufficient but requires proof (41). Decision means the team needs to choose and record an approach (32). A fresh verification result belongs against the relevant build. The counts do not express a completion percentage.

**Priority governs escalation.** P0 covers release or milestone blockers (47), including five decisions, eleven verifications, eleven gaps and twenty partial implementations. P1 covers high-priority quality and production work (163). P2 covers targeted improvements or lower-risk decisions (15). P3 covers possible expansions (12). An unmet P0 blocks acceptance of the applicable milestone. A deferred P1 needs an accountable risk decision and a matching change to any customer promise. A defect capable of losing progress takes precedence over an enhancement regardless of the surrounding category.

**Phase is when evidence is due.** A late gate can require work to begin immediately. The 411 dependency links identify earlier results needed to finish particular items. They form an acyclic graph. There are no unknown IDs, later-phase prerequisites or conditional prerequisites for core work. The graph supports scheduling, while the gate review also checks every applicable commitment and unresolved defect.

| Target phase | Core | Conditional | Optional | P0 | Completion evidence |
| --- | ---: | ---: | ---: | ---: | --- |
| Foundation | 14 | 1 | 1 | 12 | Approved product and mode rules, target devices, rights inventory owner, reproducible build and initial save fix. |
| Vertical slice | 46 | 0 | 0 | 16 | One representative expedition, one controlled horde benchmark and a buyer-style first launch showing the intended quality. |
| Alpha | 105 | 8 | 10 | 5 | Committed systems and content playable together, compatible save state and no unsolved critical interactions. |
| Beta | 41 | 2 | 0 | 9 | Feature and content freeze, target-machine matrix, broad world coverage, endurance, access review and buyer operations exercised. |
| Release | 5 | 0 | 0 | 5 | Verified fulfillment copy, rollback drill, supported public claims, incident coverage and authorization. |
| Support | 3 | 0 | 1 | 0 | Triage, safe patches and post-launch quality review. Support preparation begins before release. |

## Reproduced findings

These are observable results at the named revisions. Subsequent fixes should retain regression tests and update their evidence. The test setup is deliberately small to isolate state changes. None of these counts estimates the proportion of players who encounter an issue.

| ID | Reproduction | Observed result | Required outcome |
| --- | --- | --- | --- |
| SAV-01 | In the [companion fixture](../tests/company.test.mjs), recruit, simulate 0.3 seconds with no enemy, then export a structured clone of the raw snapshot using the native writer. | Export succeeded before recruitment and failed after it. [Partner update](../src/partner.js) assigns an undefined `foe` value. The [portable writer](../Elsewhere/src/saves.js) rejects it. | Persist a well-defined, finite JSON state. Verify recruited, idle, fighting, injured, waiting and riding cases through the real writer and reader. |
| MOD-02 | Start Horde at the [ocean fixture](../tests/world.test.mjs) with seed `Harbour`, east −220384, south 5900000 and nonce 47. Generate the initial nine sectors and advance two seconds. | The player is swimming, the round size is zero and the objective says zero active. Victory requires a positive starting size. | Validate the selected location before permanently starting. Offer a supported nearby start or a clear alternative while preserving unrestricted exploration. |
| SRV-01 | Create two default [fixture worlds](../tests/fixture.mjs) with health 1, food 0 and water 0. Call `sleep(240)` in one and `advance(240)` in the other. | Sleep ended at 9.36 health. The same elapsed interval ended at zero before post-sleep healing. | Decide lethal-skip behavior and apply it consistently across rest, journeys, seating and other time advances. |
| SRV-02 | Carry one vest and one coat. Equip the vest, then drop the coat. | The vest remains in inventory, but the equipped body slot clears. | Removing a spare must preserve the item actually worn. Exercise stowing and crafting paths too. |
| SRV-03 | Set a 17 kg backpack to 25 timber and three waters. Drink one water at the default thirst level. | Inventory becomes 25 timber and two waters. The returned empty bottle is silently lost. | Evaluate the complete exchange against capacity and deliver the output or explicitly reject the action. |
| SRV-04 | Add fresh berries, transfer them to an empty storage container, advance 3,000 minutes, then retrieve them. | The original deadline was minute 3,395. Retrieval at 3,515 produced a fresh deadline of 6,395. | Define storage and stack aging. Preserve the chosen rule through all moves, skips and restores. |
| NPC-01 | Acquire the relay fuse and cell, check the mission, then consume the only cell on the torch. | Phase 1 and its installation objective remain. The battery is absent. Another battery can resolve the situation. | Expose exactly what is missing, explain how to replace it and prevent an unrecoverable objective. |

[Survival transactions](../src/survival.js), [mission and round state](../src/game.js), [Horde spawning](../src/horde.js) and the [main application](../src/main.js) are the first implementation review points. The companion case illustrates why the automated checks missed a problem. Converting a snapshot to JSON and back removes undefined properties, whereas the native writer validates the original object before encoding it. Always test the same representation used by the export action.

### A reproducible limit on long-lived saves

**SAV-07** was measured on `0b28c92`. The [generator's native format](../Elsewhere/src/saves.js) enforces an 8 MiB limit (8,388,608 bytes). On a flat `Unit` fixture, an accelerated loop cleared 250 opponents per round and left all drops uncollected. The native writer produced these results.

| Cleared rounds | Kill records | Remaining drops | Export outcome |
| ---: | ---: | ---: | --- |
| 1 | 250 | 163 | 156,679 bytes |
| 20 | 5,000 | 3,476 | 869,405 bytes |
| 100 | 25,000 | 17,313 | 3,860,124 bytes |
| 200 | 50,000 | 34,635 | 7,664,971 bytes |
| 218 | 54,500 | 37,726 | 8,349,800 bytes |
| 219 | 54,750 | 37,914 | `SAVE_TOO_LARGE`. The progress object alone was 8,389,835 bytes. |

This is a synthetic upper-pressure case. It bypasses normal combat pacing, uses the writer's default camera and does not measure IndexedDB or local-storage capacity. Real play includes looting, travel, death, different encounters and other persistent data. **The failure at round 219 depends on the accumulated state in this trace.** The observed failure establishes a need for a supported retention policy, compact representation, capacity warnings and a recovery path. The update must preserve meaningful loot, modified vehicles, player structures, cleared sites and campaign progress.

The following ES module snippet can be run from the reviewed repository root with `node --input-type=module` and standard input. It only exercises in-memory fixtures. The first check isolates the companion export. The second deliberately accelerates rounds and samples the native file size. Successful fixes should make the relevant failure disappear or replace it with the approved capacity policy.

```js
import { world, flat, advance } from './tests/fixture.mjs'
import { speak } from './src/company.js'
import { World } from './Elsewhere/src/world.js'
import { saveWorld, readWorldSave } from './Elsewhere/src/saves.js'

async function portable(g, generator) {
  const progress = structuredClone(g.snapshot())
  const text = await saveWorld(generator, { progress })
  await readWorldSave(text)
  return Buffer.byteLength(text)
}

const d = flat()
d.doors.push(
  { id: '11', name: 'Eleven', out: [0, 1], kind: 'home', p: [0, -9], y: 0 },
  { id: '12', name: 'Twelve', out: [0, 1], kind: 'home', p: [37, -29], y: 0 }
)
const crew = world({ mode: 'explore' }, d)
crew.readyAtSpawn()
advance(crew, 1.7, { w: true })
advance(crew, 0.28)
const crewWorld = new World(crew.seed)
console.log('Before recruitment', await portable(crew, crewWorld))
if (!speak(crew, 'join')) throw Error('Recruitment fixture changed')
advance(crew, 0.3)
try {
  console.log('After recruitment', await portable(crew, crewWorld))
} catch (e) {
  console.log('After recruitment', e.message)
}

const g = world({ mode: 'horde' })
g.readyAtSpawn()
const w = new World(g.seed)
for (let round = 1; round <= 225; round++) {
  if (g.enemies.length !== 250) throw Error('Round fixture changed')
  for (const z of g.enemies) g.horde.hurt(z, 300)
  advance(g, 2, {}, 30)
  if (!g.round.cleared) throw Error('Round did not finish')
  if (round === 1 || round % 20 === 0 || round >= 216) {
    try {
      console.log(round, g.stats.kills, g.drops.length, await portable(g, w))
    } catch (e) {
      console.log(round, e.code, Buffer.byteLength(JSON.stringify(g.snapshot())))
      break
    }
  }
  g.nextRound()
}
```

## The playable proof to build next

Use one expedition as a shared test for engineering, art, audio, design, QA and publishing. Choose a fixed seed and nonce for every demonstration, keep developer shortcuts disabled during the survival route and retain one additional blind start. A location link reproduces geography. A player save reproduces the survivor and accumulated changes.

1. **Acquire and start.** On a clean supported machine, open the exact privately staged customer build. Identify its version, choose a survivor, adjust text, camera and input preferences, and start without developer instructions. Deny pointer lock once. Verify that looking, interacting and pausing remain understandable.
2. **Find the street.** At a named junction compare the local map, inspector and atlas with the actual shopfront, parcel, entrance and road bearings. Check a second language and a large negative coordinate. Mark a destination, enter, climb, search and return by a different route.
3. **Make a choice under pressure.** Approach an outbreak, lose sight around a corner, use a distraction, move through a gate and shelter. Verify what every pursuing group can see or remember. Show a quiet route and a direct route. Include a missed interaction and an intentional retreat.
4. **Survive a night.** Acquire food, collect or refill water, cope with bad weather, prepare a meal and establish a camp. Move perishable items through storage. Advance time, leave the sector and return. The survivor, structures, food age, weather and local changes should agree.
5. **Resolve a story beat.** Restore the relay, complete the timed defense, follow the contact to a real address and recover the companion's pack. Repeat the missing-battery and full-pack cases. Check what motivates the next day after the reward.
6. **Travel and recover.** Drive a companion out of town, park with cargo and take a mapped service. Confirm elapsed time and who travels. Reload, revisit the parked car and verify inventory. Export with a recruited companion, close the session and restore the file on another supported profile.
7. **Check the other promises separately.** Repeat a controlled 250-actor Horde chase, including a complete round and retry. In Exploration take off, bookmark a camera view, cross a lake and a forest boundary, change weather, capture a portrait and land. Verify that mode-specific rules and saves remain isolated.

### Fixed locations for reproduction

The values below come from the [project guide](../README.md), [geography notes](Geography.md), [world tests](../tests/world.test.mjs) or the additional probes. East maps to game `x`, south maps to game `z` and vertical height maps to game `y`. A viewer URL uses `x` and `y` for the two map axes. Preserve the sign, seed spelling and fractional precision.

| Seed | East / south in metres | Why this case matters |
| --- | --- | --- |
| `Hollow-18PWFT0` | −3721091.5 / 8773036.3 | Prince Road, pickup, companion and graded street. With Horde nonce 47, the probe counted 250 living and alerted after two seconds. |
| `Hollow-18PWFT0` | −3720890.754694446 / 8773177.246682482 | 18 Ash Street, interior, stairs, camera, line of sight, saved floor and loot. |
| `Ember-Field` | 1974187.3130750821 / −6197750.317107529 | Result of an unpinned start at nonce 47 on this revision. The probe counted 250 living and alerted after two seconds. |
| `Harbour` | −220384 / 5900000 | Open ocean. Verify swimming and rejection or fallback for a mode requiring ground opponents. |
| `Ember-Field` | 136000 / 1576000 and 136035 / 1576004 | Snow coverage, footprint stability, alpine water, bank transition and thaw. |
| `Ember-Field` | 212480.5938464 / −146300.2535077 | Ferry boarding, terminal identity, elapsed needs and companion travel. |
| `Ember-Field` | 2114.5511822 / 15334.3021332 and −61810.7529003 / −120320.8400035 | Metro and rail connectivity, arrival clearance and distant travel. |
| `Rye` | −3959355.630661837 / −10468819.43841956 | Companion, dialogue, portrait and distant-coordinate rendering. |

For the three Horde observations, create an Elsewhere `World`, call [chooseSpawn](../src/spawn.js) with nonce 47 and the requested point, or null for the unpinned start. Construct a [Game](../src/game.js) in Horde mode with the returned start and seed. Generate the center tile and eight neighbors with [Land](../src/tiles.js), integrate the tiles, call `readyAtSpawn(false, Boolean(point))` and simulate two seconds at 60 updates per second with neutral input using [advance](../tests/fixture.mjs). Record round size, living count, alerted count, position and swimming state. These checks use generated geometry and simulation, without rendering or a performance clock.

### What would count as high performance

The existing [benchmark](../src/main.js) warms up for 2.6 seconds, then samples 20 seconds. The [camera sweep](../src/benchmark-camera.js) can be taken over by the player. The benchmark reports average FPS, the inverse of the mean of the slowest one percent of frame intervals, median and 95th percentile frame times, peak active count, simulation mean and render size. Adaptive scaling pauses for that test. The [crowd renderer](../src/crowd.js) separately selects actors and detail by distance and view. Neither the actor cap nor the simulation tests answer a frame-rate question.

A sensible first experiment is to propose a 60 FPS class target at a declared 1920 × 1080 internal resolution on a named recommended device, then measure whether it is achievable. A provisional pass line could be a median of five run averages of at least 59 FPS on a 60 Hz display, a 1% low of at least 45 FPS and a 95th-percentile frame interval no greater than 20 ms on every valid run. For faster displays, agree whether the claim is a stable 60 FPS or a separate 120 FPS tier. At 60 and 120 FPS the full frame intervals are respectively 16.67 and 8.33 ms. Browser scheduling and GPU work share those intervals with the game. If a tier fails, retain the evidence, fix the bottleneck or revise the supported profile transparently.

| Test | What to hold constant | What to record |
| --- | --- | --- |
| Repeatable comparison | Build, OS, browser, GPU and driver, power mode, refresh, preset, viewport, actual render pixels, seed, nonce, camera path, weather and foreground focus. | Five untouched runs, raw frame intervals, valid sample count, frame lows, tail stalls, phase timings and min/median/max counts of living and pursuing actors. Invalidate resized, hidden or manually steered samples. |
| Sustained stress | A separate 120-second chase maintaining 250 live actors on connected terrain, followed by gates, stairs, heavy weather, moving vehicles and simultaneous impacts. | Distinguish simulated, pursuing, submitted and in-frustum actors. Only claim a visible crowd size with direct frame evidence. Record path progress, stalled groups, render passes, physics load, GPU time where available and longest stalls. |
| Real play | Shipping settings including adaptive resolution. Run a cold start, settlement entry, route search, dusk interior, drive, boosted flight and landing. | Transfer and decode size, first responsive input, peak memory, internal resolution floor, shader stalls, sector queue age, input latency and missed terrain deadlines. |
| Endurance | Eight hours alternating crowds, settlement travel, save-heavy sessions, atlas and camera tools. Run a separate cycle test with 50 returns to the menu. | Track heap and graphics-resource trends after warm-up, performance drift, record growth, save time, errors, crashes, recovery and unexplained loss. |

The final acceptance decision needs a named minimum and recommended hardware matrix, stored traces and repeated results on the exact build. No FPS figure in this report is an observed rendering result.

## Where the remaining work sits

The tables below cover the entire backlog by category. The linked evidence identifies the working foundation. The final column identifies the next production outcome and representative IDs. The JSON gives a separate owner, test and prerequisites for each item.

### The game and its world

| Category | What is implemented at the reviewed revision | What production still needs |
| --- | --- | --- |
| Elsewhere parity · 8 | The [worker](../src/worker.js) and bundled atlas use a pinned generator. Zoom-19 records retain tags, holes and identity. The [inspector](../src/inspection.js) exposes geography. Flight URLs preserve camera and time. | Define spatial tolerances, handle complex layering and compare source, map, collision and navigation across seeds. **GEO-01, GEO-02, GEO-03, GEO-07.** |
| World and traversal · 11 | Streets, graded foundations, [buildings](../src/buildings.js), conditional stairwells, furnished floors, yards, roads, aerodromes and mapped landmarks exist. | Prove critical routes are reachable, distinguish regions, vary rooms and land use, and sustain wilderness play beyond roads. **WLD-02, WLD-04, WLD-05, WLD-06.** |
| Weather and ecology · 7 | [Climate](../src/climate.js) includes six sky states, moving fronts, solar and lunar cycles, wind, exposure, wetness and snow. [Ground and blades](../src/frost.js) now share a snow field. | Review the complete weather cycle in motion. Reconcile rural water, tree transitions, shelter, grade and the effects of skipping time. **ENV-01 through ENV-05.** |
| Movement and camera · 6 | Directional movement, sprint, slow walk, crouch, jump, dodge, [vault](../src/traversal.js), stairs, wading, swimming, sitting, focus and shoulder switching exist. | Check responsiveness, path clearance, cancellation, occlusion, ambiguous interaction prompts and reliable recovery after a bad landing or regenerated room. **MOV-01 through MOV-05.** |
| Vehicles and transit · 7 | Four drivable vehicle shapes, four abandoned meshes, fitted interiors, companion riding, cargo, fuel, service and [passenger journeys](../src/transit.js) exist. [Swept contact](../src/vehicle-contact.js) is implemented. | Test environmental collisions and dense impacts, distinguish handling, recover stranded cargo and verify boarding, elapsed needs and arrival under failure. **VEH-01 through VEH-06.** |
| Infected and AI · 10 | Shared navigation, obstacle sweeps, separation, sight, hearing, alert transfer, distractions, [outbreak sites](../src/outbreak.js), floor pursuit, barrier damage and Horde reinsertion exist. | Prove fair group behavior across generated bottlenecks, clarify Survival search versus forced pursuit, prevent visible reappearance and vary encounters with understandable cues. See **INF-09 and INF-10** for occupational outfits and rare encounters. **INF-01 through INF-07.** |
| Combat and feedback · 6 | [Close combat](../src/combat.js) includes a queued sequence, guard, timed counter, shove, stamina and reactions. The fictional relay ability, warnings, sound and visual feedback exist. | Tune visual timing, fairness, pressure, alternative routes, off-screen damage explanation and response under load across rigs, cameras and input methods. **CMB-01 through CMB-05.** |
| Survival and economy · 11 | [66 items and eight skills](../src/items.js), weighted carry limits, provisions, condition changes, warmth, fatigue, infection, spoilage, fishing and equipment exist. | Correct the reproduced state errors. Check scarcity, replenishment, long-term choices and skill utility. Fitness, care, foraging and combat have direct level reads. Comparable benefits for cooking, crafting, stealth and driving need demonstration or design. Check job-specific drops in **SRV-11**. **SRV-01 through SRV-08.** |
| Crafting and shelter · 7 | [33 recipes](../src/items.js) and eight placeable types support cooking, barricading, sealing, resting, stashing, collecting, gardening and slowing pursuit. | Explain placement before spending inputs, provide a coherent object lifecycle and test stacked-floor effects. Decide whether a home means maintaining a camp or extending a house. **BLD-01 through BLD-06.** |
| Companions and story · 7 | A timed relay, [three professions](../src/company.js), recruitment, a persistent companion, escort, travel, aid, combat, a 12 kg pack, daily supplies and five cycling station notes exist. | Recover from missing supplies or separated followers. Add consequences, local discoveries, character-specific reactions and meaningful goals after the first recovery. **NPC-01 through NPC-06.** |
| Modes and progression · 8 | Survival, successive Horde rounds and Exploration have separate objectives. [Noclip](../src/flight.js), map travel, photography, death, retry and local records exist. | Specify when shortcuts and assists affect a challenge. Resolve empty starts, maintain a satisfying late game, improve debriefing and make an intentional endpoint or continuing purpose clear. **MOD-01 through MOD-07.** |

### Presentation, input and access

| Category | What is implemented at the reviewed revision | What production still needs |
| --- | --- | --- |
| Art direction and assets · 12 | [Illustration and source records](Art.md), title art, five painted inventory sheets, 21 processed GLBs and 32 WebP files exist. The scenery GLB contains 44 meshes. | Approve lighting, silhouettes and a coherent material vocabulary. Address repeated faces and storefronts, scale, close-up props, equipment states and icon crops. Review outfit silhouettes in **ART-12**. **ART-01 through ART-07.** |
| Animation and physics · 7 | Three playable rigs and four crowd rigs use 24-joint skeletons. Blending, reach, gaze, feet, steering, talk poses, GPU crowd animation and [vehicle ragdolls](../src/ragdoll.js) have dedicated source and tests. | Review a motion reel and measured contact thresholds across combinations. Test body settling, crowd overlap, interruptions and restored state under load. **ANM-01 through ANM-07.** |
| Rendering and effects · 6 | [Custom render passes](../src/renderer.js) handle shadows, reflections, depth, silhouettes, room lighting, glow, rain, snow, contact effects, traces and still photography. | Establish stable night and storm readability, verify GPU shader permutations, resolve reflection and shadow discontinuities and protect captured framing. **VFX-01 through VFX-06.** |
| Audio and music · 7 | [Local Web Audio synthesis](../src/audio.js) provides panning, footsteps, effects, engine, wildlife, weather, delayed thunder and a tonal bed. Dialogue is written and animated. | Define a recognizable mix, differentiate fallback cues, account for walls and floors, retain important warnings in dense scenes and give sound groups appropriate controls. Voice acting remains optional. **AUD-01 through AUD-06.** |
| Interface and onboarding · 8 | The [menu and panels](../src/panels.js) include character previews, saves, guide, credits, inventory, crafting, journal, crew, inspection, routes, settings, travel and outcomes. | Test an unassisted first session. Improve error recovery, inventory throughput, navigation, warning priority, legibility and agreement between guide, prompts and actual rules. **UX-01 through UX-08.** |
| Controls and accessibility · 11 | [Input handling](../src/main.js) supports keyboard and mouse, arrows, drag fallback, alternate actions, sensitivity, field of view, hints and motion choices. Labeled controls, keyboard focus styles and written conversations exist. | Add configurable bindings, alternatives to timed inputs, consistent focus, readable text, contrast and equivalent audio/visual cues. Test with affected players. Controller and touch support follow the selected platform promise. **INP-01 through INP-11.** |
| Localization · 5 | The interface is in English. The [sign renderer](../src/textures.js) and atlas display generated place names in several scripts. The 3D build embeds Latin font subsets. | Ensure generated names render correctly on clean systems even for an English-only edition. Select marketed languages separately, then extract, translate and review any additional language editions. **LOC-01 through LOC-05.** |

The reviewed [street](screens/sprint.jpg), [crowd](screens/horde.jpg) and [interior](screens/upstairs.jpg) stills illustrate both strengths and the art review priorities. The ochre survivor, wet road and local lettering give a clear identity. Repeated window treatments, similar foreground infected and sparse room dressing are visible opportunities. These are judgments about selected stills, with no claim that every generated block has the same issue or that these images capture all recent revisions.

### Engineering and validation

| Category | What is implemented at the reviewed revision | What production still needs |
| --- | --- | --- |
| Saves and continuity · 10 | [IndexedDB records](../src/saves.js), a local fallback, an additional checkpoint, native checked files, world-only import and saved run selection exist. | Address raw snapshot compatibility, data validation, consistency between stores, conflicting tabs, migration, long saves, deletion and failure handling. A world-only file and unknown future survivor format need distinguishable treatment. **SAV-01 through SAV-09.** |
| Runtime and reliability · 8 | Separate generation and aerial workers, streaming, disposal, [worker error propagation](../src/files.js), visibility pause, capped simulation steps and a recoverable menu exist. | Qualify unsupported capabilities, loss of graphics context, stalled jobs, session changes, optional failures and resource cleanup. Separate durable data from transient action state. **ENG-01 through ENG-08.** |
| Performance and scale · 9 | Instancing, level-of-detail bands, shared navigation, three presets, resolution adjustment and a [repeatable camera sweep](../src/benchmark-camera.js) exist. | Measure sustained and extreme cases on actual hardware, separate simulation and render counts and prevent invalid benchmark results. **PRF-01 through PRF-09.** |
| Content pipeline · 7 | [Character](../tools/characters.mjs), [motion](../tools/retarget.mjs), [vehicle](../tools/vehicles.mjs), [gear](../tools/gear.mjs), [portrait](../tools/portraits.mjs) and [scenery](../tools/scenery.mjs) converters exist. [Model checks](../tests/models.test.mjs) cover useful geometry and rig properties. | Prove clean reconstruction from archived inputs, validate all shipped content, add authoring safeguards, enforce budgets, capture procedural failures and prevent unintended assets entering a package. **TOL-01 through TOL-06.** |
| Validation and testing · 10 | The reviewed game has 101 source files and 25 Node test files. Focused movement, actor, weather, routing and persistence checks passed. The [map project](../Elsewhere/package.json) has a separate test script. | A tracked game-level CI definition and browser runner were not found. Confirm any external checks, then cover the packaged game on real devices, seed diversity, recovery, player research, visual regressions and the actual buyer copy. **QA-01 through QA-10.** |

For map coverage, the [upstream inventory](../Elsewhere/docs/feature-inventory.json) reports 114 sampled keys and 194 observed key-value pairs across 201 windows and 87 seeds. Its source revision is `30c6cd48037a8816391eec790b77c9ea53f47053`, which differs from the pinned submodule revision. The inventory is a useful starting taxonomy. Refresh it on the selected release revision before using it as a coverage denominator. The [versioned survey](Atlas-survey.md) now replays those same 201 windows at the recorded pin, identifies the exact differences and independently checks the playable geometry. An inspectable tag, a visible surface, physical collision, a routable path and a functioning service each need their own acceptance rule.

### Commercial and operational readiness

| Category | Evidence available | Decision or external proof still needed |
| --- | --- | --- |
| Product and scope · 8 | The [project overview](../README.md) describes a playable single-player prototype and its current controls. | Approve the buyer promise, channel, audience, resources, content budget, owners and gates. Keep online features and early access on separate decisions. **PRD-01 through PRD-08.** |
| Rights and provenance · 6 | [Art and sound records](Art.md), [69 source hash entries](source-models.sha256), in-game credits and embedded notices exist. The 69 records cover 67 GLBs and two ZIP archives. | Confirm rights for game and submodule, originals and mirrors, generated art, branding, contributions, marketing use and final notices. No root license file was found for either codebase. That observation cannot determine underlying ownership. **CLR-01 through CLR-06.** |
| Build and distribution · 7 | The [build](../tools/build.mjs) bundles the viewer, worker, fonts, artwork, models and runtime into HTML. The [server](../tools/serve.mjs) binds to loopback. | Select and test a supported customer launch surface. Derive build identity from source, verify updates and stable storage origin and drill rollback. Web hosting and desktop installers have different conditional tasks. **REL-01 through REL-07.** |
| Privacy and data · 5 | The game stores records and preferences locally, exports files, sends progress to its embedded map and creates location links. A remote analytics integration was not identified in the reviewed game. | Inventory the behavior of the chosen host, store and support providers, minimize shared reports and obtain review of appropriate user explanations and controls. Optional analytics require a separate decision. **DAT-01 through DAT-05.** |
| Store and launch · 8 | Title art, selected stills, developer instructions and a version string exist. No commercial arrangement was verified. | Confirm the seller, terms of the chosen offer, applicable ratings and disclosures, staging acquisition, marketing assets, supported claims and release authority. Exercise customer delivery privately. **PUB-01 through PUB-08.** |
| Support and updates · 8 | Local diagnostics, the performance display and portable files provide starting points for reproductions. | Confirm staffing, user help, privacy-conscious diagnostics, incident drills, update and end-of-service continuity, rollback and a first post-launch review. A continuing online content service is optional. **OPS-01 through OPS-08.** |

## Suggested order of work

**Start with two parallel outcomes.** Game direction can approve PRD-01, the player promise. Persistence engineering can reproduce and close SAV-01 immediately. Inventory and sleep repros are small enough to enter the regression suite now. Next, settle launch channel, mode boundaries, world fidelity and performance targets. Start the ownership, source archive and data reviews early enough to replace anything unsuitable before art or marketing work expands.

**Require the expedition before content scale.** Use QA-01 and QA-02 to exercise a reproducible packaged build, WLD-01 and WLD-02 to guarantee viable starts, INF-01 and PRF-02 to measure an intelligent pursuing crowd, and ART-01 and AUD-01 to agree how the game should look and sound. Close PRD-05 only with a complete demonstration and player observations. Then expand the activities that people actually repeat and the places they distinguish.

**Protect the candidate.** At beta, freeze a named artifact. Record pass, fail or an authorized scope decision against each applicable item. Every record should identify the build, hardware or environment, seed, nonce, coordinates, reproduction steps, observed result, required result, linked capture or log, reviewer and date. Reopen any item whose dependencies changed. Verify the staged buyer copy, rollback and a failed-save response before the final publication decision.

**Keep expansion choices visible.** Co-op, public leaderboards, persistent regional simulation, full wildlife systems, extra transport simulation, trading networks, modular buildings, factions, account rewards, avatar editing, voice acting, mod support and ongoing community services can be worthwhile future products or additions. They become commitments only after a deliberate scope decision. A stronger local release can spend that same effort on reliable saves, legible threat behavior, distinct places, compelling survival choices, accessible interaction and dependable performance.

### Audit integrity

The [structured backlog](Production-backlog.json) was parsed and checked for the exact 12-field schema, unique identities, titles and substantive descriptions, allowed classifications, valid dependencies, cycles, phase ordering and scope boundaries. Every local evidence path and named symbol was checked for existence. The local Markdown links and backlog IDs in this document were checked against the repository and structured records. Symbol checks confirm a source lookup target. They cannot substitute for an executable test, player verdict or external approval.

This review is pinned to `0b28c92130cc126ff403f03085bb4705d724eacb`. Keep later resolutions with the revision and verification evidence that closed them, particularly for ongoing terrain, water, foliage, save and gameplay changes.
