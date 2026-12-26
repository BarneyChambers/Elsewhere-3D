import test from 'node:test'
import assert from 'node:assert/strict'
import {advance,flat,aimAt} from './fixture.mjs'
import {Game} from '../src/game.js'
import {applyShared,checkpoint,restoreCheckpoint} from '../src/coop-save.js'
import {CoopWorld} from '../src/coop-world.js'
import {SharedState,restoreState,validateGroup} from '../src/shared-state.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {shelterAction} from '../src/shelter-care.js'
import {cookInside} from '../src/room-power.js'
import {settleFridge} from '../src/household.js'
import {items} from '../src/items.js'
import {nourish,study} from '../src/wellbeing.js'
import {workshopTrailer} from '../src/tow.js'
import {speak} from '../src/company.js'
import {dist} from '../src/geo.js'
import {workOrders,campWork} from '../src/camp/work.js'
import {rackLeft} from '../src/camp/rack-time.js'
import {harvestTime} from '../src/fieldwork.js'

const game={seed:'Unit',mode:'survival',nonce:47,testKit:false}
const wire=s=>JSON.parse(JSON.stringify(s))
const minute=38_000,older=minute-1500
const house='parcel/0',fridge={id:house+'/interior/6',room:house,p:[1,0],y:.8,kind:'food',fitting:'fridge',storage:true}
const shelf={id:'grocer/shelf',p:[1,0],y:1,kind:'crate'}

function player({state,role='host',saved,at=minute,indoors=false,gate=false}={}){
  const g=new Game({seed:game.seed,town:'Field',p:saved?.p||[0,0],centre:[0,0],yaw:0},{...game,saved})
  state?.bind(role,g)
  const t=flat()
  if(indoors){
    t.rooms.push({id:house,name:'Cottage',type:'home',y:0,p:[[-6,-8],[6,-8],[6,8],[-6,8]],box:[-6,-8,6,8],
      u:[1,0],door:[0,-8],zones:[]})
    t.fixtures.push({id:'hearth',type:'stove',p:[0,-1],y:0,room:house,hearth:true})
    t.containers.push({...fridge})
  }else{
    t.containers.push({...shelf})
    t.vehicles.push({id:'coupe',p:[9,-3],y:0,yaw:0,model:1})
  }
  if(gate)t.doors.push({id:'gate',p:[0,-2.11],u:[1,0],y:0,w:1.51,out:[0,1],name:'House'})
  g.integrate(t)
  g.readyAtSpawn(!!saved)
  g.rules.population=0
  if(!saved){
    g.clock=at
    g.p=[0,0];g.y=0;g.camYaw=0
    g.room=g.space.room(g.p,0)
  }
  return g
}

function pair(a,b,p=[800,0]){
  const peer={p,y:0},guest=new CoopWorld(b,{host:false,send(){}})
  guest.update(.13,peer)
  const host=new CoopWorld(a,{host:true,send:p=>guest.receive(wire(p))})
  return ()=>host.update(1.1,peer)
}

function watch(command){
  const g=player()
  g.bag.bedroll=1
  assert(g.use('bedroll')&&shelterAction(g,command))
  return g
}

test('a private watch and an active shelter fire keep their remaining minutes on an older room clock',()=>{
  for(const command of ['claim','rescue']){
    const state=new SharedState(game),host=player({state,at:older}),guest=watch(command)
    assert(guest.advance(3.25))
    const {shared}=wire(checkpoint(host,true)),{personal}=wire(checkpoint(guest,false))
    const room=wire(state.checkpoint('host')).shared
    const original=wire(personal)
    const expected={...personal.shelter[0],next:older+(command==='claim'?360:15)-3.25}
    const saved=restoreCheckpoint(game,personal,shared)
    assert.deepEqual(saved.shelter,[expected])
    const joined=restoreState(game,personal,room)
    assert.deepEqual(joined.shelter,[expected])
    player({state,role:'guest',saved:joined})
    assert.deepEqual(state.checkpointGroup().shared.shelter,[expected])
    assert.deepEqual(personal,original)
    assert.deepEqual(room.shelter,[])
    applyShared(guest,shared,personal)
    applyShared(guest,shared,personal)
    assert.deepEqual(guest.shelter,[expected])
    const bad=wire(personal)
    bad.shelter[0].next=bad.clock+(command==='claim'?361:16)
    assert.throws(()=>restoreCheckpoint(game,bad,shared),/shelter/)
    assert.throws(()=>restoreState(game,bad,room),/shelter/)
    assert.throws(()=>applyShared(guest,shared,bad),/shelter/)
    assert.deepEqual(guest.shelter,[expected])
  }
})

