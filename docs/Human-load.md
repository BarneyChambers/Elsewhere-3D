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

## Compare the same four people

Use **Compare residents** and **Compare infected** in the page, or run `node tools/human/load-review.mjs --tiers-only` for two untimed images and a JSON report. An existing review browser can request `reviewLoad(browser, folder, {cases:['residents','infected']})`. The default timed sweep skips these views.

Read across each row. Nine representations share one resident ID, outfit code, rig, camera, scale and whole animation key. The four HM08 columns use levels 0 to 3, the two single-instance wardrobe cuts use levels 0 and 1, and the three raw street or horde batches use levels 0 to 2. The healthy and infected sheets retain each resident's clothing, then age the infected items through day five. The poses differ between the town and horde banks. All four rigs are present. HM08 level 0 serves as a close reference. The population scheduler starts at level 1.

The JSON `comparisons` rows include the chosen inventory, age, bind height, hair and skin tone. The `contacts` list measures each silhouette in pixels and samples the foreground colour over the torso and legs. These are display RGB averages in small windows at fixed heights. Posture, equipment, headwear, lighting and arm positions all affect the readings. Use the image to judge changes in identity and fit. The probes catch empty cells and gross alignment errors.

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

Each timed scene skips the intermediate single-instance wardrobe cuts. Street batches reuse four stock geometries with colours from each resident's portrait and clothes. Infected batches use per-person skin, hair, frame and clothing data. The live game can replace eligible bodies with individual fits. At high quality each fitting room has 40 wardrobe places including at most four HM08 people, two ordinary assemblies per frame and one HM08 request in progress. Specialists, large silhouettes, injuries, seated actors and camera fades can retain other representations. The [live crowd fixture](Human-crowd.md) includes those budgets and the 250-infected admission cap.

The stage uses simple lighting. It excludes world geometry, terrain, shadows, game simulation, interactions, pathfinding, network traffic and post-processing. The nearby ten deliberately stress individual fitting. Counts here establish submission and rendering cost for these configurations. A game frame includes other work.

## Interpret the measurements

