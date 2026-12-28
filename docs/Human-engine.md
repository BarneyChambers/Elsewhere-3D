# Procedural humans · implementation ledger

## Starting pair and boundaries

Game f91359b6 and atlas 3ba06da1 shipped with the same world identity. The atlas is a geographic viewer and generator, with no humanoid renderer. Keep the renderer-independent appearance format, modifier catalogue and deterministic population generator in the pinned atlas. Only the game needs Three.js, skinned meshes, editing, live wear, saves and room transport. Never fork the atlas or include geometry in a network packet.

The existing game already separates its invisible animation reference from the visible wardrobe. The reference carries 56 clips for the hiker, plus contact solvers and weapon, driving, climbing and seated poses. Preserve it as a motion source. Drive a new adaptive rig with the evaluated pose. Keep the current fitted wardrobe for old character codes and instant low-cost fallbacks. Ordinary crowds use shared instanced pose banks, with a small promotion budget and a worker for nearby individually tailored meshes. Keep those costs separate from hero rendering.

Use only graphical data from [MPFB2 revision 30c159e4](https://github.com/makehumancommunity/mpfb2/tree/30c159e4632ce72a6c0c6ec9650987cf432608cc). [Section C of the licence](https://github.com/makehumancommunity/mpfb2/blob/30c159e4632ce72a6c0c6ec9650987cf432608cc/LICENSE.md) covers the mesh, targets, modifiers, textures and rigs under CC0. Implement runtime and tooling independently. Use the indexed OBJ and compressed displacements directly to retain every helper and seam through compilation. No Blender installation or cloud service is required to play. Keep optional adult controls separate from the normal payload. Use opaque clothing for review and never authorize visibility preferences from an imported identity.

## Baseline · before integration

Run `node tools/human/benchmark.mjs` for the CPU comparison. Recorded on an AMD Ryzen 9 5950X with Node 24.24, two warm-ups and 25 generated hiker outfits. Rebuilding the visible geometry took 25.16 ms median, 43.42 ms p95. The first sampled outfit used 19,074 triangles and 929,622 bytes of attributes and indices. A legacy appearance was 53 bytes. Sampling the walk clip, updating the scene matrices and skin palette averaged 0.035 ms over 120 steps. The reference loader includes glTF texture removal and repacking in Node. It is not a player download timer.

Offline baseline build measured 100.66 MiB. A background Chrome session on an RTX 3090 Ti at 1280 × 720 with capture off logged 3 indexed draws and 56,824 submitted triangles per rendered starter frame including shadows. The preview redrew 8 times over 24 browser callbacks at roughly 10 ms each. Chrome's coarse heap sample was 199 MB for the page. Neither the callback interval nor the JS heap measures GPU time or VRAM.

## Work record

- Verified both origin tips, clean isolated topic pair, staged pin and generator identity with `pnpm atlas:check --remote`. Inspected both maps, the studio, motion, wardrobe, saves, peer transport, packaging and atlas bridge. Baseline build and browser smoke passed. Focused regression test exercises the actual skinned outfit and mixer with resource accounting.
- Next checkpoints are the source and licensing register, compressed morph packs, adaptive skeleton, tested descriptor and matching pin. Then exercise rendering, editing and save/room round trips before promotion into crowds. Record the measurements and limitations of each stage here.
- Release gates include code maps, focused tests and the batch preflight, then complete checks on the exact paired draft heads. No geography or save format change is intended.

## Geometry checkpoint

Atlas f6d7b7c adds the ordered schema and bounded H1 codes. On the development machine, 1,000 samples gave 13.6 µs median generation and 14.4 µs median decoding of generated 13-character identities. Seven edits cost about 45 characters. Appearance validation caches up to 64 known-good codes. World compatibility stays at the same generator revision.

[Body compiler and source verification](Human-core.md) describes the two target banks and replay of the import. The manifest records 592 detail targets, 336 adult macro targets and 102 expression targets. The 234 detail groups yield 300 controls with left and right separated, plus 11 macros. The public bank and optional extension have separate checks and budgets. All human data together have a 7 MiB compressed allocation in addition to the original 96 MiB inventory. No other file budgets were changed.

Run `node tools/human/rig.mjs ../mpfb2 --check` against the same checkout. Omit the flag to rebuild. This reads the indexed mesh, rig.game_engine.json and weights.game_engine.json directly from the reviewed Git revision. The compressed bank embeds the source hashes and CC0 declaration. It keeps 53 parent-ordered joints and four normalized unsigned 16-bit weights per vertex. Some vertices had up to seven influences. The worst retained set omits 23.8% before renormalization. Inspect bends and fingers after changing the rig.

At fit time, joint centres are averages of eight transformed vertices each. Bind inverses are translations in character space. At pose time, segments follow the game animator with bind-axis correction, elbow-pole two-link reaching and deformed sole support. The invisible source remains independent of the new palette. Initial tests exercise standing, walking, sprint, crouch, dialogue and death clips at three heights. These validate numeric stability, contact samples and bone lengths. They do not establish visual fit on all animations.
