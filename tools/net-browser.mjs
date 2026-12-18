import { launchReview } from '../Elsewhere/tools/check.cjs';
// Run against a local built checkout only. Requires Playwright on NODE_PATH
// (or installed locally) and Chrome. No hooks are shipped in the game.
// node tools/net-browser.mjs [checkout] [report.json] [seconds per RTT] [players] [RTTs,ms] [Survival infected count]
// Always two graphical clients. Extra seats are loopback WebSocket clients
// with no artificial delay. They move, aim and fire from the same spawn.
import {createRequire} from 'node:module'
import {once} from 'node:events'
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises'
import {tmpdir,cpus,totalmem,platform} from 'node:os'
import {resolve,join} from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {setTimeout as wait} from 'node:timers/promises'
import {WebSocket as GuestSocket} from 'ws'
import {stressHorde} from './net-horde.mjs'

const {chromium}=createRequire(import.meta.url)('playwright')
const root=resolve(process.argv[2]||fileURLToPath(new URL('..',import.meta.url)))
const target=resolve(process.argv[3]||'browser-results.json')
const seconds=Number(process.argv[4]||12)
const players=Number(process.argv[5]||2)
const latencies=(process.argv[6]||'0,20,50,100,150,250').split(',').map(Number)
if(!Number.isInteger(players)||players<2||players>200)throw Error('Use 2–200 players.')
if(latencies.some(n=>!Number.isInteger(n)||n<0||n>2000))throw Error('Enter RTTs in milliseconds.')
if(!Number.isFinite(seconds)||seconds<1||seconds>3600)throw Error('Use 1–3600 seconds per measurement.')
const horde=Number(process.argv[7]||0)
if(![0,250,500,1000].includes(horde))throw Error('Choose 0, 250, 500 or 1000 infected')
if(horde&&root!==fileURLToPath(new URL('..',import.meta.url)).slice(0,-1))throw Error('Use this checkout for Survival')
const hook=horde?await stressHorde(players,horde):null
const {createGameServer}=await import(pathToFileURL(join(root,'tools/serve.mjs')))
hook?.deregister()
const game=await readFile(join(root,'dist/Elsewhere 3D.html'),'utf8')
const build=game.match(/data-payload="build">"([a-f0-9]{64})"/)?.[1]
// Give the harness a reference to the actual running app. Fail closed if
// the bundle format changes. The on-disk release stays byte-identical.
const marker=/;new ([$\w]+);\}\)\(\);\s*<\/script>/
if(!build||!marker.test(game))throw Error('Rebuild the game or update the net-browser bundle marker.')
const dir=await mkdtemp(join(tmpdir(),'elsewhere-chrome-'))
const page=join(dir,'game.html')
await writeFile(page,game.replace(marker,';globalThis.__game=new $1;})();</script>'))
const heapMb=players>100?8192:players>50?4096:2048
const local=createGameServer({page,serverBuild:build,dedicated:true,worldDir:dir,maxPlayers:players,heapMb})
local.server.listen(0,'127.0.0.1')
await once(local.server,'listening')
const origin='http://127.0.0.1:'+local.server.address().port
const viewport={width:960,height:540}
const results={build,node:process.version,platform:platform(),cpu:cpus()[0].model,threads:cpus().length,
  ramGiB:Math.round(totalmem()/2**30),viewport,quality:0,adaptive:false,seconds,
  players,graphical:2,heapMb,horde,mode:horde?'survival':'explore',seed:'Rye',nonce:2,conditions:[]}

// Synthetic DOM inputs traverse the normal canvas handlers in drag mode.
// Measure to the end of render submission, not physical display scanout.
function instrument(mode){
  window.__rtt=0
  localStorage.setItem('elsewhere-3d.options',JSON.stringify({captureMouse:false,quality:0,adaptive:false,mute:true,fps:true}))
  window.WebSocket=class extends WebSocket{
    send(data){
      if(typeof data==='string'&&data.includes('"type":"host"')){
        const hello=JSON.parse(data)
        if(hello.type==='host')data=JSON.stringify({...hello,nonce:2,mode})
      }
      const send=()=>{if(this.readyState===1)super.send(data)}
      if(window.__rtt)setTimeout(send,window.__rtt/2)
      else send()
    }
    set onmessage(fn){
      super.onmessage=event=>{
        if(window.__rtt)setTimeout(()=>fn?.(event),window.__rtt/2)
        else fn?.(event)
      }
    }
  }
}

