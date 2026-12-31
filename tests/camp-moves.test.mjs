import test from 'node:test'
import assert from 'node:assert/strict'
import {world,flat,aimAt} from './fixture.mjs'
import {basis} from '../src/geo.js'
import {campRequest,confirmCamp,planCamp,refreshCamp} from '../src/camp-plan.js'
import {liftQuote,liftItem} from '../src/camp/handling.js'
import {campTag} from '../src/camp/state.js'
import {lightRadius} from '../src/camp-light.js'
import {gardenHint,plotAdvice,barrelAdvice} from '../src/camp/garden.js'
import {harvestTime,plotPrompt} from '../src/fieldwork.js'
import {action,menuAction,openSource} from '../src/server-actions.js'
import {makeFrame,applyFrame} from '../src/server-frame.js'
import {SharedState,validateGroup} from '../src/shared-state.js'
import {workOrders} from '../src/camp/work.js'
import {choiceIntent,choiceKey} from '../src/interaction-choice.js'
import {Game} from '../src/game.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {shelterAction} from '../src/shelter-care.js'

function camp(type,opts={}){
  const g=world({testKit:false,mode:'explore',...opts})
  g.readyAtSpawn()
  g.p=[0,0];g.y=0;g.camYaw=0;g.equip={};g.bag={[type]:1}
  g.enemies=[]
  assert(g.use(type))
  return [g,g.structures[0]]
}
const plan=(g,s,turn=0)=>planCamp(g,s.type,turn,campTag(g,s))
const wire=value=>JSON.parse(JSON.stringify(value))
const edge=s=>basis(s.p,s.u)(0,s.d*.5)

test('a loaded crate moves locally with its real mixed dates and dyed clothes, including save and reopen',()=>{
  const [g,s]=camp('stash')
  g.bag={apple:3,found_jeans:1}
  g.fabrics={found_jeans:{color:0x876533,pattern:'plain'}}
  g.perishable.apple=[[g.clock+15,1],[g.clock+300,2]]
  assert.equal(g.transfer(s,'apple',3,true),3)
  assert.equal(g.transfer(s,'found_jeans',1,true),1)
  assert(!g.removeBuild(s))
  const {cost,source}=liftQuote(g,s)
  assert.equal(liftItem(g,source),s)
  const before=structuredClone(g.snapshot()),bag=g.cache[s.id],expiry=g.storedExpiry[s.id],dye=g.storedFabrics[s.id]
  const stamina=g.stamina
  g.placement={source,type:'stash',turn:2}
  refreshCamp(g)
  const first=g.placement.plan
  assert.equal(first.reason,'')
  assert.deepEqual(g.snapshot(),before)
  assert(confirmCamp(g))
  assert(!confirmCamp(g))
  const moved=g.structures[0]
  assert.notEqual(moved,s)
  assert.equal(moved.id,s.id)
  assert.equal(moved.created,s.created)
  assert.deepEqual(moved.u,first.u)
  assert.equal(g.cache[s.id],bag)
  assert.equal(g.storedExpiry[s.id],expiry)
  assert.equal(g.storedFabrics[s.id],dye)
  assert.equal(g.stats.built,before.stats.built)
  assert.equal(g.serial,before.serial)
  assert.deepEqual(g.skills,before.skills)
  assert.equal(g.stamina,stamina-cost)
  assert.equal(g.transfer(s,'apple'),0)
  assert(!g.openLoot(s))
  assert(!g.removeBuild(s))
  assert(!liftItem(g,source))
  const saved=validateSurvivor(wire(g.snapshot()))
  const resumed=world({mode:'explore',saved})
  resumed.readyAtSpawn(true)
  assert.deepEqual(resumed.cache[s.id],bag)
  assert.deepEqual(resumed.storedFabrics[s.id],dye)
  assert.deepEqual(resumed.storedExpiry[s.id],expiry)
  assert.equal(resumed.transfer(resumed.structures[0],'apple'),1)
  assert.equal(resumed.perishable.apple,g.clock+15)
})

