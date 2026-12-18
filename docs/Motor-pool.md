# Motor Pool

Build a car, motorbike or bicycle from a seed. Open **Motor Pool.html** beside **Elsewhere 3D.html**. Both run offline in a browser with WebGL 2. In a checkout with dependencies installed, run `pnpm build` for both pages or `pnpm motors` for the studio alone. With `pnpm start`, visit [the studio](http://127.0.0.1:4173/motors) or [the game](http://127.0.0.1:4173/).

![Vehicles from the seed generator](screens/motor-pool.jpg)

## Try a build

![The studio with the yellow wedge, seed entry and the first six body styles](screens/motor-studio.jpg)

1. Choose a body style and enter a word, a number or a phrase. **Apply** builds it. **Reroll** looks for a different silhouette and equipment in the same style. It keeps manual parts, proportions and custom paint mixes. **Random vehicle** changes style as well.
2. Drag to orbit, scroll or pinch to zoom, or use the view buttons. Open the doors, steer, switch on the lights or inspect the mesh. Try the night setting with a service vehicle.
3. Open **Customise**. **Parts** changes the profile, wheels, stance, headlights, grille and spoiler where the body supports them. **Proportions** moves the axle centres, pillars and roof, and adjusts length, width and tyre diameter. **Fittings** adds compatible equipment. Try scissor or gullwing doors on the wedge supercar and grand tourer. **All colours** includes a custom body colour, trim and pattern.
4. Use the bookmark to save a build in this browser. **Saved → Import builds** reads a previously exported JSON file. Back up your saved builds with **Export → Saved builds** before moving between browsers or computers.
5. Choose **Ride** for a bike or **Drive** for a car, then **Open Elsewhere 3D**. In a new Exploration game the Motor Book opens with the build ready. To use an existing game, choose **Copy game code**, open **Shift + V → Model guide**, paste the code and press **Apply**. Face an open road and choose **Spawn in front of me**. Stop driving before ordering a vehicle.

The model guide also accepts a seed for its selected style. A code preserves the whole specification, including custom parts, dimensions and paint. A seed alone calls up the factory settings. Preview effects such as mud, steering, lights and open doors stay in the studio. The driver controls them in play.

### Bodywork and previous owners

Each style combines its profile with independently seeded dimensions and equipment. Try a **Double-decker** with seeds `7`, `1` and `16` to compare the observation platform, swept windows and full upper deck. Try **Wedge supercar** with seeds `1`, `2` and `8` for a low wedge, open cockpit and winged track build.

Click the name beside **Owner history** to compare all eight histories on your current build. Use **Other side** to see both flanks. Select one to keep it when you reroll.

Under **Customise → Fittings → Owner history**, leave **From seed** selected for a finish suited to the vehicle's age and job. To tell a particular story, select **Factory original**, **Restored**, **Running repairs**, **Club racer**, **Custom build**, **Road trips**, **Fleet service** or **Well travelled**. Look on both sides for replacement panels, saddle seams, club numbers, luggage and window stickers. Details vary by body. This choice travels with the build code. The studio's **Condition** setting changes the preview.

Reroll compares silhouettes, fitted dimensions, trim and colour before choosing a new seed. Your manual choices stay locked. Set a part back to **From seed** to vary it again. A seed always selects one build in the current generator. Older build codes still load, though new body shapes and detailing can change their appearance.

### Examples

| Body style | Seed | Try this |
| --- | --- | --- |
| Wedge supercar | 1069 | Switch to the rear view to see the wing, lights and louvres. |
| Pickup | 2 | Choose red paint, then try timber, a canvas top and an empty bed. |
| Brass-era tourer | 7 | Compare an open body with a doctor's coupé. |
| City bus | 0 | Turn on the lights and look at the destination board. |
| Street tuner | 4 | Select the North star paint and try different stances. |
| Box truck | 6 | Try the alternative forward-control cabs. |
| Tailfin convertible | 3 | Turn the car to see the rear lights set into the fins. |
| Split-screen camper | 2 | Swap the surfboards for a pop-top. |
| Estate | 4 | Fit a canoe and change the wheelbase. |

**Catalogue** has separate ranges for 100 car and commercial styles, 60 motorbikes and 30 bicycles. Enter a catalogue seed to regenerate them all with the same text. Clear it and press **Apply** for the starting selection. **Variations** on the studio page compares different profiles of the current body. The cards show the seeds for those builds.

Use **N** for a random vehicle, **D** for a fresh seed, **S** to bookmark, **Space** to turn, the arrow keys to orbit, **+** and **−** to zoom, **R** to reset and **F** to expand. **Esc** closes a panel or exits the expanded view.

## Motorbikes and bicycles

![Generated bikes shown in Motor Pool](screens/bikes.jpg)

Try **Motorbikes → Superbike** with seed `2`. In **Customise**, switch **Bodywork** from **Quarter fairing** to **Endurance**. Compare the exposed motor, the nose and the tail. Try **Long-fork chopper** with seed `4` and a springer fork. The **Military sidecar** and **Touring sidecar** offer a **Two riders** preview.

In **Bicycles**, try **City bicycle** with seed `5`, **Time trial** with a beam frame, or **Front loader** with a canopy. Choose a rider and press **Pedal**. A steering head turns both the fork and the front wheel. The front loader has a separate handlebar pivot. The pedals stay level as they orbit the bottom bracket. Bike parts can include luggage, saddle upholstery, windscreens, exhausts, lights, mudguards, rims, race plates and hardware. The proportion sliders control wheelbase, handlebar width, saddle height, rake, bar rise and tyre width.

### Picking up a bike

In the studio, choose a rider and press **Fall & lift**. Use the timeline to inspect the impact, hand placement, lift, mounting and first pedal strokes. **Other side** mirrors the fall using the parts on that side. Press **Esc** or close the preview to restore spin and steering.

In **Exploration → Shift + V → Model guide**, choose **Random position**, **Upright** or **On its side** before spawning a solo bike. On the street, bikes can already be down on either side. A tight space can keep a bike upright. Sidecars have a third wheel and stay up.

* Press **E** beside a fallen bike to **Pick up & ride**. Allow space around the wheels and beside the handlebars. The rider plants their feet, takes the handlebar and saddle, lifts the bike and mounts. Heavier frames take longer. You can move off once the instruments appear.
* Press **E** again during pickup to let go. Once the bike settles, you can retry from beside the handlebars. Saving during a lift puts you safely back on foot when you reload. A bike already falling continues from the saved angle and velocity.
* At a stop, press **E** to step off. The bike tips away from you and settles after a bounce if there is space. **Shift + E** uses the stand. A bump from another vehicle can still knock it over.

### Riding

Press **E** beside an upright bike to get on. Use **W** to pedal or accelerate, **Shift** to sprint on a bicycle, **A/D** to steer, **S** to brake and then walk backwards, and **Space** to hold the brake. With geared bikes use **X** to select manual shifting, then use **[ ]** or the mouse wheel. Press **F** for lights, **Q** for the bell or horn, **V** to change camera and **C** to look back. Stop to open luggage with **O** or dismount with **E**.

An electric bike can recover energy under braking. Carry a battery to recharge it. A petrol bike takes fuel. Pedalling uses the rider's stamina on climbs and sprints. Fitted baskets, panniers, cases and cargo boxes change how much you can take with you. Single-track bikes lean into turns. A sidecar stays upright and seats a companion or a co-op rider. The guest uses **Shift + E** beside the sidecar.

In Survival, look for bikes along town streets and rural verges. The Motor Book can mark the nearest usable motorbike or bicycle in the loaded area. Look for sidecars where there is space beside the road. The Journal keeps separate distances for walking, driving, riding a motorbike and cycling.

For a named seed, use **Ride** in Motor Pool or enter the seed in the Model guide. When you spawn the bike in single-player Exploration, the spelling is saved with it. The **Motor Pool ↗** link in My rides reopens the same bike with that seed. A build code on its own reproduces the complete bike even when the original words are unknown.

Press **Shift + P** for gradient, lean, grip, wheel speed and timing. Find the results under **Shift + V → My rides → Road tests**. Each bicycle records a 0–20 km/h launch, braking from 20 and a standing 100 m sprint. Motorbikes use 50 km/h and 400 m. Both can time the Meridian S1 loop. Select a result to see its route and mark the start on the map.

## Export

- **PNG** saves a 2560 × 1600 transparent render from your camera, including any selected riders.
- **GLB** saves the generated geometry with baked colour textures and separate meshes for the wheels, doors and controls that move. The export captures the current pose. Bike GLBs include **Ride** and **Steer** animation clips with named parts and pivots. The characters and the live fall and lift sequence stay in the studio and game. Game scripts, simulation, dynamic lighting and live material effects stay in the game.
- **Line-up PNG** creates a contact sheet with the build codes. In the catalogue or saved list, choose a group of up to twelve vehicles. In the studio, the sheet includes your vehicle and the visible strip.
- **Catalogue poster** prints the full selected range on one PNG. A blank seed prints the factory selection with individual seeds and paint names. A shared seed prints the corresponding builds with their profiles.
- **Saved builds** writes a small JSON array of codes and original seed text when available. Opening the game carries the build code and optional seed text in the address fragment after `#`. Anyone you give that whole link to can read the seed name. Use **Copy code** to share the build without its name. Older `?motor=…` launch links still work, but a web host can see query fields.

## On the road

The game uses the same [body catalogue](../src/coach/catalogue.js), [dimension planner](../src/coach/plan.js), [mesh builder](../src/coach/assembly.js) and [materials](../src/coach/shader.js) as the studio. Each style has four starting profiles. Independent random streams vary the proportions, era, lighting, trim, accessories, wheels and finish. This is a finite, deterministic generator with a two-word seed fingerprint. Nearby seeds can share a component or silhouette.

Existing vehicles keep their ID, chassis, tuning, condition, inventory and trip records. Their appearance changes with this release. The game derives each body from the vehicle ID and mechanical variant. A respray keeps the geometry. Street cars fit the existing road and parking layouts. Household cars avoid tall equipment. Long coaches and other specialist vehicles can be ordered at full size in Exploration. **Classifieds** searches by chassis and names the body on each listing.

**My cars → Motor Pool** rebuilds the body at its original dimensions, including a car found on a street. The registration, company markings, damage and boot contents belong to the car in the game. Editing the copy leaves the original vehicle untouched. New deliveries use the original driving systems and one of 300 mechanical variants across ten chassis families. A large body can still drive like its underlying chassis. Seats, door hinges, wheel placement, delivery space, camera framing and contact surfaces follow the generated dimensions.

A commissioned car keeps its build code in its existing vehicle ID. The same ID travels in saves and room updates. Vehicle seeds consume no randomness from the Elsewhere atlas. Parked bikes use independent seeds. Loading an older world moves the contents of a stationary bicycle basket to its rideable replacement, including expiry dates.

## Working on the generator

Add a body key and its compatible chassis styles to the catalogue. Define its dimensions, choose the profile rules, and use the shared body builders or a dedicated builder. Include any extra height, width and walkable loads in [clearance](../src/coach/clearance.js). Keep the code fields and the order of [fittings](../src/coach/fittings.js) stable. The same build must work in the game and studio.

For bikes, start in [the bike catalogue](../src/cycles/catalogue.js) and [plan](../src/cycles/plan.js). One set of contact points drives the renderer, controls, rider, camera and GLB. The `EB1` suffix preserves the vehicle type, seed fingerprint, finish and manual settings. Bike orders share a compact vehicle record with the game and server. Only a valid bike code activates the riding simulation.

For a new bike fitting, check both sides of the [support points](../src/cycles/balance.js), the [lift contacts](../src/cycles/lifting.js) and the [studio sequence](../tools/motor-pool/lift.js). Keep the [owner history](../src/coach/history.js) choices and code tags in order.

Run `node --test tests/bike-balance.test.mjs tests/cycle-design.test.mjs tests/riding.test.mjs tests/animation.test.mjs tests/coach-design.test.mjs tests/coach-geometry.test.mjs tests/coach-world.test.mjs` to exercise code round trips, geometry, all detail levels, equipment, delivery, driving, saves and room replication. See the [vehicle code map](../CODEMAP.md#vehicle-models) for the full inventory.
