# Procedural humans · implementation ledger

## Humanoit creation and transfer

The game adapts the open-source [Humanoit editor at 9590657](https://github.com/azakhary/humanoit/tree/959065747c8c8a414a30b73dd648870ffa357086) under its [MIT notice](../src/human/humanoit/LICENSE). The [upstream asset terms](https://github.com/azakhary/humanoit/blob/959065747c8c8a414a30b73dd648870ffa357086/LICENSES.md) distinguish editor code from separately licensed data. No character packages, DNA, artwork, face presets, motion files or material maps from that project ship in this game.

The [creation adapter](../src/human/creator.js) samples the Momentum bind-space sculpt in centimetres. Bone-length coefficients and local surface displacements drive H1 morph targets. [Facial controls](../src/human/humanoit/face.js) pair the two sides of each landmark while keeping residual asymmetry. Relative adult ageing moves soft tissue around a neutral age of 30. The H1 age channel still spans 18–90. The additional tissue layer reaches its limits at 20 and 80.

Survivor starters use the existing appearance traits. The studio, profile tiles and crowd use deterministic recipes. A zombie retains the same person across infection stages and wardrobe changes. Each stage applies a temporary Humanoit tissue layer to hollow the cheeks and eye sockets while keeping the skull and saved age. [Distant crowds](../src/human/humanoit/frame.js) sample only three torso widths for the instanced body and its fitted clothing. Near actors use the same build inputs plus the full HM08 shape. Identity generation stays outside the per-frame pose update.

The [studio fitter](../src/human/body-studio.js) measures the same body vertices as the animation skeleton and solves height after edits. It works from the original decoded appearance for each gesture. Undo restores the saved recipe. Existing saves and co-op profiles decode directly, so loading never applies a second sculpt. The world generator, collision heights, clothing geometry, animation bank and H1 protocol stay independent of the editor.

[Project transfer](../src/human/humanoit/project.js) reads only named v3 controls and supported pinned measurements. The game reads a bounded local manifest using the [fflate library](../src/human/humanoit/fflate.LICENSE) shipped with Three.js. See [Survivor Studio](Survivor-studio.md#humanoit) for the transfer limits and [the integration tests](../tests/humanoit.test.mjs) for coverage.

Run `node tools/human/humanoit-review.mjs` against the current packed game with Playwright available. It exercises the live editor, preview-only infection stages, local project transfer, undo, saved looks and narrow screens in a single offline browser with pointer capture disabled.

## Starting pair and boundaries

Game f91359b6 and atlas 3ba06da1 shipped with the same world identity. The atlas is a geographic viewer and generator, with no humanoid renderer. Keep the renderer-independent appearance format, modifier catalogue and deterministic population generator in the pinned atlas. Only the game needs Three.js, skinned meshes, editing, live wear, saves and room transport. Never fork the atlas or include geometry in a network packet.

The existing game already separates its invisible animation reference from the visible wardrobe. The reference carries 56 clips for the hiker, plus contact solvers and weapon, driving, climbing and seated poses. Preserve it as a motion source. Drive a new adaptive rig with the evaluated pose. Keep the current fitted wardrobe for old character codes and instant low-cost fallbacks. Ordinary crowds use shared instanced pose banks, with a small promotion budget and a worker for nearby individually tailored meshes. Keep those costs separate from hero rendering.

Use only graphical data from [MPFB2 revision 30c159e4](https://github.com/makehumancommunity/mpfb2/tree/30c159e4632ce72a6c0c6ec9650987cf432608cc). [Section C of the licence](https://github.com/makehumancommunity/mpfb2/blob/30c159e4632ce72a6c0c6ec9650987cf432608cc/LICENSE.md) covers the mesh, targets, modifiers, textures and rigs under CC0. Implement runtime and tooling independently. Use the indexed OBJ and compressed displacements directly to retain every helper and seam through compilation. No Blender installation or cloud service is required to play. Keep optional adult controls separate from the normal payload. Use opaque clothing for review and never authorize visibility preferences from an imported identity.

## Baseline · before integration

Run `node tools/human/benchmark.mjs` for the CPU comparison. Recorded on an AMD Ryzen 9 5950X with Node 24.24, two warm-ups and 25 generated hiker outfits. Rebuilding the visible geometry took 25.16 ms median, 43.42 ms p95. The first sampled outfit used 19,074 triangles and 929,622 bytes of attributes and indices. A legacy appearance was 53 bytes. Sampling the walk clip, updating the scene matrices and skin palette averaged 0.035 ms over 120 steps. The reference loader includes glTF texture removal and repacking in Node. It is not a player download timer.

Offline baseline build measured 100.66 MiB. A background Chrome session on an RTX 3090 Ti at 1280 × 720 with capture off logged 3 indexed draws and 56,824 submitted triangles per rendered starter frame including shadows. The preview redrew 8 times over 24 browser callbacks at roughly 10 ms each. Chrome's coarse heap sample was 199 MB for the page. Neither the callback interval nor the JS heap measures GPU time or VRAM.

## Work record

- Verified both origin tips, clean isolated topic pair, staged pin and generator identity with `pnpm atlas:check --remote`. Inspected both maps, the studio, motion, wardrobe, saves, peer transport, packaging and atlas bridge. Baseline build and browser smoke passed. Focused regression test exercises the actual skinned outfit and mixer with resource accounting.
- The [developer guide](Human-development.md) connects source verification, compilation, authoring, gameplay, saves, room transport, crowd admission and the checks for each change.
- Release gates include code maps, focused tests and the batch preflight, then complete checks on the exact paired draft heads. Geography remains unchanged. Existing saves retain their previous appearance unless explicitly upgraded. Fitted saves add optional recipe and condition fields.

## Geometry checkpoint

Atlas f6d7b7c adds the ordered schema and bounded H1 codes. On the development machine, 1,000 samples gave 13.6 µs median generation and 14.4 µs median decoding of generated 13-character identities. Seven edits cost about 45 characters. Appearance validation caches up to 64 known-good codes. World compatibility stays at the same generator revision.

[Body compiler and source verification](Human-core.md) describes the two target banks and replay of the import. The manifest records 592 detail targets, 336 adult macro targets and 102 expression targets. The 234 detail groups yield 300 controls with left and right separated, plus 11 macros. The public bank and optional extension have separate checks and budgets. All human data together have a 7 MiB compressed allocation in addition to the original 96 MiB inventory. No other file budgets were changed.

Run `node tools/human/rig.mjs ../mpfb2 --check` against the same checkout. Omit the flag to rebuild. This reads the indexed mesh, rig.game_engine.json and weights.game_engine.json directly from the reviewed Git revision. The compressed bank embeds the source hashes and CC0 declaration. It keeps 53 parent-ordered joints and four normalized unsigned 16-bit weights per vertex. Some vertices had up to seven influences. The worst retained set omits 23.8% before renormalization. Inspect bends and fingers after changing the rig.

At fit time, joint centres are averages of eight transformed vertices each. Bind inverses are translations in character space. At pose time, segments follow the game animator with bind-axis correction, elbow-pole two-link reaching and deformed sole support. The invisible source remains independent of the new palette. Initial tests exercise standing, walking, sprint, crouch, dialogue and death clips at three heights. These validate numeric stability, contact samples and bone lengths. They do not establish visual fit on all animations.

## Studio, actor and equipment checkpoint

The same H1 character now drives the start screen, Survivor Studio, live player, inventory and visible peer actors. The editable profile remains independent of its state over time. A local extension file must match this build's digest and size. Its target data is absent from the game payload. Public actors use the public bank even while the extension is loaded. See [saves and room transport](Human-network.md) for the replication boundaries and [equipment](Human-gear.md) for clothing anchors.

In the first two Chrome passes the Hiker and Mechanic rendered on desktop and at 390 pixels wide. Softening the brow cutoff and generating follicles on both face triangles improved the bearded starter. A second pass found hard hair highlights, stubble inherited by the Mechanic and a light line through closed lips. Later contact sheets verified the corrected hairline and lip shading. An offline game started in Northwick with the same Hiker visible on the street and in the backpack. The test session used the repository's pointer-free helper. All 100 selected tests of the editor, player, inventory and motion passed, plus 13 equipment, material and fitting checks. The multiplayer checks exercise session join, restart, player state and reconnection. Four novelty costumes retain their own complete silhouette.

## Integrated review · 28 December

The inspector renders a fixed population of 240 faces with and without styling. It also reproduces expressions, speech, lighting, relatives, motion, infection, materials, outfit coverage, extreme proportions and the four fitted mesh levels. The [render benchmark](Human-load.md) exercises the instanced fifth level. Its 1,000 distant bodies required four draws. Production retains the existing population limits. Visual review found two town rigs looking at the sky. Correcting their bind rotations fixed the heads in the 10, 50 and 100 actor rerenders.

- The first body scan flagged seven of 2,048 shapes. The [local contact correction](Human-core.md) closed the lip and fold gaps. Rerunning `node tools/human/core-diagnostics.mjs --samples=2048 --intersections` on the public hero bank found zero invalid bodies and no nonadjacent transverse triangle crossings. This test covers rest bodies. It cannot certify every moving or dressed combination.
- The [studio](Survivor-studio.md) now includes 26 skinned drag points and a 63-tile wardrobe. The offline browser review followed controls across portrait, landscape and desktop sizes, undo, region reset, favourites, invalid input and opt-in file validation. Anatomical controls stay inside opaque base layers.
- [Equipment](Human-gear.md) now follows the adaptive rig, including first-person hands and sleeves, held items, a fitted riding helmet and the chest lamp. [Crowd promotion](Human-crowd.md) prioritizes named actors, preserves a visible figure while a replacement is prepared and carries injury severity into the fitted material. [Muscle and breathing fields](Human-tissue.md) run on the hero.
- A review of the lowest fitted level showed a missing patch of scalp. Keeping the next denser cap for fragile cuts restored coverage. The upgraded portrait shader and collar were reviewed on the same seeds. The later hair and equipment passes below used these same identities.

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

The initial pair shipped in [game #434](https://github.com/BarneyChambers/Elsewhere-3D/pull/434) and [atlas #189](https://github.com/BarneyChambers/Elsewhere/pull/189). [Game #435](https://github.com/BarneyChambers/Elsewhere-3D/pull/435) followed with the clothing, hair and equipment changes. Both game releases passed the full candidate and main checks and the published pair check at atlas f6d7b7c1.

## Animation and geometry review

Run `node tools/human/motion-audit.mjs` for eight times per clip on three profiles and three reference rigs. The first run found a 41.01 mm error when kneeling. The new contact solver evaluates the vertical row of each contributing skin matrix on the visible sole vertices. Source lift is kept for takeoff. The independent audit calls Three's skinned vertex API. Across 4,104 poses, with 3,168 ground samples, the maximum error relative to the intended flat-ground lift was below 0.001 mm. Segment lengths stayed within 1e-5 metres. This measures vertical agreement, not sliding, terrain clearance, ragdoll contacts or every possible combination of equipment.

In the bench fixture the tallest test character initially sat almost 38 cm above the cushion. The seated solver samples exposed skin and the actual clothes near the pelvis and compares the hands with a temporary height field over the thighs or desk. Short legs can hang when the floor cannot be reached without losing support. The three test heights placed both palms about 3 mm above a 78.6 cm desk. The nine-case regression also covers transition out of a stool, bench and desk, plus a translated scene origin.

The revised studio has editable percentages, actual height, improved reset behaviour and a fixed five-light configuration with selectable environments. The browser recorded 26 consecutive slider samples with one rendered model per sample. The first median intervals were 16.5 ms for height and 10 ms for chin width. Subsequent CPU work removed a second full normal calculation, computes normals only at tissue samples and reuses contiguous buffers for cloth. Normal vectors match Three’s output exactly on the test panels. On the same machine the updated height edit measured 4.28 ms median, 4.88 ms p95. Hair length measured 0.83 ms median. The [face audit](Human-face.md) follows independent eyelids and speech.

The [crew adapter](Human-companions.md) uses public appearances for the companion and Team. A clothing change on an infected corpse reuses its baked shape. Healthy and infected residents with the same ID, rig and outfit start from the same clothes. Gameplay decides whether those records persist.

## Packed gameplay, equipment and stress tests

The [compiler](Human-compiler.md) recreated all four banks and the source reports from verified inputs. A clean extraction of the approved 165 system files reproduced the same bytes. Editing a beard recipe invalidated the outfit job alone. Private target columns share public immutable storage. The incremental array cost for the bank was 809,568 bytes before instance-specific work.

The packed [live review](../tools/human/live-review.mjs) follows an H1 starter from the studio onto a street, rotates the paused inventory model and checks pistol and rifle views. The offline browser observed the HM08 skin shader drawing 15,816 body triangles in the street and 6,712 in the first-person sleeve pass, with no browser errors or network requests. Prop contacts now follow the middle knuckles, thumb rotations and reload release. This run exposed an overlap near the pistol grip that prompted the release checks below.

A separate editor run sampled 26 consecutive frames each for height and chin width on the same hardware. Median intervals were 10.2 and 10.0 ms. The 95th percentiles were 11.9 and 10.2 ms. The [inspector](Human-inspector.md) now checks issued clothing and can regenerate any part of a distribution as JSON lines. A condition pass corrected missing local garment wear and the skirt handoff near the hip. A repeat CPU surface audit of 324 views found zero exposed samples out of 3,207,374 protected samples.

Public population generation never samples the optional extension. The first dedicated geometry stress check varied all 17 optional values over their entire ranges. Of 2,048 valid shapes, 510 showed transverse intersections, particularly at the midline and where large torso changes combined. The [source repair and contact guard](Human-core.md) reduced this to zero invalid bodies and zero transverse crossings for the same 2,048 cases. Of those, 321 needed a local adjustment. The smallest scale applied to the combined local displacement was 0.3984375. The original requests remain available for editing and the studio reports the fit. The median CPU bake measured 5.48 ms, p95 9.20 ms.

## Integration and second visual review

- Reconciled game main 051ad71b with this topic and retained atlas f6d7b7c over 3ba06da1. The [asset compiler](Human-compiler.md) caught a stale distant hair cut after a fringe correction. The first rebuild lost curl anchors at the temples. Locking both temple arcs during simplification restored the contact all the way to level 3. The incremental job changed the outfit alone. Reprocessing both independent source extractions produced the same 3,130,358 bytes, SHA-256 `c6a445cc5f6ad0e76dc05216d27ca862c838cae14431d53851be8e4f6e7c28f1`. The 63-tile sheet uses 112,194 bytes.
- Fixed a sideburn rectangle caused by filling transparent texels, a gap under the curly cut and a white reflection along closed lips. The contact sheets now preserve iris fibres and pupil contrast at advanced infection. Both eyes cloud at different rates. Fine hair still uses cards. A six-outfit sweep returned zero visible protected samples across 216 projections. Under extreme magnification a broader five-body sweep still found three near the vest armhole and two at the shorts hem at level 3.
- The [vehicle adapter](Human-vehicle.md) checks 477 helm poses and 810 cycle poses. The tested moving grip sockets remain within 2 mm. The shortest riders can rise off the saddle and lean toward a planted shoe. Extreme height in low enclosed cabins can require a temporary visual scale down to 0.76. A short passenger may have up to 100 mm of space under the shoes in a deep van. These approximations never affect standing height, saved data or gameplay physics.
- A reload in the packed game exposed an upper sleeve across the camera. The eye pass now moves only the proximal sleeve in view space and frees its material on refit. The prop hand retains its grip while the other travels to the magazine. The offline review verifies ten actual skin draws, including the reload and return, and inspects both the street and inventory. Digital contact probes allow some interior overlap. Heavy gloves and every separately authored prop still require visual judgment.
- A clean-shaven survivor stays that way. Portrait and close character now share hair and greying. The room launch keeps the offline wardrobe intact. A fixture followed ten residents through injury, departure and return with matching identities. Corpse, equipment change, rejoin and model replacement checks reuse the same recipe. For ordinary residents the renderer restores exposure from current conditions. The game still controls which people return.

## Release validation

The first paired game candidate exposed two failures in the [boat network suite](../tests/boat-network.test.mjs). A playback observer creates its cooperative session before receiving any greeting. The new filter assumed a greeting was present. Supplying an empty default preserves the observer path while still validating every supplied appearance. Both failures reproduced locally. The six affected suites passed all 54 cases after the fix, including boat handoffs, disconnect recovery, peer authority, service stations and appearance filtering.

The final asset set produced 240 distinct combinations of the sampled facial controls in the inspector. At 1600 × 900 on the same RTX 3090 Ti, 1,000 fully instanced figures used four draws, 542,000 triangles and 2.48 ms median GPU time. Ten close figures used 51 draws and 4.08 ms median GPU time. This is an isolated render test. The new hero build measured 10.13 ms median CPU and 15.07 ms p95 over 32 samples. The first visible hero had 50,598 triangles and walking took 0.173 ms median. The older outfit used fewer triangles and its motion sample was cheaper.

## Headwear review after the paired release

Both [game #434](https://github.com/BarneyChambers/Elsewhere-3D/pull/434) and [atlas #189](https://github.com/BarneyChambers/Elsewhere/pull/189) merged at their tested revisions. A further pass over portraits 151–240 showed the side part of a bob emerging through a fedora on seed 4108770126. The same error affected a cap on 1090324395. The old linear shrink left broad locks outside and pulled shorter cuts through the temples.

The revised fit follows each head's elliptical sections inside the lining, turns the fringe towards the ears and lets the lower strands fall freely. The new [Hat fit sheet](Human-inspector.md) pairs all 11 choices. A cross-section check measures eight directions through the actual triangles. Six heads, ten nonempty cuts, two hats, two length and volume settings and four detail levels give 960 combinations. At five depths from 10.5% to 22% of head height, 111 originally projected outside the upper crown, by up to 24.1 mm. The same sweep found none after the correction. A second scan of 3,512 fits on the 240 generated heads found none there either. These are static upper-crown samples. The open brim, fine strands and moving shoulders still need visual inspection. The first 54 focused checks passed across the inspector, outfit, refit, gear, avatar and batch suites.

## Moving hems and reduced meshes

The first distant clothing checks missed a shin under the trouser panel, a rear shoulder near a vest opening and a short hem during a sprint. The [fit inspector](Human-inspector.md) now uses the chosen body level and worn equipment and reports which source triangles remain visible. The compiler records masks per garment and level. Four poses and angles, four lower layers and four levels across 20 people give 1,280 views. The initial sweep exposed 332 protected samples. The final sweep exposed zero of 25,362,624. The maximum outline discrepancy was 0.93%, including shoes. Reproduce with `node tools/human/outfit-audit.mjs --sweep`. This measures selected protected regions. It cannot establish freedom from clipping under all animation blends.

A second review compared the unposed body at each level. On the first 256 generated bodies the previous distant mesh showed 693 interior crossing pairs. [Preserving thin folds](Human-core.md#facial-detail-by-distance) at compile time removed the measured crossings while keeping the same triangle counts. The three reduced levels passed 2,048 generated bodies apiece. An independent uncached rebuild reproduced the binary banks. The contact scan allows edge contact and ignores coplanar overlap. Strongly turned normals remain an inspection signal, especially around the mouth when posing. The high-detail sculpt, population, saves, atlas pin and network format remain unchanged.

## Backpacks and the rear hairline

A side view with the student kit exposed a gap of about 5 cm behind the upper back. The trouser and hip envelope had placed the entire rigid frame behind the widest part of the torso. [Gear fitting](Human-gear.md) now samples the pack and the actual clothing at each support. A separate precision check keeps the attached buckles and straps together. In 252 unarmoured fits across 42 bodies and six packs, the smallest sampled clearance was 3 mm. The largest nearest upper support gap was 25 mm. Nine large expedition packs exceeded 18 mm. The plate carrier check still measures 1–9 mm. These are unposed samples. Crouching and animated gear need separate review.

The long, braided and tied cuts now gather behind the head when the character wears a backpack. Removing it restores the loose skin weights and geometry. A side view of the first pass exposed a hollow roll. The final curve winds towards the centre of the nape. The 63-tile sheet shows the three loose lengths from behind. It uses 114,636 bytes. The editor's hat, clothing and identity fields stay independent.

The minimum-volume check identified a missing surface on distant braids. The [reducer](../tools/human/outfit-lod.mjs) retains crown points before spending triangles on long locks. The revised bank adds 2,414 compressed bytes over the garment-mask update and up to 130 more drawn triangles at level 3. The close meshes keep their counts. On twelve heads, ten cuts, four levels and seven lateral positions, all 12,940 rays reaching the top 48% of the skull hit hair first. The test considers geometry, including transparent cards. It excludes the lower edge of the cut where sparse tips can still reveal scalp. A new hat sweep covered 960 focused and 7,000 additional cut and crown combinations. None extended past the sampled upper band.

## In-game equipment preview

**Preview → Equipment** applies real [wardrobe items](../src/human/editor-model.js) to the edited survivor. Each kit follows the chosen stage of infection. Standalone packs turn towards the rear to show the hair and straps. Removing the kit leaves the preview camera in place. Leaving the panel restores the original editing view. The 26 focused studio and link checks passed. In a packed, offline browser the daypack, heavy armour, medic kit and unequipped character submitted distinct geometry. Reset and exit both cleared the kit, the exact code survived and the editor fit the tested phone and desktop viewports. The same run also checked both import paths, direct manipulation, history, gallery and private settings.

## Shoulder straps and armour

An equipment close-up revealed up to 139 mm between the middle of a shirt and the old heavy plate. A pack could cut into the back of the same wearer's shoulder. The [carrier pattern](../src/human/gear-carrier.js) now measures the actual garment, including both sides of an open coat. The plates clear the arm sockets, the shoulder webbing inherits the fitted fabric's joint weights and the two ends of the harness stay on the rigid load. Small fasteners and pouches disappear with distance. The [Inspector](Human-inspector.md) offers the same eight overlays as the game, plus its 136 issued outfits.

After checking front, side and rear views, a second pass replaced the abrupt turn below the buckle. The nearby mesh also needed its own reduced harness. Across 42 generated people, three tops, four levels and both carriers, the 6,048 central support samples at rest measured 8.4 to 34.3 mm. Over the shoulders, all 10,080 daypack samples cleared the garment on the two closest levels, including a field jacket, parka and loaded plate. These checks sample the static fit. The corners of pockets and moving cuffs can still touch under a deep bend. The 123 focused tests passed, including wardrobe, gameplay, inspection, fitting and studio checks. Save data, damage, inventory and the atlas revision are unchanged.

## Continuous age and frame edits

The renderer switched skin textures at 59 years and at the midpoint of the frame control. In two locked browser close-ups, a single code step at each threshold changed 48,038 and 56,996 pixels respectively by more than five levels of mean absolute RGB difference in an 8-bit face sample. Repeating the same steps with [continuous blending](../src/human/skin.js) changed six pixels in each case. These figures describe this camera and the two sampled identities. The Inspector now checks both small and large changes on its own source face.

All four source maps were already in the pack. Blend their linear colours smoothly from ages 34 to 84 and from frame settings 18% to 82%. At the endpoints only the relevant sources are sampled. Active actors share textures. No per-person texture upload, new asset file, saved field or draw call is required. In the one-, ten- and fifty-person tests, the new variant referenced one extra 4 MiB base map in each scene. A single subject in both transition bands can reference up to three additional maps compared with a hard switch. Mip levels and driver costs are additional. All 66 focused tests passed.

## Portrait details

The eye shader follows the pixel footprint at the outer iris, keeping the separate pupil control. The lids cast a softer shadow towards the edges of each eye. The broad reflection follows closure while a small glint remains below the moving lid. The short crop now follows the lock pattern at both temples and tapers at the neck. This removed a square patch above the ear and a point hanging behind the neck in the inspected profiles. The hair uses overlapping cards. At grazing angles their cut edges can still show.

The [Inspector](Human-inspector.md) has an eye camera and a sheet for comparing the same eye across 12 views. Under the reference light the average change per colour channel was 4.92 levels for colour, 4.25 for iris size, 3.75 for pupil size, 5.48 for horizontal tracking and 9.23 for the second half of a blink. These measure visible changes on one seed. They cannot judge aesthetics or certify eyelid fit across the population. The 63 refreshed wardrobe tiles use 115,016 bytes. All 98 focused tests passed, along with the browser review.

## Release and future work

Run the focused checks and [paired release procedure](Batching.md) for a new candidate. Confirm that the full main-bound workflows cover both reviewed revisions. For follow-up passes, preserve the original benchmark seed and compare GPU, draw and memory totals separately. Revisit unfamiliar uniforms on the dedicated fallback path, large expedition packs, extreme cabin clearances and cloth under compound motion before widening automatic admission. Test weaker devices before raising the live population cap. The 1,000-person render benchmark excludes AI, physics, streaming and network costs.
