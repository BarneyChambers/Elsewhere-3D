import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {World,GENERATOR_ID,saveWorld,restoreWorld} from '../Elsewhere/src/index.js'
import {StreetNetwork,streetTiles,trafficTileSize} from '../Elsewhere/src/traffic-network.js'
import {centerBox,dist,sub,normal,dot} from '../Elsewhere/src/math.js'
import {resolveRole} from '../Elsewhere/src/world-depth/id/contract.js'
import {advanceCalendar} from '../src/world-depth/clock/contract.js'
import {chooseRoutine} from '../src/world-depth/life/contract.js'

const read=path=>JSON.parse(readFileSync(new URL(path,import.meta.url),'utf8'))
const {records}=read('../Elsewhere/src/world-depth/id/examples.json')
const {cases}=read('../src/world-depth/clock/examples.json')
const copy=x=>JSON.parse(JSON.stringify(x))
const side=e=>e.way.includes('/pavement-1/')?'left':'right'

// Surveyed doors and walking nodes only. Rebuild the lanes, reverse turns,
// kerb clearances, frontage sides and travel times from the pinned atlas.
const controls=[
  ['0','3b~baaabaab/lot3-0','28~baaaa/lot0-5',
    ['8429,-6400','6400,-4730','819,-137','506,-303','719,-1129','6400,-5805']],
  ['00','36~bba/lot4-12','36~baa/lot0-8',
    ['32000,24763','24962,19200','23081,17714','19200,14646','8767,6400']]
]
function survey(world,[seed,house,shop,nodes],reverse=false){
  assert.equal(world.seed,seed)
  assert.equal(world.generatorId,GENERATOR_ID)
  const network=new StreetNetwork()
  const tiles=streetTiles(world,world.home.p)
  for(const {id,patch} of reverse?tiles.reverse():tiles)network.attach(id,patch)
  const centre=world.home.p.map(v=>Math.floor(v/trafficTileSize+.5)*trafficTileSize)
  const area=centerBox(centre,2.5*trafficTileSize+48)
  const features=new Map(world.query(area,19).map(f=>[f.id,f]))
  const path=nodes.slice(1).map((to,i)=>{
    const choices=network.nodes.get('w'+nodes[i]).next.filter(e=>e.walk&&e.to.id==='w'+to&&
      /\/pavement-?1\//.test(e.way)&&features.get(e.way)?.tags.footway==='sidewalk')
    assert.equal(choices.length,1)
    return choices[0]
  })
  const back=path.slice().reverse().map(e=>e.to.next.find(b=>b.walk&&b.to===e.from&&b.way===e.way))
  for(const route of [path,back]){
    assert.equal(route[0].walkStart,0)
    assert.equal(route.at(-1).walkEnd,0)
    for(const [i,e] of route.entries()){
      assert(e.walk&&e.len>0&&e.limit>0)
      if(i)assert(network.turns(route[i-1]).includes(e))
    }
  }
  function frontage(lot,e,node){
    const id='p0/0/0/ward/'+lot
    const building=features.get(id),door=features.get(id+'/door')
    for(const f of [building,door])assert(!['no','private','customers','destination'].includes(f.tags.access))
    assert.equal(door.tags.entrance,'main')
    const street=features.get(e.way).p,p=door.p[0]
    assert(dist(p,node.p)<=18)
    const sign=Math.sign(dot(normal(sub(street.at(-1),street[0])),sub(p,node.p)))
    assert.equal(sign,side(e)==='left'?-1:1)
    return {id,node:node.id,door:door.id,p,side:side(e),kind:building.tags.building}
  }
  const first=path[0],last=path.at(-1)
  const home=frontage(house,first,first.from),job=frontage(shop,last,last.to)
  assert(['house','apartments'].includes(home.kind))
  assert.equal(job.kind,'retail')
  const edges=path.map(e=>({id:e.id,from:e.from.id,to:e.to.id,legal:true,side:side(e),
    ms:Math.ceil(e.len/e.limit*60)*100}))
  return {home,job,edges}
}

function commute(seed,{home,job,edges}){
  const planKey=JSON.stringify([GENERATOR_ID,seed,'world',1])
  const pair={...records.find(r=>r.context.plan.seed===seed).context.pair,generator:GENERATOR_ID}
  const profile=cases.find(c=>c.seed===seed).state
  const {actor,payer,owner,epoch,mode}=profile
  // Fixture worker and waiting slot. The public refuge is at the arrival
  // foot node, so a closed shop never implies a second, invented route.
  const resident=JSON.stringify(['worker',home.id]),role='resident'
  const inputId={schema:1,planKey,role,entity:resident,level:0,slot:0}
  const bindings=[{role,id:resident,siteId:home.door,at:[home.p[0],0,home.p[1]],level:0,slot:0}]
  const resolved=resolveRole({planKey},inputId,{pair,plan:{key:planKey,seed,version:1,bindings},
    lookup:(plan,name)=>plan.bindings.find(r=>r.role===name)})
  assert(resolved.ok,resolved.reason)
  const binding={schema:1,planKey,role,entity:resolved.receipt.entity}
  const person={resident,role,home:home.id,occupation:job.kind,wardrobe:'coat',socialRole:'neighbour',
    dependent:false,memory:[home.door]}
  const place=({id,node,door,side},kind,occupation='none')=>({id,node,door,side,kind,occupation,
    open:true,legal:true,usable:true,socket:'use/'+door})
  const state={schema:1,planKey,actor,payer,owner,revision:0,history:[],routines:[],edges,
    residents:[person],budget:{near:1,far:2},places:[place(home,'home'),place(job,'work',job.kind),
      place({...job,id:job.node,door:job.node},'public')]}
  const start=profile.start.gameMs+60000
  const duration=edges.reduce((sum,e)=>sum+e.ms,0)
  const shift={start:start+duration,end:start+duration+8*3600000}
  const input={resident,home:home.id,shift,purpose:'work',destination:job.id,
    route:edges.map(e=>e.id),fallback:job.node}
  function request(prior,id,gameMs,tier='near'){
    const tick=(gameMs-profile.start.gameMs)/100
    const payload={tick,gameMs,phase:'step',mode,events:[],paused:false}
    const calendar=advanceCalendar({...profile,schedule:[],planKey,role,target:resident},payload,
      {actor,payer,owner,epoch,authority:'host',binding,phase:'commit',admitted:tick,allowSkip:false,
        command:{id:'calendar-1',world:planKey,actor,payer,kind:'advanceCalendar',target:resident,
          revision:0,tick:0,payload}})
    assert(calendar.ok,calendar.reason)
    assert.equal(calendar.receipt.gameMs,gameMs)
    return {actor,payer,owner,authority:'host',binding,phase:'commit',tier,weather:'clear',
      clock:{planKey,gameMs:calendar.receipt.gameMs},command:{id,world:planKey,actor,payer,
        kind:'chooseRoutine',target:resident,revision:prior.revision,payload:copy(input)}}
  }
  function commit(prior,context,activity){
    const before=copy(prior)
    const result=chooseRoutine(prior,input,context)
    assert(result.ok,result.reason)
    assert.deepEqual(prior,before)
    assert.equal(result.events.length,1)
    assert.equal(result.next.revision,prior.revision+1)
    assert.deepEqual(result.next.routines,[result.receipt])
    assert.equal(result.receipt.activity,activity)
    for(const key of ['resident','role','occupation','wardrobe','socialRole','memory','home'])
      assert.deepEqual(result.receipt[key],person[key])
    assert.deepEqual(result.receipt.route,input.route)
    return result
  }
  function reject(prior,context,reason,field,payload=input){
    const before=copy(prior)
    for(let i=0;i<2;i++){
      const result=chooseRoutine(prior,payload,context)
      assert.deepEqual(result,{ok:false,next:prior,events:[],reason,receipt:{field}})
      assert.equal(result.next,prior)
    }
    assert.deepEqual(prior,before)
  }
  return {state,input,start,duration,shift,request,commit,reject}
}

for(const control of controls){
  const [seed]=control
  test('the same resident completes a reversible commute after reload on '+JSON.stringify(seed),async()=>{
    const world=new World(seed,{cacheScale:.2})
    const street=survey(world,control)
    const {home,job,edges}=street
    const {state,input,start,duration,shift,request,commit,reject}=commute(seed,street)
    const first=request(state,'depart',start,'far')
    const preview=chooseRoutine(state,input,{...first,phase:'inspect'})
    assert.equal(preview.next,state)
    assert.deepEqual(preview.events,[])
    const departure=commit(state,first,'travel')
    assert.deepEqual(preview.receipt,departure.receipt)
    const mid=start+Math.floor(duration/200)*100
    const far=commit(departure.next,request(departure.next,'mid',mid,'far'),'travel')
    const promotion=request(far.next,'promote',mid)
    const saved=await saveWorld(world,{progress:{state:far.next,input,context:promotion}})
    const calculated=commit(far.next,promotion,'travel')
    const restored=await restoreWorld(saved,{cacheScale:.2})
    assert.deepEqual(survey(restored.world,control,true),street)
    const recovered=restored.progress
    const near=chooseRoutine(recovered.state,recovered.input,recovered.context)
    assert.deepEqual(near,calculated)
    assert.equal(near.receipt.tier,'near')
    assert.equal(far.receipt.tier,'far')
    for(const key of ['edge','elapsedMs','side','from','to','resident','memory'])
      assert.deepEqual(near.receipt[key],far.receipt[key])
    const arrival=request(near.next,'arrive',shift.start)
    const work=commit(near.next,arrival,'work')
    assert.deepEqual([work.receipt.edge,work.receipt.door,work.receipt.side],[null,job.door,job.side])
    const back=commit(work.next,request(work.next,'leave',shift.end),'return')
    assert.equal(back.receipt.from,job.node)
    assert.equal(back.receipt.to,edges.at(-1).from)
    const rest=commit(back.next,request(back.next,'rest',shift.end+duration),'rest')
    assert.deepEqual([rest.receipt.to,rest.receipt.door,rest.receipt.side],[home.node,home.door,home.side])
    const delayed=chooseRoutine(rest.next,input,first)
    assert.deepEqual(delayed,{...departure,next:rest.next,events:[]})
    assert.equal(delayed.next,rest.next)
    reject(rest.next,{...first,weather:'storm'},'id_conflict','context.command.id')

    const closed=copy(near.next)
    closed.places[1].open=false
    const recovery=commit(closed,arrival,'recover')
    assert.equal(recovery.receipt.place,input.fallback)
    assert.equal(recovery.receipt.to,job.node)
    closed.places[2].usable=false
    reject(closed,arrival,'unavailable','input.fallback')
    const repeated=copy(input)
    repeated.route[1]=repeated.route[0]
    reject(state,{...first,command:{...first.command,payload:repeated}},'invalid_edge','input.route[1]',repeated)
    const cut=copy(state)
    cut.edges[1].legal=false
    reject(cut,first,'invalid_edge','input.route[1]')
    const dependent=copy(state)
    dependent.residents[0].dependent=true
    reject(dependent,first,'incompatible_role','input.purpose')
    const corrupt=copy(work.next)
    corrupt.routines[0].side=corrupt.history.at(-1).receipt.side=job.side==='left'?'right':'left'
    reject(corrupt,arrival,'invalid_history','state.history')
  })
}
