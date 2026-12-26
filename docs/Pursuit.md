# Reproducing a blocked pursuit

## Listening for a change in pursuit

Nearby infected murmur when they begin investigating a sound or turn towards a lure. Break sight and move quietly away from that point. A sharper call means a survivor was seen, including after a search. A lower pack call means another infected heard the caller. The listener checks where the voice came from. Each listener needs its own sighting to spread the alert. A threatened lunge takes priority over these sounds.

Warning captions describe the change and use the direction the call came from. The calls use the normal wall and distance attenuation. Direct co-op snapshots and dedicated updates can carry one recent call from the simulation seat. It expires in 350 ms and is never part of a checkpoint.

## Why a survivor was detected

Start with the observer's trace and the first tick that changed its target. A clear ray alone cannot explain an alert.

1. In Survival, an uncertain shape draws a glance. The observer samples the same person again to confirm the sighting. Distance, angle, light, stance, movement, rain and partial cover affect the time required. Losing the ray breaks the interval. Time behind cover contributes no recognition. At close range a clearly exposed person can be recognised immediately.
2. Sound can move a listener before recognition. A step around a doorway can be heard at the opening. The first listener checks just beyond that threshold if it is still open and the floor is clear. When the direct path crosses masonry, a muffled step can lead the listener to the wall. Three consistent steps can suggest a direction for a short search. Another infected's warning points to the caller. Each listener has to confirm the survivor independently.
3. On losing sight, compare the target against the last observation. Repeat with the silent, hidden survivor moving the opposite way. A search can carry on past a corner, but the two paths should agree until there is fresh evidence. Check for delayed impacts, engines, moving companions and cues from other seats before reporting a leak.
4. At a blockage, check the remembered door, nearby walls, the two legs of a corner search and the next stair waypoint. In a crowd, check the crossing paths and the rail as well as the route. Doorways, boards, water and other bodies can prevent progress even when the route is finite.
5. For a disputed hit, compare the start, plant and contact frames. The runner can carry forward speed earned before the swing. The arm has to reach the target on the contact frame. A sidestep during the planted part can escape, and an intervening wall blocks contact.

Horde starts its waves with a rally point and uses its established direct pursuit rules. Use Survival actors for stealth checks. The full outfits encoded as 48, 49 and 60 reduce incoming damage to a fifth. This changes durability only.

For a focused reproduction, run `pnpm test tests/infected-attention.test.mjs tests/infected-hearing.test.mjs tests/infected-search.test.mjs tests/infected-steering.test.mjs tests/infected-commitment.test.mjs tests/night-watch.test.mjs`. The fixtures include mirrored corners, simultaneous listeners, interrupted sightings, shared games, saved chases and variable update rates.

## Gate fixture

Run these commands at the game root with the paired Atlas checkout. The tools run a local simulation and need no browser. Use a new filename for each recording. Existing files are protected.

```sh
node tools/pursuit-gate.mjs --save gate.json
node tools/pursuit-gate.mjs --replay gate.json
pnpm test tests/pursuit-trace.test.mjs
```

The fixture places one infected six metres from a stationary target in Yard. The gate is initially boarded. Two seconds later it opens 1.35 m to the right of the direct line, with a 1.12 m gap. Each reading covers one 30 Hz simulation tick. Replaying reads the fixture choices from the report and computes a new trajectory through the current simulation.

Before the doorway fix, the pursuer oscillated between roughly `[1, -4]` and `[1, -3.87]` for over four seconds after the gate opened. The field had a five-cell route and the collision timer was zero. The projected doorway centre and the shorter approach now lead through the opening. The regression also rotates the wall, changes the gap and checks for clipping on every tick.

## Crowd route

`node tools/pursuit-route.mjs queue/130` prints JSON for a repeatable 250-actor queue. Omit the ID for a smaller report, or use `pnpm test tests/pursuit-route.test.mjs` to check every crossing. Concourse is a controlled simulation fixture with a street bend, a 4.4 m gate, a footbridge and a straight flight to an upper landing. The gate closes one second in and reopens at six seconds. The water mask, stair barriers, upper floor, shared field, vision, actor speeds and contact cooldown use game code.

The target stands still. Each accepted bite records first contact and removes that pursuer from the queue, keeping the target alive and freeing the front row. The report gives elapsed seconds for each crossing, distance to the goal, travelled metres, pursuit ticks, peak speed, collision timer and longest pause for every ID. A long stationary queue is possible while the front row waits through attack recovery. The test fails if an actor disappears, jumps, crosses an obstruction, attacks through a floor or fails to reach the target. This fixture measures traversal and attack eligibility. It cannot establish a frame budget or predict survival time.

## Follow another actor

Import `PursuitTrace` from `tools/pursuit-trace.mjs` in a local diagnostic. Create `const trace = new PursuitTrace(id)` once and call `trace.sample(game)` immediately after each simulation step. For a dedicated world, use the seat running the selected actor. The report is a detached observation of that game. It contains no saved world or inputs. Only the bundled gate fixture includes everything required for a replay.

Use `trace.report()` to get the seed, nonce, mode, selected ID, dropped sample count and most recent 1,800 readings. The optional second constructor argument sets a capacity from 1 to 18,000. An absent actor is marked explicitly. Tracing lives in the development tools and adds no fields to a save.

- `target` shows the active clue, its point and floor. It can differ from the survivor's current location. Intermediate steering points such as stair treads do not change this clue.
- `visible` is the last sampled perception result. `clear` is an immediate geometric eye ray. Darkness, effects and the sensing interval can make them differ.
- `focus` records the last unconfirmed shape, its floor, age in seconds and recognition progress between zero and one. `glance` gives the bearing in radians and time before stepping. `yaw` tracks body orientation.
- `seenAgo` measures seconds since the current visual clue was acquired. `heard` describes a sound and the point the listener could place. `stride` estimates a short continuation in metres per second from repeated clear footsteps. `door` records a door on the lost sight line. `peek` is the proposed second leg around a blind corner. The controller checks that leg again on arrival.
- `paneAgo` measures time since a confirmed view through a shop window. The glass still blocks contact. `runMetres` measures the distance spent on a night sprint, falling again as the runner slows. Top speed starts to taper after 80 m and reaches the ordinary pursuit pace at 140 m.
- `swing` gives the attempt number, phase, forward speed carried into a moving strike and seconds remaining to the contact key. The shoulders follow during `track`, hold their bearing through `plant` and `rake`, then turn again in `recover`. A change from positive to nonpositive time marks the reach check. Cover, height, direction, distance, guarding and damage cooldowns can still prevent injury.
- `path.cost` counts remaining grid links, one metre on streets or 0.6 m in stations. A null cost has no usable reading for this clue and floor. Check `path.kind` before inferring that a target is unreachable. `blocked` lists nearby wall or unsupported cells in world metres.
- `stuck` is the controller's collision timer. `stalled` tracks simulation seconds within 35 cm of a pursuit sample, even during a shuffle. An attack, a changed grid, a new clue or movement clears it. `reachableStall` flags a second without progress while a finite path cost exists. Confirm the cause from blocked cells and nearby actors before concluding there is a pathfinding fault.
