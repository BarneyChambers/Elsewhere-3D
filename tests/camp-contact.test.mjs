import test from 'node:test'
import assert from 'node:assert/strict'
import {world,flat,aimAt} from './fixture.mjs'
import {vicinity} from '../src/vicinity.js'
import {campContact,triggerSnare,campHint} from '../src/camp-contact.js'
import {validateSurvivor} from '../src/survivor-save.js'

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
    assert.equal(g.bag[type],1)
    assert.equal(g.structures.length,0)
    g.camYaw=-1
    assert.ok(g.use(type))
    assert.notEqual(g.structures[0].id,s.id)
  }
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
