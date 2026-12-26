import test from 'node:test'
import assert from 'node:assert/strict'
import {world,flat,aimAt,advance,input} from './fixture.mjs'
import {choiceIntent,offeredChoice} from '../src/interaction-choice.js'
import {doorHandle,useDoor} from '../src/interaction.js'
import {fieldReady,reloadField,selectGun} from '../src/field-state.js'
import {HeldKeys} from '../src/input-keys.js'
import {action,controls,keyAction,pendingPanel} from '../src/server-actions.js'
import {makeFrame,applyFrame} from '../src/server-frame.js'
import {attachShooting} from '../src/shot-network.js'
import {takeNearby} from '../src/vicinity.js'

function reach(kind='pickup',gun){
  const tile=flat(),door=kind==='open'||kind==='close'
  let item={id:'shelf',kind:'display',pickup:'water',name:'Water',p:[0,-2.1],y:.59}
  if(door){
    const a=[-.71,-1.85],b=[.71,-1.85]
    item={id:'hall',name:'Hall',a,b,u:[1,0],out:[0,-1],p:[0,-1.85],y:0,w:1.42}
    tile.doors.push(item)
    tile.solids.push({a,b,r:.055,y:0,h:2.37,door:item.id})
  }else if(kind!=='drop')tile.containers.push(item)
  const g=world({mode:'explore'},tile),events=[]
  g.readyAtSpawn()
  g.p=[0,0];g.y=0;g.stamina=92
  if(kind==='drop')item=g.addDrop(item.p,'dropped','bag',{water:1})
  if(kind==='pickup')g.cache[item.id]={water:1}
  if(kind==='close')g.space.open.add(item.id)
  if(gun)assert.ok(selectGun(g,gun))
  g.onPanel=(panel,f)=>events.push([panel,f.id])
  g.sound=id=>{if(['pack','door','doorShut','reload','refill','reloadDone'].includes(id))events.push(id)}
  const handle=kind==='close'?doorHandle(item,1):item
  aimAt(g,handle.p,kind==='open'?1.12:handle.y)
  const command=keyAction('KeyE',false,choiceIntent(g))
  assert.ok(action(g,command),kind)
  const f=g.interaction
  assert.equal(f?.obj,item)
  const approach=(hz=60)=>{
    for(let i=0;i<2*hz&&g.interaction&&f.progress<.13;i++)g.update(1/hz,input)
    assert.ok(g.interaction===f&&f.progress>=.13&&!f.done&&g.handBusy>g.time)
  }
  return {g,f,tile,item,events,command,approach}
}

test('an open or close already performed by another actor is never reversed by an approaching hand',()=>{
  for(const kind of ['open','close'])for(const forward of [false,true]){
    const {g,item,events}=reach(kind)
    advance(g,.08)
    assert.ok(useDoor(g,item,true))
    advance(g,2,{w:forward})
    assert.deepEqual(events,[kind==='open'?'door':'doorShut'])
    assert.equal(g.space.open.has(item.id),kind==='open')
    assert.ok(!g.interaction)
  }
})

test('a deliberate walk through commits once, while a turn, sidestep, dodge or retreat leaves the latch alone',()=>{
  for(const hz of [30,60,120])for(const key of ['w','turn','a','s','dodge','jump']){
    const {g,item,events,approach}=reach('open')
    approach(hz)
    const stamina=g.stamina
    if(key==='dodge')assert.ok(g.evade('KeyS'))
    if(key==='turn')g.camYaw+=Math.PI
    g.update(1/hz,{...input,[key==='turn'?'w':key]:true})
    assert.ok(!g.interaction&&!g.gesture&&g.handBusy<=g.time)
    assert.equal(g.space.open.has(item.id),key==='w',key)
    assert.deepEqual(events,key==='w'?['door']:[])
    if(key==='dodge')assert.equal(g.stamina,stamina-18)
    if(key==='jump')assert.equal(g.stamina,stamina+15/hz-14)
  }
})

