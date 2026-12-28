# Nearby people and crowd rendering

The game still authors a single animated pose and one hit record per inhabitant. The existing crowd and street actor systems choose visible rows. The wardrobe fitting room can replace a reserved row with a clothed HM08 avatar. The same actor stays available to aiming, navigation, item drops, companions and multiplayer simulation.

## Identity and motion

The resident's world and clothing key supplies the appearance seed. The HM08 head and frame use that key, the existing build, hair, iris, skin palette and age channels. Clothing uses the actual items, dyes and wearable gear. Infection changes the condition and weight of that identity. The close model maps garments onto available fitted patterns, so seams, prints and exact silhouettes can differ at a distance. Distinctive costumes and specialist uniforms keep their original rigs. Remote player avatars have a separate path.

The same world seed, resident ID, model and clothing reproduce the starting face on all four rigs. Switching infection stages holds the previous fit until its replacement is ready. The presentation follows the game's existing infection and death records. It does not create new story events that turn healthy actors into infected ones.

Changes in health immediately update bruises, blood and wear. A wounded resident loaded from a checkpoint uses their saved HP and original health roll. Rain and movement affect exposed skin and clothing. Shelter, underground rooms and the blood visibility option are respected. The exposure checks run at most every 160 ms unless health changes. Temporary wetness and sweat on population actors are reconstructed from current conditions. The renderer never overwrites the identity recipe or the actor's inventory.

Each nearby model reads the current animation texture, including interpolation, crossfades, stair corrections and live ragdoll poses. The four bind poses have different proportions. The adapter recovers joint rotations and local translations and aims the upper chest toward the same head centre used by the hit system. It preserves link lengths and the orientation of the head. A dying actor keeps their face, clothing and current palette. At rest their eyes stay closed and their facial animation clock stops.

The existing bands handle distant people, missing limbs, wound captures, wall clips, occupied vehicles and camera fades. That preserves their dedicated shader controls. A replacement only suppresses one instance after a successful fit. Pass masks follow the original band. No actor state is changed by promotion.

While an ordinary town resident waits for a fit, their stock mesh carries five RGB444 colours for skin, hair or headwear, shirt, trousers and shoes. The same three float channels also hold a small sleeve swatch and flags for headwear, reflective bands and short clothing. Region boundaries follow the bind pose and limb mask through animation. The source garment texture supplies shading. Team members, leaders and medics keep their separate tint signals. The four stock geometries have fixed hair, clothing and facial shapes, so this fallback approximates the character until a fitted cut is available. It uses the existing instance streams and draw budgets.

The common construction uniform keeps its high-visibility top, helmet and tools in the shared infected atlas. The visual row still uses the original occupation ID and preserves the same loot selection. Its safety colour represents the yellow uniform and can differ from orange regional stock.

## Scheduling and cost

Only the public library is accepted. One existing tailoring worker receives the compressed public bank once, retains one reusable solver and transfers baked coordinates without copying. The worker forgets the bank after 45 seconds without a new request. A blocked or unavailable worker leaves a bounded idle callback to do the same work. Every fitting room has one outstanding promotion and permits 1, 2 or 4 nearby models at the respective quality settings. Occupation, stage, seed, rig and blood settings are checked before reuse. Returning to the title cancels idle tasks, evicts fitted meshes and releases the library.

Screen coverage, crowd density and frame time select LOD 1, 2 or 3. The first includes facial animation. LOD 3 shares the fitted identity, tracks placement continuously and updates idle poses at 15 Hz or moving ones at 24 Hz. Attacks, hits, falls and photo mode use the current sample. Above 40 infected in view or 32 ms smoothed frame time, existing distant bands take over that work.

Distance changes reuse immutable baked positions. Screen-size hysteresis plus a three-frame promotion or twelve-frame demotion hold prevents rapid changes at a boundary. Street encounters can reserve one existing slot for a visible named person, leader or medic without changing the order of the weapon and collision system. The game still limits each submitted horde to 250 actors. The thousand-candidate CPU scenario below measures admission and culling at that limit.

## Reproduction

