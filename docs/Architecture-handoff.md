# Elsewhere architecture and interiors handoff

This checkpoint adds a playable generation pass for homes and offices. The next engineering milestone is a repeatable walk through a real building, with the same rooms, saved interactions, images and frame timings checked on every release.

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
| `?theme=felt&seed=104` | Central hearth, roof crown, bedding and perimeter chests |

## What this checkpoint verifies

The independent atlas commit is `5ae9804efc2715506d5309d66688707f3b2b5589`. The paired game includes the mainline terrain changes through `d8fd170`. Use the commit containing this document to reproduce the game. Resolve its atlas pin with `git rev-parse HEAD:Elsewhere`. Old worlds can depend on earlier generator identities. Keep the matching old builds and saves together.

| Check | Result and limits |
| --- | --- |
| Shipped starts | `pnpm review:interiors` sampled 405 buildings and checked 1,311 floors, including 906 upstairs. All 1,035 home floors had a bed or cot, a kitchen unit and a bathroom fixture. Of these, 306 were above stores. No blocked walks or missing fixture approaches were reported by the grid. An approach to a cabinet alone does not prove both controls can be used. |
| Play | The action tests aim at the sink and hob separately, collect water, cook and check household power. Keep the expedition test running through the car, train and reload. Its test driver reverses slowly and brakes before turning to avoid circling a parked car when occupants move. Game driving physics are unchanged. |
| Exterior references | The floor finish changed 192 of the 4,096 reference images. A comparison against the preceding terrain build checked the changed batches for identical vertex positions and index buffers. Only the floor colour and texture fields differed. The interiors still need their own image baselines. |
| Street and room meshes | Occupied rooms stay detailed. A street view gains detail within 7 m of the footprint and keeps it until beyond 10 m. Photo mode keeps full detail. The reference parcel test limits the street mesh to fewer than 8,200 triangles and the detailed room to fewer than 24,000. These limits apply to that fixture. |

### Live game comparison

On the paired build, 764 atlas tests, five Python ontology tests and 1,380 game tests passed with no skipped Node tests. The game build, lint, inventories and both study builds also passed. The live measurements below used an instrumented copy of the running game, with the Explore simulation, real shaders, streaming and character. They compare against `d8fd170` with its own pinned atlas. The test used a headless browser, ANGLE D3D11, RTX 3090 Ti, 1280 × 720, High, near a 100 Hz limit. Each run warmed up for 4.7 seconds and turned the camera for 20 seconds. Both lots are in the Porcelain postcard, world `Salt-1XQQGTC`, under `p0/-102/16/b1x6qll8~aaaba/`.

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
| Programmes | `src/domestic-plan.js` fits essential uses before secondary pieces. `src/hearth-plan.js` and `src/aat-layouts.js` handle radial homes. `src/office-plan.js` fits desk banks, glazed offices and meeting areas. Legacy use and story names still appear in `src/floor-plans.js`. Ordinary residential placement no longer uses the old coordinate lists. Other businesses and halls still use their earlier generators. |
| Mesh generation | `src/fitting-tools.js`, `bedchamber.js`, `kitchen.js`, `sitting-room.js`, `collections.js`, `workstations.js`, `partitions.js`, `ceiling.js` and `room-palette.js` feed `roomBatch`. One static batch per furnished floor keeps individual props out of the draw-call list. |
| Play and persistence | `src/interior-services.js` puts the bowl, burner, switch and lamps on the same geometry the player sees. `src/game.js`, `survival.js`, `targeting.js`, `household.js`, `room-power.js` and `survivor-save.js` handle aiming, water, cooking, outages, switches, fuel and validation. The timber hearth uses the campfire’s seven in-game hours. Old saves can omit `hearths` and `unlit`. |
| Live rendering | `src/renderer.js` manages visible floors, adjacent landings and cached batches. `src/local-lights.js` shares six secondary light slots. The room shadow light follows the primary installation. `src/mesh.js` owns material numbers. Reference the constant in shaders and in the study viewer. |
| Tests and views | `tests/occupied-floors.test.mjs`, `indoor-actions.test.mjs`, `compact-homes.test.mjs`, `flight-rooms.test.mjs`, `household.test.mjs` and `architecture-integration.test.mjs`. The two offline viewers share `tools/study-bundle.mjs`. |

## What to implement next

### 1. Close the remaining playability gaps

**First change to make** — extend `tests/indoor-actions.test.mjs` with a deterministic walk from the street to the upstairs Porcelain sink and back. Drive the actual character through the door and up the stair without teleporting. Fill a bottle, save, reload, verify inventory and power, then return outside. Log the first failed input with the room ID and position. Use this as the first complete test of a trip through a generated home. Keep the shorter component tests for diagnosis.