- Two warm-up frames precede eight measured animation steps per case. The PNG uses a separate fixed phase after measurement. The report includes the character bank sizes and animation digest for comparison.
- Every measured frame counts completed character draw callbacks and records renderer calls and submitted triangles in `submissions`. After the final sample a separate traversal checks its numbers against visible draw ranges. The review command independently checks each expected cell for foreground pixels. Inspect the PNGs for clipping, clothing errors and pose defects.
- `storage.triangles` includes clothing and equipment, multiplies instanced meshes by active count and respects material visibility, groups, draw ranges, camera layers and double-sided transparent passes. The four HM08 body index capacities are 26,756, 10,800, 4,350 and 1,750 triangles. `bodySourceTriangles` records the index capacity at the chosen detail. `bodyTriangles` counts the surviving skin after clothing hides covered regions. `maskedBodyTriangles` is the difference. `unmaskedTriangles` adds that difference back to the entire submission. GPU cutaways, degenerate faces, clipping and pixel visibility occur later.
- CPU timings record wall time inside animation and draw submission. The total includes WebGL calls and any driver stalls. Frame intervals come from browser animation callbacks and include presentation scheduling. Neither metric measures system-wide CPU utilization.
- Each [WebGL 2 timer query](https://registry.khronos.org/webgl/extensions/EXT_disjoint_timer_query_webgl2/) surrounds only the renderer call. The runner checks availability on later browser callbacks, rejects disjoint clocks and converts the [elapsed nanoseconds](https://registry.khronos.org/OpenGL/extensions/EXT/EXT_disjoint_timer_query.txt) to milliseconds by dividing by 1,000,000. The JSON includes raw nanoseconds for completed sets. Unsupported, invalid or incomplete sets leave the GPU result empty and record why. There is no forced GPU synchronization.
- Setup throughput includes identity selection, fitting and instance writes against prepared banks. The separate decode and scene initialization fields include shared setup. JS heap samples are browser estimates and can move with garbage collection.
- Geometry bytes count the full typed-array views for visible meshes, including shared bindings, body index capacity and allocated instance streams. Texture estimates count referenced base levels, including the relief tile, pose atlases and existing skeleton textures. Typed textures use byte length, decoded images use four bytes per pixel and missing images increment `unknownTextures`. Totals deduplicate views and textures across the scene. Each `storage.tiers` entry does its own deduplication, so summing tier bytes can double-count shared data. Renderer memory reports resource counts and may include retained objects. None of these measures driver allocations, mipmaps or total graphics memory.

## Local rendering check

Chrome 158.0.8127.108 reported an NVIDIA GeForce RTX 3090 Ti through ANGLE D3D11. Seed 20261228, animation digest `d1bc1a6f348d` and the 3,130,113-byte outfit bank were used. This sweep preceded the street colour refinement below. The public banks decoded in 185.0 ms and scene initialization took 198.5 ms. All 1,983 planned cells across the seven timed scenes and two comparisons contained a visible person. The review recorded no page errors or network traffic.

| People | Setup ms | Draws | Submitted triangles | HM08 skin drawn | HM08 skin removed | CPU ms | GPU ms | Geometry MiB | Texture MiB |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 52.0 | 5 | 47,458 | 15,816 | 10,940 | 1.10 | 0.100 | 2.93 | 23.07 |
| 10 | 166.7 | 51 | 182,964 | 74,441 | 65,471 | 2.70 | 2.972 | 9.40 | 31.10 |
| 50 | 38.3 | 27 | 81,395 | 18,331 | 11,969 | 0.85 | 2.237 | 3.79 | 32.20 |
| 100 | 37.8 | 28 | 101,097 | 16,500 | 13,800 | 0.90 | 2.713 | 3.51 | 32.20 |
| 250 | 36.8 | 25 | 200,764 | 11,867 | 5,533 | 1.00 | 2.409 | 3.08 | 39.20 |
| 500 | 41.3 | 28 | 338,577 | 12,118 | 5,282 | 1.30 | 2.573 | 3.20 | 39.20 |
| 1,000 | 3.0 | 4 | 542,000 | 0 | 0 | 0.35 | 2.204 | 0.22 | 8.18 |

The GPU counter returned eight valid intervals in every timed case. The hero median was 100,352 ns. All eight renderer call and triangle counts agreed within each case. The browser sampled the same 141.14 MiB JS heap throughout, so these readings cannot establish marginal heap use. Median callback intervals were about 10 ms. These short observations describe this machine and scene only.

The ten-person scene does the most setup work because it constructs ten individual fits synchronously. The 1,000-person scene shares four meshes and one pose texture. At 250 the isolated grid uses only four HM08 fits and the raw horde batches. The live high-quality fixture with 250 admitted actors used 36 additional tailored fits, more close geometry and separate equipment. That fixture predicted 1,070,821 triangles and 65 colour draws.

## Visual continuity

Both comparison sheets drew 36 representations in 104 calls each. The resident sheet submitted 373,865 triangles and the infected sheet submitted 363,029. The four people across all HM08 levels accounted for 174,624 source skin triangles per sheet. Clothing hid 85,743, leaving 88,881 submitted skin triangles. The following counts are for the same four people at each HM08 level, including faces, hair, clothing and equipment.

| HM08 level | Draws | Skin capacity | Skin drawn | All submitted triangles |
| ---: | ---: | ---: | ---: | ---: |
| 0 | 24 | 107,024 | 51,280 | 161,172 |
| 1 | 20 | 43,200 | 22,170 | 49,568 |
| 2 | 20 | 17,400 | 11,139 | 23,060 |
| 3 | 20 | 7,000 | 4,292 | 11,267 |

Across HM08 levels, each row's silhouette height varied by at most one pixel and its mean torso colour by at most seven levels per channel. Small accessories, hair edges and sleeve outlines simplified visibly. Switching among all nine representations changed height by as much as ten pixels in the resident sheet and seven in the infected sheet. The alternate wardrobe cuts showed different seams and fuller trousers. Infected skin and fabric were cooler and less bloodstained in the proxy batches.

The two sheets exposed a missing close horde portrait sampler in the offline viewer and a construction fallback that lost its safety clothing. A corrected capture shows the face texture and the issued reflective top, helmet and tool silhouette across all three horde levels. The shared construction palette uses yellow even in regions that issue orange.

### Street colour refinement

The original town fallback repeated four costumes in the magnified 50- and 100-person grids. A grey-haired resident became dark-haired and the construction worker's yellow vest disappeared. The near texture was also much darker than the pre-sampled colours on the two distant meshes. The updated shader uses consistent display RGB and a compact palette in the existing instance colours.

For the four test residents, the mean absolute difference per RGB channel from the final HM08 level 0 reference fell from 51.8 to 12.3 over the torso and from 35.8 to 5.0 over the legs. Each comparison averages 36 differences per region across four people, three street levels and three channels. The final untimed resident image kept all 36 cells occupied, 104 draws and 373,865 submitted triangles. The three street levels kept their existing geometry storage of 3,873,900, 622,452 and 224,736 bytes respectively. These figures measure colour continuity on this small sample, with some sensitivity to pose, lighting and visibility.

The first palette pass repeated the 50- and 100-person cases in 27 and 28 draws with the original triangle counts. The colour adjustment to sleeves and bright highlights was reviewed separately in the untimed sheet. Short samples cannot establish a speedup. Each proxy still uses the shape of one of four stock meshes. Hats, hair silhouettes, small accessories, facial detail and seams can change when an individual wardrobe cut replaces the proxy.

See [the inspector](Human-inspector.md) for pose-by-pose investigation, contact sheets and individual fit timings.
