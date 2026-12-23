import {createServer} from 'node:http'
import {createHash,randomBytes} from 'node:crypto'
import {createReadStream,createWriteStream,existsSync,watch,readFileSync} from 'node:fs'
import {open,stat,rename,unlink} from 'node:fs/promises'
import {pipeline} from 'node:stream/promises'
import {createGzip} from 'node:zlib'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {dirname,join} from 'node:path'
import {attachRooms} from './rooms.mjs'

const builtPage=fileURLToPath(new URL(process.env.PREVIEW?'../dist/preview.html':'../dist/Elsewhere 3D.html',import.meta.url))
const studios=new Map([
  ['/motors','Motor Pool.html'],['/Motor%20Pool.html','Motor Pool.html'],
  ['/boats','Boat Yard.html'],['/Boat%20Yard.html','Boat Yard.html'],
  ['/wardrobe','Wardrobe.html'],['/Wardrobe.html','Wardrobe.html']
])
const studioPage=(page,file)=>join(dirname(page instanceof URL?fileURLToPath(page):page),file)

// The offline file carries every photograph. Replace only the registered
// fields of the gallery payloads in the web copy. Keep the original UTF-8
// bytes between payloads and the saved positions, section data and captions.
const galleries=[
  ['trips',['picture']],
  ['formations',['picture']],
  ['buildings',['picture','inside']],
  ['districts',['picture','night']]
].map(([name,fields])=>({marker:Buffer.from('<script type="application/json" data-payload="'+name+'">'),fields}))
const webp='data:image/webp;base64,'
export async function browserPage(page){
  const source=await open(page)
  try{
    const {size,mtimeMs}=await source.stat()
    const html=await source.readFile(),photos=new Map(),parts=[]
    let start,end=0
    // These adjacent blocks are in build order. Older files can omit
    // any of the later albums, or have no inline pictures at all.
    for(const {marker,fields} of galleries){
      const at=html.indexOf(marker,end)
      if(at<0)continue
      const offset=at+marker.length,close=html.indexOf('</script>',offset)
      if(close<0)throw Error('Incomplete postcard payload.')
      const cards=JSON.parse(html.toString('utf8',offset,close))
      let changed=false
      for(const card of Object.values(cards))for(const field of fields){
        const data=card?.[field]
        if(typeof data!=='string'||!data.startsWith(webp))continue
        const image=Buffer.from(data.slice(webp.length),'base64')
        const hash=createHash('sha256').update(image).digest('hex')
        card[field]='/postcards/'+hash+'.webp'
        photos.set(card[field],image)
        changed=true
      }
      if(!changed)continue
      if(start===undefined)start=offset
      else parts.push(html.subarray(end,offset))
      parts.push(Buffer.from(JSON.stringify(cards).replaceAll('<','\\u003c')))
      end=close
    }
    if(!photos.size)return null
    const index=Buffer.concat(parts)
    return {size,mtimeMs,start,end,index,photos,length:size-(end-start)+index.length}
  }finally{await source.close()}
}

function current(web,stat){return web.size===stat.size&&web.mtimeMs===stat.mtimeMs}
async function* browserStream(page,web){
  // Use one open file across both ranges, even if a rebuild renames the HTML.
  const source=await open(page)
  try{
    if(!current(web,await source.stat()))throw Error('Build changed during download.')
    yield* source.createReadStream({end:web.start-1,autoClose:false})
    yield web.index
    yield* source.createReadStream({start:web.end,autoClose:false})
  }finally{await source.close()}
}
const contents=(page,web)=>web?browserStream(page,web):createReadStream(page)
export const compressedPath=(page,web)=>page+(web?'.play.gz':'.gz')

