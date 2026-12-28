import {skinAtlas,fabricAtlas} from './weave.js'
import {InstancedMesh,InstancedBufferAttribute,SkinnedMesh,Vector3} from 'three'
import {outfitMesh} from './outfit-mesh.js'
import {Refinish} from './refinish.js'
import {assemblyPool} from './assembly.js'
import {decodeGeometry} from './mesh-packet.js'
import {actorOutfit,uniformWithGear} from './population.js'
import {survivorIdentity,visibleWardrobe} from './gameplay.js'
import {wornGear} from '../infected-gear.js'
import {infectedFemale,infectedRig} from '../infected-identity.js'
import {garments,detail} from './catalogue.js'
import {streetCover} from '../weather-cover.js'
import {clamp,decay} from '../geo.js'
import {availableHumans} from '../human/library.js'
import {CrowdHumans} from '../human/crowd.js'

// A full costume has its own integrated head. Keep it and any helmet
// selected by the player instead of drawing a second shell on top.
export function hasFittedHelmet(state){
  return state?.items.some(item=>{
    const slot=garments[item.id].slot
    return slot==='helmet'||slot==='costume'
  })
}

export function survivorMaterial(actor){
  if(actor.outfitMaterial)return actor.outfitMaterial
  const water=actor.clothWeather={value:new Vector3(),time:-Infinity,probe:-Infinity,
    damp:0,mark:0,target:0,amount:0,clear:1,sky:1}
  const material=actor.view.material({dermis:skinAtlas(),fabric:fabricAtlas(),speechPose:{value:actor.face?.state},
    sightFade:{value:0},surfaceWater:{value:water.value},
    reaction:{value:actor.face?.intent},
    handCurl:{value:actor.bend}})
  material.defines.TAILORED=1
  material.defines.SURVIVOR_FACE=1
  material.defines.SURVIVOR_SIGHT=1
  if(actor.face?.intent)material.defines.SURVIVOR_REACTION=1
  return actor.outfitMaterial=material
}

function follow(a,b,rate,dt){
  if(a===b)return b
  const x=decay(a,b,rate,dt)
  return Math.abs(x-b)<.001?b:x
}

// Garments retain their own dye, soak and wear. This short-lived film
// also reaches exposed skin and hair. Sample the wearer's shelter once
// for the whole draw, including companions outside the camera's room.
export function surfaceWater(actor,frame,state,rain){
  const w=actor.clothWeather
  if(!w)return
  const u=actor.view.uniforms
  const dt=frame.time-w.time,continuous=dt>=0&&dt<.5
  // Damp saturates while wading. Only raise the line past the waist
  // as the swim pose lays the body flat. Carry that mark out on shore.
  const damp=clamp(state.damp||0)
  let mark=Math.max(.56*damp,.89*(state.immersion||0)+.61*(actor.swim||0))
  if(continuous&&w.damp>0&&damp>0){
    mark=Math.max(mark,w.mark*Math.min(1,damp/w.damp))
  }
  const cabin=(state.driving||state.passenger)&&u.cabCrown.value.w>0
  let clear=state.room||cabin?0:1
  // Check rooms and cabs immediately. The edge of a porch or tunnel
  // changes more slowly than the pose, so share the last roof result.
  const check=clear&&(rain>.001||mark>.001||w.amount>0||u.day.value<.79)
  const moving=state.speed>.01||state.driving||state.passenger
  const reuse=continuous&&frame.time-w.probe<(moving?.083:.32)
  if(check)clear=reuse?w.clear:streetCover(state)?0:1
  const target=rain>.001?rain*clear:0
  let amount=target,sky=clear
  if(frame.photo){
    // Preview edits and repeated captures leave the live film intact.
    if(continuous&&target===w.target)amount=w.amount
    if(continuous&&clear===w.clear)sky=w.sky
  }else{
    if(!check||!reuse)w.probe=check?frame.time:-Infinity
    w.time=frame.time
    if(continuous&&damp===w.damp&&mark===w.mark&&target===w.amount&&clear===w.sky&&
       target===w.target&&clear===w.clear){
      if(w.value.x!==mark||w.value.y!==target||w.value.z!==clear)w.value.set(mark,target,clear)
      return
    }
    if(continuous){
      amount=follow(w.amount,target,target>w.amount?5.4:.62,dt)
      sky=follow(w.sky,clear,11,dt)
    }
    w.damp=damp;w.mark=mark
    w.target=target;w.amount=amount
    w.clear=clear;w.sky=sky
  }
  w.value.set(mark,amount,sky)
}

