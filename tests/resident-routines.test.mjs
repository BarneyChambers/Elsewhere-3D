import {residentAck} from './helpers/resident-ack.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {gunzipSync} from 'node:zlib'
import {AnimationMixer,Group,Scene,Texture,Vector3} from 'three'
import {clone} from 'three/addons/utils/SkeletonUtils.js'
import {World,GENERATOR_ID,saveWorld,restoreWorld} from '../Elsewhere/src/index.js'
import {StreetNetwork,streetTiles,trafficTileSize} from '../Elsewhere/src/traffic-network.js'
import {centerBox,dist,sub,normal,dot} from '../Elsewhere/src/math.js'
import {generateAppearance} from '../Elsewhere/characters/appearance.js'
import {resolveRole} from '../Elsewhere/src/world-depth/id/contract.js'
import {advanceCalendar} from '../src/world-depth/clock/contract.js'
import {chooseRoutine} from '../src/world-depth/life/contract.js'
import {animateRoutine} from '../src/human/routine.js'
import {receiveChooseRoutine} from '../src/world-depth/life/client/receive.js'
import {motionReference} from '../tools/human/benchmark.mjs'
import {motionClips} from '../src/stride.js'
import {createLibrary,HumanAvatar} from '../src/human/avatar.js'
import {StreetActors} from '../src/street-actors.js'
import {resolveRole as lookup} from '../Elsewhere/src/world-depth/resolve.js'
import {routinePresentation} from './helpers/resident-pose.mjs'
import {routineRequests,continuity} from './helpers/resident-intent.mjs'
import {routineRecovery} from './helpers/resident-sync.mjs'
import {residentVisibility} from './helpers/resident-visibility.mjs'
import {residentRelease} from './helpers/resident-release.mjs'
import {residentProgress} from './helpers/resident-progress.mjs'
import {residentReferral} from './helpers/resident-secondary.mjs'

const read=path=>JSON.parse(readFileSync(new URL(path,import.meta.url),'utf8'))
const {cases}=read('../src/world-depth/clock/examples.json')
const {records}=read('../Elsewhere/src/world-depth/id/examples.json')

// Compute real routes between distinct public doors, with reversible traffic
// edges and correct frontage sides. No authored roads or resident coordinates.

const side=e=>e.way.includes('/pavement-1/')?'left':'right'
const sorted=rows=>Array.from(rows).sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0)
const privateEntry=f=>['no','private','customers','destination'].includes(f?.tags.access)
const employment=['retail','office','commercial']
const housing=['house','apartments','detached','semidetached_house']

function district(world,reverse=false){
  const network=new StreetNetwork()
  const tiles=[],features=new Map(),centres=[]
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)
    centres.push([world.home.p[0]+i*5*trafficTileSize,world.home.p[1]+j*5*trafficTileSize])
  for(const [i,j] of [[-2,0],[2,0],[0,-2],[0,2]])
    centres.push([world.home.p[0]+i*5*trafficTileSize,world.home.p[1]+j*5*trafficTileSize])
  for(const focus of reverse?centres.reverse():centres){
    const local=streetTiles(world,focus)
    tiles.push(...(reverse?local.reverse():local))
    const centre=focus.map(v=>Math.floor(v/trafficTileSize+.5)*trafficTileSize)
    const area=centerBox(centre,2.5*trafficTileSize+48)
    for(const f of world.query(area,19))features.set(f.id,f)
  }
  for(const {id,patch} of tiles)network.attach(id,patch)
  const reverseOf=e=>e.to.next.find(b=>b.walk&&b.to===e.from&&b.way===e.way)
  const pavements=sorted(network.edges.values()).filter(e=>e.walk&&e.len>0&&e.limit>0&&
    /\/pavement-?1\//.test(e.way)&&features.get(e.way)?.tags.footway==='sidewalk'&&reverseOf(e))
  const eligible=new Set(pavements)
  const doors=sorted(features.values()).flatMap(f=>{
    if(f.tags.entrance!=='main'||privateEntry(f)||!f.id.endsWith('/door'))return []
    const id=f.id.slice(0,-5),building=features.get(id)
    if(!building||privateEntry(building))return []
    return [{id,door:f.id,p:f.p[0],kind:building.tags.building}]
  })
  const block=([x,y])=>Math.floor(x/20)+','+Math.floor(y/20)
  const nearby=Map.groupBy(doors,d=>block(d.p))
  function frontage(e,node,kinds){
    const line=features.get(e.way).p
    const axis=normal(sub(line.at(-1),line[0]))
    const choices=[]
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
      const rows=nearby.get(block([node.p[0]+i*20,node.p[1]+j*20]))
      if(rows)choices.push(...rows)
    }
    return choices.filter(d=>kinds.includes(d.kind)&&dist(d.p,node.p)<=18&&
      Math.sign(dot(axis,sub(d.p,node.p)))===(side(e)==='left'?-1:1))
      .sort((a,b)=>dist(a.p,node.p)-dist(b.p,node.p)).map(d=>({...d,side:side(e),node:node.id}))
  }
  const starts=new Map(),ends=new Map()
  for(const e of pavements){
    if(e.len<4)continue
    if(e.walkStart===0){
      const homes=frontage(e,e.from,housing)
      if(homes.length)starts.set(e,homes)
    }
    if(e.walkEnd===0){
      const jobs=frontage(e,e.to,employment)
      if(jobs.length)ends.set(e,jobs)
    }
  }
  const rows=[]
  for(const [first,homes] of starts){
    const pending=[[first]],seen=new Set([first])
    for(const path of pending){
      const last=path.at(-1)
      const jobs=ends.get(last)
      if(jobs&&path.reduce((sum,e)=>sum+e.len,0)>10&&first.from!==last.to)
        rows.push({homes,jobs,path})
      if(path.length>10)continue
      for(const next of network.turns(last)){
        if(seen.has(next)||!eligible.has(next)||path.some(e=>e.from===next.to))continue
        if(!network.turns(reverseOf(next)).includes(reverseOf(last)))continue
        seen.add(next)
        pending.push([...path,next])
      }
    }
  }
  const sites=new Set(),nodes=new Set(),pairs=[]
  const ok=d=>!sites.has(d.id)&&!nodes.has(d.node)
  for(const {homes,jobs,path} of rows.sort((a,b)=>(a.path.length===1)-(b.path.length===1)||a.path.length-b.path.length)){
    const home=homes.find(ok),job=jobs.find(ok)
    if(!home||!job)continue
    for(const spot of [home,job]){
      sites.add(spot.id)
      nodes.add(spot.node)
    }
    const edges=path.map(e=>({id:e.id,from:e.from.id,to:e.to.id,legal:true,side:side(e),
      ms:Math.ceil(e.len/e.limit*60)*100}))
    pairs.push({home,job,edges})
  }
  return {network,features,pairs,tileOrder:tiles.map(t=>t.id),summary:{seed:world.seed,tiles:tiles.length,pavements:pavements.length,
    eligibleHomes:starts.size,eligibleJobs:ends.size,combinations:rows.length,pairs:pairs.length,
    uses:Object.fromEntries(Object.entries(Object.groupBy(doors,d=>d.kind)).map(([k,v])=>[k,v.length]))}}
}