test('a later host ages an absent fire through both stages and never reignites the ashes',()=>{
  const guest=watch('rescue'),{personal}=checkpoint(guest,false)
  const {shared}=checkpoint(player({at:minute+70}),true)
  const h=player({saved:restoreCheckpoint(game,wire(personal),wire(shared))})
  assert.equal(h.shelter[0].next,minute+15)
  assert(h.advance(.25))
  assert.equal(h.shelter[0].stage,3)
  applyShared(h,checkpoint(player({at:older}),true).shared)
  assert.equal(h.shelter[0].next,0)
  validateSurvivor(h.snapshot())
})

test('live clock samples fix future jobs and radio entries without charging the same minutes on alternating jitter',()=>{
  const a=player({at:older}),b=watch('claim')
  b.cache[shelf.id]={}
  b.finishedShelves[shelf.id]=b.day
  b.stats.broadcast=Math.floor(b.clock/360)
  const sample=pair(a,b)
  sample()
  assert.equal(b.clock,older)
  assert.equal(b.finishedShelves[shelf.id],a.day)
  assert.equal(b.stats.broadcast,Math.floor(older/360))
  for(let i=0;i<48;i++){
    a.clock++
    b.clock+=i%2?.8:1.2
    sample()
    assert.equal(b.shelter[0].next,older+360)
  }
  validateSurvivor(b.snapshot())
})

function kitchen(){
  const g=player({indoors:true})
  g.bag.wood=g.bag.powerStation=1
  g.pitch=.41
  cookInside(g,g.space.get([0,0]).fixtures[0])
  assert.equal(g.hearths[house],minute+420)
  assert(g.use('powerStation'))
  g.cache[fridge.id]={}
  g.reveal(fridge)
  for(const left of [180,320]){
    assert(g.give('milk',2,minute+left-items.milk.perish))
    const n=left===180?1:2
    assert.equal(g.transfer(fridge,'milk',n,true),n)
  }
  g.clock+=40
  return g
}

test('a private station, hearth and two food batches rejoin once, including earned cooling on an unloaded fridge',()=>{
  const state=new SharedState(game),a=player({state,at:older}),b=kitchen()
  const {shared}=wire(checkpoint(a,true)),{personal}=wire(checkpoint(b,false))
  const room=wire(state.checkpoint('host')).shared
  const before=structuredClone(personal)
  const saved=restoreCheckpoint(game,personal,shared)
  const dedicated=restoreState(game,personal,room)
  pair(a,b)()
  for(const s of [saved,dedicated,b.snapshot()]){
    validateSurvivor(s)
    assert.equal(s.hearths[house],older+380)
    assert.equal(s.floorSupply[house],older+1400)
    assert.deepEqual(s.fridges[fridge.id],{checked:older,station:older+1400})
    assert.deepEqual(s.storedExpiry[fridge.id].milk,[[older+170,2],[older+310,1]])
    assert.equal(s.perishable.milk,older+280)
    settleFridge(s,fridge.id)
    assert.deepEqual(s.storedExpiry[fridge.id].milk,[[older+170,2],[older+310,1]])
  }
  assert.deepEqual(personal,before)
  const later=restoreCheckpoint(game,personal,{...shared,clock:minute+200})
  assert.equal(later.floorSupply[house],minute+1440)
  assert.equal(later.hearths[house],minute+420)
  settleFridge(later,fridge.id)
  assert.deepEqual(later.storedExpiry[fridge.id].milk,[[minute+330,2],[minute+470,1]])
  room.floorSupply={[house]:older+93}
  assert.equal(restoreState(game,personal,room).floorSupply[house],older+93)
  for(const [field,limit] of [['floorSupply',2160],['hearths',420]]){
    const bad={...personal,[field]:{[house]:personal.clock+limit+1}}
    assert.throws(()=>restoreCheckpoint(game,bad,shared))
    assert.throws(()=>restoreState(game,bad,room))
  }
})

