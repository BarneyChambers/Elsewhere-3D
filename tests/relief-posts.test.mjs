import test from 'node:test'
import assert from 'node:assert/strict'
import {aimAt,advance,flat,world} from './fixture.mjs'
import {tile,dist} from '../src/geo.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {checkpoint,restoreCheckpoint,applyShared} from '../src/coop-save.js'
import {applyFrame,makeFrame} from '../src/server-frame.js'
import {action,menuAction} from '../src/server-actions.js'
import {choiceKey} from '../src/interaction-choice.js'
import {mapPlaces} from '../src/map-places.js'
import {roomFor} from '../src/packing.js'
import {items,skills} from '../src/items.js'
import {postAction,postDesk,stockPost,dropPost} from '../src/relief/work.js'
import {validPostRun,day,opens,lastCard,stampWindow} from '../src/relief/book.js'
import {postSite,besidePost} from '../src/relief/posts.js'
import {postObjects} from '../src/relief/pennant.js'
import {postPanel} from '../src/relief/panel.js'
import {chartPosts} from '../src/relief/chart.js'
import {cashLimit,dispatch,stages,stock} from '../src/relief/dispatches.js'

const wire=o=>JSON.parse(JSON.stringify(o))
function game(saved){
  const g=world({mode:'survival',testKit:false,saved})
  g.readyAtSpawn(false)
  return g
}
const find=(g,name,id)=>postDesk(g)?.offers.find(w=>w.action===name&&(id===undefined||w.id===id))
function choose(g,name,id){
  const w=find(g,name,id)
  assert.ok(w,name+' missing')
  assert.equal(w.reason,'',name)
  assert.ok(postAction(g,w.key),name)
  assert.ok(validPostRun(g.postRun,g.clock))
  return w
}
function visit(g,x,z=0){
  // The site and its clear footprint can straddle the next tile.
  for(const dx of [-3,0,3])for(const dz of [-3,0,3]){
    if(!g.space.get([x+dx,z+dz]))g.integrate(flat(tile(x+dx),tile(z+dz)))
  }
  g.camYaw=0
  g.p=[x,z]
  g.updateContext()
}
function next(g){
  g.clock=opens(g.postRun)
  g.updateContext()
}

test('the pennant is optional. A survivor with the starter inventory can open, see, supply, claim and reopen it',()=>{
  const g=game()
  const before=wire(g.snapshot())
  assert.equal(Object.hasOwn(before,'postRun'),false)
  assert.equal(game(before).postRun,undefined)
  const {site}=postSite(g)
  assert.ok(dist(g.p,site.p)>2&&site.p[0]>.5)
  assert.match(postPanel(g),/The standpipe/)
  const start=choose(g,'start')
  const b=g.postRun
  assert.deepEqual(b.posts,[site])
  assert.equal(postAction(g,start.key),false)
  const flags=[]
  postObjects(g,flags)
  assert.equal(flags[0].home,true)
  assert.equal(flags[0].sent,false)
  assert.equal(flags[0].bars,0)
  assert.equal(besidePost(g),b.posts[0])
  aimAt(g,site.p,.75)
  assert.equal(g.prompt.action,'post')
  assert.equal(choiceKey(g.prompt),choiceKey({...g.prompt,label:'Guichet'}))
  assert.ok(mapPlaces(g,g.p,g.objective(),[],null,'camp').some(o=>o.name==='Home post · Field'))
  const supplies=choose(g,'stores',0)
  assert.equal(g.bag.cloth,before.bag.cloth-1)
  assert.equal(g.clock,b.opened+stockPost)
  assert.equal(g.postRun.stamps,2)
  assert.equal(postAction(g,supplies.key),false)
  assert.equal(b.log.length,0,'a queued checkpoint retains the original book')
  assert.equal(find(g,'carry'),undefined)
  assert.match(postPanel(g,'book'),/The standpipe/)
  const w=choose(g,'draw','water')
  assert.equal(g.bag.water,before.bag.water+1)
  assert.equal(g.postRun.stamps,0)
  assert.equal(postAction(g,w.key),false)
  assert.match(find(g,'draw','seed').reason,/3 handovers/)
  const loaded=game(validateSurvivor(wire(g.snapshot())))
  assert.deepEqual(loaded.postRun,wire(g.postRun))
  assert.deepEqual(loaded.bag,g.bag)
})

