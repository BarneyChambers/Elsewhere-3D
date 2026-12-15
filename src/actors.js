import * as THREE from 'three'
import {STRIDE,batchSphere} from './mesh.js'

// View of a transferred tile batch. Keep all static vertex data in one GPU buffer.
export function geometry(batch){
  const geo=new THREE.BufferGeometry()
  const data=new THREE.InterleavedBuffer(batch.data,STRIDE)
  for(const [name,length,start] of [['position',3,0],['normal',3,3],['uv',2,6],['surfaceData',2,8]])
    geo.setAttribute(name,new THREE.InterleavedBufferAttribute(data,length,start))
  geo.setIndex(new THREE.BufferAttribute(batch.indices,1))
  const [x,y,z,r]=batch.sphere??batchSphere(batch.data)
  geo.boundingSphere=new THREE.Sphere(new THREE.Vector3(x,y,z),r)
  return geo
}

