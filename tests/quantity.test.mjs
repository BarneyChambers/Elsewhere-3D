import assert from 'node:assert/strict'
import test from 'node:test'
import {flat,world} from './fixture.mjs'
import {items} from '../src/items.js'
import {moveAmount,transferPlan,takeContainer,pickupOrder} from '../src/transfer-plan.js'
import {amountHint,readAmount} from '../src/quantity.js'
import {action,packAction,menuAction,liveSource} from '../src/server-actions.js'
import {validateSurvivor} from '../src/survivor-save.js'

function crate(){
  const d=flat(),f={id:'box',name:'Dry box',kind:'crate',storage:true,p:[0,-1],y:.23}
  d.containers.push(f)
  const g=world({},d)
  g.readyAtSpawn(false,true)
  g.bag={};g.equip={};g.cache[f.id]={berries:15,water:2}
  return {g,f}
}
test('whole quantities reject decimals, ambiguous text and counts above available room',()=>{
  for(const input of ['',' 2','00','10.5','+3','-1','0','01','1e2','Infinity','10001','3 oz'])
    assert.equal(readAmount(input,10000),0,input)
  assert.equal(readAmount('18',17),0)
  assert.equal(readAmount('18',18),18)
  assert.equal(readAmount('10000',10000),10000)
})
test('bidirectional transfers across stacks keep perishables and saved quantities intact',()=>{
  const {g,f}=crate(),expiry=g.clock+96
  g.storedExpiry.box={berries:expiry}
  assert.equal(transferPlan(g,f,g.cache.box,'berries').max,15)
  assert.equal(moveAmount(g,f,'berries',13),13)
  assert.equal(moveAmount(g,f,'berries',9,true),9)
  assert.deepEqual(g.cache.box,{berries:11,water:2})
  assert.equal(g.perishable.berries,expiry)
  assert.equal(g.storedExpiry.box.berries,expiry)
  const copy=validateSurvivor(g.snapshot())
  assert.equal(copy.cache.box.berries+copy.bag.berries,15)
  g.clock=expiry+1
  assert.equal(moveAmount(g,f,'berries',1),0)
  assert.equal(g.cache.box.spoiled,11)
})
test('storage limits, stale quantities, absent items and borrowed equipment refuse exact moves without partial mutation',()=>{
  const {g,f}=crate()
  g.bag={water:9}
  g.cache.box={water:1}
  f.capacity=3*items.water.weight
  const capacity=transferPlan(g,f,g.cache.box,'water',true)
  assert.equal(capacity.max,2)
  assert.match(capacity.reason,/weight/)
  for(const n of [0,3,10001,-1,.5,NaN,Infinity,'2'])assert.equal(moveAmount(g,f,'water',n,true),0)
  assert.equal(g.bag.water,9)
  assert.equal(g.cache.box.water,1)
  assert.equal(moveAmount(g,f,'water',2),0)
  assert.match(g.messages.at(-1).text,/changed/)
  assert.equal(moveAmount(g,f,'water',2,true),2)
  g.loan='water';g.loanCount=6;delete f.capacity
  assert.equal(transferPlan(g,f,{},'water',true).max,1)
  assert.equal(moveAmount(g,f,'water',2,true),0)
  assert.equal(moveAmount(g,f,'water',1,true),1)
  assert.equal(moveAmount(g,f,'water',1,true),0)
  assert.equal(g.bag.water,6)
})
test('an expired part of a carried stack cannot turn a confirmed stow into a smaller move',()=>{
  const {g,f}=crate()
  g.testKit=false
  const now=g.clock,dates=[[now+2,3],[now+30,1]]
  g.bag={berries:4};g.perishable={berries:dates};g.cache.box={}
  assert.equal(transferPlan(g,f,g.cache.box,'berries',true).max,4)
  g.clock+=3
  assert.equal(moveAmount(g,f,'berries',3,true),0)
  assert.match(g.messages.at(-1).text,/changed · 1 available/)
  assert.deepEqual(g.cache.box,{})
  assert.equal(transferPlan(g,f,g.cache.box,'berries',true).max,1)
  assert.equal(moveAmount(g,f,'berries',1,true),1)
  assert.deepEqual(g.bag,{spoiled:3})
  assert.deepEqual(g.storedExpiry.box,{berries:now+30})
})
test('a newly split spoiled stack uses a pocket before a quantity is promised or equipped',()=>{
  const {g,f}=crate()
  g.testKit=false
  g.bag={radio:118,berries:4};g.perishable={berries:[[g.clock,3],[g.clock+30,1]]}
  g.cache.box={wire:4}
  assert.equal(transferPlan(g,f,g.cache.box,'wire').max,0)
  assert.equal(g.bag.berries,4,'preview never mutates the live pack')
  assert.equal(moveAmount(g,f,'wire',2),0)
  assert.deepEqual(g.cache.box,{wire:4})
  assert.match(g.messages.at(-1).text,/Pockets full/)
})
test('one auto-equipped item can fit even if a stack of two cannot be packed',()=>{
  const {g,f}=crate()
  g.testKit=false
  g.bag={radio:120}
  g.cache.box={cargo:2}
  const plan=transferPlan(g,f,g.cache.box,'cargo')
  assert.equal(plan.max,1)
  const preview=amountHint(g,f,g.cache.box,'cargo',1,false,2)
  assert(preview.wear)
  assert.match(preview.text,/120 \/ 180 slots/)
  assert.equal(moveAmount(g,f,'cargo',2),0)
  assert.equal(moveAmount(g,f,'cargo',1),1)
  assert.equal(g.equip.legs,'cargo')
  assert.equal(g.cache.box.cargo,1)
})
test('a stowed last bag projects the actual lower limits and the destination weight',()=>{
  const {g,f}=crate()
  g.testKit=false
  g.equip={back:'ruck'}
  g.bag={ruck:1,wire:2}
  g.cache.box={water:1}
  f.capacity=3
  const preview=amountHint(g,f,g.cache.box,'ruck',1,true,1)
  assert.match(preview.text,/Pack after · 1 \/ 120 slots · 0.26 \/ 170 kg/)
  assert.match(preview.text,/Storage after · 2.18 \/ 3 kg/)
  assert.equal(moveAmount(g,f,'ruck',1,true),1)
  assert.equal(g.equip.back,undefined)
  assert.equal(g.capacity,170)
  assert.equal(g.load,.26)
})
test('take all reports remaining items and can resume after freeing space',()=>{
  const {g,f}=crate()
  g.cache.box={water:400}
  const n=takeContainer(g,f)
  assert.ok(n>0&&n<400)
  assert.equal(g.cache.box.water,400-n)
  assert.match(g.messages.at(-1).text,new RegExp((400-n)+' left'))
  assert.match(g.messages.at(-1).text,/Weight limit|Pockets full/)
  assert.ok(g.give('water',-2))
  assert.equal(takeContainer(g,f),2)
  assert.equal(g.cache.box.water,398-n)
})
test('dedicated host checks count and live source for both the pack and the open container',()=>{
  const {g,f}=crate()
  const send=(kind,n)=>action(g,packAction(kind,'berries',f,false,n))
  assert.ok(send('take',12))
  assert.equal(g.bag.berries,12)
  assert.ok(send('deposit',9))
  assert.equal(g.bag.berries,3)
  assert.ok(!send('take',13))
  assert.ok(!send('deposit',-1))
  assert.ok(!send('take',.2))
  g.onPanel('loot',f)
  assert.ok(action(g,menuAction('take','berries',f,6)))
  assert.equal(g.bag.berries,9)
  assert.ok(action(g,menuAction('stow','berries',f,4)))
  assert.equal(g.bag.berries,5)
  assert.ok(!action(g,{cmd:'take',k:'berries',source:f.id,count:'6'}))
  g.p=[15,0]
  assert.ok(!send('take',1))
  assert.ok(!action(g,menuAction('stow','berries',f,2)))
  assert.equal(g.cache.box.berries,10)
})

