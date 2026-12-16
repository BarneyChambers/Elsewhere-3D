import {DynamicDrawUsage,InstancedBufferAttribute} from 'three'
import {series} from './range.js'
import {visiblePaint} from './paint-range.js'
import {uploadInstances} from './instance-upload.js'

// A batch holds up to 400 cars but normally draws just a few parked ones.
// Compare the final packed values, including doors and any changes to the
// order of cars. A word is one float or four packed colour/damage bytes.
const batches=new WeakMap()
function track(attribute){
  const a=attribute.array
  return {attribute,words:new Uint32Array(a.buffer,a.byteOffset,a.byteLength/4),
    stride:attribute.itemSize*a.BYTES_PER_ELEMENT/4,previous:new Uint32Array(0),size:0}
}
export function uploadVehicle(mesh){
  if(!mesh.count)return
  let batch=batches.get(mesh)
  if(!batch){
    batch=[track(mesh.instanceMatrix)]
    if(mesh.instanceColor)batch.push(track(mesh.instanceColor))
    for(const a of Object.values(mesh.geometry.attributes))if(a.isInstancedBufferAttribute)batch.push(track(a))
    batches.set(mesh,batch)
  }
  for(const entry of batch){
    const {words,stride,attribute}=entry,n=mesh.count*stride
    let copy=entry.previous,i=0
    if(n===entry.size){
      while(i<n&&copy[i]===words[i])i++
      if(i===n)continue
    }
    if(n>copy.length)copy=entry.previous=new Uint32Array(Math.min(words.length,Math.max(n,copy.length*2)))
    for(;i<n;i++)copy[i]=words[i]
    entry.size=n
    // A prior draw may have been skipped. Always submit the whole active
    // prefix of this changed attribute, including any unconsumed edits.
    uploadInstances(attribute,mesh.count)
  }
}

// No per-model buffers or materials. Two vectors carry body dimensions
// for the close mesh, the simplified shell and the moving fittings.
// Only the detailed shell needs the second colour and pattern number.
export function installStyle(geo,capacity,paint=false){
  const add=(name,data,normalized=false)=>{
    const attr=new InstancedBufferAttribute(data,4,normalized)
    attr.setUsage(DynamicDrawUsage)
    geo.setAttribute(name,attr)
  }
  add('bodyEnds',new Float32Array(capacity*4))
  add('bodyRoof',new Float32Array(capacity*4))
  if(paint)add('coachAccent',new Uint8Array(capacity*4),true)
}
export function setStyle(mesh,i,v){
  const {bodyEnds,bodyRoof,coachAccent}=mesh.geometry.attributes
  if(!bodyRoof)return
  const a=series(v).shape
  if(a){
    bodyEnds.setXYZW(i,a[0],a[1],a[2],a[3])
    bodyRoof.setXYZW(i,a[4],a[5],a[6],a[7])
  }
  if(!coachAccent)return
  const coat=visiblePaint(v),k=i*4,bytes=coachAccent.array
  if(coat){
    bytes[k]=coat.trim>>16
    bytes[k+1]=coat.trim>>8
    bytes[k+2]=coat.trim
    bytes[k+3]=coat.mask
  }else bytes[k+3]=0
}
