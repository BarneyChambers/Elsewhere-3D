# Dressing players and populations

## Player wardrobe

In the journal (**J**), open **Condition → Wardrobe**. Choose an outfit, enter a whole-number variation seed and press **Wear outfit**. Return to the game to see the result. Choosing a preset again replaces the entire cosmetic outfit.

Choose a slot under **Change one piece**. For paired items, choose a side or both sides. The piece selector lists incompatible garments with the items you would need to remove. Select a garment and its colour, material and pattern, or choose **Empty slot**. Press **Apply change**. Recolouring the same garment preserves its damage. **Restore original** clears the cosmetic outfit.

**Exchange outfits with the showcase** accepts a complete outfit export via **Wear pasted outfit**. **Show current JSON** selects the character's base outfit for copying. The game validates imports before applying them. Changes use the existing save path and online command channel. Actual equipped inventory takes priority where it fits and supplies gameplay benefits. Dressing up as a medic does not give the player medical supplies or equipment bonuses. See [wardrobe data](Wardrobe-data.md) for the garment and equipment APIs.

## Finding and wearing fancy dress

Twenty additional collectible sets use preset IDs 121–140. Each newly generated infected with an ordinary occupation has a **1 in 10,000** chance of wearing fancy dress. The draw gives each set equal weight, or about **1 in 200,000** for one specific set among eligible infected. The eight existing rare occupations retain their uniforms. Pedestrians never draw these twenty sets. Ordinary novelty outfits such as the banana and cardboard robot keep their separate venue weights.

Search a fallen costumed infected. The **Super rare** set appears alongside the original occupation's belongings and any recoverable gear. Take it, open the backpack, select the set and choose **Wear costume**. The folded set takes inventory space and counts towards carried weight. It stays in the backpack while worn, so you can put it on again after changing clothes. The set itself provides cosmetic pieces. Actual equipment still provides the gameplay benefits.

While you carry the set, the journal unlocks its preset and its individual pieces, including for showcase imports. Either set unlocks a piece shared by two costumes. Removing the last copy of a set clears its active preset or removes unavailable pieces from a mixed look. Returning the set to your backpack restores access. The developer showcase can preview every set freely.

In survival, **J → Condition → Clothing care** lets you wash and mend the set. Just like other cared-for clothing, copies of the same set share one survivor's wetness, dirt and wear record. These survive outfit changes and saves. The active outfit saves detailed edits and damage. Equipping a folded set again starts from its standard cut and colours with the recorded care values. A transferred set uses the recipient's care record.

[costume-loot.js](../src/wardrobe/costume-loot.js) derives inventory IDs and piece ownership from the catalogue's `stagewear` flags. Each flagged preset supplies one `costume` item ID followed by its numeric preset ID. Keep those IDs stable. Add a case badge in [inventory-art.js](../src/inventory-art.js) when adding another set. The actor's existing attire token records the winning preset so the drop requires no second draw. The normal backpack, cache, clothing care and wardrobe records persist the result. The dedicated server checks ownership when applying a wardrobe command. Private co-op transfers use existing stock reservations.

## Deterministic dressing

[population.js](../src/wardrobe/population.js) assembles individual pieces from a population decision. Use the same seed, stable actor ID and initial context to reproduce an outfit. A string seed and a numeric seed are both accepted. No draws are taken from the world simulation.

```js
import {generateOutfit} from './src/wardrobe/population.js'

const location = {environment:'hospital', region:'british', degrees:6, weather:'Rain'}
const visitorOrWorker = generateOutfit('Rye', 'ward/18', location)
const infected = generateOutfit('Rye', 'ward/18', {...location, stage:3})
```

- Set `preset` to a numeric catalogue ID to force a role and retain climate and uniform adjustments. Use `stage:-1` for a living character or 0 through 5 for specific infection stages. Alternatively pass `infected:true` and `days` for staggered deterioration.
- `temperature` uses the atlas scale. `degrees` uses Celsius. `biome`, `moisture`, `elevation`, `season`, `weather` and `rain` influence thermal and precipitation choices. The optional `climate` override supports arctic, alpine, tropical and desert conditions.
- `density` and `wealth` range from 0 to 1. `rural`, `coast`, household `activity` and `occupation` help choose local roles. The environment list is exported as `environments`. Explicit `hazard` and `faction` tags can override ordinary land use.
- Cold weather adds compatible outerwear and warmer footwear. Hot weather favours shorter sleeves and sun protection. Rain can add waterproof items and wetness. Dry heat adds dust. The final infection pass affects these extra garments as well.

