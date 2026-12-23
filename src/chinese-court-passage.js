import {add,dist,middle,sub,unit} from './geo.js'
import {overlap} from './interior-space.js'
import {stairRects} from './stair-frame.js'

// The outer door, pocket doors, furniture and stair all keep their atlas
// addresses. Fit the courtyard opening to the finished ground floor. Use
// the same reachable cells as the switches, beds and kitchen controls.
export function courtPassage(room,grid){
  if(!grid)return 0
  const [,b,c,d]=room.holes[0],mid=middle(c,d)
  const u=unit(sub(d,c)),inside=unit(sub(c,b))
  const limit=dist(c,d)*.5-1.228
  const blocks=room.fittings.slice()
  if(room.stairs)blocks.push(...stairRects(room.stairs))
  const bay=room.garage
  if(bay)blocks.push({p:bay.p,u:bay.u,w:bay.width+.09,d:bay.d+.09})
  if(!room.zones)grid.walk(room.fittings,room.pockets)
  const open=(x,w,d,reach)=>{
    const p=add(mid,u,x),box={p:add(p,inside,d*.5),u,w,d}
    if(blocks.some(f=>overlap(f,box)))return false
    if(!reach)return true
    return !!grid.approach({...box,entrance:add(p,inside,.721)})
  }
  // Keep an existing passage that a capsule can already cross, even
  // when the approach comes in from one side of a stair return.
  if(open(0,1.981,.141,false)&&[0,-.247,.247].some(x=>open(x,.924,1.196,true)))return 0
  // Prefer a generous approach. In a narrow hall the side of a cupboard
  // can frame the opening as long as the timber jamb and the player clear it.
  for(const w of [1.812,1.588,1.241,.979,.849]){
    for(let j=1;j*.064<=limit;j++){
      for(const x of [j*.064,-j*.064]){
        if(open(x,1.981,.141,false)&&open(x,w,1.189,true))return x
      }
    }
  }
  return 0
}
