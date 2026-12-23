import {SIZE,HALF,dist2,clamp,linedRoute,stripeSpan} from './geo.js'
import {roadMaterials,roadSurface} from './road-profile.js'

// A host can be split into pieces at a speed limit, sector or roundabout.
// Its surveyed end is stable even if its display name and section ID differ.
export function approachFinish(a,roads){
  const f=roads.find(f=>dist2(f.p[0],a.join)<.0001||dist2(f.p.at(-1),a.join)<.0001)
  const surface=f?.roadSurface||roadSurface(f?.tags||{})
  const marked=!!f&&linedRoute(f.tags)&&roadMaterials[surface]<24
  // The street draws two nested strokes, leaving a 180 mm edge stripe.
  const inset=marked?a.w-stripeSpan(f.tags,a.w*2)*.5+.09:.51
  return {...a,surface,inset,marked}
}

// The painted nose must actually surround its stone island. Leave the
// walking strip behind it open, including when a crossing is unmarked.
export function refuge(a){
  const front=a.line+.36,back=Math.min(a.depth-.44,a.crossing-1.53)
  const crossing=a.crossing-a.line>4.25&&a.crossing-Math.max(...a.edges)>1
  return {front,back,raised:back-front>=2.1,crossing}
}

// Fade the bitumen layer into the aggregate under the wheels. Neutral
// codes 3 and 4 still mean an untouched texel. Six other codes describe
// a worn binder. No change to surface class, markings, shadows or water.
const exposure=[4,5,6,7,0,1,2]
const {fresh_asphalt:fresh,worn_asphalt:worn,patched_asphalt:patched,chipseal,asphalt}=roadMaterials
export function blendApproaches(mask,res,tile){
  if(!tile.junctions?.length)return
  const step=SIZE/res
  for(const j of tile.junctions)if(j.circle)for(const a of j.arms){
    const m=roadMaterials[a.surface]
    // Slabs, bricks and cobbles keep a deliberate construction joint.
    if(m!==asphalt&&m!==worn&&m!==patched&&m!==chipseal)continue
    const [u,v]=a.u
    const cx=a.origin[0]-tile.origin[0]+HALF+a.depth*u
    const cz=a.origin[1]-tile.origin[1]+HALF+a.depth*v
    const reach=Math.min(4.28,a.depth-a.line+.15)
    const outer=Math.max(0,Math.min(2.93,a.limit-a.depth))
    const d=Math.max(reach,outer),w=a.w+.035
    const rx=d*Math.abs(u)+w*Math.abs(v),rz=d*Math.abs(v)+w*Math.abs(u)
    const x0=Math.max(0,Math.floor((cx-rx)/step)),x1=Math.min(res,Math.ceil((cx+rx)/step))
    const z0=Math.max(0,Math.floor((cz-rz)/step)),z1=Math.min(res,Math.ceil((cz+rz)/step))
    for(let z=z0;z<z1;z++)for(let x=x0;x<x1;x++){
      const dx=(x+.5)*step-cx,dz=(z+.5)*step-cz
      const s=u*dx+v*dz,b=Math.abs(u*dz-v*dx)
      if(b>w||s< -reach||s>outer)continue
      const k=(z*res+x)*4,material=mask[k]>>3
      if(mask[k+3]!==255||material!==fresh&&(material!==m||m===asphalt))continue
      // Blend both sides into ordinary aggregate at the cut. Wheel
      // tracks wear a little farther in than the edges and centreline.
      const tyre=Math.abs(Math.abs(b-a.w*.5)-.79)
      const taper=1+.24*clamp(1-tyre*2.1,0,1)
      const t=clamp(1-(Math.abs(s)-.19)/(taper*(s<=0?reach:outer)),0,1)
      if(t<=0)continue
      const amount=Math.round(6*t*t*(3-2*t))
      mask[k]=material*8+exposure[amount]
    }
  }
}
