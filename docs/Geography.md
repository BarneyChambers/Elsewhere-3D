# From Elsewhere to the street

The Git submodule pins the generator and the viewer together. [Land.generate](../src/tiles.js) asks the original `World` for zoom-19 features. The native atlas is bundled with the game. It contains the original search, layer controls, routing, inspection, elevation, styles, world file handling and export tools.

## Coordinate contract

- One Elsewhere metre is one game unit. The original `[east, south]` becomes `[x, z]`. Vertical position is `y`. The GPU receives rebased coordinates near the camera so buildings keep their visible detail millions of metres from the origin.
- A tile is 128 m across. Neighbours share a query with an overlap. Lines and large polygons are clipped for the local index, including their holes. Source identifiers and tags remain attached in [mapRecords](../src/tiles.js). A single sector owns each building and placed prop.
- The 2D map supplies horizontal geometry. [Relief](../src/relief.js) smooths the elevation field around towns, grades foundations and interpolates a 2 m surface grid. This changes local heights. The inspector includes the raw terrain reading. Street widths without a source width, heights without a source height, facade details, internal layouts, vegetation density, wrecks, loot and population are interpretations.
- An independent start roll picks a generated settlement and a street. An explicit view link supplies the position instead. The game looks for nearby clear ground if a point is blocked. Returning to an existing survivor restores the saved location.
- **M** draws the local map, lets you set a waypoint and uses Elsewhere routing. **L** inspects coordinates and source metadata. **N** opens the original atlas at the survivor. Atlas actions let you move between the 2D and 3D views.

## What becomes physical

| Source feature | In the playable scene |
| --- | --- |
| Buildings, addresses, entrances and businesses | Extruded footprints, roofs, storey bands, street numbers, signage, ground-floor doors and furnishings selected from building and business tags. Upper windows are architectural detail. |
| Roads, footpaths, junctions, tracks and bridges | Source alignments, road masks, lane markings, crossings and roadside furniture. Bridge corridors allow passage across water. |
| Rail, transit and ferries | Rails, stop and station details, source lines on the map and station loot. |
| Aerodromes | Runways, taxiways, aprons, terminal buildings, gates and parked aircraft at selected stands. |
| Water, rivers, coast and wetland | Water masks, shores, swimming, fishing and water collection. Bridge and pier footprints override swimming. |
| Natural cover, farms, gardens and woodland | Ground materials, grasses, trees, scrub, rocks, planted rows and foraging. |
| Recreation and landmarks | Sports pitches, playground equipment, benches, fountains, piers, lighthouses, cranes, towers, monumental structures and public art. |
| Place names, boundaries, tenure, access, language and route metadata | Map labels, local inspection, atlas layers and searches. Many attributes describe the geography and have no separate mesh. |

The [upstream inventory](../Elsewhere/docs/feature-inventory.json) is a set of sampled key and value pairs. A feature may have several tags. The [worker](../src/worker.js) and [inspector](../src/inspection.js) use the generator directly so metadata can be inspected even if a tag has no bespoke 3D object. The game does not simulate every transport service or access restriction. Terrain and water use a heightfield, so stacked tunnels and elevated decks are approximations. Building interiors are generated additions.

## Checking a seed

1. Use **New game** with the seed and select **Exploration**. At a road junction open **L** and note the east and south coordinates.
2. Open **N** and inspect that junction at street scale. Compare names, road bearings, building footprints and water. Use the atlas to pick a different place, then return to the 3D scene.
3. Export the game via **Esc → Export save**. Use **New game → Load file** to restore it. Opening a 2D-only world save starts Exploration at its saved camera.
4. Run `node --test tests/world.test.mjs` to check generator alignment, repeated seeds, seams, portals and placement. [Gameplay tests](../tests/gameplay.test.mjs) exercise native save-file round trips.
