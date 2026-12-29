import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {gunzipSync} from 'node:zlib'
import {AnimationMixer,Group,Scene,Texture} from 'three'
import {World,GENERATOR_ID,saveWorld,restoreWorld} from '../Elsewhere/src/index.js'
import {StreetNetwork,streetTiles,trafficTileSize} from '../Elsewhere/src/traffic-network.js'
import {centerBox} from '../Elsewhere/src/math.js'
import {resolveRole} from '../Elsewhere/src/world-depth/resolve.js'
import {generateAppearance} from '../Elsewhere/characters/appearance.js'
import {motionReference} from '../tools/human/benchmark.mjs'
import {motionClips} from '../src/stride.js'
import {createLibrary,HumanAvatar} from '../src/human/avatar.js'
import {StreetActors} from '../src/street-actors.js'
import {chooseRoutine} from '../src/world-depth/life/contract.js'
import {bindChooseRoutine} from '../src/world-depth/life/client/bind.js'
import {presentChooseRoutine} from '../src/world-depth/life/client/present.js'
import {unavailableChooseRoutine} from '../src/world-depth/life/client/unavailable.js'
import {advanceCalendar} from '../src/world-depth/clock/contract.js'
import clocks from '../src/world-depth/clock/examples.json' with {type:'json'}

// Accepted B05 #151 commute controls. Use the identifiers to query the
// current network again, including on the fresh world after unloading.
const streets=[
  ['0','3b~baaabaab/lot3-0','28~baaaa/lot0-5',
    ['8429,-6400','6400,-4730','819,-137','506,-303','719,-1129','6400,-5805'],284400,'right'],
  ['00','36~bba/lot4-12','36~baa/lot0-8',
    ['32000,24763','24962,19200','23081,17714','19200,14646','8767,6400'],148600,'left']
]
const clone=value=>JSON.parse(JSON.stringify(value))
const options={cacheScale:.2}