test('a held Use never queues the next target, even when the camera moves during the reach',()=>{
  const {g,f,item,events,command,approach}=reach()
  const held=new HeldKeys()
  assert.ok(held.press('KeyE','KeyE'))
  assert.ok(!held.press('KeyE','KeyE')&&!held.press('Numpad1','KeyE'))
  approach()
  const water=g.bag.water
  g.addDrop([.6,g.p[1]],'dropped','other',{wood:1})
  aimAt(g,[.6,g.p[1]],.24)
  assert.ok(g.interactionChoices.some(c=>c.item.id==='drop/other'))
  assert.equal(offeredChoice(g),null)
  assert.equal(action(g,command),false)
  assert.equal(held.release('KeyE'),undefined)
  assert.ok(held.has('KeyE'))
  advance(g,1)
  assert.ok(f.done&&!g.interaction)
  assert.equal(g.bag.water,water+1)
  assert.deepEqual(g.cache[item.id],{})
  assert.deepEqual(g.cache['drop/other'],{wood:1})
  assert.deepEqual(events,[])
  assert.equal(held.release('Numpad1'),'KeyE')
})

test('a pending pickup cannot grab a substitute, reopen an empty panel or cross a new wall or floor',()=>{
  for(const change of ['empty','replace','wall','raised','displaced','moved','removed']){
    const {g,f,tile,item,events,approach}=reach()
    approach()
    const bag={...g.bag}
    if(change==='empty')g.cache[item.id]={}
    if(change==='replace')g.cache[item.id]={soap:1}
    if(change==='wall'){
      const z=(g.p[1]+item.p[1])*.5
      g.space.index(tile,[{a:[-1,z],b:[1,z],r:.04,h:2.9,y:0}])
    }
    if(change==='raised')g.y+=2.35
    if(change==='displaced')g.p=[1.34,-.75]
    if(change==='moved')item.p=[2.15,-2.1]
    if(change==='removed')tile.containers=[]
    advance(g,1)
    assert.deepEqual(g.bag,bag,change)
    assert.deepEqual(events,[],change)
    assert.ok(!f.done&&!g.interaction&&!g.lastSearch)
    assert.equal(g.stats.searched,0)
  }
})

test('a transfer during the reach consumes a real drop once and cannot regenerate it at hand contact',()=>{
  const {g,f,item,events,approach}=reach('drop')
  const before=g.bag.water
  approach()
  assert.equal(takeNearby(g,item.id,'water'),1)
  assert.ok(!g.drops.includes(item))
  advance(g,1.5)
  assert.deepEqual(events,[])
  assert.equal(pendingPanel(g),undefined)
  assert.equal(g.bag.water,before+1)
  assert.equal(g.stats.searched,0)
  assert.ok(!f.done&&!g.cache[item.id])
})

test('a live replicated copy can finish the same search, including a one-frame stall at contact',()=>{
  const {g,f,item,events,approach}=reach('drop')
  approach()
  g.drops=[structuredClone(item)]
  while(f.progress<f.contactAt-.025&&g.interaction)g.update(1/120,input)
  g.update(.05,input)
  assert.ok(f.done&&f.obj===g.drops[0])
  assert.equal(pendingPanel(g).data.id,item.id)
  advance(g,1)
  assert.deepEqual(events,['pack',['loot',item.id]])
})

test('the last stride respects a newly occupied position and an external shove never snaps back',()=>{
  for(const moved of [true,false]){
    const {g,f,tile}=reach()
    while(f.time+1/30<f.duration&&g.interaction)g.update(1/30,input)
    if(moved)g.p=[1.34,-.75]
    else{
      const z=f.to[1]-.34
      g.space.index(tile,[{a:[-1,z],b:[1,z],r:.04,h:.43,y:0}])
    }
    g.update(1/30,input)
    if(moved)assert.deepEqual(g.p,[1.34,-.75])
    else assert.ok(!g.space.solid(g.p,g.y,.33))
  }
})

test('a short strike or shove takes effect on its input tick and never spends the pending pickup',()=>{
  for(const key of ['tap','shove','hit']){
    const {g,f,item,approach}=reach()
    approach()
    const stamina=g.stamina
    g.update(1/60,{...input,[key]:true})
    assert.ok(!g.interaction&&!g.gesture&&!f.done&&g.melee.active)
    assert.equal(g.melee.active.kind==='shove',key==='shove')
    assert.equal(g.stamina,stamina-g.melee.active.move.cost)
    advance(g,1)
    assert.deepEqual(g.cache[item.id],{water:1})
  }
})

test('a successful drink takes priority over the approaching hand while a rejected drink leaves it alone',()=>{
  for(const walking of [true,false])for(const thirsty of [false,true]){
    const {g,f,item,approach}=reach()
    if(walking)advance(g,.12)
    else approach()
    const original=g.bag.water
    g.water=thirsty?52:100
    assert.equal(g.use('water'),thirsty)
    const gesture=g.gesture
    advance(g,1.25)
    if(thirsty){
      assert.ok(!f.done&&!g.interaction&&g.gesture===gesture&&gesture.name==='Consume')
      assert.ok(g.handBusy>g.time)
      assert.equal(g.bag.water,original-1)
      assert.deepEqual(g.cache[item.id],{water:1})
    }else{
      assert.ok(f.done)
      assert.equal(g.bag.water,original+1)
      assert.deepEqual(g.cache[item.id],{})
    }
  }
})