const duration=p=>p.edges.reduce((n,e)=>n+e.ms,0)
const midpoint=p=>Math.floor(duration(p)/200)*100
function awayFromTurn(edges,t){
  for(const e of edges){
    if(t<e.ms)return t+1500<e.ms
    t-=e.ms
  }
  return false
}

function assignments(world,reverse){
  assert.equal(world.generatorId,GENERATOR_ID)
  const districtData=district(world,reverse)
  const {pairs,network}=districtData
  pairs.sort((a,b)=>duration(a)-duration(b))
  const first=pairs.find(p=>awayFromTurn(p.edges,midpoint(p)))
  assert(first,'a legal uninterrupted mid-commute stride')
  const offset=midpoint(first)
  const selected=pairs.filter(p=>awayFromTurn(p.edges,offset)).slice(0,20)
  assert.equal(selected.length,20,'20 separate eligible home and workplace pairs')
  assert.equal(selected[0],first)
  for(const {home,job,edges} of selected){
    assert.notEqual(home.node,job.node)
    const lanes=edges.map(e=>network.edges.get(e.id))
    const returns=lanes.toReversed().map(e=>e.to.next.find(b=>b.walk&&b.to===e.from&&b.way===e.way))
    for(const route of [lanes,returns]){
      assert.equal(route[0].walkStart,0)
      assert.equal(route.at(-1).walkEnd,0)
      for(let index=1;index<route.length;index++)assert(network.turns(route[index-1]).includes(route[index]))
    }
  }
  return {...districtData,selected,offset}
}


// Bind the test household to the resident's actual home in this world.
const HOUR=3600000,DAY=24*HOUR,DEPART=8*HOUR+60000,END=17*HOUR
const place=({id,node,door,side},kind,occupation='none')=>({id,node,door,side,kind,occupation,
  open:true,legal:true,usable:true,socket:'use/'+door})

function register(world,selected){
  const {seed}=world
  const pair={...records.find(r=>r.context.plan.seed===seed).context.pair,generator:GENERATOR_ID}
  assert.equal(pair.generator,world.generatorId)
  const planKey=JSON.stringify([world.generatorId,seed,'world',1])
  const profile=cases.find(c=>c.seed===seed).state
  const {actor,payer,owner}=profile
  const bindings=selected.map(({home},i)=>({
    role:'resident/'+home.id,id:JSON.stringify(['resident',home.id]),siteId:home.door,slot:i,level:0,
    at:[home.p[0],world.groundAt(...home.p),home.p[1]]
  }))
  const plan={key:planKey,version:1,seed,bindings}
  const residents=[],places=[],inputs=[],edges=new Map()
  for(const [i,row] of selected.entries()){
    const {home,job}=row,person=bindings[i]
    const binding={schema:1,planKey,role:person.role,entity:person.id}
    const checked=resolveRole({planKey},{...binding,level:0,slot:i},{pair,plan,
      lookup})
    assert(checked.ok,checked.reason)
    assert.deepEqual(checked.receipt.at,person.at)
    assert.equal(checked.receipt.siteId,home.door)
    const dependent=i===selected.length-1
    const resident=checked.receipt.entity
    residents.push({resident,role:person.role,home:home.id,occupation:dependent?'none':job.kind,
      wardrobe:'coat',socialRole:'neighbour',dependent,memory:[home.door]})
    places.push(place(home,'home'),place(job,dependent?'social':'work',job.kind),
      place({...job,id:job.node,door:job.node},'public'))
    for(const edge of row.edges){
      if(edges.has(edge.id))assert.deepEqual(edge,edges.get(edge.id))
      edges.set(edge.id,edge)
    }
    const shift={start:DEPART+row.edges.reduce((n,e)=>n+e.ms,0),end:END}
    assert(shift.start<9*HOUR)
    inputs.push({resident,home:home.id,shift,purpose:dependent?'visit':'work',
      destination:job.id,route:row.edges.map(e=>e.id),fallback:job.node})
  }
  assert.equal(new Set(places.map(p=>p.id)).size,60)
  assert.equal(new Set(places.map(p=>p.door)).size,60)
  const state={schema:1,planKey,actor,payer,owner,revision:0,generation:11,history:[],routines:[],
    edges:[...edges.values()],residents,budget:{near:20,far:20},places}
  const clock={...profile,schedule:[],planKey,role:residents[0].role,target:residents[0].resident}
  return {state,clock,inputs}
}

