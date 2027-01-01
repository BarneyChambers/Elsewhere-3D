import test from 'node:test'
import assert from 'node:assert/strict'
import {CoopWorld} from '../src/coop-world.js'
import {coveringLight} from '../src/camp-light.js'
import {planCamp} from '../src/camp-plan.js'
import {checkpoint,restoreCheckpoint} from '../src/coop-save.js'
import {head,rightArm} from '../src/injury.js'
import {shotPower} from '../src/fire-control.js'
import {infected} from '../src/horde.js'
import {attireCode} from '../src/wardrobe/encounters.js'
import {useDoor} from '../src/interaction.js'
import {items} from '../src/items.js'
import {packing} from '../src/packing.js'
import {action,packAction} from '../src/server-actions.js'
import {moveAmount,takeContainer} from '../src/transfer-plan.js'
import {vicinity,takeNearby,takeInHands,wearSet,collectNearby} from '../src/vicinity.js'
import {transcribe} from '../src/finds.js'
import {outfitPlan} from '../src/wardrobe/dressing.js'
import {clothingManifest} from '../src/wardrobe/ratings.js'
import {dress} from '../src/wardrobe/wardrobe.js'
import {world,flat,advance,aimAt,heavyCargo,fillPockets} from './fixture.mjs'
import {World} from '../Elsewhere/src/world.js'
import {Game} from '../src/game.js'
import {Land} from '../src/tiles.js'
import {tile,dist,bounds,rect} from '../src/geo.js'
import {chooseSpawn} from '../src/spawn.js'

test('a generated town shares its real atlas IDs, doors and nearest infected',()=>{
  const atlas=new World('Rye'),land=new Land(atlas),nonce=0
  const start={...chooseSpawn(atlas,nonce),seed:atlas.seed}
  const a=new Game(start,{nonce,mode:'survival'}),b=new Game(start,{nonce,mode:'survival'})
  const [x,y]=start.p.map(tile)
  for(let i=x-1;i<=x+1;i++)for(let j=y-1;j<=y+1;j++){
    const data=land.generate(i,j,0)
    a.integrate(data)
    b.integrate(structuredClone(data))
  }
  a.readyAtSpawn();b.readyAtSpawn()
  const guest=new CoopWorld(b,{host:false,send(){}})
  guest.update(.13,player(a))
  let sent
  const host=new CoopWorld(a,{host:true,send:data=>{sent=wire(data);guest.receive(sent)}})
  const near=a.enemies.filter(z=>dist(z.p,b.p)<=56)
  assert.ok(near.some(z=>z.id.includes('~')))
  const doors=a.space.nearby(b.p,'doors',32)
  assert.ok(doors.length)
  for(const f of doors)a.space.open.add(f.id)
  host.update(.13,player(b))
  assert.equal(sent.actors.length,Math.min(near.length,40))
  assert.equal(sent.doors.length,Math.min(doors.length,20))
  assert.ok(sent.doors.every(([id])=>b.space.open.has(id)))
  assert.equal(b.enemies.length,sent.actors.length)
  assert.ok(guest.following)
})

const wire=message=>JSON.parse(JSON.stringify(message))
const player=g=>({p:g.p,y:g.y,name:'Friend',paused:false})
function scene(mode,setup){
  const tile=flat()
  setup?.(tile)
  tile.doors.push({id:'hall/door',p:[0,-2],y:0,u:[1,0],out:[0,1],w:1.4,name:'Hall'})
  tile.containers.push({id:'hall/shelf',p:[1,0],y:1,kind:'crate'})
  const g=world({mode,testKit:false},tile)
  g.ready=true
  return g
}
function pair(mode='survival',setup){
  const a=scene(mode,setup),b=scene(mode,setup),snapshots=[],intents=[]
  const guest=new CoopWorld(b,{host:false,send:packet=>{
    intents.push(wire(packet))
    host.receive(wire(packet))
  }})
  const host=new CoopWorld(a,{host:true,send:packet=>{
    snapshots.push(wire(packet))
    guest.receive(wire(packet))
  }})
  function step(dt=.13){
    guest.update(dt,player(a))
    host.update(dt,player(b))
  }
  return {a,b,guest,host,step,snapshots,intents}
}

test('host clock and nearby doors converge, including denied and simultaneous use',()=>{
  const {a,b,step}=pair('explore')
  const door=a.space.nearby(a.p,'doors',4)[0]
  a.clock=668
  a.climateControl={sky:'Rain',rate:2}
  step()
  assert.equal(b.clock,668)
  assert.deepEqual(b.climateControl,a.climateControl)
  useDoor(a,door)
  step()
  assert.ok(b.space.open.has(door.id))
  useDoor(b,door)
  step()
  assert.ok(!a.space.open.has(door.id))
  a.space.blocked.add(door.id)
  useDoor(b,door)
  step()
  assert.ok(!b.space.open.has(door.id))
  a.space.blocked.delete(door.id)
  useDoor(b,door);useDoor(a,door)
  step()
  assert.ok(a.space.open.has(door.id)&&b.space.open.has(door.id))
})

for(const stock of [
  {id:'post/military/hq',military:'command',militarySite:'post'},
  {id:'post/maze/vault/reserve/arsenal',metro:true,reserve:'military',depth:40,stock:'arsenal'}
])test('a guest cannot privately claim '+stock.id+' while outside the shared radius',()=>{
  const f={...stock,p:[1,-1],kind:'crate',y:1}
  const {a,b,step}=pair('survival',d=>d.containers.push({...f}))
  const gun=Object.keys(a.peekLoot(f)).find(id=>id.startsWith('fw'))
  assert(gun)
  a.p=[128,0];step()
  takeNearby(b,f.id,gun)
  assert.equal(b.cache[f.id][gun],1)
  assert(!b.bag[gun]&&!b.coopDirty.stock.has(f.id))
  a.p=[0,0];step()
  takeNearby(b,f.id,gun);step();step()
  assert.equal(b.bag[gun],1)
  assert(!takeNearby(a,f.id,gun)&&!a.bag[gun])
  assert(!a.cache[f.id][gun]&&!b.cache[f.id][gun])
})

test('guest only receives committed stock, even across a simultaneous search and packet replay',()=>{
  const {a,b,host,guest,step,intents,snapshots}=pair()
  const f=a.space.nearby(a.p,'containers',4)[0]
  a.cache[f.id]={wood:2,coat:1}
  step()
  assert.deepEqual(b.cache[f.id],a.cache[f.id])
  b.transfer(f,'wood',2)
  b.wearFrom(f,'coat')
  assert.equal(b.bag.wood,undefined)
  assert.equal(a.transfer(f,'wood',1),1)
  step()
  assert.equal(b.bag.wood,1)
  assert.equal(b.equip.body,'coat')
  assert.deepEqual(a.cache[f.id],{})
  assert.deepEqual(b.cache[f.id],{})
  host.receive(intents[0])
  guest.receive(snapshots.at(-1))
  assert.equal(b.bag.wood,1)
  assert.equal(b.bag.coat,1)
  assert.equal(a.bag.wood,1)
})

test('a guest takes one item into Hands only on a successful, current receipt',()=>{
  const {a,b,step,snapshots,guest}=pair(),f=a.space.nearby(a.p,'containers',4)[0]
  const start=b.bag.water
  a.cache[f.id]={water:2,bandage:1,beans:1}
  step()
  assert(!takeInHands(b,f.id,'water'))
  assert(!b.heldItem)
  assert.equal(b.bag.water,start)
  step()
  assert.equal(a.cache[f.id].water,1)
  assert.equal(b.bag.water,start+1)
  assert.equal(b.heldItem,'water')
  guest.receive(snapshots.at(-1))
  assert.equal(b.heldItem,'water')
  assert.equal(b.bag.water,start+1)
  assert(!takeInHands(b,f.id,'beans'))
  assert.equal(a.transfer(f,'beans',1),1)
  step()
  assert.equal(b.heldItem,'water')
  assert(!takeInHands(b,f.id,'bandage'))
  b.holdItem('beans')
  step()
  assert.equal(b.heldItem,'beans','a delayed reply should not replace a later selection')
})

test('two pending clothing pickups fill the slot once, while explicit Wear still swaps',()=>{
  for(const first of ['found_jeans','found_workPants']){
    const {a,b,step}=pair(),f=b.space.nearby(b.p,'containers',4)[0]
    const second=first==='found_jeans'?'found_workPants':'found_jeans'
    a.cache[f.id]={[first]:1,[second]:1,cargo:1}
    step()
    const take=id=>id==='found_jeans'?moveAmount(b,f,id,1):takeNearby(b,f.id,id)
    take(first)
    take(second)
    assert.equal(b.equip.legs,undefined)
    assert.equal(b.bag[first],undefined)
    step()
    assert.equal(b.equip.legs,first)
    assert.equal(b.bag[first],1)
    assert.equal(b.bag[second],1)
    assert(packing(b).order.includes(second))
    takeNearby(b,f.id,'cargo',1,true)
    step()
    assert.equal(b.equip.legs,'cargo')
    assert(packing(b).order.includes(first))
    assert.deepEqual(a.cache[f.id],{})
  }
})

test('pocket drags and ordinary shoes from a shelf stay in the pack',()=>{
  const {a,b,step}=pair(),f=a.space.nearby(a.p,'containers',4)[0]
  a.cache[f.id]={found_jeans:1,found_workPants:1,trainers:1}
  step()
  for(const n of [0,1.5,Infinity,'1'])assert.equal(takeNearby(b,f.id,'found_jeans',n),0)
  takeNearby(b,f.id,'found_jeans',1,false,false)
  takeNearby(b,f.id,'trainers')
  step()
  assert.equal(b.equip.legs,undefined)
  assert.equal(b.equip.feet,undefined)
  assert(packing(b).order.includes('trainers'))
  assert(packing(b).order.includes('found_jeans'))
  const command=wire(packAction('pocket','found_workPants',f))
  assert(action(a,command))
  assert(!action(a,command))
  assert.equal(a.equip.legs,undefined)
  assert(packing(a).order.includes('found_workPants'))
})

