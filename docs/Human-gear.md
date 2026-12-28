# Equipment on an adaptive human

The existing wardrobe remains the authority for recovered equipment, paired slots, conflicts, dyes and wear. Its visible state is the input for [gear.js](../src/human/gear.js). The adapter reuses the equipment patterns from the wardrobe. The game keeps its normal inventory IDs, saves and clothing conflict checks.

## Fitting order

1. Resolve the visible wardrobe. Pass `...gearCover(wardrobe,helmet)` to `fitOutfit` so a worn cap displaces a second hat, a mask clears facial hair and a closed helmet clears covered facial pieces. The borrowed riding helmet stays on its separate game mesh.
2. Fit the actor's skeleton. Call `fitGear(pose,wardrobe,previous,{core,rig,outfit,lod,helmet,blood})` when body measurements or the wardrobe change. Parent the returned group to the pose root. This mesh already shares its 53-bone palette, with a local-space bind matrix.
3. Apply the union of the outfit and equipment masks to the body surface. The glove uses the wearer's own hand topology with a small offset, defined cuff and original finger weights. The mask stops just inside that cuff so the underlying arm meets it.
4. Release the equipment layer with `dispose()` when replacing an actor. Its material and geometry belong to that character.

[The fitter](../src/human/gear-fit.js) measures the neutral head, eye line, torso and limb segments after morphing. Torso clearance includes the selected shirt or coat. Shoulder straps follow the spine while rear pack cases move on a shared upper-back mount. The patterns for leg protection, watches and shields are mapped onto each side's own bind frame. The carried gear merges into one indexed draw. Inventory effects remain in the gameplay layer.

This bridge covers accessories and gloves. Shirt, trousers, shoes and other foundation garments use the fitted outfit library. A whole-body novelty costume still needs the original costume route. Equipment uses its authored colours, material fade, cracks and wear. It does not simulate cloth or pack inertia.

## Borrowed helmets and chest lamps

[Anchors](../src/human/anchors.js) reuse the existing cycle shell and torch. Call `anchorHelmet(actor,avatar)` after fitting the live character and `anchorHelmet(actor)` before releasing or hiding that avatar. The borrowed mesh moves onto the fitted head bone. Its crown height, visor depth and temple clearance follow the skull. The cycle system still owns its paint, visibility and disposal. Swapping bikes cannot revive a retired shell. Removing the custom appearance restores the original parent and local transform.

`Gear.sync` calls `anchorLamp` when the torch is visible. Two triangle intersections on the outermost shirt, harness or armour define the contact points. A refit invalidates those intersections. Motion samples only the six chosen vertices and their joint influences, including the current breathing offsets. The clip leaves 15 mm for the torch housing. The original beam controller continues to use the lens's world position.

## Diagnostics

Run `pnpm test tests/human-gear.test.mjs tests/human-outfit.test.mjs tests/human-anchors.test.mjs` for the catalogue sweep, coverage, helmet clearance and lamp contacts. The initial inventory contains 217 supported gear patterns. For a contact sheet, pass an output path outside the source tree.

```sh
node tools/human/outfit-audit.mjs 8 ../coverage.png --gear
node tools/human/outfit-audit.mjs 5 ../skirts.png --bottom=skirt --lod=3
```

Without `--gear` the same poses show the base looks. [The coverage inspector](../src/human/outfit-coverage.js) projects actual skinned triangles with a CPU depth buffer. It uses flat region colours, including opaque hair cards, for legibility. Pink samples indicate visible skin in the specified protected regions. Yellow samples identify places where the dressed silhouette no longer fills the original silhouette. A bent ankle inside a shoe can produce yellow without a visible hole. Treat this as an inspection aid and review actual textured renders as well.

Use `--lod=0` through `--lod=3` to inspect the corresponding body and garment indices. The default trouser check covers torso and legs. For shorts, skirts and opaque foundation layers, the common torso and hip check leaves the lower legs visible. Both checks evaluate the interpolated neutral position at every visible sample. They do not assume a large, reduced triangle belongs entirely to one region.

A five-person sweep across four projections per level found zero exposed protected samples with trousers at levels 0 and 1. The magnified test found one at level 2 and 49 of 333,999 at level 3. The skirt sweep found zero in the narrower common check at all levels. The largest single-view silhouette difference in those two sweeps was below 0.6%. These checks cover the chosen poses and body types. Extreme crouches, long hair against packs and individual props still need visual inspection.
