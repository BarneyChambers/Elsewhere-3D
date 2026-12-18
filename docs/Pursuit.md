# Reproducing a blocked pursuit

## Listening for a change in pursuit

Nearby infected murmur when they begin investigating a sound or turn towards a lure. Break sight and move quietly away from that point. A sharper call means a survivor was seen, including after a search. A lower pack call means another infected took up the alert. A single report gives neighbours the reported location. Each needs its own sighting to spread it further. A threatened lunge takes priority over these sounds.

Warning captions describe the change and use the direction the call came from. The calls use the normal wall and distance attenuation. Direct co-op snapshots and dedicated updates can carry one recent call from the simulation seat. It expires in 350 ms and is never part of a checkpoint.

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
- `path.cost` counts remaining grid links, one metre on streets or 0.6 m in stations. A null cost has no usable reading for this clue and floor. Check `path.kind` before inferring that a target is unreachable. `blocked` lists nearby wall or unsupported cells in world metres.
- `stuck` is the controller's collision timer. `stalled` tracks simulation seconds within 35 cm of a pursuit sample, even during a shuffle. An attack, a changed grid, a new clue or movement clears it. `reachableStall` flags a second without progress while a finite path cost exists. Confirm the cause from blocked cells and nearby actors before concluding there is a pathfinding fault.
