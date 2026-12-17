# Architecture and interiors handoff

## Start here

**This checkpoint runs in Explore.** The game generates an occupied floor on site, including workplaces, homes above shops, double-height conversions and additional studios. The inspection tools can identify individual pieces in the mesh and take you to real examples. Private rooms now have sliding doors that the player can operate from either side. The next work is to make circulation, ownership, stock and service runs coherent across households.

Game `60c8e4d` combines the sliding entrances (`0a7a5b8`) and Motor Pool (`7d99363`) on main. The paired atlas pin is `cbeda2209a8a0ab5995d67f97a7749617dbd96e7` and the shared generator ID is `2939a38d7197d6cea32de48f01ab40833487e8f853000b13a3aed0515ca6e25d`. For older saves keep the paired builds together. The previous residential release used game `beca5a6` and atlas `80fd0bc`. The earlier clinic release used game `3771ece` and atlas `5ae9804`. A new generator revision can change a room, an interaction target or the eligibility of a save for loading. This checkpoint does not migrate all old saves.

1. Read both `AGENTS.md` files and code maps. Keep the independent atlas and game repositories side by side. Check the game submodule with `pnpm atlas:check` and `git rev-parse HEAD:Elsewhere`. Use Node 22 or later and install the locked game dependencies.
2. In the game run `pnpm build`, `node tools/interiors.mjs` and `node tools/architecture-lab.mjs`. Start a local server with `pnpm start` or open the self-contained `dist/Elsewhere 3D.html`. Keep game previews in the background and put `?capture=off` before any fragment. Local files and each host and port have separate browser storage.
3. Start with the following queries on the **game** URL. Each visit starts a separate Explore run. Use **Shift K** to switch between eye level and shoulder view. Use the normal load menu to resume an existing save. Coordinates and floor numbers are pinned so a changed site will fail its tests.
4. In `dist/Interiors.html` use **Getty AAT**, pick a term, inspect its highlighted triangles and try **Play in Explore**. The viewer labels the test plot separately from the real game address. These examples share a feature, and can have different neighbours, layouts and light. Full rooms start with highlighting off so the contents are readable.

| Game query | What to check |
| --- | --- |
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

| Sample | Checks and limitations |
| --- | --- |
| 12 postcard starts | 405 unique buildings and 1,311 floors including 906 upper storeys. The 1,035 home floors include 306 above shops. All had sleep, washing and cooking fixtures. All 276 workplaces used fitted plans, including 23 clinical floors. All 131 internal workplace doorways were reachable. The sample contained no special halls. |
| Extra rooms | 504 rooms fitted on the postcard floors. These comprised 179 studios, 120 guest rooms, 63 private studies, 62 libraries, 58 dens and 22 music rooms. All 683 additional entrance and washroom openings were reachable on the walking grid. On 72 additional large plots, 107 studios used 59 distinct widths to the nearest centimetre and four combinations of sleeping wall and lounge or work area. |
| Real controls | 20,451 checks passed. The 15,331 fixture checks include 1,329 sinks, 1,329 hobs, 179 studio switches, 1,508 seated desks and their 1,508 drawer targets. The survey places the character at computed approaches. Separate input tests walk in from Rua do Porto, climb, operate a switch, draw water, reload and leave, and walk between B and C, search the second fridge, sit at the desk and return to B after a reload. |
| Operable panels | The remaining 5,120 checks cover both sides of 2,212 single doors and 348 telescopic pairs. Each approach tests the prompt, blocked crossing, open crossing, parked pull and closing action. Additional tests cover a mid-slide reversal, saved positions, co-op obstruction, authoritative timing and an infected actor pursuing the player from C through B’s door. |
| Stress plots | On 24,000 plots starting at seed 0, the sweep checked 29,542 residential floors including narrow plots, cut corners, central light wells and homes over shops. A second run of 3,072 dense blocks from seed 55000 checked 12,263 floors, including 8,830 studios. The two sweeps found no missing essential fixtures, disconnected stairs or inaccessible tested controls. The main household and each fitted studio are checked separately. The plots include 75,029 single sliding entrances and 12,842 telescopic pairs. These are deterministic samples. |
| Visual baselines | 4,096 building renders, 2,048 residential cutaways and 2,400 workplace cutaways. Compared with `beca5a6`, 1,784 home sections and 983 workplace sections changed. Of these, three homes and one dental practice also changed fitted furniture to preserve clearance. Each retained the essential fitting types checked in the earlier floor. These comparisons use software-rendered images of generated meshes. They cannot detect every shader, streaming, shadow or HUD fault. Residential sections include 1,277 upper floors, 55 galleries, 30 double-height rooms, 302 conversation groups, 10,811 fitted chairs, 13 crafts and 17 layouts. Workplace sections span 30 tags, 330 upper floors, 1,867 enclosed rooms and 6,490 seats. |
| Mesh budgets | Largest near and street meshes in these samples were 61,954 and 14,681 triangles for homes and 50,651 and 9,484 for workplaces. The active storey keeps full detail. Street views change near the footprint with a 7 m entry and 10 m exit threshold. |
| Evidence and field views | 109 installed selectors replay on 23 controlled floors. The smallest highlighted feature covers 61 pixels after depth testing at 160 × 102. All 109 game visits were also compared between Node and a Chromium worker over 38 floors in six neighbourhoods. The smallest target covers 38 pixels at 224 × 126 and a 57° vertical field of view. This is a geometry and visibility test. Use actual play for materials and interactions. |

