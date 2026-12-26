import {add,facing} from '../geo.js'

// A passenger platform can be directly over a road or a second public
// floor. Use the player's landing height at every sample. At most once per
// arrival, look for space beside the passenger with an unobstructed step.
export function besidePassenger(g){
  const s=g.space
  const aim=g.camYaw+1.76
  for(const reach of [1.68,1.11,2.14,.83]){
    for(let i=0;i<16;i++){
      const angle=aim+(i%2?1:-1)*Math.ceil(i/2)*Math.PI/8
      const p=add(g.p,facing(angle),reach)
      if(!s.get(p))continue
      const y=s.ground(p,g.y)
      if(!Number.isFinite(y)||Math.abs(y-g.y)>.49||s.water(p,y)||s.solid(p,y,.41,1.84))continue
      if(s.cast(g.p,g.y+1.16,p,y+1.16,.29)<.995||s.cast(g.p,g.y+.39,p,y+.39,.29)<.995)continue
      // A clear ray alone can cross a gap between platforms.
      const middle=add(g.p,facing(angle),reach*.5)
      const h=s.ground(middle,g.y)
      if(!Number.isFinite(h)||Math.abs(h-g.y)>.49||s.water(middle,h))continue
      return {p,y}
    }
  }
  // The player's position was already accepted. A narrow lift can open
  // here without snapping the follower to the road underneath it.
  return {p:g.p.slice(),y:g.y}
}
