import {militarySurvey} from './military-plan.js'
import {structureAt} from '../Elsewhere/src/grade.js'
import {supportPoint} from './levels.js'
import {pressureLoss,springDrop,tread} from './tyre-condition.js'
import {portalLength,roadSurface} from './road-profile.js'
import {add,clamp,dist2,dot,mix,normal,sub,unit,width,segDist2,inShape,roadLayer,surface as coverAt} from './geo.js'
import {roadEdge,onGravel} from './road-edge.js'
import {overrun} from './cycles/overrun.js'
import {roadWetness,poolAt,pooledTyre} from './road-water.js'

// The road paint is generated in a worker, never read back from the GPU.
// Cache a few metres of the underlying mapped ways at a time instead. A car
// can straddle a shoulder with very different grip under each pair of tyres.
const patches=new WeakMap()
function patch(d,p){
  const r=6,roads=[],land=[]
  for(const f of d.roads){
    const t=f.tags
    if(t.tunnel&&!f.isle&&!f.pass||t.highway==='steps')continue
    const half=width(t)*.5,edge=roadEdge(f),verge=edge.walk||edge.gravel?edge.margin:0,layer=roadLayer(f)
    const material=t.highway?materials[f.roadSurface||roadSurface(t)]||tarmac:tarmac
    for(let i=1;i<f.p.length;i++){
      let a=f.p[i-1],b=f.p[i]
      const covered=t.tunnel&&f.structure
      const first=covered&&i===1&&f.pass?.entrance,last=covered&&i===f.p.length-1&&f.pass?.exit
      const u=(first||last||edge.gravel)&&unit(sub(b,a))
      if(first)a=add(a,u,-portalLength)
      if(last)b=add(b,u,portalLength)
      if(segDist2(p,a,b)<(r+half+verge)**2)roads.push({a,b,half,verge,material,layer,level:(f.isle||f.pass)&&f.structure,
        covered:!!covered,entrance:first&&u,exit:last&&u,gravel:edge.gravel&&u})
    }
  }
  for(const f of d.features){
    if(f.kind!=='area'||!f.box)continue
    const t=f.tags
    if(f.militaryRing){
      // Match the worker's 8.6 m painted service roads. The surrounding
      // area is deliberately left off road, including forest and cut tracks.
      for(const {a,b} of militarySurvey(f).lanes)if(segDist2(p,a,b)<(r+4.3)**2)
        roads.push({a,b,half:4.3,verge:0,material:tarmac,layer:0})
      continue
    }
    if(!(t.amenity==='parking'||t.landuse==='industrial'||t.landuse==='commercial'||t.landuse==='retail'||t.highway==='pedestrian'||t.aeroway==='apron'||t.natural==='beach'||t.natural==='sand'))continue
    if(p[0]<f.box[0]-r||p[0]>f.box[2]+r||p[1]<f.box[1]-r||p[1]>f.box[3]+r)continue
    land.push(f)
  }
  const nearby=f=>p[0]>=f.box[0]-r&&p[0]<=f.box[2]+r&&p[1]>=f.box[1]-r&&p[1]<=f.box[3]+r
  const courts=d.homeCourts?.filter(nearby),walks=d.shireWalks?.filter(nearby)
  const value={p:p.slice(),roads,land,courts,walks}
  patches.set(d,value)
  return value
}
const tarmac={name:'asphalt',grip:1,drag:1,bump:.002}
const setts={name:'asphalt',grip:.94,drag:1.16,bump:.008}
const gravel={name:'gravel',grip:.766,drag:1.86,bump:.021}
const grass={name:'grass',grip:.699,drag:2.37,bump:.039}
const mud={name:'mud',grip:.516,drag:3.64,bump:.046}
const sand={name:'sand',grip:.607,drag:3.12,bump:.031}
const snow={name:'snow',grip:.56,drag:1.84,bump:.019}
const slush={name:'snow',grip:.452,drag:2.64,bump:.038}
// Keep the existing tyre, dirt and spray families. Each finish has its
// own suspension input, rolling resistance, traction and dashboard label.
const materials={
  asphalt:tarmac,
  fresh_asphalt:{name:'asphalt',label:'New asphalt',grip:1.022,drag:.982,bump:.001},
  worn_asphalt:{name:'asphalt',label:'Worn asphalt',grip:.957,drag:1.093,bump:.006},
  patched_asphalt:{name:'asphalt',label:'Patchwork',grip:.946,drag:1.139,bump:.012},
  chipseal:{name:'asphalt',label:'Chip seal',grip:.98,drag:1.09,bump:.005},
  concrete:{name:'asphalt',label:'Concrete',grip:.988,drag:1.026,bump:.004},
  brick:{name:'asphalt',label:'Brick',grip:.904,drag:1.21,bump:.011},
  cobblestone:{name:'asphalt',label:'Cobbles',grip:.843,drag:1.43,bump:.024},
  paving_stones:{...setts,label:'Paving'},
  gravel,
  compacted:{name:'gravel',label:'Compacted',grip:.828,drag:1.56,bump:.016},
  dirt:{name:'gravel',label:'Dirt',grip:.736,drag:1.99,bump:.028},
  clay:{name:'gravel',label:'Clay',grip:.714,drag:2.12,bump:.026},
  sand
}
// A clear strip can reproduce a uniform road finish. A mixed verge
// or terrain outside the road needs an explicitly labelled substitute.
export function stripSurface(ground,finish){
  if(finish){
    for(const [key,t] of Object.entries(materials))if(t.label===finish)return key
  }
  if(ground==='gravel'||ground==='sand'||ground==='asphalt')return ground
  if(ground==='snow')return 'asphalt'
  if(ground==='mud')return 'dirt'
}
// Cache the whole progression to dry soil for each weather state. All
// four wheels and their tread variants can reuse stable patch identities.
function verge(to){
  return Array.from({length:17},(_,i)=>{
    if(i===0)return sand
    if(i===16)return to
    const t=i/16
    return {name:t<.5?'sand':to.name,grip:mix(sand.grip,to.grip,t),drag:mix(sand.drag,to.drag,t),bump:mix(sand.bump,to.bump,t)}
  })
}
const dryVerge=verge(grass),wetVerge=verge(mud)
const sheltered=new Map(Object.values(materials).map(s=>[s,{...s,covered:true}]))
const trailPatches=new Map([...Object.values(materials),...sheltered.values(),setts,snow,slush,...dryVerge,...wetVerge].map(s=>[s,{...s,
  grip:s.grip*(s.name==='asphalt'?.967:1.225),drag:s.drag*(s.name==='asphalt'?1.091:.819)}]))
