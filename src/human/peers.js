import {Frustum,Matrix4,Sphere} from 'three'
import {decodeAppearance,stateDefaults} from '../../Elsewhere/characters/appearance.js'
import {assemblyPool} from '../wardrobe/assembly.js'
import {garments} from '../wardrobe/catalogue.js'
import {HumanAvatar,selectHumanLOD,shapeFor} from './avatar.js'
import {bakedMorph} from './core.js'
import {availableHumans,publicLibrary,retainLibrary,releaseLibrary} from './library.js'
import {dropHuman,followHuman} from './live.js'
import {wornHuman} from './wardrobe.js'

function schedule(fn){
  if(typeof requestIdleCallback==='function'){
    const id=requestIdleCallback(fn,{timeout:240})
    return ()=>cancelIdleCallback(id)
  }
  const id=setTimeout(fn,0)
  return ()=>clearTimeout(id)
}

function matches(fit,actor,code,state){
  return fit?.code===code&&fit.clothing===actor.fitted&&fit.layers===actor.mesh.layers.mask&&
    fit.helmet===actor.fittedHelmet&&fit.blood===actor.fittedBlood&&fit.infection===state.infection&&
    fit.weight===state.weightDelta&&fit.beard===Math.floor(state.beardGrowth*20)
}

// The ordinary clothing rig covers loading, worker congestion and failures.
// Only a current pose can attach a finished body. No idle callback mutates
// an actor, and a recycled rig never transfers the previous person's shape.
export class PeerHumans{
  clip=new Matrix4()
  frustum=new Frustum()
  bounds=new Sphere(undefined,1.65)
  frame=0
  frameMs=16
  constructor({load=availableHumans()?publicLibrary:null,pool,idle=schedule}={}){
    this.load=load
    this.pool=pool
    this.idle=idle
  }
  begin(view,dt,count){
    this.frame++
    this.active=0
    this.quality=view.quality
    this.limit=[3,5,7][this.quality]
    if(!count)return
    if(dt>.001&&dt<.1)this.frameMs+=(dt*1000-this.frameMs)*.05
    const {cam,origin=[0,0]}=view
    // Peer roots are placed before this frame's camera solve. Never use
    // the previous projection across a change of floating origin.
    this.project=cam?.isPerspectiveCamera&&view.frame?.height&&
      (this.ox===undefined||this.ox===origin[0]&&this.oz===origin[1])
    this.ox=origin[0];this.oz=origin[1]
    if(this.project){
      this.frustum.setFromProjectionMatrix(this.clip.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse))
      this.scale=.9*view.frame.height*cam.projectionMatrix.elements[5]/(view.scale||1)
    }
  }
  pixels(view,sample){
    if(!this.project)return null
    const p=view.pos(sample.p,sample.y+.9,this.bounds.center)
    if(!this.frustum.intersectsSphere(this.bounds))return 0
    return this.scale/Math.max(.2,-p.applyMatrix4(view.cam.matrixWorldInverse).z)
  }
  cancel(){
    this.pending?.cancel?.()
    this.pending?.ready?.dispose()
    this.pending=null
  }
  reset(){
    this.cancel()
    if(this.loaded)releaseLibrary()
    this.loaded=this.library=this.candidate=null
    this.failed=this.workerFailed=false
  }
  acquire(){
    retainLibrary()
    const lease=this.loaded=this.load().then(pack=>{
      if(this.loaded!==lease)return
      if(pack.core.adult)throw Error('Peer avatars require the public library')
      this.library=pack
    }).catch(()=>{if(this.loaded===lease)this.failed=true})
  }
  show(peer,animate=true){
    const {actor,pose:g,pixels}=peer,code=g.human,state=g.humanState??stateDefaults
    const old=actor.humanFit
    const lod=selectHumanLOD({pixels:pixels??200,frameMs:this.frameMs,quality:this.quality,previous:old?.lod})
    if(!this.load||!code||lod===4||this.active>=this.limit||peer.failedHuman===code||
      g.wardrobe?.items.some(item=>garments[item.id]?.slot==='costume')){
      if(old)dropHuman(actor)
      return
    }
    this.active++
    if(this.failed)return
    if(!this.loaded)this.acquire()
    if(!this.library)return
    const task=this.pending
    if(task?.peer===peer&&task.actor===actor&&matches(task.fit,actor,code,state)){
      task.seen=this.frame
      if(task.ready){
        if(old)dropHuman(actor)
        actor.humanFit=task.fit
        actor.humanFit.since=this.frame
        actor.humanAvatar=task.ready
        actor.root.add(task.ready.root)
        this.pending=null
      }
    }
    if(!matches(actor.humanFit,actor,code,state)){
      if(actor.humanFit)dropHuman(actor)
      if(!this.candidate||this.candidate.upgrade)this.candidate={peer,lod}
      return
    }
    actor.clothes.visible=false
    if(animate){
      actor.humanAvatar.weather(state,actor.fittedBlood)
      followHuman(actor,g,actor.humanAvatar)
    }
    const fit=actor.humanFit
    if(!this.candidate&&fit.lod!==lod&&this.frame-fit.since>45)this.candidate={peer,lod,upgrade:true}
  }
  finish(){
    if(!this.active){
      if(this.loaded)this.reset()
      return
    }
    if(this.pending&&this.pending.seen!==this.frame)this.cancel()
    if(!this.pending&&this.candidate)this.start(this.candidate)
    this.candidate=null
    const task=this.pending
    if(!task||task.cancel)return
    // The shared worker has no backlog. Give the crowd its turn during
    // assembly, and avoid waiting indefinitely on a busy garment lane.
    const pool=this.pool??=assemblyPool()
    if(pool?.submitHuman&&!pool.failed&&!this.workerFailed){
      task.ticket??=pool.submitHuman(task.shape)
      if(task.ticket&&!task.ticket.result||!task.ticket&&this.frame-task.start<8)return
      if(task.ticket&&!task.ticket.result.positions)this.workerFailed=true
    }
    task.cancel=this.idle(()=>this.build(task))
  }
  start({peer,lod}){
    const {actor,pose:g}=peer
    const code=g.human,person=decodeAppearance(code),state=g.humanState??person.state
    const fit={code,lod,clothing:actor.fitted,layers:actor.mesh.layers.mask,helmet:actor.fittedHelmet,
      blood:actor.fittedBlood,weight:state.weightDelta,infection:state.infection,beard:Math.floor(state.beardGrowth*20)}
    this.pending={peer,actor,fit,person,state,shape:shapeFor(person,state),start:this.frame,
      wardrobe:wornHuman(g,fit.clothing)}
  }
  build(task){
    if(this.pending!==task)return
    const {actor,fit,person,state,wardrobe,shape}=task
    const {lod,layers,helmet,blood}=fit
    const points=task.ticket?.result?.positions
    let avatar,morph
    if(points){
      try{morph=bakedMorph(this.library.core,points,shape)}catch{this.workerFailed=true}
    }
    try{
      avatar=new HumanAvatar(this.library,actor.mesh.skeleton,lod,morph)
      avatar.fit(person,{state,wardrobe,layers,helmet,blood,world:actor.view.uniforms,
        sight:actor.outfitMaterial.uniforms?.sightFade})
      task.ready=avatar
    }catch{
      avatar?.dispose()
      task.peer.failedHuman=fit.code
      this.pending=null
    }
  }
}
