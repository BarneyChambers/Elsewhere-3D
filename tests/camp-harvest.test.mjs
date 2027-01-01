import test from 'node:test'
import assert from 'node:assert/strict'
import {world} from './fixture.mjs'
import {harvestPlan,harvestTime,plotPrompt} from '../src/fieldwork.js'
import {cultivars,packetFor} from '../src/food/garden.js'
import {items} from '../src/items.js'
import {workOrders,campWork} from '../src/camp/work.js'
import {liftQuote} from '../src/camp/handling.js'
import {campPanel} from '../src/camp/panel.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {action,menuAction} from '../src/server-actions.js'
import {applyFrame,makeFrame} from '../src/server-frame.js'

const wire=o=>JSON.parse(JSON.stringify(o))
function garden(bag={},crop){
  const g=world({mode:'survival',testKit:false})
  g.readyAtSpawn(false)
  g.y=0;g.p=[0,0];g.camYaw=0;g.enemies=[]
  assert.ok(g.build('plot'))
  g.camYaw=Math.PI/2
  assert.ok(g.build('stash'))
  const [bed,store]=g.structures
  if(crop==='pear')bed.pear=true
  else if(crop)bed.crop=crop
  g.bag=bag
  g.clock=harvestTime(bed)
  bed.ripe=true
  return {g,bed,store}
}
const orders=({g,bed})=>workOrders(g,bed)
const key=(q,type='storeCrop')=>orders(q).find(job=>job.task===type)?.key
const save=g=>validateSurvivor(wire(g.snapshot()))

test('choose the exact barrel while carrying compost. A moved barrel or changed crop cancels the old job',()=>{
  const q=garden({compost:2}),{g,bed}=q
  g.clock=harvestTime(bed)-197.2;bed.ripe=false
  for(const turn of [-Math.PI/2,-.75*Math.PI]){
    g.camYaw=turn
    assert(g.build('collector'))
    g.structures.at(-1).litres=2.5
  }
  const [,,a,b]=g.structures
  const first=key(q,'compost')
  const water=orders(q).find(job=>job.barrel===b).key
  const panel=campPanel({data:{campView:'bench',campItem:bed.id}},g)
  assert.match(panel,/3 greens · 3 h 18 min left/)
  assert.match(panel,/1 compost · 198 min sooner/)
  assert.match(panel,/1 L from barrel № 3 · 180 min sooner/)
  assert.match(panel,/1 L from barrel № 4 · 180 min sooner/)
  const p=b.p
  b.p=[0,3]
  assert.equal(campWork(g,water),false)
  b.p=p
  b.litres=.9
  assert.equal(campWork(g,water),false)
  b.litres=2.5
  assert(action(g,menuAction('campWork',water)))
  assert.equal(a.litres,2.5)
  assert.equal(b.litres,1.5)
  assert.equal(g.bag.compost,2)
  assert.equal(campWork(g,water),false)
  assert.equal(campWork(g,first),false)
  assert.equal(orders(q).length,1)
  assert.match(orders(q)[0].label,/18 min sooner/)
  assert.ok(campWork(g,key(q,'compost')))
  assert.equal(g.bag.compost,1)
  assert(bed.ripe)
  assert(save(g).structures[0].watered)
  assert.equal(campWork(g,key(q,'pick')),true)
  assert.equal(g.bag.greens,3)
  assert.equal(bed.watered,false)
})

test('a closed crate quotes live portions, lifting effort and harvest capacity without aging the save',()=>{
  const q=garden(),{g,store}=q
  store.capacity=2.2
  g.cache[store.id]={freshfish:5}
  g.storedExpiry[store.id]={freshfish:[[g.clock-1,4],[g.clock+80,1]]}
  const before=wire(g.snapshot())
  const panel=campPanel({data:{campView:'bench',campItem:store.id}},g)
  assert.match(panel,/River fish × 1/)
  assert.match(panel,/Spoiled food × 4/)
  assert.match(panel,/1 expires in 1 h 20 min/)
  assert.match(panel,/2.83 kg with crate/)
  assert.equal(liftQuote(g,store).cost,5)
  const job=orders(q).find(job=>job.crate===store)
  assert.equal(job.reason,'')
  assert.deepEqual(wire(g.snapshot()),before)
  assert(campWork(g,job.key))
  assert.deepEqual(g.cache[store.id],{freshfish:1,spoiled:4,greens:3,seed:2})
  assert.equal(g.storedExpiry[store.id].freshfish,g.clock+80)
})

test('a partial stack may fit the produce but not the seeds. Quote the true shortfall and preserve the whole bed',()=>{
  const q=garden({radio:119,greens:1}),{g,bed}=q
  g.perishable.greens=g.clock+70
  assert.equal(harvestPlan(g,bed).blocked,'Free 1 slot')
  assert.match(plotPrompt(g,bed),/3 greens · Free 1 slot/)
  const before=wire(bed)
  assert.equal(g.useBuild(bed),false)
  assert.equal(campWork(g,key(q,'pick')),false)
  assert.match(g.messages.at(-1).text,/Free 1 slot/)
  assert.deepEqual(wire(bed),before)
  assert.deepEqual(g.bag,{radio:119,greens:1})
  assert.ok(g.give('radio',-1))
  assert.equal(harvestPlan(g,bed).blocked,'')
  const take=key(q,'pick')
  assert.ok(campWork(g,take))
  assert.equal(campWork(g,take),false)
  assert.deepEqual(g.bag,{radio:118,greens:4,seed:2})
  assert.deepEqual(g.perishable.greens,[[g.clock+70,1],[g.clock+items.greens.perish,3]])
  assert.equal(bed.ripe,false)
  assert.equal(orders(q).length,0)
})

