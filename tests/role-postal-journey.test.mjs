import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {GENERATOR_ID} from '../Elsewhere/src/revision.js'
import {roleRequirements} from '../Elsewhere/src/world-depth/index.js'
import {resolveRole as lookup} from '../Elsewhere/src/world-depth/resolve.js'
import {readResolveRole} from '../Elsewhere/src/world-depth/id/owner/read.js'
import {Game} from '../src/game.js'
import {parcelOffice} from '../src/parcel-label.js'
import {panel as showPanel} from '../src/panels.js'
import {esc} from '../src/icons.js'
import {Land} from '../src/tiles.js'
import {dist,heading,sub} from '../src/geo.js'
import {gameFormat,exportRun,runId} from '../src/saves.js'
import {readBackup} from '../src/run-session.js'
import {stockFor} from '../src/local-stock.js'
import {readParcelSite,readParcelContact} from '../src/world-depth/id/client/parcel.js'
import {input,aimAt} from './fixture.mjs'

import {chooseSpawn} from '../src/spawn.js'
import {stageTravel,commitTravel,releaseArrival} from '../src/travel-load.js'
import {unpackObstacles} from '../src/sector-packet.js'
import {validWorldReply,validWorldResult} from '../src/worker-contract.js'

const pair={game:gameFormat,generator:GENERATOR_ID,pin:GENERATOR_ID,atlas:GENERATOR_ID}
const key=seed=>JSON.stringify([GENERATOR_ID,seed,'world',1])
const stateFor=seed=>Object.freeze({planKey:key(seed),revision:0})

function walk(g,goal){
  let frames=0
  while(dist(g.p,goal)>.095&&frames++<420){
    g.camYaw=heading(sub(goal,g.p))
    g.time+=1/30
    g.walk({...input,w:true,slow:true},1/30)
    assert.ok(!g.swimming&&!g.dead&&!g.driving&&!g.vault)
  }
  for(let n=0;n<12;n++)g.walk(input,1/30)
  g.updateContext()
  assert.ok(dist(g.p,goal)<.2,JSON.stringify({p:g.p,goal}))
  return frames
}

function use(g,f,action,h){
  aimAt(g,f.p,h)
  assert.deepEqual([g.prompt?.action,g.prompt?.item.id],[action,f.id])
  g.interact()
  for(let n=0;n<72;n++)g.walk(input,1/30)
}

const options={cacheScale:.05}
const names=['T035-0001','T035-0002']
const copy=structuredClone
function privateMail(g){
  const cells=Object.entries(g.cache).filter(([id])=>id.startsWith('drop/mail/'))
  return JSON.parse(JSON.stringify({finds:g.finds,orders:g.parcelOrders,cells}))
}

// The same-world Travel to centre action stages real worker sectors before
// committing a move. Only the local browser port and rendering are omitted.
async function travel(g,to){
  const [x,y]=to,q={seed:g.seed,x,y},request={q},generator=GENERATOR_ID
  let id=0,reply,resets=0
  const planKey=key(g.seed)
  globalThis.self.postMessage=(message,transfer)=>{reply=structuredClone(message,{transfer})}
  const world={async ask(op,args){
    const job={op,seed:g.seed,generator,planKey,...args,id:++id}
    await globalThis.self.onmessage({data:copy(job)})
    assert.equal(reply.id,job.id)
    assert.equal(reply.error,undefined,reply.error)
    assert.equal(reply.generator,generator)
    assert.equal(reply.planKey,planKey)
    assert.ok(validWorldReply(reply)&&validWorldResult(job,reply.data))
    const d=reply.data
    if(d.solids?.boxes)d.solids=unpackObstacles(d.solids)
    return d
  }}
  const origin=g.p.slice(),bag=copy(g.bag),mail=privateMail(g)
  const file=await exportRun(g.snapshot())
  const checkpoint=await readBackup(new Blob([file]),()=>true)
  assert.ok(checkpoint.saved)
  const signal=new AbortController().signal
  const here=await stageTravel(world,g,request,{signal,checkpoint:checkpoint.saved,workers:1,detail:0,progress(){}})
  try{
    assert.equal(here.prepared.length,9)
    assert.deepEqual(g.p,origin)
    assert.deepEqual(here.start.p,to)
    assert.ok(commitTravel({game:g,view:{reset(){resets++}}},request,here))
    assert.equal(resets,1)
    for(const sector of here.prepared)g.integrate(sector)
    g.readyAtSpawn(false,true,false)
    assert.ok(dist(g.p,to)<.2&&!g.swimming&&!g.dead)
    assert.deepEqual(g.bag,bag)
    assert.deepEqual(privateMail(g),mail)
    return {sectors:here.prepared.length,loaded:file.length,separation:dist(origin,g.p)}
  }finally{releaseArrival(here)}
}

