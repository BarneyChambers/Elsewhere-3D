# Multiplayer acceptance ledger

17 December 2026 · deployment 4797b7bd323d · atlas 6fab93b

## Verified on the deployed service

- The current HTTPS endpoint returned success after rollout. The key-protected browser response was accessible to the owner. Both existing worlds and both saved characters loaded from verified backup copies before the rollout.
- Two independent WebSocket clients on the public service saw each other move, switch weapons, aim, shoot, reload, jump, land and crouch. Both saved and the guest returned with the same ammunition.
- In a different live Survival world, both clients shot infected. Each received one kill. Both saw both deaths and the guest reopened with the same kills and ammunition.
- Two headless Chrome clients used the verified local HTML against the public WSS service. Both rendered the peer and received the other client's 11 shots exactly once. F8 opened and closed.
- The temporary test rooms were removed after the sessions. The two original catalogue entries retained their timestamps. No original character was used for gameplay tests.

## Scenario coverage

| Scenario | Evidence | Remaining verification |
| --- | --- | --- |
| A · Two friends | Live two-way action, combat and graphical tests above. Automated local clients also gathered supplies, built a barricade, spawned a car and reopened guest-first. | Play through the entire sequence together in live browsers with different devices, including environmental interactions and audio. |
| B · Cooperative combat | Ten simulated players fought roughly 100 infected in the same generated town in both local WSS and isolated Vultr runs. Kill visibility and restart were checked. | Coordinated indoor fights with human aim, varied weapons and simultaneous construction or looting. |
| C · Dense town | Local WSS trials at 25 and 50 simulated seats measured 9.99 to 10.04 snapshots per seat per second. At 50 seats, a ten-minute mixed-weapon trial with added latency delivered 299,938 frames, 13,846 accepted shots and all 172 credited deaths to every client. The horde fell from 250 to 77. Peak RSS was 2,270 MiB. Subsequent 90-second defences held 10.00 Hz at 25 and 50 seats with passive WAL maintenance. A first 25-seat attempt ended with a simulated player death. Earlier Chrome trials rendered 48 additional actors. | Exercise moving vehicles, interiors, sustained horde density and more graphics hardware. Check longer-term memory use, slow SQLite writes and capacity on deployment hardware. |
| D · Large stress | On 18 December 100 simulated WSS clients faced 500 infected at 4.40 snapshots per seat per second. A separate 200-seat run reached 1,000 infected at 1.87 snapshots per seat per second. All 125 and 189 credited deaths converged. An earlier two-browser timing fix restored all 22 measured remote shots at 100 seats. | Both stress populations remained overloaded and unsupported for production. |
| E · High latency | Two graphical clients at 100 and 250 ms retained immediate local firing feedback. A separate sweep included 0, 20, 50 and 150 ms. In local WSS driving trials, a driver and passenger towed a loaded caravan with 100 and 250 ms of added round-trip delay. | Test lower-tier devices, different regions, full-size displays and sustained physical input. Check the moving vehicle in live browsers. |
| F · Loss and jitter | 1%, 3%, 5% and 10% kernel drop trials passed with TLS and application jitter. Separate trials introduced ordered stalls, duplicates, bandwidth limits and reconnects. | Long-haul retransmission, correlated wireless loss, cellular handoff and realistic congestion during a firefight. |
| G · Persistence | Five simulated Survival clients restored a live snapshot in a fresh loopback gateway. All five seats and 21 credited deaths matched, a guest joined first and a new checkpoint committed. A separate five-seat Exploration restore preserved one wall, four kits and one diary after 30 competing rounds of building, loot and seat actions. Stale sockets and failed revisions could not overwrite accepted state in regression tests. | Recovery on a separate physical host and live rollback. |
| H · World traversal | Automated relocation crossed sector boundaries in rooms of 2, 5, 10 and 25. Four simulated WSS clients exercised a continuous 4,499 m drive across 42 sectors in forest and grassland at 250 ms added RTT. Two roadside observers saw the occupied car pass and disconnected, reducing active seats from four to two. Each traveller received the other occupant’s entry and exit transitions. Client replicas replayed pending controls in 3,627 driver frames. Driver correction was 0.260 m at p95. A fresh local gateway recovered all four profiles, the car and the loaded caravan. | Repeat with dense traffic on different devices, physical controls and browser rendering. |

## Implemented with limits

The following three checks used simulated clients and local assets on 18 December 2026. They are separate from the deployed service observations above.

- [Vehicle replay](../tests/net-prediction.test.mjs) runs up to one second of pending driver controls against a private copy of contacts, suspension and towing state. Other occupied cars coast at the last reported rates. The passenger follows the driver's clock and can replay the last input for 90 ms. Unreported steering, later impacts and missing road geometry can still require correction. Long drives on real networks need further verification.
- [Peer motion](../tests/peer-motion.test.mjs), [three detailed character rigs](../tests/peer-view.test.mjs) and [crowd rendering](../tests/peer-crowd.test.mjs) cover vault arcs, chair transfers, working doors, manual shifts and passengers following a local or remote driver. Distant characters use sampled poses. A blocked passenger approach or a moving vehicle can skip the visible transfer. Sidecar passengers go straight to their riding pose. Cross-device visual and audio review remains open.
- [Shot validation](../tests/shot-network.test.mjs) rewinds the recorded vehicle, trailer, door, panel, barricade and window state for the camera and muzzle rays. The server uses up to 16 samples within 400 ms. Terrain, breakable scenery and physical projectiles remain current. A stale frame or relocated shooter uses current cover.

The following deployment constraints also remain.

- Private cooperative trust is the shipped policy. Public PvE hardening, PvP, player accounts, moderation, cross-region transfers and alternative datagram transports remain open.
- The game service has release identification, health and readiness probes, resource limits, shutdown flushing, periodic diagnostics, backups and a rollback procedure. A complete rollback on the live service was not attempted. Both backup and live data still depend on one machine.

## Regression and release checks

The atlas suite passed all 781 tests. The game passed all 1,776 initial tests and all 1,777 tests after adding the slow-clock regression. These tests cover far more than networking. Specific network evidence is in the [measurements](Network-results.md). The [operations guide](Multiplayer.md) describes reproduction and recovery.

The [ten-minute local soak](Network-results.md#ordered-checkpoints-and-longer-play) used simulated clients and a horde that shrank during play. Longer trials with replenishment and production monitoring are still needed to assess memory and scheduling.