test('host can pass a dropped stack to the guest without colliding with local drop IDs',()=>{
  const {a,b,step}=pair('explore')
  a.drop('water');b.drop('beans')
  step()
  const f=b.drops.find(d=>d.name==='Shared supplies')
  assert.ok(f)
  assert.equal(b.drops.length,2)
  b.transfer(f,'water')
  step()
  assert.equal(a.bag.water,1)
  assert.equal(b.bag.water,3)
  assert.equal(a.drops.length,0)
  assert.equal(b.drops.length,1)
  assert.equal(b.cache[b.drops[0].id].beans,1)
})

test('the guest sees each of twelve manual drops where the host placed it',()=>{
  const {a,b,step}=pair()
  a.camYaw=1.97
  for(const id of ['postcard','found_toque','darnKit','found_chefJacket','stampBook','tapeDeck','camera','coldPack','wrench','kit','carrot','milk']){
    assert.ok(a.give(id)&&a.drop(id),id)
  }
  step()
  const shared=vicinity(b).filter(({f})=>f.id.startsWith('drop/party/'))
  assert.equal(shared.length,12)
  for(const {f,bag} of shared){
    const original=a.drops.find(row=>row.id===f.id.replace('party/',''))
    assert.deepEqual(bag,a.cache[original.id])
    assert.ok(dist(f.p,original.p)<.008)
    assert.ok(Math.abs(f.y-original.y)<.006)
  }
  assert.ok(b.give('milk')&&b.drop('milk'))
  const local=b.drops.at(-1)
  assert.ok(shared.every(({f})=>dist(f.p,local.p)>.29))
})

test('a guest can preview a dropped dye but owns it only after the host commits the receipt',()=>{
  for(const overflow of [false,true]){
    const {a,b,step,host,guest}=pair(),id='found_hoodie'
    assert(a.give(id)&&a.drop(id))
    const key=a.drops[0].id,original=a.storedFabrics[key][id]
    step()
    const mirror=b.drops[0]
    assert.deepEqual(b.storedFabrics[mirror.id][id],original)
    assert(!checkpoint(b,false).personal.storedFabrics[mirror.id])
    const send=host.send
    host.send=()=>false
    assert.equal(takeNearby(b,mirror.id,id),0)
    step()
    assert(!b.fabrics&&!b.bag[id])
    assert.deepEqual(a.storedFabrics[key][id],original)
    if(overflow)b.bag={...heavyCargo,water:2}
    host.send=send
    step()
    assert(!a.cache[key]&&!a.storedFabrics[key]&&!b.storedFabrics[mirror.id])
    if(overflow){
      assert(!b.bag[id]&&!b.fabrics)
      assert.deepEqual(b.storedFabrics[b.drops[0].id][id],original)
    }else assert.deepEqual(b.fabrics[id],original)
    guest.dispose()
  }
})

test('host and guest can search a defeated infected, while mission supplies stay private',()=>{
  const {a,b,step}=pair()
  const f=a.space.nearby(a.p,'containers',4)[0]
  a.mission=b.mission={cache:f.id}
  a.cache[f.id]={cell:1}
  a.killed['street/1']=a.clock
  a.addDrop([1,0],'infected','street/1',{soap:1})
  step()
  assert.equal(b.cache[f.id],undefined)
  const shared=b.drops.find(d=>d.name==='Shared supplies')
  b.transfer(shared,'soap')
  step()
  assert.equal(b.bag.soap,1)
  assert.equal(a.drops.length,0)
  assert.equal(b.drops.length,0)
})

test('a backpack filled in transit leaves only the accepted overflow at the guest’s feet',()=>{
  const {a,b,step}=pair()
  const f=a.space.nearby(a.p,'containers',4)[0]
  a.cache[f.id]={wood:2}
  step()
  b.transfer(f,'wood',2)
  fillPockets(b)
  step()
  assert.equal(b.bag.wood,undefined)
  assert.equal(b.drops.length,1)
  assert.equal(b.cache[b.drops[0].id].wood,2)
  assert.deepEqual(a.cache[f.id],{})
})

test('a stale Qty leaves the surviving lot untouched while ordinary pickups settle and retry',()=>{
  for(const stall of [false,true]){
    const {a,b,step,guest,host,intents,snapshots}=pair('explore')
    const f=a.space.nearby(a.p,'containers',4)[0]
    a.bag={};b.bag={};a.equip={};b.equip={}
    a.cache[f.id]={milk:4,wire:2,wood:3}
    const late=a.clock+80
    a.storedExpiry[f.id]={milk:[[a.clock+40,2],[late,2]]}
    step()
    assert.equal(b.transfer(f,'wire',2),0)
    assert.equal(moveAmount(b,f,'milk',3),0)
    assert.equal(b.transfer(f,'wood',3),0)
    if(stall){
      const send=guest.send
      let held
      guest.send=packet=>{if(packet.exact)held=wire(packet);return false}
      step()
      guest.send=send
      assert.deepEqual(held.exact,[2])
      const seen=host.seen
      for(const exact of [[0],[2,2],['2'],[81],Array(13).fill(1),true]){
        host.receive({...held,exact})
        assert.equal(host.seen,seen)
        assert.equal(host.requests.length,0)
      }
    }
    assert.equal(a.transfer(f,'milk',2),2)
    assert.equal(a.transfer(f,'wood',1),1)
    step()
    assert.deepEqual(intents.at(-1).exact,[2])
    assert.deepEqual(snapshots.at(-1).receipts,[[1,2,null],[2,0,null],[3,2,null]])
    assert.equal(b.bag.milk,undefined)
    assert.equal(b.bag.wire,2)
    assert.equal(b.bag.wood,2)
    assert(b.messages.some(m=>/quantity and retry/.test(m.text)))
    assert.equal(a.cache[f.id].milk,2)
    assert.equal(a.storedExpiry[f.id].milk,late)
    assert.equal(b.cache[f.id].milk,2)
    assert.equal(guest.pending.size,0)
    assert.equal(takeContainer(b,f),0)
    assert.match(b.messages.at(-1).text,/Waiting for supplies/)
    step()
    assert.equal(b.bag.milk,2)
    assert.equal(b.perishable.milk,late)
    assert.equal(b.bag.wire,2)
    assert.deepEqual(a.cache[f.id],{})
    assert.equal(intents.at(-1).exact,undefined,'bulk requests keep their original wire shape')
  }
})

test('a guest honours and explains a smaller receipt from a legacy host exactly once',()=>{
  const {a,b,guest,host,step,snapshots}=pair('explore')
  const f=a.space.nearby(a.p,'containers',4)[0]
  a.cache[f.id]={wire:3}
  a.bag={};b.bag={}
  step()
  guest.send=packet=>{
    const legacy=wire(packet)
    delete legacy.exact
    host.receive(legacy)
  }
  assert.equal(moveAmount(b,f,'wire',3),0)
  assert.equal(a.transfer(f,'wire',1),1)
  step()
  assert.equal(b.bag.wire,2)
  assert(b.messages.some(m=>/received 2 of 3/.test(m.text)))
  guest.receive(snapshots.at(-1))
  assert.equal(b.bag.wire,2)
  assert.deepEqual(a.cache[f.id],{})
})

test('a stalled link never charges an unsent pickup and retries against current stock',()=>{
  const {a,b,guest,host,step,snapshots}=pair('explore')
  const f=a.space.nearby(a.p,'containers',4)[0]
  a.cache[f.id]={wood:3}
  let writes=0
  a.onSave=b.onSave=()=>writes++
  step()
  const send=host.send
  host.send=()=>false
  b.transfer(f,'wood',2)
  b.transfer(f,'wood',2)
  step()
  assert.equal(a.cache[f.id].wood,3)
  assert.equal(b.bag.wood,undefined)
  assert.equal(writes,0)
  assert.equal(a.transfer(f,'wood',1),1)
  host.send=send
  step()
  assert.deepEqual(snapshots.at(-1).receipts,[[1,2,null],[2,0,null]])
  assert.equal(a.bag.wood,1)
  assert.equal(b.bag.wood,2)
  assert.deepEqual(a.cache[f.id],{})
  assert.deepEqual(b.cache[f.id],{})
  assert.equal(writes,2)
  a.drop('water')
  step()
  b.transfer(b.drops[0],'water')
  host.send=()=>false
  step()
  guest.dispose()
  host.reset()
  assert.equal(a.cache[a.drops[0].id].water,1)
  assert.equal(b.drops.length,0)
})

test('a stale pose preserves ticket guards and a delayed receipt settles once',()=>{
  const {a,b,host,guest,step,intents}=pair()
  const f=a.space.nearby(a.p,'containers',4)[0]
  a.cache[f.id]={wood:2}
  step()
  b.transfer(f,'wood')
  // No response can precede the actual send of its request.
  guest.receive({kind:'snapshot',seq:2,receipts:[[1,1,null]]})
  assert.equal(b.bag.wood,undefined)
  host.sent=2
  let delayed
  const send=host.send
  host.send=packet=>{delayed=wire(packet)}
  step()
  guest.update(.1,null)
  host.update(.1,null)
  assert.equal(b.transfer(f,'wood'),0)
  guest.receive(delayed)
  guest.receive(delayed)
  assert.equal(b.bag.wood,1)
  host.send=send
  step()
  host.receive(intents[0])
  host.receive({...intents[0],seq:2})
  step()
  assert.equal(a.cache[f.id].wood,1)
  assert.equal(b.cache[f.id].wood,1)
  assert.equal(guest.pending.size,0)
})

