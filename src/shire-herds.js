import {area,basis,bounds,boxMid,centroid,dir,dist2,HALF,hash,heading,inShape,random,
  roll,segDist2,sub,TAU,tileAt,width} from './geo.js'

// The field layer can extend under later buildings, lanes and water.
// Reserve those uses for the whole body, including the low grazing head.
const built=new Set(['residential','retail','commercial','industrial','religious','cemetery','railway','farmyard'])
const pasture=f=>f.kind==='area'&&f.surface==='field'&&f.tags['elsewhere:village']==='english'&&
  f.tags.landuse==='meadow'&&f.tags.meadow==='pasture'
const surveys=new WeakMap()

function survey(d){
  if(surveys.has(d))return surveys.get(d)
  const fields=new Map(),yards=[],edges=[]
  function line(ps,r){
    for(let i=1;i<ps.length;i++)edges.push([ps[i-1],ps[i],r])
  }
  for(const f of d.features){
    const t=f.tags
    if(pasture(f)){
      // The clipping edge at a streaming seam isn't a fence. Continue
      // grazing into the same pasture when that neighbour has loaded.
      const border=[]
      for(const ps of [f.p,...(f.holes||[])])for(let i=0;i<ps.length;i++){
        const a=ps.at(i-1),b=ps[i]
        if([0,1].some(j=>a[j]===b[j]&&Math.abs(a[j]-d.origin[j])===HALF&&
          a[j]>f.box[j]&&a[j]<f.box[j+2]))continue
        border.push([a,b])
      }
      fields.set(f.id,{f,border})
    }else if(f.kind==='area'&&(t.building||t.amenity||t.aeroway||t.leisure||
      t['area:highway']||built.has(t.landuse)||t.natural==='water'))yards.push(f)
    else if(f.kind==='line'&&!t.tunnel){
      if(t.railway)line(f.p,4.5)
      else if(t.waterway)line(f.p,width(t)*.5+.72)
      else if(t.barrier)line(f.p,.53)
    }
  }
  for(const f of d.roads)if(!f.tags.tunnel)line(f.p,width(f.tags)*.5+1.25)
  for(const f of d.drives||[])line(f.p,width(f.tags)*.5+.5)
  for(const j of d.junctions||[])yards.push(j)
  const result={fields,yards,edges}
  surveys.set(d,result)
  return result
}

function clear(d,id,p,r){
  if(!d?.features)return false
  const {fields,yards,edges}=survey(d),field=fields.get(id)
  if(!field||!inShape(p,field.f))return false
  for(const [a,b] of field.border)if(segDist2(p,a,b)<r*r)return false
  for(const [a,b,m] of edges)if(segDist2(p,a,b)<(m+r)**2)return false
  for(const yard of yards){
    const box=yard.box
    if(p[0]<box[0]-r||p[0]>box[2]+r||p[1]<box[1]-r||p[1]>box[3]+r)continue
    if(inShape(p,yard))return false
    const ps=yard.p
    for(let i=0;i<ps.length;i++)if(segDist2(p,ps[i],ps.at(i-1))<r*r)return false
  }
  return true
}

const inSector=(d,p,r)=>Math.max(Math.abs(p[0]-d.origin[0]),Math.abs(p[1]-d.origin[1]))<HALF-r

// A slight preference for grass a little way back from a local lane
// leaves the verge clear and keeps flocks in view as the player arrives.
function patchScore(d,p){
  let nearest=Infinity
  for(const {tags:t,p:ps} of d.roads){
    if(t.tunnel||t.bridge||!['tertiary','unclassified','residential','living_street','service','track'].includes(t.highway))
      continue
    for(let i=1;i<ps.length;i++)nearest=Math.min(nearest,segDist2(p,ps[i-1],ps[i]))
  }
  return Math.max(0,23-Math.abs(26-Math.sqrt(nearest)))
}

