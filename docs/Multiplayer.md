# Elsewhere 3D multiplayer

## Play together

1. Open your **private host link** in a desktop browser. On an unrestricted local server, choose **Multiplayer** on the title screen.
2. Pick a name, outfit, seed and mode. Exploration is a good first trip. Survival adds infection, needs and nearby infected. Both start with the same playtest equipment rules.
3. Select **Create room → Copy invite**. Send the copied link to one trusted guest. Keep the host link private. Its holder can create rooms on the server.
4. Select **Enter world**. The guest opens the invite, chooses a name and outfit, then selects **Join world**. The first visit downloads about 70 MiB per browser. Both people need WebGL 2.
5. Look for the mint name and distance marker. Walk with **W A S D**, use **E** to interact and open your pack with **Tab**. Press **Esc** for the invite, server round-trip time, or **Meet near** to travel to an outdoor spot near the other player while both are on foot.

Keep the host tab open and active. The host drives the shared simulation. A menu pauses your own movement. The host's menu can freeze the nearby infected, and a hidden tab may stop updating until you return. A short network interruption can recover automatically, provided the tab stays open. Closing the host or ending the session closes the room. Guest disconnects reserve the second seat for up to 45 seconds. Reopen the invitation after that interval if the guest tab was lost.

**Co-op starts a new run.** Solo slots and autosaves stay untouched. Before leaving, each player can select **Esc → Export save** to keep a personal solo copy. An export does not restore a multiplayer room. There is no permanent online save, host migration or shared respawn. A host who dies can end the session and create another.

## What is shared

| System | Behaviour |
| --- | --- |
| Map and time | Both browsers use the same build, atlas, seed and spawn nonce. The guest starts beside the host's original spawn. Host clock and weather settings periodically correct guest drift. |
| Presence | Both players see names, movement, crouching, swimming, pause state and driving. At range, use the direction marker. |
| Nearby play | Within 96 m the host resolves nearby doors, ordinary loot and infected. The guest can draw pursuit and help defeat nearby infected. At greater distances local AI takes over. Changes made independently can diverge. |
| Supplies | The host can drop an item for the guest to take. Guest drops are personal. The host checks distance, line of sight and available quantities before confirming a pickup. A disconnect during a transfer can lose an in-flight pickup. |
| Personal systems | Health, backpacks, construction, mission supplies, objectives, private storage, companions, wildlife and vehicle ownership remain local. Cars show the other driver, with no shared passenger seats, damage, cargo or cross-player collisions. |
| Modes | Exploration and Survival support two people. Horde, benchmarks and previously saved games remain solo. |

## Design and performance

```mermaid
flowchart LR
  H["Host browser<br/>local controls + shared state"] <-->|"WSS"| E["TLS proxy"]
  G["Guest browser<br/>local controls + nearby intents"] <-->|"WSS"| E
  E <-->|"/ws"| R["One Node process<br/>room admission + relay"]
  E -->|"GET /"| F["Precompressed game"]
  H --> A["Local atlas workers"]
  G --> B["Local atlas workers"]
```

The Node process owns room membership and seat recovery. Each browser simulates its own movement immediately. The host browser owns shared gameplay near the guest. This keeps the detailed game simulation and rendering off the server. The trust model suits invited friends. A modified client can misreport its position or actions. A competitive deployment would need server-side simulation and independently verified actions.

