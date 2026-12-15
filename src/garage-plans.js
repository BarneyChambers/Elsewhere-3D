import {entry,businessAt} from './buildings.js'
import {cityAt,massing} from './regions.js'
import {neighbourhood} from './neighbourhoods.js'
import {domestic} from './plots.js'
import {insideFloor,walkingGrid} from './floor-space.js'
import {fitStairs,reserved} from './stairs.js'
import {livingSpace} from './garage-space.js'
import {add,area,bounds,centroid,clip,dist,dot,hash,hits,inside,inShape,lane,line,normal,pad,sub,unit,water,width} from './geo.js'

// Intersect the actual edge of the lane with the proposed garage centre.
// A right of way, steps, a path or a motorway is not a drivable frontage.
function roadEnd(tile,p,out){
  let best
  for(const f of tile.paths){
    const t=f.tags
    if(!lane(t)||t.tunnel||t.bridge||t.access==='no'||['motorway','trunk','pedestrian'].includes(t.highway))continue
    if(!inside(p,pad(f.box,22)))continue
    for(let j=1;j<f.p.length;j++){
      const a=f.p[j-1],b=f.p[j],u=unit(sub(b,a)),v=normal(u)
      const cross=dot(out,v)
      if(Math.abs(cross)<.92)continue
      const d=dot(sub(a,p),v)/cross
      if(d<0||d>22||d>=(best?.d??Infinity))continue
      const along=dot(sub(add(p,out,d),a),u)
      if(along<0||along>dist(a,b))continue
      const end=d-width(t)*.5/Math.abs(cross)
      if(end>1.18)best={d,end,f}
    }
  }
  return best
}

function clearDrive(tile,f,g,road){
  const {u,out,door:p}=g
  const end=add(p,out,road.d)
  const box=pad(bounds([p,end]),5)
  const local=q=>{
    const v=sub(q,p)
    return [dot(v,u),dot(v,out)]
  }
  for(const o of tile.fs){
    if(o===road.f||o.id===f.id+'/access'||!hits(box,o.box))continue
    const t=o.tags
    if(o.kind==='point'){
      if(!t.barrier&&!t.natural&&!t.highway&&!t.entrance&&!t.power)continue
      if(inside(local(o.p[0]),[-2.31,-.21,2.31,road.end+1]))return false
      continue
    }
    if(o.kind==='line'){
      if(t.tunnel||!t.barrier&&!t.railway&&!t.waterway&&!t.aeroway&&!t.highway)continue
      if(t.highway==='footway'&&t.footway==='sidewalk')continue
    }else{
      if(!t.building&&!t.aeroway&&!water(t)&&!t['area:highway']&&t.amenity!=='parking'&&t.leisure!=='pitch')continue
      if(o!==f&&inShape(p,o))return false
    }
    // A wing or courtyard wall of the same house can block its own drive.
    // Test every segment, including obstacles lying between sample points.
    const line=o.kind==='line'
    const half=g.w*.5+(line?(t.barrier?.29:width(t)*.5):.267)
    const range=[-half,.03,half,road.end+.104]
    let a=local(o.p[0])
    for(let i=1;i<o.p.length+(line?0:1);i++){
      const b=local(o.p[i%o.p.length])
      if(clip(a,b,range))return false
      a=b
    }
  }
  return true
}

function candidate(tile,f,e,tier,side,region){
  const {u,out}=e
  const space=dist(e.p,f.p[side<0?e.wall:(e.wall+1)%f.p.length])
  const width=Math.min(4.54,space-1.5),d=7.08
  if(width<3.94)return
  const offset=side*(space-width*.5-.123),w=width-.561
  const door=add(e.p,u,offset),p=add(door,out,-d*.5)
  if(!insideFloor(f,p,u,width+.074,d-.017))return
  const g={p,door,u,out,offset,width,w,d,wall:e.wall}
  // At a sector seam the offset shutter may reach beyond this sector's
  // 48 m sample. Use the regional halo before caching that decision.
  const view=inside(door,pad(tile.box,19))?tile:region.parkingView??={
    fs:region.fs,paths:region.fs.filter(f=>f.kind==='line'&&f.tags.highway)
  }
  const road=roadEnd(view,door,out)
  if(!road||!clearDrive(view,f,g,road))return
  const surface=tier>0?'paving_stones':tier<0?'compacted':'asphalt'
  const path=line(f.id+'/garage-drive',[door,add(door,out,road.end)],
    {highway:'service',service:'driveway',access:'private',surface,width:w.toFixed(3)},{localDrive:true})
  return {g,path}
}

function plan(tile,f,e,region){
  const size=Math.abs(area(f.p))
  if(size<87||businessAt(tile,f))return
  const c=centroid(f.p)
  const tier=neighbourhood(tile.seed,f,c,cityAt(tile.world,f.id,c))
  if(size<107-20*tier)return
  const hand=hash(f.id+'/parking',tile.seed)%2?1:-1
  let stairs
  for(const side of [hand,-hand]){
    const choice=candidate(tile,f,e,tier,side,region)
    if(!choice)continue
    const {g}=choice
    if(stairs===undefined){
      const {levels,dy}=massing(f)
      stairs=fitStairs(f,e,0,levels,dy,tile.seed)
    }
    if(stairs){
      if(reserved(stairs,g.p,e.u,g.width,g.d))continue
      const room=livingSpace({...f,stairs},g)
      if(!walkingGrid(room,add(e.p,e.out,-.87)).walk([]))continue
    }
    return {...choice,stairs}
  }
}

// Generate an access on the local feature list only. All owners see the
// same paths across seams before placing trees, fences, cars and curbs.
// Reuse the same fit (including stairs) across a region's nine sectors.
export function residentialDrives(tile,region){
  const vicinity=pad(tile.box,24)
  const cache=region.parking??=new Map()
  const garages=tile.garages=new Map()
  for(const f of tile.blocks){
    if(!domestic.has(f.tags.building)||!tile.ids.has(f.id+'/access')||!hits(f.box,vicinity))continue
    const e=entry(tile,f)
    if(e.w<7.04)continue
    if(!cache.has(f.id))cache.set(f.id,plan(tile,f,e,region))
    const job=cache.get(f.id)
    if(job)garages.set(f.id,job)
  }
  for(const {path} of garages.values()){
    tile.fs.push(path)
    tile.paths.push(path)
  }
}
