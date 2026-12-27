# Building and inspecting Elsewhere 3D

[Run the game](../README.md#run-locally) · [Code map](../CODEMAP.md) · [Generator map](https://github.com/BarneyChambers/Elsewhere/blob/main/CODEMAP.md) · [Dedicated server](Multiplayer.md#hosting-options)

Run the commands from the repository root. For a new checkout, follow the [installation instructions](../README.md#run-locally) first.

## Comparing builds

Build the same clean game revision, pinned atlas and lockfile on each machine. Use the Node and pnpm versions in the [parity workflow](../.github/workflows/atlas-parity.yml). Run `pnpm build --parts` and `pnpm verify:release`. The candidate jobs print the same component sizes and SHA-256 digests. The log contains no game assets.

Compare the game and atlas manifests first. If the game build codes differ, check the scripts, styles, licences, embedded atlas and character report in the build log. If the codes match but the HTML files differ, compare the named payloads. The release payload includes the source revision, so a GitHub test merge and a local topic commit can differ there. The asset register records the latest change visible in each checkout. Shallow histories can show a different commit for an identical asset.

## Updating an existing checkout

The **Build** code in the lower left of the title screen identifies the game and atlas used for multiplayer. To update a clean checkout on `main`, run `git pull --ff-only`, `git submodule update --init --recursive`, `pnpm install --frozen-lockfile` and `pnpm build`. Reopen `dist/Elsewhere 3D.html` and compare the code with your teammates. The build also writes the Wardrobe and Motor Pool beside the game.

If you already cloned the repository, run `git submodule update --init --recursive` to fetch the pinned world generator. `pnpm dev` watches the game source. Refresh the page after a rebuild. `pnpm lint` and `pnpm test` check the code and simulations.

Distribute **dist/Start here.html** beside **dist/Elsewhere 3D.html**. The [player help](../src/player-help.js) supplies the offline sheet, the in-game Field guide and the wiki. Update the dated limitations for each version. Release verification checks that the exact guide and build match.

Run `node tools/input-review.mjs` after building with Playwright and Chrome available. A fresh offline profile uses `?capture=off` with the capture API unavailable. It compares exported camera positions and angles after a drag, missed release, pointer cancellation, simulated fullscreen and focus events, pause and resume. Check `dist/review/input-*/report.json` with the saved screenshot and synthetic backup. Permission changes and controller reconnects use the state models in `tests/game-pointer.test.mjs` and `tests/gearbox.test.mjs`. Physical input and window-manager behaviour still need review on each platform.

The same isolated browser setup supports these additional checks.

- `node tools/offline-review.mjs` denies fullscreen and clipboard access, checks the manual copy fallback and plays Exploration offline. It zooms and moves the embedded atlas, exports a portable HTML world, resumes the original survivor and validates a JSON download from the reopened standalone world. This covers the local file and its built-in atlas. Third-party online hosts require their own checks.
- `node tools/loading-review.mjs` stops a new seed and an existing survivor’s sector batch. It verifies the local slot is available again, cancels a planned trip in place and retries an interrupted destination. The last checkpoint must resume at the new location.
- `node tools/session-review.mjs` holds one worker, storage or file result at a time. It changes the marker, mode, map, seed or panel before delivery. A stale reply must leave the new screen and target alone. It also checks that going home retires the old worker and that the original survivor still loads.

Run `pnpm review:help` after building with Playwright available to Node. The [offline walkthrough](../tools/help-smoke.mjs) opens the sheet with scripts disabled, then uses clean browser profiles to try launch, reduced detail, remapping, the Field guide, both export paths and recovery at a moved file location. It uses an isolated synthetic run. Screenshots, downloads and the result go to a fresh directory under `dist/review`, or to `ELSEWHERE_REVIEW` when set.

For a separate human check, give a new tester only the two packaged HTML files and a clean profile. Ask them to find the launch instructions, change a key and the graphics level, export from their first game and restore the file in a second clean profile. Have them find the matching limitations and the browser report. Record any point where they needed another explanation.

Run `pnpm review:play` after building to test the packaged game in an isolated, offline Chrome profile. Install Playwright where Node can resolve it, as for the multiplayer browser test. Set `ELSEWHERE_BROWSER` to another installed Chromium channel or pass `--hardware` to require a recognised hardware renderer. Set `ELSEWHERE_REVIEW` to a new evidence folder or use the timestamped default under `dist/review`. The run opens the game with automatic mouse capture disabled. It checks the exact build ID, all modes, movement, map, inspection, atlas, a decoded JPEG, import rejection, backup and recovery, and leaves screenshots and a machine-readable result beside a synthetic save. Use `pnpm review:recovery` to exercise denied fullscreen and audio, real WebGL interruptions in preview and play, photo encoding, a previewed support report and backup with WebGL and workers unavailable. The graphics test needs a browser with the WebGL context-loss extension. It records restoration timings and screenshots in a new evidence folder.

Run `pnpm atlas:check` to compare the local generator with the committed pin, the staged revision and its save identity. Add `--remote` to compare the default Elsewhere branch as well. Both checks are read-only. See [shared world data](Geography.md#shared-world-data) before changing the pin.

### How the game checks run in CI

The [scheduler](../tools/test-shards.mjs) discovers every `tests/*.test.mjs` file on the checked-out commit. It assigns the longest files first, allowing for the preceding atlas or production checks on each runner. [Sixteen jobs](../.github/actions/game-tests/action.yml) run four Node processes each. They share the checkout and setup with twelve standalone atlas jobs and four production jobs. Only the two package runners build the game. Those runners still compare the Linux and Windows packages. The two survey runners start independently. This keeps the initial workload to twenty jobs. The estimate counts production checks in full and uses the observed one-in-two rate for fresh atlas runs. The assignment stays identical across runners, even if their report lookups differ. A missing timing estimate uses the default weight. To inspect a group, run `node tools/test-shards.mjs game 1/16`. The [CI entry point](../tools/ci-tests.mjs) passes the ordered paths directly to [Node’s test runner](https://nodejs.org/docs/latest-v24.x/api/test.html#runoptions) so large files start first. Each file still runs in its own process. Each job [checks its JUnit report](../tools/test-reports.py) against that list. Missing files, skipped cases and test failures block the release.

CI splits the largest render loops into two contiguous ranges with [one helper worker](../tests/render-ranges.mjs). Seed indices and replay intervals stay fixed. The parent combines the complete image sets, counts, maxima and changes before applying thresholds. Local runs measure one range in the test process. The separate parcel, stair and district walk files can be run directly with `pnpm test`.

Production dependencies get a separate check. One job runs the handshakes, Getty coverage, interior and residential stress cases. Three jobs divide the production test list, including every AAT file and both atlas suites for fabric and dwellings. The [atlas survey](Atlas-survey.md) runs independently and still verifies every part against the exact game and atlas revisions.

To refresh [timing estimates](../tools/test-weights.json), download all `test-reports-*` and `atlas-test-reports-*` artifacts from one or more successful Linux runs into separate folders. Include fresh atlas reports when refreshing both sets of estimates. In Bash, run `python3 tools/test-reports.py --weights tools/test-weights.json reports/*/game-tests.xml reports/*/atlas-tests.xml` from the game root. Adjust the glob to match the download. The script sums case durations by file and takes the median across runs. Files under 2.5 seconds use the default. Review estimates after moving tests. They only affect ordering and assignment.

### How the atlas checks run in CI

Every run checks the game’s current atlas pin and save compatibility. For the twelve standalone atlas test shards, the [workflow](../.github/workflows/atlas-parity.yml) can cite one complete set of passing JUnit reports on `main`. The [lookup](../tools/atlas-results.mjs) reads GitHub Actions metadata only. It compares the pinned atlas commit, the entire workflow and lookup program, shard count, Node version and executable, Git version, runner image and architecture, locale and Node options.

Only the first attempt of a successful push to this repository’s `main` can supply all twelve reports. They expire after 14 days. Partial, mismatched, missing or inaccessible reports trigger fresh tests. A reuse links to the source run in the job summary and leaves its expiry unchanged. Pull request reports cannot seed later runs. The game suite, survey, production parity checks and package comparisons run as usual.

To run the standalone suite again, rerun the jobs or dispatch **Atlas parity** with **Run the standalone atlas tests even with a matching result** checked. Clear that option to exercise the normal lookup on a manual run. See GitHub’s [artifacts API](https://docs.github.com/en/rest/actions/artifacts) and [workflow runs API](https://docs.github.com/en/rest/actions/workflow-runs) for the metadata checked.

## Studios and reference guides

An item’s **Inspect in 3D** button loads its game geometry in a separate viewer inside the wiki. The scene uses studio lighting, the original fabric textures and the fitting worker’s bind pose. No character, save or world is needed. Search first to limit **Prev** and **Next** to those matches. With WebGL 2 unavailable you can still read the article and preview printable colours.

Run `pnpm wiki` to build the searchable **Elsewhere Wiki** in `dist/Elsewhere Wiki.html`. Open it offline, or run `pnpm wiki --serve` for [the local wiki](http://127.0.0.1:4176/). It pairs player guides with sources and tests in both projects. The car, bike, item and occupation pages come from game data. The feature log and both code maps supply the implementation index. Rebuilding the production review also refreshes the wiki.

Run `pnpm scene --sample` for a [procedural scene inspection](Scene-inspection.md). Replay a compact capture, compare contacts and examine the original camera, source geometry, terrain, water, colliders and infected together in **dist/Scene inspector.html**.

Run `pnpm content:check` for the [gameplay tables](Authoring.md). It checks recipe commands, loot, occupations, dialogue, mission dependencies and encounter rules before each build. `pnpm content` writes the assembled tables to `dist/Content catalogue.json`.

Run `pnpm text` for the [player text catalogue](Language.md) and its offline review page. `pnpm text:check` validates the source and expanded reading test. `pnpm text:preview` builds a separate QA game with longer text and reordered values.

For a searchable offline map of both projects run `pnpm codemap` after installing dependencies in a recursive checkout. Open `dist/Code map.html` to explore a system, follow a change from the atlas into 3D, or look up a file, symbol or test.

**[Motor Pool](Motor-pool.md)** builds and previews procedural vehicles. Run `pnpm build` and open `dist/Motor Pool.html`, or visit [/motors](http://127.0.0.1:4173/motors) on the local game server. Choose from 100 cars and commercial vehicles, 60 motorbikes and 30 bicycles. Use **Customise → Fittings → Owner history** to choose a factory finish, repairs, club colours or signs of long service. Reroll compares the fitted bodies and keeps your manual choices. Send any build straight to Exploration.

Open `dist/Bodies.html` after a full build to see ten body types in motion. Run `node tools/wardrobe.mjs --builds` to update just this offline viewer.

**[Boat Yard](Boats.md)** covers all 53 boat designs. Run `pnpm boats` and open `dist/Boat Yard.html`, or visit [/boats](http://127.0.0.1:4173/boats) on the local game server. Choose a deck outfit and paint scheme, inspect the helm and drive, or export a GLB. Copy a build code into the Explore Motor book to pilot the same design.

Run `pnpm wardrobe` to refresh the offline [Wardrobe](Wardrobe.md) in `dist/Wardrobe.html`. The local game server also serves [the studio](http://127.0.0.1:4173/wardrobe).

For the offline **High & low** tour, run `pnpm guide`. Keep `Field guide.html`, `Elsewhere.html` and `Elsewhere 3D.html` together in `dist`. Open **Field guide.html** and choose a station on S1, board W1 or start a 3D visit at any of 112 locations. The guide reads the pinned generator and checks that each Postcard is still near the right place.

For the railway map and playable entrance links, run `pnpm build` followed by `node tools/underworld-atlas.mjs`. Open `dist/Underworld.html`. The [Underground guide](Underworld.md) covers the routes and map options.

## Architecture studies

Run `pnpm build` and then `node tools/architecture-lab.mjs`. Open **dist/Architecture.html** to rotate a generated building, change its climate, search a Getty branch or save a PNG. Try AAT `300005694` from seed 0 to find a ger. Use **Overhead** at seed 439 to see a riad garden. The links underneath the filters open Getty records. Hover over a term for its scope note. The viewer runs offline.

**Visit a building** lists 21 examples in generated towns. These are separate from the single-parcel studies. Choose an address and open the atlas or the 3D exploration start. Keep all three HTML files together. The lab build checks each address against its named world, including the actual entrance, and stops if a site needs review.

For reproducible exports, run `node tools/architecture-study.mjs house.png --seed 104` or intersect Getty branches with `node tools/architecture-study.mjs house.png 300005694 300014107`. Parcel seeds describe individual designs. See [the shared schema, coverage and construction references](https://github.com/BarneyChambers/Elsewhere/blob/main/architecture/Architecture.md). The atlas pin check, integration tests and 4,096 image comparisons run in the atlas parity workflow.

## Survival supply trials

Run `node tools/supply-trial.mjs --start farm --route home --days 7` from this checkout. Use `--help` for other starts, rules and choices. The runs use private in-memory snapshots and leave player slots alone. The multi-season comparison is opt-in. See the [supply trial notes](Supply-trials.md) for the limits of these figures and the 96-day results.

## Production review

The [release assessment](Production-readiness.md) and [worklist](Production-backlog.json) cover 237 items across 29 disciplines. Search **Regional architecture** for the [seven tasks in the district overhaul](Regional-architecture.md). The first 221 findings use game revision `0b28c92`. Run `pnpm review` after installing dependencies to build a self-contained, searchable review in `dist/Elsewhere 3D - Production Review.html`. Filter by milestone, evidence or owner, open a work item for linked dependencies, and export a filtered CSV. **Follow-ups** shows later work against the original findings. A check mark records a personal review on this browser.

In **Feature log**, search for **Geography Halcyon** to see all 100 features from the [geography index](https://github.com/BarneyChambers/Elsewhere/blob/main/docs/Feature-map.md). **Start at Postcard** opens a playable starting point with drag-to-look enabled for that visit.

Search for **building interiors** to see the five tasks added against `aa07870` and the original access checks. Open any of these tasks and expand **Compare interiors** to see the [12-stop sample](Interior-sample.json). Run `pnpm review:interiors` to measure the current generator without overwriting that baseline.

With `pnpm start` running, [start outside the five-storey clinic](http://127.0.0.1:4173/?capture=off#seed=Salt-1XQQGTC&x=13.594418&y=132.054403) in Exploration. Choose **Start game**, face the door and press **E**. For a timed camera sweep, open the [clinic benchmark](http://127.0.0.1:4173/?capture=off&benchmark=workplace&interior=clinic). The [interior handoff](Architecture-handoff.md) includes more workplace tests, study views, results and remaining work.

To visit a street from the review, keep the two HTML files from `pnpm build` and `pnpm review` in the same folder. For local servers, start the game with `pnpm start` and run `pnpm review --serve` in a second terminal. The [interiors review](http://127.0.0.1:4175/#search=building+interiors&item=WLD-10) then opens postcards on port 4173.

The [outfit review](http://127.0.0.1:4175/#search=zombie+outfits&item=ART-12) includes [200 infected occupations and loot tables](Zombie-outfits.json). Open any of its four tasks to filter by setting, inspect the eight super-rare encounters or export a CSV. The original audit statuses record the baseline. Follow-up notes point to the implementation.

## Performance

Press **P** during play to record the latest 300 frames. Reproduce a hitch, then use **Esc → Export timings**. The JSON stays on your computer. Run [the 20-second horde benchmark](http://127.0.0.1:4173/?benchmark=Ember-Field&capture=off) at a fixed window size. It reports FPS, 1% low, frame timings and crowd counts. Use **Export timings** on the results screen to keep the full run. The active count includes off-screen actors. Results depend on display refresh rate, renderer, resolution and settings. Adaptive resolution is suspended for the test. For slower machines, select **Balanced** or **Performance** in Settings. See [timings and limits](Performance.md) for the comparison and how to read **P**.

The terrain worker streams 128 m sectors. Instanced cars, scenery and infected share meshes. The survivor uses blended skeletal animation with foot placement and hand adjustments. The crowd samples precomputed bone transforms on the GPU and shares navigation work. See the [art, motion and sound sources](Art.md).

The [visual review](Visual-review.md) compares the original Wrenwall routes against the reference. Local terrain samples a 16 m lattice, with a finer 2 m mesh. Village grading tapers inside the extent, rural detours cut across slopes and exposed bends have steel rails. Map coordinates and road paths are unchanged.