The exterior viewer has 21 street links. At 31 Carretera de Manzana de los Olivos in `Audit-8ca3f7d7`, fitting a wider road moved the terrace and its door back 0.776 m. The original link used the atlas entrance. The viewer now follows the fitted wall and corner clearances with `streetStart` in `tools/architecture-study.mjs`. The atlas keeps its original map centre. All 21 game starts are within 1 mm of the intended position 2.7 m outside the door. The integration test aims at the door, walks up, uses it and crosses both ways.

### Live game speed

Measured on 17 December 2026 with the combined game `60c8e4d`, in background Chromium at High quality, 1856 × 1044, on a GeForce RTX 3090 Ti. The game uses a fixed route per room with a 4.7 s warm-up and 20 s of measurement. Reported FPS rounds to whole numbers with a ceiling near 100 Hz here. The 95th percentile draw time measures CPU submission. The machine was in shared use. Treat these as observations on one system.

| Location | Fittings | Frames | Mean FPS | 1% low FPS | p95 frame, ms | p95 draw, ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Clinic | 56 | 1,860 | 93 | 30 | 20.0 | 3.3 |
| Loft | 23 | 1,998 | 100 | 90 | 10.1 | 2.9 |
| Gallery | 17 | 1,842 | 92 | 47 | 20.0 | 4.3 |
| Studio B | 63 | 1,905 | 95 | 47 | 10.2 | 3.2 |
| Games lounge | 48 | 1,817 | 91 | 45 | 20.0 | 4.1 |
| Kitchen | 63 | 1,746 | 87 | 33 | 20.0 | 4.2 |
| Office | 53 | 1,698 | 85 | 27 | 20.0 | 4.8 |
| Café | 24 | 1,837 | 92 | 34 | 20.0 | 3.7 |
| Clothing shop | 25 | 1,809 | 90 | 36 | 20.0 | 3.7 |
| Analogue studio | 45 | 1,725 | 86 | 34 | 20.0 | 4.1 |
| Record room | 52 | 1,670 | 84 | 34 | 20.0 | 3.7 |
| Collector’s flat | 40 | 1,568 | 78 | 27 | 20.1 | 4.6 |

The first pass used one browser session for all twelve rooms, 21,475 measured frames and zero recorded waits for ground. The kitchen and Studio B occupy the same floor, so their counts refer to the same 63 fittings. The 1% low measures the slowest share of frames. Try repeat runs before attributing a slow frame to the room mesh.

I repeated four visits in fresh browser sessions on the same build. The clinic averaged 97 FPS with a 1% low of 38, the collector’s flat 98 and 35, the office 99 and 41 and the record room 95 and 34. The four repeats covered 7,784 frames, all with a 95th percentile of 10.1 ms per visit and no ground waits. Opening a fresh browser coincided with faster average playback but occasional long frames remained.

