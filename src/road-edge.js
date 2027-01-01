// A road keeps the atlas carriageway. Margin is measured outwards from
// either asphalt edge. The extra reserves cover a wall face, planting
// canopy or free-standing furniture outside that strip.
import {add,bounds,clamp,dot,hits,lane,lerp,linedRoute,noise,pad,segDist2,segments,SIZE,vergeWalk,width} from './geo.js'
import {touchesJunction} from './junctions.js'
import {roadMaterials,roadSurface,villageLane} from './road-profile.js'

function profile(margin,walk=false,gravel=false){
  return Object.freeze({
    margin,walk,gravel,
    setback:margin+(walk?.025:0),
    garden:margin+(walk?.075:.44),
    grounds:margin+(walk?.405:.57),
    planting:margin+(walk?.235:.76)
  })
}

const pavement=profile(2.075,true)
const rough=profile(.5,false,true)
const plain=profile(.5)
// The cottage fronts own a narrow walk on one or both sides. Reserve it
// for vegetation without moving lots or assuming pavement in open fields.
const village=Object.freeze({...plain,planting:1.49})
// The paved strip can run up to an existing frontage. Keep the original
// reservations for walls, planting and gardens when resurfacing a verge.
const infill=Object.freeze({...plain,margin:pavement.margin,walk:true})
// Keep the setback below a bridge even where its deck has no verge.
const detached=Object.freeze({...plain,margin:0})

export function roadEdge(f){
  const t=f.tags
  if(t.tunnel||t.bridge&&!f.atGrade||f.rotary||t.sidewalk==='separate')return detached
  if(villageLane(t))return village
  if(vergeWalk(t,f.atGrade))return pavement
  if(f.pavedVerge)return infill
  if(!lane(t)||linedRoute(t)||f.isle||f.abbey||f.port||f.polder||f.hydro||f.ghost)return plain
  const surface=f.roadSurface||roadSurface(t)
  if(roadMaterials[surface]<24&&['residential','living_street','unclassified'].includes(t.highway))return rough
  return plain
}

// A soft verge on two-lane open roads. Keep hard motorway shoulders
// and authored approaches, sidewalks and village cross sections intact.
export function openVerge(f){
  const t=f.tags
  return linedRoute(t)&&t.highway!=='motorway'&&!(+t.lanes>2)&&!t.bridge&&!t.tunnel&&
    !f.atGrade&&!f.pass&&!f.isle&&!f.ghost&&!f.polder&&!f.abbey&&!f.hydro&&!f.port&&
    !villageLane(t)&&!roadEdge(f).walk&&roadEdge(f).margin>0&&roadMaterials[f.roadSurface||roadSurface(t)]<24
}

// Break the stone margin into long banks and shorter exposed chips.
// Anchor the samples at integer metres along the WORLD tangent. A tile
// clip, a reversed feature or a split segment retains the same pattern.
function looseWidth(p){
  const x=p[0],z=p[1]
  const bank=noise(8743,x/7.2,z/7.2)
  const chip=noise(617,x*.88,z*.88)
  return clamp(.04+bank*.54+chip*.24,0,rough.margin)
}
function depth(q,u){
  const s=dot(q,u),t=s-Math.floor(s)
  return (1-t)*looseWidth(add(q,u,-t))+t*looseWidth(add(q,u,1-t))
}

// Only the visible part of each segment is sampled. The polygons abut
// on their common integer stations and never extend into the traffic lane.
export function gravelStrips(f,box,emit){
  shoulderStrips(f,box,(a,b,c,d)=>emit(a,b,c,d),false)
}

function shoulderStrips(f,box,emit,includeBare){
  if(!roadEdge(f).gravel)return
  const half=width(f.tags)*.5
  segments(f,pad(box,half+rough.margin+2),(a,b,u,v,s,e,len)=>{
    const origin=dot(a,u)
    const first=Math.floor(origin+s),last=Math.ceil(origin+e)
    for(const side of [-1,1]){
      const edge=add(a,v,side*half)
      const at=k=>add(edge,u,clamp(k-origin,0,len))
      let p=at(first),start=depth(p,u)
      for(let k=first+1;k<=last;k++){
        const q=at(k),end=k-origin>len?depth(q,u):looseWidth(q)
        if(start||end||includeBare)emit(p,q,add(q,v,side*end),add(p,v,side*start),side)
        p=q;start=end
      }
    }
  })
}

