import {springDrop,tread} from './tyre-condition.js'
import {add,clamp,normal,width,segDist2,inShape,vergeWalk} from './geo.js'

// The road paint is generated in a worker, never read back from the GPU.
// Cache a few metres of the underlying mapped ways at a time instead. A car
// can straddle a shoulder with very different grip under each pair of tyres.
const patches=new WeakMap()
function patch(d,p){
  const r=6,roads=[],land=[]
  for(const f of d.roads){
    const t=f.tags
    if(t.tunnel||t.highway==='steps')continue
    const half=width(t)*.5,verge=vergeWalk(t)?2.05:.0
    const loose=t.highway==='track'||['gravel','ground','dirt','unpaved','compacted'].includes(t.surface)
    for(let i=1;i<f.p.length;i++){
      const a=f.p[i-1],b=f.p[i]
      if(segDist2(p,a,b)<(r+half+verge)**2)roads.push({a,b,half,verge,loose})
    }
  }
  for(const f of d.features){
    if(f.kind!=='area'||!f.box)continue
    const t=f.tags
    if(!(t.amenity==='parking'||t.landuse==='industrial'||t.landuse==='commercial'||t.landuse==='retail'||t.highway==='pedestrian'||t.aeroway==='apron'||t.natural==='beach'||t.natural==='sand'))continue
    if(p[0]<f.box[0]-r||p[0]>f.box[2]+r||p[1]<f.box[1]-r||p[1]>f.box[3]+r)continue
    land.push(f)
  }
  const value={p:p.slice(),roads,land}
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
const trailPatches=new Map([tarmac,setts,grass,gravel,mud,sand,snow,slush].map(s=>[s,{...s,
  grip:s.grip*(s.name==='asphalt'?.967:1.225),drag:s.drag*(s.name==='asphalt'?1.091:.819)}]))
export function roadContact(space,p,winter,soaked){
  const d=space.get(p)
  if(!d||(!d.env&&!d.roads.length))return winter?snow:tarmac
  let c=patches.get(d)
  if(!c||(c.p[0]-p[0])**2+(c.p[1]-p[1])**2>30)c=patch(d,p)
  let surface
  for(const s of c.roads){
    const r=segDist2(p,s.a,s.b)
    if(r<(s.half+s.verge)**2){
      if(r<s.half*s.half){
        if(!s.loose)return winter?snow:tarmac
        surface=gravel
      }else surface||=setts
    }
  }
  if(surface)return winter?snow:surface===gravel&&soaked?mud:surface
  for(const f of c.land)if(inShape(p,f))return winter?snow:f.tags.natural?sand:f.tags.landuse?setts:tarmac
  if(winter)return slush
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
  const winter=g.packSnow>.48,wet=clamp(((g.wet||0)-.25)*1.42),soaked=wet>.66
  const xy=[],height=[],patch=[]
  let traction=0,resistance=0,roughness=0
  for(const x of fit.axle)for(const sign of [-1,1]){
    const p=add(add(v.p,v.u,x),side,sign*half)
    const lane=roadContact(sp,p,winter,soaked)
    const s=tread(trailContact(v.trail?trailPatches.get(lane):lane,roughGrip),v.chains,v.flats?.[height.length])
    xy.push(p);patch.push(s)
    height.push(sp.get(p)?sp.height(p)+rough(p,lane.bump):v.y)
    traction+=s.grip;resistance+=s.drag;roughness+=s.bump
  }
  const [a,b,c,d]=height,[rear,front]=fit.axle
  const rise=(c+d-a-b)*.5/(front-rear)
  const pitch=clamp(Math.atan(rise),-.585,.585)
  const bank=clamp(Math.atan((a-b+c-d)*.25/half*Math.cos(pitch)),-.443,.443)
  const ground=v.y+clamp((a+b+c+d)*.25-rise*(front+rear)*.5-v.y,-.43,.43)-.013
  let ridePitch=pitch,rideBank=bank,rideGround=ground
  // Vibrations from links and collapsed sidewalls move the sprung body.
  // They do not tilt the underlying highway or add gravity to the motor.
  if(v.flats||v.chains){
    for(let i=0;i<4;i++){
      const vibration=(v.chains?.009:0)+.014*(v.flats?.[i]||0)
      height[i]+=rough(xy[i],vibration)-springDrop(v,fit,i)
    }
    const [rl,rr,fl,fr]=height
    const grade=(fl+fr-rl-rr)*.5/(front-rear)
    ridePitch=clamp(Math.atan(grade),-.585,.585)
    rideBank=clamp(Math.atan((rl-rr+fl-fr)*.25/half*Math.cos(ridePitch)),-.443,.443)
    rideGround=v.y+clamp((rl+rr+fl+fr)*.25-grade*(front+rear)*.5-v.y,-.43,.43)-.013
  }
  const grip=1-(winter?.038:.178)*wet
  const frontGrip=(patch[2].grip+patch[3].grip)*.5*grip
  const rearGrip=(patch[0].grip+patch[1].grip)*.5*grip
  const surface=patch[0]===patch[1]?patch[0]:patch[2]===patch[3]?patch[2]:patch[0]
  return {xy,height,patch,pitch,bank,ground,ridePitch,rideBank,rideGround,friction:grip,grip:traction*.25*grip,frontGrip,rearGrip,
    surface:surface.name,drag:resistance*.25,rough:roughness*.25}
}
