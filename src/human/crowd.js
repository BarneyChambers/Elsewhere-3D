import {Group} from 'three'
import {createCharacter} from './creator.js'
import {generateAppearance} from '../../Elsewhere/characters/appearance.js'
import {infectedFemale,rollInfectedBody} from '../infected-identity.js'
import {hash,random} from '../geo.js'
import {streetCover} from '../weather-cover.js'
import {headContact} from '../ragdoll-pose.js'
import {features} from '../wardrobe/portrait.js'
import {uniformWithGear} from '../wardrobe/population.js'
import {HumanAvatar,selectHumanLOD,shapeFor} from './avatar.js'
import {bakedMorph,createMorph} from './core.js'
import {publicLibrary,retainLibrary,releaseLibrary} from './library.js'
import {CrowdPose,crowdTransform} from './crowd-pose.js'

const hair={
  crop:'short01',part:'short02',pompadour:'short03',caesar:'short01',fade:'short04',
  curls:'afro01',quiff:'short03',topknot:'ponytail01',waves:'bob02',brush:'short04',
  bob:'bob01',lob:'bob02',braid:'braid01',chignon:'ponytail01',ponytail:'ponytail01',
  pixie:'short02',coils:'afro01',fringe:'long01',plaits:'braid01'
}
// Match the four source rigs' headshot heights. Instance scale adds the
// same independent stature variation to the hit volume and visible body.
const heights=[.54,.35,.583,.701]

// Read the uninfected portrait once. Its hair swatch already includes age.
// Crew contacts also pass the individual traits reconstructed from their ID.
export function matchPortrait(style,{seed,preset},female,traits){
  const face=features({seed,preset,stage:-1},female,traits)
  style.irisLeft=style.irisRight=face.eyes
  style.hairColor=style.browColor=style.beardColor=face.hair
  style.hair=hair[face.hairstyle]
  style.grey=0
  return face
}

// The clothing key already identifies this resident in the world, saves,
// the distant portrait and their belongings. Infection ages the same face.
export function crowdPerson(look,model){
  const person=generateAppearance(look.seed>>>0)
  const {morphs:m,style:s,state}=person
  const f=matchPortrait(s,look,infectedFemale(model))
  const {mass,power}=f.physique
  m.gender=f.female?.18*m.gender:.82+.18*m.gender
  m.age=Math.round(19+65*f.age)
  m.weight=.5+.32*mass+.12*(m.weight-.5)
  m.muscle=.5+.35*power+.1*(m.muscle-.5)
  m.height=heights[model]+.1*(m.height-.5)
  s.beard=f.beard?'full':f.stubble?'stubble':'none'
  s.stubble=f.stubble?.7:0
  s.hat=s.outer='none' // equipment and outer layers come from the actual uniform
  s.tone=.2+(239-(f.skin>>16))/177
  s.wrinkles=.45*f.age
  state.infection=look.stage
  for(const item of look.items){
    const c=item.condition
    state.dirt=Math.max(state.dirt,c.dirty||0,c.muddy||0)
    state.wetness=Math.max(state.wetness,c.wet||0)
    state.wear=Math.max(state.wear,c.worn||0,c.torn||0,c.deteriorated||0)
    state.blood=Math.max(state.blood,c.blood||0)
  }
  return createCharacter(person,f.physique)
}

const budget=[1,2,4],retention=90
function schedule(fn){
  if(typeof requestIdleCallback==='function'){
    const id=requestIdleCallback(fn,{timeout:350})
    return ()=>cancelIdleCallback(id)
  }
  const id=setTimeout(fn,0)
  return ()=>clearTimeout(id)
}

function samePerson(entry,actor,model,look){
  return entry.model===model&&entry.seed===look.seed&&entry.code===actor.attire
}
function sameUniform(entry,look,gear,blood){
  return entry.stage===look.stage&&entry.gear===gear&&entry.blood===blood
}

const important=actor=>!!actor.name||actor.role==='leader'||actor.role==='medic'
const sat=v=>Math.max(0,Math.min(1,v))

