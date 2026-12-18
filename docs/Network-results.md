# Multiplayer measurements • 17 December 2026

## Local recovery follow-up · 18 December 2026

On Windows with Node 24.22.3, a Ryzen 9 5950X and 64 GiB of memory, five simulated WSS clients played Survival for eight seconds with 100 ms of added round-trip delay and 10 ms of jitter. All five clients saw all 21 credited deaths among 101 infected. The [restore exercise](Multiplayer.md) captured a 540,672-byte online SQLite snapshot and verified it in 76 ms. A fresh gateway process on the same workstation opened only the restored world directory. A guest rejoined first. All five profiles, personal states and shared data matched the snapshot, including the 21 deaths. Loading the guest and host through terrain generation and committing revision 8 from revision 7 took 13.816 seconds including gateway startup and the other three seat checks.

These timings include concurrent local workloads. The exercise checks data integrity and recovery on one computer. Recovery after a physical host loss and recovery times on deployment hardware remain unverified.

## Local population checks · 18 December 2026

Short 50-seat Survival runs reached the requested 10 snapshots per second after the simulation and transport changes. The local 100- and 200-seat trials still overloaded the simulation. These figures describe simulated clients on one Windows workstation. They establish neither a production population limit nor a rendering budget.

The same Ryzen 9 5950X workstation ran the Node 24.22.3 gateway, simulation, atlas and loopback WSS clients. Each run used the Rye seed, nonce 2, 30 Hz simulation, a 10 Hz snapshot target and 25 Hz client controls. The clients waited for everyone to load before activating together. Reachable infected were topped up once, then normal combat reduced their number. All reported deaths reached every client. Each run tested a checkpoint and guest rejoin.

| Build and run | Seats | Seconds | Peak infected | Deaths | Snapshots per seat/s | p95 frame gap, ms | p95 input acknowledgement, ms | Peak RSS, MiB |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Baseline A | 50 | 15 | 256 | 60 | 6.49 | 374.41 | 519.61 | 2,357 |
| Baseline B | 50 | 15 | 256 | 55 | 6.45 | 409.94 | 624.88 | 2,232 |
| Updated A | 25 | 15 | 252 | 107 | 10.00 | 121.10 | 124.59 | 948 |
| Updated B | 25 | 15 | 252 | 107 | 10.00 | 116.54 | 124.37 | 953 |
| Updated A | 50 | 15 | 256 | 139 | 10.04 | 133.15 | 138.67 | 1,512 |
| Updated B | 50 | 15 | 256 | 129 | 10.02 | 125.91 | 134.72 | 1,367 |
| Updated overload | 100 | 10 | 500 | 125 | 4.40 | 375.32 | 517.04 | 2,547 |
| Updated overload | 200 | 8 | 1,000 | 189 | 1.87 | 1,413.84 | 1,939.18 | 5,594 |

The two baseline trials used the source after historical cover and before the multiplayer optimizations. The updated trials include the checkpoint, terrain, hearing, partition, interaction and frame encoding changes plus vehicle and peer motion. Both used Atlas `b0c10db`. Each trial ran separately. Over these eight trials, total host CPU use sampled once a second had a median between 14% and 23% per trial. At least 16 GiB remained available. Peak resident memory includes the harness and its workers. A finite measurement interval can include an extra snapshot at a boundary.

At 50 seats the last observed checkpoint took 154.65 and 152.80 ms in the baseline and 26.11 and 23.59 ms in the updated runs. The host's p95 observed simulation step fell from 62.24 and 66.65 ms to 23.11 and 19.49 ms. These are observations from host frames, so they can miss intervening worker ticks. The 200-seat run had only 14 such samples. Replication batches grew with missed ticks, which left the 100- and 200-seat rooms far below target even with free system memory.

Reproduce the four workloads from the full checkout with OpenSSL available. The 100- and 200-seat commands are short overload checks for a workstation with spare memory.

```sh
node tools/net-sockets.mjs --tls --survival --together --sustain --players 25 --horde 250 --seconds 15 --heap 3072
node tools/net-sockets.mjs --tls --survival --together --sustain --players 50 --horde 250 --seconds 15 --heap 3072
node tools/net-sockets.mjs --tls --survival --together --sustain --players 100 --horde 500 --seconds 10 --heap 4096
node tools/net-sockets.mjs --tls --survival --together --sustain --players 200 --horde 1000 --seconds 8 --heap 8192
```

### Formation defence with latency

The first 90-second attempt used continuous forward motion and ended after 9,086 frames when a survivor died. Two further trials kept the group on the street with alternating short steps. The movement change left the combat rules and death check intact. The commands below simulate 100 ms RTT with 10 ms jitter, a further ordered delay on 3% of messages and 5% duplication. These are application delays on loopback.

```sh
node tools/net-sockets.mjs --tls --survival --together --sustain --players 50 --horde 250 --seconds 90 --heap 3072 --defend --rtt 100 --jitter 10 --loss 3 --duplicate 5 --restart
node tools/net-sockets.mjs --tls --survival --together --sustain --players 50 --horde 250 --seconds 90 --heap 3072 --defend --mixed --rtt 100 --jitter 10 --loss 3 --duplicate 5 --restart
```

Both groups reached 250 infected and finished with 79 active. Each delivered 10.00 snapshots per seat per second. All 50 clients observed all 170 credited deaths in each trial. All deaths persisted across restart. The guest rejoined in 638 and 601 ms respectively. Percentiles use the last 65,536 samples of each metric when that limit is reached.

| Weapons | Frames | Accepted shots | Remote shot events | p95 frame gap, ms | p95 input acknowledgement, ms | p95 shot result, ms | Peak RSS, MiB |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| SMG | 44,998 | 9,600 of 9,600 | 470,400 | 172.40 | 293.92 | 299.55 | 2,090 |
| SMG, rifle and pistol | 45,015 | 9,493 of 9,500 | 465,157 | 173.59 | 293.85 | 302.49 | 2,085 |

The mixed trial accepted 3,230 SMG, 3,223 rifle and 3,040 pistol shots. Four rifle shots met an empty magazine and three arrived during reload. The simulation heap rose from 767 MiB at 10 seconds to 1,489 MiB at 90 seconds. These short tests leave longer-term memory behaviour, sustained initial horde density, moving vehicles and indoor combat open.

### Ordered checkpoints and longer play

The next local trials used the same Windows workstation, Rye world and Atlas revision. The simulation sent each isolated checkpoint to a worker for validation and encoding. The gateway wrote the result in one SQLite transaction before acknowledging it. The four 15-second runs repeated the 25- and 50-seat commands above.