export function roadContact(space,p,winter,soaked,y){
  const d=space.get(p)
  // The Signals Command slab may be directly under a snowy road. Only
  // tyres on the actual service floor get dry concrete grip.
  if(y!=null&&d?.underground)for(const f of d.underground){
    if(f.military&&Math.abs(y-f.structure.start)<.4&&supportPoint(f,p)!=null)return sheltered.get(materials.concrete)
  }
  if(!d||(!d.env&&!d.roads.length))return winter?snow:tarmac
  let c=patches.get(d)
  if(!c||(c.p[0]-p[0])**2+(c.p[1]-p[1])**2>30)c=patch(d,p)
  let surface,top=0
  for(const s of c.roads){
    const r=segDist2(p,s.a,s.b)
    if(r<(s.half+s.verge)**2){
      // A tunnel and the street on its roof can share an entire block.
      // The cache stores both plans. Only tyre height selects the layer.
      if(s.level&&Math.abs(structureAt(s.level,p)-(y??space.height(p)))>.95)continue
      if(r<s.half*s.half){
        // Clip the rounded end of the road query to the portal face.
        // The overlapping daylight connector is still exposed to snow.
        if(s.covered&&!(s.entrance&&dot(sub(p,s.a),s.entrance)<0||s.exit&&dot(sub(p,s.b),s.exit)>0))
          return sheltered.get(s.material)
        if(s.layer>=top){surface=s.material;top=s.layer}
      }else if(s.gravel){
        if(!surface&&onGravel(p,s.a,s.b,s.gravel,s.half,Math.sqrt(r)))surface=gravel
      }else surface||=setts
    }
  }
  // The turning surface extends past the old square intersection of the
  // two lane strips. A car on a different deck keeps that deck's grip.
  const junction=top<12&&d.junctions?.findLast(j=>inShape(p,j))
  if(junction&&(y==null||Math.abs(space.height(p)-y)<.95)){
    surface=materials[junction.surface]
    if(junction.core){
      const r2=dist2(p,junction.centre)
      if(r2<junction.apron**2)surface=r2<junction.core**2?grass:materials.cobblestone
    }
  }
  if(surface)return winter?snow:surface.name==='gravel'&&soaked?mud:surface
  if(d.garrison?.lots){
    // Outlying stations have a short cross street off the main route.
    const east=Math.abs(p[0]-d.origin[0]),south=Math.abs(p[1]-d.origin[1])
    if(Math.min(east,south)<4.3&&Math.max(east,south)<=51)return winter?snow:tarmac
    for(const lot of d.garrison.lots){
      const x=p[0]-lot.p[0],z=p[1]-lot.p[1]
      const span=Math.max(Math.abs(x),Math.abs(z))
      if(span>21)continue
      if(lot.type==='hangar'){
        const across=x*lot.u[0]+z*lot.u[1],along=z*lot.u[0]-x*lot.u[1]
        if(Math.abs(across)<13.38&&along>=-13&&along<=9)return sheltered.get(materials.concrete)
      }
      return winter?snow:lot.type==='landing'&&span<=15?tarmac:materials.concrete
    }
  }
  if(d.shopAprons?.some(f=>inShape(p,f))||c.courts?.some(f=>inShape(p,f))||
    c.walks?.some(f=>inShape(p,f)))return winter?snow:setts
  for(const f of c.land)if((winter||!d.cover||!f.tags.natural)&&inShape(p,f))return winter?snow:f.tags.natural?sand:f.tags.landuse?setts:tarmac
  if(winter)return slush
  if(d.cover)return (soaked?wetVerge:dryVerge)[Math.min(16,Math.round(coverAt(d.cover,d.origin,p[0],p[1])*.25))]
  if(d.env?.biome==='desert'||d.env?.biome==='dunes')return sand
  return soaked?mud:grass
}

