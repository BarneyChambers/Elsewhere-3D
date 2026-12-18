# Read a district offline

The [district client](../src/district.js) runs on a pair of exported files. It has no imports. You can search a district, inspect a building or play a drive even if you have closed Elsewhere and disconnected from the network.

## Take four districts with you

Run these commands from the 3D project with its paired Atlas checkout. The survey creates a new directory. Choose a fresh name if you have kept an earlier survey.

```sh
node Elsewhere/tools/district-survey.mjs dist/districts
python Elsewhere/tools/district-check.py --corpus --controls dist/districts
node tools/district-replay.mjs --corpus dist/districts
node tools/district-viewer.mjs dist/districts dist/Districts.html
```

Open **dist/Districts.html** offline. The file contains a town centre in Halcyon, a 200 × 160 metre crop, motorway slip roads and a waterfall in Jacaranda. To pack a different selection, add district names from the survey to the final command, such as `07-port 08-village 09-coast 10-station`.

- Choose **Play trip**. The marker follows the time assigned to each section of road. Drag the progress slider to pause at any junction. Choose a road section to inspect its tags and jump to its start. A named road may have several sections.
- Select **A Start** or **B End**, then choose a point within 60 metres of a ground-level road. One-way streets, prohibited turns and the edge of the district can make a destination unreachable.
- Select **Inspect**, then a feature on the map. Search by name, tag or exact ID to inspect overlapping features. **Start here** and **End here** use a road near the selected point. Search results use the middle vertex of the exported geometry.
- Zoom in and drag, or focus the map and use the arrow keys, Shift for larger steps, Enter to select, plus or minus to zoom and Escape to see the entire district.
- **Reset trip** restores the exported endpoints. The waterfall district has no roads. Use search or the map to explore its features.

## Work with the data

Call `openDistrict(world, streets)` with the parsed contents of `world.json` and `streets.json`. Both files must agree on the seed, generator, version and bounds. Positions are pairs of metres, increasing east and south.

| Question | Method |
| --- | --- |
| Which feature has this ID? | `client.feature(id)` |
| What is near this position? | `client.at([x, y], radius)`, including polygon holes |
| How can I drive between two positions? | `client.route([x, y], [u, v], maxSnap)` |

A missing feature or disconnected trip returns `null`. Each trip includes the ordered path, road IDs, distance, driving time, endpoint adjustments and timed legs. The reader finds the shortest legal route by distance. It keeps incoming roads distinct at junctions with turn restrictions. A cut boundary can end a street mid-block. No path continues outside the crop.

To answer a single question from a terminal, use `node tools/district-replay.mjs --feature DIRECTORY ID` or `node tools/district-replay.mjs --route DIRECTORY x y u v`.

## How the check works

The Atlas survey exports native game data, geographic JSON, OSM XML and a directed street graph for 20 fixed windows. The independent Python reader checks file digests, identifiers, links, coordinates, ring order and street directions. After the digest check, it deliberately damages the parsed data in nine ways. Each example must fail for the expected structural reason.

The [replay](../tools/district-replay.mjs) reads only the data files and survey requests. For each journey it compares the road sequence and every coordinate, then distance and travel time. It also checks a feature by ID in each window and expects no drive through the roadless waterfall. The map packer drops all expected paths, times and feature answers. Its browser client recomputes each journey from the two endpoints.

These are synthetic districts. Keep them separate from real-world map databases.
