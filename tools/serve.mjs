import http from 'node:http'
import {readFileSync,watch} from 'node:fs'
import {compile} from './build.mjs'
const dev=process.argv.includes('--watch')
const port=Number(process.env.PORT||4173)
const page=new URL(process.env.PREVIEW?'../dist/preview.html':'../dist/Elsewhere 3D.html',import.meta.url)
// Rebuild once at startup. An existing HTML file may predate a pin change
// or contain an older game despite a clean, current submodule.
await compile()
let ready=true
if(dev){
  let pending,version=0,building=Promise.resolve()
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
  for(const dir of ['src','Elsewhere/src','Elsewhere/app','Elsewhere/vendor'])
    watch(new URL('../'+dir+'/',import.meta.url),{recursive:true},changed)
}
http.createServer((req,res)=>{
  const path=new URL(req.url,'http://localhost').pathname
  if(!['/','/index.html','/Elsewhere%203D.html'].includes(path)){
    res.writeHead(404);return res.end()
  }
  if(!ready){
    res.writeHead(503,{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store'})
    return res.end('The current build is not ready. Check the server output and refresh.')
  }
  res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'})
  res.end(readFileSync(page))
}).listen(port,'127.0.0.1',()=>console.log('Elsewhere 3D running at http://127.0.0.1:'+port+'/'))