test('distant changes persist across resets until a fresh row replaces them',()=>{
  const {a,b,step,guest}=pair('explore')
  const f=b.space.nearby(b.p,'containers',4)[0],door=b.space.nearby(b.p,'doors',4)[0]
  a.p=[150,0]
  a.cache[f.id]={wood:1}
  b.cache[f.id]={wood:1}
  step()
  useDoor(b,door)
  b.transfer(f,'wood')
  guest.reset()
  assert.ok(b.coopDirty.stock.has(f.id)&&b.coopDirty.doors.has(door.id))
  b.harvest.regrowth[f.id]=b.clock+100
  a.p=[0,0]
  step()
  assert.ok(!b.coopDirty.stock.size&&!b.coopDirty.doors.size)
  assert.ok(b.coopLive.stock.has(f.id)&&b.coopLive.doors.has(door.id))
  assert.ok(!Object.hasOwn(b.harvest.regrowth,f.id))
})

test('promotion keeps the latest actor state and personal drops, discarding temporary mirrors',()=>{
  const {a,b,guest,step}=pair()
  const z=infected('street/10',[1,-1],a.seedInt)
  a.enemies.push(z)
  a.drop('water')
  b.drop('beans')
  step()
  z.p=[3,-1]
  z.hp=18
  step()
  assert.notDeepEqual(b.enemies[0].p,z.p)
  const mirror=b.drops.find(f=>f.id.startsWith('drop/party/'))
  b.storeUntil(mirror.id,'water',b.clock+100)
  guest.dispose()
  const leader=new CoopWorld(b,{host:true,send(){}})
  assert.deepEqual(b.enemies[0].p,z.p)
  assert.equal(b.enemies[0].hp,18)
  assert.equal(b.snapshot().injuredInfected[z.id].hp,18)
  assert.equal(b.drops.length,1)
  assert.equal(b.cache[b.drops[0].id].beans,1)
  assert.ok(!Object.hasOwn(b.cache,mirror.id)&&!Object.hasOwn(b.storedExpiry,mirror.id))
  assert.equal(b.transfer(mirror,'water'),0)
  leader.dispose()
})

function interchange(){
  return pair('survival',d=>{
    const p=rect([0,0],[1,0],100,32)
    d.underground=[-16,-24].map(y=>({id:'deck'+y,p,box:bounds(p),structure:{start:y},clearance:4}))
    d.spawns.push({id:'station/guard',p:[24,0],y:-16,metro:'platform'})
  })
}
test('a crowded junction or another deck cannot hide a platform group from a guest',()=>{
  const {a,b,step,snapshots}=interchange()
  const street=Array.from({length:60},(_,i)=>infected('street/'+i,[i/20,2],1))
  const platform=Array.from({length:33},(_,i)=>Object.assign(infected('primary/'+i,[i/5+22,1],1),
    {floorY:-16,metro:'platform'}))
  const under=Array.from({length:45},(_,i)=>Object.assign(infected('under/'+i,[i/10,1],1),
    {floorY:-24,metro:'lower'}))
  a.enemies=[...street,...platform,...under]
  a.y=b.y=-16
  step()
  assert.equal(snapshots[0].actors.length,40)
  assert.deepEqual(b.enemies.slice(0,33).map(z=>z.id),platform.map(z=>z.id))
  assert(b.enemies.every(z=>z.metro))
  assert.deepEqual(snapshots[0].actorMetro,Array.from({length:40},(_,i)=>i))
  a.y=b.y=0
  step()
  assert.equal(b.enemies.length,40)
  assert(b.enemies.every(z=>!z.metro))
})

test('a guest going underground alone runs the local pack until reunited with the host',()=>{
  const {a,b,step,snapshots,guest}=interchange()
  const road=infected('traffic',[20,0],1)
  a.enemies=[road]
  const guard=Object.assign(infected('station/guard',[21,1],1),{floorY:-16,metro:'platform',hp:16})
  b.enemies=[guard]
  step()
  assert(guest.following)
  b.y=-16
  step()
  assert(!guest.following)
  assert.equal(snapshots.at(-1).actors,null)
  b.horde.seedArea()
  const below=b.enemies.filter(z=>z.metro)
  assert.deepEqual(below,[guard],'retain the local wound and pursuit position')
  const stale={...snapshots[0],seq:snapshots.at(-1).seq+1}
  guest.receive(stale)
  assert(!guest.following,'a delayed street pose cannot take over the tunnel')
  a.y=-16
  a.horde.seedArea()
  step()
  // A full refresh heals the one skipped sequence.
  step(1.1)
  assert(guest.following)
  assert.equal(b.enemies.filter(z=>z.metro).length,1)
  assert.equal(b.horde.count,1,'the street actor is inactive')
})

test('a guest entering an unvisited bore gets local guards when the leader is on the street',()=>{
  const {a,b,step,guest}=interchange()
  step()
  b.y=-16
  step()
  assert(!guest.following)
  b.horde.seedArea()
  assert.equal(b.enemies[0].id,'station/guard')
  assert.equal(a.enemies.length,0)
})

// Start either with a new platform or with a guard both players have
// already seen. Reunite through the real relay after independent play.
function splitPlatform(visited=false){
  const room=interchange(),{a,b,guest,step}=room
  if(visited){
    a.y=b.y=-16
    a.horde.seedArea()
  }
  step()
  assert(guest.following)
  a.y=0;b.y=-16
  step()
  assert(!guest.following)
  b.horde.seedArea()
  assert.equal(b.enemies.length,1)
  const [guard]=b.enemies
  assert.equal(guard.id,'station/guard')
  assert(guard.metro)
  return {...room,guard}
}
function woundGuard(b,guard){
  const before=guard.hp
  b.horde.hurt(guard,148,1,null,false,false,{id:'warden',part:rightArm})
  assert(guard.hp>0&&guard.hp<before)
  assert.equal(guard.missing,rightArm)
  return {hp:guard.hp,missing:rightArm}
}
function reunite({a,guest,step}){
  a.y=-16
  a.horde.seedArea()
  step()
  step(1.1)
  step()
  assert(guest.following)
}
function checkGuard(g,id,wound){
  const live=g.enemies.filter(z=>z.id===id&&z.hp>0)
  assert.equal(live.length,1)
  assert.equal(live[0].hp,wound.hp)
  assert.equal(live[0].missing,wound.missing)
  assert.deepEqual(g.injuredInfected[id],wound)
}

test('a newly seeded leader cannot heal the guest’s platform guard on reunion',()=>{
  const room=splitPlatform(),{a,b,guard,step}=room
  const wound=woundGuard(b,guard)
  const recover=()=>restoreCheckpoint(b,wire(checkpoint(b,false)).personal,wire(checkpoint(a,true)).shared)
  assert.deepEqual(recover().injuredInfected[guard.id],wound)
  step()
  reunite(room)
  checkGuard(b,guard.id,wound)
  checkGuard(a,guard.id,wound)
  assert.deepEqual(recover().injuredInfected[guard.id],wound)
})

test('an unsent injury survives a street reunion and settles once on the platform',()=>{
  const room=splitPlatform(true),{a,b,guard,step,guest}=room
  const send=guest.send
  guest.send=()=>false
  const wound=woundGuard(b,guard)
  step()
  b.y=0
  step()
  assert.deepEqual(b.injuredInfected[guard.id],wound,'a stale street snapshot cannot undo a local injury')
  guest.send=send
  step()
  b.y=-16
  reunite(room)
  checkGuard(b,guard.id,wound)
  checkGuard(a,guard.id,wound)
})

function settleDrops({a,b,guest,host,guard}){
  guest.dispose();host.dispose()
  for(const g of [a,b])g.horde.prune(true)
  // Temporary stock mirrors have gone. Count actual belongings only.
  const id='drop/'+guard.id
  assert.equal([...a.drops,...b.drops].filter(f=>f.id===id).length,1)
  assert.equal(a.stats.kills+b.stats.kills,1)
  for(const g of [a,b]){
    assert(Object.hasOwn(g.killed,guard.id))
    assert(!Object.hasOwn(g.injuredInfected,guard.id))
    assert(!g.enemies.some(z=>z.id===guard.id&&z.hp>0))
  }
}

test('a guest kill cannot pay twice when the leader retained a platform copy',()=>{
  const room=splitPlatform(true),{a,b,guard,step}=room
  woundGuard(b,guard)
  b.horde.hurt(guard,500)
  b.horde.prune(true)
  assert(b.drops.some(d=>d.id==='drop/'+guard.id))
  step()
  reunite(room)
  // The leader must not be able to defeat the same guard again.
  const duplicate=a.enemies.find(z=>z.id===guard.id&&z.hp>0)
  if(duplicate)a.horde.hurt(duplicate,500)
  settleDrops(room)
})

test('a reunion during a local fall preserves exactly one set of belongings',()=>{
  const room=splitPlatform(),{b,guard}=room
  b.horde.hurt(guard,500)
  assert(Object.hasOwn(b.killed,guard.id))
  reunite(room)
  settleDrops(room)
})

test('one reported kill on an unvisited deck cannot empty the rest of its group',()=>{
  const room=splitPlatform(),{a,b,guard,step}=room
  for(const g of [a,b]){
    g.space.get(g.p).spawns.push({id:'station/neighbour',p:[27,0],y:-16,metro:'platform'})
  }
  b.horde.seedArea()
  assert.equal(b.enemies.length,2)
  b.horde.hurt(guard,500)
  step()
  reunite(room)
  for(const g of [a,b]){
    assert(Object.hasOwn(g.killed,guard.id))
    assert.equal(g.enemies.filter(z=>z.id==='station/neighbour'&&z.hp>0).length,1)
  }
})

