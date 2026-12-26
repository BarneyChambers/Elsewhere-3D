import {add,clamp,dist,dist2,HALF,hash,normal,random,sub,unit} from './geo.js'
import {lastVisible,populateAt,presentAt,roamingGround} from './population.js'

// A scheduled getaway brings a racing car and a whole pack. A highway
// through empty forest is still a road, but has no crowd to give chase.
// Count mapped activity on both sides of a tile boundary. The due event
// can wait until the survivor reaches the next populated stretch.
export function getawayDistrict(g){
  let weight=0
  for(const d of g.space.sectors.values()){
    const rank=dist2(g.p,d.origin)
    if(rank>=116**2)continue
    const mass=Math.max(d.streets?.residents||0,3*(d.doors?.length||0),2*(d.cluster?.spots.length||0))
    weight+=Math.min(60,mass)*clamp((116-Math.sqrt(rank))/50)
    if(weight>=25)return true
  }
  return false
}

// A moving survivor sees only a few seconds of the streamed road. Reserve
// space for the next stretch instead of evicting anyone in the mirrors.
// Use actual motion, including a skid or reverse, never camera yaw.
export function roadView(g,limit){
  if(!g.driving||!g.velocity)return
  const [vx,vz]=g.velocity,speed=Math.hypot(vx,vz)
  if(!(speed>8))return
  const fast=clamp((speed-8)/29)
  const reserve=Math.ceil(limit*(.16+fast*.91))
  return {x:vx/speed,z:vz/speed,reserve,width:21+fast*15}
}

// All clients have the same clipped, ground-level street graph. Sample
// each piece once, independently of vehicle speed, camera and load order.
// A quiet country road can have a lone straggler. Busy frontages support
// pairs near a kerb. Nothing here adds a new daytime population on foot.
const verges=new WeakMap()
export function roadsideSites(d){
  let places=verges.get(d)
  if(places)return places
  places=[]
  verges.set(d,places)
  if(!d.streets?.lanes||d.garrison)return places
  const busy=clamp(Math.max((d.streets.residents||0)/115,(d.doors?.length||0)/18))
  for(const lane of d.streets.lanes){
    if(lane.walk||lane.deck||lane.la||lane.lb||lane.ya!=null||lane.yb!=null||lane.circle||
      lane.h==='service'||lane.width<4)continue
    const {a,b,width}=lane,length=dist(a,b)
    if(length<8)continue
    const key=hash(lane.way+'/'+a+'/'+b,d.seed)
    const r=random(key),rate=length*(.0057+.0094*busy)
    const count=Math.floor(rate+r())
    if(!count)continue
    const axis=unit(sub(b,a)),side=normal(axis)
    for(let i=0;i<count;i++){
      const id='verge/'+d.key+'/'+key.toString(36)+'/'+i
      const sign=r()<.5?-1:1
      const p=add(a,axis,(i+r(.18,.82))*length/count)
      const q=add(p,side,sign*(width*.5+r(.06,2.3)))
      // At a junction the first sightline into a cross street may
      // already reach all the way to the next block. Keep the street
      // direction on one shoulder site, never its entire pair.
      places.push({id,p:q,cross:busy>.1&&width>=5?axis:undefined})
      if(r()<.09+.24*busy){
        const other=add(p,axis,r()<.5?-2.54:2.54)
        places.push({id:id+'/pair',p:add(other,side,sign*(width*.5+r(-1.1,1.81)))})
      }
    }
  }
  return places
}

export function roadSites(g,sectors,sites,view){
  const ahead=[]
  const visit=(d,f,group,rank)=>{
    // The previous frame could already have shown an empty carriageway.
    // Only bring the extra residents in beyond the farthest fade band.
    if(rank<=(lastVisible+6)**2||rank>populateAt**2||d.spawned.has(f.id))return
    const dx=f.p[0]-g.p[0],dz=f.p[1]-g.p[1]
    const forward=dx*view.x+dz*view.z
    if(forward<=0)return
    const side=dx*view.z-dz*view.x,lateral=Math.abs(side)
    const branch=lateral>view.width
    if(branch){
      if(!f.cross||lateral>lastVisible)return
      // Project this street to the car's current heading. Ignore
      // parallel streets, spurs already passed and distant junctions.
      const [x,z]=f.cross,across=x*view.z-z*view.x
      if(Math.abs(across)<.66)return
      const along=forward-side*(x*view.x+z*view.z)/across
      if(along<32||along>populateAt)return
    }
    if(!g.space.get(f.p))return
    if(f.id.startsWith('verge/')&&!roamingGround(g.space,f.p,g.space.height(f.p)))return
    // Keep the lane directly ahead first. On a side road favour the
    // middle of the next block over a second row close to the corner.
    const offset=branch?view.width+6+Math.abs(lateral-105)*.25:lateral
    ahead.push({d,f,group,rank:offset+Math.sqrt(rank)*.22})
  }
  for(const {d,f,group,rank} of sites)if(!f.room)visit(d,f,group,rank)
  for(const d of sectors){
    const dx=d.origin[0]-g.p[0],dz=d.origin[1]-g.p[1]
    const extent=HALF*Math.SQRT2+16
    if(dx*view.x+dz*view.z<0||Math.abs(dx*view.z-dz*view.x)>lastVisible+extent)continue
    for(const f of roadsideSites(d))if(presentAt(g,f))visit(d,f,undefined,dist2(g.p,f.p))
  }
  return ahead.sort((a,b)=>a.rank-b.rank||(a.f.id<b.f.id?-1:a.f.id>b.f.id?1:0))
}