test('fractional deadlines near day 23 survive a day-one clock without granting extra practice, diet or battery time',()=>{
  // The unrounded sum crosses 2^15 minutes. Subtracting the old clock
  // can leave a fresh hearth slightly beyond the legal 420 minutes.
  const start=32348+4*1.19/30,target=478.1
  const b=player({at:start,indoors:true})
  b.bag.wood=1
  b.pitch=.41
  cookInside(b,b.space.get([0,0]).fixtures[0])
  b.cache[fridge.id]={milk:1}
  b.fridges[fridge.id]={checked:start,backup:start+720}
  b.harvest.shoals['0:0']=start+22
  nourish(b,'apple')
  assert(study(b,'drive'))
  const {personal}=wire(checkpoint(b,false)),{shared}=wire(checkpoint(player({at:target}),true))
  const saved=restoreCheckpoint(game,personal,shared)
  assert.equal(saved.hearths[house],target+420)
  assert.equal(saved.fridges[fridge.id].backup,target+720)
  assert.equal(saved.harvest.shoals['0:0'],target+22)
  assert(Math.abs(saved.wellbeing.produce-target-720)<1e-8)
  assert(Math.abs(saved.wellbeing.until-target-240)<1e-8)
  for(const clock of [null,NaN,-1,Infinity,'earlier']){
    assert.throws(()=>restoreCheckpoint(game,{...personal,clock},shared))
    assert.throws(()=>restoreCheckpoint(game,personal,{...shared,clock}))
  }
})

test('cold trays keep only their unheated minutes and a plot keeps growing across a day-one handoff',()=>{
  const state=new SharedState(game),a=player({state,at:472})
  const {shared}=wire(checkpoint(a,true)),room=wire(state.checkpoint('host')).shared
  for(const quench of [false,true]){
    const b=player()
    b.bag={apple:2,wood:1,water:1}
    assert(b.build('fire'))
    b.camYaw=Math.PI
    assert(b.build('plot'))
    const [fire,plot]=b.structures
    const order=task=>workOrders(b,fire).find(o=>o.task===task)?.key
    assert(campWork(b,order('dry')))
    assert(b.advance(30.25))
    if(quench)assert(campWork(b,order('quenchwater')))
    // Both the tray and a cold fire's dates would precede minute zero.
    assert(b.advance(900))
    const {personal}=wire(checkpoint(b,false))
    for(const saved of [restoreCheckpoint(game,personal,shared),restoreState(game,personal,room)]){
      const [ring,crop]=saved.structures
      assert(ring.until<=saved.clock)
      assert.equal(rackLeft(saved,ring),quench?59.75:0)
      assert.equal(harvestTime(crop)-saved.clock,harvestTime(plot)-b.clock)
      const h=player({saved})
      if(quench){
        h.useBuild(ring)
        assert(h.advance(59.75))
      }
      const collect=workOrders(h,ring).find(o=>o.task==='rack')?.key
      assert(campWork(h,collect))
      assert(!campWork(h,collect))
      assert.equal(h.bag.appleLoops,1)
    }
  }
})

