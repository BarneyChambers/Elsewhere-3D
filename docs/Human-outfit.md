# Fitted human layers

## Rebuild and verify

Use the [MPFB2 base revision](https://github.com/makehumancommunity/mpfb2/tree/30c159e4632ce72a6c0c6ec9650987cf432608cc) and the [MakeHuman system assets](https://static.makehumancommunity.org/assets/assetpacks/makehuman_system_assets.html). The catalogue and the archive's `packs/makehuman_system_assets.json` identify each imported asset as CC0. The compiler also checks the embedded CC0 notice on each mesh, attachment description and material. The source list, authors, paths, hashes, release URL, texture sizes and piece counts are in [the machine-readable manifest](../tools/human/outfit-sources.json). Textures use the license of the corresponding named asset. No upstream program code is part of the pack.

From a game checkout with locked dependencies installed, put the two upstream directories alongside the game. Check the 267 MiB archive before extracting. These commands use PowerShell.

```powershell
$source = Get-Content -Raw tools/human/outfit-sources.json | ConvertFrom-Json
Invoke-WebRequest $source.archive -OutFile ../makehuman_system_assets_cc0.zip
if ((Get-FileHash ../makehuman_system_assets_cc0.zip).Hash -ne $source.archiveHash) { throw 'Different upstream asset pack' }
Expand-Archive ../makehuman_system_assets_cc0.zip -DestinationPath ../system
node tools/human/outfit.mjs ../system ../mpfb2/src/mpfb/data --check
pnpm test tests/human-outfit.test.mjs
```

Omit `--check` to rebuild. Unchanged artifacts retain their timestamps. A changed upstream file, altered sheet or reordered attachment changes the reproducibility check. The game and the server do not require those upstream directories. Keep the raw archive outside the repository.

## Runtime contract

Decompress `assets/human/outfit.bin` once. Use `parseOutfit` to inspect it without WebGL and `await decodeOutfit(bytes)` to create one shared pack for the scene. Default decoding creates texture bitmaps from embedded WebP. The loader accepts an asynchronous `(bytes,name) => Texture` for tooling. `pack.skinFor(person)` selects one of four tintable adult maps by facial age and body shape. Use the original OBJ UV orientation. Dispose the shared pack only after releasing its users.

Supply `fitOutfit(pack, {positions, indices, weights}, person, previous, {lod, helmet})` with all 19,158 deformed positions in metres and the joint palette in source order. Passing positions alone produces unskinned geometry for inspection. Bind the children of the returned group to the current body skeleton after each fit. A garment stores up to three signed barycentric anchors per position plus a scale-adjusted offset. Skin transfer merges equal joint influences from the same attachments and keeps four normalized nonnegative weights. A nearest-surface table handles rigs that omit helpers.

The `hidden` mask addresses original numbered vertices. Omit triangles when all three are hidden. On a new fit, use the minimum of the exposed foot height and `soleY` when placing the actor. Calling `gaze(x,y,blink,jaw)` moves the irises and secondary facial surfaces over the saved pose. Eye direction ranges from −1 to 1 and closure and jaw opening from 0 to 1. `weather(state)` refreshes the current material state without changing geometry. `dispose()` releases the actor's geometry and materials.

A jacket contains a sewn-in shirt panel to eliminate duplicate surfaces. Upper and lower foundation layers are opaque and apply whenever a corresponding garment is missing, including unknown identifiers. A local helmet hides hair and the outfit's hat. Removing it restores both. Fitted materials use the existing Three physical lighting model. Coverage, wrinkles and wear approximate contact and weathering. Loose fabrics have no separate cloth simulation.

## Extend the catalogue

1. Review the asset page, license and archive entry. Verify CC0 for the OBJ, HM08 attachment file, associated materials and every image. New packs require a separate pinned source and an explicit ingest path with the corresponding checks.
2. Add a garment recipe to [outfit-pieces](../tools/human/outfit-pieces.mjs) or a hairstyle to the ordered hair list. Choose a free atlas cell in [the compiler](../tools/human/outfit.mjs). If a suit is separated into garments, select complete connected islands and trim its inherited hidden region at the new openings. Use `zone` for secondary dye areas. Keep a four-texel gutter around every tile.
3. Append the stable selection ID in the pinned atlas character catalogue. Preserve existing wire indices. Update editor labels and exercise source and destination clients together.
4. Rebuild, review the manifest diff and run the focused tests. Check both narrow and broad shoulders, crouch, high knees, tight headwear and both profile views. Retest the game asset inventory after any change in bytes.

## Cost and limits

For the default shirt, trousers, shoes, cropped hair, brows, lashes, eyes, teeth and tongue the four full-detail draws total 22,764 triangles and 892,504 bytes of indices and attributes, excluding the body and shared textures. A 32-edit local sample on Node 24.24 after four warm-ups measured 2.85 ms median and 3.57 ms p95 for refitting that look. It excludes the body morph, skeleton, material compilation and GPU upload. Detailed oral geometry is reserved for the closest character. At distance, remove small secondary pieces and use the game's crowd controller. Numeric stress tests detect invalid bounds, broken weights and resource reuse failures. They cannot establish that every extreme pose is free of clipping.
