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

A jacket contains a sewn-in shirt panel to eliminate duplicate surfaces. Upper and lower foundation layers are opaque and apply whenever a corresponding garment is missing, including unknown identifiers. The skirt has a fitted lining that remains in place during a deep crouch. The hem weights blend between thighs along the middle pleat. Level 2 also masks two rear hip vertices under that skirt. The reduced body otherwise cuts through the pleat in a deep crouch with advanced infection. A local helmet hides hair and the outfit's hat. Removing it restores both. The [equipment bridge](Human-gear.md) resolves masks, eyewear and armour over these garments.

The four clothing levels share the same barycentric records. [The compiler](../tools/human/outfit-lod.mjs) stores small signed triangle-index differences for reduced meshes. It retains more geometry at flexing knee and elbow panels, the skirt hem and the pupils. [The runtime](../src/human/outfit-lod.js) compacts only referenced vertices for a requested cut, shares that result and its rig transfer across actors, and samples beard cards in whole pairs of triangles. Fine flyaway strands, eyelash strips and mouth interiors belong to the portrait level. A narrow inner scalp that would disappear at the final reduction uses its next denser mesh. The curl cut locks both temple arcs on its inner shell during reduction. A regression checks both sides at the two extremes of the volume control.

## Surface details

Hair cards use an inner cap and outer wisps drawn in that order. [The groom](../tools/human/outfit-groom.mjs) ties each folded tuft to one deforming scalp anchor. The atlas supplies root and tip opacity. The material computes strand colour in skull space, darkens the crown and temple roots and suppresses detail smaller than the screen footprint.

The two channels of `hmFibre` select strand flow and control opacity at the edge of each layer. The curled style draws a denser foundation close to the temples and keeps the outer curls translucent. The ponytail also strengthens the first row of roots. Short cuts curve the front locks or fade the support plane above each ear. All four levels of detail use the same atlas and hair batch.

The full beard has 3,801 short cards divided into a foundation, main locks and longer tips. Each group of four vertices shares one animated point on a facial triangle. The two moustache lobes follow the upper lip while the roots of the sideburns blend into the temples. The beard draws before the translucent hairstyle in the same batch, so even partially transparent hairline pixels cannot hide the shorter hairs beneath them. Stubble narrows and shortens the locks. Longer growth concentrates at the jaw.

The skin material also shades the roots between whiskers, especially where distance removes individual locks. The tint uses the chosen beard colour, length and greying. It follows the chin, upper lip, sideburn and cheek curves of the compiled beard. A face covering suppresses both the locks and the tint. Short haircuts taper inward at the temples while retaining separate volume at the crown.

A continuous-knit edge binds the newly cut vest and shirt openings. The [baseball cap](../tools/human/outfit-cap.mjs) takes three local skull anchors for each point and carries its curved peak on the same anchors as its forehead band.

Each cloth vertex has a fabric index from the wardrobe catalogue. Set `topPattern`, `bottomPattern`, `outerPattern`, `hatPattern` or `feetPattern` on the local style. The torso accepts `pattern` as a fallback. The jacket's inset inherits the shirt's dye and print. Abrasion, slashes, moisture and stains stay in bind coordinates. Dark lining remains visible beneath torn patches. Loose cloth and hair use skeletal deformation without separate physics simulations.

[Skin](../src/human/skin.js) has close and distant variants. For a new skin effect, add its stable identity or state channel in the atlas, feed it through `skinAppearance` or `exposeSkin`, and evaluate its layer against `vHuman` in original metres. Keep identity and temporary damage independently reversible. Preserve Three's light and fog hooks and the game's final colour conversion. The close shader samples a shared, mipmapped 128 × 128 neutral detail texture. Its surface-height derivatives alter the shading normal in the actual view-space tangent directions. A narrow RGB diffusion profile adjusts direct diffuse light near the terminator while retaining the original shadow and specular terms. Distant skin omits the extra texture and direct-light adjustment. The last close material releases the shared tile.

Both skin variants soften reflections along the narrow crease where the lips meet. A mask in the original face coordinates follows the inner margin as the mouth opens. Teeth and tongue remain independent.

