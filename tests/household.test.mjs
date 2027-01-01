import test from 'node:test'
import assert from 'node:assert/strict'
import {advance,aimAt,flat,heavyCargo,world} from './fixture.mjs'
import {planRoom} from '../src/interior.js'
import {recordDwelling} from '../Elsewhere/src/dwellings.js'
import {walkingGrid} from '../src/floor-space.js'
import {items} from '../src/items.js'
import {packing} from '../src/packing.js'
import {vicinity} from '../src/vicinity.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {action,packAction,menuAction} from '../src/server-actions.js'
import {makeFrame,applyFrame,refreshAfterAction} from '../src/server-frame.js'
import {fixtureLights} from '../src/local-lights.js'
import {canCook,stoveLabel,switchLabel,flipSwitch,poweredFloor,switchedOff} from '../src/room-power.js'
import {SharedState,restoreState} from '../src/shared-state.js'
import {utilityCutoff,utilityReport,powerFridge,fridgeStatus,freshnessHours} from '../src/household.js'

// Keep the actual furniture IDs, food tables and sink from a generated house.
function house(saved){
  const tile=flat()
  const room={id:'parcel/0',type:'home',store:false,business:'house',y:0,
    p:[[-6,-8],[6,-8],[6,8],[-6,8]],box:[-6,-8,6,8],u:[1,0],door:[0,-8]}
  room.tags={building:'house'}
  recordDwelling({heat:.5,wet:.5,year:2019,wealth:.79,density:.52,lang:'en'},2286,room.tags)
  planRoom({seed:2286,fixtures:tile.fixtures,obstacle(){},
    loot(id,p,y,kind,name,room,info){tile.containers.push({id,p,y,kind,name,room,...info})}},
  room,room,{wall:0,w:12,p:room.door,out:[0,-1],u:room.u})
  tile.rooms.push(room)
  const f=tile.containers.find(o=>o.fitting==='fridge'),tap=tile.fixtures.find(o=>o.type==='water')
  const g=world({testKit:false,saved},tile)
  const grid=walkingGrid(room,[0,-7.13])
  assert(grid.walk(room.fittings))
  const kitchen=room.fittings.find(f=>f.sink!=null)
  tap.approach=grid.approach(kitchen,kitchen.sink)
  g.p=grid.approach(room.fittings.find(f=>f.type==='fridge'))
  aimAt(g,f.p,f.y)
  return {g,f,tap}
}

test('utility cutoffs respect the mode and the exact day boundary',()=>{
  const g=world()
  g.rules=undefined
  assert.equal(utilityCutoff(g,'power'),5*1440)
  assert.equal(utilityCutoff(g,'water'),8*1440)
  g.rules={power:1,water:-1}
  g.clock=1439
  assert.match(utilityReport(g),/power until Day 2.*water on/)
  g.advance(1)
  assert.match(utilityReport(g),/power off.*water on/)
  assert.match(g.records.at(-1).text,/Mains power/)
  g.rules={power:0,water:0}
  for(g.mode of ['explore','horde'])assert.match(utilityReport(g),/power on.*water on/)
})

test('searching an actual fridge keeps its food stock and enables storage through both E and Vicinity',()=>{
  const {g,f}=house()
  assert(f.storage&&f.capacity===24)
  assert.equal(g.prompt.item.id,f.id)
  const preview=vicinity(g).find(o=>o.f.id===f.id).bag
  assert.deepEqual(preview,g.peekLoot({...f,storage:false}))
  assert(!g.cache[f.id]&&!g.fridges[f.id])
  let opened
  g.onPanel=(id,source)=>{opened=[id,source.id]}
  g.interact()
  advance(g,1.8)
  assert.deepEqual(opened,['loot',f.id])
  assert.deepEqual(g.cache[f.id],preview)
  for(const [id,n] of Object.entries(preview))assert.equal(g.transfer(f,id,n),n)
  g.updateContext()
  assert(vicinity(g).some(o=>o.f.id===f.id))
  assert.match(g.prompt.label,/Store/)
  assert.equal(g.transfer(f,'water',1,true),1)
  g.cache[f.id]={water:48}
  const before=structuredClone(g.bag)
  assert.equal(g.transfer(f,'water',1,true),0)
  assert.deepEqual(g.bag,before)
})

