// node tools/underworld-journey.mjs
// Drive the dedicated simulation at 30 Hz. Only the terrain worker runs
// asynchronously. No socket, render loop, fast travel or direct player moves.
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {World} from '../Elsewhere/src/world.js'
import {CoopSession} from '../src/coop-session.js'
import {Game} from '../src/game.js'
import {add,centerBox,dist,heading,lerp,mix,sub,tileAt,unit} from '../src/geo.js'
import {pose,trackPeer} from '../src/peer-motion.js'
import {readControls} from '../src/server-actions.js'
import {makeFrame,applyFrame} from '../src/server-frame.js'
import {SharedState,restoreState} from '../src/shared-state.js'
import {stationPath,stationExitPath,stationTrainPath} from '../src/underworld-station.js'
import {WorldEngine} from './world-engine.mjs'

const config={seed:'Halcyon',mode:'explore',nonce:29}
const world=new World(config.seed),net=world.underworld()
const bore=net.tunnels.find(f=>f.id.endsWith('/underworld/8/bore3'))
const {line,heights,from,to}=bore.underworld
const wire=x=>JSON.parse(JSON.stringify(x))
function stop(id,side){
  const marker=net.stations.find(s=>s.id===id)
  const s=world.query(centerBox(marker.centre,8),19).find(f=>f.underworld?.id===id).underworld
  const deck=s.platforms.findIndex(l=>l.line.id===line.id)
  const stairs=stationPath(s),aisle=stationExitPath(s,deck,side),train=stationTrainPath(s,deck)
  const join=stairs.findIndex(([p,y])=>dist(p,aisle[0][0])<.001&&Math.abs(y-aisle[0][1])<.001)
  assert.ok(join>=0&&train.length>2)
  const street=add(s.entry,unit(sub(s.entry,s.centre)),1.5)
  return {s,path:[[street,s.ground],...stairs.slice(0,join+1),...train,...train.reverse(),...aisle]}
}
const first=stop(from,1),last=stop(to,-1)
const path=first.path.concat(bore.p.map((p,i)=>[p,heights[i]]),last.path.reverse())
const halfway=first.path.length+Math.floor(bore.p.length/2)
const spawn={seed:config.seed,p:path[0][0],town:first.s.name,centre:first.s.centre,yaw:heading(sub(path[1][0],path[0][0]))}
const seats=['host','guest'].map((role,i)=>({
  role,profile:{name:i?'Oak':'Ash',outfit:i?'fisherman':'hiker'},delay:i*24,
  leg:1,metres:0,frames:0,stalled:0,sectors:new Set(),streamed:0,worst:0,offset:0
}))
let engine,state,tick=0,checkpointTick

async function start(saved){
  state=new SharedState(config,saved?.shared)
  engine=new WorldEngine(config,{bind:(role,g)=>state.bind(role,g)})
  for(const c of seats){
    const {role,profile}=c
    const file=saved?restoreState(config,saved[role],saved.shared):
      new Game(spawn,{...config,outfit:profile.outfit}).snapshot()
    const g=await engine.add(role,profile,file)
    assert.ok(dist(g.p,file.p)<.001)
    if(saved){
      assert.equal(g.space.publicFloor(g.p,g.y)?.id,bore.id)
      assert.ok(Math.abs(g.y-c.g.y)<.01&&dist(g.p,c.g.p)<.001)
    }else assert.ok(!g.space.metro(g.p,g.y))
    const client=new Game(spawn,config)
    client.serverReplica=true
    const loaded=new Set(g.space.sectors.keys())
    assert.equal(loaded.size,9)
    Object.assign(c,{g,client,loaded,session:new CoopSession({}),send:{},receive:{}})
  }
}

// Brake at corners, especially where the switchbacks meet small landings.
// The second player sets off behind the first and steers independently.
function controls(c,hold){
  const {g}=c
  while(c.leg<path.length&&dist(g.p,path[c.leg][0])<.092)c.leg++
  const p=path[c.leg]?.[0],walk=!hold&&tick>=c.delay&&!!p
  const input=walk?{w:true,slow:dist(g.p,p)<.49}:{}
  const camYaw=walk?heading(sub(p,g.p)):g.camYaw
  const command=readControls({camYaw,pitch:0,input,paused:false})
  assert.ok(command)
  return command
}

