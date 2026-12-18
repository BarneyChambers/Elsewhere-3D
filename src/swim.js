import {add,clamp,dir,TAU,decay} from './geo.js'
import {riverDepth} from './riverbed.js'
import {surveyedColumn} from './waterscapes.js'

const rays=Array.from({length:12},(_,k)=>dir(k*TAU/12))
const range=2.68

// The generator specifies the horizontal water boundary. Turn distance from
// dry ground into a shallow bank. Test across sector boundaries and treat
// bridge decks and piers exactly as the movement and navigation systems do.
export function depthAt(space,p,ref){
  if(!space.water(p,ref))return 0
  if(space.shallow?.(p))return .31
  const d=space.get?.(p),survey=surveyedColumn(d,p)
  if(survey)return clamp(survey.depth/.89,.008,1)
  const depth=riverDepth(d,p)
  if(depth>0)return clamp(depth/.89,.008,1)
  const bed=space.bedHeight?.(p)
  if(bed!=null)return clamp(-bed/.89,0,1)
  let distance=range
  for(const u of rays){
    if(space.water(add(p,u,distance),ref))continue
    let left=0,right=distance
    for(let i=0;i<6;i++){
      const mid=(left+right)/2
      if(space.water(add(p,u,mid),ref))left=mid
      else right=mid
    }
    distance=right
  }
  return Math.max(.008,clamp(distance/range))
}
export function immersion(g,dt){
  const enter=g.swimming
  const depth=depthAt(g.space,g.p,g.y)
  g.swimming=depth>0
  if(g.swimming){
    g.crouch=false;g.sprint=false;g.focus=false
    if(!enter&&dt)g.sound('splash')
  }
  g.immersion=dt?decay(g.immersion,depth,23,dt):depth
  g.damp=Math.max(depth*1.6,decay(g.damp,0,.071,dt||0))
  g.damp=Math.min(1,g.damp)
  if(!g.swimming&&g.immersion<.002)g.immersion=0
  return g.space.ground(g.p,g.y)-g.immersion*.89
}
