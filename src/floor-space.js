import {add,dist2,inShape,normal,rect} from './geo.js'
import {onStair} from './stair-frame.js'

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
function raster(rings,cols,rows,ox,oz,step,radius){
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
  const free=raster([room.p,...(room.holes||[])],cols,rows,ox,oz,step,radius)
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
        if(along>=-radius&&along<=a&&Math.abs(px*s.v[0]+pz*s.v[1])<=c)free[j*cols+i]=0
      }
    }
  }
  const dividers=[]
  function stamp(f){
    const {p,u,w,d}=f
    if(f.type==='partition'||f.type==='screen'||f.type==='divider')dividers.push(f)
    const a=w/2+radius,c=d/2+radius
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
  function closest(p,limit,state=2){
    let best=-1
    const ix=(p[0]-ox)/step,iz=(p[1]-oz)/step,l=limit/step
    let bestD=l*l
    const left=Math.max(1,Math.ceil(ix-l)),right=Math.min(cols-2,ix+l)
    const last=Math.min(rows-2,iz+l)
    for(let j=Math.max(1,Math.ceil(iz-l));j<=last;j++)
      for(let i=left;i<=right;i++){
        const at=i+cols*j,d=(ix-i)**2+(iz-j)**2
        if(open[at]===state&&d<=bestD){best=at;bestD=d}
      }
    return best
  }

  function walk(fittings){
    open.set(free)
    dividers.length=0
    for(const piece of fittings){
      if(piece.parts)piece.parts.forEach(stamp)
      else stamp(piece)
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
    return !s||[-.7,.7].every(z=>closest(onStair(s,-.73,z),.54)>=0)
  }
  // A reachable cell can be in the bathroom on the far side of the
  // partition. Test the actual segment from the approach to the control.
  function clearSight(q,p){
    for(const f of dividers){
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
    for(let i=0;i<(f.entrance?1:3);i++){
      const k=closest(i?add(pt,f.u,i===1?t:-t):pt,i?.38:.42)
      if(k<0)continue
      const q=[ox+k%cols*step,oz+Math.floor(k/cols)*step]
      if(f.entrance||!dividers.length||clearSight(q,target))return q
    }
    return null
  }
  return {walk,approach}
}

const decor=new Set(['plant','lamp','partition','divider','coffeeTable','island','noticeboard','shower',
  'nightstand','worktop','amplifier','radiator','benchSeat'])
export const servicePiece=f=>!!f.entrance||['bed','cot','kitchen','kitchenette','sinkUnit','washbasin','cloakroom'].includes(f.type)
export const needsApproach=f=>!decor.has(f.type)

// Only prune when the initial plan actually strands a fixture. Retain the
// entry stash, beds and kitchen in preference to secondary dressing.
export function openRoutes(room,grid,first){
  const pieces=room.fittings
  const essential=f=>f===first||servicePiece(f)
  const failures=()=>{
    const stairs=grid.walk(pieces)
    const lost=pieces.filter(f=>needsApproach(f)&&!grid.approach(f))
    return {stairs,lost,score:(stairs?0:1000)+lost.reduce((n,f)=>n+(essential(f)?30:1),0)}
  }
  let state=failures()
  while(state.score){
    const target=state.stairs?state.lost[0].p:room.stairs?.p||room.door
    const options=pieces.filter(f=>!essential(f)).sort((a,b)=>dist2(a.p,target)-dist2(b.p,target))
    let kept=false
    for(const f of options){
      const index=pieces.indexOf(f)
      pieces.splice(index,1)
      const next=failures()
      if(next.score<state.score){state=next;kept=true;break}
      pieces.splice(index,0,f)
    }
    if(!kept){
      // More than one optional piece can close a route. Restore the
      // approved service layout and reintroduce additions in order.
      const extras=pieces.filter(f=>!essential(f))
      pieces.splice(0,pieces.length,...pieces.filter(essential))
      for(const f of extras){
        pieces.push(f)
        if(failures().score)pieces.pop()
      }
      break
    }
  }
}
