import test from 'node:test'
import assert from 'node:assert/strict'
import {world,flat,aimAt,heavyCargo} from './fixture.mjs'
import {campWork,workOrders} from '../src/camp/work.js'
import {bracedHealth,contacts,wear} from '../src/camp/state.js'
import {liftQuote} from '../src/camp/handling.js'
import {campHint,triggerSnare} from '../src/camp-contact.js'
import {shelterAction,shelterPanel} from '../src/shelter-care.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {action,menuAction} from '../src/server-actions.js'
import {choiceIntent} from '../src/interaction-choice.js'

function camp(type,bag={}){
  const t=flat()
  if(type==='board')t.doors.push({id:'gate',p:[0,-2.11],u:[1,0],y:0,w:1.51,out:[0,1],name:'House'})
  const g=world({testKit:false},t)
  g.readyAtSpawn()
  g.p=[0,0];g.y=0;g.camYaw=0;g.equip={};g.bag={[type]:1,...bag}
  g.enemies=[]
  if(type==='board')aimAt(g,[0,-2.11],1)
  assert(g.use(type))
  return [g,g.structures[0]]
}
const job=(g,s,key)=>workOrders(g,s).find(o=>o.task===key)?.key
const submit=(g,k)=>action(g,menuAction('campWork',k))

test('rivet work buys real extra blows on a door and a freestanding barricade, including after reload',()=>{
  for(const type of ['board','wall']){
    const [g,s]=camp(type,{wood:2,scrap:1})
    const before=structuredClone(g.skills)
    s.hp=21
    const first=job(g,s,'mend')
    assert.equal(wear(s),'failing')
    assert(submit(g,first))
    assert.equal(s.hp,89)
    assert.equal(wear(s),'worn')
    assert.equal(submit(g,first),false)
    assert.equal(g.bag.wood,1)
    assert(campWork(g,job(g,s,'mend')))
    assert.equal(s.hp,145)
    assert.equal(wear(s),'plain')
    const brace=job(g,s,'brace')
    assert(submit(g,brace))
    assert.equal(submit(g,brace),false)
    assert.equal(wear(s),'braced')
    assert.equal(s.hp,bracedHealth)
    assert.equal(g.bag.wood,undefined)
    assert.equal(g.bag.scrap,undefined)
    assert.deepEqual(g.skills,before)
    assert.deepEqual(workOrders(g,s),[])
    const saved=validateSurvivor(structuredClone(g.snapshot()))
    assert.equal(saved.structures[0].hp,bracedHealth)
    const z={p:[0,-1.2],hp:100,y:0}
    const hits=contacts(s)
    for(let n=1;n<hits;n++)g.bash(z)
    assert(g.structures.includes(s))
    assert.equal(contacts(s),1)
    g.bash(z)
    assert.equal(g.structures.length,0)
    if(type==='board')assert(!g.space.blocked.has('gate'))
    assert(!submit(g,brace))
  }
})

test('reinforcement stays visible until the original rating and a stale recovery cannot strip new rivets',()=>{
  const [g,s]=camp('wall',{scrap:1})
  aimAt(g,s.p,.91)
  const plain=choiceIntent(g)
  assert(submit(g,job(g,s,'brace')))
  assert(!g.interact(true,plain))
  assert.equal(g.structures[0],s)
  assert.match(g.prompt.label,/Lose rivets/)
  const strengthened=choiceIntent(g)
  const z={p:[0,-1.2],hp:100,y:0}
  for(let i=0;i<4;i++)g.bash(z)
  assert.equal(s.hp,162)
  assert.equal(wear(s),'braced')
  g.bash(z)
  assert.equal(s.hp,145)
  assert.equal(wear(s),'plain')
  assert(!g.interact(true,strengthened))
  assert.doesNotMatch(g.prompt.label,/Lose rivets/)
})

test('each length of wire repairs three actual mat contacts and an intervening hit invalidates the quote',()=>{
  const [g,s]=camp('snare',{wood:1,wire:1})
  s.hp=46
  const before=job(g,s,'mend')
  g.enemies=[{p:s.p.slice(),floorY:0,hp:100}]
  triggerSnare(g,s)
  assert.equal(s.hp,23)
  assert(!submit(g,before))
  assert(submit(g,job(g,s,'mend')))
  assert.deepEqual(g.bag,{wood:1})
  assert.equal(contacts(s),4)
  assert(!campWork(g,job(g,s,'mend')))
  g.enemies=Array.from({length:5},()=>({p:s.p.slice(),floorY:0,hp:100}))
  triggerSnare(g,s)
  assert.equal(g.enemies.filter(e=>e.slowUntil).length,4)
  assert.equal(g.structures.length,0)
})

