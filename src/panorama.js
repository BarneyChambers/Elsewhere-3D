import {fieldSkyline} from './shire-landscape.js'
import {islandSample,islandsIn,onIslandShelf} from '../Elsewhere/src/isles.js'
import {islandSkyline,isleColour} from './isle-skyline.js'
import {abbeySkyline} from './abbey.js'
import {ghostGround,ghostTownsIn} from '../Elsewhere/src/ghost.js'
import {utilitySkyline} from './utilities.js'
import {utilitiesIn,utilityGrade} from '../Elsewhere/src/utilities.js'
import {ghostSkyline} from './ghost.js'
import {polderGround,polderWater,lowlandFrame} from '../Elsewhere/src/lowlands.js'
import {lowlandSkyline} from './lowlands.js'
import {hydroGround,damsIn,poolWater} from '../Elsewhere/src/hydropower.js'
import {hydroSkyline} from './hydropower.js'
import {karstDetail,karstIn} from '../Elsewhere/src/karst.js'
import {canyonIn,canyonSample,canyonHeight} from '../Elsewhere/src/canyons.js'
import {sampleWaterscape,riverStage} from '../Elsewhere/src/waterscapes.js'
import {canyonTint} from './canyons.js'
import {formationSample} from '../Elsewhere/src/landforms.js'
import {formationTone,slopeTones} from './geomorphology.js'
import {visibleVault,vaultSkyline} from './vaults.js'
import {sedimentCoast,depositAt} from '../Elsewhere/src/sediment.js'
import {basinField} from '../Elsewhere/src/geography.js'
import {earthworkSampler} from '../Elsewhere/src/road-verge.js'
import {gradeStep} from '../Elsewhere/src/grade.js'
import earcut from 'earcut'
import {T} from './mesh.js'
import {waterHeight,waterProfiles} from './basins.js'
import {skyline} from './roofline.js'
import {overviewVenue,tenantIndex} from './venues/sites.js'
import {venueSkyline} from './venues/structure.js'
import {civicBuilding} from './civic-buildings.js'
import {architecture,massing} from './regions.js'
import {airfields,fieldHeight} from './airfield-grade.js'
import {fieldPlan} from './airfield-plan.js'
import {airportSkyline} from './airfield-skyline.js'
import {fringeSkyline} from './outskirts/horizon.js'
import {harbourSkyline} from './harbour-light.js'
import {portSkyline} from './port.js'
import {streetFeatures} from './street-lots.js'
import {cityRoof,distantRoof} from './city-roofs.js'
import {towerSkyline} from './commercial-towers.js'
import {shareRoofVertices} from './horizon-indices.js'
import {distantGables} from './chinese-gables.js'
import {districtOutline,housingStyle} from './neighbourhood-view.js'
import {wallGrid,windowCode,applyWindows} from './horizon-windows.js'
import {skyLedges} from './ledges.js'
import {soilChart} from './sediment.js'
import {halfSpan,canopy,addCrowns,addBrush,survey,waterscapeColour} from './aerial.js'
import {centerBox,hash,dist2,centroid,clamp,mix,scale,hits} from './geo.js'

