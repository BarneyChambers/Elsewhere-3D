import test from 'node:test'
import assert from 'node:assert/strict'
import {world,flat,aimAt} from './fixture.mjs'
import {infected} from '../src/horde.js'
import {useDoor} from '../src/interaction.js'
import {inPassage} from '../src/pocket-doors.js'
import {SIZE} from '../src/geo.js'
import {finishTrip} from '../src/transit.js'
import {vicinity} from '../src/vicinity.js'
import {campContact,triggerSnare,campHint} from '../src/camp-contact.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {campRequest,planCamp} from '../src/camp-plan.js'

function site(divided=false){
  const t=flat()
  if(divided)t.solids.push({a:[-4,-1],b:[4,-1],r:.04,y:0,h:2.9})
  const g=world({testKit:false,mode:'explore'},t)
  g.readyAtSpawn()
  g.p=[0,0];g.y=0;g.equip={}
  return g
}
function placed(g,type){
  const obj={id:'camp/'+ ++g.serial,type,p:[0,-1.6],u:[1,0],y:0,hp:150,h:.44,w:1,d:1,
    name:type,until:g.clock+90,litres:2}
  g.structures.push(obj);g.reindex()
  return obj
}

test('heat, cooking and direct interactions require an open path on the same floor',()=>{
  for(const reason of ['room','floor','clear']){
    const g=site(reason==='room'),fire=placed(g,'fire')
    const usable=reason==='clear'
    if(reason==='floor'){g.y=3.1;g.p=fire.p.slice()}
    assert.equal(g.atFire,usable,reason)
    assert.equal(campContact(g,fire),usable)
    let menu
    g.onPanel=id=>{menu=id}
    g.useBuild(fire)
    assert.equal(menu,usable?'craft':undefined)
    g.bag={wood:1}
    fire.until=g.clock
    g.useBuild(fire)
    assert.equal(fire.until>g.clock,usable)
    assert.equal(g.bag.wood,usable?undefined:1)
  }
})

test('an infected cannot damage a barricade or trigger a mat across a wall or storey',()=>{
  for(const reason of ['room','floor','clear']){
    const g=site(reason==='room'),barrier=placed(g,'wall')
    const first={p:reason==='floor'?barrier.p.slice():[0,-.45],floorY:reason==='floor'?3:0,hp:100}
    const reachable=reason==='clear'
    g.bash(first)
    assert.equal(barrier.hp,reachable?133:150)
    assert.ok(g.removeBuild(barrier,false))
    const mat=placed(g,'snare')
    mat.h=.16;mat.hp=23;g.reindex()
    const second={...first}
    g.enemies=[{...first,hp:0},first,second]
    triggerSnare(g,mat)
    assert.equal(first.slowUntil,reachable?g.time+4:undefined)
    assert.equal(second.slowUntil,undefined)
    assert.equal(g.structures.includes(mat),!reachable)
  }
})

test('packing is atomic even if another menu, survivor or stale reference still points to the crate',()=>{
  const g=site();g.bag={stash:1,water:1}
  assert.ok(g.use('stash'))
  const [crate]=g.structures
  assert.equal(g.transfer(crate,'water',1,true),1)
  assert.equal(g.removeBuild(crate),false)
  assert.equal(g.removeBuild(crate,false),false)
  assert.equal(g.cache[crate.id].water,1)
  const saved=structuredClone(g.snapshot())
  const restored=world({mode:'explore',saved:validateSurvivor(saved)})
  const [copy]=restored.structures
  assert.equal(restored.cache[copy.id].water,1)
  assert.equal(restored.removeBuild(crate),false)
  assert.equal(restored.transfer(crate,'water'),0)
  restored.y=3.1
  assert.ok(!vicinity(restored).some(row=>row.f===copy))
  assert.equal(restored.transfer(copy,'water'),0)
  restored.y=0
  assert.ok(vicinity(restored).some(row=>row.f===copy))
  assert.equal(restored.transfer(copy,'water'),1)
  restored.storedExpiry[copy.id]={}
  const original=restored.bag
  restored.bag={radio:100}
  assert.equal(restored.removeBuild(copy),false)
  assert.ok(restored.structures.includes(copy))
  restored.bag=original
  assert.ok(restored.useBuild(copy,true))
  assert.equal(restored.removeBuild(copy),false)
  assert.equal(restored.bag.stash,1)
  assert.ok(!Object.hasOwn(restored.cache,copy.id))
  assert.ok(!Object.hasOwn(restored.storedExpiry,copy.id))
  restored.camYaw=1.7
  assert.ok(restored.use('stash'))
  assert.notEqual(restored.structures[0].id,copy.id)
  assert.equal(restored.bag.stash,undefined)
})