test('bottling chooses the largest complete exchange and stale repeats cannot draw twice',()=>{
  const [g,s]=camp('collector',{empty:6})
  s.litres=4.8
  const key=job(g,s,'draw4')
  assert(!submit(g,key.replace('draw4','draw3')))
  assert(submit(g,key))
  assert.deepEqual(g.bag,{empty:2,water:4})
  assert(Math.abs(s.litres-.8)<1e-6)
  assert(!submit(g,key))
  assert.deepEqual(workOrders(g,s),[])
  s.litres=4
  g.bag={...heavyCargo,empty:6}
  assert.equal(job(g,s,'draw4'),undefined)
  assert(submit(g,job(g,s,'draw1')))
  assert.equal(g.bag.empty,5)
  assert.equal(s.litres,3)
  assert(!submit(g,job(g,s,'draw1')))
  assert.equal(s.litres,3)
})

test('a thirsty survivor may drink at a barrel with no bottle or free pocket. One job spends one litre',()=>{
  const [g,s]=camp('collector',{radio:120})
  s.litres=2.5;g.water=40
  const first=job(g,s,'sip')
  assert(first)
  g.p=[0,4]
  assert(!submit(g,first))
  g.p=[0,0]
  assert(submit(g,first))
  assert.equal(g.water,78)
  assert.equal(s.litres,1.5)
  assert(!submit(g,first))
  const next=job(g,s,'sip')
  g.water=100
  assert.equal(job(g,s,'sip'),undefined)
  assert(!submit(g,next))
  assert.equal(s.litres,1.5)
  g.water=78
  assert(submit(g,next))
  assert.equal(g.water,100)
  assert.equal(s.litres,.5)
  assert.deepEqual(g.bag,{radio:120})
})

test('a lit fire takes one reserve load or one bottle to put out, preserving the empty bottle',()=>{
  const [g,s]=camp('fire',{wood:2,water:1,dirty:1})
  assert(g.atFire)
  assert.match(liftQuote(g,s).reason,/fire/)
  const feed=job(g,s,'feed')
  assert(submit(g,feed))
  assert.equal(s.until-g.clock,840)
  assert(!submit(g,feed))
  assert.equal(job(g,s,'feed'),undefined)
  const quench=job(g,s,'quenchdirty')
  assert(submit(g,quench))
  assert(!submit(g,quench))
  assert.deepEqual(g.bag,{wood:1,water:1,empty:1})
  assert(!g.atFire)
  assert(liftQuote(g,s).source)
  assert.match(campHint(g,s),/pack/)
  g.clock+=120
  assert(submit(g,job(g,s,'light')))
  assert.equal(s.until-g.clock,420)
  assert(g.atFire)
})

test('a menu cannot service from another storey, through a barrier, in a vehicle or with a predicted client',()=>{
  const [g,s]=camp('wall',{scrap:1})
  const key=job(g,s,'brace')
  for(const field of ['swimming','board','trainTrip','seat','air','interaction','dead','serverReplica']){
    const was=g[field]
    g[field]=true
    assert(!submit(g,key),field)
    g[field]=was
  }
  for(const invalid of [null,false,{},'bad','mend~camp/1','brace~__proto__',key+'x',key.repeat(8)])assert(!campWork(g,invalid))
  g.y=3.2
  assert(!submit(g,key))
  g.y=0
  g.space.cast=()=>.2
  assert(!submit(g,key))
  assert.equal(g.bag.scrap,1)
  assert.equal(s.hp,145)
})

test('an outdoor shelter fire can be doused directly from a reachable barrel, without a bottle',()=>{
  const [g,bed]=camp('bedroll',{collector:1})
  g.camYaw=Math.PI/2
  assert(g.use('collector'))
  const barrel=g.structures[1]
  barrel.litres=2.7
  assert(shelterAction(g,'rescue'))
  const site=g.shelter[0]
  assert.equal(site.id,bed.id)
  const key=shelterPanel(g).match(/data-do="shelter:(rain\/[^"]+)"/)[1]
  const command=menuAction('shelter',key)
  for(const item of [bed,barrel]){
    item.y=3
    assert(!action(g,command))
    item.y=0
  }
  g.p=[0,-2.11]
  assert(!action(g,command))
  assert.equal(barrel.litres,2.7)
  g.p=[0,0]
  assert(action(g,command))
  assert.equal(site.stage,0)
  assert.equal(site.condition,20)
  assert(Math.abs(barrel.litres-1.7)<1e-6)
  assert(!action(g,command))
  assert.deepEqual(g.bag,{})
  validateSurvivor(structuredClone(g.snapshot()))
})

