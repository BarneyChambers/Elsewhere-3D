# Extending the human engine

Use the [studio](Survivor-studio.md) to reproduce a player's look. Use the [offline inspector](Human-inspector.md) to isolate the body, clothes, pose and lighting. Start by saving the H1 code, level of detail, equipment, pose time and view. A seed alone reconstructs the unedited person.

## Reproduce the starting point

Run these commands at the game root with the locked dependencies and committed Elsewhere pin. The public inspector works without the source archive.

~~~sh
node tools/human/inspect.mjs
node tools/human/population.mjs --seed 237 --start 60 --count 30
~~~

Open `dist/Human Inspector.html`. Load the code under **H1 preset**. Inspect skin weights, joint positions and the hidden surface before changing a shader. For a distribution change, keep a page of addresses constant and compare the same faces before and after. To add cases, extend the [sheet catalogue](../tools/human/inspect/catalogue.js). Include the failing camera and the closest ordinary body in the comparison.

The game imports the [shared schema](../Elsewhere/docs/Appearance.md) from its submodule. Work on shared data in a separate Elsewhere checkout. Test that checkout with `node tools/check.cjs tests/appearance.test.js tests/world-contract.test.js`. Commit there first and stage the corresponding game pin with `node tools/pair.mjs --stage ../Elsewhere-3D` from the separate checkout. Run `pnpm atlas:check` from the game before testing its consumers.

## Add a morph

1. Start from the [source and licence checks](Human-compiler.md). Keep original HM08 indices including helpers and seam duplicates. Supply the reviewed target data and its modifier definition in the pinned source. Register any additional source with the compiler's inventory verification. Keep the original source hashes and attribution.
2. Update the reviewed revision and dependency classification in [core-parameters](../tools/human/core-parameters.mjs). Include both signs and the opposite side where paired. Record region, default, limits and dependencies. For a new macro axis, implement its interpolation in [core](../src/human/core.js). Keep optional data in the separately verified bank.
3. Run `node tools/human/core.mjs ../mpfb2 ../Elsewhere` from the game with the independent source checkout as the second argument. Inspect the generated modifier diff and [body manifest](Human-core.json). Check the compatibility rules below before accepting any index changes. After staging the new pin, run `node tools/human/compile.mjs --check`.
4. Exercise both endpoints, neutral, bilateral editing, the overlap correction and undo. Compare incremental updates with fresh bakes. Test a combined shoulder, frame and arm edit against skin weights and the jacket. See [surface limits](Human-core.md).

~~~sh
pnpm test tests/human-core.test.mjs tests/human-core-surface.test.mjs tests/human-refit.test.mjs tests/human-direct.test.mjs
node tools/human/core-diagnostics.mjs --samples=2048 --intersections
~~~

## Add a hairstyle or garment

Check the attachment file, geometry, material and image sources separately. Register the approved files in the [source inventory](../tools/human/outfit-sources.json) and review the inventory digest in [compile-inputs](../tools/human/compile-inputs.mjs). A new archive needs its own digest, extraction limits, provenance and tests. The [wardrobe guide](Human-outfit.md) describes binding and transfer.

- For hair, extend `hairIds` and check `hairZones` in [outfit-pieces](../tools/human/outfit-pieces.mjs). Keep an opaque inner cap and test the outside cards over light and dark backgrounds. Review the hairline, ear, nape, helmet and mask at each cut.
- For clothing, add a `garments` recipe with a stable ID, slot, materials and anchors. Check hide masks and skin weights during a deep bend. Include extra support vertices in [outfit-dirty](../src/human/outfit-dirty.js) if a fit reads them outside its attachment table. [Inventory gear](Human-gear.md) also needs a slot mapping and a fitted equipment recipe.
- Add any new selectable ID to the shared style options, expose its label in the [studio](../src/human/studio.js) and check the [thumbnail layout](../src/human/thumbnails.js). Preserve released choices. Inspect the budget and source diff, then refresh the hashes for changed files in [runtime-assets](../tools/runtime-assets.json).

~~~sh
node tools/human/compile.mjs
node tools/human/compile.mjs --check
node tools/human/thumbnails.mjs
node tools/human/thumbnails.mjs --check
pnpm test tests/human-compile.test.mjs tests/human-outfit.test.mjs tests/human-gear.test.mjs tests/human-studio.test.mjs
~~~

## Add a skin or infection effect

Put persistent traits in the recipe and changing condition in [persistence](../src/human/persistence.js). In [skin](../src/human/skin.js), bind a per-person value in `skinAppearance` or a changing one in `exposeSkin`. Anchor surface marks in rest coordinates. Reserve fine detail for the close shader. Reuse existing map reads where possible. Check under side light, moonlight and daylight, including the blood setting.

For infection, use the existing healthy value −1 and stages 0–5. Share the result with [crowd condition](../src/human/crowd.js), [body shape](../src/human/avatar.js), [facial pose](../src/human/face.js) and [garment materials](../src/human/outfit-materials.js) as needed. Keep the original code stable. Compare one identity at every stage and its corpse, then restore its original state. Test material-only edits without a new skeleton or mesh allocation.

