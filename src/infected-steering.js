import {add,clamp,dist2,hash,nearest,normal,roll} from './geo.js'
import {MIN_PURSUIT_SPEED,PURSUIT_SPEED} from './pace.js'

const smooth=t=>t*t*(3-2*t)

// Trim only the component pushing into the rail before accounting for
// the next shoulder. Never pull someone through a neighbour to fit.
// The movement radius (.291 m) and rail (.068 m) take up .36 m.
export function slideRail(stairs,p,delta){
  const {v,half}=stairs
  const w=(p[0]-stairs.p[0])*v[0]+(p[1]-stairs.p[1])*v[1]
  const limit=Math.max(0,half-.36)
  const drift=delta[0]*v[0]+delta[1]*v[1]
  const trim=drift-clamp(drift,Math.min(0,-limit-w),Math.max(0,limit-w))
  delta[0]-=v[0]*trim;delta[1]-=v[1]*trim
}

// The flood works in whole metres. A dry cell at the edge of a bridge
// can point through a strip of water just outside the physical deck.
// Shuffle along the bank to the dry opening, using only local geometry.
export function alongBank(space,p,u,y){
  const ahead=add(p,u,.58)
  if(!space.water(ahead))return u
  const along=normal(u)
  for(const side of [-1,1]){
    if(space.water(add(ahead,along,side*1.1)))continue
    const step=add(p,along,side*.46)
    if(!space.water(step)&&space.cast(p,y+.71,step,y+.71,.29)>.995)
      return side>0?along:[-along[0],-along[1]]
  }
  return u
}

// Aim down the throat of a narrow passage. A point behind the actor at
// the nearest grid centre is a poor fallback when a shoulder grazes a
// jamb. First shed the lateral offset, then step past the far wall.
export function throughDoor(door,p,goal,y){
  if(!door||y==null||!(door.w>0&&door.w<=1.96)||Math.abs(door.y-y)>.66)return
  const [x,z]=door.out,dx=door.p[0]-p[0],dz=door.p[1]-p[1]
  const aim=x*(goal[0]-door.p[0])+z*(goal[1]-door.p[1])
  if(Math.abs(aim)<.39)return
  const sign=Math.sign(aim),depth=sign*(dx*x+dz*z),side=dz*x-dx*z
  if(depth<-.37||depth>1.64||Math.abs(side)>1.13)return
  const clear=Math.max(.03,door.w*.5-.41)
  const ahead=sign*Math.max(.06,depth+.51-1.72*Math.max(0,Math.abs(side)-clear*.6))
  const scale=1/Math.sqrt(ahead*ahead+side*side)
  return [(x*ahead-z*side)*scale,(z*ahead+x*side)*scale]
}

// The street grid leaves vaults and small street furniture to the local
// controller. When a vault fails, slide towards the nearer end instead
// of staring across a low planter or repeatedly mounting a blocked rail.
export function roundBarrier(space,z,aim,y,time,direction){
  const {p}=z
  let wall,normalX,normalZ,nearestGap=.14
  space.each(p,.54,s=>{
    if(s.door||s.glazing||s.y>y+.24||s.y+s.h<=y+.024||
       s.y+s.h>y+1.25&&!s.fence||s.entity&&space.decks.has(s.entity))return
    const c=nearest(p,s.a,s.b)
    const dx=p[0]-c[0],dz=p[1]-c[1],d=Math.sqrt(dx*dx+dz*dz)
    const gap=d-s.r-.291
    if(gap>=nearestGap||d<.01||(aim[0]-p[0])*dx+(aim[1]-p[1])*dz>=0)return
    // A route can already be taking us around the *other* side.
    if(direction&&direction[0]*dx+direction[1]*dz>-.09*d)return
    wall=s;normalX=dx/d;normalZ=dz/d;nearestGap=gap
  })
  if(!wall)return
  // Keep the same shoulder towards the centre, including at corners
  // where the nearest side of a box changes while rounding it.
  const a=wall.shape?.[0]||wall.a,b=wall.shape?.[2]||wall.b
  const x=(a[0]+b[0])*.5-p[0],w=(a[1]+b[1])*.5-p[1]
  const side=(aim[0]-p[0])*w-(aim[1]-p[1])*x
  const sign=Math.abs(side)<.001?(hash(z.id)&1?1:-1):Math.sign(side)
  // Give a chosen corner time to clear. Farther along a climbable
  // surface a previously occupied landing may become available again.
  // A row of short fence spans has a joint every metre or two. Treating
  // every joint as a corner would indefinitely postpone the next climb.
  if(wall.h<.47||wall.entity||!wall.fence&&Math.min(dist2(p,wall.a),dist2(p,wall.b))<1.5**2)
    z.tryAt=Math.max(z.tryAt,time+.14)
  return [-sign*normalZ,sign*normalX]
}

