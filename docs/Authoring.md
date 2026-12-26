# Gameplay catalogue

Use the tables below when changing the bundled game. Run these commands from a [prepared checkout](Tools.md).

1. Run `pnpm content`. Open **dist/Content catalogue.json** and search for the ID. The file contains the tables assembled by the game, including the final costs and station requirements for every recipe.
2. Edit the owning source. Keep the ID stable if an existing character, replay or network command could refer to it.
3. Run `pnpm content:check`. The first error gives the field path and reason. The normal build calls the same validator before packing the game.
4. Run `pnpm test tests/content-catalogue.test.mjs` and the relevant gameplay tests, then `pnpm build`. Review changed player text with [the language tools](Language.md).

To review a proposed table before changing code, copy the exported JSON to another file and run `pnpm content:check "path/to/draft.json"`. Checking reads the draft only. The game always reads the source tables. An exported catalogue can be discarded or regenerated. For a player creating an optional local recipe, use the [trail library](../src/trail-library.js) and its separate import rules.

## Compare loot in a browser

Run `pnpm stock:studio` and open **dist/Loot tables.html**. It runs offline. Pick a source to see all its goods, or switch to **Items** and look up an item by name or ID. Select a row to compare other sources. Set the Forage level, number of fresh searches and minimum quantity. The distribution shows the entire haul for the selected item, including bundles. The **6+** bar combines the upper tail. Source notes cover items with other rules, such as expedition rewards.

1. Select **Editable weights**. In a specialist, vehicle or harvest table, use **Edit weights** to try an existing item's relative weight, the chance of a bundle or the weight of a complete bundle. This keeps eligibility and quantities intact.
2. Review **Changes**. Each difference is relative to the original catalogue. Selecting a changed table returns to its controls.
3. Use **Export draft** to validate and download a complete JSON catalogue. Keep the draft before closing the tab. **Open draft** accepts a matching export with only the supported weights and rates changed.
4. Run `pnpm content:check "path/to/Loot draft.json"`, apply reviewed changes in the relevant source table, rebuild and check the updated odds. The game never loads an experimental draft.

## Illustrate an item

Give every inventory ID its own legible silhouette, marking or finish in [the pack](../src/inventory-art.js). A higher selling price alone should never be the only way to distinguish a rare find from ordinary stock.