~~~sh
pnpm test tests/human-condition.test.mjs tests/human-material.test.mjs tests/human-persistence.test.mjs tests/human-crowd.test.mjs
~~~

## Add an expression or an animation

1. Pick existing bilateral or unilateral action IDs from the core manifest. Add an `emotions` entry in [face](../src/human/face.js) with weights between zero and one. The studio menu and inspector expression sheet read this object directly. Use `FacialPose.sample` for the time-dependent mix. [Speech](Human-face.md) has its own timed cue interface. Check simultaneous speech, closure, pain and eye tracking, plus the reduced motion and dead states.
2. For a body action, choose a licensed motion source or add a procedural overlay in the [survivor](../src/survivor.js) pose path. Register new clips in the existing [motion adapter](../src/stride.js) as needed. The reference skeleton supplies the pose. [AdaptiveSkeleton](../src/human/pose.js) applies the actor's bind axes and length, then resolves contact. Define when the action owns the ground, a carried prop or a seat in [live](../src/human/live.js). Release each constraint on exit and on interruption.
3. Add a view to the inspector and a fixture covering minimum, middle and maximum height. Use a translated world origin. Measure actual drawn vertices against the floor, prop or [vehicle](Human-vehicle.md). Inspect a frame before, during and after contact. Compare a crouch against a backpack and a high step against a skirt.

~~~sh
pnpm test tests/human-face.test.mjs tests/human-face-speech.test.mjs tests/human-motion.test.mjs tests/human-grip.test.mjs
node tools/human/motion-audit.mjs
~~~

## Add an archetype

Use the inspector's population controls for a local mix. For a reusable occupation, edit `appearanceProfiles` in the independent atlas [population module](../Elsewhere/characters/population.js). Keep the order of existing profiles and numbered random streams. Check the face and body independently of clothing. For a named character use a stable ID and explicit H1 code, or a seed and profile. Use `relatedAppearance` for inherited features. Keep changing injuries and gear separate. Check that the same address still reconstructs the same individual after unloading an area.

~~~sh
pnpm test tests/human-batch.test.mjs tests/human-crowd.test.mjs tests/human-companions.test.mjs
~~~

## Add a level of detail

The four fitted levels share source vertices and reduced index sets. The fifth representation uses the game's instanced animation banks. Start with [crowd selection](Human-crowd.md) and `selectHumanLOD` in [avatar](../src/human/avatar.js). Choose the representation from measured screen coverage and frame cost. Keep hysteresis at both boundaries. Preserve the old visual until the new one can take over. Discard queued builds if the actor or its outfit changed.

For a new cut, update [body compilation](../tools/human/core.mjs), [garment reduction](../tools/human/outfit-lod.mjs), matching decoder bounds, masks, surface support and the inspector. For a new far representation, use the existing crowd budget and match the palette and proportions at handoff. Include the new path in the [load benchmark](Human-load.md) and compare the same scene with the previous implementation. Verify cancellation and resource disposal as well as triangle counts.

~~~sh
pnpm test tests/human-avatar.test.mjs tests/human-library.test.mjs tests/human-load.test.mjs
node --expose-gc tools/human/hero-benchmark.mjs
node tools/human/load.mjs
node tools/human/load-review.mjs
~~~

## Extend the format safely

An H1 code stores differences from a deterministic baseline. Even appending a new choice can change a seeded result if its sampler uses the length of the choices array.

1. Preserve H1's ordered channels, original sampling, defaults, quantisation, flags and fixtures. Register new persistent fields in the atlas [channel table](../Elsewhere/characters/channels.js). If semantics or indices change, introduce an explicit new version and retain the previous decoder. Bump the compatible asset revision for an incompatible pack.
2. Decode old fixtures against their original table before migrating validated values. Handle a missing appearance as a legacy save. Keep encoded size limits and reject unknown assets, repeated or unsorted fields, invalid age and unsupported versions. Check seeded and completely edited people independently.
3. Review [public filtering, saves and negotiation](Human-network.md) in the same change. A changing gameplay field may need a new condition tag version. Update the browser, relay and dedicated room validators together. Never accept local visibility settings from any recipe or remote peer.
4. Exercise rejoin, snapshots, dedicated restart, malformed data and a client using the previous protocol. Confirm that a state-only update carries no mesh or repeating full recipe.

~~~sh
pnpm test tests/human-persistence.test.mjs tests/human-peers.test.mjs tests/dedicated-room.test.mjs
~~~

## Verify a release

Run the [focused checks and batch procedure](Batching.md). For visual changes build the game once with `pnpm build`, then use `node tools/human/studio-review.mjs` and `node tools/human/live-review.mjs` sequentially. Use one guarded browser session at a time. Compare the packed views with the inspector and update the [implementation ledger](Human-engine.md) with the inputs, measured results and remaining limits. Keep raw screenshots and benchmark JSON out of the runtime asset directory.
