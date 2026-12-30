import {createRequire} from 'node:module'
import {cp,copyFile,mkdir,readFile,writeFile} from 'node:fs/promises'
import {dirname,join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {build} from 'esbuild'

const require=createRequire(import.meta.url)
const root=fileURLToPath(new URL('..',import.meta.url)),out=join(root,'dist','server')
for(const dir of ['dist','tools','src','node_modules','docs','deploy'])await mkdir(join(out,dir),{recursive:true})
// Include only the runtime, its licence and deployment instructions. In
// particular never copy the pnpm store, .git, local settings or host links.
for(const file of ['dist/Elsewhere 3D.html','dist/Motor Pool.html','dist/Boat Yard.html','dist/Wardrobe.html',
  'tools/serve.mjs','tools/dedicated-room.mjs','tools/online.mjs','tools/check-release.mjs',
  'deploy/release.sh','docs/Network-results.md','docs/Network-checklist.md',
  'Host-online.cmd','deploy/game.yaml','deploy/ingress.yaml','docs/Multiplayer.md','tools/backup-worlds.mjs']){
  await copyFile(join(root,file),join(out,file))
}
// Bundle the same save validation as the browser without shipping the
// source tree, the atlas checkout or build dependencies to the server.
const html=await readFile(join(out,'dist/Elsewhere 3D.html'),'utf8')
const release=html.match(/data-payload="build">"([a-f0-9]{64})"/)?.[1]
if(!release)throw Error('Game build identifier missing.')
await writeFile(join(out,'tools/release-id.txt'),release)
// Carry the exact public identity already embedded in the game. The
// standalone server has no Git checkout and accepts no identity from seats.
const atlasPin=html.match(/window[.]GAME_FILES=\{"atlasPin":"([a-f0-9]{40})"\}/)?.[1]
const {source,atlas,format,generator,build:buildId}=JSON.parse(await readFile(join(root,'dist/game-manifest.json'),'utf8'))
if(buildId!==release||!atlasPin||atlas!==atlasPin)throw Error('Packaged market build mismatch.')
const counterRelease={atlasPin,build:release,release:{source,atlas,format,generator,build:release}}
await build({entryPoints:[join(root,'src/dna-format.mjs')],outfile:join(out,'src/dna-format.mjs'),
  platform:'node',bundle:true,format:'esm',target:'node22',minify:true,logLevel:'error'})
await build({entryPoints:['rooms','world-store','simulation','terrain-worker','checkpoint-worker','checkpoint-wal'].map(name=>join(root,'tools',name+'.mjs')),
  outdir:join(out,'tools'),outExtension:{'.js':'.mjs'},external:['ws'],
  define:{'globalThis.PACKAGED_COUNTER':JSON.stringify(counterRelease)},
  platform:'node',bundle:true,format:'esm',target:'node22',minify:true,logLevel:'error'})
await copyFile(join(root,'deploy','Dockerfile'),join(out,'Dockerfile'))
await cp(dirname(require.resolve('ws/package.json')),join(out,'node_modules','ws'),{recursive:true,dereference:true})
console.log('Server bundle ready in '+out)
