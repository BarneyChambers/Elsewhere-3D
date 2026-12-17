# Elsewhere architecture and interiors handoff

The live game now fits homes, offices, clinics and ordinary workplaces to each usable floor. Start with the Arcades clinic below. The next milestone is a continuous walk from the street to an upstairs fixture, through a save and reload, and back outside.

## First session

1. Start at the two `main` branches. Read both `AGENTS.md` files and code maps. Confirm the game gitlink, the game’s `Elsewhere` checkout and the independent atlas checkout agree. Keep new generator work in the independent atlas repository.
2. In the game, run `pnpm atlas:check`, `pnpm build`, `node tools/interiors.mjs` and `node tools/architecture-lab.mjs`. Use Node 22 or later with the locked pnpm dependencies. The study pages are separate builds.
3. Open `dist/Interiors.html`. Start with the study URLs below. Inspect the floor plan, switch levels, rotate the camera and compare daytime and evening. A theme searches forward from the requested seed. Record the **returned** parcel seed, theme, level and view for an exact repro. Parcel seeds and world seeds have different meanings.
4. For actual play, use `dist/Elsewhere 3D.html` with `?capture=off` before any location fragment. The geometry comes from the game. The study viewer adds inspection lights, a neutral background, shadows and post-processing. It cannot establish frame rate or prove that an interaction works.
5. Start the focused tests below, then run the shipped-world survey. Reproduce a failed layout using the world seed, postcard, lot ID and level before changing the solver.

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

## What this checkpoint verifies

The independent atlas commit is `5ae9804efc2715506d5309d66688707f3b2b5589`. This game builds on the paired homes and offices release at `88a5b9a`. Use the commit containing this document to reproduce the game. Resolve its atlas pin with `git rev-parse HEAD:Elsewhere`. Old worlds can depend on earlier generator identities. Keep the matching old builds and saves together.

| Check | Result and limits |
| --- | --- |
| Shipped starts | `pnpm review:interiors` sampled 405 buildings and checked 1,311 floors, including 906 upstairs. All 1,035 home floors had a bed or cot, a kitchen unit and a bathroom fixture. Of these, 306 were above stores. No blocked walks or missing fixture approaches were reported by the grid. An approach to a cabinet alone does not prove both controls can be used. |
| Play | The action tests aim at the sink and hob separately, collect water, cook and check household power. Keep the expedition test running through the car, train and reload. Its test driver reverses slowly and brakes before turning to avoid circling a parked car when occupants move. Game driving physics are unchanged. |
| Exterior references | The floor finish changed 192 of the 4,096 reference images. A comparison against the preceding terrain build checked the changed batches for identical vertex positions and index buffers. Only the floor colour and texture fields differed. The workplace image baselines are separate. |
| Street and room meshes | Occupied rooms stay detailed. A street view gains detail within 7 m of the footprint and keeps it until beyond 10 m. Photo mode keeps full detail. The reference parcel test limits the street mesh to fewer than 8,200 triangles and the detailed room to fewer than 24,000. These limits apply to that fixture. |

### Reproduce the clinic in the game

In game commit `88a5b9a`, only homes and ordinary offices used the occupied floor solver. A newly built clinic still used the old commercial furnishing list. The fix routes businesses from `planRoom` through the fitted floor system, including floors generated later on the stairs. It consumes the existing atlas tags. The atlas schema, world identity and gitlink are unchanged.