## How an encounter gets its context

[tiles.js](../src/tiles.js) reads the existing Elsewhere town plan and street district, carrying the town key and language into the sector census. [encounters.js](../src/wardrobe/encounters.js) indexes sector features, interiors and doors once per sector object. When possible, it looks up the original gathering or household ID directly. The tenant of a commercial building can identify a restaurant or garage more precisely than the building shell. Polygon containment respects holes. Nearby entrances and point features within 23 metres help identify passers-by. Airport, harbour, biome and residential defaults cover gaps. Only the owning sector is examined so loading adjacent sectors in a different order cannot change the result.

Existing household briefs supply purchasing power, density, setting and activities. The game forecast supplies temperature and precipitation. Day length approximates season. Infection preserves the original outbreak outfit using the 08:00 reference weather. Pedestrians use their arrival conditions. In survival, the share of survivor clothing among newly arriving residential pedestrians grows after day two. Each infected actor's deterioration advances at a deterministic rate based on the game day and actor ID.

[distributions.js](../src/wardrobe/distributions.js) holds 40 relative-weight tables. A separate local share leaves room for visitors, customers and commuters. The 200 existing profession codes still determine the original loot and rare finds. Uniforms use the closest available preset where possible. Generic job groups can resolve to a more specific local role or a visitor, so clothing alone cannot identify every drop. Novelty clothing has a small independent probability in ordinary settings and larger chances at events, costume shops, stadiums and amusement parks.

[outbreak.js](../src/outbreak.js) also recognises otherwise empty military, construction, quarry and beach polygons as possible gatherings, subject to the existing clearance, safety and population limits. This allows a military area without mapped entrances to have occupants. The wardrobe does not place new buildings or create factions. Some supported contexts, including launch facilities, specialised shops and events, require supplied tags or an explicit context. The current atlas does not guarantee sites of every kind.

## Regional packs and extensions

[regions.js](../src/wardrobe/regions.js) contains British, American, European, Pacific, Nordic, tropical and desert packs. A town key selects among fictional uniform suppliers associated with its language. This is an approximation for a fictional geography. Set `region` explicitly to select a pack when the setting is known. Packs choose police headgear and colours, emergency gear, postal and workwear dyes, military field equipment and camouflage, footwear and optional ceremonial looks. Service uniforms and ceremonial venues carry most regional differences. Everyday residents draw from the shared civilian wardrobe.

To add another pack, copy a pack row, assign a unique unused code from 1 through 31, choose language keys and reference existing garment IDs and camouflage patterns. Keep old codes stable. To add an occupation mix, add an environment to `occupations`, assign relative weights by stable preset ID, optionally adjust `localShare`, and map its source tags in `featureEnvironment`. A new drop-bearing profession should also have a matching entry in `uniforms` in its original job family's order. Test both the tag and the population share over many IDs.

## Persistence and compatibility

The game adds an optional integer `attire` to infected and walker records, including travelling infected, street snapshots and actor frames. The atlas format, generation algorithm and submodule revision are unchanged. Legacy records can derive missing attire when integrated. Receiving clients support old actor rows without the extra field. Use matching game versions for new multiplayer sessions.

| Bits | Saved choice |
| --- | --- |
| 0–9 | Preset ID, 1–1023 |
| 10–14 | Regional pack code, 1–31 |
| 15–16 | Mild, cold, hot or arid |
| 17–18 | Low, middle or high budget |
| 19 | Precipitation |
| 20 | Rural setting |

`validAttire` checks the code. `unpackAttire` exposes the decisions. The seed and actor ID reconstruct the remaining variation. `actorOutfit` lazily caches read-only item states by actor and infection day. Walking across a sector boundary leaves the original choices intact. Far actors and seated traffic drivers can use the existing simplified representations. Player-authored outfits use full garment serialization.

Run `node --test tests/wardrobe-population.test.mjs tests/wardrobe-closet.test.mjs tests/wardrobe-costumes.test.mjs tests/world-engine.test.mjs` from the game root with the pinned Elsewhere submodule populated. The tests exercise actual generated commercial, residential and military locations, population shares, save and frame continuity, the player editor and shared traffic checkpoints. The costume suite also samples a million IDs and tests a naturally selected infected through the death, search, pickup, wear, wash, save and multiplayer paths.
