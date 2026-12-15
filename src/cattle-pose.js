import {Matrix4,DataUtils} from 'three'
import {clamp} from './geo.js'

function ease(t){
  const x=clamp(t)
  return x*x*(3-2*x)
}
function hinge(pivot,x,y=0,z=0){
  const [u,v,w]=pivot
  return new Matrix4().makeTranslation(u,v,w).multiply(new Matrix4().makeRotationZ(z))
    .multiply(new Matrix4().makeRotationY(y)).multiply(new Matrix4().makeRotationX(x))
    .multiply(new Matrix4().makeTranslation(-u,-v,-w))
}
// Sample the visible hull once per key, since the joint touching the ground
// changes from hoof to knee to flank. No per-animal skinning on the CPU.
function floor(matrices,vertices){
  let bottom=Infinity
  for(let i=0;i<vertices.length;i+=6){
    const a=matrices[vertices[i+3]].elements,b=matrices[vertices[i+4]].elements
    const x=vertices[i],y=vertices[i+1],z=vertices[i+2],w=vertices[i+5]
    const h=(a[1]*x+a[5]*y+a[9]*z+a[13])*(1-w)+(b[1]*x+b[5]*y+b[9]*z+b[13])*w
    if(h<bottom)bottom=h
  }
  return bottom
}

// Both pasture skins use the same joint order. Their proportions and
// ground contact times differ, particularly around the neck and knees.
const cow={centre:1.02,shift:.22,neck:[0,1.19,.58],head:[0,1.27,1.06],width:.2,
  front:[.94,.64,.45,.58],rear:[.9,-.59,.51,-.75],duration:1.04}
const sheep={centre:.556,shift:.124,neck:[0,.622,.281],head:[0,.718,.504],width:.092,
  front:[.441,.255,.19,.226],rear:[.434,-.287,.245,-.375],duration:.81}

function key(rest,t,side,vertices,rig){
  // Fold the front knees before the hips give way. The weight then rolls
  // onto the shoulder. The head and far hooves settle a little later.
  const k=ease((t-.07)/.54),lag=ease((t-.36)/.51)
  const bounce=Math.max(0,t-.58)
  const roll=side*(1.56*k+.118*Math.sin(18*bounce)*Math.exp(-6*bounce))
  const body=hinge([0,rig.centre,0],.11*Math.sin(Math.PI*ease(t/.63)),0,roll)
  body.elements[12]-=side*rig.shift*k
  const pose=rest.map(m=>body.clone().multiply(m))
  const neck=hinge(rig.neck,.39*lag,-side*.22*lag,-.12*k)
  const head=neck.clone().multiply(hinge(rig.head,.38*lag,-.2*side*lag))
  for(let j=4;j<=9;j++)pose[j]=body.clone().multiply(j<6?neck:head).multiply(rest[j])
  for(const j of [11,16,21,25]){
    const front=j<20,near=(j===11||j===21)===(side<0)
    const dx=(j===11||j===21)?rig.width:-rig.width
    const [hipY,hipZ,kneeY,kneeZ]=front?rig.front:rig.rear
    const a=ease((t-(front?0:.088)-(near?0:.075))/(front?.47:.55))
    const bend=a*(near?1:.65)-lag*(near?.14:.37)
    const upper=hinge([dx,hipY,hipZ],(front?-.73:.65)*bend)
    const lower=hinge([dx,kneeY,kneeZ],(front?1.54:-1.29)*bend)
    const leg=body.clone().multiply(upper)
    for(let n=j;n<j+4;n++){
      if(n===j+2)leg.multiply(lower)
      pose[n]=leg.clone().multiply(rest[n])
    }
  }
  const shift=floor(pose,vertices)
  const lift=.045*Math.max(0,Math.sin(18*bounce))*Math.exp(-7*bounce)
  for(const m of pose)m.elements[13]+=lift-shift
  return pose
}

// Extend the shared atlas at load time. The two non-looping clips need no
// new draws and work with both levels of detail and the shadow material.
export const cowFalls=model=>falls(model,cow)
export const sheepFalls=model=>falls(model,sheep)
function falls({clips,meshes,poses},rig){
  const image=poses.image,n=image.width/4
  if(n!==29||clips.fallLeft)return
  const {position,rigJoints}=meshes[0].attributes
  const verts=new Float32Array(position.count*6)
  for(let i=0;i<position.count;i++){
    verts[i*6]=position.getX(i);verts[i*6+1]=position.getY(i);verts[i*6+2]=position.getZ(i)
    verts[i*6+3]=rigJoints.getX(i);verts[i*6+4]=rigJoints.getY(i);verts[i*6+5]=rigJoints.getZ(i)
  }
  const duration=rig.duration,frames=Math.round(24*duration),matrixSize=n*16
  const rest=Array.from({length:n},(_,i)=>new Matrix4().fromArray(
    Array.from(image.data.subarray(i*16,i*16+16),DataUtils.fromHalfFloat)))
  const data=new Uint16Array(image.data.length+2*(frames+1)*matrixSize)
  data.set(image.data)
  let offset=image.data.length
  for(const side of [1,-1]){
    clips[side>0?'fallLeft':'fallRight']={start:offset/matrixSize,frames,duration,once:true}
    for(let i=0;i<=frames;i++){
      const matrices=key(rest,i/frames*1.04,side,verts,rig)
      for(const m of matrices)for(const a of m.elements)data[offset++]=DataUtils.toHalfFloat(a)
    }
  }
  poses.image={data,width:image.width,height:offset/matrixSize}
  poses.needsUpdate=true
}
