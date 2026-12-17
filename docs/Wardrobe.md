# Wardrobe

Build the offline clothing studio with `pnpm wardrobe` or the full game with `pnpm build`. Open **dist/Wardrobe.html** directly or use **/wardrobe** on the local game server. No art download or network service is required at runtime.

## Using the studio

Search by number, occupation or garment. Select a worn piece to edit its finish, or use Slot to browse available pieces. The inspector lists conflicts before you equip a piece. Set Side before equipping a different glove or boot. Use the controls to remove, layer or recolour garments. Intensity only affects the selected condition channel. Choose a site to cut a sleeve or tear a knee. Set a different material to see the surface response under the studio light. A covered item can be revealed by removing the outer layers.

Drag to turn, scroll to zoom and right-drag to pan. Pin up to three looks beside the current figure. The gallery lays out the full catalogue in numbered order across twelve columns. Double-click a gallery or crowd member to inspect it. Crowd uses the same location weights as the game. Its four rig types share one clip each, sampled at staggered times. Choose **Save look** to copy the versioned JSON and **Import** to restore it. In the game use **J → Condition → Wardrobe** to apply a look. Issued equipment stays in your backpack and takes priority over cosmetic pieces where compatible. Appearance alone grants no protection, pocket space or items.

## Faces and rare costumes

Select **Face** to follow the head through a turn, walk or other motion. **Full body** restores the full figure. **Vary face** advances the seed while retaining the pieces, colours and cuts you have chosen. **Vary look** also regenerates the garment choices for the current preset. Use **Save look** to preserve manual changes. In **Gallery**, choose **Rare costumes** in the catalogue to see the twenty collectible sets together.

The [portrait generator](../src/wardrobe/portrait.js) uses the character seed to set head width, jaw, chin, nose, cheek fullness, eye spacing, eyelids, brows, mouth, ears, age, skin, hair and eye colour. Features use the same eye line as masks and glasses. The neck blends between the spine and skull. The six infection stages progressively hollow the cheeks and eye sockets, desaturate the skin, cloud the eyes and loosen the jaw. Set infection to Civilian to restore the living face. Changing stage preserves the underlying identity. Existing characters without a modular wardrobe keep their original mesh.

Preset IDs 121–140 are [recoverable costumes](Wardrobe-population.md#finding-and-wearing-fancy-dress). IDs 101–120 remain assigned to the original local roles. The game gives a visible rare infected priority in the existing detail budget so other crowd members do not hide its costume. Its normal occupation loot is preserved. To wear the set, recover it and keep it in your backpack. This unlocks its individual components for the journal editor and imported looks. The studio allows unrestricted inspection.

## Distance and performance

The game prepares a merged, skinned mesh using the active rig. The infected and street renderers reuse their current pose textures and give nearby actors priority. The `detail` record in `catalogue.js` controls the budgets for each renderer (10, 24 or 40 characters), new assemblies per frame (two), frames before downgrading detail (60), eviction time (100), small accessories to skip and silhouettes worth preserving at distance. The normal occupation bands handle overflow, cache misses and most distant actors. A change in clothing detail can be visible at the boundary. Seated traffic drivers keep the simpler representation.

In **Crowd**, choose a location and conditions, then run the benchmark. The studio animates merged batches of up to 64 people per draw. It uses one animation texture per body rig, with varied starting phases. Its 10, 100, 500 and 1,000 character samples use near, medium, far and far detail. Each run allows 18 warm-up frames and records 60 browser frame intervals. Buffer memory adds the actual attribute, index, instance matrix and pose array lengths. The JavaScript heap figure, where available, covers the whole page. Neither measures total GPU memory. Frame pacing can limit the results. The studio excludes gameplay, terrain, traffic and world shadows.

## Source and art

See [data, inventory and saves](Wardrobe-data.md) and [population and the pinned atlas](Wardrobe-population.md). The code in `src/wardrobe` generates the new artwork from authored dimensions, cross sections, colour assignments and surface functions. The existing [character rig and motion licences](Art.md) apply. The studio embeds the same character files as the game, local three.js and existing licensed fonts. No external textures, logos or models were added.

## Adding geometry

1. Register the item in `catalogue.js` with a permanent ID, slot, material and default dye. Set occupied slots, compatible mates and side defaults where appropriate. Add an outfit with a new number. Keep existing save keys stable.
2. For tailored garments select the relevant table in `patterns.js`. A torso entry specifies seam ease, hem height, neck and placket. Add the corresponding detail geometry if it introduces a new treatment. For equipment use `equipment.js`, `headgear.js`, `luggage.js` or `costumes.js`. A new family must be registered with `hasPattern` and the drawing path in `outfit-mesh.js`. Keep occupation IDs out of geometry functions.
3. Draw in millimetres, with Y up, positive Z forward and the actor's left at positive X. The reference waist is 990 mm, shoulder 1405 mm, eye line 1640 mm. `Tailor` maps this frame onto each skeleton's inverse bind matrices. Use `b.loft(joint, colour, rows, sides, power, caps)` with sections `[height, halfWidth, halfDepth, x, z]` in ascending order. The two cap bits close the bottom and top. Use `b.tube` for piping, `b.patch` for folded panels and the optional flex weight for secondary motion. A rigid visor uses Head. Armour crossing a joint needs separate plates or blended weights.
4. Keep the silhouette at all three detail levels. Omit small hardware in distant bands. Use the shared bind-space fabric shader for prints. Reuse the existing material and packed attributes to avoid an extra draw or texture per garment.
5. Run `node --test tests/wardrobe-*.test.mjs`, build, inspect in the gallery and verify the new item on both sides at several motion phases. The geometry test hashes position and index data without colour, checks all presets in three bands and samples the actual GLB tracks. Extend the atlas contract tests when adding new geographic fields.
