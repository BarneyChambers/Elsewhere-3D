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
// Joint centres from the species' bind poses. The fox has three extra
// tail bones before its rear legs. The two flying rigs have no hooves.
const rigs={
  'dairy-cow':cow,sheep,
  pig:{centre:.52,shift:.15,neck:[0,.52,.51],head:[0,.51,.71],width:.16,
    front:[.44,.45,.21,.42],rear:[.46,-.43,.21,-.52],duration:.84},
  'roe-deer':{centre:.6,shift:.14,neck:[0,.66,.31],head:[0,.91,.48],width:.083,
    front:[.54,.28,.24,.26],rear:[.56,-.28,.27,-.35],duration:.84},
  reindeer:{centre:.8,shift:.17,neck:[0,.83,.43],head:[0,1.03,.64],width:.145,
    front:[.74,.36,.34,.3],rear:[.76,-.37,.36,-.46],duration:.96},
  moose:{centre:1.46,shift:.31,neck:[0,1.63,.72],head:[0,1.73,1.12],width:.25,
    front:[1.34,.62,.64,.53],rear:[1.35,-.64,.68,-.78],duration:1.13},
  'red-fox':{centre:.32,shift:.079,neck:[0,.35,.21],head:[0,.45,.3],width:.061,
    front:[.31,.19,.13,.15],rear:[.31,-.19,.13,-.25],duration:.61,bones:32},
  'mountain-hare':{centre:.16,shift:.04,neck:[0,.26,.1],head:[0,.32,.16],width:.053,
    front:[.18,.11,.06,.09],rear:[.14,.01,.04,-.06],duration:.49},
  'hooded-crow':{centre:.13,shift:.035,duration:.42,bones:21},
  bat:{centre:.01,shift:.01,duration:.36,bones:9}
}

function key(rest,t,side,vertices,rig){
  // Fold the front knees before the hips give way. The weight then rolls
  // onto the shoulder. The head and far hooves settle a little later.
  const k=ease((t-.07)/.54),lag=ease((t-.36)/.51)
  const bounce=Math.max(0,t-.58)
  const roll=side*(1.56*k+.118*Math.sin(18*bounce)*Math.exp(-6*bounce))
  const body=hinge([0,rig.centre,0],.11*Math.sin(Math.PI*ease(t/.63)),0,roll)
  body.elements[12]-=side*rig.shift*k
  const pose=rest.map(m=>body.clone().multiply(m))
  if(rig.neck){
    const neck=hinge(rig.neck,.39*lag,-side*.22*lag,-.12*k)
    const head=neck.clone().multiply(hinge(rig.head,.38*lag,-.2*side*lag))
    for(let j=4;j<=9;j++)pose[j]=body.clone().multiply(j<6?neck:head).multiply(rest[j])
  }
  for(const j of !rig.front?[]:rig.bones===32?[11,16,24,28]:[11,16,21,25]){
    const front=j<20,right=j===11||j===rest.length-8,near=right===(side<0)
    const dx=right?rig.width:-rig.width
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
export const animalFalls=(model,kind)=>falls(model,rigs[kind])
function falls({clips,meshes,poses},rig){
  const image=poses.image,n=image.width/4
  if(n!==(rig.bones||29)||clips.fallLeft)return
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
