import * as T from 'three'
import {add,clamp,dist2,facing,hash,random,TAU} from './geo.js'
import {arms,head,legs,limbs,leftArm,rightArm,leftLeg,rightLeg,trunk} from './injury.js'
import {WoundView,fragmentLimit} from './wound-view.js'

const axes={
  [leftArm]:['LeftArm','LeftForeArm','LeftHand'],[rightArm]:['RightArm','RightForeArm','RightHand'],
  [leftLeg]:['LeftUpLeg','LeftLeg','LeftFoot'],[rightLeg]:['RightUpLeg','RightLeg','RightFoot'],
  [head]:['Head'],[trunk]:['Spine01']
}
const Y=new T.Vector3(0,1,0),m=new T.Matrix4(),q=new T.Quaternion(),spin=new T.Quaternion()
const v=new T.Vector3(),point=new T.Vector3(),offset=new T.Vector3(),tint=new T.Color()
const lifetime=14,reach=58**2

function joint(sk,frame,name){
  const i=sk.bones.findIndex(b=>b.name===name)
  return new T.Vector3().setFromMatrixPosition(m.copy(sk.boneInverses[i]).invert())
    .applyMatrix4(m.fromArray(frame,16*i))
}

// Retain only triangles touching this limb, including the half-edges the
// fragment shader trims. The fitting worker can now evict the original
// coat or change its detail without invalidating the airborne piece.
function cut(source,bit){
  const {index,attributes}=source,regions=attributes.rigJoints
  const vertices=[],remap=new Int32Array(regions.count).fill(-1),indices=[]
  for(let i=0;i<index.count;i+=3){
    if(regions.getW(index.getX(i))!==bit&&regions.getW(index.getX(i+1))!==bit&&
      regions.getW(index.getX(i+2))!==bit)continue
    for(let j=i;j<i+3;j++){
      const k=index.getX(j)
      if(remap[k]<0){remap[k]=vertices.length;vertices.push(k)}
      indices.push(remap[k])
    }
  }
  if(!indices.length)return
  const geometry=new T.BufferGeometry()
  geometry.setIndex(indices)
  for(const [name,attr] of Object.entries(attributes)){
    const n=attr.itemSize
    if(attr.isInstancedBufferAttribute){
      geometry.setAttribute(name,new T.InstancedBufferAttribute(new Float32Array(n),n))
      continue
    }
    const data=new attr.array.constructor(vertices.length*n)
    const stride=attr.isInterleavedBufferAttribute?attr.data.stride:n
    for(let i=0;i<vertices.length;i++){
      const start=vertices[i]*stride+(attr.offset||0)
      for(let j=0;j<n;j++)data[i*n+j]=attr.array[start+j]
    }
    // The copy retains the encoded bits. Preserve their half-float type
    // for both CPU clearance and the borrowed pose in the vertex shader.
    geometry.setAttribute(name,attr.isFloat16BufferAttribute?
      new T.Float16BufferAttribute(data.buffer,n,attr.normalized):new T.BufferAttribute(data,n,attr.normalized))
  }
  return geometry
}

// Measure the lowest point in the landing orientation. A bent elbow,
// heavy cuff or boot sole can be well outside a nominal limb cylinder.
function clearance(geometry,bit,frame,center,orientation){
  const {position:p,rigJoints:j}=geometry.attributes
  let low=0
  for(let i=0;i<j.count;i++){
    if(j.getW(i)!==bit)continue
    point.fromBufferAttribute(p,i).applyMatrix4(m.fromArray(frame,j.getX(i)*16))
    const w=j.getZ(i)
    if(w>.003)point.lerp(v.fromBufferAttribute(p,i).applyMatrix4(m.fromArray(frame,j.getY(i)*16)),w)
    low=Math.min(low,point.sub(center).applyQuaternion(orientation).y)
  }
  return .004-low
}

function release(part){
  part.mesh.removeFromParent()
  part.mesh.geometry.dispose()
  part.mesh.dispose()
}

// Use the existing lit spray, surface stains and skin seam pass. Only the
// impact list is local. Replaying a checkpoint or joining midway through a
// fight does not manufacture another shower or loose set of limbs.
export class RaiderWounds extends WoundView{
  parts=[]
  effects={impacts:[]}
  bloodOn={value:1}
  free=Array.from({length:fragmentLimit},(_,i)=>i)

  reset(){
    for(const part of this.parts)release(part)
    for(const mesh of [this.seams.mesh,this.marks,this.pieces]){
      mesh.removeFromParent()
      mesh.geometry.dispose()
      mesh.material.dispose()
      mesh.dispose?.()
    }
  }

  // Freeze before writing the new pose row. A lost arm should leave from
  // the firing position, not from the follow-up one-handed stance.
  capture(e,model){
    const loss=e.missing&~e.lost
    const sk=model.rig.mesh.skeleton,n=sk.boneMatrices.length
    const frame=model.poses.image.data.slice(e.slot*n,(e.slot+1)*n)
    return {loss,frame}
  }

  strike(view,g,e,source,index,model,capture){
    const a=e.actor,sk=model.rig.mesh.skeleton,frame=capture.frame
    const part=a.hitPart||trunk,names=axes[part]||axes[trunk]
    const anchor=joint(sk,frame,names[1]||names[0])
    if(part===head)anchor.y+=.077
    anchor.applyAxisAngle(Y,Math.PI-a.yaw)
    const event={at:e.hitAt,id:a.id,p:[a.p[0]+anchor.x,a.p[1]+anchor.z],y:a.y+anchor.y,
      base:a.y,seed:hash(a.id,(e.hit*1000)^a.seed),dir:facing(a.hitYaw??a.yaw+Math.PI),
      power:a.hitForce??.7,loss:capture.loss,down:e.dead}
    if(g.space?.water&&g.space.ground){
      this.effects.impacts.push(event)
      if(this.effects.impacts.length>32)this.effects.impacts.shift()
    }
    for(const bit of limbs)if(capture.loss&bit)
      this.separate(view,g,a,source,index,model,frame,event,bit)
  }