test('each portable camp item has a single return and persistent or occupied sites explain the restriction',()=>{
  for(const type of ['wall','fire','plot','bedroll','collector','snare']){
    const g=site()
    g.bag={[type]:1}
    assert.ok(g.use(type),type)
    const s=g.structures[0]
    assert.ok(validateSurvivor(structuredClone(g.snapshot())))
    if(type==='plot'){
      assert.match(campHint(g,s),/fixed/i)
      assert.equal(g.useBuild(s,true),false)
      assert.equal(g.structures.length,1)
      continue
    }
    if(type==='fire'){
      assert.equal(g.removeBuild(s),false)
      s.until=g.clock
    }
    if(type==='collector'){
      s.litres=1
      assert.equal(g.removeBuild(s),false)
      s.litres=0
    }
    if(type==='bedroll'){
      g.shelter=[{id:s.id}]
      assert.equal(g.removeBuild(s),false)
      g.shelter=[]
    }
    assert.ok(g.useBuild(s,true),type)
    assert.equal(g.useBuild(s,true),false)
    const recovered=type==='fire'?'coldFire':type
    assert.equal(g.bag[recovered],1)
    assert.equal(g.structures.length,0)
    g.camYaw=-1
    assert.ok(g.use(recovered))
    assert.equal(g.structures[0].type,type)
    assert.notEqual(g.structures[0].id,s.id)
  }
})

test('a fire ring stays cold across repeated packing, dropping and a save until refuelled',()=>{
  const g=site()
  g.bag={wood:2,matches:1}
  assert.ok(g.craft('fire'))
  assert.ok(g.use('fire'))
  assert.equal(g.activeFires.length,1)
  assert.equal(g.atFire,true)
  assert.equal(g.useBuild(g.structures[0],true),false)
  assert(g.advance(420))
  assert.equal(g.atFire,false)
  assert(g.useBuild(g.structures[0],true))
  assert.deepEqual(g.bag,{coldFire:1})
  assert(g.drop('coldFire'))
  const saved=validateSurvivor(JSON.parse(JSON.stringify(g.snapshot())))
  const next=world({saved,testKit:false})
  next.readyAtSpawn(true)
  const ring=next.drops.find(f=>next.cache[f.id]?.coldFire)
  assert.equal(next.transfer(ring,'coldFire'),1)
  const before=next.skills.craft
  for(let i=0;i<4;i++){
    assert.ok(next.use('coldFire',{placement:campRequest(planCamp(next,'coldFire'))}))
    const hearth=next.structures[0]
    assert.equal(hearth.type,'fire')
    assert.equal(hearth.until,next.clock)
    assert.equal(next.atFire,false)
    assert.equal(next.activeFires.length,0)
    assert.match(campHint(next,hearth),/cold ring/)
    next.useBuild(hearth)
    assert.equal(next.atFire,false)
    if(i<3)assert(next.useBuild(hearth,true))
  }
  assert.equal(next.skills.craft,before)
  const lit=next.structures[0]
  assert(next.give('wood'))
  next.useBuild(lit)
  assert.equal(next.bag.wood,undefined)
  assert.equal(lit.until,next.clock+420)
  assert.equal(next.atFire,true)
  assert.equal(next.useBuild(lit,true),false)
  const corrupt=structuredClone(next.snapshot())
  corrupt.structures[0].type='coldFire'
  assert.throws(()=>validateSurvivor(corrupt),/camp dimensions/)
})

test('boards ignore only their own leaf and unseal exactly once',()=>{
  const t=flat(),id='entrance'
  t.doors.push({id,p:[0,-2],u:[1,0],out:[0,1],w:1.51,y:0,name:'Hall'})
  t.solids.push({a:[-2,-2],b:[2,-2],h:3,y:0,r:.055,door:id})
  const g=world({},t)
  g.bag={board:1};aimAt(g,[0,-2],1)
  assert.ok(g.use('board'))
  const board=g.structures[0]
  assert.ok(g.space.blocked.has(id))
  const saved=structuredClone(g.snapshot())
  assert.ok(validateSurvivor(saved))
  assert.throws(()=>validateSurvivor({...saved,structures:[board,{...board,id:'other'}]}),/duplicate door/)
  g.y=3
  assert.equal(g.useBuild(board),false)
  assert.ok(g.space.blocked.has(id))
  g.y=0
  assert.ok(g.useBuild(board))
  assert.equal(g.removeBuild(board),false)
  assert.ok(!g.space.blocked.has(id))
  assert.equal(g.bag.board,1)
})

