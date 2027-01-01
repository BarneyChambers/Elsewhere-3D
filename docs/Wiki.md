# Elsewhere 3D

## First steps

For an offline first visit, open **Start here.html** beside **Elsewhere 3D.html**. The **Player help** group in this wiki covers launch, key changes, export, recovery and known limitations for this version. The game has the same steps under **Field guide → Start here, backups and troubleshooting**.

Use **Copy article code** to share an offline article without including a file path. Paste the whole code, such as `#action-bar`, into the other wiki’s search box and press **Enter**. On the web, **Copy link** gives you the article address.

Open an item and choose **Inspect in 3D** to turn its model under a studio light. Drag, use the arrow buttons or press the arrow keys. Use **+** and **−** to zoom or **Home** to reset the view. **Prev** and **Next** step through matching items. Choose **Read article** for the model on screen. **Escape** returns to the original page. On printable garments, compare dyes and transfers on the model and its illustration. These previews do not change your inventory.

To share a look, choose **Copy 3D code** offline or **Copy 3D link** on the web. Paste an offline code into the wiki search box and press **Enter**. Try `#item-found_chefJacket/3d/indigoDye/checkPrint` to open a chef’s jacket in blue gingham. The code saves the item, dye and transfer. Each view starts at its normal angle and scale.

For a repeatable first visit, choose **Postcards**, open **Forest watch**, select **Exploration** and choose **Start here**. You begin near deer with a camera and field glasses. Each visit has its own save.

Choose **New game** for a different starting point. **Exploration** lets you learn the streets in peace. **Survival** adds needs, infected and a radio mission. **Horde** starts a round with up to 250 infected in pursuit.

Use **W A S D** to move, the mouse or arrow keys to look and **E** to interact. Press **Esc** for the Field guide or Settings. Turn off **Capture mouse** if you prefer dragging to look.

During a local start, press **Esc** or choose **Cancel loading** to go back to the title screen. The game keeps the last confirmed save. If the map or graphics fail, choose **Try again** to reopen the same start. Mouse capture stays off the loading screen. Click the scene after arrival for mouse look if enabled.

During local travel, choose **Cancel travel** while the destination loads. If a map request fails, **Resume here** keeps the current location and **Try travel again** uses the same destination. Check the save status before leaving. If local storage is unavailable, export a backup first.

If **Could not continue** appears, saving stops for that session. Choose **Copy code** to keep a diagnostic reference without a seed, save contents or file path. Nothing is sent. Choose **Saved games** to open a confirmed local checkpoint, or return to **Multiplayer** to reconnect.

An export request cannot confirm the browser saved a file. Check Downloads before leaving. Allow downloads and retry if the file is missing. A failed export leaves your local checkpoint in place. When automatic copying is unavailable, use **Ctrl+C** or **⌘C** on the selected link. Keep guest invitations private.

If audio is unavailable, open **Settings → Sound** and choose **Retry sound**. Check **Mute** and volume before trying again. **Sound captions** can show warnings and directions while muted or without an audio device.

If a picture fails to decode, the game retries unfinished surfaces locally and can substitute simpler materials. You can keep playing. Save and reopen the same file to retry the original pictures.

Switching windows, hiding the tab or losing graphics pauses local play. When you return, choose **Resume** and press the controls again. If you are in a shared world, other players and the server can keep playing while your menu is open.

[Starting locations](../src/postcards.js) · [Modes and menus](../src/panels.js) · [Input](../src/main.js) · [Postcard tests](../tests/postcards.test.mjs)

## Keyboard controls and glossary

These articles use the default US keys. Open **Settings → Keyboard controls** in the game to choose US, UK, French AZERTY or German QWERTZ labels. Select an action to change its key or add a second one. A conflict shows where the shortcut is already used. Swap keys if offered, or choose another. Escape always cancels or goes back.

**Field guide → Actions, items, settings and game modes** searches the live glossary. **Field guide → Controls** lists your assigned keys by activity. In this wiki, filter by **Controls**, **Items**, **Settings** or **Modes**. The articles use the same catalogue as the game.

[Controls](../src/control-actions.js) · [Key assignments](../src/key-bindings.js) · [Glossary](../src/play-glossary.js) · [Checks](../tests/play-glossary.test.mjs)

## Survival settings

Open **New game → Survival → Survival settings**. **Cross country** starts with five days of household power and eight of mains water. **Open roads** keeps both on, halves hunger and thirst rates, doubles skill gains and reduces infected presence to 25%. **Last light** cuts power on day two and water on day four. **After the grid** starts without either service.

You can also adjust the two services, need rates, learning speed and infected presence separately. The presence setting controls both local encounters and reinforcements at the relay. At 0% you can finish the broadcast in peace. Each survivor keeps those choices, including on retry. Existing saves from before these settings keep their household services.

[World rules](../src/world-rules.js) · [Population](../src/horde.js) · [Checks](../tests/field-log.test.mjs)

## Living off the land

Open the atlas and press **S** or Shift-click a spot. Compare the Fieldwork figures with **L** at the same location in 3D. Nearby beds share a survey in each 128 metre square. Actual catches and harvests belong to your survivor.

Craft a vegetable plot with **B**. Place it outdoors from the backpack. To change one harvest, select another seed beside growing greens and check the sowing preview. Daylight and temperature determine whether the bed will grow potatoes, carrots, onions or tomatoes. Press **E** at the bed to use compost or draw one litre from a rain barrel within four metres. A full backpack leaves the crop on the plant.

