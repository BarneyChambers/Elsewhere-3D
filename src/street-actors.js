import {gatheringActors} from './courtyard-meeting.js'
import {motelGuest} from './motel-guest.js'
import {progressChooseRoutine} from './world-depth/life/client/progress.js'
import {animateRoutine} from './human/routine.js'
import {selectedQuality} from './display-options.js'
import {survivorIdentity,visibleWardrobe} from './wardrobe/gameplay.js'
import {visibleGear} from './peer-motion.js'
import {FittingRoom} from './wardrobe/live.js'
import {actorOutfit} from './wardrobe/population.js'
import {proxyPortrait} from './wardrobe/portrait.js'
import {infectedFemale} from './infected-identity.js'
import {clothingLayers} from './human/wardrobe.js'
import {driverLean} from './driver-exit.js'
import {garments} from './wardrobe/catalogue.js'
import * as THREE from 'three'
import {uploadInstances} from './instance-upload.js'
import {dist2,clamp} from './geo.js'
import {driverLook} from './raider-kit.js'
import {RaiderPose,posture} from './raider-pose.js'
import {RaiderProps} from './raider-props.js'
import {guns} from './field-kit.js'
import {arms,legs,region,rightArm} from './injury.js'
import {RaiderWounds} from './raider-wounds.js'
import {fragmentLimit} from './wound-view.js'

// Reuse the four town outfits, their three detail meshes and the survivor's
// healthy locomotion. Retarget rotations only so each body's proportions
// survive. A seated pose is relative to the hips, not the floor.
const frames=24,stride=frames+1,seat=stride*2
const samples=[['Driving_Loop',0],['Jump_Loop',.2],['Crouch_Fwd_Loop',.2],['Death01',.999],
  ['Pistol_Aim_Neutral',.1],['Pistol_Shoot',.16],['Interact',.42],['Punch_Jab',.41],['Hit_Chest',.23],
  ['OverhandThrow',.34],['Sword_Regular_A',.55],['Pistol_Idle_Loop',.33]]
// A few keys interpolated in the existing pose texture keep distant vaults
// and chair transfers legible without a per-character skeleton or draw.
const keys=7,climb=seat+samples.length,enter=climb+keys,leave=enter+keys,rest=leave+keys,rows=rest+1
const clipsToBake=[['walk',0,stride],['Idle_Loop',0,stride],...samples,
  ['ClimbUp_1m',0,keys],['Sitting_Enter',0,keys],['Sitting_Exit',0,keys],['Sitting_Idle_Loop',.33]]
// The host can send 48 raiders plus a live driver. Each gets one stable
// row after the immutable teammate samples, even if draw order changes.
const capacity=256,liveRows=49,height=rows+liveRows+fragmentLimit

// Two town rigs have a rolled Head bind axis. Retain the authored turn in
// parent space, then apply that rig's rest rotation. A mixer may already
// have posed either skeleton, so derive both rests from the inverse binds.
function localHead(sk){
  const i=sk.bones.findIndex(b=>b.name==='Head')
  const p=sk.bones.indexOf(sk.bones[i].parent)
  const bind=sk.boneInverses[i].clone().invert().premultiply(sk.boneInverses[p])
  return new THREE.Quaternion().setFromRotationMatrix(bind).normalize()
}

function townClips({mesh,clips},destination){
  if(!mesh?.skeleton)return clips
  const adjust=localHead(mesh.skeleton).invert().multiply(localHead(destination))
  const turn=new THREE.Quaternion()
  const retarget=track=>{
    if(track.name!=='Head.quaternion')return track
    const result=track.clone(),q=result.values
    for(let i=0;i<q.length;i+=4)turn.fromArray(q,i).multiply(adjust).normalize().toArray(q,i)
    return result
  }
  const output={}
  for(const [key,clip] of Object.entries(clips))
    output[key]=new THREE.AnimationClip(clip.name,clip.duration,clip.tracks.map(retarget),clip.blendMode)
  return output
}