test('sleep crosses a blackout exactly and opening or moving a stack never resets its age',()=>{
  const {g,f}=house()
  const cutoff=utilityCutoff(g,'power')
  g.clock=cutoff-60
  g.reveal(f)
  assert(g.give('freshfish'))
  const expiry=g.perishable.freshfish
  assert(g.transfer(f,'freshfish',1,true))
  assert.equal(freshnessHours(g,f.id,expiry),Math.ceil((items.freshfish.perish+45)/60))
  assert.equal(g.sleep(120),120)
  const h=house(validateSurvivor(structuredClone(g.snapshot()))).g
  for(let i=0;i<5;i++){
    h.peekLoot(f)
    assert(h.transfer(f,'freshfish'))
    assert.equal(h.perishable.freshfish,expiry+45)
    assert(h.transfer(f,'freshfish',1,true))
  }
  h.clock=expiry+45
  assert(!h.peekLoot(f).freshfish)
  assert(h.cache[f.id].spoiled)
})

test('a chilled stack quotes accrued and remaining cooling before a reopened fridge settles its dates',()=>{
  const {g,f}=house()
  g.clock=utilityCutoff(g,'power')-140
  g.reveal(f)
  const last=g.clock+90
  g.cache[f.id]={milk:2}
  g.storedExpiry[f.id]={milk:[[last,1],[last+400,1]]}
  g.clock+=100
  const dates=g.storedExpiry[f.id].milk
  // 90 - 100 + 75 elapsed credit + 30 remaining credit = 95 minutes.
  assert.equal(freshnessHours(g,f.id,dates),2)
  assert.equal(g.storedExpiry[f.id].milk[0][0],last)
  g.checkStorage(f.id)
  assert.equal(g.storedExpiry[f.id].milk[0][0],last+75)
  assert.equal(freshnessHours(g,f.id,g.storedExpiry[f.id].milk),2)
})

test('a battery operates one fridge for twelve hours, accounting for unpowered gaps and absence',()=>{
  const {g,f}=house()
  g.clock=utilityCutoff(g,'power')
  g.reveal(f)
  assert(!powerFridge(g,f))
  g.give('cell',2)
  assert(g.give('freshfish'))
  const expiry=g.perishable.freshfish
  assert(g.transfer(f,'freshfish',1,true))
  g.clock+=30
  assert(!powerFridge(g,{...f,p:[20,20]}))
  assert(powerFridge(g,f))
  assert(!powerFridge(g,f))
  assert.equal(g.bag.cell,1)
  assert.match(fridgeStatus(g,f.id),/12 h/)
  assert.match(fridgeStatus(g,'other'),/No power/)
  const h=house(validateSurvivor(structuredClone(g.snapshot()))).g
  h.clock+=720+30
  assert.match(fridgeStatus(h,f.id),/No power/)
  assert(powerFridge(h,f))
  assert(!h.bag.cell)
  assert.equal(h.storedExpiry[f.id].freshfish,expiry+540)
  h.clock+=40
  assert(h.transfer(f,'freshfish'))
  assert.equal(h.perishable.freshfish,expiry+570)
})

test('a removed or replaced refrigerator cannot take a battery through an old search panel',()=>{
  const {g,f}=house()
  g.clock=utilityCutoff(g,'power')
  g.reveal(f)
  assert(g.give('cell'))
  const checkpoint=validateSurvivor(structuredClone(g.snapshot()))
  for(const replacement of [null,{...f,fitting:'rack'},{...f,p:[25,25]},{...f,y:f.y+3}]){
    const tile=flat()
    tile.rooms.push(g.space.room(g.p,g.y))
    if(replacement)tile.containers.push(replacement)
    const h=world({saved:structuredClone(checkpoint)},tile)
    h.clock+=30
    assert.equal(powerFridge(h,f),false)
    assert.equal(h.bag.cell,1)
    assert.deepEqual(h.fridges,checkpoint.fridges)
    assert.deepEqual(h.storedExpiry,checkpoint.storedExpiry)
  }
})

