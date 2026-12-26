import {add,dist,intersection,inShape,normal,rect,segDist2} from './geo.js'
import {approaches,stairRects} from './stair-frame.js'

// Corner tests alone can straddle a re-entrant corner, or enclose a small
// courtyard. Clip every nearby boundary segment against the oriented box.
export function insideFloor(room,p,u,w,d){
  if(!inShape(p,room))return false
  const half=w/2,side=d/2
  const extentX=Math.abs(u[0])*half+Math.abs(u[1])*side,extentZ=Math.abs(u[1])*half+Math.abs(u[0])*side
  const gap=.00001
  let near=p[0]-extentX<=room.box[0]+gap||p[1]-extentZ<=room.box[1]+gap||
    p[0]+extentX>=room.box[2]-gap||p[1]+extentZ>=room.box[3]-gap||Math.abs(u[0]**2+u[1]**2-1)>1e-10
  for(const ring of [room.p,...(room.holes||[])]){
    let x,z
    for(let i=0;i<=ring.length;i++){
      const a=ring[i%ring.length],dx=a[0]-p[0],dz=a[1]-p[1]
      const xx=dx*u[0]+dz*u[1],zz=dz*u[0]-dx*u[1]
      if(i&&Math.max(x,xx)>=-half-gap&&Math.min(x,xx)<=half+gap&&Math.max(z,zz)>=-side-gap&&Math.min(z,zz)<=side+gap){
        if(Math.max(x,xx)>-half&&Math.min(x,xx)<half&&Math.max(z,zz)>-side&&Math.min(z,zz)<side&&
          Math.abs(x*zz-z*xx)<=Math.abs(zz-z)*half+Math.abs(xx-x)*side)return false
        near=true
      }
      x=xx;z=zz
    }
  }
  // A connected rectangle with its centre inside and every edge strictly
  // separated from the room boundary must be wholly inside. Keep exact
  // corner tests for boundary contacts, irregular cuts and clipped bounds.
  return !near||rect(p,u,w,d).every(q=>inShape(q,room))
}

// Fill spans between polygon edges, then check clearance in a narrow band
// along each wall. A courtyard is subtracted before flooding the free cells.
// This runs for every candidate staircase as well as every furnished floor.
export function floorMask(rings,cols,rows,ox,oz,step,radius=0){
  const free=new Uint8Array(cols*rows)
  const crossings=[]
  for(let k=0;k<rings.length;k++){
    const ring=rings[k]
    for(let j=1;j<rows-1;j++){
      const z=oz+j*step
      let count=0
      for(let n=0,m=ring.length-1;n<ring.length;m=n++){
        const a=ring[m],b=ring[n]
        if((a[1]>z)!==(b[1]>z))crossings[count++]=(b[0]-a[0])*(z-a[1])/(b[1]-a[1])+a[0]
      }
      // Convex floors need two crossings at most. Keep the scratch
      // array between scan lines instead of rebuilding it for every row.
      if(count>2){crossings.length=count;crossings.sort((a,b)=>a-b)}
      else if(count===2&&crossings[0]>crossings[1]){
        const t=crossings[0];crossings[0]=crossings[1];crossings[1]=t
      }
      for(let n=0;n+1<count;n+=2){
        const start=Math.max(1,Math.ceil((crossings[n]-ox)/step))
        const end=Math.min(cols-1,Math.ceil((crossings[n+1]-ox)/step))
        if(end>start)free.fill(k?0:1,j*cols+start,j*cols+end)
      }
    }
  }
  if(!radius)return free
  // Intersect each edge with the horizontal strip traversed by the body.
  // The square bound is conservative. The last test still uses the exact
  // circle/segment distance, including both ends of the wall.
  for(const ring of rings)for(let k=0;k<ring.length;k++){
    let a=ring[k],b=ring[(k+1)%ring.length]
    if(a[1]>b[1]){const tmp=a;a=b;b=tmp}
    const dz=b[1]-a[1],dx=b[0]-a[0],length2=dx*dx+dz*dz||1
    const from=Math.max(1,Math.floor((a[1]-radius-oz)/step))
    const to=Math.min(rows-2,Math.ceil((b[1]+radius-oz)/step))
    for(let j=from;j<=to;j++){
      const z=oz+j*step
      const x1=dz?a[0]+dx*Math.max(0,(z-a[1]-radius)/dz):a[0]
      const x2=dz?a[0]+dx*Math.min(1,(z-a[1]+radius)/dz):b[0]
      const start=Math.max(1,Math.floor((Math.min(x1,x2)-radius-ox)/step))
      const end=Math.min(cols-2,Math.ceil((Math.max(x1,x2)+radius-ox)/step))
      for(let i=start;i<=end;i++){
        const at=j*cols+i
        if(!free[at])continue
        const x=ox+i*step
        const t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/length2))
        if((a[0]+dx*t-x)**2+(a[1]+dz*t-z)**2<radius*radius)free[at]=0
      }
    }
  }
  return free
}

