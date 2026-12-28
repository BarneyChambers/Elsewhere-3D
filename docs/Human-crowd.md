# Nearby people and crowd rendering

The game still authors a single animated pose and one hit record per inhabitant. The existing crowd and street actor systems choose visible rows. The wardrobe fitting room can replace a reserved row with a clothed HM08 avatar. The same actor stays available to aiming, navigation, item drops, companions and multiplayer simulation.

## Identity and motion

The resident's world and clothing key supplies the appearance seed. The HM08 head and frame use that key, the existing build, hair, iris, skin palette and age channels. Clothing uses the actual items, dyes and wearable gear. Infection changes the condition and weight of that identity. The close model maps garments onto available fitted patterns, so seams, prints and exact silhouettes can differ at a distance. Distinctive costumes and specialist uniforms keep their original rigs. Remote player avatars have a separate path.

Each nearby model reads the current animation texture, including interpolation, crossfades, stair corrections and live ragdoll poses. The four bind poses have different proportions. The adapter recovers joint rotations and local translations and aims the upper chest toward the same head centre used by the hit system. It preserves link lengths and the orientation of the head. A dying actor keeps their face, clothing and current palette. At rest their eyes stay closed and their facial animation clock stops.

The existing bands handle distant people, missing limbs, wound captures, wall clips, occupied vehicles and camera fades. That preserves their dedicated shader controls. A replacement only suppresses one instance after a successful fit. Pass masks follow the original band. No actor state is changed by promotion.

## Scheduling and cost

Only the public library is accepted. One existing tailoring worker receives the compressed public bank once, retains one reusable solver and transfers baked coordinates without copying. The worker forgets the bank after 45 seconds without a new request. A blocked or unavailable worker leaves a bounded idle callback to do the same work. Every fitting room has one outstanding promotion and permits 1, 2 or 4 nearby models at the respective quality settings. Occupation, stage, seed, rig and blood settings are checked before reuse. Returning to the title cancels idle tasks, evicts fitted meshes and releases the library.

Screen coverage, crowd density and frame time select LOD 1 or 2. The first includes facial animation. At greater distance existing instanced and fitted bands share the same pose rows. The game still limits each submitted horde to 250 actors. A thousand simultaneous candidates stress admission and culling. They do not represent a thousand individually rendered HM08 figures.

## Reproduction

Run `node tools/human/crowd-benchmark.mjs` for the headless CPU scenario. This uses the four real animation rigs, an evenly spaced population on a flat sector, 1080p projection, highest quality, fixed 60 Hz input, 28 settling frames and 30 measured frames per row. The scene updates animation palettes, visibility and skeleton matrices. Texture images are placeholders. Processing time excludes GPU draws, physics, AI and worker startup. Counts include visible wardrobe, body and equipment batches in the colour pass. Geometry MiB counts each visible typed array once and excludes textures, shader programs, caches and total process memory.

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