test('a sink can exchange a bottle in an overflowing pack without losing water or its reserve',()=>{
  const {g,tap}=house()
  g.clock=utilityCutoff(g,'water')
  g.p=tap.approach
  aimAt(g,tap.p,tap.y)
  g.bag={}
  for(const [id,n] of Object.entries({radio:108,berries:6,empty:1,cloth:1,thread:1,wire:1,cell:1,fuse:1,
    bandage:1,rag:1,soap:1,seed:1,tape:1}))assert(g.give(id,n))
  assert.equal(packing(g).used,120)
  g.perishable.berries=g.clock+1
  g.advance(1)
  assert.equal(packing(g).used,121)
  const {empty,...rest}=g.bag
  assert.equal(empty,1)
  assert(g.use('empty',tap))
  assert.deepEqual(g.bag,{...rest,water:1})
  assert.equal(g.taps[tap.id],2)
  assert(!g.use('empty',tap))
  assert.equal(g.taps[tap.id],2)
})

test('a sink draws its own reserve only after cutoff and only for successful fills',()=>{
  const {g,tap}=house()
  g.clock=utilityCutoff(g,'water')-1
  g.p=tap.approach
  aimAt(g,tap.p,tap.y)
  g.bag={empty:5}
  assert.equal(g.prompt.item.id,tap.id)
  g.interact()
  assert.deepEqual(g.taps,{})
  g.clock++
  g.bag={...heavyCargo,empty:4,water:1}
  assert(!g.use('empty'))
  assert.deepEqual(g.taps,{})
  g.bag={empty:4}
  g.interact()
  assert.equal(g.taps[tap.id],2)
  assert.match(g.prompt.label,/2 in reserve/)
  const h=house(validateSurvivor(structuredClone(g.snapshot()))).g
  h.p=g.p
  aimAt(h,tap.p,tap.y)
  for(let i=0;i<3;i++)h.interact()
  assert.deepEqual(h.bag,{water:3,empty:1})
  assert.match(h.prompt.label,/Sink empty/)
  const d=flat()
  d.fixtures.push({id:'fountain',p:[0,-1],y:.9,type:'water',name:'Fountain'})
  const outdoor=world({saved:h.snapshot()},d)
  outdoor.p=[0,0]
  aimAt(outdoor,d.fixtures[0].p,.9)
  assert.equal(outdoor.prompt.item.id,'fountain')
  outdoor.interact()
  assert.deepEqual(outdoor.bag,{water:4})
})

test('legacy saves start without cooling credit and invalid household records are rejected',()=>{
  const {g,f}=house()
  g.reveal(f)
  const old=structuredClone(g.snapshot())
  delete old.taps
  delete old.fridges
  old.storedExpiry[f.id]={milk:old.clock-1}
  old.cache[f.id]={milk:1}
  const h=house(validateSurvivor(old)).g
  h.reveal(f)
  assert.deepEqual(h.cache[f.id],{spoiled:1})
  assert.throws(()=>validateSurvivor({...old,taps:{sink:4}}),/sink reserves/)
  assert.throws(()=>validateSurvivor({...old,hearths:{studio:old.clock+421}}),/hearths/)
  assert.throws(()=>validateSurvivor({...old,unlit:{studio:41}}),/light switches/)
  for(const unit of [null,{checked:'now'},{checked:20,backup:2000}]){
    assert.throws(()=>validateSurvivor({...old,fridges:{[f.id]:unit}}),/refrigerator/)
  }
})

