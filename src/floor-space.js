import {add,dist2,inShape,normal,rect,segDist2} from './geo.js'
import {inWell,onStair} from './stair-frame.js'

// Corner tests alone can straddle a re-entrant corner, or enclose a small
// courtyard. Clip every nearby boundary segment against the oriented box.
export function insideFloor(room,p,u,w,d){
  if(!inShape(p,room)||!rect(p,u,w,d).every(q=>inShape(q,room)))return false

  const half=w/2,side=d/2
  for(const ring of [room.p,...(room.holes||[])]){
    let x,z
    for(let i=0;i<=ring.length;i++){
      const a=ring[i%ring.length],dx=a[0]-p[0],dz=a[1]-p[1]
      const xx=dx*u[0]+dz*u[1],zz=dz*u[0]-dx*u[1]
      if(i&&Math.max(x,xx)>-half&&Math.min(x,xx)<half&&Math.max(z,zz)>-side&&Math.min(z,zz)<side&&
        Math.abs(x*zz-z*xx)<=Math.abs(zz-z)*half+Math.abs(xx-x)*side)return false
      x=xx;z=zz
    }
  }
  return true
}

// A one-off walk test when furnishing a floor. A standing character must be
// able to approach both flights of stairs and the front of usable furniture.
// Rasterise wall clearance once, then stamp only cells local to each fitting.
export function walkingGrid(room,entry){
  const [x,z,r,b]=room.box
  const step=Math.max(.26,Math.sqrt((r-x)*(b-z)/32000))
  const cols=Math.ceil((r-x)/step)+2,rows=Math.ceil((b-z)/step)+2
  const cells=cols*rows,free=new Uint8Array(cells),open=new Uint8Array(cells),queue=new Int32Array(cells)
  const radius=.404,s=room.stairs,ox=x-step/2,oz=z-step/2
  const rings=[room.p,...(room.holes||[])]
  for(let j=1;j<rows-1;j++)for(let i=1;i<cols-1;i++){
    const p=[ox+i*step,oz+j*step]
    if(!inShape(p,room)||s&&inWell(s,p,radius))continue
    let wall=false
    for(const ring of rings){
      for(let k=0;k<ring.length;k++){
        if(segDist2(p,ring[k],ring[(k+1)%ring.length])<radius**2){wall=true;break}
      }
      if(wall)break
    }
    if(!wall)free[i+cols*j]=1
  }
  function stamp({p,u,w,d}){
    const a=w/2+radius,c=d/2+radius
    const dx=(Math.abs(u[0])*a+Math.abs(u[1])*c)/step,dz=(Math.abs(u[1])*a+Math.abs(u[0])*c)/step
    const ix=(p[0]-ox)/step,iz=(p[1]-oz)/step
    for(let j=Math.max(1,Math.ceil(iz-dz));j<=Math.min(rows-2,iz+dz);j++)for(let i=Math.max(1,Math.ceil(ix-dx));i<=Math.min(cols-2,ix+dx);i++){
      const xx=(i-ix)*step,zz=(j-iz)*step
      if(Math.abs(xx*u[0]+zz*u[1])<a&&Math.abs(zz*u[0]-xx*u[1])<c)open[i+cols*j]=0
    }
  }
  function closest(p,limit,state=2){
    let best=-1
    const ix=(p[0]-ox)/step,iz=(p[1]-oz)/step,l=limit/step
    let bestD=l*l
    for(let j=Math.max(1,Math.ceil(iz-l));j<=Math.min(rows-2,iz+l);j++)
      for(let i=Math.max(1,Math.ceil(ix-l));i<=Math.min(cols-2,ix+l);i++){
        const at=i+cols*j,d=(ix-i)**2+(iz-j)**2
        if(open[at]===state&&d<=bestD){best=at;bestD=d}
      }
    return best
  }
  const adjacent=[-1,1,cols,-cols]
  function walk(fittings){
    open.set(free)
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
      for(const offset of adjacent)if(open[at+offset]===1){
        open[at+offset]=2;queue[count++]=at+offset
      }
    }
    return !s||[-.7,.7].every(z=>closest(onStair(s,-.73,z),.54)>=0)
  }
  function approach(f){
    if(f.parts)return approach(f.parts[0])
    const v=normal(f.u),front=f.d*.5+.64
    const pt=f.entrance||add(f.p,v,front)
    let k=closest(pt,.42)
    if(k<0&&!f.entrance){
      const t=Math.max(.22,Math.min(f.w*.36,.84))
      for(const a of [t,-t]){
        k=closest(add(pt,f.u,a),.38)
        if(k>=0)break
      }
    }
    return k<0?null:[ox+k%cols*step,oz+Math.floor(k/cols)*step]
  }
  return {walk,approach}
}

const decor=new Set(['plant','lamp','partition','divider','coffeeTable','island','noticeboard','shower'])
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
