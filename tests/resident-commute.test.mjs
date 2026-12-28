import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {World,GENERATOR_ID,saveWorld,restoreWorld} from '../Elsewhere/src/index.js'
import {StreetNetwork,streetTiles,trafficTileSize} from '../Elsewhere/src/traffic-network.js'
import {centerBox,dist,sub,normal,dot} from '../Elsewhere/src/math.js'
import {resolveRole} from '../Elsewhere/src/world-depth/id/contract.js'
import {advanceCalendar} from '../src/world-depth/clock/contract.js'
import {chooseRoutine} from '../src/world-depth/life/contract.js'
import {createHash} from 'node:crypto'
import {gunzipSync} from 'node:zlib'
import {AnimationMixer,Group,Scene,Texture,Vector3} from 'three'
import {generateAppearance} from '../Elsewhere/characters/appearance.js'
import {motionReference} from '../tools/human/benchmark.mjs'
import {motionClips} from '../src/stride.js'
import {createLibrary,HumanAvatar} from '../src/human/avatar.js'
import {StreetActors} from '../src/street-actors.js'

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
function survey(world,[seed,house,shop,nodes],reverse=false,live=null){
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
  if(live)Object.assign(live,{world,network,features})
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

// Use the same CPU rig and motion bank as the game's human motion audit.
// Only the reference skeleton is animated. The fitted mesh follows that pose.
async function fitResident(library,state){
  const {scene,skeleton,animations}=await motionReference('hiker')
  const mixer=new AnimationMixer(scene),stage=new Scene(),mount=new Group()
  const {resident,role,wardrobe}=state.residents[0]
  const seed=createHash('sha256').update(JSON.stringify([state.planKey,resident])).digest().readUInt32BE(0)
  const person=generateAppearance(seed,'Builder')
  person.style.outer=wardrobe
  const avatar=new HumanAvatar(library,skeleton,1)
  function dispose(){
    avatar.dispose()
    mount.removeFromParent()
    mixer.stopAllAction()
    mixer.uncacheRoot(scene)
    scene.traverse(o=>{o.geometry?.dispose();o.material?.dispose()})
    skeleton.dispose()
  }
  try{
    avatar.fit(person)
    mount.visible=mount.matrixAutoUpdate=false
    mount.add(avatar.root)
    stage.add(mount)
    mount.updateMatrix()
    stage.updateMatrixWorld(true)
    avatar.pose.skeleton.update()
    const {clips}=motionClips(animations,skeleton,'hiker',true)
    const entry={id:resident,role,wardrobe,generation:11,planKey:state.planKey,avatar,mixer,clips,mount}
    function frame(){
      assert.equal(stage.children.length,1)
      assert.equal(mount.children.length,1)
      assert.equal(mount.children[0],avatar.root)
      assert.equal(avatar.person,person)
      assert.equal(avatar.person.style.outer,wardrobe)
      const {pose,body}=avatar
      assert.equal(body.skeleton,pose.skeleton)
      assert.equal(pose.skeleton.bones.length,53)
      assert(pose.skeleton.boneMatrices.every(Number.isFinite))
      const joints=['head','pelvis','hand_l','hand_r','foot_l','foot_r'].map(name=>
        pose.at[name].bone.getWorldPosition(new Vector3()).sub(mount.position))
      return {visible:mount.visible,at:mount.position.toArray(),blink:avatar.face.blink,joints,
        skin:body.getVertexPosition(80,new Vector3()).applyMatrix4(body.matrixWorld).toArray(),
        bones:pose.skeleton.boneMatrices.slice()}
    }
    return {entry,frame,dispose}
  }catch(error){
    dispose()
    throw error
  }
}

async function followResident(library,control){
  const world=new World(control[0],{cacheScale:.2}),live={}
  const {state,input,start,duration,shift,request}=commute(world.seed,survey(world,control,false,live))
  state.generation=11
  let actor=await fitResident(library,state)
  const local=(ctx,generation=11)=>({...ctx,generation})
  const view={quality:2,origin:[0,0],scene:actor.entry.mount.parent}
  const street=new StreetActors(view,[])
  const render=(...args)=>street.presentRoutine({...live,entry:actor.entry},...args)
  function frame(prior,ctx,clip,events=1){
    const payload=ctx.command.payload
    const answer=chooseRoutine(prior,payload,ctx)
    assert(answer.ok,answer.reason)
    assert.equal(answer.events.length,events)
    const shown=render(prior,copy(answer),local(ctx))
    assert(shown.ok,shown.reason)
    assert.deepEqual(shown.receipt,answer.receipt)
    assert.deepEqual(shown.events,[])
    assert.equal(shown.pose.clip,clip)
    const sampled=actor.frame()
    assert.equal(sampled.visible,ctx.tier==='near')
    if(sampled.visible){
      assert.deepEqual(sampled.at,shown.pose.at)
      const [x,y,z]=sampled.at
      assert.equal(y,live.world.groundAt(x,z))
      assert(actor.entry.mixer.clipAction(actor.entry.clips[clip]).isRunning())
      if(shown.pose.edge===null){
        const p=shown.pose.redirected?live.network.nodes.get(shown.pose.to).p:live.features.get(shown.pose.door).p[0]
        assert.deepEqual([x,z],p)
      }
    }
    assert.deepEqual(answer.next.routines,[answer.receipt])
    const retry=chooseRoutine(answer.next,payload,ctx)
    assert.deepEqual(retry.events,[])
    assert.deepEqual(render(answer.next,retry,local(ctx)),shown)
    assert.deepEqual(actor.frame(),sampled)
    return {next:answer.next,pose:shown.pose,sampled}
  }
  function animate(a,b,direction=0){
    assert(a.sampled.joints.some((joint,i)=>joint.distanceTo(b.sampled.joints[i])>.005))
    const [x,,z]=a.sampled.at,[u,,v]=b.sampled.at
    if(!direction)return assert.deepEqual(a.sampled.at,b.sampled.at)
    const edge=live.network.edges.get(a.pose.edge)
    assert.equal(a.pose.edge,b.pose.edge)
    const delta=[u-x,v-z],speed=Math.hypot(...delta)/.25
    assert(speed>edge.limit-.01&&speed<=edge.limit+1e-6)
    assert.equal(Math.sign(dot(delta,edge.u)),direction)
    assert.equal(a.pose.side,side(edge))
  }
  function refuse(prior,answer,ctx,reason,field){
    const current=actor.frame(),saved=copy(actor.entry.routine)
    const denied=render(prior,answer,ctx)
    assert.deepEqual(denied,{ok:false,next:prior,events:[],reason,receipt:{field}})
    assert.equal(denied.next,prior)
    assert.deepEqual(actor.frame(),current)
    assert.deepEqual(actor.entry.routine,saved)
  }
  try{
    const mid=start+Math.floor(duration/200)*100
    const far=frame(state,request(state,'far',mid,'far'),'walk')
    const promote=request(far.next,'near',mid)
    const pending=chooseRoutine(far.next,input,promote)
    const file=await saveWorld(world,{progress:{state:far.next,context:promote}})
    const restored=await restoreWorld(file,{cacheScale:.2})
    survey(restored.world,control,true,live)
    const near=frame(restored.progress.state,restored.progress.context,'walk')
    assert.deepEqual(near.next,pending.next)
    assert.deepEqual(near.pose.at,far.pose.at)
    assert.equal(street.routines.size,1)
    const duplicate=await fitResident(library,state)
    try{
      const stale=street.presentRoutine({...live,entry:duplicate.entry},far.next,pending,local(promote))
      assert.equal(stale.reason,'duplicate_resident')
      assert.equal(duplicate.frame().visible,false)
      assert.deepEqual(actor.frame(),near.sampled)
      assert.equal(street.releaseRoutine(duplicate.entry),false)
    }finally{duplicate.dispose()}
    const [east,y,north]=near.pose.at
    view.origin=[128,-256]
    street.sync(view,{},0)
    const shifted=actor.frame()
    assert.deepEqual(shifted.at,[east-128,y,north+256])
    assert.equal(shifted.visible,true)
    assert.deepEqual(render(far.next,pending,local(promote)).pose.at,near.pose.at)
    assert.deepEqual(actor.frame(),shifted)
    view.origin=[0,0]
    street.sync(view,{},0)
    assert.deepEqual(actor.frame(),near.sampled)
    const stride=frame(near.next,request(near.next,'stride',mid+1500),'walk')
    animate(near,stride,1)
    const arrive=request(stride.next,'work',shift.start)
    const work=chooseRoutine(stride.next,input,arrive)
    const unsupported=copy(work)
    unsupported.events[0].version=2
    refuse(stride.next,unsupported,local(arrive),'unknown_version','events[0].version')
    refuse(stride.next,work,local(arrive,10),'stale_generation','context.generation')
    const wrong=copy(stride.next)
    wrong.places[1].side=wrong.places[1].side==='left'?'right':'left'
    refuse(wrong,chooseRoutine(wrong,input,arrive),local(arrive),'invalid_edge','receipt.route')
    const begin=frame(stride.next,arrive,'PickUp_Table')
    const stock=frame(begin.next,request(begin.next,'stock',shift.start+1500),'PickUp_Table')
    animate(begin,stock)
    refuse(far.next,pending,local(promote),'stale_routine','receipt.revision')
    const closed=copy(stock.next)
    closed.places[1].open=false
    const fallback=frame(closed,request(closed,'closed',shift.start+3000),'Standing')
    assert.equal(fallback.pose.place,input.fallback)
    const back=frame(fallback.next,request(fallback.next,'return',shift.end),'walk')
    const turn=frame(back.next,request(back.next,'turn',shift.end+1500),'walk')
    animate(back,turn,-1)
    const bed=request(turn.next,'home',shift.end+duration)
    const sleep=frame(turn.next,bed,'LayToIdle')
    const [head,,,,foot]=sleep.sampled.joints
    assert.equal(sleep.sampled.blink,1)
    assert(Math.abs(head.y-foot.y)<.3&&Math.hypot(head.x-foot.x,head.z-foot.z)>1)
    const saved=await saveWorld(restored.world,{progress:{state:sleep.next,context:bed}})
    assert.equal(street.releaseRoutine(actor.entry),true)
    assert.equal(street.releaseRoutine(actor.entry),false)
    assert.equal(street.routines.size,0)
    assert.equal(actor.entry.mount.visible,false)
    assert.equal(actor.entry.mount.parent,null)
    const replay=chooseRoutine(sleep.next,bed.command.payload,bed)
    assert.equal(render(sleep.next,replay,local(bed)).reason,'stale_rig')
    assert.equal(street.routines.size,0)
    actor.dispose()
    actor=null
    const wake=await restoreWorld(saved,{cacheScale:.2})
    survey(wake.world,control,false,live)
    actor=await fitResident(library,wake.progress.state)
    view.scene=actor.entry.mount.parent
    const resumed=frame(wake.progress.state,wake.progress.context,'LayToIdle',0)
    assert.deepEqual(resumed.sampled,sleep.sampled)
    // Reopen the same retail frontage for a social visit on the next day.
    const social=copy(resumed.next)
    Object.assign(social.places[1],{open:true,kind:'social'})
    const visit=(prior,id,ms)=>{
      const ctx=request(prior,id,86400000+shift.start+ms)
      ctx.command.payload.purpose='visit'
      return frame(prior,ctx,'Idle_Talking_Loop')
    }
    const greeting=visit(social,'visit',0)
    animate(greeting,visit(greeting.next,'talk',1500))
    street.reset()
    assert.equal(street.routines.size,0)
    assert.equal(actor.entry.mount.visible,false)
    assert.equal(actor.entry.mount.parent,null)
  }finally{street.reset();actor?.dispose()}
}

test('fitted HM08 residents retain one body through a commute, closure, sleep and visit',async()=>{
  const bytes=id=>gunzipSync(readFileSync(new URL('../assets/human/'+id+'.bin',import.meta.url)))
  const library=await createLibrary(bytes,async()=>new Texture())
  try{
    for(const control of controls)await followResident(library,control)
  }finally{library.dispose()}
})
