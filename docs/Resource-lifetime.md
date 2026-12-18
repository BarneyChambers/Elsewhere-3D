# Repeated play and resource lifetime

After `pnpm build`, run `node tools/play-lifetime.mjs 50 5` with a local Playwright installation and Chrome. The two numbers select measured cycles and warm-ups. `ELSEWHERE_DIST` can point to a preserved build, and `ELSEWHERE_REVIEW` chooses the output directory. The runner checks the file digest and the displayed build ID. It uses a new browser context, works offline and keeps pointer capture disabled.

Each cycle creates an Exploration run in Halcyon, opens the embedded atlas from the map, pans the view, travels, walks, takes and downloads a photograph, saves and quits. The browser removes the temporary JPEG. Each new run has its own save, so the local catalogue grows throughout. The report records active and home samples in `lifetime.json` and preserves a failure screenshot if a step fails.

The [probe](../tools/resource-probe.mjs) wraps resource creation and disposal in the top frame. It keeps weak references and counts active and explicitly released objects separately. Bitmap counts cover decodes on the page and chart sheets delivered by workers. Temporary decodes inside workers are outside the page count. Browser protocol measurements include listeners, DOM objects, the main JavaScript heap, embedder allocations and backing stores. Home measurements request garbage collection. Worker termination is checked independently against browser targets. These measurements cannot establish total GPU memory or a full process working set. Frame and long-task counters include menus, travel, startup and the sampling overhead.

## Trial on game `847efd1` with Atlas `100ff81`

The preserved offline file ran under Chrome 158.0.8127.108 on an RTX 3090 Ti at 1280 × 720. Five warm-ups and 50 measured cycles finished in 13 minutes 43 seconds, with no browser errors or network requests. This was an ownership test on a shared machine. Each sample below comes from the home screen after collection.

| Resource | Range over 50 exits |
| --- | ---: |
| Dedicated workers, both counters | 0 |
| Object URLs | 20 |
| Event listeners | 86 |
| Image bitmaps | 15 |
| WebGL textures | 62 |
| Programs | 44 |
| Framebuffers and renderbuffers | 10 and 2 |
| WebGL buffers | 270–315 |
| DOM nodes | 1,110 |
| JavaScript heap | 125.58–134.11 MiB |

| Measured cycles | Median heap (MiB) | Median backing stores (MiB) | Median embedder (MiB) |
| --- | ---: | ---: | ---: |
| 1–10 | 127.91 | 246.99 | 7.16 |
| 11–20 | 127.95 | 246.99 | 7.42 |
| 21–30 | 127.53 | 244.98 | 7.61 |
| 31–40 | 129.98 | 253.04 | 7.98 |
| 41–50 | 130.29 | 253.05 | 8.15 |

Time from the pause key to the local save confirmation was 43 ms at the median, 73 ms at p95 and 93 ms at the maximum. The median buffer count was 315 in all five groups. Heap and backing store medians rose after cycle 30. The embedder median rose throughout. Compare against a fixed catalogue and a longer game before setting a memory allowance. The 50-cycle trial alone cannot certify long-session stability.

## Compare catalogues

Repeat with `node tools/play-lifetime.mjs 50 5 --empty-menu`. This variant visits the Saved games panel and deletes the one synthetic survivor in its own fresh browser context before returning to the menu. The count of visible saves must go from one to zero every time. This keeps the list empty between cycles while adding one extra menu visit. Compare broad trends across the two arms. A difference in a single heap sample cannot identify retained objects.

The empty-menu run on the same package and browser finished all 55 cycles in 13 minutes 39 seconds with no browser or network errors. Across measured exits the DOM stayed at 1,130 nodes, with 0 dedicated workers, 20 object URLs, 86 listeners, 15 bitmaps, 62 textures and 270–315 buffers. The checkpoint median was 38 ms, p95 was 62 ms and the maximum was 84 ms.

| Empty-menu cycles | Median heap (MiB) | Median backing stores (MiB) | Median embedder (MiB) |
| --- | ---: | ---: | ---: |
| 1–10 | 127.11 | 246.99 | 7.14 |
| 11–20 | 127.53 | 244.98 | 7.39 |
| 21–30 | 126.71 | 242.97 | 7.59 |
| 31–40 | 129.09 | 249.00 | 7.82 |
| 41–50 | 130.75 | 255.07 | 8.20 |

The late increase also appeared with an empty catalogue. Accumulating visible saves cannot explain it on its own. Both trials revisit the same town and collect at the menu. Investigate retained allocations in a longer mixed session before attributing this drift to a leak.

## Mixed eight-hour route

Run `node tools/play-endurance.mjs 480` after building the project. Use Playwright and Chrome with the same version of the paired game as the campaign writer. `ELSEWHERE_DIST` selects the package and `ELSEWHERE_REVIEW` selects the report folder. A short rehearsal such as `node tools/play-endurance.mjs 1 4` completes at least four cycles. The recorder counts wall time and finishes the current cycle, even when it runs past the requested duration.

The test keeps one offline tab open in an isolated browser context. It visits the market, camp, dairy and forest in turn. Each imported campaign has 105,000 to 120,000 synthetic storage records, including empty cupboards, stocked cupboards and names with multibyte text. The run applies a storm with the ordinary weather controls, walks, exports a compressed backup, checks every synthetic record and resumes the saved survivor. It pans the embedded Atlas and travels to a different position. It then starts Horde, alternating outdoor and siege requests. A death ends that encounter. A surviving character saves and quits. The runner clears the synthetic catalogue before measuring the menu again.

The report folder contains two files.

- `endurance.json` records the release and browser, elapsed wall time, resource counters, frame timing, exports, storage volumes, travel and encounter outcomes. The runner writes progress between phases and captures the screen if a step fails.
- `summary.json` separates storm, map, travel, checkpoint and Horde frame gaps and counts browser errors, network requests and surviving workers. Initial and final resource medians cover at most ten menu samples each. JavaScript heap figures, backing stores and embedder allocations are in bytes. Graphics counts track live objects. They do not estimate graphics memory in bytes.

The clock measures a continuous browser session with several survivors. Collection at the menu, the extra probes and competing workloads can change timing. A complete duration alone cannot establish a frame budget, memory allowance or capacity on a different device.