1. Run `pnpm start` and open [the Arcades clinic entrance](http://127.0.0.1:4173/?capture=off#seed=Salt-1XQQGTC&x=13.594418&y=132.054403). For a different port or the standalone game, append `?capture=off#seed=Salt-1XQQGTC&x=13.594418&y=132.054403` to the game URL. Select **Start game** in Exploration. A server and a local file have separate browser storage.
2. Face the door just ahead, press **E**, then walk in. The address has display name **Lorier Boutique**, business tag `doctors` and lot ID `p0/0/0/ward/2t~bbaaaba/lot6-2`. Use the tag and ID to identify the clinic. The original screenshot had no seed. This is a repeatable five-storey example.
3. On the 387 m² ground floor, check reception, waiting seats, central nursing point and five enclosed treatment rooms. The total rose from 21 to 56 fittings, including partitions. The four floors above also use clinical layouts. Check that switching off the ground floor leaves upper floors lit. Test sleep upstairs, water at the basin and standing up after sitting down.
4. For a non-saving timing run, use [clinic](http://127.0.0.1:4173/?capture=off&benchmark=workplace&interior=clinic), [café](http://127.0.0.1:4173/?capture=off&benchmark=workplace&interior=cafe) or [clothing shop](http://127.0.0.1:4173/?capture=off&benchmark=workplace&interior=tailor). Leave the game visible and untouched. After the 4.7 second warm-up and 20 second camera sweep, check **Unattended** and export timings. Camera input takes over the sweep. A hidden tab, quality change or departure from the room invalidates a comparison. The game rejects missing or obstructed reference poses.

### Workplace checks on 17 December 2026

The [atlas parity workflow](../.github/workflows/atlas-parity.yml) runs the occupied floor, indoor action, motel and workplace tests, including all 2,400 workplace views. It also runs the shipped survey, which exits with an error on a missing workplace plan or light, an unreachable switch or an obstructed approach. The WebGL benchmarks still need a live browser.

| Check | Result and boundary |
| --- | --- |
| Shipped buildings | The 12-stop survey found 276 working floors including 23 clinical floors. All 276 used a fitted plan, lights and a reachable switch. All 131 interior doorways passed the walking grid. The sample contained no special halls. |
| Play | The street test loads the location fragment, opens the door, walks in and returns outside. Further tests position the player at grid approaches to check aiming, seat entry and exit, a water refill, sleep, a saved switch, cooking in the café, and depletion of displayed stock. Separate tests cover both E97 motel units and the upper bakery switch at `p1/871/91/be9m08f~abbbb/lot2-2/level/1` in Spice. |
| Geometry | The 2,400 CPU cutaways cover 30 business tags × 80 rotated parcels, including 330 upper floors. The tests check 1,867 enclosed rooms, clear space at 6,502 seats, fixture approaches, stairs, switch access, bed clearances in hotels, overlaps, indices and finite vertices. Maximum detailed and street meshes were 51,802 and 9,484 triangles. The test caps are 65,000 and 10,500 on this sample. |
| Rendering | The 80 × 80 pixel references use worker geometry, floor slabs and a ceiling cut at 2.184 m. Each entry in `tests/workplace-pixels.json` is a truncated SHA-256 digest. For changes, inspect `sectionPixels(sample(business, i), 512)` from `tools/workplace-study.mjs` and the corresponding in-game view. Run `node tools/workplace-study.mjs --record` only for reviewed changes, then inspect the diff. Keep the independent 4,096 exterior baselines intact. |

Each row below is a single warm run of the packaged game at 1856 × 1044, High, ANGLE D3D11 on an RTX 3090 Ti near a 100 Hz display limit. All three showed a 10.0 ms median, 10.1 ms p95 frame interval and zero frames waiting for terrain. The figures are rounded by the results screen. CPU draw submission is one part of frame time. Other hardware, cold streaming and long sessions still need measurements.

| Room | Position X, Z | Initial yaw in radians | Fittings | Frames | Mean FPS | 1% low FPS | CPU draw p95 in ms |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Clinic | 14.704, 125.945 | 0.180 | 56 | 1,999 | 100 | 99 | 2.5 |
| Café | −15.067, 120.992 | 0.048 | 24 | 2,000 | 100 | 98 | 2.5 |
| Clothing shop | −30.606, 119.556 | 1.661 | 22 | 1,997 | 100 | 90 | 2.3 |

A separate instrumented comparison at the same clinic pose gave 99.5 FPS before and 100.0 FPS after, with a p95 frame interval of 10.1 ms in both runs. This comparison cannot establish a speedup.

### Workplace design and scope

- `src/places.js` classifies the actual tenant. `src/floor-plans.js` keeps institutions on upper floors and lets many shops have housing above. `src/workplace-plan.js` dispatches to medical, food, retail, workshop and public building plans. Offices keep their desk and meeting-room solver. Post offices and banks have public counters and service areas. A small highway motel unit gets its own bed, bathroom and luggage storage.
- `src/workplace-space.js` scores perimeter runs, tries nearby and freestanding alternatives and fits rows around circulation. `src/room-runs.js` can span real window piers. `src/interior-space.js` commits complete groups only after checking the walk, previous approaches and doorways. Waiting seats need a place to stand. Hotel beds reserve the foot of the bed. A stair newel can carry a switch when all external walls are inaccessible.
- `src/medical-fittings.js`, `shop-fittings.js` and `service-fittings.js` build equipment inside the room mesh. Shared lighting, stock, joinery and material code handles street detail and the close view. Trade and search still use the address’s primary `/shelf` ID. Stock changes affect the matching display. Re-test historical saves when changing secondary storage keys.
- The nominal 4.14 × 3.91 m consulting bay follows the 16 m² module in [NHS England HBN 11-01, figure 2](https://www.england.nhs.uk/wp-content/uploads/2021/05/HBN_11-01_Final.pdf#page=25). The [FAO market layouts](https://www.fao.org/4/V8390E/V8390E08.htm) informed stall placement and circulation. The [Department for Education secondary school plan](https://assets.publishing.service.gov.uk/media/6968f9ec5fd54abe6531a7fc/SEC-DFE-XX-00-D-X-0201-Secondary_School_GA_Plan_Level_00-A-C01.pdf#page=1) illustrates teaching, specialist and service areas. These are design references for a game. Furniture dimensions, aisle clearances and reduced alternatives are gameplay choices.
- Halls, naves, galleries, refectories, lecture theatres, abandoned buildings, fish markets and hydro plant retain their specialised rules in `src/halls.js`. A small or difficult footprint can omit optional functions. The clinic supports current game actions such as searching, trading where available, resting, lighting and water. Diagnosis, staff schedules and functioning specialist machinery remain open.

### Earlier home comparison

At `88a5b9a`, 764 atlas tests, five Python ontology tests and 1,380 game tests passed with no skipped Node tests. The game build, lint, inventories and both study builds also passed. The live measurements below used an instrumented copy of the running game, with the Explore simulation, real shaders, streaming and character. They compare against `d8fd170` with its own pinned atlas. The test used a headless browser, ANGLE D3D11, RTX 3090 Ti, 1280 × 720, High, near a 100 Hz limit. Each run warmed up for 4.7 seconds and turned the camera for 20 seconds. Both lots are in the Porcelain postcard, world `Salt-1XQQGTC`, under `p0/-102/16/b1x6qll8~aaaba/`.

| Lot | World X, Z in metres | Yaw in radians | Fittings before → after | FPS before → after | p95 CPU draw time in ms before → after |
| --- | --- | --- | --- | --- | --- |
| `lot2-1` | −5464295.495, 836300.073 | 2.258518 | 15 → 19 | 100.0 → 99.7 | 2.6 → 3.4 |
| `lot2-3` | −5464304.036, 836290.492 | −0.883075 | 8 → 15 | 100.0 → 99.9 | 2.8 → 2.5 |

The p95 frame interval was 10.1 ms in all four runs. There were no ground waits, changes of room, quality changes or trace flags. This is a small warm sample. CPU submission time varied across runs. Do not infer a release budget from it. In the second spot, the camera can pull very close to the character by a partition. Include that pose when testing camera clearance and visibility of controls. The standard horde benchmark uses a different camera and scenario.

## Implementation map

| Responsibility | Where to start |
| --- | --- |
| Source data and coverage | The atlas keeps `architecture/ontology.json.gz`, `evidence.json.gz` and `coverage.json.gz`. Read `architecture/Architecture.md` and `architecture/ONTOLOGY.md`. |
| Shared contract | Atlas `src/fabric.js`, `src/stair-concepts.js`, `src/dwellings.js`, `src/blocks.js`, `src/display.js` and `app/viewer.js`. The versioned `elsewhere:dwelling` tag carries a seed, environmental and economic inputs and a year. `householdBrief` derives each tenant’s activity, craft, occupants and fittings era. The service side stays stable across floors. |
| Floor generation | `src/interior.js` dispatches the ground floor and creates lazy upper floors. `src/interior-space.js`, `src/floor-space.js` and `src/room-runs.js` check the shell, holes, garage, stair, openings, oriented footprints, flood connectivity and approach sightlines. Positions are in metres on the world XZ plane. Floor heights are world Y. |
| Programmes | `src/domestic-plan.js` fits essential uses before secondary pieces. `src/hearth-plan.js` and `src/aat-layouts.js` handle radial homes. `src/office-plan.js` fits desk banks, glazed offices and meeting areas. Legacy use and story names still appear in `src/floor-plans.js`. Ordinary residential placement no longer uses the old coordinate lists. The workplace dispatcher and special halls are described above. |
| Mesh generation | `src/fitting-tools.js`, `bedchamber.js`, `kitchen.js`, `sitting-room.js`, `collections.js`, `workstations.js`, `partitions.js`, `ceiling.js` and `room-palette.js` feed `roomBatch`. One static batch per furnished floor keeps individual props out of the draw-call list. |
| Play and persistence | `src/interior-services.js` puts the bowl, burner, switch and lamps on the same geometry the player sees. `src/game.js`, `survival.js`, `targeting.js`, `household.js`, `room-power.js` and `survivor-save.js` handle aiming, water, cooking, outages, switches, fuel and validation. The timber hearth uses the campfire’s seven in-game hours. Old saves can omit `hearths` and `unlit`. |
| Live rendering | `src/renderer.js` manages visible floors, adjacent landings and cached batches. `src/local-lights.js` shares six secondary light slots. The room shadow light follows the primary installation. `src/mesh.js` owns material numbers. Reference the constant in shaders and in the study viewer. |
| Tests and views | `tests/workplaces.test.mjs`, `workplace-views.test.mjs`, `occupied-floors.test.mjs`, `indoor-actions.test.mjs`, `compact-homes.test.mjs`, `flight-rooms.test.mjs`, `household.test.mjs` and `architecture-integration.test.mjs`. The two offline viewers share `tools/study-bundle.mjs`. |

## What to implement next

### 1. Close the remaining playability gaps

**First change to make** — extend `tests/indoor-actions.test.mjs` with a deterministic walk from the street to the upstairs Porcelain sink and back. Reuse the street entry from `tests/workplaces.test.mjs`. Drive the actual character through the door and up the stair without teleporting. Fill a bottle, save, reload, verify inventory and power, then return outside. Log the first failed input with the room ID and position. Use this as the first complete test of a trip through a generated home. Keep the shorter component tests for diagnosis.

- Save the smallest failing cases from rotated and concave footprints, rings with light wells, rooms above shops and stair-dominated flats. Explicitly check every habitable floor contains sleep, cooking and washing facilities. In `domesticPlan` the seven deterministic attempts can still return without a complete core. Make the last pass transactional. Pack compact alternatives or return a diagnosed unsuitable dwelling to the calling generator. Guard against leaking partial pieces from a failed attempt.
- Test the route from the actual outside door to each required interaction and back. The grid currently checks walkable cells and partition sightlines. Exercise `Game.updateContext`, `Game.interact`, collision, seat entry and exit, sleeping, opening storage, cupboard stock, refilling and cooking. Add cases for a switch beside a door, occlusion by tall furniture, service access from adjacent rooms and upper-floor isolation. The previously failing upstairs sink is in the Porcelain postcard at `p0/-102/16/b1x6qll8~aaaab/lot2-0/level/1`.
- Keep the hob and sink as distinct targets. A shared cabinet midpoint could pass the approach check even when the player was separated from the sink by a bathroom partition. Keep the per-control checks when adding new appliances. Ensure high-value fixtures have an approach after optional furniture is inserted.
- Extend the working bench and barstool interactions to desk and dining chairs. Add operable interior doors, a reason to use workstations, and more storage on visible shelving. Reuse existing item, action and save systems. Most small objects, screens, instruments and office props are decorative today.
- Reconcile legacy `homeStory` and loot with the new household activity. Check compatibility with existing chest and refrigerator IDs, old saves near moved partitions and online play. Preserve the old build for changed worlds. Do not silently remap an old container to a different function.

### 2. Automate interior visuals and performance

- Extend the workplace cutaways to homes and specialised halls. Add reachable eye views in both suites. Keep a smaller browser suite for materials, lighting, glass and interaction prompts. Include dawn, night, blackout, broken panes, an emptied shelf and a reload.
- Stratify by building use, culture, climate, wealth, density, construction era, renovation, geometry, floor and household size. Include the same building rotated at large world coordinates. Fail for missing fixtures, invalid vertices, overlaps, obstructed exits and unreachable controls. Save a reproducible case and a difference image. Review intentional changes before updating any baseline.
- Use `P` in the live game and **Esc → Export timings**. Record GPU, quality, actual render size, exact world location and viewing direction. Compare the same site and settings on adjacent builds. Measure a cold entrance, crossing floors, turning in a furnished room, a crowded office, street streaming past many windows and a return visit. Track median, p95 and p99 frame intervals, CPU draw submission, peak sector bytes, missed detail deadlines, triangles and draw calls. The built-in horde benchmark exercises a different scene.
- Profile `View.roomDetails`, `roomBatch` and the repeated flood in `floorSpace.commit` before optimising. Prioritise camera-visible detail, profiling the new street meshes through distant windows, bounded work when a building first comes into range and reuse on lighting changes. Test cache disposal on departure. Set thresholds from stable reference hardware.

### 3. Improve spatial and cultural fidelity

- Complete the seven reference directions with a genuinely connected double-height music loft, exposed structure, a linked mezzanine and stair, denser personal collections, original wall-art arrangements, older electronics, irregular desk groups, cabling, filing, acoustic treatment, under-cabinet details, worn timber and dark stone kitchens. Vary grouping, sightlines, age, wear and replacement history independently of colour. Preserve original artwork.
- Extend beyond rectangular partitions and one household per floor. Implement several independently addressable flats, shared circulation and service cores, duplexes, courtyard galleries, attached and detached cooking spaces, mixed work and living areas, lofts, split levels and adaptable sleeping arrangements. Model privacy and cooking ventilation, actual wet stacks and outside access. The current riser is a preferred side.
- Check that wall linings, side returns, glass, art and storage never cover a real opening. Verify the ceiling follows the shell and excludes stairs and courts. Add context outside the study windows and use real neighbouring geometry in a separate validation pass. The neutral study backdrop and selected viewpoints can hide faults. Also compare all 21 Architecture viewer visits to the actual street. The study derives its point from the atlas door, while `src/street-lots.js` may adjust the live frontage. An earlier survey found a difference of about 0.78 m at 31 Carretera de Manzana de los Olivos in `Audit-8ca3f7d7`. Recheck after terrain changes.
- Deepen the commercial and institutional layouts. Give individual tenants service loops, queue positions and staff routes. Add connected departments, paired sanitary facilities in hotels and separate staff entrances. Split shared trade families where their equipment differs. Check very small lots and street names that conflict with the business tag. Keep specialised halls covered while extending them. Include low-resource construction, local adaptations, extensions and informal reuse.

### 4. Expand Getty coverage without overstating it

The offline graph contains **59,414 records**. The coverage manifest marks **232 implemented Getty concepts**, **931 groups**, **25,005 unimplemented records within the selected branches** and **33,246 outside review**. There are **13 additional local forms**. Broad material and object branches include many unrelated descendants. These counts describe bindings. The share of world architecture reproduced is unknown.

1. Audit roots, alternate parents and exclusions using the [Getty documentation](https://data.getty.edu/vocabularies/docs/) and [SPARQL endpoint](https://data.getty.edu/vocab/sparql). Preserve Getty IDs, definitions, provenance, parent edges, retrieval dates and missing-data flags. Use the cached offline graph and the existing importer before requesting more data.
2. Give the new fitted interior elements their own evidenced concept bindings. Start with the actual sleeping surface, cooking fixture, storage, window treatment, light or partition placed on a floor. Count the fitted variant only when its geometry survives the solver. Most new interior parts have no direct Getty coverage entry yet.
3. Research use, material, shape, dimensions and climate or period constraints from primary local references and documented examples. Distinguish measured values, derived ranges and artistic defaults. Many present dimensions are design parameters. Local variants can remain under `ew-` IDs when there is no exact Getty concept.
4. Add new selectors to the atlas and their visual and gameplay adapters in the same paired change. Update `tools/fabric-coverage.mjs`, the generator and test paths, rendering witnesses and selector digest. Review the wire version, compact map attributes, study search and save identity. Check real-world frequency in addition to successful study seeds. Full worldwide coverage remains open.

## Reproduction and release checks

In the independent atlas checkout, with the paired game next to it, run

```sh
node tools/build.mjs
node --test
python architecture/test_aat.py
node tools/fabric-coverage.mjs
node tools/codemap.mjs
```

In the game checkout, using its pinned atlas, run

```sh
pnpm atlas:check
pnpm build
pnpm lint
node --test tests/occupied-floors.test.mjs tests/indoor-actions.test.mjs tests/compact-homes.test.mjs tests/flight-rooms.test.mjs tests/household.test.mjs
node --test tests/workplaces.test.mjs tests/workplace-views.test.mjs tests/highway-stops.test.mjs
pnpm review:interiors
pnpm test
node tools/interiors.mjs
node tools/architecture-lab.mjs
pnpm codemap:check
```

For a generator change, commit the independent atlas and its refreshed identity first. Use `node tools/pair.mjs --stage` in the atlas checkout, then test and commit the exact game gitlink with the corresponding implementation. Refresh the game code map via `pnpm codemap`. Run `node tools/pair.mjs` and rehearse via `node tools/publish-pair.mjs`. With permission to publish, use the paired publisher’s `--push` option and verify `node tools/pair.mjs --remote`. If either remote advances, fetch, integrate and retest. Never force the pin.
