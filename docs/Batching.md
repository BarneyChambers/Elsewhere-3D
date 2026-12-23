# One pull request for related fixes

Keep individual commits and run one set of pull request checks for a group of changes that can ship together. For example, the court, balcony and doorway repairs for a gym make one reviewable change. Ship urgent fixes independently.

## Share progress without restarting CI

Use `set-of-features` in both repositories for ongoing integration. Push events run CI only on `main`. Pull requests targeting `set-of-features` also skip CI. Check each topic locally and keep the results with the commits. Never use this branch as a release check.

Keep a dedicated worktree on the integration branch. Fetch first. Fast-forward to the shared tip and reconcile the latest main before merging more local work. A typical game-only update uses these commands with the actual topic names.

```sh
git fetch origin
git merge --ff-only origin/set-of-features
git merge origin/main
git merge --no-ff codex/gym-court
git merge --no-ff codex/gym-doors
pnpm atlas:check
git diff --check origin/main...HEAD
git push origin HEAD:refs/heads/set-of-features
```

Resolve conflicts, inspect the combined changes and repeat affected checks before pushing. For a new atlas revision keep both worktrees on the same branch name. Stage and commit the matching pin and use the paired publisher with `--topic` for the rehearsal and `--topic --push` for publication. A rejected push means fetch and integrate the other changes.

Freeze a named release from the reviewed commit with `git branch codex/gym-repairs HEAD`. Open the PR from that snapshot so later integration commits can continue without restarting its checks. With an atlas change take matching snapshots in both repositories. Run the combined checks below once per release. Main-bound PRs and pushes to main keep the full workflows. After landing, bring the main merge back into the integration branch, retaining later work.

## Prepare topics locally

Work in clean, separate local branches. Commit each fix and run its focused checks with `pnpm test tests/example.test.mjs` using the actual test paths. Record the test results and any manual checks alongside the issue numbers for the integrator. For a local batch preview before sharing, follow the steps below.

The integrator needs Git 2.38 or newer and the [usual game setup](../README.md#run-locally). Fetch both repositories. In the game checkout, preview at least two committed local branches in merge order.

```sh
git fetch origin main
pnpm batch codex/gym-repairs codex/gym-court codex/gym-doors
```

Review the base, topic commits, diff summary and resulting tree. Copy the printed `pnpm batch --create=…` command. Its token binds the target name, ordered inputs, base and result. If any changed, review a fresh preview. Plain `--create` also works when explicitly building from current tips.

The preview uses temporary Git objects. Creation adds one local branch based on `origin/main`, preserving every topic commit. It never switches a checkout, moves a topic, pushes a branch or opens a pull request. A conflict leaves all worktrees and branches untouched. Resolve it on a topic, retest the affected paths and preview again. All topics must use the current atlas pin. For generator changes follow the [paired release instructions](../AGENTS.md).

## Check the integrated result

Use a fresh worktree. Check its full diff before installing or running the candidate.

```sh
git worktree add ../gym-repairs codex/gym-repairs
cd ../gym-repairs
git diff origin/main...HEAD
git submodule update --init --recursive
pnpm install --frozen-lockfile --ignore-scripts
pnpm batch:check
```

`pnpm batch:check` checks for a clean checkout containing the published game base. It checks whitespace, the remote atlas pin, code maps, lint, offline build, release verification and the full game suite. It rechecks the remote atlas pin, base and candidate after the run and prints the verified commit. If main moves, fetch, integrate the new changes and recheck. For docs and tooling alone use the focused checks in [AGENTS.md](../AGENTS.md).

From the independent atlas checkout, rehearse the [paired release](../AGENTS.md) with `node tools/publish-pair.mjs ../gym-repairs`, using the actual path to the game candidate. This validates both repositories without publishing. A game batch retains the current atlas pin. Reserve `--topic --push` for paired changes that need matching topic branches in **both** repositories.

With publication authorised, push only the verified game branch and open **one draft PR** to `main`. Include the issue numbers and test results for each fix. Review the integrated diff, require passing CI and confirm the same head before merging. Verify the published pair, then close only the issues confirmed fixed. Retire the merged topics once their tips are safely on main.