// The grip solver evaluates the same linear interpolation without
// constructing polygons. A rounded end cap has no loose shoulder.
export function onGravel(p,a,b,u,half,distance){
  const dx=p[0]-a[0],dz=p[1]-a[1]
  const along=dx*u[0]+dz*u[1]
  if(along<0||(p[0]-b[0])*u[0]+(p[1]-b[1])*u[1]>0)return false
  const q=lerp(add(a,u,along),p,half/distance)
  return distance<half+depth(q,u)
}

// A strip can be narrower than one texel. Canvas antialiasing would
// interpolate its material number with the ground underneath. Test texel
// centres against the actual trapezoid instead, with a small local set
// of intersecting paths, driveways and other carriageways kept clear.
export function gravelPixels(tile,res,visit,bare){
  const roads=tile.fs.filter(f=>f.kind==='line'&&lane(f.tags)&&roadEdge(f).gravel)
  if(!roads.length)return
  const box=tile.box,scale=res/SIZE,near=[]
  for(const f of tile.fs){
    const t=f.tags
    if(f.kind==='point'&&t.highway==='turning_circle'){
      const a=f.p[0],r=+t.diameter*.5||7.5
      near.push({a,b:a,r2:r*r,box:pad(f.box,r)})
    }
    if(f.kind!=='line'||t.tunnel||!(t.highway||t.railway||t.waterway||t.aeroway))continue
    const r=width(t)*.5+(t.highway&&roadEdge(f).walk?pavement.margin:0)
    segments(f,pad(box,r+1),(a,b)=>{
      near.push({a,b,f,r2:r*r,box:pad(bounds([a,b]),r)})
    })
  }
  const x=p=>clamp((p-box[0])*scale,0,res)
  const z=p=>clamp((p-box[1])*scale,0,res)
  for(const f of roads)shoulderStrips(f,box,(a,b,c,d,side)=>{
    const dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz)
    if(len<1e-6)return
    const u=dx/len,v=dz/len
    // Ploughs follow the entire shoulder, including breaks between
    // gravel banks. Restrict the extra samples to that half-metre.
    const normal=[-v*side,u*side],inset=bare?Math.min(rough.margin,1.5/scale):0
    const rect=bare?bounds([add(a,normal,-inset),add(b,normal,-inset),
      add(a,normal,rough.margin),add(b,normal,rough.margin)]):bounds([a,b,c,d])
    const active=near.filter(e=>hits(e.box,rect))
    // The junction surface takes priority over loose gravel, as it does
    // for tyre contact. Include the painted half-width of the return.
    const returnBox=pad(rect,.165)
    const corners=tile.junctions?.filter(j=>hits(returnBox,j.box))
    const start=(d[1]-a[1])*u-(d[0]-a[0])*v,end=(c[1]-b[1])*u-(c[0]-b[0])*v
    const lo=Math.floor(x(rect[0])),top=Math.floor(z(rect[1]))
    const hi=Math.ceil(x(rect[2])),bottom=Math.ceil(z(rect[3]))
    for(let j=top;j<bottom;j++)for(let i=lo;i<hi;i++){
      const p=[box[0]+(i+.5)/scale,box[1]+(j+.5)/scale],px=p[0]-a[0],pz=p[1]-a[1]
      const along=px*u+pz*v,across=side*(pz*u-px*v)
      if(along<0||along>len||across< -inset||across>=rough.margin)continue
      const sample=across>=0&&across<side*(start+(end-start)*along/len)?visit:bare
      if(!sample)continue
      if(active.some(e=>(across>=0||e.f!==f)&&segDist2(p,e.a,e.b)<e.r2))continue
      if(corners?.length&&touchesJunction(corners,p,.165))continue
      sample((j*res+i)*4,across,f)
    }
  },!!bare)
}