function observe(c,other){
  const {g,session}=c,now=tick*1000/30
  assert.ok(dist(g.p,other.g.p)<185)
  const f=wire({type:'frame',tick,data:makeFrame(g,c.send),peer:{role:other.role,
    epoch:checkpointTick?2:1,seq:tick,...pose(other.g,false,true)}})
  assert.ok(applyFrame(c.client,f.data,c.receive))
  assert.ok(dist(f.data.p,g.p)<.001&&Math.abs(c.client.y-g.y)<.002)
  session.peers(f,now)
  const peer=session.remotes.get(other.role)?.sample(now)
  assert.ok(peer&&peer.role===other.role&&!peer.dead)
  // PeerMotion deliberately displays the previous sample during playback.
  assert.ok(dist(peer.p,other.g.p)<.45&&Math.abs(peer.y-other.g.y)<.33)
  c.frames++
}

async function advance(hold=false){
  const inputs=new Map(seats.map(c=>[c.role,controls(c,hold)]))
  const previous=seats.map(c=>c.g.p.slice())
  engine.step(1/30,inputs)
  state.sync()
  tick++
  for(const [index,c] of seats.entries()){
    const {g}=c,d=dist(previous[index],g.p)
    const label=c.role+' tick '+tick+' leg '+c.leg+' at '+g.p+', '+g.y
    assert.ok(d<.13&&!g.dead&&!g.swimming&&!g.waitingTerrain,label)
    c.metres+=d
    c.sectors.add(tileAt(g.p))
    // Count distinct sectors actually integrated beyond each initial ring.
    const count=c.loaded.size
    for(const key of g.space.sectors.keys())c.loaded.add(key)
    c.streamed+=c.loaded.size-count
    c.stalled=inputs.get(c.role).input.w&&d<.01?c.stalled+1:0
    assert.ok(c.stalled<45,'No progress '+label)
    const i=Math.min(c.leg,path.length-1),[a,y]=path[i-1],[b,h]=path[i]
    const progress=Math.min(1,dist(a,g.p)/(dist(a,b)||1))
    const expected=mix(y,h,progress)
    c.offset=Math.max(c.offset,dist(g.p,lerp(a,b,progress)))
    c.worst=Math.max(c.worst,Math.abs(g.y-expected))
    assert.ok(c.offset<.25&&c.worst<.2,label+' expected '+expected+' lateral error '+c.offset)
    trackPeer(g)
  }
  if(tick%3===0)for(const [i,c] of seats.entries())observe(c,seats[1-i])
  // The production stream integrates ready sectors on the next step. Wait
  // for generation here so CPU load never decides which tick gets the tile.
  while([...engine.streams.values()].some(stream=>stream.pending))await once(engine.terrain.worker,'message')
}

try{
  await start()
  while(seats.some(c=>c.leg<path.length)){
    assert.ok(tick<15000,'Walk exceeded the fixed tick budget')
    await advance()
    if(!checkpointTick&&seats.every(c=>c.leg>=halfway)){
      for(let i=0;i<12;i++)await advance(true)
      checkpointTick=tick
      const {personal,shared}=state.checkpoint('host'),guest=state.checkpoint('guest',shared).personal
      for(const file of [personal,guest])assert.equal(file.floor.id,bore.id)
      const saved=wire({host:personal,guest,shared})
      engine.close()
      await start(saved)
    }
  }
  for(let i=0;i<12;i++)await advance(true)
  assert.ok(checkpointTick)
  for(const c of seats){
    assert.ok(dist(c.g.p,path.at(-1)[0])<.2&&!c.g.space.metro(c.g.p,c.g.y))
    assert.ok(c.metres>900&&c.sectors.size>=8&&c.streamed>0&&c.frames>2000)
  }
  console.log(JSON.stringify({from:first.s.name,to:last.s.name,checkpointTick,tick,
    seats:seats.map(c=>({role:c.role,metres:+c.metres.toFixed(2),frames:c.frames,
      sectors:c.sectors.size,streamed:c.streamed,maxFloorError:+c.worst.toFixed(3),maxRouteError:+c.offset.toFixed(3)}))},null,2))
}finally{engine?.close()}
