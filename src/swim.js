import {add,clamp,dir,TAU,decay} from './geo.js'
import {currentAt} from './water-current.js'
import {splash} from './action-noise.js'
import {riverDepth} from './riverbed.js'
import {bankDepthAt,surveyBand,surveyedColumn} from './waterscapes.js'

const rays=Array.from({length:12},(_,k)=>dir(k*TAU/12))
const range=2.68

// The generator specifies the horizontal water boundary. Turn distance from
// dry ground into a shallow bank. Test across sector boundaries and treat
// bridge decks and piers exactly as the movement and navigation systems do.
export function depthAt(space,p,ref){
  if(!space.water(p,ref))return 0
  const d=space.get?.(p),band=surveyBand(d,p)
  if(band>2)return bankDepthAt(band,space.waterClock)/.89
  const survey=surveyedColumn(d,p)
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
// Do not put the stream into stride velocity. Otherwise damping varies
// its strength with the frame rate and carries it onto the bank.
export function carrySwimmer(space,p,delta,dt){
  const flow=currentAt(space,p)
  if(flow){
    delta[0]+=flow[0]*dt
    delta[1]+=flow[1]*dt
  }
  return delta
}

export function immersion(g,dt){
  const enter=g.swimming
  const depth=depthAt(g.space,g.p,g.y)
  g.swimming=depth>0
  const level=g.space.ground(g.p,g.y)
  if(g.swimming){
    g.crouch=false;g.sprint=false;g.focus=false
    if(!enter){
      g.foot=0
      if(dt&&!g.air)splash(g,level,8+Math.min(10,(g.speed||0)*1.8))
    }
  }
  g.immersion=dt?decay(g.immersion,depth,23,dt):depth
  g.damp=Math.max(depth*1.6,decay(g.damp,0,.071,dt||0))
  g.damp=Math.min(1,g.damp)
  if(!g.swimming&&g.immersion<.002)g.immersion=0
  return level-g.immersion*.89
}