Wild gathering sites regrow after you empty them. A fishing line uses bait and draws on the local fish supply. Check **L** before returning. A herd can benefit from a drink after feeding. Press **E** a second time with spring water, then return to that pasture during the next two days for extra produce.

[Land survey](../Elsewhere/app/field-survey.js) · [Crops and fish](../src/fieldwork.js) · [Pastures](../src/livestock.js) · [Field checks](../tests/fieldwork.test.mjs)

## Workshop lessons

Open **J → Trades** on dry, open ground. Choose clay, gravel, sand or rushes. Ten minutes of gathering uses that square for the day. Compare the next square with **L**. You can learn the five trades in any order by spending a field manual on each. Another option is to stand within four metres of a TV in the same room. The programme changes every four hours. Watching takes ten minutes and uses one battery if household power is off.

Use **B → Trades** to check ingredients and workshops. Pottery turns clay into a jar. In **J → Trades** store two measures of spring water, drink from the jar or decant into two bottles. Weave rushes into linen for mending or a satchel. Use masonry for a lined crate or barrel. Glasswork supplies bottles and replacement panes. Electrical salvage gives batteries a second production route.

Stand in front of a broken window with a pane and press **E** to fit it. Take down any boards first. With no pane in your pack, timber and door boards still work as temporary patches.

[Recipes](../src/trade-goods.js) · [Lessons](../src/trade-school.js) · [Glass](../src/window-repair.js) · [Tests](../tests/trade-school.test.mjs)

## Shelter watch

In Survival stand in a bedroom or within three metres of a bedroll outdoors. Choose **J → Shelter → Adopt shelter**. You can monitor four sites. Storm rescue starts an optional emergency immediately. Older buildings may already show weathering when you move in.

Check condition every six game hours. At 20% or below a fire starts. It can spread to bedding, damage nearby barricades and stop you resting. Smoke raises stress and drains energy. Return on foot and use a bottle of spring or untreated water in **J → Shelter**. A timber repair restores 40 percentage points and helps nearby barricades. End the watch when the shelter is above 40%.

[Shelters](../src/shelter-care.js) · [Weathering](../src/facade-age.js) · [Tests](../tests/shelter-care.test.mjs)

## Pasture families

Find two unrelated adults of the same domestic species in one pasture. Feed each with **E** and offer water to a fed animal. Stand within 18 metres of both, open **J → Herd** and spend one cloth and one twine. Expect a birth the next game day. Each pasture supports one birth per day and up to four residents.

The offspring inherits a frame size from one parent, a coat colour from the other and a family trait. Calm animals let you come closer. Early animals mature a day sooner. Feeding young accelerates growth. Use the family entry to mark the pasture. A youngster may wait for safe ground or a free wildlife slot before appearing.

[Families](../src/husbandry.js) · [Care](../src/livestock.js) · [Tests](../tests/husbandry.test.mjs)

## Clothing care

Look in **J → Condition** for the condition of coats, field jackets, scarves and boots. Dirt, wear and moisture reduce warmth or running benefits. Wash with soap and spring water, dry under cover or near a fire, and mend using twine with cloth or linen. Each type shares one condition record across all copies.

[Garments](../src/garment-care.js) · [Tests](../tests/garment-care.test.mjs)

## Trail packs

Choose **Export → Trail packs** in the atlas. Name each map centre, add up to 16 stops and download your pack before changing worlds. Open the matching seed and atlas version in 3D. In **J → Add-ons** open the JSON file or paste its contents, preview and enable it. Only one pack can be installed per survivor. Replacing it resets the previous trail progress. Export your installed copy first if you want to keep the definitions.

Choose **Map next stop**, travel there, then return to Add-ons to check in within 15 metres. Disable a pack to pause it and hide its recipes. Disable then remove it to forget the pack. Items already made stay in your inventory.

Try **Example from notes** for editable JSON made from up to 16 field notes. You can add up to 12 recipes to the recipes array. Each has a title, product, count, station and cost. Stations are hand, bench or heat. Use one to five supplies per recipe. Counts range from one to eight. The editor lists allowed item IDs. Preview again after editing. The game reads data only and runs no scripts from the pack.

[Pack library](../src/trail-library.js) · [Recipe selection](../src/items.js) · [Tests](../tests/trail-library.test.mjs)

## Two-player expeditions

Start Survival or Exploration. Open **J → Team** and share your location with a trusted friend. They can use it in New game to start nearby. Use the same seed and generator. A direct connection can disclose network addresses. Only exchange codes privately. The game needs no microphone or camera.

Choose **Create invitation** and send the code to your friend. They paste it into **Join team** and send their answer back. Paste that answer and choose **Connect**. Leave the optional STUN field blank on a local network. No relay is provided, so some networks cannot connect.

Mark your teammate or set a rally here or at your waypoint. Meet within eight metres on foot. A rally set at your position also requires the same floor. Players share positions and rally progress. Time, creatures, items, fire and other world changes stay local. Leave the team to disconnect. Saving does not store connection codes.

[Team](../src/expedition.js) · [Connection](../src/expedition-link.js) · [Tests](../tests/expedition.test.mjs)

## Keeping a household

At a refrigerator, press **E** to take food or store up to 24 kg. Power makes food age at a quarter of its usual rate. After an outage, fit a carried battery for 12 hours of cooling. Each domestic sink holds three more bottles once mains water stops. Public sources and rain barrels still work.

Press **B** and search for a product or ingredient. A batch button appears when you have room and supplies for more than one. Try oatcakes, dried orchard fruit, river flakes or relish for a long trip. Pick a recipe with the ingredients you want to use. For example, dry two pears together or mix one with an apple.