The two additional runs used mixed weapons and the same impaired loopback link as the formation defence trials. Each seat attempted two shots every five seconds after the first 20 seconds to stretch its original ammunition. The group held its position while moving side to side. All 250 infected were requested at the start. Kills reduced the horde over time.

```sh
node tools/net-sockets.mjs --tls --survival --together --sustain --players 25 --horde 250 --seconds 90 --heap 3072 --defend --mixed --conserve --rtt 100 --jitter 10 --loss 3 --duplicate 5 --restart
node tools/net-sockets.mjs --tls --survival --together --sustain --players 50 --horde 250 --seconds 600 --heap 3072 --defend --mixed --conserve --rtt 100 --jitter 10 --loss 3 --duplicate 5 --restart
```

| Seats × time | Snapshots per seat/s | Frames | Infected at peak and end | Credited deaths | Accepted shots | p95 gap, ms | p95 input ack, ms | p95 shot result, ms | Peak RSS, MiB |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 25 × 15 s A | 10.00 | 3,750 | 252 / 156 | 99 | 825 of 825 | 118.97 | 124.99 | 122.38 | 991 |
| 25 × 15 s B | 10.00 | 3,750 | 252 / 146 | 106 | 825 of 825 | 114.92 | 124.43 | 121.53 | 994 |
| 50 × 15 s A | 10.01 | 7,509 | 256 / 126 | 131 | 1,548 of 1,550 | 126.65 | 137.14 | 136.14 | 1,461 |
| 50 × 15 s B | 10.00 | 7,500 | 256 / 125 | 132 | 1,600 of 1,600 | 117.53 | 126.97 | 122.00 | 1,564 |
| 25 × 90 s | 10.00 | 22,499 | 250 / 79 | 171 | 1,776 of 1,800 | 125.33 | 266.48 | 285.72 | 1,167 |
| 50 × 600 s | 10.00 | 299,938 | 250 / 77 | 172 | 13,846 of 13,850 | 149.88 | 278.46 | 284.53 | 2,270 |

Checkpoint timings below are p95 in milliseconds. Capture includes transfer from the simulation. Total measures time on the simulation clock through confirmation of the durable write. The host sampled each newly observed checkpoint once. Nine observations make p95 the slowest observed write in every short trial.

| Seats × time | Observations | Capture | Prepare | Write | Total |
| --- | ---: | ---: | ---: | ---: | ---: |
| 25 × 15 s A | 9 | 9.82 | 12.92 | 26.20 | 65.39 |
| 25 × 15 s B | 9 | 9.75 | 11.53 | 25.96 | 62.55 |
| 50 × 15 s A | 9 | 13.99 | 20.22 | 271.07 | 325.00 |
| 50 × 15 s B | 9 | 14.52 | 22.31 | 54.97 | 110.47 |
| 25 × 90 s | 55 | 10.77 | 15.22 | 30.51 | 66.50 |
| 50 × 600 s | 356 | 18.57 | 22.76 | 89.84 | 155.05 |

The 25-seat defence lasted 90 seconds. All clients saw all 171 credited deaths. The 24 rifle rejections included 23 empty magazines and one unavailable action. The 1,776 accepted shots produced 42,624 remote events. The guests resumed in 489 ms at 25 seats and 617 ms at 50 seats. Both trials verified guest ammunition and credited deaths after restart.

The 50-seat defence ran for ten minutes. All clients saw all 172 credited deaths. Of 13,850 shots, four reached an empty rifle magazine. The other 13,846 produced 678,454 remote shot events, matching 49 recipients per shot. Input acknowledgement p99 reached 331.45 ms, shot decision p99 reached 328.76 ms and frame gap p99 reached 215.01 ms. The harness received 299,938 frames for a target of about 300,000. During the sixth minute, delivery fell to 9.97 Hz averaged across seats. The active horde fell to 78 by the first minute and 77 by the second.

The 50-seat run sampled the simulation heap at 1,305 MiB after one minute, 473 MiB after two and 595 MiB after ten. A separate Node performance observer recorded 26 major collections including startup. Heap use in the observer callback stayed between 455 and 465 MiB from the second minute onward. The longest observed major collection lasted 225 ms. Whole-process RSS peaked at 2,270 MiB and ended at 1,831 MiB. Host CPU had a median of 14.72% and p95 of 38.34% across the session including setup. Free memory stayed above 18 GiB.

All 356 checkpoint confirmations observed during the ten-minute run reported success. The gateway still paused for SQLite writes. Write p99 reached 302.08 ms and total acknowledgement p99 reached 358.88 ms. All client commands drained before the final save. Each latency distribution retains up to its most recent 65,536 observations. These trials leave sustained replacement hordes, rendering, long-term memory use and deployment capacity open. The provisional planning limit for the measured deployment remains 25 Survival seats.

### Passenger travel with a loaded caravan

Two local Exploration trips used the [road commands](Multiplayer.md) on the same Windows workstation. Both started with a car and a loaded caravan on a generated Rye motorway. The driver and passenger approached from opposite sides and boarded through normal server actions. A virtual gamepad steered the car and applied the brakes. Both travellers saw the other enter and leave. The saved car, hitch and cargo matched at the destination. The clients read authoritative frames without rendering or predicting the vehicle.

| Seats at start | Added RTT, ms | Travel, m | Sectors | Seconds | Frames | Snapshots per connected seat/s | p95 gap, ms | p95 input ack, ms | Guest resume, ms |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 2 | 100 | 319 | 4 | 35.07 | 700 | 9.98 | 110.88 | 205.72 | 432 |
| 4 | 250 | 1,199 | 12 | 105.69 | 3,493 | 9.99 | 110.03 | 312.11 | 852 |

Both trips crossed from forest into grassland. The largest difference between the reported passenger and car centres was under 0.7 mm. The sampled drawbar stayed connected. On the longer drive the pair passed two stationary observers, who saw both travellers and disconnected in turn as the car left their interest range. This changed the active population from four to three to two. A new loopback gateway loaded the 49,152-byte snapshot guest-first, recovered all four personal saves and committed revision 20 after restoring revision 18. Other workloads ran concurrently. These timings describe the protocol exercise on this workstation.

### Input replay during the drive

With `--replicas`, the 700 m command added two local copies of the vehicle simulation. They streamed their own terrain through a shared client-side generator, separate from the server. Both used the game's normal movement history, seat logic and towing model. The virtual gamepad sent a new input on each server frame and the clients held it through substeps of at most 1/60 second.

The four-seat run covered 699 m and seven sectors with 250 ms of added RTT. It delivered 2,305 frames at 10.00 Hz per connected seat, with a 110.30 ms p95 frame gap and 310.07 ms p95 input acknowledgement. Of 623 measured driver frames, 602 replayed pending controls. The correction between the local driver position and the reconciled vehicle centre measured 0.086 m at p50, 0.137 m at p95 and 0.224 m at p99. Sixteen corrections exceeded 16 cm. The largest was 0.450 m. The passenger followed 3,890 local substeps, including 17 extrapolated beyond the latest sample. No sampled passenger or drawbar separation or missing terrain occurred. A separate gateway recovered all four profiles and committed revision 15 from revision 13.