function townPoses({root,mesh},clips){
  const sk=mesh.skeleton,mixer=new THREE.AnimationMixer(root)
  const hips=root.getObjectByName('Hips'),anchor=new THREE.Vector3()
  const data=new Float32Array(sk.bones.length*16*height)
  const standing=hips.position.clone()
  let neutral,row=0
  for(const [name,phase,count=1] of clipsToBake){
    const clip=clips[name].clone()
    clip.tracks=clip.tracks.filter(t=>t.name.endsWith('.quaternion')||t.name==='Hips.position')
    const action=mixer.clipAction(clip)
    const driver=row===seat
    action.play();action.paused=true
    let base
    for(let i=0;i<count;i++,row++){
      action.time=clip.duration*(count===1?phase:row<seat?(i%frames)/frames:Math.min(.999,i/(count-1)))
      mixer.update(0)
      // Cancel forward drift while keeping the vertical gait and sway.
      base??=hips.position.clone()
      if(row===stride)neutral=hips.position.y
      const old=hips.position.clone()
      hips.position.sub(base).add(standing)
      // A single sampled crouch or death still needs its pelvis drop.
      if(row>seat)hips.position.set(standing.x,standing.y+old.y-neutral,standing.z)
      root.updateMatrixWorld(true)
      sk.update()
      const at=row*sk.boneMatrices.length
      data.set(sk.boneMatrices,at)
      if(driver){
        anchor.setFromMatrixPosition(hips.matrixWorld)
        for(let j=at;j<at+sk.boneMatrices.length;j+=16){
          data[j+12]-=anchor.x;data[j+13]-=anchor.y;data[j+14]-=anchor.z
        }
      }
      hips.position.copy(old)
    }
    action.stop()
  }
  mixer.uncacheRoot(root)
  const poses=new THREE.DataTexture(data,sk.bones.length*4,height,THREE.RGBAFormat,THREE.FloatType)
  // A partial upload is only safe once the immutable rows are resident.
  poses.onUpdate=()=>{poses.userData.resident=true}
  poses.addEventListener('dispose',()=>{
    poses.userData.resident=false
    poses.clearUpdateRanges()
  })
  poses.needsUpdate=true
  return poses
}

// Bind-space waist, neck, crown and cuff heights on the four source rigs.
// The second set is the reference brightness of the stock shirt, trousers,
// hair or helmet and face. A shared shader keeps the original fabric folds.
const framesByRig=[
  [.964,1.455,1.686,.94], [.857,1.323,1.45,.826],
  [.941,1.501,1.674,.954], [.981,1.503,1.681,.978]
].map(row=>new THREE.Vector4(...row))
const shadeByRig=[
  [.358,.213,.19,.53], [.559,.346,.162,.52],
  [.419,.39,.798,.49], [.215,.144,.223,.438]
].map(row=>new THREE.Vector4(...row))
const swatch=rgb=>Math.round((rgb>>16&255)/17)*256+Math.round((rgb>>8&255)/17)*16+Math.round((rgb&255)/17)

// Two RGB444 swatches fit exactly in one float. The civilian fallback can
// reuse the three tint channels without another instance stream or draw.
export function streetPalette(look,model){
  const {slots,outer,middle,base,bottom}=clothingLayers(look)
  const top=slots.chestArmour??outer??middle??base??slots.costume
  const hat=slots.helmet??(slots.headwear?.id==='headphones'?null:slots.headwear)
  const portrait=proxyPortrait(look.seed,-1,look.preset,infectedFemale(model))
  const sleeve=outer??(middle?.sleeve?middle:base)??top
  const short=(sleeve?.sleeve??garments[sleeve?.id]?.sleeve??1)<.75
  const flags=(top?.pattern==='reflective'?1:0)|(short?2:0)|(slots.shorts?4:0)|(hat?8:0)
  // The eight remaining bits carry the sleeve under a reflective vest.
  const rgb=sleeve?.color??top?.color??0x656765
  const under=Math.round((rgb>>16&255)*7/255)*32+Math.round((rgb>>8&255)*7/255)*4+Math.round((rgb&255)*3/255)
  return [swatch(portrait.skin)*4096+swatch(hat?.color??portrait.hair),
    swatch(top?.color??0x656765)*4096+swatch(bottom?.color??slots.costume?.color??0x494745),
    swatch(slots.footwear?.color??0x473d36)*4096+under*16+flags]
}