Workbenches let you make a battery, field jacket or expedition pack. Check the entrance shelves in houses for small unfinished jobs that earn practice and ease stress.

[Household services](../src/household.js) · [Crafting checks](../src/craft-plan.js) · [Household jobs](../src/unfinished.js) · [Storage tests](../tests/household.test.mjs)

## Skills and condition

Use **J → Skills** to preview an optional background and trait. Confirming one makes it permanent for that survivor. A background helps you learn two skills. Read a field manual here to choose a subject, or use it in the backpack for a surprise. Practise that skill while your focus lasts. Exercise takes 15 world minutes.

Look in **J → Condition** for stress, strain, injuries and recent meals. Hands affect crafting practice, legs affect stride and chest injuries slow stamina recovery. Use your existing care supplies on a specific injury. Eat a mix of protein, produce and starch within 12 hours for better stamina recovery.

[Personal history](../src/wellbeing.js) · [Journal](../src/wellbeing-panel.js) · [Recovery tests](../tests/wellbeing.test.mjs)

## Local radio and field notes

Carry a radio in Survival and open **J → Field**. A new programme begins every six game hours. Listen once per programme for skill practice. Check the local forecast now and three and six hours ahead. Using the radio directly still gives your relay objective.

On **M**, select a waypoint and choose **Field notes**. Give it a category and a name. With no waypoint selected you mark your current position. Edit or remove marks from the journal and choose **Map** to return to a saved location. Each survivor can keep 48 marks.

[Field journal](../src/field-log.js) · [Map](../src/map.js) · [Field journal tests](../tests/field-log.test.mjs)

## Moving through buildings

Hold **Z** to walk slowly or **Shift** to sprint. Press **C** to toggle crouching. Approach a low wall, planter or parked vehicle and face the edge. Look for the **Space** prompt before jumping. **Climb on** means you can stand on the surface.

The survivor can climb onto broad, solid props up to 1.25 metres above their feet. Look for a clear landing and enough space to stand. Trees, railings and low ceilings can block a climb. Walk off the edge to get down.

If a container is visible but missing from **Vicinity**, check which floor you are on. A door, wall or blocked approach can put it out of reach. Use **E** at the door and try again from the same floor as the container.

[Climb planning](../src/traversal.js) · [Movement](../src/game.js) · [Reach checks](../src/vicinity.js) · [Prop tests](../tests/prop-climb.test.mjs)

## Pockets and trade

Press **Tab** or **I**. **Vicinity** includes reachable supplies from unopened containers and parked vehicles, even when you face away. Click a stack to take it, Shift-click to take one or press **F** to collect what fits. If your pockets are full, try **Equip** on a nearby bag. Pocket space and carrying weight are separate limits.

For a closer look at one container, use **E** to search it. The stack count includes supplies below the visible rows. Check how many slots remain beside your carried weight. Select **Qty** for an exact amount. If one unit remains and still fits, press **Enter** again to take it.

Use **Per kg** to compare returns when weight is tight. **Value** sorts by the price of one item. A dash means there is no buyer. At a counter, check the current offer and the money left in the till.

Use **J** and open **Shops** to find a branch. Mark an entrance, then use **M** to plan the journey. A large delivery shutter may be solid even when the shop is open.

[Inventory](../src/inventory.js) · [Capacity](../src/packing.js) · [Prices](../src/appraisal.js) · [Shop directory](../src/shopbook.js) · [Trading](../src/trade.js)

## Tracing a find

For a clean uniform, search the **Outfits** group for **Chef outfit**. Follow the jacket to see where to look, how to sew it and what you could recover from a spare. In play, open **Tab → Find items** to compare fresh search chances at your current Forage level. Use **3D → Full set** to see the look on your survivor.

To find a particular pocket item, search **Items** and look for the job names. Open the related occupation to check the chance once you meet that person. A head chef can carry a menu, tarragon or spices. A working uniform is separate from this draw.

For a meal, select a recipe ingredient to check its sources. Use **Track recipe** in the game and **Plan from scratch** on the list to include items you can make yourself. In **B → Cooking** check **Use first** before you leave a pile of fresh food behind.

[Supply guide](../src/stock/guide.js) · [Outfits](../src/wardrobe/catalogue.js) · [Stock sources](../src/stock/sources.js) · [Shopping list](../src/shopping.js)

## Hands and equipment

Drag a nearby item into **Hands** to pick up one. For a carried supply, use its shortcut or choose **Take in hands**. For example, with spring water in hand, choose **Drink** or hold **left mouse** or **T** in play. Release early to cancel. Release after a serving before starting another. Food and medical supplies work the same way. Inspect warnings before using risky supplies. Press **X** to stow an item.

The top weight display includes the item in Hands. **Equipment** shows worn gear and collapsible storage. **Show all slots** reveals the unused rows, including slots provided by extra bags.

[Using a supply](../src/action-bar.js) · [Equipment](../src/inventory.js) · [Hands tests](../tests/hands.test.mjs)

## Action bar

Open **Tab**, select a usable item and press its destination key. You can also click a slot or drag an item from your pockets or **Vicinity** onto it. Assigning an item already on the bar swaps the two slots.

Right-click a slot or hold **Shift** and press its key while the inventory is open to clear it. A dimmed slot with zero remaining stays reserved until you restock or clear it. New weapon pickups fill genuinely empty slots from left to right in pickup order.

On foot the 13 slots use **1 through 0**, **minus**, **equals** and **G**. The items in each slot stay with this survivor. The physical keys stay on this device. **G** controls the hazard lights while driving. **F** still toggles the torch on foot.

