import {skeleton,encodeGeometry} from './mesh-packet.js'
import {outfitMesh} from './outfit-mesh.js'

// One request per lane. Bind data is resent only when the rig changes.
let sk
self.onmessage=({data:{bind,model,look,options}})=>{
  if(bind)sk=skeleton(bind)
  const {data,transfer}=encodeGeometry(outfitMesh(sk,model,look,options))
  self.postMessage(data,transfer)
}