// Sliding around the rounded end of a wall can project the capsule
// slightly farther than the requested step. Re-sweep a shorter move.
// Interpolating the result would cut a chord through the same jamb.
export function pursuitStep(space,p,delta,y,limit,ignore){
  let next=space.move(p,delta,y,.291,1.6,ignore)
  const budget=(limit+1e-7)**2
  let actual=dist2(next,p)
  if(actual>budget){
    const scale=.97*limit/Math.sqrt(actual)
    next=space.move(p,[delta[0]*scale,delta[1]*scale],y,.291,1.6,ignore)
    actual=dist2(next,p)
  }
  // In a tight gap the last correction against one post can push the
  // capsule back inside its neighbour. Only recheck redirected moves.
  if(Math.abs(next[0]-p[0]-delta[0])+Math.abs(next[1]-p[1]-delta[1])>1e-6&&
     (actual>budget||space.solid(next,y,.291,1.6,ignore))&&!space.solid(p,y,.291,1.6,ignore))return p
  return next
}

// Sample at simulation time. A change of frame rate, save, or network owner
// must not re-roll an approaching runner's turn in the middle of a stride.
function drift(seed,time){
  const i=Math.floor(time),a=roll(seed,i)
  return 2*(a+(roll(seed,i+1)-a)*smooth(time-i))-1
}

// The chosen turn sweeps a wedge between the direct chase and a flank.
// In that local frame clip each wall to the look-ahead interval, then
// limit the slope to leave the movement capsule clear of its nearest edge.
// This one short grid query also respects open doors and moving vehicles.
function clearTurn(space,p,y,u,turn,reach){
  const sign=Math.sign(turn),x=u[0],z=u[1]
  let slope=Math.abs(turn)
  space.each(p,reach*Math.sqrt(1+slope*slope)+.42,s=>{
    if(s.y>=y+1.6||s.y+s.h<=y+.02)return
    const ax=s.a[0]-p[0],az=s.a[1]-p[1],bx=s.b[0]-p[0],bz=s.b[1]-p[1]
    const r=.35+s.r
    const a=ax*x+az*z,b=bx*x+bz*z
    if(Math.max(a,b)<-r||Math.min(a,b)>reach+r)return
    const c=sign*(az*x-ax*z),d=sign*(bz*x-bx*z)
    if(Math.max(c,d)<-r)return
    const from=a===b?0:clamp((-r-a)/(b-a)),to=a===b?1:clamp((reach+r-a)/(b-a))
    const left=c+(d-c)*from,right=c+(d-c)*to
    if(Math.max(left,right)<-r)return
    const edge=Math.min(left,right)-r
    if(edge<=0){slope=0;return true}
    slope=Math.min(slope,edge/Math.min(reach,Math.max(a,b)+r))
  })
  return sign*slope
}