[Slot rules](../src/action-bar.js) · [Inventory editor](../src/inventory.js) · [Keyboard input](../src/main.js) · [Action bar tests](../tests/action-bar.test.mjs)

## Following the signal

In **Survival**, follow the objective to collect a fuse and a battery. If you have misplaced a part, check **J** for nearby storage. When the marked supplies run out, go to the mast and press **E** to open its service panel. Its spare parts stay there.

Start the broadcast with **E** at the mast. Stay within 40 metres for a minute, then return to answer the call. If the timer stops, move closer.

More than 2 km from the current signal, open **J** to locate it. Before the broadcast starts, **Tune local relay** lets you switch to a nearer mast.

[Relay supplies](../src/relay.js) · [Mission progress](../src/game.js) · [Journal](../src/journal-panel.js) · [Relay tests](../tests/relay.test.mjs)

## Infected outfits and loot

The 200 occupations vary with nearby businesses, roads and districts. A clinic is a good place to look for medical staff. Travellers and residents mix with local workers, so you can also meet a doctor far from a hospital.

Check the occupation on fallen belongings. Each outfit has three possible pocket items, weighted 50%, 35% and 15% in catalogue order. Visible equipment can add another item. Reopening the same belongings preserves what you left behind.

An infected with a recorded outfit leaves all the recoverable pieces they wore, including the original colours and prints. A lone shoe or glove does not make a pair. Fancy dress stays together as a single collectible costume. Chest armour reduces bite damage according to its construction.

Click a recovered piece to take and wear it if its equipment slot is empty. If you already have something there, the new piece goes into your backpack. Select it and choose **Equip** to swap. **Take all** packs the clothes with your other supplies. Use **Wear set** to put on the matching layers together. To leave clothing behind choose **Take supplies**.

The eight super-rare occupations together have a one in 1,000 chance per infected. Each carries a bonus unique to that role. The **Flight doctor** carries the **Skylark medical roll**, which adds 60 slots and leaves your back free for a pack.

[Outfit catalogue](../docs/Zombie-outfits.json) · [Occupation and loot rules](../src/professions.js) · [Costumes](../src/infected-costumes.js) · [Loot tests](../tests/professions.test.mjs)

## Rest and recovery

Sleep is optional. Staying awake costs no energy. Lower your weapon and walk, stand still or take a trip to regain six energy points per game hour up to 90%. Food, sitting and sleep can raise it to 100%. Sprinting and hard pedalling still use stamina.

Sit on a chair, bench or sofa with **E** and press **Space** to rest for 30 minutes. A bed or bedroll gives up to four hours. In a pinch, stop in an upright car, wait until you are seated and press **Shift+O**. Alternatively, open the boot with **O** and choose **Sleep in car** for up to two hours.

A nearby infected or active bleeding blocks rest. In Survival, check thirst, hunger, warmth and illness before trying again. A pocket watch alarm or worsening infection can wake you early.

Sleep restores energy without using food or water. The world clock still advances, so crops grow and food can spoil. Car sleep leaves you in the same seat and uses no petrol.

[Rest rules](../src/survival.js) · [Car sleep](../src/game.js) · [Seated naps](../src/seating.js) · [Alarms](../src/finds.js) · [Sleep tests](../tests/sleep.test.mjs)

## Driving

Press **E** beside a usable car. Accelerate with **W**, steer with **A** and **D**, and hold **S** to brake and then reverse. Hold **Z** to creep. Use **Space** for the handbrake. Come to a stop before pressing **E** to get out.

In **Shift+V → Model guide**, compare **Dry road** speeds. Every car starts from rest on two kilometres of level asphalt with automatic gears and factory tyres. Its fastest speed and time to 100 km/h are recorded in the guide. Load, gradients, tyre choice and weather change what you get on a journey.

In **Exploration**, pick a body and enter a seed or paste a [Motor Pool](Motor-pool.md) build code. Press **Apply** and choose **Spawn in front of me** on open ground. Use the **Motor Pool** link on a preview to edit its proportions, paint and fittings. Save a copy with the bookmark.

Use **V** to switch between driver and chase views. Hold **C** to look back. **F** toggles headlights and **Shift+F** selects high beams. Use comma and full stop for indicators and **G** for hazards.

Press **X** to switch between automatic and manual gears. In manual mode, shift with the bracket keys or mouse wheel. If the car overturns, wait for it to settle and press **R** to right it.

[Performance tests](../src/handling-run.js) · [Motor Book](../src/motor-panel.js) · [Input](../src/main.js) · [Driving physics](../src/chassis.js) · [Gearbox](../src/gearbox.js) · [Rollover recovery](../src/rollover.js) · [Handling tests](../tests/handling.test.mjs)

## Riding bikes

Use **Shift + V → Model guide** and choose **Motorbikes** or **Bicycles**. Mark the nearest available bike in Survival. In Exploration, enter a seed or paste an **EB1** build code from Motor Pool, press **Apply** and spawn on a clear street.

Stand beside a bike and press **E**. Use **W** to pedal or accelerate and **A/D** to steer. Hold **Shift** on a bicycle to sprint. Release **W** to coast. Braking with **S** will walk the bike backwards if you keep holding it. **Space** holds it still. Stop before dismounting with **E**.

Use **Q** for the bell or horn, **F** for lights, **V** to switch cameras and **C** to look behind. Use **X** for manual gears and shift with **[ ]** or the mouse wheel. Press **Shift + P** for ride readings. In **My rides**, open **Road tests** to see your best times, braking distance and routes.