function exercise(){
  const app=window.__game,g=app.game,view=app.view
  const canvas=document.getElementById('game')
  const key=(code,down)=>canvas.dispatchEvent(new KeyboardEvent(down?'keydown':'keyup',{code,bubbles:true}))
  const mouse=(type,button,buttons,movementX=0)=>canvas.dispatchEvent(new MouseEvent(type,{button,buttons,movementX,bubbles:true}))
  const draw=view.draw.bind(view)
  const renderer=view.gl.getContext(),info=renderer.getExtension('WEBGL_debug_renderer_info')
  window.__renderer=info?renderer.getParameter(info.UNMASKED_RENDERER_WEBGL):renderer.getParameter(renderer.RENDERER)
  let run=null
  window.__start=()=>{
    if(document.pointerLockElement||!app.dragOnly||!app.playing)throw Error('No active unlocked game')
    run={frames:[],camera:[],movement:[],fire:[],distance:0,peerFrames:0,rigFrames:0,shots:0,remoteShots:0,
      misses:0,last:performance.now(),next:0,nextStep:0,nextShot:0,shift:1,seen:0,projected:0,batched:0,
      serial:g.shots?.serial||0,corrections:app.online.replica?.prediction?.corrections||0,remote:[],local:[],
      visible:app.online.replica?.prediction?.visible||0}
  }
  window.__drain=()=>{
    run.draining=true
    key('KeyW',false);key('KeyS',false)
  }
  window.__stop=()=>{
    const r=run
    run=null
    if(!app.playing||document.pointerLockElement||app.online?.state!=='online')throw Error('Lost game during sample')
    const trace=g.shots?.trace?.filter(e=>e.serial>r.serial)||[],p=app.online.replica?.prediction
    return {frames:r.frames,camera:r.camera,movement:r.movement,fire:r.fire,shots:r.shots,remoteShots:r.remoteShots,
      misses:r.misses,peerFrames:r.peerFrames,rigFrames:r.rigFrames,distance:r.distance,ping:app.online.rtt,
      maxPeers:r.seen,peakInterest:r.infected,peakActive:r.alive,dead:g.dead,projectedFrames:r.projected,maxBatched:r.batched,
      rigDecodes:view.peerView.decodes,rigReuses:view.peerView.reused,
      remote:r.remote,local:r.local,
      corrections:p&&p.corrections-r.corrections,visibleCorrections:p&&p.visible-r.visible,
      rejected:trace.filter(e=>e.status==='rejected').length,confirmed:trace.filter(e=>e.status==='confirmed').length,
      ack:trace.filter(e=>Number.isFinite(e.ms)).map(e=>e.ms)}
  }
  view.draw=(...args)=>{
    const result=draw(...args)
    const now=performance.now(),r=run
    if(!r)return result
    for(const peer of g.peers||[])for(const event of peer.events||[]){
      if(event[2]!=='shot')continue
      r.remoteShots++
      if(peer.role==='host'||peer.role==='guest')r.remote.push([event[4],now+performance.timeOrigin])
    }
    if(r.trigger&&g.shotFX&&r.old!==g.shotFX){
      r.fire.push(now-r.trigger)
      if(g.shotFX.serial)r.local.push([g.shotFX.serial,r.trigger+performance.timeOrigin])
      r.trigger=null
    }
    if(r.draining)return result
    r.frames.push(now-r.last)
    r.last=now
    if(g.peer){
      r.peerFrames++
      const a=view.project(g.peer.p,g.peer.y+1)
      if(a&&a.x>0&&a.x<1&&a.y>0&&a.y<1)r.projected++
    }
    r.infected=Math.max(r.infected||0,g.enemies.length)
    r.alive=Math.max(r.alive||0,app.online.monitor?.net?.zombies||0)
    r.seen=Math.max(r.seen,g.peers?.length||Number(!!g.peer))
    r.batched=Math.max(r.batched,view.peerView.distant?.length||0)
    if(view.peerView.actor?.root.visible||view.peerView.order?.some(v=>v.actor?.root.visible))r.rigFrames++
    if(r.mouse){
      if(g.camYaw!==r.yaw)r.camera.push(now-r.mouse)
      else r.misses++
      r.mouse=null
    }
    if(r.p){
      const d=Math.hypot(g.p[0]-r.p[0],g.p[1]-r.p[1])
      r.distance+=d
      if(r.walk&&d>.0001){r.movement.push(now-r.walk);r.walk=null}
    }
    r.p=[...g.p]
    if(now>=r.next){
      r.yaw=g.camYaw;r.mouse=performance.now()
      mouse('mousedown',1,4);mouse('mousemove',1,4,r.camera.length%2?8:-8);mouse('mouseup',1,0)
      r.next=now+65
    }
    if(now>=r.nextStep){
      const down=r.shift>0?'KeyW':'KeyS',up=r.shift>0?'KeyS':'KeyW'
      key(up,false)
      r.walk=performance.now();key(down,true);r.shift*=-1
      r.nextStep=now+475
    }
    if(now>=r.nextShot&&g.equip.gun&&!g.reload&&g.cooldown<=0){
      if(!g.loaded[g.equip.gun]){key('KeyR',true);key('KeyR',false)}
      else{
        r.trigger=performance.now();r.old=g.shotFX;r.shots++
        mouse('mousedown',0,1);mouse('mouseup',0,0)
      }
      r.nextShot=now+1150
    }
    return result
  }
}