export function fitSurvivor(actor,game,helmet=null){
  const profile=survivorIdentity(game,actor.name,actor)
  const changed=actor.identity!==profile
  actor.dna=game.dna
  actor.identity=profile
  const state=visibleWardrobe(game,profile.state,actor)
  const blood=actor.view?.settings?.blood!==false
  // Adaptive resolution may change every few frames. Only rebuild for
  // a deliberate change of the user's selected character detail.
  const hero=actor.inventoryPreview===true||actor.view?.player===actor&&actor.view.settings?.quality!==0
  const performance=!hero&&actor.view?.player===actor
  if(!changed&&actor.fittedBlood===blood&&actor.fittedHelmet===helmet&&actor.fittedHero===hero&&
    actor.fittedPerformance===performance){
    if(actor.fitted===state)return
    if(actor.clothes&&actor.refinish?.apply(actor.clothes.geometry,actor.fitted,state)){
      actor.fitted=state
      return
    }
  }
  const mesh=actor.mesh
  actor.fitMotion?.(state,profile.traits)
  actor.fitted=state
  actor.fittedBlood=blood
  actor.fittedHelmet=helmet
  actor.fittedHero=hero
  actor.fittedPerformance=performance
  if(actor.clothes){
    actor.clothes.removeFromParent()
    actor.clothes.geometry.dispose()
    actor.clothes=null
  }
  // The imported skinned mesh is a bind reference only. No part of
  // the source character is drawn under the wardrobe body.
  mesh.visible=false
  const model=actor.name==='female-mechanic'?1:actor.name==='fisherman'?2:0
  const refinish=actor.refinish=actor.view?.player===actor?new Refinish(state.items):null
  const geometry=outfitMesh(mesh.skeleton,model,state,{skinned:true,hero,performance,blood,helmet,traits:profile.traits,refinish})
  const material=survivorMaterial(actor)
  const skin=actor.clothes=new SkinnedMesh(geometry,material)
  skin.layers.mask=mesh.layers.mask
  skin.bind(mesh.skeleton,mesh.bindMatrix)
  skin.frustumCulled=false
  skin.position.copy(mesh.position)
  skin.quaternion.copy(mesh.quaternion)
  skin.scale.copy(mesh.scale)
  mesh.parent.add(skin)
}

const turnSlots=[10,12,16],turnRange=[13**2,16**2,20**2]
const poseStreams=['crossPose','facade','opening']
const matches=(task,actor,state,model,gear,blood)=>task.code===actor.attire&&task.model===model&&
  task.seed===state.seed&&task.stage===state.stage&&task.blood===blood&&task.gear===gear

