import test from 'node:test'
import assert from 'node:assert/strict'
import {advance,flat} from './fixture.mjs'
import {Game} from '../src/game.js'
import {SharedState,restoreState} from '../src/shared-state.js'
import {action} from '../src/server-actions.js'
import {makeFrame,applyFrame,encodeFrame} from '../src/server-frame.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {backupBody,readBackup} from '../src/run-session.js'
import {campSource} from '../src/caravan.js'
import {workshopTrailer} from '../src/tow.js'
import {dist} from '../src/geo.js'
import {checkpoint} from '../src/coop-save.js'
import {airframes} from '../src/airframes.js'
import {boardAircraft} from '../src/aircraft.js'
import {speak} from '../src/company.js'

const settings={seed:'Unit',mode:'explore',testKit:false,nonce:17}
const book={id:'corner/0/exchange',stall:'books',kind:'crate',storage:true,p:[0,-1],y:.5,capacity:6}
const wire=s=>JSON.parse(JSON.stringify(s))
function player(state,role='host',saved,remote=false){
  const p=remote?[420,21]:[0,0]
  const g=new Game({seed:settings.seed,town:'Field',centre:[0,0],p:saved?.p||p,yaw:0},{...settings,saved})
  state?.bind(role,g)
  const tile=flat(remote?3:0,0)
  if(remote)tile.vehicles.push({id:'coupe',p:[420,18],y:0,yaw:0,model:1})
  else tile.containers.push({...book})
  g.integrate(tile)
  g.readyAtSpawn(!!saved)
  if(!saved){g.clock=31210;g.p=p;g.y=0}
  return g
}
function join(state){
  const {personal,shared}=wire(state.checkpoint('host'))
  const g=player(null,'host',restoreState(settings,personal,shared))
  g.serverReplica=true
  return g
}
async function solo(game){
  const file=await backupBody({game},null,()=>true)
  return (await readBackup(new Blob([file]),()=>true)).saved
}

test('the original letter crosses the stock page once, even on a take and return between consecutive frames',async()=>{
  for(const old of [true,false]){
    const state=new SharedState(settings),a=player(state),b=player(state,'guest'),tx={},rx={}
    if(old)a.reveal(book)
    const client=join(state)
    const receive=()=>{
      const f=JSON.parse(encodeFrame(a,tx).raw)
      assert(applyFrame(client,f,rx))
      assert.deepEqual(client.exchangePapers,a.exchangePapers)
      return f
    }
    receive()
    if(!old)a.reveal(book)
    receive()
    assert.deepEqual(client.exchangePapers[book.id],['libraryCard','letter'])
    const before=wire(a.cache[book.id])
    assert.equal(b.transfer(book,'letter'),1)
    if(old){
      receive()
      const saved=await solo(client)
      assert.deepEqual(saved.exchangePapers[book.id],['libraryCard'])
    }
    assert.equal(b.transfer(book,'letter',1,true),1)
    const frame=receive()
    assert.deepEqual(client.cache[book.id],before)
    assert.deepEqual(frame.stock.find(([id])=>id===book.id),[book.id,before,null,null,null,null])
    assert.deepEqual(frame.exchangePapers[book.id],['libraryCard'])
    assert(!receive().stock)
    const saved=await solo(client),h=player(null,'host',saved)
    assert.equal(h.transfer(book,'letter'),1)
    assert.equal(h.finds.length,0)
    assert.equal(h.transfer(book,'libraryCard'),1)
    assert.equal(h.finds.length,1)
    assert.equal(b.transfer(book,'libraryCard'),1)
    assert.deepEqual(receive().exchangePapers[book.id],[])
    assert.deepEqual((await solo(client)).exchangePapers,{})
    assert.deepEqual(frame.exchangePapers[book.id],['libraryCard'])
  }
})

test('older hosts can retire a missing original, and invalid lists cannot consume a frame or change a bag',()=>{
  const state=new SharedState(settings),a=player(state),b=player(state,'guest')
  a.reveal(book)
  const client=join(state),before=wire(client.cache),papers=wire(client.exchangePapers),rx={}
  assert.equal(b.transfer(book,'letter'),1)
  const good=wire(makeFrame(a))
  for(const patch of [{stock:undefined},{exchangePapers:{}},{exchangePapers:null},{exchangePapers:{'other/exchange':[]}},
    ...[['libraryCard','libraryCard'],['letter'],['water'],['constructor'],1,'libraryCard'].map(ids=>({exchangePapers:{[book.id]:ids}}))]){
    assert.throws(()=>applyFrame(client,{...good,...patch},rx))
    assert.equal(rx.last,undefined)
    assert.deepEqual(client.cache,before)
    assert.deepEqual(client.exchangePapers,papers)
  }
  delete good.exchangePapers
  assert(applyFrame(client,good,rx))
  assert.deepEqual(client.exchangePapers[book.id],['libraryCard'])
  validateSurvivor(client.snapshot())
})