function advance(prior,gameMs){
  if(gameMs===prior.gameMs)return prior
  const {actor,payer,owner,epoch,mode,target,role,planKey,revision}=prior
  const tick=prior.tick+(gameMs-prior.gameMs)/100
  const payload={tick,gameMs,phase:'step',mode,events:[],paused:false}
  const next=advanceCalendar(prior,payload,{actor,payer,owner,epoch,authority:'host',
    binding:{schema:1,planKey,role,entity:target},phase:'commit',admitted:tick-prior.tick,allowSkip:false,
    command:{id:'calendar-'+(revision+1),world:planKey,actor,payer,kind:'advanceCalendar',target,
      revision,tick:prior.tick,payload}})
  assert(next.ok,[next.reason,next.receipt.field].join(' '))
  assert.equal(next.receipt.gameMs,gameMs)
  assert.equal(next.receipt.local.day,1+Math.floor(gameMs/DAY))
  assert.equal(next.receipt.tick,tick)
  return next.next
}

function request(state,clock,i,input,label,tier='near',weather='clear'){
  const {actor,payer,owner,generation,planKey}=state
  return {actor,payer,owner,authority:'host',generation,phase:'commit',tier,weather,
    binding:{schema:1,planKey,role:state.residents[i].role,entity:input.resident},
    clock:{planKey,gameMs:clock.gameMs},
    command:{id:label+'/'+i,world:planKey,actor,payer,kind:'chooseRoutine',target:input.resident,
      revision:state.revision,payload:structuredClone(input)}}
}


const sha=data=>createHash('sha256').update(data).digest('hex')
const digest=data=>sha(JSON.stringify(data))

// Shared motion source, but a different skeleton, mixer, skin and wardrobe
// for each fitted person. This observes posed geometry without requiring a GPU.
async function models(){
  const bytes=id=>gunzipSync(readFileSync(new URL('../assets/human/'+id+'.bin',import.meta.url)))
  const library=await createLibrary(bytes,async()=>new Texture())
  let reference
  function dispose(){
    reference?.scene.traverse(o=>{o.geometry?.dispose();o.material?.dispose()})
    reference?.skeleton.dispose()
    library.dispose()
  }
  try{
    reference=await motionReference('hiker')
    const {clips}=motionClips(reference.animations,reference.skeleton,'hiker',true)
    function fit(state,index,stage){
      const {resident,role,wardrobe}=state.residents[index]
      const scene=clone(reference.scene)
      scene.updateMatrixWorld(true)
      const source=scene.getObjectByProperty('isSkinnedMesh',true).skeleton
      const avatar=new HumanAvatar(library,source,1)
      const mount=new Group(),mixer=new AnimationMixer(scene)
      function close(){
        mixer.stopAllAction()
        mixer.uncacheRoot(scene)
        avatar.dispose()
        mount.removeFromParent()
        source.dispose()
      }
      try{
        const seed=parseInt(digest([state.planKey,resident]).slice(0,8),16)
        const person=generateAppearance(seed,'Builder')
        person.style.outer=wardrobe
        avatar.fit(person)
        mount.visible=mount.matrixAutoUpdate=false
        mount.add(avatar.root)
        mount.updateMatrix()
        stage.add(mount)
        const entry={id:resident,role,wardrobe,generation:state.generation,planKey:state.planKey,
          avatar,mixer,clips,mount}
        return {entry,source,person,look:digest(person),close}
      }catch(error){close();throw error}
    }
    return {fit,dispose}
  }catch(error){dispose();throw error}
}

// Exercise a fitted body before its first acknowledged frame. The foreground
// scene and its twenty people stay untouched during this worker handoff.
function pendingFits(state,fit,ctx,result,local){
  const scene=new Scene()
  const street=new StreetActors({quality:2,origin:[0,0],scene},[])
  const fitted=[]
  function attach(){
    const actor=fit(state,0,scene)
    fitted.push(actor)
    const {entry}=actor
    const access={planKey:entry.planKey,resident:entry.id,generation:entry.generation,
      ownerId:state.owner,local:{},owner:{}}
    return {...local(0),entry,access}
  }
  try{
    const first=attach(),duplicate=attach()
    const before=structuredClone(ctx)
    before.command.id+='/earlier'
    const old=chooseRoutine(state,before.command.payload,before)
    assert(old.ok&&result.ok)
    assert.equal(old.receipt.revision,result.receipt.revision)
    const streetReply=(human,context,response)=>
      street.routineProgress(human,state,{context,result:response},human.access.owner)
    assert(street.requestRoutine(first,state,before))
    assert.equal(street.requestRoutine(duplicate,state,ctx),false)
    assert.equal(street.presentRoutine(duplicate,state,result,ctx).reason,'duplicate_resident')
    const fresh={...first,access:{...first.access,owner:{},local:{}}}
    assert(street.requestRoutine(fresh,state,ctx))
    assert.equal(streetReply(first,before,old).status,'superseded')
    assert.equal(street.presentRoutine(first,state,old,before).reason,'superseded')
    assert.equal(first.entry.routine,undefined)
    assert.equal(street.routines.size,0)
    const invalid=structuredClone(ctx)
    invalid.generation++
    assert.equal(street.requestRoutine(first,state,invalid),false)
    assert.equal(streetReply(fresh,ctx,result).status,'resolved')
    assert.equal(street.releaseRoutine(first.entry),true)
    scene.add(first.entry.mount)
    assert.equal(street.presentRoutine(first,state,result,ctx).reason,'stale_rig')
    first.entry.mount.removeFromParent()
    assert(street.requestRoutine(duplicate,state,ctx))
    assert.equal(street.routines.size,0)
    street.reset()
    assert.equal(duplicate.entry.mount.parent,null)
    assert.equal(streetReply(duplicate,ctx,result).status,'superseded')
    scene.add(duplicate.entry.mount)
    assert.equal(street.requestRoutine(duplicate,state,ctx),false)
    assert.equal(street.presentRoutine(duplicate,state,result,ctx).reason,'stale_rig')
    assert.equal(duplicate.entry.routine,undefined)
    assert.equal(street.routines.size,0)
  }finally{
    street.reset()
    for(const actor of fitted)actor.close()
    assert.equal(scene.children.length,0)
  }
}

