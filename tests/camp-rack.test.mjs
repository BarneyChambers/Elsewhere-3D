import test from 'node:test'
import assert from 'node:assert/strict'
import {world} from './fixture.mjs'
import {items,recipeFor} from '../src/items.js'
import {campHint,packingReason} from '../src/camp-contact.js'
import {workOrders,campWork} from '../src/camp/work.js'
import {rackDishes,rackLeft,rackMinutes,validRack} from '../src/camp/rack-time.js'
import {rackMark,rackBatch} from '../src/camp/rack-model.js'
import {campPanel} from '../src/camp/panel.js'
import {liftQuote} from '../src/camp/handling.js'
import {harvestTime} from '../src/fieldwork.js'
import {STRIDE} from '../src/mesh.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {action,menuAction} from '../src/server-actions.js'
import {applyFrame,makeFrame} from '../src/server-frame.js'

const wire=o=>JSON.parse(JSON.stringify(o))
function camp(bag={}){
  const g=world({mode:'survival',testKit:false})
  g.readyAtSpawn(false)
  g.p=[0,0];g.y=0;g.enemies=[];g.equip={};g.bag=bag
  g.clock=3300
  for(const [n,kind] of ['fire','stash','plot'].entries()){
    g.camYaw=n*2*Math.PI/3
    assert.ok(g.build(kind))
  }
  const [s,b,p]=g.structures
  return {g,s,b,p}
}
const jobs=({g,s})=>workOrders(g,s)
const find=(q,id,n=1)=>jobs(q).find(o=>o.task==='dry'&&o.id===id&&o.n===n)?.key
const job=(q,k,crate=false)=>jobs(q).find(o=>o.task===k&&!!o.crate===crate)?.key
const save=g=>validateSurvivor(wire(g.snapshot()))
const serve=(q,task,crate)=>campWork(q.g,job(q,task,crate))

test('one or two trays match the actual cooking recipes and cash out once, after the last minute',()=>{
  assert.equal(rackDishes.length,13)
  for(const id of rackDishes)for(const n of [1,2]){
    const r=recipeFor(id)
    assert.ok(r.fire&&r.n===1&&!items[id].perish&&r.skill==='cook')
    const q=camp(),{g,s}=q
    for(const [k,v] of Object.entries(r.cost))assert.ok(g.give(k,v*n))
    const k=find(q,id,n)
    const clock=g.clock
    assert.ok(campWork(g,k),id)
    assert.equal(g.clock,clock)
    assert.deepEqual(g.bag,{})
    assert.ok(validRack(s))
    assert.equal(campWork(g,k),false)
    assert.equal(job(q,'rack'),undefined)
    assert.equal(g.stats.crafted,0)
    assert.equal(s.rack.end,g.clock+rackMinutes(id,n))
    assert.ok(g.advance(rackLeft(g,s)-.25))
    assert.equal(job(q,'rack'),undefined)
    assert.ok(g.advance(.25))
    const take=job(q,'rack')
    assert.ok(campWork(g,take))
    assert.equal(campWork(g,take),false)
    assert.equal(g.bag[id],n)
    assert.equal(g.stats.crafted,n)
    assert.equal(g.prepared[id],n)
    assert.ok(!s.rack)
  }
})

test('quenching, saving, relighting and a cold pickup preserve only active minutes',()=>{
  for(const byHand of [true,false]){
    const q=camp({apple:2,water:1,wood:1}),{g,s}=q
    g.perishable.apple=g.clock+2
    assert.ok(campWork(g,find(q,'appleLoops')))
    const alive=rackMark(g,s)
    const age=31.75
    g.advance(age)
    const remaining=rackLeft(g,s)
    assert.equal(remaining,90-age)
    assert.match(packingReason(g,s),/rack/)
    assert.match(liftQuote(g,s).reason,/rack/)
    assert.ok(serve(q,'quenchwater'))
    assert.match(campHint(g,s),/paused/)
    assert(!g.removeBuild(s))
    g.advance(500)
    assert.equal(rackLeft(g,s),remaining)
    assert.equal(rackMark(g,s),alive)
    const snapshot=save(g)
    const h=world({mode:'survival',testKit:false,saved:snapshot})
    h.readyAtSpawn(true)
    const fire=h.structures[0]
    assert.equal(rackLeft(h,fire),remaining)
    if(byHand)h.useBuild(fire)
    else assert.ok(serve({g:h,s:fire},'light'))
    assert.equal(fire.until,h.clock+420)
    assert.equal(fire.rack.end,h.clock+remaining)
    h.advance(441)
    assert.ok(!h.atFire)
    assert.equal(rackMark(h,fire),alive+16)
    assert.match(campHint(h,fire),/Collect/)
    assert.ok(serve({g:h,s:fire},'rack'))
    assert.equal(h.bag.appleLoops,1)
    assert.equal(h.bag.wood,undefined)
    assert.ok(h.removeBuild(fire))
  }
})

test('a complete garden harvest keeps seeds, spares and the clock atomic at capacity',()=>{
  const q=camp({radio:119}),{g,p,s}=q
  p.greens=4;p.growHours=18;p.created-=1110;p.ripe=true
  assert.ok(harvestTime(p)<=g.clock)
  const first=find(q,'leafCrisps')
  const two=find(q,'leafCrisps',2)
  const old=wire(p)
  assert.equal(campWork(g,first),false)
  assert.deepEqual(wire(p),old)
  assert.ok(!s.rack)
  assert.ok(campWork(g,two))
  assert.deepEqual(g.bag,{radio:119,seed:2})
  assert.equal(p.created,g.clock)
  assert(!p.ripe)
  g.advance(120)
  assert.equal(serve(q,'rack'),false)
  assert(s.rack)
  assert(serve(q,'rack',true))
  assert.deepEqual(g.cache[q.b.id],{leafCrisps:2})
  assert(!campWork(g,two))
  save(g)
})