function validateSites(w,state){
  const inspect=(who=state,release=pair,role)=>readParcelSite(w,who,release,role)
  const other=w.seed==='0'?'00':'0'
  const stale=inspect(state,{...pair,pin:'other'})
  assert.equal(stale.reason,'version_conflict')
  assert.equal(stale.next,state)
  assert.equal(inspect(stateFor(other)).reason,'version_conflict')
  assert.equal(inspect(state,pair,'T051-0001').reason,'missing_required_role')
  w.roleSource=null
  assert.equal(inspect().reason,'missing_provider')
  delete w.roleSource
  w.worldPlan={key:key(other)}
  assert.equal(inspect().reason,'version_conflict')
  delete w.worldPlan
}

function openings(w,state,roles){
  const jobs=roles.map(role=>{
    const r=readParcelSite(w,state,pair,role)
    assert.ok(r.ok,r.reason)
    assert.equal(r.next,state)
    assert.deepEqual(r.events,[])
    assert.deepEqual(Object.keys(r.receipt).sort(),['reading','site'])
    const {site,reading}=r.receipt
    assert.equal(reading.role,role)
    assert.equal(reading.canonicalRole,role)
    assert.equal(reading.source,site.source)
    assert.equal(reading.siteId,site.siteId)
    assert.deepEqual(reading.at,site.at)
    assert.equal(reading.planKey,state.planKey)
    assert.ok(site.landmark&&Object.isFrozen(site.path[0]))
    assert.equal('worldPlan' in w,false)
    return r.receipt
  })
  const [a,b]=jobs.map(x=>x.reading)
  for(const field of ['entity','siteId','progressKey','source'])assert.notEqual(a[field],b[field])
  // Challenge the real identity reader with duplicate entities without
  // publishing the private survey or changing either canonical reading.
  const bindings=[a,b].map(({role,siteId,source,at,level,slot})=>({role,siteId,source,at,level,slot,id:a.entity}))
  const {schema,planKey,role,entity,level,slot,source}=a
  const plan={key:planKey,seed:w.seed,version:1,bindings}
  const duplicate=readResolveRole(state,{schema,planKey,role,entity,level,slot,source},{world:w,pair,plan,lookup})
  assert.equal(duplicate.reason,'duplicate_binding')
  assert.equal(duplicate.next,state)
  assert.deepEqual(duplicate.events,[])
  return jobs
}

function spawn(w,site,saved){
  const [p,next]=site.path
  const start=chooseSpawn(w,0,saved?.p??p)
  const g=new Game({...start,seed:w.seed,yaw:saved?.yaw??heading(sub(next,p))},
    {mode:'survival',testKit:false,nonce:0,saved})
  g.integrate(new Land(w).generate(...site.key.split(':').map(Number),0,'survival','full',0))
  g.readyAtSpawn(Boolean(saved))
  return g
}

// Render the real loot sheet with only the document host supplied locally.
function lootSheet(game,{name:panelId,item:data}){
  const old=Object.getOwnPropertyDescriptor(globalThis,'document')
  const host={dataset:{},hidden:true,contains:()=>false,querySelectorAll:()=>[],querySelector:()=>null}
  globalThis.document={getElementById:()=>host}
  try{
    showPanel({game,panelId,data,settings:{}})
    return host.innerHTML
  }finally{
    if(old)Object.defineProperty(globalThis,'document',old)
    else delete globalThis.document
  }
}