function cast(state,fit){
  const stage=new Scene(),bodies=[]
  const view={quality:2,origin:[0,0],scene:stage}
  const street=new StreetActors(view,[])
  function close(){
    street.reset()
    for(const p of bodies)p.close()
    assert.equal(stage.children.length,0)
  }
  try{
    for(const i of state.residents.keys())bodies.push(fit(state,i,stage))
    stage.updateMatrixWorld(true)
    for(const {entry} of bodies)entry.avatar.pose.skeleton.update()
    for(const key of [p=>p.entry.id,p=>p.look,p=>p.source,p=>p.entry.avatar.body,
      p=>p.entry.avatar.pose.skeleton,p=>p.entry.mixer])
      assert.equal(new Set(bodies.map(key)).size,20)
    function check(visible){
      assert.equal(stage.children.length,20)
      assert.equal(street.routines.size,20)
      const installed=new Set(bodies.map(p=>p.entry.avatar.body))
      let mounted=0,meshCount=0,faces=0
      stage.traverse(node=>{
        if(installed.has(node))mounted++
        if(node.isMesh){
          meshCount++
          faces+=(node.geometry.index?.count??node.geometry.getAttribute('position').count)/3
        }
      })
      assert.equal(mounted,20)
      assert(meshCount>=20&&faces>0)
      assert.equal(stage.children.filter(m=>m.visible).length,visible)
      for(const {entry,person,look} of bodies){
        assert.equal(street.routines.get(entry.id).entry,entry)
        assert.equal(entry.mount.parent,stage)
        assert.equal(entry.mount.children.length,1)
        assert.equal(entry.avatar.root.parent,entry.mount)
        assert.equal(entry.avatar.body.skeleton,entry.avatar.pose.skeleton)
        assert.equal(entry.avatar.person,person)
        assert.equal(digest(person),look)
        assert.equal(person.style.outer,entry.wardrobe)
      }
      return {mounted,visible,meshCount,faces}
    }
    return {street,view,bodies,check,close}
  }catch(error){close();throw error}
}

function frame({entry,look}){
  const {avatar,mount}=entry
  const pose=avatar.pose
  assert.equal(pose.skeleton.bones.length,53)
  assert(pose.skeleton.boneMatrices.every(Number.isFinite))
  const root=mount.position.toArray()
  const points=['head','pelvis','hand_l','hand_r','foot_l','foot_r'].map(name=>
    pose.at[name].bone.getWorldPosition(new Vector3()).toArray())
  const skin=avatar.body.getVertexPosition(80,new Vector3()).applyMatrix4(avatar.body.matrixWorld).toArray()
  assert([...root,...points.flat(),...skin].every(Number.isFinite))
  return {id:entry.id,visible:mount.visible,look,root,points,skin,blink:avatar.face.blink??null,
    bones:sha(pose.skeleton.boneMatrices)}
}
const relative=(p,q)=>p.map((value,index)=>value-q[index])
function movement(a,b){
  assert.equal(a.id,b.id)
  assert.equal(a.look,b.look)
  assert.notEqual(a.bones,b.bones)
  return Math.max(...a.points.map((p,i)=>Math.hypot(...relative(relative(p,a.root),
    relative(b.points[i],b.root)))))
}

const options={cacheScale:.08}
const copy=structuredClone
const round=n=>Number(n.toFixed(6))
const spread=values=>[round(Math.min(...values)),round(Math.max(...values))]
const expectClip={travel:'walk',return:'walk',work:'PickUp_Table',visit:'Idle_Talking_Loop',
  rest:'LayToIdle',recover:'Standing'}
const identityFields=['resident','role','home','occupation','socialRole','wardrobe','memory']
function stable(routine,person){
  for(const key of identityFields)assert.deepEqual(routine[key],person[key])
}
function compareMovement(a,b,network,moving){
  const joints=[],speeds=[]
  for(const [i,old] of a.entries()){
    const next=b[i],one=old.observed,two=next.observed
    const length=movement(one,two)
    assert(length>.005,[i,'unchanged articulation',length].join(' '))
    joints.push(length)
    if(moving){
      const {activity,edge,side,gameMs}=old.decision.receipt
      assert.equal(next.decision.receipt.edge,edge)
      assert.equal(next.decision.receipt.side,side)
      const lane=network.edges.get(edge)
      const seconds=(next.decision.receipt.gameMs-gameMs)/6000
      const dx=two.root[0]-one.root[0],dz=two.root[2]-one.root[2]
      const speed=Math.hypot(dx,dz)/seconds
      assert.equal(Math.sign(dx*lane.u[0]+dz*lane.u[1]),activity==='return'?-1:1)
      assert(speed>0&&speed<=lane.limit+1e-6&&lane.limit-speed<.01)
      speeds.push(speed)
    }else assert.deepEqual(one.root,two.root)
  }
  return {joints:spread(joints),...(moving?{metresPerSecond:spread(speeds)}:{})}
}
function checkPosition(read,observed,local,route){
  const {receipt:r,pose:p}=read
  assert.equal(p.clip,expectClip[r.activity])
  assert.equal(observed.visible,p.visible)
  if(!p.visible)return
  assert.deepEqual(p.at,observed.root)
  assert.equal(local.entry.mixer.clipAction(local.entry.clips[p.clip]).isRunning(),true)
  const [x,y,z]=p.at
  assert.equal(y,local.world.groundAt(x,z))
  if(r.edge){
    const lane=local.network.edges.get(r.edge)
    const sign=lane.way.includes('/pavement-1/')?'left':'right'
    assert.equal(r.side,sign)
    const from=local.network.nodes.get(r.from).p,to=local.network.nodes.get(r.to).p
    const step=route.edges.find(e=>e.id===r.edge)
    const fraction=r.elapsedMs/step.ms
    assert(fraction>=0&&fraction<1)
    assert.deepEqual([x,z],from.map((value,k)=>value+(to[k]-value)*r.elapsedMs/step.ms))
  }else if(r.activity==='recover'){
    assert.deepEqual([x,z],local.network.nodes.get(r.fallback).p)
    assert.equal(r.place,r.fallback)
    assert.notEqual(r.place,r.destination)
  }else{
    const site=r.activity==='rest'?route.home:route.job
    assert.deepEqual([x,z],site.p)
    assert.equal(r.door,site.door)
    assert.equal(r.side,site.side)
    if(r.activity==='rest'){
      assert.equal(observed.blink,1)
      const [head,,,,foot]=observed.points
      assert(Math.abs(head[1]-foot[1])<.3)
      assert(Math.hypot(head[0]-foot[0],head[2]-foot[2])>1)
    }
  }
}