function citizens(view,source,poses,lod,model){
  const geometry=new THREE.BufferGeometry(),attrs=source.geometry.attributes
  // The clean meshes have no garment overlays. Re-normalise the two
  // strongest influences so elbows and knees do not shrink on a bend.
  const {skinIndex:j,skinWeight:w}=attrs
  const parts=source.skeleton.bones.map(b=>region(b.name))
  const pair=new Float32Array(j.count*4)
  for(let i=0;i<j.count;i++){
    let a=0,b=1
    if(w.getComponent(i,a)<w.getComponent(i,b)){a=1;b=0}
    for(let k=2;k<4;k++){
      if(w.getComponent(i,k)>w.getComponent(i,a)){b=a;a=k}
      else if(w.getComponent(i,k)>w.getComponent(i,b))b=k
    }
    const x=w.getComponent(i,a),y=w.getComponent(i,b)
    pair[i*4]=j.getComponent(i,a);pair[i*4+1]=j.getComponent(i,b)
    pair[i*4+2]=y/(x+y||1)
    pair[i*4+3]=parts[pair[i*4]]
  }
  for(const name of ['position','normal','uv'])if(attrs[name])geometry.setAttribute(name,attrs[name])
  if(attrs.color)geometry.setAttribute('dyed',attrs.color)
  geometry.setIndex(source.geometry.index)
  geometry.setAttribute('rigJoints',new THREE.BufferAttribute(pair,4))
  geometry.setAttribute('crossPose',new THREE.InstancedBufferAttribute(new Float32Array(capacity*2),2))
  // The distance meshes were sampled directly from display RGB texels.
  // The world shader uses those same units for the full-resolution coat.
  const map=source.material.map
  if(map)map.colorSpace=THREE.NoColorSpace
  const material=view.material({poses:{value:poses},coat:{value:map},
    townFrame:{value:framesByRig[model]},townShade:{value:shadeByRig[model]}})
  material.defines.CITIZEN=1
  if(lod&&geometry.attributes.dyed)material.defines.DISTANT=1
  const batch=new THREE.InstancedMesh(geometry,material,capacity)
  batch.count=0;batch.frustumCulled=false
  batch.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  batch.setColorAt(0,new THREE.Color(1,1,1))
  batch.instanceColor.setUsage(THREE.DynamicDrawUsage)
  if(!lod)batch.layers.enable(1)
  view.scene.add(batch)
  return batch
}