- Save the smallest failing cases from rotated and concave footprints, rings with light wells, rooms above shops and stair-dominated flats. Explicitly check every habitable floor contains sleep, cooking and washing facilities. In `domesticPlan` the seven deterministic attempts can still return without a complete core. Make the last pass transactional. Pack compact alternatives or return a diagnosed unsuitable dwelling to the calling generator. Guard against leaking partial pieces from a failed attempt.
- Test the route from the actual outside door to each required interaction and back. The grid currently checks walkable cells and partition sightlines. Exercise `Game.updateContext`, `Game.interact`, collision, seat entry and exit, sleeping, opening storage, cupboard stock, refilling and cooking. Add cases for a switch beside a door, occlusion by tall furniture, service access from adjacent rooms and upper-floor isolation. The previously failing upstairs sink is in the Porcelain postcard at `p0/-102/16/b1x6qll8~aaaab/lot2-0/level/1`.
- Keep the hob and sink as distinct targets. A shared cabinet midpoint could pass the approach check even when the player was separated from the sink by a bathroom partition. Keep the per-control checks when adding new appliances. Ensure high-value fixtures have an approach after optional furniture is inserted.
- Add real seating at islands, desks and dining tables, operable interior doors, a reason to use workstations, and storage on visible shelving. Reuse existing item, action and save systems. Most small objects, screens, instruments and office props are decorative today.
- Reconcile legacy `homeStory` and loot with the new household activity. Check compatibility with existing chest and refrigerator IDs, old saves near moved partitions and online play. Preserve the old build for changed worlds. Do not silently remap an old container to a different function.

### 2. Automate interior visuals and performance

- The current 4,096-seed pixel suite checks exterior parcels, including moving entrance geometry in its closed pose. Build an **interior** suite that uses `roomBatch` and real upper floors. Capture both a cutaway and a reachable eye position. Keep deterministic CPU baselines for geometry, plus a smaller browser suite for materials, lighting, glass and interaction prompts. Include dawn, night, blackout, broken panes, an emptied shelf and a reload.
- Stratify by building use, culture, climate, wealth, density, construction era, renovation, geometry, floor and household size. Include the same building rotated at large world coordinates. Fail for missing fixtures, invalid vertices, overlaps, obstructed exits and unreachable controls. Save a reproducible case and a difference image. Review intentional changes before updating any baseline.
- Use `P` in the live game and **Esc → Export timings**. Record GPU, quality, actual render size, exact world location and viewing direction. Compare the same site and settings on adjacent builds. Measure a cold entrance, crossing floors, turning in a furnished room, a crowded office, street streaming past many windows and a return visit. Track median, p95 and p99 frame intervals, CPU draw submission, peak sector bytes, missed detail deadlines, triangles and draw calls. The built-in horde benchmark exercises a different scene.
- Profile `View.roomDetails`, `roomBatch` and the repeated flood in `floorSpace.commit` before optimising. Prioritise camera-visible detail, profiling the new street meshes through distant windows, bounded work when a building first comes into range and reuse on lighting changes. Test cache disposal on departure. Set thresholds from stable reference hardware.

### 3. Improve spatial and cultural fidelity

- Complete the seven reference directions with a genuinely connected double-height music loft, exposed structure, a linked mezzanine and stair, denser personal collections, original wall-art arrangements, older electronics, irregular desk groups, cabling, filing, acoustic treatment, under-cabinet details, worn timber and dark stone kitchens. Vary grouping, sightlines, age, wear and replacement history independently of colour. Preserve original artwork.
- Extend beyond rectangular partitions and one household per floor. Implement several independently addressable flats, shared circulation and service cores, duplexes, courtyard galleries, attached and detached cooking spaces, mixed work and living areas, lofts, split levels and adaptable sleeping arrangements. Model privacy and cooking ventilation, actual wet stacks and outside access. The current riser is a preferred side.
- Check that wall linings, side returns, glass, art and storage never cover a real opening. Verify the ceiling follows the shell and excludes stairs and courts. Add context outside the study windows and use real neighbouring geometry in a separate validation pass. The neutral study backdrop and selected viewpoints can hide faults. Also compare all 21 Architecture viewer visits to the actual street. The study derives its point from the atlas door, while `src/street-lots.js` may adjust the live frontage. An earlier survey found a difference of about 0.78 m at 31 Carretera de Manzana de los Olivos in `Audit-8ca3f7d7`. Recheck after terrain changes.
- Replace remaining generic commercial and institutional programmes incrementally. Start with a physical room graph, equipment, access and a playable function per use. Share service and collision code with homes. Include older and low-resource construction, local adaptations, extensions and informal reuse. Keep geography probabilistic and research individual traditions.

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
pnpm review:interiors
pnpm test
node tools/interiors.mjs
node tools/architecture-lab.mjs
pnpm codemap:check
```

For a generator change, commit the independent atlas and its refreshed identity first. Use `node tools/pair.mjs --stage` in the atlas checkout, then test and commit the exact game gitlink with the corresponding implementation. Refresh the game code map via `pnpm codemap`. Run `node tools/pair.mjs` and rehearse via `node tools/publish-pair.mjs`. With permission to publish, use the paired publisher’s `--push` option and verify `node tools/pair.mjs --remote`. If either remote advances, fetch, integrate and retest. Never force the pin.
