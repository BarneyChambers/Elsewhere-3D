import assert from 'node:assert/strict'
import test from 'node:test'
import {dist,lerp,tile,tileAt} from '../src/geo.js'
import {checkReload,moveOnRoute,resetControls,sightTiles,waitForParty} from '../tools/net-journey.mjs'
import {defend} from '../tools/net-defence.mjs'
import {interchangeJourney,plannedJourney,settleTerrain} from '../tools/underworld-route.mjs'

test('the fixed-tick walk waits for cached sector copies without requiring a new worker message',async()=>{
  const cached={pending:true},waiting=new Map([['host',cached],['guest',{pending:false}]])
  setImmediate(()=>{cached.pending=false})
  await settleTerrain(waiting,5000)
  assert(!cached.pending)
  cached.pending=true
  await assert.rejects(settleTerrain(waiting,0),/Timed out/)
  cached.pending=false
  cached.error=Error('Failed to make a tile')
  await assert.rejects(settleTerrain(waiting),/make a tile/)
})

const start=()=>({next:0,metres:0,visits:[],low:Infinity,tiles:new Set()})
const plan={nodes:[[[0,0],10,'street'],[[0,0],-4,'train'],[[6,0],-4,'bag'],
  [[150,0],-4,'track'],[[200,0],-4,'checkpoint'],[[210,0],-4,'train'],[[210,0],8,'street']]}

test('sight coverage includes the second station and the guards on both sides of the track',()=>{
  const tiles=sightTiles(plan.nodes)
  for(let x=0;x<=210;x++)for(const z of [-16,16]){
    const p=[x,z]
    assert.deepEqual(tiles.get(tileAt(p)),{i:tile(x),j:tile(z)})
  }
  assert.equal(tiles.size,3)
})

test('a traveller waits for support on a platform and on different flights of the same staircase',()=>{
  const front={next:6,lastP:[10,0],lastY:-4},back={next:4,lastP:[2,0],lastY:-4}
  const tracks=[front,back]
  const hold=()=>waitForParty(tracks,front,front.lastP,front.lastY,[[12,0],-4])
  assert(hold())
  assert(!waitForParty(tracks,back,back.lastP,back.lastY,[[12,0],-4]))
  back.lastP=[9,0]
  assert(!hold())
  back.lastY=-8
  assert(hold())
  back.lastY=-4
  back.next=front.next
  back.lastP=[3,0]
  assert(hold())
  assert(!waitForParty(tracks,front,front.lastP,front.lastY))
})

test('the journey waits for the correct deck, then holds all clients at the bag and checkpoint',()=>{
  const c={state:{p:[0,0],y:10,seq:1,yaw:0}},track=start()
  function move(p,y){
    Object.assign(c.state,{p,y})
    return moveOnRoute(plan,c,track,0)
  }
  move([0,0],10)
  assert.equal(track.next,1)
  move([0,0],3)
  assert.equal(track.next,1)
  assert(move([0,0],-4).input.run)
  assert(move([5.3,0],-4).input.slow)
  assert.deepEqual(move([6,0],-4).input,{})
  assert.equal(track.pending,'bag')
  assert.equal(track.next,3)
  track.pending=null
  assert(move([150,0],-4).input.w)
  assert.deepEqual(move([200,0],-4).input,{})
  assert.equal(track.pending,'checkpoint')
  track.pending=null
  move([210,0],-4)
  assert.deepEqual(move([210,0],8).input,{})
  assert.equal(track.next,plan.nodes.length)
  assert.equal(track.metres,210)
  assert.equal(track.tiles.size,3)
  assert.deepEqual(track.visits.map(v=>v.mark),['street','train','bag','checkpoint','train','street'])
})

test('the route steers against lateral motion without counting a predicted arrival',()=>{
  const c={state:{p:[5.7,0],y:-4,velocity:[0,2],seq:4}}
  const track={...start(),next:2}
  const immediate=moveOnRoute(plan,c,track,0)
  const delayed=moveOnRoute(plan,c,track,250)
  assert(immediate.input.slow&&delayed.input.slow)
  assert(delayed.yaw<immediate.yaw)
  assert.equal(track.next,2)
  assert.equal(track.metres,0)
})

test('only a supported platform arrival starts the first combat window',()=>{
  const c={state:{p:[0,0],y:0,time:6,actor:{health:94},seq:1,yaw:0}}
  const track=start()
  const route={nodes:[[[0,0],-9,'platform'],[[4,0],-12,'platform']]}
  moveOnRoute(route,c,track,0)
  assert.equal(track.platform,undefined)
  Object.assign(c.state,{y:-9,time:8})
  moveOnRoute(route,c,track,0)
  assert.deepEqual(track.platform,{arrival:8,health:94,shots:0})
  Object.assign(c.state,{p:[4,0],y:-12,time:12})
  moveOnRoute(route,c,track,0)
  assert.equal(track.platform.arrival,8)
})

