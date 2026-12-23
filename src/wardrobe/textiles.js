import {garments,materials} from './catalogue.js'
import {recoverable} from './ratings.js'

// Use the cut shared by the survivor rig and the physical inventory item.
// A steel helmet or a radio cannot be washed, mended or printed like cloth.
const fibres=new Set(['canvas','cotton','denim','wool','silk','polyester','nylon','leather'])
const clothing=new Set(['headwear','faceCovering','neckwear','undershirt','shirt','midlayer','jacket','coat',
  'gloves','trousers','shorts','skirt','dress','socks','footwear','backpack','shoulderBag','suit','costume'])
export const textiles=Object.create(null)
for(const [cut,{id,slot,name}] of recoverable){
  const g=garments[cut],fabric=g.material
  if(!clothing.has(g.slot)||!fibres.has(fabric)&&cut!=='raincoat'&&cut!=='fireJacket')continue
  const m=materials[fabric]
  textiles[id]={cut,name,slot,fabric,soak:1.18*(1-.88*m.waterproofing),wear:1.45-m.durability,
    printable:!['leather','rubber','aramid'].includes(fabric)&&!['footwear','faceCovering'].includes(g.slot)}
}
