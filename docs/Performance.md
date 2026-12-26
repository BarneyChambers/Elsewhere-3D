# Measuring performance in Elsewhere 3D

Run **node tools/scene-survey.mjs** to replay a nine-sector area at 16 sites and three quality levels, then reverse sector order. It checks nearby scenery and direction signs and emits JSON. The CPU replay includes every room fitting. Use the offline benchmark for actual frame timing.

In a timing export, **budgets.omissions** reports peak counts and affected frames for each limit. Signs are counted across loaded sectors. **directions** is the wayfinding subset. **assembling** counts vehicles waiting for a model. **nearScenery**, **nearVehicles** and **nearInfected** flag interactive or close-range losses. A shadow cell can reject multiple records from the same vehicle. Debris reports skipped sites separately from skipped fragments. Empty categories are absent. Check the per-frame counts before drawing conclusions about individual objects.

Run **pnpm review:recovery** after building the offline game. It interrupts the preview, street, atlas travel, photo mode and Horde using a separate browser profile. Compare the context event and ready times in recovery.json. The overlay stays visible while programs relink. The first valid frame must survive presentation before the destination replaces the previous checkpoint. A second loss invalidates the earlier work. A failed arrival leaves the last saved game available.

Before releasing control the game warms the survivor shader and each relevant outfit distance. Explore skips infected outfits, and Horde skips the street population. This shares the same materials as the first worker deliveries. The browser can also paint the hotbar and gauges under the loading artwork during the first frame. The HUD remains inert until control returns. Include the time from start to control in cold-load comparisons. A warm frame rate alone can miss a long first shader link.

A WebGL reset invalidates the prepared programs even in the menu. During play the current view rebuilds them before resuming. During loading the first sector or the first complete frame prepares them when the world is ready. A second reset invalidates any unfinished compile. Only a fully presented frame can complete the arrival and save it.

Three keeps disposal listeners on previously uploaded objects. On context loss the game releases those bindings for the world, hidden vehicles, detached characters, studio previews and render targets. It retains the source data and the visibility indices. The first new draw uploads them again. When testing more than one reset, also trigger a vehicle batch resize and return to the menu. A stale listener may attempt to delete a buffer from an earlier context long after drawing has resumed.

## Play time and interruptions

The [play clock](../src/play-clock.js) measures elapsed time between animation frames. The performance display keeps the full gap. A foreground frame advances at most 82 ms of play. The clock divides that time evenly into steps no longer than 1/35 s. At 30 Hz it normally takes two steps per frame. At 60 and 120 Hz it takes one. A 500 ms stall advances three steps of about 27.33 ms each and discards the remaining 418 ms immediately. The next frame has no catch-up work.

The game samples controls once per frame. A tap, shove or jump reaches only the first simulation step. Holding the handbrake remains continuous. A panel opening mid-frame stops the remaining steps. Losing focus, hiding, freezing, leaving the page or losing graphics pauses ordinary local play, releases the pointer and clears held inputs, aiming and queued attacks. A swing already in progress can finish when play continues. Returning to the foreground can restore audio. Resuming play resets the clock. Dedicated clients send a stop even if the browser supplies no further frames. The server can still advance its world. Benchmark interruptions mark the trial unsuitable for comparison.

Run `pnpm test tests/play-clock.test.mjs` for the [minute replays](../tests/play-clock.test.mjs). Each includes a half-second stall and four seconds paused. Expect 55.582 seconds of simulated time. The checks also exercise different event orders and a missing frame after losing focus. The offline recovery review requires an explicit **Resume** after a context loss in active Exploration and Horde.

## Play test