export async function observeParcel(seed,reverse=false){
  let w=new World(seed,options)
  const state=stateFor(seed)
  validateSites(w,state)
  const jobs=openings(w,state,reverse?names.toReversed():names)
  const hidden={ok:false,reason:'missing_required_role',next:state,events:[],receipt:{field:'parcel.contact'}}
  let g=spawn(w,jobs[0].site)
  const run=runId(g),taken=[],results=[]
  let firstMail
  assert.equal(g.bag.parcel,undefined)
  for(const [index,{site,reading}] of jobs.entries()){
    const other=jobs[1-index],role=reading.role
    const [start,outside,...inside]=site.path
    const contact=(check=role)=>readParcelContact(w,state,pair,g,check)
    const receipt=index?await travel(g,start):null
    assert.deepEqual(contact(),hidden)
    assert.deepEqual(contact(other.reading.role),hidden)
    assert.deepEqual(contact('T035-0456'),hidden)
    const data=g.space.sectors.get(site.key)
    const door=data.doors.find(d=>d.id===site.room)
    const f=data.containers.find(c=>c.id===site.source)
    assert.ok(door&&f)
    assert.equal(stockFor(f,w.s).parcel,1)
    assert.equal(stockFor(f,w.s,10).parcel,1)
    const displays=data.containers.filter(c=>c.room===f.room&&c.pickup==='parcel')
    assert.ok(!displays.includes(f))
    assert.equal(Object.hasOwn(g.cache,f.id),false)
    const distance=g.stats.distance
    let frames=walk(g,outside)
    assert.equal(g.space.open.has(door.id),false)
    use(g,door,'door',door.y+1.19)
    assert.ok(g.space.open.has(door.id))
    for(const p of inside)frames+=walk(g,p)
    assert.equal(g.room?.id,f.room)
    assert.deepEqual(contact(),hidden)
    assert.deepEqual(contact(other.reading.role),hidden)
    assert.equal(Object.hasOwn(g.cache,f.id),false)
    assert.equal(parcelOffice(g,f),undefined)
    const priorMail=privateMail(g)
    if(index)assert.deepEqual(priorMail,firstMail)
    const seen=g.stats.searched
    let panel
    g.onPanel=(name,item)=>{panel={name,item}}
    use(g,f,'search',f.y)
    assert.equal(panel?.name,'loot')
    assert.equal(panel.item.id,f.id)
    assert.equal(g.stats.searched,seen+1)
    assert.deepEqual(privateMail(g),priorMail)
    assert.equal(g.cache[f.id].parcel,1)
    assert.equal(parcelOffice(g,{...f}),undefined)
    assert.equal(parcelOffice(g,panel.item),site.landmark)
    const sheet=lootSheet(g,panel)
    const text=sheet.match(/<summary>Read parcel label<\/summary><p>(.*?)<\/p>/)?.[1]
    assert.ok(text?.includes(esc(site.landmark)))
    assert.ok(sheet.includes('data-do="take:parcel"'))
    assert.ok(!sheet.includes(esc(other.site.landmark))&&!sheet.includes(esc(other.site.source)))
    const revealed=contact()
    assert.ok(revealed.ok,revealed.receipt.field)
    assert.deepEqual(revealed.receipt,{reading})
    assert.equal(revealed.next,state)
    assert.deepEqual(revealed.events,[])
    assert.ok(Object.isFrozen(revealed.receipt))
    assert.deepEqual(contact(other.reading.role),hidden)
    data.containers.push({...f})
    assert.equal(parcelOffice(g,f),undefined)
    assert.equal(contact().reason,'duplicate_binding')
    data.containers.pop()
    const y=f.y
    f.y+=3
    assert.equal(contact().receipt.field,'parcel.fitting')
    f.y=y
    g.parcelReaders=new Map()
    assert.equal(parcelOffice(g,f),undefined)
    assert.equal(contact().receipt.field,'game.mode')
    delete g.parcelReaders

    // Collect a genuine paper only where this rack actually has one.
    // Keep its native journal address across both searches and the save.
    if(g.cache[f.id].postcard)assert.equal(g.transfer(f,'postcard',1,false,true),1)
    const mail=privateMail(g)
    if(!index)firstMail=mail
    for(const note of g.finds)assert.ok(!note.target||jobs.every(job=>job.site.source!==note.target.id))
    assert.equal(g.transfer(panel.item,'parcel',1,false,true),1)
    assert.equal(g.transfer(panel.item,'parcel',1,false,true),0)
    assert.doesNotMatch(lootSheet(g,panel),/Read parcel label|data-do="take:parcel"/)
    assert.equal(g.bag.parcel,index+1)
    assert.equal(contact().receipt.field,'parcel.stock')
    assert.deepEqual(privateMail(g),mail)
    for(const d of displays)assert.equal(Object.hasOwn(g.cache,d.id),false)
    taken.push({id:f.id,contents:copy(g.cache[f.id])})
    const file=await exportRun(g.snapshot())
    const {saved,problem}=await readBackup(new Blob([file]),()=>true)
    assert.ok(saved,problem)
    assert.equal(saved.seed,seed)
    const sourcePosition=g.p.slice()
    w=new World(saved.seed,options)
    g=spawn(w,site,saved)
    assert.equal(runId(g),run)
    assert.deepEqual(saved.p,sourcePosition)
    // The native spawn step may move a saved shoulder out of a rack.
    // Check its exact standing point, the room and real contact again.
    assert.deepEqual(g.p,g.space.resolveFurnishings(sourcePosition))
    assert.equal(g.room?.id,site.room)
    const clearance=dist(g.p,sourcePosition)
    assert.equal(g.bag.parcel,index+1)
    assert.deepEqual(privateMail(g),mail)
    const cold=openings(w,state,jobs.map(x=>x.reading.role).reverse())
    assert.deepEqual(cold.toReversed(),jobs)
    for(const {id,contents} of taken)assert.deepEqual(g.cache[id],contents)
    assert.equal(contact().receipt.field,'parcel.stock')
    const again=g.space.sectors.get(site.key).containers.find(c=>c.id===site.source)
    assert.equal(parcelOffice(g,again),undefined)
    if(g.searchLabel(again)){
      panel=null
      g.onPanel=(name,item)=>{panel={name,item}}
      use(g,again,'search',again.y)
      assert.equal(panel.item,again)
      assert.doesNotMatch(lootSheet(g,panel),/Read parcel label|data-do="take:parcel"/)
    }
    assert.equal(g.transfer(again,'parcel',1,false,true),0)
    assert.equal(g.bag.parcel,index+1)
    for(const goal of site.path.slice(0,-1).reverse())frames+=walk(g,goal)
    assert.ok(!g.room&&dist(g.p,start)<.2)
    assert.deepEqual(contact(),hidden)
    assert.deepEqual(privateMail(g),mail)
    g.unload(site.key)
    assert.deepEqual(contact(),hidden)
    const regenerated=new Land(w).generate(...site.key.split(':').map(Number),0,'survival','full',0)
    g.integrate(regenerated)
    for(const {id,contents} of taken)assert.deepEqual(g.cache[id],contents)
    assert.deepEqual(privateMail(g),mail)
    assert.equal('worldPlan' in w,false)
    results.push({seed,role,reading,landmark:site.landmark,text,reopened:panel?.item===again,displays:displays.length,
      travelled:receipt,clearance,frames,metres:g.stats.distance-distance,count:g.bag.parcel,
      notes:g.finds.length,live:g.finds.filter(n=>n.target&&!n.found).length,bytes:file.length})
  }
  return results
}

async function check(){
  const old=Object.getOwnPropertyDescriptor(globalThis,'self')
  globalThis.self={}
  try{
    await import('../src/worker.js')
    assert.equal(roleRequirements().roles.filter(name=>name.startsWith('T035-')).length,456)
    const a=await observeParcel('0',true),b=await observeParcel('00')
    assert.notEqual(a[0].reading.entity,b[1].reading.entity)
    assert.notEqual(a[0].reading.source,b[1].reading.source)
    assert.ok(b.some(row=>row.displays>0))
    assert.equal(b[0].live,1)
    assert.equal(b[1].live,b[0].live)
    return [a,b]
  }finally{
    if(old)Object.defineProperty(globalThis,'self',old)
    else delete globalThis.self
  }
}

test('one survivor keeps two independent public parcels through travel and cold retries',async()=>{
  await check()
})
