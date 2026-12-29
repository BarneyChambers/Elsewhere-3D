import test from 'node:test'
import assert from 'node:assert/strict'
import {World,GENERATOR_ID,saveWorld,restoreWorld} from '../Elsewhere/src/index.js'
import {StreetNetwork,streetTiles,trafficTileSize} from '../Elsewhere/src/traffic-network.js'
import {centerBox,dist,dot,normal,sub} from '../Elsewhere/src/math.js'
import {resolveRole} from '../Elsewhere/src/world-depth/id/contract.js'
import {resolveRole as lookup} from '../Elsewhere/src/world-depth/resolve.js'
import identities from '../Elsewhere/src/world-depth/id/examples.json' with {type:'json'}
import calendars from '../src/world-depth/clock/examples.json' with {type:'json'}
import {advanceCalendar} from '../src/world-depth/clock/contract.js'
import {limitsChooseRoutine as limits} from '../src/world-depth/life/owner/limits.js'
import {resumeChooseRoutine as resume} from '../src/world-depth/life/owner/resume.js'
import {orderChooseRoutine as order} from '../src/world-depth/life/owner/order.js'
import {eventsChooseRoutine as publish} from '../src/world-depth/life/owner/events.js'
import {evaluateChooseRoutine as evaluate} from '../src/world-depth/life/owner/evaluate.js'
import {commitChooseRoutine as commit} from '../src/world-depth/life/owner/commit.js'
import {bindChooseRoutine as bind} from '../src/world-depth/life/client/bind.js'

// Revisit the surveyed resident-commute frontages. Rebuild both directions
// from generated traffic edges, including turn restrictions and kerb sides.
const streets=[
  ['0','3b~baaabaab/lot3-0','28~baaaa/lot0-5',
    ['8429,-6400','6400,-4730','819,-137','506,-303','719,-1129','6400,-5805']],
  ['00','36~bba/lot4-12','36~baa/lot0-8',
    ['32000,24763','24962,19200','23081,17714','19200,14646','8767,6400']]
]
const side=e=>e.way.includes('/pavement-1/')?'left':'right'
const copy=x=>JSON.parse(JSON.stringify(x))

