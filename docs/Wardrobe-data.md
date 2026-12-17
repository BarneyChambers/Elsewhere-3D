# Authoring and saving clothing

[Catalogue](../src/wardrobe/catalogue.js) · [State and validation](../src/wardrobe/wardrobe.js) · [Construction and ratings](../src/wardrobe/ratings.js) · [Game integration](../src/wardrobe/gameplay.js) · [Tests](../tests/wardrobe-core.test.mjs)

The catalogue contains 120 complete presets, 307 garment and equipment definitions, 38 slot names, 15 materials and 14 print choices including plain. Preset IDs 1–100 follow the request order. IDs 101–120 add civilian occupations, spectators, patients and visitors. The infected and living use the same IDs. See [population and regional rules](Wardrobe-population.md) for encounter selection.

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
4. Append `look(121, 'Workshop apprentice', 'workShirt jeans workBoots safetyGlasses', {workShirt: 0x466080})` for a new look. Optional arguments after the colour map are per-ID prints and whole-preset starting condition. Use the next unused ID and keep the array ordered. Update the population weights only where people should wear it.
5. Run `node --test tests/wardrobe*.test.mjs` from the 3D checkout. The core tests call `validateCatalogue(hasPattern)` to catch missing models, invalid materials, incompatible assemblies and incomplete outfits. Add a corresponding regression test when introducing a new slot or compatibility rule.

## Condition and survival

Pristine condition is an empty object. Individual channels run continuously from 0 to 1. The keys are `worn`, `faded`, `dusty`, `dirty`, `muddy`, `wet`, `oil`, `blood`, `torn`, `punctured`, `scorched`, `burned`, `patched`, `rusted`, `cracked` and `deteriorated`. Zones are the torso, helmet, and left or right knee, elbow, shoulder, foot or sleeve. Materials, shader paths and cut geometry determine which channels are visible on a given piece.

Stage −1 is living. Stages 0–5 progress from recent infection through blood, outbreak damage, weathering, falling fabric and long-term decay. Infection uses a deterministic per-item damage profile. Metal and plastic can crack, steel can rust and soft fabric can tear. The `healthy` snapshot makes stage preview reversible. Apply persistent edits to the living outfit before changing stage.

`properties(item)` returns one piece's ratings. `stats(state)` computes totals. Weight is kilograms, storage counts inventory cells and attachments count mount points. Durability is mass-weighted. Breathability compounds across layers. Remaining ratings sum to a limit of one. Warmth, wind and water protection, bites, scratches, impact, ballistics, chemicals and fire account for coverage and damage. Noise, restriction and visibility are costs. These are simulation values for balancing gear.

The journal's wardrobe is an appearance editor. Equipping a firefighter preset does not issue loot or grant a survival advantage. Existing inventory IDs still control ownership, transactions, washing, mending and storage. The ten standard equipment items take weight and storage from their issued profiles. Current gameplay also reads the vest's bite mitigation, outerwear and scarf insulation, boots' sprint saving and trainers' noise reduction. Ratings without a corresponding mechanic remain queryable through the module. Inventory dress overrides compatible cosmetic slots. A sealed costume can conceal an incompatible worn item without deleting it. Outdoor use, rain, swimming, drying and bite attacks change the selected look. Existing care records drive the visual wear of equipped inventory clothing.

## Persistence and peers

The game stores the optional validated `wardrobe` alongside the original survivor rig's `outfit`. Old saves need no migration. Standalone look exports use `[1, state]` with a 65,536-character input limit. No embedded geometry, script, file path or external resource is loaded from an outfit.

Private rooms send the preset, seed, stage and ordered item differences relative to the matching deterministic build. The renderer reuses unchanged peer states. The relay bounds the appearance string and the game validates the decoded IDs, slots, materials, conditions and numeric ranges. Dedicated commands update only the server's cosmetic state. The owner receives corrections through a separate frame channel. Direct Team peers advertise wardrobe support in the invitation and answer, and send changes only when the look changes.

Commands and peer appearances are capped at 8,192 characters. Overlarge custom looks cannot be applied to a dedicated client. A locally saved elaborate look can fall back to its base preset for other players if the compressed description exceeds that limit. The authoritative owner channel permits extra space for accumulated damage. Appearance exchange cannot move inventory between peers. The `transfer` function operates on two wardrobe states in one process.

All clothing data, profiles and procedural garment recipes in this feature were authored in this repository. They use the existing pinned rig and renderer infrastructure. No third-party clothing files, images or textures were imported.
