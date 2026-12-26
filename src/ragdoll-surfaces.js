import {Vector3 as V} from 'three'
import {clamp,dist2,HALF,SIZE} from './geo.js'
import {supportPoint} from './levels.js'
import {arc,beneath,local,spiralTangent,turnTangent,turnTravel} from './stair-frame.js'

function strips(body,d,p,reach){
  const a=d?.kerbRuns
  if(!a)return
  const x=p[0]-d.origin[0],z=p[1]-d.origin[1]
  for(let i=0;i<a.length;i+=6){
    if(x+reach<Math.min(a[i],a[i+3])||x-reach>Math.max(a[i],a[i+3])||
       z+reach<Math.min(a[i+1],a[i+4])||z-reach>Math.max(a[i+1],a[i+4]))continue
    const dx=a[i+3]-a[i],dz=a[i+4]-a[i+1],len=Math.sqrt(dx*dx+dz*dz)
    if(len<.001||Math.abs(dx*(z-a[i+1])-dz*(x-a[i]))>reach*len)continue
    const runs=body.kerbs??=[]
    runs.push(a[i]+d.origin[0],a[i+1]+d.origin[1],a[i+2],dx/len,dz/len,len,(a[i+5]-a[i+2])/len)
  }
}

// Include stones owned across the seam. Copy just the nearby slopes into
// scratch storage so a sleeping body never retains an evicted sector.
export function nearbyKerbs(body,space,p,reach){
  if(body.kerbs)body.kerbs.length=0
  if(body.indoor)return
  const d=space.get(p)
  if(!d?.origin)return
  strips(body,d,p,reach)
  const x=p[0]-d.origin[0],z=p[1]-d.origin[1],limit=HALF-reach-1.2
  const u=Math.abs(x)>limit?Math.sign(x)*SIZE:0,v=Math.abs(z)>limit?Math.sign(z)*SIZE:0
  const q=body.sample
  if(u){q[0]=p[0]+u;q[1]=p[1];strips(body,space.get(q),p,reach)}
  if(v){q[0]=p[0];q[1]=p[1]+v;strips(body,space.get(q),p,reach)}
  if(u&&v){q[0]=p[0]+u;strips(body,space.get(q),p,reach)}
}

// The cap is 23 cm wide. Roll a joint around its lip and the two ends
// instead of lifting the whole body when the centre crosses the edge.
export function kerbFloor(a,p,r,ground){
  let y=ground
  for(let i=0;i<a.length;i+=7){
    const x=p.x-a[i],z=p.z-a[i+1],dx=a[i+3],dz=a[i+4]
    const side=Math.max(0,Math.abs(x*dz-z*dx)-.115)
    if(side>=r)continue
    const u=x*dx+z*dz,t=clamp(u,0,a[i+5])
    const d=side*side+(u-t)**2
    if(d>=r*r)continue
    const top=a[i+2]+a[i+6]*t
    if(top>y&&top-ground<.28)y=Math.max(y,top+Math.sqrt(r*r-d)-r)
  }
  return y
}

// A closing bumper can cover the last thirty centimetres in one frame.
// Carry the lower leg up the panel while there is still room to fold it,
// rather than resolving the entire squeeze on the last wall contact.
const bumper=new V(),delta=new V()
const smooth=x=>clamp(x)**2*(3-2*clamp(x))
export function closingPanel(walls,car,t){
  if(car.approach){
    if(car.cut>0&&t<=car.cut){t/=car.cut;car=car.approach}
    else t=(t-car.cut)/(1-car.cut)
  }
  if(car.speed<4||car.up.y<.5)return
  const {travel:v,front,side}=car
  const range=Math.min(1.31,car.speed*.051)
  const p=bumper.copy(car.origin).addScaledVector(v,t-1)
  let gap=range+.4
  for(const wall of walls){
    if(wall.y>p.y+1.19||wall.y+wall.h<p.y+.244)continue
    const ux=wall.b[0]-wall.a[0],uz=wall.b[1]-wall.a[1]
    const x=wall.a[0]-p.x,z=wall.a[1]-p.z
    const u=clamp(-(x*ux+z*uz)/(ux*ux+uz*uz||1))
    const dx=x+u*ux,dz=z+u*uz,d=Math.sqrt(dx*dx+dz*dz)
    const closing=v.x*dx+v.z*dz
    if(closing<=0||closing*closing<.18*d*d*(v.x*v.x+v.z*v.z))continue
    const panel=(Math.abs(dx*front.x+dz*front.z)*car.bumper+Math.abs(dx*side.x+dz*side.z)*car.width)/d
    gap=Math.min(gap,d-panel-wall.r)
  }
  if(gap>=range+.4)return
  return {gap,range,car,origin:p}
}
export function rollPanel(p,r,press,floor){
  const {gap,range,car,origin}=press
  if(gap>range+2*r)return
  const d=delta.subVectors(p,origin)
  const x=d.dot(car.front),z=d.dot(car.side)
  const extent=Math.max(Math.abs(x)-car.bumper,Math.abs(z)-car.width)-r
  if(extent>.81)return
  const top=car.roofAt(x,r)
  const lift=(top-d.dot(car.up))/car.up.y
  const cover=smooth((.81-extent)/.47)*smooth(1-(gap-2*r)/range)
  if(lift>0)p.y=Math.max(p.y,floor+(p.y+lift-floor)*cover)
}

