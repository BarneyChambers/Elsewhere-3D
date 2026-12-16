import {createServer} from 'node:http'
import {randomBytes} from 'node:crypto'
import {createReadStream,createWriteStream,existsSync,watch,readFileSync} from 'node:fs'
import {stat,rename,unlink} from 'node:fs/promises'
import {pipeline} from 'node:stream/promises'
import {createGzip} from 'node:zlib'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {attachRooms} from './rooms.mjs'

const builtPage=fileURLToPath(new URL(process.env.PREVIEW?'../dist/preview.html':'../dist/Elsewhere 3D.html',import.meta.url))

// Compress once at packaging time, never on the event loop during play.
export async function compressPage(page){
  const temp=page+'.gz.'+process.pid+'.tmp'
  try{
    await pipeline(createReadStream(page),createGzip({level:6}),createWriteStream(temp))
    await rename(temp,page+'.gz')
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
</style><main><strong>Private co-op &nbsp; / &nbsp; Two players</strong><h1>Elsewhere 3D</h1>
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
    notice.textContent='Opening your world… The first download is about 70 MB.'
    location.reload()
  }).catch(()=>{notice.textContent='Could not load the game. Check your connection and allow site data, then try again.'})
}
</script></html>`
async function respond(page,req,res,gate,catalog,ready){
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
  if(path==='/worlds'&&catalog){
    res.setHeader('Cache-Control','no-store')
    const auth=req.headers.authorization
    const key=auth===undefined?undefined:auth.match(/^Bearer ([0-9a-f]{32}|[0-9a-f]{64})$/)?.[1]||null
    const worlds=catalog(key)
    if(!worlds)return res.writeHead(403).end()
    return res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify({worlds}))
  }
  if(path==='/healthz')return res.writeHead(200,{'Content-Type':'text/plain','Cache-Control':'no-store'}).end('ok\n')
  if(!['/','/index.html','/Elsewhere%203D.html'].includes(path))return res.writeHead(404).end()
  if(gate&&!req.headers.cookie?.split(/;\s*/).includes(gate.cookie)){
    return res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}).end(landing)
  }

  if(ready&&!ready()){
    res.writeHead(503,{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store'})
    return res.end('The current build is not ready. Check the server output and refresh.')
  }
  const full=await stat(page)
  const gz=acceptsGzip(req.headers['accept-encoding'])&&await stat(page+'.gz').catch(()=>null)
  const compressed=gz&&gz.mtimeMs>=full.mtimeMs
  const file=compressed?gz:full
  const etag='W/"'+file.size+'-'+file.mtimeMs+'"'
  res.setHeader('Vary','Accept-Encoding')
  res.setHeader('Cache-Control','no-cache')
  res.setHeader('ETag',etag)
  if(req.headers['if-none-match']===etag)return res.writeHead(304).end()
  if(compressed)res.setHeader('Content-Encoding','gzip')
  res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Content-Length':file.size})
  if(req.method==='HEAD')return res.end()
  await pipeline(createReadStream(compressed?page+'.gz':page),res)
}
export function createGameServer({page=builtPage,ready,...options}={}){
  const server=createServer({headersTimeout:10000,requestTimeout:30000},(req,res)=>{
    respond(page,req,res,gate,rooms.catalog,ready).catch(()=>{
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
  let pending,ready=true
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
          ready=version===requested
        }).catch(console.error)
      },200)
    }
    if(dev)for(const dir of ['src','Elsewhere/src','Elsewhere/app','Elsewhere/vendor'])
      watchers.push(watch(new URL('../'+dir+'/',import.meta.url),{recursive:true},changed))
  }else await stat(builtPage)
  if(process.argv.includes('--compress'))return compressPage(builtPage)
  const host=process.env.HOST||'127.0.0.1',port=Number(process.env.PORT||4173)
  const manifest=new URL('./release-id.txt',import.meta.url)
  const {server,stop}=createGameServer({ready:()=>ready,origin:process.env.PUBLIC_ORIGIN,hostKey:process.env.HOST_KEY,
    serverBuild:existsSync(manifest)?readFileSync(manifest,'utf8').trim():undefined,
    dedicated:process.env.DEDICATED==='1',maxRooms:Number(process.env.MAX_ROOMS||(process.env.DEDICATED==='1'?2:100)),
    worldDir:process.env.WORLD_DIR,maxWorlds:Number(process.env.MAX_WORLDS||128)})
  server.listen(port,host,()=>console.log('Elsewhere 3D running at '+(process.env.PUBLIC_ORIGIN||'http://'+host+':'+server.address().port)))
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
