import {createHash,randomBytes} from 'node:crypto'
import {spawn,execFileSync} from 'node:child_process'
import {once} from 'node:events'
import {existsSync} from 'node:fs'
import {mkdir,readFile,writeFile,rename,stat} from 'node:fs/promises'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {join} from 'node:path'
import {browserPage,createGameServer,compressedPath,compressPage} from './serve.mjs'

// Keep the helper local to this checkout. Never install a Windows service,
// change a firewall rule or use an existing account's tunnel credentials.
const root=fileURLToPath(new URL('..',import.meta.url))
const version='2026.12.0'
const checksum='d0e5ea55d46d0d28e5b55029f5a960b08751594634eb75e43652aeeb0082bcba'
const digest=bytes=>createHash('sha256').update(bytes).digest('hex')
const local=join(root,'.cache','cloudflared-'+version+'.exe')
const page=join(root,'dist','Elsewhere 3D.html')

async function helper(){
  if(process.platform!=='win32'||process.arch!=='x64')return 'cloudflared'
  if(existsSync(local)&&digest(await readFile(local))===checksum)return local
  console.log('Downloading the pinned Cloudflare tunnel helper from its GitHub release…')
  const url='https://github.com/cloudflare/cloudflared/releases/download/'+version+'/cloudflared-windows-amd64.exe'
  const res=await fetch(url,{signal:AbortSignal.timeout(120000)})
  if(!res.ok)throw Error('Could not download cloudflared. HTTP '+res.status)
  const bytes=Buffer.from(await res.arrayBuffer())
  if(digest(bytes)!==checksum)throw Error('Cloudflare helper verification failed. No tunnel was opened.')
  await mkdir(join(root,'.cache'),{recursive:true})
  const temp=local+'.'+process.pid+'.tmp'
  await writeFile(temp,bytes,{flag:'wx'})
  await rename(temp,local)
  return local
}

export function tunnelOrigin(line){
  return line.match(/(?:^|\s)(https:\/\/[a-z0-9-]+\.trycloudflare\.com)\/?(?=\s|$)/i)?.[1]?.toLowerCase()
}
async function run(){
  if(!existsSync(page))throw Error('Build the game with pnpm build or use the packaged server folder.')
  const exe=await helper()
  console.log(execFileSync(exe,['--version'],{windowsHide:true,encoding:'utf8'}).trim())
  const web=await browserPage(page)
  const compressed=await stat(compressedPath(page,web)).catch(()=>null)
  if(!compressed||compressed.mtimeMs<(await stat(page)).mtimeMs){
    console.log('Preparing the download for your guest…')
    await compressPage(page,web)
  }
  if(process.argv.includes('--check')){
    console.log('Game and tunnel helper ready. No public link opened.')
    return
  }
  const tunnel={},hostKey=randomBytes(32).toString('hex')
  const {server,stop}=createGameServer({page,web:()=>web,hostKey,tunnel,maxRooms:1})
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  const address='http://127.0.0.1:'+server.address().port
  console.log('Starting a temporary URL for this game. Press Ctrl+C here to stop sharing.')
  const child=spawn(exe,['tunnel','--no-autoupdate','--url',address],{windowsHide:true,stdio:['ignore','pipe','pipe']})
  let ended=false
  const close=reason=>{
    if(ended)return
    ended=true
    if(reason){console.error(reason);process.exitCode=1}
    clearTimeout(timer)
    stop()
    child.kill()
    server.closeAllConnections()
  }
  const timer=setTimeout(()=>close('No public URL arrived. Check your connection and try again.'),60000)
  process.once('exit',()=>child.kill())
  process.once('SIGINT',()=>close())
  process.once('SIGTERM',()=>close())
  child.once('error',error=>close(error.message))
  child.once('exit',()=>close('The temporary tunnel closed. Start the launcher again for a new invitation.'))
  for(const stream of [child.stdout,child.stderr]){
    let log=''
    stream.on('data',chunk=>{
      if(tunnel.origin||ended)return
      log=(log+chunk).slice(-8192)
      const origin=tunnelOrigin(log)
      if(!origin)return
      tunnel.origin=origin
      clearTimeout(timer)
      const url=address+'/#host='+hostKey
      console.log('\nOpen this private host link on this computer only.\n'+url+
        '\n\nChoose Create room, then Copy invite. Send only the copied invite to your guest.'+
        '\nChoose Enter world. Keep this window open to keep playing.\n')
      if(process.platform==='win32'){
        const open=spawn('rundll32.exe',['url.dll,FileProtocolHandler',url],{windowsHide:true,stdio:'ignore'})
        open.on('error',()=>console.log('Open the private host link above in your browser.'))
      }
    })
  }
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  run().catch(error=>{console.error(error.message);process.exitCode=1})
}