// Only a sighting can lead a moving target. A group closing on the same
// clear patch of street may still step past the body directly in front.
export function steerPursuit(g,z,u,distance,ground,bins,key,trail=false,dt=1/60){
  if(distance<=1.9||z.attack>0||z.stagger>0||z.stuck>.18||z.press||z.reaction)return u
  const x=u[0],y=u[1],p=z.p
  // Two 1.52 m cells in either direction cover the approach before the
  // short-range separation force takes over. Use the shared world bins on
  // a server, checking full coordinates to exclude distant hash aliases.
  let pressure=0,queue=0,edge=0,urgency=0,avoid=0
  const anticipate=!z.force&&!trail&&g.mode==='survival'&&!z.metro
  const moving=anticipate&&z.speed>=.92
  for(let i=z.i-2;i<=z.i+2;i++)for(let j=z.j-2;j<=z.j+2;j++){
    const bucket=bins[key(i,j)]
    if(!bucket)continue
    for(const other of bucket){
      if(other===z||other.i!==i||other.j!==j)continue
      const dx=other.p[0]-p[0],dy=other.p[1]-p[1],r2=dx*dx+dy*dy
      if(r2>=9||other.hp<=0||other.vault||other.descent||other.support||other.ragdoll||
         !!other.metro!==!!z.metro||other.floorY!=null&&Math.abs(other.floorY-ground)>1.44)continue
      const forward=dx*x+dy*y,across=dy*x-dx*y
      const w=(1-r2/9)*clamp(1+forward*.36,0,1)
      pressure+=w
      queue+=w*clamp(forward*2)*clamp(1-Math.abs(across)/1.18)
      edge-=w*clamp(across*1.68,-1,1)
      // Time of closest approach, in the runner's forward / right
      // frame. React to the most urgent crossing, not a sum of
      // contradictory sidesteps. Slow shuffling is handled by contact.
      if(!moving||forward<.18||other.stagger>0||other.flight)continue
      const vx=other.runX,vy=other.runZ
      const closing=z.speed-vx*x-vy*y,side=vx*y-vy*x
      const rel2=closing*closing+side*side
      if(rel2<1)continue
      // Reject diverging paths or ample clearance before normalising.
      const advance=closing*forward+side*across
      if(advance<=0||advance>.75*rel2)continue
      const offset=closing*across-side*forward
      if(offset*offset>=1.1**2*rel2)continue
      const miss=offset/Math.sqrt(rel2),t=advance/rel2
      const risk=clamp((.75-t)*3.15)*clamp((1.1-Math.abs(miss))*1.7)
      if(risk>urgency){
        urgency=risk
        // In an exact head-on tie, each veers towards its own right.
        avoid=(miss>.11?-1:1)*clamp((1.28-Math.abs(miss))/forward,.37,.91)
      }
    }
  }
  // Lead a crossing survivor for a fraction of a second. Bound that lead
  // even if the target gets into a car or abruptly reverses direction.
  if(trail&&!queue)return u
  const v=!trail&&(z.seenVelocity||!z.memory&&g.velocity)
  const lateral=v?v[1]*x-v[0]*y:0
  if(!pressure&&!lateral)return u
  const seed=hash(z.id,g.seedInt)
  const rush=clamp((z.pursuit-MIN_PURSUIT_SPEED)/(PURSUIT_SPEED-MIN_PURSUIT_SPEED))
  let angle=clamp(lateral*(.29+.48*roll(seed,3))/distance,-.43,.43)
  if(pressure){
    // Individuals favour different shoulders of the pack. A longer weave
    // changes that choice over time. Sprinters can break sharply to pass,
    // while a slower pursuer lurches on alternate footfalls.
    const t=g.time+roll(seed,1)*37
    const bias=(seed&1?1:-1)*(.23+.23*roll(seed,2))
    const weave=drift(seed,t*(.44+.29*roll(seed,4)))
    const jink=drift(seed^0xb938,t*(1.7+.9*roll(seed,5)))
    const sway=Math.sin(z.phase+roll(seed,6)*6.283)
    const passing=clamp(queue),spread=clamp(pressure*1.33)
    const side=bias+weave*.61
    const scatter=spread*(side*(.39+.23*rush)+jink*(.09+.36*rush)+sway*(.25-.19*rush))+
      .53*clamp(edge,-1,1)+passing*clamp(side*2.1,-.58,.58)
    angle+=anticipate?scatter*(.3+.65*passing):scatter
  }
  if(trail)angle*=.8*clamp(queue*2)
  if(urgency>0)angle+=(avoid-angle)*urgency
  // Keep the lateral change under the shoulders' turn rate. When
  // both bodies react to a crossing at once, recomputing an unbounded
  // direction each tick can instantly reverse the previous sidestep.
  if(anticipate&&pressure&&z.speed>1){
    const sx=z.runX/z.speed,sy=z.runZ/z.speed,along=x*sx+y*sy
    if(along>.63){
      const now=(x*sy-y*sx)/along
      angle=clamp(angle,now-dt*4.6,now+dt*4.6)
    }
  }
  angle=clamp(angle,-1.08,1.08)*smooth(clamp((distance-1.9)/2.6))
  if(Math.abs(angle)<.01)return u
  const turn=clearTurn(g.space,p,ground,u,angle,Math.min(distance,1.56+.27*z.pursuit))
  if(Math.abs(turn)<.01)return u
  const scale=1/Math.sqrt(1+turn*turn)
  return [(x-y*turn)*scale,(y+x*turn)*scale]
}
