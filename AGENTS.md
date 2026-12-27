# Keep Elsewhere 3D current with Elsewhere

Start with [the 3D code map](CODEMAP.md) and [the atlas map](Elsewhere/CODEMAP.md). Keep both current as files and feature routes change. Stage the intended paths and run `pnpm codemap:check` to validate coverage, imports and cross-links. Run `pnpm codemap` after committing to rebuild the offline explorer at the final revisions.

## Working across chats

- Fetch both main branches before editing. Compare HEAD, origin/main, the game gitlink and both working trees. Fast-forward clean local main branches only. If another chat owns a checkout, work separately from current origin/main. Keep each change in one checkout per repo and share the paths, base commits and files owned.
- Run `pnpm test tests/game-pointer.test.mjs` with a few relevant explicit paths. Include indirect and generated consumers. Preview automatic selection with `pnpm test --list tools/atlas-survey.mjs` using real changed paths before choosing `--focus`. Reuse passing results for unchanged inputs. Report focused results and commits.
- Use the shared runner in every checkout. Avoid bare Node discovery, concurrent full runs, watch servers, repeated builds and extra browser sessions. Keep the two-worker local limit. Close owned browser and server processes in finally blocks.
- One integrator owns the pin, release checks and publication. Integrate locally checked topics on `set-of-features`, push that branch without CI and freeze a separate release at the reviewed commit. Follow the [batching guide](docs/Batching.md). Keep the current pin for game-only work.
- Run `pnpm batch:check` on the frozen release. This is a fast local preflight. It accepts explicit test files in place of its default atlas smoke test. Open the draft PR promptly. CI runs full lint, builds, release verification and the complete game and atlas suites. Only a [complete matching atlas result](docs/Tools.md#how-the-atlas-checks-run-in-ci) may be reused. Require passing checks for the exact head before merging.
- Reserve `pnpm batch:full` or bare `pnpm test` for an explicit request or local troubleshooting that needs the full suite. Do not repeat a full local run before or after a green PR. Keep full CI on main.
- Fetch again before landing. Integrate reviewed work into local main when in scope, preserve concurrent changes, and rerun affected checks after resolving drift. Never overwrite another chat's edits. For authorised publication use the paired publisher and verify both remote tips. Report local-only commits, pending checks and blockers explicitly.

The atlas and 3D game ship together. This is a standing project requirement. Check `pnpm atlas:check` before and after work. Check `pnpm atlas:check --remote` against the published generator when online.

- Make shared geography, elevation, address, topology or route changes in [Elsewhere](https://github.com/BarneyChambers/Elsewhere). Use the same checkout for the world worker and embedded atlas. Never copy or fork generator code in the game.
- Use `node tools/pair.mjs --stage` from the source Elsewhere repository with this checkout as its partner. Review compatibility with existing saves and test both applications at matching coordinates. Preserve unrelated working changes.
- Run focused game checks against the new pin. Publish a matching integration pair with `--topic --push` before the release preflight. Commit the exact Elsewhere submodule revision with its corresponding 3D implementation and tests. An uncommitted submodule checkout cannot deliver the update.
- In the independent source checkout, rehearse both pushes with `node tools/publish-pair.mjs`. With permission to publish, use `node tools/publish-pair.mjs --push` to send the source commit first, then this game commit. Verify the published pair with `node tools/pair.mjs --remote`. Report any drift instead of leaving it unnoticed.

## Compatibility checks

The [atlas parity workflow](.github/workflows/atlas-parity.yml) checks the committed submodule and both communication paths on pull requests. On main it also checks the remote atlas tip after pushes and every six hours. Investigate a mismatch through the paired release process above. The workflow has read-only permissions and never advances the pin. The packed atlas, save records and generation workers must identify the same world generator.

## Protect the user's mouse during development

Run checks without capturing the user's cursor. Prefer Node tests, including the simulated pointer in `tests/game-pointer.test.mjs`. If a game preview is needed in a future session, keep it in the background and use `?capture=off` before the URL fragment. Never request pointer lock during automated tests.