export function walkingGrid(room,entry){
  const [x,z,r,b]=room.box
  const step=Math.max(.26,Math.sqrt((r-x)*(b-z)/32000))
  const cols=Math.ceil((r-x)/step)+2,rows=Math.ceil((b-z)/step)+2
  const cells=cols*rows,open=new Uint8Array(cells),queue=new Int32Array(cells)
  const radius=.404,s=room.stairs,ox=x-step/2,oz=z-step/2
  const free=floorMask([room.p,...(room.holes||[])],cols,rows,ox,oz,step,radius)
  if(s){
    const a=s.length+radius,c=s.half+radius
    const cx=s.p[0]+s.u[0]*s.length/2-ox,cz=s.p[1]+s.u[1]*s.length/2-oz
    const dx=Math.abs(s.u[0])*(s.length/2+radius)+Math.abs(s.v[0])*c
    const dz=Math.abs(s.u[1])*(s.length/2+radius)+Math.abs(s.v[1])*c
    const left=Math.max(1,Math.floor((cx-dx)/step)),right=Math.min(cols-2,Math.ceil((cx+dx)/step))
    for(let j=Math.max(1,Math.floor((cz-dz)/step));j<=Math.min(rows-2,Math.ceil((cz+dz)/step));j++){
      const pz=oz+j*step-s.p[1]
      for(let i=left;i<=right;i++){
        const px=ox+i*step-s.p[0],along=px*s.u[0]+pz*s.u[1]
        const across=px*s.v[0]+pz*s.v[1]
        if(s.kind==='elbow'&&along<s.run-radius&&across<s.half-s.turn-radius)continue
        if(along>=-radius&&along<=a&&Math.abs(across)<=c)free[j*cols+i]=0
      }
    }
  }
  // A reach ray can clip a light well or the return of an L-shaped
  // floor even when both endpoints are in the same connected component.
  // Convex shells only need the stair and furniture checks.
  const outline=[]
  for(const ring of [room.p,...(room.holes||[])]){
    if(ring===room.p){
      let turns=0
      for(let i=0;i<ring.length;i++){
        const a=ring[i],b=ring[(i+1)%ring.length],c=ring[(i+2)%ring.length]
        const turn=(b[0]-a[0])*(c[1]-b[1])-(b[1]-a[1])*(c[0]-b[0])
        if(Math.abs(turn)>1e-6)turns|=turn>0?1:2
      }
      if(turns!==3)continue
    }
    for(let i=0;i<ring.length;i++){
      const a=ring[i],b=ring[(i+1)%ring.length]
      outline.push({a,b,x:(a[0]+b[0])/2,z:(a[1]+b[1])/2,length:dist(a,b)})
    }
  }
  const dividers=s?stairRects(s):[]
  const obstacles=dividers.slice()
  function stamp(f,pad=radius){
    const {p,u,w,d}=f
    if(f.h>=1.12||f.type==='partition'||f.type==='screen'||f.type==='divider')dividers.push(f)
    if(f.h>=.43)obstacles.push(f)
    const a=w/2+pad,c=d/2+pad
    const dx=(Math.abs(u[0])*a+Math.abs(u[1])*c)/step,dz=(Math.abs(u[1])*a+Math.abs(u[0])*c)/step
    const ix=(p[0]-ox)/step,iz=(p[1]-oz)/step
    const left=Math.max(1,Math.ceil(ix-dx)),right=Math.min(cols-2,ix+dx)
    const last=Math.min(rows-2,iz+dz)
    for(let j=Math.max(1,Math.ceil(iz-dz));j<=last;j++){
      const zz=(j-iz)*step
      for(let i=left;i<=right;i++){
        const xx=(i-ix)*step
        if(Math.abs(xx*u[0]+zz*u[1])<a&&Math.abs(zz*u[0]-xx*u[1])<c)open[i+cols*j]=0
      }
    }
  }
  function closest(p,limit,state=2,visible){
    let best=-1
    const ix=(p[0]-ox)/step,iz=(p[1]-oz)/step,l=limit/step
    let bestD=l*l
    const left=Math.max(1,Math.ceil(ix-l)),right=Math.min(cols-2,ix+l)
    const last=Math.min(rows-2,iz+l)
    for(let j=Math.max(1,Math.ceil(iz-l));j<=last;j++)
      for(let i=left;i<=right;i++){
        const at=i+cols*j,d=(ix-i)**2+(iz-j)**2
        if(open[at]===state&&d<=bestD&&(!visible||visible([ox+i*step,oz+j*step]))){best=at;bestD=d}
      }
    return best
  }

  let pockets
  function walk(fittings,doors=room.pockets){
    pockets=doors
    open.set(free)
    obstacles.length=dividers.length=s?1:0
    for(const piece of fittings){
      if(piece.parts)piece.parts.forEach(stamp)
      else stamp(piece)
    }
    // Flood through open doorways, allowing for the projecting pull
    // stile. Fixture approaches below must also work with the door shut.
    if(pockets)for(const f of pockets){
      const w=f.w-f.travel
      stamp({p:add(f.a,f.u,w/2),u:f.u,w,d:.001},.378)
    }
    const start=closest(entry,.8,1)
    if(start<0)return false
    let count=1
    open[start]=2;queue[0]=start
    for(let i=0;i<count;i++){
      const at=queue[i]
      if(open[at-1]===1){open[at-1]=2;queue[count++]=at-1}
      if(open[at+1]===1){open[at+1]=2;queue[count++]=at+1}
      if(open[at+cols]===1){open[at+cols]=2;queue[count++]=at+cols}
      if(open[at-cols]===1){open[at-cols]=2;queue[count++]=at-cols}
    }
    return !s||approaches(s).every(p=>closest(p,.54)>=0)
  }
  // A reachable cell can be in the bathroom on the far side of the
  // partition. Test the actual segment from the approach to the control.
  function clearSight(q,p,target,blocking=dividers){
    if(pockets)for(const f of pockets){
      if(segDist2(q,f.a,f.b)<.414**2||intersection(q,p,f.a,f.b))return false
    }
    if(outline.length){
      const cx=(q[0]+p[0])/2,cz=(q[1]+p[1])/2,reach=dist(q,p)/2+.082
      for(const edge of outline){
        const limit=edge.length/2+reach
        if(Math.abs(edge.x-cx)>limit||Math.abs(edge.z-cz)>limit)continue
        if(intersection(q,p,edge.a,edge.b)||segDist2(edge.a,q,p)<.082**2)return false
      }
    }
    for(const f of blocking){
      if(f===target)continue
      const [a,b]=f.u,h=f.w*.5+.085,v=f.d*.5+.085
      const x=q[0]-f.p[0],z=q[1]-f.p[1],dx=p[0]-q[0],dz=p[1]-q[1]
      const l=x*a+z*b,t=z*a-x*b,w=dx*a+dz*b,d=dz*a-dx*b
      if(Math.abs(l+w*.5)<=h+Math.abs(w)*.5&&Math.abs(t+d*.5)<=v+Math.abs(d)*.5&&
        Math.abs(l*d-t*w)<=h*Math.abs(d)+v*Math.abs(w))return false
    }
    return true
  }
  function approach(f,offset=0){
    if(f.parts)return approach(f.parts[0])
    const v=normal(f.u),front=f.d*.5+.64
    const target=offset?add(f.p,f.u,offset):f.p
    const pt=f.entrance||add(target,v,front)
    const t=Math.max(.22,Math.min(f.w*.36,offset?.53:.84))
    let obscured=false
    for(let i=0;i<(f.entrance?1:3);i++){
      const k=closest(i?add(pt,f.u,i===1?t:-t):pt,i?.38:.42)
      if(k<0)continue
      const q=[ox+k%cols*step,oz+Math.floor(k/cols)*step]
      if(f.entrance||clearSight(q,target,f))return q
      obscured=true
    }
    // At the end of a run the nearest cell can be behind the corner
    // while a side step in the same aisle would reveal the target.
    if(obscured){
      const visible=q=>clearSight(q,target,f)
      for(const x of [0,t,-t]){
        const k=closest(add(pt,f.u,x),.424,2,visible)
        if(k>=0)return [ox+k%cols*step,oz+Math.floor(k/cols)*step]
      }
    }
    return null
  }
  function landing(aisle,p,owner){
    // The handle on the rear of a low chair can be hidden by the
    // next table even when the writing surface above is in view.
    const first=closest(aisle,.71)
    if(first<0)return null
    const nearest=[ox+first%cols*step,oz+Math.floor(first/cols)*step]
    if(clearSight(nearest,p,owner,obstacles))return nearest
    const k=closest(aisle,.71,2,q=>clearSight(q,p,owner,obstacles))
    return k<0?null:[ox+k%cols*step,oz+Math.floor(k/cols)*step]
  }
  return {walk,approach,landing}
}

const decor=new Set(['plant','lamp','partition','divider','coffeeTable','island','noticeboard','shower',
  'nightstand','worktop','amplifier','radiator','airer'])
export const needsApproach=f=>!decor.has(f.type)
