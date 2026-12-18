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
