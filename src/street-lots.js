import {onIslandShelf} from '../Elsewhere/src/isles.js'
import {add,area,bounds,centerBox,centroid,contains,dist2,dot,hits,inside,inShape,intersection,lerp,nearest,normal,pad,segDist2,street,sub,unit,water,width} from './geo.js'
import {roadEdge} from './road-edge.js'
import {surfaceRoads,isLooseRoad} from './road-profile.js'
import {cityAt} from './regions.js'
import {waystationPlots} from './venues/waystation-sites.js'
import {highwayStops} from './highway-stops.js'

// The atlas reserves 2 m from the centre of some local links. A two-lane
// road here can be 7.1 m across before its pavement. Fit the actual road
// surface once per region, before choosing tile ownership or building rooms.
function corridors(fs,box){
  // Clamp the grid to the sampled region. A diagonal intercity segment
  // can extend kilometres beyond either end of this query.
  const step=40,cols=Math.ceil((box[2]-box[0])/step)+1,rows=Math.ceil((box[3]-box[1])/step)+1
  const cells=[]
  const xOf=x=>Math.max(0,Math.min(cols-1,Math.floor((x-box[0])/step)))
  const yOf=y=>Math.max(0,Math.min(rows-1,Math.floor((y-box[1])/step)))
  function each(b,fn){
    const x0=xOf(b[0]),x1=xOf(b[2]),y0=yOf(b[1]),y1=yOf(b[3])
    for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++)if(fn(x+cols*y))return true
    return false
  }
  function insert(f,i,a,b,r){
    const buffer=pad(bounds([a,b]),r)
    if(!hits(buffer,box))return
    const [nx,ny]=normal(unit(sub(b,a)))
    const road={id:f.id,i,a,b,r,buffer,nx,ny}
    each(buffer,k=>{(cells[k]??=[]).push(road)})
  }
  for(const f of fs){
    const t=f.tags
    // A private driveway terminates on the facade.
    if(!t.highway||t.tunnel||t.service==='driveway')continue
    if(f.kind==='line'&&(street(t)||t.highway==='track'||f.rotary?.kind==='walk')){
      const r=width(t)/2+roadEdge(f).setback
      for(let i=1;i<f.p.length;i++)insert(f,i,f.p[i-1],f.p[i],r)
    }else if(f.kind==='point'&&t.highway==='turning_circle'){
      insert(f,0,f.p[0],f.p[0],(+t.diameter/2||7.5)+.5)
    }
  }
  if(!cells.length)return
  return f=>{
    if(!each(f.box,k=>cells[k]?.some(road=>touches(f,road))))return
    const near=new Set()
    each(f.box,k=>{if(cells[k])for(const road of cells[k])if(hits(f.box,road.buffer))near.add(road)})
    return [...near]
  }
}

