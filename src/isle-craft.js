import {structureAt} from '../Elsewhere/src/grade.js'
import {add,at,clamp,dist,dot,hits,inside,lerp,middle,mix,normal,pad,segDist2,sub,unit} from './geo.js'
import {T} from './mesh.js'

// Break long spans in survey space, before clipping to a sector. Mitres
// share exact left and right vertices even over an oblique sector seam.
function mitre(a,b){
  const v=unit(add(a,b)),k=1/Math.max(.55,dot(a,v))
  return [v[0]*k,v[1]*k]
}
export function sections(tile,f,spacing,draw){
  const ps=f.p,ys=f.structure?.heights
  const closed=dist(ps[0],ps.at(-1))<.001
  const side=i=>normal(unit(sub(ps[i],ps[i-1])))
  let at=0
  for(let i=1;i<ps.length;i++){
    const a=ps[i-1],b=ps[i],len=dist(a,b)
    if(len<.0001)continue
    const u=unit(sub(b,a)),v=normal(u),n=Math.max(1,Math.ceil(len/spacing))
    const m=i>1||closed?mitre(v,side(i===1?ps.length-1:i-1)):v
    const q=i<ps.length-1||closed?mitre(v,side(i===ps.length-1?1:i+1)):v
    const h=ys?ys[i-1]:f.structure?.start??tile.h(a),y=ys?ys[i]:f.structure?.start??tile.h(b)
    for(let j=0;j<n;j++){
      const c=lerp(a,b,(j+.5)/n)
      if(!tile.owns(c))continue
      draw({a:lerp(a,b,j/n),b:lerp(a,b,(j+1)/n),p:c,u,v,len:len/n,
        start:at+len*j/n,h:mix(h,y,j/n),y:mix(h,y,(j+1)/n),i,j,n,
        left:j?v:m,right:j===n-1?q:v,last:i===ps.length-1&&j===n-1,first:i===1&&!j})
    }
    at+=len
  }
}

// A ribbon can have a longitudinal grade, a transverse offset and depth.
// Use the same end sections for the fascia and soffit as for the top.
export function ribbon(m,e,width,lift,depth,c,t,offset=0){
  const {a,b,h,y,left,right,len}=e,w=width*.5
  const A=add(a,left,offset-w),B=add(b,right,offset-w),C=add(b,right,offset+w),D=add(a,left,offset+w)
  const ya=h+lift,yb=y+lift
  const v=[at(A,ya),at(D,ya),at(C,yb),at(B,yb)]
  m.quad(...v,c,t,width/2.7,len/2.7)
  if(!depth)return
  const bottom=[at(A,ya-depth),at(D,ya-depth),at(C,yb-depth),at(B,yb-depth)]
  for(let i=0;i<4;i++){
    if(!i&&!e.first||i===2&&!e.last)continue
    const j=(i+1)%4
    m.quad(v[i],bottom[i],bottom[j],v[j],c,t,(i%2?len:width)/3,depth/3)
  }
  m.quad(bottom[0],bottom[3],bottom[2],bottom[1],c,t,len/3,width/3)
}
export function railing(tile,a,b,h,y,colour=0x435451,timber=false,high=1.12){
  const m=tile.base,t=timber?T.wood:T.metal,n=Math.ceil(dist(a,b)/2.8)
  if(!n)return
  for(let i=0;i<=n;i++)m.pole(lerp(a,b,i/n),mix(h,y,i/n),high,.052,colour,t,5)
  for(const d of [.38,high])m.beam(at(a,h+d),at(b,y+d),d===high?.06:.032,colour,t,5)
  tile.solid(a,b,Math.min(h,y),high+Math.abs(y-h),null,.065)
}
export function reserve(tile,f,r=6){
  const b=pad(f.box,r)
  return tile.fs.filter(g=>g!==f&&g.isle&&g.structure&&hits(b,pad(g.box,g.isle.width||0))&&
    (g.tags.highway||g.tags.entrance||g.isle.role==='service'))
}
// Height-aware clearance for posts and rail gaps. A crossing below the
// deck can veto a support without making a hole in the guard rail above.
export function crossing(routes,p,bottom,top,r=.5){
  for(const g of routes){
    if(g.kind==='point'){
      if(dist(g.p[0],p)<1.85+r&&g.structure.start<=top&&g.structure.start+2.8>=bottom)return true
      continue
    }
    const w=r+(g.isle.width??4)*.5
    if(!inside(p,pad(g.box,w)))continue
    for(let j=1;j<g.p.length;j++){
      if(segDist2(p,g.p[j-1],g.p[j])>w*w)continue
      const y=structureAt(g.structure,p)
      if(y<=top&&y>=bottom)return true
    }
  }
  return false
}
export function upright(tile,p,base,top,r,colour=0x928777,tex=T.concrete,n=8){
  if(!(top>base+.04))return
  tile.base.pole(p,base,top-base,r,colour,tex,n)
  tile.solid(p,p,base,top-base,null,r)
}

export function signboard(tile,p,u,h,text,colour=0x185653,w=3){
  const n=tile.near
  n.box(p,h-.075,w+.12,.97,.12,0x353932,T.metal,u,true)
  for(const side of [-1,1])tile.label(add(p,normal(u),side*.069),u,h,w,.82,text,colour,side)
}
export const middleY=e=>(e.h+e.y)*.5
export function subspan(e,l,r){
  const a=lerp(e.a,e.b,l),b=lerp(e.a,e.b,r)
  return {...e,a,b,p:middle(a,b),len:dist(a,b),h:mix(e.h,e.y,l),y:mix(e.h,e.y,r),
    left:l===0?e.left:e.v,right:r===1?e.right:e.v,start:e.start+e.len*l,first:l===0&&e.first,last:r===1&&e.last}
}
export const clampSpan=(e,d,w)=>subspan(e,clamp(d/e.len),clamp((d+w)/e.len))
