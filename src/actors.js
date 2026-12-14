import * as THREE from 'three'
import {STRIDE} from './mesh.js'

// View of a transferred tile batch. Keep all static vertex data in one GPU buffer.
export function geometry(batch){
  const geo=new THREE.BufferGeometry()
  const data=new THREE.InterleavedBuffer(batch.data,STRIDE)
  for(const [name,length,start] of [['position',3,0],['normal',3,3],['uv',2,6],['surfaceData',2,8]])
    geo.setAttribute(name,new THREE.InterleavedBufferAttribute(data,length,start))
  geo.setIndex(new THREE.BufferAttribute(batch.indices,1))
  geo.computeBoundingSphere()
  return geo
}

