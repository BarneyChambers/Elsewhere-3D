# Human inspector and visual review

Build from the game checkout with the paired atlas and locked dependencies installed.

```powershell
node tools/human/inspect.mjs
pnpm test tests/human-inspect.test.mjs tests/human-avatar.test.mjs tests/human-studio.test.mjs
```

Open `dist/Human Inspector.html` directly in a WebGL 2 browser. The file includes the public HM08 banks, the hiker's bind matrices and 56 animation clips, fonts and notices. No server or network connection is needed. The live view and batch sheets reuse the game's `HumanAvatar`, one WebGL context and the same material pipeline. This page has its own camera and studio lighting. It omits the optional model bank. Imported recipes pass the same adult age and clothing checks as generated people.

## Reproduce a character

- Start from an in-game starter, a profile and unsigned seed, or a complete H1 recipe. A seed reproduces the generated starting point. Save the H1 code to preserve individual edits.
- Drag to orbit, scroll to zoom, or switch between face, bust and body. Select a clip and scrub its phase or press Play. Grip and finger curl can be examined separately. The motion reference has no visible geometry. Use the equipment selector for worn items. Handheld props and scene-specific interaction targets are absent.
- Search across the public controls, or select a group. Each reset restores the schema default. Link left and right to make bilateral changes together. The condition group controls infection, exposure, injuries and other evolving fields.
- Open Population to edit generation ages, climate, variation and profile weights. The ranges affect generated identities. The weighted occupation mix applies to the population and clothing samples. A fixed seed, configuration and asset version reproduce the same batch.
- Choose a contact sheet and select a tile to inspect its pose and recipe. Population and Face structure share eight pages of 30 identities. Switching between them preserves the page. Face structure removes hair, headwear and beard and faces the camera directly. Save PNG exports the displayed sheet. Save recipes exports H1 codes, view settings and measurements as JSON.

## Inspect a fit

**Hat fit** shows the current head under a fedora and baseball cap for each available hairstyle, including the bald control. The samples deliberately set maximum length and volume. The two angles expose the outer part and brim. Select a tile and rotate the model to examine either temple or switch detail levels for a distant fit. The original H1 code stays unchanged until you choose a tile.

Use **Eye** to move in close on the current person. **Iris and eyelids** holds the head and camera fixed and compares four iris pigments, the minimum and maximum iris and pupil sizes, gaze in both directions and the second half of a blink. Select any tile to inspect its settings. In the browser review the `transitions` measurements cover the visible eye. Each of these five comparisons must change its mean absolute RGB reading by more than one 8-bit level on the reference head.

**Age and frame** holds styling and camera position fixed. The middle columns compare adjacent H1 settings at ages 58.99 and 59 and at frame values just below and at 50%. The outer columns show each control's full range. The browser review measures mean absolute RGB changes on the central face in 8-bit levels. One step should stay below 0.75 while the full range should exceed 1 on the reference face. Both measurements are in the sheet's `transitions` report.

Weights colours the selected joint's influence on every skinned batch. The skeleton skips the floor anchor. Normals and Batches replace materials temporarily without changing geometry. Fit check projects the posed body, clothes and equipped kit at the selected detail level and angle. The trace lists the eight most exposed body triangles by visible pixel count, with each triangle’s three original HM08 vertex IDs. Pink flags visible protected regions and yellow marks points on the unmasked silhouette absent from the dressed render. Check several angles. Hair cards are opaque in the projection, and outlines near a shoe can differ even when the clothing covers the skin.

The detail sheet shows the four HM08 levels at equal framing, at decreasing canvas resolutions and with the face magnified. The final crowd proxy runs in the game. Use Assets for the public bank hashes, joint tree, fitted mesh inventory, texture sizes, expression channels and motion list. See [core checks](Human-core.md) and [outfit audit](Human-outfit.md) for source verification and geometric inspection.

## Capture a review

Rebuild after changing code or assets. Coordinate with the release owner so only one guarded browser session runs.

```powershell
node tools/human/inspect-review.mjs
```

