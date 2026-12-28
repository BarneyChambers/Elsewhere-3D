# Adult HM08 shapes

## Rebuild the library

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

Pass already inflated bytes to `decodeCore(bytes, optionalAdultBytes)`. Cache this immutable result once for each active asset set. The public bank excludes all optional adult controls. The additional bank is for explicit adult settings only. No juvenile model corners ship in either. Declaring an age below 18 disables adult changes even when that bank is present. The genital targets drive an invisible fitting helper. A small smoothed envelope projects movement onto the pelvic garment support, keeping the clothed surface responsive. The renderer must maintain opaque coverage.

`createMorph(core).set(appearance.morphs)` accepts a complete sparse descriptor. Omitted fields reset to defaults. Coordinates are metres, Y up, +Z forward, with the original pivot and all 19,158 original positions, including helper cages. Render only the body indices. Duplicate positions for UV seams by reading `core.vertex[renderVertex]` and use the OBJ UVs unchanged. The four body index levels share this mapping. Their triangle counts and simplification errors live in the manifest. Compute the character's floor after deformation.

The evaluator uses integer displacement ticks and fixed-point corner influences. Only contributions whose weights changed touch the accumulator. `changes` contains original vertex IDs through `changedCount`. Only changed vertices are baked back to float positions. `bake()` returns an independent snapshot. Reuse a builder to bake many actors and retain only the required render buffers for ordinary crowds.

Macro controls interpolate grids of authored joint, body and garment helper corrections. Source ancestry weights sum to one after normalization. Empty central shape corners contribute zero. Height uses a finer response near average and preserves the two authored endpoints. Competing head shapes share one normalized blend. Large simultaneous offsets in a region are limited by their aggregate squared strength. These rules reduce overextension without guaranteeing a collision-free result for arbitrary combinations.

`morph.pose(expressionWeights)` evaluates 34 temporary facial actions against the current body. It reuses an independent output and resets touched points on the following pose. Hold a copy if a longer-lived result is needed. Keeping expressions independent means an animation cannot alter a save or appearance code.

## Storage and extension

Both files use a gzip envelope with normalized OS byte and a little-endian HM08 header. Bytes 4–7 store version 1, bytes 8–11 the length of the UTF-8 JSON header. The payload starts at the next four-byte boundary. The main mesh stores Float32 positions and UV pairs followed by Uint16 seam indices and LOD triangles. Each target slot is four delta-coded Int16 columns for ascending vertex IDs and XYZ displacements in 0.1 mm units. The compiler detects quantization loss. Identical displacement data share a slot, including across macro combinations. A dense GLB per body would lose that sharing.

To extend the pinned source, review the new asset license first, keep HM08 vertex IDs intact, update the revision in [the parameter compiler](../tools/human/core-parameters.mjs) and regenerate. A simple new control needs a target and a matching category entry. Paired entries specify both signed directions and left/right names. An unclassified dependency or missing direction fails the build. A new macro axis also needs runtime factors, a format review and endpoint tests. New facial actions require a compatible source unit for each profile and animation bindings. Keep source-specific private data in the separate pack.
