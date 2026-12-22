// The inventory and the offline sheet share a 64 unit drawing surface.
// Layer the parts over a single outline to keep the light rim on the outside.
import {illustrationSvg} from '../../src/item-art/ink.js'

export const disc=(x,y,r)=>`M${x-r} ${y}a${r} ${r} 0 1 0 ${2*r} 0a${r} ${r} 0 1 0 ${-2*r} 0`
export const band=(tone,x,y,w,h,detail='',lit='')=>[tone,`M${x} ${y}h${w}v${h}h${-w}Z`,detail,lit]
export function sketch(pose,...layers){
  const {turn,aspect}=typeof pose==='number'?{turn:pose}:pose
  const parts=layers.filter(Boolean)
  const shape=parts.map(p=>p[1]).join('')
  return illustrationSvg('ink',shape,'','',parts,{turn,aspect,overscan:true})
}