test('a split guest cannot report unknown, distant, wrong-layer or malformed conditions',()=>{
  const {a,host,guard}=splitPlatform(true),other=infected('street',[25,0],1)
  const far=Object.assign(infected('far',[235,0],1),{metro:true,floorY:-16})
  a.enemies.push(other,far)
  const [resident]=a.enemies
  const before=resident.hp
  const send=(seq,...rows)=>host.receive({kind:'intent',seq,commands:rows.map(row=>['condition',...row])})
  send(1,['absent',0,0,true],[far.id,0,0,true],[other.id,0,0,false],[other.id,0,0,true],
    [guard.id,-1,3,true],[guard.id,40,16,true],[guard.id,null,0,true],[guard.id,0,0,1])
  assert.equal(resident.hp,before)
  assert.deepEqual(Object.keys(a.killed),[])
  send(2,[guard.id,39,1,true])
  send(3,[guard.id,65,2,true])
  assert.equal(resident.hp,39)
  assert.equal(resident.missing,3)
  a.time+=30
  send(4,[guard.id,0,0,true])
  assert.equal(resident.hp,39)
  assert.deepEqual(Object.keys(a.killed),[])
})

test('a street guest can defeat a real night visitor while the leader is underground',()=>{
  const {a,b,step,host}=interchange()
  for(const g of [a,b]){
    g.clock=1190
    g.space.get(g.p).spawns.push({id:'cafe/door',p:[29,0]})
  }
  a.y=-16
  step()
  b.horde.seedArea()
  const visitor=b.enemies.find(z=>z.id==='night/0/1/cafe/door')
  assert(visitor)
  b.horde.hurt(visitor,500)
  step()
  assert(Object.hasOwn(a.killed,visitor.id))
  const unknown=['night/1/2/cafe/door','night/0/0/cafe/door','night/0/10/cafe/door',
    'night/0/1/other','night/0/1/station/guard']
  host.receive({kind:'intent',seq:12,commands:unknown.map(id=>['condition',id,0,0,false])})
  assert.deepEqual(Object.keys(a.killed),[visitor.id])
  a.y=0
  a.horde.seedArea()
  assert(a.enemies.some(z=>z.id==='night/0/2/cafe/door'))
  assert(!a.enemies.some(z=>z.id===visitor.id))
})

test('a split guest can clear a real city pavement site while the leader is on the tracks',()=>{
  const {a,b,step,host}=interchange()
  for(const g of [a,b]){
    g.clock=720
    const d=g.space.get(g.p)
    d.census={town:517}
    d.streets={residents:150,lanes:[{a:[-58,30],b:[58,30],way:'main',width:8}]}
  }
  a.y=-16
  step()
  b.horde.seedArea()
  const walker=b.enemies.find(z=>z.id.startsWith('street/'))
  assert(walker)
  assert(!a.enemies.some(z=>z.id===walker.id))
  b.horde.hurt(walker,500)
  step()
  assert(Object.hasOwn(a.killed,walker.id))
  host.receive({kind:'intent',seq:12,commands:[['condition',walker.id+'x',0,0,false]]})
  assert.deepEqual(Object.keys(a.killed),[walker.id])
  a.y=0
  a.horde.seedArea()
  assert(a.enemies.some(z=>z.id.startsWith('street/')))
  assert(!a.enemies.some(z=>z.id===walker.id))
})

test('a street guest reports a wound while the leader is on the tracks',()=>{
  const {a,b,step}=interchange()
  const z=infected('street',[26,0],a.seedInt)
  a.enemies=[z]
  step()
  a.y=-16
  step()
  b.horde.hurt(b.enemies[0],20,1,null,true)
  const hp=b.enemies[0].hp
  step()
  assert.equal(z.hp,hp)
  a.y=0
  step()
  assert.equal(b.enemies[0].hp,hp)
})

// Unlike pair.step(), the two send clocks need not be in phase. A guest
// can cross the threshold and fight before the next leader snapshot.
function enteringPlatform(){
  const room=interchange(),{a,b,guest,step}=room
  step()
  assert(guest.following)
  b.y=-16
  guest.update(.02,player(a))
  assert(!guest.following)
  b.horde.seedArea()
  const [guard]=b.enemies
  assert.equal(guard.id,'station/guard')
  return {...room,guard}
}

test('a local kill between the first split pose and the next snapshot stays terminal',()=>{
  const room=enteringPlatform(),{a,b,guest,host,guard,step}=room
  host.update(.02,player(b))
  b.horde.hurt(guard,500)
  guest.update(.13,player(a))
  host.update(.13,player(b))
  step()
  reunite(room)
  settleDrops(room)
})

test('a split injury can reach the leader before the pose showing the descent',()=>{
  const room=enteringPlatform(),{a,b,guest,host,guard,step}=room
  const wound=woundGuard(b,guard)
  guest.update(.13,player(a))
  // An unobserved change of layer is not authority to change the world.
  assert(!Object.hasOwn(a.injuredInfected,guard.id))
  host.update(.13,player(b))
  step()
  step(1.1)
  reunite(room)
  checkGuard(a,guard.id,wound)
  checkGuard(b,guard.id,wound)
})

for(const [move,p,y] of [['far along the line',[-35,0],-16],['to another deck',[24,0],-24]]){
  test('a guard that moved '+move+' cannot clear its old post on a split kill',()=>{
    const room=splitPlatform(true),{a,b,guard,step}=room
    const id='station/neighbour'
    for(const g of [a,b])g.space.get(g.p).spawns.push({id,p:[27,0],y:-16,metro:'platform'})
    // The leader still has the old position at [24,0] on the -16 m deck.
    guard.p=p.slice();guard.floorY=y
    b.p=[p[0]-1,0];b.y=y
    step()
    b.horde.seedArea()
    assert(b.enemies.some(z=>z.id===id))
    b.horde.hurt(guard,500)
    step()
    b.p=[0,0];b.y=-16
    step()
    reunite(room)
    for(const g of [a,b]){
      assert(Object.hasOwn(g.killed,guard.id))
      assert.equal(g.enemies.filter(z=>z.id===id&&z.hp>0).length,1)
    }
  })
}

test('a legacy leader can ignore split reports without reviving a guest kill or blocking stock',()=>{
  const room=interchange(),{a,b,guest,host,step}=room
  const request=guest.send,reply=host.send
  guest.send=({kind,seq,commands})=>request({kind,seq,
    commands:commands.filter(c=>['door','take','hit'].includes(c[0]))})
  host.send=packet=>{
    const old={}
    for(const key of ['kind','seq','actors','doors','stock','clock','receipts','bite','call'])
      if(Object.hasOwn(packet,key))old[key]=packet[key]
    return reply(old)
  }
  a.y=b.y=-16
  a.horde.seedArea()
  step()
  a.y=0
  step()
  assert(!guest.following)
  const [guard]=b.enemies
  assert.equal(guard.id,'station/guard')
  b.horde.hurt(guard,500)
  b.horde.prune(true)
  step()
  reunite(room)
  assert(Object.hasOwn(b.killed,guard.id))
  assert(!b.enemies.some(z=>z.id===guard.id&&z.hp>0))
  assert.equal(b.drops.filter(f=>f.id==='drop/'+guard.id).length,1)
  a.y=b.y=0
  const shelf=b.space.nearby(b.p,'containers',4)[0],before=b.bag.wood||0
  a.cache[shelf.id]={wood:1}
  step()
  b.transfer(shelf,'wood',1)
  step()
  assert.equal(b.bag.wood,before+1)
  assert.deepEqual(a.cache[shelf.id],{})
})

for(const side of ['leader','guest','both'])test('concurrent defeats leave one reward after pruning ('+side+')',()=>{
  const room=splitPlatform(true),{a,b,guard,guest,step}=room
  const send=guest.send
  guest.send=()=>false
  b.horde.hurt(guard,500)
  step()
  if(side!=='leader')b.horde.prune(true)
  a.y=-16
  step()
  const resident=a.enemies.find(z=>z.id===guard.id&&z.hp>0)
  assert(resident)
  a.horde.hurt(resident,500)
  assert(a.drops.some(f=>f.id==='drop/'+guard.id),'the leader pays before asking the guest to retire its copy')
  if(side!=='guest')a.horde.prune(true)
  guest.send=send
  step()
  step(1.1)
  step()
  settleDrops(room)
})

test('an earlier confirmation cannot retire a newer split wound',()=>{
  const room=splitPlatform(true),{a,b,guest,host,guard,intents,step}=room
  const held=[],send=host.send
  host.send=p=>held.push(wire(p))
  b.horde.hurt(guard,13)
  step()
  const wound=woundGuard(b,guard)
  assert(held.length)
  guest.receive(held.shift())
  const oldest=intents.at(-1)
  assert.equal(oldest.commands.filter(c=>c[0]==='condition').length,1)
  guest.receive({kind:'snapshot',seq:guest.seen+1,confirmed:[[0,true],[9999,'unknown'],null]})
  host.send=send
  step()
  step(1.1)
  reunite(room)
  checkGuard(b,guard.id,wound)
  checkGuard(a,guard.id,wound)
  assert.equal(guest.conditions.size,0)
})

test('a raider felling a split infected never spends a survivor assist on a duplicate death',()=>{
  const {a,b,guard,guest,step}=splitPlatform(true)
  const deliver=guest.send
  guest.send=()=>false
  b.stats.assists=3
  b.horde.hurt(guard,500,1,{raider:true,p:[1,0]})
  assert.equal(b.stats.assists,3)
  step()
  a.y=-16
  step()
  a.horde.hurt(a.enemies.find(z=>z.id===guard.id),500)
  guest.send=deliver
  step()
  step(1.1)
  assert(!guest.conditions.size)
  assert.equal(b.stats.assists,3)
  assert(!b.drops.some(d=>d.id==='drop/'+guard.id))
})

test('a blocked confirmation retries safely without losing loot or replaying the previous intent',()=>{
  const room=splitPlatform(true),{a,b,guest,host,guard,intents,step}=room
  const send=host.send
  host.send=()=>false
  b.horde.hurt(guard,500)
  step()
  assert(Object.hasOwn(a.killed,guard.id))
  assert.equal(guest.conditions.size,1)
  step(.6)
  assert(intents.filter(p=>p.commands.some(c=>c[0]==='condition')).length>=2)
  host.send=send
  step()
  assert.equal(guest.conditions.size,0)
  const count=intents.length
  step(1.1)
  assert.equal(intents.length,count)
  reunite(room)
  settleDrops(room)
})