// Compress once at packaging time, never on the event loop during play.
export async function compressPage(page,web){
  const target=compressedPath(page,web),temp=target+'.'+process.pid+'.tmp'
  try{
    await pipeline(contents(page,web),createGzip({level:6}),createWriteStream(temp))
    await rename(temp,target)
  }finally{
    await unlink(temp).catch(()=>{})
  }
}
function acceptsGzip(header=''){
  return header.split(',').some(field=>{
    const [name,weight]=field.trim().toLowerCase().split(/\s*;\s*q\s*=\s*/)
    return name==='gzip'&&(weight===undefined||Number(weight)>0)
  })
}
// Gate the large private build before streaming it. This browser cookie
// grants a download only. Room creation and seat recovery use distinct keys.
const landing=`<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Elsewhere 3D · Private co-op</title><link rel="icon" href="data:,">
<style>
body{margin:0;min-height:100svh;display:grid;place-items:center;background:radial-gradient(ellipse at top,#164353,#061523 75%);color:#ffedcf;font:18px/1.5 system-ui}
main{max-width:30em;margin:2em;border-top:3px solid #ef9a42;padding:1.4em 0}
strong{font:600 .78em monospace;text-transform:uppercase;letter-spacing:.2em;color:#9cdbcb}
h1{font:bold clamp(2.1em,7vw,4em) Georgia,serif;color:#ffce65;text-shadow:2px 3px #882810;margin:.25em 0}
</style><main><strong>Private co-op</strong><h1>Elsewhere 3D</h1>
<p id="notice" role="status">Open your host link or the invite you received to play.</p></main>
<script>
const params=new URLSearchParams(location.hash.slice(1)),key=params.get('host')||params.get('join')
const notice=document.getElementById('notice')
if(key&&/^[0-9a-f]{32}([0-9a-f]{32})?$/.test(key)){
  notice.textContent='Checking the invitation…'
  fetch('/access',{method:'POST',headers:{Authorization:'Bearer '+key}}).then(r=>{
    if(!r.ok){notice.textContent='This link is invalid or expired. Ask the host for a fresh invite.';return}
    if(sessionStorage.getItem('elsewhere-load')>Date.now()-3000){
      notice.textContent='Allow cookies for this site and reload to continue.'
      return
    }
    sessionStorage.setItem('elsewhere-load',Date.now())
    notice.textContent='Opening your world… The first download may take a moment.'
    location.reload()
  }).catch(()=>{notice.textContent='Could not load the game. Check your connection and allow site data, then try again.'})
}
</script></html>`
async function respond(page,req,res,gate,catalog,ready,web){
  const path=req.url.split('?',1)[0]
  res.setHeader('X-Content-Type-Options','nosniff')
  res.setHeader('Referrer-Policy','no-referrer')
  if(gate&&path==='/access'&&req.method==='POST'){
    const token=req.headers.authorization?.match(/^Bearer ([0-9a-f]{32}|[0-9a-f]{64})$/)?.[1]
    if(req.headers.origin!==gate.origin||!gate.canDownload(token))return res.writeHead(403).end()
    return res.writeHead(204,{'Cache-Control':'no-store',
      'Set-Cookie':gate.cookie+'; Secure; HttpOnly; SameSite=Lax; Path=/; Max-Age=28800'}).end()
  }
  if(!['GET','HEAD'].includes(req.method))return res.writeHead(405,{Allow:'GET, HEAD'}).end()
  if(path==='/worlds'){
    res.setHeader('Cache-Control','no-store')
    const auth=req.headers.authorization
    const key=auth===undefined?undefined:auth.match(/^Bearer ([0-9a-f]{32}|[0-9a-f]{64})$/)?.[1]||null
    const preview=catalog(key)
    if(!preview)return res.writeHead(403).end()
    return res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify(preview))
  }
  if(path==='/healthz')return res.writeHead(200,{'Content-Type':'text/plain','Cache-Control':'no-store'}).end('ok\n')
  const photo=path.startsWith('/postcards/')
  const studio=studios.get(path)
  if(!photo&&!studio&&!['/','/index.html','/Elsewhere%203D.html'].includes(path))return res.writeHead(404).end()
  if(gate&&!req.headers.cookie?.split(/;\s*/).includes(gate.cookie)){
    if(photo)return res.writeHead(403,{'Cache-Control':'no-store'}).end()
    return res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}).end(landing)
  }

  if(ready&&!ready()){
    res.writeHead(503,{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store'})
    return res.end('The current build is not ready. Check the server output and refresh.')
  }
  if(studio){
    page=studioPage(page,studio)
    if(!existsSync(page))return res.writeHead(404).end()
    web=null
  }
  const full=await stat(page)
  if(web&&!current(web,full))return res.writeHead(503,{'Cache-Control':'no-store'}).end()
  if(photo){
    const image=web?.photos.get(path)
    if(!image)return res.writeHead(404).end()
    const key='"'+path.slice('/postcards/'.length,-5)+'"'
    res.setHeader('ETag',key)
    res.setHeader('Cache-Control',gate?'private, no-cache':'private, max-age=31536000, immutable')
    if(req.headers['if-none-match']===key)return res.writeHead(304).end()
    res.writeHead(200,{'Content-Type':'image/webp','Content-Length':image.length})
    return res.end(req.method==='HEAD'?undefined:image)
  }
  const compact=path==='/Elsewhere%203D.html'?null:web
  const archive=compressedPath(page,compact)
  const gz=acceptsGzip(req.headers['accept-encoding'])&&await stat(archive).catch(()=>null)
  const compressed=gz&&gz.mtimeMs>=full.mtimeMs
  const size=compressed?gz.size:compact?.length??full.size
  const etag='W/"'+(compact?'play-':'')+(compressed?'gz-':'')+size+'-'+(compressed?gz:full).mtimeMs+'"'
  res.setHeader('Vary','Accept-Encoding')
  res.setHeader('Cache-Control',gate?'private, no-cache':'no-cache')
  res.setHeader('ETag',etag)
  if(req.headers['if-none-match']===etag)return res.writeHead(304).end()
  if(compressed)res.setHeader('Content-Encoding','gzip')
  res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Content-Length':size})
  if(req.method==='HEAD')return res.end()
  await pipeline(compressed?createReadStream(archive):contents(page,compact),res)
}
export function createGameServer({page=builtPage,ready,web,...options}={}){
  const server=createServer({headersTimeout:10000,requestTimeout:30000},(req,res)=>{
    respond(page,req,res,gate,rooms.catalog,ready,web?.()).catch(()=>{
      if(!res.headersSent)res.writeHead(503).end()
      else res.destroy()
    })
  })
  const rooms=attachRooms(server,options)
  const gate=options.hostKey&&options.origin?.startsWith('https://')?{
    origin:new URL(options.origin).origin,canDownload:rooms.canDownload,
    cookie:'__Host-elsewhere='+randomBytes(32).toString('hex')
  }:null
  return {server,stop(){
    const flushed=rooms.close()
    server.close()
    return flushed
  }}
}

async function start(){
  const dev=process.argv.includes('--watch')
  const watchers=[]
  let pending,ready=true,web
  // Source checkouts must rebuild against the pinned atlas before serving.
  // The self-contained server package has only the prebuilt game.
  if(dev||existsSync(new URL('./build.mjs',import.meta.url))){
    const {compile}=await import('./build.mjs')
    await compile()
    let version=0,building=Promise.resolve()
    function changed(){
      ready=false
      const requested=++version
      clearTimeout(pending)
      pending=setTimeout(()=>{
        building=building.then(async()=>{
          if(version!==requested)return
          await compile()
          web=await browserPage(builtPage)
          ready=version===requested
        }).catch(console.error)
      },200)
    }
    if(dev)for(const dir of ['src','tools/motor-pool','tools/boat-studio','tools/wardrobe','Elsewhere/src','Elsewhere/app','Elsewhere/vendor'])
      watchers.push(watch(new URL('../'+dir+'/',import.meta.url),{recursive:true},changed))
  }
  web=await browserPage(builtPage)
  if(process.argv.includes('--compress')){
    await compressPage(builtPage)
    if(web)await compressPage(builtPage,web)
    for(const file of new Set(studios.values())){
      const page=studioPage(builtPage,file)
      if(existsSync(page))await compressPage(page)
    }
    return
  }
  const host=process.env.HOST||'127.0.0.1',port=Number(process.env.PORT||4173)
  const manifest=new URL('./release-id.txt',import.meta.url)
  const {server,stop}=createGameServer({ready:()=>ready,web:()=>web,origin:process.env.PUBLIC_ORIGIN,hostKey:process.env.HOST_KEY,
    serverBuild:existsSync(manifest)?readFileSync(manifest,'utf8').trim():undefined,
    dedicated:process.env.DEDICATED==='1',maxRooms:Number(process.env.MAX_ROOMS||(process.env.DEDICATED==='1'?2:100)),
    maxPlayers:Number(process.env.MAX_PLAYERS||50),heapMb:Number(process.env.ROOM_HEAP_MB||2048),
    seatBudget:process.env.SERVER_SEATS?Number(process.env.SERVER_SEATS):undefined,
    hz:Number(process.env.SIM_HZ||30),snapHz:Number(process.env.SNAPSHOT_HZ||10),metrics:process.env.NET_METRICS==='1',
    worldDir:process.env.WORLD_DIR,maxWorlds:Number(process.env.MAX_WORLDS||128)})
  server.listen(port,host,()=>{
    console.log('Elsewhere 3D running at '+(process.env.PUBLIC_ORIGIN||'http://'+host+':'+server.address().port))
    if(process.env.NET_METRICS==='1')console.log(JSON.stringify({event:'ready',release:process.env.RELEASE,
      build:existsSync(manifest)?readFileSync(manifest,'utf8').trim():undefined,node:process.version}))
  })
  const shutdown=()=>{
    for(const watcher of watchers)watcher.close()
    clearTimeout(pending)
    stop()
    setTimeout(()=>server.closeAllConnections(),10000).unref()
  }
  process.once('SIGTERM',shutdown)
  process.once('SIGINT',shutdown)
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)await start()
