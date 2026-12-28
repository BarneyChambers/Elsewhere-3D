import {Matrix4,Quaternion,Vector3} from 'three'

// The offline crowd pack omits the object tree. Recover the same anatomical
// hierarchy from bone names, independent of the four bind poses.
const parent={Hips:null,Spine02:'Hips',Spine01:'Spine02',Spine:'Spine01',neck:'Spine',Head:'neck',
  head_end:'Head',headfront:'Head'}
for(const side of ['Left','Right']){
  let previous='Hips'
  for(const name of ['UpLeg','Leg','Foot','ToeBase']){
    parent[side+name]=previous
    previous=side+name
  }
  previous='Spine'
  for(const name of ['Shoulder','Arm','ForeArm','Hand']){
    parent[side+name]=previous
    previous=side+name
  }
}

// Decode one phase of the already sampled animation, including the live
// ragdoll and stair rows. Do not run an AnimationMixer per nearby character.
// The shader uses linear matrix interpolation and the same second-row fade.
export class CrowdPose{
  constructor(skeleton,contact){
    if(contact){
      this.contact=new Vector3(0,...contact)
      this.headTarget=new Vector3()
      this.contactRotation=new Quaternion()
    }
    this.boneInverses=skeleton.boneInverses
    this.byName=new Map()
    this.bones=skeleton.bones.map(({name},index)=>{
      const node={name,position:new Vector3(),quaternion:new Quaternion(),world:new Vector3(),
        turn:new Quaternion(),inverse:new Quaternion(),bind:this.boneInverses[index].clone().invert()}
      this.byName.set(name,node)
      return node
    })
    for(const bone of this.bones){
      bone.parent=this.getBoneByName(parent[bone.name])
      if(bone.name!=='Hips'&&!bone.parent)throw Error('Unknown crowd joint '+bone.name)
    }
    this.stride=this.bones.length*16
    this.matrix=new Matrix4()
  }
  getBoneByName(name){
    return this.byName.get(name)
  }
  sample(data,row,fraction,previous,blend){
    const stride=this.stride,p=Math.floor(previous),sub=previous-p
    const t=fraction>.001?fraction:0,weight=blend>.001?blend:0,f=sub>.001?sub:0
    if(!Number.isInteger(row)||row<0||(row+(t?2:1))*stride>data.length||
        weight&&(!Number.isFinite(p)||p<0||(p+(f?2:1))*stride>data.length))return false
    const m=this.matrix,e=m.elements
    for(let i=0;i<this.bones.length;i++){
      const b=this.bones[i],at=row*stride+i*16,from=p*stride+i*16
      m.fromArray(data,at)
      if(t||weight)for(let c=0;c<16;c++){
        if(t)e[c]+=(data[at+stride+c]-e[c])*t
        if(weight){
          const old=data[from+c]
          const prior=f?old+(data[from+stride+c]-old)*f:old
          e[c]+=(prior-e[c])*weight
        }
      }
      // Palette rows transform bind-space vertices. Undo the inverse bind
      // before deriving local bone offsets for the adaptive skeleton.
      if(b.name==='Head'&&this.contact)
        this.headTarget.copy(this.contact).applyQuaternion(this.contactRotation.setFromRotationMatrix(m).normalize())
      m.multiply(b.bind)
      b.world.setFromMatrixPosition(m)
      if(b.name==='Head'&&this.contact)this.headTarget.add(b.world)
      b.turn.setFromRotationMatrix(m).normalize()
      b.inverse.copy(b.turn).invert()
    }
    for(const b of this.bones){
      if(b.parent){
        b.position.subVectors(b.world,b.parent.world).applyQuaternion(b.parent.inverse)
        b.quaternion.multiplyQuaternions(b.parent.inverse,b.turn)
      }else{
        b.position.copy(b.world)
        b.quaternion.copy(b.turn)
      }
    }
    return true
  }
}

// The instance matrix has four non-affine fields used by the crowd shader.
// Scene graph nodes need an affine matrix, even when the source pose row is 0.
export function crowdTransform(target,source){
  target.copy(source)
  const e=target.elements
  e[3]=e[7]=e[11]=0
  e[15]=1
  return target
}
