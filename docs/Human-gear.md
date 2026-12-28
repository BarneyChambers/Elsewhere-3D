# Equipment on an adaptive human

The existing wardrobe remains the authority for recovered equipment, paired slots, conflicts, dyes and wear. Its visible state is the input for [gear.js](../src/human/gear.js). The adapter reuses the equipment patterns from the wardrobe. The game keeps its normal inventory IDs, saves and clothing conflict checks.

## Fitting order

1. Resolve the visible wardrobe. Pass `...gearCover(wardrobe,helmet)` to `fitOutfit` so a worn cap displaces a second hat, a mask clears facial hair and a closed helmet clears covered facial pieces. The borrowed riding helmet stays on its separate game mesh.
2. Fit the actor's skeleton. Call `fitGear(pose,wardrobe,previous,{core,rig,outfit,lod,helmet,blood})` when body measurements or the wardrobe change. Parent the returned group to the pose root. This mesh already shares its 53-bone palette, with a local-space bind matrix.
3. Apply the union of the outfit and equipment masks to the body surface. The glove uses the wearer's own hand topology at the selected level with a small offset, defined cuff and original finger weights. The mask stops just inside that cuff so the underlying arm meets it. A neutral pair of work gloves uses 6,792, 977, 275 and 111 triangles at the four detail levels. The exact count varies with wrist proportions.
4. Release the equipment layer with `dispose()` when replacing an actor. Its material and geometry belong to that character.

[The fitter](../src/human/gear-fit.js) measures the neutral head, eye line, torso and limb segments after morphing. It turns the lower edge of a respirator under the fitted chin and moves spectacle temples towards the ears. All parts of a carried shield stay on the left forearm, including the grip and visor. Gloves follow the individual fingers. The carried gear and garment details merge into one indexed draw. Inventory effects remain in the gameplay layer.

## Clothing and load order

[The wardrobe adapter](../src/human/wardrobe.js) keeps the chosen character style until a recovered or explicitly saved garment occupies that area. It resolves the slots before drawing so a dye edit or a different equip order preserves the layering. Tank tops use the sleeveless cut. The thermal base has long sleeves. A rolled shirt uses a short sleeve. The jacket's inset panel shows the exposed shirt or midlayer with its own pattern and dye. A closed coat covers that inset.

[Garment details](../src/human/gear-trim.js) add open waistcoats and safety vests over the actual chosen shirt, reflective bands, field pockets, cargo flaps and selected zippers. Small flaps and fasteners drop out beyond the two closest detail levels. The fitted safety vest remains at all four levels. [Cloth contacts](../src/human/gear-surface.js) sample the shirt, outer layer or trouser triangles and blend their joint weights at each stitch. The temporary search index is discarded after fitting.

The fitter builds the chest plate before the pack regardless of equip order. At close range the native backpack patterns supply shaped pockets, binding, straps and buckles. Their rigid cases share an upper-back mount. The frame targets 4 mm behind a measured chest plate. For soft clothing the fitter samples three columns of the rigid case and the outer garment. It finds a pitch that seats the case behind the ribs with about 6 mm clearance at the nearest support. A bulky jacket or a large pack may leave more space above that point. Pads and trim follow the case even when interpolated weights vary by a rounding bit. The loose shoulder straps still deform with the wearer. The fitting step runs when the character or equipment changes. A radio, body camera, torch or medal sits in a single local frame sampled from the outer surface. The lens and casing move as one piece.

The catalogue contains 369 cuts, including 217 separately fitted equipment patterns. Several fabric IDs share the same fitted mesh, including specialised footwear and one-piece suits. Four whole-body mascot shells keep the original costume route. Equipment uses the authored colours, material fade, cracks and wear. The fit uses skin weights and static contact points. It does not simulate pack inertia or collisions between every pair of moving accessories.

Closed helmets use a centre fan on each end of the native ring surfaces. The lid and walls have consistent winding so recomputed vertex normals keep the crown evenly lit. A visor tucks hair into its band and preserves the crown. Earphones and open headpieces leave crown height alone.

Football pads use separate upper-arm shells, fitted front and back panels, lacing and raised shoulder bridges. The [plate carrier and heavy armour](../src/human/gear-carrier.js) measure both lapels and leave room for the shoulder joints. Top seams and straps use vertical intersections through the fitted clothing. The two closest levels include sewn-on centre pockets and a harness that bends around the sides. Each end of that harness follows the rigid load, while intermediate points inherit garment weights. Optional pouches move to the flanks with either carrier. Worn alone, the same pouches keep their original arrangement. The boxing title belt rests above the hip crease. Its reduced meshes allow extra clearance at the waist.