// Test edges in both directions, including a road ending or bending in
// the middle of a long wall, even when every corner is clear.
function touches(f,{a,b,r,buffer,nx,ny}){
  const box=f.box
  if(!hits(box,buffer))return false
  // Reject long diagonal links by projecting the extent onto the road normal.
  if(nx*(box[nx>0?0:2]-a[0])+ny*(box[ny>0?1:3]-a[1])>r||
      nx*(box[nx>0?2:0]-a[0])+ny*(box[ny>0?3:1]-a[1])< -r)return false
  const ps=f.p,limit=r*r
  // Narrow this to the actual footprint before testing the rounded ends.
  let left=true,right=true
  for(const p of ps){
    const d=(p[0]-a[0])*nx+(p[1]-a[1])*ny
    if(d<r)left=false
    if(d> -r)right=false
  }
  if(left||right)return false
  if(nearWall(ps,a,b,limit))return true
  if(!contains(a,ps)&&!contains(b,ps))return false
  // A service lane entirely within an open courtyard is already clear.
  return !f.holes?.some(h=>contains(a,h)&&contains(b,h)&&!nearWall(h,a,b,limit))
}
function nearWall(ps,a,b,limit){
  for(let i=0,j=ps.length-1;i<ps.length;j=i++){
    const u=ps[j],v=ps[i]
    if(segDist2(u,a,b)<limit||segDist2(a,u,v)<limit||segDist2(b,u,v)<limit||intersection(u,v,a,b))return true
  }
  return false
}
function fit(ps,{a,b,r}){
  let direction,d=Infinity,longest=0,axis
  function check(p,q){
    const gap=dist2(p,q)
    if(gap<d){d=gap;direction=sub(p,q)}
  }
  for(let i=0,j=ps.length-1;i<ps.length;j=i++){
    const u=ps[j],v=ps[i],length=dist2(u,v)
    if(length>longest){longest=length;axis=unit(sub(u,v))}
    check(u,nearest(u,a,b))
    check(nearest(a,u,v),a)
    check(nearest(b,u,v),b)
  }
  if(!axis)return
  const centre=centroid(ps),away=sub(centre,nearest(centre,a,b))
  if(d<=1e-8)direction=dot(away,away)>1e-8?away:a===b?axis:normal(sub(b,a))
  const n=unit(direction)
  if(dot(n,away)<0){n[0]*=-1;n[1]*=-1}
  const limit=Math.max(dot(n,a),dot(n,b))+r+.02
  // Contract perpendicular to an existing wall and keep the opposite wall
  // fixed. This preserves roof axes, holes, notches and the doorway edge.
  let best=1,move
  for(const u of [axis,normal(axis)]){
    if(dot(n,u)<0){u[0]*=-1;u[1]*=-1}
    const far=Math.max(...ps.map(p=>dot(u,p))),factor=dot(n,u)
    if(factor<1e-7)continue
    let k=0
    for(const p of ps){
      const lack=limit-dot(p,n)
      if(lack>0)k=Math.max(k,lack/Math.max(1e-8,(far-dot(u,p))*factor))
    }
    if(k<best){best=k;move=p=>add(p,u,k*(far-dot(u,p)))}
  }
  if(best<.5)return move
  // At a sharp corner both wall directions can be constrained. Retain a
  // similar shape about the furthest corner if that saves more floor area.
  const far=ps.reduce((q,p)=>dot(n,p)>dot(n,q)?p:q)
  const hi=dot(n,far),lo=Math.min(...ps.map(p=>dot(n,p)))
  const k=(hi-limit)/(hi-lo)
  return k>0&&k*k>1-best?p=>lerp(far,p,k):move
}
function refit(f,near){
  const steps=[]
  let p=f.p,box=f.box,holes=f.holes
  // Correcting an angled street can expose a second wall to an adjacent
  // aisle. Recheck both clearances before accepting the finished footprint.
  for(let pass=0;pass<4;pass++){
    const before=steps.length
    for(const road of near){
      if(!touches({p,box,holes},road))continue
      const step=fit(p,road)
      if(!step)return
      steps.push(step)
      p=p.map(step);box=bounds(p)
      if(holes)holes=holes.map(ring=>ring.map(step))
    }
    if(steps.length===before)break
  }
  const move=q=>steps.reduce((p,step)=>step(p),q)
  const updated={...f,p,box}
  if(holes)updated.holes=holes
  // A plot entirely consumed by the roadway cannot host a physical shell.
  if(Math.abs(area(p))<1||near.some(road=>touches(updated,road)))return
  return {updated,move}
}

function crosses(deck,f){
  if(!hits(deck.box,f.box))return false
  const area=f.kind==='area'
  if(area&&inShape(deck.p[0],f))return true
  for(let i=1;i<deck.p.length;i++){
    for(let j=area?0:1;j<f.p.length;j++){
      const hit=intersection(deck.p[i-1],deck.p[i],f.p.at(j-1),f.p[j])
      if(!hit)continue
      // A slip road meeting the motorway at its tip is not a crossing.
      if(!f.tags.highway||dist2(hit.p,deck.p[0])>1e-6&&dist2(hit.p,deck.p.at(-1))>1e-6)return true
    }
  }
  return false
}

// The atlas splits ways at motorways for routing and map stacking. Without
// a surveyed deck both roads share the terrain. Resolve the full ways here,
// before sector clipping, including any parallel pavement or cycleway.
function groundCrossings(fs){
  const roads=fs.filter(f=>f.kind==='line'&&f.tags.highway==='motorway'&&!f.tags.bridge&&!f.tags.tunnel)
  if(!roads.length)return fs
  let wet,out=fs
  for(let i=0;i<fs.length;i++){
    const f=fs[i]
    if(f.kind!=='line'||!f.tags.highway||!f.tags.bridge||f.structure||f.transit||f.stratum||f.pass)continue
    if(!roads.some(road=>crosses(f,road)))continue
    // A single span can cross both a carriageway and an open channel.
    wet??=fs.filter(g=>g.kind!=='point'&&water(g.tags)&&!g.tags.tunnel&&!g.tags.covered)
    if(wet.some(g=>crosses(f,g)))continue
    if(out===fs)out=fs.slice()
    out[i]={...f,atGrade:true}
  }
  return out
}