export class StreetActors{
  constructor(view,rigs){
    this.fittings=new FittingRoom(view,rigs,false)
    this.models=rigs.map(rig=>{
      const clips=townClips(view.player,rig.mesh.skeleton)
      return {rig,clips,poses:townPoses(rig,clips)}
    })
    this.bands=this.models.flatMap(({rig,poses},model)=>rig.meshes.map((mesh,j)=>citizens(view,mesh,poses,j,model)))
    this.actors=new Map()
    this.routines=new Map()
    this.routineFits=new Map()
    this.routineOwners=new WeakMap()
    this.retiredRigs=new WeakSet()
    this.routineView=view
    this.drivers=new WeakMap()
    this.slots=Array.from({length:liveRows},(_,i)=>rows+i)
    this.order=[]
    this.props=new RaiderProps()
    this.frame=new THREE.Matrix4()
    this.point=new THREE.Vector3()
    this.colour=new THREE.Color()
  }
  retire(e){
    if(e.slot!=null)this.slots.push(e.slot)
    this.props.release(e)
    this.actors.delete(e.key)
  }
  routineConflict(entry){
    if(this.retiredRigs.has(entry)||this.retiredRigs.has(entry?.mount)||this.retiredRigs.has(entry?.avatar))
      return 'stale_rig'
    const fit=this.routineFits.get(entry?.id)
    if(fit&&fit.entry!==entry)return 'duplicate_resident'
    if(!entry||entry.mount?.parent!==this.routineView.scene)return 'stale_rig'
    if(this.routineFits.size&&(entry.planKey!==this.routineWorld||entry.generation!==this.routineGeneration))
      return 'stale_rig'
    if(fit&&(fit.mount!==entry.mount||fit.avatar!==entry.avatar))return 'stale_rig'
    for(const part of [entry,entry.mount,entry.avatar]){
      if(this.routineOwners.get(part)!==fit)return 'stale_rig'
    }
    return null
  }
  // Pending and visible residents share the same fitted-body reservation.
  // Camera updates only iterate the visible or acknowledged records.
  reserveRoutine(entry){
    const {id,mount,avatar}=entry
    let fit=this.routineFits.get(id)
    if(!fit){
      fit={entry,id,mount,avatar}
      this.routineWorld=entry.planKey
      this.routineGeneration=entry.generation
      this.routineFits.set(id,fit)
      for(const part of [entry,mount,avatar])this.routineOwners.set(part,fit)
    }
    return fit
  }
  requestRoutine(human,state,context){
    const entry=human?.entry
    if(this.routineConflict(entry)||!entry.avatar?.person||entry.avatar.root?.parent!==entry.mount)return false
    const previous=this.routineFits.get(entry.id)?.request
    if(!context||previous&&previous.command.revision>context.command?.revision)return false
    const request=structuredClone(context)
    if(progressChooseRoutine(human,state,request,null).status!=='pending')return false
    const fit=this.reserveRoutine(entry)
    fit.request=request
    fit.access=human.access
    fit.waiting=true
    return true
  }
  routineProgress(human,state,reply,reader,paint){
    const entry=human?.entry
    const fit=this.routineFits.get(entry?.id)
    // A late notification from a discarded panel cannot cancel its successor.
    const request=fit&&fit.access===human?.access&&!this.routineConflict(entry)?fit.request:null
    return progressChooseRoutine(human,state,request??null,reply,reader,paint)
  }
  // A fitted resident belongs to one world and loader generation. Apply a
  // receipt once. Camera rebasing below must never advance the animation.
  presentRoutine(human,state,result,context){
    const entry=human?.entry
    const refuse=(reason,field)=>({ok:false,next:state,events:[],reason,receipt:{field}})
    const reason=this.routineConflict(entry)
    if(reason)return refuse(reason,'context.human.entry')
    const fit=this.routineFits.get(entry.id)
    if(fit?.waiting){
      const delivery=progressChooseRoutine(human,state,fit.request,{context,result})
      if(delivery.status==='superseded')return refuse('superseded','request')
    }
    const decision=animateRoutine(human,state,result,context)
    if(!decision.ok)return decision
    const record={entry,at:decision.pose.at.slice()}
    this.reserveRoutine(entry).waiting=false
    this.routines.set(entry.id,record)
    this.placeRoutine(record,this.routineView.origin)
    return decision
  }
  placeRoutine({entry,at},origin){
    const {mount}=entry
    if(!mount.visible)return
    const x=at[0]-origin[0],z=at[2]-origin[1]
    if(mount.position.x===x&&mount.position.z===z)return
    mount.position.set(x,at[1],z)
    mount.updateMatrix()
    mount.updateMatrixWorld(true)
    entry.avatar.pose.skeleton.update()
  }
  releaseRoutine(entry){
    const fit=this.routineOwners.get(entry)
    if(!fit||fit.entry!==entry)return false
    this.routines.delete(fit.id)
    this.routineFits.delete(fit.id)
    // Retire the actual fitted body, even if a caller replaced its handles.
    for(const part of [entry,fit.mount,fit.avatar]){
      this.routineOwners.delete(part)
      this.retiredRigs.add(part)
    }
    fit.mount.visible=false
    fit.mount.removeFromParent()
    return true
  }
  reset(){
    for(const {entry} of this.routineFits.values())this.releaseRoutine(entry)
    this.order.length=0
    for(const e of this.actors.values())this.retire(e)
    this.props.begin();this.props.end()
    this.wounds?.reset()
    this.wounds=null
    this.drivers=new WeakMap()
    this.fittings.reset()
    for(const b of this.bands){
      b.visible=false
      b.count=b.fittedCount=0
    }
  }
  present(g,a,car,d,health){
    const key=car?'seated/'+a.id:a.id
    let e=this.actors.get(key)
    if(e&&(e.seed!==a.seed||e.attire!==a.attire)){
      this.retire(e)
      e=null
    }
    if(!e){
      const look=actorOutfit(g,a)
      // A fatal exit starts in the same kit the driver wore in the car.
      // The packed-away bag and wide hat should not appear during a fall.
      const door=!car&&a.role==='driver'&&a.state==='dead'&&a.pitch>=.84&&!a.travel
      const seated=car||door?{...look,items:look.items.filter(({id})=>
        garments[id].slot!=='backpack'&&id!=='ropeCoil'&&id!=='bushHat')}:null
      const model=a.role==='driver'?0:a.seed%this.models.length
      e={key,seed:a.seed,attire:a.attire,...posture(a.seed),
        body:seated?{...a,id:'seated/'+a.id}:a,clothes:seated||look,
        door,pack:!seated&&look.items.some(({id})=>garments[id].slot==='backpack')?1:0,
        model,palette:streetPalette(seated||look,model),
        mount:car?new THREE.Matrix4():null,position:new THREE.Vector3(0,1.32,.38),
        rotation:new THREE.Quaternion(),mechanics:{}}
      this.actors.set(key,e)
    }
    e.actor=a;e.car=car;e.d=d;e.seen=true
    // A network snapshot may replace an actor record while preserving
    // their ID. The fit must see current health and reaction timestamps.
    if(!car&&!e.door)e.body=a
    // The seat belongs to the plate, even when a peer's interpolated car
    // is replaced. Do not replay prior hits on first sight of a damaged car.
    if(car){
      if(health<e.health){
        e.shockAt=g.time
        e.shock=clamp(.48+(e.health-health)/74)
      }else if(health>e.health)e.shockAt=undefined
      e.health=health
    }
    e.dead=a.state==='dead'||a.hp<=0
    e.missing=car?0:a.missing&(arms|legs)
    e.lean=e.missing&legs?0:driverLean(g,a)
    // A driver's pistol is stowed loot, never a raised weapon during flight.
    e.gun=!car&&a.role!=='driver'&&Object.hasOwn(guns,a.gun)?a.gun:null
    this.order.push(e)
  }
  sample(view,e,time,lod,space){
    const a=e.actor,elapsed=time-e.sampled
    // Animate the actual encounter every frame. Sample distant idles at
    // lower frequency, without delaying a shot, reaction or state change.
    const hit=a.remoteHit??a.hitAt,shot=a.remoteShot??a.shotAt
    if(!e.car&&elapsed>=0&&e.state===a.state&&e.lastLean===e.lean&&e.shot===shot&&e.hit===hit&&
      e.hitPart===a.hitPart&&e.lost===e.missing&&e.crouched===a.crouched&&
      e.lastGun===e.gun&&e.death===a.deathAt&&e.wasDead===e.dead){
      if(!elapsed||e.dead&&e.sampled>=(a.deathAt??-Infinity)+1.47)return
      if(e.d>34**2&&time<e.next)return
    }
    // The same server event may be retransmitted with a revised clock
    // offset. Keep its first local presentation time through the recovery.
    if(e.hit!==hit)e.hitAt=a.hitAt==null?undefined:Math.min(a.hitAt,time)
    if(e.shot!==shot)e.shotAt=a.shotAt==null?undefined:Math.min(a.shotAt,time)
    if(e.lost!=null&&!(e.lost&rightArm)&&e.missing&rightArm)e.transferAt=e.hitAt??time
    if(!e.dead||!e.wasDead)e.folded=e.dead&&(e.duck>.36||a.crouched)
    e.state=a.state;e.shot=shot;e.hit=hit;e.death=a.deathAt;e.wasDead=e.dead;e.lastGun=e.gun
    e.lastLean=e.lean;e.lost=e.missing;e.hitPart=a.hitPart
    e.crouched=a.crouched
    const model=this.models[e.model],tex=model.poses
    const solver=model.solver??=new RaiderPose(model.rig,model.clips,e.model)
    const bones=solver.solve(e,time,e.car,space)
    // Stagger distant updates when a whole district streams in together.
    e.next=time+(lod===2?.1:1/24)*(elapsed>=0?1:.5+e.phase*.5)
    const start=e.slot*bones.length
    tex.image.data.set(bones,start)
    if(tex.userData.resident){
      if(tex.updateRanges.length<liveRows)tex.addUpdateRange(start,bones.length)
      else{
        tex.clearUpdateRanges()
        tex.userData.resident=false
      }
    }
    tex.needsUpdate=true
  }
  encounters(view,g,n,near,mid,far){
    const list=this.order,m=this.frame,origin=view.origin
    list.length=0
    for(const e of this.actors.values())e.seen=false
    if(g.raids)for(const a of g.raids.actors.values()){
      const d=dist2(g.p,a.p)
      if(d<=far)this.present(g,a,null,d)
    }
    if(g.traffic)for(const v of g.traffic.cars.values()){
      if(!v.getaway||!(v.driverHP>0))continue
      const car=g.traffic.pose(v),d=dist2(g.p,car.p)
      if(d>far)continue
      let driver=this.drivers.get(v)
      if(!driver){
        driver=driverLook(g.seedInt,v.id)
        this.drivers.set(v,driver)
      }
      if(!g.raids?.actors.has(driver.id))this.present(g,driver,car,d,v.driverHP)
    }
    list.sort((a,b)=>a.d-b.d)
    while(list.length>liveRows){list.pop().seen=false;this.omitted++}
    this.fittings?.humans?.reserve(list)
    for(const e of this.actors.values())if(!e.seen)this.retire(e)
    this.props.begin()
    this.wounds?.begin()
    for(const e of list){
      const {actor:a,car,d,model}=e,lod=d<near?0:d<mid?1:2
      const b=this.bands[model*3+lod]
      if(!b||b.count>=capacity){this.omitted++;continue}
      e.slot??=this.slots.pop()
      const struck=!car&&d<=58**2&&view.settings?.blood!==false&&a.hitAt!=null&&
        e.sampled!==undefined&&e.hit!==(a.remoteHit??a.hitAt)&&g.time-a.hitAt<.65
      const seam=e.missing&&lod<2
      if(struck||seam)this.wounds??=new RaiderWounds(view)
      const capture=struck&&this.wounds.capture(e,this.models[model])
      this.sample(view,e,g.time,lod,g.space)
      if(car){
        m.copy(e.mount)
        m.elements[12]+=car.p[0]-origin[0]
        m.elements[13]+=car.y
        m.elements[14]+=car.p[1]-origin[1]
      }else{
        // Land lengthwise beside the door. The door normal is a.yaw.
        const turn=e.door?e.side*Math.PI/2:0
        m.makeRotationY(Math.PI-a.yaw+turn).setPosition(a.p[0]-origin[0],a.y,a.p[1]-origin[1])
        this.props.show(view,g,e,m,lod===0||g.focus&&lod===1)
        if(n<10&&d<15**2)view.uniforms.soles.value[n++].set(m.elements[12],a.y,m.elements[14],1)
      }
      const i=b.count++
      m.elements[3]=e.slot
      m.elements[11]=e.missing
      b.setMatrixAt(i,m)
      b.geometry.attributes.crossPose.setXY(i,0,0)
      const fitted=this.fittings.show(g,e.body,model,lod,b,i,m,null,null,e.clothes,seam||capture||car||e.door)
      // Preserve the ally cues while individually dyed pieces are queued.
      if(a.role==='medic'||a.role==='leader')
        b.setColorAt(i,a.role==='medic'?this.colour.setRGB(.56,.86,.69):this.colour.setRGB(1.08,.64,.42))
      else b.instanceColor.setXYZ(i,e.palette[0],e.palette[1],e.palette[2])
      if(seam||capture){
        const source=fitted?this.fittings.cache.get(e.body.id).mesh:b
        const body=this.models[model]
        if(seam){
          const {width,data}=body.poses.image,n=width*4
          this.wounds.seams.add(source.geometry,data.subarray(e.slot*n,(e.slot+1)*n),m,e.missing)
        }
        if(capture)this.wounds.strike(view,g,e,source,fitted?0:i,body,capture)
      }
    }
    this.props.end()
    this.wounds?.sync(view,g)
    return n
  }
  sync(view,g,n,peers){
    for(const record of this.routines.values())this.placeRoutine(record,view.origin)
    this.omitted=this.peersOmitted=0
    this.fittings?.begin()
    for(const b of this.bands)b.count=b.fittedCount=0
    const q=view.quality
    const near=[13,19,24][q]**2,mid=[25,42,56][q]**2
    const far=[54,84,118][selectedQuality(view)]**2
    const m=this.frame,origin=view.origin
    // Distant teammates share the healthy skinning palette with raiders.
    // Stable stride and identity survive a quality change or origin shift.
    if(peers)for(const entry of peers){
      const a=entry.sample
      const model=a.outfit==='female-mechanic'?1:a.outfit==='fisherman'?3:0
      const lod=entry.distance<mid?1:2,b=this.bands[model*3+lod]
      if(!b||b.count>=capacity){this.peersOmitted++;continue}
      const s=a.seat
      const frame=a.dead?seat+3:a.vault?climb+clamp(a.vault.progress)*(keys-1):
        s?.phase==='enter'?enter+clamp(s.time)*(keys-1):s?.phase==='exit'?leave+clamp(s.time/.84)*(keys-1):
        s?.phase==='idle'?rest:a.air?seat+1:a.crouch?seat+2:a.speed>.1?entry.phase*frames:
        stride+g.time*.31%1*frames
      m.makeRotationY(Math.PI-a.yaw)
      m.setPosition(a.p[0]-origin[0],a.y,a.p[1]-origin[1])
      if(s?.weight){
        // The authoritative feet stay in the aisle while the pelvis moves
        // back onto the cushion. Match the detailed rig's local axes.
        this.point.set(s.across,s.seat.y-a.y-.46,s.seat.depth*.5-.13-s.depth)
          .multiplyScalar(s.weight).applyMatrix4(m)
        m.setPosition(this.point)
      }
      const e=m.elements,i=b.count++
      e[3]=Math.floor(frame);e[7]=frame-e[3];e[11]=0;e[15]=1
      b.setMatrixAt(i,m);b.setColorAt(i,this.colour.setRGB(.86,1,1))
      const phase=a.kit?.[3]
      const overlay=a.dead||a.air||a.vault||s?0:a.stagger?8:a.reach?6:a.fist?7:
        phase==='toss'?9:phase==='shot'&&a.kit[4]<.15?5:phase==='load'?11:
        phase&&phase!=='idle'&&phase!=='shot'?10:a.focus&&a.kit?4:0
      b.geometry.attributes.crossPose.setXY(i,seat+overlay,!overlay?0:a.crouch?.24:a.speed>.1?.43:.93)
      const peer=entry.look??={equip:{}}
      peer.dna=a.dna
      peer.human=a.human
      peer.humanState=a.humanState
      peer.wardrobe=a.wardrobe
      peer.outfit=a.outfit
      for(let j=0;j<visibleGear.length;j++)peer.equip[visibleGear[j]]=a.wear?.[j]
      const profile=survivorIdentity(peer)
      this.fittings.show(g,a,model,lod,b,i,m,visibleWardrobe(peer,profile.state),profile.traits)
    }
    n=this.encounters(view,g,n,near,mid,far)
    const neighbours=gatheringActors(g),guest=motelGuest(g)
    for(let j=0;j<neighbours.length+(guest?1:0);j++){
      const visitor=neighbours[j]??guest
      const d=dist2(g.p,visitor.p),b=this.bands[(visitor.model??3)+(d<near?0:d<mid?1:2)]
      if(d<far&&b&&b.count<capacity){
        const i=b.count++,t=visitor.arrival
        const frame=t===undefined?stride+g.time*.31%1*frames:t<1?enter+t*(keys-1):rest
        m.makeRotationY(Math.PI-visitor.yaw)
        m.setPosition(visitor.p[0]-origin[0],visitor.y,visitor.p[1]-origin[1])
        const e=m.elements
        e[3]=Math.floor(frame);e[7]=frame-e[3];e[11]=0;e[15]=1
        b.setMatrixAt(i,m);b.setColorAt(i,this.colour.setRGB(1,1,1))
        b.geometry.attributes.crossPose.setXY(i,seat,0)
      }
    }
    for(const b of this.bands){
      b.visible=b.count>b.fittedCount
      if(!b.count)continue
      uploadInstances(b.instanceMatrix,b.count)
      uploadInstances(b.instanceColor,b.count)
      uploadInstances(b.geometry.attributes.crossPose,b.count)
    }
    return n
  }
}
