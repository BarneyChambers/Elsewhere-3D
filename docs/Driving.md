# Driving and riding

[Back to the game](../README.md) · [Bikes](#riding-motorbikes-and-bicycles) · [The Motor Book](#the-motor-book) · [Handling](#tune-a-car-and-measure-it) · [Repairs](#roadside-repairs) · [Motor Pool studio](Motor-pool.md)

Start with **Postcards → On the road → Motor Club** to try six cars at the same pub. The location links here need [the local server](../README.md#run-locally).

## Car controls

| Input | Action |
| --- | --- |
| E, O in a car | Enter or get out, open the boot when stopped |
| Shift+O in a parked car | Rest for up to two hours without burning fuel |
| W, S, A/D, Z in a car | Accelerate, brake into reverse, steer, creep |
| Space in a car | Hold the handbrake to stop, or tap during a turn for a slide |
| W + S or W + Space | Hold at low speed for a burnout. Release S or Space to launch. On a gamepad, hold both triggers or RT + A. |
| X in a car | Switch between automatic and manual |
| [ and ] in a car | Shift down or up. In manual you can also scroll |
| C, F, Q in a car | Hold to look back, toggle headlights, sound the horn |
| Shift + V | Open the Motor Book from play. Use the Cars page of the journal on foot or in a car |
| Shift + P in a car | Toggle wheel instruments. In Survival, read a driver’s handbook first |
| V, Shift + F in a car | Switch between the driver's seat and chase view, switch high beams |
| Comma, period, G in a car | Indicate left or right, flash the hazards |
| R or E after a rollover | Right the vehicle or climb out once it stops |
| T between pumps, E on foot | Stop for workshop service or collect a fuel can |
| T at rest, Shift + T at a pump | Hitch or unhitch a caravan |

During driving, a standard gamepad can steer and look with the two sticks. Use RT and LT for throttle and brake, A for the handbrake, B to creep, X for the transmission, LB and RB to shift and Y for the camera. Click the left stick for the horn and hold the right stick to look back. The D-pad controls the headlights, indicators and hazards. Use the keyboard and mouse to board, leave and use menus.

## The streets after the outbreak

[Visit Loma Alta at eight in the morning](http://127.0.0.1:4173/#seed=Briar-AFCQWT&x=11945503.376&y=6504345.685&z=18.1) in Exploration. Parked cars, wrecks and junctions remain in place. The commuter crowd is gone. In the standalone Elsewhere atlas, press **T** to compare the original morning rush with the same roads at night.

In Survival, listen for the double horn of a rare getaway. A driver is trying to outrun a horde. Keep clear of the bonnet. When the hazard lights flash, approach the driver’s door and press **E** to take the wheel. Try it in **New game → [Getaway](Play.md#raiders-and-getaway-drivers)**. A living driver flees on foot and the infected can catch them. A shot through exposed glass can hit the driver. Bodywork protects them. Give a driverless vehicle room to coast before approaching.

The car you take becomes part of your regular fleet, with its fuel, wear and contents. Check the boot and the driver's belongings. Your journal counts car thefts and driver deaths separately from infected kills. For an immediate encounter, choose **Getaway** in New game. The game creates a separate Survival save on Marham Road in Halcyon.

### Reading the road edge

Look along Skolgatan in **Salt-1XQQGTC** near [2,239,973, 446,719]. Some drivers leave a short gap at one end of the car and a longer opening at the other. Both positions keep space for the original vehicle, boot and a player returning to an older save. The car in a classified ad stays where the ad puts it. Wrecks and their luggage keep their original locations.

In **Halcyon**, look near [0, −165] for an unmarked residential street. The asphalt keeps its surveyed width. Loose stone gathers in irregular strips up to half a metre outside each edge, with bare ground between them. A tyre crossing one of these strips runs on gravel in dry weather and mud in rain. A mapped path still reaches the carriageway. Where the street has a built pavement, the kerb, the garden setback and distant colour map follow its outer edge.

Run `node tools/street-edges.mjs` to compare both sides in the same twelve centres as the street continuity survey. Each sample covers the central 102 m square of one Survival sector. The check follows the Atlas centreline at half-metre intervals, inspects both tyres just inside the asphalt and compares dry and wet contact 13 cm outside. A zero row means that square contains no eligible asphalt road.

### Try a high-speed drive

Choose **Postcards → Outer Isles → Old town → The buried crossroads**. You start in an Acorn Mini facing the tunnel entrance in Meridian. Follow the blue stripe beneath Upper Avenue. Cross the chequered stripe at the west portal to start the clock. Stay on S1 for a 3.56 km loop with two sweeping coastal bends and a long straight past the airport. The junction below the park has exits to the terminal and the old town.

### Opening a home garage

About seven in ten home garages with enough clearance contain a drivable car. **Postcards → Mainland → On the road → The open garage** starts at an open shutter. Press **E** beside the car and drive out. [How garage parking works](Wiki.md#cars-in-garages)

## Riding motorbikes and bicycles

| **Superbike** · Motor Pool seed `2` | **City bicycle** · Motor Pool seed `5` |
| --- | --- |
| ![The Hiker riding a blue and white number 37 Superbike](screens/riding-superbike.jpg) | ![The Hiker pedalling a turquoise city bicycle with a front basket](screens/riding-city.jpg) |

In **Survival**, look along town streets and country verges. Open the **Motor Book** with **Shift + V** to mark the nearest usable motorbike or bicycle in the loaded area. Petrol engines need fuel. Electric bikes recover some energy under braking and take spare batteries. On a bicycle, coast between climbs and sprints to recover stamina. Baskets, panniers and cargo boxes change how much loot you can carry.

In **Exploration**, build one of **60 motorbike styles** or **30 bicycles** in **Motor Pool**. Choose **Customise** to change bodywork, forks, tyres and luggage. Select a rider, spin the wheels or pedals, then choose **Ride → Open Elsewhere 3D**. In an existing game, use **Shift + V → Model guide**, paste the build code and press **Apply**. Face a clear stretch of road and choose **Spawn in front of me**.

![A selection of generated motorcycles and bicycles from Motor Pool](screens/bikes.jpg)

**Picking up a bike.** Press **E** beside a fallen bike. Your rider takes the bars, lifts the frame and swings a leg over. Heavier bikes take longer. Press **E** again during the lift to let go. At a stop, **Shift + E** puts the bike on its stand. Plain **E** lets it tip over if there's room. To practise, choose **On its side** in the Model guide or scrub through **Fall & lift** in Motor Pool.

| Key | Action |
| --- | --- |
| **W** / **A** / **D** | Pedal or open the throttle / steer left / steer right |
| **Shift** | Sprint while pedalling |
| **S** / **Space** | Brake, then walk backwards if held / hold the brakes |
| **E** / **Shift + E** | Mount or dismount / park on the stand, or board another player's sidecar |
| **Q** / **F** | Bell or horn / lights |
| **V** / **C** | Switch rider and chase views / look back |
| **O** | Open luggage at rest to store items, repair, refuel or fit a battery |
| **X** / **[ ]** or mouse wheel | Toggle manual gears / shift on a geared bike |
| **Shift + P** | Check grade, lean, grip and timers |
| **Shift + V** | Model guide, saved rides and road tests |

A **Touring sidecar** or **Military sidecar** seats a companion or co-op passenger. Other bikes carry one rider and lean into turns. The Motor Book saves the start, route and personal best for each **100 m bicycle sprint** or **400 m motorbike run**. **J** tracks cycling and motorbike distances separately. See [Motor Pool](Motor-pool.md) for more seeds and animated exports.

## The Motor Book

![A generated vehicle in the Motor Book](screens/motor-book.jpg)

Press **Shift + V**. Under **Model guide**, select a car, open **Classifieds** and pick **Locate**. Choose a walking or driving route on the map, then close it for directions. The car button brings you back to the same listing. Check the registration when you arrive. A second car can have the same plate elsewhere.

The ads cover street parking within 1.5 km. Listings match the selected chassis and name the actual body. The local edition skips cars you have driven, those already displaced by a crash and disabled vehicles. Explore includes the listings. In Survival, find a Sunray road atlas and carry it in your pack or the current car’s open boot.

**My cars** keeps the exact cars you drive, even if you leave town. Drag the picture to turn the car, give it a nickname, star it and check condition, fuel, last location, your distance, peak speed and the contents of a boot you have opened. The odometer includes the previous owner’s mileage.

![A selection of seeded Motor Pool builds](screens/motor-pool.jpg)

In **Exploration**, open **Shift + V → Model guide**. Choose a body and click the dice, enter a seed, or paste a Motor Pool code and press **Apply**. Face a clear road or dry ground and choose **Spawn in front of me**. The car drops a short distance, lands facing forward and stays in the save. It arrives with a full tank and an empty boot. Stop first if you're already driving. In free flight, press **U** to land nearby.

The [Motor Pool](Motor-pool.md) builds the body from a seed. Its 100 car styles each have four profiles, with independent variations in dimensions, glazing, lighting, trim, wheels and equipment. **My cars → Motor Pool** opens a vehicle you have driven for editing. Road and off-road scores still compare the 300 mechanical variants in the original ten families. Actual speed depends on tyres, surface, fuel, luggage and condition.

Private street variants roll a factory finish separately from the body. Across 52 paints, the odds are 64% common, 23% uncommon, 9.5% rare, 3% epic and 0.5% legendary. Specialist vehicles have their own palettes. Company cars carry their employer’s markings. A garage respray covers the factory finish. Your saved car keeps its original roll.

In **Shift+V → Model guide**, **Dry road** shows the peak speed reached on a level two-kilometre run from rest. All 300 variants use the same test with factory tyres, automatic gears and an empty boot. The guide also shows the time to 100 km/h for every car that reaches it. After a physics change, run `node tools/road-ratings.mjs --write` to repeat the tests and refresh the figures.

The condition of the roads, the gear you bring and how far you need to go all influence the choice. Both 4×4s come with trail tyres. The Vesper S is scarce and has just 15 kg of boot space. Check the boot for things the previous driver left behind. A luggage rack at a Sunray service station buys extra capacity.

| Car | Character | Dry road speed (km/h) | Boot (kg) | With rack (kg) |
| --- | --- | ---: | ---: | ---: |
| Vesper S | Mid-engine sports car | 241 | 15 | 26 |
| Mistral GT | V8 fastback | 219 | 31 | 48 |
| Finch Rally | Front-wheel drive hatchback | 206 | 25 | 39 |
| Sedan | Rear-wheel drive saloon | 191 | 28 | 46 |
| Estate | Family wagon | 185 | 47 | 71 |
| Acorn Mini | Economy hatchback | 180 | 25 | 39 |
| Wildland 4×4 | Expedition wagon | 170 | 82 | 114 |
| Pickup | Open bed | 163 | 72 | 98 |
| Crown Deluxe | Two-tone cruiser | 160 | 51 | 72 |
| Karoo Scout | Short-wheelbase utility | 151 | 57 | 87 |
| Cargo van | High-roof van | 143 | 86 | 118 |

### Driving and collisions

At 107 km/h the stock Acorn Mini is still in fourth under full throttle. Sixth is for the open road. Steering becomes more gradual at speed and recentres after a bend. A handbrake turn still lets the rear slide.

Weather, road surface, damage, passengers, luggage and gradient affect handling. The instrument strip reports speed, gear, surface or traction state, engine revs, fuel and condition. Slow down before accessing the boot or getting out. A vehicle repair kit restores up to 45 points of condition and reduces dents. Damage to both cars survives a save. Tyre tracks, spray and fragments fade during play.

A parking tap leaves another car in place. Hit it harder and the bumper overlap, cargo weight and mass of each vehicle determine how far they slide or spin. Displaced wrecks can hit other cars and infected. Their boot contents and climbable roofs follow their new position, even after leaving town or reloading. Up to eight unoccupied vehicles can slide at once. A hard sideways impact can tip the car onto its side or roof. The live roll simulation applies to the driven vehicle without a caravan. Parked cars and trailers stay upright. Body panels deform but remain attached.

At low speed a garden fence can stop you. Hit a timber rail, a picket fence or a hedge hard enough and individual sections give way. An impact costs momentum and condition, and can draw the infected. You and anyone following you can use the new opening. Save and return to find it in the same place. Masonry, iron and roadside guardrails stay solid.

Cars can knock over bins, newspaper boxes, supply crates, striped work barriers and hydrants. Cargo tumbles and comes to rest on nearby ground. Look for it with **Tab** where it landed. Its contents travel with it across further impacts and saves. A broken hydrant leaves a temporary jet of water. Stand near the base with an empty bottle and press **E** while water is still flowing. Rest or fast travel can run out the clock.

Metal streetlamps bend on impact and go dark. A harder strike can fold the column to the ground. The car loses speed, the lens breaks and the sound can attract infected. Posts without room to fall stay upright at an angle. Power lines, traffic signals and telegraph poles stay in place.

![Finch Rally through a garden fence on Meadow Way](screens/fence.jpg)

![A van resting on its roof on Briar Pass](screens/rollover.jpg)

Wait for the car to settle. Press **R** to right it or **E** to climb out. Stand beside an overturned car and press **E** to put it back on its wheels. Damage, fuel and cargo carry through recovery. Use **Shift + R** for first aid in an overturned car. The camera stays in chase view during a rollover, even if you were driving from inside.

Automatic is the default. In manual, use the amber shift light and tachometer. Lift off in a lower gear for extra engine braking. The clutch works automatically and **S** still brakes into reverse. If the next lower gear would over-rev the engine, the driver holds the current gear and shows the speed to aim for.

### Caravans and service stations

Look for the winged sun on a parked caravan, or buy one at a service station for six coins and a spare part. Leave room behind the car. Stop and press **Backspace** to detach it. **T** also works away from pumps. Reverse slowly towards the socket with **Z** held to creep. Stop and press **T** once the coupling prompt appears. Use **Shift + T** between the pumps. The angle gauge turns red as the caravan folds towards the car. Pull forward to straighten out. The extra axle and up to 124 kg of supplies add weight, so allow more room to brake and swing wide on tight corners.

Once parked, get out and walk up to the caravan. The kitchen hatch and striped awning open where there’s room. Press **E** to open the locker, cook, sleep for four hours or mark your camp. The caravan works with or without the car. Its supplies and position stay with it if you come back in a different vehicle.

Press **M** and use the fuel pump button to find a garage within 2.1 km. Sunray, Petrel and Comet use suitable commercial parking areas on the Elsewhere map. Pull into the middle lane and stop. The pumps share a finite reserve. A can takes 44% of a tank. You can use the pumps on foot too. Check the service trolley for supplies.

The workshop draws from the boot before your pack. Restore a dented car with scrap and a spare part while the workshop still has repairs available. Make a luggage rack from two timber, two wire and one scrap to add 18 to 32 kg of storage. It affects vehicle weight and raises the centre of gravity. All-terrain tyres trade road speed for traction in snow and dirt. You can swap back to road tyres for free. Try eight colours with three paint patterns or the eight shop designs. Drag the preview to turn the car. Each site has one free coat, then charges two coins.

Commercial cars and some wrecks carry painted advertisements. A Northline van might carry mail, a Starling estate might have a telephoto lens, and a Daybreak truck carries produce. Stop and press **O** to open a drivable vehicle’s boot. Search a wreck on foot. Visiting a shop unlocks its colours and artwork at any workshop. You can also keep a vehicle’s original sign when you repaint it. Resprays leave its cargo alone.

### Wheels, cabin and sound

Each model has its own [engine sound](Audio.md#road-test). Lift off at high revs, dip into reverse, or switch to the cabin to hear how the sound changes. Music, weather and action levels are separate under Settings.

The dashboard shows **Mixed** when tyres are on different types of ground. Each wheel keeps its own grip. At overlapping approaches, the top painted lane wins. A wide gravel exit does not turn a paved through lane into mud when it rains. Exposed gravel can still turn muddy.

The wheels carry different loads when cornering, braking and climbing. Braking across the verge can pull you toward the grippier side. The steering angles and wheel speeds vary inside and outside a bend. Mud and snow collect separately on each side. Rain rinses the body, warm weather thaws ice and **Wash bodywork** at a workshop clears both for free.

From the driver's seat you can turn your head with the mouse or arrow keys. Release to look forward again. Each cabin has live instruments. Their mirrors share one wide rear view updated at a lower frame rate. Rain and snow drive the wipers. Headlights cast shadows on medium and high settings. The indicators cancel when you straighten up, and a hard crash starts twelve seconds of hazard lights.

### Tune a car and measure it

![Mistral GT with a preview of the Drift setup](screens/handling.jpg)

Stop between the pumps and press **T**, or **Shift + T** with a caravan attached. Open **Handling** and try **Gravel**, **Sprint**, **Drift** or **Touring**. You can also move any of the five sliders. Short gearing improves launches at the expense of top speed. Firmer springs reduce roll while heavier damping slows rebound. Quicker steering and a looser rear make it easier to start a slide.

An empty car on road tyres runs two simulations on dry asphalt. One measures acceleration to 80 km/h. The other measures roll and slide during a 60 km/h turn with a brief handbrake pull. The amber line previews your changes and the dashed blue line shows the fitted setup. **Revert** cancels your preview. **Fit** saves the changes to this car for free. To undo a change later, choose **Factory** and fit it.

![The Motor Book keeps the best runs for each car](screens/road-tests.jpg)

On the road, **Shift + P** shows current measurements. **Shift + V → My cars → Road tests** shows each vehicle’s personal bests. Pick a result to see the path on the map and plan a route back to the start. Runs are recorded even when the instruments are hidden.

* For a launch, accelerate from rest through 80 km/h.
* For a braking distance, hold the service brake from above 80 km/h to a stop.
* For a drift, start a slide and straighten up while moving. A collision, spin or jump interrupts the measurement.
* For a lap, stay on S1 and return to the west portal in either direction. The clock shows four sectors. If you set your record in the same direction, it also shows how far ahead or behind you are at each split. Leaving the road, damaging the car, reversing or reloading interrupts the lap. Completed records survive a save.

Courses, gradients, fuel, damage, loads and tyre choice vary during play. The Motor Book records actual runs and keeps the setup, date and location of each best result.

### Roadside repairs

![The Scout at Sunray with wheel instruments enabled and dice over the dashboard](screens/roadside.jpg)

Check the boot with **O** when stopped. A heavy hit near a wheel can puncture it. Look for the amber wheel code, listen for the thump and watch the pressure fall with **Shift + P**. A spare replaces the worst tyre. A vehicle repair kit also fixes one flat. A full workshop repair or a new set of tyres clears all four. Swapping between sets you already own preserves existing punctures.

Carry a scissor jack and search an abandoned wreck for a spare. Each wreck has one. Check workshops, vehicle boots and parts shops for motoring supplies. You can also craft a jack or snow chains. Chains improve grip on snow and cap speed at 76 km/h. Take them off on clear roads.

Hang a charm on the mirror and switch to **V** to see it swing. Twin air horns draw infected from farther away. Wax cleans and protects a car for eight kilometres. Parts belong to the car you fitted them to. Remove them from the boot menu if you change cars.