test('a private take beyond the host radius reduces the corresponding mixed shelf batches',()=>{
  const a=player(),dates=[[minute+60,2],[minute+240,2]]
  a.cache[shelf.id]={apple:4}
  a.storedExpiry[shelf.id]={apple:dates}
  const {shared}=wire(checkpoint(a,true))
  for(const [n,left] of [[1,[[minute+60,1],[minute+240,2]]],[2,minute+240],[3,minute+240],[4,undefined]]){
    const b=player()
    pair(a,b)
    b.cache[shelf.id]={apple:4}
    b.storedExpiry[shelf.id]={apple:wire(dates)}
    assert.equal(b.transfer(shelf,'apple',n),n)
    const {personal}=wire(checkpoint(b,false))
    const h=restoreCheckpoint(game,personal,shared)
    assert.deepEqual(h.storedExpiry[shelf.id]?.apple,left)
    assert.deepEqual(h.cache[shelf.id],n===4?{}:{apple:4-n})
    assert.deepEqual(shared.storedExpiry[shelf.id].apple,dates)
    const host=player(),guest=player()
    for(const g of [host,guest]){
      g.cache[shelf.id]={apple:4}
      g.storedExpiry[shelf.id]={apple:wire(dates)}
    }
    assert.equal(host.transfer(shelf,'apple',n),n)
    pair(host,guest,[0,0])()
    const promoted=checkpoint(guest,true)
    assert.deepEqual(promoted.shared.storedExpiry[shelf.id]?.apple,left)
  }
})

test('unseen berry patches and mixed fruit keep their remaining time when an older host takes over',()=>{
  const state=new SharedState(game),a=player({state,at:475}),b=player(),sample=pair(a,b)
  const patch={id:'orchard/berry',p:[-1,0],y:.45,kind:'berry'}
  b.space.get(b.p).containers.push(patch)
  b.cache[patch.id]={berries:2}
  b.storedExpiry[patch.id]={berries:minute+112}
  b.cache[shelf.id]={apple:6}
  b.storedExpiry[shelf.id]={apple:[[minute+110,2],[minute+210,2],[minute+930,2]]}
  assert.equal(b.transfer(shelf,'apple',1),1)
  assert.equal(b.transfer(patch,'berries',2),2)
  const due=b.harvest.regrowth[patch.id]
  b.clock+=720
  const {personal}=wire(checkpoint(b,false)),{shared}=wire(checkpoint(a,true))
  const saved=restoreCheckpoint(game,personal,shared)
  const migrated=restoreState(game,personal,wire(state.checkpoint('host')).shared)
  sample()
  const latest=wire(checkpoint(b,true))
  for(const s of [saved,migrated,restoreCheckpoint(game,latest.personal,latest.shared)]){
    assert.equal(s.harvest.regrowth[patch.id]-s.clock,due-minute-720)
    assert.deepEqual(s.storedExpiry[shelf.id].apple,[[0,3],[685,2]])
    const h=player({saved:s})
    h.checkStorage(shelf.id)
    assert.deepEqual(h.cache[shelf.id],{apple:2,spoiled:3})
    assert.equal(h.storedExpiry[shelf.id].apple,685)
  }
  assert.equal(personal.storedExpiry[shelf.id].apple.length,3)
})

function stash(g,id){
  g.bag.stash=1
  assert(g.use('stash'))
  const f=g.structures.at(-1)
  assert(g.give(id,2))
  assert.equal(g.transfer(f,id,2,true),2)
  return f
}

test('old numbered stashes and drops take their dates to the new ID once, even if the room owns a bedroll with that number',()=>{
  for(const bed of [false,true]){
    const state=new SharedState(game),a=player({state}),b=player()
    if(bed){
      a.bag.bedroll=1
      assert(a.use('bedroll'))
    }else stash(a,'water')
    assert(a.give('water',1)&&a.drop('water',1))
    b.camYaw=Math.PI
    const f=stash(b,'apple')
    assert(b.give('apple',1))
    a.clock+=15;b.clock+=15
    assert(b.give('apple',4))
    assert.equal(b.transfer(f,'apple',2,true),2)
    assert(b.give('apple',1,minute)&&b.drop('apple',4))
    const {personal}=wire(checkpoint(b,false)),{shared}=wire(state.checkpoint('host'))
    const before=wire(personal),first=restoreState(game,personal,shared)
    const check=s=>{
      assert.deepEqual(s.cache['camp/1'],bed?undefined:{water:2})
      assert.deepEqual(s.cache['drop/2'],{water:1})
      assert(!s.storedExpiry['camp/1']&&!s.storedExpiry['drop/2'])
      for(const [id,prior] of [['camp/3','camp/1'],['drop/4','drop/2']]){
        assert.equal(s.cache[id].apple,4)
        assert(Array.isArray(s.storedExpiry[id].apple))
        assert.deepEqual(s.storedExpiry[id],before.storedExpiry[prior])
      }
      assert.equal(Object.values(s.cache).reduce((n,bag)=>n+(bag.apple||0),0),8)
    }
    check(first)
    player({state,role:'guest',saved:first})
    const copy=wire(state.checkpointGroup())
    check(copy.shared)
    check(restoreState(game,copy.personal.guest,copy.shared))
    assert.deepEqual(personal,before)
  }
})