test('reload takes over the reaching hand only for a usable weapon with spare rounds',()=>{
  for(const mode of ['full','no-spare','unowned','busy','other','valid']){
    const {g,f,item,events,approach}=reach('pickup','courier')
    if(mode==='busy')g.handBusy=g.time+3
    approach()
    if(mode!=='full')g.loaded.courier=1
    if(mode==='no-spare')g.bag.ammo=1
    if(mode==='unowned')delete g.bag.courier
    if(mode==='other')g.gesture={name:'Consume',length:1}
    const ammo=g.bag.ammo,gesture=g.gesture
    assert.ok(!fieldReady(g))
    assert.equal(reloadField(g),mode==='valid',mode)
    if(mode!=='valid'){
      assert.ok(g.interaction===f&&!f.done&&!g.reload)
      assert.equal(g.gesture,gesture)
      assert.deepEqual(events,[])
    }else{
      assert.ok(!g.interaction&&g.reload&&g.handBusy<=g.time)
      advance(g,1.5)
      assert.equal(g.loaded.courier,10)
      assert.deepEqual(g.cache[item.id],{water:1})
      assert.deepEqual(events,['reload','refill','reloadDone'])
    }
    assert.equal(g.bag.ammo,ammo)
  }
})

test('an interrupting shot spends once on both seats and never completes the original pickup',()=>{
  for(const phase of ['approach','hand','after']){
    const left=reach('pickup','courier'),right=reach('pickup','courier')
    const host=left.g,client=right.g,tx={},rx={},out=[]
    for(const seat of [left,right]){
      if(phase==='approach')advance(seat.g,.11)
      else seat.approach()
      if(phase==='after')while(!seat.f.done&&seat.g.interaction)seat.g.update(1/60,input)
    }
    const ammo=host.bag.ammo,water=phase==='after'?3:2
    client.serverReplica=true
    attachShooting(client,m=>{
      out.push({...m,camYaw:client.camYaw,pitch:client.pitch})
      return true
    })
    const frame=()=>applyFrame(client,JSON.parse(JSON.stringify(makeFrame(host,tx))),rx)
    assert.ok(frame())
    const tap={...input,tap:true,hit:true}
    assert.equal(controls(client,tap,false).input.tap,undefined)
    client.update(1/60,tap)
    assert.equal(out.length,1,phase)
    assert.ok(action(host,out[0]))
    assert.ok(!action(host,out[0]))
    assert.ok(frame())
    assert.equal(client.shots.confirmed,1)
    for(const g of [host,client]){
      assert.ok(!g.interaction&&!g.gesture)
      assert.equal(g.bag.ammo,ammo-1)
      assert.equal(g.loaded.courier,9)
      advance(g,1.5)
      assert.equal(g.bag.water,water)
      assert.equal(g.bag.ammo,ammo-1)
    }
  }
})

test('an invalid request cannot clear a live hand pose or an earlier commitment on the host',()=>{
  for(const mode of ['angle','weapon','unloaded','busy','capacity','other']){
    const id=mode==='capacity'?'comet':'courier'
    const {g,f,approach}=reach('pickup',id)
    if(mode==='busy')g.handBusy=g.time+3
    approach()
    const frame=makeFrame(g,{})
    const packet={cmd:'shot',view:frame.seq,serial:1,id,camYaw:0,pitch:0,focus:false,eye:false,ray:[0,1.3,0,0,0,-1]}
    if(mode==='angle')packet.ray[5]=1
    if(mode==='weapon')packet.id='warden'
    if(mode==='unloaded')g.loaded[id]=0
    if(mode==='capacity')g.effects.flying=Array(6).fill({})
    if(mode==='other')g.gesture={name:'Interact',length:.8}
    const ammo=g.bag.ammo,loaded=g.loaded[id],gesture=g.gesture,busy=g.handBusy
    assert.equal(action(g,packet),false,mode)
    assert.ok(g.interaction===f&&!f.done)
    assert.equal(g.gesture,gesture)
    assert.equal(g.handBusy,busy)
    assert.equal(g.bag.ammo,ammo)
    assert.equal(g.loaded[id],loaded)
  }
})