Open luggage with **O** at a stop. Luggage fittings change the weight limit. Petrol engines need fuel. Electric models recover some energy when braking and take spare batteries. Bicycles use stamina on hills and sprints. The military and touring sidecars have a second seat. Press **Shift + E** to join a co-op rider.

[Bike catalogue](../src/cycles/catalogue.js) · [Riding](../src/cycles/riding.js) · [Drive and pedal force](../src/cycles/transmission.js) · [Ride checks](../tests/riding.test.mjs)

## Cars in garages

Choose **Postcards → Mainland → On the road → The open garage**. Walk into the open bay in Wrenwall. Press **E** beside the car and hold **W** to drive out onto the apron.

About seven in ten home garages with room for a car start occupied. The address and seed determine the model and paint. The car faces out and leaves space to walk past. Open the shutter before driving through.

If you take the car away, it stays where you leave it. A save with another vehicle or a barricade in that spot keeps the space occupied.

[Garage parking](../src/garage-parking.js) · [Garage layout](../src/garage-space.js) · [Garage tests](../tests/home-garages.test.mjs)

## Fuel and roadside stops

Open the **Motor book** with **Shift+V** to compare tank capacity, rated range and UK miles per gallon. Two cars at the same fuel percentage can have different amounts left. Hard acceleration, heavy loads, rough surfaces and high speeds can reduce your range.

On **M**, select **Find fuel and repairs**. Stop between the pumps and press **T** for the workshop. With a fuel can or repair kit, press **O** in a stopped car or beside it to service the vehicle from the boot.

Look for **F+M** on the map for a petrol station with motel rooms. For an example, visit the E97 in seed **Survey-8d8afa50** at **x −11047, y −18401**. Follow the illuminated sign onto the forecourt. Both pumps draw from one reserve. Walk across the apron to either numbered room to rest in a bed.

[Fuel model](../src/petrol.js) · [Motor book](../src/motor-panel.js) · [Highway stops](../src/highway-stops.js) · [Workshop](../src/garage-panel.js) · [Fuel tests](../tests/petrol.test.mjs)

## Wildlife

On foot with field glasses, press **Shift+B** and scroll to zoom. Centre an animal and press **E** to record the sighting. Press **X** to lower the glasses. Open **J** and choose **Wildlife** to map the last sighting. The animal may have moved.

Approach a calm farm animal slowly with greens, carrots, an apple or a pear. Bring an empty bottle for milk. A fed animal remembers you for the rest of that day.

In **Postcards → Outer Isles → Rime ice → The high table**, look across the snow for a reindeer herd. A red pickup is parked on your left. Shots and vehicle impacts register on all ten species, including reindeer, moose, hares and foxes. Terrain and solid cover can interrupt a shot. A crow or bat above the roof clears the car.

Slow down when a herd approaches the road. Animals can run across your path. A slow nudge can send one fleeing. A faster impact can bring it down, slow the car and damage it. Check both ends of the car and any trailer when manoeuvring.

[Animal hit tests](../tests/fauna-hits.test.mjs) · [Field glasses](../src/optics.js) · [Habitats](../src/habitats.js) · [Farm interactions](../src/livestock.js) · [Vehicle contact](../src/wildlife-contact.js) · [Collision tests](../tests/wildlife-contact.test.mjs)

## Local maps and journeys

The minimap keeps north at the top. The gold arrow shows which way you’re looking. Cyan marks your waypoint and route. Without a waypoint, orange marks your current objective. A triangle on the edge points towards a distant goal. On a shared expedition, a mint circle marks your nearby teammate and a gold flag marks a local rally point. The map spans 128 metres on foot and 256 metres while driving. Switch it off under **Settings → Minimap**.

Press **M** to open the local map. Select a point and choose **Walk route** on foot or **Drive route** in a car. Use **Clear** to remove a destination. Press **L** during play to inspect the current location.

At a station or ferry terminal, press **E** to see departures and check the arrival time. Passenger journeys advance the clock. Your parked vehicle stays behind.

To try a short waterbus trip, open **Postcards**, choose **West Gate** in Exploration and start there. Press **E**, select **Weavers Steps** and choose **Ride W1**.

[Local map](../src/map.js) · [Departures](../src/transit.js) · [Waterbus](../src/waterbus.js) · [Passenger tests](../tests/transit.test.mjs)

## Outer Isles

Open **Postcards → Outer Isles**. Choose any of the 64 pictures and select **Start here**. In the atlas, choose **Places → Outer Isles** to see the same stops by number. Use the cross section to compare the surface with the road or walkway.

At Meridian Central, take the stairs to the gold M2 or walk to the green T3 in the boulevard. In Exploration, press **E** at a boarding sign, pick a destination and select **Ride**. C4 climbs to Beacon Hill and A5 links the airport halls. Look for F1 on High Vine.

Choose **Outer Isles → Old town → The buried crossroads** for a drive in an Acorn Mini. The tunnel takes you under Upper Avenue. The junction in the middle links to the north and south ramps. Follow S1 straight through the junction to complete a 3.56 km lap. The chequered stripe at the west portal starts the timer. You can run the loop in either direction. Open **Shift + V → My cars → Road tests** to trace a personal best.

On Windward Sound, compare the low causeway with the high crossing as the tide changes. In the mountains, try both the tunnel and the route above it. A parked car at a lay-by lets you explore the roads.

[Island geography](../docs/Geography.md) · [Island sectors](../src/isles.js) · [Transit](../src/isle-transit.js) · [Routes and doors](../tests/isles.test.mjs)

## Photography and free flight

Press **K** to frame a photograph. **Save photo** exports a full-size image. With a camera in your pack, **Keep print** adds the location and a picture to **J** under **Album**. The album holds up to twelve prints. In multiplayer those prints stay on this device for the current visit only. Use **Save photo** before leaving to keep a file.