// Split-level houses carry the walk and both stairs as solid property
// surfaces. The raw terrain is several metres below the upper garden.
export function propertyWalk(space,p,y){
  const surfaces=space.get(p)?.surfaces
  if(!surfaces?.some(s=>s.flight))return false
  for(const s of surfaces){
    if(s.stacked)continue
    const h=supportPoint(s,p)
    if(h!==undefined&&Math.abs(h-y)<.36)return true
  }
  return false
}
const flights=new WeakMap()
export function propertyFlight(space,p,y){
  const surfaces=space.get(p)?.surfaces
  if(!surfaces)return
  for(const {flight:s} of surfaces){
    if(!s||y<s.y-.36||y>s.y+s.rise+.36)continue
    const [x,z]=local(s,p)
    if(x< -1.6||x>s.run+1.6||Math.abs(z)>s.half+.38)continue
    if(Math.abs(y-s.y-clamp(x/s.run)*s.rise)>.36)continue
    if(!flights.has(s))flights.set(s,{...s,kind:'straight',length:s.run,levels:2})
    return flights.get(s)
  }
}

// A tread supports a round joint before the joint centre crosses the
// riser. At low height the face stops the joint horizontally. Higher up
// it rolls around the lip. Sweeping from the previous centre also keeps
// a fast hand from snapping upwards by a whole step.
function nosing(p,before,r,y,x,width,count,rise,ux,uz){
  const step=Math.floor(x/width)
  // A helmet or a loaded pack can bridge several stair edges.
  // Check the arc against all the lips before advancing to a higher tread.
  if(r>.226){
    let height=y
    for(let i=Math.max(0,step+1);i<count;i++){
      const d=Math.max(0,i*width-x-.019)
      if(d>=r)break
      height+=rise
      y=Math.max(y,height+Math.sqrt(r*r-d*d)-r)
    }
    return y
  }
  let gap=(step+1)*width-x,top=y+rise
  if(step>=0&&step<count&&p.y<y+.2*r&&before.y<y+.2*r&&
      (p.x-before.x)*ux+(p.z-before.z)*uz>width-gap){
    gap-=width
    top=y;y-=rise
  }else if(step+1>=count||step< -1||gap>=r+.019||p.y>=top+r)return y
  // Allow for the tread trim that projects out over the riser.
  gap-=.019
  const h=Math.max(0,p.y-top)
  if(h*h+gap*gap>=r*r&&gap>0)return y
  const shift=Math.max(0,Math.sqrt(Math.max(0,r*r-h*h))-gap)
  const push=shift*clamp(1-h/(r*.72))
  p.x-=push*ux;p.z-=push*uz
  if(!h)return y
  const d=Math.max(0,gap+push)
  return Math.max(y,top+Math.sqrt(Math.max(0,r*r-d*d))-r)
}