test('silent or older peers never keep a stream of split reports active indefinitely',()=>{
  const {a,b,guest,guard,step}=splitPlatform()
  const packets=[]
  guest.send=p=>packets.push(wire(p))
  b.horde.hurt(guard,500)
  for(let i=0;i<80;i++)step()
  const count=packets.length
  assert(count>=2&&count<=10)
  assert.equal(guest.conditions.size,0)
  assert(Object.hasOwn(b.killed,guard.id)&&!Object.hasOwn(a.killed,guard.id))
  for(let i=0;i<12;i++)step()
  assert.equal(packets.length,count)
})

test('a tunnel crowd reports all defeats in bounded batches',()=>{
  const room=splitPlatform(),{a,b,guest,intents,snapshots,step}=room
  const slots=Array.from({length:31},(_,i)=>({id:'station/rush/'+i,p:[-30+i,6],y:-16,metro:'platform'}))
  for(const g of [a,b])g.space.get(g.p).spawns.push(...slots)
  b.horde.seedArea()
  assert.equal(b.enemies.length,32)
  for(const z of b.enemies)b.horde.hurt(z,500)
  for(let i=0;i<12;i++)step()
  assert.equal(guest.conditions.size,0)
  assert.equal(Object.keys(a.killed).length,32)
  assert.equal(a.drops.length,0)
  assert(intents.every(m=>m.commands.length<=12))
  assert(snapshots.some(s=>s.confirmed?.length===12))
  for(const data of [...intents,...snapshots])
    assert(Buffer.byteLength(JSON.stringify({type:'world',data}))<16384)
})


test('retrying a wound never repeats a door or assigns it a combat receipt',()=>{
  const {a,b,guard,host,guest,intents,step, snapshots}=splitPlatform()
  const send=host.send
  let dropped=false
  host.send=p=>{
    if(!dropped&&p.confirmed){
      dropped=true
      return send({...p,confirmed:undefined})
    }
    return send(p)
  }
  guest.door('hall/door',true)
  const wound=woundGuard(b,guard)
  step()
  assert(dropped)
  assert.equal(guest.conditions.size,1)
  const first=intents.at(-1)
  assert.deepEqual(first.commands.map(c=>c[0]),['door','condition'])
  assert.equal(first.reports[0],0)
  step(.4)
  assert.equal(guest.conditions.size,0)
  assert.deepEqual(intents.at(-1).commands.map(c=>c[0]),['condition'])
  assert.equal(intents.at(-1).reports[0],first.reports[1])
  assert.deepEqual(snapshots.at(-1).confirmed,[[first.reports[1],'applied']])
  assert.deepEqual(a.injuredInfected[guard.id],wound)
  assert.equal(b.stats.kills,0)
})

test('a delayed healthy pose during reunion cannot revive a downed guard or charge a second reward',()=>{
  const room=splitPlatform(true),{a,b,guest,host,guard,step}=room
  const pending=[],send=guest.send
  guest.send=p=>{pending.push(wire(p));return true}
  b.horde.hurt(guard,500)
  step()
  a.y=-16
  step()
  assert(guest.following)
  assert(!b.enemies.some(z=>z.id===guard.id&&z.hp>0))
  assert.equal(guest.conditions.size,1)
  host.receive(pending[0])
  guest.send=send
  step()
  assert.equal(guest.conditions.size,0)
  step(1.2)
  settleDrops(room)
})


test('a delayed duplicate defeat cannot refill belongings the leader already collected',()=>{
  const room=splitPlatform(true),{a,b,guard,guest,step}=room
  const send=guest.send
  guest.send=()=>false
  b.horde.hurt(guard,500)
  b.horde.prune(true)
  step()
  a.y=-16
  step()
  a.horde.hurt(a.enemies.find(z=>z.id===guard.id),500)
  a.horde.prune(true)
  const id='drop/'+guard.id,drop=a.drops.find(d=>d.id===id)
  assert(drop)
  a.cache[id]={wood:1}
  const initial=a.bag.wood||0
  assert.equal(a.transfer(drop,'wood',1),1)
  a.cleanDrop(drop)
  assert(!a.drops.includes(drop))
  assert(b.drops.some(d=>d.id===id))
  guest.send=send
  step()
  step(1.2)
  assert(![...a.drops,...b.drops].some(d=>d.id===id))
  assert.equal(a.bag.wood,initial+1)
  assert.equal(a.stats.kills,1)
  assert.equal(b.stats.kills,0)
  assert(!b.cache[id]&&!b.storedExpiry[id])
})

test('a relay guest at a platform spawn gets the same four metres as the leader',()=>{
  const {a,b,step}=interchange()
  a.y=b.y=-16
  b.p=[24,1]
  step()
  a.horde.seedArea()
  assert.equal(a.enemies.length,0)
  b.p=[29,1]
  a.time+=1.2
  step()
  a.horde.seedArea()
  assert.equal(a.enemies.length,1)
  step()
  assert.equal(b.enemies[0].id,a.enemies[0].id)
})

test('relay metro indexes track sorted rows, bite resends and promotion between poses',()=>{
  const {a,b,host,guest,step,snapshots}=pair()
  const below=Object.assign(infected('platform',[0,-3],a.seedInt),{metro:'station',floorY:-16})
  const above=infected('street',[0,-2],a.seedInt)
  below.attire=attireCode(a.seed,below.id)
  a.enemies.push(below,above)
  step()
  const first=snapshots[0]
  assert.deepEqual(first.actorMetro,[1])
  assert.deepEqual(first.actors.map(row=>row.length),[11,12])
  assert.equal(b.enemies[1].attire,below.attire)
  assert(!b.enemies[0].metro)
  assert.equal(b.snapshot().enemies[1].metro,true)
  step()
  assert.equal(snapshots.length,1)
  host.bite(below.id)
  step()
  const bite=snapshots.at(-1)
  assert.equal(bite.bite,below.id)
  assert.deepEqual(bite.actors,first.actors)
  assert.deepEqual(bite.actorMetro,[1])
  below.p=[0,-1]
  step()
  assert.deepEqual(snapshots.at(-1).actorMetro,[0])
  assert.notDeepEqual(b.enemies[0].p,below.p)
  guest.dispose()
  assert.deepEqual(b.enemies[0].p,below.p)
  assert.equal(b.enemies[0].floorY,-16)
  assert.equal(b.enemies[0].metro,true)
  assert(!b.enemies[1].metro)
})

test('a metro-only correction retries after congestion and explicitly clears an old flag',()=>{
  const {a,b,host,step,snapshots}=pair()
  const z=Object.assign(infected('sentry',[3,0],a.seedInt),{floorY:-16})
  a.enemies.push(z)
  step()
  const send=host.send
  host.send=()=>false
  z.metro=true
  step()
  assert.equal(snapshots.length,1)
  assert(!b.enemies[0].metro)
  host.send=send
  step()
  assert.deepEqual(snapshots.at(-1).actorMetro,[0])
  assert.equal(b.enemies[0].metro,true)
  delete z.metro
  step()
  assert.deepEqual(snapshots.at(-1).actorMetro,[])
  assert(!b.enemies[0].metro)
})

test('invalid metro metadata cannot commit a partial snapshot or consume its sequence',()=>{
  const {a,b,guest,step,snapshots}=pair()
  a.enemies.push(infected('first',[1,0],a.seedInt),infected('second',[2,0],a.seedInt))
  step()
  const first=b.enemies[0],clock=b.clock,hp=first.hp
  const legacy=wire(snapshots[0])
  delete legacy.actorMetro
  legacy.seq++
  legacy.clock[0]++
  legacy.actors[0][6]=12
  for(const actorMetro of [null,'0',{},[-1],[2],[.5],['0'],[0,0],[1,0],Array(41).fill(0)])
    guest.receive({...legacy,actorMetro})
  for(const actors of [null,undefined,[['bad']]])guest.receive({...legacy,actors,actorMetro:[0]})
  assert.equal(guest.seen,legacy.seq-1)
  assert.equal(b.clock,clock)
  assert.equal(b.enemies[0],first)
  assert.equal(first.hp,hp)
  guest.receive(legacy)
  assert.equal(guest.seen,legacy.seq)
  assert.equal(first.hp,12)
})

test('shared infected use host movement and health, then resume local simulation out of range',()=>{
  const {a,b,guest,step}=pair()
  const z=infected('house/1/front',[0,-2],a.seedInt)
  a.enemies.push(z)
  step()
  assert.equal(b.enemies[0].id,z.id)
  assert.equal(b.enemies[0].outfit,z.outfit)
  z.p=[0,-1]
  step()
  guest.update(.04,player(a))
  assert.ok(b.enemies[0].p[1]>-2&&b.enemies[0].p[1]<-1)
  const before=z.hp
  b.horde.hurt(b.enemies[0],23,1,null,true)
  assert.equal(z.hp,before)
  step()
  assert.equal(z.hp,before-23)
  assert.equal(b.enemies[0].hp,z.hp)
  assert.equal(b.injuredInfected[z.id].hp,z.hp)
  b.horde.hurt(b.enemies[0],110)
  step()
  assert.equal(b.enemies[0].hp,0)
  assert.equal(a.stats.assists,1)
  assert.ok(Object.hasOwn(b.killed,z.id))
  assert(!Object.hasOwn(b.injuredInfected,z.id))
  a.p=[150,0]
  step()
  assert.ok(!guest.following)
  guest.dispose()
  assert.ok(!b.coopWorld)
})

