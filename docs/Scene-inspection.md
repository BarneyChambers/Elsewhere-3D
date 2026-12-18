# Reproduce a procedural scene

The inspector reopens one frozen view in a matching [game and atlas checkout](Tools.md). It has no server or sign-in step.

## Try a known example

```sh
pnpm scene --sample
pnpm scene:check "dist/Scene example.json"
```

Open **dist/Scene inspector.html**. The sample builds a synthetic observation on the current generator, captures it, then generates the same sector again from the compact JSON. It includes one synthetic lookout and a 3 by 3 set of contact probes. **Save scene JSON** exports the compact input again. Keep this file to repeat a check after a change. Running `--sample` creates a new fixture for the checkout you run it in.

## Capture a local test

1. Run `pnpm build`. Open **dist/Elsewhere 3D.html** with `?capture=off&inspect=on` before any `#` fragment. Use a synthetic seed, a fresh profile and a solo run.
2. Move to the issue and pause. Open **Settings → Browser & diagnostics → Scene inspection**. The option is hidden during play, on the title screen and in multiplayer.
3. Choose **Preview scene**. Read the JSON before sharing. It contains the exact seed, location, world revisions, camera, clock, local doors, nearby moving collision faces and infected state. It omits player notes, inventory, account details and invitations. The ordinary support report stays separate.
4. Choose **Save scene** to download **Elsewhere-scene.json**. Keep the matching game and atlas revisions alongside the capture.
5. Run the following commands with the actual file path.

```sh
pnpm scene "Elsewhere-scene.json"
pnpm scene:check "Elsewhere-scene.json"
```

The first command creates **dist/Scene inspector.html** even when readings have changed. The second writes no page and exits unsuccessfully on a changed reading, invalid input or generator mismatch. A mismatched generator also prevents opening the report. Use the matching revision to restore the original geography. For a deliberate generator change, create and review a fresh fixture.

## Read the scene

The plan covers 80 m around the player, north up. Source outlines come from the atlas at zoom 19. Toggle terrain, water, tile boundaries, collision faces, the camera cone, probes and infected independently. Pale faces lie outside the player’s standing height. The camera inset projects the same faces, original outlines and captured infected using the stored lens, quaternion and render origin. It is a wireframe and surfaces can show through one another.

Click a point or focus the plan and move with the arrows. **Shift** moves 5 m at a time. Use **+**, **−** and **Home** for zoom and reset. Read the tile key, sampled terrain and floor, water, standing contact and nearest source and collider. Select an infected character to see its sight, memory, current search point, alert, speed and attack. The arrow shows the player. Small squares mark the original probe locations.

**Compare the captured probes** checks terrain height, walkable floor, water and standing contact in both frames. The 1 m map samples are for inspection. The regression check uses the exact captured coordinates and unrounded readings. **Exact coordinates, clock and revisions** includes the game minutes, simulation seconds, nonce and generator ID. The lens origin is horizontal. Its coordinates are in east, south order and the camera’s local position is east, up, south.

## Limits and tests

A compact report is limited to 192 KiB. It keeps the closest 40 infected in the plan, up to 128 nearby moving collision faces, local door positions and up to nine loaded sectors. Counts show what was omitted. Blank cells were outside the loaded tiles. Generated solids are rebuilt from source. Broken objects, moving decks and other edits to the world can produce differences. The report cannot resume a survivor or continue the simulation.

Run `node --test tests/scene-report.test.mjs` for the small seam, input and camera fixtures. With Playwright available to Node, `pnpm review:scene` exercises the packaged game and inspector in an isolated offline profile. The walkthrough compares the live and regenerated probes, original and exported bytes, and keyboard and narrow viewport behavior. Evidence goes under **dist/review** or the directory named by `ELSEWHERE_REVIEW`.