For an overhead view, press **U** in Exploration. Use **Space** to rise, **C** to descend, the wheel to change speed and **R** to fly level. **Home** returns to takeoff. Press **U** again to land.

Press **V** in free flight to copy a view for another player. Paste it into **New game** and choose Exploration to reopen the aerial view.

If the browser cannot prepare a JPEG, choose **Retry photo** to keep the same frame. **Save previous photo** downloads the last picture that was ready before this attempt. Leaving Photo mode cancels the request. **In album** means a print was added in memory. If the local save is unconfirmed, pause and export a backup before leaving the game.

[Photo mode](../src/photo.js) · [Free flight](../src/flight.js) · [View links](../src/main.js) · [Flight view tests](../tests/flight-view.test.mjs)

## Flying a plane

Open **M** and select the plane symbol. In Exploration, choose **Travel to stand**. Approach an aircraft on the apron and press **E**. Press **T** for assisted taxi to the runway. Press it again to pause or resume.

Hold **W** on the runway. At the indicated speed, move the mouse up or hold **Space** to lift off. Move left or right to bank. Scroll to adjust power. Press **R** to centre the stick. Hold the right mouse button to look around independently.

Use **S** to slow down and **C** to descend. Level the wings and ease the nose up just before touchdown. Brake to a stop and press **E** to exit.

[Aircraft](../src/aircraft.js) · [Input](../src/main.js) · [Flight tests](../tests/aircraft.test.mjs)

## Saving a survivor

Use **Esc** and check the save status before leaving. Local saves belong to the browser and location where you played. Changing the hostname, port or local file can show a different set of saves.

Choose **Export save** in the pause menu to keep a backup. Open **Saved games → Load file** or **New game → Load file** to import it. Choose **Open as a copy** to restore your survivor when the file contains valid 3D progress. An atlas save without that progress gives you a location for a new start.

After **Save and quit** the main menu shows the settlement, mode, in-game day and time, and the local checkpoint date and time. **Saved games** also lists the full **Run** or **Copy** identifier. **Export latest save** in **New game** shows the saved world for confirmation before downloading. The JSON filename includes the UTC date and time and a short code for this survivor. A save with only one local copy is worth exporting. When a later write fails, the pause menu shows the previous confirmed time for that survivor when available.

Use **Saved games** to choose an existing survivor. Death ends the current local Survival or Horde run.

[Local saves](../src/saves.js) · [Save validation](../src/survivor-save.js) · [Run ownership](../src/run-session.js) · [Survivor tests](../tests/survivor-save.test.mjs)

# Elsewhere

## World atlas

Open **Elsewhere.html** for the standalone atlas or press **N** in Elsewhere 3D. Drag or use the arrow keys to pan. Scroll or double-click to zoom. Use **P** for Places, **L** for Layers and **Home** to return to the starting city.

In the embedded atlas, **Centre on survivor** brings the player marker back into view. Position the orange ring over your destination. **Set waypoint** keeps you where you are and marks the destination in 3D. **Travel here** moves your survivor to the selected area.

Changing the seed changes the destination action to **Play here**, which opens New game. Choose **Back** to return to your current game. In the atlas, **M** hides the controls. In 3D, **M** opens the local map.

[Atlas controls](../Elsewhere/app/viewer.js) · [Atlas interface](../Elsewhere/app/shell.html) · [Embedded controls](../src/map.js) · [View synchronisation](../src/atlas-bridge.js) · [Travel](../src/main.js)

## Seeds and coordinates

Enter **Halcyon** in the atlas seed field and press **Enter**. Within the same generator version a seed recreates the geography. Starting a new survivor with that seed can still place you on a different street.

The world seed keeps its case, accents and script. A new solo seed drops outer spaces and line breaks. It takes up to 80 UTF-16 units and leaves out a final character that would be split. Many emoji use two units. Use the same game version and copy a link to preserve the spelling.

Coordinates are metres from the starting city. Positive X points east and positive Y points south. A point at `[120, -40]` is 120 metres east and 40 metres north. Negative X points west. In a view link, `z` is map zoom, `alt` is metres above sea level and `agl` is metres above local ground. Angles are in degrees. Yaw runs clockwise from north and positive pitch looks up. The map and flight displays round for reading. Copied links keep the exact coordinates with decimal points.

The world clock uses 24-hour `HH:mm`. Day 1 begins at `00:00`. After `23:59` comes `00:00` on the next day. A view link records `clock` in simulated minutes since the start of Day 1. Local checkpoint labels use your device time in `YYYY-MM-DD HH:mm:ss local` order. Multiplayer world lists use the date and time format of your browser.

Distances use metres or kilometres. Road speed uses km/h, the helm uses knots and temperatures use °C.

To share a particular spot, copy the atlas address with its view fragment, such as `#seed=Halcyon&x=0&y=0&z=16`. Paste it into **World seed or Elsewhere link** in the game's **New game** screen. Choose **Use random start** to keep the seed and remove the pin.

[World coordinates](../Elsewhere/src/world.js) · [Atlas camera](../Elsewhere/app/viewer.js) · [3D coordinate conversion](../src/geo.js) · [Starting position](../src/spawn.js)

## Finding places

Press **P** and choose **Explore** for a tour. On Halcyon, open **Infrastructure** to compare the port and university, or **City levels** to look for a hillside house, elevated street or suspended railway.

For a nearby business, centre the map on a town and use **Nearby**. Try a café or pharmacy. Select a result to inspect its tags and location. The distance in the search results is measured in a straight line. Plan a route to see how far you would actually travel.