test('two private boards over one door retain the room board and its wear through the upgrade',()=>{
  const state=new SharedState(game),a=player({state,gate:true}),b=player({gate:true})
  for(const g of [a,b]){
    g.bag.board=1
    aimAt(g,[0,-2.11],1)
    assert(g.use('board'))
  }
  a.structures[0].hp=21
  const {personal}=checkpoint(b,false),{shared}=state.checkpoint('host')
  const saved=restoreState(game,wire(personal),wire(shared))
  assert.deepEqual(saved.structures,wire(a.structures))
  player({state,role:'guest',saved,gate:true})
  assert.equal(state.checkpointGroup().shared.structures.length,1)
  assert.equal(a.structures[0].hp,21)
})

test('a foreign crew row cannot replace a resident pack, poison its dates or commit the rest of an arrival',()=>{
  const state=new SharedState(game),a=player({state}),own='crew/2024/host',old='crew/2024'
  a.cache[own]={apple:3}
  a.storedExpiry[own]={apple:[[minute+27,1],[minute+190,2]]}
  const before=wire(state.checkpointGroup()),b=player()
  stash(b,'wood')
  const other=new SharedState(game)
  player({state:other,role:'guest'})
  for(const {personal} of [checkpoint(b,false),other.checkpoint('guest')]){
    personal.cache[own]={water:1}
    if(personal.worldFormat===2)assert.throws(()=>validateGroup(game,{guest:personal},before.shared))
    const saved=restoreState(game,wire(personal),before.shared)
    assert.throws(()=>player({state,role:'guest',saved}),/Invalid dedicated/)
    assert.deepEqual(wire(state.checkpointGroup()),before)
  }
  b.cache[old]={apple:2}
  b.storedExpiry[old]={apple:minute+31}
  player({state,role:'guest',saved:restoreState(game,checkpoint(b,false).personal,before.shared)})
  const next=wire(state.checkpointGroup())
  assert.deepEqual(next.personal.host.cache,before.personal.host.cache)
  assert.deepEqual(next.personal.host.storedExpiry,before.personal.host.storedExpiry)
  assert.deepEqual(next.personal.guest.cache,{[old+'/guest']:{apple:2}})
  assert.deepEqual(next.personal.guest.storedExpiry,{[old+'/guest']:{apple:minute+31}})
  assert(!Object.keys(next.shared.cache).some(id=>id.startsWith('crew/')))
})

test('a parked guest and trailer replace only untouched generated defaults and never displace a room hitch',()=>{
  for(const used of [false,true]){
    const state=new SharedState(game),a=player({state}),b=player()
    if(used){
      const original=workshopTrailer(a,a.vehicles.coupe,'host')
      a.cache[original.id]={water:2}
    }
    const car=b.vehicles.coupe,t=workshopTrailer(b,car,'guest')
    car.hp=48
    b.cache[t.id]={wood:3}
    const {personal}=wire(checkpoint(b,false)),{shared}=wire(state.checkpoint('host'))
    const saved=restoreState(game,personal,shared)
    assert.equal(saved.vehicles.coupe.hp,used?100:48)
    player({state,role:'guest',saved})
    const after=wire(state.checkpointGroup())
    for(const s of [after.shared,restoreState(game,after.personal.guest,after.shared)]){
      assert.equal(s.vehicles.coupe.hp,used?100:48)
      assert.equal(s.vehicles.coupe.tow,used?'tour/bay/host':t.id)
      assert.equal(s.caravans[t.id].puller,used?undefined:'coupe')
      assert.deepEqual(s.cache[t.id],{wood:3})
      if(used)assert.deepEqual(s.cache['tour/bay/host'],{water:2})
    }
  }
})

