# Boat Yard

A boat order describes one design. Two separately moored boats can have the same design and still keep their own positions, fuel levels, hull condition and running lights. The game stores a separate identity for each vessel.

## Inspect and share a boat

Run `pnpm boats` and open `dist/Boat Yard.html`. The file works offline. The 3D preview uses WebGL 2. The catalogue, codes and GLB export also work without the preview.

Choose a design from **Catalogue** or draw a **Random boat** using the unrestricted rarity weights below. **Reroll** keeps the design and paint. **Deck outfit** finds a new seed with the chosen kit. The other details of the hull can change with that seed. Paint alone leaves the seed intact.

Drag to orbit or focus the model and use the arrow keys. **Helm** puts the camera at the driver's eye. **Drive** shows the stern gear. Try **Steer** and **Engine** to check the moving parts. **Waterline** adds a translucent reference plane at sea level. **Night** switches on the running lights.

Select **Drive in Explore → Start a sea trial** to launch directly from the studio. To use an existing Explore journey, open **Shift + V → Boats**, paste the code and select **Load**. See [At the helm](Helm.md) for the controls and limits. For a trip at sea, put `#boat=EW1-skiff-00003039-00` at the end of the game address. Replace any existing fragment. Boat Yard keeps the model, numeric seed and paint after the hash. Older `?boat=…` links still work, but a web host can see query fields. Paste a code into the studio's boat code field to load that build again.

To open a design in the yard, append `#boat=EW1-skiff-00003039-00` to the studio address. The fragment contains only the order.

The bookmark saves up to 128 builds in this browser. **Export** offers a transparent PNG of the current view, a GLB in a neutral pose with named moving parts, a catalogue poster, a saved line-up and a JSON file of saved codes. Export JSON before moving the HTML file or clearing browser storage. **Saved → Import JSON** merges valid files and skips duplicates. A bad code or an oversized fleet leaves your existing collection intact.

Run `pnpm test tests/boat-studio.test.mjs` to check all 53 catalogue entries, outfit codes, filters, saved collections and the cameras on phone and desktop layouts.

## Make a design

```js
import {boatCode, boatOrder, readBoatCode} from './src/boats/catalogue.js'
import {boatPlan} from './src/boats/plan.js'

const order = {key: 'skiff', stamp: 12345, scheme: 0}
const code = boatCode(order) // EW1-skiff-00003039-00
const skiff = boatPlan(readBoatCode(code))
const offshore = boatOrder('Harbour 7', {
  site: 'mooring', water: 'sea', offshore: true, maxBeam: 3.5, maxDraft: 0.85
})
```

The stamp is an unsigned 32-bit integer. The colour scheme runs from 0 to 31. An unknown class, out-of-range value or malformed code returns `undefined`. Use `validBoatOrder(order)` to check a saved order before planning. The plan derives from these three fields alone.

The yard has 53 classes. Selecting from the entire yard gives the following distribution. A berth can restrict site type, water, depth, overall length, beam or offshore capability. The generator removes unavailable tiers before drawing and picks a design within the selected tier. An impossible berth returns no order.

| Tier | Classes | Unrestricted chance |
| --- | ---: | ---: |
| Common | 16 | 73% |
| Uncommon | 14 | 20% |
| Rare | 11 | 5.8% |
| Epic | 7 | 1.1% |
| Legendary | 5 | 0.1% |

## Local measurements

The class supplies the hull family, drive, cockpit and fittings. The stamp selects the bow rise, deadrise, stern and cabin details, upholstery, deck equipment and trim. A second finish can use the same stamp. Choosing another colour preserves every berth dimension and all seats.

Look over the stern of the Quarry Mule for its derrick and cable drum. The Little Packet and Winter Star carry furled sails and use their auxiliary motors. On the Glacier Wing, follow the outer hulls from the separate bows to the rear wing. The contact outline encloses the full span of a multihull.

Coordinates use metres. The origin is the centre of the overall length and beam at still water. Positive X points to starboard, positive Y goes up, and negative Z points towards the bow. The convex contact ring uses [X, Z] pairs. It surrounds the hull and any projecting drive. The hull stations stop at the transom.

The first seat is the helm. Each seat gives the pelvis, eye and foot positions. Towpath and Lock Keeper have stepped aft platforms, so their pilots sit higher than the passengers. The smaller boats stagger their forward seating to keep the driver's view clear. Use the foot height of each seat for its support. `boatRider(plan, seat, steer)` adds left and right hand and foot targets, with steering between −1 and +1. `boarding` has a port and a starboard deck point in that order. `ladder` marks the top of the swim ladder.

Speed and reverse use positive magnitudes in metres per second. Acceleration uses metres per second squared. The game uses loaded mass in kg and engine power in kW. Combustion drives carry litres of fuel. Electric drives store battery capacity in kWh, also available as the common capacity field `fuel`. The catalogue values describe fictional craft and gameplay handling.

Run `pnpm test tests/boat-catalogue.test.mjs` to check codes, berth filters, hull contact, seat spacing and pilot poses across every class.

## Boat meshes

Use `buildBoat(plan, lod, view)` from [build.js](../src/boats/build.js). It returns a Three group whose origin matches the plan at all three detail levels. Level 0 includes the cockpit controls, steering, navigation lamps, screws and moving drive parts. Level 1 keeps the hull, seats, glazing, steering and running lights. Level 2 keeps the distant silhouette.

```js
import {buildBoat, poseBoat, disposeBoat} from './src/boats/build.js'

const model = buildBoat(skiff, 0)
scene.add(model)
poseBoat(model, {steer: 0.35, phase: Math.PI, throttle: 0.45, trim: 0.1, lights: true})
// On unloading the vessel
disposeBoat(model)
```

Steer and throttle run from −1 to +1. Trim runs from 0 to 1. Phase is the propeller angle in radians. Port and starboard lamps use red and green respectively. The port swim ladder follows the aft hull station, clear of the drives.

For the live game, pass the renderer as the third argument. Opaque parts use the existing world material and the windows use its transparent safety glass. `disposeBoat` leaves those shared materials alive. Omitting the third argument produces a standalone mesh with vertex-colour materials for a lit scene or GLB export.

Run `pnpm test tests/boat-models.test.mjs` for berth dimensions, front sightlines, triangle and draw budgets, hand targets, drive articulation and resource cleanup. The test builds four equipment selections for each of the 53 classes at all three detail levels. At the two closer levels it clips opaque triangles against a forward viewing window to catch braces or wipers beside the centre of the screen. The near model also checks clearance around heads, torsos, knees, shins and boots.
