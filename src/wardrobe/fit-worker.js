import {skeleton,encodeGeometry} from './mesh-packet.js'
import {outfitMesh} from './outfit-mesh.js'
import {compressed} from '../files.js'
import {createMorph,decodeCore} from '../human/core.js'

// One request per lane. Bind data is resent only when the rig changes.
let sk,human
async function shape(values,core){
  try{
    if(core)human=createMorph(decodeCore(await compressed(core).arrayBuffer()))
    const positions=human.set(values).slice()
    self.postMessage({positions},[positions.buffer])
  }catch{
    // A missing optional worker capability need not stop other fittings.
    self.postMessage({shapeFailed:true})
  }
}
self.onmessage=({data:{bind,model,look,options,values,core,forget}})=>{
  if(forget){human=null;return}
  if(values)return shape(values,core)
  if(bind)sk=skeleton(bind)
  const {data,transfer}=encodeGeometry(outfitMesh(sk,model,look,options))
  self.postMessage(data,transfer)
}
