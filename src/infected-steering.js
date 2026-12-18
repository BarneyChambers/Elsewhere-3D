import {clamp,dist2,hash,roll} from './geo.js'
import {MIN_PURSUIT_SPEED,PURSUIT_SPEED} from './pace.js'

const smooth=t=>t*t*(3-2*t)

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

// Direct, visible chases only. Keep navigation, exact separation, attack
// contact and the final speed-limited sweep with the existing controller.
export function steerPursuit(g,z,u,distance,ground,bins,key){
  if(distance<=1.9||z.attack>0||z.stagger>0||z.stuck>.18||z.press||z.reaction)return u
  const x=u[0],y=u[1],p=z.p
  // Two 1.52 m cells in either direction cover the approach before the
  // short-range separation force takes over. Use the shared world bins on
  // a server, checking full coordinates to exclude distant hash aliases.
  let pressure=0,queue=0,edge=0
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
    }
  }
  // Lead a crossing survivor for a fraction of a second. Bound that lead
  // even if the target gets into a car or abruptly reverses direction.
  const v=z.seenVelocity||g.velocity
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
    angle+=spread*(side*(.39+.23*rush)+jink*(.09+.36*rush)+sway*(.25-.19*rush))
    angle+=.53*clamp(edge,-1,1)+passing*clamp(side*2.1,-.58,.58)
  }
  angle=clamp(angle,-1.08,1.08)*smooth(clamp((distance-1.9)/2.6))
  if(Math.abs(angle)<.01)return u
  const turn=clearTurn(g.space,p,ground,u,angle,Math.min(distance,1.56+.27*z.pursuit))
  if(Math.abs(turn)<.01)return u
  const scale=1/Math.sqrt(1+turn*turn)
  return [(x-y*turn)*scale,(y+x*turn)*scale]
}
