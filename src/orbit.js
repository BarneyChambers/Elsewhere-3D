import {inWell,stairCamera} from './stairs.js'
import {add,facing,lerp,clamp} from './geo.js'

// Only change the requested orbit if it would put the photo lens inside
// the subject or a wall. Test a few higher and neighbouring angles first.
// The gameplay camera remains bound to the actual look direction.
export function photoOrbit(g,target,y,yaw,pitch,length){
  const near=Math.min(length,Math.max(1.05,Math.min(2.05,length*.57)))
  function cast(h,a){
    const dy=Math.sin(a)*length
    const q=add(target,facing(h),-Math.cos(a)*length)
    let t=g.space.cast(g.p,y,q,y+dy,.17,g.driving)
    if(g.room?.stairs)t=stairCamera(g.room.stairs,g.p,y,q,dy,g.y,t)
    if(g.room&&dy>0)t=Math.min(t,((g.room.stairs&&inWell(g.room.stairs,g.p,.31)?g.y:g.room.y)+2.71-y)/dy)
    // A steep rise can intersect the line even with its endpoint clear.
    for(let i=1;i<=5;i++){
      const u=t*i*.2,p=lerp(g.p,q,u)
      const ground=g.space.ground(p,g.room?.stairs?g.y:undefined)+.146
      if(ground<y+dy*u)continue
      let low=u-t*.2,high=u
      for(let k=0;k<5;k++){
        const b=(low+high)*.5
        if(g.space.ground(lerp(g.p,q,b),g.room?.stairs?g.y:undefined)+.146>y+dy*b)high=b
        else low=b
      }
      t=low;break
    }
    const reach=clamp(t*length,.04,length)
    return {h,pitch:a,high:dy,desired:q,reach,
      score:Math.min(near,reach)-Math.abs(a-pitch)*.19-Math.abs(h-yaw)*.26}
  }
  const original=cast(yaw,pitch)
  if(g.photo.hide||original.reach>=near)return original
  let best=original
  for(const [h,a] of [[0,.18],[-.22,0],[.22,0],[0,.42],[-.48,.12],[.48,.12],[0,.79],
    [-.81,0],[.81,0],[0,1.13],[-1.33,.035],[1.33,.035],[-1.76,0],[1.76,0],[Math.PI,0]]){
    const sample=cast(yaw+h,clamp(pitch+a,-.92,1.275))
    if(sample.score>best.score)best=sample
    if(best.reach>=near)break
  }
  return best
}