Progressive infection keeps the chosen material maps, facial controls, two iris colours and garment dyes. Clouding builds over each iris at a slightly different rate. Pupil and rim detail remain underneath. The skin loses some colour at the lips and develops deeper shadows around the eyes. Weather and stains reuse the skin detail samples. Individual flyaway tips and greying at the roots use the same atlas sample as the rest of the hair.

Long hair, a braid and a ponytail fit against the head when the equipment overlay contains a backpack. `gearCover` passes that flag to `fitOutfit`. The tail follows a curved path in head space, with the root and fringe retained. The tied batch uses the crown's joint. The cached loose hair still has its original shoulder and spine weights. Equipping and removing a pack changes neither the saved style nor its colour. The lowest hair volumes keep clearance along the back of the skull. The compiler gives the crown its own point samples to keep these parts intact under simplification.

The [garment reducer](../tools/human/outfit-lod.mjs) can add a sorted list of HM08 vertex IDs to the common body mask at each level. The decoder checks its size, ordering and range. Shorts and the opaque foundation use a small rear seam at the first two levels and a broader fold under the moving hem at the last two. The lowest detail hem extends up to 19 mm down and 9 mm forward. A skirt has its own hem and uses only the common liner underneath. Switching garments rebuilds these masks. The lower legs stay visible.

Vest clearance follows the displaced shoulder and the trouser mask extends along the shin to just above each cuff. Use the [coverage trace](Human-gear.md#diagnostics) to find exposed source triangles. Check the unmasked silhouette as well as the protected regions. Removing additional body faces indiscriminately can leave a hole below a cuff.

Run `pnpm test tests/human-condition.test.mjs tests/human-material.test.mjs tests/human-avatar.test.mjs` for layer and shader composition checks. Review both bright and low-key light with the same head pose. Check tone endpoints, warm and cool undertones, neutral and aged faces, and a blink with off-centre gaze. Eye shadow follows the socket and lid closure, independently of iris rotation. These are real-time approximations of tissue and eye moisture.

## Extend the catalogue

1. Review the asset page, license and archive entry. Verify CC0 for the OBJ, HM08 attachment file, associated materials and every image. New packs require a separate pinned source and an explicit ingest path with the corresponding checks.
2. Add a garment recipe to [outfit-pieces](../tools/human/outfit-pieces.mjs) or a hairstyle to the ordered hair list. Choose a free atlas cell in [the compiler](../tools/human/outfit.mjs). If a suit is separated into garments, select complete connected islands and trim its inherited hidden region at the new openings. Use `zone` for secondary dye areas. Keep a four-texel gutter around every tile.
3. Append the stable selection ID in the pinned atlas character catalogue. Preserve existing wire indices. Update editor labels and exercise source and destination clients together.
4. Rebuild, review the manifest diff and run the focused tests. Check both narrow and broad shoulders, crouch, high knees, tight headwear and both profile views. Retest the game asset inventory after any change in bytes.

## Cost and limits

The 44 fitted pieces and seven WebP sheets use 3,133,182 compressed bytes and 4,313,664 unpacked bytes. For the default shirt, trousers, shoes, cropped hair, brows and eyes, the following counts exclude the body, optional equipment and shared textures. The closest level includes lashes, teeth and tongue.

| Level | Draws | Triangles | Vertices | Index and attribute bytes |
| --- | ---: | ---: | ---: | ---: |
| 0 | 4 | 25,188 | 16,482 | 1,100,183 |
| 1 | 3 | 6,736 | 4,171 | 281,114 |
| 2 | 3 | 2,935 | 1,969 | 130,259 |
| 3 | 3 | 1,384 | 1,018 | 66,495 |

A 32-edit local sample on Node 24.24 after four warm-ups measured 2.98 ms median and 3.14 ms p95 for refitting that look at level 0. It excludes the body morph, skeleton, material compilation and GPU upload. Numeric stress tests detect invalid bounds, broken weights and resource reuse failures. They cannot establish that every extreme pose is free of clipping.