test('a duplicate structure, lost stash, impossible barrel or missing flame deadline cannot replace a save',()=>{
  const g=site()
  g.bag={stash:1,collector:1,fire:1}
  assert.ok(g.use('stash'))
  g.camYaw=2
  assert.ok(g.use('collector'))
  g.camYaw=4
  assert.ok(g.use('fire'))
  const saved=structuredClone(g.snapshot())
  validateSurvivor(saved)
  for(const edit of [
    s=>s.structures.push(s.structures[0]),
    s=>delete s.cache[s.structures[0].id],
    s=>s.structures[1].litres=8,
    s=>delete s.structures[2].until
  ]){
    const copy=structuredClone(saved)
    edit(copy)
    assert.throws(()=>validateSurvivor(copy),/camp|barrel/)
  }
})

test('a fortified camp survives a crowd, recovery, two rail journeys, three days away and a native reload',()=>{
  function camp(){
    const t=flat()
    t.doors.push({id:'hall',p:[12,-2],u:[1,0],out:[0,1],w:1.51,y:0,name:'Hall'})
    t.solids.push({a:[11,-2],b:[13,-2],h:3,y:0,r:.055,door:'hall'})
    return t
  }
  function travel(g,t,p,name){
    assert.ok(finishTrip(g,{minutes:27,metres:3500,kind:'Rail',name}))
    g.relocate({p,centre:p.slice(),town:name})
    g.integrate(t)
    g.readyAtSpawn(false,true)
  }
  function costs(g){
    const flow=g.horde.flow
    flow.update(g,true,[0,0])
    return flow.cost.slice()
  }
  const g=world({testKit:false,mode:'explore'},camp())
  g.readyAtSpawn();g.equip={}
  const types=['wall','snare','stash','board','plot','collector','bedroll','fire']
  g.bag=Object.fromEntries([...types,'water'].map(k=>[k,1]))
  for(const [i,type] of types.entries()){
    g.p=[4*i,0];aimAt(g,[4*i,-2],1)
    assert.ok(g.use(type),type)
  }
  const [wall,mat,stash,board,plot,barrel,roll]=g.structures
  g.p=[8,0]
  assert.equal(g.transfer(stash,'water',1,true),1)
  assert.equal(g.removeBuild(stash),false)
  g.p=[24,0]
  assert.ok(g.removeBuild(roll))
  g.camYaw=Math.PI
  assert.ok(g.use('bedroll'))
  g.p=[0,0]
  const crowd=Array.from({length:12},(_,i)=>infected('crowd/'+i,[i<4?0:4,-3],i+1))
  for(const z of crowd)z.floorY=0
  g.enemies=crowd
  const initial=wall.hp
  for(const z of crowd.slice(0,4))g.bash(z)
  assert.equal(wall.hp,initial-68)
  triggerSnare(g,mat)
  assert.equal(g.structures.includes(mat),false)
  assert.ok(crowd.some(z=>z.slowUntil>g.time))
  assert.ok(g.space.solid(wall.p,0,.22))
  const before=costs(g)
  g.rain=1
  travel(g,flat(1),[SIZE,0],'Away')
  assert.equal(g.space.get(wall.p),undefined)
  assert.ok(g.advance(3*1440))
  assert.equal(plot.ripe,true)
  assert.ok(barrel.litres>0&&barrel.litres<=7)
  assert.equal(g.activeFires.length,0)
  const saved=validateSurvivor(JSON.parse(JSON.stringify(g.snapshot())))
  const resumed=world({saved},flat(1))
  resumed.readyAtSpawn(true)
  assert.deepEqual(resumed.structures,saved.structures)
  travel(resumed,camp(),[0,0],'Home')
  assert.equal(resumed.stats.journeys,2)
  assert.deepEqual(resumed.bag,g.bag)
  assert.equal(resumed.cache[stash.id].water,1)
  assert.ok(resumed.space.blocked.has(board.door))
  assert.ok(resumed.space.solid(wall.p,0,.22))
  assert.equal(resumed.structures[0].hp,initial-68)
  assert.deepEqual(costs(resumed),before)
  assert.ok(resumed.removeBuild(resumed.structures[0]))
  assert.ok(!resumed.space.solid(wall.p,0,.22))
  assert.notDeepEqual(costs(resumed),before)
})