test('private guests deliver full hits to heavy guards and retain fractional wounds on promotion',()=>{
  for(const preset of [48,49,60]){
    const {a,b,guest,step,snapshots,intents}=pair()
    const z=infected('guard',[3,0],a.seedInt)
    z.attire=attireCode(a.seedInt,z.id,{preset})
    z.hp=98
    a.enemies.push(z)
    step()
    const power=shotPower('warden',3,head)
    assert(power>140)
    b.horde.hurt(b.enemies[0],power,1,null,false,false,{id:'warden',part:head})
    step()
    assert.equal(intents.at(-1).commands[0][2],power)
    assert.equal(z.hp,98-power/5)
    assert.equal(b.enemies[0].hp,z.hp)
    assert.equal(snapshots.at(-1).actors[0][6],Math.ceil(z.hp))
    // A small second hit changes only the fractional health channel.
    a.horde.hurt(z,.25)
    step()
    assert.equal(snapshots.length,3)
    assert.equal(b.enemies[0].hp,z.hp)
    guest.dispose()
    const saved=b.snapshot()
    assert.equal(saved.enemies[0].hp,z.hp)
    assert.equal(saved.injuredInfected[z.id].hp,z.hp)
    b.horde.hurt(b.enemies[0],z.hp*5)
    assert.equal(b.stats.kills,1)
  }
})

test('only a confirmed heavy can accept an extended guest hit and legacy leaders keep their old cap',()=>{
  const {a,b,host,guest,step,snapshots,intents}=pair()
  const heavy=infected('heavy',[3,0],a.seedInt),scout=infected('scout',[2,1],a.seedInt)
  heavy.attire=attireCode(a.seedInt,heavy.id,{preset:49})
  heavy.hp=98
  a.enemies.push(heavy,scout)
  step()
  const hp=scout.hp
  for(const value of [-1,Infinity,NaN,491,'300'])host.command(['hit',heavy.id,value,false])
  host.command(['hit',scout.id,141,false])
  assert.equal(heavy.hp,98)
  assert.equal(scout.hp,hp)
  const first=wire(snapshots[0])
  first.seq++
  for(const armourHP of [null,{},[[0,scout.hp-.5]],[[1,95.2]],[[1,98.5]],[[1,97.1],[1,97.1]],[[2,97.1]],[[1,'97.5']]])
    guest.receive({...first,armourHP})
  assert.equal(guest.seen,first.seq-1)
  delete first.armourHP
  guest.receive(first)
  assert.equal(guest.seen,first.seq)
  b.horde.hurt(b.enemies[1],700,1,null,false,true)
  step()
  assert.equal(intents.at(-1).commands[0][2],140)
  assert.equal(heavy.hp,70)
  // A fresh compatible session can relay a lethal blast in one command.
  const next=pair()
  const guard=infected('heavy',[3,0],next.a.seedInt)
  guard.attire=heavy.attire
  guard.hp=98
  next.a.enemies.push(guard)
  next.step()
  next.b.horde.hurt(next.b.enemies[0],700,1,null,false,true)
  next.step()
  assert.equal(next.intents.at(-1).commands[0][2],490)
  assert.equal(guard.hp,0)
  assert.equal(next.a.stats.assists,1)
})

test('host pursuit can target and injure a nearer guest without hurting the host',()=>{
  const {a,b,step}=pair()
  a.p=[8,0]
  const z=infected('outside',[0,-.98],a.seedInt)
  z.wait=z.sight=0
  a.enemies.push(z)
  step()
  for(let i=0;i<10;i++){
    advance(a,.13)
    advance(b,.13)
    step()
  }
  assert.ok(b.health<100)
  assert.equal(a.health,100)
})

test('bounded world channels suppress idle traffic and recover from backpressure and one-sided resets',()=>{
  const {a,b,host,step,snapshots}=pair()
  for(let i=0;i<250;i++)a.enemies.push(infected(('test/'+i).padEnd(96,'a'),[i%20,i%15],a.seedInt))
  for(let i=0;i<60;i++)step(1/60)
  assert.equal(snapshots.length,1)
  assert.equal(b.enemies.length,40)
  const bytes=Buffer.byteLength(JSON.stringify({type:'world',data:snapshots[0]}))
  assert.ok(bytes<16384)
  const send=host.send
  host.send=()=>false
  a.enemies[0].hp=12
  step()
  host.send=send
  step()
  assert.equal(b.enemies.find(z=>z.id===a.enemies[0].id).hp,12)
  host.reset()
  a.clock=1277
  step()
  assert.equal(b.clock,a.clock)
  a.p=[101,0]
  step()
  assert.equal(snapshots.at(-1).actors,null)
})

test('full replacement fits one relay message with 250 active actors, dense doors and stocked shelves',()=>{
  const g=scene('survival'),tile=g.space.get(g.p)
  for(let i=0;i<250;i++){
    const id=String(i).padStart(96,'a')
    g.enemies.push(Object.assign(infected(id,[i%21,i%9],g.seedInt),{metro:'station',floorY:-16}))
    if(i<25)tile.doors.push({id,p:[1,1],y:0})
    if(i<16){
      tile.containers.push({id,p:[1,0],y:1,kind:'crate'})
      g.cache[id]=Object.fromEntries(Object.keys(items).slice(0,32).map(k=>[k,9999]))
    }
  }
  let packet
  const host=new CoopWorld(g,{host:true,send:data=>{packet=data}})
  host.update(1/60,player(g))
  assert.equal(packet.actors.length,40)
  assert.deepEqual(packet.actorMetro,Array.from({length:40},(_,i)=>i))
  assert.equal(packet.doors.length,20)
  assert.ok(packet.stock.length>0)
  assert.ok(Buffer.byteLength(JSON.stringify({type:'world',data:packet}))<16384)
})

test('invalid roles, IDs, amounts, nonlocal actions and malformed records are ignored',()=>{
  const {a,b,host,guest,step}=pair()
  const f=a.space.nearby(a.p,'containers',4)[0]
  a.cache[f.id]={wood:1}
  step()
  host.receive({kind:'snapshot',seq:2,clock:[1,'Rain',1]})
  assert.notEqual(a.clock,1)
  host.receive({kind:'intent',seq:2,commands:[['take',f.id,'wood',-1,1],['take',f.id,'__proto__',1,2],['door','constructor',true],[]]})
  guest.receive({kind:'snapshot',seq:2,clock:[Infinity,'Rain',1],actors:[['invalid']],doors:[['__proto__',true]],stock:[
    [f.id,JSON.parse('{"__proto__":{"polluted":true}}')],['prototype',{wood:1}],['drop/1',{},NaN,0,0]
  ]})
  assert.ok(Number.isFinite(b.clock))
  assert.equal({}.polluted,undefined)
  assert.deepEqual(b.cache[f.id],{wood:1})
  assert.equal(b.space.open.size,0)
  assert.equal(a.space.open.size,0)
  b.p=[20,0]
  host.update(.14,player(b))
  host.receive({kind:'intent',seq:3,commands:[['take',f.id,'wood',1,3],['door','hall/door',true]]})
  assert.equal(a.space.open.size,0)
  assert.equal(a.cache[f.id].wood,1)
})

test('a guest lantern protects the leader’s street without copying inventory or allowing a second pickup',()=>{
  const {a,b,step,intents}=pair()
  a.camYaw=b.camYaw=Math.PI/2
  step()
  assert(b.use('lantern'))
  const lamp=b.structures[0]
  step()
  const other=coveringLight(a)
  assert.equal(other.type,'lantern')
  assert.deepEqual(other.p,lamp.p)
  assert.notEqual(other.id,lamp.id)
  assert(a.renderObjects().includes(other))
  assert.match(planCamp(a,'lantern').reason,/beside your camp/)
  assert.equal(a.useBuild(other),false)
  assert.equal(a.bag.lantern,1)
  assert.equal(a.structures.length,0)
  assert.equal(a.snapshot().structures.length,0)
  assert(!coveringLight(a,lamp.p,lamp.y+3))
  // Both cameras are out of the way. Only the guest light prevents entry.
  const d=a.space.get(lamp.p)
  d.spawns.push({id:'lit-lane',p:lamp.p.slice()})
  a.p=[2,72];b.p=[2,71]
  step()
  a.horde.seedArea()
  assert(!a.enemies.length)
  assert(!d.spawned.has('lit-lane'))
  assert.equal(intents.filter(p=>p.lights).length,1)
  b.p=[0,0]
  assert(b.useBuild(lamp))
  b.p=[2,71]
  step()
  assert(!coveringLight(a,lamp.p,lamp.y))
  assert(!a.renderObjects().includes(other))
  assert.deepEqual(intents.filter(p=>p.lights).at(-1).lights,[])
  a.horde.seedArea()
  assert(a.enemies.some(z=>z.id==='lit-lane'))
})

test('a leader shares an active campfire until expiry and a late seat receives the current lamps',()=>{
  const {a,b,step,guest,snapshots}=pair()
  a.camYaw=Math.PI/2
  a.bag.fire=1
  assert(a.use('fire'))
  step()
  const fire=coveringLight(b)
  assert.equal(fire.type,'fire')
  assert(!coveringLight(b,[fire.p[0]+8.01,fire.p[1]],fire.y))
  b.clock=fire.until
  assert(!coveringLight(b))
  a.clock=b.clock
  step()
  assert.deepEqual(guest.lights,[])
  a.camYaw=-Math.PI/2
  assert(a.use('lantern'))
  step()
  assert.equal(coveringLight(b).type,'lantern')
  guest.stale()
  assert(!coveringLight(b))
  step(1.1)
  assert.equal(coveringLight(b).type,'lantern')
  assert(snapshots.filter(p=>p.lights?.length).length>=3)
  guest.dispose()
  assert(!coveringLight(b))
})

