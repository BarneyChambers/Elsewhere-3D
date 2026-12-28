# Survivor identity across saves and multiplayer

The [shared appearance module](../Elsewhere/characters/appearance.js) is the only implementation of the H1 recipe. The game imports it through the same gitlink as the atlas. Its [wire contract](../Elsewhere/docs/Appearance.md) describes the stable indices and quantization. Browsers and servers load validation code without reading a mesh file.

## Save and restore

The studio and the multiplayer lobby accept a bare H1 code or one prefixed by an outfit. A complete survivor share can combine the stable outfit key, the original DNA and an H1 recipe, separated by periods. Old A and B codes keep their meanings. Keep the DNA when present so older render paths can reproduce the original look and equipment.

The launch draft, remembered starter, direct visit and retry carry the original `human` string. A saved survivor takes precedence over a remembered look. New saves keep the current `humanState` in the personal record. Opening an old save with neither field preserves the legacy appearance. The loader rejects unrecognized recipes, out-of-range intensities and state without an identity.

Call `equipHuman(game, code, savedState)` from [persistence](../src/human/persistence.js) to install a validated code. A game without a custom descriptor pays no ongoing state cost. A snapshot copies the current intensities, so later gameplay cannot alter the copy. The authoritative simulation updates this state while a dedicated replica waits for corrections from its server.

- Hits add bruises, blood, lasting scars and clothing wear. Bruising fades over the game calendar.
- Movement and exertion add grime, sweat and wear. Rain and swimming increase wetness. Swimming and running a shower wash off dirt and blood.
- Facial hair growth, bruise recovery and visible weight loss from sustained hunger advance with each interval lived, including sleep, travel and the final fraction of a minute before death. An immediate save captures that progress. Setting a scenario's clock or synchronizing a multiplayer clock leaves the survivor unchanged.
- Selecting a beard or a positive stubble amount enables growth. With both set to none or zero, a clean shave lasts across sessions. Loading an older save clears unwanted growth from the live condition while preserving the original identity code.
- Sun exposure uses daylight during active play. Infection maps the existing illness value to the six visible stages. Appearance has no effect on combat rules, injury severity, inventory or movement.

## Network boundaries

A browser advertises `humanContract` as `H1.1`, the recipe and asset versions. A Team invitation from an older build continues to use its original position and clothing packets. Compatible peers exchange changes in separate human packets. Relay and dedicated servers require a matching contract before accepting an H1 identity. Existing build and atlas checks remain in force.

The [lobby validator](../src/dna-format.mjs) removes private anatomical values and initial symptom metadata from the code before transmission. The host rejects unsolicited private channels. Local visibility preferences and morph assets never travel. The client receives the seat's public version while online. A locally shared studio code can include all of its author's slider choices, including private ones.

| Path | Identity | Current visible condition |
| --- | --- | --- |
| Local save | Original H1 string | Full precision personal state |
| Remembered starter or retry | Original H1 string | No accumulated gameplay changes |
| Direct Team | Public H1 on change | Separate tag on change |
| WebSocket relay | Public H1 in the seat profile | Pose tag on change and at one-second refresh |
| Dedicated server | Public H1 on first view, profile change and periodic refresh | Separate channel and compact peer updates |
| Shared world checkpoint | None | None |

The eleven-character `humanWear` string encodes the fixed order of `stateDefaults`. Each character carries six bits. Ordinary intensity values use 64 levels, weight has 63 levels centered on zero, and infection has seven values including healthy. Invalid tags are rejected. Updates replace the current state, allowing a fresh sample to repair a skipped packet. Compact multi-seat frames carry the tag at array position 24 and keep the identity with the existing infrequent profile. Conditions can change without resending a mesh, DNA or appearance code. Reuse is scoped to one role and connection epoch. The server's distance grid and the client's peer visibility budget still decide who appears.

### Clothing on a peer

An H1 profile defines its own starter clothes. When the player equips gear, a peer may need both a complete dressed fallback and the subset of items that should cover those custom clothes. A fitted packet prefixes the wardrobe array with `@` and a hexadecimal mask. Bit zero selects the first item, and each successive bit selects the next. The 46-row limit allows at most 12 digits. The original 8,192-character limit includes the prefix. Encodings with leading zeros, out-of-range bits, empty masks or missing H1 profiles are rejected.

No fitted wardrobe is needed for an unmodified H1 starter. Changing back to it clears the old overlay. Explicit outfits still send their complete wardrobe. Direct Team links negotiate `humanLayers: 1` alongside the appearance contract. Earlier links keep the original clothing format. The mask is temporary display data and cannot enter inventory, a save, or a server wardrobe command.

## Visible teammates

[PeerPlayers](../src/peer-view.js) ranks the visible players before closer people outside the camera. A player sharing the local vehicle or boat keeps priority. A conservative sphere covers animated limbs. The last camera projection is discarded when the world origin moves. Until the camera is available, the direction of view supplies the ranking.

Where the street palette is available, 3, 5 or 7 detailed rigs are visible according to graphics quality. Other pedestrians keep an instanced body. At most the same number of unused rigs wait up to a second for reassignment. One rig decode can be outstanding, including across outfit changes and a reconnect. Modes without the street palette retain their original fallback rigs.

The [peer fitter](../src/human/peers.js) applies that same 3, 5 or 7 limit to H1 bodies in all modes. It estimates projected height, adjusts detail for frame time and holds a completed level for at least 45 frames before swapping detail. Moving behind the camera or becoming too small returns to the clothing rig immediately. No slot is taken from the local player or ambient population.

The public bank is loaded once for the visible peers. Only a validated public recipe can reach the shared tailoring worker. A single pending body uses that worker before the street and infected passes. If the worker is unavailable or busy for eight frames, assembly proceeds in an idle callback. The ordinary clothing rig remains visible until a fresh sample confirms the same actor, code, clothing, helmet, blood preference and body condition. A weather update alone reuses the existing fit. A new code, infection stage or weight requires a fresh shape.

Demotion, disconnection or a change of role retires the fit. A late result cannot enter the scene. A private extension or failed public pack leaves the existing clothing rig visible. The last eligible peer releases the bank reservation.

## Checks

Run the relevant focused checks in the game checkout.

```sh
pnpm test tests/human-persistence.test.mjs tests/network-contract.test.mjs
pnpm test tests/human-peers.test.mjs tests/peer-crowd.test.mjs tests/peer-view.test.mjs
pnpm test tests/expedition.test.mjs tests/dedicated-room.test.mjs
```

The dedicated fixture connects two clients to a real worker, tests invalid handshakes and verifies one client's identity and accumulated condition after a server restart. Team tests negotiate capabilities and exercise legacy fallback, private filtering and condition-only updates. The release packer bundles the same ESM validator into the standalone server.

A local CPU sample on Node 24.24.0 with a Ryzen 9 5950X used 1,000 operations per row. Timings cover only the descriptor layer and exclude geometry, rendering and network latency. The seven-edit sample changed age, weight, chin width, hair colour, left iris, dirt and wetness. The dense example changed every channel.

| Operation | Median µs | p95 µs | ASCII bytes per recipe |
| --- | ---: | ---: | ---: |
| Generate adult | 13.6 | 22.4 | — |
| Encode default | 61.1 | 100.1 | 13 |
| Decode default | 14.4 | 24.6 | 13 |
| Encode seven edits | 58.4 | 92.3 | 45 mean |
| Decode seven edits | 15.0 | 22.8 | 45 mean |
| Decode dense example | 53.1 | 73.8 | 1,468 |
| Revalidate cached code | 0.1 | 0.2 | — |