// Local cuts through built-up blocks have no separate footway in the
// atlas. Finish the existing verge without moving the street or its lots.
// Classify the complete way in its parent town, independent of the
// visible shops, the zoom level or the order sectors are loaded.
function townPavements(world,fs){
  let out=fs
  for(let i=0;i<fs.length;i++){
    const f=fs[i],t=f.tags
    if(t.highway!=='residential'||f.kind!=='line'||f.tier!==3||!t.name||
      !/^p[01]\/-?\d+\/-?\d+\/b[^/]+\/s$/.test(f.id)||f.p.length<2)continue
    if(t.sidewalk!==undefined||t.foot==='no'||['private','no','customers'].includes(t.access)||
      t.bridge||t.tunnel||t.junction||+t.layer||f.rotary||f.ghost||f.isle||f.port||f.hydro||
      f.polder||f.abbey||f.campus||f.stratum||!(+t.maxspeed>0&&+t.maxspeed<=30)||
      width(t)<5||isLooseRoad(t,f.roadSurface))continue
    const a=f.p[0],town=cityAt(world,f.id,a)
    if(!town?.center)continue
    const mid=lerp(a,f.p.at(-1),.5)
    // Match the limit of the main district in the atlas districtPlan.
    if(dist2(mid,town.center)>=(town.metro?1940:town.radius*.34)**2)continue
    if(out===fs)out=fs.slice()
    out[i]={...f,pavedVerge:true}
  }
  return out
}

export function streetFeatures(world,box,zoom=19,source=world.query(box,zoom)){
  if(onIslandShelf(world,box))return source
  const roads=groundCrossings(surfaceRoads(source,world.s))
  const stops=highwayStops(world,roads,box,zoom)
  const fs=fitLots(waystationPlots(world,stops,box,zoom),box)
  return townPavements(world,pairStores(world,fs,box))
}

// A large holding may have two sheds, one on each side of the drive.
// The atlas clips each separately. At a crop boundary recover the whole
// yard so the store keeps the same role even in a one-building query.
function pairStores(world,fs,box){
  let out=fs
  for(let i=0;i<fs.length;i++){
    const f=fs[i]
    if(f.tags.building!=='shed'||!/\/farm\d+\/store$/.test(f.id))continue
    const id=f.id.slice(0,-6)+'/shed',p=centroid(f.p)
    let yard=fs,shed=fs.find(g=>g.id===id)
    if(!shed&&world.query&&!inside(p,pad(box,-96))){
      // The widest farmyard is 88 m. Refit against the same road
      // margins without recursively asking for another street survey.
      const local=centerBox(p,96)
      yard=fitLots(groundCrossings(surfaceRoads(world.query(local,19),world.s)),local)
      shed=yard.find(g=>g.id===id)
    }
    if(!shed||shed.tags.building!=='shed')continue
    if(yard.some(g=>g.kind==='point'&&(g.tags.shop||g.tags.amenity||g.tags.tourism||g.tags.office)&&
      (inShape(g.p[0],f)||inShape(g.p[0],shed)||g.id.startsWith(id+'/')||g.id.startsWith(f.id+'/'))))continue
    if(out===fs)out=fs.slice()
    out[i]={...f,farmShed:shed}
  }
  return out
}

function fitLots(fs,box){
  const conflicts=corridors(fs,box)
  if(!conflicts)return fs
  const lots=new Map()
  for(const f of fs){
    if(f.port||f.campus||f.abbey||f.ghost||f.hydro||f.polder||!f.tags.building||f.kind!=='area'||f.p.length<3)continue
    const lot=f.box?f:{...f,box:bounds(f.p)}
    const near=conflicts(lot)
    if(!near)continue
    near.sort((a,b)=>a.id===b.id?a.i-b.i:a.id<b.id?-1:1)
    lots.set(f.id,refit(lot,near))
  }
  if(!lots.size)return fs
  // The generator caches these records. Copy only the fitted buildings,
  // door and business pins, and the building end of each private approach.
  const out=[]
  for(const f of fs){
    if(lots.has(f.id)){
      const lot=lots.get(f.id)
      if(lot)out.push(lot.updated)
      continue
    }
    const t=f.tags
    const attached=f.kind==='point'&&(t.entrance||t.shop||t.amenity||t.tourism||t.office||f.id.endsWith('/business'))||
      f.kind==='line'&&(f.id.endsWith('/access')||f.id.endsWith('/drive'))
    if(!attached){out.push(f);continue}
    const split=f.id.lastIndexOf('/'),id=f.id.slice(0,split)
    if(split<0||!lots.has(id)){out.push(f);continue}
    const lot=lots.get(id)
    if(!lot)continue
    const p=f.p.slice()
    p[p.length-1]=lot.move(p.at(-1))
    out.push({...f,p,box:bounds(p)})
  }
  return out
}
