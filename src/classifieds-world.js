import {dist2,HALF,SIZE,tile,tileKey,tileAt,centerBox,pad,hits,water} from './geo.js'
import {bookRadius} from './shopbook.js'
import {streetFeatures} from './street-lots.js'
import {parkedOn} from './streets.js'
import {planJunctions} from './junctions.js'
import {assignFleet} from './delivery.js'

// A single Elsewhere query with the same road survey as Land. Index
// candidate road segments by sector rather than repeatedly meshing
// hundreds of tiles just to list the cars. The ad omits the business
// paint job because it can depend on neighbouring furnished rooms.
export function lookUpCars(world,p){
  const records=new Map(),ads=[]
  const bounds=centerBox(p,bookRadius+272)
  const tiles=streetFeatures(world,bounds)
  for(const f of tiles){
    const t=f.tags
    const line=f.kind==='line',rail=line&&t.railway==='rail'&&!t.tunnel
    if(f.transit&&line)continue
    const path=line&&t.highway
    const block=f.kind==='area'&&(t.building||water(t))
    const station=f.kind==='point'&&(f.transit||t.railway||t.amenity==='ferry_terminal')
    if(!rail&&!path&&!station&&!block&&!(f.kind==='point'&&t.highway))continue
    const [x0,z0,x1,z1]=pad(f.box,48)
    const xhi=tile(Math.min(x1,p[0]+bookRadius)),zhi=tile(Math.min(z1,p[1]+bookRadius))
    const zlo=tile(Math.max(z0,p[1]-bookRadius))
    for(let i=tile(Math.max(x0,p[0]-bookRadius));i<=xhi;i++)for(let j=zlo;j<=zhi;j++){
      const id=tileKey(i,j)
      let s=records.get(id)
      if(!s){
        const box=centerBox([i*SIZE,j*SIZE],HALF)
        s={box,inner:pad(box,35),seed:world.s,fs:[],junctions:[],paths:[],tracks:[],blocks:[],stations:[],owns:q=>tileAt(q)===id}
        records.set(id,s)
      }
      s.fs.push(f)
      if(path)s.paths.push(f)
      if(rail)s.tracks.push(f)
      if(block)s.blocks.push(f)
      if(station)s.stations.push(f)
    }
  }
  // A parked car can be a whole sector away from the point where a
  // fork starts. Share its shape across every affected parking sector.
  for(const junction of planJunctions(tiles,centerBox(p,bookRadius))){
    const [x0,z0,x1,z1]=pad(junction.box,6)
    for(let i=tile(x0);i<=tile(x1);i++)for(let j=tile(z0);j<=tile(z1);j++)
      records.get(tileKey(i,j))?.junctions.push(junction)
  }
  for(const sector of records.values()){
    for(const f of sector.paths){
      if(!hits(sector.inner,f.box))continue
      parkedOn(sector,f,(id,q,r)=>{
        if(dist2(p,q)<=bookRadius**2)ads.push({id,p:q,model:r.int(0,3),road:f.tags.name||f.tags.ref||'Side road'})
      })
    }
  }
  // Ownership rolls precede the decision to place a classic model.
  assignFleet({seed:world.s,rooms:[],vehicles:ads,wrecks:[]})
  // Company identity can be local, but fleet status decides the body
  // pool. Reproduce that without claiming a particular local sponsor.
  return ads.map(({id,p,model,variant,scheme,finish,livery,road,operator})=>({
    id,p,model,variant,scheme,finish,livery,road,...(operator!=null?{fleet:true}:{})
  }))
}