A separate trace sampled the same four rooms offline. The automated browser cancelled a file download, so the offline test copy displayed the JSON after each run. Only the export click changed. These observations cover another 7,858 frames, separate from the served game above. Eight intervals exceeded 33.3 ms, including five over 100 ms. The 95th percentile time in the four measured callback sections ranged from 2.6 to 3.6 ms by room. Three long intervals included a slow draw submission, at 42.6 ms in the collector’s flat, 99.3 ms in the office and 88 ms in the record room. The clinic's longest interval was 159.9 ms with only 2.5 ms recorded in those sections. None of the four traces recorded a wait for ground or late detail. Measure draw submission and gaps between callbacks separately. The gaps can include scheduling and refresh waits. CPU submission times cannot establish the GPU cost.

For comparison, the earlier residential pass before the Motor Pool and door merge measured 23,976 frames with an average of 100 FPS per room and 1% lows of 73–99 FPS. Further measurements on that version during publication included 79 FPS and a 1% low of 29 in the clinic, 99 and 45 in the gallery and 97 and 39 in the office. Fresh repeats reached 100 FPS in all three with lows of 90, 92 and 83. A separate cold clinic start gave 99 and 56. No claim of an isolated performance change can be made from these samples.

Reproduce with `?capture=off&benchmark=interior&interior=gallery` on the game URL, or replace `gallery` with another named visit. Leave the camera untouched until the results appear. Use **Export timings** to compare the same build, room, render size and quality settings. This run does not create a play save.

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

## What to implement next

### 1. Give households independent access and storage

Start at `?capture=off&visit=flat`. This floor has Studios B and C off shared circulation. Their doors, lights, taps, fridges and furniture have separate keys. Anyone in reach can still use a door. The main home's living area is part of the common route.

- Start with the continuous B → C → B test in `tests/indoor-actions.test.mjs`. Add a resident or tenancy key that survives the refit of adjoining rooms. Specify what the player, a guest and an infected actor may do at a locked entrance, including an exit from inside, forced entry, repair and co-op correction. Extend `tests/pocket-doors.test.mjs` to cover those states.
- Persist stock changes, ownership and access at each dwelling. Use the existing stable wing key. The order of successful fits determines the displayed letter, so do not store by letter. Preserve the street entrance and the primary shop’s `/shelf` ID. Exercise upgrades near a moved wall, a previously open doorway or a new stair opening.
- The current return depth governs whether a sliding panel fits. Where a pier is too short, a divider is glazed or the structure is radial, use culturally appropriate alternatives. Model an actual swept clearance before adding a hinged leaf. Add wear and operating sounds specific to each mechanism. Exercise partner routes, camera clipping, blocked pulls and very crowded pursuits.

### 2. Improve the building as a whole

- Give larger blocks a circulation and service plan before dividing up the remainder. Fit apartment entries off a hall, then verify all front doors reach the stair without crossing a private bedroom. Add family units, connected duplexes, courtyard landings and shared or detached cooking areas. The current service side is only a preference. Verify wet stacks and ventilation against the floors above and below.
- Extend the individual household checks in `tools/production/residential-stress.mjs` to include approaches to every household from the street and independent service paths. Add blocked upper landings, split floors, stepped sites and dwellings acquired through extensions.
- Continue the reference-driven work with acoustic construction, varied cable and storage runs, older electronics, denser informal workspaces, timber and stone kitchen construction, reused parts and evidence of renovation. Preserve original artwork. Match individual fixtures and their use to place and period. Most tiny props, screens, appliances and instruments remain scenic.
- Split larger clinics, schools and offices into connected departments with staff access, queues, shared washrooms, more than one teaching bay and service circulation. Special halls and rare sites need their own stress samples. Include tiny workplaces where the current fitter drops optional rooms.

### 3. Catch rendering and save regressions

