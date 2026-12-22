import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {readWorldSave,saveWorld} from '../Elsewhere/src/saves.js'
import {advance,aimAt,flat,world} from './fixture.mjs'
import {SIZE,add,tile,facing,heading,sub} from '../src/geo.js'
import {appraise,priceContext} from '../src/appraisal.js'
import {takeNearby} from '../src/vicinity.js'
import {relayNote,remoteSignal,retune} from '../src/relay.js'

const atlas=new World('Unit')
const names={cell:'battery',fuse:'fuse'}
const secured=g=>g.records.filter(r=>r.text.startsWith('Restore the relay')).length
function start(){
  const g=world({testKit:false})
  g.readyAtSpawn()
  g.p=add(g.mission.cachePos,[1,0],1.5)
  return g
}
function take(g,id){
  assert.equal(takeNearby(g,g.mission.cache,id),1)
}
function atMast(g){
  const {tower,y}=g.mission
  g.p=add(tower,[-1,0],1.8)
  aimAt(g,tower,y+1.2)
  assert.equal(g.prompt?.action,'relay')
}
function travel(g,i){
  const p=[SIZE*i,0]
  g.relocate({p,centre:p,town:i?'East Bank':'Field'})
  g.integrate(flat(i))
  g.readyAtSpawn(false,true)
}
async function reopen(g){
  const native=await saveWorld(atlas,{progress:g.snapshot()})
  const {progress}=await readWorldSave(native)
  const copy=world({saved:progress},flat(...progress.p.map(tile)))
  copy.readyAtSpawn(true)
  return copy
}

for(const phase of [0,1])for(const id of ['fuse','cell'])for(const store of [false,true]){
  test('phase '+phase+' · '+(store?'stow':'drop')+' and retrieve a '+names[id]+' after save and travel',async()=>{
    let g=start()
    const other=id==='cell'?'fuse':'cell'
    take(g,id)
    if(phase)take(g,other)
    assert.equal(g.mission.phase,phase)
    const p=g.p.slice()
    let source
    if(store){
      assert(g.give('stash')&&g.use('stash'))
      source=g.structures.at(-1)
      assert.equal(g.transfer(source,id,1,true),1)
    }else{
      assert(g.drop(id))
      source=g.drops.at(-1)
    }
    assert.equal(g.mission.phase,0)
    assert.equal(g.bag[id],undefined)
    const target=g.objective()
    assert.deepEqual(target.p,phase?g.mission.tower:g.mission.cachePos)
    assert.match(target.title,new RegExp(names[phase?id:other]))
    assert.match(target.hint,phase?/mast/i:new RegExp(names[id]))
    assert.match(relayNote(g),store?/Storage crate/:/Dropped supplies/)
    const left=structuredClone(g.cache[g.mission.cache])
    travel(g,48000)
    assert.deepEqual(remoteSignal(g),{p:target.p,retune:true})
    g=await reopen(g)
    travel(g,0)
    g.p=p
    assert.deepEqual(g.objective(),target)
    assert.equal(g.cache[source.id][id],1)
    assert.equal(takeNearby(g,source.id,id),1)
    assert.equal(takeNearby(g,source.id,id),0)
    assert.deepEqual(g.cache[g.mission.cache],left)
    if(!phase)take(g,other)
    assert.equal(g.mission.phase,1)
    assert.equal(secured(g),1)
    assert.equal(g.stats.searched,1)
    assert(!g.mission.spares)
  })
}

