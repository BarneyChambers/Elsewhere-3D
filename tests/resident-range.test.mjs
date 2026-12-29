import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {GENERATOR_ID} from '../Elsewhere/src/revision.js'
import {saveWorld,restoreWorld} from '../Elsewhere/src/saves.js'
import {StreetNetwork,streetTiles,trafficTileSize} from '../Elsewhere/src/traffic-network.js'
import {centerBox,dist,dot,normal,sub} from '../Elsewhere/src/math.js'
import {resolveRole} from '../Elsewhere/src/world-depth/id/contract.js'
import {resolveRole as lookup} from '../Elsewhere/src/world-depth/resolve.js'
import {advanceCalendar} from '../src/world-depth/clock/contract.js'
import calendars from '../src/world-depth/clock/examples.json' with {type:'json'}
import {rangeChooseRoutine as range} from '../src/world-depth/life/owner/range.js'
import {overlapChooseRoutine as single} from '../src/world-depth/life/owner/overlap.js'
import {bindChooseRoutine as bind} from '../src/world-depth/life/client/bind.js'

const copy=x=>JSON.parse(JSON.stringify(x))
const order=(a,b)=>a.id<b.id?-1:a.id>b.id?1:0
const side=e=>e.way.includes('/pavement-1/')?'left':'right'
const back=e=>e.to.next.find(r=>r.walk&&r.to===e.from&&r.way===e.way)
const options={cacheScale:.12}

