import {BufferAttribute,BufferGeometry,Vector3 as V} from 'three'
import {clamp} from './geo.js'
import {palmSocket} from './grip.js'

const smooth=x=>clamp(x)**2*(3-2*clamp(x))
// Rest-space dimensions differ between the two scanned hands on each rig.
// x normalises wrist-to-tip length, y and z recenter the palm. The last
// four numbers describe the dividing plane between thumb and fingers.
const hands={
  hiker:[[.79,.853],-.007,[-.008,.001],[.95,.08,.138,.056]],
  'female-mechanic':[[1,1.08],-.01,[-.009,-.003],[.89,-.128,.103,.037]],
  fisherman:[[.79,.824],.012,[-.021,-.011],[.95,0,0,.042]]
}

// The rigs have no finger joints. Bake one shared morph per outfit, curling
// the four fingers and folding the thumb independently across the palm.
// Two packed attributes keep all per-frame deformation on the GPU.
export function fistShape(mesh,name){
  const geo=mesh.geometry
  if(geo.attributes.fistDelta)return
  const {position,skinIndex,skinWeight}=geo.attributes
  const {bones,boneInverses}=mesh.skeleton
  const [scale,y0,z0,[slope,tilt,origin,cut]]=hands[name]
  const delta=new BufferAttribute(new Int16Array(position.count*3),3,true)
  const mask=new BufferAttribute(new Int8Array(position.count*4),4,true)
  const closed=new BufferAttribute(new Float32Array(position.count*3),3)
  const p=new V(),d=new V()
  for(let i=0;i<position.count;i++)closed.copyAt(i,position)
  for(const [j,side] of [1,-1].entries()){
    const id=bones.findIndex(b=>b.name===(side>0?'LeftHand':'RightHand'))
    const wrist=new V().setFromMatrixPosition(boneInverses[id].clone().invert())
    const {a,b,c}=palmSocket(name,-side)
    c.multiplyScalar(side)
    for(let i=0;i<position.count;i++){
      if(skinIndex.getX(i)!==id)continue
      p.fromBufferAttribute(position,i).sub(wrist)
      const u=p.dot(a),v=p.dot(b),depth=p.dot(c)
      const w=smooth((u-.025)/.056)*smooth((skinWeight.getX(i)-.53)/.368)
      if(!w)continue
      const x=u*scale[j],y=(v-y0)*.82,z=(depth-z0[j])*.82
      const base=.084-Math.max(0,-y)*.32
      const turn=clamp((x-base)/.032,0,3.78)
      const fx=Math.min(x,base)+(.032-z)*Math.sin(turn)
      const fy=y*.89,fz=.032-(.032-z)*Math.cos(turn)
      const fold=smooth((x-.056)/.066)
      const tx=x+(.074+(x-.078)*.27+(y-.05)*.52-x)*fold
      const ty=y+(.053-(x-.074)*.665+(y-.052)*.391-y)*fold
      const tz=z*.85+.052*fold
      const thumb=smooth((v+depth*slope+tilt*(u-origin)-cut)/.017)*
        (name==='fisherman'?1-smooth((u-.173)/.039):1)
      d.copy(a).multiplyScalar(fx+(tx-fx)*thumb).addScaledVector(b,fy+(ty-fy)*thumb)
        .addScaledVector(c,fz+(tz-fz)*thumb).sub(p).multiplyScalar(w)
      delta.setXYZ(i,d.x,d.y,d.z)
      const point=p.add(wrist).add(d)
      closed.setXYZ(i,point.x,point.y,point.z)
      mask.setW(i,1)
    }
  }
  const temp=new BufferGeometry().setAttribute('position',closed).setIndex(geo.index)
  temp.computeVertexNormals()
  for(let i=0;i<position.count;i++)if(mask.getW(i)){
    d.fromBufferAttribute(temp.attributes.normal,i)
    mask.setXYZ(i,d.x,d.y,d.z)
  }
  temp.dispose()
  geo.setAttribute('fistDelta',delta)
  geo.setAttribute('fistNormal',mask)
}
