import {add,at,basis,dist,dist2,hash,inShape,lerp,normal,segDist2,sub,unit,width} from '../geo.js'
import {T} from '../surfaces.js'

const names={
  homes:'Houses',cottage:'Cottage',farm:'Farm',camp:'Camp',ruin:'Ruins',
  depot:'Freight depot',shop:'Shop',salvage:'Scrapyard',works:'Construction site',
  fuel:'Petrol station',quarry:'Quarry',substation:'Substation',relay:'Radio mast',
  checkpoint:'Checkpoint',layby:'Lay-by',well:'Well',water:'Water tower'
}
export const holdingName=g=>names[g.kind]+' · '+g.name
const water=g=>g.kind==='water'||g.kind==='well'

// Occupy one surveyed point, never shuffle a blocked sign into another
// sector. Check the whole board against sidewalks and traffic before
// reserving a label, a collider or any geometry.
function clear(tile,p){
  if(!tile.owns(p)||tile.blocks.some(f=>inShape(p,f)))return false
  if(tile.solids.some(s=>segDist2(p,s.a,s.b)<(s.r+1.36)**2))return false
  if(tile.vehicles.some(v=>dist2(p,v.p)<3.94**2)||tile.wrecks.some(v=>dist2(p,v.p)<3.94**2))return false
  for(const f of tile.paths){
    if(f.tags.tunnel||f.tags.bridge)continue
    const gap=width(f.tags)/2+1.49
    for(let i=1;i<f.p.length;i++)if(segDist2(p,f.p[i-1],f.p[i])<gap*gap)return false
  }
  return true
}

function fingerpost(tile,p,u,g,metres){
  if(!clear(tile,p))return
  const m=tile.base,n=tile.near,y=tile.h(p),q=basis(p,u)
  const c=water(g)?0x2e6581:g.kind==='relay'||g.kind==='quarry'?0x8e4a35:0x43634f
  const trail=metres!=null
  m.box(p,y-.14,.167,2.81,.16,0x79563d,T.wood,u)
  tile.solid(p,p,y-.14,2.81,null,.109)
  n.box(p,y+.8,.174,.28,.172,0xd2c79a,T.enamel,u)
  if(!trail&&g.kind==='ruin'){
    // A broken trail blaze still identifies the way back from an old ruin.
    m.box(p,y+1.6,.22,.43,.22,0xaf5937,T.rust,u)
    return
  }
  m.box(p,y+1.72,2.31,.72,.14,c,T.enamel,u,true)
  tile.solid(q(-1.15,0),q(1.15,0),y+1.72,.72,null,.076)
  for(const side of trail?[-1]:[-1,1]){
    const z=side*.087
    const text=trail?names[g.kind]+' · '+Math.round(metres/5)*5+' m':g.name
    tile.label(q(0,z),u,y+1.81,2.14,.51,text,c,side)
  }
  const mark=0xf1e1b9
  if(water(g)){
    m.box(p,y+2.53,.77,.73,.132,0x2e6581,T.enamel,u)
    for(const s of [-1,1]){
      const z=s*.078
      n.tri(at(q(-s*.172,z),y+2.84),at(q(s*.172,z),y+2.84),at(q(0,z),y+3.16),mark)
      n.tri(at(q(-s*.172,z),y+2.84),at(q(0,z),y+2.65),at(q(s*.172,z),y+2.84),mark)
    }
  }else{
    const point=y+3.06
    for(const s of [-1,1])m.beam(at(q(s*.41,0),y+2.63),at(p,point),.067,mark,T.enamel,4)
    m.box(p,y+2.48,.106,.57,.115,mark,T.enamel,u)
  }
}

function approach(tile,f){
  // The last control point is the public road, not the parcel gate.
  // Measure the remaining distance along the curve, including doglegs.
  const points=f.p,side=hash(f.id)&1?1:-1
  let length=0,offset=11.8,p,u
  for(let i=points.length-1;i>0;i--){
    const a=points[i],b=points[i-1],d=dist(a,b)
    if(!p&&d>=offset){
      const v=unit(sub(b,a))
      u=[v[1],-v[0]]
      p=add(lerp(a,b,offset/d),u,side*(width(f.tags)/2+1.94))
    }
    length+=d;offset-=d
  }
  if(p&&length>38)fingerpost(tile,p,u,f.fringe,length-11.8)
}

export function holdingSigns(tile){
  for(const f of tile.fs){
    const g=f.fringe
    if(!g)continue
    if(g.part==='trail'&&g.road)approach(tile,f)
    if(g.part!=='yard'||g.road||g.kind==='quarry')continue
    const side=hash(g.id)&1?1:-1
    const p=add(add(g.centre,normal(g.u),1.33-g.d/2),g.u,side*4.96)
    fingerpost(tile,p,g.u,g)
  }
}
