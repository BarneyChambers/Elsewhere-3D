# Authoring and saving clothing

[Catalogue](../src/wardrobe/catalogue.js) · [State and validation](../src/wardrobe/wardrobe.js) · [Construction and ratings](../src/wardrobe/ratings.js) · [Game integration](../src/wardrobe/gameplay.js) · [Tests](../tests/wardrobe-core.test.mjs)

The catalogue contains 140 complete presets, 369 garment and equipment definitions, 38 slot names, 18 materials and 14 print choices including plain. Preset IDs 1–100 follow the original order. IDs 101–120 retain the additional civilian occupations, spectators, patients and visitors. The 20 collectible costumes occupy IDs 121–140, preserving saved outfits and encounter records. The infected and living use the same IDs. See [population and regional rules](Wardrobe-population.md) for encounter selection.

The core test checks every cross-slot pair in a small civilian subset. Ten shirts, nine trousers and nine footwear choices combine with ten headwear, five eyewear, five pack, two watch, four glove and four jewellery choices including empty accessory slots. These form 6,480,000 valid item selections before colour, body and damage variation. This counts legal combinations. It does not measure perceptual uniqueness or how frequently those combinations occur in a generated town.

## Make and modify a look

```js
import {
  dress, equip, conflicts, edit, damage, remove, transfer, stats,
  infect, serialize, deserialize
} from './src/wardrobe/wardrobe.js'

let outfit = dress(1, 10897)
for (const id of ['hoodie', 'fieldJacket', 'plateCarrier', 'rucksack']) {
  outfit = equip(outfit, id)
}
outfit = edit(outfit, 'jacket', {color: 0x384737, material: 'canvas'})
outfit = damage(outfit, 'trousers', 'torn', .78, 'leftKnee')
outfit = remove(outfit, 'footwear', 'right')
outfit = equip(outfit, 'combatBoots', {side: 'right'})
const blocked = conflicts(outfit, 'eodSuit')
const [lighter, recipient] = transfer(outfit, dress(3), 'backpack')
const ratings = stats(lighter)
const infected = infect(recipient, 4)
const restored = deserialize(serialize(infected))
```

Treat returned states as immutable. An operation returns a new state or throws on an invalid change. Unchanged items can be shared. The input survives a failed transfer. Transferring clothing requires an unoccupied target. Swapping with `equip` replaces the same slot only. `conflicts` lists every collision including the incumbent. Other occupied slots must be removed explicitly. A reservation applies in both directions. A full-face helmet blocks spectacles even when the helmet was equipped first. The optional `mates` map constrains other slots to compatible named pieces. An astronaut can lose the life support pack, but a daypack cannot take its place.

Eight paired slots accept `left`, `right` or `both`. Equipping, editing, damaging, transferring or removing one side of a pair preserves the untouched side. Each piece has one local damage zone. Consecutive damage to different zones of one unsplit item moves that focus. Intensity is cumulative and clamped, and negative deltas can model repairs.

Seed zero selects authored colours and cuts. Other integer seeds drive coordinated dye sets, occasional brighter palettes, fabric, cut, sleeve, hem, manufacture quality and ordinary wear. Item draws are keyed by garment ID so a newly equipped watch cannot change a jacket. Colour is display RGB as a single integer. `fit` accepts 0.8–1.25, `length` accepts 0.3–1.1, `sleeve` and `quality` accept 0–1. The pattern names are shared with the shader. Altering the finish does not change the construction type.

## Add a garment or outfit