test('a station stays on standby for the outage and an unsearched kitchen gets only the remaining hours',()=>{
  const {g,f}=house()
  const cut=utilityCutoff(g,'power')
  g.clock=cut-721
  g.bag={powerStation:2}
  assert(!g.use('powerStation'))
  g.clock++
  assert(g.use('powerStation'))
  assert(!g.use('powerStation'))
  assert.equal(g.bag.powerStation,1)
  assert.equal(g.cache[f.id],undefined)
  assert.equal(g.fridges[f.id],undefined)
  assert.match(utilityReport(g),/standby/)
  const h=house(validateSurvivor(structuredClone(g.snapshot()))).g
  h.clock=cut+120
  h.reveal(f)
  assert.match(utilityReport(h),/Station 22 h left/)
  assert.match(fridgeStatus(h,f.id),/Battery station · 22 h/)
  h.bag.cell=1
  assert(!powerFridge(h,f))
  assert.equal(h.bag.cell,1)
  assert(!h.use('powerStation'))
  h.clock=cut+1440
  assert.match(fridgeStatus(h,f.id),/No power/)
  assert(h.use('powerStation'))
  assert.match(fridgeStatus(h,f.id),/24 h/)
  assert(!h.bag.powerStation)
})

test('an indoor connection restores the real lamps and electric stove on only this floor',()=>{
  const {g,f}=house()
  g.clock=utilityCutoff(g,'power')
  const lights=()=>{
    const list=[]
    fixtureLights(list,g,g.room)
    return list
  }
  const fixtures=g.space.nearby(g.p,'fixtures',30,g.room)
  const button=fixtures.find(v=>v.type==='switch'),hob=fixtures.find(v=>v.type==='stove'&&!v.hearth)
  assert(button&&hob)
  assert.equal(switchLabel(g,button),'Lights · No power')
  assert(!canCook(g,hob))
  assert.equal(lights().length,0)
  g.bag={powerStation:1}
  assert.match(stoveLabel(g,hob),/Connect battery station/)
  const p=g.p
  g.p=[26,0]
  assert(!g.use('powerStation'))
  assert.equal(g.bag.powerStation,1)
  g.p=p
  assert(g.use('powerStation'))
  assert(canCook(g,hob))
  assert(!canCook(g,{...hob,hearth:true}))
  assert(!canCook(g,{...hob,room:f.room+'/above'}))
  assert.match(stoveLabel(g,hob),/24 h left/)
  assert(lights().length>0)
  flipSwitch(g,button)
  assert(switchedOff(g,g.room))
  assert.match(switchLabel(g,button),/Turn lights on/)
  assert(canCook(g,hob))
  flipSwitch(g,button)
  assert(!switchedOff(g,g.room))
  g.clock+=1439
  assert.match(switchLabel(g,button),/1 h left/)
  g.clock++
  assert.equal(lights().length,0)
  assert(switchedOff(g,g.room))
  assert(!canCook(g,hob))
})

test('a fridge does not count the gap before installation or double count overlapping battery time',()=>{
  for(const battery of [false,true]){
    const {g,f}=house()
    g.clock=utilityCutoff(g,'power')
    g.bag={powerStation:2,cell:1}
    g.reveal(f)
    assert(g.give('freshfish'))
    const start=g.perishable.freshfish
    assert(g.transfer(f,'freshfish',1,true))
    if(battery)assert(powerFridge(g,f))
    g.clock+=120
    assert(g.use('powerStation'))
    const h=house(validateSurvivor(structuredClone(g.snapshot()))).g
    h.clock+=1500
    assert(!poweredFloor(h,f.room))
    assert(h.use('powerStation'))
    h.clock+=40
    h.checkStorage(f.id)
    assert.equal(h.storedExpiry[f.id].freshfish,start+(1440+40+(battery?120:0))*.75)
    assert.equal(h.cache[f.id].freshfish,1)
  }
})

