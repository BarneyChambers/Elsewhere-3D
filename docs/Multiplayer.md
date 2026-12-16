# Elsewhere 3D multiplayer

## Play together

1. Open the private host shortcut. Choose **New world** if you have worlds already. Pick your name, outfit and seed. **Exploration** is a good first trip. **Survival** adds infection, needs and nearby infected.
2. Select **Create world → Copy invite**. Send that link to one trusted guest. Keep your private launcher to yourself. Your guest can bookmark the invite and return with it at any time. Anyone holding it can play as that guest.
3. Select **Enter world**. Your guest opens their invite, chooses a name and outfit on the first visit and selects **Join world**. The first download is about 70 MiB per browser. Both need WebGL 2.
4. Follow the mint name and distance marker. Walk with **W A S D**, interact with **E** and open your pack with **Tab**. Press **Esc** for the invite, save status, round-trip time or **Meet near** when both of you are on foot.
5. Choose **Esc → Save and leave**. Wait until the menu returns. The other player can keep playing. Reopen the host shortcut and select **Play** beside the saved world. The guest uses the original invite. Reopen the shortcut if you refresh the host tab.

**Server saves.** A world survives both players leaving and the server restarting. It waits while empty. Autosaves run about every 17 seconds of play, on pause and after important inventory changes. A sudden exit can lose progress since the last confirmation. An oversized save or a failed write leaves the previous checkpoint intact. Retry or use **Export save** for a solo copy. Joining again after a recorded death starts a fresh survivor in the same world. Online runs never overwrite local solo slots.

**Temporary servers.** Without `WORLD_DIR`, choose **Create room**. These sessions end when the owner leaves. Open the same tab again within 45 seconds of a brief disconnect to recover a reserved seat. Use **Export save** before leaving. Earlier temporary sessions cannot be converted from the server after they end.

## What is shared

| System | Behaviour |
| --- | --- |
| Map and time | Both clients generate the same atlas with the same seed and spawn nonce. New guests start near the original spawn. The active simulation synchronizes time and weather. |
| Presence | Both players see names, movement, crouching, swimming, pause state and driving. A menu pauses your movement. The active player's menu can pause nearby infected. Background tabs may be throttled. |
| Nearby play | Within 96 m one browser resolves nearby doors, ordinary loot and infected. The other player can draw pursuit and help defeat infected. Door state, public supplies and defeated infected are included in world saves. |
| Distant play | Local simulation takes over at distance. A follower's distant door and loot changes are saved personally until that player takes over. Simultaneous remote changes can diverge. |
| Supplies | The active player can drop items for the other player. The simulation checks proximity, line of sight and quantity before confirming a pickup. Unsent transfers leave stock intact. A disconnect between transmission and both saves can still lose a pickup. |
| Personal systems | Each saved character keeps position, condition, pack, construction, mission, private storage, companions and vehicles. Photo prints stay out of online saves. Cars show the other driver without shared seats, damage, cargo or cross-player collisions. |
| Modes | Exploration and Survival support two people. Horde, benchmarks and existing local saves stay solo. |

## Design and performance

```mermaid
flowchart LR
  H["Owner browser"] <-->|"WSS"| E["TLS proxy"]
  G["Guest browser"] <-->|"WSS"| E
  E <-->|"/ws"| R["Room server and simulation assignment"]
  E -->|"GET /"| F["Precompressed game"]
  E -->|"GET /worlds"| R
  R <-->|"Validated checkpoints"| D[("SQLite WAL")]
  D -->|"Daily online backup"| S["Seven local snapshots"]
  H --> A["Atlas workers"]
  G --> B["Atlas workers"]
```

The server owns admission, presence, saved identities, simulation assignment, checkpoint validation and revision ordering. The first active player runs the shared simulation. On disconnect the remaining browser takes over without changing either player's credentials or avatar. Players keep local movement responsive. The trust model suits invited friends. A modified client could still misreport movement, inventory or actions. Competitive play would require server-side simulation and independent action verification.

- **Checkpoints** use one personal row field per seat and a shared record. Only the current simulation leader can change the shared record. A conditional SQLite update checks its revision and commits the shared state and that player's character together. The server acknowledges successful commits, with WAL and full synchronization enabled. The client combines write bursts and permits one outstanding save. Checkpoints have a separate 1 MiB limit and a one-per-second sustained rate. Large personal photos and transient replicas are excluded.
- **Recovery** uses a short-lived seat token, then the original host credential or invite if the server restarted. Live duplicate seats are denied. Reconnecting clients receive current authority and shared state. Persistent saves rely on the game and atlas remaining compatible. Test a copy before changing the atlas.
- **Motion** uses absolute coordinates rounded to a millimetre. Moving players target 15 messages per second. Idle poses repeat about once a second. An eight-sample buffer renders 105 ms behind receipt time with shortest-arc rotation. Discontinuities snap. Five seconds without a pose removes the stale actor.
- **World updates** run at up to 8 Hz. The simulation leader sends changed channels and a complete refresh about once a second. Each snapshot considers at most 40 infected within 56 m of the other player, 20 doors within 32 m and 16 sources within 6 m. If the link is congested, an unsent baseline stays dirty for the next tick.
- **Rendering** reuses the existing rig and instanced vehicle batches. Skeleton updates slow beyond 14 and 35 m. Beyond 68 m the walking rig leaves the scene. Cars can remain visible out to 170 m in loaded terrain. No second terrain region is streamed for a distant player.
- **Transport** uses a same-origin WebSocket. Live gameplay frames are limited to 16 KiB. Each connection gets 50 messages and 192 KiB per second with bounded bursts. Browsers skip sends above 32 KiB queued. The relay skips stale poses above 64 KiB and disconnects receivers above 256 KiB on temporary servers, with another 2 MiB of headroom for durable saves. Server pings run every 15 seconds. Browser pings estimate the round trip to the relay.
- **Invites** carry a random 128-bit room ID in the URL fragment. The host key and 256-bit reconnect tokens are separate. A secure deployment with both `PUBLIC_ORIGIN` and `HOST_KEY` checks the fragment via a same-origin POST and sets an eight-hour, HTTP-only download cookie. The WebSocket still checks room admission on each connection. Avoid logging request headers, invite fragments or message bodies.
- **Isolation** uses one process for all seats of a given room. Keep one replica. To scale out later, route both seats and reconnects to the same process by room identity and drain active rooms before maintenance. Independent browser session affinity is insufficient.