// mapRecords clips the polygon to each 128 m simulation sector but
// preserves its atlas bounds. Use the bounds midpoint to elect one
// owner and its clipped shape to size the flock. One herd per sector
// preserves the existing water, feed, breeding and population budgets.
export function shireFlock(d,areas,day){
  let herd,largest=0
  for(const f of areas){
    if(!pasture(f)||tileAt(boxMid(f.box))!==d.key)continue
    const size=Math.abs(area(f.p))-(f.holes||[]).reduce((n,h)=>n+Math.abs(area(h)),0)
    if(size<700||size<largest||size===largest&&herd.meadow<f.id)continue
    const seed=hash(f.id,d.seed),cow=size>=3800&&roll(seed,19)<.21
    const kind=cow?'dairy-cow':'sheep'
    const key=hash('fold/'+day,seed),r=random(key)
    const n=cow?r.int(3,5):r.int(4,size>2500?8:5)
    const [x,z,x1,z1]=bounds(f.p)
    const candidates=[],spots=[]
    for(let i=0;i<24;i++){
      const p=i?[r(x,x1),r(z,z1)]:centroid(f.p)
      if(inSector(d,p,9)&&clear(d,f.id,p,cow?8:6))candidates.push({p,score:patchScore(d,p)+r(0,16)})
    }
    candidates.sort((a,b)=>b.score-a.score)
    for(const {p} of candidates){
      if(spots.some(q=>dist2(p,q)<14**2))continue
      spots.push(p)
      if(spots.length===4)break
    }
    if(!spots.length)continue
    herd={kind,n,key,p:spots[0],spots,meadow:f.id}
    largest=size
  }
  return herd
}

// A family carries its existing home coordinate in the save, even if
// that part of the meadow isn't where the ambient flock grazes today.
export function homeMeadow(d,p){
  return d.features?.find(f=>pasture(f)&&inShape(p,f))?.id
}

export function grazeStep(space,a,p){
  return clear(space.get(p),a.meadow,p,2*a.radius+.11)
}

function footing(space,p,r,y){
  if(!Number.isFinite(y))return false
  for(const q of [[p[0]-r,p[1]],[p[0]+r,p[1]],[p[0],p[1]-r],[p[0],p[1]+r]]){
    const h=space.height(q)
    if(!Number.isFinite(h)||Math.abs(h-y)>.28*r||space.water(q))return false
  }
  return true
}

// A loosely aligned group, wider than it is deep. Try a second patch if
// a stream, steep grade or player-built enclosure occupies the first.
// Each animal owns its slot seed, independent of which siblings survived.
export function grazeSites(space,d,plan,animals,limit,radius,free){
  const {key,n,meadow}=plan
  const gap=radius*2.2+.11,axis=dir(roll(key,31)*TAU)
  let best=[]
  for(const centre of plan.spots||[plan.p]){
    const sites=[],q=basis(centre,axis)
    for(let i=0;i<n&&animals.length+sites.length<limit;i++){
      const id=hash(String(i),key)
      if(animals.some(a=>a.id===id))continue
      const r=random(hash('position',id)),spread=n===1?3:radius*11.8
      for(let k=0;k<9;k++){
        const p=q(r(-spread,spread),r(-spread,spread)*.76)
        if(!inSector(d,p,gap)||!clear(d,meadow,p,gap)||!free(space,p,gap))continue
        if(sites.some(s=>dist2(s.p,p)<(gap*1.85)**2)||
          animals.some(a=>dist2(a.p,p)<((radius+a.radius)*1.73)**2))continue
        const y=space.height(p)
        if(!footing(space,p,gap,y))continue
        sites.push({p,y,id,yaw:heading(axis)+r(-.82,.82)})
        break
      }
    }
    if(sites.length>best.length)best=sites
    if(best.length===n||animals.length+best.length>=limit)break
  }
  if(n>1&&best.length<2&&!animals.some(a=>a.group===key))return []
  return best
}

// Alignment matters only while browsing. An alarm or a hand-feed still
// takes precedence, and animals on the other side of a hedge don't lead.
export function grazeCourse(a,animals){
  if(dist2(a.p,a.home)>9**2)return heading(sub(a.home,a.p))
  let east=Math.sin(a.yaw),north=Math.cos(a.yaw)
  for(const b of animals){
    if(b===a||a.kind!==b.kind||b.meadow!==a.meadow||b.alert||b.down)continue
    const d=dist2(a.p,b.p)
    if(d>13**2)continue
    const bias=d<(a.radius+b.radius+1.05)**2?-.85:d>5**2?.093:0
    east+=.21*Math.sin(b.yaw)+(b.p[0]-a.p[0])*bias
    north+=.21*Math.cos(b.yaw)-(b.p[1]-a.p[1])*bias
  }
  return Math.atan2(east,north)+a.r(-.7,.7)
}
