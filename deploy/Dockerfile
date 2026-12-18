# Build from the portable directory created by pnpm pack:server.
FROM node:24-alpine@sha256:deb5d6677935319519001805859a80efb24b45a7e9e291f574809f3b938eba6f
WORKDIR /app
COPY tools/serve.mjs tools/rooms.mjs tools/world-store.mjs tools/backup-worlds.mjs ./tools/
COPY tools/dedicated-room.mjs tools/simulation.mjs tools/terrain-worker.mjs ./tools/
COPY src/dna-format.mjs ./src/
COPY tools/release-id.txt ./tools/
COPY node_modules/ws/ ./node_modules/ws/
COPY ["dist/Elsewhere 3D.html", "./dist/Elsewhere 3D.html"]
COPY ["dist/Motor Pool.html", "./dist/Motor Pool.html"]
COPY ["dist/Wardrobe.html", "./dist/Wardrobe.html"]
RUN node tools/serve.mjs --compress && mkdir /data && chown node:node /data
USER node
ENV NODE_ENV=production HOST=0.0.0.0 PORT=4173
EXPOSE 4173
HEALTHCHECK --interval=30s --timeout=4s --start-period=10s CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "tools/serve.mjs"]