function survey(world,[seed,house,shop,nodes],reverse){
  assert.equal(world.seed,seed)
  assert.equal(world.generatorId,GENERATOR_ID)
  const network=new StreetNetwork(),tiles=streetTiles(world,world.home.p)
  for(const {id,patch} of reverse?tiles.toReversed():tiles)network.attach(id,patch)
  const centre=world.home.p.map(v=>Math.floor(v/trafficTileSize+.5)*trafficTileSize)
  const features=new Map(world.query(centerBox(centre,2.5*trafficTileSize+48),19).map(f=>[f.id,f]))
  const path=nodes.slice(1).map((to,i)=>{
    const matches=network.nodes.get('w'+nodes[i]).next.filter(e=>e.walk&&e.to.id==='w'+to&&
      /\/pavement-?1\//.test(e.way)&&features.get(e.way)?.tags.footway==='sidewalk')
    assert.equal(matches.length,1)
    return matches[0]
  })
  const back=path.toReversed().map(e=>e.to.next.find(b=>b.walk&&b.to===e.from&&b.way===e.way))
  for(const lanes of [path,back]){
    assert.equal(lanes[0].walkStart,0)
    assert.equal(lanes.at(-1).walkEnd,0)
    for(const [i,lane] of lanes.entries()){
      assert(lane.walk&&lane.len>0&&lane.limit>0)
      if(i)assert(network.turns(lanes[i-1]).includes(lane))
    }
  }
  function frontage(lot,lane,node){
    const id='p0/0/0/ward/'+lot,building=features.get(id),door=features.get(id+'/door')
    for(const f of [building,door])assert(!['no','private','customers','destination'].includes(f.tags.access))
    assert.equal(door.tags.entrance,'main')
    const road=features.get(lane.way).p,p=door.p[0]
    assert(dist(p,node.p)<=18)
    assert.equal(Math.sign(dot(normal(sub(road.at(-1),road[0])),sub(p,node.p))),side(lane)==='left'?-1:1)
    return {id,door:door.id,node:node.id,side:side(lane),p,kind:building.tags.building}
  }
  const home=frontage(house,path[0],path[0].from),job=frontage(shop,path.at(-1),path.at(-1).to)
  assert(['house','apartments'].includes(home.kind))
  assert.equal(job.kind,'retail')
  const edges=path.map(e=>({id:e.id,from:e.from.id,to:e.to.id,side:side(e),legal:true,
    ms:Math.ceil(e.len/e.limit*60)*100}))
  return {world,network,features,home,job,edges}
}

// Two adult household members and one dependent share a real entrance.
// The public waiting socket is at the job's existing pavement node.
function household({world,home,job,edges}){
  const seed=world.seed,planKey=JSON.stringify([GENERATOR_ID,seed,'world',1])
  const pair={...identities.records.find(r=>r.context.plan.seed===seed).context.pair,generator:GENERATOR_ID}
  const bindings=[0,1,2].map(slot=>({id:JSON.stringify(['resident',home.id,slot]),
    role:'resident/'+home.id+'/'+slot,slot,siteId:home.door,level:0,
    at:[home.p[0],world.groundAt(...home.p),home.p[1]]}))
  const plan={key:planKey,version:1,seed,bindings}
  const residents=bindings.map(({id,role,slot})=>{
    const result=resolveRole({planKey},{entity:id,role,slot,schema:1,planKey,level:0},{plan,pair,lookup})
    assert(result.ok,result.reason)
    assert.equal(result.receipt.siteId,home.door)
    assert.deepEqual(result.receipt.at,bindings[slot].at)
    return {resident:result.receipt.entity,role,home:home.id,occupation:slot===2?'none':job.kind,
      dependent:slot===2,wardrobe:'coat',socialRole:'neighbour',memory:[home.door]}
  })
  const place=({id,node,door,side},kind,occupation='none')=>({id,node,door,side,kind,occupation,
    socket:'use/'+door,open:true,legal:true,usable:true})
  const places=[place(home,'home'),place(job,'work',job.kind),place({...job,id:job.node,door:job.node},'public')]
  const profile=calendars.cases.find(c=>c.seed===seed).state
  const {actor,payer,owner,mode,epoch}=profile
  const state={schema:1,planKey,actor,payer,owner,mode,generation:1,revision:0,history:[],routines:[],
    residents,places,edges,budget:{near:1,far:1}}
  const duration=edges.reduce((sum,e)=>sum+e.ms,0)
  const departure=profile.start.gameMs+60000
  const mid=departure+Math.floor(duration/200)*100
  const shift={start:departure+duration,end:departure+duration+8*3600000}
  function request(snapshot,slot,name,time,tier='near'){
    const {resident:target,role}=residents[slot]
    const binding={schema:1,planKey,role,entity:target}
    const tick=(time-profile.start.gameMs)/100
    const step={tick,gameMs:time,mode,events:[],phase:'step',paused:false}
    const page=advanceCalendar({...profile,planKey,role,target,schedule:[]},step,
      {actor,payer,owner,epoch,authority:'host',binding,phase:'commit',allowSkip:false,admitted:tick,
        command:{id:'clock/'+name,world:planKey,actor,payer,kind:'advanceCalendar',target,revision:0,tick:0,payload:step}})
    assert(page.ok,page.reason)
    const {policy,gameMs}=page.receipt
    assert.equal(gameMs,time)
    const {generation,revision}=snapshot
    const host={authority:'host',phase:'commit',actor,payer,owner,mode,generation,tier,weather:'clear',
      clock:{planKey,mode,policy,gameMs},binding:{...binding,generation}}
    const payload={resident:target,home:home.id,shift,purpose:'work',destination:job.id,
      route:edges.map(e=>e.id),fallback:job.node}
    const command={kind:'chooseRoutine',world:planKey,actor,payer,target,revision,payload}
    const row=(priority,suffix,changes)=>({priority,command:{...command,id:name+'/'+suffix,payload:{...payload,...changes}}})
    // U+10000 precedes U+E000 by UTF-16 code units, unlike scalar order.
    const winner=row(5,String.fromCodePoint(0x10000))
    const rival=row(5,String.fromCharCode(0xe000),{shift:{...shift,end:shift.end-1000}})
    return {host,rows:[rival,winner]}
  }
  return {state,request,departure,mid,shift,duration}
}

function refused(state,{rows,host},reason,field){
  const original=copy({state,rows,host})
  for(const input of [rows,rows.toReversed()]){
    const result=order(state,input,host)
    assert.deepEqual(publish(state,input,host),result)
    assert.deepEqual(result,{ok:false,next:state,events:[],reason,receipt:{field}})
    assert.equal(result.next,state)
  }
  assert.deepEqual({state,rows,host},original)
}

function decide(street,state,{rows,host},activity){
  const before=copy({state,rows,host})
  const command=rows[1].command,context={...host,command}
  const result=order(state,rows,host)
  assert(result.ok,result.reason)
  assert.equal(result.receipt.commandId,command.id)
  assert.equal(result.reason,null)
  assert.equal(result.receipt.activity,activity)
  assert.deepEqual(order(state,rows.toReversed(),host),result)
  assert.deepEqual(commit(state,command.payload,context),result)
  assert.equal(result.events.length,1)
  assert.equal(result.events[0].cause,command.id)
  // The event belongs to the selected occupant and actual fallback site,
  // including after tier changes and a closed door. Publish this revision once.
  const published=publish(state,rows.toReversed(),host)
  assert.deepEqual(published,result)
  assert.deepEqual(published.events[0].subjects,[result.receipt.resident,result.receipt.place])
  assert.equal(published.events[0].detail.revision,state.revision+1)
  const next=result.next
  assert.equal(next.revision,state.revision+1)
  assert.equal(next.history.length,next.revision)
  for(const key of ['resident','door','socket'])assert.equal(new Set(next.routines.map(r=>r[key])).size,next.routines.length)
  for(const tier of ['near','far'])assert(next.routines.filter(r=>r.tier===tier).length<=state.budget[tier])
  const person=state.residents.find(p=>p.resident===command.target)
  for(const key of ['role','resident','home','occupation','wardrobe','socialRole','memory'])
    assert.deepEqual(result.receipt[key],person[key])
  const entry={id:person.resident,wardrobe:person.wardrobe,role:person.role,planKey:state.planKey,
    generation:state.generation,routine:state.routines.find(r=>r.resident===person.resident)}
  const bound=bind({...street,entry},state,result,context)
  assert(bound.ok,bound.reason)
  assert.equal(bound.pose.visible,host.tier==='near')
  const saved=copy(next)
  const retry=order(saved,rows.toReversed(),host)
  assert.deepEqual(publish(saved,rows,host),retry)
  assert.equal(retry.next,saved)
  assert.deepEqual(retry,{...result,next,events:[]})
  assert.deepEqual({state,rows,host},before)
  return {...result,placement:bound.placement}
}

function select(state,{rows,host}){
  const [second,first]=rows
  const blocked={priority:9,command:{...first.command,id:'ineligible',
    payload:{...first.command.payload,home:'other/'+first.command.payload.home}}}
  const preview={...host,phase:'inspect'}
  for(const group of [[blocked,second,first],[first,blocked,second],[second,first,blocked]]){
    for(const orderOfInput of [group,group.toReversed()]){
      const chosen=order(state,orderOfInput,preview)
      assert.deepEqual(publish(state,orderOfInput,preview),chosen)
      assert(chosen.ok,chosen.reason)
      assert.equal(chosen.receipt.commandId,first.command.id)
      assert.equal(chosen.reason,null)
      assert.equal(chosen.next,state)
      assert.deepEqual(chosen.events,[])
    }
  }
  const priority=order(state,[first,{...second,priority:6},blocked],preview)
  assert.equal(priority.receipt.commandId,second.command.id)
  refused(state,{host,rows:[first,{...first,priority:8}]},'duplicate_candidate','context.command.id')
  const newer={...second,command:{...second.command,revision:1}}
  refused(state,{host,rows:[first,newer]},'mixed_revision','context.command.revision')
  const other={...second,command:{...second.command,target:state.residents[1].resident}}
  refused(state,{host,rows:[first,other]},'mixed_target','context.command.target')
  const bad={...second,command:{...second.command,payload:{...second.command.payload,purpose:'visit'}}}
  refused(state,{host,rows:[blocked,bad]},'home_mismatch','input.home')
  refused(state,{host:{...host,authority:'guest'},rows},'guest','context.authority')
  refused(state,{host:{...host,generation:0},rows},'stale_generation','context.generation')
  refused(state,{host:{...host,command:first.command},rows},'ambiguous_command','context.command')
}


// A03 admits one current binding before an A07 host decision. A06 must
// observe the same decision, including inspection and command replay.
function bindingDecisions(state,{host,rows}){
  const command=rows[1].command
  const compare=(prior,scope,allowed)=>{
    const before=copy({prior,scope,rows})
    const context={...scope,command}
    const published=commit(prior,command.payload,context)
    assert.equal(published.ok,allowed)
    if(!allowed){
      assert.equal(published.reason,'no_eligible_binding')
      assert.equal(published.receipt.field,'context.binding')
    }
    const choices=[order(prior,rows,scope),order(prior,rows.toReversed(),scope),
      order(prior,command.payload,context)]
    for(const proposal of choices){
      assert.deepEqual(proposal,published)
      if(!allowed){
        assert.equal(proposal.next,prior)
        assert.deepEqual(proposal.events,[])
      }
    }
    const preview=order(prior,rows,{...scope,phase:'inspect'})
    assert.equal(preview.next,prior)
    assert.deepEqual(preview.events,[])
    assert.equal(preview.reason,published.reason)
    assert.deepEqual(preview.receipt,published.receipt)
    if(allowed){
      assert.equal(published.events.length,1)
      const reopened=copy(published.next)
      const retry=order(reopened,rows.toReversed(),scope)
      assert.equal(retry.next,reopened)
      assert.deepEqual(retry.events,[])
      assert.deepEqual(retry.receipt,published.receipt)
      assert.deepEqual(retry,commit(reopened,command.payload,context))
    }
    assert.deepEqual({prior,scope,rows},before)
    return published
  }

  const legacy=copy(state),plain=copy(host)
  delete legacy.generation
  delete plain.generation
  delete plain.binding.generation
  const old=compare(legacy,plain,true)
  assert.deepEqual(old,evaluate(legacy,command.payload,{...plain,command}))
  // Keep schema-1 refusal details for retained single bindings. A newly
  // denied field must still prevent promotion, even on an untagged save.
  for(const change of [{role:'different'},{planKey:'other'},{player:true}]){
    const scope={...plain,binding:{...plain.binding,...change}}
    const context={...scope,command}
    const canonical=commit(legacy,command.payload,context)
    const resolved=evaluate(legacy,command.payload,context)
    assert.equal(canonical.ok,false)
    assert.equal(canonical.reason,'no_eligible_binding')
    const expected=Object.hasOwn(change,'player')?canonical:resolved
    assert.equal(expected.reason,Object.hasOwn(change,'player')?'no_eligible_binding':'invalid_binding')
    for(const refused of [order(legacy,rows,scope),order(legacy,rows.toReversed(),scope),
      order(legacy,command.payload,context)]){
      assert.deepEqual(refused,expected)
      assert.equal(refused.next,legacy)
      assert.deepEqual(refused.events,[])
    }
  }
  for(const generation of [0,state.generation]){
    const prior={...state,generation},current={...host.binding,generation}
    const scope={...host,generation,binding:current}
    const expected=compare(prior,scope,true)
    const untagged={...scope,binding:plain.binding}
    const denied=[plain.binding,{...current,generation:generation+1},{...current,player:true},
      {...current,planKey:JSON.stringify([GENERATOR_ID,'other','world',1])},{...current,role:'different'}]
    for(const binding of denied)compare(prior,{...scope,binding},false)
    compare(prior,{...scope,binding:denied},false)
    for(const binding of [[current],[current,...denied],[...denied,current]]){
      assert.deepEqual(compare(prior,{...scope,binding},true),expected)
    }
    // A04's resolved single-input API still accepts schema-1 bindings.
    // Only the host ordering path selects among generation-tagged rows.
    const standalone=evaluate(prior,command.payload,{...untagged,command})
    assert(standalone.ok,standalone.reason)
  }
  let reads=0
  const trap={...host.binding}
  Object.defineProperty(trap,'generation',{enumerable:true,get(){reads++;return host.generation}})
  const blocked=order(state,rows,{...host,binding:[trap,host.binding]})
  assert.equal(reads,0)
  assert.equal(blocked.next,state)
  assert.equal(blocked.reason,'invalid_context')
  assert.deepEqual(blocked.events,[])
}


// A08 is a read-only limit check. A07 and A09 return a proposed host
// transition. Compare just their shared placement and reservation facts.
function tripLimits(state,{rows,host},duration){
  const command=rows[1].command,input=command.payload,day=86400000
  const world=(budget,shift=input.shift,route=input.route)=>{
    const current={...state,budget:{...state.budget,far:budget}}
    const payload={...input,shift,route}
    const ctx={...host,command:{...command,payload:copy(payload)}}
    const checked=limits(current,payload,ctx)
    const ordered=order(current,payload,ctx)
    const resumed=resume(current,payload,ctx)
    assert.deepEqual(resumed,ordered)
    assert.deepEqual(checked.events,[])
    if(checked.ok){
      assert.equal(resumed.ok,true)
      for(const [field,value] of Object.entries(checked.record))assert.deepEqual(value,resumed.receipt[field],field)
    }else{
      assert.equal(ordered.next,current)
      assert.deepEqual(ordered.events,[])
      assert.equal(ordered.reason,checked.reason)
      assert.equal(ordered.receipt.field,checked.receipt.field)
    }
    return checked
  }
  const denied=(result,reason,path)=>{
    assert.equal(result.ok,false)
    assert.equal(result.reason,reason)
    assert.equal(result.receipt.field,path)
  }
  for(const budget of [1,Number.MAX_SAFE_INTEGER]){
    const exact={start:duration,end:day-duration}
    assert.deepEqual(world(budget,exact).record.shift,exact)
    denied(world(budget,{...exact,start:duration-1}),'travel_outside_day','input.shift')
    denied(world(budget,{...exact,end:exact.end+1}),'travel_outside_day','input.shift')
  }
  denied(world(0),'tier_full','context.tier')
  denied(world(Number.MAX_SAFE_INTEGER+1),'invalid_budget','state.budget')
  denied(world(1,{start:0,end:day+1}),'invalid_window','input.shift.end')
  denied(world(1,input.shift,[]),'invalid_route','input.route')
  denied(world(1,input.shift,Array(257).fill(input.route[0])),'invalid_route','input.route')
}

function checkpointTrip(state,{host,rows}){
  const chosen=order(state,rows,host)
  const {command}=rows.find(row=>row.command.id===chosen.receipt.commandId)
  const input=command.payload
  const context={...host,command,phase:'inspect',binding:[{...host.binding,role:'stale'},host.binding]}
  const preview=resume(state,input,context)
  assert.equal(preview.next,state)
  assert.deepEqual(preview.events,[])
  assert.deepEqual(preview.receipt,chosen.receipt)
  assert.equal(preview.pending.revision,state.revision)
  assert.deepEqual(preview.pending.context.binding,host.binding)
  assert.deepEqual(preview.pending.context.command,command)
  assert.deepEqual(Object.keys(preview.pending).sort(),['context','input','revision','version'])
  assert.notEqual(preview.pending.input.route,input.route)
  const saved=copy(preview.pending)
  assert.deepEqual(resume(state,saved.input,{...saved.context,pending:saved}),chosen)
  return saved
}

function resumeTrip({state,pending},previous,promote,near){
  const enter=(s=state,p=pending,changes={})=>resume(s,pending.input,{...pending.context,...changes,pending:p})
  const before=copy({state,pending})
  const mid=enter()
  assert.deepEqual(mid.next,previous)
  assert.equal(mid.events.length,1)
  const preview=checkpointTrip(mid.next,promote)
  const next=resume(mid.next,preview.input,{...preview.context,pending:preview})
  assert.deepEqual(next.next,near.next)
  assert.deepEqual(next.events,near.events)
  assert.deepEqual(next.receipt,near.receipt)
  const retry=enter(next.next)
  assert.equal(retry.next,next.next)
  assert.deepEqual(retry.receipt,mid.receipt)
  assert.deepEqual(retry.events,[])
  const refused=(answer,reason,field)=>{
    assert.deepEqual(answer,{ok:false,next:state,events:[],reason,receipt:{field}})
    assert.equal(answer.next,state)
  }
  refused(enter(state,{...pending,version:2}),'unknown_version','context.pending.version')
  refused(enter(state,{...pending,revision:state.revision+1}),'stale_revision','context.pending.revision')
  refused(enter(state,{...pending,cached:mid.receipt}),'invalid_pending','context.pending')
  refused(enter(state,pending,{weather:'storm'}),'pending_mismatch','context.pending.context')
  refused(enter(state,pending,{generation:state.generation+1}),'stale_generation','context.generation')
  // Recompute after the workplace closes. Never hydrate a cached reservation.
  const closed=copy(state)
  closed.places[1].open=false
  const diverted=enter(closed)
  assert.equal(diverted.receipt.redirected,true)
  assert.equal(diverted.receipt.place,pending.input.fallback)
  assert.deepEqual(diverted.next.routines,[diverted.receipt])
  assert.equal(diverted.receipt.resident,mid.receipt.resident)
  assert.deepEqual({state,pending},before)
}

function rejectLossyRoutes(state,{host,rows}){
  const command=rows[1].command
  const input=copy(command.payload)
  const clean=resume(state,input,{...host,command,phase:'inspect'}).pending
  const before=copy({state,host,rows,clean})
  let reads=0
  const edits=[
    route=>Object.setPrototypeOf(route,null),
    route=>Object.setPrototypeOf(route,Object.assign(Object.create(Array.prototype),{
      toJSON(){reads++;return []}
    })),
    route=>Object.setPrototypeOf(route,Object.assign(Object.create(Array.prototype),{
      *[Symbol.iterator](){reads++;yield 'missing'}
    })),
    ...[memo=>memo,memo=>memo.shift].flatMap(select=>[
      (route,memo)=>Object.defineProperty(select(memo),'toJSON',{value(){reads++;return null}}),
      (route,memo)=>Object.setPrototypeOf(select(memo),{toJSON(){reads++;return null}}),
      (route,memo)=>Object.defineProperty(select(memo),'hidden',{value:1}),
      (route,memo)=>{
        const record=select(memo),name=Object.keys(record)[0],value=record[name]
        Object.defineProperty(record,name,{get(){reads++;return value}})
      }
    ]),
    route=>{route.note='unrecorded'},
    route=>Object.defineProperty(route,'hidden',{value:'unrecorded'}),
    route=>{route[Symbol('key')]=true},
    route=>Object.defineProperty(route,'toJSON',{value(){reads++;return []}}),
    (route,memo)=>Object.defineProperty(memo,'route',{enumerable:false}),
    (route,memo)=>Object.defineProperty(memo,'route',{get(){reads++;return route}}),
    route=>{delete route[0]},
    route=>Object.defineProperty(route,'0',{enumerable:false}),
    route=>{const value=route[0];Object.defineProperty(route,'0',{get(){reads++;return value}})},
    route=>{const value=route[0];delete route[0];Object.setPrototypeOf(route,Object.assign(Object.create(Array.prototype),{0:value}))}
  ]
  for(const edit of edits){
    for(const field of ['input','command','stored input','stored command']){
      const request=copy(input),ctx={...host,command:copy(command),pending:copy(clean)}
      const memo={input:request,command:ctx.command.payload,'stored input':ctx.pending.input,
        'stored command':ctx.pending.context.command.payload}[field]
      edit(memo.route,memo)
      const answers=[order(state,request,ctx),resume(state,request,ctx),resume(state,request,{...ctx,phase:'inspect'})]
      const {command:single,...rankedHost}=ctx
      const ranked=[{priority:1,command:{...single,payload:field==='input'?request:single.payload}}]
      answers.push(order(state,ranked,rankedHost))
      if(!field.startsWith('stored')){
        answers.push(limits(state,request,ctx),commit(state,request,ctx))
        const {pending,...plain}=ctx
        answers.push(resume(state,request,{...plain,phase:'inspect'}))
      }
      for(const result of answers){
        assert.equal(result.ok,false,field)
        assert.equal(result.next,state)
        assert.deepEqual(result.events,[])
        assert.equal(Object.hasOwn(result,'pending'),false)
      }
      assert.equal(reads,0)
    }
  }
  // A changing command must not publish one ID and save a different request.
  for(const key of ['payload','id']){
    const live=copy(command)
    const bad=key==='payload'?{...input,route:[]}:'another-decision'
    Object.defineProperty(live,key,{get(){return ++reads>=4?bad:command[key]}})
    const ctx={...host,command:live}
    for(const result of [limits(state,input,ctx),commit(state,input,ctx),order(state,input,ctx),
      resume(state,input,ctx),resume(state,input,{...ctx,phase:'inspect'})]){
      assert.equal(result.ok,false,key)
      assert.equal(result.next,state)
      assert.deepEqual(result.events,[])
      assert.equal(Object.hasOwn(result,'pending'),false)
    }
    assert.equal(reads,0)
  }
  assert.deepEqual({state,host,rows,clean},before)
}

// Keep both waves separate so that the second pass cannot reuse a World,
// traffic cache, owner decision, or already materialised resident.
async function exercise(){
  const pending=new Map(),observations=[]
  for(const control of streets){
    const [seed]=control
    const street=survey(new World(seed,{cacheScale:.2}),control,false)
    const {state,request,departure,mid,duration}=household(street)
    const depart=request(state,0,'depart',departure,'far')
    tripLimits(state,depart,duration)
    rejectLossyRoutes(state,depart)
    select(state,depart)
    bindingDecisions(state,depart)
    const start=decide(street,state,depart,'travel')
    const middle=request(start.next,0,'mid',mid,'far')
    const uncommitted={state:start.next,pending:checkpointTrip(start.next,middle)}
    const far=decide(street,start.next,middle,'travel')
    const promote=request(far.next,0,'promote',mid)
    // One slot per tier. No second adult can take the occupied far slot.
    refused(far.next,request(far.next,1,'rival',mid,'far'),'tier_full','context.tier')
    const other=decide(street,far.next,request(far.next,1,'other',mid),'travel')
    assert.equal(other.receipt.redirected,true)
    assert.equal(other.receipt.place,street.job.node)
    refused(other.next,request(other.next,0,'promote',mid),'tier_full','context.tier')
    refused({...far.next,budget:{near:0,far:1}},promote,'tier_full','context.tier')
    const disrupted=copy(far.next)
    disrupted.edges[0].legal=false
    refused(disrupted,promote,'invalid_edge','input.route[0]')
    const bytes=await saveWorld(street.world,{progress:{state:far.next,promote,uncommitted}})
    const interrupted=decide(street,far.next,promote,'travel')
    assert.deepEqual(interrupted.placement,far.placement)
    pending.set(seed,{bytes,interrupted,depart,start:start.receipt})
  }
  for(const control of streets.toReversed()){
    const [seed]=control
    const {bytes,interrupted,depart,start}=pending.get(seed)
    const restored=await restoreWorld(bytes,{cacheScale:.2})
    const street=survey(restored.world,control,true)
    const {home,job,edges,network}=street
    const {state,promote}=restored.progress
    const {request,shift,duration,mid}=household(street)
    assert.deepEqual(state.edges,edges)
    const near=decide(street,state,promote,'travel')
    assert.deepEqual(near,interrupted)
    resumeTrip(restored.progress.uncommitted,state,promote,near)
    assert.equal(near.next.routines.length,1)
    assert.equal(near.receipt.tier,'near')
    const previous=state.routines[0]
    assert.equal(previous.tier,'far')
    for(const key of ['resident','edge','from','to','side','elapsedMs','wardrobe','memory'])
      assert.deepEqual(near.receipt[key],previous[key])
    const edge=network.edges.get(previous.edge)
    const elapsed=previous.elapsedMs/edges.find(e=>e.id===edge.id).ms
    assert(elapsed>0&&elapsed<1)
    const point=edge.from.p.map((v,k)=>v+(edge.to.p[k]-v)*elapsed)
    assert(dist(point,[near.placement.x,near.placement.z])<1e-8)

    // Promotion frees the far slot, while the worker's reservation stays put.
    const rival=decide(street,near.next,request(near.next,1,'rival',mid,'far'),'travel')
    assert.equal(rival.receipt.place,job.node)
    assert.equal(rival.receipt.redirected,true)
    const both=copy(rival.next)
    both.places[1].open=false
    refused(both,request(both,0,'blocked',shift.start),'unavailable','input.fallback')
    const dependent=request(near.next,2,'dependent',shift.start,'far')
    refused(near.next,dependent,'incompatible_role','input.purpose')

    const arrival=request(near.next,0,'arrive',shift.start)
    const work=decide(street,near.next,arrival,'work')
    assert.deepEqual([work.receipt.side,work.receipt.door,work.receipt.socket],[job.side,job.door,'use/'+job.door])
    assert.deepEqual([work.placement.x,work.placement.z],job.p)
    // A free second socket cannot bypass the busy door. A different door
    // cannot bypass a busy activity socket either.
    const busyDoor=copy(work.next)
    busyDoor.places[1].socket='second/'+job.door
    const waiting=decide(street,busyDoor,request(busyDoor,1,'wait',shift.start,'far'),'recover')
    assert.equal(waiting.receipt.door,job.node)
    const busySocket=copy(work.next)
    busySocket.places[1].open=false
    busySocket.places[2].socket=work.receipt.socket
    assert.notEqual(busySocket.places[2].door,work.receipt.door)
    refused(busySocket,request(busySocket,1,'wait',shift.start,'far'),'unavailable','input.fallback')
    const closed=copy(work.next)
    closed.places[1].open=false
    const replay=order(closed,arrival.rows.toReversed(),arrival.host)
    assert.equal(replay.next,closed)
    assert.deepEqual(replay.events,[])
    assert.deepEqual(replay.receipt,work.receipt)
    for(const unavailable of ['legal','usable','open','absent','storm']){
      const prior=copy(work.next)
      const redirect=request(prior,0,'redirect',shift.start+100)
      if(unavailable==='storm')redirect.host.weather='storm'
      else if(unavailable==='absent')prior.places.splice(1,1)
      else prior.places[1][unavailable]=false
      const safe=decide(street,prior,redirect,'recover')
      assert.equal(safe.receipt.redirected,true)
      assert.equal(safe.receipt.place,job.node)
      assert.deepEqual([safe.placement.x,safe.placement.z],network.nodes.get(job.node).p)
      assert.deepEqual(safe.next.routines,[safe.receipt])
      assert.notEqual(safe.receipt.socket,work.receipt.socket)
    }
    const blocked=copy(closed)
    blocked.places[2].usable=false
    refused(blocked,request(blocked,0,'no-socket',shift.start+100),'unavailable','input.fallback')
    const back=decide(street,work.next,request(work.next,0,'end',shift.end),'return')
    assert.equal(back.receipt.from,job.node)
    assert.equal(back.receipt.to,edges.at(-1).from)
    const rest=decide(street,back.next,request(back.next,0,'rest',shift.end+duration),'rest')
    assert.deepEqual([rest.receipt.door,rest.receipt.side],[home.door,home.side])
    assert.deepEqual([rest.placement.x,rest.placement.z],home.p)
    const late=order(rest.next,depart.rows,depart.host)
    assert.deepEqual(publish(rest.next,depart.rows.toReversed(),depart.host),late)
    assert.deepEqual(late.receipt,start)
    assert.equal(late.next,rest.next)
    assert.deepEqual(late.events,[])
    observations.push({seed,home:home.id,work:job.id,side:work.receipt.side,edge:near.receipt.edge,
      elapsedMs:near.receipt.elapsedMs,revision:rest.next.revision,resident:rest.receipt.resident})
  }
  assert.deepEqual(observations.map(row=>row.seed),['00','0'])
  assert.notEqual(observations[0].edge,observations[1].edge)
  return observations
}

test('ordered resident budgets, generated doors and public fallback survive cold promotion',async()=>{
  await exercise()
})