function survey(world,[seed,house,shop,nodes],reverse=false){
  assert.equal(world.seed,seed)
  assert.equal(world.generatorId,GENERATOR_ID)
  const network=new StreetNetwork()
  const tiles=streetTiles(world,world.home.p)
  for(const {id,patch} of reverse?tiles.reverse():tiles)network.attach(id,patch)
  const center=world.home.p.map(x=>Math.floor(x/trafficTileSize+.5)*trafficTileSize)
  const features=new Map(world.query(centerBox(center,2.5*trafficTileSize+48),19).map(f=>[f.id,f]))
  const lanes=nodes.slice(1).map((end,i)=>{
    const choices=network.nodes.get('w'+nodes[i]).next.filter(e=>e.walk&&e.to.id==='w'+end&&
      /\/pavement-?1\//.test(e.way)&&features.get(e.way)?.tags.footway==='sidewalk')
    assert.equal(choices.length,1)
    return choices[0]
  })
  const returning=lanes.slice().reverse().map(e=>e.to.next.find(b=>b.walk&&b.to===e.from&&b.way===e.way))
  for(const path of [lanes,returning])for(const [i,e] of path.entries()){
    assert(e?.walk&&e.len>0&&e.limit>0)
    if(i)assert(network.turns(path[i-1]).includes(e))
  }
  const edges=lanes.map(e=>({id:e.id,from:e.from.id,to:e.to.id,legal:true,
    ms:Math.ceil(e.len/e.limit*60)*100,side:e.way.includes('/pavement-1/')?'left':'right'}))
  function site(name,node,side,kind,occupation='none'){
    const id='p0/0/0/ward/'+name,door=features.get(id+'/door')
    assert.equal(door.tags.entrance,'main')
    assert(!['no','private','customers','destination'].includes(door.tags.access))
    const building=features.get(id).tags.building
    assert(kind==='home'?['house','apartments'].includes(building):building==='retail')
    return {id,node,side,kind,occupation,door:door.id,socket:'use/'+door.id,open:true,legal:true,usable:true}
  }
  const home=site(house,edges[0].from,edges[0].side,'home')
  const work=site(shop,edges.at(-1).to,edges.at(-1).side,'work','retail')
  // The public waiting point is the actual foot node at the shop frontage.
  const refuge={...work,id:work.node,door:work.node,socket:'use/'+work.node,kind:'public',occupation:'none'}
  const planKey=JSON.stringify([GENERATOR_ID,seed,'world',1])
  const role='resident',resident=JSON.stringify(['worker',home.id])
  const [x,z]=features.get(home.door).p[0]
  const bindings=[{role,id:resident,siteId:home.door,at:[x,world.groundAt(x,z),z],level:0,slot:0}]
  const assigned=resolveRole({key:planKey,seed,version:1,bindings},role)
  assert.equal(assigned.siteId,home.door)
  const binding={schema:1,planKey:assigned.planKey,entity:assigned.id,role:assigned.role}
  const profile=clocks.cases.find(c=>c.seed===seed).state
  const {actor,payer,owner,epoch,mode}=profile
  const duration=edges.reduce((total,e)=>total+e.ms,0)
  const start=profile.start.gameMs+60000+duration
  const input={resident,home:home.id,shift:{start,end:start+8*3600000},purpose:'work',
    destination:work.id,route:edges.map(e=>e.id),fallback:refuge.id}
  const person={resident,role,home:home.id,occupation:work.occupation,wardrobe:'coat',
    socialRole:'neighbour',dependent:false,memory:[home.door]}
  const state={schema:1,generation:11,planKey,actor,payer,owner,revision:0,history:[],routines:[],
    budget:{near:1,far:2},residents:[person],places:[home,work,refuge],edges}
  function request(before,id,gameMs,payload=input,tier='near'){
    const tick=(gameMs-profile.start.gameMs)/100
    const step={tick,gameMs,mode,phase:'step',events:[],paused:false}
    const host={actor,payer,owner,authority:'host',binding,phase:'commit'}
    const command={id,world:planKey,actor,payer,kind:'chooseRoutine',target:resident,
      revision:before.revision,payload:clone(payload)}
    const calendar=advanceCalendar({...profile,schedule:[],planKey,role,target:resident},step,{
      ...host,epoch,admitted:tick,allowSkip:false,
      command:{...command,id:'clock/'+id,kind:'advanceCalendar',revision:0,tick:0,payload:step}})
    assert(calendar.ok,calendar.reason)
    assert.equal(calendar.receipt.gameMs,gameMs)
    return {...host,tier,weather:'clear',generation:before.generation,
      clock:{planKey,gameMs:calendar.receipt.gameMs},command}
  }
  return {geometry:{world,network,features},state,request,input,person,home,work,refuge,duration,
    midpoint:start-duration+Math.floor(duration/200)*100}
}

async function actor(library,route){
  const {scene,skeleton,animations}=await motionReference('hiker')
  const mixer=new AnimationMixer(scene),stage=new Scene(),mount=new Group()
  const {resident,role,wardrobe}=route.person
  const {generation,planKey}=route.state
  const appearance=generateAppearance(createHash('sha256').update(JSON.stringify([planKey,resident]))
    .digest().readUInt32BE(0),'Builder')
  appearance.style.outer=wardrobe
  const avatar=new HumanAvatar(library,skeleton,1)
  let actors
  function close(){
    actors?.reset()
    avatar.dispose()
    mount.removeFromParent()
    mixer.stopAllAction()
    mixer.uncacheRoot(scene)
    scene.traverse(o=>{o.geometry?.dispose();o.material?.dispose()})
    skeleton.dispose()
  }
  try{
    avatar.fit(appearance)
    mount.visible=mount.matrixAutoUpdate=false
    mount.add(avatar.root)
    stage.add(mount)
    mount.updateMatrix()
    stage.updateMatrixWorld(true)
    avatar.pose.skeleton.update()
    const {clips}=motionClips(animations,skeleton,'hiker',true)
    const entry={id:resident,role,wardrobe,generation,planKey,avatar,mixer,clips,mount}
    actors=new StreetActors({scene:stage,origin:[0,0],quality:2},[])
    const human={...route.geometry,entry}
    function frame(){
      assert.equal(stage.children.length,1)
      assert.equal(actors.routines.size,1)
      assert.equal(actors.routines.get(resident).entry,entry)
      assert.equal(avatar.person,appearance)
      assert.equal(avatar.person.style.outer,wardrobe)
      return {routine:clone(entry.routine),position:mount.position.toArray(),visible:mount.visible,
        skin:avatar.pose.skeleton.boneMatrices.slice()}
    }
    return {human,actors,frame,close}
  }catch(error){
    close()
    throw error
  }
}

function display(rig,state,context,activity,events=1){
  const {human,actors}=rig
  const before=clone({state,context})
  const owner=chooseRoutine(state,context.command.payload,context)
  assert(owner.ok,owner.reason)
  assert.equal(owner.events.length,events)
  assert.equal(owner.next.revision,state.revision+events)
  assert.deepEqual(owner.next.routines,[owner.receipt])
  const bound=bindChooseRoutine(human,state,owner,context)
  assert(bound.ok,bound.reason)
  const view=unavailableChooseRoutine(human,state,owner,context)
  assert.deepEqual(view,{...bound,locked:false,preview:null,action:null})
  const shown=presentChooseRoutine(state,clone(owner),context,actors,human)
  assert(shown.ok,shown.reason)
  assert.deepEqual(shown.events,[])
  assert.deepEqual(shown.receipt,owner.receipt)
  assert.equal(shown.pose.clip,bound.placement.clip)
  assert.equal(shown.pose.activity,activity)
  assert.deepEqual([shown.pose.at[0],shown.pose.at[2]],[bound.placement.x,bound.placement.z])
  assert.deepEqual({state,context},before)
  const frame=rig.frame()
  assert.equal(frame.visible,context.tier==='near')
  if(frame.visible)assert.deepEqual(frame.position,shown.pose.at)
  assert.deepEqual(frame.routine,owner.receipt)
  const person=state.residents[0]
  for(const key of ['resident','role','home','wardrobe','occupation','socialRole','memory'])
    assert.deepEqual(owner.receipt[key],person[key])
  return {owner,shown,frame}
}

function denied(rig,state,context,kind,code='unavailable',field='input.fallback'){
  const before=clone({state,context}),frame=rig.frame()
  const result=chooseRoutine(state,context.command.payload,context)
  assert.deepEqual(result,{ok:false,next:state,events:[],reason:code,receipt:{field}})
  const {human,actors}=rig
  const view=unavailableChooseRoutine(human,state,result,context)
  assert.equal(view.action.kind,kind)
  assert.equal(view.preview,null)
  assert.equal(view.locked,false)
  for(const answer of [view,presentChooseRoutine(state,result,context,actors,human)]){
    assert.equal(answer.ok,false)
    assert.equal(answer.next,state)
    assert.deepEqual(answer.events,[])
    assert.equal(answer.reason,code)
    assert.deepEqual(answer.receipt,{field})
    for(const key of ['pose','placement','delivery'])assert(!Object.hasOwn(answer,key))
  }
  assert.deepEqual(frame,rig.frame())
  assert.deepEqual({state,context},before)
  return view
}

async function journey(library,control){
  const [seed,,,,elapsed,side]=control
  const route=survey(new World(seed,options),control)
  const {state,input,midpoint,work,refuge,request}=route
  const begin=request(state,'far',midpoint,input,'far')
  let rig=await actor(library,route)
  try{
    const far=display(rig,state,begin,'travel')
    assert.equal(far.owner.receipt.elapsedMs,elapsed)
    assert.equal(far.owner.receipt.side,side)
    const promote=request(far.owner.next,'near',midpoint)
    const near=display(rig,far.owner.next,promote,'travel')
    assert.deepEqual(near.shown.pose.at,far.shown.pose.at)
    assert.equal(near.shown.pose.side,side)
    const arrived=request(near.owner.next,'work',input.shift.start)
    const atWork=display(rig,near.owner.next,arrived,'work')
    assert.equal(atWork.shown.pose.side,work.side)
    assert.equal(atWork.shown.pose.clip,'PickUp_Table')

    // Closing both locations has no safe proposal. The last accepted
    // presentation must remain intact until a real option is committed.
    const closed=clone(atWork.owner.next)
    closed.places[1].open=closed.places[2].open=false
    const when=input.shift.start+1000
    denied(rig,closed,request(closed,'no-slots',when),'refresh_places')
    const dependent=clone(closed)
    dependent.residents[0].dependent=true
    denied(rig,dependent,request(dependent,'dependent',when),'choose_visit','incompatible_role','input.purpose')

    // A closed waiting service at the same frontage is a logical refusal
    // control. The only open alternative is the real arrival foot node.
    const blocked=clone(closed)
    const service=work.id+'/closed-waiting'
    blocked.places.push({...blocked.places[1],kind:'public',occupation:'none',id:service})
    blocked.places[2].open=true
    const pending=request(blocked,'closed',when,{...input,fallback:service})
    const failure=denied(rig,blocked,pending,'use_fallback')
    assert.deepEqual(failure.action,{kind:'use_fallback',input})
    assert.notEqual(failure.action.input.route,pending.command.payload.route)
    const progress={state:blocked,accepted:arrived,pending}
    const save=await saveWorld(route.geometry.world,{progress})
    const retry=request(blocked,'reroute',when,failure.action.input)
    // Simulate interruption after calculating the host answer and before
    // publication. There must still be only one resident at the old pose.
    const unpublished=chooseRoutine(blocked,retry.command.payload,retry)
    assert.equal(unpublished.ok,true)
    assert.deepEqual(rig.frame(),atWork.frame)
    assert.equal(rig.actors.releaseRoutine(rig.human.entry),true)
    assert.equal(rig.actors.routines.size,0)
    assert.equal(rig.human.entry.mount.visible,false)
    rig.close()
    rig=null

    const cold=await restoreWorld(save,options)
    assert.notEqual(cold.world,route.geometry.world)
    assert.deepEqual(cold.progress,progress)
    const fresh=survey(cold.world,control,true)
    assert.deepEqual(fresh.state,state)
    rig=await actor(library,fresh)
    const {state:prior,accepted,pending:again}=cold.progress
    const previous=display(rig,prior,accepted,'work',0)
    assert.deepEqual(previous.frame,atWork.frame)
    const restored=denied(rig,prior,again,'use_fallback')
    assert.deepEqual(restored.action,failure.action)
    assert.deepEqual(restored.next.routines,[previous.owner.receipt])
    const second=fresh.request(prior,'reroute',when,restored.action.input)
    const recovery=display(rig,prior,second,'recover')
    assert.deepEqual(recovery.owner,unpublished)
    assert.equal(recovery.shown.pose.redirected,true)
    assert.equal(recovery.shown.pose.clip,'Standing')
    assert.equal(recovery.shown.pose.place,refuge.id)
    assert.equal(recovery.shown.pose.side,refuge.side)
    const node=fresh.geometry.network.nodes.get(refuge.node)
    assert.deepEqual([recovery.frame.position[0],recovery.frame.position[2]],node.p)
    assert.deepEqual(recovery.owner.next.history.slice(0,prior.revision),prior.history)
    assert.equal(recovery.owner.events[0].cause,'reroute')
    const same=display(rig,recovery.owner.next,second,'recover',0)
    assert.deepEqual(same.frame,recovery.frame)
    assert.equal(same.owner.next,recovery.owner.next)
    const end=input.shift.end
    const back=display(rig,same.owner.next,fresh.request(same.owner.next,'return',end),'return')
    assert.equal(back.shown.pose.from,refuge.node)
    const home=display(rig,back.owner.next,fresh.request(back.owner.next,'home',end+fresh.duration),'rest')
    assert.equal(home.shown.pose.clip,'LayToIdle')
    assert.equal(home.shown.pose.door,route.home.door)
    assert.equal(home.shown.pose.side,route.home.side)
    assert.equal(home.owner.receipt.resident,far.owner.receipt.resident)
    return {seed,resident:home.shown.pose.resident,midpoint:near.shown.pose.at,work:atWork.shown.pose.at,
      reason:restored.reason,field:restored.receipt.field,locked:restored.locked,preview:restored.preview,
      action:restored.action.kind,fallback:restored.action.input.fallback,events:recovery.owner.events.length,
      repeated:same.owner.events.length,refuge:recovery.shown.pose.at,home:home.shown.pose.at,
      revisions:home.owner.next.revision,actors:rig.actors.routines.size}
  }finally{rig?.close()}
}

test('resident denials survive unloading, release input and use a single fitted body on retry',async()=>{
  const bytes=id=>gunzipSync(readFileSync(new URL('../assets/human/'+id+'.bin',import.meta.url)))
  const library=await createLibrary(bytes,async()=>new Texture())
  try{
    const rows=[]
    for(const control of streets)rows.push(await journey(library,control))
    assert.notEqual(rows[0].resident,rows[1].resident)
    return rows
  }finally{library.dispose()}
})