test('moves preserve the original equipment and never grant new health, fuel, XP, build serials or bottles',()=>{
  for(const type of ['wall','snare','bedroll','collector','fire','markerLamp','lantern','workLight','lightMast']){
    const [g,s]=camp(type)
    if(type==='collector')s.litres=6.97
    if(type==='fire')s.until=g.clock-1
    s.hp=34
    const skills=structuredClone(g.skills),before=g.stamina,serial=g.serial,stats=g.stats.built
    const quote=liftQuote(g,s)
    assert(quote.source,type)
    g.camYaw=.95
    const request=campRequest(plan(g,s,4))
    assert(action(g,wire(request)),type)
    assert(!action(g,request))
    const moved=g.structures[0]
    assert.deepEqual(moved,{...s,p:request.point,u:request.axis})
    assert.deepEqual(g.skills,skills)
    assert.equal(g.stamina,before-quote.cost)
    assert.equal(g.stats.built,stats)
    assert.equal(g.serial,serial)
    assert.equal(g.bag[type],undefined)
    if(moved.h>.33){
      assert.equal(g.space.solid(edge(s),0,.1),false)
      assert.equal(g.space.solid(edge(moved),0,.1),true)
    }
    validateSurvivor(wire(g.snapshot()))
  }
})

test('moving even a blocked cold hearth never advertises a fire’s light or spawn protection',()=>{
  const [g,s]=camp('fire',{mode:'survival'})
  assert.equal(lightRadius(planCamp(g,'fire').kit),8)
  s.until=g.clock
  const source=campTag(g,s)
  for(const turn of [0,1]){
    const preview=planCamp(g,'fire',turn,source)
    assert.equal(preview.kit,'coldFire')
    assert.equal(lightRadius(preview.kit),0)
    assert.equal(!!preview.reason,!turn)
  }
  s.until+=420
  const changed=planCamp(g,'fire',1,source)
  assert(changed.reason)
  assert.equal(changed.kit,'coldFire')
})

test('a captured target stays in place if the source changes, the bag is too heavy or hands leave reach',()=>{
  const [g,s]=camp('stash')
  g.camYaw=.8
  const request=campRequest(plan(g,s))
  const stamina=g.stamina
  g.cache[s.id].wood=1
  assert(!action(g,request))
  g.cache[s.id].wood=310
  assert.match(liftQuote(g,s).reason,/kg/)
  assert.match(plan(g,s).reason,/kg/)
  g.cache[s.id]={}
  g.stamina=1
  assert(!action(g,request))
  assert.equal(g.stamina,1)
  g.stamina=stamina
  g.p=[20,8]
  assert(!action(g,request))
  assert.match(plan(g,s).reason,/beside/)
  g.p=[0,0]
  for(const change of [{cmd:'place'},{source:null},{source:undefined},{source:s.id},{k:'wall'},
    {point:[25,9]},{turn:-1},{axis:[NaN,0]},{height:2},{target:'gate'}]){
    assert(!action(g,{...request,...change}),JSON.stringify(change))
  }
  assert.equal(g.structures[0],s)
  assert.equal(g.stamina,stamina)
})

test('a moved object must stay on a clear route with a free footprint on both ends',()=>{
  const [g,s]=camp('collector')
  g.camYaw=Math.PI
  assert.match(plan(g,s).reason,/3 m/)
  g.camYaw=Math.PI/2
  const spot=plan(g,s)
  assert.equal(spot.reason,'')
  const request=campRequest(spot)
  for(const point of [spot.p,s.p]){
    g.partner={p:point,y:0}
    assert(!action(g,request))
    g.partner.y=3.1
    assert.equal(plan(g,s).reason,'')
    g.partner=null
    g.enemies=[{p:point,hp:100,floorY:0}]
    assert(!action(g,request))
    g.enemies[0].hp=0
    assert.equal(plan(g,s).reason,'')
  }
  const cast=g.space.cast.bind(g.space)
  g.space.cast=(p,...args)=>p[1]<-2?.1:cast(p,...args)
  assert.match(plan(g,s).reason,/path/)
  g.space.cast=cast
  g.space.ground=p=>p[0]>1.55?.55:0
  assert.match(plan(g,s).reason,/level/)
  g.space.ground=()=>0
  g.space.water=p=>p[0]>.8&&p[0]<1.25
  assert.match(plan(g,s).reason,/dry/)
  assert.equal(g.structures[0],s)
})

test('a mat cannot be lifted or landed beneath a nearby foot inside its trigger radius',()=>{
  const [g,s]=camp('snare')
  g.camYaw=1.12
  const next=plan(g,s)
  assert(!next.reason)
  const request=campRequest(next)
  for(const point of [s.p,next.p]){
    g.enemies=[{p:[point[0]+1.15,point[1]],hp:88,y:0}]
    assert(!action(g,request))
    assert.equal(g.structures[0],s)
    g.enemies[0].y=3.1
    assert.equal(plan(g,s).reason,'')
  }
})