test('walking a dispatch across a streamed tile and a reload keeps one copy. Only the new site can sign',()=>{
  const g=game()
  g.camYaw=Math.PI/2
  const old=g.objective()
  choose(g,'start');choose(g,'carry')
  assert.equal(g.objective().journal,'Posts')
  assert.match(g.objective().hint,/farther/)
  assert.match(find(g,'deliver').reason,/at least 100/)
  const flags=[]
  postObjects(g,flags)
  assert.equal(flags[0].sent,true)
  advance(g,7,{w:true,run:true})
  const r=game(validateSurvivor(wire(g.snapshot())))
  assert.deepEqual(r.postRun,wire(g.postRun))
  r.integrate(flat(1,0))
  assert.ok(!besidePost(r))
  assert.match(find(r,'deliver').reason,/at least 100/)
  for(let i=0;i<18&&r.p[0]<105;i++)advance(r,1,{w:true,run:true})
  assert.ok(r.p[0]>=105)
  assert.match(r.objective().hint,/Deliver/)
  const w=choose(r,'deliver')
  assert.equal(w.newSite,true)
  assert.equal(r.postRun.count,1)
  assert.equal(r.postRun.stamps,2)
  assert.ok(r.postRun.distance>=100)
  assert.equal(r.postRun.letter,null)
  assert.equal(r.postRun.posts.length,2)
  assert.equal(r.postRun.log[0].metres,r.postRun.distance)
  assert.equal(postAction(r,w.key),false)
  assert.equal(r.objective().title,old.title)
  assert.ok(validateSurvivor(wire(r.snapshot())))
})

test('the express window includes signing. Withdrawing and moving home restore a stranded request, never a reward',()=>{
  const g=game()
  choose(g,'start');choose(g,'carry')
  visit(g,175)
  assert.equal(find(g,'move'),undefined)
  const revoked=find(g,'deliver')
  choose(g,'return')
  assert.equal(g.postRun.letter,null)
  choose(g,'move')
  assert.equal(g.postRun.count,0)
  assert.equal(g.postRun.stamps,0)
  choose(g,'carry')
  visit(g,38)
  assert.equal(postAction(g,revoked.key),false)
  g.clock=g.postRun.letter.sent+stampWindow-dropPost
  const expiring=find(g,'deliver')
  assert.equal(expiring.reward,2)
  g.clock+=1
  assert.equal(postAction(g,expiring.key),false)
  assert.equal(choose(g,'deliver').reward,1)
  assert.equal(g.postRun.stamps,1)
  next(g);choose(g,'carry')
  visit(g,175)
  assert.match(find(g,'deliver').reason,/155/)
})

test('the field map and survey use the departure radius, keep the marker and distinguish a turn back into the ring',()=>{
  const g=game(),arcs=[],stops=[]
  const canvas=new Proxy({arc:(...a)=>arcs.push(a)},{get:(o,k)=>o[k]||(()=>{})})
  const map=()=>chartPosts(g,canvas,p=>p,2,(...a)=>stops.push(a))
  assert.equal(map(),'')
  choose(g,'start')
  g.marker=[5,2]
  assert.equal(map(),'')
  assert.equal(arcs.length,0)
  choose(g,'carry')
  assert.match(map(),/98 m to the ring/)
  assert.deepEqual(arcs[0].slice(0,3),[...g.postRun.posts[0].p,200])
  assert.ok(stops[0][1].includes('Home post'))
  visit(g,101)
  g.camYaw=-Math.PI/2
  assert.match(map(),/Outside/)
  assert.match(g.objective().hint,/farther/)
  assert.ok(find(g,'deliver').reason)
  g.camYaw=Math.PI/2
  assert.match(g.objective().hint,/Deliver/)
  choose(g,'deliver')
  assert.equal(map(),'')
  assert.deepEqual(g.marker,[5,2])
})