Run `node tools/human/crowd-benchmark.mjs` for the headless CPU scenario. This uses the four real animation rigs, an evenly spaced population on a flat sector, 1080p projection, highest quality, fixed 60 Hz input, 28 settling frames and 30 measured frames per row. The scene updates animation palettes, visibility and skeleton matrices. Texture images are placeholders. Processing time excludes GPU draws, physics, AI and worker startup. Counts include visible wardrobe, body and equipment batches in the colour pass. Geometry MiB counts each visible typed array once and excludes textures, shader programs, caches and total process memory.

The `bands` map counts actors after compaction. The `tiers` map counts geometry, including separate equipment. The `near`, `medium` and `far` fields count HM08 levels 1, 2 and 3 respectively. Live wardrobe limits are 10, 24 or 40 places per fitting room according to quality. Each promoted HM08 actor uses one of those places. A fitting room may start two regular assemblies per frame and keeps one HM08 promotion in progress. The [isolated rendering test](Human-load.md) bypasses these budgets and uses the same draw-range accounting.

One separate untimed check started with 251 in-frustum candidates and settled the scene for 28 frames on high quality. The fixture admitted 250 and omitted one. The colour pass used 40 fitted places. Two HM08 level 1 and two level 2 actors shared those places with 36 close wardrobe meshes.

| Colour pass | Actors | Predicted draws | Submitted triangles | Geometry bytes |
| --- | ---: | ---: | ---: | ---: |
| HM08 level 1 | 2 | 9 | 26,547 | 2,096,015 |
| HM08 level 2 | 2 | 9 | 12,845 | 1,530,922 |
| Wardrobe level 0 | 36 | 36 | 534,097 | 21,715,924 |
| Horde level 0 | 14 | 4 | 110,848 | 1,444,042 |
| Horde level 1 | 196 | 4 | 377,888 | 476,464 |
| Additional equipment | — | 3 | 8,596 | 183,724 |
| Whole scene | 250 | 65 | 1,070,821 | 26,982,547 |

The four HM08 bodies had space for 30,300 skin triangles. Clothing masks removed 11,229, leaving 19,071 skin triangles inside the submitted total. The conservative total with all skin restored would be 1,082,050. Shared geometry is counted once across the scene, so individual tier bytes overlap. The fixture has no GPU and uses placeholder images. These figures describe one colour-pass submission and exclude actual graphics memory, material compilation, shadows and reflections.

The following sample used Node 24.24.0 on a Ryzen 9 5950X. It describes the first crowd integration before the subsequent facial LOD refinements.

| Candidates | Submitted | HM08 L1 / L2 | Batches | Triangles | Geometry MiB | CPU median / p95 ms |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 1 | 1 / 0 | 4 | 22,355 | 2.09 | 0.25 / 0.29 |
| 10 | 10 | 4 / 0 | 24 | 173,144 | 8.76 | 1.05 / 1.24 |
| 50 | 50 | 4 / 0 | 60 | 701,174 | 27.58 | 1.16 / 1.49 |
| 100 | 100 | 4 / 0 | 65 | 824,417 | 28.10 | 1.05 / 1.11 |
| 250 | 250 | 2 / 2 | 65 | 1,111,632 | 28.00 | 0.88 / 0.98 |
| 500 | 250 | 0 / 4 | 65 | 1,099,088 | 27.05 | 0.62 / 1.36 |
| 1,000 | 250 | 0 / 2 | 58 | 1,093,352 | 26.19 | 0.78 / 0.83 |

Eight cold fits were timed separately from steady frames. The solver took 4.94 ms median and 13.08 ms maximum. The remaining main-thread outfit, skeleton and buffer construction took 9.01 ms median and 33.90 ms maximum. The benchmark executes the solver locally to isolate its CPU cost. The worker transfer is covered by the tests. These cold fits can still cause a frame hitch on slower devices.

Run `pnpm test tests/human-crowd.test.mjs tests/wardrobe-assembly.test.mjs tests/injured-crowd.test.mjs` to check both work lanes, pose decoding, crossfades, mask handling, admission, stale result rejection, a real four-rig pursuit and the transition to a moving ragdoll.
