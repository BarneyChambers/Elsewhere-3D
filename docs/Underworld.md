# Underworld in Elsewhere 3D

The [atlas contract](https://github.com/BarneyChambers/Elsewhere/blob/main/docs/Underworld.md) is the source of station positions, names, entrances, decks, histories, alignments and absolute elevations. The [reference notes](https://github.com/BarneyChambers/Elsewhere/blob/main/docs/underworld-references.md) explain the architectural influences. This document covers the game side.

## Play

Build with `pnpm build`, then run `node tools/underworld-atlas.mjs`. Keep `dist/Underworld.html` beside `dist/Elsewhere 3D.html`. Open the former for a searchable offline plan of Northwick. Search for Woodchine, choose Lowthorpe and follow U9 for a one-stop walk. The distance on the map measures the alignment between station centres. Stairs, detours and carriage visits add distance.

Click a station circle or search by name, then choose **Start near this station**. Select **Survival** for the outbreak or **Explore** to inspect architecture. This opens the game's normal new-run screen at the station centre. The actual stair can be on an adjacent street. Check the entrance sign and the platform boards. Follow the steps behind the gates. At the end of an island, the taper leads onto the track. A lower deck of an interchange may be several flights below the first platform.

For a fight on the tracks choose **New game → Start in the U12 tunnel**. Pick a survivor and set **Survival settings → Infected presence** to **100%** for the full crowd. The shortcut uses Halcyon and keeps your kit and rules. **Explore** and a population of zero both leave the tracks empty.

You start with empty hands. With **Combat kit** enabled, the default keys are **7** to equip the Warden rifle, **T** to fire and **R** to reload. The metro setup screen shows your current bindings.

To customise your survivor at a specific site, use a link such as `?visit=metro-infested&survivor=choose`. Without `&survivor=choose` the visit starts immediately using your remembered look, or the default Hiker if you have none. To reuse your appearance, check **Remember this look for new games** before starting. Uncheck it on a future new game to clear the preference. Each saved survivor still has their own appearance.

The field links in the footer launch fresh, separate offline games. Append `?visit=metro-` followed by one of the keys below to the game URL. The shortcuts start in third person. Click the play area to engage mouse look if enabled in settings. For a free cursor use `?capture=off&visit=metro-` instead. The browser needs WebGL2.

| Key | Starting point and purpose |
| --- | --- |
| `street`, `hall`, `platform`, `bore` | Northwick U12, from the headhouse to a signal in the approach tunnel |
| `pavilion`, `arcade`, `lantern` | Street level at Finchway, Kingscombe and Kingsby |
| `lab` | Explore on U12 outside L-25 between Northwick and Finchway |
| `bunker` | Survival on U9 outside B-07 between Finchway and Langview |
| `tile` | Kingscombe M2, chipped ceramic vault, old posters and stationary escalator details |
| `modern` | Finchway U12, third deck, glazed screens, hanging ceiling panels and high-contrast wayfinding |
| `transfer` | Липинск U11, dark lower level of a three-line interchange in Survey-5e84131d |
| `train`, `works` | A passenger carriage at Woodchine, or a detached works car on the M2 alignment |
| `refuge` | An inspection view inside a restricted dormitory |
| `infested` | **Survival** in the same U12 approach tunnel as `bore`. Face away from Northwick platform towards the infected groups on the tracks. |
| `outbreak` | **Survival** on Northwick's platform. Explore the hall behind the line board |
| `siege` | **Survival** at Stonview. Nearby infected can attack within seconds. This is a dense station, using normal Survival rules |

Explore has no infected. The Survival visits use the game's existing starting kit setting. They seed the correct level before the first frame. Each visit has a fresh nonce. A bookmark cannot relocate a live player or override multiplayer authority.

## Below the railway

Walk off either platform end and follow the tracks. Look for a break in the cable rack, paired amber lamps and a numbered access lintel. The city survey reserves space for each installation away from other tunnels and station shafts. Two real openings on the same line lead down to a common service siding. The names on the boards identify the work site. The field planner can reveal portals on request.

At the siding, pass through either service aisle to the large machinery hall. The red sign leads to the second stair. Follow the lower gallery to the intake, then try either route through the security wing. Open the steel door and search both cases. Return via the other side of the installation. All descents are on foot. Depth signs measure metres below the first rail entrance.

The sites include civil defence bunkers, power plants, research facilities, freight depots, pumping stations and military communications centres. They share a circulation plan, with different side bays, internal links, machinery, guards and numbers of flights. The rescue and armoury cases in station annexes remain valuable. Military signals branches have bunk rooms, an operations desk and armoured guards. Look under the gantry for two [MX-4 carriers](Driving.md#military-vehicles). Press **E** by a cab to drive along the service aisle. Leave the vehicle in the hall and use the stairs on foot. Thermal field rations come from 32 and 40 metre branch reserves and [military command](Play.md#military-bases). Trauma capsules remain exclusive to 40 metre reserves. Normal Survival cache and door state applies to solo games and shared sessions.

Inside a civil defence bunker, press **M** or tap the minimap to see the current floor. The arrow marks you and points in the direction you face. Select a numbered room or its name to zoom in, **You** to centre on your position, or **Fit floor** to see the whole level. The shelter and secure store appear only through an open door or from inside. **Surface map** switches to street waypoints and routes. Switching back preserves the route.

Use `node tools/underworld-expedition.mjs` to replay a static round trip in the laboratory and bunker with live sector geometry, doors, occupancies and inventory. Add `--city` to visit the entire Halcyon network. Combat time is frozen for this geometry check.

## Command reserve

The [B-40 command reserve](Play.md#the-b-40-command-reserve) has its own entrance inside the surface military base. Reach it from the lift in **00 Command**. It sits 40 m below the bunker. The railway planner covers the sites reached from the tracks.

The [wing planner](../src/military-wings.js) lays out departments and straight halls from the service lift. Lengths, offsets, connections and room frontages vary within eight floor shapes. The [survey](../src/military-maze-plan.js) uses the world seed, site, sector and saved run nonce to orient the plan on a five-metre grid. An empty bay is solid rock, including the core between the two passages of a loop. Trace exposed edges to form the outer wall and any inner ring. The [walls, slabs, guards and arrows](../src/military-maze.js), [staff and service rooms](../src/military-interior.js), [reserves](../src/military-maze-rooms.js) and [floor plan](../src/bunker-plan.js) share that survey.

Keep the nonce identical when loading the start area, streaming a sector again or serving it to another player. The branch and case IDs follow the site, room and supply type. When an earlier save places someone in a new wall or outside the excavation, [restore them](../src/military-lift.js) to a clear bay on the same level before resolving ground height.

## World to worker to player

1. [Land and Sector](../src/tiles.js) query the pinned atlas in geographical windows. They reject unknown survey versions. A station uses one central owner for most geometry, solids, loot and actors. The entrance can have a different owner. All touching sectors retain support polygons. Rails and wall segments use the same global path and stable segment number, even in a cropped worker request. The [bore survey](https://github.com/BarneyChambers/Elsewhere/blob/main/src/railway-survey.js) supplies the lining vertices used by both the clearance check and the [tunnel mesh](../src/underworld-tunnel.js).
2. The [street cut](../src/underworld-cut.js) clips surface triangles around the rotated opening. Roadside and plot checks keep street furniture out of the approach. Lights and signal heads can move away from their survey pins to clear the road. The final posts, bins, skips and parked cars must clear the walk all the way to the street centreline. The mesh builder uses the existing base and near batches. No external models, textures or renderer are needed.
3. The [station](../src/underworld-station.js) uses an odd number of entry flights and paired return flights between decks. The [hall](../src/underworld-hall.js) has public and service wings around the stair. Kiosks, medical rooms, staff areas, lockers, bunks, barriers and side bays follow capacity, era and incident. Doors reuse native IDs, focus, collisions, saves and replication.
4. [Island platforms](../src/underworld-platform.js) can stack at different angles. A clear ring connects the stair, platform ends and stopped stock. Brick, tile, deco, palace, concrete, steel, glass and rock cavern treatments share a structural plan. Screen panels, vaulting, arches, light fittings and boarding guides vary. [Trains](../src/underworld-train.js) use one or two connected cars, including vintage, modern, supply, scorched and skewed variants. Clear doorways and internal seats matter to collision.
5. The [tunnel](../src/underworld-tunnel.js) extrudes box, bored, brick, concrete or rock sections with rails, sleepers, walkways, drainage, conduit, signals, wet spans and debris. Some sufficiently long straight spans at grades up to 1.1% hold a stopped rescue, burned or supply car. The other track remains clear. Each car floor cuts the track support below it.
6. [Space](../src/space.js) resolves underground floors relative to the previous foot height. [Slab casts](../src/underworld-space.js) check floors and ceilings as well as the existing wall grid. Air, snow, direct sunlight and weather particles fade with depth. Damp material highlights use the six existing light slots. Drips, metallic sounds and weapon reflections use the game mixer.
7. The [minimap](../src/minimap.js) switches to a cached 64 m floor plan with stairs, passages and line colours. The station board opens a [geographic diagram and ordered line strips](../src/underworld-map.js). Only shared stop IDs denote a transfer. The offline planner uses the actual survey paths and finds the shortest route by track distance. It does not estimate danger or check dynamic obstructions.

## Survival and co-op

[Encounter generation](../src/underworld-encounters.js) derives potential occupants and cases from service capacity, incident and deck count. A disused platform and a failed evacuation use different densities. Each station has up to 176 positions. The railway and its side installations share a budget of 250 local infected. Street occupants keep their own places during a descent. When several floors compete for a full roster, the game gives priority to nearby guards on the current level. Extra groups along the running line stand on the grade between the original luggage bays. Population settings still apply.

The Halcyon station survey found **27,614 potential occupants** across 348 stations, up from 18,612. There were 75 stations with at least 100 positions and 17 with the full 176. This excludes the running tunnels and hidden complexes. The 3,994 station containers and their combined contents were unchanged.

A stopped rescue car keeps an eleven-metre buffer in both directions from its centre. Infected can gather on the remaining approaches, including bays that would normally be reserved for luggage or another group. Side entrances stay clear.

**Approaching the tunnel.** A platform can prepare guards beyond the usual 108 m radius only through an open end that leads into that deck's line. The next group can enter between 108 and 180 m while it is out of sight. Walking backwards uses your travel direction to choose the approach and your camera to decide which positions are visible.

A different line crossing above or below the track waits until someone reaches it. When there is an open approach, up to 44 of the 250 places are reserved for the track ahead. This prevents an adjacent laboratory or a busy station from using up the whole budget before the next bend. The current platform can use half that reserve while the next sector loads. Passing a closed exit does not reserve any places.

Older solo saves can already have 250 residents. If a new guard has a valid place on the track, a sleeping, uninjured guard on another floor at least 64 m away can give up its place. Guards in range of the camera or in clear sight stay put. Shared games retain their existing actors, including anyone involved in a guest hit.

**Doubling back.** Living guards can return when you revisit a section that stayed loaded. Their wounds persist. In co-op, a guard still chasing someone else keeps that position and cannot reappear at its original post. Nobody gets a returning guard within four metres. A solo player looking down the track will see existing groups approach, and new arrivals must wait for a clear chance to enter out of sight.

**Private co-op.** A guest below ground can face a local group while the host stays on the street. When you reunite on the same layer, the host shares nearby infected again. A full relay packet gives positions on the guest's deck priority over a crowd on another floor. While you are apart, a guest's hits on nearby infected can carry back to the host. The host checks the identity and layer. A delayed report can only lower health or add an injury. The guest retries a hit that arrived before the leader saw the descent. Confirmation is specific to the injury and retries stop after eight seconds. Only the player who saw a death clears the immediate area. If both players defeat the same guard before messages arrive, the leader’s result takes precedence. The guest’s duplicate drop disappears. Items already picked up stay with their owner. Doors and supplies still use the normal sharing rules.

**Clearing a route.** A kill permanently retires that infected in this Survival world. When a body disappears, the game also prevents waiting spawns within 48 m of the fight and 4 m vertically. Nearby kills share this protection. It lasts until everyone has moved more than 160 m away horizontally. Time, looting downstairs and a save and reload do not end it. A different floor can still have its own guards. Living infected can walk in from other rooms. The dedicated server shares this protection across the party.

A wall or shut door limits animated reaches as well as blocking attacks. Each nearby body uses up to two contact planes from the collision grid to keep its arms inside adjoining walls. Door jambs affect only their own ends of an open passage.

The street flow field cannot disambiguate stacked decks. [Underground pursuit](../src/underworld-navigation.js) follows the deck where a sound or sighting happened. Up to three groups can follow different clues. They share 192 search steps per update, spaced 0.6 m apart, with at most 16,384 cells per route. When a clue lies in a station, the search visits its stairs and platforms before the distant stretches of connecting tunnels. A clue inside the tunnel keeps its own track at the front of the search. Walls and height differences reduce hearing range. Sound uses a direct obstruction test, so it does not trace the entire corridor network. A group that loses you searches near its last clue. A clear platform gives fast runners space to pass slower ones.

Some ticket halls have an [off-limits refuge](../src/underworld-annex.js). Look for a shutter, numbered red sign and service door. A bent passage conceals a dormitory with nine dormant guard positions, an armoury case and a second rescue case. The closed section is hidden on the minimap until entered or opened. Its supplies use existing items and [stock rules](../src/local-stock.js). Normal luggage and regional train supplies are separate. The 40 m station reservation contains the annex.

No static metro geometry needs to cross the network. The existing dedicated worker controls shared actors, doors, combat, inventory and checkpoints. The client uses its own pinned generator for scenery. Player prediction and interpolation continue on the normal path. Keep server, client, world worker, save and atlas identities together. No old-world migration is attempted.

## Reproduce the checks

### Citywide Survival overlay

For an optional spoiler layer, run the following in the game checkout. The first command visits every station in the home city. Allow several minutes. The second command verifies the generator identity and matches one successful report to each station, then embeds a summary in the map.

```text
node --expose-gc tools/underworld-walk.mjs --city Halcyon --json > Northwick.json
node tools/underworld-atlas.mjs Halcyon --walk=Northwick.json
```

Open **Survival survey** to compare potential spawn counts and loot. The top ten stations in each category have gold rings. The armoury list breaks ties by the number of infected. Choosing a station shows its surveyed entrance and lets you plan a walk from there. The layer is closed by default. To open it directly, add `#survival` to the map URL. Generate an ordinary map without `--walk` to omit all supply details.

The report reflects separate fresh sessions, the initial foraging skill and the normal finite actor budget. It excludes supplies and groups along connecting tracks. For parallel testing, run `--city Halcyon --shard=1/4` through `--shard=4/4`. Each part uses the same zero-based station indices. Combine the four `results` arrays under the same `generator` before building the overlay.

### Standard checks

From the game root, install the locked dependencies with `pnpm install --frozen-lockfile`. The independent atlas and game pin must match. Run the following locally with Node 24 and pnpm.

```text
pnpm atlas:check
pnpm build
pnpm lint
pnpm test
pnpm codemap:check
node tools/underworld-atlas.mjs Halcyon
node --expose-gc tools/underworld-walk.mjs --json
node tools/underworld-walk.mjs Halcyon -4160.938 9150.33
node tools/underworld-journey.mjs
node tools/underworld-flow.mjs
node tools/underworld-flow.mjs Survey-5e84131d 5278.35 303.41
node tools/underworld-session.mjs Halcyon -25.3297 2276.0085 130
node tools/underworld-session.mjs Survey-5e84131d 5278.35 303.41 130
node tools/underworld-coop.mjs
```

The [station audit](../tools/underworld-walk.mjs) starts at the surveyed public street or footway, follows the entire paved approach, visits every deck and open portal, then walks back to the same point. It reports a missing street link as a failure and checks standing positions for bags and occupants. A station with no safe site for the stair keeps the platform connections, a sealed ticket hall and a no-access sign. It does not advance the AI during traversal. The [two-player walk](../tools/underworld-journey.mjs) drives fixed ticks and native input with an in-process server and a mid-route checkpoint. The [Survival replay](../tools/underworld-session.mjs) measures two simulation seats, an infected encounter, a shared item and reopening a checkpoint. For the inventory check it moves directly to each bag. The [socket replay](../tools/underworld-coop.mjs) uses two loopback clients, isolated SQLite state and a real server. These checks exercise separate layers. They do not measure Internet latency or GPU performance.

The Survival replay reports the peak number of retained pursuit cells (`navCells`) and simultaneous fields (`routeFields`) for one survivor. Each field holds up to 16,384 cells. Up to three target areas share an allowance of 192 expansions per simulation tick. `routeUpdates` counts survivor ticks with a search request, and `peakAllowance` records the largest allocation. Reusing a finished field can leave part of the allowance unused.

The [interchange check](../tools/underworld-flow.mjs) sweeps an infected capsule from the entrance stairs, train doors, aisle ends and lowest landing to five separate goals. On 18 December all five routes covered the 612 sampled points in Stonview and 611 in Липинск. Each station passed 55 start and goal pairs, including five starts already at their goal. In the earlier Stonview check the lowest landing only reached 522 of 612 points. The check uses static geometry and excludes crowd pressure.

In the 130-step Stonview replay on 18 December, the two seats shared 225 underground actors with the active player 51.372 m below the surface. The first shot hit an actor 18.936 m away. A single field reached the 16,384-cell limit. The check visited 23 containers and verified the last collected item was still absent after restoring the checkpoint.

### Replaying a Survival journey

The [route planner](../tools/underworld-route.mjs) supplies both the fixed-tick walk and the [socket exercise](../tools/net-journey.mjs). For focused checks use `pnpm test tests/net-journey.test.mjs tests/net-platform.test.mjs`. They cover both Halcyon routes, sight coverage and a four-seat fixture with scripted arrivals. The fixture exercises the real claim and shot handlers, reloads a shared SQLite checkpoint guest first and checks each survivor at the finish. It does not measure travel speed or network performance.

The longer exercise starts an isolated loopback gateway and uses normal client controls after staging the starting point. These are optional local runs. `--tls` needs OpenSSL.

```text
node tools/net-sockets.mjs --tls --underground --players 4 --sustain --heap 1536
node tools/net-sockets.mjs --tls --interchange --players 4 --rtt 100 --sustain --tunnelRestart --heap 1536
```

The first route visits both stationary trains between Woodchine and Lowthorpe. The second climbs out after visiting all three Stonview decks. Each client checks the level before advancing. Everyone contests one item of luggage and waits for a shared checkpoint. `--tunnelRestart` closes the gateway there, reopens the room from disk, verifies the stored deck and bags, then continues from the same route point. Restart time is reported separately from snapshot frequency.

Inspect `journey.clients` for each traveller's first platform arrival, shot outcomes during the first 30 seconds below street level, distance, sectors, train visits and final position. `--sustain` adds a sample every ten seconds. An incomplete trip, failed claim, wrong floor, unexpected death or inconsistent arrival revision fails the exercise. Treat a failed trip as partial evidence even when the checkpoint passed.

## Current boundaries

Each station has one headhouse, one ticket hall and up to three stacked island decks. The stopped escalators use the same continuous stair support. There are no working lifts, water simulation in flooded rooms, operating underground trains in Survival, curved side platforms, complete platform-edge hazards or bespoke mall and airport terminal interiors. Older Explore travel remains available at established stops. The architectural grammar varies a common circulation layout.

Reservations and route tests reduce conflicts, but cannot rule out every basement, cave, wall and access problem. Local routing can exhaust its cell budget at deep interchanges. An impact above walking height now uses the full platform volume up to its ceiling, so it attracts underground listeners and leaves the street above quiet. Crowds pursuing players through tight spaces and between trains and the surface still need testing. A player entering a crowded platform should expect immediate combat. The full train journey has not been tested over a remote connection with many independent players.