test('station use and switches reconcile even when a predicted installation was refused',()=>{
  const {g,f}=house(),client=house().g,tx={},rx={}
  const wire=x=>JSON.parse(JSON.stringify(x))
  g.readyAtSpawn(true)
  client.readyAtSpawn(true)
  const change=wire(packAction('use','powerStation'))
  g.clock=utilityCutoff(g,'power')
  g.bag={powerStation:2}
  g.reveal(f)
  assert(action(g,change))
  assert(!action(g,change))
  assert.equal(g.bag.powerStation,1)
  const button=g.space.nearby(g.p,'fixtures',30,g.room).find(v=>v.type==='switch')
  flipSwitch(g,button)
  assert(applyFrame(client,wire(makeFrame(g,tx)),rx))
  assert.deepEqual(client.floorSupply,g.floorSupply)
  assert.deepEqual(client.unlit,g.unlit)
  assert.equal(client.fridges[f.id].station,g.fridges[f.id].station)
  assert.equal(makeFrame(g,tx).floorSupply,undefined)
  client.floorSupply.remote=9000
  delete client.unlit[f.room]
  refreshAfterAction(tx,change)
  assert(applyFrame(client,wire(makeFrame(g,tx)),rx))
  assert.deepEqual(client.floorSupply,g.floorSupply)
  assert.deepEqual(client.unlit,g.unlit)
  const saved=g.snapshot(),frame=wire(makeFrame(g))
  for(const bad of [-1,g.clock+2161,'never',true]){
    const floorSupply={a:bad}
    assert.throws(()=>validateSurvivor({...saved,floorSupply}),/floor power/)
    assert.throws(()=>applyFrame(client,{...frame,floorSupply},{}))
    assert.throws(()=>validateSurvivor({...saved,fridges:{[f.id]:{checked:g.clock,station:bad}}}),/refrigerator/)
  }
})

test('connect from the refrigerator panel only on this floor and never fall back to spending a cell',()=>{
  const {g,f}=house()
  g.readyAtSpawn(true)
  g.clock=utilityCutoff(g,'power')
  g.reveal(f)
  g.bag={powerStation:2,cell:1}
  const connect=()=>action(g,menuAction('powerFridge','powerStation',f))
  assert(!connect())
  g.onPanel('loot',f)
  assert(!action(g,menuAction('powerFridge','wire',f)))
  const p=g.p
  g.p=[27,0]
  assert(!connect())
  g.p=p
  g.onPanel('loot',f)
  assert(connect())
  assert(!connect())
  assert(!action(g,menuAction('powerFridge',undefined,f)))
  assert.deepEqual(g.bag,{powerStation:1,cell:1})
  assert.equal(g.fridges[f.id].station,g.clock+1440)
  assert.equal(g.fridges[f.id].backup,undefined)
})

test('dedicated survivors share the floor connection even before anyone opens the fridge',()=>{
  const {g:a,f}=house(),b=house().g
  const game={mode:'survival',seed:a.seed,nonce:a.nonce}
  const state=new SharedState(game)
  a.readyAtSpawn(true)
  b.readyAtSpawn(true)
  a.clock=utilityCutoff(a,'power')
  state.bind('host',a)
  state.bind('guest',b)
  a.bag={powerStation:1}
  b.bag={powerStation:1}
  assert(b.use('powerStation'))
  assert(!a.use('powerStation'))
  assert.deepEqual(a.bag,{powerStation:1})
  assert.equal(b.bag.powerStation,undefined)
  a.reveal(f)
  assert.match(fridgeStatus(b,f.id),/Battery station/)
  const button=a.space.nearby(a.p,'fixtures',30,a.room).find(v=>v.type==='switch')
  flipSwitch(a,button)
  assert(switchedOff(b,b.room))
  const {personal,shared}=JSON.parse(JSON.stringify(state.checkpoint('guest')))
  assert(!personal.floorSupply&&!personal.unlit)
  assert.equal(shared.floorSupply[f.room],a.clock+1440)
  const after=house(restoreState(game,personal,shared)).g
  assert(switchedOff(after,after.room))
  assert(poweredFloor(after,f.room))
  assert.match(fridgeStatus(after,f.id),/Battery station/)
})
