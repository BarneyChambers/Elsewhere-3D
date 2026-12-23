import {add,area,centerBox,contains,dist,dist2,gridHash,hash,hits,inside,mix,pad,roll,segDist2,sub,unit,water,width} from './geo.js'

// Both sides of a sector boundary need the same unpaved islands. Check
// potential shrub and tree sites using the four-metre vegetation lattice,
// including the neighbour's unopened cell. Never suppress an actual trunk.
function plantingRoom(p,r,walks,seed,seat){
  const cells=Math.ceil((r+2)/4)
  const x=Math.floor(p[0]/4),z=Math.floor(p[1]/4)
  for(let i=x-cells;i<=x+cells;i++)for(let j=z-cells;j<=z+cells;j++){
    const h=gridHash(seed+3757,i,j),pick=roll(h,3)
    if(pick>=(seat?.071:.144))continue
    const q=[4*i+mix(.22,3.78,roll(h,1)),4*j+mix(.22,3.78,roll(h,2))]
    if(walks.some(w=>segDist2(q,w.a,w.b)<(w.half+.56)**2))continue
    r=Math.min(r,dist(p,q)-(seat?0:1.24))
  }
  return r
}

function edge(p,ps){
  let gap=Infinity
  for(let i=0;i<ps.length;i++)gap=Math.min(gap,segDist2(p,ps[i],ps.at(i-1)))
  return Math.sqrt(gap)
}
function roomAt(tile,lot,p,walks,seat){
  let r=Math.min(seat?5:10,edge(p,lot.p))
  const box=centerBox(p,r+8)
  for(const f of tile.fs){
    if(f===lot||!hits(box,f.box))continue
    const t=f.tags
    if(f.kind==='point'){
      if(f===seat)continue
      if(t.natural==='tree'||t.amenity||t.highway||t.entrance||t.railway)r=Math.min(r,dist(p,f.p[0]))
    }else if(f.kind==='line'){
      if(t.tunnel||!(t.highway||t.railway||t.waterway||t.aeroway||t.barrier))continue
      if(walks.some(w=>w.id===f.id))continue
      const w=t.barrier?.21:width(t)*.5
      for(let i=1;i<f.p.length;i++)r=Math.min(r,Math.sqrt(segDist2(p,f.p[i-1],f.p[i]))-w)
    }else if(t.building||t.leisure||t.amenity==='parking'||t['area:highway']||t.aeroway||t.railway||water(t)){
      if(contains(p,f.p))return 0
      r=Math.min(r,edge(p,f.p))
    }
    if(r<2.5)return 0
  }
  return plantingRoom(p,r,walks,tile.seed,seat)
}

// Work from a real junction or a real park bench. Parks with split bridge
// walks, incomplete chains and detached picnic clearings keep their survey.
export function parkPlan(tile,lot){
  if(!lot.id.endsWith('/use')||lot.holes?.length)return
  const id=lot.id.slice(0,-4),walks=[],box=pad(tile.box,13)
  let center
  for(let i=0;i<4;i++){
    const f=tile.ids.get(id+'/walk'+i)
    if(!f)continue
    const {tags:t,p}=f
    if(t.bridge||t.tunnel||t.highway!=='footway'||p.length!==2)return
    const [a,b]=p
    if(dist2(a,b)<8**2||center&&dist2(b,center)>.01)return
    center=b
    walks.push({id:f.id,a,b,u:unit(sub(a,b)),half:width(t)*.5})
  }
  const seat=tile.ids.get(id+'/bench')
  if(!walks.length||!contains(center,lot.p))return
  const theme=hash(lot.id,tile.seed)
  let hub,shelter
  if(walks.length>1&&inside(center,box)){
    const room=roomAt(tile,lot,center,walks,null)
    const compact=room<4.51
    const r=Math.min(7.38,Math.sqrt(Math.abs(area(lot.p)))*.062,room-(compact?.428:1.74))
    if(r>=2.3)hub={p:center,r,compact,u:walks[0].u}
  }
  if(seat?.tags.amenity==='bench'&&inside(seat.p[0],box)){
    const p=seat.p[0]
    if(roomAt(tile,lot,p,walks,seat)>3.65)shelter={id:seat.id,p}
  }
  if(hub||shelter)return {theme,hub,shelter,walks}
}

// The same paving crosses the sector edge. Only the owner of the real
// seat can add a roof and its shadow to the existing supports.
export function parkSeat(tile,{shelter}){
  if(shelter&&tile.owns(shelter.p))return tile.fixtures.find(f=>f.type==='seat'&&f.id===shelter.id)
}

// Omit only the tuft geometry. The regular draws, forage and ground
// material outside the inlay stay exactly where the vegetation pass put them.
export function pavedGarden(tile,p){
  return tile.gardenCourts?.some(({hub,shelter})=>hub&&dist2(hub.p,p)<(hub.r+.19)**2||
    shelter&&dist2(shelter.p,p)<1.74**2)
}

export function bedSpans({hub,walks}){
  if(!hub||hub.compact)return []
  const count=Math.ceil((hub.r+.77)*Math.PI*2/.694)
  const points=[]
  for(let i=0;i<count;i++){
    const a=i*Math.PI*2/count,d=[Math.cos(a),Math.sin(a)]
    const p=add(hub.p,d,hub.r+.82)
    const margin=walks.every(w=>segDist2(p,w.a,w.b)>(w.half+1.12)**2)
    points.push(margin?{p,d}:null)
  }
  const runs=[]
  for(let i=0;i<count;i++){
    const a=points[i],b=points[(i+1)%count]
    if(a&&b)runs.push({a,b,i,first:!points.at(i-1),last:!points[(i+2)%count]})
  }
  return runs
}