// The horizon uses a much coarser view of the same generator. Coordinates
// snap to the global height lattice. Moving to another sector preserves the
// samples both views have in common, including at negative coordinates.
const samples=[0]
for(const [step,end] of [[32,640],[64,1536],[128,3072],[256,5376]]){
  for(let x=samples.at(-1)+step;x<=end;x+=step)samples.push(x)
}
const axis=[...samples.slice(1).reverse().map(n=>-n),...samples]
const size=axis.length
// Match the filtered grass, gravel and plaster sampled by the close
// terrain shader. A bright ochre steppe would show a ring at the change
// of mesh even on perfectly level ground.
const terrain={
  ocean:0x4a7480,water:0x53747b,lake:0x47777c,grass:0x787649,wood:0x46523c,
  taiga:0x364a3e,forest:0x4c5b3e,rainforest:0x3f5940,desert:0x855e42,dunes:0x98704d,
  tundra:0x887451,alpine:0x858581,upland:0x777145,steppe:0x836d42,
  savanna:0x93804d,ice:0xedefed,glacier:0xdaddd8,scrub:0x826e46
}
const facade={brick:0x8e6753,wood:0x837867,stone:0x958b79,plaster:0xb2ab96,concrete:0x97948b}
const coastalTint={wetland:0x6d844f,grassland:0x9a9d5c,beach:0xddc697,sand:0xc7ae79}
const palette=[0x8f7057,0xb0a28d,0x878675,0x7a7b6d,0x968f76]
const side=wall=>facade[wall.tags['building:material']]||palette[hash(wall.id)%palette.length]
export function panoramaOrigin(p){return p.map(v=>Math.round(v/256)*256)}
export function needsPanorama(origin,p){
  return !origin||Math.abs(origin[0]-p[0])>222||Math.abs(origin[1]-p[1])>222
}
function cell(v,axis){
  let lo=0,hi=axis.length-1
  while(hi-lo>1){
    const mid=(lo+hi)>>1
    if(v<axis[mid])hi=mid
    else lo=mid
  }
  return [lo,clamp((v-axis[lo])/(axis[hi]-axis[lo]))]
}
// Insert shore samples in both axes. Continuous rows avoid cracks, while
// all extra samples interpolate the original lattice (no extra generator
// calls for the distant slopes). A narrow bank can never tilt a lake.
function shorelineAxis(plans,offset,k,res,sites,coast,canyons,waterscapes,formations,grades){
  const knots=new Set(axis)
  // A 256 m stride can skip an entire barrier island. Retain the common
  // survey lattice through the shelf, including beyond the chart edge.
  if(coast)for(const d of coast.deposits){
    const a=Math.max(-4736,Math.floor((d.range[k]-offset)/32)*32)
    const b=Math.min(4736,d.range[k+2]-offset)
    for(let x=a;x<=b;x+=32)if(Math.abs(x)<1984&&res||x%64===0)knots.add(x)
  }
  // A single coarse vertex makes a distant tower look like a pyramid.
  // Only refine axes crossed by the limestone formation. Align all added
  // vertices to the same global lattice through panorama changes.
  for(const site of sites){
    const c=site.p[k]-offset
    for(let x=Math.floor((c-1056)/16)*16;x<c+1056;x+=16){
      if(Math.abs(x)<=4992&&x%(!res||Math.abs(x)>2080?32:16)===0)knots.add(x)
    }
  }
  if(res)for(let x=-544;x<=544;x+=16)knots.add(x)
  // Carry the open cut through the streamed ground / horizon join.
  // Only rows crossing a surveyed road need the finer lattice.
  for(const {box} of grades){
    const lo=Math.max(-1088,box[k]-offset-48),hi=Math.min(1088,box[k+2]-offset+48)
    for(let x=Math.floor(lo/8)*8;x<=hi;x+=8)if(Math.abs(x)<736||x%16===0)knots.add(x)
  }
  // Refine the channel and the benches on a world-anchored lattice.
  // A 32 m horizon cell would close a narrow cleft underneath a flight.
  for(const site of canyons){
    const lo=Math.max(-4992,site.box[k]-offset),hi=Math.min(4992,site.box[k+2]-offset)
    for(let x=Math.floor(lo/4)*4;x<=hi;x+=4){
      const d=Math.abs(x)
      const step=!res||d>1664?32:d>768?16:d>384||site.kind==='gorge'?8:4
      if(x%step===0)knots.add(x)
    }
  }
  // Keep the submerged sill, narrow valley and high horns distinct well
  // beyond the walking mesh. Refine entire rows to avoid skirt cracks.
  for(const {box} of waterscapes){
    const lo=Math.max(-4096,box[k]-offset),hi=Math.min(4096,box[k+2]-offset)
    for(let x=Math.floor(lo/8)*8;x<=hi;x+=8){
      const d=Math.abs(x)
      const step=d>2304?64:d>1216||!res&&d>576?32:d>448||!res?16:8
      if(x%step===0)knots.add(x)
    }
  }
  for(const {box} of formations){
    const lo=Math.max(-4880,box[k]-offset),hi=Math.min(4880,box[k+2]-offset)
    for(let x=Math.floor(lo/4)*4;x<=hi;x+=4){
      const d=Math.abs(x)
      const step=!res?16:d<480?4:d<1040?8:d<2100?16:48
      if(x%step===0)knots.add(x)
    }
  }
  for(const {box,level} of plans){
    const a=box[k]-offset-68,b=box[k+2]-offset+68
    const stride=!res||level===0?32:b-a<330?4:b-a<960?8:16
    const start=Math.max(-1664,Math.floor(a/stride)*stride)
    const end=Math.min(1664,Math.ceil(b/stride)*stride)
    for(let x=start;x<=end;x+=stride)knots.add(x)
  }
  const row=Array.from(knots).sort((a,b)=>a-b)
  return {row,points:row.map((v,i)=>{
    const [index,t]=cell(v,axis)
    const span=Math.max(v-(row[i-1]??v),(row[i+1]??v)-v)
    return {v,index,t,span}
  })}
}
// The chart is an irregular lattice. A plain average of adjacent triangle
// normals gives widely spaced rows too much influence at a detail change.
// Measure both derivatives per metre and use a wider baseline for the sky
// blocked by the opposite side of a hollow. A plane has zero shelter.
function reliefLight(pos,xs,zs){
  const out=new Int8Array(pos.length/3*4),stride=xs.length
  function reach(axis){
    return axis.map((x,i)=>{
      let l=i,r=i
      while(l>0&&axis[l]>x-160)l--
      while(r<axis.length-1&&axis[r]<x+160)r++
      return [i-l,r-i,1/(x-axis[l]||1),1/(axis[r]-x||1)]
    })
  }
  const east=reach(xs),south=reach(zs)
  for(let j=1;j<zs.length-1;j++){
    const [up,down,n,s]=south[j]
    for(let i=1;i<stride-1;i++){
      const k=i+j*stride,p=3*k+1,y=pos[p]
      const dx=.5*((pos[p-3]-y)/(xs[i]-xs[i-1])+(y-pos[p+3])/(xs[i+1]-xs[i]))
      const dz=.5*((pos[p-3*stride]-y)/(zs[j]-zs[j-1])+(y-pos[p+3*stride])/(zs[j+1]-zs[j]))
      const unit=127/Math.sqrt(1+dx*dx+dz*dz)
      const [left,right,w,e]=east[i]
      const xBowl=(pos[p-3*left]-y)*w+(pos[p+3*right]-y)*e
      const zBowl=(pos[p-3*stride*up]-y)*n+(pos[p+3*stride*down]-y)*s
      out[4*k]=Math.round(dx*unit)
      out[4*k+1]=Math.round(unit)
      out[4*k+2]=Math.round(dz*unit)
      out[4*k+3]=Math.round(clamp((xBowl+zBowl)*1.8,-1,1)*127)
    }
  }
  return out
}
export function panorama(land,origin,res=0,moved){
  const pos=[],colour=[],indices=[]
  const [x0,z0]=origin,r=land.relief
  // Rebuilding the chart probes more than ten thousand signed locations.
  // Pack whole atlas metres into a safe integer and retire the oldest
  // sample by its ring slot. Starting a Map iterator for every eviction
  // repeatedly scans the same deleted entries during a long flight.
  const cache=land.horizonSamples??=new Map()
  const ring=land.horizonKeys??={keys:[],next:0}
  const packed=Number.isInteger(x0)&&Number.isInteger(z0)&&Math.max(Math.abs(x0),Math.abs(z0))+axis.at(-1)<33554432
  const fs=streetFeatures(land.w,centerBox(origin,res?halfSpan:1190),res?16:14)
  const islandArea=onIslandShelf(land.w,centerBox(origin,halfSpan))
  const regions=islandArea?islandsIn(land.w,centerBox(origin,4992)):[]
  const profiles=islandArea?[]:waterProfiles(r,fs),fields=islandArea?[]:airfields(fs)
  const dams=damsIn(land.w,centerBox(origin,3820))
  const frame=lowlandFrame(land.w)
  const reclaim=frame&&hits(frame.box,centerBox(origin,2800))?land.w.lowlands():null
  const sites=karstIn(land.w,centerBox(origin,3820))
  const canyons=canyonIn(land.w,centerBox(origin,4992))
  const waterscapes=land.w.waterscapesIn?.(centerBox(origin,4096))??[]
  const works=utilitiesIn(land.w,centerBox(origin,2800))
  const ghosts=ghostTownsIn(land.w,centerBox(origin,1660))
  const shelf=sedimentCoast(land.w)
  const coast=shelf&&hits(shelf.box,centerBox(origin,4800))?shelf:null
  const outlines=reclaim?[...profiles,{box:reclaim.box,level:reclaim.crest}]:profiles
  const formations=land.w.formationsIn?.(centerBox(origin,4992))??[]
  const edges=regions.length?waterscapes.concat(regions):waterscapes
  const margin=centerBox(origin,1136)
  const grades=fs.filter(f=>f.pass&&!f.tags.tunnel&&!f.tags.bridge&&hits(f.box,margin))
  const grade=grades.length?earthworkSampler(land.w.s,grades,centerBox(origin,1088)):null
  const xs=shorelineAxis(outlines,x0,0,res,sites,coast,canyons,edges,formations,grades)
  const zs=shorelineAxis(outlines,z0,1,res,sites,coast,canyons,edges,formations,grades),stride=xs.row.length
  const coarse=new Array(size*size)
  const windows=[]
  function vertex(x,y,z,c,kind,code){
    if(code)windows.push(pos.length/3,code)
    colour.push(c>>16,(c>>8)&255,c&255,kind)
    pos.push(x,y,z)
    return pos.length/3-1
  }
  if(!islandArea)for(let j=0;j<size;j++)for(let i=0;i<size;i++){
    const x=x0+axis[i],z=z0+axis[j]
    const key=packed?x+z*67108864:x+':'+z
    let sample=cache.get(key)
    if(!sample){
      const t=land.w.terrainAt(x,z)
      const h=r.sample(x,z,t)
      const c=t.ocean?terrain.ocean:t.exposed?0x9e9b8c:terrain[t.biome]||terrain.grass
      sample={h,c,water:t.ocean||t.tidal||t.biome==='lake'}
      if(cache.size>=31000)cache.delete(ring.keys[ring.next])
      ring.keys[ring.next]=key
      if(++ring.next===31000)ring.next=0
      cache.set(key,sample)
    }
    coarse[i+j*size]=sample
  }
  for(let j=0;j<zs.row.length;j++)for(let i=0;i<stride;i++){
    const a=xs.points[i],b=zs.points[j],x=x0+a.v,z=z0+b.v
    const u=a.index+b.index*size
    const primary=coarse[u+(a.t>.5?1:0)+(b.t>.5?size:0)]
    if(islandArea){
      const t=islandSample(land.w,x,z)
      const k=vertex(a.v,(t?.h??0)-(res?0:.65),b.v,t?isleColour(t):0x3d7486,t&&!t.water?0:1)
      if(i&&j)indices.push(k-stride-1,k-1,k-stride,k-1,k,k-stride)
      continue
    }
    const close=res&&Math.max(Math.abs(a.v),Math.abs(b.v))<=608
    const mid=close?r.height(x,z):mix(mix(coarse[u].h,coarse[u+1].h,a.t),
      mix(coarse[u+size].h,coarse[u+size+1].h,a.t),b.t)
    const height=sites.length&&!close?karstDetail(land.w,x,z,mid):mid
    let h,c=primary.c,wet=primary.water
    if(coast&&x>=coast.box[0]&&x<=coast.box[2]&&z>=coast.box[1]&&z<=coast.box[3]){
      // The usual wide buffer around a flat lake would submerge the
      // entire dune on a distant triangle. Read the original coastal
      // section at every new vertex, including between the islands.
      const landform=depositAt(land.w,x,z)
      if(landform){
        h=close?height:r.fine(x/gradeStep,z/gradeStep)
        c=coastalTint[landform.cover]
        wet=false
      }else if(basinField(land.w,x,z)<0){
        h=0;c=0x4a7480;wet=true
      }
    }
    if(h===undefined)h=profiles.length?waterHeight(profiles,x,z,height,Math.hypot(a.span,b.span)+.17,close):height
    if(dams.length){
      if(!close)h=hydroGround(land.w,x,z,h)
      const channel=poolWater(land.w,x,z,0)
      if(channel){c=0x397182;wet=true}
    }
    if(reclaim&&x>=reclaim.box[0]&&x<=reclaim.box[2]&&z>=reclaim.box[1]&&z<=reclaim.box[3]){
      h=polderGround(land.w,x,z,h)
      const flow=polderWater(land.w,x,z,0)
      if(flow){c=0x407583;wet=true}
      else if(h!==0){c=h<0?0x8fa34e:0xaab686;wet=false}
    }
    if(works.length&&!close)for(const site of works)h=utilityGrade(site,x,z,h)
    if(ghosts.length&&!close)h=ghostGround(land.w,x,z,h)
    let kind=wet?1:0
    for(const site of canyons){
      const s=canyonSample(site,x,z)
      if(!s)continue
      const d=Math.abs(s.lateral)
      // At either mouth, the profile fades into the surrounding hills.
      // Use the same base slope there as the nearby sector grid.
      if(!close)h=s.weight<1&&d<=s.wall?r.height(x,z):canyonHeight(site,x,z,h)
      if(s.weight>.02&&d<=s.wall){
        const river=site.kind==='gorge'&&d<=s.width/2
        kind=river?1:site.kind==='slot'?254:255
        c=river?0x397182:canyonTint(site,s)
      }
    }
    for(const site of waterscapes){
      const box=site.box
      if(x<box[0]||z<box[1]||x>box[2]||z>box[3])continue
      const q=sampleWaterscape(site,x,z,h)
      if(!q)continue
      h=q.height
      c=waterscapeColour(q)
      kind=q.water?1:0
      // Above the tree range, store the same percentage used by the
      // terrain mask. One bit of blue distinguishes river from tide.
      if(q.inundation!=null){
        kind=80+Math.round(q.inundation*100)
        c=(c&0xfffffe)|(riverStage(q.code)?1:0)
      }
      break
    }
    for(const site of formations){
      const box=site.box
      if(x<box[0]||z<box[1]||x>box[2]||z>box[3])continue
      const q=formationSample(site,x,z,h)
      if(!q)continue
      if(!close)h=site.host||q.weight<1?r.height(x,z):q.top
      if(q.roof!=null&&visibleVault(site,origin))h=q.floor
      if(q.water)h=q.waterLevel
      const tone=formationTone(site,q,c,x,z)
      c=tone[0];kind=tone[1]
    }
    if(grade&&kind===0){
      const distance=Math.max(Math.abs(a.v),Math.abs(b.v))
      if(distance<1088){
        const q=grade(x,z,h)
        if(q)h=mix(h,q.height,clamp((1088-distance)/260))
      }
    }
    const terrain=fields.length?fieldHeight(fields,[x,z],h):h
    const k=vertex(a.v,terrain-(res?0:.65),b.v,c,kind)
    if(i&&j)indices.push(k-stride-1,k-1,k-stride,k-1,k,k-stride)
  }
  if(formations.length)slopeTones(colour,pos,stride,zs.row.length)
  for(const s of formations)if(visibleVault(s,origin))vaultSkyline(s,origin,vertex,indices)
  function elevation(p){
    const [i,a]=cell(p[0]-x0,xs.row),[j,b]=cell(p[1]-z0,zs.row)
    const k=(i+j*stride)*3+1,u=k+3*stride
    return a+b<=1?pos[k]+a*(pos[k+3]-pos[k])+b*(pos[u]-pos[k]):
      pos[u+3]+(1-a)*(pos[u]-pos[u+3])+(1-b)*(pos[k+3]-pos[u+3])
  }
  const stems=[],rocks=[],fades=[]
  const trees=res&&!islandArea?canopy(land,fs,origin,res>=1024?1408:544,stems,rocks):[]
  const airports=fields.map(f=>fieldPlan(land.w,f.site)).filter(Boolean)
  const chart=waterscapes.filter(site=>hits(site.box,centerBox(origin,halfSpan)))
  const sheet=res?survey(land,fs,origin,res,trees,airports,chart):null
  if(rocks.length)skyLedges(rocks,origin,elevation,vertex,indices,fades)
  if(stems.length)addBrush(stems,origin,vertex,indices,elevation,fades)
  if(res)fieldSkyline(fs,origin,elevation,vertex,indices)
  harbourSkyline(fs,land.w.s,origin,centerBox(origin,1640),p=>elevation(p)+(res?0:.65),vertex,indices)
  for(const plan of airports)airportSkyline(plan,origin,vertex,indices,moved)
  if(fs.some(f=>f.port&&f.port.kind!=='bore'&&f.port.kind!=='junction'))
    portSkyline(land.w.containerPort(),origin,vertex,indices)
  for(const site of sites)if(site.abbey)abbeySkyline(site.abbey,origin,vertex,indices)
  for(const site of works)utilitySkyline(site,origin,vertex,indices)
  for(const site of ghosts)ghostSkyline(site,origin,vertex,indices)
  if(reclaim)lowlandSkyline(reclaim,origin,vertex,indices)
  for(const dam of dams)hydroSkyline(dam,origin,vertex,indices)
  fringeSkyline(fs,origin,elevation,vertex,indices,res,land.w.s)
  const treeStart=pos.length/3
  if(trees.length)addCrowns(trees,origin,vertex,indices,elevation)
  const tenants=tenantIndex(fs),detailVertex=shareRoofVertices(pos,colour,vertex),drives=new Set()
  if(res)for(const g of fs)if(g.kind==='line'&&g.tags.service==='driveway'&&g.id.endsWith('/access'))
    drives.add(g.id.slice(0,-7))
  let buildings=regions.length?islandSkyline(regions,origin,vertex,indices,land.w.s):0
  for(const f of fs){
    if(f.isle)continue
    if(!f.tags.building||f.kind!=='area'||f.p.length<3)continue
    if(f.ghost&&f.tags.building==='ruins')continue
    if(f.airportId&&(f.tags.aeroway==='terminal'||f.tags.aeroway==='hangar')&&airports.some(p=>p.zone.id===f.airportId)){
      buildings++;continue
    }
    const p=centroid(f.p),d=dist2(p,origin)
    if(d>(res?1480:1180)**2)continue
    const regional=architecture(land.w,f,p)
    const {height,levels}=massing(f)
    if(!res&&d>746**2&&height<6.1&&!f.fringe)continue
    const plan=cityRoof(f,p,regional,levels),venue=overviewVenue(f,plan,tenants.get(f.id),regional,land.w.s,res)
    const hall=civicBuilding(land.w,f,regional,plan,venue)
    const base=f.abbey||f.ghost||f.port||f.campus||f.hydro||f.polder?f.structure.start:elevation(p),h=base+height,c=hall?.finish.c??venue?.model.wall??plan.shire?.wall??regional?.c??side(f)
    if(plan.accent?.region&&f.p.length===4){
      towerSkyline(f,regional,base,height,levels,origin,detailVertex,indices,fs)
      distantRoof(plan.accent,h,origin,detailVertex,indices)
      buildings++
      continue
    }
    const wall=regional?.tex===T.curtain?5:regional?.tex===T.precast?6:regional?.family==='lantern'?7:2
    const housing=housingStyle(regional,hall||venue)
    const points=[],holes=[],tops=!res&&!plan.rise&&!plan.finish?[]:null
    for(const ring of [f.p,...(f.holes||[])]){
      if(ring.length<3)continue
      if(points.length)holes.push(points.length/2)
      const first=pos.length/3,grid=housing&&wallGrid(ring)
      const count=grid?.length??ring.length
      const front=grid&&ring===f.p?grid[1]*(drives.has(f.id)&&grid[1]>=4?-1:1):0
      for(let i=0;i<count;i++){
        const p=ring[i]||ring[0],x=p[0]-x0,z=p[1]-z0
        // Match the earth at each corner. The terrain depth bias would
        // expose a full storey of basement in the street-to-map fade.
        const foot=grid?clamp(elevation(p)-base-.54,-4,-.54):-4
        const gate=i<2?front:0
        const k=vertex(x,h,z,c,wall,grid&&windowCode(housing,regional.seed,levels,grid[i],levels,gate))
        vertex(x,base+foot,z,scale(c,.53+.47*(4+foot)/(height+4)),wall,
          grid&&windowCode(housing,regional.seed,levels,grid[i],foot*levels/height,gate))
        if(i===ring.length)break // duplicate corner on an uneven grid
        const next=i+1===count?first:k+2
        points.push(x,z)
        if(tops)tops.push(k)
        indices.push(k,k+1,next,next,k+1,next+1)
      }
    }
    if(!plan.rise){
      const roof=pos.length/3,painted=res||plan.finish
      if(painted)for(let i=0;i<points.length;i+=2)vertex(points[i],h,points[i+1],plan.finish?.colour??plan.colour,4)
      for(const i of earcut(points,holes))indices.push(painted?roof+i:tops[i])
    }
    if(plan.fireWalls)distantGables(plan.fireWalls,h,origin,detailVertex,indices)
    if(regional?.quarter)districtOutline(f,regional,base,height,levels,origin,detailVertex,indices,fs,plan,hall||venue)
    if(plan.main||plan.rise||plan.utility)skyline(plan,h,origin,detailVertex,indices)
    if(!hall&&!venue&&plan.finish?.outline)plan.finish.outline(f,regional,plan,land.w.s,h,origin,detailVertex,indices,tenants.get(f.id))
    if(plan.accent)distantRoof(plan.accent,h,origin,detailVertex,indices)
    if(hall||venue)venueSkyline(hall||venue,h,origin,detailVertex,indices)
    buildings++
  }
  const slope=reliefLight(pos,xs.row,zs.row)
  applyWindows(slope,windows)
  // Static silhouettes share the shaded roof path. A negative spare
  // slope byte supplies their individual end distance in nine metres.
  for(const [base,count,limit] of fades)
    for(let i=base;i<base+count;i++)slope[4*i+3]=-limit
  // Billboard corners share the same fade distance in 9 m units.
  for(let i=0;i<trees.length;i++){
    const k=4*treeStart+16*i
    slope[k+3]=slope[k+7]=slope[k+11]=slope[k+15]=trees[i][4]
  }
  const soil=res&&!islandArea?soilChart(land,origin,halfSpan):null
  return {origin,res,sheet,soil,slope,span:halfSpan*2,treeCount:trees.length,position:Float32Array.from(pos),colour:Uint8Array.from(colour),
    indices:pos.length/3>65534?Uint32Array.from(indices):Uint16Array.from(indices),buildings}
}