If the map looks crowded, open **Layers** with **L** and hide labels or greenery. Restore the layer when you need street names again.

[Places and layers](../Elsewhere/app/viewer.js) · [Nearby search](../Elsewhere/src/search.js) · [Infrastructure](../Elsewhere/app/infrastructure-panel.js) · [City levels](../Elsewhere/app/interchange-panel.js)

## Walking and driving routes

Press **D** and choose two points near streets or paths. Switch between **Drive** and **Walk** to compare distance and estimated travel time. A footpath can make the walking route shorter than the road journey.

If a route fails, zoom in and choose points closer to an accessible road or path. Try a shorter section first. A crossing on the map may be a bridge with no junction at ground level.

In the game's embedded atlas, plan a route on the current seed and select **Follow route**. Start near the survivor marker so the directions make sense when you return to 3D.

[Route controls](../Elsewhere/app/viewer.js) · [Route search](../Elsewhere/src/path.js) · [Junction levels](../Elsewhere/src/topology.js) · [3D directions](../src/navigation.js)

## Following a river

Select a river and drag the **Water level** chart to move the marker along its bends. Use the arrow keys on the chart for smaller steps. **Visit selected point** takes the map to the sample you chose.

Press **S** to survey the map centre or Shift-click a particular spot. Compare the channel, bank and hillside. The ground survey reports the elevation and cover at the selected point.

For a matched visit, choose **Places**, **Explore** and **Landforms** on Halcyon. Compare a waterfall's section with the **Waterfalls** Postcards in 3D. Press **L** by a pool in the game to inspect the drop.

[River profiles](../Elsewhere/app/river.js) · [Ground survey](../Elsewhere/app/survey.js) · [Waterfalls](../Elsewhere/app/waterfall-panel.js) · [3D inspection](../src/inspection.js)

## Slot canyons and grand river gorges

Choose **Postcards → Canyons → Inside the narrows**. Follow the sandy floor through the winding slot. The seasonal wash stays dry. Press **L** to check the bedrock, floor width and depth. Use **M** to see the trail and the rims.

Start **Above the Banyu Raya** for a view of the whole gorge. **The middle terrace** and **At the waterline** start lower down, on separate levels. The river is swimmable. There is no marked route down the cliffs.

Open **N → Places → Landforms** on Halcyon. Select the gorge and move the A–B slider to read the heights on both sides. Follow the river to switch from a cross-section of the valley to its downstream profile.

[Atlas sections](../Elsewhere/app/canyon-panel.js) · [Shared geometry](../Elsewhere/src/canyons.js) · [3D walls](../src/canyons.js) · [Walking and swimming tests](../tests/canyon-ground.test.mjs)

## Rivers and coasts

Open **Postcards → River bends** or **Sea inlets**. The same eight places appear under **Places → Landforms** in Halcyon and as walks 41–48 in the field guide.

On the Marstead, follow one of four side channels round the shingle and back to the main river. Follow the reeds around the cut-off bend to find the oxbow. The backswamp fills before the meadows during a six-day flood cycle. Use the raised levees to stay dry.

At Birchway, follow the estuary past the salt marsh and look across the sheltered lagoon. The hooked spit extends into open water. The tombolo is the separate sand neck joining the crag to shore. The tide repeats every 12 hours 24 minutes of game time. Start at **Between tides** at 12:24 and compare the same bank at 18:36.

The local ground, map and movement follow each surveyed flood threshold. In flight the same thresholds are sampled on a coarser grid. The atlas slider previews the bands independently of game time. At Kaldvik, the slider follows the fjord from mouth to head and reports depth below sea level.

[River survey](../Elsewhere/src/floodplain.js) · [Tidal shore](../Elsewhere/src/tidelands.js) · [Fjord sections](../Elsewhere/src/fjord.js) · [Atlas controls](../Elsewhere/app/waterscape-panel.js) · [Playable water levels](../src/waterscapes.js) · [Movement tests](../tests/waterscapes.test.mjs)

## Utilities Way

On Halcyon, this service road branches from Wrenington Avenue. Press **M** for the local map, **L** for the facility survey and **N** for the atlas. Choose **Places → Infrastructure** to see the plans. A coloured square locates each yard. Dashes show underground pipes and cables.

**Power & radio** follows four wind turbines, a line of lattice towers, East Switchyard and 1,280 solar modules. Finish by the three dishes and the 96 m broadcast tower at Relay Ridge.

**Service yards** starts across the road at Northbank Waterworks. Compare the covered drinking water reservoirs with the clarifiers at Reedbed. From Copperline, follow the heat main to Sunfold and walk through the glasshouses. At Materials Recovery Park the weighbridge and transfer hall are on the lorry route.

The diagrams show physical connections. Plants have no operating controls. Surface hatches mark the buried heat tunnel. The transfer hall and growing aisles are open, while enclosed plant buildings have exterior models.

[District survey](../Elsewhere/src/utilities.js) · [Interactive site plan](../Elsewhere/app/utility-panel.js) · [Power equipment](../src/power-yard.js) · [Water and glasshouses](../src/water-yard.js) · [Radio and waste](../src/service-yard.js)

## Atlas saves and exports

Press **E** and look under **World saves**. Choose **Save portable HTML** before upgrading if you want to keep this generator, seed, camera and layers together. Open the resulting file offline to return to that build.

**Save JSON** produces a smaller save for a matching build. Use **Open JSON** to restore it. If a later version rejects the generator identity, open the portable copy you kept and load the JSON there.

