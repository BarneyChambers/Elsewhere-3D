# Procedural humans · implementation ledger

## Starting pair and boundaries

Game f91359b6 and atlas 3ba06da1 shipped with the same world identity. The atlas is a geographic viewer and generator, with no humanoid renderer. Keep the renderer-independent appearance format, modifier catalogue and deterministic population generator in the pinned atlas. Only the game needs Three.js, skinned meshes, editing, live wear, saves and room transport. Never fork the atlas or include geometry in a network packet.

The existing game already separates its invisible animation reference from the visible wardrobe. The reference carries 56 clips for the hiker, plus contact solvers and weapon, driving, climbing and seated poses. Preserve it as a motion source. Drive a new adaptive rig with the evaluated pose. Keep the current fitted wardrobe for old character codes and instant low-cost fallbacks. Ordinary crowds use shared instanced pose banks, with a small promotion budget and a worker for nearby individually tailored meshes. Keep those costs separate from hero rendering.

Use only graphical data from [MPFB2 revision 30c159e4](https://github.com/makehumancommunity/mpfb2/tree/30c159e4632ce72a6c0c6ec9650987cf432608cc). [Section C of the licence](https://github.com/makehumancommunity/mpfb2/blob/30c159e4632ce72a6c0c6ec9650987cf432608cc/LICENSE.md) covers the mesh, targets, modifiers, textures and rigs under CC0. Implement runtime and tooling independently. Use the indexed OBJ and compressed displacements directly to retain every helper and seam through compilation. No Blender installation or cloud service is required to play. Keep optional adult controls separate from the normal payload. Use opaque clothing for review and never authorize visibility preferences from an imported identity.

## Baseline · before integration

Run `node tools/human/benchmark.mjs` for the CPU comparison. Recorded on an AMD Ryzen 9 5950X with Node 24.24, two warm-ups and 25 generated hiker outfits. Rebuilding the visible geometry took 25.16 ms median, 43.42 ms p95. The first sampled outfit used 19,074 triangles and 929,622 bytes of attributes and indices. A legacy appearance was 53 bytes. Sampling the walk clip, updating the scene matrices and skin palette averaged 0.035 ms over 120 steps. The reference loader includes glTF texture removal and repacking in Node. It is not a player download timer.

Offline baseline build measured 100.66 MiB. A background Chrome session on an RTX 3090 Ti at 1280 × 720 with capture off logged 3 indexed draws and 56,824 submitted triangles per rendered starter frame including shadows. The preview redrew 8 times over 24 browser callbacks at roughly 10 ms each. Chrome's coarse heap sample was 199 MB for the page. Neither the callback interval nor the JS heap measures GPU time or VRAM.

## Work record

- Verified both origin tips, clean isolated topic pair, staged pin and generator identity with `pnpm atlas:check --remote`. Inspected both maps, the studio, motion, wardrobe, saves, peer transport, packaging and atlas bridge. Baseline build and browser smoke passed. Focused regression test exercises the actual skinned outfit and mixer with resource accounting.
- Next checkpoints are the source and licensing register, compressed morph packs, adaptive skeleton, tested descriptor and matching pin. Then exercise rendering, editing and save/room round trips before promotion into crowds. Record the measurements and limitations of each stage here.
- Release gates include code maps, focused tests and the batch preflight, then complete checks on the exact paired draft heads. No geography or save format change is intended.

## Geometry checkpoint

Atlas f6d7b7c adds the ordered schema and bounded H1 codes. On the development machine, 1,000 samples gave 13.6 µs median generation and 14.4 µs median decoding of generated 13-character identities. Seven edits cost about 45 characters. Appearance validation caches up to 64 known-good codes. World compatibility stays at the same generator revision.

[Body compiler and source verification](Human-core.md) describes the two target banks and replay of the import. The manifest records 592 detail targets, 336 adult macro targets and 102 expression targets. The 234 detail groups yield 300 controls with left and right separated, plus 11 macros. The public bank and optional extension have separate checks and budgets. All human data together have a 7 MiB compressed allocation in addition to the original 96 MiB inventory. No other file budgets were changed.

Run `node tools/human/rig.mjs ../mpfb2 --check` against the same checkout. Omit the flag to rebuild. This reads the indexed mesh, rig.game_engine.json and weights.game_engine.json directly from the reviewed Git revision. The compressed bank embeds the source hashes and CC0 declaration. It keeps 53 parent-ordered joints and four normalized unsigned 16-bit weights per vertex. Some vertices had up to seven influences. The worst retained set omits 23.8% before renormalization. Inspect bends and fingers after changing the rig.

At fit time, joint centres are averages of eight transformed vertices each. Bind inverses are translations in character space. At pose time, segments follow the game animator with bind-axis correction, elbow-pole two-link reaching and deformed sole support. The invisible source remains independent of the new palette. Initial tests exercise standing, walking, sprint, crouch, dialogue and death clips at three heights. These validate numeric stability, contact samples and bone lengths. They do not establish visual fit on all animations.

## Studio, actor and equipment checkpoint

The same H1 character now drives the start screen, Survivor Studio, live player, inventory and visible peer actors. The editable profile remains independent of its state over time. A local extension file must match this build's digest and size. Its target data is absent from the game payload. Public actors use the public bank even while the extension is loaded. See [saves and room transport](Human-network.md) for the replication boundaries and [equipment](Human-gear.md) for clothing anchors.

In the first two Chrome passes the Hiker and Mechanic rendered on desktop and at 390 pixels wide. Softening the brow cutoff and generating follicles on both face triangles improved the bearded starter. A second pass found hard hair highlights, stubble inherited by the Mechanic and a light line through closed lips. Recheck after the next rebuild. An offline game started in Northwick with the same Hiker visible on the street and in the backpack. The test session used the repository's pointer-free helper. All 100 selected tests of the editor, player, inventory and motion passed, plus 13 equipment, material and fitting checks. The multiplayer checks exercise session join, restart, player state and reconnection. Four novelty costumes retain their own complete silhouette.

## Integrated review · 28 December

The inspector renders a fixed population of 240 faces with and without styling. It also reproduces expressions, speech, lighting, relatives, motion, infection, materials, outfit coverage, extreme proportions and the four fitted mesh levels. The [render benchmark](Human-load.md) exercises the instanced fifth level. Its 1,000 distant bodies required four draws. Production retains the existing population limits. Visual review found two town rigs looking at the sky. Correcting their bind rotations fixed the heads in the 10, 50 and 100 actor rerenders.

- The first body scan flagged seven of 2,048 shapes. The [local contact correction](Human-core.md) closed the lip and fold gaps. Rerunning `node tools/human/core-diagnostics.mjs --samples=2048 --intersections` on the public hero bank found zero invalid bodies and no nonadjacent transverse triangle crossings. This test covers rest bodies. It cannot certify every moving or dressed combination.
- The [studio](Survivor-studio.md) now includes 26 skinned drag points and a 63-tile wardrobe. The offline browser review followed controls across portrait, landscape and desktop sizes, undo, region reset, favourites, invalid input and opt-in file validation. Anatomical controls stay inside opaque base layers.
- [Equipment](Human-gear.md) now follows the adaptive rig, including first-person hands and sleeves, held items, a fitted riding helmet and the chest lamp. [Crowd promotion](Human-crowd.md) prioritizes named actors, preserves a visible figure while a replacement is prepared and carries injury severity into the fitted material. [Muscle and breathing fields](Human-tissue.md) run on the hero.
- A review of the lowest fitted level showed a missing patch of scalp. Keeping the next denser cap for fragile cuts restored coverage. The upgraded portrait shader and collar were reviewed on the same seeds. Further inspection of headwear and poses is in progress.

## Responsive refitting

Use `node --expose-gc tools/human/hero-benchmark.mjs` to compare with the original CPU sample. This includes CPU mesh generation, morphing, binding and disposal between trials. It substitutes empty Three textures for DOM image decoding. On the original 5950X machine the first optimized run measured the following milliseconds across 32 warmed samples per edit.

| Operation | Median | p95 |
| --- | ---: | ---: |
| Skin tone | 0.39 | 0.64 |
| Left iris colour | 0.36 | 0.45 |
| Hair length | 2.04 | 2.35 |
| Nose width | 2.43 | 2.91 |
| Left eye size | 2.16 | 2.38 |
| Height | 8.81 | 9.35 |
| Decode, build and fit a fresh hero | 13.74 | 24.71 |
| Walk with both skeletons and face | 0.12 | 0.16 |

Pigment edits originally took about 8 ms. The fitting code now records primitive dye and dimension values and checks changed body IDs against each piece's cage. Neutral sampling also restores any active breathing field. Regression tests compare the incrementally updated garment positions, normal vectors, colours, masks and prints with a clean build. A second memory run with two explicit collections separated by event-loop turns counted 31,161,987 bytes of ArrayBuffers after warmup and the same total after the next 35 builds and disposals. Heap changed by +36,096 bytes. Renderer caches and GPU memory are separate.

Release review still needs the packed-game checks and complete paired CI. Keep both working branches aligned with the pinned atlas throughout.

## Animation and geometry review

Run `node tools/human/motion-audit.mjs` for eight times per clip on three profiles and three reference rigs. The first run found a 41.01 mm error when kneeling. The new contact solver evaluates the vertical row of each contributing skin matrix on the visible sole vertices. Source lift is kept for takeoff. The independent audit calls Three's skinned vertex API. Across 4,104 poses, with 3,168 ground samples, the maximum error relative to the intended flat-ground lift was below 0.001 mm. Segment lengths stayed within 1e-5 metres. This measures vertical agreement, not sliding, terrain clearance, ragdoll contacts or every possible combination of equipment.

In the bench fixture the tallest test character initially sat almost 38 cm above the cushion. The seated solver samples exposed skin and the actual clothes near the pelvis and compares the hands with a temporary height field over the thighs or desk. Short legs can hang when the floor cannot be reached without losing support. The three test heights placed both palms about 3 mm above a 78.6 cm desk. The nine-case regression also covers transition out of a stool, bench and desk, plus a translated scene origin.

The revised studio has editable percentages, actual height, improved reset behaviour and a fixed five-light configuration with selectable environments. The browser recorded 26 consecutive slider samples with one rendered model per sample. The first median intervals were 16.5 ms for height and 10 ms for chin width. Subsequent CPU work removed a second full normal calculation, computes normals only at tissue samples and reuses contiguous buffers for cloth. Normal vectors match Three’s output exactly on the test panels. On the same machine the updated height edit measured 4.28 ms median, 4.88 ms p95. Hair length measured 0.83 ms median. The [face audit](Human-face.md) follows independent eyelids and speech.

The [crew adapter](Human-companions.md) uses public appearances for the companion and Team. A clothing change on an infected corpse reuses its baked shape. Healthy and infected residents with the same ID, rig and outfit start from the same clothes. Gameplay decides whether those records persist.

## Packed gameplay, equipment and stress tests

The [compiler](Human-compiler.md) recreated all four banks and the source reports from verified inputs. A clean extraction of the approved 165 system files reproduced the same bytes. Editing a beard recipe invalidated the outfit job alone. Private target columns share public immutable storage. The incremental array cost for the bank was 809,568 bytes before instance-specific work.

The packed [live review](../tools/human/live-review.mjs) follows an H1 starter from the studio onto a street, rotates the paused inventory model and checks pistol and rifle views. The offline browser observed the HM08 skin shader drawing 15,816 body triangles in the street and 6,712 in the first-person sleeve pass, with no browser errors or network requests. Prop contacts now follow the middle knuckles, thumb rotations and reload release. A small overlap is still visible near the pistol grip in the close sight view.

A separate editor run sampled 26 consecutive frames each for height and chin width on the same hardware. Median intervals were 10.2 and 10.0 ms. The 95th percentiles were 11.9 and 10.2 ms. The [inspector](Human-inspector.md) now checks issued clothing and can regenerate any part of a distribution as JSON lines. A condition pass corrected missing local garment wear and the skirt handoff near the hip. A repeat CPU surface audit of 324 views found zero exposed samples out of 3,207,374 protected samples.

Public population generation never samples the optional extension. The first dedicated geometry stress check varied all 17 optional values over their entire ranges. Of 2,048 valid shapes, 510 showed transverse intersections, particularly at the midline and where large torso changes combined. That separate test drives the next correction pass.