const pack=data=>{
  const sorted=data.sort((a,b)=>a-b)
  const p=f=>sorted.length?+sorted[Math.ceil(f*sorted.length)-1].toFixed(2):null
  return {n:sorted.length,p50:p(.5),p95:p(.95),p99:p(.99)}
}
function summary(r,i,rows){
  const {frames,camera,movement,fire,ack,remote,local,...rest}=r
  const sent=new Map(rows[1-i].local),observed=new Set(),remoteMs=[]
  let repeats=0
  for(const [serial,at] of remote){
    if(!sent.has(serial))continue
    if(observed.has(serial)){repeats++;continue}
    observed.add(serial);remoteMs.push(at-sent.get(serial))
  }
  return {...rest,frameMs:pack(frames),mouseToDrawMs:pack(camera),keyToDisplacementMs:pack(movement),
    triggerToFxMs:pack(fire),shotAckMs:pack(ack),remoteDrawMs:pack(remoteMs),repeats,unmatched:sent.size-observed.size}
}

let browser
const clients=[],bots=[]
let guestFailure
function joinGuest(room,index){
  const socket=new GuestSocket(origin.replace('http:','ws:')+'/ws',{origin,perMessageDeflate:false})
  const bot={socket}
  bots.push(bot)
  const send=packet=>socket.send(JSON.stringify(packet))
  let seq=0,serial=0,view=0,step=index*3
  socket.on('error',error=>{guestFailure=error})
  socket.on('open',()=>send({type:'join',room,protocol:2,build,name:'Runner '+index,outfit:'fisherman'}))
  socket.on('message',data=>{
    const m=JSON.parse(data)
    if(m.type==='error')guestFailure=Error(m.message)
    if(m.type==='welcome')send({type:'load'})
    if(m.type==='ready')send({type:'active'})
    if(m.type!=='frame')return
    results.peakActive=Math.max(results.peakActive||0,m.net?.zombies||0)
    view=m.data.seq
    if(bot.timer)return
    const act=data=>send({type:'action',seq:++seq,data})
    act({cmd:'pack',kind:'selectGun',k:'burst'})
    bot.timer=setInterval(()=>{
      if(socket.readyState!==1)return
      const yaw=(step++*.04+index)%(2*Math.PI)
      const input={w:true,focus:true,jump:step%117===0}
      send({type:'controls',seq:++seq,data:{camYaw:yaw,pitch:0,paused:false,input}})
      if(step%100===90)act({cmd:'key',k:'KeyR'})
      else if(step%100<90&&step%10===0)act({cmd:'shot',serial:++serial,id:'burst',view,
        ray:[0,1.37,0,Math.sin(yaw),0,-Math.cos(yaw)],focus:true,eye:false,camYaw:yaw,pitch:0})
    },50)
  })
}
async function open(room){
  const client=await browser.newPage({viewport})
  clients.push(client)
  client.setDefaultTimeout(120000)
  client.on('pageerror',e=>console.error('Browser exception',e.name,e.message.slice(0,140)))
  await client.addInitScript(instrument,results.mode)
  await client.goto(origin+'/?capture=off'+(room?'#join='+room:''),{waitUntil:'domcontentloaded'})
  if(!room)await client.evaluate(()=>window.__game.lobby())
  await client.waitForFunction(()=>window.__game?.panelId==='multiplayer'&&!window.__game.data.checking)
  await client.evaluate(()=>{
    const seed=document.getElementById('crewSeed')
    if(seed)seed.value='Rye'
    window.__game.openRoom()
  })
  await client.waitForFunction(()=>window.__game.online?.state==='online')
  if(!room)await client.evaluate(()=>window.__game.setOut())
  return client
}
try{
  browser=await launchReview(chromium, {channel:'chrome',headless:true,args:['--disable-background-timer-throttling','--disable-renderer-backgrounding']})
  results.browser=browser.version()
  const host=await open()
  console.log('Local room created')
  await open(await host.evaluate(()=>window.__game.online.room))
  if(players>2){
    const invites=await host.evaluate(()=>window.__game.online.invites)
    if(!invites||invites.length<players-1)throw Error('This build cannot issue enough independent invitations.')
    for(let i=2;i<players;i++)joinGuest(invites[i-1],i)
  }
  const each=callback=>Promise.all(clients.map(callback))
  await each(c=>c.waitForFunction(()=>window.__game.playing&&window.__game.game.peer))
  if(players>2)await each(c=>c.waitForFunction(n=>window.__game.game?.peers?.length===n-1,players))
  console.log('Two clients playing')
  const gun=horde?'burst':'fw003'
  if(horde&&await host.evaluate(()=>window.__game.game.mode)!=='survival')throw Error('Expected Survival world')
  await each(c=>c.evaluate(k=>window.__game.online.command({cmd:'pack',kind:'selectGun',k}),gun))
  await each(c=>c.waitForFunction(k=>window.__game.game.equip.gun===k,gun,{timeout:15000}))
  if(await host.evaluate(()=>!!window.__game.online.monitor)){
    await host.keyboard.press('F8')
    await host.waitForFunction(()=>{
      const {box,text,map}=window.__game.online.monitor
      return box?.isConnected&&text?.textContent.includes('RTT')&&text.textContent.includes('Players')&&
        map?.isConnected&&map.getContext('2d').getImageData(0,0,map.width,map.height).data.some(x=>x)
    },undefined,{timeout:5000})
    await host.keyboard.press('F8')
    results.overlayClosed=await host.evaluate(()=>!window.__game.online.monitor.box)
    if(!results.overlayClosed)throw Error('F8 did not dismiss network diagnostics.')
    console.log('F8 rendered and dismissed the live monitor')
  }
  await each(c=>c.evaluate(exercise))
  results.renderer=await host.evaluate(()=>window.__renderer)
  console.log('Equipped',results.renderer)
  await wait(3500)
  for(const rtt of latencies){
    await each(c=>c.evaluate(ms=>{window.__rtt=ms},rtt))
    await wait(800)
    await each(c=>c.evaluate(()=>window.__start()))
    await wait(seconds*1000)
    // Keep both receivers rendering until delayed confirmations and the
    // remote playhead have passed the final trigger. Exclude drain frames.
    await each(c=>c.evaluate(()=>window.__drain()))
    await wait(700+rtt)
    const measurements=await each(c=>c.evaluate(()=>window.__stop()))
    if(guestFailure)throw guestFailure
    const row={rtt,clients:measurements.map(summary)}
    results.conditions.push(row)
    console.log(JSON.stringify(row))
    await writeFile(target,JSON.stringify(results,null,2)+'\n')
    if(horde&&row.clients.some(r=>r.dead||!r.peakInterest))throw Error('Missing live Survival sample.')
    if(row.clients.some(r=>!r.mouseToDrawMs.n||!r.rigFrames||r.maxPeers<players-1))throw Error('Missing camera or peer samples.')
  }
}catch(error){
  for(const c of clients)console.error(await c.evaluate(()=>{
    const a=window.__game
    return {ready:a?.game?.ready,panel:a?.panelId,online:a?.online?.state,loading:a?.loading,
      playing:a?.playing,peer:!!a?.game?.peer,weapon:a?.game?.equip?.gun,error:a?.online?.problem}
  }).catch(()=>null))
  throw error
}finally{
  for(const {socket,timer} of bots){clearInterval(timer);socket.terminate()}
  await browser?.close()
  await local.stop()
  await rm(dir,{recursive:true,force:true,maxRetries:4})
}