// Discover both entrances on the generated street graph. Only public
// pavements with a legal walk back and clearance at both ends qualify.
function survey(world,reverse){
  assert.equal(world.generatorId,GENERATOR_ID)
  const network=new StreetNetwork(),tiles=streetTiles(world,world.home.p)
  for(const {id,patch} of reverse?tiles.toReversed():tiles)network.attach(id,patch)
  const centre=world.home.p.map(v=>Math.floor(v/trafficTileSize+.5)*trafficTileSize)
  const features=new Map(world.query(centerBox(centre,2.5*trafficTileSize+48),19).map(f=>[f.id,f]))
  const publicEntry=f=>f&&!['private','customers','destination','no'].includes(f.tags.access)
  const doors=[]
  for(const f of features.values()){
    if(!publicEntry(f)||f.tags.entrance!=='main'||!f.id.endsWith('/door'))continue
    const id=f.id.slice(0,-5),site=features.get(id)
    if(publicEntry(site))doors.push({id,door:f.id,p:f.p[0],kind:site.tags.building})
  }
  const homes=doors.filter(d=>['house','apartments','residential','detached','terrace','semidetached_house'].includes(d.kind))
  const jobs=doors.filter(d=>['commercial','retail','office'].includes(d.kind))
  function nearest(edge,node,sites){
    const line=features.get(edge.way).p,axis=normal(sub(line.at(-1),line[0]))
    return sites.filter(d=>dist(node.p,d.p)<=18&&
      Math.sign(dot(axis,sub(d.p,node.p)))===(side(edge)==='left'?-1:1))
      .sort((a,b)=>dist(node.p,a.p)-dist(node.p,b.p)||order(a,b))[0]
  }
  const paths=new Set([...network.edges.values()].filter(e=>e.walk&&e.len>0&&e.limit>0&&back(e)&&
    /\/pavement-?1\//.test(e.way)&&features.get(e.way)?.tags.footway==='sidewalk').sort(order))
  let best
  for(const first of paths){
    const home=first.walkStart===0&&nearest(first,first.from,homes)
    if(!home)continue
    const queue=[[first]],seen=new Set([first])
    for(const path of queue){
      const last=path.at(-1)
      const job=last.walkEnd===0&&path.length>1&&nearest(last,last.to,jobs)
      if(job){
        const score=dist(home.p,first.from.p)+dist(job.p,last.to.p)
        if(!best||score<best.score)best={home,job,path,score}
      }
      if(path.length===8)continue
      for(const next of network.turns(last).sort(order)){
        if(!paths.has(next)||seen.has(next)||path.some(e=>e.from===next.to)||
          !network.turns(back(next)).includes(back(last)))continue
        seen.add(next)
        queue.push([...path,next])
      }
    }
  }
  assert.ok(best,'no reversible generated commute')
  const {home,job,path}=best
  for(const legs of [path,path.toReversed().map(back)]){
    assert.equal(legs[0].walkStart,0)
    assert.equal(legs.at(-1).walkEnd,0)
    for(let i=1;i<legs.length;i++)assert.ok(network.turns(legs[i-1]).includes(legs[i]))
  }
  const edges=path.map(e=>({id:e.id,from:e.from.id,to:e.to.id,side:side(e),
    legal:true,ms:Math.ceil(e.len/e.limit*60)*100}))
  return {world,network,features,home,job,edges,lanes:network.edges.size}
}

// Supply a two-adult scheduling household at the surveyed home. Its
// occupant slots and work hours are test inputs. All spatial IDs are native.
function household({world,home,job,edges}){
  const {seed}=world,planKey=JSON.stringify([GENERATOR_ID,seed,'world',1])
  const pair={game:'elsewhere3d/2',atlas:GENERATOR_ID,pin:GENERATOR_ID,generator:GENERATOR_ID}
  const at=[home.p[0],world.groundAt(...home.p),home.p[1]]
  const bindings=[0,1].map(slot=>({slot,id:JSON.stringify(['resident',home.id,slot]),
    role:'resident/'+home.id+'/'+slot,siteId:home.door,level:0,at}))
  const plan={key:planKey,seed,version:1,bindings}
  const residents=bindings.map(({slot,id,role})=>{
    const response=resolveRole({planKey},{entity:id,schema:1,role,slot,level:0,planKey},{pair,plan,lookup})
    assert.ok(response.ok,response.reason)
    assert.equal(response.receipt.siteId,home.door)
    assert.deepEqual(response.receipt.at,at)
    return {resident:response.receipt.entity,role,home:home.id,occupation:job.kind,
      dependent:false,memory:[home.door],wardrobe:'coat',socialRole:'neighbour'}
  })
  const place=(id,door,node,side,kind,occupation='none')=>({id,door,node,side,kind,occupation,
    open:true,legal:true,usable:true,socket:'use/'+door})
  const a=edges[0],b=edges.at(-1)
  const places=[place(home.id,home.door,a.from,a.side,'home'),place(job.id,job.door,b.to,b.side,'work',job.kind),
    place(b.to,b.to,b.to,b.side,'public')]
  const profile=calendars.cases.find(c=>c.seed===seed).state
  const {actor,payer,owner,mode,epoch}=profile
  const state={schema:1,mode,planKey,actor,payer,owner,generation:1,revision:0,
    residents,places,edges,budget:{near:1,far:1},history:[],routines:[]}
  const duration=edges.reduce((ms,e)=>ms+e.ms,0),start=profile.start.gameMs+60000+duration
  const shift={start,end:start+8*3600000}
  const mid=start-duration+Math.floor(duration/200)*100
  function request(snapshot,slot,id,gameMs,tier){
    const {resident:target,role}=residents[slot],binding={schema:1,planKey,entity:target,role}
    const tick=(gameMs-profile.start.gameMs)/100
    const step={tick,gameMs,mode,events:[],phase:'step',paused:false}
    const page=advanceCalendar({...profile,planKey,role,target,schedule:[]},step,
      {actor,payer,owner,epoch,authority:'host',binding,phase:'commit',allowSkip:false,admitted:tick,
        command:{id:'clock/'+id,world:planKey,actor,payer,kind:'advanceCalendar',target,revision:0,tick:0,payload:step}})
    assert.ok(page.ok,page.reason)
    assert.equal(page.receipt.gameMs,gameMs)
    const input={resident:target,home:home.id,shift,purpose:'work',destination:job.id,
      fallback:b.to,route:edges.map(e=>e.id)}
    const {generation,revision}=snapshot
    const context={authority:'host',phase:'commit',mode,actor,payer,owner,generation,tier,weather:'clear',
      clock:{planKey,mode,policy:page.receipt.policy,gameMs},binding:{...binding,generation},
      command:{id,kind:'chooseRoutine',actor,payer,target,world:planKey,revision,payload:input}}
    return {input,context}
  }
  return {state,request,at,duration,shift,mid}
}

function batch(state,row,partitions){
  return range(state,row.input,{...row.context,partitions})
}
function check(street,prior,row,activity){
  const {input,context}=row
  const result=batch(prior,row,[[row],[row]])
  assert.ok(result.ok,result.reason)
  const owner=single(prior,input,context)
  const {resident,commandId,revision,role,wardrobe}=owner.receipt
  assert.deepEqual(result,{...owner,range:{version:1,revision,owners:[{resident,commandId,revision}]}})
  assert.equal(result.events.length,1)
  assert.equal(result.receipt.activity,activity)
  // The renderer receives the single-owner reply. The joined batch is
  // checked against it, never published as another actor or another event.
  const entry={id:resident,role,wardrobe,planKey:prior.planKey,generation:prior.generation}
  const view=bind({...street,entry},prior,owner,context)
  assert.ok(view.ok,view.reason)
  assert.equal(view.pose.visible,context.tier==='near')
  return {result,point:[view.placement.x,view.placement.z]}
}

function together(state,first,second){
  const joined=batch(state,first,[[second,first],[second]])
  assert.ok(joined.ok,joined.reason)
  const once=single(state,first.input,first.context)
  const twice=single(once.next,second.input,second.context)
  assert.deepEqual(joined.next,twice.next)
  assert.deepEqual(joined.events,[...once.events,...twice.events])
  assert.deepEqual(batch(state,first,[[second],[first,second]]),joined)
  const other=batch(state,second,[[first,first],[second]])
  for(const field of ['next','range','events'])assert.deepEqual(other[field],joined[field])
  assert.deepEqual(other.receipt,twice.receipt)
  assert.equal(joined.next.revision,2)
  assert.equal(joined.range.revision,2)
  assert.equal(joined.range.owners.length,2)
  assert.equal(twice.receipt.redirected,true)
  assert.equal(twice.receipt.place,second.input.fallback)
  for(const field of ['door','socket','resident','tier']){
    assert.equal(new Set(joined.next.routines.map(r=>r[field])).size,2)
  }
  const retry=batch(joined.next,second,[[second,first],[first]])
  assert.equal(retry.next,joined.next)
  assert.deepEqual(retry.events,[])
  assert.deepEqual(retry.range,joined.range)
  return joined
}

function surveyBatch(street){
  const {state,request,at,mid,duration,shift}=household(street)
  const seed=street.world.seed,original=copy(state)
  const first=request(state,0,'commute',mid,'far')
  const far=check(street,state,first,'travel')
  const second=request(far.result.next,1,'neighbour',mid,'near')
  const joined=together(state,first,second)
  const invalid=copy(second)
  invalid.context.command.revision++
  const refusal=batch(state,first,[[first,invalid]])
  assert.deepEqual(refusal,{ok:false,next:state,events:[],reason:'stale_revision',receipt:{field:'context.command.revision'}})
  assert.equal(refusal.next,state)
  const prior=far.result.next,promote=request(prior,0,'near',mid,'near')
  const near=check(street,prior,promote,'travel')
  for(const k of ['edge','side','elapsedMs','resident','home','wardrobe','memory']){
    assert.deepEqual(near.result.receipt[k],far.result.receipt[k])
  }
  assert.deepEqual(near.point,far.point)
  const edge=street.network.edges.get(near.result.receipt.edge)
  const ms=state.edges.find(e=>e.id===edge.id).ms
  const fraction=near.result.receipt.elapsedMs/ms
  assert.ok(fraction>0&&fraction<1)
  assert.ok(dist(near.point,edge.from.p.map((x,i)=>x+(edge.to.p[i]-x)*fraction))<1e-8)
  const arrive=request(near.result.next,0,'work',shift.start,'near')
  const work=check(street,near.result.next,arrive,'work')
  assert.deepEqual(work.point,street.job.p)
  assert.equal(work.result.receipt.door,street.job.door)
  assert.equal(work.result.receipt.side,state.edges.at(-1).side)
  const closed=copy(work.result.next)
  closed.places[1].open=false
  const divert=request(closed,0,'closed',shift.start+100,'near')
  const safe=check(street,closed,divert,'recover')
  assert.equal(safe.result.receipt.place,first.input.fallback)
  assert.deepEqual(safe.point,street.network.nodes.get(first.input.fallback).p)
  assert.deepEqual(safe.result.next.routines,[safe.result.receipt])
  const restricted=copy(state)
  restricted.residents[1].dependent=true
  const rejected=batch(restricted,first,[[second]])
  assert.equal(rejected.reason,'incompatible_role')
  assert.equal(rejected.next,restricted)
  assert.deepEqual(rejected.events,[])
  const leave=request(work.result.next,0,'leave',shift.end,'near')
  const back=check(street,work.result.next,leave,'return')
  const sleep=request(back.result.next,0,'home',shift.end+duration,'far')
  const rest=check(street,back.result.next,sleep,'rest')
  assert.deepEqual(rest.point,street.home.p)
  assert.equal(rest.result.receipt.door,street.home.door)
  const all=[first,promote,arrive,leave,sleep]
  const full=batch(state,first,[all.toReversed(),all])
  assert.deepEqual(full.next,rest.result.next)
  assert.equal(full.events.length,5)
  assert.equal(full.range.owners.length,1)
  assert.equal(full.range.owners[0].commandId,'home')
  assert.deepEqual(state,original)
  const points=[far,near,work,back,rest,safe].map(v=>v.point)
  return {seed,town:street.world.home.name,lanes:street.lanes,at,state,first,second,invalid,
    refusal,far:far.result,joined,promote,near:near.result,complete:full,points,duration,mid}
}

async function run(){
  const saved=[]
  for(const seed of ['0','00']){
    const world=new World(seed,options)
    const row=surveyBatch(survey(world,false))
    const {state,first,second}=row
    const bytes=await saveWorld(world,{progress:{state,first,second}})
    saved.push({row,bytes})
  }
  const [a,b]=saved.map(s=>s.row)
  for(const k of ['town','duration','mid'])assert.notEqual(a[k],b[k])
  for(const k of ['resident','home','door','edge','side','elapsedMs']){
    assert.notEqual(a.far.receipt[k],b.far.receipt[k])
  }
  for(const {row,bytes} of saved.toReversed()){
    const {world,progress}=await restoreWorld(bytes,options)
    const rebuilt=surveyBatch(survey(world,true))
    assert.deepEqual(rebuilt,row)
    assert.deepEqual(together(progress.state,progress.first,progress.second),rebuilt.joined)
  }
  return saved.map(s=>s.row)
}

test('generated range batches retain occupancy, progress and recovery in both world orders',async()=>{
  await run()
})
