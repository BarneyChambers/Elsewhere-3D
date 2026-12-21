import {skinAtlas,fabricAtlas} from './weave.js'
import {InstancedMesh,InstancedBufferAttribute,SkinnedMesh} from 'three'
import {identity} from './identity.js'
import {outfitMesh} from './outfit-mesh.js'
import {assemblyPool} from './assembly.js'
import {decodeGeometry} from './mesh-packet.js'
import {actorOutfit} from './population.js'
import {visibleWardrobe} from './gameplay.js'
import {wornGear,bags} from '../infected-gear.js'
import {infectedFemale} from '../infected-identity.js'
import {garments,detail} from './catalogue.js'
import {conflicts,equip} from './wardrobe.js'
import {inventoryGear} from './ratings.js'
import {costumeFor} from './costume-loot.js'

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
  const material=actor.view.material({dermis:skinAtlas(),fabric:fabricAtlas(),speechPose:{value:actor.face?.state}})
  material.defines.TAILORED=1
  return actor.outfitMaterial=material
}

export function fitSurvivor(actor,game,helmet=null){
  const changed=actor.dna!==game.dna
  if(changed){
    actor.identity=game.dna?identity(game.dna):null
    actor.dna=game.dna
  }
  const state=visibleWardrobe(game,actor.identity?.state)
  const blood=actor.view?.settings?.blood!==false
  if(!changed&&actor.fitted===state&&(!state||actor.fittedBlood===blood&&actor.fittedHelmet===helmet))return
  const mesh=actor.mesh
  actor.fitted=state
  actor.fittedBlood=blood
  actor.fittedHelmet=helmet
  if(actor.clothes){
    actor.clothes.removeFromParent()
    actor.clothes.geometry.dispose()
    actor.clothes=null
  }
  const partial=state&&!actor.identity&&!game.wardrobe
  mesh.visible=!state||!!partial
  actor.tailored?.set(0,0,0)
  if(!state)return
  const model=actor.name==='female-mechanic'?1:actor.name==='fisherman'?2:0
  let panels
  if(partial){
    // The three starter rigs have a welded skin. Match its seams to the
    // fitted pattern instead of replacing the whole character on pickup.
    const found=slot=>game.equip[slot]?.startsWith('found_')
    const top=found('body'),hands=found('hands')
    panels={top,hands,legs:top||found('legs')||found('feet')||game.equip.legs==='cargo',neck:found('neck')}
    actor.tailored.set(panels.legs?[.922,.895,.894][model]:0,top?[1.475,1.411,1.406][model]:0,hands?1:0)
  }
  const geometry=outfitMesh(mesh.skeleton,model,state,{skinned:true,blood,helmet,traits:actor.identity?.traits,panels})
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

function overlay(game,actor,state){
  const gear=wornGear(game,actor)
  if(!gear||costumeFor(state.preset))return state
  // Lootable bags have their own pose-driven draw in InfectedPacks.
  if(bags.includes(gear))return {...state,items:state.items.filter(i=>garments[i.id].slot!=='backpack')}
  const id=inventoryGear[gear]
  if(!id)return state
  const slot=garments[id].slot
  if(conflicts(state,id).some(k=>garments[k].slot!==slot))return state
  return equip(state,id)
}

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
    this.pool=pool
    this.tick=0
  }
  begin(){
    this.tick++
    this.promotions=0
    this.used=0
    if(this.pool?.failed){
      this.pending.clear()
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
  release(id,{mesh}){
    mesh.removeFromParent()
    mesh.geometry.dispose()
    mesh.dispose()
    this.cache.delete(id)
  }
  geometry(game,actor,id,state,model,gear,options,peer){
    const {lod,blood}=options
    const sk=this.rigs[model].mesh.skeleton
    const code=actor.attire
    // The player and a co-op peer are immediately editable. Population
    // fits can use an already posed proxy until the transfer completes.
    if(this.pool&&!peer){
      const task=this.pending.get(id)
      if(task){
        task.last=this.tick
        if(!task.ticket.result)return null
        this.pending.delete(id)
        if(task.code===code&&task.model===model&&task.seed===state.seed&&task.stage===state.stage&&
          task.lod===lod&&task.blood===blood&&task.gear===gear)
          return decodeGeometry(task.ticket.result)
      }
      if(!this.pool.available||this.promotions>=detail.assemblies)return null
      const look=this.infected?overlay(game,actor,state):state
      const ticket=this.pool.submit(sk,model,look,options)
      if(ticket){
        this.promotions++
        this.pending.set(id,{ticket,seed:state.seed,stage:state.stage,code,model,gear,lod,blood,last:this.tick})
      }
      return null
    }
    if(this.promotions>=detail.assemblies)return null
    this.promotions++
    return outfitMesh(sk,model,this.infected?overlay(game,actor,state):state,options)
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
  show(game,actor,model,lod,band,index,matrix,peer,traits,fittedLook){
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
    let entry=this.cache.get(id)
    if(entry&&(peer&&(entry.state!==peer||entry.traits!==traits)||entry.model!==model||entry.blood!==blood||entry.gear!==gear||
      entry.state.seed!==state.seed||entry.state.stage!==state.stage||entry.code!==actor.attire)){
      this.release(id,entry)
      entry=null
    }
    if(!entry||entry.lod>lod||entry.lod<lod&&this.tick-entry.changed>detail.demotion){
      const female=this.infected?infectedFemale(model):model===1
      const geometry=this.geometry(game,actor,id,state,model,gear,{lod,blood,female,traits},peer)
      if(!geometry&&!entry)return false
      if(geometry){
        if(entry)this.release(id,entry)
        const material=this.material(model,lod,band)
        const mesh=new InstancedMesh(geometry,material,1)
        mesh.frustumCulled=false
        mesh.layers.mask=band.layers.mask
        for(const name of this.infected?['crossPose','facade','opening']:['crossPose'])
          geometry.setAttribute(name,new InstancedBufferAttribute(new Float32Array(4),4))
        this.view.scene.add(mesh)
        entry={mesh,model,blood,state,lod,gear,traits,code:actor.attire,changed:this.tick}
        this.cache.set(id,entry)
      }
    }
    this.used++
    entry.last=this.tick
    const {mesh}=entry
    mesh.visible=true
    mesh.setMatrixAt(0,matrix)
    mesh.instanceMatrix.needsUpdate=true
    if(peer){
      const pose=band.geometry.attributes.crossPose,target=mesh.geometry.attributes.crossPose
      target.setXY(0,pose.getX(index),pose.getY(index))
      target.needsUpdate=true
    }
    if(this.infected)for(const key of ['crossPose','facade','opening']){
      const a=mesh.geometry.attributes[key]
      a.copyAt(0,band.geometry.attributes[key],index)
      a.needsUpdate=true
    }
    // Keep the original pose slot for caps and detached fragments. The
    // depth and colour programs already skip reserved instance rows.
    band.instanceMatrix.array[16*index+15]=3
    band.fittedCount=(band.fittedCount||0)+1
    return true
  }
}
