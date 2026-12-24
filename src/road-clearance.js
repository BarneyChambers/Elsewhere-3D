import {structureAt} from '../Elsewhere/src/grade.js'
import {HALF} from './geo.js'
import {portalLength,boreProfile,passDeck,upperDeck} from './road-profile.js'
import {vaultCeiling,vaultPanels} from './shire-bridge-profile.js'

// These are thin slabs in a frame moving with the surveyed road gradient.
// Keep the open channel or lower street beneath them usable. An ordinary
// heightfield or a vertical wall across the road cannot represent both.
function slab(radius,bottom,top){
  return {radius,bottom,top,faces:[{left:-radius,right:radius,base:bottom,bank:0,depth:top-bottom}]}
}

function vault(radius){
  // Use the ten actual panels. A circular crown would let a ray travel
  // through the chords where the ceiling meets the tunnel shoulders.
  const faces=[]
  for(let i=1;i<boreProfile.length;i++){
    const a=boreProfile[i-1],b=boreProfile[i],left=a[0]*radius,right=b[0]*radius
    const bank=(b[1]-a[1])/(right-left)
    faces.push({left,right,bank,base:a[1]-bank*left,depth:.28})
  }
  return {radius,faces,bottom:boreProfile[0][1],top:boreProfile[5][1]+.28}
}

function profile(s,features){
  if(s.portal)return vault(s.r-passDeck.edge)
  if(s.slab)return slab(s.r,-s.slab,0)
  if(s.isle){
    const f=features.find(f=>f.id===s.id),role=f?.isle?.role
    if(role==='tunnel'||role==='bore')return slab(s.r+.42,5.5,5.92)
    if(s.kind==='viaduct'&&f?.tags.bridge)return slab(s.r,-.278,.062)
    return
  }
  if(s.kind==='footbridge'||s.kind==='viaduct'&&features.some(f=>f.id===s.id&&f.polder))
    return slab(s.r,-.57,.014)
  if(s.kind!=='viaduct')return
  if(s.pass)return slab(s.r-passDeck.edge+passDeck.extra*.5,-passDeck.drop-passDeck.depth,passDeck.surface)
  return slab(upperDeck.width*.5,upperDeck.surface-upperDeck.drop-upperDeck.depth,upperDeck.surface)
}

export function roadLayers(d){
  const x0=d.origin[0]-HALF,x1=d.origin[0]+HALF,z0=d.origin[1]-HALF,z1=d.origin[1]+HALF
  const spans=[]
  function add(s){
    if(!s.r||!s.structure||s.floodable)return
    const shape=profile(s,d.features)
    if(!shape)return
    const {radius,faces,bottom,top}=shape
    // The river solver adds crown stations even to a two-point crossing.
    // A cropped mountain or city segment instead owns only its own reach.
    const path=s.slab&&s.structure.path||s.p
    const heights=s.structure.path===path?s.structure.heights:null
    const barrel=s.vault&&vaultPanels(s.vault)
    for(let i=1;i<path.length;i++){
      const a=path[i-1],b=path[i],dx=b[0]-a[0],dz=b[1]-a[1]
      const len=Math.hypot(dx,dz)
      if(len<1e-6)continue
      const lo=i===1&&s.portal?.entrance?-portalLength:0
      const hi=len+(i===path.length-1&&s.portal?.exit?portalLength:0)
      const margin=radius+Math.max(-lo,hi-len)
      const west=Math.min(a[0],b[0])-margin,east=Math.max(a[0],b[0])+margin
      const north=Math.min(a[1],b[1])-margin,south=Math.max(a[1],b[1])+margin
      if(west>x1||east<x0||north>z1||south<z0)continue
      const y=heights?heights[i-1]:structureAt(s.structure,a)
      const slope=((heights?heights[i]:structureAt(s.structure,b))-y)/len
      const low=y+bottom+Math.min(slope*lo,slope*hi)
      const high=y+top+Math.max(slope*lo,slope*hi)
      const span={a,y,ux:dx/len,uz:dz/len,lo,hi,slope,radius,faces,west,east,north,south,low,high}
      if(barrel){
        span.low=Math.min(low,barrel.spring)
        span.barrel=barrel
      }
      spans.push(span)
    }
  }
  if(d.crossings)for(const s of d.crossings)add(s)
  if(d.surfaces)for(const s of d.surfaces)add(s)
  if(spans.length)return {x0,x1,z0,z1,spans}
}