test('street pursuers can wear down a boarded gate, force the door, then approach without clipping',()=>{
  const d=flat(),id='yard',p=[0,-2],a=[-.86,-2],b=[.86,-2]
  d.doors.push({id,p,a,b,y:0,out:[0,1],u:[1,0],w:1.72,name:'Hall'})
  d.solids=[{a:[-120,-2],b:a},{a,b,door:id},{a:b,b:[120,-2]}].map(s=>({...s,h:3,r:.08,y:0}))
  const g=world({},d),z=infected('street',[0,-6],g.seedInt,true)
  g.bag={board:1};aimAt(g,p,1)
  assert.ok(g.use('board'))
  const board=g.structures[0],hp=board.hp
  let hits=0,pressed=false,broke=false
  const sounds=[]
  g.sound=name=>sounds.push(name)
  g.bite=()=>{hits++}
  g.enemies=[z]
  assert.equal(z.floorY,undefined)
  for(let i=0;i<30*24&&!hits;i++){
    g.time+=1/30;g.horde.update(1/30)
    assert.ok(!g.space.solid(z.p,0,.289))
    if(g.space.blocked.has(id)){
      if(board.hp<hp)pressed=true
      assert.equal(g.doorDamage[id],undefined)
      assert.ok(!g.space.open.has(id))
    }else broke=true
    if(!g.space.open.has(id))assert.ok(z.p[1]<-2&&!hits)
  }
  assert.ok(pressed&&broke&&hits===1)
  assert.equal(g.doorDamage[id],4)
  assert.equal(sounds.filter(name=>name==='doorBreak').length,1)
  assert.equal(sounds.filter(name=>name==='bash').length,Math.ceil(hp/17)+4)
  assert.ok(!g.bag.board&&!g.structures.includes(board))
})

test('street contact uses the local surface rather than a different floor at the same point',()=>{
  const d=flat()
  d.heights.fill(9)
  const g=world({},d),z=infected('street',[0,0],1,true)
  g.enemies=[z]
  const mat=placed(g,'snare')
  mat.y=9;mat.h=.16;mat.p=[0,0];g.reindex()
  triggerSnare(g,mat)
  assert.equal(z.slowUntil,g.time+4)
  assert.equal(z.floorY,undefined)
  const board=placed(g,'wall')
  g.bash(z)
  assert.equal(board.hp,150)
})

test('neither an upper landing nor another wall admits a blow against a nearby door',()=>{
  for(const upstairs of [false,true]){
    const d=flat(),id='other',p=[0,-1.5],y=upstairs?3:0
    d.doors.push({id,p,u:[1,0],out:[0,1],y,w:1.45})
    d.solids.push({a:[-1,-1.5],b:[1,-1.5],r:.07,h:2.68,y,door:id})
    if(!upstairs)d.solids.push({a:[-2,-.72],b:[2,-.72],r:.08,h:2.9,y:0})
    const g=world({},d),z=infected('street',[0,0],1,true)
    for(let i=0;i<4;i++)g.bash(z)
    assert.equal(g.doorDamage[id],undefined)
    assert.ok(!g.space.open.has(id))
  }
})

for(const roller of [false,true])test('a '+(roller?'wide shutter':'swing door')+' keeps its leaf clear of living occupants on the same floor',()=>{
  for(const kind of ['player','pursuer','partner','visitor','driver']){
    const g=world(),id='lane',w=roller?6:1.6,point=[w/2-.22,-2]
    const f={id,p:[0,-2],w,y:0,u:[1,0],out:[0,1],roller}
    const actor=infected('fixture',point,1,true)
    if(kind==='player')g.p=point
    if(kind==='pursuer')g.enemies=[actor]
    if(kind==='partner')g.partner={p:point,y:0,health:100,joined:true}
    if(kind==='visitor')g.coopWorld={peer:{p:point,y:0},door(){}}
    if(kind==='driver')g.occupiedByPeer=door=>inPassage(door,point,0)
    assert.ok(useDoor(g,f))
    const before=g.navVersion
    assert.equal(useDoor(g,f),false)
    assert.ok(g.space.open.has(id))
    assert.equal(g.navVersion,before)
    actor.floorY=3.2
    if(kind==='player')g.y=3.2
    if(kind==='partner')g.partner.y=3.2
    if(kind==='visitor')g.coopWorld.peer.y=3.2
    if(kind==='driver')g.occupiedByPeer=door=>inPassage(door,point,3.2)
    assert.ok(useDoor(g,f))
    assert.ok(!g.space.open.has(id))
    assert.equal(g.navVersion,before+1)
    if(kind==='pursuer'){
      actor.floorY=0;actor.hp=0
      assert.ok(useDoor(g,f))
      assert.ok(useDoor(g,f))
    }
  }
})