test('plot advice reports both mass and pockets, accounts for survey size and never assumes a seed from winter pears',()=>{
  // 167.6 kg in 120 slots. The crop exceeds both limits.
  const q=garden({found_eodSuit:6,found_spaceSuit:2,found_medal:112},'pumpkin'),{g,bed}=q
  bed.greens=4;bed.growHours=18
  assert.ok(g.load<g.capacity)
  const plan=harvestPlan(g,bed)
  assert.match(plan.blocked,/slots \+ \d+\.\d\d kg/)
  assert.equal(plan.contents,'4 pumpkins + 1 seed packet')
  assert.deepEqual(plan.crop,{pumpkin:4,[packetFor('pumpkin')]:1})
  const {g:h,bed:pear}=garden({},'pear')
  assert.deepEqual(harvestPlan(h,pear).crop,{pear:3})
  assert.doesNotMatch(harvestPlan(h,pear).contents,/seed/)
})

test('a survivor with full pockets can store every packet variety, common crops and pears without touching the pack',()=>{
  for(const id of ['greens','tomato','pear',...Object.keys(cultivars)]){
    const q=garden({radio:120},id==='greens'?undefined:id),{g,bed,store}=q
    const start=g.clock,bag=wire(g.bag),at=g.skills.forage||0
    const request=key(q)
    assert.ok(request&&request.length<257)
    assert.ok(campWork(g,request))
    const crop=id==='pear'?{pear:3}:{[id]:3,...(cultivars[id]?{[packetFor(id)]:1}:{seed:2})}
    assert.deepEqual(g.cache[store.id],crop)
    assert.equal(g.storedExpiry[store.id][id],start+items[id].perish)
    assert.deepEqual(g.bag,bag)
    assert.equal(g.gesture.name,'Farm_Harvest')
    assert.equal(bed.created,start)
    assert.equal(bed.crop,undefined)
    assert.equal(g.skills.forage,at+4)
    assert.equal(campWork(g,request),false)
    const s=save(g)
    const h=world({mode:'survival',saved:s})
    assert.deepEqual(h.cache[store.id],crop)
    assert.deepEqual(h.storedExpiry[store.id],g.storedExpiry[store.id])
    assert.equal(h.structures[0].created,start)
    assert.equal(h.structures[0].ripe,false)
  }
})

test('earlier portions keep their dates through harvest, storage, an elapsed crop cycle and withdrawal',()=>{
  const q=garden(),{g,bed,store}=q
  assert.ok(g.give('greens',2,g.clock-items.greens.perish+10))
  assert.equal(g.transfer(store,'greens',2,true),2)
  const at=g.clock,job=key(q)
  assert.ok(campWork(g,job))
  const dates=g.storedExpiry[store.id]
  assert.deepEqual(dates.greens,[[at+10,2],[at+items.greens.perish,3]])
  g.clock+=11
  g.checkStorage(store.id)
  assert.equal(g.cache[store.id].spoiled,2)
  assert.equal(g.transfer(store,'greens',1),1)
  assert.equal(g.perishable.greens,at+items.greens.perish)
  g.clock=harvestTime(bed)
  assert.equal(campWork(g,job),false,'a delayed click cannot claim tomorrow’s crop')
  assert.ok(campWork(g,key(q)))
  assert.deepEqual(g.cache[store.id],{greens:5,seed:4,spoiled:2})
  assert.deepEqual(dates.greens,[[at+items.greens.perish,2],[g.clock+items.greens.perish,3]])
  save(g)
})

test('two crates, closed sight lines, floor changes, stale requests, loss of reach and a full destination stay distinct',()=>{
  const q=garden({radio:120}),{g,bed,store}=q
  g.camYaw=-Math.PI/2
  assert.ok(g.build('stash'))
  const other=g.structures[2]
  const hold=orders(q).find(w=>w.crate===store).key
  const panel=campPanel({data:{campView:'bench',campItem:bed.id}},g)
  assert.match(panel,/Harvest to crate · № 2/)
  assert.match(panel,/Harvest to crate · № 3/)
  const p=store.p,y=store.y,cast=g.space.cast
  const failed=()=>assert.equal(campWork(g,hold),false)
  store.p=[2.21,0];failed();store.p=p
  store.y+=2;failed();store.y=y
  g.space.cast=(a,y,b)=>b===store.p?0:1
  failed();g.space.cast=cast
  g.p=[-2,0];failed();g.p=[0,0]
  store.capacity=.01;failed();delete store.capacity
  assert.deepEqual(g.cache[store.id],{})
  assert.deepEqual(g.cache[other.id],{})
  assert.ok(bed.ripe)
  assert.ok(campWork(g,hold))
  assert.deepEqual(g.cache[store.id],{greens:3,seed:2})
  assert.deepEqual(g.cache[other.id],{})
})

test('one authority allocates the complete garden order and sends both the bed and fresh stock on the next frame',()=>{
  const q=garden({radio:120}),{g,store}=q
  const client=world({mode:'survival',testKit:false})
  client.readyAtSpawn(false);client.serverReplica=true
  const tx={},rx={},sync=()=>applyFrame(client,wire(makeFrame(g,tx)),rx)
  assert.ok(sync())
  const k=key({g:client,bed:client.structures.find(s=>s.type==='plot')})
  assert.equal(k,key(q))
  assert.equal(campWork(client,k),false)
  const packet=menuAction('campWork',k)
  assert.equal(action(g,packet),true)
  assert.equal(action(g,packet),false)
  assert.ok(sync())
  assert.deepEqual(client.cache[store.id],{greens:3,seed:2})
  assert.deepEqual(client.storedExpiry[store.id],g.storedExpiry[store.id])
  assert.equal(client.structures.find(s=>s.type==='plot').ripe,false)
})