export function roadCeiling(index,p,ref,r){
  if(!index)return Infinity
  let ceiling=Infinity
  for(const s of index.spans){
    if(ref>=s.high||p[0]<s.west-r||p[0]>s.east+r||p[1]<s.north-r||p[1]>s.south+r)continue
    const x=p[0]-s.a[0],z=p[1]-s.a[1],along=x*s.ux+z*s.uz,side=z*s.ux-x*s.uz
    if(along<s.lo-r||along>s.hi+r||Math.abs(side)>s.radius+r)continue
    if(s.barrel){
      const y=vaultCeiling(s.barrel,p,r)
      if(y>ref+.01&&y<ceiling)ceiling=y
    }
    for(const face of s.faces){
      if(side<face.left-r||side>face.right+r)continue
      const outer=face.bank<0?Math.min(face.right,side+r):Math.max(face.left,side-r)
      const y=s.y+along*s.slope+face.base+outer*face.bank
      if(y>ref+.01&&y<ceiling)ceiling=y
    }
  }
  return ceiling
}

// Clip the segment against all three axes of a sloped slab. This covers
// vertical and almost-parallel rays, including cameras entering a span
// partway along an orbit, without a sampling step that can miss thin decks.
export function castRoad(layers,p,y,q,z,r,bound){
  const dx=q[0]-p[0],dz=q[1]-p[1],dy=z-y
  const west=Math.min(p[0],q[0])-r,east=Math.max(p[0],q[0])+r
  const north=Math.min(p[1],q[1])-r,south=Math.max(p[1],q[1])+r
  const low=Math.min(y,z)-r,high=Math.max(y,z)+r
  let enter,leave
  function clip(x,d,a,b){
    if(Math.abs(d)<1e-12)return a<=x&&x<=b
    const i=(a-x)/d,j=(b-x)/d
    enter=Math.max(enter,Math.min(i,j))
    leave=Math.min(leave,Math.max(i,j))
    return enter<=leave
  }
  for(const {spans,x0,x1,z0,z1} of layers.values()){
    if(east<x0||west>x1||south<z0||north>z1)continue
    // A sector retains surveys from a halo. Never block the rest of
    // a long way in a neighbouring sector that has been unloaded.
    enter=0;leave=bound
    if(!clip(p[0],dx,x0-r,x1+r)||!clip(p[1],dz,z0-r,z1+r))continue
    const start=enter,end=leave
    for(const s of spans){
      if(s.low>high||s.high<low||s.east<west||s.west>east||s.south<north||s.north>south)continue
      const x=p[0]-s.a[0],h=p[1]-s.a[1]
      const along=x*s.ux+h*s.uz,forward=dx*s.ux+dz*s.uz
      const side=h*s.ux-x*s.uz,lateral=dz*s.ux-dx*s.uz
      enter=start;leave=Math.min(bound,end)
      if(!clip(along,forward,s.lo-r,s.hi+r)||!clip(side,lateral,-s.radius-r,s.radius+r))continue
      const a=enter,b=leave
      for(const face of s.faces){
        enter=a;leave=Math.min(b,bound)
        if(s.faces.length>1&&!clip(side,lateral,face.left-r,face.right+r))continue
        const height=y-s.y-along*s.slope-side*face.bank-face.base
        const climb=dy-forward*s.slope-lateral*face.bank
        const margin=r*Math.sqrt(1+s.slope*s.slope+face.bank*face.bank)
        if(clip(height,climb,-margin,face.depth+margin)){
          bound=Math.min(enter,bound)
          if(!bound)return 0
        }
      }
      // The opening runs with the river, which need not meet the road
      // square on. Clip to this deck first, then to each intrados chord.
      if(s.barrel){
        enter=a;leave=Math.min(b,bound)
        if(!clip(y-s.y-along*s.slope,dy-forward*s.slope,-Infinity,r*Math.hypot(1,s.slope)))continue
        const {across:[u,v],p:anchor,scale,panels}=s.barrel
        const x=(p[0]-anchor[0])*u+(p[1]-anchor[1])*v,delta=dx*u+dz*v
        const lo=enter,hi=leave
        for(const f of panels){
          enter=lo;leave=Math.min(hi,bound)
          if(!clip(x,delta,f.l-r*scale,f.h+r*scale))continue
          if(clip(y-f.base-x*f.grade,dy-delta*f.grade,-r*f.normal,Infinity)){
            bound=Math.min(bound,enter)
            if(!bound)return 0
          }
        }
      }
    }
  }
  return bound
}