test('sharing camp light retries a congested send and ignores malformed or out-of-order updates',()=>{
  const {a,b,step,host,guest,intents}=pair()
  step()
  const send=guest.send
  guest.send=()=>false
  b.camYaw=Math.PI/2
  assert(b.use('lantern'))
  step()
  assert(!coveringLight(a))
  guest.send=send
  step()
  const lamp=coveringLight(a),first=intents.find(p=>p.lights)
  assert(lamp&&first)
  const seq=host.seen
  for(const lights of [null,{},[[0]],[[0,0,0,0,0],[0,0,NaN,0,0]],[[0,0,0,4,0]],
    [[0,0,0,0,-1]],Array(97).fill([0,0,0,0,0])]){
    host.receive({...first,seq:seq+1,lights})
    assert.equal(host.seen,seq)
    assert.equal(coveringLight(a),lamp)
  }
  assert(b.useBuild(b.structures[0]))
  step()
  host.receive(first)
  assert(!coveringLight(a))
})

test('the busiest co-op camp stays inside a separate world frame and leaves the nearest lights visible',()=>{
  const {a,b,step,snapshots}=pair()
  for(let i=110;i>=0;i--)a.structures.push({type:'lantern',id:'camp/'+i,p:[i,1/7],u:[0,-1],y:0})
  step()
  const packet=snapshots.find(p=>p.lights)
  assert.equal(packet.lights.length,96)
  assert(packet.lights.every(row=>row[0]<96))
  assert(Buffer.byteLength(JSON.stringify({type:'world',data:packet}))<16384)
  assert(coveringLight(b))
  assert(snapshots.some(p=>p.actors))
  b.p=[1000,0]
  step()
  assert(!b.coopWorld.lights.length)
  const exploration=pair('explore')
  exploration.a.structures=a.structures
  exploration.step()
  assert(!exploration.snapshots.some(p=>p.lights))
})

test('a host-opened uniform drawer shares remaining colours and survives handoff without a second set',()=>{
  const {a,b,step,guest}=pair()
  const f=b.space.nearby(b.p,'containers',4)[0],id='found_workPants'
  const dye={color:0x272729,pattern:'check'}
  a.cache[f.id]={[id]:1,found_toque:1}
  a.storedFabrics[f.id]={[id]:dye,found_toque:{color:0xfefedd,pattern:'plain'}}
  step()
  assert.deepEqual(b.storedFabrics[f.id],a.storedFabrics[f.id])
  const {shared,personal}=checkpoint(a,true)
  assert(!personal.storedFabrics?.[f.id])
  assert.deepEqual(restoreCheckpoint(a,personal,shared).storedFabrics[f.id],a.storedFabrics[f.id])
  const previous=wire(shared)
  delete previous.storedFabrics
  assert(!restoreCheckpoint(a,personal,previous).storedFabrics?.[f.id])
  const bad=wire(shared)
  bad.storedFabrics[f.id].water=dye
  assert.throws(()=>restoreCheckpoint(a,personal,bad),/multiplayer checkpoint/)
  guest.applyStock([[f.id,{[id]:1},null,null,null,{[id]:{...dye,color:-1}}]])
  assert.equal(b.cache[f.id].found_toque,1)
  takeNearby(b,f.id,id)
  step()
  assert.equal(b.equip.legs,id)
  assert.deepEqual(b.fabrics[id],dye)
  assert.deepEqual(a.cache[f.id],{found_toque:1})
  assert.deepEqual(b.storedFabrics[f.id],a.storedFabrics[f.id])
  assert(!a.storedFabrics[f.id][id])
  assert(!takeNearby(a,f.id,id))
})

function sharedSet(ground=false){
  const group=pair(),{a,b,step}=group
  const clothes=clothingManifest(dress(19,96))
  const stock=Object.fromEntries(Object.keys(clothes).map(id=>[id,1]))
  const origin=ground?a.addDrop(a.p,'dropped',null,stock):a.space.nearby(a.p,'containers',4)[0]
  a.cache[origin.id]=stock
  a.storedFabrics[origin.id]=structuredClone(clothes)
  step()
  const f=ground?b.drops[0]:b.space.nearby(b.p,'containers',4)[0]
  const plan=outfitPlan(b,f,b.cache[f.id])
  return {...group,clothes,origin,f,plan}
}

test('a shared outfit is a single reservation with no partial loss or duplication on replay',()=>{
  for(const ground of [false,true])for(const race of [false,true]){
    const {a,b,step,clothes,origin,f,plan,intents,snapshots,guest,host}=sharedSet(ground)
    const send=host.send
    host.send=()=>false
    assert.equal(wearSet(b,f.id,plan.key),0)
    step()
    assert.equal(intents[0].commands.length,1)
    assert.equal(intents[0].commands[0][0],'outfit')
    assert.equal(a.cache[origin.id].found_clogs,1)
    assert(!b.bag.found_clogs)
    if(race)assert.equal(takeNearby(a,origin.id,'found_clogs'),1)
    host.send=send
    step()
    host.receive(intents[0])
    guest.receive(snapshots.at(-1))
    assert.equal(b.bag.found_toque,race?undefined:1)
    assert.equal(a.cache[origin.id]?.found_toque,race?1:undefined)
    if(race){
      assert(!b.fabrics)
      assert.equal(a.bag.found_clogs,1)
      assert.deepEqual(b.cache[f.id],a.cache[origin.id])
    }else{
      assert.deepEqual(b.fabrics,clothes)
      assert.deepEqual(b.equip,plan.equip)
      assert(!a.storedFabrics[origin.id]&&!b.storedFabrics[f.id])
    }
  }
})

test('an outfit paid for during a change of gear arrives as one complete labelled pile',()=>{
  for(const overflow of [false,true]){
    const {a,b,step,f,clothes,origin,plan,host}=sharedSet(true)
    const send=host.send
    host.send=()=>false
    assert.equal(wearSet(b,f.id,plan.key),0)
    step()
    if(overflow)b.bag={...heavyCargo,water:2}
    else assert(b.give('found_beanie')&&b.use('found_beanie'))
    host.send=send
    step()
    assert(!a.cache[origin.id]&&!a.storedFabrics[origin.id])
    assert(!b.bag.found_clogs&&!b.bag.found_toque)
    if(!overflow)assert.equal(b.equip.head,'found_beanie')
    assert.equal(b.drops.length,1)
    const pile=b.drops[0]
    assert.deepEqual(b.storedFabrics[pile.id],clothes)
    assert.deepEqual(Object.keys(b.cache[pile.id]),Object.keys(clothes))
  }
})

test('a private outfit request cannot name extra stock, reuse a stale dye or take an empty selection',()=>{
  for(const change of ['mask','dye','empty','bad','wrong']){
    const {a,b,step,f,origin,plan,guest}=sharedSet()
    wearSet(b,f.id,plan.key)
    const row=guest.outbox[0]
    if(change==='mask')row[3]=2**29-1
    if(change==='dye')a.storedFabrics[origin.id].found_clogs.color=0x10386d
    if(change==='empty')row[3]=0
    if(change==='bad')row[2]='found_toque'
    if(change==='wrong')row[2]=(row[2]+1)>>>0
    step()
    assert(!b.bag.found_toque&&!b.bag.found_clogs)
    assert.equal(a.cache[origin.id].found_toque,1)
    assert.equal(a.cache[origin.id].found_clogs,1)
  }
})

function parcelRoom(tile){
  tile.containers.push({id:'town/till',p:[1.2,-1],kind:'crate',y:1,fitting:'till',name:'Box office'},
    {id:'cinema/shelf',p:[0,-1.5],y:1,name:'Screen',kind:'parts',room:null,place:'civic',business:'cinema',fitting:'shelf'})
}
const privateSource=g=>vicinity(g).find(s=>s.f.atShelf==='cinema/shelf')
test('a guest receipt starts a personal delivery at a real shelf and survives its public stock being emptied',()=>{
  const {a,b,step,snapshots,intents,guest}=pair('survival',parcelRoom)
  const key='cinema/shelf',stub='town/till'
  a.cache[stub]={boxStub:1}
  step()
  assert.equal(takeNearby(b,stub,'boxStub'),0)
  assert.equal(b.finds.length,0)
  step()
  const n=b.finds[0]
  assert.equal(n.target.id,key)
  assert.ok(n.personal&&!n.found)
  assert.deepEqual(a.finds,[])
  const first=privateSource(b)
  assert.deepEqual(first.bag,{soda:1,chocolate:1})
  assert.ok(!a.cache[key]&&!b.cache[key]&&!b.cache[first.f.id])
  assert.equal(privateSource(a),undefined)
  a.cache[key]={}
  step()
  assert.deepEqual(b.cache[key],{})
  aimAt(b,[0,-1.5],1.2)
  assert.ok(b.interactionChoices.some(t=>t.item.id===key&&t.label.includes('Your parcel')))
  const requestCount=intents.length
  assert.equal(takeNearby(b,first.f.id,'soda'),1)
  assert.ok(n.found)
  assert.equal(guest.pending.size,0)
  assert.equal(intents.length,requestCount)
  assert.equal(takeNearby(b,first.f.id,'soda'),0)
  assert.deepEqual(privateSource(b).bag,{chocolate:1})
  step()
  assert.ok(!JSON.stringify(snapshots).includes(first.f.id))
  assert.ok(!JSON.stringify(intents).includes(first.f.id))
  const {personal,shared}=wire(checkpoint(b,true))
  assert.deepEqual(personal.cache[first.f.id],{chocolate:1})
  assert.ok(!Object.hasOwn(shared.cache,first.f.id))
  const tile=flat()
  parcelRoom(tile)
  const restored=world({saved:restoreCheckpoint(b,personal,shared)},tile)
  assert.deepEqual(privateSource(restored).bag,{chocolate:1})
  assert.equal(takeNearby(restored,first.f.id,'chocolate'),1)
  assert.equal(privateSource(restored),undefined)
  assert.equal(takeNearby(restored,first.f.id,'chocolate'),0)
  assert.deepEqual(restored.cache[key],{})
})