Open [the horde benchmark with capture disabled](http://127.0.0.1:4173/?benchmark=Ember-Field&capture=off) in a fresh Chrome profile. Keep the game in the foreground, leave the camera alone, and use the same window size and graphics settings for each run. The game measures 20 seconds of play after a 2.6 second warmup. It suspends adaptive resolution, moves the camera along a fixed path and keeps 250 infected active. The benchmark reports the slowest 1% as the reciprocal of the mean duration of those frames.

These development runs used High at 1,920 × 900, a Ryzen 9 5950X and a GeForce RTX 3090 Ti with Chrome through ANGLE D3D11. Each started a fresh headless Chrome process with frame limiting and GPU vsync disabled. The single HTML file came from a local HTTP server. User settings, power limits, refresh rate and background work all affect the result.

### Lighting, surface detail and crowd budgets

The weather update owns two RGB fill vectors. Daylight sets the initial gradient, twilight adds horizon colour, storms reduce the overhead term, snow returns light to downward surfaces and wet soil absorbs bounce. The common material shader interpolates by the perturbed normal. Room, shelter, direct sun and lightning remain separate. The sun shadow blends to the same visibility used outside the map. Performance mode skips the sun depth pass.

Terrain sends a separate two-component origin modulo 8,192 m. Each frequency used for broad variation, grit and asphalt pools completes a whole number of 256-cell noise tiles across this period. Keep smaller repeat periods for other textures. Detail normals on gravel and tarmac assume the red and blue means of their source sheets. Update the fallback colours alongside any replacement assets. Flooring takes derivatives before adding random board or slab offsets so a joint cannot enlarge the sampling footprint. Wet paving uses the existing noise and reflection pass. The same shader falls back to the analytic sky without a mirror.

The first world opened on Performance uses 512 × 512 sheets, while Balanced and High use 768 × 768. The same 32-layer array stays resident between worlds. Reopen the game after switching presets to resize it. The brick shader uses the loaded texel size. Sector masks, labels, cutout IDs and the world generator retain their own contracts. The compact base array uses 32 MiB instead of 72 MiB. Its nominal RGBA8 mip chain uses 42.67 MiB instead of 96 MiB.

Wet stone uses a fifth-power Fresnel term and the existing joint and grain masks. Recessed mortar attenuates reflections. High takes two bilinear taps on paved reflections. The sun, colour and mirror paths share the same periodically anchored vegetation wind. Contacts attenuate the combined terrain light so snow, lamps and wet highlights cannot erase them.

Ten actor contact slots are shared. Peer players, the survivor, companions, civilians and wildlife write before infected. Only slots with zero weight are available to the crowd. The last two uniforms belong to the survivor's feet. Recently promoted infected can exceed the near radius by five percent during the existing 220 ms priority hold, within the same per-preset detail cap. This changes mesh selection only. Preserve the gameplay contact pose when changing the animation bands.

### Pass ownership and geometry

The colour camera, planar mirror and sun share the worker's terrain block bounds. Each pass owns its last safe index selection. The scan allowance covers 786,432 source indices and the upload allowance targets 196,608 selected indices per pass. The last sector can cross either target. Camera turns prevent new speculative cuts. A missing, stale or unsafe selection falls back to the full source. Room lamps and headlights retain the separate room path. A completed pass, the next camera after a failed pass, and context suspension all restore temporary meshes before new work.

Inside rooms and below ground, render the opaque walls, furniture and slabs before terrain, with strict depth comparison for the terrain. This lets early depth rejection hide covered ground. On equal depths the slab still wins. The original outdoor ordering remains in use on streets and in flight. A local depth pass clears the override material even on a failed draw.

The close infected bands borrow middle-detail silhouettes for sunlight. A small mirror projection can use the same geometry, with hysteresis between 62 and 76 pixels per metre. The borrowed geometry shares the middle shape and near instance streams. Photographs, missing limbs and ragdolls preserve the original silhouette. Replaced base bodies are removed from the active stream before appending fragments. The fit inherits current view layers even while a change in detail is pending. Hit poses, contact volumes, simulation, and transmitted state are independent of these substitutions.

### Fitted clothing and face detail

The fitting worker and synchronous builder both encode the two joint IDs, blend and region mask in four half floats per vertex. IDs and masks remain exact. The maximum blend error is below 1/2048. A disconnected garment must retain the half-float attribute type after copying its bytes. Player skin weights stay at full precision. A closed vest compresses the layer below it. Omit only the enclosed courses and covered hardware. The open collar, shoulder seam, rank, hood and coat tail remain part of the visible garment.

A fitted infected face retains the control points around its eyes, central features and neck. The builder removes an intermediate subdivision across each cheek. This saves 536 triangles, 272 vertices and about 20 KB of typed storage per eligible close head with 16-bit indices. All passes read the same mesh. A second index for the sun was more complex, required more storage and showed no consistent timing gain. The live builder keeps the full profile for survivors and peers.

Beyond five metres, a small projected face can use an existing static portrait. Measure with the native focal length and a body-size allowance so adaptive resolution cannot flip the choice. Use thresholds of 78 and 98 pixels per metre. Attacks, focus, magnification, photos and ragdolls bypass that reduction. The existing assembly budget, demotion hold and body fallback stay active.

### Visibility and material detail

The near view and distant chart integrate the same shallow mist layer across their shared range. Sample the sight line at one quarter and three quarters. Fade the local density over 19 metres above a smoothed terrain reference. The extinction rule is shared across quality settings. Flight retains its cloud model.

Close glazing can trace a bounded room using pane coordinates, the existing view ray and per-unit variation. Keep the playable-room fade. The effect fades out on tiny windows and skips Performance. On eligible near skin, wrap a small part of the diffuse response at the light boundary and allow thin features to pick up backlight. Neither operation adds a light or a render target. Existing surface masks drive the relief at masonry edges.

### Separating the mirror from the rest of a frame

On High the planar mirror is eligible outdoors on foot. A worker records terrain materials as it repairs the coverage mask. If no visible ground bounds can contain a receiving material, the renderer skips the mirror. Unsurveyed data and water banks remain conservative. An eligible photograph refreshes immediately, as does the first eligible frame after a skip, resize or rebase.

After one reuse, a second is possible only within 35 ms of capture and with less than 10 cm total reflected-eye movement, small angular change and unchanged field of view. Driving, piloting, sailing and lightning exclude this extension. The original capture remains the reference for projection and motion. Photos always request a fresh eligible image.

For a dry control open [the inland heath](http://127.0.0.1:4173/?capture=off#seed=Ember-Field&x=1981312&y=-6192640&z=17). Repeat at Millham Trader and Neon rain. Turn back towards water, check both edges of the viewport and compare a photograph. A clear sky alone does not rule out wet road reflections.

Each exported frame includes `mirrorPass` (drawn, reused, culled or off), `mirrorCalls` and `mirrorTriangles`. The latter two are included in total draw counts. The `pacing` block reports p99 frame time, counts over 33.3, 50 and 100 ms, drawn mirrors and culled mirrors. Existing trace fields and units are unchanged. For GPU timings, use a separate disjoint timer query run. Discard invalid samples. Never mix instrumented runs into the play-test distribution.

### Capturing a slowdown

Turn on **P** before driving, flying or turning on foot. Immediately after the hitch press **Esc → Export timings**. The game retains up to 300 completed frames since enabling the display or resuming play. The export contains timing values and counts, no control contents or saved world. It stays local. The **Horde test** results offer the same export for the measured 20 seconds, with the test seed and nonce.

Compare **Unattended** runs of the same build, browser, settings and render size. For a code comparison keep the other conditions fixed and alternate builds. Player input makes a run **Interactive**. Losing focus, resizing, opening a menu, changing quality or sampling too few frames makes a run **Interrupted**. A clean run with fewer than 250 active pursuers in any frame shows **Reduced load**. An empty sample has no FPS score.

The JSON lists completed frames in order and repeats the ten longest under `slowest`. Each interval ends at the next animation callback. The four CPU measurements cover controls and simulation, draw submission, HUD and streaming. Time outside those sections includes scheduling and refresh waits. Neither draw submission nor the remainder measures GPU or monitor latency. The build ID hashes the bundled game, workers, styles and atlas.

- **Living** and **pursuing** come from the simulation. **In frustum** uses conservative three-metre spheres scaled to each prepared body. Buildings may hide some of those bodies.
- **Submitted** counts bodies sent to the main colour pass. A physics pose or detached pieces sharing a batch can keep extra bodies in that pass. Shadow and reflection passes retain all their casters.
- **Generating** and **queued** describe the sector worker and pending replies. **Waiting for ground** records a blocked move, pending landing or delayed train.

### Matched graphics trials

Use `pnpm review:timings` with a local copy of Playwright and Chrome available. The runner alternates five fresh, isolated browser processes per configuration, saves the raw JSON and result images in a new directory under `dist/review`, and checks the packaged build. The fixed workload uses Ember-Field, nonce 47, a 1280 × 720 viewport, no pointer capture and the automatic 20-second Horde sweep. Test display pacing on the intended physical display separately.

Use `?capture=off&profile=gpu` on a local file to instrument any route. Press **P** to record gameplay. Every fifth draw, including the first draw on startup, is eligible for an asynchronous WebGL timer and a zero-timeout fence. The odd stride samples both phases of alternating reflections. Check the sampled mirrorPass counts before comparing GPU costs. There are at most 16 pending samples. Timers expire after three seconds. The export distinguishes missing support, late results, disjoint clocks, context loss, valid execution time and the first observation of command completion. The latter starts after CPU submission and includes queue and polling delays. The GPU clock spans the submitted commands and can include waits while the CPU compiles shaders. Check the first draw against its own submission time. Neither measure gives monitor latency. Inspect `breakdown` alongside the raw ten slowest callbacks. CPU, worker and graphics activity overlap.

The timing export includes a random trial ID, browser version, platform, GPU renderer, resolution, viewport, pixel ratio, field of view, quality, build, generator and profile. Only benchmarks include the seed and nonce. Keep these files private unless you choose to share them. The game does not upload results.

Run `node tools/compare-timings.mjs first.json second.json` for repeated trials. The comparison rejects duplicate, incomplete, interactive and reduced-load samples, different scenes and different machines or settings. Use `--cost` with equally many ordinary and instrumented trials to report the difference between their median frame rates. Never combine the two distributions into a play result.


### Local Horde measurements on 18 December 2026

Ten independent offline Chrome 158 runs used game 06ac324 with atlas 8cbd178 on Windows and a GeForce RTX 3090 Ti. Each 20-second trial sustained 250 living pursuers at High, 1280 × 720 and 57° field of view. The median of five ordinary runs was 98.58 FPS. The median 1% low was 48.52 FPS and median p99 interval was 20 ms. One ordinary callback interval reached 50 ms.

Five instrumented runs gave a median 97.18 FPS, 1.42% lower. There were 2,439 valid GPU samples. GPU p95 ranged from 7.54 to 7.94 ms. First-draw submission took 1.38 to 1.47 seconds. These are headless results on one machine with no other test suite running. Desktop display latency, integrated graphics and other quality tiers remain separate checks.

### Streaming and crowd measurements

A Node trial used four generated sectors with 64 repetitions per site and version. Median receive, decode and integration time fell from 5.663 to 4.420 ms. The 95th percentile fell from 13.519 to 11.827 ms. Packing takes more worker time, from 0.256 to 0.563 ms at the median. The trial transferred a simulated 1024 × 1024 ground mask and actual meshes and records.

A 360-degree sweep through a 250-infected ring at High, 57° vertical FOV and 16∶9 averaged 1,036,237 body triangles before main-view culling and 514,649 afterwards. Scheduled body attribute updates fell from 263,872 to 31,000 bytes per frame. A separate Halcyon trial with 38 stationary vehicles went from 465,600 bytes of repeated body updates per frame to zero after warmup. The measurements exclude initial allocations, vehicle fittings and actual display time.

Across four warmed 250-pursuer trials on open ground and around walls, the average of median simulation times fell from 0.874 to 0.457 ms. The average of the 95th percentiles fell from 1.513 to 0.835 ms. Full-wave snapshots now copy each actor before omitting unfilled fields for export, adding about 0.4 ms per save in the CPU trial.

### First web download

The server keeps the playable starts for every Postcard in the HTML and sends each WebP on demand. The standalone file and the explicit `/Elsewhere%203D.html` download still contain all the pictures. The server prepares one shared copy of the photos and their index when loading the build. This took about 16.8 MiB of extra retained array storage on the host with 140 pictures.

To compare the two responses, run `node tools/serve.mjs --compress` inside the portable server bundle, then start that server. Alternate five fresh Chrome processes per path between `/Elsewhere%203D.html?capture=off` and `/?capture=off`. Measure the Navigation Timing entry at the menu and use Chrome's heap counters after garbage collection. Open Postcards, check which pictures load, and start a trip. Use a private test profile.

| Chrome 158 over loopback, client 18f6df7 | Inline | On demand |
|---|---:|---:|
| HTML bytes | 102,545,023 | 79,409,835 |
| Gzip transfer bytes | 75,969,090 | 58,428,856 |
| Median DOMContentLoaded end | 738 ms | 585 ms |
| Median JavaScript heap at the menu | 87.35 MiB | 65.29 MiB |
| Extra requests for the first Postcards shelf | 0 | 8 (585,610 bytes) |

All 140 served pictures decoded in Chrome. The WebP bytes and starting states matched the inline file. These local timings include browser work and background load on one desktop. They exclude game startup after choosing a world. Network latency and photo cache hits affect the cost of browsing a shelf.

### District album and the first download

The server also defers the landform plates, building exteriors and interiors, and both photographs of each district walk. The offline file keeps every picture. The web copy keeps the captions, survey profiles and starting points. A repeated image uses the same URL across albums.

With the same input file from `3b335024`, the original server extracted 140 pictures. The revised server extracted 437. Replacing each URL with its served bytes reproduced all four gallery payloads exactly.

| Local packaging check | First album only | All four albums |
| --- | ---: | ---: |
| Initial HTML in bytes | 79,797,279 | 66,844,564 |
| Gzip level 6 in bytes | 57,172,058 | 47,363,635 |
| Photo bytes held by the server | 17,357,238 | 27,084,160 |

The first compressed response dropped by 9.35 MiB. The server holds 9.28 MiB more image data to serve on demand. These measurements cover transfer size and stored image bytes. Client load time depends on the device, network and cache.

### Startup and frame pacing

We compared four runs each of `d975c28` and `660db7a` in alternating order. The table shows the median of the four results for each build. The starting point for game startup is the play command, after the page itself has loaded.

| High, Ember-Field | Earlier | Later |
| --- | ---: | ---: |
| Navigation to playable | 11.00 s | 4.39 s |
| Game startup | 9.80 s | 3.58 s |
| First draw | 734 ms | 548 ms |
| Average FPS | 185.5 | 189 |
| Median frame | 5.00 ms | 3.65 ms |
| 95th percentile frame | 6.95 ms | 20.1 ms |
| 1% low | 42.5 FPS | 29.5 FPS |
| Mean simulation per frame | 1.68 ms | 0.93 ms |
| Longest post-start main thread task | 4,027 ms | 159 ms |
| Sampled JavaScript heap | 711 MiB | 658 MiB |

**The long frames got worse in this comparison.** Every later run had a higher 95th percentile than every earlier run. That held even when excluding the slowest later run, which averaged 91 FPS. Work that runs after the world opens is still a concern. Getting to play 2.5× sooner and speeding up individual operations does not establish a 5–10× speedup across either app.

A separate uncapped trace showed that 131 of 135 long intervals followed graphics query latencies above 200 ms, while none followed GPU execution over 10 ms. In the display-synchronised trial, the 95th percentile was 10.1 ms at 100 Hz and graphics fences typically completed within 20 ms. The tests suggest a queue of unpresented frames contributed to stutter in the uncapped runs. A hard queue limit made the uncapped test less consistent, so the game keeps display-synchronised scheduling.

### Turning and taxiing

Press **P** in play to see the longest frame in each sampling window. **Input → draw** measures the delay from the latest mouse movement used for a frame until the game submits that frame. Times exclude compositor and display latency. A dash or absent timing means the game had no new mouse movement to measure. The rolling display uses up to 300 frames to show the 95th percentile of frame and input times and 1% low FPS. Two consecutive slow windows can reduce adaptive resolution. A single unusual stall is capped at 50 ms only for adaptive rendering decisions. The display still reports the full stall.

Each graphics decision uses at least eight frames over at least 0.73 seconds. A single long frame can fill a whole HUD window. Its full duration still appears on the display while the game waits for enough frames to decide whether to resize.

With **Adaptive resolution** and **Adaptive effects** on, a sustained rate under 45 FPS for three more windows at the 67% resolution floor lowers scene detail one step. High can drop to Balanced and then Performance. The display marks the active level with **(auto)**. Resolution stays fixed during these transitions. Tile streaming, infected population and the chosen Graphics preset do not change.

Eight consecutive windows above 58 FPS restore a level. If it proves too expensive, the next attempt waits longer. Once the chosen level returns, resolution recovers in small increments. Turning off **Adaptive effects** keeps resolution scaling on its own. Turning off **Adaptive resolution** disables both. Photo mode uses the chosen detail level and benchmarks keep fixed settings.

### Ground ahead and waiting time

In a gameplay timing export, **groundAheadM** follows the current velocity to the first missing 128 m sector. It is zero when contact with an unloaded sector has already held the player, a wheel, a trailer or a hull. Stationary frames on loaded ground omit the field. A diagonal crossing counts only sectors entered by the ray. This measures available terrain. It cannot establish clearance past parked cars, depth under the keel or safety at touchdown.

**budgets.terrain** gives the sample count, shortest distance, fifth percentile and number, total time and longest duration of uninterrupted waits. Times are in milliseconds between displayed callbacks, including the time after the last waiting frame. Measurements stay local and contain no coordinates.

Run **node tools/stream-journey.mjs** to drive the A57 in Halcyon, cross open grassland, take a Tempest V12 to sea and land after boosted flight. Supply any of **street**, **grassland**, **sea**, **boost** to limit the checks. The simulation requests real terrain from the pinned world worker and reuses fresh copies of the packets for each tier. Each trip stresses the first reply and then delivers packets at a steady interval. Performance, Balanced and High use controlled 30, 60 and 90 Hz clocks with 300, 180 and 100 ms subsequent delays. The time profiles are test inputs. They exclude graphics work and do not predict real device speed.

On 18 December 2026 the 480 m urban drive finished at all three settings without damage. The car braked behind moving traffic near the unloaded edge of Goldmere Road. It always had at least 10.88 m of ground ahead. The 480 m grassland crossing never waited. With the first sea reply delayed by 9.5 seconds, the hull waited 1.92–1.97 seconds and continued without impact. A 768 m boosted flight at 192 m/s landed 1.12–1.37 seconds after the request with a five-second initial delay. The ring stayed within 25 installed and two queued sectors.

Run `node tools/update-timings.mjs` to compare driving, flying and a 250-infected pursuit at a fixed 90 Hz on preloaded ground. This isolates simulation CPU time. Recheck streaming and display latency separately.

During travel the worker can prepare the next sector while the previous one awaits activation. The queue holds up to two requests including replies. A full ring can prefetch one sector ahead of a fast vehicle. New sectors enter the simulation one at a time after frame submission.

A Node check on 456 alternating builds of a 65 by 65 terrain grid reduced the median from 0.423 to 0.095 ms and the 95th percentile from 1.556 to 0.135 ms. The comparison used plain, mixed and alpine ground. The sector culling tests compare vertex and index data and both bounds against the original mesh builder. These timings cover terrain mesh construction only.

Recorded traces at Foz do Monte showed a 228 ms pause just after starting taxi assistance, even with world streaming stopped for the test. The game submitted the affected frame in about 3 ms. A trace caught a 217 ms browser graphics flush. With the HUD hidden the largest gap was 24 ms. A trial using a plain throttle fill in place of the clipped gradient reduced the largest gap across the run to 101 ms, with no repeat of the 200 ms pause as the gauge first filled. The car and plane now share the simpler gauge, which changes colour at high power and at the redline. This trial isolated one cause of stuttering. It did not measure end-to-end mouse latency or retest the final game on the player's display.

The game checks for foreground focus and player activation before capturing the pointer. **Settings → Capture mouse** controls this for ordinary play. Use `?capture=off` before the hash for drag-only play. Automated browsers declaring WebDriver cannot request capture. The pointer tests use a simulated canvas entirely within Node.

### Moving between sectors

These are separate Node trials. They exclude the display, GPU work and browser storage. The time taken to generate a sector is also excluded. Each comparison measures a different part of the frame.

| Sample | Before | After |
| --- | ---: | ---: |
| Receive and index a dense sector, median | 9.01 ms | 7.44 ms |
| Receive and index a dense sector, 95th percentile | 14.28 ms | 11.26 ms |
| Remove nine sectors at a diagonal crossing, median | 2.34 ms | 1.42 ms |
| Build infected navigation through dense Halcyon, mean | 6.46 ms | 1.33 ms |
| Simulate and stream during a flyover, mean | 1.89 ms | 0.74 ms |
| Simulate and stream during a flyover, 95th percentile | 8.73 ms | 2.50 ms |
| Walk through the same district, mean | 0.45 ms | 0.36 ms |

The worker sends the four sides of ordinary furniture and parked cars as one buffer. The receiving code reconstructs shared corners at full precision. At a diagonal crossing, collision data for the remaining vehicles is rebuilt once. The comparison used 18 alternating pairs and checked the saved game, surviving walls and dynamic obstacles.

In 20 paired simulation trials the player flew at 107 m/s over Halcyon with about 88 infected. The navigation grid now reuses stationary walls. Doors, fallen trees, loose objects, vehicles and edges that cross into other sectors still respond to changes in the world. Across 238 comparisons all 43,191,288 entries in the navigation buffers matched. Noclip bypasses the horde and showed no meaningful change.

### Distant scenery in the main view and reflections

The worker sends one box for each run of 32 panorama triangles in large surveys. The boxes include animated rotors and all possible billboard orientations. The main and reflected cameras have separate index buffers. Both keep the source triangle order and use only the four side planes because the horizon shader adjusts depth where terrain meets the skyline.

Each cut reserves room for small turns and movement. A fast pan, unsupported transform, changed source or unavailable cut falls back to the full survey. Each camera can refresh its buffer once every 12 passes, up to 4 MiB. A new survey releases both buffers. Compare the two colour targets with full draws at the same camera and animation time before changing the margins.

Roof folds, venue trim and projecting bays can reuse corners when every coordinate, colour and material ID matches. Each triangle references the returned indices directly. The wall grid, flat roof rings and foundations still need consecutive indices. An encoded window always gets its own vertex, including when its code is zero.

To check the result, expand each triangle in order and compare all position, colour, material and signed slope bytes, then compare the camera culling boxes. On `8e611648` across nine regional centres and their outskirts at both panorama settings, sharing those corners reduced 4,199,565 vertices to 4,124,629. The 4,013,998 triangles and culling boxes matched exactly. That saves 1,498,720 bytes summed over 18 panoramas. It does not measure a single frame's memory or frame rate. The [index tests](../tests/horizon-indices.test.mjs) exercise the same comparisons on a smaller set of roofs and street fronts.

### Timing individual changes

| Work sampled | Before | After | Validation |
| --- | ---: | ---: | --- |
| First switch to driver view | 4.86 s | 21–23 ms | Compiled the dashboard before play and checked a seated driver |
| Furnish 1,709 floors | 556 ms | 396 ms | Compared layout hashes for 6,771 floors |
| Plan garage access for 50 sectors | 187 ms | 90 ms | Preserved clear approaches |
| Build sector meshes at full detail | 777 ms | 681 ms | Nine sectors, 98,757,438 matching bytes |
| Generate and transfer terrain for 16 locations | 825 ms | 638 ms | Full detail, eleven Chrome rounds |
| Compute distant tree crowns | 388 ms | 165 ms | 7,106 crowns across 552 samples |
| One world transform traversal outside | 50.38 μs | 21.92 μs | 89,826 transform comparisons, including doors, cars and an origin change |
| Update 250 infected at a fixed 90 Hz | 1.192 ms | 1.007 ms | Actor and navigation state matched through 9,124 simulation steps |

Moving the transform update ahead of the individual rendering passes also reduced 151 traversals to 53 in a 53-frame sample. At 1,366 × 768 the same scene drew 6,305,787 triangles in 251 calls and produced a byte-identical image. The fixed-step crowd comparison measures CPU time, excluding GPU work. These measurements cover separate changes with different workloads. They cannot be added together.

### Cold shader links and visible street props

Use a fresh profile as well as **Run again**. On Firefox without parallel linking, the closest infected shader could first appear roughly three seconds into a chase on Performance. One run spent 1,986 ms in draw submission on that frame. The loader now submits both infected programs with empty geometry before play. Charge that work to startup. Check for any further first-use pauses by matching changes in the program count to long frames.

The renderer caches room footprints and door hinges within reach of an 8 m walk on each axis. It keeps the exact display distances and rechecks door state every frame in that area. A closed door outside the draw radius has no mesh in the scene graph. The gameplay sector still owns the door and its collision.

Each prop model keeps separate visible instances for the main camera, shadow depth and reflection, sharing its geometry and texture. A lamp or a rear-view mirror may replace that pass's current list. To check this independently, hold the simulation still, force a fresh reflection and render twice. First accept all prop spheres that passed distance checks, then enable frustum tests. Read back the same colour buffer after each draw and check every RGB channel.

On the desktop Chrome development build based on `40b479c`, 24 views each at Gables, Club, Picket, Market, Forest and the Ember-Field horde produced identical colour at 960 × 540 High. Prop submissions fell from 117,224,152 triangles to 44,336,192 across all 144 views. Full scene draw calls fell from 30,572 to 26,658. These totals include extra views for reflections and shadows. They measure work submitted, not frame rate.

### Returning to the title screen

Drawing zero sectors can still leave a whole world in memory. After **Save and quit**, the trail effects previously held the last game and the renderer still had the last frame's draw lists. Both live past the end of a session. Reset the effects, open door references and lists before reusing this renderer. Muted audio also has to release its previous game when the title screen opens.

To check, visit Timber Row (Gables) at 1280 × 720 High and wait for 25 loaded sectors. Take weak references to the simulation, space, sectors, base meshes and position arrays. Return to the title, allow another event loop turn, then request garbage collection with the Chrome DevTools Protocol. Check the weak references and `Runtime.getHeapUsage`. Repeat in the same tab and with the forest postcard.

In two Gables visits with Chrome 158 on Windows, build `f7bfa4d` retained all 25 sector records and ten base meshes after each return. With the reset those counts were both zero. Array backing storage reported by Chrome went from 328.00 to 126.94 MiB at the title screen. JavaScript heap went from 127.20 to 98.25 MiB on the first return. These counters exclude the cost of the full browser process and graphics driver. Shared models and compiled programs stay available for the next session.

Repeat with the pack, field map, photo mode and pause menu before leaving. The field map keeps its game while a route request or a return from the journal is possible. Dispose it when the run ends. With the panels included, `e4bbe3c` still retained the last game and all 25 sector records at Yorkbridge, Meadow Way and Timber Row. After disposing the map, ten successive visits at 960 × 540 Performance left zero references to the prior game, space, sector records or position arrays in the weak-reference check after garbage collection.

### Geometry and grass

On 75 batches with 6,671,359 vertices across 25 sectors, the median time for generating bounding spheres fell from 72.36 to 35.19 ms over nine Node runs. Moving that work into the worker left about 0.009 ms of main-thread setup. All 75 matched the reference spheres.

GPU timings for grass across 240 rotating views fell from 0.098 to 0.011 ms in town and 0.149 to 0.089 ms in a field. Timing the full draw through a pixel readback gave 6.29 to 6.25 ms in town and 1.78 to 1.73 ms in the field. The difference in town is too small to draw conclusions about the whole frame. CPU submission cost an extra 0.02–0.04 ms per frame.

In an Ember-Field run across 25 sectors, the positions and tints of 91,388 submitted props matched exactly. At a fixed location, the scenery pass fell from 62.6 to 38.7 μs. Static instance data marked for upload dropped from 247 KiB per frame to less than 0.1 KiB after warmup. When moving slowly through the same scene, 273 KiB per frame fell to 11 KiB. These byte counts come from changed instance buffers, before driver-specific compression.

Sector meshes now carry three half-extents from the worker’s existing bounding sphere calculation. Before each rendering pass the game skips only static batches proven to be outside that camera’s view, including separate checks for the sun. Swaying shapes get a margin and sectors with falling trees retain the original sphere check. A Node replay predicted 8.3–11.0% fewer static sector triangles for dense towns at 16:9, 6.4–8.5% fewer on ultrawide, and 2.0% fewer on the ultrawide Foz taxi route. The extra tests cost about 5 μs per pass. A triangle count alone does not predict FPS.

## In-game map

The M map now commits each change to the centre and zoom as it happens. It paints at most once per display frame during a series of pointer events. It also keeps preclassified roads, labels and other shapes while the same map data stays in view. Pin placement uses the latest zoom even before a pending draw.

With a loaded Halcyon map centred on X 231.688, Y 3,033.607 and a 3,840 × 2,160 viewport, median browser submission time for panning fell from 31.30 to 12.40 ms. Zooming fell from 30.80 to 7.65 ms. The browser rendered the map inside the game's panel with the normal two-times canvas scale. This is a measurement of map draws, excluding generation and 3D world rendering.

Elapsed time for 27 pointer updates across nine display frames fell from 1,417 to 570 ms for panning and from 1,049 to 398 ms for zooming. These loaded-host measurements include changes in browser scheduling. With a forced pixel readback, a single pan took 106.1 ms before and 93.6 ms after. A software canvas comparison across 60 frames at twelve locations matched all 133,353,600 pixels and labels. A faster variant that changed antialiasing was discarded.

See [the atlas measurements](../Elsewhere/docs/Performance.md#map-drawing-and-repeat-visits) for the standalone 2D app. Its largest gains came from dense map drawing and revisiting a view. Opening a new world and moving onto new ground still require generation.