// Reconstruct injury severity from the same health roll as the simulation.
// This also handles a wounded resident first seen after a save or reconnect.
function healthLimit(game,actor,infected){
  if(!infected)return actor.role==='leader'?124:actor.role==='driver'?100:90
  return rollInfectedBody(random(hash(actor.id,game.seedInt))).swift?69:98
}

function condition(entry,game,actor,infected,dead,y){
  const {avatar}=entry,base=avatar.person.state,now=game.time
  const hp=dead?0:actor.hp
  const changed=hp!==entry.hp||dead!==entry.input.dead
  if(!changed&&now>=entry.checked&&now-entry.checked<.16)return false
  entry.checked=now
  entry.hp=hp
  entry.health??=healthLimit(game,actor,infected)
  const injury=Number.isFinite(hp)?sat(1-hp/entry.health):0
  const state=entry.condition??={...base}
  const rain=sat(game.rain||0),p=actor.p
  const sheltered=rain&&(actor.metro||actor.room||p&&(
    game.space?.room?.(p,y)||streetCover(game,p,y)))
  state.wetness=Math.max(base.wetness,sat(actor.damp||0),sheltered?0:.78*rain)
  state.sweat=dead?0:Math.max(base.sweat,sat((actor.speed||0)*.18))
  state.blood=base.blood+(1-base.blood)*injury*.86
  state.bruising=Math.max(base.bruising,injury*.92)
  state.scarring=Math.max(base.scarring,injury*.29)
  state.wear=base.wear+(1-base.wear)*injury*.36
  state.dirt=Math.max(base.dirt,dead?.38:actor.ragdoll?.21:0)
  avatar.weather(state,entry.blood)
  return changed
}

function layers(entry,mask){
  entry.avatar.body.layers.mask=mask
  for(const item of entry.avatar.outfit.group.children)item.layers.mask=mask
  if(entry.avatar.gear)for(const item of entry.avatar.gear.group.children)item.layers.mask=mask
}

function follow(entry,game,actor,infected,dead){
  const {input,avatar}=entry
  const attack=actor.attack>0
  input.dead=dead
  input.ground=!dead&&!actor.ragdoll&&!actor.vault
  input.grip=!dead&&(infected?attack:!!actor.gun)
  input.curl=dead?.12:input.grip?.67:attack?.49:.24
  const hit=actor.hitAt??actor.reaction?.at??-Infinity
  input.pain=dead?0:sat(Math.max((hit+.4-game.time)*2.5,(actor.stagger||0)*1.6))
  input.mood=dead?null:attack?'Anger':infected?'Disgust':actor.see?'Fear':null
  input.intensity=attack?.86:.35
  input.jaw=dead?.09:attack?.76:0
  // A settled corpse must not continue moving its jaw or tracking the player.
  avatar.update(dead?0:game.time,input)
}