for(const phase of [0,1]){
  test('phase '+phase+' · a spent torch battery can be replaced at the mast exactly once',async()=>{
    let g=start()
    take(g,'cell')
    if(phase)take(g,'fuse')
    assert(g.use('cell'))
    assert.equal(g.mission.phase,0)
    if(!phase){
      assert.match(g.objective().title,/fuse/)
      assert.match(g.objective().hint,/battery/)
      assert.deepEqual(g.objective().p,g.mission.cachePos)
      const p=g.p
      atMast(g)
      g.interact()
      assert.equal(g.mission.phase,0)
      assert(!g.mission.spares)
      g.p=p
      take(g,'fuse')
    }
    assert.match(g.objective().title,/battery/)
    assert.doesNotMatch(g.objective().title,/fuse/)
    assert.deepEqual(g.objective().p,g.mission.tower)
    const bag=structuredClone(g.bag),cache=structuredClone(g.cache)
    g=await reopen(g)
    atMast(g)
    assert.match(g.prompt.label,/service panel/)
    g.interact()
    assert.deepEqual(g.bag,bag)
    assert.deepEqual(g.cache,cache)
    assert.deepEqual(g.mission.spares,{cell:true})
    assert.equal(g.mission.phase,1)
    assert.equal(secured(g),1)
    assert.notEqual(appraise(g,'cell',priceContext(g)).tone,'need')
    assert.match(g.prompt.label,/start broadcast/)
    g=await reopen(g)
    assert.equal(g.mission.phase,1)
    assert.deepEqual(g.mission.spares,{cell:true})
    atMast(g)
    g.interact()
    assert.equal(g.mission.phase,2)
    assert(!g.bag.fuse&&!g.bag.cell&&!g.mission.spares)
    const count=g.enemies.length
    assert(count>0)
    g.interact()
    assert.equal(g.enemies.length,count)
    g.mission.timer=.05
    advance(g,.12)
    assert.equal(g.mission.phase,3)
    g.interact()
    g.interact()
    assert.equal(g.mission.phase,4)
    assert.equal(g.drops.filter(d=>g.cache[d.id]?.serum).length,1)
    assert.equal(secured(g),1)
  })
}

test('retuning leaves searched loot, dropped parts and panel spares at the old site',async()=>{
  let g=start()
  take(g,'cell')
  take(g,'fuse')
  assert(g.use('cell'))
  atMast(g)
  g.interact()
  assert.deepEqual(g.mission.spares,{cell:true})
  assert(g.drop('fuse'))
  assert.match(g.objective().title,/fuse/)
  assert.doesNotMatch(g.objective().title,/battery/)
  const cache=structuredClone(g.cache)
  travel(g,48000)
  assert(retune(g))
  assert(!g.mission.spares)
  assert(!Object.hasOwn(g.mission,'cache'))
  g=await reopen(g)
  assert.deepEqual(g.cache,cache)
  assert.deepEqual(g.objective().p,g.mission.tower)
  assert.match(g.objective().title,/fuse and a battery/)
  assert.doesNotMatch(relayNote(g),/Dropped supplies/)
  atMast(g)
  g.interact()
  assert.deepEqual(g.mission.spares,{cell:true,fuse:true})
  assert.equal(secured(g),1)
  g.interact()
  assert.equal(g.mission.phase,2)
  assert.deepEqual(g.cache,cache)
  assert(!g.bag.cell&&!g.bag.fuse)
  assert.equal(g.stats.searched,1)
})

test('an older install objective with a lost fuse recovers without consuming a later replacement',async()=>{
  let g=start()
  take(g,'fuse')
  take(g,'cell')
  // Simulate a save made before missing parts put the objective back into
  // collection. Only installation consumes a fuse in ordinary play.
  const old=structuredClone(g.snapshot())
  delete old.bag.fuse
  delete old.mission.secured
  Object.assign(old.mission,{cache:undefined,cachePos:undefined,cacheName:undefined,claimed:true})
  g=world({saved:old})
  g.readyAtSpawn(true)
  assert.equal(g.mission.phase,0)
  assert.match(g.objective().title,/fuse/)
  g=await reopen(g)
  atMast(g)
  g.interact()
  assert.deepEqual(g.mission.spares,{fuse:true})
  assert(g.give('parts')&&g.give('wire')&&g.craft('fuse'))
  g.interact()
  assert.equal(g.mission.phase,2)
  assert.equal(g.bag.fuse,1)
  assert(!g.bag.cell)
  assert.equal(secured(g),1)
})