- **Motion** uses absolute coordinates rounded to a millimetre. Moving players target 15 messages per second. Idle poses repeat about once a second. An eight-sample buffer renders 105 ms behind receipt time with shortest-arc rotation. Discontinuities snap. Five seconds without a pose removes the stale actor.
- **World updates** run at up to 8 Hz. The host sends changed channels and a complete refresh about once a second. Each snapshot considers at most 40 infected within 56 m of the guest, 20 doors within 32 m and 16 sources within 6 m. If the link is congested, an unsent baseline stays dirty for the next tick.
- **Rendering** reuses the existing rig and instanced vehicle batches. Skeleton updates slow beyond 14 and 35 m. Beyond 68 m the walking rig leaves the scene. Cars can remain visible out to 170 m in loaded terrain. No second terrain region is streamed for a distant player.
- **Transport** uses a same-origin WebSocket. Frames are limited to 16 KiB. Each connection gets 50 messages and 192 KiB per second with bounded bursts. Browsers skip sends above 32 KiB queued. The relay skips stale poses above 64 KiB and disconnects receivers above 256 KiB. Server pings run every 15 seconds. Browser pings estimate the round trip to the relay.
- **Invites** carry a random 128-bit room ID in the URL fragment. The host key and 256-bit reconnect tokens are separate. A secure deployment with both `PUBLIC_ORIGIN` and `HOST_KEY` checks the fragment via a same-origin POST and sets an eight-hour, HTTP-only download cookie. The WebSocket still checks room admission on each connection. Avoid logging request headers, invite fragments or message bodies.
- **Isolation** uses one process for all seats of a given room. A restart invalidates rooms. Keep one replica. To scale out later, route both seats and reconnects to the same process by room identity and drain active rooms before maintenance. Independent browser session affinity is insufficient.

## Build and verify

Use Node 22 or later and pnpm with the pinned Elsewhere checkout.

```sh
pnpm install --frozen-lockfile
pnpm atlas:check
pnpm build
pnpm start
```

Open [the local game](http://127.0.0.1:4173/?capture=off). A loopback invite works on that computer only. For an automated check, use separate browser contexts with `?capture=off` before the fragment. Check the two markers, walk, open a door, transfer a dropped stack, interrupt the guest connection, then end the room. Confirm that the guest no longer sees the host. Never request pointer lock in automated checks.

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
  -e PUBLIC_ORIGIN -e HOST_KEY -e MAX_ROOMS=4 elsewhere3d:coop
```

Proxy the entire origin to port 4173 with HTTPS, WebSocket upgrades on `/ws` and an idle timeout above 60 seconds. The host link is `https://play.example.com/#host=<HOST_KEY>`. Keep the key out of source control and the game bundle. Use `GET /healthz` to check availability. Without a host key, anyone who can reach the server can create a room. Do not expose the development watcher.

**Single-node K3s.** The manifests in `deploy/` assume Traefik's web and websecure entry points, its TCP routing CRD and a default storage class. Create namespace `elsewhere3d` and secret `creator` with a `key` field containing 64 random lowercase hex characters. Substitute the DNS name for `GAME_HOST` in both manifests and an immutable release directory name for `RELEASE_ID` in `game.yaml`. Stage `dist/Elsewhere 3D.html`, its `.gz` sibling, `tools/serve.mjs`, `tools/rooms.mjs` and `node_modules/ws` under `/opt/elsewhere3d/releases/RELEASE_ID`. Use `node tools/serve.mjs --compress` after updating the HTML. The gzip file must be at least as new as the HTML.

Apply the rendered ingress and game manifests. Traefik dispatches only the named host. Caddy terminates TLS with persistent certificate storage. The game runs unprivileged with a read-only release mount, no service account token, no egress and ingress limited to the edge pod. Check `kubectl -n elsewhere3d get pods,pvc`, the HTTPS health response and a two-client room. Use a new release path for each update. Roll back by reapplying the previous manifest while its directory remains available. Game restarts end active rooms. Scale the game deployment to zero to pause play without deleting certificates or releases.

**Temporary Windows alternative.** Run `Host-online.cmd` from the built checkout or extracted server bundle. On Windows x64 the launcher verifies a pinned Cloudflare helper against the release digest and caches it under `.cache`. Other platforms require cloudflared on PATH. The launcher opens a private local host link and creates a temporary public game page. Only the host can create a room. Send the copied invite and keep the terminal open. Ctrl+C stops the tunnel. The public hostname changes on each launch. [Cloudflare Quick Tunnels](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/) are intended for temporary use.