test('opening private mail leaves the shared shelf, a second player and every subsequent pickup intact',()=>{
  const {a,b,step}=pair('survival',parcelRoom)
  const f=a.space.get([0,0]).containers.find(f=>f.id==='cinema/shelf')
  const ordinary=a.peekLoot(f)
  for(const g of [a,b])transcribe(g,{id:'mail/letter',fitting:'counter',p:[1,0]},'boxStub')
  assert.deepEqual(a.peekLoot(f),ordinary)
  assert.deepEqual(b.peekLoot(f),ordinary)
  let open
  a.onPanel=(kind,panel)=>open=panel
  a.openLoot(f)
  assert.equal(open.name,'Your parcel')
  assert.equal(open.atShelf,f.id)
  assert.ok(a.finds[0].found&&!b.finds[0].found)
  assert.equal(a.cache[f.id],undefined)
  assert.equal(a.transfer(open,'chocolate'),1)
  assert.equal(a.transfer(open,'soda'),1)
  a.openLoot(f)
  assert.equal(open.id,f.id)
  assert.deepEqual(a.cache[f.id],ordinary)
  step()
  assert.deepEqual(b.peekLoot(f),ordinary)
  assert.deepEqual(privateSource(b).bag,{soda:1,chocolate:1})
  b.p=[40,10]
  assert.equal(privateSource(b),undefined)
  assert.equal(takeNearby(b,'drop/mail/'+f.id,'chocolate'),0)
})

test('a printed enclosure inside personal mail can be read once without copying the shared shelf',()=>{
  const {b}=pair('survival',parcelRoom)
  b.finds.push({source:'bookstall',p:[1,0],personal:true,item:'libraryCard',title:'Renewed twice',
    target:{id:'cinema/shelf',p:[0,-1.5],goods:{book:1,diary:1}}})
  const {f}=privateSource(b)
  assert.equal(takeNearby(b,f.id,'diary'),1)
  assert.equal(b.finds.length,2)
  assert.equal(b.finds.at(-1).item,'diary')
  assert.equal(takeNearby(b,f.id,'diary'),0)
  assert.deepEqual(privateSource(b).bag,{book:1})
  assert.equal(b.cache['cinema/shelf'],undefined)
})

test('a second list request waits for the guest’s outstanding receipts',()=>{
  const {a,b,step,guest,snapshots}=pair()
  const f=a.space.nearby(a.p,'containers',4)[0]
  a.cache[f.id]={wire:6,cell:3,gloves:1}
  b.shopping=[{kind:'item',id:'wire',n:2},{kind:'item',id:'cell',n:1}]
  step()
  assert.equal(collectNearby(b,undefined,'needed'),0)
  assert.equal(guest.pending.size,2)
  assert.equal(collectNearby(b,undefined,'needed'),0)
  assert.equal(guest.pending.size,2)
  assert.equal(b.bag.wire,undefined)
  step()
  assert.equal(b.bag.wire,2)
  assert.equal(b.bag.cell,1)
  assert.deepEqual(a.cache[f.id],{wire:4,cell:2,gloves:1})
  guest.receive(snapshots.at(-1))
  assert.equal(collectNearby(b,undefined,'needed'),0)
  assert.equal(guest.pending.size,0)
  assert.equal(b.bag.wire,2)
})

test('a shared work light keeps its model and coverage without granting the other player a copy',()=>{
  for(const [type,radius] of [['markerLamp',12],['workLight',34],['lightMast',48]]){
    const {a,b,step,host,intents}=pair()
    b.bag={[type]:1}
    b.camYaw=Math.PI/2
    step()
    assert(b.use(type))
    step()
    const light=coveringLight(a)
    assert.equal(light.type,type)
    assert.equal(light.h,b.structures[0].h)
    assert(coveringLight(a,[light.p[0]+radius,light.p[1]],0))
    assert(!coveringLight(a,[light.p[0]+radius+.5,light.p[1]],0))
    assert(!a.useBuild(light))
    assert(!a.bag[type])
    const seq=host.seen,source=intents.find(p=>p.lights)
    for(const tuple of [[0,'fire'],[1,'lightMast'],[0,{}],[0,null],[0,'constructor'],[0,'wall'],[0,type,150]]){
      host.receive({...source,seq:seq+1,lights:[[0,0,0,0,...tuple]]})
      assert.equal(host.seen,seq)
      assert.equal(coveringLight(a),light)
    }
    assert(b.useBuild(b.structures[0]))
    step()
    assert(!coveringLight(a))
    assert.equal(b.bag[type],1)
  }
})

test('requests for the same jacket cannot swap in another colour during a simultaneous take',()=>{
  const {a,b,step,snapshots}=pair()
  const f=b.space.nearby(b.p,'containers',4)[0],id='found_chefJacket'
  const blue={color:0x174e74,pattern:'check'},white={color:0xffeed9,pattern:'plain'}
  a.cache[f.id]={[id]:2}
  a.storedFabrics[f.id]={[id]:{...blue,spares:[{...white,n:1}]}}
  step()
  assert.deepEqual(b.storedFabrics[f.id],a.storedFabrics[f.id])
  b.transfer(f,id,1)
  b.transfer(f,id,1)
  step()
  assert.deepEqual(snapshots.at(-1).receipts,[[1,1,null],[2,0,null]])
  assert.deepEqual(b.fabrics[id],blue)
  assert.deepEqual(a.storedFabrics[f.id],{[id]:white})
  assert.deepEqual(b.storedFabrics[f.id],a.storedFabrics[f.id])
  b.transfer(f,id,1)
  step()
  assert.equal(b.bag[id],2)
  assert.deepEqual(b.fabrics[id],{...blue,spares:[{...white,n:1}]})
  assert(!a.storedFabrics[f.id]&&!b.storedFabrics[f.id])
})

test('a guest with room for only part of a paid stack drops the exact remaining fabrics',()=>{
  const {a,b,step}=pair()
  const f=b.space.nearby(b.p,'containers',4)[0],id='found_chefJacket'
  const blue={color:0x174e74,pattern:'check'},white={color:0xffeed9,pattern:'plain'},red={color:0x9e3102,pattern:'stripe'}
  a.cache[f.id]={[id]:3}
  a.storedFabrics[f.id]={[id]:{...blue,spares:[{...white,n:1},{...red,n:1}]}}
  step()
  b.transfer(f,id,3)
  b.bag={found_toque:119}
  b.equip={}
  step()
  assert.equal(b.bag[id],1)
  assert.deepEqual(b.fabrics[id],blue)
  const pile=b.drops.at(-1)
  assert.deepEqual(b.cache[pile.id],{[id]:2})
  assert.deepEqual(b.storedFabrics[pile.id],{[id]:{...white,spares:[{...red,n:1}]}})
  assert(!a.storedFabrics[f.id])
})

test('two requests split oldest food first and a failed send leaves all expiry dates untouched',()=>{
  const {a,b,host,step,snapshots}=pair('explore')
  const f=a.space.nearby(a.p,'containers',4)[0],t=a.clock
  a.cache[f.id]={milk:6}
  const dates=[[t+90,2],[t+240,2],[t+320,2]]
  a.storedExpiry[f.id]={milk:dates}
  step()
  const send=host.send
  host.send=()=>false
  b.transfer(f,'milk',3)
  b.transfer(f,'milk',2)
  step()
  assert.equal(a.cache[f.id].milk,6)
  assert.deepEqual(a.storedExpiry[f.id].milk,dates)
  assert(!b.bag.milk)
  host.send=send
  step()
  assert.deepEqual(snapshots.at(-1).receipts,[
    [1,3,[[t+90,2],[t+240,1]]],
    [2,2,[[t+240,1],[t+320,1]]]
  ])
  assert.equal(b.bag.milk,5)
  assert.deepEqual(b.perishable.milk,[[t+90,2],[t+240,2],[t+320,1]])
  assert.equal(a.cache[f.id].milk,1)
  assert.equal(a.storedExpiry[f.id].milk,t+320)
  assert.deepEqual(b.cache[f.id],{milk:1})
})

test('food that cannot fit after a pending receipt reaches the ground with the original dates',()=>{
  const {a,b,step}=pair('explore')
  const f=a.space.nearby(a.p,'containers',4)[0],t=a.clock
  const dates=[[t+72,1],[t+155,2]]
  a.cache[f.id]={berries:3}
  a.storedExpiry[f.id]={berries:dates}
  step()
  b.transfer(f,'berries',3)
  fillPockets(b)
  step()
  assert.deepEqual(a.cache[f.id],{})
  assert.equal(b.bag.berries,undefined)
  const drop=b.drops.find(d=>b.cache[d.id]?.berries)
  assert.equal(b.cache[drop.id].berries,3)
  assert.deepEqual(b.storedExpiry[drop.id].berries,dates)
  b.clock=t+73
  b.checkStorage(drop.id)
  assert.deepEqual(b.cache[drop.id],{berries:2,spoiled:1})
})

test('an invalid food receipt cannot consume a ticket and a delayed one spoils just the expired portion',()=>{
  const {a,b,guest,host,step}=pair('explore')
  const f=a.space.nearby(a.p,'containers',4)[0],t=a.clock
  a.cache[f.id]={apple:3}
  a.storedExpiry[f.id]={apple:[[t+10,1],[t+90,2]]}
  step()
  host.send=()=>false
  b.transfer(f,'apple',3)
  step()
  assert.equal(guest.pending.size,1)
  for(const invalid of [[[t+10,1],[t+90,1]],[[t+90,2],[t+10,1]],[[t+10,1],[1e12,2]]]){
    guest.accept([1,3,invalid])
    assert.equal(guest.pending.size,1)
    assert(!b.bag.apple)
  }
  b.clock=t+20
  assert(guest.accept([1,3,[[t+10,1],[t+90,2]]]))
  assert.equal(guest.pending.size,0)
  assert.equal(b.bag.apple,2)
  assert.equal(b.bag.spoiled,1)
  assert.equal(b.perishable.apple,t+90)
})
