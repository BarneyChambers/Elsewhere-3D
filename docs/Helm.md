# At the helm

## Start on the water

In **New game → Exploration**, select **Start a sea trial** for a Reed Skiff outside Claymoor harbour. This creates a separate Explore journey on the Halcyon map. The fixed start uses a late morning clear spell in the normal forecast. Weather and time continue to change.

The **Boat Yard** also works from the journal. On foot, open **Journal → Boats**. **Shift + V** opens the vehicle book. At the helm it goes straight to boats. The standalone [Boat Yard](Boats.md) offers a detailed inspector, bookmarks, GLB exports and the same codes.

1. Search by name, water, hull, drive or equipment. Choose a tier to narrow the list. A search for *electric lake* finds models suitable for both terms.
2. Select a design, then drag or use the model turn keys. Select the paint name for the next finish. **Roll design** draws from the current filter. Paste an EW1 code and choose **Load** to reproduce a design.
3. In solo Exploration, face open water from a low landing or swim clear. **Launch here** checks the hull, access, terrain and nearby boats. A stationary trial boat can be replaced with **Swap at rest** if there is space. A failed swap keeps the current boat.
4. **New sea trial** saves your current trip before starting another. In the standalone studio use **Drive in Explore → Start a sea trial** with both HTML files in the same directory.

## Find a boat in the world

Open the map with **M** and choose **Find a boat nearby**. The map looks for an idle hull in the local area or a vessel you moved previously. A walker gets the measured dry step when one is available. From the water the marker points to the hull. Walk to the gap in the rail or swim beside the ladder near the stern. Look towards the boat and press **E**. You can also board from the side when the water and approach are clear.

The world generator draws a class before it samples a compatible hull. Adding a new model leaves the class odds unchanged. These numbers are draws per 10,000 at a candidate site, before feasibility checks.

| Site | Common | Uncommon | Rare | Epic | Legendary |
| --- | ---: | ---: | ---: | ---: | ---: |
| Marina | 6,390 | 2,480 | 884 | 218 | 28 |
| Harbour | 7,080 | 2,130 | 660 | 115 | 15 |
| Pier | 7,800 | 1,750 | 399 | 47 | 4 |
| Fishing spot | 8,640 | 1,180 | 157 | 22 | 1 |
| Mooring | 7,550 | 1,890 | 466 | 85 | 9 |
| Offshore | 0 | 7,300 | 2,180 | 480 | 40 |

The [Atlas site generator](../Elsewhere/src/boat-sites.js) uses world seed and site identity. The [game survey](../src/boat-sites.js) checks the selected hull against the actual bank, bed, pier, obstructions, headroom and a short departure. Restricted sites may step down a class or stay empty. Offshore finds require deep water and an offshore-capable design. A real find persists after moving, including across sector eviction and reload. Repeated visits cannot reroll a berth.

## Drive

| Action | Default keyboard | Standard gamepad while aboard |
| --- | --- | --- |
| Ahead and astern | W and S | RT and LT |
| Steer to port and starboard | A and D | Left stick |
| Brake | Hold Space | Hold A |
| Harbour speed | Hold Z | Hold B |
| Helm and chase cameras | V | Y |
| Look around | Mouse or arrows | Right stick |
| Look astern | Hold C | Press right stick |
| Navigation lights | F | D-pad up |
| Horn | Q | Press left stick |
| Fuel or charge | R | LB |
| Repair | Shift + R | RB |
| Disembark | E | X |

**Settings → Hold and toggle controls → Boat controls** lets you use one hand for the keyboard. Choose **Toggle all four** to press **Z** once for harbour speed, **W** once for power, **C** once to look astern or **Space** once to brake. Press the same key again to release it. **Match movement toggles** follows your individual choices for slow walk, forward, rear view and handbrake. Steering, astern and gamepad controls keep their usual holds.

**Space** or **S** cancels latched power. Ahead or astern releases a toggled brake. The boat can coast after power cuts out. A collision, empty tank or wait for terrain also releases power. Opening a menu, changing seats or switching to the gamepad clears the toggles. Check the active controls beside your condition.

To rehearse before boarding, open **Try controls safely** under the same settings and choose **Boat movement**. Tab to the controls and use your keys, or tap a button for one press. The display shows which controls stay on. Press **Esc** to release them and return to the activity list. For **Shift + R** repairs or **Shift + V** Boat Yard, choose **At the helm** in practice. **Insert** then **R** or **V** works in the trial and aboard your boat.

Hold the throttle gently in confined water. Harbour speed limits the engine to about 3.6 knots and takes time to slow a boat already at speed. The display shows speed through the water in knots and clearance under the keel in metres. The rudder needs flow to turn. Steering reverses when going astern. Fast hulls can take many boat lengths to stop.

## Reading the water

**Current E 1.9 kn** means the stream carries you east at 1.9 knots. Aim a little upstream to cross a river. Allow extra room on the downstream side before turning. The log counts the distance you travel over the ground. Stop the boat to hold station automatically. A moored boat stays put while you swim or explore ashore.

On the Atlas, the estuary gauge reverses with the tide. The flood runs inland, the ebb runs out to sea and the current dies away at high and low water. River channels run downstream and accelerate as they rise. The outer flood bands are for wading. A darkening wet meadow is still too shallow for most keels. Lakes and the open ocean have no charted stream. Wind and swell can still rock a stationary hull.

A blocked hull stops at its last clear position. Reverse and line up a different approach. A waiting message means the next sector is still loading. Service requires a stop. Carry a fuel can, or a battery for electric boats, and a vehicle repair kit in Survival. Fuel is in litres and charge is in kWh. Exploration allows free service.

Stop and press **E** for a dry landing. If none is available, the game checks for a clear place to swim. A companion needs a seat and a safe exit too. See [shared crews](Multiplayer.md) for pilot changes and personal exports. Scheduled ferries remain separate passenger services.

## Check a build

- Run `pnpm test tests/boat-launch.test.mjs tests/helm.test.mjs` to check all 53 classes in the Claymoor fairway, a real mooring, a moving save, a swim, a return by ladder and a launch at the vacated gate.
- Run `pnpm boats:survey --seed Halcyon --radius 260 --board` to walk or swim to measured approaches at Claymoor, take the helm and check the first metre of travel. Use `pnpm boats:survey --seed Talon --near=323881,18861 --radius 60 --tier legendary` for a verified Glacier Wing. Coordinates are east and south in metres.
- Run `pnpm boats:trial` to exercise acceleration, turning, stopping and reverse with all 53 designs on generated sea in wind and rain. Every boat saves while moving and checks its position, speed and code after deserialisation. The JSON separates simulation cost from loading and rendering.
- In the game, open **Time & weather** in Explore. Inspect the bow at rest, a fast turn, the stern wake and the distant shoreline in daylight and storm conditions. Board from a swim, compare water levels with the cockpit, then leave beside a low landing.
