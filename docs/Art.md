# Art and sound

A normal build reads the processed assets in this repository. Play, build and test work without an asset service, a creator account or a network connection once dependencies and the submodule are present.

## Reviewing a processed asset

Run `pnpm review:assets` to rebuild the [technical register](../tools/asset-review.mjs) in `dist/asset-register.json`. Each entry links the processed path and SHA-256 to a source reference, transformation and destination. Original model hashes are separate. Git dates describe the latest commit visible in this checkout, which can be shallow. They do not establish a creation date. The fourteen vehicle GLBs remain survey references. Guide plates belong to the field guide. Neither group is packed into the main game.

1. Keep the previous processed file and its source record in Git. Use the converter named in the register. Check metres, ground pivot, orientation, seams, materials, motion and the player view. The [format checks](../tools/asset-formats.mjs) also read the actual vertex and index buffers and enforce byte and geometry limits.
2. Verify the source record and the exact processed digest before updating [runtime hashes](../tools/runtime-assets.json). Run `pnpm build` and inspect the result. Compare the licence text and requested credit, including modifications, with the source.
3. Append a record to [asset reviews](../tools/asset-reviews.json) with path, sha256, status, reviewer, date in YYYY-MM-DD format and evidence reference. Keep personal contact details and private documents out of the record. The last decision for those bytes applies. Rejected bytes fail verification. Reverting the file and digest to the previous approved version restores its decision.
4. Run `pnpm verify:release` from a clean commit. Use `pnpm review:assets --require-approval` to check for pending decisions before a public release. A clean technical check alone does not establish permission. The music sleeve illustration still requires a source record.

The Field guide links full notices under Credits. Open Help in the standalone atlas or Credits and licences in either studio. These texts are also available offline.

## Field guide for the first playable pass

Millham sets the reference. Keep the graphic silhouette and let the light describe the planes. Protect a clear outline around the survivor even with the HUD and introduction visible.

| Surface | Display-space paint | Shape and scale |
| --- | --- | --- |
| Quay | `#8d8171` | Four-metre concrete pours anchored to the survey. Break up the tone inside each panel and fade fine joints with distance. |
| Crane and funnel | `#974b39` and `#723836` | Separate structural oxide from darker painted steel. Put hardware at connections and take it out of the far mesh. |
| Hull and bridge | `#263b46` and `#c8c7bd` | Maintain long horizontal bands. Concentrate wear at the waterline and drainage streaks. |
| Dock marking | `#d29b46` | Thin strip and cap. Reserve the strongest amber silhouette for the hiker. |
| Infected workwear | `#d1d2cb`, `#3c5770`, `#a3433b` | Weathered cloth, muted whites, distinct occupational trims. Check all four fittings at every distance. |

Keep grain and seams in the material's coordinate space. The screen pass applies restrained colour, a cooler dark range and a subtle vignette. The main shader compresses bright surfaces before writing the byte target. Check a face in shade, lettering against dark glass and wet road highlights after each change.

### Review route

1. Start the **Garden stair** postcard. Enter number 138 on Kirkden Street. Walk, run and brake on each foot, turn on the landing and reach the garden. Check the first riser in both directions on all three survivor rigs.
2. Compare **Millham Trader**, **Forest watch**, **Neon rain** and **Blue hour** under fixed settings. Look for clipped surfaces, texture crawl, lost silhouettes and changes to reflective patches on a quick turn.
3. Check the Ember-Field crowd both in motion and paused. The three families share existing pose slots. Compare the support foot and hips, then walk to jog transitions. Inspect job silhouettes before using fabric colour as a cue.

Capture with `?capture=off` and an unchanging viewport. Keep asset conversion recipes below as source records. When producing new material, match the in-game values above under the target lighting.

## Survivors and infected