1. Choose [provisions](../src/item-art/provisions.js), [essentials](../src/item-art/essentials.js) or [personal effects](../src/item-art/finds.js). Draw in a 64 unit square with ink at the edge and highlights on the top left. Keep the lower right clear of essential details so quantities stay legible. Use named colours from [the shared palette](../src/item-art/ink.js).
2. Draw the outer contour, seams and highlights. Add smaller coloured fields in paint order. Wearable cuts use the survivor's fabric. A special bag can sew a small badge on that fabric. Keep permanent IDs separate from display names and translated text.
3. Run `pnpm test tests/item-art.test.mjs tests/inventory.test.mjs` and `pnpm item:check --gallery`. The second command rasterises every item, checks occupied pixels and duplicate drawings, and writes **dist/Item art.html**. Filter by ID and inspect the real belt and pocket sizes on both backgrounds. `pnpm item:check --json` also lists any drawings that touch a cell edge.
4. For a field kit item, draw its silhouette in [the matching family](Art.md#field-kit) using its permanent save number and [the shared illustration helper](../tools/armory/plate.mjs). Compare the outline and finish with the world model. Keep distinguishing features visible at 32 px. Rebuild [the inventory sheet](../tools/armory-art.mjs) with `node tools/armory-art.mjs` and inspect the same gallery before updating its digest in `tools/runtime-assets.json`. Run `node tools/armory-art.mjs --check` to confirm a local rebuild produces identical bytes.

### Check that a cut survives recolouring

A colour change can make two items look identical. Use a different outline first. Add [fasteners and trim](../src/wardrobe/trim-art.js) when fabric and stitching alone leave little to tell two cuts apart. The coloured cloth still follows the actual copy on the ground, in the pack or on the belt.

In **Item art.html**, use **All cuts · Lamp black** and **All cuts · Cream** to view the wardrobe in one colour. Open **Compare the eight closest pairs at 32 px**. The [comparison](../tools/item-pairs.mjs) composites each drawing on the pack background, adds the absolute RGB channel differences and divides by three times the average painted area. A score of zero means the small versions look identical on that background. Use the pairs to check visually for details lost at small sizes.

Run `pnpm item:check --fabrics --json` for the full set of plain dyes and dye and print combinations. The audit applies them to every cut to stress the illustration, even when gameplay restricts printing on that material. It leaves saves, fabric eligibility and recipes unchanged.

## Stock a location

Use the fixture's stable ID, purpose and fittings. Display names and address strings can change with the language. They never select a loot table.

1. Give the surface a physical use in [the floor plan](../src/interior.js). A fridge uses the chilled line for that business. Mailboxes, tills, washstands, filing cabinets and wardrobes override the broad shop type. The primary shelf and delivery bay can carry complementary company lines.
2. Put ordinary goods in [the relevant pool](../src/stock/fixtures.js). Repeat IDs for weight. Each fixture gets one basic source. A better forage roll adds a draw from that source. It cannot unlock new categories.
3. Route a working implement through its trade and fitting in [equipment](../src/stock/equipment.js). Mark a special issue point at generation time. The ground-floor police locker, sporting arms rack and fire rescue kit each have a distinct purpose. A [household gun safe](../src/stock/home-safe.js) has one placement roll per eligible address. The solver fits it after the existing furniture and verifies a walkable approach. Only this separate fitting can draw its single sidearm and ammunition. Keep private locations out of public map suggestions. Station luggage, guarded response cases and deep reserves have separate rules.
4. Use the named armoury manifest for heavy weapons. Underground launchers require a sealed reserve at 32 m or deeper. The two bottom-tier items require 40 m underground. On the surface, the single command case per military area draws one weapon from the deep or bottom lists. Ordinary military armouries issue a service gun, a precision gun and a support gun. See [military stock](../src/stock/military.js) and [the physical source checks](../tests/military-stock.test.mjs). New weapons need an explicit source and a reachability test. Content drafts can reweight an approved pool. Moving a weapon across this boundary requires a change to the policy and its tests.
5. For a work uniform, reuse a preset and its eligible physical layers in [workwear](../src/stock/workwear.js). A venue can specialise its business. Select one actual storage fitting on the ground floor. The department chance applies once to that workplace. Keep shoes on shoe displays and intimate or stage pieces out of civilian stock. Preview dyes come from the same seed as the first search. Keep the shared checkpoint tests when changing this path.
6. Keep the original seed and ID for every existing source. Use a separate hash suffix for an independent draw. Preserve cached, emptied and player-deposited items. Fixed pickups, stall manifests, infected pockets, quest supplies, player storage and deep reserves each have their own path.

Run `pnpm test tests/stock-sources.test.mjs tests/workwear.test.mjs tests/content-catalogue.test.mjs` and `pnpm stock:check`. The latter generates actual world sectors for the building visits and checks each finished bag. For a release, `pnpm stock:check --districts` includes a ring of neighbouring sectors and checks all visits. Add `--json` for unit counts by item, totals by source and the identities of cases carrying launchers. The survey covers surface rooms, their first upper floor, street fixtures and underground containers. It excludes scripted missions, corpses and previously searched containers.

### Trace a route to every item

Run `pnpm stock:paths` before release. [The acquisition check](../tools/stock-paths.mjs) regenerates the visit districts and extra equipment counters, underground cases and a weather station from the pinned atlas. It runs the same restrictions on every result. These extra sites deliberately sample the rarest stock. Use the ordinary district report for comparisons between builds.

Run `pnpm stock:paths --studio` to open the same evidence alongside the drop tables in **dist/Stock review.html**. Choose **Paths** and search by item, ID, job or seed. Open any ingredient to trace it back another step. Use Back to return to the previous item. **View item and odds** opens a repeatable supply table when there is one. Examples always show the starting game data, even with a balance draft open. The smaller `pnpm stock:studio` tool omits the sampled locations.

Use `pnpm stock:paths --json` to see the first route and alternatives per item. A search records the seed, generating sector, position, fixture ID, units and any reserve depth. A sale needs a real offer, a successful price and pack check, and a reachable source of coins. The [controlled simulations](../tools/stock-actions.mjs) cover day one infected pockets, worn pieces, costumes, open-ground materials and all recipe keys. The check also attempts to take each item with an empty starting pack and equip each slotted piece directly. For example, put the bomb disposal suit on straight from its source to use the extra capacity it grants.

A recipe can introduce its result only after every input has a route. The first lesson requires a field manual. A cycle with no starting supply fails. When a new item is missing, fix the gameplay source or demonstrate an actual roll by extending the survey. Keep positions in developer tools only. Reachability here spans seeds and independent runs. It does not measure the odds of a whole list on one trip, validate the walk to every door or guarantee a given job at a particular address.

Run [the wardrobe coverage test](../tests/worn-layers.test.mjs) when adding garments. It visits seeded encounters in different climates, checks physical stores, fits every new specialist item, and exercises full crew equipment through saving and shared games. Add a spare to an appropriate department for a cut without a source. Spares have a 32% chance per eligible drawer and never displace required uniform pieces.

### Preserve a harvest

The [preserving list](../src/food/preserves.js) supplies cooking costs, weights, returnable stoneware and placement. Each row uses two portions of its main ingredient. Pickles and relishes use one measure of vinegar, even when the flavouring column already calls for vinegar. Drying saves weight and costs thirst. Eating one jarred portion returns exactly one crock. The price of a jarred serving includes the empty crock. None of these preparations expires.

Choose one producer for each new recipe. Orchard presses, apiaries, canneries, delis and farm stores supply both shelf searches and daily offers. Home bottling shelves are a separate source without a shop. Match the [label](../src/food/preserve-labels.js) to both the pack drawing and the model. In Cooking, **Preserve** includes earlier jams, pickles and dried foods. A recipe the player can make now wins, then the earliest expiry of anything it uses. Run [the harvest tests](../tests/preserves.test.mjs) to check availability, saved servings and empty crocks.

### Track perishable portions

The pack and each storage location keep one expiry minute for an ordinary stack. If fresh and older portions meet, [freshness](../src/food/freshness.js) stores increasing pairs of expiry minute and quantity. Use `firstExpiry` for warnings. Consume, sell or transfer the oldest portions first. A powered refrigerator moves each date by the cooling time earned. When the stack has one date again it returns to its original numeric form.

Check the pack, a cold drawer, a ground pile and a save with `pnpm test tests/freshness.test.mjs tests/coop-world.test.mjs`. Keep a pending co-op reservation separate until its receipt is sent.

### Weight a specialist shelf

An optician and a dispensary may share a medical floor plan. Their working stock comes from [separate assortments](../src/stock/specialties.js). The shelves, sales cases, workbenches and delivery bays use the installed venue first and then the business. A finer assignment can give the stable bench veterinary supplies or a gelato display wrapped sweets. A named company still owns its front and freight stock. A wardrobe, washstand, postbox, fridge or till keeps its own physical purpose. A separate issue point or signed uniform retains its label.

Use the shelf's stable ID and the world seed. A primary draw picks a single unit in proportion to its weight. The number of draws has an inclusive uniform range. A skilled survivor can make one extra primary draw. A second stream can add **one entire bundle**, selected by its own weights. The quantity in a bundle is the amount issued. For example, a cycle tool roll can be packed with a bell. The delivery roll cannot change the first draw.

The supply guide's **Search chances** compares one eligible search with three independent searches of the same kind. The [quantity calculations](../src/stock/search-chances.js) use the live tables and the player's Forage level. Count a packed bundle as one event with its full yield. For clothing, include repeated presets, limits, the separate spare roll and the chance of finding that uniform at a suitable workplace. These odds describe fresh specialist stock, clean clothing, vehicle assortments, first harvests and everyday fittings. For an ordinary shop, company, home or kitchen, register the actual place and fitting in the [shelf list](../src/stock/shelf-profiles.js). Keep repeated IDs. Counts use the initial handful plus the fitting's extra draw, including coin stacks. Treat a sales counter with till rolls and a dedicated till as different fittings. Other stock may add more, including deliveries, company products and personal effects. Test every entry with `pnpm test tests/search-chances.test.mjs`.

The [shopping route](../src/stock/errands.js) estimates progress for each missing quantity at each door. Its [public estimates](../src/stock/stop-odds.js) can use the fitting type, occupation already assigned to a workplace, local menu, visible pickups, vehicle body and regrowth. The route cannot inspect a stock roll, seed or saved bag. Nearby fittings, especially paired company products, can share an assortment. Use the combined estimate for ranking only. Keep new extra rolls and their probabilities in the stock rules and test the projected lead in `pnpm test tests/errands.test.mjs`.

- Run `pnpm stock:rates --line bicycle` to compare one draw with the chance of finding at least one and the mean number of units per stocked fitting.
- Run `pnpm stock:rates --item cloth --skill 10 --json` for a machine-readable list of assignments, overrides, bundles and exact rates. These figures cover working stock only. Uniforms, tools and signed issue points have separate rolls. They do not give the odds of a whole building containing an item.
- Check [the exact probability calculation](../src/stock/drop-table.js) with `pnpm test tests/drop-tables.test.mjs`. Run `pnpm stock:check --districts --json` to count actual locations and check every delivered item against its source, including specialist cases.

## Add a grocery or a meal

1. Enter a grocery or dish in [the pantry](../src/food/pantry.js). All nutrition values are per serving. Enter a negative hydration value for a drying ration. Shelf life uses world minutes. Flag preparation-only ingredients with `ingredient: true` and give them zero effects. A dish needs a cost, a yield and a heat requirement. Cold preparations set the last field to `false`.
2. Place a grocery in a [physical fixture](../src/stock/fixtures.js) or [specific trade](../src/stock/specialties.js) and choose which [exchange](../src/trade.js) can sell it. Leave cooked outputs out of raw ingredient pools. Assign the [nutrition group](../src/food/nutrition.js) to the ingredient. The dish inherits the groups of its base recipe, including intermediate steps such as milling and baking. All variants share one stack. Keep the groups the same for any substitutions and check `pnpm test tests/nutrition.test.mjs`.
3. Draw a [pantry tile](../src/item-art/pantry.js) and a [held portion](../src/food/serving.js). For a drink, put the glaze and liquid colours in `cups` so the player takes a sip. Test the resulting dish with `pnpm test tests/pantry.test.mjs tests/craft-plan.test.mjs`. The pantry tests check serving geometry, stock, heating, expiry, saving and nutrition.

## Follow the field to the pantry

[Gathering profiles](../src/stock/gathering.js) distinguish the crop planted in a location from the amount a search yields. An agricultural parcel keeps its crop through streaming. Lowland fields respect the atlas crop. The direction code used by the visible plants also distinguishes the ordinary grain fields from the leafy rows. Orchards use the distance from the equator. An allotment can have a different crop in each bed.

1. Assign a profile at generation time using a stable ID. Keep the source ID unchanged to retain saved contents. The same profiles supply the names on the HUD, the inventory preview, and Find items.
2. Run `pnpm stock:rates --harvest --line wheat` to see chances and the amount a completely harvested patch regrows. `--item grapes --json` filters by item and prints the recipe-independent unit rates. A partial harvest keeps its saved remainder. Regrowth restores the crop without repeating bonus bundles.
3. Check both actions with `pnpm test tests/field-stock.test.mjs tests/fieldwork.test.mjs tests/harvest.test.mjs`. The [district survey](../tools/stock-audit.mjs) groups observed harvests by profile.

## Match a wild harvest or freight load to what you see

- Pick the species once when creating the plant. [Berries](../src/food/wild.js) use local cover, temperature and moisture. [Trees](../src/flora.js) use the species selected for the model. The [visible clusters](../src/food/picking.js) disappear when all the fruit is taken and return after the empty site recovers.
- A woodland search always gives wood and gets no Forage skill bonus. A fruiting tree can also yield its own nuts or fruit. Once fully harvested and renewed it gives a fallen branch and one unit of that crop. A fallen log regrows only wood. Run `pnpm stock:rates --harvest --line pine --skill 10` to compare the initial roll with regrowth.
- [Freight markings](../src/stock/specialties.js) apply only to pallets. Set the stock key at the physical source, check its assignment in `freightLines`, then run `pnpm stock:rates --line reels`. An abandoned pallet is salvage and stays empty once stripped.

## Pair crops with their packets

A named seed packet belongs to one crop. [The garden catalogue](../src/food/garden.js) derives its ID and the two-way link from the vegetable. Each packet gets a sowing temperature range. Extra hours modify the plot's local survey, so check both extremes of the 14 to 22 hour base. A ripe plant returns one packet alongside its produce in a single inventory change. Mixed seeds retain their seasonal selection and seed return.

The [nursery and greengrocer](../src/stock/specialties.js) pick up the two sides of each pair separately. Place other sources deliberately. Add the edible mesh to [crop props](../src/food/crop-props.js) and its [illustration](../src/item-art/garden.js). Verify the model bounds, shelf, planting and saving paths with `pnpm test tests/garden-harvest.test.mjs tests/fieldwork.test.mjs`.

## One recipe variation

Try making oatcakes with jam and cereal. The normal version spends berries and cereal. In [recipe-variants.js](../src/recipe-variants.js) extend the existing `trailcakes` row.

```js
trailcakes:{
  apple:{apple:1,cereal:1},
  pear:{pear:1,cereal:1},
  jam:{jam:1,cereal:1}
},
```

The first key names an existing product. Each nested key names one ingredient in its own cost. The picker derives the name and the command `trailcakes-jam`. Cooking needs heat and makes two `trailcakes` because both come from the base recipe. Old saves, food counters, spoilage rules and loot keep using the original item ID. No change to the workbench, network or save code is needed.

The [example test](../tests/content-catalogue.test.mjs) adds the row only in its own process, cooks a batch, compares the remaining recipes and seeded loot, then restores the original list. It leaves the shipped choices intact. If you ship the variant, run the [crafting tests](../tests/craft-plan.test.mjs) and test both an older save and a fresh run.

## Table ownership

| Subject | Edit | Keep in step |
| --- | --- | --- |
| Items and recipes | [Items](../src/items.js), [provisions](../src/provisions.js), [trade goods](../src/trade-goods.js), [variants](../src/recipe-variants.js) | Use a unique item ID, existing icon, positive mass and registered return item. Costs and yields count whole items. Choose hand, heat or workbench. A lesson belongs to the named trade. |
| Loot | [Base pools](../src/stock/supplies.js), [fixtures](../src/stock/fixtures.js), [issued equipment](../src/stock/equipment.js), [local stock](../src/local-stock.js), [places](../src/places.js), [household stalls](../src/yard-stock.js), [companies](../src/companies.js) | Preserve list order and repeated IDs. Each repeated entry adds a chance in a seeded draw. Keep one stall per household story, two products per company and a kit for each service branch. |
| Weighted shelves | [Specialties](../src/stock/specialties.js), [draws and bundles](../src/stock/drop-table.js), [odds](../tools/drop-tables.mjs) | Review assignments, verify quantities and check the physical locations in a fresh district survey. |
| Occupations | [Outfits](Zombie-outfits.json), [businesses and rewards](../src/professions.js) | Keep the three-letter group and two-digit identity. The three pocket entries follow the percentage weights in order. Match the workplace, limit a carried object to 1 kg and check that the set differs from every other job. Gear comes from the visible outfit. Weapons, named keepsakes, camp structures and exclusive prizes stay in their own tables. An exclusive reward needs a rare occupation and a registered item. |
| Dialogue | [Profiles](../src/company.js), [lines and replies](../src/mission-rules.js), [conversation](../src/contact.js) | Write plain speech. Keep `{home}`, `{weight}`, `{capacity}` and `{item}` in the lines that use them. Preserve reply IDs. The panel and the transaction read the same costs. |
| Missions | [Rules](../src/mission-rules.js), [relay](../src/relay.js), [companion](../src/company.js) | Keep the saved relay phases 0 through 4, part IDs and reply commands. Each reward references registered items. Check that the starting contents fit and the unlock points to a prior stage. |
| Encounters | [Wave data](../src/mission-rules.js), [journeys](../src/world-rules.js), [station pressure and stock](../src/underworld-encounters.js) | Wave times are seconds remaining. Radius is in metres. Each station history has a positive pressure multiplier. Cases use an existing base pool and shop or household. |

## The last round

[Round stories](../src/round-stories.js) contains three voices and two independent notes for each type of stop. Keep the fields for home, town and place. Write each note so it makes sense when found first. The contents of a survivor’s journal come from these rows and the place names recorded when the route was chosen. The [runtime](../src/last-round.js) records two distinct stops, their discovery order, a paused call or a single ending. Older companions can start after recovering their pack.

| Moment | Trail guide | Harbour hand | Mechanic |
| --- | --- | --- | --- |
| First meeting and escort | Trail book | Landing tally | Tool roll |
| Wait or help | Watch point and leg injury | Shared lookout and knot | Depot stop and injured foot |
| Return after aid or travel | Back of the line and walk book | Wet net and night clock | Dressing and bus timetable |
| Settlement | Missing guides | Late crates | Driver off the clock |
| Call or handover | Roll call or dressings | Radio signal or tin | Familiar engine or lunchbox |

A rescue and a journey each give the next conversation a personal response. The journal retains the rescue count, most recent town and final response. Another bandage, a new discovery or recovering the pack advances the dialogue without deleting that history. Booking a daily supply saves the claim and the contents of the pack together.

Run `pnpm test tests/last-round.test.mjs` for the three voices and both outcomes. Run `node tools/last-round-play.mjs` to walk the generated routes with parked vehicles and stationary traffic. The relief rehearsal supplies any missing water and beans before handover.

The content checks reject unknown stops and incomplete dialogue, expired references, mismatched offers, invalid timing and changes to the promised delivery cost. Check dialogue in the contact panel and journal. All supply choices draw from the same daily allowance.

### First light

Either shelter outcome opens [First light](../src/first-light-story.js). Keep the three carts in delivery order. The game uses their positions in the list to identify the current driver in a save. Give each driver a lamp report, a radio report and a reply. Each profession needs a waiting line with `{driver}`, a radio line with `{driver}` and `{bearing}`, two lines connecting the deliveries and a response to each of the three endings.

Use `pnpm test tests/first-light.test.mjs tests/first-light-routes.test.mjs tests/content-catalogue.test.mjs` to check the offers, saved progress and complete journeys. The route tests walk from a new Survival game through all three outcomes using the starting supplies and ordinary pickups.

## Compatibility

`elsewhere3d.content/17` includes the [First light chapter](../src/first-light-story.js) in the published tables. A different or missing version fails validation. Change the format and its tests together if a field changes meaning. Adding an entry that follows the current contract can keep the same version.

To add a wearable recipe, use the cut's existing name in the [pattern book](../src/wardrobe/pattern-book.js). Use `hand` for small projects and knits. The `machine` list works at a home sewing machine, a tailor's table or a workbench, even after taking the displayed supplies. Keep finished weight within the weight of the input materials. Add [sewing supplies](../src/wardrobe/notions.js) to related shops, pack art and physical models together. Hard fittings such as buckles still require an ordinary workbench. Run `pnpm test tests/sewing.test.mjs tests/notions.test.mjs`.

Give each textile cut one [offcut entry](../src/wardrobe/offcuts.js) describing a usable piece of cloth or fitting. Its combined mass cannot exceed the garment's. Keep the best possible order value below the price of buying or making the garment. A player can preview a spare's exact fabric and recover the listed supplies in a single exchange. Worn, borrowed and reserved equipment stays out of that selection. The item guide links materials and clothing in both directions. Check `pnpm test tests/unpick.test.mjs`.

The `supply.fabrics` table records [textiles](../src/wardrobe/textiles.js), [dyes and transfers](../src/wardrobe/dyestuff.js), recovered materials, the display lines that act as sewing tables and a sewing index by recipe key. Each entry gives the section and whether a sewing table can replace a workbench. Dye uses heat and a transfer uses a sewing table or a workbench. Each batch gives two portions. Keep the supply, its pack art and its counter model together. Changing a finish affects one garment, never the whole stack. A new transfer needs a print supported by the avatar, the pack illustration and the dropped garment. Check `pnpm test tests/printing.test.mjs tests/dyestuff.test.mjs tests/textiles.test.mjs`.

For [salvage](../src/salvage.js), give the object a use in its original workplace or household. Add the ID to a specific stock line and draw it [intact](../src/item-art/salvage.js). Each `items[id].salvage` map lists all the materials recovered from one object. Keep returns within the original weight and use only ordinary materials. The item guide and pack read this map directly. The game checks the entire exchange before dismantling anything.

`supply.paperStories` holds the journal entries for each [paper, diary and set of slides](../src/papers.js). A record contains a unique title, the note itself and two different civilian item IDs. [Parcel addresses](../src/stock/parcels.js) favour a regular supplier of both items, then a match for the main item, then a match for the second. Postal desks and residences can accept a delivery when there is no matching supplier. Keep a note personal when there is no suitable ground-floor shelf within 182 m. Both parcel contents and quantities must match the original journal entry. Reading from the journal never rolls a new parcel. For a new printed item add a matching 64-unit [illustration](../src/item-art/papers.js), supply it in a specific trade or fitting and exercise its pickup in `tests/papers.test.mjs`. The item guide uses those same stock tables.

`supply.transport` maps the 100 vehicle bodies, 90 cycle types and eight companies to their [luggage tables](../src/stock/transport.js). A company delivery replaces the driver's usual assortment. It also carries its own order. A matching classic can add one owner's item. A recording rolls separately. Use `pnpm stock:rates --vehicle --line ambulance` to inspect just the loose supplies and the optional kit. The content check adds up the heaviest possible skilled draw, full bundle and supplements against the smallest applicable luggage space. Keep the original basket or boot ID to preserve a searched vehicle.

Each [venue keepsake](../src/souvenirs.js) has a permanent item ID, an inventory illustration and an `items[id].souvenir` field pointing to exactly one building style. Only the original ground floor shelf or a bunker expedition case stocks it. Keep this fixed addition separate from weighted assortments and occupational rewards. A new style needs a matching [visit](../src/venues/visits.js). Run `pnpm stock:check --districts` to verify all origins in generated buildings.

`supply.merchants` publishes the [wares and orders](../src/stock/merchants.js) for each type of counter. Each business and venue with a specialist sales line needs an assortment of its own. Keep at least six different products and three separate requests. A bicycle shop, for example, sells a bell and may pay extra for a broken wheel hub. A company product or regional grocery takes one of the six offers. Customers can trade other spare items at their ordinary resale value. Searchable shelves still use the department’s own draw. Opening a shelf does not restock a trader.

Set a [price](../src/stock/prices.js) for every tradable item. The exported counter data includes the retail price of a single unit, the extra bid for an order and the opening till range. Assign basic materials and groceries a price band. A named find can supply its own value. Prepared food scales with the benefit of one serving. Ordinary cuts use dry, undamaged garment ratings, so dyeing a shirt never increases its value. A new item with no applicable rule fails validation. Prices are in whole coins and the tills of branded suppliers can cover a rare costume at opening.

`supply.markets` holds two [pantry staples](../src/food/seasonings.js) per language code. The two English naming styles share one code. A building inherits its founding town’s assignment. At street level, a restaurant with a specific cuisine tag uses that kitchen’s ingredients and menu. Local restaurants and the flats upstairs still follow the town. Give each staple one primary region and at least one recipe. Only shelf-stable food goes in the dry delivery. The [supplier rule](../src/stock/regional-food.js) gives each eligible grocery shelf one additional region for imports. The supply guide can reveal these two ranges without looking at the actual rolls.

[Café menus](../src/food/tearoom.js) pair a drink with a small plate for each region. Local restaurants add two main courses. Each eligible counter offers a local serving in one of its six slots. A separate `tableChance` draw can put one of those dishes on a suitable surface, where it can be picked up like any other item. A [named restaurant](../src/stock/kitchens.js) always chooses its own [menu](../src/food/kitchens.js) for table service. Stock the chilled case, kitchen cupboard and prep counter separately. Give its seller every plate plus provisions for takeaway. Leave the two regional groceries to the delivery rule so they cannot roll twice. Check the seller’s requests against both the plates and the provisions.

Keep cup rims at the same height relative to the hand. Check the mug gesture, the pocket illustration and both levels of counter detail.

`supply.departments.displays` lists small loose items by department. Give each item its own model in [display-models.js](../src/display-models.js). Add the ID to its matching [table assortment](../src/stock/displays.js). Specialist displays must draw from that department’s primary stock. Each item in the list has an equal chance. Keep the existing `/display` key so a collected item stays gone after an update.

The catalogue covers the listed gameplay data. Procedural placement, rendering, physics and quest logic run in their owning modules. Changes to the world generator, save format or multiplayer protocol require their own compatibility review. Reordering seeded draws can change future finds even when a save still loads. A valid catalogue does not establish balance, translation quality or accessibility.
