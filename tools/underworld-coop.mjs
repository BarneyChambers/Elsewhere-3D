// node tools/underworld-coop.mjs — real dedicated worker, ephemeral loopback port and SQLite store.
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {mkdtemp,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import test from 'node:test'
import {setTimeout as pause} from 'node:timers/promises'
import {WebSocket} from 'ws'
import {World} from '../Elsewhere/src/world.js'
import {Game} from '../src/game.js'
import {add,centerBox,dist,heading,sub} from '../src/geo.js'
import {SharedState} from '../src/shared-state.js'
import {Land} from '../src/tiles.js'
import {stationPath} from '../src/underworld-station.js'
import {createGameServer} from './serve.mjs'
import {openWorldStore} from './world-store.mjs'

const config={seed:'Halcyon',nonce:2,mode:'explore'}
const host={name:'Ash',outfit:'hiker'},guest={name:'Oak',outfit:'fisherman'}
const hostKey='e'.repeat(64),identity={build:'a'.repeat(64),protocol:2,room:'3'.repeat(32)}

// Place returning players, one at the head of the transfer stairs, one at a
// native storage door. The clients can only send ordinary controls and actions.
function seedWorld(dir){
  const world=new World(config.seed),state=new SharedState(config)
  const station=world.query(centerBox([0,0],38),19).find(f=>f.underworld?.kind==='station').underworld
  const tile=new Land(world).generate(0,0,0,config.mode)
  const door=tile.doors.find(d=>d.metro&&d.name==='STORES')
  // The last two flights reach Northwick's only platform. Start on the level approach.
  const [[start,hall],,,[landing,below]]=stationPath(station).slice(-9)
  const walk=heading(sub(landing,start)),atDoor=add(door.p,door.out,1.4),aim=heading(sub(door.p,atDoor))
  for(const [role,profile,p,yaw] of [['host',host,start,walk],['guest',guest,atDoor,aim]]){
    const g=new Game({seed:config.seed,town:station.name,p,centre:station.centre,yaw},{...config,outfit:profile.outfit})
    state.bind(role,g)
    g.integrate(structuredClone(tile))
    g.y=g.space.ground(p,hall)
    assert.ok(g.space.metro(p,g.y))
  }
  const {personal,shared}=state.checkpoint('host'),other=state.checkpoint('guest',shared)
  const db=openWorldStore(dir,1,true)
  try{
    assert.ok(db.create(identity.room,config,host))
    db.load(identity.room,'guest',guest)
    db.commitWorld(identity.room,0,{host:personal,guest:other.personal},shared)
  }finally{db.close()}
  return {station,door,start,hall,landing,below,walk,aim}
}

async function connect(t,origin,hello){
  const ws=new WebSocket(origin.replace('http','ws')+'/ws',{origin})
  const c={state:{}},mail=new Map()
  t.after(()=>ws.terminate())
  ws.on('message',data=>{
    const m=JSON.parse(data)
    if(m.type==='frame'){
      Object.assign(c.state,m.data)
      c.peer=m.peer
    }else mail.set(m.type,m)
  })
  const send=m=>ws.send(JSON.stringify(m))
  async function until(check){
    const end=performance.now()+45000
    while(!check()){
      if(performance.now()>end||ws.readyState!==1||mail.has('error')||mail.has('saveError'))throw Error(
        mail.get('error')?.message||mail.get('saveError')?.message||
        'Waiting for '+check+' at '+JSON.stringify([c.state.p,c.state.y,c.peer?.p,c.peer?.y]))
      await pause(25)
    }
  }
  async function request(message,reply){
    mail.delete(reply)
    send(message)
    await until(()=>mail.has(reply))
    return mail.get(reply)
  }
  await once(ws,'open')
  assert.ok((await request({...identity,...hello},'welcome')).dedicated)
  await request({type:'load'},'ready')
  send({type:'active'})
  return Object.assign(c,{send,until,request})
}

test('two dedicated clients share a station door and track each other across floors and interest range',async t=>{
  const worldDir=await mkdtemp(join(tmpdir(),'elsewhere-metro-'))
  let service
  t.after(async()=>{
    try{
      if(service){
        const closed=once(service.server,'close')
        await service.stop()
        await closed
      }
    }finally{await rm(worldDir,{recursive:true,force:true,maxRetries:3})}
  })
  const {station,door,start,hall,landing,below,walk,aim}=seedWorld(worldDir)
  service=createGameServer({hostKey,worldDir,dedicated:true,serverBuild:identity.build})
  service.server.listen(0,'127.0.0.1')
  await once(service.server,'listening')
  const origin='http://127.0.0.1:'+service.server.address().port
  const a=await connect(t,origin,{type:'host',hostKey,...host})
  const b=await connect(t,origin,{type:'join',...guest})
  await a.until(()=>a.peer?.role==='guest'&&b.peer?.role==='host')
  assert.ok(dist(b.peer.p,start)<.02&&Math.abs(b.peer.y-hall)<.01)
  const opened=c=>c.state.doors.find(([id])=>id===door.id)?.[1]
  for(const c of [a,b])assert.equal(opened(c),false)
  b.send({type:'action',seq:1,data:{cmd:'interact',camYaw:aim,pitch:.065}})
  await b.until(()=>opened(a)&&opened(b))

  let seq=0
  const move=input=>a.send({type:'controls',seq:++seq,data:{camYaw:walk,input,paused:false,pitch:.1}})
  for(let i=0;i<100&&dist(a.state.p,landing)>.66;i++){
    move({w:true})
    await pause(120)
  }
  move({})
  await a.until(()=>a.state.speed<.1&&Math.abs(b.peer?.y-below)<.03)
  assert.ok(dist(b.peer.p,landing)<.85&&Math.abs(a.state.y-b.peer.y)<.01)
  assert.ok(a.peer.y-b.peer.y>2.95)

  async function travel(point){
    const {point:p}=await b.request({type:'regroup',point},'destination')
    assert.ok(p)
    b.send({type:'active'})
    await b.until(()=>dist(b.state.p,p)<1)
  }
  await travel([450,50])
  await a.until(()=>!a.peer&&!b.peer)
  const separation=dist(a.state.p,b.state.p)
  assert.ok(separation>210)
  assert.equal(opened(b),undefined)
  await pause(3100) // Dedicated server allows one regroup every three seconds.
  await travel(station.centre)
  await a.until(()=>a.peer&&b.peer)
  assert.ok(Math.abs(b.peer.y-below)<.03&&a.peer.y-b.peer.y>10)
  await b.until(()=>opened(b))
  await a.request({type:'save',seq:1},'saved')
  const db=openWorldStore(worldDir,1,true)
  try{
    const {personal,shared}=db.load(identity.room,'host')
    assert.ok(shared.open.includes(door.id))
    assert.ok(Math.abs(personal.floor.y-below)<.03)
  }finally{db.close()}
  t.diagnostic(station.name+' • hall '+hall.toFixed(2)+' m, landing '+b.peer.y+' m, street '+a.peer.y+' m, separation '+Math.round(separation)+' m')
})