test('a crowded camp always sends original papers and their exact bag in the same bounded page',()=>{
  const state=new SharedState(settings),a=player(state),client=join(state),tx={},rx={}
  a.reveal(book)
  for(let i=0;i<4;i++){
    a.camYaw=i*Math.PI/2
    assert(a.build('stash'))
    const id=a.structures.at(-1).id
    a.cache[id]={apple:800}
    a.storedExpiry[id]={apple:Array.from({length:800},(_,j)=>[a.clock+j+1,1])}
  }
  let pages=0,copies=0
  for(let n=0;n<6;n++){
    const frame=JSON.parse(encodeFrame(a,tx).raw)
    assert(applyFrame(client,frame,rx))
    if(!frame.stock)break
    pages++
    const extra=frame.exchangePapers?',"exchangePapers":'+JSON.stringify(frame.exchangePapers):''
    assert(Buffer.byteLength(JSON.stringify(frame.stock)+extra)<=22000)
    assert.equal(!!frame.exchangePapers,frame.stock.some(row=>row[0]===book.id))
    if(frame.exchangePapers)copies++
  }
  assert(pages>=2)
  assert.equal(copies,1)
  assert.deepEqual(client.exchangePapers,a.exchangePapers)
  for(const b of a.structures)assert.deepEqual(client.storedExpiry[b.id],a.storedExpiry[b.id])
})

test('a guest solo copy leaves a moving car by a clear exit without taking the wheel or stopping the live driver',async()=>{
  const state=new SharedState(settings)
  const a=player(state,'host',null,true),b=player(state,'guest',null,true),v=a.vehicles.coupe
  const client=player(null,'guest',null,true),tx={},rx={}
  client.serverReplica=true
  a.p=b.p=[421.76,18]
  a.drive(v)
  assert(b.rideAlong())
  const reopen=async()=>{
    state.sync()
    assert(applyFrame(client,wire(makeFrame(b,tx)),rx))
    const live=structuredClone(client.vehicles.coupe),here=client.p.slice()
    const saved=await solo(client),parked=saved.vehicles.coupe
    assert(!saved.driving&&!saved.passenger&&parked.parked)
    assert.equal(parked.v,0)
    assert.deepEqual(parked.p,live.p)
    assert.equal(parked.fuel,live.fuel)
    assert.equal(parked.hp,live.hp)
    assert.deepEqual(client.vehicles.coupe,live)
    assert.deepEqual(client.p,here)
    assert.equal(client.passenger,b.passenger)
    const h=player(null,'guest',saved,true)
    assert(dist(h.p,parked.p)>1&&dist(h.p,parked.p)<4)
    assert(!h.space.solid(h.p,h.y,.32,1.73))
    advance(h,2)
    assert(!h.space.solid(h.p,h.y,.32,1.73))
  }
  await reopen()
  advance(a,4);advance(b,4)
  advance(a,.4,{w:true})
  assert(v.v>.5)
  await reopen()
  const driver=player(null,'host',null,true)
  driver.serverReplica=true
  assert(applyFrame(driver,wire(makeFrame(a))))
  const saved=await solo(driver)
  assert.equal(saved.driving,v.id)
  assert.equal(saved.vehicles.coupe.v,v.v)
  advance(a,2,{jump:true})
  state.sync()
  assert(b.rideAlong()&&b.rideBoard?.exit)
  await reopen()
  assert(a.driving&&!v.parked)
})