test('a hit between the offer and the input cannot turn packing into an emergency dismantle or vice versa',()=>{
  const [g,s]=camp('wall',{wood:1})
  aimAt(g,s.p,.95)
  const kit=choiceIntent(g)
  assert.match(kit,/kit/)
  g.bash({p:[0,-1.3],y:0,hp:100})
  assert.equal(s.hp,128)
  assert.equal(choiceIntent(g),kit)
  assert(!g.interact(true,kit))
  const clear=choiceIntent(g)
  assert.match(clear,/wood/)
  assert.notEqual(clear,kit)
  assert(!g.interact(true))
  let menu
  g.onPanel=(id,data)=>{menu={id,...data}}
  g.interact(false,clear)
  assert.deepEqual(menu,{id:'journal',group:'Shelter',campView:'bench',campItem:s.id})
  assert.equal(g.structures[0],s)
  const old=job(g,s,'strip')
  assert(submit(g,job(g,s,'mend')))
  assert(!submit(g,old))
  assert(!g.interact(true,clear))
  assert.equal(g.structures[0],s)
  g.interact(true,choiceIntent(g))
  assert.deepEqual(g.bag,{wall:1})
  assert.equal(g.structures.length,0)
})

test('a damaged defence can always be broken down for a part. It cannot become a fresh kit',()=>{
  for(const type of ['board','wall','snare']){
    const [g,s]=camp(type)
    s.hp=1
    assert(g.removeBuild(s))
    const part=type==='snare'?'wire':'wood'
    assert.deepEqual(g.bag,{[part]:1})
    assert(!g.use(type))
    assert(!g.removeBuild(s))
    assert.equal(g.structures.length,0)
    assert(!g.space.blocked.size)
  }
})

test('an emergency door clear drops its timber at the weight limit and a sound kit has an explicit ground option',()=>{
  for(const damaged of [true,false]){
    const [g,s]=camp('board')
    if(damaged)s.hp=17
    g.bag={...heavyCargo,wood:1}
    aimAt(g,s.p,1)
    if(damaged){
      const clear=choiceIntent(g)
      assert.match(g.prompt.label,/dismantle/)
      assert(action(g,{cmd:'key',k:'KeyE',shift:true,choice:clear}))
      assert(!action(g,{cmd:'key',k:'KeyE',shift:true,choice:clear}))
    }else{
      assert(!g.removeBuild(s))
      assert(g.space.blocked.has('gate'))
      const leave=job(g,s,'ground')
      assert(submit(g,leave))
      assert(!submit(g,leave))
    }
    assert(!g.space.blocked.has('gate'))
    assert(!g.structures.length)
    assert.deepEqual(g.bag,{...heavyCargo,wood:1})
    const [part]=g.drops.filter(d=>d.kind==='dropped')
    assert.deepEqual(part.p,g.p)
    assert.deepEqual(g.cache[part.id],damaged?{wood:1}:{board:1})
    validateSurvivor(structuredClone(g.snapshot()))
  }
})

test('new ratings preserve skilled construction while an old sound kit can be recovered without a repair',()=>{
  const [g,s]=camp('wall')
  assert(g.removeBuild(s))
  g.skills.craft=800
  assert(g.use('wall'))
  const [b]=g.structures
  assert.equal(b.ratedHealth,195)
  g.bash({p:[0,-1.25],y:0,hp:100})
  assert.equal(b.hp,178)
  assert.equal(wear(b),'worn')
  const saved=structuredClone(g.snapshot())
  validateSurvivor(saved)
  for(const fields of [{ratedHealth:100},{ratedHealth:'145'},{ratedHealth:152},{ratedHealth:205},{hp:231},{hp:0}]){
    const copy=structuredClone(saved)
    Object.assign(copy.structures[0],fields)
    assert.throws(()=>validateSurvivor(copy),/defence/)
  }
  const legacy=structuredClone(saved)
  delete legacy.structures[0].ratedHealth
  legacy.structures[0].hp=150
  const restored=world({saved:validateSurvivor(legacy)})
  assert(restored.removeBuild(restored.structures[0]))
  assert.equal(restored.bag.wall,1)
  g.bag={wood:1}
  assert(submit(g,job(g,b,'mend')))
  assert.equal(b.hp,195)
  assert(g.removeBuild(b))
  assert.deepEqual(g.bag,{wall:1})
})
