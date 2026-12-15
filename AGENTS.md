# Keep Elsewhere 3D current with Elsewhere

The atlas and 3D game ship together. This is a standing project requirement. Check `pnpm atlas:check` before and after work. Check `pnpm atlas:check --remote` against the published generator when online.

- Make shared geography, elevation, address, topology or route changes in [Elsewhere](https://github.com/BarneyChambers/Elsewhere). Use the same checkout for the world worker and embedded atlas. Never copy or fork generator code in the game.
- Use `node tools/pair.mjs --stage` from the source Elsewhere repository with this checkout as its partner. Review compatibility with existing saves and test both applications at matching coordinates. Preserve unrelated working changes.
- In this repo run `pnpm build`, `pnpm lint` and `pnpm test`. Commit the exact Elsewhere submodule revision with its corresponding 3D implementation and tests. An uncommitted submodule checkout cannot deliver the update.
- In the independent source checkout, rehearse both pushes with `node tools/publish-pair.mjs`. With permission to publish, use `node tools/publish-pair.mjs --push` to send the source commit first, then this game commit. Verify the published pair with `node tools/pair.mjs --remote`. Report any drift instead of leaving it unnoticed.