// Detailed bodies reuse the pose matrix already prepared by Crowd or
// StreetActors. One merged draw replaces a slot, including in shadow passes.
// Cap promotions per frame. The regular instanced bands cover cache misses.
export class FittingRoom{
  constructor(view,rigs,infected,pool=assemblyPool()){
    this.view=view
    this.rigs=rigs
    this.infected=infected
    this.materials=[]
    this.cache=new Map()
    this.pending=new Map()
    this.casters=new Set()
    this.pool=pool
    this.humans=availableHumans()?new CrowdHumans(view,rigs,infected,pool):null
    this.tick=0
  }
  begin(){
    this.humans?.begin()
    this.tick++
    this.promotions=0
    this.used=0
    if(this.pool?.failed){
      this.pending.clear()
      this.cutting=null
      this.pool=null
    }
    for(const [id,task] of this.pending){
      if(this.tick-task.last>4)this.pending.delete(id)
    }
    for(const [id,entry] of this.cache){
      entry.mesh.visible=false
      if(this.tick-entry.last>detail.retention)this.release(id,entry)
    }
  }
  reset(){
    this.humans?.reset()
    for(const [id,entry] of this.cache)this.release(id,entry)
    this.pending.clear()
    this.cutting=null
    this.used=0
  }
  release(id,entry,keep){
    const {mesh,caster}=entry
    if(this.cutting?.entry===entry)this.cutting=null
    if(caster){
      this.casters.delete(entry)
      if(caster.geometry!==keep)caster.geometry.dispose()
    }
    mesh.removeFromParent()
    if(mesh.geometry!==keep)mesh.geometry.dispose()
    mesh.dispose()
    this.cache.delete(id)
  }
  // A middle-distance cut of the same outfit can represent a close
  // infected in the sun map and small reflections. Both geometries use
  // the same pose buffer, including the current window and wall masks.
  addCaster(entry,geometry){
    const {mesh,model}=entry
    for(const name of poseStreams)geometry.setAttribute(name,mesh.geometry.attributes[name])
    entry.caster={geometry,material:this.material(model,1,mesh)}
    this.casters.add(entry)
  }
  prepareCaster(){
    const {pool,view,cutting}=this
    if(!pool||!this.infected)return
    if(cutting){
      if(!cutting.ticket.result)return
      this.cutting=null
      const {entry}=cutting
      if(entry.mesh.visible&&view.quality===2&&this.casters.size<detail.budgets[2])
        this.addCaster(entry,decodeGeometry(cutting.ticket.result))
    }
    // One spare lane at most, after on-screen and anticipated fits.
    // Never add synchronous tailoring or a queue for a fast camera turn.
    if(view.quality!==2||!this.used||this.promotions||this.casters.size>=detail.budgets[2]||!pool.available)return
    // These are the last completed frame's receivers. A change of
    // light can wait one frame while the full outfit stays available.
    if(view.uniforms?.directSun?.value<=.012&&!view.uniforms.mirrorOn?.value)return
    for(const entry of this.cache.values()){
      if(!entry.mesh.visible||entry.lod||entry.caster||entry.keepSilhouette||this.tick-entry.changed<6)continue
      const {state,gear,model,blood}=entry
      const ticket=pool.submit(this.rigs[model].mesh.skeleton,model,uniformWithGear(state,gear),
        {lod:1,blood,female:infectedFemale(model),crowd:true})
      if(ticket)this.cutting={entry,ticket}
      break
    }
  }
  // A quick turn can reveal a whole group at once. Use only a spare
  // worker after visible requests. Keep transferred arrays off the GPU
  // until the corresponding actor actually enters a view.
  prepareTurn(game,entries,tracks){
    if(!entries.length||!this.pool||!this.infected||game.flight||Math.abs(game.speed)>9)return
    const q=this.view.quality,limit=turnSlots[q]
    let left=Math.min(limit,detail.budgets[q]-this.used)
    if(left<=0)return
    const blood=this.view.settings?.blood!==false
    for(const {z,d,slot} of entries){
      if(slot>=0||d>turnRange[q]||!z.attire||z.hp<=0||this.cache.has(z.id)||tracks.get(z)?.specialist)continue
      const task=this.pending.get(z.id)
      if(task){
        if(task.prepared&&task.code===z.attire&&task.blood===blood&&task.model===infectedRig(z.model)&&
          task.gear===wornGear(game,z)&&task.day===game.day&&task.world===game.seedInt)task.last=this.tick
      }else if(!this.promotions&&this.pending.size<limit&&this.pool.available){
        const model=infectedRig(z.model),state=actorOutfit(game,z,true),gear=wornGear(game,z)
        const options={lod:1,blood,female:infectedFemale(model),crowd:true}
        this.queue(game,z,z.id,state,model,gear,options,true)
      }
      if(!--left)return
    }
  }
  queue(game,actor,id,state,model,gear,options,prepared=false){
    const look=this.infected?uniformWithGear(state,gear):state
    const ticket=this.pool.submit(this.rigs[model].mesh.skeleton,model,look,options)
    if(!ticket)return
    this.promotions++
    this.pending.set(id,{ticket,seed:state.seed,stage:state.stage,code:actor.attire,model,gear,
      lod:options.lod,blood:options.blood,last:this.tick,prepared,day:game.day,world:game.seedInt})
  }
  geometry(game,actor,id,state,model,gear,options,peer){
    const {lod,blood}=options
    const sk=this.rigs[model].mesh.skeleton
    // The player and a co-op peer are immediately editable. Population
    // fits can use an already posed proxy until the transfer completes.
    if(this.pool&&!peer){
      const task=this.pending.get(id)
      if(task){
        const valid=matches(task,actor,state,model,gear,blood)
        if(valid&&!task.ticket.result){
          task.last=this.tick
          return null
        }
        this.pending.delete(id)
        if(valid&&task.lod===lod)return decodeGeometry(task.ticket.result)
      }
      if(!this.pool.available||this.promotions>=detail.assemblies)return null
      this.queue(game,actor,id,state,model,gear,options)
      return null
    }
    if(this.promotions>=detail.assemblies)return null
    this.promotions++
    return outfitMesh(sk,model,this.infected?uniformWithGear(state,gear):state,options)
  }
  // Warmup and live transfers must use the same defines and pose bank.
  material(model,lod,band){
    const key=model+lod*this.rigs.length
    if(this.materials[key])return this.materials[key]
    const material=this.view.material({dermis:skinAtlas(),fabric:fabricAtlas(),poses:band.material.uniforms.poses})
    if(lod>0)material.defines.STATIC_PORTRAIT=1
    if(lod===2)material.defines.DISTANT_OUTFIT=1
    material.defines.TAILORED=1
    if(this.infected)material.defines.TAILORED_HORDE=1
    return this.materials[key]=material
  }
  show(game,actor,model,lod,band,index,matrix,peer,traits,fittedLook,keepRig=false){
    if(!peer&&!actor.attire||this.used>=detail.budgets[this.view.quality])return false
    // Preserve large, otherwise unmistakable silhouettes into the far
    // band. Most distant workers can use the existing occupation atlas.
    const preset=peer?peer.preset:actor.attire&1023
    if(lod===2&&!fittedLook&&!detail.silhouettes.has(preset))return false
    const id=peer?'remote/'+actor.role:actor.id
    const gear=this.infected?wornGear(game,actor):null
    const blood=this.view.settings?.blood!==false
    // Threats retain a readable silhouette at range. A seated variant can
    // stow bulky pieces without opting into a peer's synchronous rebuild.
    const state=peer||fittedLook||actorOutfit(game,actor,this.infected)
    if(!peer&&!keepRig&&lod<2&&!detail.silhouettes.has(preset)&&
       this.humans?.show(game,actor,model,band,index,matrix,state,gear,blood)){
      this.used++
      return this.replace(band,index)
    }
    let entry=this.cache.get(id)
    if(entry&&(peer&&(entry.state!==peer||entry.traits!==traits)||entry.model!==model||entry.blood!==blood||entry.gear!==gear||
      entry.state.seed!==state.seed||entry.state.stage!==state.stage||entry.code!==actor.attire)){
      this.release(id,entry)
      entry=null
    }
    // Accept the prepared middle cut for the first visible frame, then
    // request its close face through the normal promotion budget.
    if(!entry&&lod===0){
      const task=this.pending.get(id)
      if(task?.ticket.result&&task.lod===1&&matches(task,actor,state,model,gear,blood))lod=1
    }
    if(!entry||entry.lod>lod||entry.lod<lod&&this.tick-entry.changed>detail.demotion){
      const female=this.infected||this.humans&&!peer?infectedFemale(model):model===1
      const geometry=(lod===1&&entry?.caster?.geometry)||this.geometry(game,actor,id,state,model,gear,
        {lod,blood,female,traits,crowd:this.infected},peer)
      if(!geometry&&!entry)return false
      if(geometry){
        // Keep a prepared middle fit on promotion, or hand its buffers
        // back to the regular colour pass on a later demotion.
        const middle=this.infected&&this.view.quality===2&&!lod&&entry?.lod===1&&
          this.casters.size<detail.budgets[2]?entry.mesh.geometry:null
        if(entry)this.release(id,entry,middle||geometry)
        const material=this.material(model,lod,band)
        const mesh=new InstancedMesh(geometry,material,1)
        mesh.frustumCulled=false
        for(const name of this.infected?poseStreams:['crossPose'])
          geometry.setAttribute(name,middle?.attributes[name]??new InstancedBufferAttribute(new Float32Array(4),4))
        this.view.scene.add(mesh)
        entry={mesh,model,blood,state,lod,gear,traits,code:actor.attire,changed:this.tick}
        if(middle)this.addCaster(entry,middle)
        this.cache.set(id,entry)
      }
    }
    this.used++
    entry.last=this.tick
    const {mesh}=entry
    // A static portrait may stay cached across a near/middle boundary.
    // Follow the current body's pass mask even on a pending promotion.
    mesh.layers.mask=band.layers.mask
    mesh.visible=true
    mesh.setMatrixAt(0,matrix)
    mesh.instanceMatrix.needsUpdate=true
    if(peer){
      const pose=band.geometry.attributes.crossPose,target=mesh.geometry.attributes.crossPose
      target.setXY(0,pose.getX(index),pose.getY(index))
      target.needsUpdate=true
    }
    if(this.infected)entry.keepSilhouette=!!(actor.missing||actor.ragdoll)
    if(this.infected)for(const key of poseStreams){
      const a=mesh.geometry.attributes[key]
      a.copyAt(0,band.geometry.attributes[key],index)
      a.needsUpdate=true
    }
    return this.replace(band,index)
  }
  replace(band,index){
    // The crowd compacts replaced bodies before appending fragments.
    // Other clients still suppress reserved rows in the vertex shader.
    band.instanceMatrix.array[16*index+15]=3
    band.fittedCount=(band.fittedCount||0)+1
    return true
  }
}