1. Choose an existing slot. Add one `stock(slot, material, color, ids, pattern)` entry using a stable lower camel case ID. A space-separated group can share defaults. Use `amend` for a display name, default fit, side, sleeve, damage, or equipment pairings. Use `reserve` for multi-slot exclusions. Keep IDs stable for saved and networked looks.
2. Register geometry by the same ID in the appropriate renderer table. Upper garments use `cuts`, bottoms use `bottoms` in [patterns](../src/wardrobe/patterns.js), and footwear and guards use [equipment](../src/wardrobe/equipment.js). Separate [headgear](../src/wardrobe/headgear.js), [packs](../src/wardrobe/luggage.js) and [costumes](../src/wardrobe/costumes.js) supply their own recipes. [Outfit mesh](../src/wardrobe/outfit-mesh.js) checks the registry and assembles one skinned draw. Inspect the new style on its own and in layers.
3. For normal clothing the slot profile supplies mass, movement, attachment and storage defaults. Use `build` or `protect` in the ratings module for specialist construction. Only add an `inventoryGear` mapping when the game has an actual owned item corresponding to the mesh.
4. Append `look(141, 'Workshop apprentice', 'workShirt jeans workBoots safetyGlasses', {workShirt: 0x466080})` for a new look. Optional arguments after the colour map are per-ID prints and whole-preset starting condition. Use the next unused ID and keep the array ordered. Update the population weights only where people should wear it.
5. Run `node --test tests/wardrobe*.test.mjs` from the 3D checkout. The core tests call `validateCatalogue(hasPattern)` to catch missing models, invalid materials, incompatible assemblies and incomplete outfits. Add a corresponding regression test when introducing a new slot or compatibility rule.

## Collectible costumes