test('the room returns a pilot and crew to a clear pad while only the pilot can resume the flight solo',async()=>{
  const id='flight/1',pad=[14,-10]
  function field(type,state,role,saved,blocked=0){
    const g=new Game({seed:settings.seed,town:'Field',centre:[0,0],p:saved?.p||[0,0],yaw:0},{...settings,saved})
    state?.bind(role,g)
    const t=flat()
    t.planes=[{id,type,paint:0,p:pad.slice(),u:[0,-1],yaw:0}]
    t.doors.push({id:'11',name:'Eleven',out:[0,1],kind:'home',p:[0,-9],y:0},
      {id:'12',name:'Twelve',out:[0,1],kind:'home',p:[37,-29],y:0})
    for(const side of [-1,1].slice(0,blocked)){
      const x=pad[0]+side*(airframes[type].body*.5+1.13)
      t.solids.push({a:[x,-23],b:[x,3],r:.23,h:3,y:0})
    }
    g.integrate(t);g.readyAtSpawn(!!saved)
    return g
  }
  for(const type of ['kestrel','lark'])for(const old of [false,true]){
    const room=old?null:new SharedState(settings),a=field(type,room,'host')
    a.bag.water=1
    advance(a,1.7,{w:true});advance(a,.28)
    assert(speak(a,'join'))
    a.p=[17.5,-10];a.partner.p=[18.6,-10]
    boardAircraft(a,a.planes.get(id))
    assert(a.pilot.crew)
    if(type==='kestrel'){
      advance(a,2,{rise:true});advance(a,1.2,{w:true})
      assert(a.pilot.airborne)
    }
    const {personal,shared}=wire(old?checkpoint(a,true):room.checkpoint('host'))
    for(const blocked of [0,1,2]){
      const next=new SharedState(settings,shared)
      const g=field(type,next,'host',restoreState(settings,personal,shared),blocked)
      assert(!g.pilot&&!g.planes.get(id).airborne)
      assert.deepEqual(g.planes.get(id).p,pad)
      if(blocked===1)assert(g.p[0]>pad[0])
      if(blocked===2)assert(Math.abs(g.p[1]-pad[1])>4)
      assert(!g.space.solid(g.p,g.y,.32,1.73)&&!g.space.solid(g.partner.p,g.partner.y,.32,1.73))
      assert(dist(g.p,g.partner.p)>.75&&dist(g.p,g.partner.p)<4)
      assert.deepEqual(g.cache[g.partner.id],a.cache[a.partner.id])
      next.checkpointGroup()
    }
    if(old&&type==='lark'){
      advance(a,2,{w:true})
      assert(dist(a.p,pad)>3)
      const visit=wire(checkpoint(a,false)).personal
      for(const occupied of [false,true]){
        const active=new SharedState(settings),host=field(type,active,'host')
        if(occupied){
          host.p=[17.5,-10]
          boardAircraft(host,host.planes.get(id))
        }
        const current=wire(active.checkpoint('host')).shared
        field(type,active,'guest',restoreState(settings,visit,current))
        const plane=active.checkpointGroup().shared.planes[0]
        assert.deepEqual(plane.p,occupied?pad:a.p)
        if(occupied)assert.equal(host.pilot,host.planes.get(id))
      }
    }
    if(old||type!=='kestrel')continue
    const guest=field(type,room,'guest')
    guest.p=pad.slice();guest.y=0
    room.sync()
    for(const source of [a,guest]){
      const client=field(type),frame=wire(makeFrame(source)),rx={}
      client.serverReplica=true
      const bad=wire(frame)
      bad.transport.planes[0].takeoff.p[0]=null
      assert.throws(()=>applyFrame(client,bad,rx))
      assert(applyFrame(client,frame,rx))
      const copy=await solo(client),h=field(type,null,null,copy)
      assert(client.planes.get(id).airborne&&a.pilot.airborne)
      if(source===a)assert(h.pilot.airborne&&h.y>3&&h.pilot.crew)
      else{
        assert(!h.pilot&&!h.planes.get(id).airborne)
        assert.deepEqual(h.planes.get(id).p,pad)
        assert(!h.space.solid(h.p,h.y,.32,1.73))
      }
    }
  }
})

test('an observed trailer can lose and reacquire its puller without changing the live hitch or stranding a solo backup',async()=>{
  const state=new SharedState(settings),a=player(state),b=player(state,'guest',null,true)
  const x=join(state),tx={},rx={}
  const receive=()=>{
    const f=wire(makeFrame(a,tx))
    assert(applyFrame(x,f,rx))
    state.checkpointGroup()
    return f.transport
  }
  receive()
  const v=b.vehicles.coupe,t=workshopTrailer(b,v,'east')
  b.cache[t.id]={wood:3}
  state.sync()
  const distant=receive()
  assert.equal(distant.trailers[0].puller,v.id)
  assert(!x.vehicles.coupe)
  const partial=await solo(x)
  assert(!partial.caravans[t.id].puller)
  assert.equal(x.caravans[t.id].puller,v.id)
  x.serverReplica=false
  assert.throws(()=>validateSurvivor(x.snapshot()),/tow vehicle/)
  x.serverReplica=true
  a.integrate(flat(3,0))
  x.integrate(flat(3,0))
  a.p=[t.p[0]+1.7,t.p[1]]
  action(a,{cmd:'pack',kind:'bind',k:'water',index:0})
  const source=campSource(a)
  assert.equal(source.id,t.id)
  a.openLoot(source)
  const both=receive()
  assert(both.cars.some(c=>c.id===v.id)&&both.trailers.some(c=>c.id===t.id))
  const linked=await solo(x)
  assert.equal(linked.vehicles.coupe.tow,t.id)
  assert.equal(linked.caravans[t.id].puller,v.id)
  assert.deepEqual(linked.cache[t.id],{wood:3})
  a.p=[0,0]
  receive()
  delete t.puller
  delete v.tow
  receive()
  const parked=await solo(x)
  assert(!parked.vehicles.coupe.tow&&!parked.caravans[t.id].puller)
  assert.deepEqual(parked.cache[t.id],{wood:3})
  assert.equal(x.vehicles.coupe.tow,t.id)
  x.serverReplica=false
  assert.throws(()=>validateSurvivor(x.snapshot()),/hitched caravan/)
  x.serverReplica=true
  t.puller=v.id
  v.tow=t.id
  a.p=[t.p[0]+1.7,t.p[1]]
  receive()
  const rejoined=await solo(x)
  assert.equal(rejoined.vehicles.coupe.tow,t.id)
  assert.equal(rejoined.caravans[t.id].puller,v.id)
  validateSurvivor(player(null,'host',rejoined).snapshot())
})