- Run `node tools/production/browser-interiors.mjs` after regenerating the examples. Open `dist/Interior-checks.html` in the target browser and wait for `#report[data-result="pass"]`. A renderer-independent CPU check can miss a browser-specific placement difference. For example, in Northwick an origin perturbation of 1e-11 m used to decide between two symmetric chalkboard locations 17 m apart. Preserve the stable ranking in `byPlacementScore`. Keep physical collision coordinates at full precision.
- Add a small fixed-camera WebGL comparison for morning, evening, blackout, a stair transition, broken glass, an empty shelf and a reload. Use the same locations across GPU profiles and retain failures with the matching camera, worker output and frame trace. Measure cold entry, crossing floors, street streaming past many windows and repeated entry on integrated graphics. The measured sweeps start after warm-up.
- For an intentional visual change, inspect full-size `sectionPixels` from `tools/workplace-study.mjs` for both home and work samples and compare them with the game. Check what was lost, any changed approaches and the surrounding structure. Then update only the affected sets using `node tools/installed-study.mjs --record-views` or `node tools/workplace-study.mjs --record`. Use `--record` on `tools/installed-study.mjs` for controlled installation examples and on `tools/field-visits.mjs` for actual addresses. Inspect changed addresses from eye level, including small objects and controls.

### 4. Expand architectural coverage

The cached Getty graph contains **59,414 concepts** and **64,152 parent links**. The machine-readable manifest identifies **339 distinct implemented AAT concepts** across 232 shell and structure bindings and 109 installed features. Two concepts occur in both sets. There are 1,129 grouping concepts, 29,440 unimplemented entries inside the selected branches, 28,506 outside review and 13 additional local forms. Some branches include objects outside architecture. These counts do not measure the share of human building traditions represented.

1. Review root selection, additional parents, missing definitions and exclusions with the [Getty documentation](https://data.getty.edu/vocabularies/docs/) and [SPARQL endpoint](https://data.getty.edu/vocab/sparql). Read the atlas files `architecture/ONTOLOGY.md`, `architecture/Architecture.md` and `architecture/Installed-interiors.md` before changing the import. Preserve identifiers, source notes, edges, missing-data flags and provenance in the versioned archives.
2. Add scoped primary references for geometry, local construction practice, proportions, climate, distribution and chronology. Prioritise underrepresented everyday housing, indigenous and mobile dwellings, informal additions and mixed home businesses. Keep local extensions distinct when there is no precise Getty equivalent. Synthetic benchmark dimensions are gameplay choices.
3. Update the independent atlas contract, `architecture/coverage.json.gz`, `architecture/evidence.json.gz` and the game adapter together. Every implemented selector needs actual geometry, an indexed witness and a relevant test. Verify a corresponding field visit for new installed concepts. The game checks the manifest digest and generator paths. Avoid broad labels that do not imply a particular shape.
4. Add addresses with a street and building in different sectors, stepped foundations, crowded shopfronts and competing door prompts to `tools/architecture-places.json`. Keep the road-adjusted terrace in the set. Run the street test and regenerate the viewer after changes.

## Reproduce and release

In the independent atlas checkout, run

```sh
node tools/build.mjs
node --test
python architecture/test_aat.py
node tools/fabric-coverage.mjs
node tools/codemap.mjs
```

In the game, after installing dependencies and building the paired revision, run

```sh
node --test tests/workplaces.test.mjs tests/coach-world.test.mjs tests/pocket-doors.test.mjs
node --test tests/indoor-actions.test.mjs tests/shared-homes.test.mjs tests/gallery.test.mjs tests/flight-rooms.test.mjs
node --test tests/installed-geometry.test.mjs tests/field-visits.test.mjs tests/fixture-lighting.test.mjs
node --test tests/architecture-integration.test.mjs
pnpm review:interiors
node tools/production/residential-stress.mjs 24000 0
node tools/production/residential-stress.mjs 3072 55000 --blocks
node tools/production/browser-interiors.mjs
pnpm lint
pnpm test
pnpm codemap:check
```

For a shared change, commit the independent atlas and its regenerated identity first. Run `node tools/pair.mjs --stage` there. Test the game with that index, commit its exact gitlink and check `pnpm atlas:check`. Before the game commit, a comparison against its previous HEAD can show the staged pin change. Rebuild `pnpm codemap` after committing. In the atlas rehearse with `node tools/publish-pair.mjs`, then use its `--push` option when publishing is authorised. Verify both tips with `node tools/pair.mjs --remote` and the game's `pnpm atlas:check --remote`. Integrate and retest if a remote advances.