The new sets share 62 new pieces and reuse existing clothing such as cowboy boots, bow ties and helmets. The table lists defining features in saved ID order. The development showcase can preview each set directly. In play, [finding and wearing fancy dress](Wardrobe-population.md#finding-and-wearing-fancy-dress) explains how the collectible sets unlock individual pieces.

| ID | Preset | Separately modelled features |
| --- | --- | --- |
| 121 | Cabaret bunny | Satin leotard, ears, tail, wrist cuffs, fishnets and heels |
| 122 | Nurse costume | Piped mini dress, nurse cap and white stockings |
| 123 | Neon mankini | Sling swimsuit, standalone moustache and removable sunglasses |
| 124 | Police costume | Cropped uniform shirt, braid-trimmed shorts, aviators and handcuffs |
| 125 | Nun costume | Short habit, veil, cross and thigh-high stockings |
| 126 | Firefighter costume | Open turnout jacket, suspenders, reflective shorts and fire helmet |
| 127 | Cabaret dancer | Bow tie and collar, wrist cuffs and creased dance trousers |
| 128 | Cowgirl costume | Knotted checked shirt, denim shorts, Stetson and western boots |
| 129 | Devil costume | Red leotard, horns, pointed tail and tall boots |
| 130 | Angel costume | Scalloped dress, wings, halo and white stockings |
| 131 | Cat costume | Zipped leather leotard, ears, collar and tail |
| 132 | Pirate costume | Laced corset, ragged skirt, tricorn, eye patch and tall boots |
| 133 | Viking costume | Faux fur two-piece, horned helmet and laced fur boots |
| 134 | Construction costume | Open reflective vest, denim shorts, hard hat and tool belt |
| 135 | Santa costume | Fur-trimmed velvet dress, Santa hat and tall boots |
| 136 | Gladiator costume | Leather strip kilt, harness, laurel, torque and cuffs |
| 137 | Lifeguard costume | Swimsuit, whistle, sunglasses and rescue float |
| 138 | Alien costume | Metallised bodysuit, antennae and platform boots |
| 139 | Dinosaur costume | Scaled two-piece, dinosaur head, claws and tail |
| 140 | Harlequin jester | Diamond-panelled dress, bells, jester hat, fishnets and pointed shoes |

Use `stage(slot, material, color, ids, patch)` for a new unlockable component and `costume(id, name, ids, colors, coverage)` for a collectible set. Both functions mark the relevant catalogue entries with `stagewear`. The validator requires every collectible set to include an unlockable piece and rejects a standard preset containing one. Shared ordinary clothing retains its original access rules. `costume` adds the preset to the distant silhouette list. The inventory ID comes from the preset number via [costume-loot](../src/wardrobe/costume-loot.js).

[Stagewear](../src/wardrobe/stagewear.js) supplies lower and upper cut tables, skirts, footwear and additional fittings. [Costume props](../src/wardrobe/costume-props.js) supplies the accessories. Use `openChest` and `shortLegs` on skin-revealing cuts so the mesh builder retains the torso and legs beneath them. Keep the slot appropriate to the physical attachment. For example, wings go on the back and suspenders on the chest. Override their storage and mass in the ratings module. A garment's optional `coverage` is the body fraction between 0 and 1 used for its ratings. A preset's separate `coverage` map permits intentional `bareChest` or `barefoot` looks during completeness checks.

## Condition and survival

Pristine condition is an empty object. Individual channels run continuously from 0 to 1. The keys are `worn`, `faded`, `dusty`, `dirty`, `muddy`, `wet`, `oil`, `blood`, `torn`, `punctured`, `scorched`, `burned`, `patched`, `rusted`, `cracked` and `deteriorated`. Zones are the torso, helmet, and left or right knee, elbow, shoulder, foot or sleeve. Materials, shader paths and cut geometry determine which channels are visible on a given piece.

Stage −1 is living. Stages 0–5 progress from recent infection through blood, outbreak damage, weathering, falling fabric and long-term decay. Infection uses a deterministic per-item damage profile. Metal and plastic can crack, steel can rust and soft fabric can tear. The `healthy` snapshot makes stage preview reversible. Apply persistent edits to the living outfit before changing stage.

`properties(item)` returns one piece's ratings. `stats(state)` computes totals. Weight is kilograms, storage counts inventory cells and attachments count mount points. Durability is mass-weighted. Breathability compounds across layers. Remaining ratings sum to a limit of one. Warmth, wind and water protection, bites, scratches, impact, ballistics, chemicals and fire account for coverage and damage. Noise, restriction and visibility are costs. These are simulation values for balancing gear.

A recovered shirt, mid layer, outerwear and chest protection each have their own physical position. When loading an older save, [the equipment code](../src/wardrobe/loadout.js) moves a single shirt, jumper or vest from the old outerwear position. It keeps the item count and fabric intact. A conflicting duplicate fails validation.

The journal's wardrobe is an appearance editor. Equipping a firefighter preset does not issue loot or grant a survival advantage. Existing inventory IDs still control ownership, transactions, washing, mending and storage. The ten standard equipment items take weight and storage from their issued profiles. Current gameplay also reads the vest's bite mitigation, outerwear and scarf insulation, boots' sprint saving and trainers' noise reduction. Ratings without a corresponding mechanic remain queryable through the module. Inventory dress overrides compatible cosmetic slots. A sealed costume can conceal an incompatible worn item without deleting it. Outdoor use, rain, swimming, drying and bite attacks change the selected look. Existing care records drive the visual wear of equipped inventory clothing.

## Persistence and peers

The game stores the optional validated `wardrobe` alongside the original survivor rig's `outfit`. Old saves need no migration. Standalone look exports use `[1, state]` with a 65,536-character input limit. No embedded geometry, script, file path or external resource is loaded from an outfit.

Private rooms send the preset, seed, stage and ordered item differences relative to the matching deterministic build. The renderer reuses unchanged peer states. The relay bounds the appearance string and the game validates the decoded IDs, slots, materials, conditions and numeric ranges. Dedicated commands update only the server's cosmetic state. The owner receives corrections through a separate frame channel. Direct Team peers advertise wardrobe support in the invitation and answer, and send changes only when the look changes.

Commands and peer appearances are capped at 8,192 characters. Overlarge custom looks cannot be applied to a dedicated client. A locally saved elaborate look can fall back to its base preset for other players if the compressed description exceeds that limit. The authoritative owner channel permits extra space for accumulated damage. Appearance exchange cannot move inventory between peers. The `transfer` function operates on two wardrobe states in one process.

All clothing data, profiles and procedural garment recipes in this feature were authored in this repository. They use the existing pinned rig and renderer infrastructure. No third-party clothing files, images or textures were imported.