test('mixed exact and implicit count commands cannot quietly take one or everything',()=>{
  const {g,f}=crate()
  g.onPanel('loot',f)
  for(const kind of ['take','deposit','pocket','wear']){
    assert(!action(g,packAction(kind,'berries',f,true,4)))
  }
  assert(!action(g,{...menuAction('all',undefined,f),count:1}))
  assert.equal(g.cache.box.berries,15)
  assert(action(g,packAction('take','berries',f,false,2)))
  assert(action(g,packAction('deposit','berries',f,true,1)),'an older shift-drag carrying one remains valid')
  assert.equal(g.cache.box.berries,14)
})

test('a live source rechecks actual travel and boot identity without exposing another boot',()=>{
  const {g,f}=crate()
  g.onPanel('loot',f)
  assert.equal(liveSource(g,f),f)
  for(const key of ['passenger','pilot','helm','trainTrip','driving','board','flight']){
    g[key]='trip'
    assert.equal(liveSource(g,f),undefined,key)
    assert(!action(g,menuAction('take','berries',f,2)),key)
    assert(!action(g,packAction('take','berries',f,false,2)),key)
    g[key]=null
  }
  const original={...f,vehicle:'one'}
  g.bootSource=()=>({...original,capacity:32})
  g.nearbyBoots=()=>[g.bootSource()]
  assert.equal(liveSource(g,original).capacity,32)
  g.bootSource=()=>({...original,id:'another'})
  assert.equal(liveSource(g,original),undefined)
  assert.equal(g.cache.box.berries,15)
})

