import {structureAt} from '../Elsewhere/src/grade.js'
import {inShape,inside,segDist2,pad,width} from './geo.js'

// Keep full source geometry in the small halo of each sector. The owner
// draws a stair just once, but a neighbouring sector must also support feet.
export function walkSurface(f,stacked=false){
  const path=f.kind==='line',r=path?width(f.tags)*.5:0
  return {id:f.id,box:r?pad(f.box,r):f.box,p:f.p,holes:f.holes,r,structure:f.structure,stacked}
}
export function supportPoint(s,p){
  if(!inside(p,s.box))return
  if(!s.r)return inShape(p,s)?structureAt(s.structure,p):undefined
  for(let i=1;i<s.p.length;i++){
    const a=s.p[i-1],b=s.p[i],dx=b[0]-a[0],dz=b[1]-a[1]
    const along=(p[0]-a[0])*dx+(p[1]-a[1])*dz
    if(along<-.00001||along>dx*dx+dz*dz+.00001)continue
    if(segDist2(p,a,b)<=s.r*s.r)return structureAt(s.structure,p)
  }
}
export function walkHeight(surfaces,p,ref,ground){
  if(!surfaces?.length)return ground
  let level=ground,best=Infinity
  for(const s of surfaces){
    const y=supportPoint(s,p)
    if(y===undefined)continue
    // A solid plinth replaces its ground. On an open structure enter
    // only by walking onto a ramp or from an adjacent landing.
    const delta=Math.abs(y-(ref??ground))
    if(s.stacked&&(ref==null||delta>.95))continue
    if(delta<best){level=y;best=delta}
  }
  return level
}

// Use a surveyed floor only when the current vertical position can
// reach it. In particular, a surface query never jumps onto a viaduct.
export function publicFloor(surfaces,p,ref,vehicle=false){
  if(!surfaces?.length||!Number.isFinite(ref))return
  for(const s of surfaces){
    if(!s.stacked||vehicle&&s.kind!=='viaduct')continue
    const y=supportPoint(s,p)
    if(y!=null&&Math.abs(y-ref)<=.95)return {id:s.id,kind:s.kind,y}
  }
}
