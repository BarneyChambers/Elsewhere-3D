# Elsewhere 3D dedicated multiplayer

## Play together

1. Open the private host shortcut in Chrome. Choose **New world** if you have worlds already. **Exploration** is a good first trip. **Survival** adds infection, needs and nearby infected.
2. Select **Create world → Copy invite**. Send the copied link to one trusted guest. Keep the owner launcher private. The guest can bookmark the link for later. Anyone holding it can play as that character.
3. Select **Enter world**. Your guest opens the invite, chooses a name and outfit on the first visit and selects **Join world**. Both browsers need WebGL 2.
4. Walk with **W A S D**, interact with **E** and open your pack with **Tab**. Press **Esc** for your invite, server status and **Meet near** when you’re both on foot. **The world keeps running in menus.** Find a safe place before opening one in Survival.
5. Choose **Esc → Save and leave**. Wait for the menu. Either person may stay online. Reopen the host shortcut and select **Play** to continue. The guest uses the original invite. Reopen the shortcut if you refresh the host tab.

### Build and drive together

- In Exploration, find the **Camping supplies** near the starting point. Stand close, press **Tab**, take the barricade and place it while facing clear ground. Doors, repairs, player construction, drops and stash contents belong to the world. Either player can interact with them.
- In Exploration use **Shift + V** to spawn a car, motorbike or bicycle on open ground. Press **E** to take the driver's seat or lift and mount a fallen bike. Press **Shift + E** when getting off a bike to leave it upright. Each world allows 36 custom vehicles. Both players share parked vehicles, fuel, damage, cargo and trailers.
- Visit **/motors** or **/wardrobe** on the same host to browse the vehicle and clothing studios. Private hosts apply the game's invitation check to both pages.
- Have the driver stop. The second player stands next to the car and presses **Shift + E** to ride. Press **E** to get out after the driver stops. The driver keeps control of steering. A departing driver parks the vehicle and releases the passenger. Saved characters resume on foot.
- **Esc → Export save** still makes a personal solo copy. Browser solo slots are separate. Local cosmetic preferences and photo prints stay outside online checkpoints.
- Shelter maintenance and livestock care are shared. Garments, trade progress and trail packs are personal. The separate **Team** option in the solo journal starts a direct expedition.

## How the world runs

```mermaid
flowchart LR
  H["Owner browser"] <-->|"Actions and frames"| E["HTTPS and WSS"]
  G["Guest browser"] <-->|"Actions and frames"| E
  E <--> R["Node gateway and seat admission"]
  R <--> W["Room worker · 30 Hz"]
  W <--> A["Atlas and terrain worker"]
  W --> S["Shared entities and two personal saves"]
  S --> R
  R <-->|"One writer"| D[("SQLite WAL")]
  D -->|"Daily backup"| B["Seven verified snapshots"]
```

**Authority.** Each occupied world has one simulation worker. The gateway checks the browser protocol and packaged build, assigns private seats, enforces origin and message limits, and routes commands by connection generation. Browsers send held controls, camera direction and actions. The server runs the game rules, movement and collision, survival, weather, construction, vehicle physics, wildlife and infected. It rejects browser poses, shared-state snapshots and client-authored saves. A menu sends neutral controls. An absent input stream becomes neutral after 900 ms. Empty worlds save and unload.

**Simulation.** Each player has their own character and a streaming ring of nine terrain sectors. A second worker generates and caches terrain using the pinned Elsewhere atlas. Actors in overlapping areas are assigned to one simulation step. Both characters refer to the same construction, drops, ordinary containers, vehicles and door state. A single simulation loop orders competing actions. Atlas travel is available in Exploration. Public transport resolves the ticket and time on the server, skipping the solo ride animation.

**Rendering and traffic.** Browsers still generate visual terrain and predict their own movement and controls. Server frames reconcile predictions about ten times per second, with a full refresh every 16 frames. Peer motion is interpolated about 105 ms behind receipt. The server prioritizes nearby entities and limits each view to 56 infected within 93 m, 32 animals within 162 m, 128 structures within 220 m and up to 48 relevant cars. Dense areas can exceed these limits. Inbound messages are capped at 16 KiB. The gateway disconnects a client if outbound data accumulates past 1 MiB. A fresh connection gets a new baseline.

**Street life.** Nearby players see the same moving cars and pedestrians. Separate areas share a single sequence of identifiers so a traffic collision can transfer a car to the persistent fleet exactly once. Each browser interpolates up to 48 traffic cars within 180 m and 64 pedestrians within 125 m.

**Storage and recovery.** The gateway commits the shared world and all present characters together in one SQLite transaction. The revision check rejects stale writes. Saves run roughly every 12 seconds, after important actions, on demand and when leaving. A sudden crash can lose changes since the last successful commit. A recorded death starts a fresh character next time. Short outages can recover automatically. A longer failure may require reopening the shortcut or invite. A single node is still a failure domain.