test('relay pickup receipts become one summary, even in a bulk transfer with other loot',()=>{
  for(const bulk of [false,true]){
    const {g,f}=crate()
    g.cache.box={fuse:1,cell:1,water:1,beans:1,berries:1,token:2}
    if(bulk)assert.equal(takeContainer(g,f),7)
    else for(const id of ['fuse','cell','token'])assert.ok(moveAmount(g,f,id,id==='token'?2:1))
    assert.equal(g.mission.phase,1)
    assert.equal(g.messages.filter(m=>m.group==='relay').length,1)
    assert.equal(g.messages.filter(m=>m.text.startsWith('Relay supplies secured')).length,1)
    assert.ok(!g.messages.some(m=>/^\+ 1 (Relay fuse|Battery)/.test(m.text)))
    assert.match(g.messages.at(-1).text,bulk?/Took 7 items/:/2 Station log/)
  }
})

test('Take all saves the last pockets for marked relay parts in an ordinary boot',()=>{
  for(const server of [false,true]){
    const {g,f}=crate()
    g.bag={radio:108,water:1,beans:1,cloth:1,rag:1,soap:1,lure:1,bandage:1,matches:1,herbs:1}
    g.cache.box={coins:2,toolbox:1,reel4:1,lure:2,cell:1,fuse:1}
    g.mission={phase:0,tower:[80,0],cache:'another-source',cachePos:[20,0]}
    if(server){
      const request=menuAction('all',undefined,f)
      assert.equal(action(g,request),false)
      g.onPanel('loot',f)
      assert.equal(action(g,request),true)
    }else assert.equal(takeContainer(g,f),6)
    assert.deepEqual(g.cache.box,{toolbox:1,reel4:1})
    assert.equal(g.bag.coins,2)
    assert.equal(g.bag.lure,3)
    assert.equal(g.bag.fuse,1)
    assert.equal(g.bag.cell,1)
    assert.equal(g.mission.phase,1)
    assert.equal(g.messages.filter(m=>m.group==='relay').length,1)
    assert.equal(takeContainer(g,f),0)
    assert.deepEqual(g.cache.box,{toolbox:1,reel4:1})
  }
})

test('bulk selection reserves only one missing component, respecting installed spares and other modes',()=>{
  const {g,f}=crate(),other={id:'other'}
  g.cache.box={beans:1,cell:8}
  g.cache.other={cell:3,fuse:1}
  g.mission={phase:0,tower:[80,0]}
  const order=()=>pickupOrder(g,[f,other]).map(([source,id,n])=>[source.id,id,n])
  assert.deepEqual(order(),[['box','cell',1],['other','fuse',1],['box','beans',1],['box','cell',7],['other','cell',3]])
  g.mission.spares={cell:true}
  assert.deepEqual(order()[0],['other','fuse',1])
  const normal=[['box','beans',1],['box','cell',8],['other','cell',3],['other','fuse',1]]
  g.bag.fuse=1
  assert.deepEqual(order(),normal)
  delete g.bag.fuse
  g.mode='explore'
  assert.deepEqual(order(),normal)
  g.mode='survival';g.mission.phase=2
  assert.deepEqual(order(),normal)
})

