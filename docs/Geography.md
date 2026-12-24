# From Elsewhere to the street

The Git submodule pins the generator and the viewer together. [Land.generate](../src/tiles.js) asks the original `World` for zoom-19 features. The native atlas is bundled with the game. It contains the original search, layer controls, routing, inspection, elevation, styles, world file handling and export tools.

**Postcards → Water & stone** starts at the dam, mill, West Gate, fish market, Pilgrim Way or Hauty. The last two pictures and their companion views in the field guide are illustrations rendered from the game meshes and textures. The game supplies live light, weather and vegetation when you arrive.

The [regional architecture roadmap](Regional-architecture.md) describes the planned rebuild of Chinese, Russian and Arabic-language districts. It includes measured city samples and tests for skyline visibility.

## English countryside

Open **Postcards → Districts → English villages**. Each walk offers noon or midnight and starts in its own Exploration save. To reach another village in the same world, open **World atlas → Places → English villages**. Use the Nearby search for a route closer to your current position.

These villages grow in the [shared atlas](https://github.com/BarneyChambers/Elsewhere/blob/main/docs/Feature-map.md#english-countryside). Small inland settlements need a European landscape and the Atlantic English naming profile. The cutoffs are 500 residents and a 315 m founding radius. The village overlays the local climate, so rain, winter cover, hill grades and stream levels still follow the world around it.

Cottages follow the oldest lane and keep their lot numbers. Look for open gates, kitchen gardens and apple trees behind the houses. Some village shops have a pillar box outside, and a projecting sign marks the inn. A churchyard needs room for a nave and a clear approach. The stone arches only occur where a local road actually crosses a suitable stream or river.

For the source of the [six arrivals](../src/district-visits.js), follow the streets in the standalone atlas with the same seed and coordinates. [The village tests](../tests/shire-village.test.mjs) compare the street plan to the game, including working doors, broken casements and harvests. [The bridge checks](../tests/shire-bridge.test.mjs) cover the road deck and swimming clearance.

At Goldley, follow Church Lane over the brook. Manor Lane joins it on the east bank beyond the three limestone arches. Elsewhere a pair of lanes may share a crossing and fork on the far side. A through road can also have a side lane on each bank.

**Returning to an earlier map**

Keep the matching game file with your exported save. In **Saved games**, open a local run as a copy. If the old road is underwater, leave **Find a dry bank** checked. Clear it if the original run was in the water and you want to keep swimming. The copy can use the new height of a surviving bridge or look for a safe approach to a moved crossing. Drivers need space for the whole vehicle, including a hitched caravan. If the game cannot find a safe position, reopen the original run with its matching build. [Crossing recovery tests](../tests/crossing-copy.test.mjs) cover these changes.

## Geomorphology

Choose **Postcards → Landforms**, then choose a formation family. Each card resolves an actual survey in the pinned atlas. **Walk here** starts an independent Exploration save at the survey centre. **Fly over** loads a fixed photographic view of that same site. Use H to hide the HUD and N for the atlas. In **Places → Geomorphology** choose a model, compare seeds, rotate the section or place the marker along it. The offline field guide also links to each card and map.

The [catalogue](../assets/formations/visits.json) stores seed and feature ID plus an optional flight camera. It cannot force a site to appear. The build reads every survey from the pinned generator and refuses a mismatch. Surface sections sample the central 70% of the same profile. A passage section follows the walk or shows an incised cross section. Each graph labels its own vertical range. Atlas and 3D inspection give the substrate, cover and process. Bearings run clockwise from north.

The 128 m streaming mesh samples the inherited spline and applies the surveyed floor at 2 m grid vertices. Surface contacts between those points use the actual rendered triangles. This leaves interpolation error near sharp crests. The flight panorama samples the same survey, refining locally to 4 m and interpolating normals through the transition. Only surveys intersecting the sector are sent. Material masks store local drift orientation in 32 directions and cover in eight steps on a metre lattice. The renderer supplies finer grain, ripples and bedding. Those shader details have no separate collision. The field evidence for these process approximations lives in the [atlas guide](../Elsewhere/docs/Geography.md).

### Walking a passage

Try the Halcyon chamber at 47477, −12454. **Walk from entrance** starts on the approach with the camera facing in. The local map traces the walk as a dashed line. Two dark contacts with daylight between them mark the ceiling and the floor in the atlas section. A keyhole passage also has a high relict shelf. A blind granite adit has one entrance. The lava tube has two skylights. These passages are dry.

The [cap mesher](../src/vaults.js) clips the exact [survey triangles](../Elsewhere/src/rock-volume.js) in metre coordinates before subtracting the sector origin. The retaining ground shares the usual two-metre triangles. In the panorama a resolved opening receives the same cap, with the outermost kilometres returning to the upper surface. Portal light falloff and a local fill for the visitor approximate a lamp. Fluting and fine mineral relief are visual. A tapered collision envelope covers the flutes on each dripstone.

The [contact index](../src/rock-space.js) evaluates the same interval for standing, overhead clearance, movement and vertical sight. Oblique views intersect actual triangles in a lazy 8 m index. The ordinary public floor ID remembers when the visitor is under the rock. The [walking tests](../tests/vaults.test.mjs) cross sectors, restore a save, hit a column and check a dedicated room's mesh-free sector against the client. This tests the shared worker contract. It does not measure live Internet latency or multi-user pathfinding.

## Outer Isles

On **Halcyon**, open **N → Places → Outer Isles** to inspect the eight islands. Each [survey](../Elsewhere/src/isles.js) places its land, structures, routes and numbered visits together. The [atlas panel](../Elsewhere/app/isle-panel.js) samples a section through each site. The [3D sectors](../src/isles.js) use the same world coordinates for their ground, water, floors and distant silhouettes. Every island has at least one lay-by.

| Island | Start in Postcards | Try this |
| --- | --- | --- |
| Windward Sound | **The eye of the cape** | Follow the rock span, visit the fish houses and watch the lower crossing flood. |
| Cinder Island | **The notched rim** | Follow the outlet to the sea, then cross the folded basalt west of the crater. |
| Rime Massif | **At the saddle** | Take the pass road past the stream culvert to the avalanche gallery. |
| Ochre Sands | **The date well** | Follow two rills from the well into the rows of palms. |
| High Vine | **Up the incline** | Compare the road grade and stair flights with the F1 funicular. |
| Meridian | **The underground market** | Visit a shop, return to street level and take the steps to M2. |
| Foundry Reach | **Behind the pipe racks** | Trace the sidings from the yard to the works. |
| Reed Vale | **Inside the paddock** | Leave through the yard gate and follow Grange Road to the silos. |

The surface under the player matters. [Roads and stairs](../src/isle-roads.js) follow the survey heights, while [level selection](../src/levels.js) uses the last height to distinguish the street from an underpass or another turn of the same spiral. [Service schedules](../src/monorail.js) run on simulation time. Cabins retain their place along the route when a sector reloads.

To check a change, run the [island traversal tests](../tests/isles.test.mjs) and [transit tests](../tests/island-transit.test.mjs), then open the same named place in the atlas and Postcards. The [geography index](../Elsewhere/docs/Feature-map.md) links each survey to the code and tests in both projects.

## Utilities Way

The [shared district](../Elsewhere/src/utilities.js) chooses a dry roadside parcel, grades the plateau and connects all ten facilities. The [3D adapter](../src/utilities.js) places each asset once using its sector anchor. Tall objects use the same survey for the distant skyline. Read [the tour](Wiki.md#utilities-way) for the two Postcard collections.

## Hydroelectric stations

In **Halcyon**, open **N → Places → Infrastructure → Yorkhead Dam**. From the crest, cross the metal footbridge to the intake, or follow the switchback down to the three-storey turbine hall. Tailrace Walk ends beside the headwall where the water returns to the river. Press **L** for the head and the water levels. The switchyard is fenced.

The [valley survey](../Elsewhere/src/hydropower.js) supplies the reservoir outline and datum, spillway, return channel and station road. The [dam](../src/hydropower.js) carries the player and vehicles above the reservoir. The penstocks supply the same number of generator units inside the hall. Gates, turbines and water levels are fixed. The site has its own local access road and may be isolated from the main road network.

## Brierwood and the W1 waterbus

In **Halcyon**, open **N → Places → Infrastructure** and find the Brierwood polder. Walk from the drainage mill along the dyke and descend to the fields. The surface is 4.3 m below sea level. Use **L** over a plot to see the crop, the ditch that drains it and the lift to the ship canal. The pump house has two machines downstairs and an office floor above.

The canal quarter has 13 bridges. Follow a sloping approach to cross the water, or follow the towpath beneath the span. **M** shows footways, the bridge crossings and the dashed W1 route. Look for stepped gables, shared garden paths and eight moored houseboats. At **Fish Market**, walk up the gangway and across the towpath to the covered stalls.

Stand under a blue landing sign and press **E**. W1 calls at **West Gate → Fish Market → South Basin → Weavers Steps → West Gate**. In Exploration, choose a destination and **Ride W1**. Switch between the chase and bow cameras with **V**, change playback speed with **R**, pause with **Esc** or complete the journey with **Space**. The game keeps your departure checkpoint until arrival. Fast travel uses the same destination, travel time and distance.

The [atlas survey](../Elsewhere/docs/Infrastructure.md) supplies the complete canal network and elevations. Water levels are fixed. The field drains are connected geometrically to the outfall. The pumps and windmill are scenery. The [route tests](../tests/lowlands.test.mjs) check both sides of the bridge decks, the pier approaches, the moving boat and travel across the end of the circuit.

## Brookfield Abbey

In **Halcyon**, open the atlas with **N**, then **Places → Heritage**. Pick **Pilgrim Way** for the full walk, **Pilgrims’ Gate** for the upper court or **Brookfield Hermitage** for the chapel across the cleft. The map (**M**) marks the stone flights in amber. Inspect a tread with **L** to see the elevation, current flight and total ascent.

From the lodge and well it is 615 m to the top end of the gate bridge. Thirteen flights and 975 steps gain 169.4 m. The masonry and wooden guardrails follow the surveyed slope. To keep a steady walking speed the player follows the slope through the middle of the treads. Each turning platform is level, including the outside corners. The ledge descends another 62 steps to the hermitage bridge.

There are six buildings to enter. Open the doors to visit the church, the library, the dormitory, the refectory, the lodge and the hermitage. The bell tower is an exterior landmark. The [atlas survey](../Elsewhere/docs/Heritage.md) provides the source for [the 3D details](../src/abbey.js) and the [walkability tests](../tests/abbey.test.mjs).

## A walk through Hauty

Open **N → Places → Heritage** and choose **Hauty Old Road** in Halcyon. The last residents left in 1969. Walk through the workers’ rows to the register on the green, then past the school and company store. The rail line is derelict. Follow Old Haul Road down to the floor of the clay pit. On the way back, look for the two kilns and the cooling shed with its exposed roof trusses.

Use **M** to see which roofs remain. A broken outline marks a ruin. Step through missing walls or press **E** at a surviving door. Inspect a building with **L** for the year, original use, condition and site history. The abandoned shops have salvage but no traders. A different stone district, such as **Arden**, has cutting beds instead of kilns.

The [site plan](../Elsewhere/src/ghost.js) supplies the street network, doorways, building condition and quarry depth. The [3D renderer](../src/ghost.js) uses the same gaps for masonry and collision. [Movement tests](../tests/ghost.test.mjs) cover the haul road, all approaches, thresholds and the central aisle through the works.

## Freight quays

In **Halcyon**, press **N**, open **Places → Explore → Infrastructure** and choose **Millham Container Port**. Follow the marked walk to customs or travel to **Millham Trader** to see the berth from the crane apron. The local map shows the quay codes. **L** reports the berth's stock, cranes and freight connection. Each berth also has a supply crate beside its sign.

The game reads the atlas's original piers, public entrances, private roads, rail alignment, stack plans and ship manifest. A surveyed deck carries traffic above the water even at a streaming boundary. The hull and cargo have collisions, while the ship, gantries and wagons are stationary. The link below the transfer shed is a mapped freight tunnel. It has no passenger service.

## University grounds

In Halcyon, follow the avenue from Southfield Road to the clock at Northwick University. The covered walks cross the Great Quad. Turn towards building B for the library, or past the lecture theatre to the two halls of residence. Press **M** for building letters and gates. Press **L** at a building to compare walking distances from all four entrances. In **N → Places → Infrastructure**, pick a building and choose a gate to see the path.

The [campus](../Elsewhere/src/university.js) reserves its plot before the streets receive ordinary lots. Its crossings, doors, piers and tower heights feed the [scene](../src/university.js). Lecture seats, bedrooms, bookshelves and laboratories use the same interaction and search systems as the surrounding town. The [tests](../tests/university.test.mjs) sample walkways and the vehicle approach every half metre, including across sector boundaries.

## Shared world data

Elsewhere 3D consumes one revision of [Elsewhere](https://github.com/BarneyChambers/Elsewhere). Building 3D packages that revision's viewer and generator together. Neither project automatically pushes code into the other.

| Concern | Source of truth | What the game adds |
| --- | --- | --- |
| Places | The generator owns settlement boundaries, languages, addresses, roads, businesses, building outlines and stable IDs. | Local signs and fictional chain names, interaction points and furnishing. |
| Architecture | Map tags determine storeys, explicit height, wall material, roof profile and covering. The underlying residential plans live in [architecture.js](../Elsewhere/src/architecture.js). | [City styles](../src/regions.js) choose missing finishes, joinery, windows, colour and trim. Roof equipment, clocks and spires sit above the eaves and add no usable storeys. |
| Elevation | Elsewhere supplies terrain, settlement grades, foundations, split floor plates, door heights and raised gardens. | Roadbed cuts, water banks, contact surfaces and detailed structures use these plans. The mountain regression at Briar-T5MRB6 is in [roadbed.test.mjs](../tests/roadbed.test.mjs). |
| Traffic lights | A signal node marks the controlled intersection. | [Signal placement](../src/signals.js) moves the physical post to the curb while leaving the intersection at its original coordinate. |
| Saves | Elsewhere checks the generator identity when opening portable worlds. | 3D records player progress, equipment and local changes against stable source IDs. |

### Checking an update

Use the [paired checkout commands](../Elsewhere/docs/Elevations.md#keep-the-two-checkouts-aligned) to stage a new pin. Builds check the submodule against the index and any linked source checkout before bundling the atlas. A reviewed, staged candidate can be built before the 3D commit. The release check still requires the committed pin.

1. Run `pnpm atlas:check --remote`. Compare the committed pin, staged pin, local checkout and the upstream default branch. The check also verifies the generator digest without writing it. Omit `--remote` for an offline checkout. A different upstream hash warrants review even when both commits build.
2. Fix changes to shared geometry or generation in Elsewhere first. Review whether IDs move, whether old locations still resolve, and whether [the save reader](../Elsewhere/src/saves.js) accepts the old generator identity. Retain a compatible build or provide and test a migration before changing the pin. A new digest alone cannot migrate a world.
3. Test a candidate pin with both maps, saved routes, towns and old portable files. Run the 3D suite, including [regional buildings](../tests/regions.test.mjs), and compare playable entrances, near meshes and distant silhouettes. Commit the reviewed submodule reference and any adapter changes together. Verify a clean checkout with `pnpm atlas:check` and `pnpm build`.
4. From the independent atlas checkout, run `node tools/publish-pair.mjs` to rehearse both updates. When authorised to release, add `--push`. This sends the exact source commit first, immediately sends the game commit and checks both remote branches. Repeat `node tools/pair.mjs --remote` to detect subsequent drift.

The current atlas assigns ordinary urban offices three to eight levels in [blocks.js](../Elsewhere/src/blocks.js). A true high-rise district needs a coordinated change to its density and floor rules, plus a review of vertical access and visibility in 3D.

## City levels

Use the embedded atlas on `Halcyon` and open **Places → City levels**. The street addresses, station names and structure heights all come from the paired generator.

| Destination | What to try |
| --- | --- |
| 138 Kirkden Street | Open the street door, cross the internal stair and walk through the raised rear door to the garden steps. |
| Wickhaven | Lift A serves the street, underground arcade and suspended railway. Press **E** beside a lift to choose a landing. |
| Wickhaven · Arcade | Walk the gold line between lifts B and C. The short spur under the road leads to D. Shop fronts are scenery. |
| Chapel Way · Upper | Approach from the north-west and drive up the centre ramp in the direction of the arrows. The outer lanes stay on the surface. |

The [shuttle](../src/monorail.js) accelerates, cruises at up to 54 km/h and brakes for each stop. Each car hangs from two contacts on the measured guideway. Overlapping sectors share one shuttle. In Exploration, **Ride S1** starts at the boarding stop and waits for the street ahead to load. Until arrival the save point is the departure platform. The [ride](../src/train-trip.js) and fast travel use the same passenger journey for the elapsed world time, distance and destination. Survival uses the regular transit menu.

At the same XY position, the underground floor, street, upper lane or platform can each be valid. Use `space.ground(p, currentHeight)` for walking and `space.height(p, vehicleHeight)` for tyre contact. Unqualified surface queries remain at street level under a deck. The [interchange tests](../tests/interchange.test.mjs) exercise the platform and arcade paths, saves, both travel directions and a car crossing sector seams.

## Slots and gorges

Open **Postcards → Canyons**. In Halcyon, Niederstadt Narrows has a winding dry stream bed, a hiking path and 63 metres of sandstone above the central floor. At Banyu Raya Gorge, the high rim stands 291 metres above a 53-metre-wide river. Use the three starts at each site to compare the floor, shelf and rim.

The [atlas](../Elsewhere/src/canyons.js) supplies the cross-section, the course of each wash and the original river levels. The [walking grid](../src/relief.js) keeps the trail open where steep rock shares a triangle with the sand. The [walls](../src/canyons.js) follow the same world coordinates across tile edges. Check the [dry route and water levels](../tests/canyon-ground.test.mjs) and [wall geometry](../tests/canyons.test.mjs) after changing either surface.

## Limestone karst

Open **N → Places → Landforms** on `Halcyon`. Select **Brookfield Pinnacle** for the river section, or **Swallow hole** to see Brookfield Beck enter the limestone. **Travel here** takes you to the selected spot. The mouths are in the water. Select a bank to approach on foot.

The game uses the [atlas catchment](../Elsewhere/docs/Landforms.md) for both the near terrain and the horizon. Towers retain their fluted walls, scrub or woodland on top, and dry ground over the flooded reach. A fine mesh follows the open bed even where the water crosses between sectors. The dark recesses end at the rock face. The submerged passage is visible in section and on the map, with no traversable interior.

Use the local map to distinguish open water from the dashed underground line. Inspect a spring or a sink for its stream length, total fall and distance underground. The [karst tests](../tests/karst.test.mjs) compare collision, water, the river survey and distant summit heights at the same coordinates.

## River deltas and barrier islands

In **N → Places → Landforms**, visit **Brierwood Delta** on `Halcyon`. Follow one of the six channels down to the lagoon, then pick **Brierwood Sands 2** to start on dry sand. A lower strip of beach and driftwood lies on either side of the marram grass. Across the water, reeds and low scrub mark the salt marshes. Use **M** for a local plan or inspect a channel to see its length and share of the flow.

The [same survey](../Elsewhere/docs/Landforms.md#river-deltas-and-barrier-islands) feeds the atlas, sector water mask and distant terrain. The water is held at mean sea level. High and low tides do not change the shoreline. [Coastal tests](../tests/sediment.test.mjs) compare the wet and dry sides, island heights, sector seams and aerial silhouettes with the atlas.

## Recognising a city

[Regions](../src/regions.js) uses the parent settlement that owns each address. Its language, climate, elevation, size and port status select one family for the city. Crossing a streaming tile or changing camera elevation cannot reroll it. Rural buildings outside settlement IDs use a stable local cell. Heritage structures, religious buildings, workshops and industrial yards keep their specialised geometry.

| Family | Street cues | Postcard |
| --- | --- | --- |
| Concrete avenues | Precast panels, repeating window surrounds and roof equipment | Blue hour |
| Stone arcades | Cut stone, deep trim and iron balconies | Cut stone |
| Lantern streets | Projecting illuminated signs, shop lettering and street cables | Neon rain |
| Painted galleries | Shaded verandas, painted supports and suspended trade signs | Tea lane |
| Glass towers | Blue and gold fins, glazed offices and shaped crowns | Glass towers |
| Tiled terraces | Ceramic friezes, patterned paving and civic clock faces | Blue tiles |
| Walled courtyards | Perforated screens, deep openings and wind towers | Winter sun |
| Garden verandas | Overhangs, timber trim and tropical planting | Morning bread |
| Timber gables | Painted boards, carved eaves and projecting trim | Timber row |
| Brick rows | Masonry surrounds, lintels and contrasting shopfronts | Copper Kettle |

A building's ID controls the trim, window surrounds, columns, balconies and entrances available inside the selected family. To measure repetition, the regional test uses 1,024 four-storey facades in each family with the same 12 m frontage and window grid. It hashes vertex positions rounded to 5 cm, ignoring paint, textures, signs and lighting. Counts describe different procedural arrangements. They do not count unique handmade buildings or interior plans.

## Coordinate contract

- One Elsewhere metre is one game unit. The original `[east, south]` becomes `[x, z]`. Vertical position is `y`. The GPU receives rebased coordinates near the camera so buildings keep their visible detail millions of metres from the origin.
- A tile is 128 m across. Neighbours share a query with an overlap. Lines and large polygons are clipped for the local index, including their holes. Source identifiers and tags remain attached in [mapRecords](../src/tiles.js). A single sector owns each building and placed prop.
- Balanced and High add [a distant landscape](../src/panorama.js) after the worker has loaded the playable sectors. It samples the same terrain out to 5.3 km, with a coarser view of building footprints and courtyards out to 1.18 km. Weather limits visibility. The distant mesh supplies a backdrop and never participates in collision.
- The 2D map supplies horizontal geometry. [Relief](../src/relief.js) smooths the elevation field around towns, grades foundations and interpolates a 2 m surface grid. This changes local heights. The inspector includes the raw terrain reading. Street widths without a source width, heights without a source height, facade details, internal layouts, vegetation density, wrecks, loot and population are interpretations.
- An independent start roll picks a generated settlement and a street. An explicit view link supplies the position instead. The game looks for nearby clear ground if a point is blocked. Returning to an existing survivor restores the saved location.
- **M** draws the local map, lets you set a waypoint and uses Elsewhere routing. **L** inspects coordinates and source metadata. **N** opens the original atlas at the survivor. Atlas actions let you move between the 2D and 3D views.

## What becomes physical

| Source feature | In the playable scene |
| --- | --- |
| Buildings, addresses, entrances and businesses | Extruded footprints, roofs, storeys, street numbers, signage, doors and furnishings selected from building and business tags. Where a stairwell fits, upper floors have windows, furniture, loot and collision. |
| Roads, footpaths, junctions, tracks and bridges | Source alignments, road masks, lane markings, crossings and roadside furniture. Bridge corridors allow passage across water. |
| Rail, transit and ferries | Rails, station lockers, shelters, signed metro entrances and boats at served ferry terminals. Travel follows the generated line and station identities. |
| Aerodromes | Runways, taxiways, aprons, terminal buildings, gates and parked aircraft at selected stands. |
| Water, rivers, coast and wetland | Water masks, shores, swimming, fishing and water collection. Bridge and pier footprints override swimming. |
| Natural cover, farms, gardens and woodland | Ground materials, grasses, trees, scrub, rocks, planted rows and foraging. |
| Recreation and landmarks | Sports pitches, playground equipment, benches, fountains, piers, lighthouses, cranes, towers, monumental structures and public art. |
| Place names, boundaries, tenure, access, language and route metadata | Map labels, local inspection, atlas layers and searches. Many attributes describe the geography and have no separate mesh. |

The [upstream inventory](../Elsewhere/docs/feature-inventory.json) is a set of sampled key and value pairs. A feature may have several tags. The [worker](../src/worker.js) and [inspector](../src/inspection.js) use the generator directly so metadata can be inspected even if a tag has no bespoke 3D object. The game does not simulate every transport service or access restriction. Terrain and water use a heightfield, so stacked tunnels and elevated decks are approximations. Building interiors are generated additions.

## Entering buildings

On a surveyed uphill plot, [the hillside builder](../src/hillside.js) places two independently furnished wings in the same footprint. One central flight joins the lower and upper rooms. A second flight climbs from the rear door to a planted garden with a stone retaining wall. The collision surfaces cross sector boundaries, but one sector owns the geometry. [The walking test](../tests/hillside.test.mjs) opens both doors, walks in both directions and checks the ground against the source plan.

The [stairs generator](../src/stairs.js) tests both flights and the landing against the footprint, including holes, entrance clearance and room height. It preserves the building boundary. A single-storey building, an unusually tight footprint or a building outside the supported height range can have only a playable ground floor. Furnishings on each upper level are generated on demand with stable identifiers. The same desk stays empty after looting it, leaving and coming back.

The [pursuit model](../src/floor-path.js) shares navigation across all infected heading to the same landing. Floors block line of sight and hits. The [stair tests](../tests/stairs.test.mjs) check interrupted climbs, saves, floor separation and pursuit.

## Transit

The [departures worker](../src/transit.js) resolves a metro station from its street entrance, finds the actual line in Elsewhere's city network and measures distances along its polyline. Coastal and regional rail follow their generated links. Conventional ferries run between their mapped terminals. Tickets use simulated journey times. Passenger travel advances time and loads the destination sector at the mapped platform, entrance or terminal. Exploration offers continuous journeys on the suspended train with **Ride S1** and around the canal quarter with **Ride W1**.

Try an [M2 street entrance](http://localhost:4173/#seed=Ember-Field&x=2114.5511822&y=15334.3021332&z=17), [regional platform](http://localhost:4173/#seed=Ember-Field&x=-61810.7529003&y=-120320.8400035&z=17) or [ferry terminal](http://localhost:4173/#seed=Ember-Field&x=212480.5938464&y=-146300.2535077&z=17). Use **E** to see departures. On the local map, cyan markers indicate the stations.

![Hiker on the ferry pier on the Ember-Field seed](screens/ferry.jpg)

## Folds, faults and exposed strata

The tectonic Postcards show a cross-section normal to regional strike.
The red line traces a marker bed. The atlas supplies contact elevations,
erosion depth and the sediment cover. These contacts represent a relative
stratigraphy without absolute dates. A loose apron and parallel outcrops
share their host rock with nearby arches and caverns.

The [terrain adapter](../src/geomorphology.js) packs the exposed fraction
and geological pigment into unused material channels. It preserves the
underlying land colour and road, rail and water masks. A flight uses the
same fractions in eight steps. Dry structural ground uses codes 211 to
254 for the position between displaced contacts. Water at those codes
still carries depth. The horizon stores a matching phase in the low
two bits of each colour channel. The shaders interpolate the two components
of a unit vector so adjacent beds meet cleanly where the phase wraps.
The grass renderer thins out tufts where the exposed fraction is high. [Sector tests](../tests/structures.test.mjs)
exercise the reference sections, worker handoff, contacts and vegetation.
The detailed roof remains a separate solid above a walkable floor.

## Mass movement

Open **Postcards → Landforms → Slopes and weathering**. The section shows the
reconstructed slope as a dashed line. Red areas lost material and green
areas received it. Walk from the crown for a view along the displacement
or fly above the whole site. Site inspection reports the source volume,
bulking factor, mean travel, loss of elevation and local sediment thickness.

The [adapter](../src/geomorphology.js) uses the same exposure field to thin
vegetation and colour the apron. [Fallen blocks](../src/talus.js) come from
the atlas survey. Each block belongs to the sector containing its centre.
The visible radius and orientation follow the source record. The existing
obstacle system approximates each substantial irregular block by an inner
collision cylinder. Small chips have no individual collision. The [shared
surface assertions](../tests/form-surface.mjs) and [slope tests](../tests/mass-movement.test.mjs)
cover packet transfer, ownership, traversal and replay.

## Checking a seed

1. Use **New game** with the seed and select **Exploration**. At a road junction open **L** and note the east and south coordinates.
2. Open **N** and inspect that junction at street scale. Compare names, road bearings, building footprints and water. Use the atlas to pick a different place, then return to the 3D scene.
3. Export the game via **Esc → Export save**. Use **New game → Load file** to restore it. Opening a 2D-only world save starts Exploration at its saved camera.
4. Run `node --test tests/world.test.mjs` to check generator alignment, repeated seeds, seams, portals and placement. [Gameplay tests](../tests/gameplay.test.mjs) exercise native save-file round trips.

## Land between landmarks

Open **Ember-Field** at east 4,502 and south −41,656 for a rolling grassland road. On **Viridian** use east −39,848 and south 40,058 for a cut on the N11. The inspector reports the slope, fall line and local hillside position sampled by the [pinned generator](../Elsewhere/src/countryside.js). Natural ground refers to the terrain level before road and building work. On a surveyed road the inspector also gives finished elevation, distance from the centreline and cut or fill depth. A driver's tyres use the road surface.

Both the distant terrain and the 128 m sectors inherit the same filtered divides from the atlas. A regional road may have a surveyed vertical alignment through a rise. The [roadbed](../src/roadbed.js) uses the [shared earthwork survey](../Elsewhere/src/road-verge.js) for shoulders, toe drains and banks. The width grows with depth. The [horizon](../src/panorama.js) carries that alignment through the near mesh boundary and fades it out between 828 and 1,088 m from the panorama origin. Unsurveyed streets retain their local bench. [Surface cover](../src/ground-cover.js) exposes soil on new banks and rock in the deeper cuttings before selecting vegetation. [Farm fields](../src/ground.js) end at disturbed ground. [Roots](../src/flora.js) avoid loose earth and the drains in both the local and distant view. Pavement, water and snow retain their existing channels. The signed depth is temporary and adds no new packet or texture format.

[Driving and streaming checks](../tests/countryside.test.mjs) cover four seeds, a real N11 traverse, clipping on either side of a shared sector edge, suspension and surface contact. Try the deep cut at east −34,638 m and south −41,545 m in **Halcyon**. In **Ember-Field** at east 49,415 m and south −37,260 m the road leads to an unmodified river bridge. Local tracks and short urban streets do not gain a separate design grade.

## Reading a roadside

Inspect the west side of east −34,624 m and south −41,564 m in **Halcyon**.
A drift carried along the cut extends over the sector boundary. In town,
look upstream of the drain grates, against wind-facing walls and downwind
of trees. The [leaf piles](../src/street-debris.js) follow each world's
prevailing wind. Their dark lower layers stay put as weather fronts pass.

In **Salt-1XQQGTC**, walk east through Gables from east 2,240,051 m and
south 446,735 m in Horde. Follow two rubber streaks to the rear wheels of
the abandoned vehicle on your left. The torn case, packing slips and
flattened grass mark where it went off line. The boot remains searchable.
The fragments add no solid obstacles. Explore clears
this incident with the abandoned car.

Run `pnpm test tests/street-debris.test.mjs tests/countryside.test.mjs`
to check the two sites, including a chase past the wreck.

## Comparing windows from the street

In **Hollow-18PWFT0**, look at the curtains near east −3,720,909 m
and south 8,772,714 m. Then walk southwest to the blinds by east
−3,720,974 m and south 8,772,793 m. Different windows in one home
share cloth and upkeep. The draw of the curtain, height of a blind
and missing slats can vary between rooms. A broken pane leaves the
centre clear in the interior.

The [household window details](../src/window-dressing.js) use the same
window locations as the floor plan. Some ground-floor panes sit inside
the wall with a return on every edge. Run
`pnpm test tests/window-dressing.test.mjs tests/plots.test.mjs` for
the study parcels, street survey and colour checks.

Near east −3,720,922 m and south 8,772,688 m, follow the [downpipe](../src/wall-rain.js)
to the darker foot of the wall. The shoe follows the slope of the yard.
Rain barrels catch the outlet where present. A house raised on posts
has no continuous stained foundation. Eight metres west, low shrubs
grow around the fence posts. The shrubs stay rooted if the fence breaks.
The survey checks the full spread of the branches against access paths.

## Continuing Terra Omnia

Use the [handoff in the pinned atlas](../Elsewhere/docs/geomorphology/Handoff.md) for the outstanding terrain work, paired checks and exact sites to revisit from the road and on foot.
