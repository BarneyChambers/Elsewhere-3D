import test from 'node:test'
import {presentChooseRoutine} from '../src/world-depth/life/client/present.js'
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
import {resolveRole as lookup} from '../Elsewhere/src/world-depth/resolve.js'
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
  const {records}=read('../Elsewhere/src/world-depth/id/examples.json')
  const pair={...records.find(r=>r.context.plan.seed===seed).context.pair,generator:GENERATOR_ID}
  const profile=cases.find(c=>c.seed===seed).state
  const {actor,payer,owner,epoch,mode}=profile
  // Fixture worker and waiting slot. The public refuge is at the arrival
  // foot node, so a closed shop never implies a second, invented route.
  const resident=JSON.stringify(['worker',home.id]),role='resident'
  const inputId={schema:1,planKey,role,entity:resident,level:0,slot:0}
  const bindings=[{role,id:resident,siteId:home.door,at:[home.p[0],0,home.p[1]],level:0,slot:0}]
  const resolved=resolveRole({planKey},inputId,{pair,plan:{key:planKey,seed,version:1,bindings},
    lookup})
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
  return {state,input,start,duration,shift,request,profile}
}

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


const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex')
const options={cacheScale:.2}
const bytes=id=>gunzipSync(readFileSync(new URL('../assets/human/'+id+'.bin',import.meta.url)))
async function journey(retained) {
  const library=await createLibrary(bytes,async()=>new Texture())
  const reopening=Boolean(retained)
  const outputs=[]
  try{
  for(const control of reopening?controls.toReversed():controls){
    const seed=control[0]
    const old=retained?.find(row=>row.seed===seed)
    const recovered=old?await restoreWorld(old.document,options):null
    const world=recovered?.world??new World(seed,options)
    const live={}
    const street=survey(world,control,reopening,live)
    const plan=commute(seed,street)
    plan.state.generation=11
    const {state,input,start,duration,shift,request}=plan
    const mid=start+Math.floor(duration/200)*100
    const call=(s,name,t,tier='near')=>({...request(s,name,t,tier),generation:11})
    const actor=await fitResident(library,state)
    const {entry}=actor
    const human={...live,entry}
    const {id,wardrobe,role,planKey,generation}=entry
    const key={id,wardrobe,role,planKey,generation}
    const view={quality:2,origin:[0,0],scene:entry.mount.parent}
    const renderer=new StreetActors(view,[])
    const pose=()=>{const f=actor.frame();return {visible:f.visible,root:f.at,bones:hash(Array.from(f.bones)),skin:f.skin}}
    const result=(s,ctx)=>chooseRoutine(s,ctx.command.payload,ctx)

    const display=(who,s,owner,ctx)=>presentChooseRoutine(s,owner,ctx,renderer,who)
    function submit(s,ctx,activity){
      const before=copy(s),beforeFrame=pose(),proposal=result(s,ctx)
      assert(proposal.ok,proposal.reason)
      assert.equal(proposal.events.length,1)
      assert.equal(proposal.events[0].cause,ctx.command.id)
      const projection=presentChooseRoutine(s,proposal,ctx)
      assert(projection.ok,projection.reason)
      assert.equal(projection.pose.at,undefined)
      assert.deepEqual(pose(),beforeFrame)
      const accepted=proposal.next
      assert.equal(accepted.history.length,s.revision+1)
      assert.deepEqual(accepted.routines,[proposal.receipt])
      // Rendering is local. Only the owner has advanced the routine.
      const rendered=display(human,s,copy(proposal),ctx)
      assert(rendered.ok,rendered.reason)
      assert.equal(rendered.pose.activity,activity)
      assert.deepEqual(rendered.events,[])
      assert.deepEqual(rendered.receipt,proposal.receipt)
      for(const [k,v] of Object.entries(projection.pose))assert.deepEqual(rendered.pose[k],v)
      assert.deepEqual(s,before)
      assert.equal(renderer.routines.size,1)
      assert.equal(renderer.routines.get(input.resident).entry,entry)
      assert.equal(actor.frame().visible,ctx.tier==='near')
      const sampled=pose()
      const retry=result(accepted,ctx)
      assert.deepEqual(retry.events,[])
      assert.equal(retry.next,accepted)
      assert.deepEqual(display(human,accepted,retry,ctx),rendered)
      assert.deepEqual(pose(),sampled)
      const {at,heading,clip,side,visible,text,sample,durationMs,progress,available}=rendered.pose
      assert(text.includes(id)&&text.includes(wardrobe))
      assert.equal(available,accepted.history.at(-1).journey.available)
      assert.equal(rendered.pose.seconds,proposal.receipt.gameMs/6000)
      if(visible){
        assert.deepEqual(sampled.root,at)
        assert.equal(entry.mount.rotation.y,heading)
        assert.equal(entry.mixer.clipAction(entry.clips[clip]).time,sample)
      }
      if(proposal.receipt.edge){
        assert(durationMs>0)
        assert.equal(progress,proposal.receipt.elapsedMs/durationMs)
      }else assert.equal(progress,null)
      return {next:accepted,projection,event:proposal.events[0],
        observation:{activity,at,heading,clip,side,visible,text,sample,progress,available,
          revision:accepted.revision,retryEvents:retry.events.length,body:hash(sampled),
          bones:sampled.bones,event:proposal.events[0].cause}}
    }
    function deny(s,owner,ctx,who,reason,field){
      const before=hash([s,ctx,owner,pose(),entry.routine])
      let refused
      for(let i=0;i<2;i++){
        const answer=display(who,s,owner,ctx)
        assert.deepEqual(answer,{ok:false,next:s,events:[],reason,receipt:{field}})
        assert.equal(answer.next,s)
        assert.equal(hash([s,ctx,owner,pose(),entry.routine]),before)
        refused=answer
      }
      return refused
    }
    try{
      if(!reopening){
        const context=call(state,'far',mid,'far')
        const owner=result(state,context)
        const stale={...context,generation:10}
        const invalid=deny(state,owner,stale,human,'stale_generation','context.generation')
        deny(state,owner,context,{},'missing_rig','context.human.entry')
        assert.equal(renderer.routines.size,0)
        const far=submit(state,context,'travel')
        const near=call(far.next,'near',mid)

        const pending=result(far.next,near)
        assert(pending.ok)
        assert.equal(pending.receipt.revision,2)
        assert.equal(far.next.revision,1)
        assert.equal(entry.routine.tier,'far')
        assert.equal(actor.frame().visible,false)
        const progress={state:far.next,near}
        const document=await saveWorld(world,{progress})
        assert.equal((await restoreWorld(document,options)).progress.state.revision,1)
        assert(!document.includes('"avatar"')&&!document.includes('"mixer"'))
        outputs.push({seed,state,input,context,key,invalid:{context:stale,expected:invalid},profile:plan.profile,
          expected:far.projection,event:far.event,far:far.observation,
          near,calculated:hash(pending),document,save:hash(document),identity:hash(entry.avatar.person)})
        continue
      }
      const {state:prior,near}=recovered.progress
      assert.deepEqual(state,old.state)
      assert.deepEqual(near,old.near)
      assert.equal(hash(entry.avatar.person),old.identity)
      assert.equal(hash(result(prior,near)),old.calculated)
      assert.equal(await saveWorld(world,{progress:recovered.progress}),old.document)
      const promoted=submit(prior,near,'travel')
      const route=[promoted.observation]
      assert.deepEqual(promoted.observation.at,old.far.at)
      const observations=[]
      const denied=(s,result,ctx,who,expected,field)=>{
        const no=deny(s,result,ctx,who,expected,field)
        observations.push([no.reason,no.receipt.field])
      }
      const onward=(s,ctx,action)=>{
        const step=submit(s,ctx,action)
        route.push(step.observation)
        return step.next
      }
      const nearState=promoted.next
      const missed=copy(nearState)
      const edge=missed.edges.find(e=>e.id===entry.routine.edge)
      const durationBefore=edge.ms
      edge.ms*=2
      const earlier=pose()
      const repeated=result(missed,near)
      assert(repeated.ok&&repeated.events.length===0)
      const displayed=display(human,missed,repeated,near)
      assert(displayed.ok)
      assert.equal(displayed.pose.durationMs,durationBefore)
      assert.equal(displayed.pose.progress,promoted.projection.pose.progress)
      const displacement=Math.hypot(...pose().root.map((v,i)=>v-earlier.root[i]))
      assert.equal(displacement,0)
      assert(display(human,nearState,result(nearState,near),near).ok)
      assert.deepEqual(pose(),earlier)
      const stride=onward(nearState,call(nearState,'stride',mid+1500),'travel')
      assert.notEqual(route[0].bones,route[1].bones)
      const arrival=call(stride,'arrive',shift.start)
      const accepted=result(stride,arrival)
      const malformed=copy(accepted)
      malformed.events[0].version=2
      denied(stride,malformed,arrival,human,'unknown_version','events[0].version')
      denied(stride,accepted,{...arrival,binding:{...arrival.binding,role:'other'}},human,'wrong_role','receipt.role')
      const crossed={...arrival,binding:{...arrival.binding,planKey:retained.find(r=>r.seed!==seed).state.planKey}}
      denied(stride,accepted,crossed,human,'wrong_world','context.binding.planKey')
      denied(stride,accepted,arrival,{...human,features:new Map()},'missing_place','receipt.door')
      const dependent=copy(stride)
      dependent.residents[0].dependent=true
      denied(dependent,result(dependent,arrival),arrival,human,'incompatible_role','input.purpose')
      const work=onward(stride,arrival,'work')
      const stock=onward(work,call(work,'stock',shift.start+1500),'work')
      assert.notEqual(route.at(-1).bones,route.at(-2).bones)
      const closed=copy(stock)
      closed.places[1].open=false
      const recovery=onward(closed,call(closed,'closed',shift.start+3000),'recover')
      assert.equal(recovery.routines.length,1)
      assert.equal(recovery.routines[0].place,input.fallback)
      assert.equal(recovery.routines[0].door,street.job.node)
      assert.equal(route.at(-1).available,false)
      assert(route.at(-1).text.includes('redirected to public shelter'))
      const back=onward(recovery,call(recovery,'return',shift.end),'return')
      const turn=onward(back,call(back,'turn',shift.end+1500),'return')
      assert.notEqual(route.at(-1).bones,route.at(-2).bones)
      const bed=call(turn,'home',shift.end+duration)
      const rest=onward(turn,bed,'rest')
      assert.equal(actor.frame().blink,1)
      assert.equal(rest.routines[0].door,street.home.door)
      const social=copy(rest)
      Object.assign(social.places[1],{open:true,kind:'social'})
      const visit=(s,name,dt)=>{
        const ctx=call(s,name,86400000+shift.start+dt)
        ctx.command.payload.purpose='visit'
        return onward(s,ctx,'visit')
      }
      const attended=visit(social,'visit',0)
      const final=visit(attended,'talk',1500)
      assert.notEqual(route.at(-1).bones,route.at(-2).bones)
      assert.equal(final.routines.length,1)
      assert.equal(hash(entry.avatar.person),old.identity)
      assert.equal(renderer.routines.size,1)

      const priorResult=result(final,old.context)
      assert(priorResult.ok)
      assert.equal(priorResult.next,final)
      assert.deepEqual(priorResult.events,[])
      const historical=deny(final,priorResult,old.context,human,'stale_routine','receipt.revision')
      assert.deepEqual(priorResult.receipt,old.expected.receipt)
      const replay=call(attended,'talk',86400000+shift.start+1500)
      replay.command.payload.purpose='visit'
      const repeat=result(final,replay)
      assert(repeat.ok&&repeat.events.length===0)
      assert(renderer.releaseRoutine(entry))
      view.scene.add(entry.mount)
      const stale=display({...human,entry:{...entry}},final,repeat,replay)
      assert.equal(stale.reason,'stale_rig')
      assert.equal(stale.next,final)
      assert.equal(renderer.routines.size,0)
      outputs.push({seed,route,observations,identity:old.identity,calculated:old.calculated,
        durationBefore,displacement,staleWrapper:stale.ok?'accepted':stale.reason,
        near:promoted.projection,commands:final.revision,history:historical.reason})
    }finally{renderer.reset();actor.dispose()}
  }
  }finally{library.dispose()}
  return outputs
}

test('one fitted resident survives a cold promotion, diversion, changed pavement time and sleep',async()=>{
  const first=await journey(null)
  const next=await journey(copy(first))
  assert.deepEqual([...first,...next].map(r=>r.seed),['0','00','00','0'])
  for(const key of ['resident','home','destination','route','fallback'])
    assert.notDeepEqual(first[0].input[key],first[1].input[key])
  for(const row of next){
    assert.equal(row.commands,11)
    assert.equal(row.route.length,10)
    assert.equal(row.staleWrapper,'stale_rig')
  }
})
