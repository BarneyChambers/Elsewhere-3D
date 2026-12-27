# Architecture and interiors handoff

## Checkpoint for the next agent

The paired feature branch is `codex/fitted-stairs-and-interiors` in [Elsewhere](https://github.com/BarneyChambers/Elsewhere/tree/codex/fitted-stairs-and-interiors) and [Elsewhere-3D](https://github.com/BarneyChambers/Elsewhere-3D/tree/codex/fitted-stairs-and-interiors). The pre-push check detected new work on the default branches. The game topic contains the 240c757 mainline integration and its atlas pin. The paired publisher checks the named branches separately from the default branches. Fetch again before integrating another workstream.

| Build | Game source | Atlas pin | World generator |
| --- | --- | --- | --- |
| Checkpoint | [2ef2a1f](https://github.com/BarneyChambers/Elsewhere-3D/commit/2ef2a1f0b9bea62f4838fb9ba5bb795ccaa5c080) | [68fc8bf](https://github.com/BarneyChambers/Elsewhere/commit/68fc8bf241c2fcd2d392ac43092107dc954fe692) | `603b22f12707a27106df8dbcd2a438a80d494f10913fbd4e2d9ba2840aa8c435` |
| Previous release | [29c5bc1](https://github.com/BarneyChambers/Elsewhere-3D/commit/29c5bc1a7f0e6e832baab0b6931209fac40f3f2f) | [d173963](https://github.com/BarneyChambers/Elsewhere/commit/d173963a57f436831ccb4e51fe54c9b6b30c3644) | `60f97ecc2f00a3a6c60acc46faca45549a83206b381b186a22a726904fea00a4` |

The game source column identifies the tested code. A follow-up documentation commit carries this handoff and the current control audit. The previous release includes the cars, specialist workplaces, private entrances, apartments, rebuilt staircase structure, timber winders and stone spirals. Changes since that baseline include stable lighting, fewer shadow triangles, the prompt rendering fix, bathroom fit rules, mounted plumbing, laundry and working showers. A separate mainline integration took most of the bathroom and lighting changes into [36c515f](https://github.com/BarneyChambers/Elsewhere-3D/commit/36c515f) and [240c757](https://github.com/BarneyChambers/Elsewhere-3D/commit/240c757894b34a4ae52153f7a7a9b626f6b18c3a) while this milestone was under test. The game topic retains that work, including wardrobe replication and the workplace basin detail, with less geometry in shower hardware, a regression test and updated residential images. The stair and installation contracts both use version 2.

**Keep each game with its own atlas.** Changes to the world generator can invalidate a save or change its room and interaction IDs. Save migration across these releases is incomplete. Preserve the exported save and the earlier matching build. Offline files and a server have separate browser storage. Never delete browser data to switch between them.

## Play the milestone

1. Read both `AGENTS.md` files and code maps. Keep the independent atlas and game repositories side by side. Check the game submodule with `pnpm atlas:check` and `git rev-parse HEAD:Elsewhere`. Use Node 22 or later and install the locked game dependencies.
2. In the game run `pnpm build`, `node tools/interiors.mjs` and `node tools/architecture-lab.mjs`. Start a local server with `pnpm start` or open the self-contained `dist/Elsewhere 3D.html`. Keep game previews in the background and put `?capture=off` before any fragment. Local files and each host and port have separate browser storage.
3. Start with the following queries on the **game** URL. Each visit starts a separate Explore run. Use **Shift K** to switch between eye level and shoulder view. Use the normal load menu to resume an existing save. Coordinates and floor numbers are pinned so a changed site will fail its tests.
4. In `dist/Interiors.html` use **Getty AAT**, pick a term, inspect its highlighted triangles and try **Play in Explore**. The viewer labels the test plot separately from the real game address. These examples share a feature, and can have different neighbours, layouts and light. Full rooms start with highlighting off so the contents are readable.

| Game query | What to check |
| --- | --- |
| `?capture=off&visit=stair-timber` | The three-storey house in the staircase comparison. Inspect the oak treads, painted risers, rail joints, curved starting step and recessed hall table. Search the drawer and turn left on the landing. |
| `?capture=off&visit=stair-turn` or `stair-turn-down` | Four tapered treads turn a timber flight through a right angle. Walk both directions around the post. |
| `?capture=off&visit=stair-turret` or `stair-turret-down` | Descend the stone spiral. Check the stacked centre, bearing under the tread above, guard, rail and cut floor edge. |
| `?capture=off&visit=stair-aat-300003290` | Look under the open flight at its centre carriage. In the inspector, use `?aat=300003290`. |
| `?capture=off&visit=stair-clinic` | Check the nosings, landing lighting and washable surfaces in a public building. |
| `?capture=off&visit=aat-300004239` | Raised shower tray. Press **E** to run it and again to close the valve. Check the spray against the drain. |
| `?capture=off&visit=aat-300052625` | Shower bath with a pressed basin, overflow, shelf, folded curtain and filler. The shower runs. The vessel does not fill. |
| `?capture=off&visit=aat-300375078` | View the rain head and the jets. In Survival use soap to wash a dirty worn garment when the water supply is still on. |
| `?capture=off&visit=clinic` | Cabinet Médical Lorier in Louvault. The entrance faces waiting seats and consulting rooms. |
| `?capture=off&visit=aat-300002855` | Face the closed consulting room at Cabinet Médical Lorier. Press **E**, cross the threshold and aim at the recessed handle to close it. |
| `?capture=off&visit=aat-300127735` | Try the marked Studio B door at 33 Route de Charet, floor 3. Aim through the opening and then at the narrow parked leaf. Only the latter should offer a door action. |
| `?capture=off&visit=loft` and `?capture=off&visit=gallery` | Music studio over the tailor and its connected upper gallery. Check both sides of the opening and the walk back to the stair. |
| `?capture=off&visit=kitchen` and `?capture=off&visit=flat` | Shared island kitchen and private Studio B, floor 2 at 24 Rue de Neuvaumont. Operate both switches and leave through the marked doorway. |
| `?capture=off&visit=gaming` | The Blue Hour lounge. Check original prints, controllers and the light from equipment with the main lights off. |
| `?capture=off&visit=office` | Desk banks, seated clearances, filing and glass partitions on an upper floor. |
| `?capture=off&visit=aat-300422959` | Chalkboard at the School of Music in Northwick. A useful browser determinism case. |
| `?capture=off&visit=aat-300424702` | Futon on the second floor at 148 川台街道. |
| `?capture=off&visit=aat-300004071` | Studio B at 33 Route de Charet, floor 3. This is a different tenancy from the `flat` shortcut. |

The remaining named visits are `cafe`, `tailor`, `music`, `records` and `collecting`. See `src/benchmark-camera.js`. For a street approach, load `?capture=off#seed=Salt-1XQQGTC&x=13.594418&y=132.054403` in Exploration, open the door ahead with **E** and enter. The clinic lot is `p0/0/0/ward/2t~bbaaaba/lot6-2` with business tag `doctors`. It previously displayed the retail name Lorier Boutique. The original screenshot lacked a world seed, so this is a reproducible example of the reported problem.

### Try the car and clinic together

On the street approach above, select **Exploration** and **Start game**. Back up about eight metres onto clear road with **S**, keeping the clinic in view. Leave a path between the bumper and the front door. Use **Shift V → Model guide**, paste `EM1-supercar-799d12d92cb21955-255-20`, choose **Apply** and **Spawn in front of me**. Approach the yellow Vetta Cento and press **E** to drive. Reverse a short distance and hold **Space** to stop before getting out. Walk to the clinic, enter and use a consulting room. The Motor Pool test in `tests/workplaces.test.mjs` drives, parks, enters, opens the panel, refuses indoor car delivery, reloads and returns to the same car. The same build can be opened in `dist/Motor Pool.html` or at `/motors?capture=off#seed=1069&build=EM1-supercar-799d12d92cb21955-255-20` on a local game server.

A loaded tab keeps running its original code after a rebuild. Start a fresh tab at the intended local port. A stale server may return HTTP 503 if another process has replaced its packed HTML. Both the game and Motor Pool must return HTTP 200 from the same server. Do not clear browser storage to switch versions.

### Room studies

These queries belong on **Interiors.html**. A theme searches forward from a parcel seed. Record the returned seed, theme, floor and view. The viewer uses additional lights and a neutral exterior. Validate gameplay and frame timing in the game itself.

| Study query | Inspect |
| --- | --- |
| `?theme=cooking&seed=32&evening` | Hob, sink, shelving around windows, cooker hood, island, stools and pendant spacing |
| `?theme=gaming&seed=1` | Seating axis, original pixel prints, low table, controllers and daylight |
| `?theme=music&seed=23` | Mixer, speakers, guitar, chair, studio ceiling and access behind the desk |
| `?theme=office&seed=2` | Glazed enclosure, working surface, files and blinds |
| `?theme=office&seed=22&view=plan` | Desk banks, aisle widths, meeting space and stair clearance |
| `?theme=doctors&seed=7&view=plan` | Consulting rooms, circulation, reception and waiting seats |
| `?theme=pharmacy&seed=7&view=shelf` | Dispensary stock, independent of the payment counter |
| `?theme=hotel&seed=7&view=bed` | Guest room, luggage, wardrobe clearance and bedside light |
| `?theme=garage&seed=7&view=tyres` | Tyre racks and a working bay |
| `?theme=felt&seed=104` | Central hearth, roof crown, bedding and perimeter chests |

## What the tests establish

The release checks use an independent atlas checkout, the game and its pinned atlas submodule. The full run passed **780 atlas tests** and **1,735 game tests**. See [Interior-fitted.json](Interior-fitted.json) for the survey breakdown. The earlier `Interior-current.json` belongs to the WLD-10 review and retains its historical revision. The counts below describe reproducible samples. They do not estimate real-world prevalence.

| Check | Result | Limit |
| --- | --- | --- |
| Occupied floors | 405 buildings and 1,311 floors, including 1,034 home floors and 277 work floors | Loaded floors at the defined survey stops |
| Living space | 386 apartments, 255 studio apartments, 641 private switches and 1,863 private doors | Multiple households may occupy one floor |
| Work | 15 layouts including 23 clinic floors and 8 civic floors. All 122 internal work doorways passed | Use the workplace test plots to include rare business types |
| Interaction | 24,928 checks across 26 categories. No blocked approach, unreachable switch or failed action in the audit | Covers 68 stair storage controls and 1,274 shower controls, including 808 flush, 373 raised and 93 baths. They serve 840 floors with at least one shower |
| Visual regression | 4,096 architectural, 2,048 stair, 2,048 residential and 2,400 workplace image checks | These 10,592 comparisons use the deterministic rasteriser. They are separate from the real WebGL visits |
| Inspector | 196 highlighted selectors, including 60 stair selectors. All 227 playable visits passed across 66 floors in 14 neighbourhoods | A shared study can show more than one part. The additional 31 visits are stair views |
| Mesh budget | Maximum 61,958 triangles close and 15,077 at street distance in the 2,048 residential samples. The 12 × 16 m house test stayed under 24,000 with 23,626 | The separate 3,200-plot apartment stress run found 3,036 subdivided floors. Maxima were 64,858 near and 13,618 far against 65,000 and 17,000 limits |
| Changes since 240c757 | 348 residential images changed. All 348 prior images returned when only the shower fitting module was reverted in an isolated process | The other 1,700 images matched. Do not approve fresh baselines without isolating the cause |

### Live game speed and lighting

Record the route, machine, display size, render size, quality, mean FPS, 1% low, frame-time 95th percentile, draw submission and streaming waits. The comparison routes are the oak return, the timber corner, the descending stone spiral and the clinic stair. Repeat the bedroom and clinic visits if testing the cost of furniture. Run the timed camera separately from the diagnostics, test runners and scene captures.

Use the same browser, quality and resolution to compare frame times. Each timing uses the built game in a background Chromium browser. Device load, browser scheduling and display refresh affect the result. A fast average does not exclude a visible hitch. The local light figures measure the triangle count submitted to one shadow map. They are independent of total scene triangles and average frame rate.

On the oak return, ten checks at 1,360 × 840 compared the normal light pass with all available casters. The first sampled frame went from 267,825 triangles to 142,321. Across the ten samples the reduction was 46.86%. All ten matched, with a maximum one-level channel difference against the reference. When reproducing this, compare the repeated draws as well. A discrepancy in a repeated draw can indicate shader instability even when the mask is correct.

The diagnostic compares repeated draws of the same frame with and without the local shadow cut. It uses colour before the HUD and post-processing. The control run with the former shader failed four out of ten oak views. Keep texture samples outside branches that vary across neighbouring fragments. The first interaction prompt also used to incur a large one-time paint cost. The static alpha strip in `src/marquee.css` avoids repeatedly rasterising that gradient.

## Geometry, simulation and coverage

- Read [the stair construction notes](../Elsewhere/architecture/Stairs.md) and [installed interior references](../Elsewhere/architecture/Installed-interiors.md) for illustrated sources and dimensions. These are procedural game models. They do not certify a building against local construction rules.
- Preserve the connection between the pitch used for motion, the horizontal treads used for foot contact, the headroom envelope and the floor cutout. The return has a turning platform. Four wedge-shaped steps in a climbing corner need a different walking line. In the stone spiral the ends of the treads form the central shaft. A handrail, collision plane and upper guard must follow that same choice. Check both directions with an actor, an indoor pursuer and a follower. Save and reload mid-flight and test the next storey.
- `src/stair-turn.js`, `src/stair-turret.js`, `src/stair-frame.js` and `src/treads.js` build the section and supports. `src/stair-shade.js` derives contact shading from the generated triangles. `src/room-shadow.js` and `src/sector-culling.js` restrict local shadow work, with the full geometry available during changes. `src/stair-visits.js` gives stable routes into real buildings.
- The independent atlas chooses a fitting with `washroomFit`. `src/room-runs.js`, `src/shared-homes.js` and `src/apartment-fittings.js` fit it. `src/shower.js` shares dimensions, spray origins, reach checks and utility supply. `src/shower-fitting.js`, `src/interior-fixtures.js` and `src/bath-linen.js` own the static geometry. `src/shower-water.js` reuses a buffer while the water runs. The host sends the active fixture and expiry to guests. The nozzle animation is transient. The laundry record persists. Test the garment, visible costume, soap cost, blocked access through glass, floor change and utility cutoff.
- [The Getty archive](../Elsewhere/architecture/ONTOLOGY.md) stores identifiers, available scope notes and links. A missing Getty note stays empty. The compressed coverage manifest `Elsewhere/architecture/coverage.json.gz` has 59,414 concept rows, 408 implemented, 1,129 groups, 29,371 selected and unimplemented, and 28,506 outside the review. Thirteen local forms have their own entries. Coverage is partial. A drawn object alone does not prove a particular AAT concept. Its rule, geometry and tests need to agree. Use `tests/stair-witnesses.json` and `tests/installation-witnesses.json` to locate examples.

## Where to change the generator

| Change | Main path and invariant |
| --- | --- |
| Shared inputs | In the independent atlas, `src/fabric.js`, `src/stair-concepts.js`, `src/dwellings.js` and `src/installation.js` own the versioned contracts. The dwelling seed, household, local climate, settlement, year, wealth and craft guide choices on a given floor. `floorWings` and `galleryLevel` propose uses. The game accepts geometry only when it fits. |
| Routes and collision | `src/interior.js` generates the ground floor and lazy upper floors. `src/interior-space.js`, `src/floor-space.js` and `src/room-runs.js` check the actual polygon, openings, garage, stairs, oriented solid footprints and paths. World XZ is horizontal and Y is height in metres. Reserve access before later decoration. |
| Homes | `src/domestic-plan.js` fits essential uses and connected seating. `src/gallery.js` proposes an opening only when both levels accept it. `src/shared-homes.js` uses exterior piers and real glazing for extra studios. A smaller space can become a bedroom, study, library, music room or den. `src/hearth-plan.js` handles radial plans. `src/inlaid-floors.js` cuts the wet floor from the surrounding finish. |
| Equipment | `src/worktop.js`, `src/desk-objects.js`, `src/collections.js`, `src/fitted-seats.js` and `src/upholstery.js` build objects within the parent fitting and its clearance. Period, wear and activity influence office stations, electronics, bedding and collections. `roomBatch` builds one mesh per furnished floor, including the moving leaves. Keep the street approximation and close view separate. |
| Private entrances | The atlas function `pocketEntry` selects one or two leaves, a finish and a measured return. The fitter reserves the parked edge in the walking grid. Only committed partitions get colliders in `src/pocket-doors.js`. The fixed stile and head stay solid. The rest retracts with the eased travel in `src/space.js`. The installer uses `room.pockets`, separate from street addresses. |
| Door hardware and motion | `src/pocket-panels.js` draws tracks, panels and pulls. `src/renderer.js` updates only the changed ranges in the existing room buffer and preserves the original coordinates for reversal. Test the reveal with the parked door, especially along short washroom walls. The same hardware can be inspected under AAT 300002855, 300127735, 300078186 and 300423610. |
| Multiplayer and pursuit | `src/interaction.js` checks passage occupancy during closing. `src/coop-world.js`, `src/server-frame.js` and `src/shared-state.js` keep the correct floor, state and travel. Only a pursuer's navigation field can plan past a movable leaf. Movement, sight and attacks still meet its collider. See `src/floor-path.js` and `tests/pocket-doors.test.mjs`. |
| Player controls | `src/interior-services.js` places control points on the same geometry. `src/targeting.js`, `src/seating.js`, `src/game.js` and `src/room-power.js` implement taps, hobs, hearths, seats, drawers and switches. A studio has a stable wing key, letter on the HUD and its own circuit. Outages affect equipment too. `src/space.js` handles saved positions over a gallery opening or inside displaced furniture. |
| Lighting | `src/renderer.js` keys meshes on switch masks. `src/local-lights.js` budgets six secondary lights and separates tenants. The main shadow follows the active space. On a gaming floor, the light switch leaves the electronic accent lights on standby. An outage extinguishes both. |
| Visual comparison | `tools/interior-samples.js` and `tools/installed-study.mjs` reproduce fitted test plots. `tools/field-visits.mjs` discovers actual positions in generated sectors. `src/field-addresses.js` is the reviewed result. `tools/inspection-projection.js` tests depth against the room mesh. `tools/production/field-checks.js` replays each game address under Node and in a browser worker. |

### Workplaces and specialised uses

- `src/places.js` classifies the actual tenant. `src/floor-plans.js` keeps institutions on upper floors and lets many shops have housing above. `src/workplace-plan.js` dispatches to medical, food, retail, workshop and public building plans. Offices keep their desk and meeting-room solver. Post offices and banks have public counters and service areas. A small highway motel unit gets its own bed, bathroom and luggage storage.
- `src/workplace-space.js` scores perimeter runs, tries nearby and freestanding alternatives and fits rows around circulation. `src/room-runs.js` can span real window piers. `src/interior-space.js` commits complete groups only after checking the walk, previous approaches and doorways. Waiting seats need a place to stand. Hotel beds reserve the foot of the bed. A stair newel can carry a switch when all external walls are inaccessible.
- `src/medical-fittings.js`, `shop-fittings.js` and `service-fittings.js` build equipment inside the room mesh. Shared lighting, stock, joinery and material code handles street detail and the close view. Trade and search still use the address’s primary `/shelf` ID. Stock changes affect the matching display. Re-test historical saves when changing secondary storage keys.
- The nominal 4.14 × 3.91 m consulting bay follows the 16 m² module in [NHS England HBN 11-01, figure 2](https://www.england.nhs.uk/wp-content/uploads/2021/05/HBN_11-01_Final.pdf#page=25). The [FAO market layouts](https://www.fao.org/4/V8390E/V8390E08.htm) informed stall placement and circulation. The [Department for Education secondary school plan](https://assets.publishing.service.gov.uk/media/6968f9ec5fd54abe6531a7fc/SEC-DFE-XX-00-D-X-0201-Secondary_School_GA_Plan_Level_00-A-C01.pdf#page=1) illustrates teaching, specialist and service areas. These are design references for a game. Furniture dimensions, aisle clearances and reduced alternatives are gameplay choices.
- Halls, naves, galleries, refectories, lecture theatres, abandoned buildings, fish markets and hydro plant retain their specialised rules in `src/halls.js`. A small or difficult footprint can omit optional functions. The clinic supports current game actions such as searching, trading where available, resting, lighting and water. Diagnosis, staff schedules and functioning specialist machinery remain open.

## Remaining work, in priority order

1. **Finish movement at difficult turns.** Replay the same narrow stair with a companion and a second player moving in opposite directions. Try crouching, stopping to aim, changing view, dropping items and loading halfway around the post. Improve shoulder-camera and elbow clearance, hand contact with the rail, passing behaviour and how carried objects move past the newels. Keep the current foot, head and floor tests. Save the smallest failing seed, the approach direction and a pair of images before changing the section.
2. **Broaden the staircase families where the shell warrants it.** Exterior access stairs, split-level houses, irregular stone treads, curved runs with unequal landings and the transition between house and terrain need more evidence. Tie every added geometry to a surveyed example, the upper opening, head clearance, the actual stair string and a usable route. A railing variant does not count as another route. Compare across vernacular traditions and periods. Keep compact housing in the regression set.
3. **Make whole households behave consistently.** The current floor can contain genuinely separate units. Develop ownership, guest access and inventory continuity across adjacent levels and renovations. Model service risers, daylight, window privacy and extraction in the wet rooms. Bath filling, splashes, persistent damp, changing curtains, heating and draining remain open. Utility cutoff, multiplayer state and the existing cost of soap should remain consistent.
4. **Preserve saved worlds and performance.** Keep exported fixtures for every supported generator revision. Test a door mid-travel, an occupied seat, a worn costume, a switch, a landing drawer, an altered wall and a player standing over an old stair opening. Re-run timed routes on ordinary laptops, integrated graphics and a second browser. Include new camera angles in pixel and lighting checks. Separately track frame times and initial loading time.
5. **Expand regional coverage with evidence.** Choose a coherent group from the unimplemented rows, starting with ordinary housing and settlement types in underrepresented regions. Record measured examples with dates and local sources. Check cultural and environmental context before adding a rule. Keep all parents in the Getty graph, including alternative parents. Only mark the ID implemented after fitting it to a building, rendering it, recording a witness and testing it in both repositories. The current sample cannot establish global coverage or real-world frequency.

## Reproduce and release

In the independent atlas checkout, run

```sh
node tools/build.mjs
node tools/check.cjs tests/fabric.test.js tests/dwellings.test.js
python architecture/test_aat.py
node tools/fabric-coverage.mjs
node tools/codemap.mjs
```

In the game, after installing dependencies and building the paired revision, run

```sh
pnpm test tests/stair-construction.test.mjs tests/stair-pixels.test.mjs tests/stair-play.test.mjs tests/stair-inspection.test.mjs tests/shower.test.mjs
pnpm test tests/lighting-replay.test.mjs tests/sector-culling.test.mjs
pnpm test tests/workplaces.test.mjs tests/coach-world.test.mjs tests/pocket-doors.test.mjs
pnpm test tests/indoor-actions.test.mjs tests/shared-homes.test.mjs tests/gallery.test.mjs tests/flight-rooms.test.mjs
pnpm test tests/installed-geometry.test.mjs tests/field-visits.test.mjs tests/fixture-lighting.test.mjs
pnpm test tests/architecture-integration.test.mjs tests/architecture-pixels.test.mjs
pnpm review:interiors
node tools/production/residential-stress.mjs 24000 0
node tools/production/residential-stress.mjs 3072 55000 --blocks
node tools/production/browser-interiors.mjs
node tools/build.mjs --lighting-check
pnpm lint
pnpm test
pnpm codemap:check
```

Open `dist/Interior-checks.html` in a browser for the cross-runtime checks. Open `dist/Light-checks.html?benchmark=interior&capture=off&interior=stair-timber` on High for the shadow comparison. Use `stair-turn`, `stair-turret` and `stair-clinic` as additional cases. For real timings open the normal game with `?benchmark=interior&capture=off&interior=stair-timber`. Diagnostic readbacks distort performance. Keep diagnostic and timed runs separate.

### Publishing this pair

The feature branch name is `codex/fitted-stairs-and-interiors` in **both** repositories. From clean sibling checkouts fetch both remotes, inspect incoming changes and verify the pins before and after integration. Use `git submodule update --init --recursive` in the fresh game checkout. For shared changes, commit the independent atlas and regenerated identity first. Run `node tools/pair.mjs --stage` in that checkout, test the staged game and commit the exact pin. Rebuild both code maps. Keep local modifications safe.

Run the following in the independent atlas. Verify the named branches while they are checked out. Use the final command to verify the default branches when checking out this release on main.

```sh
node tools/pair.mjs
node tools/publish-pair.mjs --topic
node tools/pair.mjs --remote --topic
node tools/pair.mjs --remote
```

The second command rehearses a publication. A future authorised topic push also needs `--push` on that command. If the default branches advance, inspect the differences, integrate on the topic and repeat the affected tests. Preserve a normal fast-forward history on the remote. Use the default publisher only when authorised to merge, after a fresh fetch and comparison against both origin tips. Then verify the default game pin with `pnpm atlas:check --remote`.
