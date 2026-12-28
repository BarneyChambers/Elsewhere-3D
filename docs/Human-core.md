# Adult HM08 shapes

## Rebuild the library

For all three asset compilers, see the [incremental build and offline setup guide](Human-compiler.md). The steps below cover the body alone.

The character compiler reads the MakeHuman graphical data straight from the pinned MPFB2 checkout. Blender is useful for authoring new assets but is unnecessary for rebuilding these source assets and for playing. Stable OBJ indices survive without a pass through a DCC exporter.

Run from the game root after installing locked dependencies.

~~~sh
git clone --filter=blob:none --no-checkout https://github.com/makehumancommunity/mpfb2.git ../mpfb2
git -C ../mpfb2 sparse-checkout init --cone
git -C ../mpfb2 sparse-checkout set src/mpfb/data
git -C ../mpfb2 checkout --detach 30c159e4632ce72a6c0c6ec9650987cf432608cc
node tools/human/core.mjs ../mpfb2 --check
pnpm test tests/human-core.test.mjs
~~~

Omit `--check` to rebuild changed files only. By default the compiler checks the atlas descriptor table against the pinned submodule without writing there. When updating the source, explicitly select the independent atlas checkout with `node tools/human/core.mjs ../mpfb2 ../Elsewhere`. Review the descriptor diff, migrate existing appearance codes if meaning or order changes, then publish both repositories with the matching pin.