test('one site per clear footprint. Guard the actual height, walls, nearby enemies and travel states on confirmation',()=>{
  const g=game()
  const ready=find(g,'start')
  g.camYaw=2
  assert.equal(postAction(g,ready.key),false)
  g.camYaw=0
  g.enemies.push({hp:1,p:[0,-5]})
  assert.match(find(g,'start').reason,/threats/)
  assert.equal(postAction(g,ready.key),false)
  g.enemies.pop()
  choose(g,'start')
  const supply=find(g,'stores',2)
  for(const key of ['swimming','air','driving','passenger','pilot','flight','interaction','board','room','placement','seat','trainTrip']){
    const old=g[key]
    g[key]={}
    assert.equal(besidePost(g),undefined)
    assert.equal(postAction(g,supply.key),false,key)
    g[key]=old
  }
  g.y=3.9
  assert.equal(besidePost(g),undefined)
  g.y=0
  const cast=g.space.cast
  g.space.cast=()=>.32
  assert.equal(postAction(g,supply.key),false)
  g.space.cast=cast
  visit(g,4)
  assert.match(find(g,'move').reason,/eight metres/)
  assert.equal(postAction(g,supply.key),false)
  visit(g,0)
  choose(g,'carry')
  g.partner={joined:true,health:0,name:'Aster',p:[0,2]}
  assert.equal(g.objective().title,'Help Aster')
  assert.equal(g.postRun.letter.from,1)
  assert.equal(postDesk(world({mode:'explore'})),undefined)
  assert.equal(postDesk(world({mode:'horde'})),undefined)
})

test('a full pack can still buy half a bottle or tin on site without taking crockery or duplicating stamps',()=>{
  const g=game()
  choose(g,'start');choose(g,'stores',0)
  g.water=1
  while(g.bag.water)assert(g.use('water'))
  while(!roomFor(g,{spoiled:1}))assert.ok(g.give('spoiled'))
  assert.ok(find(g,'draw','water').reason)
  const before=wire(g.bag)
  g.water=90;g.food=25
  const denied=find(g,'serve','water')
  assert.match(denied.reason,/serving/)
  assert.equal(postAction(g,denied.key),false)
  assert.equal(g.postRun.stamps,2)
  g.water=0
  const mug=find(g,'serve','water')
  visit(g,12)
  assert.equal(postAction(g,mug.key),false)
  visit(g,0)
  assert.match(postPanel(g,'stores'),/No pocket space/)
  assert.match(postPanel(g,mug.key),/0 → 19/)
  const at=g.clock
  choose(g,'serve','water')
  assert.equal(postAction(g,mug.key),false)
  assert.equal(g.water,19)
  const meal=choose(g,'serve','beans')
  assert.equal(g.water,21)
  assert.equal(g.food,42)
  assert.equal(g.wellbeing.protein,g.clock+720)
  assert.equal(g.clock,at)
  assert.equal(g.postRun.stamps,0)
  assert.equal(postAction(g,meal.key),false)
  assert.match(find(g,'serve','water').reason,/stamp/)
  assert.deepEqual(g.bag,before)
  const saved=wire(g.snapshot())
  const resumed=game(validateSurvivor(saved))
  assert.deepEqual(resumed.bag,before)
  assert.equal(resumed.water,21)
  assert.equal(resumed.postRun.stamps,0)
})