## Material and condition

`humanStyle(initial, wardrobe, blood)` attaches temporary references to the visible panels. The shirt inset, outer layer, lower garment, footwear and opaque foundation can each have their own saved wetness, grime, wear, stains and surface finish. A panel number occupies the upper four bits of the existing print attribute. The lower four bits still select the pattern. The two shoes currently use a shared cut and finish. Socks do not add a visible layer.

Equipment stores gloss and metalness in two normalized bytes per vertex. This lets a buckle catch light differently from its strap while retaining a single draw. The gear and clothing materials read the same ambient weather, infection and damage. Weather changes update uniforms in place. Changing saved garment condition or the blood preference requires a refit, which also refreshes equipment dyes. Turning blood off suppresses both saved stains and actor blood.

## Borrowed helmets and chest lamps

[Anchors](../src/human/anchors.js) reuse the existing cycle shell and torch. Call `anchorHelmet(actor,avatar)` after fitting the live character and `anchorHelmet(actor)` before releasing or hiding that avatar. The borrowed mesh moves onto the fitted head bone. Its crown height, visor depth and temple clearance follow the skull. The cycle system still owns its paint, visibility and disposal. Swapping bikes cannot revive a retired shell. Removing the custom appearance restores the original parent and local transform.

`Gear.sync` calls `anchorLamp` when the torch is visible. Two triangle intersections on the outermost shirt, harness or armour define the contact points. A refit invalidates those intersections. Motion samples only the six chosen vertices and their joint influences, including the current breathing offsets. The clip leaves 15 mm for the torch housing. The original beam controller continues to use the lens's world position.

## Diagnostics

Run `pnpm test tests/human-gear.test.mjs tests/human-outfit.test.mjs tests/human-anchors.test.mjs` for the catalogue sweep, coverage, helmet clearance and lamp contacts. The initial inventory contains 217 supported gear patterns. For a contact sheet, pass an output path outside the source tree.

```sh
node tools/human/outfit-audit.mjs 8 ../coverage.png --gear
node tools/human/outfit-audit.mjs 5 ../skirts.png --bottom=skirt --lod=3 --trace
node tools/human/outfit-audit.mjs --sweep > ../coverage.json
```

Without `--gear` the same poses show the base looks. [The coverage inspector](../src/human/outfit-coverage.js) projects actual skinned triangles with a CPU depth buffer. It uses flat region colours, including opaque hair cards, for legibility. Pink samples indicate visible skin in the specified protected regions. Yellow samples identify places where the dressed silhouette no longer fills the original silhouette. A bent ankle inside a shoe can produce yellow without a visible hole. Treat this as an inspection aid and review actual textured renders as well.

Use `--lod=0` through `--lod=3` to inspect the corresponding body and garment indices. The default trouser check covers torso and legs. For shorts, skirts and opaque foundation layers, the common torso and hip check leaves the lower legs visible. Both checks evaluate the interpolated neutral position at every visible sample. They do not assume a large, reduced triangle belongs entirely to one region.

An early five-person sweep across four projections per level found zero exposed protected samples with trousers at levels 0 and 1. The magnified test found one at level 2 and 49 of 333,999 at level 3. The skirt sweep found zero in the narrower common check at all levels. The largest single-view silhouette difference in those two sweeps was below 0.6%. The later `--sweep` command runs two groups of seeds and angles at separate phases and resolutions over all four levels and four lower garments. It writes JSON and exits unsuccessfully on exposed protected pixels. On the first group the revised masks and cut reduced 298 exposed samples to zero in 896 views. On the second they reduced 34 to zero in 384 views. The largest single-view outline difference across these groups stayed below 0.93%.

Use `--trace` with a single sheet to identify each exposed source triangle by its three original vertex IDs and pixel count. For a different population import `auditOutfits` and supply `people` as a list of unsigned 32-bit seeds, `angles` as four radians in standing, sprint, crouch and rear standing order, `phase` as a fraction of clip duration, and pixel dimensions `width` and `height`. These checks cover the chosen poses and body types. Extreme crouches, high pack frames and individual props still need visual inspection.