test('the crate can split old and young portions without exposing or consuming reserved pack supplies',()=>{
  const q=camp({radio:120}),{g,b}=q
  g.cache[b.id]={apple:5}
  g.storedExpiry[b.id]={apple:[[g.clock+2,1],[g.clock+11,1],[g.clock+68,3]]}
  const old=find(q,'appleLoops')
  g.advance(3)
  const current=find(q,'appleLoops')
  assert.notEqual(old,current)
  assert.equal(g.cache[b.id].apple,5)
  assert(!campWork(g,old))
  assert.ok(campWork(g,current))
  assert.deepEqual(g.cache[b.id],{spoiled:1,apple:2})
  assert.deepEqual(g.storedExpiry[b.id],{apple:g.clock+65})
  g.advance(91)
  assert.ok(serve(q,'rack',true))
  assert.deepEqual(g.cache[b.id],{spoiled:3,appleLoops:1})
  assert.equal(g.storedExpiry[b.id],undefined)
  assert.deepEqual(g.bag,{radio:120})
  save(g)
})

test('stale intent, blocked sources, exhausted fuel and untrusted fields never grant a meal',()=>{
  const q=camp(),{g,b,s}=q
  g.cache[b.id]={freshfish:1,herbs:1}
  g.storedExpiry[b.id]={freshfish:g.clock+48}
  const k=find(q,'driedfish')
  const p=b.p
  b.p=[3.52,0]
  assert(!campWork(g,k))
  b.p=p
  b.y=2
  assert(!campWork(g,k))
  b.y=0
  s.until=g.clock+15
  assert.ok(jobs(q).some(w=>w.reason==='Add timber first'))
  assert(!campWork(g,find(q,'driedfish')))
  assert.equal(g.cache[b.id].freshfish,1)
  g.give('wood')
  assert(serve(q,'feed'))
  assert(campWork(g,find(q,'driedfish')))
  const snapshot=save(g)
  for(const change of [{n:0},{n:1.5},{n:3},{id:'vaultRation'},{id:'__proto__'},{end:-20},{end:s.until+800},{loot:1}]){
    const bad=wire(snapshot)
    Object.assign(bad.structures[0].rack,change)
    assert.throws(()=>validateSurvivor(bad),/rack/)
    const frame=wire(makeFrame(g))
    Object.assign(frame.structures.find(f=>f.id===s.id).rack,change)
    assert.throws(()=>applyFrame(g,frame,{}),/Invalid actor/)
  }
})

test('a mixed tray binds each used batch and only charges fresh portions after a shared clock change',()=>{
  const q=camp({pear:3}),{g}=q,t=g.clock
  g.perishable.pear=[[t+10,1],[t+20,1],[t+30,1]]
  const pending=find(q,'pearCrisps')
  assert(pending)
  g.perishable.pear[1][0]=t+25
  assert.equal(campWork(g,pending),false)
  assert.equal(g.bag.pear,3)
  g.clock+=10
  const revised=find(q,'pearCrisps')
  assert(revised)
  assert.deepEqual(g.bag,{pear:3})
  assert(campWork(g,revised))
  assert.deepEqual(g.bag,{spoiled:1})
  assert.equal(g.perishable.pear,undefined)
})

test('a dedicated cook can load from shared storage and claim once into a crowded crate',()=>{
  const server=camp({radio:120}),{g,b}=server
  g.cache[b.id]={pear:2}
  g.storedExpiry[b.id]={pear:g.clock+500}
  const h=world({mode:'survival',testKit:false})
  h.readyAtSpawn(false);h.serverReplica=true
  const tx={},rx={},sync=()=>assert.ok(applyFrame(h,wire(makeFrame(g,tx)),rx))
  sync()
  const client=()=>({g:h,s:h.structures.find(s=>s.type==='fire')})
  const cmd=menuAction('campWork',find(client(),'pearCrisps'))
  assert.ok(action(g,cmd))
  assert(!action(g,cmd))
  sync()
  assert.equal(client().s.rack.id,'pearCrisps')
  assert.equal(h.cache[b.id].pear,undefined)
  assert.match(campPanel({data:{campView:'bench',campItem:client().s.id}},h),/Drying rack/)
  g.advance(100)
  sync()
  const code=job(client(),'rack',true)
  assert.ok(code)
  assert(!campWork(h,code))
  assert(action(g,menuAction('campWork',code)))
  assert(!action(g,menuAction('campWork',code)))
  sync()
  assert.deepEqual(h.cache[b.id],{pearCrisps:1})
  assert.equal(client().s.rack,undefined)
})

test('every food and load stays inside the hearth and has distinct ready and drying meshes',()=>{
  for(const id of rackDishes)for(const n of [1,2]){
    const g={p:[0,0],clock:0},s={p:[1,0],until:250,rack:{id,n,end:150}}
    const now=rackMark(g,s),later=rackMark({...g,clock:258},s)
    assert.equal(rackMark({...g,p:[39,0]},s),undefined)
    const fresh=rackBatch(now),dry=rackBatch(later)
    assert.notDeepEqual(fresh.data,dry.data)
    for(const {data,indices} of [fresh,dry]){
      assert(data.every(Number.isFinite))
      assert(indices.length>0&&indices.length<4200)
      for(let i=0;i<data.length;i+=STRIDE){
        assert(Math.abs(data[i])<.531&&Math.abs(data[i+2])<.531)
        assert(data[i+1]>=0&&data[i+1]<=.441)
      }
    }
  }
})
