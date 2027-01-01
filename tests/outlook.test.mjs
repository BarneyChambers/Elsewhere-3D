import test from 'node:test'
import assert from 'node:assert/strict'
import {fillPockets,flat,world} from './fixture.mjs'
import {outlookPanel,skipWarning} from '../src/outlook/panel.js'
import {project,packedFood,forecastKeys} from '../src/outlook/projection.js'
import {postAction,postDesk} from '../src/relief/work.js'
import {postPanel} from '../src/relief/panel.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {items} from '../src/items.js'
import {consumption} from '../src/climate.js'
import {sickLimit,illnessRecovery,infectionGrowth,feverLimit} from '../src/condition-guide.js'
import {activeDrains,damageAdvice} from '../src/damage-guide.js'

function start(settings={}){
  const tile=flat()
  tile.env={temperature:.17,moisture:.89,elevation:340,biome:'taiga'}
  const g=world({mode:'survival',testKit:false,...settings},tile)
  g.readyAtSpawn(!!settings.saved)
  g.p=[0,0];g.y=0
  return g
}
function compare(g,minutes,mode='here'){
  const before=structuredClone(g.snapshot())
  const cache=g.localWeather,record=structuredClone(g.messages)
  const plan=project(g,minutes,mode)
  assert.equal(g.localWeather,cache)
  assert.deepEqual(g.messages,record)
  assert.deepEqual(structuredClone(g.snapshot()),before)
  assert.ok(plan.rows.length>=2)
  if(mode==='outside')g.speed=2.45
  if(mode==='inside')g.room={id:'safe shelter'}
  const ok=g.advance(minutes)
  assert.equal(!plan.failed,ok)
  assert.equal(g.clock,plan.last.at)
  for(const k of forecastKeys)assert.equal(plan.last.values[k],g[k],k)
  return plan
}
test('a personal forecast ages insulation and crosses weather fronts with no changes to the active save',()=>{
  for(const mode of ['here','inside','outside'])for(const minutes of [7.8,60,402,720]){
    const g=start()
    g.clock=1399.125
    g.bag.coat=1;g.equip.body='coat';g.garments.coat={wet:84,dirt:64,wear:53}
    g.torch=true;g.warmth=86;g.health=90;g.water=41
    g.rain=.85;g.wet=.5;g.rules={...g.rules,needs:1.5}
    g.weatherFlow=[300,400]
    g.give('greens',2,g.clock-2875)
    compare(g,minutes,mode)
  }
})

test('the actual warmth source goes out in the projection and a cold ring gives no protection',()=>{
  const g=start()
  g.give('fire')
  assert(g.use('fire'))
  const s=g.structures[0]
  s.until=g.clock+13.25
  const result=compare(g,90)
  assert.equal(result.heat,s.until)
  assert(result.events.some(e=>e.key==='fire'&&e.at===s.until))
  assert(g.useBuild(s,true))
  assert(g.use('coldFire'))
  assert(!project(g,150).heat)
  assert(!g.atFire)
  assert.equal(project(g,90,'inside').last.values.warmth,Math.min(100,g.warmth+90*.27))
})

test('the last fraction of fuel heats and dries through its deadline, even on a long skip',()=>{
  const camp=left=>{
    const g=start()
    assert(g.give('fire'))
    assert(g.use('fire'))
    g.warmth=0;g.health=.1;g.water=g.food=40;g.rain=g.snow=0
    g.clock=650
    g.bag.coat=1;g.equip.body='coat';g.garments.coat={wet:50,dirt:0,wear:0}
    g.structures[0].until=g.clock+left
    return g
  }
  const full=camp(3)
  assert.equal(compare(full,3).damage,undefined)
  assert.equal(full.warmth,3*.27)
  assert.equal(full.garments.coat.wet,38)
  assert(!full.atFire)
  const skip=camp(2.25),split=camp(2.25)
  // The first fire runs out earlier than another one within reach.
  skip.structures.unshift({...skip.structures[0],id:'camp/spare',until:skip.clock+1})
  const plan=compare(skip,3)
  assert.equal(plan.heat,652.25)
  assert(split.advance(2.25))
  assert(split.advance(.75))
  for(const key of forecastKeys)assert.equal(skip[key],split[key],key)
  assert.deepEqual(skip.garments,split.garments)
})

test('one slice reports exact depletion, onset and a short illness even if later healing hides the loss',()=>{
  const g=start(),now=g.clock
  g.food=consumption.food*2.5;g.water=consumption.water*1.25
  const plan=compare(g,3,'inside')
  assert.deepEqual(plan.firstEmpty,{key:'water',at:now+1.25})
  assert.deepEqual(plan.damage,plan.firstEmpty)
  assert.deepEqual(plan.events,[{at:now+1.25,key:'water',harm:true},{at:now+2.5,key:'food'}])
  const f=start()
  f.infection=feverLimit-1.875*infectionGrowth
  const fever=compare(f,3)
  assert.equal(fever.damage.key,'infection')
  assert(Math.abs(fever.damage.at-now-1.875)<1e-8)
  const s=start()
  s.health=80;s.water=s.food=78;s.warmth=0;s.illness=sickLimit+.1*illnessRecovery
  const illness=compare(s,3,'inside')
  assert(s.health>80)
  assert.equal(illness.firstEmpty,undefined)
  assert.deepEqual(illness.damage,{at:now,key:'illness'})
  assert(Math.abs(illness.minimum-(80-.37*.71*.1))<1e-8)
})