The [per-file manifest](Human-core.json) ties the packed displacement banks to the source paths, SHA-256 digests, direction, dependencies, age exclusions and licensing. The ordered atlas table [declares ranges, defaults, displayed names and mirrors](../Elsewhere/characters/modifiers.js). On import each raw object must match its Git blob at the reviewed revision, with checkout line endings normalized for text. The compiler accepts the HM08 OBJ, graphical target data and their modifier definitions. The [asset declaration](https://github.com/makehumancommunity/mpfb2/blob/30c159e4632ce72a6c0c6ec9650987cf432608cc/LICENSE.md#c-the-license-for-the-bundled-assets) covers those data under [CC0 1.0](https://github.com/makehumancommunity/mpfb2/blob/30c159e4632ce72a6c0c6ec9650987cf432608cc/LICENSE.ASSETS.md). MPFB2 Python and Blender program logic are not imported. Third-party packs require their own review.

## Runtime

Pass already inflated bytes to `decodeCore(bytes, optionalAdultBytes)`. With an existing public bank use `extendCore(publicCore, optionalAdultBytes)`. This returns a new control table over the original immutable body, UVs, displacement columns and adjacency graph. Keep the original bank for peers and crowds. The public bank excludes all optional adult controls. The additional bank is for explicit adult settings only. No juvenile model corners ship in either. Declaring an age below 18 disables adult changes even when that bank is present. The genital targets drive an invisible fitting helper. A small smoothed envelope projects movement onto the pelvic garment support, keeping the clothed surface responsive. The renderer must maintain opaque coverage.

The local library checks the release file size and SHA-256 before decompression. A newer request or unload supersedes an in-flight activation, which returns false. Unload restores the original core identity so the preview replaces any old fitted avatar on its next refresh. Dispose retired avatars and drop their references. Release each library owner when its scene closes. After 45 seconds without owners the library closes its decoded image bitmaps and disposes shared textures.

A Node 24.24.0 CPU retention check with explicit garbage collection and placeholder textures measured 809,568 additional ArrayBuffer bytes when enabling the optional overlay. Previously this required 16,634,138 bytes. A bearded hero at LOD 0 and the library both became unreachable after disposal and release. All seven texture handles closed and ArrayBuffer usage returned to its starting level. Browser image storage and GPU memory are outside this check.

`createMorph(core).set(appearance.morphs)` accepts a complete sparse descriptor. Omitted fields reset to defaults. Coordinates are metres, Y up, +Z forward, with the original pivot and all 19,158 original positions, including helper cages. Render only the body indices. Duplicate positions for UV seams by reading `core.vertex[renderVertex]` and use the OBJ UVs unchanged. The four body index levels share this mapping. Their triangle counts and simplification errors live in the manifest. Compute the character's floor after deformation.

The evaluator uses integer displacement ticks and fixed-point corner influences. Only contributions whose weights changed touch the accumulator. `changes` contains original vertex IDs through `changedCount`. Only changed vertices are baked back to float positions. `bake()` returns an independent snapshot. Reuse a builder to bake many actors and retain only the required render buffers for ordinary crowds.

Macro controls interpolate grids of authored joint, body and garment helper corrections. Source ancestry weights sum to one after normalization. Empty central shape corners contribute zero. Height uses a finer response near average and preserves the two authored endpoints. Competing head shapes share one normalized blend. Large simultaneous offsets in a region are limited by their aggregate squared strength. These rules reduce overextension without guaranteeing a collision-free result for arbitrary combinations.

`morph.pose(expressionWeights)` evaluates 34 temporary facial actions against the current body. It reuses an independent output and resets touched points on the following pose. Hold a copy if a longer-lived result is needed. Keeping expressions independent means an animation cannot alter a save or appearance code.

## Surface uploads and contact diagnostics

`createSurface(core,lod).update(morph,expressions)` expands XYZ and smooth normals across UV seams. Dirty ranges describe attribute components for Three.js partial uploads. If only an expression changes, rebuild its action vertices plus their one-ring neighbours using the original area-weighted face order. This keeps the shaded result identical to a full rebuild. Garment masking removes triangles only after these normals are calculated.

The compiler measures facing vertex pairs, local edge lengths and minimum separation at the toes, mouth, inner cheeks and thighs. Each authored skin edit restores affected contact regions from the integer accumulator and applies up to three symmetric correction sweeps. The unmodified source offsets remain independent. Eye blinks, speech and temporary expressions follow the corrections.

Use `node tools/human/core-diagnostics.mjs --seed=33 --intersections --inspect=nose-scale-horiz-decr-incr` to inspect one actor or add `--samples=2048` for a CPU audit. Choose a level with `--lod=1` or a separately loaded anatomy control with `--adult`. The intersection scan checks non-adjacent triangles for non-coplanar interior crossings. It excludes edge-only contact and does not prove a mesh free of all defects.

On Node 24.24.0, Ryzen 9 5950X, main pack, LOD 0, seeds 1–2048, the initial audit found no collapsed triangles or nonfinite bounds. Seven bodies had 81 crossing pairs in total. A scan restricted to 3,124 lower-face triangles isolated all 81 at oblique lip seams, inside the cheek and under the nose. Wider cheek support, additional lip contacts and short chords under the nostrils resolved those cases. The revised regional scan found zero crossings across the same 2,048 seeds. Complete body scans on the seven flagged seeds also passed at LOD 0 and 1. The initial timing sample below covers unposed civilian bodies and excludes GPU and clothing time.

| Local CPU operation | Median | 95th percentile |
| --- | ---: | ---: |
| Apply a new generated body | 3.98 ms | 4.79 ms |
| Edit nose width and update the surface | 0.22 ms | 0.28 ms |
| Update a blink with normals | 0.048 ms | 0.062 ms |

## Facial detail by distance

The compiler gives extra weight to facial curvature, preserves individual eyelid and lip rings at near and medium distances, and keeps shoulder and neckline points on the distant mesh. All levels use the original adjacency graph for their shading normals. The diagnostics report compares 18,616 frontal samples at 1 mm spacing against the unposed LOD 0 mesh. Absolute depth errors are capped at 10 mm for the mean, and large errors are counted independently.

| Level | Body triangles | Mean normal error | Mean capped depth error | Samples over 6 mm |
| --- | ---: | ---: | ---: | ---: |
| 1 | 10,800 | 0.66° | 0.19 mm | 6 |
| 2 | 4,350 | 2.44° | 0.75 mm | 107 |
| 3 | 1,750 | 4.42° | 1.27 mm | 271 |

The earlier reductions averaged 5.5°, 11.4° and 20.0° respectively. No nasal sample exceeded 6 mm. Three distant lip samples did. The distant mesh spends part of the same triangle budget on the running thigh and open collar.

The [offline proxy corrections](../tools/human/core-proxies.mjs) use zero-based physical vertex IDs from the pinned OBJ. Each sample pair replaces a retained point with an unused one on the same UV chart. Each four-point row replaces a diagonal between the first two points with one between the last two. The compiler rejects an unexpected face, a UV seam through the proposed diagonal or a merged sample. The counts are recorded in the manifest. The reported meshoptimizer error is measured before these local edits. The face table measures the finished mesh.

To reproduce the whole-body check, run `node tools/human/core-diagnostics.mjs --lod=3 --samples=2048 --intersections`, then repeat with levels 2 and 1. On the earlier distant mesh, the first 256 public bodies produced 693 crossing pairs, concentrated near the ears, eyelids and mouth. The revised three proxies passed 2,048 unposed public bodies each with zero interior crossings, collapsed triangles or nonfinite bounds. The [regression cases](../tests/human-core-surface.test.mjs) include the original outliers. Recheck the IDs and the silhouette whenever the source topology or reduction settings change. This finite set does not cover every pose, expression or slider combination.

## Storage and extension

Both files use a gzip envelope with normalized OS byte and a little-endian HM08 header. Bytes 4–7 store version 1, bytes 8–11 the length of the UTF-8 JSON header. The payload starts at the next four-byte boundary. The main mesh stores Float32 positions and UV pairs followed by Uint16 seam indices, LOD triangles and six-short contact rows containing vertex IDs, a unit axis and a gap in micrometres. Each target slot is four delta-coded Int16 columns for ascending vertex IDs and XYZ displacements in 0.1 mm units. The compiler detects quantization loss. Identical displacement data share a slot, including across macro combinations. A dense GLB per body would lose that sharing.

To extend the pinned source, review the new asset license first, keep HM08 vertex IDs intact, update the revision in [the parameter compiler](../tools/human/core-parameters.mjs) and regenerate. A simple new control needs a target and a matching category entry. Paired entries specify both signed directions and left/right names. An unclassified dependency or missing direction fails the build. A new macro axis also needs runtime factors, a format review and endpoint tests. New facial actions require a compatible source unit for each profile and animation bindings. Keep source-specific private data in the separate pack.

## Verified source exception

The pinned adult torso macro `female-old-minmuscle-minweight-maxcup-averagefirmness` carries 19,156 nonzero rows, including a displacement of 82.3 mm forward on vertex 0 near the eye. The other 143 corners leave the head, feet and hands still. Applying the raw file as a local adjustment moved the whole human twice. Its exact source digest, original extent and 11 interpolation inputs remain in the manifest. The importer recognizes only those reviewed bytes and stops if the file changes.

The compiler estimates the missing local shape using the two neighbouring firmness endpoints. It adds the average departure from linear interpolation at the nearest age, muscle and weight corners with weights 1, 2 and 2. This is an estimated shape. The rest of the graph uses the original authored columns. A regression checks spatial support for every local macro. The revised optional bank occupies 170,769 compressed bytes and 676,648 inflated bytes. The public and optional archives still have independent verification.

The midline correction now also protects the rear of the pelvis. It applies the same joint displacement to both sides only if the two points cross their minimum separation.

## Combined controls

For an enabled extension the runtime builds a spatial hash of the triangles affected by the optional torso controls. It allocates that scratch space only on the first relevant edit. No per-frame collision scan runs during animation. A change to a feature outside that group does not trigger recomputation. The guard keeps the requested values intact for serialization and undo.

If surfaces cross, the guard finds a safe factor for the combined torso displacement at a resolution of 1/128. Trials start near the contacting points. Before accepting a trial the guard rechecks the affected torso, expanding the checked area as needed. The displacement is recomputed from integer sums. A change to a different body region does not weaken the original adjustments. Shared scratch buffers are synchronous, hold no history between people and disappear with the optional bank.

The first uniform stress sample found 510 affected bodies. With the repaired macro, pelvic separation and overlap guard, all 2,048 rest bodies passed the independent full-mesh grid scan. 321 used a local torso factor below 1. The smallest was 0.3984375. The median full bake took 5.48 ms and p95 9.20 ms, down from 13.31 ms p95 with a full query at every trial. These are CPU-only checks at LOD 0 with extreme combinations of individually valid controls. Self-contact during motion, lower levels of detail, coincident triangles and intentional overlap between clothing layers need separate inspection.