test('a room or private survivor saved before caravans still imports an independent stash and later hitches',()=>{
  const state=new SharedState(game)
  player({state})
  const {shared}=wire(state.checkpoint('host'))
  delete shared.caravans
  delete shared.storedFabrics
  const b=player()
  const f=stash(b,'apple')
  const {personal}=wire(checkpoint(b,false))
  delete personal.caravans
  delete personal.storedFabrics
  const fresh=new SharedState(game,shared)
  const g=player({state:fresh,role:'guest',saved:restoreState(game,personal,shared)})
  assert.deepEqual(g.cache[f.id],{apple:2})
  const trailer=workshopTrailer(g,g.vehicles.coupe,'guest')
  const copy=wire(fresh.checkpoint('guest'))
  assert.equal(restoreState(game,copy.personal,copy.shared).caravans[trailer.id].puller,'coupe')
  assert(!Object.hasOwn(personal,'caravans')&&!Object.hasOwn(shared,'caravans'))
})

test('upgrading a moving crew parks both survivors clear of the car, even if another seat drove it away',()=>{
  const cfg={seed:'Unit',mode:'explore',nonce:418}
  function street(state,role,saved){
    const g=new Game({seed:cfg.seed,town:'Field',p:saved?.p||[0,0],centre:[0,0],yaw:0},{...cfg,testKit:true,saved})
    state?.bind(role,g)
    const t=flat()
    t.doors.push({id:'11',name:'Eleven',out:[0,1],kind:'home',p:[0,-9],y:0},
      {id:'12',name:'Twelve',out:[0,1],kind:'home',p:[37,-29],y:0})
    t.vehicles.push({id:'wagon',p:[1.95,-5],yaw:Math.PI,model:1,y:0})
    g.integrate(t)
    g.readyAtSpawn(!!saved)
    return g
  }
  const g=street(),a=g.partner
  advance(g,1.7,{w:true});advance(g,.28)
  assert(speak(g,'join'))
  g.cache['boot/wagon']={water:2}
  g.drive(g.vehicles.wagon)
  function resume(){
    for(const role of ['host','guest']){
      const {personal,shared}=wire(checkpoint(g,role==='host')),initial=wire(personal)
      const state=new SharedState(cfg,shared)
      let room=shared
      if(role==='guest'){
        const host=street(state,'host')
        Object.assign(host.vehicles.wagon,{modified:true,p:[350,20]})
        host.reindex()
        room=wire(state.checkpoint('host')).shared
      }
      const h=street(state,role,restoreState(cfg,personal,room))
      const next=wire(state.checkpoint(role))
      const j=street(new SharedState(cfg,next.shared),role,restoreState(cfg,next.personal,next.shared))
      for(const s of [h,j]){
        assert(!s.driving&&!s.partner.ride&&!s.partner.board)
        assert(dist(s.p,g.p)<5&&dist(s.p,s.partner.p)>.75)
        assert(!s.space.solid(s.p,s.y,.32,1.73)&&!s.space.solid(s.partner.p,s.partner.y,.32,1.73))
        assert.deepEqual(s.cache[s.partner.id],g.cache[a.id])
        assert.deepEqual(s.cache['boot/wagon'],{water:2})
        assert.equal(s.stats.driven,g.stats.driven)
        if(role==='guest')assert.deepEqual(s.vehicles.wagon.p,[350,20])
      }
      assert.deepEqual(personal,initial)
    }
  }
  for(let i=0;i<360&&!(a.board?.door>.3);i++)advance(g,1/60)
  assert(a.board?.door>.3)
  resume()
  advance(g,4);advance(g,.5,{w:true})
  assert(g.speed>0&&a.ride===g.driving)
  resume()
})
