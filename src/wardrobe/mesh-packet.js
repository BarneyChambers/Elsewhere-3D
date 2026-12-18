import {BufferGeometry,BufferAttribute,Matrix4,Sphere,Vector3} from 'three'

// Only the bind pose is needed to cut cloth. Never send an animated
// skeleton, game object, scene, material or texture to a fitting worker.
export function bindPose(sk){
  return sk.bones.map(({name},i)=>[name,sk.boneInverses[i].toArray()])
}

export function skeleton(pose){
  return {
    bones:pose.map(([name])=>({name})),
    boneInverses:pose.map(([,matrix])=>new Matrix4().fromArray(matrix))
  }
}

// These arrays are transferred once, retaining integer formats and
// normalisation flags. The main thread owns their storage after receipt.
export function encodeGeometry(geo){
  const attributes=Object.entries(geo.attributes).map(([name,a])=>[name,a.array,a.itemSize,a.normalized])
  const indices=geo.index.array
  const {center,radius}=geo.boundingSphere
  const data={attributes,indices,center:center.toArray(),radius}
  return {data,transfer:[indices.buffer,...attributes.map(([,array])=>array.buffer)]}
}

export function decodeGeometry({attributes,indices,center,radius}){
  const geo=new BufferGeometry()
  for(const [name,array,size,normalized] of attributes)
    geo.setAttribute(name,new BufferAttribute(array,size,normalized))
  geo.setIndex(new BufferAttribute(indices,1))
  geo.boundingSphere=new Sphere(new Vector3().fromArray(center),radius)
  return geo
}
