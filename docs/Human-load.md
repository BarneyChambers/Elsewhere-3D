# Character render load

This is an opt-in rendering test. The game keeps its own simulation and admission limits.

## Reproduce a run

```powershell
pnpm test tests/human-load.test.mjs tests/street-head.test.mjs
node tools/human/load.mjs
node tools/human/load-review.mjs
```

Build again after changing the banks or runtime. The tests check the real offline animation pack, rig, bind axes, band capacity and timer fallbacks without a browser. The builder creates `dist/Human Load.html`. Opening it runs no timed sweep until a scene or the seven-scene button is selected. The review command uses one guarded, offline headless browser with pointer capture disabled. It creates a fresh directory under `dist/review` containing `human-load.json` and seven front-view PNGs. Supply a directory for a fixed destination, `--count=500` for one case or `--counts=10,50,100` to check the resident scenes together.

Coordinate browser use with the release owner. An existing review browser can call `reviewLoad(browser, folder)` after building. The helper closes its own context and the caller closes the browser. One sweep is sufficient for a local check.

## Scenes

All characters face an orthographic camera on a 1600 × 900 stage. Staggered rows prevent foreground actors hiding later rows. Each scene uses a fixed seed and fixed detail assignments.

| Characters | Individual HM08 fits | Instanced fallback |
| ---: | --- | --- |
| 1 | Hiker starter, level 0 | — |
| 10 | Two at level 0, eight at level 1 | — |
| 50 | Two at level 1, two at level 2 | 16 middle and 30 distant residents |
| 100 | Two at level 1, two at level 2 | 16 middle and 80 distant residents |
| 250 | Four at level 2 | 32 middle and 214 distant infected |
| 500 | Four at level 2 | 32 middle and 464 distant infected |
| 1,000 | — | Four distant infected batches of 250 |

The hero uses the game's walk clip. Nearby people use the adaptive skeleton, fitted public wardrobe and poses sampled from the same banks as their instanced neighbours. The benchmark creates the individual fits directly on the main thread. It bypasses the game's asynchronous fitting queue, cache and admission decisions. Street and horde draws reuse the production band constructors, rig bindings, instance vertex shader, horde costume texture and garment colour logic. The test writes the visible actors and their phase advances directly to the production buffers. The 1,000 case distributes instances across the available rigs without extending a live gameplay buffer.

The stage uses simple lighting. It excludes world geometry, terrain, shadows, game simulation, interactions, pathfinding, network traffic and post-processing. The nearby ten deliberately stress individual fitting. Counts here establish submission and rendering cost for these configurations. A game frame includes other work.

## Interpret the measurements

- Two warm-up frames precede eight measured animation steps per case. The PNG uses a separate fixed phase after measurement. The report includes the character bank sizes and animation digest for comparison.
- Every measured frame counts completed character draw callbacks and compares the renderer's submitted triangles and calls with visible draw ranges. The review command independently checks each expected cell for foreground pixels. Inspect the PNGs for clipping, clothing errors and pose defects.
- CPU timings record wall time inside animation and draw submission. The total includes WebGL calls and any driver stalls. Frame intervals come from browser animation callbacks and include presentation scheduling. Neither metric measures system-wide CPU utilization.
- Each [WebGL 2 timer query](https://registry.khronos.org/webgl/extensions/EXT_disjoint_timer_query_webgl2/) surrounds only the renderer call. The runner checks availability on later browser callbacks, rejects disjoint clocks and converts the [elapsed nanoseconds](https://registry.khronos.org/OpenGL/extensions/EXT/EXT_disjoint_timer_query.txt) to milliseconds by dividing by 1,000,000. The JSON includes raw nanoseconds for completed sets. Unsupported, invalid or incomplete sets leave the GPU result empty and record why. There is no forced GPU synchronization.
- Setup throughput includes identity selection, fitting and instance writes against prepared banks. The separate decode and scene initialization fields include shared setup. JS heap samples are browser estimates and can move with garbage collection.
- Active geometry includes the full allocated instance streams, even when only a prefix is drawn. Texture estimates use base levels and typed-array sizes. Driver overhead, mipmaps and graphics memory allocation are outside these estimates. Renderer memory counts can include resources retained between scenes.

## Local rendering check

Chrome 158.0.8127.108 reported an NVIDIA GeForce RTX 3090 Ti through ANGLE D3D11. The seed was 20261228. The first sweep decoded the public banks in 175.8 ms and initialized the scene in 191.0 ms. The pose digest began `d1bc1a6f348d`. Every requested character produced a draw callback and an occupied cell. All seven PNGs were checked visually.

| Characters | Setup ms | Draws | Triangles | CPU ms | GPU ms | Geometry MiB | Texture MiB |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 44.1 | 5 | 46,538 | 0.80 | 0.06 | 2.81 | 23.00 |
| 10 | 142.5 | 51 | 189,542 | 2.25 | 3.26 | 9.62 | 31.04 |
| 50 | 36.2 | 28 | 80,431 | 0.90 | 2.41 | 3.89 | 28.14 |
| 100 | 40.8 | 28 | 106,723 | 0.75 | 2.77 | 3.67 | 32.14 |
| 250 | 39.5 | 25 | 206,758 | 0.80 | 2.43 | 3.26 | 39.20 |
| 500 | 44.2 | 28 | 344,066 | 1.15 | 2.25 | 3.35 | 39.20 |
| 1,000 | 2.9 | 4 | 542,000 | 0.30 | 1.77 | 0.22 | 8.18 |

The GPU counter returned eight valid intervals per case. The hero median was 0.059904 ms, with a mean of 0.055908 ms and a maximum of 0.064512 ms. This is the elapsed interval for the isolated drawing commands. Frame callbacks were 10 ms apart at the median in every case. The browser reported the same coarse 141.1 MiB JS heap estimate throughout, so these samples cannot establish marginal heap cost. These short observations describe this machine and configuration only.

The most expensive setup was ten individual fits, each with its own geometry and skeletal animation. The 1,000 case shares four low-detail meshes and a pose texture. The distant street fallback repeats four recognisable outfits and has coarse faces at these magnifications. The first resident images also exposed an unwanted head tilt on two rigs. The town bake and live solver now transfer the source head turn relative to each rig's bind axes. The regression test checks walking, idle and mounted poses even if both skeletons are already animated.

A second pass with the same pose digest verified the head correction in the 10, 50 and 100 character images. Draw counts and triangles were unchanged. Median CPU times were 2.65, 0.70 and 1.00 ms respectively. Corresponding GPU medians were 1.58, 2.29 and 2.85 ms. The variation between these two short runs illustrates why single-sweep timing differences are insufficient evidence of a speedup.

See [the inspector](Human-inspector.md) for pose-by-pose investigation, contact sheets and individual fit timings.
