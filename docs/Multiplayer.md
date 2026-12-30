# Elsewhere 3D dedicated multiplayer

## Play together

1. Open the private host shortcut in Chrome. Choose **New world** if you have worlds already. **Exploration** is a good first trip. **Survival** adds infection, needs and nearby infected.
2. Select **Create world → Copy invite**. Select a separate guest number for each trusted friend. Send each friend only their own link. Keep the owner launcher private. The guest can bookmark the link for later. Anyone holding it can play as that character.
3. Select **Enter world**. Your guest opens the invite, chooses a name and outfit on the first visit and selects **Join world**. Both browsers need WebGL 2.
4. Walk with **W A S D**, interact with **E** and open your pack with **Tab**. Press **Esc** for your invite, server status and **Meet near** when you’re both on foot. **The world keeps running in menus.** Find a safe place before opening one in Survival.
5. Choose **Esc → Save and leave**. Wait for the menu. Other players may stay online. Reopen the host shortcut and select **Play** to continue. The guest uses the original invite. Reopen the shortcut if you refresh the host tab.

Hosts and guests start Survival with a field pack and a watch lantern. Both find weapons in the world. The Armoury shows where to look. Resuming an older survivor keeps the saved pack and kit setting.

### Build and drive together

- In Exploration, find the **Camping supplies** near the starting point. Stand close, press **Tab**, take the barricade and place it while facing clear ground. Doors, repairs, player construction, drops and stash contents belong to the world. Anyone in the world can interact with them.
- In Exploration use **Shift + V** to spawn a car, motorbike or bicycle on open ground. Press **E** to take the driver's seat or lift and mount a fallen bike. Press **Shift + E** when getting off a bike to leave it upright. Each world allows 36 custom vehicles. Nearby players share parked vehicles, fuel, damage, cargo and trailers.
- Visit **/motors**, **/boats** or **/wardrobe** on the same host to browse Motor Pool, [Boat Yard](Boats.md) and Wardrobe. Private hosts apply the game's invitation check to all three studios.
- Have the driver stop. Stand by the vehicle, check the driver's name in the ride prompt and press **Shift + E**. Press **E** to leave when stopped. A single-seater has no passenger place. A companion or another player can occupy the passenger seat. The driver keeps control of steering. A departing driver parks the vehicle and releases the passenger. Saved characters resume on foot.
- **Esc → Export save** still makes a personal solo copy. Browser solo slots are separate. Local cosmetic preferences and photo prints stay outside online checkpoints.
- In Survival, both players can see the night watch and the green circles on the map. Either survivor can light an area. A [watch lantern](Play.md#lanterns-and-night-runners) prevents new spawns within 24 metres on its floor. Marker lamps cover 12 metres, twin work lights 34 and balloon light towers 48. Lit campfires protect 8 metres. Existing infected can still enter.
- On a dedicated server, one **battery station** restores lights, hobs and cooling for everyone on the floor. Anyone can flip the switches. In a direct browser expedition each survivor keeps their own refrigerator, switches and backup supply.
- Dedicated shops have one daily shelf and one till. If someone else buys the last item, the old quote expires. Check the list again for what is left. Your coins, shopping list and purchases stay with your survivor.
- Shelter maintenance and livestock care are shared. Garments, trade progress and trail packs are personal. The separate **Team** option in the solo journal starts a direct expedition.
- In Survival, wounded infected keep their injuries when you leave a district, sleep and return. Another player may finish the encounter while you are away. Returning to the same world restores the shared outcome. A solo export uses the last injuries and deaths your client observed.

### Raid a military base

At [a military base](Play.md#military-bases), one player at a time can pilot each Kestrel. Land and press **E** to hand over the aircraft. Leaving the session in midair returns it to the last take-off point. A truck you drive out of a bay keeps its cargo and position for the rest of the party.

On a dedicated server, the MX-4 driver or Kestrel pilot operates the [mounted weapons](Play.md#mounted-weapons). The server checks the seat and resolves hits. The next driver or pilot inherits the ammunition left in that vehicle.

Each player uses the lift inside **00 Command**. The party shares one B-40 layout and six cases. Divide the supplies before leaving. Use **M → Show lift route** to regroup at the exit.

### Take friends out on the water

Walk to a clear gap beside a stopped boat, or swim to its ladder. With the default bindings, press **E** to board. The first player takes the helm. Each further player gets a free passenger seat. The pilot’s companion can occupy the first passenger seat. A single-seat craft can carry only its pilot.

- **W / S** control thrust and reverse. Steer with **A / D**, hold **Space** to brake or **Z** for harbour speed. Use **F** for navigation lights and **Q** for the horn. At a stop, the pilot can press **R** to refuel or charge and **Shift + R** to repair.
- Each person can press **V** to change their own view. Only the pilot controls the boat. Stop beside a clear bank or over water deep enough to swim, then press **E** to leave.
- When the pilot leaves, the boat stops and passengers disembark. A passenger can take over by boarding again. Departing as a passenger leaves the pilot in control.

The server saves a stopped boat with its position, condition, fuel and lights. Each character resumes outside the hull, on the bank or beside the ladder. If the local terrain has no safe exit during a disconnect, the fallback is that character’s embarkation point.

**Export save** makes a separate solo copy. If you’re piloting, you keep the helm and your view. As a passenger you resume beside the boat, or at your boarding point if the landing area is still loading. Other boats in the local snapshot resume at rest. Exporting leaves the online crew and voyage unchanged.

## How the world runs

```mermaid
flowchart LR
  H["Owner browser"] <-->|"Actions and frames"| E["HTTPS and WSS"]
  G["Guest browser"] <-->|"Actions and frames"| E
  E <--> R["Node gateway and seat admission"]
  R <--> W["Room worker · 30 Hz"]
  W <--> A["Atlas and terrain worker"]
  W --> S["Shared entities and private survivors"]
  S -->|"One capture per room"| C["Checkpoint worker"]
  C -->|"Validated rows"| R
  R <-->|"One writer"| D[("SQLite WAL")]
  D -->|"After commit"| M["Passive WAL maintenance"]
  D -->|"Daily backup"| B["Seven verified snapshots"]
```

### Inputs, simulation and authority

The browser owns the mouse, camera, local aiming, recoil, audio, particles, decals and speculative impacts. The game consumes input and advances the same movement routines offline and online before submitting each draw. Rendering follows requestAnimationFrame. Ordinary controls are sampled at up to 25 Hz with immediate edges. Only the latest held state matters. Discrete tap, shove and jump edges survive coalescing. A paused client sends neutral controls. After 900 ms of silence the server neutralizes input. The browser never waits for an acknowledgement to draw.

The gateway checks the WebSocket origin, build, protocol, connection generation, sequence and limits. The room worker owns movement legality, terrain collision, health, ammunition, loot, AI, construction, vehicle seats and persistent changes. A separate atlas worker builds terrain. Each survivor streams a nine-sector collision ring. Predictive loading favors the destination of fast vehicles. Raider crews, getaway cars, wildlife, doors, containers, structures and nearby infected share room objects. Cameras are never set by corrections.

In Survival, guards can hear a teammate’s footfalls or a noise lure. A crouching survivor with their torch off sees an amber eye as a guard starts to recognise them. That cue belongs to the person being watched. Anyone who joins a warning at the same house sees the time left on the crew’s original countdown. If a player attacks, the crew can fire on the party. A fallen guard leaves one shared bag. The room awards a getaway car to the first player who successfully reaches the driver’s door and takes it. The [two Halcyon encounter starts](Play.md#raiders-and-getaway-drivers) are solo shortcuts. Crews and chases appear during normal shared Survival runs.

A server step consumes only controls received for a live seat. The worker acknowledges the applied sequence and duration held, advances at 20, 30 or 60 Hz with physics substeps and caps accumulated lag at four ticks. Recipients have staggered send phases. At default rates they each get 10 snapshots per second. F8 shows the last observed step and replication batch cost, not a whole-room percentile. The simulation count and active seat count can differ from open sockets.

Each room captures the world and all loaded survivors between steps. A private channel passes that snapshot to one preparation worker shared across rooms. The worker validates the whole group and encodes independent saves. The gateway checks membership and the expected revision, then commits the rows in a single SQLite transaction. Physics continues during routine saves. When someone trades at a shop or takes the camp wall, the room holds the result until the matching write succeeds. A failed transfer closes the simulation so everyone can reconnect from the previous checkpoint. Further save requests wait for the next capture. The room waits for the result before unloading, and reconnects use the last successful revision.

When a dedicated server opens an older room with individual shop records, it reads all seats, including absent guests. A later day replaces an earlier one. For multiple records from the same day, the shop keeps items common to those records and the lowest remaining count and till balance. Each player keeps everything they already bought. Normal daily restocking resumes the next day.

The SQLite writer retains FULL synchronization. A separate worker periodically copies committed pages from the write-ahead log to the database. It uses a passive checkpoint, so an open reader can delay the copy. The worker starts after roughly 1 MiB of dedicated save text. It coalesces pending work and never rewrites survivors or acknowledges a save. After the first successful pass the automatic checkpoint threshold moves from 1,000 to 8,192 pages. A failed worker restores the usual threshold. Neither threshold caps log size when a long-lived reader holds an old snapshot.

The client records up to 240 substeps and discards acknowledged movement, including the portion of a held command already integrated. On foot it replays up to one second of strides and jump velocity against local collision. Small moving errors under 2.5 cm are tolerated. Normal corrections blend by 22%, larger ones by 55%. Errors above 2.5 m on foot, death and seat transitions reset position.

Drivers replay up to one second of keyboard and controller input from the last complete vehicle sample, even when an unchanged transport channel is omitted. The ordinary drive solver runs against private vehicle bodies and breakable records. It computes contact impulses, tyre loads, suspension, towing and the hitch together, including barriers from the new frame. Only motion is copied back. The server owns fuel, damage, loose objects, loot and rewards. New local input can play crash feedback, while replay stays silent. Other nearby occupied cars coast with their most recent velocity and turn rate, including hitch constraints and contact impulses. The next snapshot corrects for changes in throttle or steering.

Passenger cameras, chassis and trailers follow the matching driver’s playback clock. Between snapshots the hitch follows the interpolated car. Beyond the most recent sample, the passenger replays up to 90 ms of the driver’s last motor input against the local road and obstacles. Cabin samples include the physical load of the driver, luggage, trailer and sidecar. They omit inventory contents and camera angles. Steering and braking remain with the driver.

Modified boats travel as a separate channel. The server sends the nearest 48 within 235 metres, with the local hull first, subject to a 42,000-character row budget. Up to 128 nearby empty berths identify departed boats without broadcasting their distant positions. Untouched hulls come from each client’s atlas. Occupants receive a complete local motion sample on every frame, even at rest. Pilots replay at most one second of outstanding inputs against the latest shoreline and other hulls. Passengers and observers share the pilot’s playback clock and hold at the last checked sounding between delayed updates.

### Protocol and convergence

The gateway accepts ordered JSON over secure WebSockets on /ws. Protocol 2 retains the old envelope. The packaged SHA-256 build prevents older clients joining. The client sends the pinned atlas contract with the handshake. The dedicated welcome echoes its identity including seed, mode, nonce, 128 m sector size, east and south axes and generator digest. Sector coordinates use centre rounding on both sides. The existing atlas generator and save identity did not change in this networking patch. Browser builds and the worker must be deployed together.

- A host or invited seat receives one private token. A reconnect supersedes the previous socket generation. A durable world can reclaim the original invitation after a server restart. On reconnect or travel the browser replaces its entire local baseline. Temporary loss retries for up to 45 seconds. A server restart into a new build requires reloading the game.
- Controls and actions share a monotonic sequence. Repeats cannot apply a second time. Decisions accompany the next frame. Key, inventory and world edits invalidate affected channels so even a rejected prediction can converge. Saves carry a separate sequence and await a committed SQLite revision.
- Each observer receives nearby poses on entry at 185 m and departure beyond 210 m, including the driver for a passenger. Two-person frames retain a named peer field. Larger rooms use compact rows with a public seat and connection generation. Outfit identity travels on change or refresh. Timestamped shot, reload, gesture, equipment, injury, vehicle and jump events have their own sequence. Clients adapt playback to sender cadence and jitter and extrapolate for at most 90 ms. Full rigs go to the closest 3, 5 or 7 actors by quality. Other visible characters use instanced animation.
- Dedicated rooms send the vault path and contact height for remote hand placement. Chair poses include the seat height, depth and phase. Nearby drivers and passengers share a chassis and can open opposite doors. A passenger gets the seat immediately. The visible character walks round the car when the path is clear. Moving away can end the animation early. Single-seaters and occupied sidecars offer no ride. Distant characters interpolate a smaller set of vault and chair poses.
- Infected use receiver-local handles, explicit enter and remove rows and up to 256 absolute 24-byte records per frame wrapped in base64. Coordinates are centimetres relative to a double-precision observer. New identities are limited to 96 per frame. Health, attacks and reactions take priority over staggered distant updates. Interest enters at 93 m and leaves beyond 105 m. Dynamic presentation interpolates transforms for up to 110 ms. The rig bank draws up to 250 prioritized infected. An overloaded view can display fewer entities than the simulation owns.
- The simulation assigns one target per infected, preserves a committed bite, shares gunshot awareness and collision bins and staggers distant updates. Each nearby player can attack the same object. A kill updates the shared killed set and creates loot only on the server. Dedicated players do not independently run the horde, mission, survival or wildlife loops.
- A shot carries its serial, equipped weapon, camera-relative ray and server-issued view sequence. The browser predicts ammunition, recoil, sound and reaction immediately. The server bounds origin and direction, checks weapons, ammo, cooldown and obstacles, and reconstructs available target poses from up to 16 frames within 400 ms. Both camera and muzzle rays use the same historical vehicle, trailer, door, panel, barricade and window-board geometry. Moving vehicles interpolate position and heading. Construction and latch changes take effect at the recorded frame. Collision queries leave the live world in place. Unavailable history, a relocated shooter and physical projectiles use current geometry. Terrain and breakable scenery remain current. A shot cannot supply damage, loot or target authority. Results and authoritative rounds repeat for five snapshots. Projectile launches and terminal outcomes share the serial. Up to 64 recent traces remain on the client.
- Ordinary state channels compare serialized values and periodically refresh. Infected and peer dictionaries depend on ordered delivery until a new connection or area baseline. A slow socket above 1 MiB is disconnected for recovery. Inputs coalesce above 32 KiB. Reliable WebSocket traffic still experiences TCP head-of-line blocking. A datagram migration would require independent baselines, retransmission for transactions and changes to the TLS edge. No production QUIC or WebRTC comparison was performed.
- Private invitations are bearer credentials. Keep them off shared screens and out of logs. The first guest retains the original world link. Further guests have distinct random links in the additive world_members table. SQLite WAL commits the world and active characters together at one checked revision. Empty worlds unload. Commits run on request, on departure, roughly every 12 seconds and after dirty actions. One crash can lose uncommitted changes. There is no account service or public PvP trust profile.

The optional Survivor studio code belongs to a player's profile and personal checkpoint. Nearby players receive it with the first pose and every 16th snapshot after that. Movement between updates reuses the same appearance across boarding, seat changes and disembarkation. A reconnect starts a new profile history. Earlier survivors without a code keep their original rig.

### Diagnostics and reproduction

Run `pnpm test tests/boat-party.test.mjs tests/boat-network.test.mjs tests/boat-room.test.mjs` to exercise the generated Claymoor pier. The room test uses two simulated socket endpoints, real simulation and terrain workers, and a temporary SQLite world. It saves while moving, checks both character codes, disconnects the pilot, boards the surviving passenger and reloads the guest first. It measures neither internet latency nor browser rendering.

A paper collected in a dedicated room reserves a parcel at an unopened shelf while its reader is away. Only the item pair travels with the shelf. The story, source and reader’s map pin stay in that character’s journal. Any survivor can collect the parcel once. A reader who rejoins after collection sees the updated journal entry.

Press **F8** in a dedicated game to toggle timing, queue, actor and shot diagnostics. White and gold dots compare the local and server positions, blue marks peers, red marks infected. Fire while open to inspect sampled impact and hit capsules. Report the shot number, outcome and rewind together with build and RTT. Browser event-to-draw and audio dispatch measurements end at submission. They cannot measure monitor scan-out, speaker output or TCP packet loss. Frame sequence gaps are a separate diagnostic.

```sh
node tools/net-load.mjs 50 250 30 300
node tools/net-load.mjs 100 500 30 90 spread
node tools/net-sockets.mjs --tls --players 10 --seconds 10 --rtt 100 --jitter 10 --loss 3 --duplicate 5 --survival --restart
node tools/net-sockets.mjs --tls --players 5 --heap 1536 --survival --together --seconds 8 --rtt 100 --jitter 10 --restore
node tools/net-sockets.mjs --tls --players 2 --heap 1536 --together --drive 320 --trailer --rtt 100 --seconds 100 --sustain --restart
node tools/net-sockets.mjs --tls --players 4 --heap 1536 --together --drive 1200 --trailer --rtt 250 --seconds 170 --sustain --restore
node tools/net-sockets.mjs --tls --players 4 --heap 1536 --together --drive 700 --replicas --trailer --rtt 250 --seconds 130 --sustain --restore
node tools/net-sockets.mjs --tls --players 4 --heap 1536 --together --drive 4500 --replicas --trailer --rtt 250 --seconds 500 --sustain --restore
node tools/net-sockets.mjs --tls --players 2 --seconds 120 --rtt 250 --jitter 25 --loss 5 --kbps 1200 --sustain --restart
node tools/net-sockets.mjs --tls --players 50 --heap 2048 --survival --horde 250 --seconds 12 --rtt 100 --jitter 10 --loss 3 --duplicate 5 --restart
node tools/net-sockets.mjs --tls --players 100 --heap 4096 --survival --horde 500 --together --seconds 12 --rtt 100 --jitter 10 --loss 3 --duplicate 5 --restart
node tools/net-sockets.mjs --tls --players 200 --heap 8192 --survival --horde 1000 --together --seconds 12 --rtt 100 --jitter 10 --loss 3 --duplicate 5 --restart
node tools/net-browser.mjs . report.json 12 2 0,20,50,100,150,250
node tools/net-browser.mjs . dense.json 12 50 100 250
node tools/net-browser.mjs . overload.json 12 100 100 0
bash tools/net-loss.sh 5 --players 2 --seconds 12 --survival --restart --rtt 100 --jitter 10 --duplicate 3
```

Run the benchmarks from the full checkout on Node 24. The 100- and 200-seat exercises are overload tests for a separate workstation with ample memory. The flat benchmark runs production physics against test geometry. The socket harness starts a loopback world and generates an ephemeral TLS certificate using OpenSSL. Its loss option holds ordered messages for another RTT. The optional horde fixture tops up reachable spawns once at first full attendance. Use --together to wait for every client's terrain before activation. These hooks live only in the load generator.

For a longer street fight add `--defend` to alternate short steps while firing and reloading. Add `--mixed` with three or more dedicated seats to distribute an SMG, a rifle and a pistol across the group. The harness counts accepted and rejected shots and hits per weapon and requires at least one accepted shot from each assigned weapon. A survivor death still stops the test. Use `--conserve` to pace fire at two shots per five seconds after the opening 20 seconds, leaving the game's ammunition rules intact. Use `--sustain` to record memory, pending commands, cumulative frames and shots, active infected and the latest checkpoint number every ten seconds. The host also samples observed checkpoint capture, preparation, write and total acknowledgement times once per revision.

Use `--drive` with a distance from 300 to 4,800 metres in Exploration. The test places two survivors beside a car on a generated Rye motorway using validated starting saves. With `--trailer` the car also tows a loaded caravan. A virtual gamepad sends live steering, throttle and brake inputs. Both travellers must see each other enter and leave the vehicle. The test checks the passenger position, hitch, streamed sectors, biome change, final parking position and saved cargo. Extra seats observe from the verge and disconnect as the vehicle passes, which requires at least 600 metres. Snapshot rates use the time each seat was connected during the drive. The `--seconds` limit applies to the drive itself. These clients read server frames without drawing a scene.

Add `--replicas` to load a separate local map for each traveller. These Node clients use the game’s driver input history and passenger playhead, including suspension, collision and towing. Each holds the previous control between incoming frames, advances in intervals no longer than 1/60 second and caps catch-up at 200 ms. The `replay` report includes driver correction distances in metres at p50, p95, p99 and maximum. It also counts corrections above 16 cm and 6 m, missing terrain samples and passenger extrapolation steps. This measures simulation consistency without browser graphics or physical input.

The `--restore` exercise takes an online backup of the disposable room after a successful checkpoint. A separate Node process starts a gateway with a fresh owner key and a clean directory containing the restored database. It admits a guest first, compares each seat's profile, personal inventory and full world data to the snapshot, loads the guest and host into the simulation, then requires a new committed revision. The original and recovery gateways run on the same computer.

The browser benchmark requires Playwright and Chrome. It instruments a copy of the built page in two separate headless WebGL contexts with pointer capture off. Extra seats are bots. Arguments after the filename are duration per condition in seconds, total seats, comma-separated RTTs and optional infected count. A positive count selects Survival and the load fixture. The final shell command uses actual packet drops on loopback in an isolated Linux user and network namespace. It requires unprivileged namespaces, iproute2, iptables with conntrack and statistic, and an accessible Node installation. It exits if the network namespace is shared or anything besides loopback is present. The rule disappears with the namespace. Packet counts include acknowledgements and retransmissions.

See [measurements](Network-results.md) for results and [acceptance](Network-checklist.md) for limits.

## Hosting options

**Browser and offline downloads.** The included server sends the game at `/` and `/index.html` with its Postcard images loaded from the same server when needed. The 3D assets, atlas and starting positions are present from the start. Private servers check the same download cookie for those pictures. For a complete single HTML file, keep the original `dist/Elsewhere 3D.html` or use `/Elsewhere%203D.html`. Saving the smaller browser response by itself omits the Postcard pictures.

**Persistent HTTPS.** Run `pnpm pack:server` to create `dist/server` with the inline game, server scripts, ws runtime and licence. The portable server archive already contains these files. In that directory run the commands below, replacing the example hostname. Use the same private key again on restarts if you need existing host bookmarks to keep working.

```sh
docker build -t elsewhere3d:coop .
export PUBLIC_ORIGIN=https://play.example.com
export HOST_KEY="$(openssl rand -hex 32)"
docker run -d --name elsewhere3d --restart unless-stopped --read-only \
  --memory=4g --cpus=3 -p 127.0.0.1:4173:4173 \
  -v elsewhere-worlds:/data -e DEDICATED=1 -e WORLD_DIR=/data \
  -e PUBLIC_ORIGIN -e HOST_KEY -e MAX_ROOMS=4 -e MAX_PLAYERS=50 \
  -e SERVER_SEATS=50 -e ROOM_HEAP_MB=2048 -e NET_METRICS=1 elsewhere3d:coop
```

Proxy the entire origin to port 4173 with HTTPS, WebSocket upgrades on `/ws` and an idle timeout above 60 seconds. The host link is `https://play.example.com/#host=<HOST_KEY>`. Keep the key out of source control and the game bundle. Use `GET /healthz` to check availability. Without a host key, anyone who can reach the server can create a room. Do not expose the development watcher.

### Single-node K3s

The deploy directory assumes Traefik's web and websecure entry points, its TCP routing CRD and a default storage class. The existing namespace is elsewhere3d. Keep the creator secret with its 64-character lowercase hexadecimal key. Keep its contents outside the checkout, shell history and deployment manifests. Traefik routes just the named host. Caddy terminates TLS using persistent certificate storage. The unprivileged game has a read-only release mount, no service account token, no egress and ingress limited to the edge pod.

The current deployment limits the game pod to three CPUs and 4 GiB. MAX_PLAYERS limits each room to 2–200 seats. SERVER_SEATS caps simultaneously loaded seats across rooms. If omitted, it defaults to MAX_PLAYERS times MAX_ROOMS. The supplied manifest sets both player limits to 50, MAX_ROOMS to four and ROOM_HEAP_MB to 2048 per simulation worker. These are admission limits. They cannot guarantee frame rate or sufficient memory for four populated rooms. Treat 25 as the largest short Survival run here with full snapshot cadence on the current server at the default tick rate. SIM_HZ accepts 20, 30 or 60. SNAPSHOT_HZ accepts 5–20. Default settings are 30 and 10. Lower tick rates extend a simulation step and delay authority. Do not change them mid-session.

Prepare each new release in the portable directory. Use a unique immutable release name even for server-only updates. A client hash may repeat when only server scripts change. Record the checksum of the archive independently and compare after transfer.

```sh
node tools/serve.mjs --compress
node tools/check-release.mjs
find deploy tools node_modules/ws dist -type f -print0 | sort -z | xargs -0 sha256sum > SHA256SUMS
tar -cf ../server.tar SHA256SUMS deploy tools node_modules/ws dist
sha256sum ../server.tar
```

On the node extract into a fresh /opt/elsewhere3d/releases/RELEASE_ID directory. The game runs as UID 1000. Grant read access to release assets only. The three HTML files, full gzip copies and compact play gzip must be together, with gzip times at least as new as the associated HTML. For a first installation create the namespace and creator secret, render GAME_HOST in both manifests and RELEASE_ID in game.yaml, keep the rendered game manifest in /opt/elsewhere3d/setup/game-RELEASE_ID.yaml and apply both manifests.

For upgrades set NEW, OLD and HOST to the new directory name, previous directory name and public DNS name. Use a maintenance window. The script verifies the release, checks the live path and validates the manifest on the API server. It makes an integrity-checked SQLite backup under a distinct before- directory, opens characters on a private copy and tests three clients and a save. The optional activation repeats that preflight and refuses to switch with an established client on port 4173. The Recreate deployment has a brief availability gap. Have everyone save and leave first.

```sh
cd "/opt/elsewhere3d/releases/$NEW"
bash deploy/release.sh "$NEW" "$OLD" "$HOST"
bash deploy/release.sh "$NEW" "$OLD" "$HOST" --activate
kubectl -n elsewhere3d get pods,pvc,jobs
kubectl -n elsewhere3d top pods
kubectl -n elsewhere3d logs deployment/game --since=10m | grep '"event"'
curl --retry 4 --retry-delay 2 -fsS "https://$HOST/healthz"
```

Check the ready event against RELEASE and the complete build digest. Test the private download gate and use two fresh clients to verify visibility, shots, save and reconnect. Health alone checks HTTP availability. NET_METRICS=1 emits gateway utilization, sockets, queued bytes and process RSS every heartbeat, simulation samples about every five seconds and checkpoint status. The simulation reports capture and transfer time as `checkpointMs`. The worker reports validation and encoding time as `prepareMs`, and the gateway reports the transaction cost as `writeMs`. The optional `wal` object in gateway metrics describes the most recent background pass across the store. Its `ms`, `log` and `checkpointed` fields record elapsed time, log pages and pages copied. A slow pass can overlap a newer save. Watch for accumulating late counts, rising queues, failed checkpoints, missing daily jobs, memory pressure or restarts. Inspect the trend across active play, since the late count can also increment during initial loading. Each running room should be well inside its tick budget including replication work. Investigate if that cost repeatedly approaches 33 ms at 30 Hz. Avoid logging invitations, packet bodies or world identifiers.

For rollback while preserving the current database, stop admissions and let all players save and leave. Keep the latest snapshot and previous immutable directory. Reapplying the prior manifest also reverts the backup job. Confirm the path and test after the switch. The original host and first guest columns remain readable. Older binaries cannot serve the extra seats. Avoid resuming general play on the old release until the impact on those characters has been reviewed.

```sh
kubectl -n elsewhere3d apply -f "/opt/elsewhere3d/setup/game-$OLD.yaml"
kubectl -n elsewhere3d rollout status deployment/game --timeout=150s
curl --retry 4 --retry-delay 2 -fsS "https://$HOST/healthz"
```

To pause service without removing storage or certificates, scale the game deployment to zero. Retain one writer on resumption. The normal 45-second termination window allows the server to stop admission, finish simulation checkpoints and close SQLite. A forced termination can lose the latest uncommitted changes.

**Storage and recovery.** The single writer uses `WORLD_DIR/worlds.sqlite`. Set `MAX_WORLDS` to bound saved worlds (default 128) and `MAX_ROOMS` to limit concurrent rooms. K3s uses two local persistent volumes. A scheduled job at 04:27 UTC takes a consistent SQLite snapshot, runs an integrity check, then rotates the most recent seven dated files. The game cannot write to the snapshot volume. On Docker run `node tools/backup-worlds.mjs /data /snapshots` in a separately scheduled container with the data volume mounted read-only and a writable backup volume.

For recovery, stop the writer and preserve the database and its WAL and SHM siblings together. Restore a verified dated copy into an empty data directory as `worlds.sqlite`, owned by the game user (UID 1000) with mode 0600. Start one writer on a compatible release. Check a saved world and its invitation. Keep the previous files until all characters are verified. Protect backups like invitations and arrange encrypted off-machine copies for disk failure recovery. The supplied deployment stores backups on the same server.

**Legacy compatibility.** Set both `DEDICATED=1` and `WORLD_DIR` for server simulation. Omitting the dedicated flag runs the older browser-led relay. Use a separate data directory for legacy worlds. Without a directory the rooms are temporary.

In a browser-led expedition, a paper leads to a personal package on the marked shelf. Use **E** or choose **Your parcel** in **Tab**. The public shelf and its normal supplies stay shared. A partner can clear the shelf without taking your parcel. You can leave some of the contents there and return.

In a browser-led expedition, each survivor owns their camp equipment. While both players are connected, either player’s lanterns and lit campfires protect the other player too. Only the owner can pack them up. The other player sees the nearest 96 lights around their district. Losing the connection removes the temporary view. Rejoining restores it. Dedicated worlds keep the placed objects in the world’s shared checkpoint.

**Temporary Windows alternative.** Run `Host-online.cmd` from the built checkout or extracted server bundle. On Windows x64 the launcher verifies a pinned Cloudflare helper against the release digest and caches it under `.cache`. Other platforms require cloudflared on PATH. The launcher opens a private local host link and creates a temporary public game page. Only the host can create a room. Send the copied invite and keep the terminal open. Ctrl+C stops the tunnel. The public hostname changes on each launch. [Cloudflare Quick Tunnels](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/) are intended for temporary use.