A longer command repeated that test at the same delay.

```sh
node tools/net-sockets.mjs --players 4 --tls --together --rtt 250 --seconds 500 --heap 1536 --drive 4500 --trailer --replicas --sustain --restore
```

The measured run also preloaded a Node memory observer. The driver and passenger covered 4,499 m through 42 sectors in 368.53 seconds. The road passed from forest into grassland and back into forest. Each roadside observer saw the car and both seats before leaving. The server delivered 11,381 frames at 10.00 Hz per connected seat. Frame gap was 110.53 ms at p95 and input acknowledgement was 312.31 ms at p95.

Of 3,648 driver frames, 3,627 replayed pending controls. Driver corrections measured 0.094 m at p50, 0.260 m at p95 and 0.328 m at p99. The largest was 0.587 m and 259 exceeded 16 cm. Among 23,226 passenger substeps, 250 extrapolated beyond the last sample. The local seat gap was zero, the local drawbar gap stayed below 0.001 mm and neither replica missed terrain. The server’s largest sampled seat gap was 0.70 mm. Whole-process RSS peaked at 982 MiB. Reopening the verified backup on a separate local gateway took 5.72 seconds including guest-first checks and the new checkpoint. The saved revision advanced from 49 to 51.

These trials measure correction on a motorway with a loaded trailer. They exclude graphics, physical controls and unpredictable collisions with other moving vehicles.

### Passive SQLite maintenance

Source `82212aa` repeated the 15-second alternating controls and both sizes of the impaired defence. The two completed defences ran for 90 seconds. Each requested an initial 250 infected with no replacements. The same Windows workstation ran the gateway and scripted WSS clients. A passive SQLite worker periodically copied committed pages while the gateway kept FULL synchronization and the transaction revision check.

| Seats | Duration | Frames | Hz per seat | Infected peak → end | Shared kills | Accepted / fired | p95 gap | p95 input | p95 shot | Peak RSS |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 25 | 15 s A | 3,750 | 9.99 | 252 → 151 | 104 | 825 / 825 | 115.58 | 124.70 | 124.41 | 984 |
| 50 | 15 s A | 7,533 | 10.04 | 256 → 126 | 131 | 1,599 / 1,600 | 121.75 | 132.83 | 132.81 | 1,515 |
| 25 | 15 s B | 3,750 | 9.99 | 252 → 146 | 109 | 825 / 825 | 117.06 | 124.41 | 124.45 | 980 |
| 50 | 15 s B | 7,518 | 10.02 | 256 → 129 | 128 | 1,650 / 1,650 | 116.53 | 127.46 | 128.60 | 1,432 |
| 50 | 90 s | 45,019 | 10.00 | 250 → 79 | 170 | 3,647 / 3,650 | 136.61 | 277.51 | 294.40 | 2,189 |
| 25 | 90 s | 22,501 | 10.00 | 250 → 79 | 171 | 1,786 / 1,800 | 124.67 | 266.55 | 284.30 | 1,106 |

Timing columns use milliseconds and RSS uses MiB. Each completed trial delivered all credited deaths and expected remote shots. Both 90-second trials reopened guest-first after restart. A first attempt at 25 seats stopped after 44.16 seconds when a simulated player died. It had delivered 11,040 frames and 27 successful checkpoint confirmations. The table includes the identical-command retry.

The earlier short controls measured median gateway writes of 24.51 and 23.56 ms at 25 seats and 72.20 and 48.44 ms at 50. The repeats measured 16.56 and 16.59 ms at 25 and 32.19 and 28.82 ms at 50. Each short trial observed nine checkpoints. The longer defences still had slow writes. Write p99 over 54 checkpoints was 79.16 ms at 25 seats. Over 55 checkpoints at 50 seats, it reached 203.56 ms. The provisional deployment planning limit remains 25 Survival seats.

```sh
node tools/net-sockets.mjs --defend --mixed --conserve --rtt 100 --jitter 10 --loss 3 --duplicate 5 --restart --players 25 --tls --survival --horde 250 --together --sustain --seconds 90 --heap 3072
node tools/net-sockets.mjs --defend --mixed --conserve --rtt 100 --jitter 10 --loss 3 --duplicate 5 --restart --players 50 --tls --survival --horde 250 --together --sustain --seconds 90 --heap 3072
```

### Competing for one barricade, item and passenger seat

Five scripted Exploration seats started beside the same parked car on a disposable loopback gateway. Each had a barricade kit. Clients rotated the first sender and competed to build on one patch, recover the structure, take a single diary from the boot and put it back. The host then drove and the four guests competed for one passenger seat. The final round kept the barricade, diary and occupied car in play through the checkpoint.

```sh
node tools/net-sockets.mjs --players 5 --tls --together --rtt 100 --seconds 330 --heap 1536 --contend 30 --sustain --restore --jitter 10 --duplicate 5 --loss 3
```

An earlier trial exposed a successful recovery acknowledgement even when the winner's pack was full. After the fix in `b5d575e`, each of 30 placements, 29 recoveries, 30 claims, 29 deposits, 30 passenger entries and 29 exits produced exactly one successful decision. All five seats won at least one build and one claim. All four guests rode. Across 200.43 seconds the server delivered 10,020 frames at 10.00 Hz per seat. The simulator recorded 354 stalls, 261 reordered messages and 34 duplicates. Other jobs were active on this computer, so these timings are useful only for the scenario.

The stored checkpoint matched the inventories from all five clients, with one wall, four remaining kits and one diary. Loading the backup guest-first on an independent local gateway advanced revision 133 to 135. Saved players return on foot even when the checkpoint was taken while driving. Physical host loss and live rollback remain separate exercises.

## Earlier network results

Unless specified, local tests used Windows, Node 24.22.3, Ryzen 9 5950X (32 logical processors) and 64 GiB RAM. The dedicated server uses 30 Hz simulation and 10 Hz snapshots unless labelled. Triples give p50, p95 and p99 in milliseconds. A completed run measures that workload only. Local tests shared one PC between clients, server and load generator. The Vultr trials are identified separately.

## What to plan for