**Upgrades.** Back up the data volume first. Previous private online saves are merged as characters return. If two versions of the same generated vehicle conflict, the first loaded copy wins. Older releases cannot read the new dedicated save format. To revert, restore the matching pre-upgrade snapshot as well as the release. Keep the atlas and client build together. This deployment supports two trusted people per room. It has no public matchmaking, account recovery or multi-node failover.

## Build and verify

Use Node 24 for durable worlds and backups and pnpm with the pinned Elsewhere checkout.

```sh
pnpm install --frozen-lockfile
pnpm atlas:check
pnpm build
DEDICATED=1 WORLD_DIR=.cache/worlds pnpm start
```

Open [the local game](http://127.0.0.1:4173/?capture=off). A loopback invite works on that computer only. For an automated check, use separate browser contexts with `?capture=off` before the fragment. Check the two markers, walk, open a door, transfer a dropped stack, interrupt the guest connection, then save and leave as owner. Check that the guest can continue, save, leave and return after a server restart. Never request pointer lock in automated checks.

```sh
pnpm lint
pnpm test
pnpm codemap:check
node --test tests/dedicated-room.test.mjs tests/server-actions.test.mjs tests/shared-state.test.mjs tests/world-engine.test.mjs
```

The dedicated room test starts real sockets and atlas workers, takes supplies, builds a barricade, spawns a car and reopens the world after restart. Check the round trip and local frame rate from each player’s network. The legacy relay benchmark measures a different workload.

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
  -e PUBLIC_ORIGIN -e HOST_KEY -e MAX_ROOMS=4 elsewhere3d:coop
```

Proxy the entire origin to port 4173 with HTTPS, WebSocket upgrades on `/ws` and an idle timeout above 60 seconds. The host link is `https://play.example.com/#host=<HOST_KEY>`. Keep the key out of source control and the game bundle. Use `GET /healthz` to check availability. Without a host key, anyone who can reach the server can create a room. Do not expose the development watcher.

**Single-node K3s.** The manifests in `deploy/` assume Traefik's web and websecure entry points, its TCP routing CRD and a default storage class. Create namespace `elsewhere3d` and secret `creator` with a `key` field containing 64 random lowercase hex characters. Substitute the DNS name for `GAME_HOST` in both manifests and an immutable release directory name for `RELEASE_ID` in `game.yaml`. Stage `dist/Elsewhere 3D.html`, its `.gz` and `.play.gz` siblings, the packaged `tools` directory and `node_modules/ws` under `/opt/elsewhere3d/releases/RELEASE_ID`. Use `node tools/serve.mjs --compress` after updating the HTML. The command prepares the complete and browser downloads. Both gzip files must be at least as new as the HTML.

Apply the rendered ingress and game manifests. Traefik dispatches only the named host. Caddy terminates TLS with persistent certificate storage. The game runs unprivileged with a read-only release mount, no service account token, no egress and ingress limited to the edge pod. Check `kubectl -n elsewhere3d get pods,pvc`, the HTTPS health response and a two-client room. Use a new release path for each update. Roll back by reapplying the previous manifest while its directory remains available. Allow both players to save before planned restarts. Keep the data volume and host key across releases. Scale the game deployment to zero to pause play without deleting certificates or releases.

**Storage and recovery.** The single writer uses `WORLD_DIR/worlds.sqlite`. Set `MAX_WORLDS` to bound saved worlds (default 128) and `MAX_ROOMS` to limit concurrent rooms. K3s uses two local persistent volumes. A scheduled job at 04:27 UTC takes a consistent SQLite snapshot, runs an integrity check, then rotates the most recent seven dated files. The game cannot write to the snapshot volume. On Docker run `node tools/backup-worlds.mjs /data /snapshots` in a separately scheduled container with the data volume mounted read-only and a writable backup volume.

For recovery, stop the writer and preserve the database and its WAL and SHM siblings together. Restore a verified dated copy into an empty data directory as `worlds.sqlite`, owned by the game user (UID 1000) with mode 0600. Start one writer on a compatible release. Check a saved world and its invitation. Keep the previous files until both characters are verified. Protect backups like invitations and arrange encrypted off-machine copies for disk failure recovery. The supplied deployment stores backups on the same server.

**Legacy compatibility.** Set both `DEDICATED=1` and `WORLD_DIR` for server simulation. Omitting the dedicated flag runs the older browser-led relay. Use a separate data directory for legacy worlds. Without a directory the rooms are temporary.

**Temporary Windows alternative.** Run `Host-online.cmd` from the built checkout or extracted server bundle. On Windows x64 the launcher verifies a pinned Cloudflare helper against the release digest and caches it under `.cache`. Other platforms require cloudflared on PATH. The launcher opens a private local host link and creates a temporary public game page. Only the host can create a room. Send the copied invite and keep the terminal open. Ctrl+C stops the tunnel. The public hostname changes on each launch. [Cloudflare Quick Tunnels](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/) are intended for temporary use.
