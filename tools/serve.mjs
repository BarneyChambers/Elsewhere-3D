import http from 'node:http'
import {existsSync,readFileSync,watch} from 'node:fs'
import {compile} from './build.mjs'
const dev=process.argv.includes('--watch')
const port=Number(process.env.PORT||4173)
const page=new URL(process.env.PREVIEW?'../dist/preview.html':'../dist/Elsewhere 3D.html',import.meta.url)
if(dev||!existsSync(page))await compile()
if(dev){
  let pending
  watch(new URL('../src/',import.meta.url),{recursive:true},()=>{
    clearTimeout(pending)
    pending=setTimeout(()=>compile().catch(console.error),200)
  })
}
http.createServer((req,res)=>{
  const path=new URL(req.url,'http://localhost').pathname
  if(!['/','/index.html','/Elsewhere%203D.html'].includes(path)){
    res.writeHead(404);return res.end()
  }
  res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'})
  res.end(readFileSync(page))
}).listen(port,'127.0.0.1',()=>console.log('Elsewhere 3D running at http://127.0.0.1:'+port+'/'))