async function cohort(seed,fit,savedDay){
  const reopen=Boolean(savedDay),day=reopen?1:0,base=day*DAY
  const previous=savedDay?.saved
  let checkpoint=null
  const {world,progress}=reopen?await restoreWorld(previous,options):{world:new World(seed,options)}
  assert.equal(world.generatorId,GENERATOR_ID)
  assert.equal(world.seed,seed)
  const {network,features,selected,offset,tileOrder,summary}=assignments(world,reopen)
  const fresh=register(world,selected)
  const {inputs}=fresh
  let {state,clock}=progress||fresh
  let last=progress?.last||[]
  if(reopen){
    assert.deepEqual(state.residents,fresh.state.residents)
    assert.deepEqual(state.edges,fresh.state.edges)
    assert.deepEqual(state.places,fresh.state.places)
    assert.equal(digest(selected),progress.routes)
    assert.equal(digest(tileOrder.toReversed()),progress.tiles)
    assert.equal(await saveWorld(world,{progress}),previous)
  }
  const rig=cast(state,fit),{street,view}=rig
  let sessions
  try{
    const people=rig.bodies
    const stages={},refusals=[],motion={}
    const before=state.revision
    const report={seed,day:day+1,tiles:tileOrder.length,order:digest(tileOrder),pairs:summary.pairs,
      assignments:digest(selected),identities:digest(state.residents),looks:digest(people.map(p=>p.look)),
      stages,motion,refusals}
    const {display,finish}=routinePresentation(street)
    const intents=routineRequests(state,people,inputs,digest)
    const local=i=>({entry:people[i].entry,world,network,features})
    sessions=residentRelease(street,local,i=>frame(people[i]),people,digest,progress)
    const monitor=residentProgress(street,local,i=>frame(people[i]),people,digest,progress)
    const recovery=routineRecovery(street,local,i=>frame(people[i]),digest)
    const visibility=residentVisibility(local,people,fresh,digest)
    const referral=residentReferral(street,local,frame,people,digest)
    const frames=()=>people.map(p=>[frame(p),p.entry.routine])
    const snapshot=()=>digest(frames())
    const bodySeal=()=>digest(frames().map(([{points,skin,...f},r])=>[f,r]))
    const run=(i,ctx,expected,duplicate=false)=>{
      const payload=ctx.command.payload
      const issued=duplicate?null:intents.issue(state,ctx,progress?.pending)
      const owner=chooseRoutine(state,payload,issued?.pending??ctx)
      assert(owner.ok,[ctx.command.id,owner.reason,owner.receipt.field].join(' '))
      if(duplicate){
        assert.equal(owner.next,state)
        assert.deepEqual(owner.events,[])
      }else{
        assert.equal(owner.next.revision,state.revision+1)
        assert.equal(owner.events.length,1)
        assert.equal(owner.events[0].cause,ctx.command.id)
        assert.equal(owner.events[0].subjects[0],payload.resident)
      }
      const primary=intents.deliver(i,state,ctx,owner,issued)
      const ready=primary.presentation
      if(!reopen&&i===0&&ctx.command.id.endsWith('-near/0'))pendingFits(state,fit,ready,owner,local)
      const status=monitor.preview(i,state,ready,owner,clock)
      // Observe the first fitted delivery before the regular presenter. Reserve
      // one resident for the secondary reader's independent warm-path checks.
      let publication
      const publish=()=>{publication=sessions.publish(i,state,ready,owner,true)}
      const synchronized=recovery.mount(i,state,ready,owner,duplicate,publish)
      if(!publication&&i!==1)publish()
      const forwarded=referral.deliver(i,state,owner,primary)
      if(!publication)publication=sessions.publish(i,state,ready,owner,false)
      const decision=display(local(i),state,owner,ready)
      assert(decision.ok,[ctx.command.id,decision.reason,decision.receipt?.field].join(' '))
      assert.deepEqual(decision.receipt,owner.receipt)
      if(synchronized)assert.deepEqual(decision.pose,synchronized)
      assert.deepEqual(decision.events,[])
      assert.notEqual(decision.receipt,owner.receipt)
      assert.equal(street.routines.get(payload.resident).entry,people[i].entry)
      assert.equal(decision.receipt.activity,expected)
      stable(decision.receipt,state.residents[i])
      const observed=frame(people[i])
      assert.deepEqual(publication.observed,observed)
      assert.deepEqual(publication.message.pose,decision.pose)
      assert.deepEqual(forwarded.observed,observed)
      assert.deepEqual(forwarded.received.receipt,decision.receipt)
      for(const [field,value] of Object.entries(forwarded.received.pose))assert.deepEqual(decision.pose[field],value)
      monitor.installed(i,status,observed)
      checkPosition(decision,observed,local(i),selected[i])
      visibility.observe(i,state,owner,ready,decision,observed)
      intents.observe(i,observed,decision,state.residents[i],ctx)
      state=owner.next
      last[i]=ctx
      return {observed,decision}
    }
    const audit=(name,visible)=>{
      assert.equal(state.routines.length,20)
      assert.equal(state.history.length,state.revision)
      assert.equal(new Set(state.history.map(h=>h.receipt.commandId)).size,state.revision)
      for(const key of ['resident','door','socket'])assert.equal(new Set(state.routines.map(r=>r[key])).size,20)
      for(const p of people)assert.deepEqual(p.entry.routine,state.routines.find(r=>r.resident===p.entry.id))
      const scene=rig.check(visible)
      if(!report.scene&&visible===20)report.scene=scene
      const activity=Object.fromEntries(Object.entries(Object.groupBy(state.routines,r=>r.activity)).map(([k,v])=>[k,v.length]))
      const positions=new Set(people.map(p=>p.entry.mount.position.toArray().map(round).join(',')))
      if(visible===20)assert.equal(positions.size,20,name+' occupied positions')
      stages[name]={gameMs:clock.gameMs,revision:state.revision,visible,activity,observed:snapshot(),actors:bodySeal()}
    }
    const reject=(i,ctx,owner,reason,field)=>{
      const old=snapshot(),history=digest(state)
      for(let retry=0;retry<2;retry++){
        const denied=display(local(i),state,owner,ctx)
        assert.equal(denied.ok,false)
        assert.equal(denied.reason,reason)
        assert.equal(denied.receipt.field,field)
        assert.equal(denied.next,state)
        assert.deepEqual(denied.events,[])
        assert.equal(street.routines.size,20)
        assert.equal(snapshot(),old)
        assert.equal(digest(state),history)
      }
      refusals.push({reason,field,retries:1})
    }
    function batch(name,ms,action,tier='near'){
      clock=advance(clock,base+ms)
      const rows=inputs.map((input,i)=>{
        const ctx=request(state,clock,i,input,day+'-'+name,tier)
        if(i===0&&name==='far'&&reopen){
          assert.deepEqual(ctx,progress.pending)
          const read=chooseRoutine(state,input,ctx)
          assert.equal(digest(read),progress.calculated)
          report.recovered=digest(read)
        }
        return run(i,ctx,action==='occupation'?input.purpose:action)
      })
      audit(name,tier==='near'?20:0)
      monitor.replay(state)
      return rows
    }
    if(reopen){
      for(const [i,ctx] of last.entries())run(i,ctx,'rest',true)
      // Source geometry and rig matrices must be byte-identical. Reversing
      // clipped street attachment may perturb the final double-precision
      // world transform, so measure every projected point independently.
      const old=savedDay.frames
      assert.equal(digest(old),progress.sleep)
      let delta=0
      for(const [i,[a,u]] of frames().entries()){
        const [b,v]=old[i]
        assert.deepEqual(u,v)
        const fixed=({points,skin,...f})=>f
        assert.deepEqual(fixed(a),fixed(b))
        const coords=f=>[...f.points.flat(),...f.skin]
        const before=coords(b)
        delta=Math.max(delta,...coords(a).map((v,j)=>Math.abs(v-before[j])))
      }
      assert(delta<=1e-9,'reloaded joint or vertex exceeds one nanometre')
      report.maxReloadProjectionMetres=delta
      assert.equal(state.revision,before)
      audit('restored',20)
      report.previous=sha(previous)
    }
    const mid=DEPART+offset
    const far=batch('far',mid,'travel','far')
    const near=batch('near',mid,'travel')
    for(const [i,row] of near.entries()){
      assert.deepEqual(row.decision.pose.at,far[i].decision.pose.at)
      for(const key of ['edge','elapsedMs','side','from','to','resident','home'])
        assert.equal(row.decision.receipt[key],far[i].decision.receipt[key])
    }
    const promoted=near[0].decision.receipt
    const duration=inputs[0].shift.start-DEPART
    assert(Math.abs(offset-duration/2)<100)
    report.promotion={resident:promoted.resident,door:selected[0].job.door,home:promoted.home,
      side:promoted.side,edge:promoted.edge,duration,offset,point:near[0].observed.root,bones:near[0].observed.bones}

    // A second real fit for one identity must never replace the actor or
    // consume a second slot. Replaying after rebasing must not advance time.
    const beforeRetry=snapshot(),ctx=last[0],original=people[0].entry
    const retry=chooseRoutine(state,ctx.command.payload,ctx)
    assert(retry.ok)
    assert.equal(retry.next,state)
    assert.deepEqual(retry.events,[])
    const second=fit(state,0,view.scene)
    try{
      assert.notEqual(second.entry.avatar,original.avatar)
      assert.equal(second.look,people[0].look)
      recovery.refuse(0,state,ctx.command.payload,ctx,'duplicate_resident','context.human.entry',
        {...local(0),entry:second.entry})
      const denied=display({...local(0),entry:second.entry},state,retry,ctx)
      assert.equal(denied.reason,'duplicate_resident')
      assert.equal(denied.next,state)
      assert.deepEqual(denied.events,[])
      assert.equal(second.entry.mount.visible,false)
      assert.equal(street.releaseRoutine(second.entry),false)
      assert.equal(street.routines.size,20)
      assert.equal(street.routines.get(original.id).entry,original)
      assert.equal(snapshot(),beforeRetry)
      // Changing today's travel time must not move yesterday's accepted walk.
      const changed=copy(state)
      const edge=changed.edges.find(row=>row.id===promoted.edge)
      assert.ok(edge.ms>0&&promoted.elapsedMs>0)
      edge.ms*=2
      const replay=chooseRoutine(changed,ctx.command.payload,ctx)
      assert.ok(replay.ok)
      assert.deepEqual(replay.receipt,promoted)
      assert.deepEqual(replay.events,[])
      const warm=display(local(0),changed,replay,ctx)
      assert.ok(warm.ok)
      assert.deepEqual(warm.pose.at,near[0].decision.pose.at)
      assert.equal(snapshot(),beforeRetry)
      const fresh=animateRoutine({...local(0),entry:second.entry},changed,replay,ctx)
      assert.ok(fresh.ok)
      assert.deepEqual(fresh.pose.at,warm.pose.at)
      assert.deepEqual(second.entry.mount.position.toArray(),fresh.pose.at)
      assert.equal(street.routines.size,20)
    }finally{second.close()}
    view.origin=[128,-256]
    street.sync(view,{},0)
    for(const [i,person] of people.entries()){
      const [x,y,z]=near[i].decision.pose.at
      assert.deepEqual(person.entry.mount.position.toArray(),[x-128,y,z+256])
      assert.equal(person.entry.mount.visible,true)
    }
    const rebased=snapshot()
    const same=display(local(0),state,retry,ctx)
    assert.deepEqual(same,near[0].decision)
    assert.equal(snapshot(),rebased)
    view.origin=[0,0]
    street.sync(view,{},0)
    assert.equal(snapshot(),beforeRetry)
    report.duplicate='duplicate_resident'
    report.rebased=street.routines.size
    const stride=batch('stride',mid+1500,'travel')
    motion.travel=compareMovement(near,stride,network,true)
    clock=advance(clock,base+9*HOUR)
    const forbidden={...inputs[19],purpose:'work'}
    const forced=request(state,clock,19,forbidden,'forced')
    monitor.denial(19,state,forced,chooseRoutine(state,forbidden,forced))
    visibility.denied(19,state,chooseRoutine(state,forbidden,forced),forced)
    referral.refused(19,state,chooseRoutine(state,forbidden,forced),forced)
    recovery.refuse(19,state,forbidden,forced,'incompatible_role','input.purpose')
    reject(19,forced,chooseRoutine(state,forbidden,forced),'incompatible_role','input.purpose')
    const arrival=request(state,clock,0,inputs[0],day+'-arrival')
    const version=copy(chooseRoutine(state,inputs[0],arrival))
    version.events[0].version=2
    reject(0,arrival,version,'unknown_version','events[0].version')
    const trusted=chooseRoutine(state,inputs[0],arrival)
    reject(0,{...arrival,generation:state.generation-1},trusted,'stale_generation','context.generation')
    const crossed=copy(arrival)
    crossed.binding.role=state.residents[1].role
    reject(0,crossed,trusted,'wrong_role','receipt.role')
    const foreign=copy(arrival)
    foreign.binding.planKey=JSON.stringify([GENERATOR_ID,seed==='0'?'00':'0','world',1])
    reject(0,foreign,trusted,'wrong_world','context.binding.planKey')
    const duty=batch('duty',9*HOUR,'occupation')
    const active=batch('active',9*HOUR+1500,'occupation')
    motion.work=compareMovement(duty.slice(0,19),active.slice(0,19),network,false)
    motion.visit=compareMovement(duty.slice(19),active.slice(19),network,false)
    report.promotion.atWork=duty[0].observed.root
    if(reopen){
      clock=advance(clock,base+12*HOUR)
      const closed=inputs[0].destination
      state={...state,places:state.places.map(p=>p.id===closed?{...p,open:false}:p)}
      for(const i of [0,1]){
        const ctx=request(state,clock,i,inputs[i],'divert','near',i?'storm':'clear')
        const redirect=run(i,ctx,'recover')
        assert.equal(redirect.decision.receipt.redirected,true)
        assert(!state.routines.some(r=>r.place===inputs[i].destination))
        const retry=run(i,ctx,'recover',true)
        assert.deepEqual(retry,redirect)
      }
      audit('diverted',20)
    }
    const returning=batch('returning',END,'return')
    const back=batch('back',END+1500,'return')
    motion.return=compareMovement(returning,back,network,true)
    const sleep=batch('sleep',22*HOUR,'rest')
    report.promotion.asleep=sleep[0].observed.root
    if(!reopen){
      const future=advance(clock,DAY+mid)
      const outgoing=request(state,future,0,inputs[0],'1-far','far')
      const {pending}=intents.issue(state,outgoing)
      const current=snapshot()
      const proposal=chooseRoutine(state,inputs[0],pending)
      recovery.pending(0,state,pending,proposal)
      referral.interrupt(state,proposal,pending)
      sessions.interrupt(state,pending,proposal)
      monitor.interrupt(state,clock,pending,proposal)
      report.ack=await residentAck({world,state,clock,proposal,pending,fit,local,digest})
      assert(proposal.ok)
      const preview=receiveChooseRoutine(state,proposal,pending)
      assert(preview.ok)
      assert.equal(preview.pose.visible,false)
      assert.equal(snapshot(),current)
      const calculated=digest(proposal)
      const saved=await saveWorld(world,{progress:{state,clock,last,pending,calculated,
        sleep:current,routes:digest(selected),tiles:digest(tileOrder)}})
      assert(!saved.includes('"avatar"')&&!saved.includes('"mixer"')&&!saved.includes('"skeleton"'))
      assert.equal(state.revision+1,proposal.receipt.revision)
      assert(!state.history.some(h=>h.receipt.commandId===pending.command.id))
      checkpoint={saved,frames:frames()}
      report.cut={calculated,save:sha(saved),bytes:Buffer.byteLength(saved)}
    }else{
      batch('end',DAY+8*HOUR,'rest')
      assert.equal(clock.gameMs-fresh.clock.gameMs,DAY*2)
      assert.equal(clock.tick,1728000)
      assert.equal(savedDay.saved,previous)
    }
    report.commands=state.revision-before
    report.history=state.history.length
    intents.finish(report,state)
    visibility.finish(report)
    report.clock={start:fresh.clock.gameMs,gameMs:clock.gameMs,tick:clock.tick}
    assert.equal(report.commands,reopen?182:160)
    assert.equal(report.history,reopen?342:160)
    const latest=last[0]
    const duplicate=chooseRoutine(state,latest.command.payload,latest)
    assert(duplicate.ok)
    assert.equal(duplicate.next,state)
    assert.deepEqual(duplicate.events,[])
    sessions.finish(state,report)
    assert.equal(street.releaseRoutine(original),true)
    assert.equal(street.releaseRoutine(original),false)
    assert.equal(street.routines.size,19)
    assert.equal(view.scene.children.length,19)
    assert.equal(original.mount.parent,null)
    // Even temporarily reattaching the retired mount cannot resurrect it.
    view.scene.add(original.mount)
    monitor.retired(0,state)
    recovery.refuse(0,state,latest.command.payload,latest,'stale_rig','context.human.entry')
    const stale=display(local(0),state,duplicate,latest)
    assert.equal(stale.reason,'stale_rig')
    assert.equal(stale.next,state)
    assert.deepEqual(stale.events,[])
    const otherMount=new Group()
    view.scene.add(otherMount)
    const priorChildren=view.scene.children.slice()
    for(const entry of [{...original},{...original,routine:undefined},
                        {...original,avatar:undefined},{...original,mount:otherMount}]){
      const refused=display({...local(0),entry},state,duplicate,latest)
      assert.equal(refused.reason,'stale_rig')
      assert.equal(refused.next,state)
      assert.deepEqual(refused.events,[])
      assert.equal(street.routines.size,19)
      assert.equal(original.mount.visible,false)
      assert.ok(view.scene.children.length===priorChildren.length&&
        view.scene.children.every((item,index)=>item===priorChildren[index]))
    }
    otherMount.removeFromParent()
    original.mount.removeFromParent()
    const replacement=fit(state,0,view.scene)
    try{
      const replaced=referral.remount(state,duplicate,latest,replacement)
      referral.finish(report,replaced)
    }finally{replacement.close()}
    street.reset()
    assert.equal(street.routines.size,0)
    assert.equal(view.scene.children.length,0)
    for(const {entry} of people){
      assert.equal(entry.mount.visible,false)
      assert.equal(entry.mount.parent,null)
      assert.equal(street.releaseRoutine(entry),false)
    }
    monitor.finish(state,report)
    report.unloaded=people.length
    report.sync=recovery.summary()
    finish(report,digest)
    return {report,checkpoint}
  }finally{try{sessions?.close()}finally{rig.close()}}
}

