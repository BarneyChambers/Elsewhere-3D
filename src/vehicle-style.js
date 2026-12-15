import {DynamicDrawUsage,InstancedBufferAttribute} from 'three'
import {series} from './range.js'
import {visiblePaint} from './paint-range.js'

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
  if(i===0)bodyEnds.needsUpdate=bodyRoof.needsUpdate=true
  if(!coachAccent)return
  const coat=visiblePaint(v),k=i*4,bytes=coachAccent.array
  if(coat){
    bytes[k]=coat.trim>>16
    bytes[k+1]=coat.trim>>8
    bytes[k+2]=coat.trim
    bytes[k+3]=coat.mask
  }else bytes[k+3]=0
  if(i===0)coachAccent.needsUpdate=true
}