test('food, dehydration, infection and illness stop at the real fatal fraction of a weather slice',()=>{
  for(const patch of [{food:.001},{water:.002},{bleed:1},{infection:99.89},{illness:95},{swimming:true,warmth:1}]){
    const g=start()
    Object.assign(g,{health:.47},patch)
    assert.match(skipWarning(g,60),/fatal/)
    const plan=compare(g,60)
    assert(plan.failed)
    assert.equal(plan.failed.at,g.clock)
    assert.equal(plan.failed.reason,g.deathCause)
    assert(plan.damage.at<plan.failed.at)
  }
})

test('a signed post warns before advancing time and the counter works with no pocket space',()=>{
  const g=start()
  const act=(action,id)=>postDesk(g).offers.find(w=>w.action===action&&(!id||w.id===id))
  assert(postAction(g,act('start').key))
  const signing=act('stores')
  g.health=.2;g.water=0
  const at=g.clock
  assert.match(postPanel(g,signing.key),/fatal.*Dehydration/)
  assert.equal(g.clock,at)
  g.health=88;g.water=10
  assert(postAction(g,signing.key))
  g.water=.004;g.bag={spoiled:45}
  fillPockets(g)
  const panel=outlookPanel(g,'here')
  assert.match(panel,/outlookStores/)
  assert.match(panel,/Spoiled × 45/)
  const first=project(g,180)
  assert(first.damage)
  const ticket=act('serve','water')
  assert(postAction(g,ticket.key))
  assert(!project(g,180).damage)
  assert.equal(g.bag.spoiled,45)
})

test('urgent advice excludes spoiled and dehydrating rations. The outlook offers an appropriate treatment',()=>{
  const g=start()
  g.food=0;g.water=3;g.warmth=95;g.actionBar.fill(null)
  g.bag={fish:1,berries:2,beans:1}
  g.perishable.berries=g.clock
  g.actionBar[0]='fish';g.actionBar[1]='berries'
  assert.equal(damageAdvice(g,'',activeDrains(g)).text,items.beans.name)
  const html=outlookPanel(g,'here')
  assert.match(html,/outlookPack:beans/)
  assert.doesNotMatch(html,/outlookPack:fish|outlookPack:berries/)
  assert.match(html,/Food reaches zero/)
  assert.equal(packedFood(g).spoiled,2)
  assert.equal(g.bag.berries,2)
  for(const [key,value,bag,id] of [
    ['bleed',3,{wrap:1,bandage:1},'bandage'],['illness',85,{travelDrops:1,tonic:1},'tonic'],
    ['infection',100,{salve:1,serum:1},'serum'],['warmth',0,{heatPouch:1,foilSheet:1},'foilSheet']
  ]){
    const h=start()
    h[key]=value;h.bag=bag
    if(key==='warmth')h.swimming=true
    assert(outlookPanel(h,'here').includes('outlookPack:'+id),key)
    assert.equal(h.bag[id],1)
  }
})

test('salt, oldest dates, ingredients, hot meals and unsafe provisions are counted separately',()=>{
  const g=start()
  g.bag={beans:1,fish:1,water:1,spoiled:4,dirty:2,freshfish:1,greens:3}
  g.perishable={greens:[[g.clock+35,1],[g.clock+2700,2]],freshfish:g.clock+46}
  const plan=packedFood(g)
  assert.deepEqual(plan.first,{id:'greens',at:g.clock+35,n:1,cook:false})
  assert.equal(plan.food,34+items.fish.food+3*items.greens.food)
  assert.equal(plan.water,38+4+items.fish.water+3*items.greens.water)
  assert.equal(plan.portions,6)
  assert.equal(plan.unsafe,3)
  assert.equal(plan.spoiled,4)
  assert.match(outlookPanel(g,'here'),/Garden greens × 1 will spoil/)
  assert(g.advance(38))
  assert.deepEqual(packedFood(g).first,{id:'freshfish',at:g.clock+8,n:1,cook:true})
})

test('the report is opt-in, save-neutral and disabled outside regular Survival',()=>{
  const g=start()
  const unchanged=structuredClone(g.snapshot())
  assert.match(outlookPanel(g,'outside'),/Walk unhurried/)
  assert.equal(skipWarning(g,5),'')
  assert.deepEqual(structuredClone(g.snapshot()),unchanged)
  validateSurvivor(unchanged)
  for(const m of [0,-1,NaN,Infinity,1441])assert.equal(project(g,m),undefined)
  assert.equal(project(g,720,'injected'),undefined)
  for(const part of [{mode:'explore'},{mode:'horde'},{trainTrip:{}},{flight:{}},{health:0},{benchmark:true}]){
    assert.equal(project(Object.assign(Object.create(g),part)),undefined)
  }
})
