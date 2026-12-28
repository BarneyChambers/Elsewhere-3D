import {Matrix4,Quaternion as Q,Vector3 as V} from 'three'
import {parts} from './ragdoll.js'
import {stepMatrix} from './infected-footwork.js'

// Offset to the centre of the head and the contact patch of the hand,
// measured from the four rest meshes (including hair and the hard hat).
export const headContact=[[.119,.077],[.119,-.016],[.137,.119],[.108,.025]]
const palm=[[.044,-.159,.012],[.047,-.146,.023],[.046,-.18,.067],[.045,-.167,.019]]
const offsets={Spine02:[0,.33],Spine01:[1,.66],LeftShoulder:[1],RightShoulder:[1],
  neck:[1,.79],head_end:[2],headfront:[2]}
const frame=new Matrix4(),pivot=new Matrix4(),lean=new Matrix4(),axis=new V(),up=new V(),depth=new V(),v=new V()
function basis(p,left,right,q){
  axis.subVectors(p[left],p[right]).normalize()
  up.subVectors(p[1],p[0]).normalize()
  depth.crossVectors(axis,up).normalize()
  up.crossVectors(depth,axis).normalize()
  return q.setFromRotationMatrix(frame.makeBasis(axis,up,depth)).normalize()
}
function swing(from,a,b,to,parent,out){
  axis.subVectors(from[b],from[a]).normalize().applyQuaternion(parent)
  up.subVectors(to[b],to[a]).normalize()
  out.setFromUnitVectors(axis,up).multiply(parent).normalize()
}
function rigLayout(rig){
  const sk=rig.mesh.skeleton
  const joints=sk.bones.map((b,i)=>{
    const [anchor,mix]=offsets[b.name]||[parts.indexOf(b.name)]
    if(anchor<0)throw Error('Unsupported crowd joint '+b.name)
    return {name:b.name,anchor,mix,bind:new V().setFromMatrixPosition(sk.boneInverses[i].clone().invert())}
  })
  const lookup=parts.map(n=>joints.findIndex(b=>b.name===n.replace('Palm','Hand')))
  return {joints,lookup}
}
export class RagdollAtlas{
  constructor(texture,rigs,rows,blends,additional=0){
    this.texture=texture;this.rows=rows;this.blends=blends
    this.rigs=rigs.map(rigLayout)
    this.start=rows*rigs.length+additional
    this.stride=this.rigs[0].joints.length*16
    this.slots=Array.from({length:texture.image.data.length/this.stride-this.start},()=>({}))
    this.local=parts.map(()=>new V())
    this.turns=parts.map(()=>new Q())
    this.rot=new Q();this.mix=new Q()
    this.count=0
    texture.onUpdate=()=>{this.uploaded=true}
  }
  // Only sampled at impact, from this instance's actual last rendered frame.
  capture(z,idle=false,fixedRow,resume){
    const model=(z.model-1)%this.rigs.length,layout=this.rigs[model]
    let track=!idle&&this.blends.get(z)
    if(resume&&resume[0]===this.rows&&resume[1]===this.start){
      // Re-sample the exact baked rows that supplied limb twist at impact.
      // An older pose bank falls back to idle, never to a live texture row.
      const [,,last,fraction,from,fromFraction,blend]=resume
      const extra=this.start/this.rigs.length-this.rows
      const valid=row=>Math.floor(row/this.rows)===model||
        extra>0&&Math.floor((row-this.rows*this.rigs.length)/extra)===model
      if(valid(last)&&valid(from))track={last,fraction,from,fromFraction,blend}
    }
    const row=fixedRow??track?.last??model*this.rows
    const data=this.texture.image.data
    const root=stepMatrix(track,z,pivot,lean)
    const bones=layout.joints.map(({bind},i)=>{
      const matrix=frame.fromArray(data,row*this.stride+16*i)
      if(track?.fraction||track?.blend){
        for(let k=0;k<16;k++){
          const ix=16*i+k
          const a=matrix.elements[k]
          const b=a+(data[(row+1)*this.stride+ix]-a)*track.fraction
          const source=track.from*this.stride+ix
          const before=data[source],f=track.fromFraction||0
          const old=f?before+(data[source+this.stride]-before)*f:before
          matrix.elements[k]=b+(old-b)*track.blend
        }
      }
      return {point:bind.clone().applyMatrix4(matrix),rotation:new Q().setFromRotationMatrix(matrix).normalize()}
    })
    const points=layout.lookup.map((id,i)=>{
      const bone=bones[id],p=bone.point.clone()
      if(i===2)p.add(v.set(0,...headContact[model]).applyQuaternion(bone.rotation))
      if(i===14||i===18){
        v.fromArray(palm[model])
        if(i===18)v.x*=-1
        p.add(v.applyQuaternion(bone.rotation))
      }
      return p
    })
    const sample=track?[this.rows,this.start,row,track.fraction||0,track.blend?track.from:row,
      track.blend?track.fromFraction||0:0,track.blend||0]:null
    // Contacts follow the displayed root. Keep skin twist in baked space
    // so a resumed body can reproduce the reference from the same rows.
    const stairs=track?.steps
    let contacts=points
    if(root||stairs){
      contacts=points.map(p=>p.clone())
      if(stairs)for(let i=3;i<=10;i++){
        const j=layout.lookup[i]
        contacts[i].copy(layout.joints[j].bind).applyMatrix4(frame.fromArray(stairs.frame,j*16))
      }
      if(root)for(const point of contacts)point.applyMatrix4(root)
    }
    return {points:contacts,reference:points,bones,layout,sample,
      hips:basis(points,3,7,new Q()).invert(),chest:basis(points,11,15,new Q()).invert()}
  }
  // Keep a detached part in its exact last pose, including the subframe
  // and cross-fade. Copy the palette once before a live row can be reused.
  freeze(z,dest){
    const track=this.blends.get(z),model=(z.model-1)%this.rigs.length
    const row=track?.live>=0?track.live:track?.last??model*this.rows
    const {stride}=this,data=this.texture.image.data
    const sample=dest||new Float32Array(stride)
    sample.set(data.subarray(row*stride,(row+1)*stride))
    if(track&&!(track.live>=0)){
      for(let i=0;i<stride;i++){
        if(track.fraction)sample[i]+=(data[(row+1)*stride+i]-sample[i])*track.fraction
        if(track.blend){
          const index=track.from*stride+i
          let old=data[index]
          if(track.fromFraction)old+=(data[index+stride]-old)*track.fromFraction
          sample[i]+=(old-sample[i])*track.blend
        }
      }
    }
    // Seam rendering supplies the instance matrix. A detached piece
    // carries only the actor transform, so include the planted pivot.
    const root=!dest&&(!(track?.live>=0)||track.steps)&&stepMatrix(track,z,pivot,lean)
    if(root)for(let i=0;i<stride;i+=16)frame.fromArray(sample,i).premultiply(root).toArray(sample,i)
    return sample
  }
  writeFrozen(frame,revision){
    if(this.count>=this.slots.length){this.omitted=(this.omitted||0)+1;return -1}
    const slot=this.slots[this.count],row=this.start+this.count++
    if(slot.body!==frame||slot.revision!==revision){
      slot.body=frame;slot.revision=revision
      this.texture.image.data.set(frame,row*this.stride)
      if(this.uploaded)this.texture.addUpdateRange(row*this.stride,this.stride)
    }
    return row
  }
  // Convert joint motion back to skin matrices relative to the actor's
  // floating origin. Transport twist down each limb from the parent bone.
  write(z){
    if(this.count>=this.slots.length){this.omitted=(this.omitted||0)+1;return -1}
    const body=z.ragdoll,slot=this.slots[this.count],row=this.start+this.count++
    if(slot.body===body&&slot.revision===body.rev)return row
    const source=body.source??=this.capture(z,true,undefined,body.recordedPose)
    const {local,texture,stride}=this
    for(let i=0;i<local.length;i++){
      local[i].subVectors(body.joints[i],body.origin).applyQuaternion(body.inverse).multiplyScalar(1/body.scale)
    }
    this.storePose(source,local,row)
    slot.body=body;slot.revision=body.rev
    if(this.uploaded)texture.addUpdateRange(row*stride,stride)
    return row
  }
  storePose(source,local,row){
    const {reference:p,bones,layout}=source
    const {turns,rot,mix,texture,stride}=this
    basis(local,3,7,turns[0]).multiply(source.hips)
    basis(local,11,15,turns[1]).multiply(source.chest)
    swing(p,1,2,local,turns[1],turns[2])
    for(const first of [3,7,11,15]){
      let parent=turns[first<11?0:1]
      for(let i=first;i<first+3;i++){
        swing(p,i,i+1,local,parent,turns[i])
        parent=turns[i]
      }
      turns[first+3].copy(parent)
    }
    const start=row*stride
    for(let i=0;i<bones.length;i++){
      const joint=layout.joints[i],j=joint.anchor
      const delta=joint.mix?mix.copy(turns[0]).slerp(turns[1],joint.mix):turns[j]
      rot.multiplyQuaternions(delta,bones[i].rotation)
      v.subVectors(bones[i].point,p[j]).applyQuaternion(delta).add(local[j])
      v.sub(axis.copy(joint.bind).applyQuaternion(rot))
      frame.makeRotationFromQuaternion(rot).setPosition(v).toArray(texture.image.data,start+i*16)
    }
  }
  flush(){
    if(this.texture.updateRanges.length)this.texture.needsUpdate=true
    for(let i=this.count;i<this.lastCount;i++)this.slots[i].body=null
    this.lastCount=this.count
    this.count=0
  }
}