## Build and verify

Use Node 24 for durable worlds and backups and pnpm with the pinned Elsewhere checkout.

```sh
pnpm install --frozen-lockfile
pnpm atlas:check
pnpm build
WORLD_DIR=.cache/worlds pnpm start
```

Open [the local game](http://127.0.0.1:4173/?capture=off). A loopback invite works on that computer only. For an automated check, use separate browser contexts with `?capture=off` before the fragment. Check the two markers, walk, open a door, transfer a dropped stack, interrupt the guest connection, then save and leave as owner. Check that the guest can continue, save, leave and return after a server restart. Never request pointer lock in automated checks.

```sh
pnpm lint
pnpm test
pnpm codemap:check
pnpm test:relay 20 8
```

The relay check uses actual loopback sockets and synthetic messages for the specified room count and duration. It reports received counts and pose latency percentiles. Test an actual hosted room from each player's network as well. If motion stutters, check server round-trip time, the local FPS display, the host tab's visibility and the distance between players.

## Hosting options

**Persistent HTTPS.** Run `pnpm pack:server` to create `dist/server` with the inline game, server scripts, ws runtime and licence. The portable server archive already contains these files. In that directory run the commands below, replacing the example hostname. Use the same private key again on restarts if you need existing host bookmarks to keep working.

```sh
docker build -t elsewhere3d:coop .
export PUBLIC_ORIGIN=https://play.example.com
export HOST_KEY="$(openssl rand -hex 32)"
docker run -d --name elsewhere3d --restart unless-stopped --read-only \
  --memory=256m --cpus=1 -p 127.0.0.1:4173:4173 \
  -v elsewhere-worlds:/data -e WORLD_DIR=/data \
  -e PUBLIC_ORIGIN -e HOST_KEY -e MAX_ROOMS=4 elsewhere3d:coop
```

Proxy the entire origin to port 4173 with HTTPS, WebSocket upgrades on `/ws` and an idle timeout above 60 seconds. The host link is `https://play.example.com/#host=<HOST_KEY>`. Keep the key out of source control and the game bundle. Use `GET /healthz` to check availability. Without a host key, anyone who can reach the server can create a room. Do not expose the development watcher.

**Single-node K3s.** The manifests in `deploy/` assume Traefik's web and websecure entry points, its TCP routing CRD and a default storage class. Create namespace `elsewhere3d` and secret `creator` with a `key` field containing 64 random lowercase hex characters. Substitute the DNS name for `GAME_HOST` in both manifests and an immutable release directory name for `RELEASE_ID` in `game.yaml`. Stage `dist/Elsewhere 3D.html`, its `.gz` sibling, the packaged `tools` directory and `node_modules/ws` under `/opt/elsewhere3d/releases/RELEASE_ID`. Use `node tools/serve.mjs --compress` after updating the HTML. The gzip file must be at least as new as the HTML.

Apply the rendered ingress and game manifests. Traefik dispatches only the named host. Caddy terminates TLS with persistent certificate storage. The game runs unprivileged with a read-only release mount, no service account token, no egress and ingress limited to the edge pod. Check `kubectl -n elsewhere3d get pods,pvc`, the HTTPS health response and a two-client room. Use a new release path for each update. Roll back by reapplying the previous manifest while its directory remains available. Allow both players to save before planned restarts. Keep the data volume and host key across releases. Scale the game deployment to zero to pause play without deleting certificates or releases.

**Storage and recovery.** The single writer uses `WORLD_DIR/worlds.sqlite`. Set `MAX_WORLDS` to bound saved worlds (default 128) and `MAX_ROOMS` to limit concurrent rooms. K3s uses two local persistent volumes. A scheduled job at 04:27 UTC takes a consistent SQLite snapshot, runs an integrity check, then rotates the most recent seven dated files. The game cannot write to the snapshot volume. On Docker run `node tools/backup-worlds.mjs /data /snapshots` in a separately scheduled container with the data volume mounted read-only and a writable backup volume.

For recovery, stop the writer and preserve the database and its WAL and SHM siblings together. Restore a verified dated copy into an empty data directory as `worlds.sqlite`, owned by the game user (UID 1000) with mode 0600. Start one writer on a compatible release. Check a saved world and its invitation. Keep the previous files until both characters are verified. Protect backups like invitations and arrange encrypted off-machine copies for disk failure recovery. The supplied deployment stores backups on the same server.

**Temporary Windows alternative.** Run `Host-online.cmd` from the built checkout or extracted server bundle. On Windows x64 the launcher verifies a pinned Cloudflare helper against the release digest and caches it under `.cache`. Other platforms require cloudflared on PATH. The launcher opens a private local host link and creates a temporary public game page. Only the host can create a room. Send the copied invite and keep the terminal open. Ctrl+C stops the tunnel. The public hostname changes on each launch. [Cloudflare Quick Tunnels](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/) are intended for temporary use.