export function treadFloor(s,q,p,before,r,y,ref){
  if(beneath(s,q,ref))return y
  const [x,z]=local(s,q),{u,v,steps,run,rise,half}=s
  if(Math.abs(z)>half||x>s.length||y>=s.y+rise*(s.levels-1))return y
  if(s.kind==='wind'){
    const angle=Math.atan2(z,x-half)
    const radius=Math.hypot(x-half,z),width=radius*2*arc/steps
    if(radius<=s.core||width<.001)return y
    const dir=spiralTangent(s,angle)
    return nosing(p,before,r,y,(arc-angle)*radius,width,steps,rise/steps,dir[0],dir[1])
  }
  if(s.winders){
    const [a]=turnTravel(s,x,z),count=2*steps+s.winders
    const dir=turnTangent(s,a)
    return nosing(p,before,r,y,a,run/steps,count,rise/count,dir[0],dir[1])
  }
  const straight=s.kind==='straight'
  const first=straight||(s.kind==='fork'?Math.abs(z)<s.split:s.kind==='elbow'?z>=half-s.turn:z>=0)
  if(first)return nosing(p,before,r,y,x,run/steps,steps,rise/(straight?steps:2*steps),u[0],u[1])
  if(s.kind==='elbow')return nosing(p,before,r,y,run-z-half,run/steps,steps,rise/(2*steps),-v[0],-v[1])
  return nosing(p,before,r,y,run-x,run/steps,steps,rise/(2*steps),-u[0],-u[1])
}

// Low boxes have four walls but no walkable centre. A survivor of a
// knockdown needs room to brace and slide off the edge before standing.
// Probe only after settling, including a short reach back to a dry bank.
export function recoveryStep(space,p,y,raised){
  const foot=space.move(p,[0,0],y,.372,1.58)
  const floor=space.ground(foot,y)
  if(!raised&&!space.solid(foot,floor,.313,1.58)&&!space.water(foot,floor)&&Math.abs(floor-y)<=.319)
    return {foot,floor}
  for(let radius=.52;radius<2;radius+=.36)for(let i=0;i<12;i++){
    const dx=radius*Math.cos(i*Math.PI/6),dz=radius*Math.sin(i*Math.PI/6)
    const q=[p[0]+dx,p[1]+dz]
    if(!space.get(q))continue
    const level=space.ground(q,y)
    if(level>y+.319||level<y-(raised?1.36:.319)||space.water(q,level)||space.solid(q,level,.47,1.62))continue
    if(dist2(space.move(p,[dx,dz],y,.303,1.58),q)>.035**2)continue
    return {foot:q,floor:level,shift:[dx,dz,y-level]}
  }
}

// A fast hand can start and finish a substep outside a thin wall. Keep
// the side from which it arrived, including the two rounded endpoints.
// Return 1 for a side contact or 2 for a supporting top.
export function barrier(p,before,r,s){
  const top=s.y+s.h
  if(p.y+r<s.y||p.y-r>top+.004)return 0
  const ux=s.b[0]-s.a[0],uz=s.b[1]-s.a[1],x=p.x-s.a[0],z=p.z-s.a[1]
  const length=ux*ux+uz*uz,t=clamp((x*ux+z*uz)/(length||1))
  const dx=x-ux*t,dz=z-uz*t,d=dx*dx+dz*dz,limit=s.r+r
  if(p.y>=top||before.y-r>=top){
    if(d>=limit*limit)return 0
    const edge=Math.max(0,Math.sqrt(d)-s.r)
    const y=top+Math.sqrt(Math.max(0,r*r-edge*edge))
    if(p.y>y+.004)return 0
    p.y=Math.max(p.y,y)
    return 2
  }
  const ox=before.x-s.a[0],oz=before.z-s.a[1]
  if(length>1e-10){
    const side=x*uz-z*ux,old=ox*uz-oz*ux
    if(side*old<=0&&old){
      const at=old/(old-side)
      const along=(ox+(x-ox)*at)*ux+(oz+(z-oz)*at)*uz
      if(along>=0&&along<=length){
        const push=(Math.sign(old)*limit*Math.sqrt(length)-side)/length
        p.x+=uz*push;p.z-=ux*push
        return 1
      }
    }
  }
  if(!t||t===1){
    const vx=x-ox,vz=z-oz,ax=ox-ux*t,az=oz-uz*t
    const a=vx*vx+vz*vz,b=ax*vx+az*vz,c=ax*ax+az*az-limit*limit
    if(a>1e-10&&b<0&&c>=0&&b*b>=a*c){
      const at=(-b-Math.sqrt(b*b-a*c))/a
      if(at<=1){
        const nx=ax+at*vx,nz=az+at*vz
        const push=1-(dx*nx+dz*nz)/(limit*limit)
        p.x+=nx*push;p.z+=nz*push
        return 1
      }
    }
  }
  if(d>=limit*limit||d<1e-12)return 0
  const push=limit/Math.sqrt(d)-1
  p.x+=dx*push;p.z+=dz*push
  return 1
}