test('the pack, spoilage deadline and fatal time skip are rechecked before any exchange',()=>{
  const g=game()
  choose(g,'start');choose(g,'stores',0)
  const w=find(g,'draw','water')
  assert.equal(w.reason,'')
  while(!roomFor(g,{water:1}))assert.ok(g.give('water',1))
  const n=g.bag.water
  assert.equal(postAction(g,w.key),false)
  assert.equal(g.bag.water,n)
  assert.equal(g.postRun.stamps,2)
  assert.ok(g.give('water',1-n))
  next(g)
  assert.ok(g.give('bread',2))
  const old=find(g,'stores',0)
  g.perishable.bread=[[g.clock+stockPost,1],[g.clock+stockPost+500,1]]
  assert.match(find(g,'stores',0).reason,/spoil/)
  assert.equal(postAction(g,old.key),false)
  assert.equal(g.bag.bread,2)
  const b=g.postRun
  g.health=.001;g.bleed=8;g.food=0
  const beans=find(g,'stores',2)
  assert.equal(beans.reason,'')
  assert.equal(postAction(g,beans.key),false)
  assert.ok(g.health<=0)
  assert.equal(g.bag.beans,1)
  assert.equal(g.postRun,b)
})

test('a night handover has a six-hour rest. A missed day opens a no-goods fallback with no extra stamps',()=>{
  const g=game()
  g.clock=1410
  choose(g,'start');choose(g,'stores',0)
  g.clock=day
  assert.equal(find(g,'carry'),undefined)
  assert.equal(postDesk(g).until,345)
  next(g)
  assert.equal(find(g,'relief'),undefined)
  g.clock+=day
  const before=wire(g.bag)
  choose(g,'relief')
  assert.equal(g.postRun.stamps,2)
  assert.equal(g.postRun.count,2)
  assert.deepEqual(g.bag,before)
  assert.equal(g.postRun.log[1].method,'relief')
})

test('a long road book retains home, three stops and all three signed cards across the next round',()=>{
  const g=game()
  for(const [id,cost,unlock] of stock)assert.ok(items[id]&&cost>0&&cost<=cashLimit&&unlock>=0)
  choose(g,'start')
  const home=g.postRun.posts[0]
  let x=0,metres=0
  const titles=new Set()
  for(let n=0;n<4*stages+2;n++){
    const job=dispatch(n)
    titles.add(job.title)
    assert.ok(Object.hasOwn(skills,job.skill))
    for(const load of job.loads)for(const [id,count] of Object.entries(load))assert.ok(items[id]&&count>0,id)
    if(n)next(g)
    choose(g,'carry')
    x+=job.metres+4
    visit(g,x)
    const w=choose(g,'deliver')
    metres+=w.metres
    if(n===stages-1){
      assert.equal(g.postRun.stamps,cashLimit)
      assert.equal(w.change,0)
      assert.equal(lastCard(g.postRun).road,7)
      assert.match(postPanel(g,'book'),/Signed card 1/)
      choose(g,'draw','kit')
      assert.equal(g.postRun.stamps,6)
    }
    if(n>=stages)assert.equal(lastCard(g.postRun).card.length,7)
  }
  assert.equal(titles.size,21)
  assert.equal(g.postRun.log.length,27)
  assert.match(postPanel(g,'book'),/Signed card 4/)
  assert.match(postPanel(g,'book'),/Signed card 2/)
  assert.doesNotMatch(postPanel(g,'book'),/Signed card 1/)
  assert.equal(g.postRun.posts.length,4)
  assert.equal(g.postRun.posts[0],home)
  assert.deepEqual(g.postRun.posts.slice(1).map(s=>s.no),[58,60,62])
  assert.equal(g.postRun.distance,metres)
  assert.equal(g.postRun.stamps,cashLimit)
  const saved=validateSurvivor(wire(g.snapshot()))
  assert.deepEqual(saved.postRun,wire(g.postRun))
  next(g);choose(g,'carry')
  visit(g,0)
  assert.equal(choose(g,'deliver').newSite,false)
  assert.equal(g.postRun.posts.length,4)
})

