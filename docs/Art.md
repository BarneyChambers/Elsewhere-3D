# Art and sound

A normal build reads the processed assets in this repository. Play, build and test work without an asset service, a creator account or a network connection once dependencies and the submodule are present.

## Survivors and infected

The character sources are the CC0 rigged versions from [Grab3D](https://grab3d.com/). Each link gives the original model page. The file name is the one the converter expects.

- [hiker.glb](https://grab3d.com/models/characters/hiker/)
- [man-in-t-shirt.glb](https://grab3d.com/models/characters/man-in-t-shirt/)
- [woman-in-sweater.glb](https://grab3d.com/models/characters/woman-in-sweater/)
- [construction-worker.glb](https://grab3d.com/models/characters/construction-worker/)
- [mechanic.glb](https://grab3d.com/models/characters/mechanic/)
- [female-mechanic.glb](https://grab3d.com/models/characters/female-mechanic/)
- [fisherman.glb](https://grab3d.com/models/characters/fisherman/)

The hiker, female mechanic and fisherman are playable. A companion uses one of the other two rigs, including the imported talking and seated clips. [Portrait preparation](../tools/portraits.mjs) projects the front of each rig onto a small continuous texture. The runtime animates the eyelids, gaze, jaw and lips in bind space, including during conversations. Dialogue is text with animated gestures, without recorded voices. The other four meshes share infected animation sets. Their materials, clothes, scale and animation timing vary in game.

### Motion

- [Universal Animation Library](https://quaternius.com/packs/universalanimationlibrary.html) and [Universal Animation Library 2](https://quaternius.com/packs/universalanimationlibrary2.html) by Quaternius, CC0. Use the standard humanoid GLBs as `UAL1.glb` and `UAL2_Standard.glb`. The latter is the Unreal/Godot version. The files used here came from the [Atelier distribution](https://github.com/WaviestSun/atelier-packs).
- [KayKit Character Animations](https://kaylousberg.itch.io/kaykit-character-animations) by Kay Lousberg, CC0. Use `Animations/gltf/Rig_Medium/Rig_Medium_MovementAdvanced.glb` from version 1.1 free. [Archive used](https://media.githubusercontent.com/media/MightyBubble/Ludots-Assets/main/animations/KayKit-Character-Animations-Free-1.1.zip).
- The original survivor walk and run cycles are part of the Grab3D GLBs.

[Retargeting](../tools/retarget.mjs) converts movement to the destination rest pose and removes horizontal root travel. [Character preparation](../tools/characters.mjs) reduces textures and meshes and packs the selected clips. The [player](../src/survivor.js) blends actions using distance travelled and a shared footfall phase. The [crowd renderer](../src/crowd.js) samples animations once, uploads joint matrices to a GPU texture and draws instanced characters at multiple levels of detail.

## Vehicles

CC0 vehicle models from [Mint](https://mint.gg/free-3d-models/collection/wrecked-and-abandoned-cars/realistic). The [converter](../tools/vehicles.mjs) normalises orientation, grounds each shell, fits the simulation bounds and produces two detail levels. The distant geometry uses sampled vertex colours.

- [rusty-abandoned-car.glb](https://mint.gg/free-3d-models/rusty-abandoned-car)
- [rusty-abandoned-suv.glb](https://mint.gg/free-3d-models/rusty-abandoned-suv)
- [rusty-old-pickup-truck.glb](https://mint.gg/free-3d-models/rusty-old-pickup-truck)
- [rusty-old-van.glb](https://mint.gg/free-3d-models/rusty-old-van)
- [1980s-boxy-station-wagon.glb](https://mint.gg/free-3d-models/1980s-boxy-station-wagon)
- [1990s-family-sedan.glb](https://mint.gg/free-3d-models/1990s-family-sedan)
- [compact-cargo-van.glb](https://mint.gg/free-3d-models/compact-cargo-van)
- [compact-pickup-truck.glb](https://mint.gg/free-3d-models/compact-pickup-truck)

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

The OpenAI ImageGen tool generated three images. The menu uses an illustration. The window and branch sheets are materials applied to meshes. The game renders the characters and environment live in WebGL. The exact generation prompts follow.

### [assets/dusk.webp](../assets/dusk.webp)

> Use case: stylized-concept. A cinematic, exceptionally detailed photoreal AAA video game key art wide landscape, 16:9, 2048x1152. Textless full-bleed painting for an original third-person zombie survival game set in a deserted English town at the end of October. One athletic adult survivor seen FROM BEHIND, large in foreground on RIGHT THIRD, waist to head, positioned at 73% width, central right. Dark charcoal rib-knit cuffed beanie, a little messy short dark hair showing and a hint of a beard in the edge of his profile, worn burnt orange weatherproof hooded jacket, hood down, beautiful tactile folds, large rugged weathered dark olive canvas expedition backpack with webbing, straps, small orange cloth tab, battered metal cup attached to the side and a rolled blanket fitted horizontally to the bottom. He watches a lonely wet tarmac high street leading away towards derelict 4 storey brick buildings, a distant slender lattice communications mast with red aviation lights, three or four ominous small distant standing and shambling silhouettes in the mist. Abandoned cars and weeds, golden autumn leaves on the road, old black street lamps and tangled wires, ivy, pale birches, a few black birds scattered in luminous distant overcast sky. Haunting quiet end-of-the-world atmosphere, melancholy, cool desaturated petrol-greens, slate and charcoal, warm ivory low hazy sunlight reflecting in wet asphalt from behind foggy skyline, subtle copper-orange leaf highlights, dramatic cinematic rim light around his silhouette. Exquisite painterly film realism, subtle film grain, rich atmospheric perspective, sophisticated colour grade, nuanced shadows, natural camera. Intentionally reserve the left 40 percent as much darker negative space of a deeply shadowed overgrown building facade and dark tree framing an illuminated vista in center. All focus on survivor and vista to RIGHT of center. No weapons, no visible text, absolutely NO words letters type logos UI borders or watermarks.

### [assets/windows.webp](../assets/windows.webp)

> Use case: photorealistic-natural. A seamless TEXTURE SHEET for a 3D videogame, square 1:1, EXACTLY TWO COLUMNS and TWO ROWS equal sized square cells touching edge to edge with no gaps, frames around sheet, margins or padding. Each cell is one orthographic perfectly front-on square real photographed grimy abandoned window, old soot-stained outer window frame all the way to the very edges of each cell. No wall, NO perspective distortion. Weathered and aged. Upper left: faded pale limestone wooden sash window with 6 panes of dark dusty glass, tattered lace curtains, cold dim silver blue reflection of trees in the dirty glass. Upper right: old dark brown timber sash window, 4 large square panes of glass, reflection of nearby trees and soft overcast light, curtains half pulled. Bottom left: abandoned old corroded steel frame shop window with 3 vertical panes, grimy glass, abandoned shop shelves faintly visible behind them, cracks and torn tiny paper decals. Bottom right: a derelict shuttered dark green shop window with cracked glass and some Venetian blinds, a small torn faded notice stuck onto the glass, splashes of dried rain. Make all windows predominantly DARK and dusty, detailed grunge, realistic overcast soft diffuse light, muted slate blue-green glass, cold charcoal shadows. It is essential that image divides EXACTLY in half on both axes, producing four square windows. No wall around them. No legible words, numbers, grid lines, people, watermarks, light sources or lens flares.

### [assets/branch.webp](../assets/branch.webp)

> Use case: product-mockup. Asset type: alpha cutout texture for a 3D videogame tree. A single isolated broad, full spray of the outer canopy of an autumn silver birch tree, seen front on in orthographic projection, a very thin dark twig starting at the bottom centre, branching and fanning outward into a lush dense organic almost round irregular triangular clump of HUNDREDS of small individual golden ochre and olive yellow leaves. This is a branch, NOT an entire tree. Extremely detailed photographic image, realistically random small serrated leaves, some gaps between leaves, a few spindly dark tiny branches, tiny broken leaf silhouettes at the edges. No heavy trunk. Neutral diffuse overcast lighting. Very natural three dimensional variation in the leaf positions, dense in middle but with distinct little sprays of tiny leaves on the edges. Square canvas, centred, fills frame with just 3 percent transparent margin. True transparent background including gaps between all leaves. No scenery, shadows on background, words, graphics, border or watermark.

## Audio and type

[Web Audio](../src/audio.js) generates the soundscape and effects locally. There are no streamed samples. The title face is Anton, the interface uses Barlow Condensed, and small numeric text uses IBM Plex Mono. Fontsource supplies the WOFF2 files. The built HTML contains the font licences and the licence texts for Three.js and Earcut. See [Elsewhere](../Elsewhere/) for the underlying atlas and its credits.

