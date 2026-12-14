import {add,clamp,dir,TAU,decay} from './geo.js'

const rays=Array.from({length:12},(_,k)=>dir(k*TAU/12))
const range=2.68

// The generator specifies the horizontal water boundary. Turn distance from
// dry ground into a shallow bank. Test across sector boundaries and treat
// bridge decks and piers exactly as the movement and navigation systems do.
export function depthAt(space,p){
  if(!space.water(p))return 0
  let distance=range
  for(const u of rays){
    if(space.water(add(p,u,distance)))continue
    let left=0,right=distance
    for(let i=0;i<6;i++){
      const mid=(left+right)/2
      if(space.water(add(p,u,mid)))left=mid
      else right=mid
    }
    distance=right
  }
  return Math.max(.008,clamp(distance/range))
}
export function immersion(g,dt){
  const enter=g.swimming
  const depth=depthAt(g.space,g.p)
  g.swimming=depth>0
  if(g.swimming){
    g.crouch=false;g.sprint=false;g.focus=false
    if(!enter&&dt)g.sound('splash')
  }
  g.immersion=dt?decay(g.immersion,depth,23,dt):depth
  g.damp=Math.max(depth*1.6,decay(g.damp,0,.071,dt||0))
  g.damp=Math.min(1,g.damp)
  if(!g.swimming&&g.immersion<.002)g.immersion=0
  return g.space.ground(g.p,g.room?.stairs||!dt?g.y:undefined)-g.immersion*.89
}

