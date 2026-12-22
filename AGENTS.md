# Keep Elsewhere 3D current with Elsewhere

Start with [the 3D code map](CODEMAP.md) and [the atlas map](Elsewhere/CODEMAP.md). Keep both current as files and feature routes change. Stage the intended paths and run `pnpm codemap:check` to validate coverage, imports and cross-links. Run `pnpm codemap` after committing to rebuild the offline explorer at the final revisions.

## Working across chats

- Fetch both main branches before editing. Compare HEAD, origin/main, the game gitlink and both working trees. Fast-forward clean local main branches only. If another chat owns a checkout, work separately from current origin/main. Keep each change in one checkout per repo and share the paths, base commits and files owned.
- For a quick first pass use `pnpm test --focus tools/atlas-survey.mjs` with the edited paths. Preview with `--list`. It follows direct references and mapped routes only. Include tests for indirect or generated consumers explicitly. Keep the complete suite as the release check.
- During iteration use `pnpm test tests/game-pointer.test.mjs` with the relevant paths. Never run bare Node test discovery locally. Use the shared runner even in worktrees. Reuse the result for unchanged inputs. Run independent lightweight checks alongside tests. Avoid watch servers, repeated builds and browser runs unless required. Use one background browser review and close all owned pages, browsers and servers in finally blocks.
- One integrator owns the gitlink, final build, verification and delivery. Workers report commit, files and focused results. The full release steps below apply once per integrated candidate. For docs and tooling alone use focused checks, lint for changed code, both inventories and pin verification. CI still requires a full game suite and a full matching atlas suite. The [atlas checks](docs/Tools.md#how-the-atlas-checks-run-in-ci) can reuse a complete, exact match from a successful main push. Game-only changes keep the matching pin.
- Group related, locally checked game fixes into one reviewable PR when they can ship together. Keep each topic and its focused checks local. One integrator previews `pnpm batch codex/<batch> codex/<topic-a> codex/<topic-b>`, creates the reviewed branch, checks the combined diff and runs `pnpm batch:check` in its own worktree. See [batching](docs/Batching.md) for the full sequence. Preserve per-issue results. Use separate PRs for independent releases and the paired process for atlas changes.
- Fetch again before landing. Integrate reviewed work into local main when in scope, preserve concurrent changes, and rerun affected checks after resolving drift. Never overwrite another chat's edits. For authorised publication use the paired publisher and verify both remote tips. Report local-only commits, pending checks and blockers explicitly.

The atlas and 3D game ship together. This is a standing project requirement. Check `pnpm atlas:check` before and after work. Check `pnpm atlas:check --remote` against the published generator when online.

- Make shared geography, elevation, address, topology or route changes in [Elsewhere](https://github.com/BarneyChambers/Elsewhere). Use the same checkout for the world worker and embedded atlas. Never copy or fork generator code in the game.
- Use `node tools/pair.mjs --stage` from the source Elsewhere repository with this checkout as its partner. Review compatibility with existing saves and test both applications at matching coordinates. Preserve unrelated working changes.
- In this repo run `pnpm build`, `pnpm lint` and `pnpm test`. Commit the exact Elsewhere submodule revision with its corresponding 3D implementation and tests. An uncommitted submodule checkout cannot deliver the update.
- In the independent source checkout, rehearse both pushes with `node tools/publish-pair.mjs`. With permission to publish, use `node tools/publish-pair.mjs --push` to send the source commit first, then this game commit. Verify the published pair with `node tools/pair.mjs --remote`. Report any drift instead of leaving it unnoticed.

## Compatibility checks

The [atlas parity workflow](.github/workflows/atlas-parity.yml) checks the committed submodule and both communication paths on pull requests. On main it also checks the remote atlas tip after pushes and every six hours. Investigate a mismatch through the paired release process above. The workflow has read-only permissions and never advances the pin. The packed atlas, save records and generation workers must identify the same world generator.

## Protect the user's mouse during development

Run checks without capturing the user's cursor. Prefer Node tests, including the simulated pointer in `tests/game-pointer.test.mjs`. If a game preview is needed in a future session, keep it in the background and use `?capture=off` before the URL fragment. Never request pointer lock during automated tests.