async function residentDay(previous){
  const bank=await models(),rows=[]
  try{
    for(const seed of previous?['00','0']:['0','00']){
      const prior=previous?.find(row=>row.report.seed===seed)
      if(previous)assert(prior?.checkpoint)
      const next=await cohort(seed,bank.fit,prior?.checkpoint)
      if(prior){
        const a=prior.report,b=next.report
        for(const field of ['seed','assignments','identities','looks','tiles','pairs','scene'])
          assert.deepEqual(a[field],b[field])
        assert.notEqual(a.order,b.order)
        assert.equal(a.ack.previous,a.release.cut.last)
        assert.equal(a.ack.revision,b.release.resumed.revision)
        assert.equal(a.ack.id,b.release.resumed.id)
        assert.equal(a.cut.save,b.previous)
        assert.equal(a.cut.calculated,b.recovered)
        assert.deepEqual(b.release.resumed,{...a.release.cut,revision:a.release.cut.revision+1})
        assert.deepEqual(a.progressProof.cut,b.progressProof.resumed)
        assert.equal(a.referral.cut.id,b.referral.resumed.id)
        assert.equal(a.referral.cut.result,b.referral.resumed.result)
        assert.equal(a.referral.cut.retained,b.referral.resumed.retained)
        assert.equal(a.referral.cut.revision+1,b.referral.resumed.revision)
        assert.equal(b.referral.resumed.events,0)
        assert.equal(a.stages.sleep.actors,b.stages.restored.actors)
        assert.equal(a.sync.population,b.sync.population)
        let maxHeadingDrift=0
        for(const [i,person] of a.visibility.people.entries()){
          const next=b.visibility.people[i]
          assert.equal(person.identity,next.identity)
          const asleep=person.frames.at(-1),restored=next.frames[0]
          assert.equal(restored.published,0)
          assert.equal(asleep.receipt,restored.receipt)
          // Clipping the opposite tile order may change the last bits of the
          // pavement endpoint. Check the angle separately and retain both raw poses.
          const old=structuredClone(asleep.views)
          const heading=restored.views.local.placement.heading
          const drift=Math.abs(old.local.placement.heading-heading)
          assert(drift<=1e-12,'changed heading after clipping the opposite tile order')
          maxHeadingDrift=Math.max(maxHeadingDrift,drift)
          old.local.placement.heading=heading
          assert.deepEqual(old,restored.views)
        }
        b.visibility.summary.maxHeadingDrift=maxHeadingDrift
        assert.deepEqual(b.stages.diverted.activity,{work:17,visit:1,recover:2})
        b.continuity=continuity(a,b)
      }
      rows.push(next)
    }
    for(const field of ['assignments','identities','looks'])
      assert.notEqual(rows[0].report[field],rows[1].report[field])
    return rows
  }finally{bank.dispose()}
}

