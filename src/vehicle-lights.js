import {Box3,Euler,Matrix3,Matrix4,Quaternion,Vector3,Vector4} from 'three'
import {M,joint} from './coach/mesh.js'
import {coachPlan} from './coach/plan.js'
import {carRotation} from './driver.js'
import {camper} from './caravan.js'
import {flashesAllowed} from './display-options.js'
import {lampPower} from './vehicle-electrics.js'
import {dippedRange,highRange} from './lamp-field.js'

// One light rig for the driven chassis. Leave parked cars and traffic in
// their existing emissive batch. Absolute lamp centres are in rebased
// world space. Relative spacing and offsets use their own body axes.
export function vehicleLampUniforms(){
  return {
    beams:{value:new Vector4(0,0,0,0)},beamDirection:{value:new Vector3()},beamSide:{value:new Vector4()},
    sideLamp:{value:new Vector4(0,0,0,0)},
    rearLamps:{value:new Vector4(0,0,0,0)},rearFrame:{value:new Matrix3()},rearOrigin:{value:new Vector3()},
    rearPair:{value:new Vector3()},turnFit:{value:new Vector4()},reverseFit:{value:new Vector4()},
    reverseFrame:{value:new Matrix3()},reverseReach:{value:7.29}
  }
}

// Use lens bounds to fit the centre. One curved diffuser can carry
// sixty times as many vertices as its flat partner. Discard work lights
// on the roof or luggage rack when there is a lamp on the nose.
function lenses(pos,indices,front,sidecar){
  const low=new Box3(),high=new Box3(),pt=new Vector3()
  let edge=-Infinity
  const dir=front?1:-1
  for(const i of indices)edge=Math.max(edge,pos[i*3]*dir)
  for(const i of indices){
    pt.fromArray(pos,i*3)
    if(pt.x*dir<edge-.35)continue
    const box=pt.z<(sidecar?.61:0)?low:high
    box.expandByPoint(pt)
  }
  if(!low.isEmpty()&&!high.isEmpty()&&high.min.z-low.max.z>.021){
    const a=low.getCenter(new Vector3()),b=high.getCenter(new Vector3())
    return {center:a.clone().lerp(b,.5),pair:b.sub(a).multiplyScalar(.5)}
  }
  return {center:low.union(high).getCenter(pt),pair:new Vector3()}
}

function offset(lamps,rear){
  const v=lamps.center.clone().sub(rear.center)
  return new Vector4(v.x,v.y,v.z,lamps.pair.z)
}

// A record owns its immutable body, even when a recycled batch slot or
// the same registration later gets a different body. Only the driver's
// first lit frame reads the range. Never retain a vertex array or slot.
const mounts=new WeakMap()
export function lampMounts(p,geometry,start=0,count=geometry?.attributes.position.count||0){
  const head=[],stop=[],turn=[],reverse=[],side=[]
  const a=geometry?.attributes,pos=a?.position.array,mat=a?.surfaceData.array
  for(let i=start,end=start+count;i<end;i++){
    const m=mat[i*2]
    if(m===M.head){
      if(p.sidecar&&pos[i*3+2]>.61)side.push(i)
      else if(pos[i*3]>0)head.push(i)
    }else if(m===M.tail)stop.push(i)
    else if(m===M.reverse)reverse.push(i)
    else if((m===M.left||m===M.right)&&pos[i*3]<0)turn.push(i)
  }
  // Formula and drag bodies have no face lens, but their driving lights
  // still need to function. A streaming frame can lack the entire batch.
  const width=p.cycle?0:p.w*.73
  const front=head.length?lenses(pos,head,true,false):
    {center:new Vector3(p.F+.066,p.cycle?p.barY-.112:p.nose-.145,0),pair:new Vector3(0,0,width)}
  const rear=stop.length?lenses(pos,stop,false,p.sidecar):
    {center:new Vector3(p.R,.68,0),pair:new Vector3(0,0,width)}
  const fork=head.length&&a.jointData.array[head[0]*4+3]===joint.fork
  return {front,rear,marker:side.length?lenses(pos,side,true,false).center:null,
    turn:offset(turn.length?lenses(pos,turn,false,false):rear,rear),
    reverse:offset(reverse.length?lenses(pos,reverse,false,false):rear,rear),
    hub:fork?new Vector3().fromArray(p.hubFront):null,axis:fork?new Vector3().fromArray(p.motion):null}
}

function fitted(record,band){
  let fit=mounts.get(record)
  if(!fit){
    const mesh=band.solid.mesh,slot=mesh.getGeometryRangeAt(record.solid.shape)
    fit=lampMounts(record.p,mesh.geometry,slot.vertexStart,slot.vertexCount)
    mounts.set(record,fit)
  }
  return fit
}

function lampCenter(mesh){
  return new Box3().setFromBufferAttribute(mesh.geometry.attributes.position).getCenter(new Vector3())
}

// TouringFleet shares its lamp geometries across paint jobs. Read the
// same lenses the player sees, including the raised amber strip.
function caravanMounts(model){
  const key=model.brakes.geometry
  let fit=mounts.get(key)
  if(!fit){
    const center=lampCenter(model.brakes),[left,right]=model.blinkers
    const half=(right.position.z-left.position.z)*.5
    const amber=lampCenter(right).sub(center)
    fit={rear:{center,pair:new Vector3(0,0,half)},turn:new Vector4(amber.x,amber.y,amber.z,half)}
    mounts.set(key,fit)
  }
  return fit
}