  separate(view,g,a,source,index,model,frame,event,bit){
    const geometry=cut(source.geometry,bit)
    if(!geometry)return
    const mesh=new T.InstancedMesh(geometry,source.material,1)
    mesh.layers.mask=source.layers.mask
    mesh.frustumCulled=false
    if(source.instanceColor){
      source.getColorAt(index,tint)
      mesh.setColorAt(0,tint)
    }
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    const r=random(event.seed^bit),sk=model.rig.mesh.skeleton
    const [start,bend,end]=axes[bit].map(name=>joint(sk,frame,name))
    const center=start.clone().lerp(end,.5).lerp(bend,.26)
    const initial=new T.Quaternion().setFromAxisAngle(Y,Math.PI-a.yaw)
    // Lay the plane of a bent knee or crooked elbow along the surface.
    // Nearly straight limbs need a stable perpendicular fallback.
    const along=end.sub(start).normalize(),normal=bend.sub(start).cross(along)
    if(normal.lengthSq()<.0001)normal.set(0,0,1).cross(along)
    if(normal.lengthSq()<.0001)normal.set(1,0,0).cross(along)
    const final=new T.Quaternion().setFromUnitVectors(normal.normalize(),Y)
    final.premultiply(spin.setFromAxisAngle(Y,r(0,TAU)))
    const height=clearance(geometry,bit,frame,center,final)
    const startAt=center.clone().applyQuaternion(initial)
    const base=[a.p[0]+startAt.x,a.p[1]+startAt.z],y=a.y+startAt.y
    const velocity=[r(-.81,.81)+event.dir[0]*(.46+event.power),r(-.81,.81)+event.dir[1]*(.46+event.power)]
    const up=r(.64,1.31)+event.power*(bit&arms?1.3:.71)
    const duration=(up+Math.sqrt(up*up+19.62*Math.max(.02,startAt.y-height)))/9.81
    const stop=g.space?.cast?clamp(g.space.cast(base,y,add(base,velocity,duration),a.y+height,.16)):1
    const ground=g.space?.ground?.(add(base,velocity,stop*duration),a.y)??a.y
    const floor=Math.abs(ground-a.y)<.85?ground:a.y
    // Each pose texture reserves the same small tail. A single global
    // budget bounds draws and keeps it clear of every live or peer row.
    if(!this.free.length)this.retire(0)
    const slot=this.free.pop(),tex=model.poses,row=tex.image.height-1-slot
    tex.image.data.set(frame,row*frame.length)
    if(tex.userData.resident)tex.addUpdateRange(row*frame.length,frame.length)
    tex.needsUpdate=true
    view.scene.add(mesh)
    this.parts.push({mesh,frame,slot,row,bit,at:event.at,base,y,velocity,stop,duration,up,floor,height,
      center,initial,final,axis:along.applyQuaternion(final),roll:r(-2.9,2.9)})
  }

  retire(i){
    const [part]=this.parts.splice(i,1)
    this.free.push(part.slot)
    release(part)
  }

  sync(view,g){
    const bleed=this.bloodOn.value=view.settings?.blood===false?0:1
    const list=this.effects.impacts
    if(!bleed)list.length=0
    while(list.length&&g.time-list[0].at>33)list.shift()
    if(!list.length&&!this.parts.length&&!this.seams.count){
      this.pieces.visible=this.marks.visible=this.seams.mesh.visible=false
      return
    }
    for(let i=this.parts.length-1;i>=0;i--){
      const part=this.parts[i],age=g.time-part.at
      if(!bleed||age<0||age>=lifetime){this.retire(i);continue}
      const {mesh,base,velocity,duration,stop,floor,height,center}=part
      mesh.visible=dist2(base,g.p)<=reach
      if(!mesh.visible)continue
      const t=Math.min(age,duration),f=t/duration,tail=age-t
      const size=clamp((lifetime-age)/1.21)
      const bounce=.064*Math.abs(Math.sin(19*tail))*Math.exp(-6.7*tail)
      const y=part.y+part.up*t+(floor+height-part.y-part.up*duration)*f*f
      const p=add(base,velocity,Math.min(t,stop*duration))
      point.set(p[0]-view.origin[0],y+bounce-height*(1-size),p[1]-view.origin[1])
      q.slerpQuaternions(part.initial,part.final,f)
      q.premultiply(spin.setFromAxisAngle(part.axis,part.roll*Math.sin(Math.PI*f)+bounce))
      point.sub(offset.copy(center).applyQuaternion(q).multiplyScalar(size))
      m.compose(point,q,v.setScalar(size))
      m.elements[3]=part.row
      m.elements[11]=(arms|legs|head|trunk)^part.bit
      mesh.setMatrixAt(0,m)
      mesh.instanceMatrix.needsUpdate=true
      this.seams.add(mesh.geometry,part.frame,m,part.bit)
    }
    super.sync(view,{p:g.p,time:g.time,space:g.space,effects:this.effects,enemies:[]},this)
    if(view.settings?.motion===false)this.pieces.visible=false
  }
}