test('twenty fitted residents keep their identities across two days, closure and a cold reload',async t=>{
  // Discard every scene, street graph and avatar between phases. Only JSON travels.
  const first=await residentDay()
  const second=await residentDay(JSON.parse(JSON.stringify(first)))
  assert.deepEqual([...first,...second].map(r=>r.report.seed),['0','00','00','0'])
  for(const {report:r} of second){
    t.diagnostic(JSON.stringify({seed:r.seed,history:r.history,redirected:r.stages.diverted.activity,
      ack:first.find(row=>row.report.seed===r.seed).report.ack,
      release:[first.find(row=>row.report.seed===r.seed).report.release,r.release],
      separation:r.stages.diverted.visible,projectionError:r.maxReloadProjectionMetres,
      clean:[first.find(row=>row.report.seed===r.seed).report.unloaded,r.unloaded],
      progressProof:[first.find(row=>row.report.seed===r.seed).report.progressProof,r.progressProof],
      visibleAfterDiversion:r.stages.diverted.visible,
      clock:r.clock,movement:r.motion,
      synchronization:[first.find(row=>row.report.seed===r.seed).report.sync,r.sync],
      visibility:[first.find(row=>row.report.seed===r.seed).report.visibility.summary,r.visibility.summary],
      referral:[first.find(row=>row.report.seed===r.seed).report.referral.summary,r.referral.summary],
      residents:r.continuity.map(([id,identity,sleep,reopened,day1,day2,resumed,reused,retries])=>
        [id,identity.slice(0,12),sleep===reopened,day1,day2,resumed,reused,retries])}))
  }
})

import {orderedResidents} from './helpers/resident-order.mjs'

test('reordered resident updates recover in a fitted crowd and survive a cold reload',async t=>{
  const report=await orderedResidents({models,assignments,register,advance,request,cast,frame,checkPosition,
    stable,compareMovement,expectClip,digest,options,DEPART,HOUR,END})
  t.diagnostic(JSON.stringify(report))
})