// One promotion can be outstanding per population. The existing instanced
// body remains authoritative for the palette, hit tests and all special
// passes until a fit is complete and the same identity is still visible.
export class CrowdHumans{
  constructor(view,rigs,infected,pool,{load=publicLibrary,idle=schedule}={}){
    this.view=view
    this.rigs=rigs
    this.infected=infected
    this.pool=pool
    this.load=load
    this.idle=idle
    this.poses=[]
    this.cache=new Map()
    this.tick=0
    this.frameMs=16
  }
  begin(now=performance.now()){
    const elapsed=now-this.now
    if(elapsed>1&&elapsed<100)this.frameMs+=(elapsed-this.frameMs)*.05
    this.now=now
    this.tick++
    this.used=this.candidates=0
    this.reserved=null
    this.limit=budget[this.view.quality]
    for(const [id,entry] of this.cache){
      entry.mount.visible=false
      if(this.tick-entry.last>retention)this.release(id,entry)
    }
    if(this.pending&&this.tick-this.pending.last>2)this.cancel()
    if(this.loaded&&!this.cache.size&&!this.pending&&this.tick-this.last>retention)this.reset()
  }
  release(id,entry){
    entry.mount.visible=false
    entry.mount.removeFromParent()
    entry.avatar.dispose()
    this.cache.delete(id)
  }
  cancel(){
    this.pending?.cancel?.()
    this.pending=null
  }
  reset(){
    this.cancel()
    for(const [id,entry] of this.cache)this.release(id,entry)
    if(this.loaded)releaseLibrary()
    this.loaded=this.library=this.solver=null
    this.failed=false
  }
  acquire(){
    retainLibrary()
    const pending=this.loaded=this.load()
    pending.then(pack=>{
      if(this.loaded===pending)this.library=pack
    }).catch(error=>{
      if(this.loaded===pending)this.failed=error
    })
  }
  // Street encounters are already sorted for drawing and the weapon rig.
  // Reserve one existing place for a visible named or command role without
  // changing pose rows, hit order, or the population's total draw budget.
  reserve(list){
    const {cam,origin}=this.view
    if(!cam?.isPerspectiveCamera||this.infected||list.length<=this.limit)return
    let best=Infinity
    const e=cam.matrixWorldInverse.elements,lens=cam.projectionMatrix.elements
    for(const {actor:a,car,door,missing,d} of list){
      if(car||door||missing||!a.attire||!important(a)||a.hp<=0||d>28**2)continue
      const x=a.p[0]-origin[0],z=a.p[1]-origin[1],y=a.y+.9
      const depth=-(e[2]*x+e[6]*y+e[10]*z+e[14])
      if(depth<=0||Math.abs(e[0]*x+e[4]*y+e[8]*z+e[12])*lens[0]>depth+.5||
         Math.abs(e[1]*x+e[5]*y+e[9]*z+e[13])*lens[5]>depth+1)continue
      const score=d*(a.name?.45:a.role==='leader'?.65:1)
      if(score<best){
        best=score
        this.reserved=a.id
      }
    }
  }
  lod(matrix,previous,priority){
    const {view}=this,{cam}=view
    if(!cam?.isPerspectiveCamera||!view.frame?.height)return 4
    const a=matrix.elements,e=cam.matrixWorldInverse.elements
    const scale=Math.hypot(a[4],a[5],a[6])
    const depth=-(e[2]*a[12]+e[6]*(a[13]+.9*scale)+e[10]*a[14]+e[14])
    if(depth<=0)return 4
    const pixels=(priority?1.08:.9)*scale*view.frame.height*cam.projectionMatrix.elements[5]/((view.scale||1)*depth)
    return selectHumanLOD({pixels,quality:view.quality,frameMs:this.frameMs,
      count:view.crowd?.inFrustum||1,previous})
  }
  queue(task){
    // A new detail level or equipment change can share the same immutable
    // rest points. Infection stages still require their own shape.
    if(task.previous){
      task.person=task.previous.avatar.person
      task.shape=shapeFor(task.person,task.person.state)
      task.points=task.previous.avatar.morph.positions
      this.pending=task
      this.schedule(task)
      return
    }
    const {pool}=this
    const worker=pool?.submitHuman&&!pool.failed&&!this.workerFailed
    if(worker&&!pool.available)return
    task.person=crowdPerson(task.look,task.model)
    task.shape=shapeFor(task.person,task.person.state)
    if(worker){
      task.ticket=pool.submitHuman(task.shape)
      if(!task.ticket)return
    }
    this.pending=task
    if(!task.ticket)this.schedule(task)
  }
  schedule(task){
    task.cancel=this.idle(()=>{
      if(this.pending!==task)return
      this.pending=null
      if(this.tick-task.last>1)return
      const {library}=this
      let avatar
      try{
        const {id,model,shape,ticket,lod,look,gear,blood,person}=task
        let points=task.points??ticket?.result?.positions
        if(!points){
          this.solver??=createMorph(library.core)
          points=this.solver.set(shape).slice()
        }
        const pose=this.poses[model]??=new CrowdPose(this.rigs[model].mesh.skeleton,headContact[model])
        avatar=new HumanAvatar(library,pose,lod,bakedMorph(library.core,points,shape))
        const wardrobe=this.infected?uniformWithGear(look,gear):look
        avatar.fit(person,{wardrobe,blood,world:this.view.uniforms})
        const mount=new Group()
        mount.matrixAutoUpdate=mount.visible=false
        mount.add(avatar.root)
        const old=this.cache.get(id)
        if(old)this.release(id,old)
        if(this.cache.size>=2*this.limit){
          let victim
          for(const e of this.cache.values())if(!e.mount.visible&&(!victim||e.last<victim.last))victim=e
          if(victim)this.release(victim.id,victim)
        }
        this.view.scene.add(mount)
        this.cache.set(id,{id,model,lod,seed:look.seed,stage:look.stage,code:task.code,gear,blood,
          avatar,mount,pose,changed:this.tick,last:this.tick,input:{}})
      }catch(error){
        avatar?.dispose()
        // A damaged or incomplete optional library must never hide an actor.
        this.failed=error
      }
    })
  }
  request(actor,model,lod,look,gear,blood,previous){
    const {id}=actor
    const task=this.pending
    if(task){
      if(task.id!==id)return
      task.last=this.tick
      if(!task.cancel&&(task.ticket.result||this.pool.failed)){
        if(!task.ticket.result?.positions)this.workerFailed=true
        this.schedule(task)
      }
      return
    }
    this.queue({id,model,lod,look,gear,blood,code:actor.attire,seed:look.seed,stage:look.stage,last:this.tick,previous})
  }
  show(game,actor,model,band,index,matrix,look,gear,blood){
    if(this.reserved===actor.id)this.reserved=null
    if(this.failed||this.candidates>=this.limit-Number(this.reserved!=null)||actor.missing||matrix.elements[15]<.995)return false
    const {facade,crossPose}=band.geometry.attributes
    if(facade&&(facade.getZ(index)>0||facade.getW(index)<-1))return false
    const data=band.material.uniforms.poses?.value?.image?.data
    if(!data)return false
    const entry=this.cache.get(actor.id)
    const lod=this.lod(matrix,entry?.lod,!this.infected&&important(actor))
    if(lod>3||lod===3&&(this.frameMs>32||this.view.crowd?.inFrustum>40))return false
    this.candidates++
    this.last=this.tick
    if(!this.loaded)this.acquire()
    if(!this.library)return false
    const task=this.pending
    if(task?.id===actor.id&&(!samePerson(task,actor,model,look)||!sameUniform(task,look,gear,blood)))this.cancel()
    const same=entry&&samePerson(entry,actor,model,look)
    const current=same&&sameUniform(entry,look,gear,blood)
    // Hold the same face through day changes and looting. A new resident
    // or a change in blood visibility must take effect immediately.
    if(!current)this.request(actor,model,lod,look,gear,blood,same&&entry.stage===look.stage?entry:null)
    if(!same||entry.blood!==blood)return false
    if(current&&entry.lod!==lod){
      entry.streak=entry.wanted===lod&&entry.last===this.tick-1?entry.streak+1:1
      entry.wanted=lod
      if(entry.streak>=(lod<entry.lod?3:12))this.request(actor,model,lod,look,gear,blood,entry)
    }else entry.streak=0
    const a=matrix.elements
    const dead=actor.hp<=0||actor.state==='dead'
    const changed=condition(entry,game,actor,this.infected,dead,a[13])
    // Keep translation current at the far level. Idle animation can use
    // a lower cadence, but reactions, attacks and falling bodies cannot.
    if(entry.lod!==3||changed||actor.ragdoll||actor.attack>0||actor.reaction||game.photo||
       entry.last!==this.tick-1||!(game.time>=entry.sampled&&game.time<entry.next)){
      if(!entry.pose.sample(data,a[3],a[7],crossPose.getX(index),crossPose.getY(index)))return false
      follow(entry,game,actor,this.infected,dead)
      entry.sampled=game.time
      entry.next=game.time+(actor.speed>.1?1/24:1/15)
    }
    crowdTransform(entry.mount.matrix,matrix)
    entry.mount.matrixWorldNeedsUpdate=true
    if(entry.avatar.body.layers.mask!==band.layers.mask)layers(entry,band.layers.mask)
    entry.mount.visible=true
    entry.last=this.tick
    this.used++
    return true
  }
}