The live build is 4797b7bd323d. It corrects the remote event timing issue found in the 100-seat browser trial. See [the final verification](#playback-correction-and-second-deployment) for the retest. Most of the following measurements describe release 8ba6d72023cb, which has the same simulation and gateway logic.

Use 25 players as a provisional planning limit for Survival on the existing host. That is the largest tested short run that kept the default snapshot cadence. The server admits 50, and larger populations still overload it. Successful saves and consistent kills can coexist with unacceptable input and event delays.

## Before changing the code

Game aa3eeb2 with atlas 68fc8bf. Two real sockets could persist and reopen a car and barricade. A third seat failed at admission, the engine and persistence. The old snapshot clipped the nearest infected at 56. A delayed stationary snapshot erased 150 ms of client movement. Server combat omitted the rendered shoulder offset and ignored target history. A 0.66 m offset changed a stationary false miss from 100 HP to 22 HP. Moving the target 0.75 m before receipt caused the miss again. An intervening reload hid a shot sampled as one weapon phase.

Camera input was already local. With two headless Chrome WebGL contexts, even the older implementation had p95 mouse event to submitted draw under 11 ms at 250 ms simulated RTT. The original report of sustained camera lag was not reproduced in this light scene. Rig churn, input correction and main-thread work under density are separate sources of visible hitching.

## First deployment

The first release 8ba6d72023cb was deployed to the existing Vultr K3s deployment. Before activation, two independent integrity-checked SQLite backups were made. Each staging job opened two existing worlds and two saved characters on a scratch copy and saved a fresh three-client Survival room. Its activation backup directory on the snapshots volume was /snapshots/before-8ba6d72023cb-1797545959. The previous manifest and release b5b6ec4b3736 remain on the node. The first health probe during replacement received HTTP 502 and the retry returned 200. The private gate then served the expected 56,002,639-byte gzip response on an authenticated HEAD request.

In a fresh public WSS Exploration room, two independent protocol clients observed movement, aiming, equipment switches, fire, reload, jumping, landing and crouching. Both saved at revision 4. The guest reopened with matching ammunition. In a separate Survival room, each shooter scored one kill. Both clients saw both deaths. The authoritative hits used 33 ms and 200 ms rewind. Both deaths and the guest score survived reopening. The original two catalogue entries retained their timestamps. Eight minutes after the rollout the game pod was ready with zero restarts and 47 MiB reported by Kubernetes at idle. Release checksums matched on the node. The daily job referenced the new release. Only the temporary trial worlds were removed.

Two headless Chrome clients then ran the pinned HTML from a local, hash-verified copy at the public origin with real public WSS and no added impairment. The HTML was instrumented to observe rendering. Both saw moving, projected rigs and F8 toggled correctly. All 22 shots resolved and appeared once on the opposite client. There were no rejections or unmatched events. The clients reported 35 and 43 ms ping. This is one route and a 12-second Exploration sample.

| Seat | Frame | Mouse to draw | Key to movement | Trigger to FX | Shot decision | Peer presentation |
| --- | --- | --- | --- | --- | --- | --- |
| Host | 10 / 10.8 / 12.3 | 10 / 10.8 / 13.3 | 9.9 / 15.2 / 17 | 10.4 / 16.9 / 16.9 | 107.7 / 166.2 / 166.2 | 160.2 / 180.3 / 180.3 |
| Guest | 10 / 10.8 / 12.6 | 9.9 / 11 / 12 | 10.1 / 16.8 / 17.2 | 10.5 / 16.4 / 16.4 | 117 / 162.7 / 162.7 | 160.2 / 180.4 / 180.4 |

## Local browser response

Chrome 158.0.8127.108 used WebGL on an RTX 3090 Ti through ANGLE D3D11. Each 960 × 540 seat ran quality 0, adaptive scaling off, pointer capture off and audio muted. Synthetic input used the normal canvas handlers. A delay shim held application messages for half the stated RTT in each direction. These intervals end at draw or effect submission. Physical input hardware, display scan-out and audible output were outside the measurement. Each RTT window was 12 seconds. Small trigger samples make p95 and p99 sensitive to a single frame.

| Added RTT | Old mouse p95 A / B | New mouse p95 A / B | Old trigger p50 A / B | New trigger p50 A / B |
| --- | --- | --- | --- | --- |
| 0 | 11.2 / 10.9 | 10.5 / 10.8 | 10.4 / 10.5 | 10.5 / 10.9 |
| 20 | 10.8 / 10.7 | 10.7 / 10.8 | 10.2 / 10.7 | 10.1 / 10.3 |
| 50 | 10.6 / 10.7 | 11.6 / 11 | 10.1 / 10.2 | 10 / 10.4 |
| 100 | 10.8 / 10.6 | 10.9 / 11 | 10 / 10 | 10.3 / 10.3 |
| 150 | 10.7 / 10.7 | 10.6 / 10.7 | 10.5 / 10.2 | 10.4 / 10.3 |
| 250 | 10.7 / 10.6 | 11.3 / 10.9 | 10.3 / 10.1 | 10.4 / 10.3 |

The sweep used baseline build 5e6d67d and intermediate ed0e2dd. The first deployment’s 8ba6d72 run below includes a drain interval to count delayed peer effects. Both clients together resolved 42 of 42 shots with no duplicate presentation. Mouse and trigger response stayed local. Network confirmation and peer presentation still took hundreds of milliseconds at high latency.

| Seat | Frame | Mouse to draw | Key to movement | Trigger to FX | Shot decision | Peer presentation |
| --- | --- | --- | --- | --- | --- | --- |
| 100 ms A | 10 / 10.5 / 11.3 | 10 / 10.5 / 11.4 | 10 / 10.5 / 17.5 | 10.4 / 17.4 / 17.4 | 171.2 / 181 / 181 | 220 / 240.6 / 240.6 |
| 100 ms B | 10 / 10.5 / 11.4 | 10 / 10.5 / 16.3 | 10 / 10.7 / 16.8 | 10.5 / 16.4 / 16.4 | 181.3 / 249.9 / 249.9 | 210.4 / 262.3 / 262.3 |
| 250 ms A | 10 / 10.6 / 10.8 | 10 / 10.6 / 10.7 | 10.1 / 10.5 / 10.6 | 10.1 / 10.6 / 10.6 | 331.4 / 361.2 / 361.2 | 370 / 399.7 / 399.7 |
| 250 ms B | 10 / 10.7 / 11 | 10 / 10.7 / 11.1 | 10 / 10.7 / 10.7 | 10.2 / 11.1 / 11.1 | 320.7 / 389.5 / 389.5 | 369.3 / 399.4 / 399.4 |

The first deployment’s two-seat benchmark counted 328 corrections above 4 cm. No blended step crossed the 16 cm diagnostic threshold. This threshold does not establish perceptual invisibility or exclude other forms of jitter.

For crowded scenes, both graphical clients had 100 ms simulated RTT. Other seats were moving, firing, unimpaired bots in Exploration. Reusing detailed character rigs reduced frame-time tails in the 10-seat case. The 25- and 50-seat results used intermediate build 576a51d. These runs do not include infected.

| Seats and build | Frame p99 A / B | Mouse p99 A / B | Trigger p95 A / B | Peer p95 A / B | Max peers A / B |
| --- | --- | --- | --- | --- | --- |
| 10 · ed0e2dd | 24.3 / 23.2 | 49.4 / 62.5 | 18.5 / 17.7 | — / — | 9 / 9 |
| 10 · 390c383 | 13.4 / 14 | 16.2 / 15.9 | 18.2 / 17.3 | 230.3 / 240.9 | 9 / 9 |
| 25 · 576a51d | 16.9 / 16.9 | 16.8 / 17.6 | 16.3 / 16.6 | 251.1 / 239.8 | 24 / 24 |
| 50 · 576a51d | 15.8 / 15.3 | 17.4 / 15.3 | 16.8 / 30.8 | 321.3 / 281.6 | 49 / 49 |

### Combined graphical Survival test

Release 8ba6d72 ran a separate 12-second local trial with two graphical seats, 48 moving and firing socket bots and an initial 250 active infected, on the same hardware and browser settings. Only the two browsers had 100 ms added RTT. The server reported a peak of 242 live infected during the measurement window after warm-up. The largest replicated interest sets were 181 and 182 infected. These counts include offscreen actors. Both browsers saw 49 peers and stayed alive. All 22 measured graphical shots were accepted and presented once on the other client. Neither crossed the 16 cm correction threshold. Peer effect delay and confirmation spikes remain visible despite smooth local frame timing.

| Seat | Frame | Mouse to draw | Key to movement | Trigger to FX | Shot decision | Peer presentation |
| --- | --- | --- | --- | --- | --- | --- |
| Host | 10 / 10.7 / 15.5 | 10 / 10.9 / 12.8 | 9.9 / 10.4 / 19.3 | 10.3 / 19.3 / 19.3 | 203.2 / 412.3 / 412.3 | 219.6 / 421.8 / 421.8 |
| Guest | 10 / 10.8 / 15.5 | 10 / 11.8 / 20.8 | 10 / 10.6 / 17.9 | 10.9 / 17.5 / 17.5 | 221.6 / 412.4 / 412.4 | 230.9 / 420.6 / 420.6 |

A separate ten-seat WSS regression with synchronized activation requested 250 infected and peaked at 251 as natural spawning continued. It delivered 10 Hz and all ten observers saw all 47 kills. Restart verified the saved deaths. It used the same 12-second 100 ms RTT profile, ±10 ms jitter, 3% ordered stalls, 5% duplicates and 2048 MiB worker limit.

### Graphical overload check

A separate 100-seat Exploration trial used the same screen settings, two browsers with 100 ms added RTT, 98 bots without added delay and 4096 MiB worker heap. Peak peer counts were 99 and 99. Each browser generated 11 trigger samples. Both received every server confirmation, but neither displayed the other browser’s shots. This failure led to the playback correction described below. Incomplete decisions are excluded from latency percentiles.

| Seat | Frame | Mouse to draw | Key to movement | Trigger to FX | Shot decision | Peer presentation |
| --- | --- | --- | --- | --- | --- | --- |
| Host | 10 / 11.2 / 15.3 | 10 / 11.1 / 17.7 | 10 / 11.1 / 17.1 | 10.3 / 17 / 17 | 433.4 / 562.3 / 562.3 |  /  /  |
| Guest | 10 / 11.1 / 17.4 | 10 / 12.9 / 68.9 | 9.9 / 10.6 / 17.4 | 10.3 / 17 / 17 | 441.2 / 640.5 / 640.5 |  /  /  |

## Real sockets and persistence

The local harness ran the gateway, workers, generated Rye terrain, persistence and WSS clients in one process. Exploration tests included movement, weapons, jumps, crouch and interrupted reloads. The generator used 25 Hz input, 100 ms simulated RTT with ±10 ms directional jitter, 3% ordered stalls and 5% duplicate commands from 25 seats upwards. Up to 10 seats used no duplicates in Exploration. Survival allowed reloads to finish. Each successful restart check reopened the last guest by invitation and compared the saved revision and ammunition. Downstream bytes are measured application payload before TLS and TCP overhead. RSS includes the bots. Step and batch times are samples reported to the host on frames. A batch is one phase of a staggered send. It can cover more recipients during catch-up.

| Trial | s | Hz | Step ms | Batch ms | Decision ms | Down B/s/seat | Peak MiB |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 2 original | 8 | 10 | — | — | — | 52073 | 513 |
| 2 early | 8 | 10 | 2.84 / 4.54 / 6.57 | 0.95 / 1.27 / 1.57 | 190.61 / 264.86 / 345.42 | 59752 | 516 |
| 5 early | 8 | 10 | 3.45 / 5.9 / 8.67 | 2.03 / 2.57 / 3.21 | 188.4 / 265.79 / 311.08 | 62699 | 610 |
| 10 early | 8 | 10 | 4.81 / 7.26 / 14.99 | 4 / 4.96 / 5.67 | 200.77 / 261.73 / 314.4 | 74963 | 759 |
| 25 early | 10 | 10 | 9.11 / 12.32 / 25.54 | 12.08 / 14.65 / 15.92 | 201.3 / 297.71 / 344.29 | 102580 | 1217 |
| 50 early | 10 | 9.89 | 17.02 / 34.77 / 60.51 | 33.42 / 40.44 / 54.73 | 234.88 / 352.17 / 387.77 | 144823 | 2135 |
| 50 final | 10 | 10 | 13.19 / 17.68 / 19 | 7.67 / 11.6 / 17.64 | 200.32 / 286.8 / 326.75 | 136329 | 2105 |
| 100 final | 10 | 4.39 | 39.8 / 45.29 / 45.7 | 63.45 / 67.66 / 75.08 | 425.18 / 538.73 / 586.17 | 113588 | 3544 |

The old two-seat protocol had no per-shot outcome. Its input acknowledgement was 174.46 / 251.75 / 310.09 ms versus 186.8 / 266.39 / 308.45 ms in the first revised run. These are independent of local presentation. In the 2, 5, 10 and 25-seat runs, the host crossed more than 128 m after requesting a 320 m regroup. End-to-end travel took 1423, 1990, 1368, 1508 ms respectively. That measures relocation and reload, not continuous driving.

At 50 seats the final Exploration run delivered all 900 accepted shots to 49 other players each. Another 200 attempts were rejected for empty magazines. The engine reported no late intervals. Phasing, pose reuse and reduced serialization improved the 100-seat result from 3.80 to 4.39 Hz. The last 100-seat run still recorded 323 late intervals, 66.83 seconds p95 join time and 178,200 observed shot events. The 4096 MiB worker heap for that trial exceeds the live 2048 MiB setting. Lower bytes per second under overload reflect fewer delivered frames.

### Local Survival

| Trial | s | Hz | Step ms | Batch ms | Decision ms | Down B/s/seat | Peak MiB |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 10 × 101 | 10 | 9.99 | 5.03 / 8.09 / 14.95 | 4.27 / 6.44 / 7.5 | 198.58 / 279.85 / 313.27 | 61203 | 734 |
| 25 × 102 | 10 | 10 | 7.86 / 9.93 / 11.37 | 11.1 / 13.54 / 14.68 | 201.52 / 308.7 / 393.12 | 88988 | 1167 |
| 2 × 100 | 8 | 9.99 | 2.53 / 3.85 / 17.08 | 0.49 / 0.64 / 0.77 | 390.51 / 680.46 / 854.2 | 39945 | 507 |
| 50 × 250 | 12 | 9.53 | 16.61 / 20.88 / 24.86 | 11.29 / 29.4 / 33.44 | 203.22 / 441.46 / 526.54 | 204845 | 2079 |
| 100 × 500 | 12 | 2.42 | 26.06 / 31.86 / 34.98 | 102.08 / 111.77 / 114.93 | 550.37 / 1301.71 / 1577.57 | 99570 | 3512 |
| 200 × 1000 | 12 | 0.75 | 224.7 / 270.07 / 270.07 | 303.57 / 347.76 / 347.76 | 3276.24 / 5077.45 / 5232.42 | 34375 | 6664 |

| Players | Infected peak | Fired | Accepted | Rejected | Actor hits | Kills seen by all / credited | Restart |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 10 | 101 | 220 | 220 | 0 | 75 | 26 / 26 | passed |
| 25 | 102 | 550 | 542 | 8 | 88 | 27 / 27 | passed |
| 2 | 100 | 44 | 42 | 2 | 17 | 5 / 5 | passed |
| 50 | 250 | 1400 | 1395 | 5 | 298 | 105 / 105 | passed |
| 100 | 500 | 2600 | 1801 | 799 | 393 | 120 / 120 | passed |
| 200 | 1000 | 4000 | 595 | 3405 | 272 | 65 / 65 | passed |

The two-seat Survival run used 250 ms simulated RTT, ±25 ms jitter, 5% delivery stalls, 3% duplicates and 1.2 Mbit/s per direction. The other runs used 100 ms, ±10 ms, 3% stalls and 5% duplicates. The 50 × 250 case supplemented natural spawns once on reachable open ground in the generated town. Measured frame gaps were 94.9 / 340.69 / 442.89 ms. Its five late intervals and p95 shot delay show limited spare capacity. The 100 × 500 fixture waits for all terrain before starting play. It reached 2.42 Hz and p95 shot latency of 1,302 ms despite resolving all 2,600 attempts. At that density the p95 frame batch alone cost 112 ms. This exceeds three 30 Hz tick budgets. The worker used a 4096 MiB heap limit. The 200-seat stress test uses an 8192 MiB limit, well above the entire live game container, with concurrent loading and synchronized activation. That test reached 1,000 live infected but only 0.75 Hz. It resolved 4,000 requests with 595 accepted and 3,405 rejected by cadence or availability checks. All 65 kills appeared on all 200 clients and survived restart. The p95 shot decision time was 5.08 seconds, with 6,664 MiB peak process RSS and a 1,419 ms checkpoint sample. The nine host samples in this overloaded run are too few for precise tail estimates. The 100- and 200-seat Windows tests shared the workstation with a low-volume two-seat Linux soak.

### Isolated Survival job on Vultr

The existing node has eight virtual AMD EPYC Rome CPUs and 15.61 GiB RAM. The tests ran Node 24.24.0 with the game limits of three CPUs, 4 GiB and 2048 MiB worker heap. The isolated job had no persistent volumes, service credentials or external traffic. It loaded the packaged runtime and used plain loopback WebSockets, bypassing Caddy and TLS. Each 12-second trial used 100 ms simulated RTT, ±10 ms jitter, 3% ordered stalls and 5% duplicates. These measurements include the load generator on the same CPUs. The first series overlapped deployment verification. A label such as 50 · 20/8 indicates 50 players with simulation set to 20 Hz and replication to 8 Hz.

| Trial | s | Hz | Step ms | Batch ms | Decision ms | Down B/s/seat | Peak MiB |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 2 · 30/10 | 12 | 9.97 | 2.75 / 5.02 / 7.1 | 0.85 / 1.17 / 1.19 | 176.01 / 246.44 / 370.48 | 40990 | 473 |
| 10 · 30/10 | 12 | 9.99 | 5.14 / 7.44 / 28.85 | 2 / 2.9 / 6.35 | 168.11 / 276.22 / 296.99 | 61655 | 690 |
| 25 · 30/10 | 12 | 10.01 | 9.98 / 13.82 / 16.81 | 6.32 / 8.91 / 13.27 | 182.24 / 282.8 / 344.53 | 87160 | 1206 |
| 50 · 30/10 | 12 | 6.81 | 21.78 / 31.52 / 65.76 | 39.82 / 52.07 / 54.64 | 312.64 / 528.21 / 617.75 | 96552 | 1708 |
| 50 · 30/10 sync | 12 | 7.5 | 25.71 / 43.94 / 71.86 | 38.32 / 48.39 / 57.95 | 281.47 / 457.22 / 552.64 | 100455 | 1865 |
| 50 · 20/10 sync | 12 | 8.94 | 12.7 / 40.76 / 45.01 | 21.16 / 44.84 / 52.08 | 227.54 / 490.42 / 510.2 | 121532 | 1885 |
| 50 · 30/8 sync | 12 | 7.09 | 17.64 / 37.07 / 42.92 | 31.96 / 47.81 / 75.48 | 277.97 / 473.47 / 547.86 | 99504 | 1808 |
| 50 · 20/8 sync | 12 | 7.89 | 24.31 / 40.11 / 67.85 | 15.83 / 37.71 / 47.92 | 229.49 / 373.11 / 439.61 | 111810 | 1839 |

| Players | Infected peak | Fired | Accepted | Rejected | Actor hits | Kills seen by all / credited | Restart |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 2 | 100 | 60 | 60 | 0 | 25 | 8 / 8 | passed |
| 10 | 101 | 300 | 300 | 0 | 83 | 29 / 29 | passed |
| 25 | 102 | 750 | 716 | 34 | 88 | 28 / 28 | passed |
| 50 | 106 | 1300 | 1225 | 75 | 83 | 31 / 31 | passed |
| 50 | 106 | 1450 | 945 | 505 | 88 | 29 / 29 | passed |
| 50 | 106 | 1250 | 1247 | 3 | 90 | 31 / 31 | passed |
| 50 | 106 | 1400 | 1397 | 3 | 86 | 28 / 28 | passed |
| 50 | 106 | 1500 | 1495 | 5 | 94 | 31 / 31 | passed |

The first 50-seat Vultr run reached 49 remote peers per client and timed out waiting for equipment after p95 join of 26.1 s. The ordinary retry completed at 6.81 Hz with 31 kills observed by all. The initial timeout was not reproduced, and its precise cause remains unresolved. Sync rows wait for all terrain before activating players. At 30/10 this reached 7.50 Hz. At 20/10 it reached 8.94 Hz, with worse p95 shot confirmation than 30/10. At a target of eight snapshots per second, 30 Hz simulation delivered 7.09 Hz and 20 Hz delivered 7.89 Hz. Reducing both rates lowered p95 decision time to 373 ms but reduced update frequency for smaller rooms. The production settings remain 30/10. These short tests support a 25-player planning limit for Survival on this host at the default rates. The 50-seat admission cap remains an experimental ceiling.

## Loss, reconnect and queues

The Linux WSL test ran Node 24.13.0 on the same Ryzen workstation with an 11.68 GiB guest. Each 12-second two-seat WSS Survival run used an isolated loopback namespace. A kernel rule dropped established TCP packets randomly in both directions, including acknowledgements. A separate application shim added 100 ms RTT, ±10 ms jitter and 3% command duplicates. There was no additional synthetic loss. The kernel sees local retransmission times, so this cannot reproduce a long-haul loss distribution. Drop counts cover the whole process, including connection and restart.

| Drop probability | Dropped packets | Snapshot Hz | Frame gap ms | Shot decision ms | Accepted / fired | Shared kills | Restart |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1% | 13 | 9.97 | 99.41 / 115.68 / 126.41 | 160.95 / 208.63 / 291.26 | 60 / 60 | 6 | passed |
| 3% | 41 | 9.97 | 99.7 / 116.09 / 202.96 | 159.52 / 210.18 / 267.67 | 60 / 60 | 8 | passed |
| 5% | 101 | 9.97 | 99.9 / 138.65 / 197.84 | 172.25 / 250.6 / 315.52 | 60 / 60 | 7 | passed |
| 10% | 169 | 10.01 | 100.49 / 153.57 / 214.24 | 159.59 / 215.41 / 391.95 | 60 / 60 | 12 | passed |

A 120-second two-player Windows Exploration run with 100 ms RTT, ±10 ms jitter, 3% ordered stalls and 5% duplicate commands resolved 528 shots and 6,000 control acknowledgements. It sustained 10 Hz with no reported late intervals. This short run includes periodic checkpoints.

A second two-seat Exploration run lasted 300 seconds on Linux with 1% kernel loss, 100 ms simulated RTT, ±10 ms jitter and 3% duplicate commands. It recorded 342 dropped TCP packets, 10 Hz, 1322 requests, 636 accepted shots, 686 rejections and 636 remote events. Shot latency was 160.33 / 207.91 / 220.04 ms. RSS peaked at 625 MiB and the maximum delayed payload was 23926 bytes. Restart passed. All 686 rejections were for depleted magazines. There were no reported late intervals. Sampled pending commands ranged from 4 to 12 and the last RSS reading was 455 MiB. Ammunition depletion limited the sustained firing portion. Neither run is a multi-hour leak test.

## Controlled engine comparison

The flat fixture uses production game physics and AI with one simulated second of warm-up, moving players and aggressive infected. It excludes the gateway, sockets, peer rows, real terrain, saves and rendering. The batch is the entire room serialized at once at 10 Hz. The tick includes replication on ticks where it falls. Count is the largest reported interest set before rendering limits, not simultaneous drawn rigs. RSS covers the process at the start and end. Spread places each player 512 m apart. The short stress rows estimate failure modes, not capacity.

| Players × infected | Hz | Ticks | Count | Step ms | Total tick ms | Over budget | B/s/seat | RSS MiB |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 2 × 25 | 30 | 300 | 25 | 0.268 / 0.518 / 0.678 | 0.306 / 0.669 / 0.815 | 0 | 17433 | 74 → 100 |
| 2 × 100 | 30 | 300 | 100 | 0.443 / 0.934 / 1.204 | 0.609 / 1.141 / 1.363 | 0 | 41468 | 75 → 104 |
| 2 × 250 | 30 | 300 | 250 | 0.878 / 1.637 / 2.131 | 1.02 / 1.901 / 2.366 | 0 | 88270 | 74 → 106 |
| 2 × 100 spread | 30 | 300 | 50 | 0.444 / 0.928 / 1.175 | 0.563 / 1.094 / 1.395 | 0 | 25372 | 75 → 100 |
| 5 × 50 | 30 | 300 | 50 | 0.42 / 0.886 / 1.118 | 0.618 / 1.21 / 1.479 | 0 | 25414 | 76 → 102 |
| 10 × 100 | 30 | 300 | 100 | 0.808 / 1.361 / 1.585 | 1.049 / 2.333 / 2.726 | 0 | 41393 | 84 → 119 |
| 25 × 250 | 30 | 300 | 250 | 2.016 / 3.195 / 3.604 | 2.401 / 6.121 / 7.085 | 0 | 88111 | 96 → 164 |
| 50 × 250 | 20 | 200 | 250 | 3.315 / 4.753 / 5.582 | 7.339 / 10.567 / 12.179 | 0 | 88229 | 116 → 250 |
| 50 × 250 | 30 | 300 | 250 | 3.242 / 4.471 / 5.324 | 3.715 / 11.226 / 15.4 | 0 | 88215 | 116 → 259 |
| 50 × 250 | 60 | 600 | 250 | 2.213 / 2.97 / 3.691 | 2.321 / 8.448 / 9.497 | 0 | 88207 | 116 → 260 |
| 100 × 500 | 30 | 150 | 500 | 9.014 / 11.27 / 13.053 | 9.888 / 27.191 / 32.911 | 1 | 91238 | 159 → 364 |
| 200 × 1000 | 30 | 60 | 1000 | 30.466 / 34.66 / 42.903 | 32.294 / 86.277 / 105.303 | 24 | 91813 | 249 → 536 |
| 100 × 500 spread | 30 | 150 | 5 | 4.889 / 7.565 / 8.712 | 5.706 / 11.183 / 13.301 | 0 | 10528 | 158 → 220 |

With two players and 100 infected, the original engine encoded only 56 at 67,166 B/s per seat. The final packed representation covered all 100 at 41,468 B/s. At 250 infected it used 88,270 B/s compared with the old truncated 67,488. At 200 players and 1,000 infected, 24 of 60 measured ticks exceeded the 33.3 ms budget. The flat fixture alone cannot establish socket or browser capacity.

## Persistence, bottlenecks and next work

The checkpoint microbenchmark used 100 infected on a flat world with 30 samples after three warm-ups per row. The 50-seat checkpoint was about 2 MB. The comparison isolates changes to snapshot construction and transfer made during this work. The original release had no 50-seat path.

| Pass | Players | Construct ms | Clone ms | Validate and commit ms |
| --- | --- | --- | --- | --- |
| before | 2 | 2.521 / 3.079 / 3.357 | 0.71 / 0.762 / 1.055 | 2.035 / 2.434 / 3.293 |
| before | 10 | 11.714 / 13.167 / 14.06 | 3.481 / 3.907 / 4.959 | 8.541 / 9.3 / 20.752 |
| before | 50 | 57.493 / 66.349 / 83.631 | 18.164 / 20.322 / 20.625 | 40.661 / 44.097 / 51.836 |
| after | 2 | 2.071 / 2.703 / 3.234 | 0.383 / 0.423 / 0.452 | 1.917 / 2.241 / 2.495 |
| after | 10 | 6.939 / 7.495 / 7.654 | 0.546 / 0.573 / 0.602 | 8.168 / 8.745 / 9.176 |
| after | 50 | 30.537 / 32.82 / 36.925 | 1.403 / 1.447 / 1.807 | 39.467 / 41.541 / 46.546 |

Checkpoint construction, validation and database writes can still interrupt processing. At 50 × 250 the last reported checkpoint preparation took 144 ms. The full procedural world and per-seat work cost much more than flat collision. Start by sharing more immutable terrain data during entry, moving save preparation off the simulation path with revision ordering and limiting repeated per-observer serialization. Compare frame gaps, input acknowledgements, shot results and CPU time at the same population before raising limits.

The existing node had about 13 GiB free before rollout. The old game used 53 MiB and the edge 11 MiB at idle with no restarts. The open-file limit was 1,048,576 and listen backlog 4,096. The observed constraint was room processing under load. These tests did not saturate the WAN or establish per-region latency. Keep a single owner and writer per world. Route separate worlds to separate workers or nodes only after measuring contention. Splitting a single world needs ownership transfer, boundary interest overlap and idempotent travel. Extra replicas sharing this SQLite volume are unsafe.

See the [acceptance ledger](Network-checklist.md) for coverage and [operations guide](Multiplayer.md) for controls, rollback and recovery.

## Playback correction and second deployment

The first 100-seat graphical trial exposed a timing defect despite successful command delivery. The sender clock advanced more slowly than the receiver under sustained overload. The client extrapolated a visual position only briefly but advanced its event clock without a bound. It consequently discarded recently delivered actions as stale. In a deterministic replay with 100 ms of simulated motion arriving every 250 ms, the first implementation showed just four of 45 shot events. Bounding the playhead to the extrapolation window and correcting the clock offset on receipt restored all 45. Stale pauses still stop movement.

The following tests used release 4797b7bd323d. Only remote playback changed in the game code after the earlier measurements. The earlier WSS, engine and isolated server tests use the same server logic. The repeated 100-seat Exploration test used the same two browsers, 98 bots and 100 ms application delay. The browsers attempted 22 shots. They confirmed 22 and reported 0 rejections. Across both screens there were 0 repeated events and 0 unmatched events after the drain interval. Corrections exceeding 16 cm were 4 and 4.

| Seat | Frame | Mouse to draw | Movement | Trigger to FX | Decision | Remote presentation |
| --- | --- | --- | --- | --- | --- | --- |
| Host | 10 / 11.2 / 15.6 | 10 / 11.8 / 16.9 | 10 / 11.6 / 16.2 | 10.3 / 16.1 / 16.1 | 422.2 / 525.2 / 525.2 | 427.1 / 520.4 / 520.4 |
| Guest | 10 / 11.1 / 17.2 | 10 / 11.4 / 17.2 | 9.9 / 11 / 16.5 | 10.4 / 16.1 / 16.1 | 425.9 / 520.5 / 520.5 | 435.3 / 539.2 / 539.2 |

### Final local crowd test

The repeated Survival test used two Chrome clients, 48 bots and a peak of 250 live infected at the same settings. The browsers attempted 22 shots. They confirmed 22 and reported 0 rejections. Across both screens there were 0 repeated events and 0 unmatched events after the drain interval. Corrections exceeding 16 cm were 4 and 3.

| Seat | Frame | Mouse to draw | Movement | Trigger to FX | Decision | Remote presentation |
| --- | --- | --- | --- | --- | --- | --- |
| Host | 10 / 15.2 / 20.3 | 10.1 / 15.7 / 20.6 | 9.9 / 18.8 / 24.4 | 10.3 / 24.3 / 24.3 | 218.5 / 491.8 / 491.8 | 280.3 / 330.2 / 330.2 |
| Guest | 10 / 14.9 / 20.9 | 10 / 16.1 / 22.4 | 10 / 12.2 / 17.1 | 10.6 / 85.9 / 85.9 | 222.9 / 544.3 / 544.3 | 290.4 / 555.1 / 555.1 |

The guest's worst trigger sample reached 85.9 ms. With only 11 samples from that seat, the p95 and p99 both equal the maximum. This trial cannot establish consistent next-frame firing under load.

### Final live verification

The live service now runs 4797b7bd323d. Its immediate rollback release is 8ba6d72023cb. Both original worlds and their two characters loaded from the backup in /snapshots/before-4797b7bd323d-1797546976. The public WSS action and save checks passed again. The Survival guest reopened with 2 verified shared kills. Both original entries retained their timestamps after removing all new trial rooms. The live two-browser retest used the same pinned-page method as the first rollout. The browsers attempted 22 shots. They confirmed 22 and reported 0 rejections. Across both screens there were 0 repeated events and 0 unmatched events after the drain interval. The host had no corrections above 16 cm. The guest had ten. Further investigation should correlate individual corrections with input history, collision and frame arrival.

| Seat | Frame | Mouse to draw | Movement | Trigger to FX | Decision | Remote presentation |
| --- | --- | --- | --- | --- | --- | --- |
| Host | 10 / 10.8 / 12.2 | 10 / 10.8 / 16.1 | 9.9 / 11 / 16.8 | 10.3 / 16.8 / 16.8 | 100.4 / 153.8 / 153.8 | 162.6 / 179.6 / 179.6 |
| Guest | 10 / 10.6 / 11.9 | 10 / 10.5 / 16.7 | 10.1 / 10.6 / 16.3 | 10.6 / 15.8 / 15.8 | 116.6 / 161.8 / 161.8 | 150.3 / 179.7 / 179.7 |