To export a district, centre the map, select a format and choose an area. **Game features** includes local geometry and tags. **Driving graph** exports road connections. If the viewport is too wide, choose a fixed area. The geography is fictional. Keep exported OSM data separate from OpenStreetMap.

[Export controls](../Elsewhere/app/shell.html) · [World saves](../Elsewhere/src/saves.js) · [Feature exports](../Elsewhere/src/export.js) · [Save tests](../Elsewhere/tests/saves.test.js)

# Development

## Contributing

Start with the two code maps. Pick a change route and read the linked tests. For a reproducible report, record the seed, coordinates, mode, generator revision and the shortest sequence of actions that shows the issue.

Use a recursive 3D checkout with Node.js 22 or later and pnpm. Run `pnpm install --frozen-lockfile`, then `pnpm atlas:check`. Run `pnpm build`, `pnpm lint` and `pnpm test` for the game. Use the simulated pointer tests for input checks.

Make shared geography and routing changes in the Elsewhere source repository. Test both applications at the same coordinates and pair the game with the exact generator commit. Add each new file to its code map, stage the intended paths and run `pnpm codemap:check`.

Edit `docs/Wiki.md` for these articles. For a car, item or outfit correction, change the corresponding source record. Run `node tools/wiki.mjs` to rebuild `dist/Elsewhere Wiki.html`.

[Paired workflow](../AGENTS.md) · [3D code map](../CODEMAP.md) · [Atlas code map](../Elsewhere/CODEMAP.md) · [Wiki builder](../tools/wiki.mjs) · [Pointer tests](../tests/game-pointer.test.mjs)

## Querying the atlas

Import `createWorld` and `route` from the atlas entry point. Begin with `const world = createWorld('Halcyon')`. A call to `world.nearby([0, 0], 'cafe')` returns matching records. Check that a result exists before reading its position, name and feature tags.

For a result called `cafe`, use `route(world, [0, 0], cafe.p)` to request a driving route. Handle `null` when the search cannot connect the endpoints. A successful route exposes its distance in `metres` and estimated time in `seconds`.

For a small map sample, inspect `world.chunk(0, 0, 16).features`. Adjacent chunks can include the same long road. Deduplicate by feature ID when combining results.

[Atlas API](../Elsewhere/src/index.js) · [World queries](../Elsewhere/src/world.js) · [Search](../Elsewhere/src/search.js) · [Paths](../Elsewhere/src/path.js) · [World tests](../Elsewhere/tests/world.test.js)

## Streaming sectors into 3D

The game uses 128 metre sectors centred on multiples of 128. Use `tile` and `tileAt` for ownership, including negative coordinates. The atlas has its own zoom-dependent chunk bounds. Convert through ground coordinates when comparing the two.

`Land.generate` shares a zoom 19 query across a three by three group of sectors. `streetFeatures` applies the road surfaces and highway sites. Follow the resulting geometry through the worker packet into the renderer and the collision index.

For a seam bug, approach the same feature from both directions, unload its sector and return. Check for duplicate IDs, blocked approaches and differences between the visible surface and the height supporting the player.

[Sector coordinates](../src/geo.js) · [Road and site placement](../src/street-lots.js) · [Sector generation](../src/tiles.js) · [Worker packet](../src/sector-packet.js) · [Sector tests](../tests/sector-packet.test.mjs)

## Save compatibility

The atlas save identifies the generator and validates the checksum. The game owns the meaning of the `progress` record. Keep it to JSON values with finite numbers. The 8 MiB limit applies to the complete encoded save.

When adding a survivor field, check `Game.snapshot`, restoration and the survivor validator together. Decide what an older save without the field should do. Keep temporary physics buffers, rendering objects and functions out of the saved state.

Test a complete save and reload with `saveWorld` and `readWorldSave`. For persistent loot, take part of a stack, leave the area and return before saving. Confirm that only the remainder is available after loading.

[World format](../Elsewhere/src/saves.js) · [Snapshot and restore](../src/game.js) · [Survivor validation](../src/survivor-save.js) · [Save tests](../tests/survivor-save.test.mjs) · [Wildlife persistence](../tests/wildlife-contact.test.mjs)

## Measuring performance

Press **P** during 3D play and repeat the same route at the same window size and graphics settings. **P95** is a frame time in milliseconds. **1% low** converts the mean duration of the slowest one percent of recent frames to frames per second.

Move the mouse to collect **Input → draw** samples. These measure the delay from the input timestamp until the game submits drawing work. The compositor and monitor add further delay.

To capture a hitch, turn on **P**, repeat the movement, then press **Esc** and choose **Export timings**. The file includes up to 300 recent frames and lists the ten longest first under `slowest`. It separates simulation, draw submission, HUD and streaming work. Turning the display off or resuming starts a fresh window.

For a repeatable full run choose **Settings → Horde test** from the main menu. Leave the camera alone for 20 seconds after warmup. **Unattended** means all 250 infected pursued you throughout the sample. **Reduced load**, **Interactive** and **Interrupted** flag different conditions. Export the full timings from the results screen.

For a repeatable simulation check, run `node tools/update-timings.mjs` from the game checkout. It measures driving, flight and horde updates on preloaded terrain. Use the in-game display to investigate rendering or streaming stalls that this CPU test leaves out.

[Timing calculations](../src/frame-times.js) · [Timing export](../src/performance-trace.js) · [Export tests](../tests/performance-trace.test.mjs) · [Performance display](../src/hud.js) · [Simulation timings](../tools/update-timings.mjs) · [Timing tests](../tests/frame-times.test.mjs) · [Performance notes](../docs/Performance.md)
