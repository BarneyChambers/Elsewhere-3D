import {createRequire} from 'node:module'
import {cp,copyFile,mkdir} from 'node:fs/promises'
import {dirname,join} from 'node:path'
import {fileURLToPath} from 'node:url'

const require=createRequire(import.meta.url)
const root=fileURLToPath(new URL('..',import.meta.url)),out=join(root,'dist','server')
for(const dir of ['dist','tools','node_modules','docs','deploy'])await mkdir(join(out,dir),{recursive:true})
// Include only the runtime, its licence and deployment instructions. In
// particular never copy the pnpm store, .git, local settings or host links.
for(const file of ['dist/Elsewhere 3D.html','tools/serve.mjs','tools/rooms.mjs','tools/online.mjs',
  'Host-online.cmd','deploy/game.yaml','deploy/ingress.yaml','docs/Multiplayer.md']){
  await copyFile(join(root,file),join(out,file))
}
await copyFile(join(root,'deploy','Dockerfile'),join(out,'Dockerfile'))
await cp(dirname(require.resolve('ws/package.json')),join(out,'node_modules','ws'),{recursive:true,dereference:true})
console.log('Server bundle ready in '+out)
