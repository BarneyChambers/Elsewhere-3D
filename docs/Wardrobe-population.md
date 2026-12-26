# Dressing players and populations

## Player wardrobe

In the journal (**J**), open **Condition → Wardrobe**. Choose an outfit, enter a whole-number variation seed and press **Wear outfit**. Return to the game to see the result. Choosing a preset again replaces the entire cosmetic outfit.

Choose a slot under **Change one piece**. For paired items, choose a side or both sides. The piece selector lists incompatible garments with the items you would need to remove. Select a garment and its colour, material and pattern, or choose **Empty slot**. Press **Apply change**. Recolouring the same garment preserves its damage. **Restore original** clears the cosmetic outfit.

**Exchange outfits with the showcase** accepts a complete outfit export via **Wear pasted outfit**. **Show current JSON** selects the character's base outfit for copying. The game validates imports before applying them. Changes use the existing save path and online command channel. Actual equipped inventory takes priority where it fits and supplies gameplay benefits. Dressing up as a medic does not give the player medical supplies or equipment bonuses. See [wardrobe data](Wardrobe-data.md) for the garment and equipment APIs.

## Field clothing

Search an infected with a saved attire code for the complete recoverable layers they were wearing. One actor yields its original occupational contents, separately carried gear and each eligible cut once. A torn pair missing a side stays incomplete. Dyes and prints follow the inventory stack. Blood, body proportions and infection stay with the actor. Existing opened containers retain their contents.

See [ratings](../src/wardrobe/ratings.js) for stable inventory IDs and [loadout](../src/wardrobe/loadout.js) for the physical slots. [Population](../src/wardrobe/population.js) applies independently issued gear to both the rendered outfit and its clothing manifest. [Headwear](../src/wardrobe/head-art.js) and [accessory drawings](../src/wardrobe/kit-art.js) use the same fabric colours in the pack. Extra equipment travels to peers as a fitted appearance while the original six pose fields keep their wire order.

The supply tables and encounter rolls together make 305 different cuts available. The two underwear pieces stay with the character. The 62 pieces exclusive to fancy dress travel as part of their sets. An ordinary satchel, postal bag or sling never grants the extra capacity of a named reward. A worker can leave a spare in a suitable department. Look for a welding helmet in a garage or a rebreather at an aquarium.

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

## Body and clothing variation

The [physique sampler](../src/wardrobe/physique.js) uses the clothing key and two existing motion channels to pick a build. Eight independent residuals soften the boundaries between builds. Clothing slots, weather and infection stage can change independently. No build ID is added to a save or network message. Existing saved and imported appearance codes keep their channel order and will be drawn with the updated shapes.

In dry, non-cold conditions, 22.5% of eligible everyday infected outfits from presets 1, 4 and 7 switch to fitted separates. A further roll can shorten the top. The party outfit has its own coordinated satin and trouser dyes and a chance of heels in town. Occupations, collectible costumes and loot odds keep their usual selection rules. Any frame can wear any of these looks.

## Infected outfit odds

[distributions.js](../src/wardrobe/distributions.js) contains the editable `infectedRarity` table. Each background draw uses one roll out of 10,000 to select a row, then another roll to select a preset by weight within that row. These are the odds for an ordinary residential street after the separate rare rolls.

| Roll | Weight | Chance | Clothing |
| --- | ---: | ---: | --- |
| 0000–8249 | 8,250 | 82.5% | Everyday tees, jeans, hoodies, polos, office shirts, cardigans and jumpers |
| 8250–9499 | 1,250 | 12.5% | More distinctive civilian cuts, including suits, flannels, student and sportswear |
| 9500–9939 | 440 | 4.4% | Work clothes, including couriers, mechanics and occasional patrols |
| 9940–9994 | 55 | 0.55% | Unusual street encounters, including firefighters, formal guests and scavengers |
| 9995–9999 | 5 | 0.05% | Ordinary novelty outfits, including banana and cardboard robot |

Temperature, density, rural setting and wealth can shift the choice *within* a row. Twelve coordinated, muted dye sets vary by layer. Everyday tops are 91% plain and 9% striped. A mild, dry day gives an everyday outfit an 8% chance of an extra cap or beanie. Weather can still require coats and boots. The existing independent 18% roll for a recoverable jacket, coat, vest or bag still applies.

The game resolves these draws in order.

1. Keep the existing rare occupation draw of 1 in 1,000, with its original uniform and exclusive reward.
2. Give every remaining infected its independent 1 in 10,000 chance at collectible fancy dress.
3. Check for an ordinary novelty outfit at a costume shop (4%), festival (1.3%), amusement park (0.9%), entertainment venue (0.4%) or stadium (0.2%).
4. Draw from the venue's local workforce or visitors according to `infectedLocal`. Within the local share, a matching existing occupation has a 30% chance to keep its own uniform. Otherwise select from the venue's weighted `occupations` row. A venue row may itself include themed clothing such as a mascot at a fast food outlet.
5. Use the background table for everyone else.

These location percentages select the whole venue row, which can include staff, visitors, residents and customers. The remaining population draws from the background table.

| Venue | Local draw at site | Influence beyond site |
| --- | ---: | ---: |
| Police station | 68% | 64 m |
| Fire station | 69% | 44 m |
| Hospital | 64% | 52 m |
| Prison | 85% | 28 m |
| Construction | 70% | 32 m |
| Airport | 44% | 54 m |
| Industrial | 44% | 28 m |
| Military installation | 92% | Inside the boundary only |
| Residential street | 0% | None |