test('a stale pack key cannot recover a rotated crate or drain a fresh catch, even at the same address',()=>{
  for(const type of ['stash','collector','fire','bedroll']){
    const [g,s]=camp(type)
    if(type==='fire')s.until=g.clock
    aimAt(g,s.p,s.h*.55)
    const shown=choiceIntent(g)
    assert.equal(choiceKey(g.prompt),choiceKey({...g.prompt,label:'Shift+Q'}))
    assert(action(g,campRequest(plan(g,s,2))))
    assert(!g.interact(true,shown))
    const rotated=choiceIntent(g)
    assert.notEqual(rotated,shown)
    const [item]=g.structures
    if(type==='collector'){
      item.litres=.05
      assert(!g.interact(true,rotated))
      assert.equal(item.litres,.05)
    }
    assert(g.interact(true,choiceIntent(g))!==false)
    assert.equal(g.structures.length,0)
    assert.equal(g.bag[type==='fire'?'coldFire':type],1)
  }
})

test('working plots, hot fires and shelter anchors are fixed. Barricades leaving a watch unbind cleanly',()=>{
  for(const type of ['plot','fire']){
    const [g,s]=camp(type)
    assert(!liftQuote(g,s).source)
    assert(!campRequest(plan(g,s,4)))
  }
  const [g,bed]=camp('bedroll',{mode:'survival'})
  g.p=[0,1.1];g.camYaw=Math.PI
  assert(g.build('wall'))
  const wall=g.structures[1]
  g.p=[0,0]
  assert(shelterAction(g,'claim'))
  assert(!liftQuote(g,bed).source)
  assert(!campRequest(plan(g,bed,5)))
  assert.deepEqual(g.shelter[0].walls,[wall.id])
  g.p=[1.7,2]
  const request=campRequest(plan(g,wall))
  assert(request)
  assert(action(g,request))
  assert.deepEqual(g.shelter[0].walls,[])
  validateSurvivor(wire(g.snapshot()))
})

test('the irrigation preview counts actual dry beds, reports a lost link and matches the resumed harvest clock',()=>{
  const [g,plot]=camp('plot')
  g.camYaw=1.34
  const spot=planCamp(g,'collector')
  assert.match(gardenHint(g,spot),/Reaches 1 dry plot/)
  assert(g.build('collector'))
  let barrel=g.structures[1]
  assert.match(plotAdvice(g,plot),/Wait for it/)
  barrel.litres=1.3
  assert.match(plotPrompt(g,plot),/Water from barrel/)
  assert.match(barrelAdvice(g,barrel),/reaches 1 dry plot/)
  g.bag={compost:1}
  assert.match(plotAdvice(g,plot),/Stow compost/)
  g.bag={}
  assert.equal(gardenHint(g,plan(g,barrel,2)),'')
  g.camYaw=2.72
  const away=plan(g,barrel)
  assert.match(gardenHint(g,away),/Loses reach of 1 plot/)
  assert(action(g,campRequest(away)))
  assert.doesNotMatch(plotPrompt(g,plot),/Water from barrel/)
  assert.equal(barrelAdvice(g,g.structures[1]),'')
  g.camYaw=1.34
  const close=plan(g,g.structures[1])
  assert.match(gardenHint(g,close),/Reaches 1 dry plot/)
  assert(action(g,campRequest(close)))
  const saved=validateSurvivor(wire(g.snapshot())),h=world({saved})
  h.readyAtSpawn(true)
  const bed=h.structures[0]
  barrel=h.structures[1]
  const original=harvestTime(bed)
  h.useBuild(bed)
  h.useBuild(bed)
  assert.equal(harvestTime(bed),original-180)
  assert.equal(barrel.litres,1.3-1)
  assert.equal(barrelAdvice(h,barrel),'')
  assert.match(plotAdvice(h,bed),/Already watered/)
})

test('a preview never promises irrigation through a wall, on another floor, or to fruit trees or ripe beds',()=>{
  const [g,barrel]=camp('collector')
  g.camYaw=1.33
  const preview=planCamp(g,'plot')
  assert.match(gardenHint(g,preview),/Barrel in reach/)
  barrel.litres=1
  assert.match(gardenHint(g,preview),/Barrel ready/)
  assert.equal(gardenHint(g,{...preview,reason:'blocked'}),'')
  assert(g.build('plot'))
  const bed=g.structures[1]
  for(const replacement of [{pear:true},{watered:true},{y:1.55},{created:g.clock-24*60}]){
    g.structures[1]={...bed,...replacement}
    assert.equal(barrelAdvice(g,barrel),'')
  }
  g.structures[1]=bed
  g.space.cast=()=>.91
  assert.equal(gardenHint(g,preview),'')
  assert.equal(barrelAdvice(g,barrel),'')
  assert.doesNotMatch(plotPrompt(g,bed),/Water from barrel/)
})

