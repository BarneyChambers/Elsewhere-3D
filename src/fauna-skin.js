import {DataUtils,Euler,Quaternion,Ray,Vector3} from 'three'

// Share the animation clock with the vertex shader. Only resolve a skin
// on an interaction event, after a cheap whole-animal bounds test.
export function animalFrame(clip,age){
  if(clip.once)return clip.start+Math.min(clip.frames-.001,age*clip.frames/clip.duration)
  return clip.start+age%clip.duration*clip.frames/clip.duration
}

// A single scratch palette per species. The underlying rig, indices and
// half-float clips already belong to the renderer. No second animation set
// and no scene objects, GPU readback or per-frame skeletal work.
export function skinDepth({meshes,poses,clips}){
  const {position,rigJoints}=meshes[0].attributes
  const stride=poses.image.width*4,palette=new Float32Array(stride)
  const vertices=new Float32Array(position.count*3)
  const ray=new Ray(),rot=new Quaternion(),euler=new Euler()
  const a=new Vector3(),b=new Vector3(),c=new Vector3(),hit=new Vector3()
  const half=DataUtils.fromHalfFloat
  function skin(i){
    const x=position.getX(i),y=position.getY(i),z=position.getZ(i)
    const l=rigJoints.getX(i)*16,r=rigJoints.getY(i)*16,w=rigJoints.getZ(i)
    for(let j=0;j<3;j++){
      const u=l+j,v=r+j
      const first=palette[u]*x+palette[u+4]*y+palette[u+8]*z+palette[u+12]
      const second=palette[v]*x+palette[v+4]*y+palette[v+8]*z+palette[v+12]
      vertices[3*i+j]=first+(second-first)*w
    }
  }
  return (animal,aim,detail=0)=>{
    const {yaw,p,y,size,bank,pitch,action,phase,blend,previous}=animal
    rot.setFromEuler(euler.set(-pitch,Math.PI-yaw,bank,'YXZ')).invert()
    ray.origin.set(aim.p[0]-p[0],aim.y-y,aim.p[1]-p[1]).applyQuaternion(rot).divideScalar(size)
    ray.direction.fromArray(aim.axis).applyQuaternion(rot)
    const frame=animalFrame(clips[action],phase),start=Math.floor(frame),t=frame-start
    const other=clips[animal.last],cross=other&&blend>.001?Math.round(animalFrame(other,previous))*stride:-1
    const data=poses.image.data
    for(let j=0,k=start*stride;j<stride;j++,k++){
      let m=half(data[k])
      if(t>.001)m+=(half(data[k+stride])-m)*t
      if(cross>=0)m+=(half(data[cross+j])-m)*blend
      palette[j]=m
    }
    for(let i=0;i<position.count;i++)skin(i)
    const ix=meshes[detail].index.array
    let d2=Infinity
    for(let i=0;i<ix.length;i+=3){
      a.fromArray(vertices,3*ix[i]);b.fromArray(vertices,3*ix[i+1]);c.fromArray(vertices,3*ix[i+2])
      if(ray.intersectTriangle(a,b,c,false,hit))d2=Math.min(d2,hit.distanceToSquared(ray.origin))
    }
    return Math.sqrt(d2)*size
  }
}
