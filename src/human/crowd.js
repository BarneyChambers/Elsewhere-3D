import {Group} from 'three'
import {generateAppearance} from '../../Elsewhere/characters/appearance.js'
import {infectedFemale} from '../infected-identity.js'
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

// The clothing key already identifies this resident in the world, saves,
// the distant portrait and their belongings. Infection ages the same face.
export function crowdPerson(look,model,infected){
  const person=generateAppearance(look.seed>>>0)
  const {morphs:m,style:s,state}=person
  const f=features({seed:look.seed,preset:look.preset,stage:-1},infected?infectedFemale(model):model===1)
  const {mass,power}=f.physique
  m.gender=f.female?.18*m.gender:.82+.18*m.gender
  m.age=Math.round(19+65*f.age)
  m.weight=.5+.32*mass+.12*(m.weight-.5)
  m.muscle=.5+.35*power+.1*(m.muscle-.5)
  m.height=(!infected&&model===3?.565:heights[model])+.1*(m.height-.5)
  s.irisLeft=s.irisRight=f.eyes
  s.hairColor=s.browColor=s.beardColor=f.hair
  s.hair=hair[f.hairstyle]
  s.beard=f.beard?'full':f.stubble?'stubble':'none'
  s.stubble=f.stubble?.7:0
  s.hat=s.outer='none' // equipment and outer layers come from the actual uniform
  s.grey=0 // the portrait swatch already includes age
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
  return person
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

function matches(entry,actor,model,look,gear,blood){
  return entry.model===model&&entry.seed===look.seed&&entry.stage===look.stage&&
    entry.code===actor.attire&&entry.gear===gear&&entry.blood===blood
}

function layers(entry,mask){
  entry.avatar.body.layers.mask=mask
  for(const item of entry.avatar.outfit.group.children)item.layers.mask=mask
  if(entry.avatar.gear)for(const item of entry.avatar.gear.group.children)item.layers.mask=mask
}

function follow(entry,game,actor,infected){
  const {input,avatar}=entry
  const dead=actor.hp<=0||actor.state==='dead'
  const attack=actor.attack>0
  input.dead=dead
  input.ground=!dead&&!actor.ragdoll&&!actor.vault
  input.grip=!dead&&(infected?attack:!!actor.gun)
  input.curl=dead?.12:input.grip?.67:attack?.49:.24
  input.pain=dead?0:Math.min(1,Math.max(0,(actor.hitAt??-Infinity)+.4-game.time)*2.5)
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
    this.limit=budget[this.view.quality]
    for(const [id,entry] of this.cache){
      entry.mount.visible=false
      if(this.tick-entry.last>retention)this.release(id,entry)
    }
    if(this.pending&&this.tick-this.pending.last>2)this.cancel()
    if(this.loaded&&!this.cache.size&&!this.pending&&this.tick-this.last>retention)this.reset()
  }
  release(id,entry){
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
  lod(matrix,previous){
    const {view}=this,{cam}=view
    if(!cam?.isPerspectiveCamera||!view.frame?.height)return 4
    const a=matrix.elements,e=cam.matrixWorldInverse.elements
    const scale=Math.hypot(a[4],a[5],a[6])
    const depth=-(e[2]*a[12]+e[6]*(a[13]+.9*scale)+e[10]*a[14]+e[14])
    if(depth<=0)return 4
    const pixels=.9*scale*view.frame.height*cam.projectionMatrix.elements[5]/((view.scale||1)*depth)
    return selectHumanLOD({pixels,quality:view.quality,frameMs:this.frameMs,
      count:view.crowd?.inFrustum||1,previous})
  }
  queue(task){
    const {pool}=this
    const worker=pool?.submitHuman&&!pool.failed&&!this.workerFailed
    if(worker&&!pool.available)return
    task.person=crowdPerson(task.look,task.model,this.infected)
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
        let points=ticket?.result?.positions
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
  request(actor,model,lod,look,gear,blood){
    const {id}=actor
    const task=this.pending
    if(task){
      if(task.id!==id)return
      if(!matches(task,actor,model,look,gear,blood)){
        this.cancel()
      }else{
        task.last=this.tick
        if(!task.cancel&&(task.ticket.result||this.pool.failed)){
          if(!task.ticket.result?.positions)this.workerFailed=true
          this.schedule(task)
        }
        return
      }
    }
    this.queue({id,model,lod,look,gear,blood,code:actor.attire,seed:look.seed,stage:look.stage,last:this.tick})
  }
  show(game,actor,model,band,index,matrix,look,gear,blood){
    if(this.failed||this.candidates>=this.limit||actor.missing||matrix.elements[15]<.995)return false
    const {facade,crossPose}=band.geometry.attributes
    if(facade&&(facade.getZ(index)>0||facade.getW(index)<-1))return false
    const data=band.material.uniforms.poses?.value?.image?.data
    if(!data)return false
    const entry=this.cache.get(actor.id)
    const lod=this.lod(matrix,entry?.lod)
    if(lod>2)return false
    this.candidates++
    this.last=this.tick
    if(!this.loaded)this.acquire()
    if(!this.library)return false
    const same=entry&&matches(entry,actor,model,look,gear,blood)
    if(!same||entry.lod!==lod&&this.tick-entry.changed>45)this.request(actor,model,lod,look,gear,blood)
    if(!same)return false
    const a=matrix.elements
    if(!entry.pose.sample(data,a[3],a[7],crossPose.getX(index),crossPose.getY(index)))return false
    crowdTransform(entry.mount.matrix,matrix)
    entry.mount.matrixWorldNeedsUpdate=true
    if(entry.avatar.body.layers.mask!==band.layers.mask)layers(entry,band.layers.mask)
    follow(entry,game,actor,this.infected)
    entry.mount.visible=true
    entry.last=this.tick
    this.used++
    return true
  }
}