const settings={seed:'Unit',mode:'explore',nonce:17}
function player(state,role){
  const g=new Game({seed:settings.seed,town:'Field',p:[0,0],centre:[0,0],yaw:0},settings)
  state.bind(role,g)
  g.integrate(flat())
  g.readyAtSpawn()
  g.p=[0,0];g.y=0;g.camYaw=0;g.bag={};g.equip={};g.enemies=[];g.partner=null
  return g
}

test('the host arbitrates occupied landings, competing moves and a live loot menu, then replicates one crate',()=>{
  const state=new SharedState(settings),a=player(state,'host'),b=player(state,'guest')
  assert(a.build('stash'))
  const s=a.structures[0]
  a.cache[s.id]={water:2}
  state.sync()
  action(b,{cmd:'pack',kind:'bind',k:'water',index:0})
  b.openLoot(s)
  assert.equal(openSource(b),s)
  a.camYaw=.95
  const next=plan(a,s)
  assert.equal(next.reason,'')
  b.p=next.p.slice()
  assert(!action(a,campRequest(next)))
  b.p=[0,0];b.camYaw=-.95
  const competing=campRequest(plan(b,s))
  assert(competing)
  const remote=world({mode:'explore',testKit:false})
  remote.readyAtSpawn()
  remote.serverReplica=true
  assert(applyFrame(remote,wire(makeFrame(a))))
  const item=remote.structures[0]
  remote.camYaw=a.camYaw
  remote.placement={source:liftQuote(remote,item).source,type:'stash',turn:0}
  refreshCamp(remote)
  const sent=[]
  const online={dedicated:true,command:m=>{sent.push(wire(m));return sent.length===2}}
  assert(!confirmCamp(remote,online))
  assert(confirmCamp(remote,online))
  assert.equal(remote.structures[0],item)
  assert.equal(a.structures[0],s)
  assert(action(a,sent[1]))
  assert(!action(a,sent[0]))
  assert(!action(b,competing))
  assert.equal(openSource(b),undefined)
  assert(!action(b,menuAction('take','water',s)))
  assert.equal(b.transfer(s,'water'),0)
  assert.deepEqual(b.cache[s.id],{water:2})
  state.sync()
  const [moved]=a.structures
  assert.equal(b.structures[0],moved)
  assert(!b.space.solid(edge(s),0,.1))
  assert(b.space.solid(edge(moved),0,.1))
  assert(applyFrame(remote,wire(makeFrame(a))))
  assert.equal(remote.structures.length,1)
  assert.deepEqual(remote.structures[0].p,moved.p)
  assert.deepEqual(remote.cache[moved.id],{water:2})
})

test('a late seat with lower skill repairs the rated shared wall, and earlier checkpoints remain valid',()=>{
  const state=new SharedState(settings),a=player(state,'host')
  a.skills.craft=800
  assert(a.build('wall'))
  const [s]=a.structures
  s.hp-=17
  a.camYaw=.87
  assert(action(a,campRequest(plan(a,s))))
  state.sync()
  const {personal,shared}=wire(state.checkpointGroup())
  validateGroup(settings,personal,shared)
  assert.equal(shared.structures[0].ratedHealth,195)
  assert.equal(shared.structures[0].hp,178)
  const changes=wire(shared)
  changes.structures[0].ratedHealth=178
  assert.throws(()=>validateGroup(settings,personal,changes))
  const old=wire(shared)
  delete old.structures[0].ratedHealth
  validateGroup(settings,personal,old)
  const restored=new SharedState(settings,wire(shared))
  const b=player(restored,'guest')
  b.skills.craft=0
  b.bag={wood:1}
  const [wall]=b.structures
  assert.equal(wall.ratedHealth,195)
  const order=workOrders(b,wall).find(j=>j.task==='mend')
  assert(action(b,menuAction('campWork',order.key)))
  assert.equal(wall.hp,195)
  assert.equal(b.bag.wood,undefined)
  assert(b.removeBuild(wall))
  assert.equal(b.bag.wall,1)
})
