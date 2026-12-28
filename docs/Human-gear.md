# Equipment on an adaptive human

The existing wardrobe remains the authority for recovered equipment, paired slots, conflicts, dyes and wear. Its visible state is the input for [gear.js](../src/human/gear.js). The adapter reuses the equipment patterns from the wardrobe. The game keeps its normal inventory IDs, saves and clothing conflict checks.

## Fitting order

1. Resolve the visible wardrobe. Pass `...gearCover(wardrobe,helmet)` to `fitOutfit` so a worn cap displaces a second hat, a mask clears facial hair and a closed helmet clears covered facial pieces. The borrowed riding helmet stays on its separate game mesh.
2. Fit the actor's skeleton. Call `fitGear(pose,wardrobe,previous,{core,rig,outfit,lod,helmet,blood})` when body measurements or the wardrobe change. Parent the returned group to the pose root. This mesh already shares its 53-bone palette, with a local-space bind matrix.
3. Apply the union of the outfit and equipment masks to the body surface. The glove uses the wearer's own hand topology with a small offset, defined cuff and original finger weights. The mask stops just inside that cuff so the underlying arm meets it.
4. Release the equipment layer with `dispose()` when replacing an actor. Its material and geometry belong to that character.

[The fitter](../src/human/gear-fit.js) measures the neutral head, eye line, torso and limb segments after morphing. Torso clearance includes the selected shirt or coat. Shoulder straps follow the spine while rear pack cases move on a shared upper-back mount. The patterns for leg protection, watches and shields are mapped onto each side's own bind frame. The carried gear merges into one indexed draw. Inventory effects remain in the gameplay layer.

This bridge covers accessories and gloves. Shirt, trousers, shoes and other foundation garments use the fitted outfit library. A whole-body novelty costume still needs the original costume route. Equipment uses its authored colours, material fade, cracks and wear. It does not simulate cloth or pack inertia.

## Diagnostics

Run `pnpm test tests/human-gear.test.mjs tests/human-outfit.test.mjs` for the catalogue sweep, coverage and skinning checks. The initial inventory contains 217 supported gear patterns. For a contact sheet, pass an output path outside the source tree.

```sh
node tools/human/outfit-audit.mjs 8 ../coverage.png --gear
```

Without `--gear` the same poses show the base looks. [The coverage inspector](../src/human/outfit-coverage.js) projects actual skinned triangles with a CPU depth buffer. It uses flat region colours, including opaque hair cards, for legibility. Pink samples indicate visible skin in the specified protected regions. Yellow samples identify places where the dressed silhouette no longer fills the original silhouette. A bent ankle inside a shoe can produce yellow without a visible hole. Treat this as an inspection aid and review actual textured renders as well.

A 12-person sweep across four projections found zero protected torso and thigh samples exposed and 1,104 silhouette differences across 827,731 body samples. The largest single-view difference was 0.74%. These checks cover the chosen poses and body types. Full-body contact during extreme animations, long hair against packs and individual prop clearance still need visual inspection.