The character sources are the CC0 rigged versions from [Grab3D](https://grab3d.com/). Each link gives the original model page. The file name is the one the converter expects.

- [hiker.glb](https://grab3d.com/models/characters/hiker/)
- [man-in-t-shirt.glb](https://grab3d.com/models/characters/man-in-t-shirt/)
- [woman-in-sweater.glb](https://grab3d.com/models/characters/woman-in-sweater/)
- [construction-worker.glb](https://grab3d.com/models/characters/construction-worker/)
- [mechanic.glb](https://grab3d.com/models/characters/mechanic/)
- [female-mechanic.glb](https://grab3d.com/models/characters/female-mechanic/)
- [fisherman.glb](https://grab3d.com/models/characters/fisherman/)

The hiker, female mechanic and fisherman are playable. A companion uses one of the other two rigs, including the imported talking and seated clips. [Portrait preparation](../tools/portraits.mjs) projects the front of each rig onto a small continuous texture. The runtime animates the eyelids, gaze, jaw and lips in bind space, including during conversations. Dialogue is text with animated gestures, without recorded voices. The other four source rigs supply the infected animation sets. Their materials, clothes, scale and animation timing vary in game.

### Motion

- [Universal Animation Library](https://quaternius.com/packs/universalanimationlibrary.html) and [Universal Animation Library 2](https://quaternius.com/packs/universalanimationlibrary2.html) by Quaternius, CC0. Use the standard humanoid GLBs as `UAL1.glb` and `UAL2_Standard.glb`. The latter is the Unreal/Godot version. The files used here came from the [Atelier distribution](https://github.com/WaviestSun/atelier-packs).
- [KayKit Character Animations](https://kaylousberg.itch.io/kaykit-character-animations) by Kay Lousberg, CC0. Use `Animations/gltf/Rig_Medium/Rig_Medium_MovementAdvanced.glb` from version 1.1 free. [Archive used](https://media.githubusercontent.com/media/MightyBubble/Ludots-Assets/main/animations/KayKit-Character-Animations-Free-1.1.zip).
- The original survivor walk and run cycles are part of the Grab3D GLBs.

### Character release checks

Run `pnpm build` for the offline game and `dist/Character-report.json`. Keep that report beside the matching review captures. It records source GLB hashes, metre bounds and boot pivots, joint order, animation seam errors before and after playback correction, clothing mask hashes, timing markers, generated body triangle counts and the pose buffer hash. The rig and animation credits above apply to the input data. The fitted infected bodies, cuts, hair and facial construction are original geometry in this repository.

The [packer](../tools/character-pack.mjs) validates all seven GLBs and all 800 outfit and rig combinations. Survivor clothing uses four continuous regions in bind space. The phase of the second planted foot is half a stride from the first. Infected locomotion has 36 samples per cycle plus a matching closing key. The bake also preserves the shorter gesture clips and the alternate injured motion. The packer rounds each finished joint transform to the nearest billionth before compression. This keeps tiny differences in trigonometry between ARM and x64 builds out of the multiplayer build code. Sampling and live animation keep their original precision. The joint matrices are affine. Their fourth row is fixed and each byte of the other twelve components is grouped across time before compression. The build rejects any change to a float after unpacking.

The three playable characters ship with their original meshes. The four infected rigs use the baked animation bank and inverse bind matrices. The street crowds load a separate set of plain clothed skins from those source rigs and share the survivor motion clips. The packer strips the unused animation data from those skins. The [runtime reader](../src/pose-bank.js) fills the front of one joint texture on first use. The remaining rows stay available for live poses. All three levels of body geometry use the same palette index for each shared panel. See [the regression cases](../tests/character-pack.test.mjs) and [the fitted-body checks](../tests/infected-tailoring.test.mjs) when changing the cut, scale or skeleton.

[Retargeting](../tools/retarget.mjs) converts movement to the destination rest pose and removes horizontal root travel. [Character preparation](../tools/characters.mjs) reduces textures and meshes and packs the selected clips. The [player](../src/survivor.js) blends actions using distance travelled and a shared footfall phase. The [crowd renderer](../src/crowd.js) loads the precomputed animation bank, uploads joint matrices to a GPU texture and draws instanced characters at multiple levels of detail.

## Vehicles

The playable fleet, garage previews and [Motor Pool](Motor-pool.md) use the same [procedural body builders](../src/coach/assembly.js). Sections of the body meet at the wheel openings and door hinges. Separate glass and solid meshes carry their own articulation. A [material shader](../src/coach/shader.js) combines enamel, chrome, dirt, chips, worn tyre walls, weathered panels and printed transfers. The game build excludes the original vehicle GLBs.

### Original survey assets

CC0 vehicle models from [Mint](https://mint.gg/free-3d-models/collection/wrecked-and-abandoned-cars/realistic). The [converter](../tools/vehicles.mjs) normalises orientation, grounds each shell, fits the simulation bounds and produces two detail levels. The distant geometry uses sampled vertex colours.

- [rusty-abandoned-car.glb](https://mint.gg/free-3d-models/rusty-abandoned-car)
- [rusty-abandoned-suv.glb](https://mint.gg/free-3d-models/rusty-abandoned-suv)
- [rusty-old-pickup-truck.glb](https://mint.gg/free-3d-models/rusty-old-pickup-truck)
- [rusty-old-van.glb](https://mint.gg/free-3d-models/rusty-old-van)
- [1980s-boxy-station-wagon.glb](https://mint.gg/free-3d-models/1980s-boxy-station-wagon)
- [1990s-family-sedan.glb](https://mint.gg/free-3d-models/1990s-family-sedan)
- [compact-cargo-van.glb](https://mint.gg/free-3d-models/compact-cargo-van)
- [compact-pickup-truck.glb](https://mint.gg/free-3d-models/compact-pickup-truck)
- [1960s-fastback-coupe.glb](https://mint.gg/free-3d-models/1960s-fastback-coupe)
- [1980s-wedge-sports-car.glb](https://mint.gg/free-3d-models/1980s-wedge-sports-car)
- [1990s-boxy-suv.glb](https://mint.gg/free-3d-models/1990s-boxy-suv)
- [1970s-two-door-suv.glb](https://mint.gg/free-3d-models/1970s-two-door-suv)
- [1950s-classic-sedan.glb](https://mint.gg/free-3d-models/1950s-classic-sedan)
- [1980s-boxy-hatchback.glb](https://mint.gg/free-3d-models/1980s-boxy-hatchback)

The [classic fleet](../src/classics.js) supplies dimensions and tuning for six original chassis. The converted meshes and measurements remain available for comparison and legacy fit tests. Conversions can target a subset by adding the model slugs after the source directory.

## Equipment

These CC0 models from [Mint](https://mint.gg/free-3d-models) have reduced triangle counts, resized colour maps and real-world dimensions in game. The pack, roll and torch attach to the animated survivor. Webbing is generated to fit the survivor's build.

- [hiking-backpack.glb](https://mint.gg/free-3d-models/hiking-backpack)
- [rolled-sleeping-bag.glb](https://mint.gg/free-3d-models/rolled-sleeping-bag)
- [rugged-camping-flashlight.glb](https://mint.gg/free-3d-models/rugged-camping-flashlight)
- [unlit-campfire-log-pile.glb](https://mint.gg/free-3d-models/unlit-campfire-log-pile)
- [wooden-camp-chuck-box.glb](https://mint.gg/free-3d-models/wooden-camp-chuck-box)

## Street objects

These [Mint street props](https://mint.gg/free-3d-models/category/street-props) use CC0. The conversion packs a shared atlas, retains UV boundaries and adjusts each mesh to match its footprint. The models are placed along the generated streets or at map features such as benches and crossings.

- [wheeled-trash-bin.glb](https://mint.gg/free-3d-models/wheeled-trash-bin)
- [trash-bag.glb](https://mint.gg/free-3d-models/trash-bag)
- [wooden-crate.glb](https://mint.gg/free-3d-models/wooden-crate)
- [wooden-park-bench.glb](https://mint.gg/free-3d-models/wooden-park-bench)
- [orange-traffic-cone.glb](https://mint.gg/free-3d-models/orange-traffic-cone)
- [striped-road-barricade.glb](https://mint.gg/free-3d-models/striped-road-barricade)
- [wooden-pallet.glb](https://mint.gg/free-3d-models/wooden-pallet)
- [green-metal-dumpster.glb](https://mint.gg/free-3d-models/green-metal-dumpster)
- [newspaper-vending-box.glb](https://mint.gg/free-3d-models/newspaper-vending-box)
- [street-electrical-box.glb](https://mint.gg/free-3d-models/street-electrical-box)
- [city-commuter-bicycle.glb](https://mint.gg/free-3d-models/city-commuter-bicycle)
- [street-fire-hydrant.glb](https://mint.gg/free-3d-models/street-fire-hydrant)

## Furniture

The [Mint furniture collection](https://mint.gg/free-3d-models/category/furniture) supplies CC0 furnishings. The worker uses [the same width, height and depth](../src/furnishings.js) as the model converter. Nearby rooms share the street atlas. Books, parcels, cans, shelving contents and interior lighting are assembled in code.

- [supermarket-shelf-unit.glb](https://mint.gg/free-3d-models/supermarket-shelf-unit)
- [checkout-counter.glb](https://mint.gg/free-3d-models/checkout-counter)
- [industrial-metal-shelving-unit.glb](https://mint.gg/free-3d-models/industrial-metal-shelving-unit)
- [chest-of-drawers.glb](https://mint.gg/free-3d-models/chest-of-drawers)
- [double-bed-with-headboard.glb](https://mint.gg/free-3d-models/double-bed-with-headboard)
- [beige-three-seat-sofa.glb](https://mint.gg/free-3d-models/beige-three-seat-sofa)
- [dining-table-set.glb](https://mint.gg/free-3d-models/dining-table-set)
- [bedroom-wardrobe.glb](https://mint.gg/free-3d-models/bedroom-wardrobe)
- [reception-desk.glb](https://mint.gg/free-3d-models/reception-desk)
- [leather-armchair.glb](https://mint.gg/free-3d-models/leather-armchair)
- [wooden-bookshelf.glb](https://mint.gg/free-3d-models/wooden-bookshelf)
- [barber-chair.glb](https://mint.gg/free-3d-models/barber-chair)
- [modern-floor-lamp.glb](https://mint.gg/free-3d-models/modern-floor-lamp)
- [metal-filing-cabinet.glb](https://mint.gg/free-3d-models/metal-filing-cabinet)
- [rolling-garment-rack.glb](https://mint.gg/free-3d-models/rolling-garment-rack)
- [tufted-leather-sofa.glb](https://mint.gg/free-3d-models/tufted-leather-sofa)

## Gardens and roadside scenes

These licensed CC0 models from [Mint](https://mint.gg/free-3d-models) share the street atlas. The [dimensions](../src/garden-props.js) control the game footprint and the rescaling of each compact mesh. [Source hashes](source-models.sha256) identify the original GLBs.

- [weathered-wooden-picnic-table.glb](https://mint.gg/free-3d-models/weathered-wooden-picnic-table)
- [backyard-tool-shed.glb](https://mint.gg/free-3d-models/backyard-tool-shed)
- [metal-wheelbarrow.glb](https://mint.gg/free-3d-models/metal-wheelbarrow)
- [red-push-lawn-mower.glb](https://mint.gg/free-3d-models/red-push-lawn-mower)
- [wooden-swing-set.glb](https://mint.gg/free-3d-models/wooden-swing-set)
- [wooden-window-box-planter.glb](https://mint.gg/free-3d-models/wooden-window-box-planter)
- [potted-rose-bush.glb](https://mint.gg/free-3d-models/potted-rose-bush)
- [charcoal-kettle-grill.glb](https://mint.gg/free-3d-models/charcoal-kettle-grill)
- [vintage-travel-suitcase.glb](https://mint.gg/free-3d-models/vintage-travel-suitcase)
- [green-hiking-backpack.glb](https://mint.gg/free-3d-models/green-hiking-backpack)
- [shopping-cart.glb](https://mint.gg/free-3d-models/shopping-cart)
- [dome-camping-tent.glb](https://mint.gg/free-3d-models/dome-camping-tent)
- [garden-hose-reel-cart.glb](https://mint.gg/free-3d-models/garden-hose-reel-cart)
- [wooden-compost-bin.glb](https://mint.gg/free-3d-models/wooden-compost-bin)
- [wooden-garden-trellis.glb](https://mint.gg/free-3d-models/wooden-garden-trellis)
- [wooden-deck-storage-box.glb](https://mint.gg/free-3d-models/wooden-deck-storage-box)

### Rebuilding models

Place the unprocessed GLBs listed above, including the motion libraries, in a single separate directory. From the repository root, after `pnpm install`, run the following with that directory as the argument.

```sh
node tools/characters.mjs /path/to/sources players
node tools/characters.mjs /path/to/sources crowd
node tools/vehicles.mjs /path/to/sources
node tools/gear.mjs /path/to/sources
node tools/scenery.mjs /path/to/sources
pnpm test
pnpm build
```

Compare original downloads against [SHA-256 checksums](source-models.sha256). The checksums cover source files before conversion. The two ZIP files are listed for provenance only.

## Material sources

[Poly Haven](https://polyhaven.com/license) publishes these CC0 textures. Each diffuse 1K JPG was converted to a 512 or 1024 pixel WebP. [Texture preparation](../src/textures.js) creates an atlas for the world shader.

| Game texture | Source |
| --- | --- |
| [brick.webp](../assets/brick.webp) | [brick_wall_02](https://polyhaven.com/a/brick_wall_02) |
| [tarmac.webp](../assets/tarmac.webp) | [worn_asphalt](https://polyhaven.com/a/worn_asphalt) |
| [concrete.webp](../assets/concrete.webp) | [concrete_wall_005](https://polyhaven.com/a/concrete_wall_005) |
| [paving.webp](../assets/paving.webp) | [pavement_05](https://polyhaven.com/a/pavement_05) |
| [gravel.webp](../assets/gravel.webp) | [brown_mud_leaves_01](https://polyhaven.com/a/brown_mud_leaves_01) |
| [metal.webp](../assets/metal.webp) | [rusty_metal_05](https://polyhaven.com/a/rusty_metal_05) |
| [wood.webp](../assets/wood.webp) | [worn_planks](https://polyhaven.com/a/worn_planks) |
| [roof.webp](../assets/roof.webp) | [grey_roof_tiles_02](https://polyhaven.com/a/grey_roof_tiles_02) |
| [bark.webp](../assets/bark.webp) | [tree_bark_03](https://polyhaven.com/a/tree_bark_03) |
| [cloth.webp](../assets/cloth.webp) | [jogging_melange](https://polyhaven.com/a/jogging_melange) |
| [grass.webp](../assets/grass.webp) | [grass_ground](https://polyhaven.com/a/grass_ground) |
| [slab.webp](../assets/slab.webp) | [cracked_concrete_wall](https://polyhaven.com/a/cracked_concrete_wall) |
| [road.webp](../assets/road.webp) | [aerial_asphalt_01](https://polyhaven.com/a/aerial_asphalt_01) |
| [plaster.webp](../assets/plaster.webp) | [worn_cracked_plaster](https://polyhaven.com/a/worn_cracked_plaster) |

## Illustration and texture generation

OpenAI ImageGen supplied the original one-sheet, title lettering, illustrated inventory, in-world poster sheet and several materials. WebGL draws the geometry, characters, lighting, sky and weather in real time. The prompts below also document the archived title background and the former painted sky, both retired from the build.

### [Main menu artwork](../assets/epic.webp)

> Create a spectacular original hand-painted wraparound adventure movie poster picture, horizontal very wide 16:9 landscape 2304x1296. Full-bleed art, no words or letters. This is the art plate for the video game Elsewhere 3D, a pulp zombie epic. Absolutely no famous faces or film characters. Authentic illustrated 1950s/1970s theatrical one-sheet painting, not a photograph or a render. Visible energetic oil and gouache brush marks, graphic shape design, tactile hand drawn faces with expressive eyes, boldly lit against darkness. Beautiful saturated scarlet vermilion, luminous marigold yellow and glowing warm ivory paint flaring into a rich midnight Prussian blue and peacock teal. Fine printed ink dots and softly worn paper grain, expensive collectible art.
>
> Asymmetric composition. IMPORTANT: Keep the left 40 percent of this wide image as very dark petrol blue negative space for a later title and menu, very little detail, just subtle hand-brushed moody shadows of bare tree limbs creeping in from far left corners. No border or frame. Let blue darkness feather organically into the painting. Put ALL the exciting action and faces on the RIGHT 60 percent. A giant painted heroic head and shoulder of a rugged, short auburn-haired bearded hiker in his thirties with a golden ochre mountain jacket and dark backpack strap dominates around x=67%, y=32%, looking back over his shoulder to the left with a furrowed brow and sweat on his face. To his right, slightly smaller, back to back, is a determined young adult female mechanic with short swept-up dark hair in a black tank top, grease on her cheek, orange coveralls tied at waist, looking up towards the right. Red-gold raking light and intense blue shadows sculpt warm faces. Behind them a huge radiating yellow setting sun, silhouetted birds, roaring scarlet storm clouds and a rusted radio tower. At extreme right in deep inky shadows, a looming sinister undead grey face with staring dead eyes. No gore.
>
> Below the big portraits blend a brilliantly detailed miniature adventure scene like the bottom third of a vintage painted film poster. A battered turquoise 1970s pickup truck with two glowing headlamps races at us from a little deserted hillside town, kicking up golden dust. A swarm of crooked ragged undead figures stagger in silhouette through amber fog between weathered clapboard shops, red tile roofs, a water tower and leaning power poles. One larger blue zombie hand reaching up in extreme foreground from bottom right. Add a few dark silhouettes of maple leaves at corners. This is a single dramatic composition painted together on paper. Keep the main faces fully inside, highest head starts about 10% from top. Use hand-painted cinematic realism and deliberate broad painterly strokes. No type or lettering anywhere, no signatures, no watermarks, no photographs, no split panels.

### [Lettering](../assets/word.webp)

> A single bespoke, hand-lettered vintage adventure cinema title logo on a fully transparent alpha background. It must read exactly "ELSEWHERE 3D", spelled E L S E W H E R E then 3 D, once. Horizontal, very wide 3.8:1 wordmark. All on one line. Make the whole title rise diagonally just slightly toward the right, gently arched, like the dynamic show cards in hand painted old midcentury jungle adventure and horror serial posters. Particularly beautiful, weighty display lettering with sculptural flaring wedge serifs and slightly slanted, strongly condensed all-capitals and a huge initial E. Thick hand-painted letters, face in vivid warm marigold yellow grading to pale parchment at the top, vermilion orange at the bottom, sharp hand-painted cream bevel glints along edges, slim dark wine keyline, deep crimson red perfectly drawn 3D extrusion diagonally down and right, subtle deep black blue outer drop shadow contour. The 3D should be memorable and very legible, superscripted a little at the end in the same color. Distinctive whimsical period paintwork, little irregular flecks of distressed ink, bold clean silhouette at small sizes. High-end authentic illustrated film title. Original design. ONLY lettering. NO box behind letters, no crest or backdrop, no surrounding background, no other text, no banner, no illustrations, no scenery, no flourishes obscuring letters. Full wordmark in frame with a small safe margin. Transparent background, very wide horizontal canvas.

### [Sky](../assets/sky.webp)

> An original spectacular painted sky panorama texture used as an environment map in a vintage hand-painted adventure movie. Ultra wide landscape 2:1 canvas. The only content of this plate is painterly sky, dramatically raked cinematic golden sunset light on towering billowing layers of fat cumulus clouds. 1950s oil and gouache movie poster backdrop with decisive expressive bristle marks, directional strokes of a loaded paintbrush, richness of impasto touched with gouache scumbling. Great sweeping shapes on a GRAND scale. Deep stormy indigo Prussian blue shadows against brilliant cerulean and deep peacock teal summer sky, glowing ivory cloud edges with streaks of rich vermilion, orange and yellow-gold along the gently graded warm horizon at bottom. Elegant dark and light pattern, billowing shapes rising to the sides. Sun itself NOT visible. Center fifth should have radiant light in bottom half with a large gap in the clouds for an in-game sun which will be drawn by the engine. Top 15 percent is gradually fading to mostly plain deep blue zenith. Bottom 15 percent is bright golden peach mist. In between is a dramatic expanse of incredible atmospheric painted clouds, blue sky gaps and golden light. No land or buildings, no treetops, mountains, stars, objects, birds, moons, lightning or figures. Absolutely no text, no watermarks, no borders. This panorama should be seamlessly horizontally tileable with the far left and far right edges having similar colors. Paint on canvas, delicate paper texture, not photoreal.

### [Illustrated street posters](../assets/poster.webp)

> An asset sheet for texturing a 3D video game, consisting of exactly four different original portrait posters arranged in a strict regular 2 by 2 grid that fills the entire image edge to edge. Portrait canvas 2:3 ratio, 1536 by 2304. The vertical dividing line is exactly halfway across the picture and the horizontal dividing line is exactly halfway down the picture. No gutter. All four panels have an identical narrow warm aged ivory paper border around the edge inside each quadrant, matching aged paper grain, tiny worn print scuffs and a faint paper fold. Straight-on flat high-resolution print scans ready for use as textures. No perspective, no frame, no wall. Distinctly beautiful vintage 1950s painted adventure cinema and advertisement posters, dynamic diagonals, energetic foreshortening, bold theatrical hand-painted typography, exciting pulp art, saturated vermilion and midnight blue black, sea turquoise, buttercream, orange and golden yellow. Realistic anatomy, lush hand-painted gouache. Original unknown adult characters only, no famous people or existing characters. No credits, no signatures, no modern objects. Each panel has only one legible title with exactly the words specified.
> Top left: A retro adventure film poster with the title "THE SCARLET DEEP" in big slanted red and gold shadowed letters. A vintage brass diving helmet shines from beams of turquoise sunlight deep underwater, a crimson giant octopus curls around a lost sunken ocean liner. Bottom left corner cameo portrait of a brave dark-haired female sea captain in a blue coat.
> Top right: A vintage advertisement for a fictional soda pop called "SUNBURST" in bright cream script with a red shadow. A heroic tall wet gleaming glass bottle of orange soda with a blank red star label backed by radiating brilliant red and yellow sun rays and slices of fresh orange.
> Bottom left: Dramatic horror movie poster titled "DEAD AIR" in hand painted yellow capitals. An ominous huge cobalt sickly zombie face with shining eyes looms behind a radio broadcast tower rising from golden hills in a turbulent red sky. A tiny couple in silhouette flees through a pine forest below.
> Bottom right: A nostalgic illustrated railway travel advertisement titled "NIGHT EXPRESS" in condensed golden yellow art deco lettering. A huge black and red streamliner train rushes diagonally past us, a plume of ivory steam billows into a starry night over blue snowy mountain peaks.
> Ensure all four posters are full, equally sized, each perfectly aligned within its respective exact quadrant.

### [assets/dusk.webp](../assets/dusk.webp)

> Use case: stylized-concept. A cinematic, exceptionally detailed photoreal AAA video game key art wide landscape, 16:9, 2048x1152. Textless full-bleed painting for an original third-person zombie survival game set in a deserted English town at the end of October. One athletic adult survivor seen FROM BEHIND, large in foreground on RIGHT THIRD, waist to head, positioned at 73% width, central right. Dark charcoal rib-knit cuffed beanie, a little messy short dark hair showing and a hint of a beard in the edge of his profile, worn burnt orange weatherproof hooded jacket, hood down, beautiful tactile folds, large rugged weathered dark olive canvas expedition backpack with webbing, straps, small orange cloth tab, battered metal cup attached to the side and a rolled blanket fitted horizontally to the bottom. He watches a lonely wet tarmac high street leading away towards derelict 4 storey brick buildings, a distant slender lattice communications mast with red aviation lights, three or four ominous small distant standing and shambling silhouettes in the mist. Abandoned cars and weeds, golden autumn leaves on the road, old black street lamps and tangled wires, ivy, pale birches, a few black birds scattered in luminous distant overcast sky. Haunting quiet end-of-the-world atmosphere, melancholy, cool desaturated petrol-greens, slate and charcoal, warm ivory low hazy sunlight reflecting in wet asphalt from behind foggy skyline, subtle copper-orange leaf highlights, dramatic cinematic rim light around his silhouette. Exquisite painterly film realism, subtle film grain, rich atmospheric perspective, sophisticated colour grade, nuanced shadows, natural camera. Intentionally reserve the left 40 percent as much darker negative space of a deeply shadowed overgrown building facade and dark tree framing an illuminated vista in center. All focus on survivor and vista to RIGHT of center. No weapons, no visible text, absolutely NO words letters type logos UI borders or watermarks.

### [assets/windows.webp](../assets/windows.webp)

> Use case: photorealistic-natural. A seamless TEXTURE SHEET for a 3D videogame, square 1:1, EXACTLY TWO COLUMNS and TWO ROWS equal sized square cells touching edge to edge with no gaps, frames around sheet, margins or padding. Each cell is one orthographic perfectly front-on square real photographed grimy abandoned window, old soot-stained outer window frame all the way to the very edges of each cell. No wall, NO perspective distortion. Weathered and aged. Upper left: faded pale limestone wooden sash window with 6 panes of dark dusty glass, tattered lace curtains, cold dim silver blue reflection of trees in the dirty glass. Upper right: old dark brown timber sash window, 4 large square panes of glass, reflection of nearby trees and soft overcast light, curtains half pulled. Bottom left: abandoned old corroded steel frame shop window with 3 vertical panes, grimy glass, abandoned shop shelves faintly visible behind them, cracks and torn tiny paper decals. Bottom right: a derelict shuttered dark green shop window with cracked glass and some Venetian blinds, a small torn faded notice stuck onto the glass, splashes of dried rain. Make all windows predominantly DARK and dusty, detailed grunge, realistic overcast soft diffuse light, muted slate blue-green glass, cold charcoal shadows. It is essential that image divides EXACTLY in half on both axes, producing four square windows. No wall around them. No legible words, numbers, grid lines, people, watermarks, light sources or lens flares.

### [assets/branch.webp](../assets/branch.webp)

> Use case: product-mockup. Asset type: alpha cutout texture for a 3D videogame tree. A single isolated broad, full spray of the outer canopy of an autumn silver birch tree, seen front on in orthographic projection, a very thin dark twig starting at the bottom centre, branching and fanning outward into a lush dense organic almost round irregular triangular clump of HUNDREDS of small individual golden ochre and olive yellow leaves. This is a branch, NOT an entire tree. Extremely detailed photographic image, realistically random small serrated leaves, some gaps between leaves, a few spindly dark tiny branches, tiny broken leaf silhouettes at the edges. No heavy trunk. Neutral diffuse overcast lighting. Very natural three dimensional variation in the leaf positions, dense in middle but with distinct little sprays of tiny leaves on the edges. Square canvas, centred, fills frame with just 3 percent transparent margin. True transparent background including gaps between all leaves. No scenery, shadows on background, words, graphics, border or watermark.

### [Fired tiles](../assets/clay.webp)

> Original square 1024x1024 seamless tileable game texture, flat straight-on orthographic close-up diffuse albedo map of a continuous expanse of old terracotta roof tiles. Paint in the style of a beautiful, richly hand-painted midcentury adventure movie poster background. Dynamic tapered gouache brush strokes, rough dry brush edge accents, broad blocks of vivid color and crisp graphic ink shadows. Exactly 10 rows of overlapping low-profile curved fired clay tiles running horizontally across the image, 12 tiles per row side by side. The terra cotta is rich burnt red orange, warm sienna reds and isolated golden paint gleams, with deep oxblood plum shadow grooves. Chips and scuffs, some color variation. Each of the 10 rows has the same height and touches the tiles above and below without gaps. Warm ember red highlights along the irregular edges. No neutral grey, no white background. High quality readable texture at a distance. THIS IS A FLAT TILING SURFACE, not a building illustration. The tile pattern fills the entire image uniformly right up to every edge, no roof ridge, no sky, no perspective, no cast shadows, no physical scene, no ground, no frame, no text, no shading falloff or perspective. Quiet even lighting. Seamless repeats both directions.

### [Painted clapboards](../assets/siding.webp)

> Create a square seamless texture tile for a beautiful painterly 3D game. Fill the entire picture with a uniform wall of 16 thin parallel horizontal rows of peeling painted old wooden American house clapboard siding, overlapping shiplap weatherboards. Straight-on orthographic, absolutely flat surface albedo material. Whitewashed ivory boards, sun-bleached and faded blonde timber with spots of desaturated warm grey and golden tan, thin deep desaturated charcoal Prussian blue under-edge shadow lines, light cream stroke highlights. Subtle worn rusty nail heads, weathered joints, paint flecks. Paint it by hand like the richly detailed background of a midcentury gouache painted adventure movie poster. Expressive deliberate chisel brush strokes, rake lines in the grain, tiny ink detail. 16 clear narrow boards of uniform height from top to bottom, not wide boards. Horizontal lines exactly parallel to the horizontal edges, no perspective. Uniform contrast and value, no vignette or directional light. No structural trims, no windows, no plants, no writing, no frames or border. The pattern must repeat seamlessly on all sides. This is a tiling video game material not an illustration of a scene.

### [Worn tarmac](../assets/tar.webp)

> Make a luminous hand-painted urban street material tile for a 3D videogame. Square 1:1 seamless diffuse texture. Show ONLY an orthographic directly top down view of a continuous patch of old tarred asphalt pavement on a vintage 1950s town street. A painter's vision. Medium to dark warm slate blue gray surface in broken loose shapes of color with fine directional brush textures, painterly granulation, tiny flecks of aggregate in the pigment, subtle oil patches, a few veins of near black crooked hairline cracks with a warm cream edge, muted inky indigo shadows. Putty grey and desaturated smoky gray blue are the main colors. Restrained wear. Fine dry gouache, pale gouache highlights and knife paint effects like the painted settings of a vintage pulp adventure movie poster. Focus on beautiful loose hand-painted surface variation. Unmistakably painted with bold confident angular brush marks. Not photographic or smooth. Absolutely NO road markings, curbs, pavement edges, white lines, objects, leaves, puddles, perspective, text, border or shadows from other objects. A seamless game texture fills all edges with the same material and uniform lighting suitable for repeating in both directions.

### Inventory art in the current game

The pack, action bar, search panel, traders and tape player share [one drawing per item](../src/inventory-art.js). Original paths describe each silhouette, panel of colour, seam and highlight. Patterned fabric uses the dye carried with the item. The 190 field kit drawings use the same [ink, pigments and highlights](../src/item-art/ink.js) as the rest of the inventory. The [sheet compiler](../tools/armory-art.mjs) packs them in save-number order for the offline game. See [the review procedure](Authoring.md#illustrate-an-item).

The old inventory sheets below are kept for their source history. The game build omits kit, field, depot, storage, pantry, camp, aid, supply, market, kitchen, keepsakes, parcels, sleeves and motoring. The separate touring backgrounds, world posters, murals and title art remain in use.

### [Archived inventory icons](../assets/kit.webp)

> A 3 by 3 grid of nine distinct isolated hand painted game inventory icons, on a TRANSPARENT alpha background. Square sheet, identical invisible square cells, arranged across three rows and three columns, icons centered precisely at x=1/6, 3/6 and 5/6 and y=1/6,3/6 and 5/6 of canvas. Each of the nine individual objects fits fully INSIDE its own square cell with a safe empty margin of 14% on every side. No panel frames, lines, shadows behind the objects, words, digits, letters, text labels or captions. Strong simple graphic silhouettes! Vintage 1950s illustrated adventure film poster props. Shiny gleaming golden brass edges, warm cream chipped paint highlights, exciting vermilion red and turquoise accents, deep ink blue-black shadows, dramatic diagonal angles, realistic proportions with bold painterly highlights, readable at very small size. Slight thick warm ivory contour painted around each individual object.
> Row 1 left: sky blue aluminium camping water bottle with tan shoulder strap and cork. Row 1 middle: opened vintage bright red tin of baked beans, with golden beans visible and the silver lid still bent up. Row 1 right: plump roll of cream gauze bandages secured with a red stripe.
> Row 2 left: bright red and black windup alarm clock with twin bells. Row 2 middle: long brass handheld flashlight angled diagonally upward, warm yellow glowing lens. Row 2 right: small glowing electric turquoise crystal energy cell held by two golden caps with lightning motif.
> Row 3 left: nostalgic green glass soda bottle with round red label and gold star. Row 3 middle: brown leather flap rucksack with brass buckles and rolled blanket attached at the top. Row 3 right: old fashioned brass key and a blue car keyring.
> Leave transparent space between each object. The 3 by 3 placement is crucial. All nine should be a similar size.

### [Food and drink](../assets/pantry.webp)

> A perfect evenly spaced 4 x 4 SPRITE SHEET of 16 isolated painted survival game inventory icons on a completely transparent background. Generate square art at maximum quality. Layout is critical. A rigid 4 COLUMN x 4 ROW alignment with identical invisible square cells. Transparent air gaps between EVERY object. Each icon centered, occupies 72% of the width and height of its cell, 14% empty margins on all sides, consistent scale. Preserve wide empty gutters! No overlapping or clipped objects, no objects outside their cell, no dividers, no lines between cells, no frames, no scenery, no background effects, no extra embellishments. Absolutely NO text, no letters, no labels, no branding or watermarks. Strong, bold, simple graphic silhouettes! Vintage 1950s hand-painted adventure movie poster golden age prop art. Shiny gleaming brass edges, cream chipped paint, vermilion red and turquoise accents, deep ink blue-black shadows, 3/4 view dynamic angles. Realistic proportions with expressive poster gouache highlights and oils, readable at very small size. Outline each object with a very thin warm bone-coloured contour against transparency. The specific 16 objects in exact order are:
> Row 1 (left to right): 1. a rough green glass flask filled with murky brown water, with a dirty cloth tied round the neck. 2. open yellow oval tin with three little silvery mackerel inside. 3. a round teal enamel tin of dry oats showing oat flakes. 4. four square perforated golden oat biscuits in a stack.
> Row 2 (left to right): 1. half unwrapped scored dark chocolate bar with curling red paper wrapper and silver foil. 2. cluster of red raspberries and small blueberries and leaf. 3. crisp green head of lettuce. 4. golden brown scored oval loaf of handmade bread.
> Row 3 (left to right): 1. open burlap sack of white grain rice. 2. steaming amber herbal tea with mint leaf in old white and green camping tin mug. 3. cast iron cooking pot of chunky orange stew with two handles. 4. ruby red jam in little glass jar with gingham lid.
> Row 4 (left to right): 1. white bowl of oatmeal with wooden spoon. 2. a whole blue silver river trout curved and angled from bottom left to upper right. 3. A golden brown grilled fish on a little green oval plate. 4. A bruised half-eaten rotten red apple with mould and a leaf.
> Keep a clean four-by-four square grid with sixteen clearly separate objects, all fully inside the image and with no overlaps.

### [Medical and field supplies](../assets/aid.webp)

> A perfect evenly spaced 4 x 4 SPRITE SHEET of 16 isolated painted survival game inventory icons on a completely transparent background. Generate square art at maximum quality. Layout is critical. A rigid 4 COLUMN x 4 ROW alignment with identical invisible square cells. Transparent air gaps between EVERY object. Each icon centered, occupies 72% of the width and height of its cell, 14% empty margins on all sides, consistent scale. Preserve wide empty gutters! No overlapping or clipped objects, no objects outside their cell, no dividers, no lines between cells, no frames, no scenery, no background effects, no extra embellishments. Absolutely NO text, no letters, no labels, no branding or watermarks. Strong, bold, simple graphic silhouettes! Vintage 1950s hand-painted adventure movie poster golden age prop art. Shiny gleaming brass edges, cream chipped paint, vermilion red and turquoise accents, deep ink blue-black shadows, 3/4 view dynamic angles. Realistic proportions with expressive poster gouache highlights and oils, readable at very small size. Outline each object with a very thin warm bone-coloured contour against transparency. The specific 16 objects in exact order are:
> Row 1 (left to right): 1. Crude white cloth wraps folded and tied with a bit of string. 2. vintage red rounded first aid tin with handle and a cream medical cross painted on. 3. an amber brown medicine bottle with white lid and two white tablets in front. 4. small open green tin with cream ointment inside and lid beside it.
> Row 2 (left to right): 1. a sealed laboratory vial filled with luminous cyan liquid. 2. torn open turquoise paper packet with white salts falling out. 3. two folded squares of coarse pale linen fabric. 4. a chunky red and blue household electric battery with gold top.
> Row 3 (left to right): 1. a small ochre seed packet with a picture of a ripe tomato on the front. 2. sage and mint herbs tied into a bundle with red string. 3. a ball of tan twine with the end hanging loose. 4. pink rectangular bar of soap with round edges and a few little white bubbles.
> Row 4 (left to right): 1. closed worn brown leather notebook with a red bookmark and faded gold compass rose on its cover. 2. folded tattered khaki shirt with several torn holes. 3. a folded sheet of parchment showing a faded route map and red rubber stamp. 4. clear empty blue glass drinks bottle with cork next to it, tipped at 45 degrees.
> Keep a clean four-by-four square grid with sixteen clearly separate objects, all fully inside the image and with no overlaps.

### [Tools and materials](../assets/supply.webp)

> A perfect evenly spaced 4 x 4 SPRITE SHEET of 16 isolated painted survival game inventory icons on a completely transparent background. Generate square art at maximum quality. Layout is critical. A rigid 4 COLUMN x 4 ROW alignment with identical invisible square cells. Transparent air gaps between EVERY object. Each icon centered, occupies 72% of the width and height of its cell, 14% empty margins on all sides, consistent scale. Preserve wide empty gutters! No overlapping or clipped objects, no objects outside their cell, no dividers, no lines between cells, no frames, no scenery, no background effects, no extra embellishments. Absolutely NO text, no letters, no labels, no branding or watermarks. Strong, bold, simple graphic silhouettes! Vintage 1950s hand-painted adventure movie poster golden age prop art. Shiny gleaming brass edges, cream chipped paint, vermilion red and turquoise accents, deep ink blue-black shadows, 3/4 view dynamic angles. Realistic proportions with expressive poster gouache highlights and oils, readable at very small size. Outline each object with a very thin warm bone-coloured contour against transparency. The specific 16 objects in exact order are:
> Row 1 (left to right): 1. short stack of cut pine planks. 2. a few rusty and jagged pieces of bent steel plate. 3. a coiled length of bright copper wire. 4. slightly unwound roll of grey silver duct tape.
> Row 2 (left to right): 1. one electrical glass cartridge fuse with brass ends and red internal wire, diagonally tilted. 2. old red portable radio with dial, speaker grille and silver antenna. 3. red square jerrycan of petrol with yellow cap and integrated carry handle. 4. red metal mechanics toolbox with chrome wrench sticking out.
> Row 3 (left to right): 1. a small green electrical circuit board with a loose yellow wire. 2. small open tin with a handful of curling pink bait worms. 3. old fishing reel spooled with ivory fishing line and small handle. 4. a paper garden sack filled with dark compost, a green leaf design on the side.
> Row 4 (left to right): 1. open vintage orange match box showing matches tipped with red. 2. pair of honey brown leather work gloves overlapping. 3. pair of teal canvas sneakers with white soles and untied cream laces. 4. a pair of rugged dark leather walking boots with ochre laces.
> Keep a clean four-by-four square grid with sixteen clearly separate objects, all fully inside the image and with no overlaps.

### [Clothing, camp and travel](../assets/camp.webp)

> A perfect evenly spaced 4 x 4 SPRITE SHEET of 16 isolated painted survival game inventory icons on a completely transparent background. Generate square art at maximum quality. Layout is critical. A rigid 4 COLUMN x 4 ROW alignment with identical invisible square cells. Transparent air gaps between EVERY object. Each icon centered, occupies 72% of the width and height of its cell, 14% empty margins on all sides, consistent scale. Preserve wide empty gutters! No overlapping or clipped objects, no objects outside their cell, no dividers, no lines between cells, no frames, no scenery, no background effects, no extra embellishments. Absolutely NO text, no letters, no labels, no branding or watermarks. Strong, bold, simple graphic silhouettes! Vintage 1950s hand-painted adventure movie poster golden age prop art. Shiny gleaming brass edges, cream chipped paint, vermilion red and turquoise accents, deep ink blue-black shadows, 3/4 view dynamic angles. Realistic proportions with expressive poster gouache highlights and oils, readable at very small size. Outline each object with a very thin warm bone-coloured contour against transparency. The specific 16 objects in exact order are:
> Row 1 (left to right): 1. a padded brown utility waistcoat with big pockets and straps, floating neatly. 2. an ochre winter parka with sheepskin collar and pockets. 3. a criss-crossed stack of rough timber boards nailed to two upright posts as a barricade. 4. two weathered boards crossed over the window of a small teal wooden house door.
> Row 2 (left to right): 1. bright little campfire of red and golden flames on a crossed pile of logs surrounded by stones. 2. rolled olive canvas sleeping bag with leather straps. 3. closed wooden storage crate with brass edges. 4. a wooden barrel filled with blue rain water and a little spout.
> Row 3 (left to right): 1. a raised wooden garden bed with tilled soil and three leafy green seedlings. 2. a flat rectangular mat of thick knotted rope, seen at angle. 3. a magnificent imaginary brass art deco crystal gauntlet with an electric turquoise gem and arcs of blue light, fantasy adventure relic. 4. an old brass desktop radio microphone with a little red light above.
> Row 4 (left to right): 1. A rolled open antique treasure map with a red X and dotted route. 2. front three quarter view of a teal and cream 50s pickup truck. 3. a puffing vintage black steam locomotive with a red bumper, gold lamp and white steam. 4. classic hinged brass pocket watch with cream face and roman numerals.
> Keep a clean four-by-four square grid with sixteen clearly separate objects, all fully inside the image and with no overlaps.

## Household collections

Three original OpenAI ImageGen sheets use the same four-by-four layout. The brief called for isolated inventory illustrations with warm rim light, dark contours, dry gouache scuffs and the lettering-free look of a 1950s painted adventure poster. Orders below run from left to right. The 3D props on tables, handheld food, red scales on exchange cabinets and the fitted wool scarf use geometry built in this repository.

### [Fresh produce](../assets/market.webp)

 - Row 1 includes painted ruby-red apple with a green leaf, curved golden green pear, bright lemon with cut half, pair of red tomatoes on a short vine.
 - Row 2 includes copper skinned onion, brown potatoes in a pair, two orange carrots with small greens, two fat brown field mushrooms.
 - Row 3 includes open half-carton with four brown eggs, pale yellow cheese wedge with a red rind, loop of smoked sausage tied with string, marbled raw steak in white butcher paper.
 - Row 4 includes open little linen flour bag with powder mounded on top, striped paper packet of sugar cubes, folded brown coffee bag with roasted coffee beans visible, old clear glass bottle full of white milk with a red cap.

### [Kitchen recipes](../assets/kitchen.webp)

 - Row 1 includes amber apple juice in corked longneck bottle, lemonade in mason jar with lemon slice, black coffee in blue speckleware mug, latte in a round red cup and saucer with a cream swirl.
 - Row 2 includes thick cheese toast on white plate, folded fluffy yellow omelette on a teal plate, single slice of apple pie with flaky lattice crust, round lemon tart with a brown crimped edge.
 - Row 3 includes stacked triangular cucumber and cheese sandwich, sizzling pepper and sausage skillet in a black handled pan, steak with roast potatoes on an oval plate, tomato soup with cream swirl in an ivory bowl.
 - Row 4 includes rich golden vegetable curry over white rice in a bowl, roasted mushroom and vegetable skewers, pair of buttery spiral pastries, jar of deep gold citrus marmalade white cap with yellow stripe.

### [Personal belongings](../assets/keepsakes.webp)

 - Row 1 includes 1950s black and silver leather compact camera with gold lens rim, dark green field binoculars seen at an angle, small worn red leather pocket diary with pencil, illustrated travel postcard of a mountain lake with torn stamp.
 - Row 2 includes cream envelope sealed with red sealing wax, open gold pocket watch on short loop of chain, a pair of torn old ochre train tickets with corner punches, cobalt glass bottle of lilac perfume with gold atomizer bobble.
 - Row 3 includes bouquet of cornflowers and yellow daisies tied in paper, scarlet tin sewing box open showing cotton reels and buttons, neatly folded teal striped wool scarf, two short stacks of old gold and silver coins.
 - Row 4 includes square white box of first aid supplies with green plus, stubby steel monkey wrench with chipped orange handle angled diagonally, old brass pocket compass with dark blue face and red needle, retro black compact audio cassette with a red stripe on cream label.

### Local businesses

The [rooftop advertising](../assets/murals.webp) and [special deliveries](../assets/parcels.webp) are original generated illustrations. They follow the same order as [the eight tenants](../src/companies.js). A business uses one landscape advert on the roof, in its shop and in the journal. Two inventory illustrations accompany each advert, starting with the road atlas and toolbox. The illustrations share the existing material array in the world, and the journal reads the same image in memory. The [luggage models](../src/outerwear.js) use rounded sections, piping and straps fitted to each survivor, with distinct handles, flap and wing badge.

## Field kit

The Armoury uses original procedural game interpretations of the named weapons. [Firearms](../src/weapon-model.js), [melee](../src/melee-model.js) and [throwables](../src/ordnance-model.js) share [indexed geometry](../src/weapon-mesh.js) and a [finish shader](../src/weapon-finish.js). When a silhouette changes, update its drawing in [sidearms](../tools/armory/sidearms.mjs), [long arms](../tools/armory/long-arms.mjs), [hand tools](../tools/armory/tools.mjs) or [field equipment](../tools/armory/field.mjs). Rebuild the inventory sheet with `node tools/armory-art.mjs`. The paused turntable shares the live mesh cache and WebGL context.

The [sight choices](../src/weapon-design.js) change the geometry in both the turntable and the field. Inventory icons show the original sight. The [scope view](../src/shaders.js) draws a circular lens and etched reticle in the existing screen pass. Magnification changes the projection of the same scene camera used for aiming. The sleeve pass returns when reloading or leaving the scope.

[FieldPose](../src/field-pose.js) blends three retargeted upper-body clips from the same Quaternius pack credited above with the survivor’s leg motion. The two arm solvers follow per-model grips and reload paths. Moving parts use the same simulation clock as the hand poses. The inventory, shoulder view and first-person pass share each model.

The [depot icon sheet](../assets/depot.webp) is original generated art for the expanded playtest rack. Its two rows contain the Kestrel, Falcon, Comet, Wayfarer, Orchard and a clothbound book. The sword and throw motion comes from the retargeted Quaternius animations. [Plumes](../src/plumes.js) draws the transient flash, embers and smoke as a bounded batch of camera-facing particles.

The prompt for [field.webp](../assets/field.webp) was

> Create a SQUARE game art sheet on a transparent background for an original 20th-century backwoods survival game. EXACTLY FOUR separate inventory icons in a precisely aligned, invisible 2-by-2 grid. Center each icon in its own quadrant. Each fits inside 80% of its cell with clear transparent gutters, nothing crosses center axes. Arrange diagonally lower left to upper right, all different, beautiful tactile collectibles viewed in side three-quarter silhouette. Vintage grounded realism of an illustrated 1940s adventure novel, painterly gouache and dark ink, subtle scratches, confident highlights and a very thin cream die-cut keyline hugging the silhouette. Render three fictional vintage prop guns as grounded handsome equippable game objects, no brands, no people. TOP LEFT one compact angular blued steel vintage pistol with russet wood and a tiny inset golden bird emblem. TOP RIGHT a long slender sporting rifle in dark steel and polished reddish walnut with an olive cloth wrap and small worn pale stripe, no optics. BOTTOM LEFT one old wide rugged self-contained shotgun with honey-brown wood, blackened metal and two small ivory painted stripes, no optics. BOTTOM RIGHT a dark olive drab closed canvas ammunition pouch with a thick leather flap, weathered brass clasp and a faded yellow stripe. No text whatsoever, no lettering, no labels, no humans, no scenes, no extra objects or detail diagrams. All objects intact, inanimate props, full uncut silhouettes on transparent. Dramatic directional light and high contrast, strong easy reading at tiny icon size. Absolutely no science fiction or fantasy, no beams, glowing lights, stars or ornament beyond those specified.

## Audio and type

[Web Audio](../src/audio.js) mixes edited field recordings, physical sound effects and original instrumental layers from two embedded banks. See the [sound guide and listening tour](Audio.md) and [recording credits](../assets/audio/credits.txt). Audio playback works offline.

The title uses hand-painted lettering. Printed headings use Alfa Slab One and Bebas Neue. Supporting type uses Special Elite, Barlow Condensed, Anton and IBM Plex Mono. Fontsource supplies the WOFF2 files. The built HTML contains the font licences and the licence texts for Three.js and Earcut. See [Elsewhere](../Elsewhere/) for the underlying atlas and its credits.

### Wearable storage

[storage.webp](../assets/storage.webp) originally supplied the satchel, expedition pack, trousers and jacket icons. The inventory preview renders the current survivor and their equipped items using the game renderer. [Outerwear](../src/outerwear.js) fits the hiker's coat when the large bag is off and builds the small satchel and shoulder strap.

> Square transparent-background inventory sprite sheet for an original grounded wilderness survival game. Four very legible, DIFFERENT wearable items each isolated, centered in a precise invisible 2x2 grid, exact quadrant centers at 25% and 75%. Each fits in 78% of its quadrant separated by generous clear transparent gutters. No shadows outside. No people or scene. Matching tactile vintage adventure novel cover gouache art, 1940s painted lithograph, gentle wear, handsome highlights, deep ink shadows, dark contour and thin cream keyline around each silhouette. Each seen three-quarter, detailed with broad shapes readable tiny. TOP LEFT: little distinctive mustard ochre canvas messenger satchel with one dark brown diagonal strap folded on top, round brass buckles. TOP RIGHT: enormous moss green expedition hiking rucksack with an external frame, rolled red blanket on top, cream compression straps, big side pockets. BOTTOM LEFT: neatly folded slate blue cargo trousers with prominent thigh patch pocket and belt, denim. BOTTOM RIGHT: a rust-red waxed cotton field jacket with tan collar and four big patch pockets buttoned on an invisible torso, sleeves slightly receding. No text, symbols, lettering or logo. Exactly four separate icons, transparent not white or black. Full silhouettes, precisely centered within each quadrant. Each icon occupies similar space.

## Motor book

The four [touring landscapes](../assets/touring.webp) are a single original sheet generated with OpenAI image generation and encoded as WebP. Every car is rendered from its playable model on a transparent layer. The original prompt was

> Produce ONE portrait-format atlas of hand-painted BACKGROUNDS only for a 1960s motor touring guide in a survival video game. Ratio 3:4 portrait. Exactly FOUR panoramic horizontal rectangular strips, stacked top to bottom precisely at the 25, 50 and 75 percent lines. Each panorama edge to edge, identical dimensions 3:1. No borders, no frames, no margins, no gutters. A continuous sheet of artwork with sharp cuts between the four separate landscapes.
>
> Each strip is a DIFFERENT gloriously illustrated Midcentury Technicolor travel lithograph. Painterly gouache with visible sweeping dry brush and fine vintage paper tooth, soft slightly offset colours from stone lithography, dramatic hand crafted realism. Rich Petrol blue shadows, warm ochre, rust, ivory. Iconic painted tourist advertising of the 1950s and 1960s, bold and sophisticated.
> These backgrounds sit BEHIND a 3D car shown later by the game, so in EACH strip leave the lower 38 percent almost EMPTY, a WIDE FLAT foreground stretch of sandy ochre roadside pullout with only faint painted texture across the full width, no details or lines. The horizon in every strip is 58 percent down. The top quarter of each strip should be luminous pale cream sky across top left through upper centre (room for overprinted title added later by the game). Keep the central area fairly quiet. Put interesting landmarks near the LEFT and RIGHT edges, at least 7 percent from edges.
> TOP strip: autumn mountain switchbacks in late afternoon, Italian alpine peaks and ink blue shadows, orange-gold larches on right, ribbons of road and a little red-roofed chalet in the distance on left, warm yellow sun.
> SECOND strip: glorious Riviera with turquoise blue sea seen from a lookout, distant cliffs and little lighthouse near right, umbrella pine framing left edge, pale apricot sky with tiny white clouds and a few gulls.
> THIRD strip: rolling hills and wheat fields in the countryside of southern England, stone arched railway viaduct on right with a distant steam train trailing a fine plume of steam, tiny church spire, copper oak near left, a few birds.
> FOURTH strip: desert highway in the American southwest at sunset, red sandstone buttes on left, teal shadows against orange sun, silhouetted saguaro and telegraph poles at far right, pale gold open desert roadside foreground.
> No people. No cars, no trucks, no words, no labels, no letters, no watermark or lettering anywhere. All four separate panoramas clearly present.

## Motoring supplies

The nine [motoring icons](../assets/motoring.webp) are original transparent inventory sprites packed into a WebP atlas. They were generated with OpenAI image generation using this prompt.

> A square transparent-background INVENTORY ICON SHEET for an original adventure survival game. Exactly NINE individual objects centered on a precision invisible 3x3 equal square grid. Each lies inside its own square with ample transparent margins. Exact centres x = 16.66%, 50%, 83.33%, same y. Make icons large, occupying 76 percent of each cell, strictly no overlaps. NO grid lines, backgrounds, cast shadows, stripes, borders or typography. Each is one isolated cutout on alpha transparency.
>
> Style: nostalgic 1960s touring-car catalogue meets hand-painted pulp adventure poster art. Exquisitely detailed realistic gouache brushwork with weathered edges, amber light, rich warm colours, charcoal ink outlines and bold glints for readability when reduced to tiny 40-pixel inventory size. Defined three-quarter perspective, solid silhouettes.
>
> Top row from left to right:
> 1. Upright spare car wheel, chunky black rubber tread and ivory steel hub with rusty bolts.
> 2. Small vermilion automotive scissor jack partly open with a dark crank handle.
> 3. Bundle of interlinked silvery snow chains bound by two mustard leather straps.
> Middle row from left to right:
> 4. A round open teal tin full of buttery yellow polishing wax with a small cream pad tucked behind the tin.
> 5. Classic vehicle air horn with two flared brass trumpets side by side and a red compressor cylinder.
> 6. Worn closed dark blue driver's handbook, gold illustration of a car on the cover, no words.
> Bottom row from left to right:
> 7. Two red fuzzy dice with fat white pips, tied by one short white loop for hanging in a car.
> 8. Pine-green tree-shaped cardboard air freshener with a tiny gold star in its centre and a short string loop.
> 9. Black shiny billiards 8-ball charm with a small white circle bearing the number 8 and a loop of golden beads.
> No writing or text anywhere except that single numeral 8.

## Animals in the world

The ten rigged animals and their animation cycles come from [Tevy](https://tevy.dev/models/roe-deer) under CC0. The [manifest](../assets/wildlife/sources.json) pins each GLB URL and SHA-256 sum. To rebuild, put the sources in one directory as `<name>.glb` and run `node tools/wildlife.mjs path/to/sources`. The converter simplifies two sets of triangles, packs vertices and skin weights, bakes the motion into a joint texture and converts each coat into a single JPEG. The [renderer](../src/wildlife-view.js) loads only the species needed in a session and instances them by species and detail level. Closer models use the same directional shadow pass as the player.

The [illustrated plates](../assets/wildlife.webp) in the journal use original OpenAI image generation. The album and sighting thumbnails use real captures from the running 3D scene. The [automated checks](../tests/wildlife.test.mjs) cover rig data, habitats, flock behaviour, camera sight lines and feeding.

### Close portrait surface

[Dermis](../assets/dermis.webp) is an original OpenAI image generation output created on 18 December 2026 for this project. Two fictional adult faces were generated together from a text description with level eyes and even light. The original 1774 × 887 healthy sheet used a text prompt. The user supplied that sheet as the reference for a second image generation pass to create the infected faces. The healthy WebP and infected PNG are packed vertically using Sharp at WebP quality 95. The resulting 1774 × 1774 texture uses one sampler. The game and Wardrobe use landmark coordinates in portrait.js. The local build does not use a generation service. Distribution review remains pending.

### Garment panels

[Fabric](../assets/fabric.webp) combines four original OpenAI image generation outputs from 18 December 2026. All used text prompts. The upper sheets contain grayscale flat garment panels and accessories, including denim, workwear, silk, knitwear and footwear. The lower left holds additional fabrics, skin and a stain mask. The lower right holds photographic-style surface references of adult athletes' arms, knees, calves, quadriceps and midriffs. The source hashes and review state are in [character provenance](Character-provenance.json). Distribution review remains pending.

The original 1536 × 1024 sheets were placed at (0, 0), (1536, 0), (0, 1024) and (1536, 1024) without resizing, then encoded with Sharp as an opaque 3072 × 2048 WebP at quality 88 and effort 6. Keep the decoded image in display RGB and the vertical orientation unchanged. The generator and studios read the committed atlas offline. A full RGBA8 mip chain uses about 32 MiB per WebGL context. The studio and game reuse the texture within each context.

The wearer, joint weights, relief, seams, damage geometry, palette and movement come from the game. The atlas supplies local colour and height variation. Coordinates run along the actual rest-pose panels, so scuffs and markings follow animated limbs. The shader filters changing thread detail with the pixel footprint and derives local surface gradients for close inspection. There is no image generation step during builds or play.