test('making a radio, recovering a vehicle battery and moving the last fuse update the same plan',async()=>{
  let g=start()
  take(g,'fuse')
  take(g,'cell')
  assert(g.give('wire')&&g.give('parts',2)&&g.craft('radio'))
  assert.equal(g.mission.phase,0)
  assert.match(g.objective().title,/battery/)
  const car=Object.values(g.vehicles)[0]
  g.p=add(car.p,[1,0],1.9)
  const boot=g.boot()
  assert(boot)
  assert(g.give('cell'))
  g.checkMission()
  assert.equal(g.transfer(boot,'cell',1,true),1)
  assert.match(relayNote(g),/Battery · Car boot/)
  g=await reopen(g)
  assert.equal(g.transfer(g.boot(),'cell'),1)
  assert.equal(g.mission.phase,1)
  const marker=g.marker=[3,4]
  assert(g.drop('fuse'))
  assert.deepEqual(g.marker,marker)
  assert.match(g.objective().title,/fuse/)
  assert.doesNotMatch(relayNote(g),/Car boot/)
  assert.equal(secured(g),1)
})

test('a sealed cabinet is skipped and only the mast itself is ignored when checking line of sight',()=>{
  const t=flat(0,0,[{a:[0,-8],b:[0,-8],h:3,y:0,r:.56}])
  t.containers.push(
    {id:'sealed',kind:'parts',name:'Cabinet',p:[0,-8],y:.7},
    {id:'open',kind:'clothes',name:'Luggage',p:[0,-16],y:.4})
  const g=world({},t)
  g.readyAtSpawn()
  assert.equal(g.mission.cache,'open')
  g.p=[0,-14.4]
  take(g,'fuse')
  take(g,'cell')
  assert(g.use('cell'))
  atMast(g)
  const [x,z]=g.mission.tower
  g.space.index(t,[{a:[x-1.3,z-2],b:[x-1.3,z+2],h:3,y:0,r:.06}])
  g.interact()
  assert.notEqual(g.prompt?.action,'relay')
  assert.equal(g.mission.phase,0)
  assert(!g.mission.spares)
})

test('the reward stays within reach and outside the mast on every side of the relay',()=>{
  let answered=0
  for(const radius of [1.31,1.53,1.9,1.99,2.06,2.7,3.29])for(let i=0;i<16;i++){
    const g=world({testKit:false})
    g.readyAtSpawn()
    const m=g.mission
    m.phase=3
    g.p=add(m.tower,facing(i*Math.PI/8),radius)
    g.y=g.space.ground(g.p)
    if(g.space.solid(g.p,g.y,.33))continue
    g.yaw=heading(sub(m.tower,g.p))
    aimAt(g,m.tower,m.y+1)
    assert.equal(g.prompt?.action,'relay')
    g.interact()
    assert.equal(m.phase,4)
    const reward=g.drops.at(-1)
    assert(!g.space.solid(reward.p,reward.y,.17),'inside the mast at '+radius+' m, approach '+i)
    assert.equal(takeNearby(g,reward.id,'kit'),1)
    const count=g.drops.length
    g.activateRelay()
    assert.equal(g.drops.length,count)
    answered++
  }
  assert(answered>=90)
})

test('a live broadcast has one ticking clock and no usable tuning action until an answer',()=>{
  const g=start()
  g.rules.population=0
  take(g,'fuse');take(g,'cell');atMast(g)
  assert.match(g.prompt.label,/start broadcast/)
  g.interact()
  assert.equal(g.mission.phase,2)
  assert.ok(!g.interactionChoices.some(choice=>choice.action==='relay'))
  const messages=g.messages.slice()
  g.activateRelay()
  assert.deepEqual(g.messages,messages)
  const step=(d,inside)=>{
    g.p=add(g.mission.tower,[1,0],d)
    const before=g.mission.timer,goal=g.objective()
    assert.equal(goal.metres,Math.floor(d))
    assert.match(goal.hint,/40 m/)
    assert.equal(goal.hint.includes('Paused'),!inside)
    advance(g,.2)
    assert.equal(g.mission.timer<before,inside)
  }
  step(36,true)
  step(40.95,true)
  step(41,false)
  step(44,false)
  step(39,true)
  g.mission.timer=.15
  advance(g,.2)
  atMast(g)
  assert.equal(g.prompt.label,'Answer the broadcast')
  g.interact()
  assert.equal(g.mission.phase,4)
})