const lamp=new Vector3(),right=new Vector3(),steer=new Quaternion()
const pose=new Matrix4(),towPose=new Matrix4(),angles=new Euler()

function tailLights(view,g,v,body,fit){
  const u=view.uniforms
  const t=g.driving===v.id&&v.tow&&g.caravans?.[v.tow]
  const model=t&&t.puller===v.id&&view.fleet?.touring?.pool.find(m=>m.id===t.id&&m.body.visible)
  // There are no white lamps on the caravan. The reverse pair stays
  // on the puller, throwing a short wash into the gap to the drawbar.
  if(u.rearLamps.value.w>0){
    const reverse=fit.reverse
    lamp.copy(reverse).add(fit.rear.center).applyMatrix4(body)
    u.reverseFit.value.set(lamp.x,lamp.y,lamp.z,reverse.w)
    u.reverseFrame.value.setFromMatrix4(body).transpose()
    let reach=7.29
    if(model){
      const nose=model.body.position
      const x=lamp.x-nose.x-camper.x*t.u[0],z=lamp.z-nose.z-camper.x*t.u[1]
      reach=Math.max(.58,Math.min(1.87,x*v.u[0]+z*v.u[1]))
    }
    u.reverseReach.value=reach
  }
  if(model){
    const {position,quaternion,scale}=model.body
    body=towPose.compose(position,quaternion,scale)
    fit=caravanMounts(model)
  }
  u.rearFrame.value.setFromMatrix4(body).transpose()
  u.rearOrigin.value.copy(fit.rear.center).applyMatrix4(body)
  u.rearPair.value.copy(fit.rear.pair)
  u.turnFit.value.copy(fit.turn)
}

function seatedPeer(view,g){
  if(!g.passenger||g.dead||g.rideBoard?.exit)return
  // Use the same interpolated body that the cabin and passenger rig
  // receive. An older local copy may be parked several metres away.
  return view.peerView?.rides?.find(v=>v.source===g.passenger)
}

export function writeVehicleLamps(view,g){
  const u=view.uniforms,beam=u.beams.value,tail=u.rearLamps.value
  const v=g.driving?g.vehicles[g.driving]:seatedPeer(view,g)
  beam.w=0
  if(u.sideLamp)u.sideLamp.value.w=0
  if(!v){tail.set(0,0,0,0);return}
  lampPower(v,g.time,tail,!flashesAllowed(view.settings))
  if(!v.headlights&&!tail.lengthSq())return
  const band=view.fleet?.bands?.[0],record=band?.records.get(band.key(v,false))
  const live=record?.active&&record.frame===band.frame
  if(!g.driving&&!live){tail.set(0,0,0,0);return}
  const fit=live?fitted(record,band):lampMounts(coachPlan(v))
  const body=live?record.matrix:pose.makeRotationFromEuler(carRotation(v,angles)).setPosition(
    v.p[0]-view.origin[0],v.y+(v.ride||0),v.p[1]-view.origin[1])
  const {front,hub,axis,marker}=fit
  if(v.headlights){
    const aim=u.beamDirection.value.set(1,v.highBeam?-.018:-.057,0)
    lamp.copy(front.center);right.set(0,0,1)
    // Match coachMotion's fork pivot. A fairing bolted to the frame of
    // a sport bike stays straight when the rider turns the handlebars.
    if(hub&&v.wheelAngle){
      steer.setFromAxisAngle(axis,-v.wheelAngle)
      lamp.sub(hub).applyQuaternion(steer).add(hub)
      aim.applyQuaternion(steer);right.applyQuaternion(steer)
    }
    lamp.applyMatrix4(body)
    aim.transformDirection(body);right.transformDirection(body)
    beam.set(lamp.x,lamp.y,lamp.z,v.highBeam?2:1)
    u.beamSide?.value.set(right.x,right.y,right.z,front.pair.z)
    if(marker&&u.sideLamp){
      // The sidecar mudguard light never shares the steering joint.
      lamp.copy(marker).applyMatrix4(body)
      u.sideLamp.value.set(lamp.x,lamp.y,lamp.z,1)
    }
  }
  if(u.rearOrigin)tailLights(view,g,v,body,fit)
}

// Reuse the local depth pass. Bank it with the beam so the shadow map
// still covers the bright edge of the cone when a bike leans. Avoid
// submitting blocks beyond the actual throw or far outside a single lamp.
export function placeBeamCamera(camera,u){
  const beam=u.beams.value,axis=u.beamDirection.value,side=u.beamSide.value
  const far=(beam.w>1.5?highRange:dippedRange)+1
  const aspect=side.w<.17?1.854:2.14
  if(camera.far!==far||camera.aspect!==aspect){
    camera.far=far;camera.aspect=aspect
    camera.updateProjectionMatrix()
  }
  camera.position.set(beam.x,beam.y,beam.z)
  camera.up.crossVectors(side,axis).normalize()
  camera.lookAt(beam.x+axis.x,beam.y+axis.y,beam.z+axis.z)
  camera.updateMatrixWorld()
}
