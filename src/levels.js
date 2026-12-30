import {structureAt} from '../Elsewhere/src/grade.js'
import {add,bounds,dist2,inShape,inside,nearest,rect,segDist2,sub,unit,pad,width} from './geo.js'

// Keep full source geometry in the small halo of each sector. The owner
// draws a stair just once, but a neighbouring sector must also support feet.
export function walkSurface(f,stacked=false){
  const path=f.kind==='line',r=path?width(f.tags)*.5:0
  return {id:f.id,box:r?pad(f.box,r):f.box,p:f.p,holes:f.holes,r,structure:f.structure,stacked}
}
export function supportPoint(s,p){
  if(!inside(p,s.box))return
  // Fill the outer wedge at a bend. An exposed road bed finishes at its
  // last station. Extending its level over the descending approach would
  // create a step one lane radius beyond the joint.
  if(s.round&&s.r&&s.p.some((q,i)=>
    (!s.pass||s.kind!=='mountain'||(i>0&&i<s.p.length-1))&&
    (q[0]-p[0])**2+(q[1]-p[1])**2<s.r**2))return structureAt(s.structure,p)
  if(!s.r)return inShape(p,s)?structureAt(s.structure,p):undefined
  for(let i=1;i<s.p.length;i++){
    const a=s.p[i-1],b=s.p[i],dx=b[0]-a[0],dz=b[1]-a[1]
    // Fill the outside of a bend in a mitered river deck. Keep the two
    // end faces square so support changes over precisely at the joint.
    if(s.slab&&i>1&&dist2(p,a)<=s.r*s.r)return structureAt(s.structure,p)
    const along=(p[0]-a[0])*dx+(p[1]-a[1])*dz
    if(along<-.00001||along>dx*dx+dz*dz+.00001)continue
    if(segDist2(p,a,b)<=s.r*s.r)return structureAt(s.structure,p)
  }
}
// On a climb the bonnet can reach a pier higher than the rear axle.
// Use the last grounded position to identify the actual deck, then check
// the bearing at the contact station. Both ends of a wet approach can
// have separate surfaces under the same road ID. Only bearings beneath
// the running surface are tagged, leaving the parapets and wings solid.
export function coveredBridgeSupport(space,s,from,ground,to=from){
  if(!s.underBridge)return false
  const crossings=space.get(from)?.crossings
  if(!crossings||!Number.isFinite(ground))return false
  for(const deck of crossings){
    if(!deck.road||deck.id!==s.underBridge)continue
    const y=supportPoint(deck,from)
    if(y===undefined||Math.abs(y-ground)>=.05)continue
    if(to!==from&&supportPoint(deck,to)===undefined)continue
    if(supportPoint(deck,nearest(to,s.a,s.b))>s.y+s.h+.015)return true
  }
  return false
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

// A quay is solid at the surface, even if its underlying terrain is sea.
// Keep the surveyed approach in the neighbouring sector too. Its lane can
// overlap the boundary while its centreline still lies on the other side.
export function quaySurfaces(fs){
  const quays=[]
  for(const f of fs){
    if(f.ghost){
      if(f.tags.building==='ruins')quays.push(walkSurface(f))
      continue
    }
    if(f.abbey){
      const k=f.abbey.kind
      if(['court','forecourt','shelf','flight','shelf-steps','bridge','turn'].includes(k))quays.push(walkSurface(f))
      // Include the outside corner where neither centreline supports a foot.
      if(k==='turn'){
        const u=unit(sub(f.p[1],f.p[0]))
        for(const corner of f.p.slice(f.abbey.index?1:0,-1)){
          const p=rect(corner,u,3.2,3.2)
          quays.push(walkSurface({...f,kind:'area',p,box:bounds(p)}))
        }
      }
      continue
    }
    if(f.polder){
      if(['landing','gangway','quay'].includes(f.polder.kind))quays.push(walkSurface(f))
      if(f.polder.kind==='bridge'){
        // Direct visits over a canal start on deck. On either bank the
        // default is the towpath, which runs beneath the raised span.
        const {centre,u,span}=f.polder
        const p=[add(centre,u,12-span),add(centre,u,span-12)]
        quays.push({...walkSurface({...f,p,box:bounds(p)}),overWater:true})
      }
      continue
    }
    if(f.hydro&&['crest','platform','catwalk'].includes(f.hydro.kind)){quays.push(walkSurface(f));continue}
    if(!f.port||!['deck','access','walk'].includes(f.port.kind))continue
    quays.push(walkSurface(f))
  }
  return quays
}
export function quayHeight(quays,p,ref){
  if(!quays?.length)return
  for(const s of quays){
    const h=supportPoint(s,p)
    if(h!==undefined&&(!s.overWater||ref==null||Math.abs(h-ref)<=1))return h
  }
}

export function onObservationDeck(g){
  return !!g.space.get(g.p)?.observation&&g.space.publicFloor(g.p,g.y)?.kind==='observation'
}

// Use a surveyed floor only when the current vertical position can
// reach it. In particular, a surface query never jumps onto a viaduct.
export function publicFloor(surfaces,p,ref,vehicle=false){
  if(!surfaces?.length||!Number.isFinite(ref))return
  let best,score=Infinity
  for(const s of surfaces){
    if(!s.stacked||vehicle&&!s.pass&&s.kind!=='viaduct')continue
    const y=supportPoint(s,p)
    if(y==null||Math.abs(y-ref)>(s.pass?2.4:.95))continue
    if(!s.isle&&!s.pass)return {id:s.id,kind:s.kind,y,...s.upperRoad&&{upperRoad:true}}
    // At a stair or ramp landing both floors can be reachable. Follow
    // the closest path in plan, using the height difference only to
    // settle ties. Otherwise the flat apron wins until the steps are
    // already too high to reach. A deck fills the gaps between paths.
    let d=64
    if(s.r){
      d=Infinity
      for(let i=1;i<s.p.length;i++)d=Math.min(d,segDist2(p,s.p[i-1],s.p[i]))
    }
    const rank=d+.03*(y-ref)**2
    if(rank<score){
      score=rank
      best={id:s.id,kind:s.kind,y,floodable:s.floodable}
    }
  }
  return best
}