On ordinary frontages and open ground, the local draw decreases linearly with distance from a point, entrance or mapped boundary. A police station 32 m away gives a 34% chance to draw from the police row. That row has 64 parts patrol, 14 detective, 2 riot, 1 SWAT, 12 office and 7 security. Rural police draws can also produce a sheriff. More specific workplaces and indoor residents keep their own context. The strongest overlapping influence wins, with stable feature IDs breaking ties.

**Military uniforms (41–60) require a military area at the final walkable spawn position.** The game checks containment, including holes, after clearing obstacles. Markers, neighbouring barracks, ceremonies, hazardous sites and faction names alone cannot grant a military uniform. At open gathering sites the military row includes 4,900 parts infantry and just 2 parts armoured engineers per 10,000. Inside the perimeter the [garrison roster](../src/military-roster.js) assigns sentries by post. Underground, only the branch’s own marked military guard slots can issue these uniforms. A civilian above a signals station has no such entitlement. Thermal conditions choose the infantry camouflage. The showcase's `environment:'military'` simulates a base interior. For a supplied infected preset in a population context, use that environment or set `militaryZone:true` when appropriate.

The heavy weapons specialist (48), bomb disposal guard (49) and armoured combat engineer (60) receive one fifth of normal damage. This preserves the original scale for wounds, saved health and replication. A helmet prevents a nonlethal decapitation. A loose vest in an infected’s pockets neither grants this benefit nor replaces the heavy silhouette.

Moving or chasing the player across a boundary does not reroll the actor. When restoring a save, the game checks the saved home position if its sector is available. When a horde redeploys after travel, it checks the new wave location. A returning Survival guard whose first network sighting was away from their post can also be identified by the original sector and slot. An invalid military assignment is redrawn while the same individual retains injuries and pocket contents.

## How an encounter gets its context

[tiles.js](../src/tiles.js) reads the existing Elsewhere town plan and street district, carrying the town key and language into the sector census. [encounters.js](../src/wardrobe/encounters.js) indexes sector features, interiors and doors once per sector object. When possible, it looks up the original gathering or household ID directly. The tenant of a commercial building can identify a restaurant or garage more precisely than the building shell. Polygon containment respects holes. Nearby entrances and point features within 23 metres help identify passers-by. Airport, harbour, biome and residential defaults cover gaps. [sites.js](../src/wardrobe/sites.js) also indexes relevant neighbouring points and areas from the same padded atlas query. This lets a street across a sector boundary pick up the station's influence regardless of which sector loads first.

**Police and fire stations.** The game's commercial lease system can use an anonymous, unleased retail or commercial unit with at least 75 m² and a suitable frontage. Among eligible units, one in twelve draws a police station and one in twenty-four a fire station. Atlas tenants, addresses, walls and entrances stay intact. These civic counters have signs, desks, files, storage and local field-map markers. They are game tenants, so they do not add buildings or labels to the shared global atlas. To check them, use seed `Hollow-18PWFT0` in Wrenwall, sector `-29071:68540`. The police station is at **552 Prince Road** and the fire station at **22 Garden Street**.

Existing household briefs supply purchasing power, density, setting and activities. The game forecast supplies temperature and precipitation. Day length approximates season. Infection preserves the original outbreak outfit using the 08:00 reference weather. Pedestrians use their arrival conditions. In survival, the share of survivor clothing among newly arriving residential pedestrians grows after day two. Each infected actor's deterioration advances at a deterministic rate based on the game day and actor ID.

[distributions.js](../src/wardrobe/distributions.js) holds 40 relative-weight tables shared by living pedestrians and infected. Their local shares and background choices differ. The 200 existing profession codes still determine pocket contents. On fresh spawns, `dutyRole` aligns public service clothing with the closest available job and prevents plain everyday visitors inheriting a responder's label. Other job groups can resolve to a visitor, so clothing alone cannot identify every drop.

[outbreak.js](../src/outbreak.js) also recognises otherwise empty military, construction, quarry and beach polygons as possible gatherings, subject to the existing clearance, safety and population limits. This allows a military area without mapped entrances to have occupants. The wardrobe does not place new buildings or create factions. Some supported contexts, including launch facilities, specialised shops and events, require supplied tags or an explicit context. The current atlas does not guarantee sites of every kind.

## Regional packs and extensions

[regions.js](../src/wardrobe/regions.js) contains British, American, European, Pacific, Nordic, tropical and desert packs. A town key selects among fictional uniform suppliers associated with its language. This is an approximation for a fictional geography. Set `region` explicitly to select a pack when the setting is known. Packs choose police headgear and colours, emergency gear, postal and workwear dyes, military field equipment and camouflage, footwear and optional ceremonial looks. Service uniforms and ceremonial venues carry most regional differences. Everyday residents draw from the shared civilian wardrobe.

To add another pack, copy a pack row, assign a unique unused code from 1 through 31, choose language keys and reference existing garment IDs and camouflage patterns. Keep old codes stable. To add an occupation mix, add an environment to `occupations`, assign relative weights by stable preset ID, set its percentage in `infectedLocal` and optionally adjust the pedestrian share in `localShare`. Map its source tags in `featureEnvironment` and set a radius in `catchment` if it attracts nearby staff. A new drop-bearing profession should also have a matching entry in `uniforms` in its original job family's order. Test both the tag and the population share over many IDs.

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

Run `node --test --test-concurrency=1 tests/district.test.mjs tests/wardrobe-population.test.mjs tests/wardrobe-closet.test.mjs tests/wardrobe-costumes.test.mjs tests/world-engine.test.mjs` from the game root with the pinned Elsewhere submodule populated. The tests exercise actual generated civic, commercial, residential and military locations, distance and population shares, save and frame continuity, the player editor and shared traffic checkpoints. The costume suite also samples a million IDs and tests a naturally selected infected through the death, search, pickup, wear, wash, save and multiplayer paths.