test('bulk collection reserves pocket space for provisions before loose garments while preserving special finds',()=>{
  const {g,f}=crate()
  g.cache.box={found_hoodie:1,found_jeans:1,kit:1,water:1,costume121:1,routezero:1}
  const order=scope=>pickupOrder(g,[f],scope).map(([,id])=>id)
  assert.deepEqual(order(),['kit','water','costume121','routezero','found_hoodie','found_jeans'])
  assert.deepEqual(order('supplies'),['kit','water'])
  assert.deepEqual(order('clothing'),['costume121','routezero','found_hoodie','found_jeans'])
  assert.deepEqual(order('unknown'),[])
  assert.equal(takeContainer(g,f,'supplies'),2)
  assert.deepEqual(g.cache.box,{found_hoodie:1,found_jeans:1,costume121:1,routezero:1})
})

test('the dedicated host respects a supplies-only pass in both the open search and nearby collection',()=>{
  for(const single of [false,true]){
    const {g,f}=crate()
    g.cache.box={found_clogs:1,water:1,bandage:1,found_tacticalGloves:1,coat:1}
    assert(!action(g,menuAction('all','supplies',f)),'requires the active panel')
    g.onPanel('loot',f)
    const send=scope=>action(g,single?menuAction('all',scope,f):packAction('all',scope))
    assert(!send('all'))
    assert(!send('unknown'))
    assert(!g.bag.water)
    assert(send('supplies'))
    assert(!send('supplies'))
    assert.deepEqual(g.bag,{water:1,bandage:1})
    assert.deepEqual(g.cache.box,{found_clogs:1,found_tacticalGloves:1,coat:1})
    assert(send('clothing'))
    assert.deepEqual(g.cache.box,{})
  }
})

test('list collection takes exactly the combined shortage across a stack, leaving spares in storage',()=>{
  for(const single of [true,false]){
    const {g,f}=crate()
    g.cache[f.id]={wire:7,cell:2,fuse:1,found_toque:2,coilPhone:1}
    g.shopping=[{kind:'recipe',id:'lantern',n:2},{kind:'item',id:'wire',n:2},{kind:'item',id:'found_toque',n:1}]
    g.bag={wire:1,cell:2}
    const send=()=>action(g,single?menuAction('all','needed',f):packAction('all','needed'))
    if(single)assert.equal(send(),false)
    g.onPanel('loot',f)
    assert.ok(send())
    assert.deepEqual(g.bag,{wire:4,cell:2,found_toque:1})
    assert.deepEqual(g.cache[f.id],{wire:4,cell:2,fuse:1,found_toque:1,coilPhone:1})
    assert.deepEqual(g.equip,{})
    assert.equal(send(),false)
    assert.equal(g.bag.wire,4)
    g.shopping=[]
    assert.equal(send(),false)
    assert.equal(g.cache[f.id].wire,4)
  }
})

test('a short list does not empty one material before picking up the other relay part',()=>{
  const {g,f}=crate()
  g.shopping=[{kind:'item',id:'cell',n:2},{kind:'item',id:'fuse',n:2}]
  g.cache.box={cell:6,fuse:2}
  g.mission.phase=1
  const next={id:'second'}
  g.cache.second={cell:8,fuse:3}
  const rows=pickupOrder(g,[f,next],'needed')
  assert.deepEqual(rows.slice(0,2),[[f,'cell',1],[f,'fuse',1]])
  assert.equal(rows.filter(([,id])=>id==='cell').reduce((n,row)=>n+row[2],0),2)
  assert.equal(rows.filter(([,id])=>id==='fuse').reduce((n,row)=>n+row[2],0),2)
  assert.ok(rows.every(([source])=>source===f))
  g.bag={cell:1,fuse:1}
  assert.equal(takeContainer(g,f,'needed'),2)
  assert.deepEqual(g.cache.box,{cell:5,fuse:1})
})
