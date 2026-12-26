import {inWell,stairCamera} from './stairs.js'
import {riverCamera} from './river-bridges.js'
import {add,facing,lerp,clamp} from './geo.js'

// Only change the requested orbit if it would put the photo lens inside
// the subject or a wall. Test a few higher and neighbouring angles first.
// The gameplay camera remains bound to the actual look direction.
export function photoOrbit(g,target,y,yaw,pitch,length){
  const base=g.photo.center?g.photo.base:g.y
  const room=g.photo.center?g.space.room(target,base):g.room
  const near=Math.min(length,Math.max(1.05,Math.min(2.05,length*.57)))
  function cast(h,a){
    const dy=Math.sin(a)*length
    const q=add(target,facing(h),-Math.cos(a)*length)
    let t=g.space.cast(target,y,q,y+dy,.17,g.photo.rideId||g.driving)
    if(g.swimming)t=riverCamera(g.space,target,y,q,dy,t)
    if(room?.stairs)t=stairCamera(room.stairs,target,y,q,dy,base,t)
    if(room&&dy>0)t=Math.min(t,((room.stairs&&inWell(room.stairs,target,.31)?base:room.y)+2.71-y)/dy)
    // A steep rise can intersect the line even with its endpoint clear.
    for(let i=1;i<=5;i++){
      const u=t*i*.2,p=lerp(target,q,u)
      const floor=room?.stairs||g.swimming?base:undefined
      const ground=g.space.ground(p,floor)+.146
      if(ground<y+dy*u)continue
      let low=u-t*.2,high=u
      for(let k=0;k<5;k++){
        const b=(low+high)*.5
        if(g.space.ground(lerp(target,q,b),floor)+.146>y+dy*b)high=b
        else low=b
      }
      t=low;break
    }
    const reach=clamp(t*length,.04,length)
    return {h,pitch:a,high:dy,desired:q,reach,
      score:Math.min(near,reach)-Math.abs(a-pitch)*.19-Math.abs(h-yaw)*.26}
  }
  const original=cast(yaw,pitch)
  if(g.photo.hide&&!g.photo.center||original.reach>=near)return original
  let best=original
  for(const [h,a] of [[0,.18],[-.22,0],[.22,0],[0,.42],[-.48,.12],[.48,.12],[0,.79],
    [-.81,0],[.81,0],[0,1.13],[-1.33,.035],[1.33,.035],[-1.76,0],[1.76,0],[Math.PI,0]]){
    const sample=cast(yaw+h,clamp(pitch+a,-.92,1.275))
    if(sample.score>best.score)best=sample
    if(best.reach>=near)break
  }
  return best
}