// Repeatable roughness tied to the terrain. Front and rear wheels cross
// the same rut at different times, independently of frame rate and speed.
function rough([x,z],size){
  return size*(Math.sin(x*2.84-z*1.03)*.41+Math.cos(z*3.8+x*1.31)*.33+
    Math.sin(x*7.75+z*7.1)*.12+Math.sin(z*1.45+x*.71)*.63)
}
// Apply off-road tuning before tread and per-wheel load transfer.
const tuned=new WeakMap()
function trailContact(s,scale){
  if(scale===1||s.name==='asphalt')return s
  let map=tuned.get(s)
  if(!map)tuned.set(s,map=new Map())
  let value=map.get(scale)
  if(!value)map.set(scale,value={...s,grip:s.grip*scale,drag:s.drag/scale})
  return value
}
export function roadSamples(g,v,fit,roughGrip=1){
  const sp=g.space,side=normal(v.u),half=fit.z-.11
  const frontTrack=fit.single?0:half
  const winter=g.packSnow>.48,wet=roadWetness(g),soaked=wet>.66,loss=winter?.038:.178
  const xy=[],height=[],patch=[]
  let traction=0,resistance=0,roughness=0,exposed=0
  for(const x of fit.axle)for(const sign of [-1,1]){
    const p=add(add(v.p,v.u,x),side,sign*(height.length<2?half:frontTrack))
    const y=sp.get(p)?sp.height(p,v.y):undefined
    const pool=poolAt(g,p,y)
    const lane=roadContact(sp,p,winter,soaked||pool>.66,y)
    if(!lane.covered)exposed++
    const rubber=tread(trailContact(v.trail?trailPatches.get(lane):lane,roughGrip),v.chains,pressureLoss(v,fit,height.length))
    const s=pooledTyre(rubber,pool,wet,loss)
    xy.push(p);patch.push(s)
    height.push(y==null?v.y:y+rough(p,lane.bump))
    traction+=s.grip;resistance+=s.drag;roughness+=s.bump
  }
  const [a,b,c,d]=height,[rear,front]=fit.axle
  const rise=(c+d-a-b)*.5/(front-rear)
  const pitch=clamp(Math.atan(rise),-.585,.585)
  const bank=clamp(Math.atan((a-b+c-d)*.5/(half+frontTrack)*Math.cos(pitch)),-.443,.443)
  const ground=v.y+clamp((a+b+c+d)*.25-rise*(front+rear)*.5-v.y,-.43,.43)-.013
  let ridePitch=pitch,rideBank=bank,rideGround=ground
  // Vibrations from links and collapsed sidewalls move the sprung body.
  // They do not tilt the underlying highway or add gravity to the motor.
  const lifted=g.rolling?.size&&!v.tumble&&overrun(g,v,xy,height)
  if(v.flats||v.chains)for(let i=0;i<4;i++){
    const vibration=(v.chains?.009:0)+.014*pressureLoss(v,fit,i)
    height[i]+=rough(xy[i],vibration)-springDrop(v,fit,i)
  }
  if(lifted||v.flats||v.chains){
    const [rl,rr,fl,fr]=height
    const grade=(fl+fr-rl-rr)*.5/(front-rear)
    ridePitch=clamp(Math.atan(grade),-.585,.585)
    rideBank=clamp(Math.atan((rl-rr+fl-fr)*.5/(half+frontTrack)*Math.cos(ridePitch)),-.443,.443)
    rideGround=v.y+clamp((rl+rr+fl+fr)*.25-grade*(front+rear)*.5-v.y,-.43,.43)-.013
  }
  // In a portal the leading axle can already be dry while the rear is
  // still braking in the rain. Apply weather to the exposed patches
  // before load transfer. The usual open road keeps a single multiplier.
  const grip=exposed===4?1-loss*wet:1
  if(wet&&exposed&&exposed<4)for(let i=0;i<4;i++){
    const s=patch[i]
    if(!s.covered){
      const grip=s.grip*(1-loss*wet)
      patch[i]={...s,grip}
      traction+=grip-s.grip
    }
  }
  const frontGrip=(patch[2].grip+patch[3].grip)*.5*grip
  const rearGrip=(patch[0].grip+patch[1].grip)*.5*grip
  // Do not let a flat tyre (a distinct object) or just the rear axle
  // decide the dashboard. Keep each patch for actual braking and grip.
  const surface=patch[0]
  const label=surface.name!==patch[1].name||surface.name!==patch[2].name||surface.name!==patch[3].name?'Mixed':
    surface.label===patch[1].label&&surface.label===patch[2].label&&surface.label===patch[3].label?surface.label:undefined
  return {xy,height,patch,pitch,bank,ground,ridePitch,rideBank,rideGround,single:fit.single,friction:grip,grip:traction*.25*grip,frontGrip,rearGrip,
    surface:surface.name,label,drag:resistance*.25,rough:roughness*.25}
}