test('the host owns the ledger. Delta frames and separate seat saves cannot mint or duplicate a reward',()=>{
  const server=game(),client=game(),other=game(),tx={},events=[],rx={refresh:r=>events.push(r)}
  choose(client,'start')
  client.serverReplica=true
  const frame=()=>wire(makeFrame(server,tx))
  assert.ok(applyFrame(client,frame(),rx))
  assert.equal(client.postRun,undefined)
  for(const [verb,id] of [['start'],['stores',0],['draw','water']]){
    const key=find(client,verb,id).key
    assert.equal(postAction(client,key),false)
    const message=menuAction('postWork',key)
    assert.ok(action(server,message))
    assert.equal(action(server,message),false)
    assert.ok(applyFrame(client,frame(),rx))
    assert.deepEqual(client.postRun,wire(server.postRun))
    const delta=frame()
    assert.equal(delta.postRun,undefined)
    assert.ok(applyFrame(client,delta,rx))
  }
  assert.ok(events.includes('postRun'))
  const {personal,shared}=wire(checkpoint(server,true))
  assert.equal(shared.postRun,undefined)
  const local=restoreCheckpoint(server,personal,shared)
  assert.equal(local.postRun.stamps,0)
  assert.equal(local.bag.water,3)
  applyShared(other,shared)
  assert.equal(other.postRun,undefined)
  delete server.postRun
  assert.ok(applyFrame(client,frame(),rx))
  assert.equal(client.postRun,undefined)
})

test('a guest can rejoin an older room clock without losing a dispatch, a receipt or the next eligible handover',()=>{
  const g=game()
  const {shared}=checkpoint(g,true)
  choose(g,'start');choose(g,'stores',0)
  next(g);choose(g,'carry')
  const {personal}=checkpoint(g)
  const saved=restoreCheckpoint(g,personal,shared)
  assert.ok(saved.postRun.offset>0)
  assert.equal(personal.postRun.offset,undefined)
  assert.deepEqual(saved.postRun.log,personal.postRun.log)
  applyShared(g,shared)
  assert.deepEqual(g.postRun,saved.postRun)
  applyShared(g,shared)
  assert.deepEqual(g.postRun,saved.postRun)
  visit(g,177)
  assert.equal(choose(g,'deliver').change,2)
  assert.equal(g.postRun.count,2)
  assert.equal(g.postRun.stamps,4)
  assert.ok(postDesk(g).until>=360)
  assert.ok(validateSurvivor(wire(g.snapshot())))
})

test('malformed dates, overlapping handovers, forged offers, impossible stamps and unknown sites cannot load or enter a replica',()=>{
  const g=game(),replica=game()
  choose(g,'start');choose(g,'stores',0)
  next(g);choose(g,'carry')
  const saved=wire(g.snapshot()),frame=wire(makeFrame(g))
  const b=saved.postRun,row=b.log[0],site=b.posts[0]
  const invalid=[{...b,unlock:true},...[
    {letter:{from:30,sent:g.clock}},{letter:{from:1,sent:g.clock+1}},{letter:{from:1,sent:row.at}},
    {count:2},{revision:1},{stamps:3},{stamps:-2},{offset:-2},{offset:.5},{offset:2**42},
    {distance:100},{log:[{...row,at:b.opened-1}]},{log:[{...row,method:'relief'}]},
    {log:[{...row,load:3}]},{log:[]},{log:null},{posts:[]},{posts:[site,site]},
    ...[{name:'\r'},{no:0},{no:999},{p:[1]},{p:[0,2**43]},{y:null},{u:[0,0]},{contents:{kit:1}}].map(v=>({posts:[{...site,...v}]}))
  ].map(o=>({...b,...o}))]
  for(const postRun of invalid){
    assert.throws(()=>validateSurvivor({...saved,postRun}))
    assert.throws(()=>applyFrame(replica,{...frame,postRun},{}))
    assert.equal(replica.postRun,undefined)
  }
  assert.throws(()=>validateSurvivor({...saved,mode:'explore'}))
})
