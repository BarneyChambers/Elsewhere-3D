# Human inspector and visual review

Build from the game checkout with the paired atlas and locked dependencies installed.

```powershell
node tools/human/inspect.mjs
pnpm test tests/human-inspect.test.mjs tests/human-avatar.test.mjs tests/human-studio.test.mjs
```

Open `dist/Human Inspector.html` directly in a WebGL 2 browser. The file includes the public HM08 banks, the hiker's bind matrices and 56 animation clips, fonts and notices. No server or network connection is needed. The live view and batch sheets reuse the game's `HumanAvatar`, one WebGL context and the same material pipeline. This page has its own camera and studio lighting. It omits the optional model bank. Imported recipes pass the same adult age and clothing checks as generated people.

## Reproduce a character

- Start from an in-game starter, a profile and unsigned seed, or a complete H1 recipe. A seed reproduces the generated starting point. Save the H1 code to preserve individual edits.
- Drag to orbit, scroll to zoom, or switch between face, bust and body. Select a clip and scrub its phase or press Play. Grip and finger curl can be examined separately. The motion reference has no visible geometry. Gameplay equipment, props and scene-specific interaction targets are absent.
- Search across the public controls, or select a group. Each reset restores the schema default. Link left and right to make bilateral changes together. The condition group controls infection, exposure, injuries and other evolving fields.
- Open Population to edit generation ages, climate, variation and profile weights. The ranges affect generated identities. The weighted occupation mix applies to the population and clothing samples. A fixed seed, configuration and asset version reproduce the same batch.
- Choose a contact sheet and select a tile to inspect its pose and recipe. Population and Face structure share eight pages of 30 identities. Switching between them preserves the page. Face structure removes hair, headwear and beard and faces the camera directly. Save PNG exports the displayed sheet. Save recipes exports H1 codes, view settings and measurements as JSON.

## Inspect a fit

Weights colours the selected joint's influence on every skinned batch. The skeleton skips the floor anchor. Normals and Batches replace materials temporarily without changing geometry. Fit check projects the current pose from the selected angle. Pink flags visible protected regions and yellow marks points on the unmasked silhouette absent from the dressed render. Check several angles. Hair cards are opaque in the projection, and outlines near a shoe can differ even when the clothing covers the skin.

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