test('a midpoint reload preserves position and the single-item claim but clears local input timers',()=>{
  const plan={track:'bore/3',bag:{id:'case',item:'chocolate'}}
  const saved={p:[24,8],y:-20}
  const welcome={personal:{floor:{id:plan.track}},shared:{cache:{case:{}}}}
  const c={welcome,state:{...saved,pack:{bag:{chocolate:1}}}}
  assert.doesNotThrow(()=>checkReload(c,saved,plan,{before:0,ok:true}))
  assert.throws(()=>checkReload(c,saved,plan,{before:0,ok:false}))
  welcome.shared.cache.case.chocolate=1
  assert.throws(()=>checkReload(c,saved,plan,{before:0,ok:true}))
  delete welcome.shared.cache.case.chocolate
  c.state.y=3
  assert.throws(()=>checkReload(c,saved,plan,{before:0,ok:true}),/tunnel reload/)
  const t={next:17,metres:140,leg:16,fireAt:32,reloadAt:34,hold:24,aimed:new Map()}
  resetControls(t)
  assert.deepEqual(t,{next:17,metres:140,fireAt:0,reloadAt:0})
})

test('the fixed seed includes both ends of a graded bore and all three Stonview decks',()=>{
  const route=plannedJourney('Halcyon')
  assert.deepEqual(route.stations,['Woodchine','Lowthorpe'])
  assert.equal(route.nodes[route.halfway][2],'checkpoint')
  assert.equal(route.nodes.filter(n=>n[2]==='train').length,2)
  assert.equal(route.nodes.filter(n=>n[2]==='street').length,2)
  assert.equal(route.nodes.filter(n=>n[2]==='platform').length,2)
  const deep=interchangeJourney('Halcyon')
  const decks=deep.nodes.filter(n=>n[2]==='platform').map(n=>n[1])
  assert.deepEqual(deep.stations,['Stonview'])
  assert.equal(decks.length,3)
  assert(decks[0]>decks[1]&&decks[1]>decks[2])
  assert.equal(deep.nodes.filter(n=>n[2]==='train').length,3)
  assert.deepEqual(deep.nodes[0],deep.nodes.at(-1))
  assert.equal(deep.nodes[deep.halfway][2],'checkpoint')
  assert.equal(deep.nodes[deep.halfway][1],decks.at(-1))
  for(const trip of [route,deep]){
    const tiles=sightTiles(trip.nodes)
    for(let j=1;j<trip.nodes.length;j++){
      const [a,y]=trip.nodes[j-1],[b,z]=trip.nodes[j]
      const d=dist(a,b)
      assert(Number.isFinite(d)&&Number.isFinite(y)&&Number.isFinite(z))
      assert(Math.abs(y-z)<d+.25)
      const count=Math.max(1,Math.ceil(d/.5))
      for(let k=0;k<=count;k++){
        const p=lerp(a,b,k/count)
        for(const dx of [-16,0,16])for(const dz of [-16,0,16])
          assert(tiles.has(tileAt([p[0]+dx,p[1]+dz])))
      }
    }
  }
})

test('replicated movement never aims through the station wall or at a street actor on the floor above',()=>{
  const weapon='fw096',sent=[]
  const near={id:'guard',hp:41,p:[3,0],floorY:-12}
  const track={fireAt:0,reloadAt:0},report={fired:0}
  let blocked=true
  const space={get:()=>true,height:()=>2,cast:()=>blocked?.2:1}
  const c={i:0,weapon,shots:new Map(),serial:0,act:s=>sent.push(s),
    state:{actor:{health:85},p:[0,0],y:-12,seq:4,yaw:0,time:6,pack:{equip:{gun:weapon},
      loaded:{[weapon]:20},bag:{ammo:20}},enemies:[near,{id:'street',hp:80,p:[1,0]}]}}
  defend(c,track,report,space,0)
  assert.deepEqual(sent,[])
  blocked=false
  defend(c,track,report,space,0)
  assert.equal(report.fired,1)
  assert.equal(sent[0].cmd,'shot')
  assert.equal(sent[0].view,c.state.seq)
  assert.equal(track.aimed.get(sent[0].serial),near.id)
  c.state.time+=1
  defend(c,track,report,space,0,[{serial:sent[0].serial,reason:'wall'}])
  assert.equal(report.fired,1)
  assert.equal(track.aimed.size,0)
})