The command creates a fresh directory under `dist/review`. Pass a directory to use a specific destination. Add `--quick` to limit the population sheet to the first 30 faces. The runner opens a headless offline page with pointer capture disabled, saves portrait, bone weights and clothing diagnostics, measures the pipeline, then exports comparison sheets and `human-review.json`. It checks for empty avatar buffers, duplicate face settings, page errors and network requests. Review the PNGs for visible clipping, repeated silhouettes, eye contact, hair boundaries, pose defects and detail transitions.

The JSON includes the eight closest pairs of face settings. The distance is the root mean square of differences in the active facial controls, each scaled to its allowed range. This helps find potentially repetitive combinations. Compare both people visually before drawing conclusions about resemblance.

Measure runs two warm-ups before each set of 24 generated identities and 30 frames of a walking hero. Fit, pose and draw timings measure CPU work including WebGL submission. Frame intervals also include browser scheduling. Mesh bytes count unique geometry attributes and indices for the displayed character. Heap sampling is optional. Texture base sizes assume RGBA8. These figures cannot establish total GPU memory or completion time. See [the implementation record](Human-engine.md) for the baseline and in-game results.

## Rebuild the preset thumbnails

```powershell
node tools/human/thumbnails.mjs
node tools/human/thumbnails.mjs --check
```

The first command builds the inspector, runs one guarded, offline browser and writes `assets/human/thumbnails.webp`. The second checks dimensions, WebP format, the 160 KiB limit and visible content per tile without a browser. To reuse an open review browser after building the inspector, call `renderThumbnails(browser)` and `reviewInspector(browser, folder)` sequentially. The caller owns that browser's cleanup.

The sheet has 63 public choices on an 8 × 8 grid. Each tile is rendered at twice its final width and downsampled to 128 pixels. Profiles use `generateAppearance(profileSeed(name), name)`. Style groups keep pose and framing fixed within each comparison. The three removal options for shirts, legwear and shoes use a crossed, clothed silhouette. [The index](../src/human/thumbnails.js) exports the row-major mapping. Rebuild when adding a style, changing generation, altering a profile seed or replacing the asset banks.

## Reproduce an individual or a region

Use `node tools/human/population.mjs --seed 237 --start 60 --count 30` for the third population page. The first tile is address zero. Every JSON line includes the address, personal seed, occupation, version, asset revision and public H1 code. Paste the code under **H1 preset**. Add `--full` for the normalized fields that a receiving player reconstructs. The command streams to standard output and honours backpressure. It can resume at any address through 4,294,967,295.

Pass `--region district.json` to change the population mix. The file is a UTF-8 JSON object of at most 16 KiB. For example, the following profile samples mostly civilians in colder weather.

```json
{"weights":{"Civilian":12,"Medic":2,"Builder":3},"climate":"cold","minAge":22,"maxAge":76,"diversity":0.85}
```

Use whole, nonnegative occupation weights. Omitted occupations have zero weight when a custom mix is given. The default is the inspector's ten civilian shares plus one for each other profile. Climates are mild, hot, arid and cold. Diversity ranges from zero to two. An optional palette takes one to 64 integer RGB colours. The atlas validates every profile and field. It generates each address independently. Changes to local clothes or infection do not reroll the underlying person.

In **Equipment**, the first eight options after **Own outfit** are the Survivor Studio overlays. Try the daypack from behind or compare light and heavy armour in the bust view. The 136 numbered presets below them apply the game's garment, trim and accessory recipes to any inspected identity. Return to **Own outfit** to remove the override. The equipment sheet includes 12 examples, with fatigue, a wet pack, infection and a rear view. The setting travels with the exported tile view. H1 still describes the person's own style. Full mascot shells have a separate silhouette and stay outside the 136 fitted choices. Weight, normal, batch and memory inspections include worn gear.

Use `node tools/human/core-diagnostics.mjs --adult --vary-private --samples=2048 --intersections` to check the optional geometry offline. Both flags are needed to vary the optional controls. The ordinary population generator and public inspector never sample them.
