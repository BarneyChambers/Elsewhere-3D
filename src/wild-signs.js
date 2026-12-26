import {add,dist2,hash,inShape,roll,segDist2,SIZE,HALF,width,tileAt} from './geo.js'
import {celestial,forecast} from './climate.js'
import {boatWater} from './boat-water.js'
import {surveyBand} from './waterscapes.js'
import {waterCycle} from '../Elsewhere/src/waterscapes.js'

// These are alternatives to the survivor's daily material gather. Never
// put them in shared loot, touch a bush's rolls or advance a herd's RNG.
export const pickMinutes=10
const patch=(name,goods,where)=>({name,goods,where})
export const wildPicks={
  cones:patch('Split pine cones',{pineNuts:1},'in the taiga'),
  hazel:patch('Hazel shells',{hazelnuts:1},'in autumn and winter woods'),
  gold:patch('Golden caps',{chanterelle:2},'in woods after rain'),
  cloud:patch('Amber fruit',{cloudberry:2},'on summer tundra'),
  bramble:patch('Bramble fruit',{blackberry:2},'in summer woods'),
  mulberry:patch('Fallen mulberries',{mulberry:2},'in rainforest'),
  flowers:patch('Flowering herbs',{herbs:2},'in open grassland'),
  leaves:patch('Young leaves',{greens:2},'in spring meadows'),
  pods:patch('Dry seed heads',{seed:1},'in desert scrub or winter fields'),
  sticks:patch('Broken boughs',{wood:2},'in cold woodland'),
  reeds:patch('Reed roots',{worms:1,herbs:1},'along rivers and lakes'),
  wrack:patch('Tangled wrack',{worms:2},'on exposed seashores'),
  log:patch('Driftwood',{wood:2},'along the coast')
}
export const browse={
  'mountain-hare':['flowers','leaves','pods'],
  'roe-deer':['flowers','leaves','hazel','bramble','mulberry'],
  reindeer:['cloud','flowers','pods','gold'],
  moose:['leaves','reeds','flowers'],
  'red-fox':['bramble','mulberry','wrack','reeds']
}

// Compare local daylight with the next quarter of the 96-day solar
// year. Even a short growing season runs the other way south of zero.
function seasonAt(seed,day,d){
  const noon=(day-.5)*1440
  const daylight=t=>{
    const c=celestial(seed,t,d.origin[1])
    return c.sunset-c.sunrise-720
  }
  const now=daylight(noon),next=daylight(noon+24*1440)
  const damp=[720,360].some(before=>forecast(seed,noon-before,d.origin,d.env).rain>.22)
  const season=Math.abs(now)+Math.abs(next)<.001?damp?'Rains':'Dry spell':
    Math.abs(now)>Math.abs(next)?now>0?'Summer':'Winter':next>0?'Spring':'Autumn'
  return {season,damp}
}

const cold=new Set(['tundra','taiga','alpine'])
const wooded=new Set(['forest','wood','taiga','rainforest','orchard'])
const pasture=new Set(['grass','grassland','pasture','meadow','heath','scrub','wetland','park'])
const built=new Set(['residential','commercial','retail','industrial','construction','military','railway','farmyard'])
const hard=new Set(['paving','concrete','asphalt','bare_rock','scree'])
function underWay(p,f){
  const clearance=width(f.tags)*.5+1.25
  for(let i=1;i<f.p.length;i++)if(segDist2(p,f.p[i-1],f.p[i])<clearance**2)return true
  return false
}
export function pavedGround(d,p){
  const contains=f=>inShape(p,f)
  return d.shopAprons?.some(contains)||d.homeCourts?.some(contains)||d.shireWalks?.some(contains)||
    d.junctions?.some(contains)
}
function landAt(d,p,bank){
  if(pavedGround(d,p)||d.drives?.some(f=>underWay(p,f)))return
  let cover
  for(const f of d.features){
    if(f.kind==='line'&&f.tags.railway&&!f.tags.tunnel&&underWay(p,f))return
    if(f.kind!=='area'||!f.box||!inShape(p,f))continue
    const t=f.tags,land=t.landuse||t.natural||t.leisure
    if(t.building||t.highway||t.amenity||t.aeroway||t.railway||t['area:highway']||
      t.man_made||built.has(land)||hard.has(land)&&!(bank&&land==='bare_rock')||land==='farmland')return
    if(!bank&&(land==='beach'||land==='sand'||land==='mud'))return
    if(wooded.has(land)||pasture.has(land))cover=land
  }
  if(!cover&&(d.rooms.length>4||hard.has(d.env.cover)&&!(bank&&d.env.cover==='bare_rock')))return
  return cover||d.env.biome
}

function cropAt(env,land,{season,damp},r){
  const winter=season==='Winter',summer=season==='Summer',autumn=season==='Autumn'
  const forest=wooded.has(land),pine=land==='taiga'||env.biome==='taiga'&&forest
  if(cold.has(env.biome)||env.temperature<.27){
    if(summer&&r<.68)return 'cloud'
    if(pine)return winter||r<.65?'cones':'sticks'
    return winter||autumn?'pods':'flowers'
  }
  if(env.biome==='rainforest')return damp&&r<.57?'gold':'mulberry'
  if(env.biome==='desert'||env.biome==='dunes'||env.moisture<.22)return damp&&r<.62?'flowers':'pods'
  if(forest){
    if(damp&&!winter&&r<.65)return 'gold'
    if(autumn||winter)return r<.56?'hazel':'sticks'
    return summer||r<.34?'bramble':'flowers'
  }
  if(winter||autumn&&r<.6)return 'pods'
  return r<.48?'leaves':'flowers'
}

// One small stand per 32 m cell, plus the changing strand line. Keep
// the roots on their owning sector, even when the water is next door.
const cell=32,side=SIZE/cell
const cache=new WeakMap()
const offsets=[[-.48,0],[.48,0],[0,-.48],[0,.48]]
const east=[1,0]
function site(space,d,p,seed,local,bank){
  const [x,z]=p
  if(Math.abs(x-d.origin[0])>HALF-.75||Math.abs(z-d.origin[1])>HALF-.75||space.water(p)||space.room(p))return
  const land=landAt(d,p,bank)
  if(!land||!bank&&(d.env.ocean||land==='ocean'||land==='rock'||surveyBand(d,p)>2))return
  for(const f of d.roads)if(underWay(p,f))return
  for(const f of d.containers)if(dist2(p,f.p)<2.5**2)return
  const y=space.height(p)
  if(!Number.isFinite(y)||Math.abs(space.ground(p)-y)>.05||space.publicFloor(p,y))return
  const heights=[]
  for(const offset of offsets){
    const q=add(p,offset),dy=space.height(q)-y
    if(Math.abs(dy)>.107||space.water(q))return
    heights.push(dy)
  }
  // The roots are bent along this plane in the local object mesh.
  const slope=[(heights[1]-heights[0])/.96,(heights[3]-heights[2])/.96]
  const r=roll(seed,41)
  // Fresh wrack gathers on exposed flats. Drier beaches also hold timber.
  const crop=bank?bank==='sea'?surveyBand(d,p)>2||r<.6?'wrack':'log':'reeds':cropAt(d.env,land,local,r)
  const id='wild/'+x+'/'+z
  return {id,p,y,u:east,type:'wildPatch',seed,slope,crop,bank,season:local.season,
    key:d.key,command:id+'/'+crop+'/'+local.day}
}

// Walk sparse transects of the existing metre mask. A transition is
// only a candidate. Check both pedestrian water and the actual column
// so bridges, piers and freshwater lagoons do not count as salt water.
function strand(space,d,x,z,seed,local,westEast,northSouth){
  if(!d.shore&&!westEast&&!northSouth)return
  const x0=x-d.origin[0]+HALF,z0=z-d.origin[1]+HALF
  let probes=0
  for(let line=0;line<10;line++){
    const vertical=line%2,step=vertical?SIZE:1
    const row=3+6*((Math.floor(line/2)+(seed>>>0)%5)%5)
    const start=z0*SIZE+x0+(vertical?row:row*SIZE),base=vertical?z0:x0
    for(let i=Math.max(-1,-base);i<=Math.min(cell+1,SIZE-base);i++){
      const boundary=base+i,k=start+i*step
      let sign
      if(boundary===0||boundary===SIZE){
        if(!(vertical?northSouth:westEast))continue
        sign=boundary===0?-1:1
      }else{
        if(!d.shore||d.shore[k]===d.shore[k-step])continue
        sign=d.shore[k]?1:-1
      }
      const a=i-1.5*sign,b=i+.55*sign
      if(a<0||a>=cell)continue
      if(++probes>10)return
      const point=t=>vertical?[x+row+.5,z+t]:[x+t,z+row+.5]
      const wet=point(b)
      if(!space.water(wet))continue
      const column=boatWater(space,wet)
      if(!column)continue
      const patch=site(space,d,point(a),seed,local,column.kind)
      if(patch&&Math.abs(patch.y-column.level)<1.2)return patch
    }
  }
}

// A mask can arrive after its neighbour. Cache only the presence and
// live contour number, never a reference that could retain a whole tile.
function edgeLevel(d){return d?.shore?d.wetLimit||1:0}
function stands(g,d,x,z){
  let local=cache.get(d)
  if(!local||local.day!==g.day||local.seed!==g.seedInt){
    local={...seasonAt(g.seedInt,g.day,d),day:g.day,seed:g.seedInt,cells:[]}
    cache.set(d,local)
  }
  const i=(x-d.origin[0]+HALF)/cell,j=(z-d.origin[1]+HALF)/cell,k=i+j*side
  const westEast=i===0||i===side-1?edgeLevel(g.space.get([x+(i?cell:-1),z])):0
  const northSouth=j===0||j===side-1?edgeLevel(g.space.get([x,z+(j?cell:-1)])):0
  const level=(d.wetLimit||0)+(westEast<<8)+(northSouth<<16)
  let row=local.cells[k]
  if(row&&row.level===level)return row.plants
  const seed=hash('wild/'+x+'/'+z,g.seedInt),plants=[]
  const edge=strand(g.space,d,x,z,seed,local,westEast,northSouth)
  if(edge)plants.push(edge)
  for(let i=0;i<4;i++){
    const p=[x+5+Math.floor(roll(seed,10+i*2)*22),z+5+Math.floor(roll(seed,11+i*2)*22)]
    if(edge&&dist2(edge.p,p)<8**2)continue
    const bush=site(g.space,d,p,seed,local)
    if(bush){plants.push(bush);break}
  }
  local.cells[k]={level,plants}
  return plants
}

export function pickedToday(g,key){
  return g.tradeskills?.day===g.day&&g.tradeskills.squares.includes(key)
}

export function wildPatches(g,p,radius,animal=false){
  const out=[]
  if(g.mode==='horde'||g.benchmark||!g.space?.get)return out
  const start=a=>Math.floor((a-radius)/cell)*cell
  for(let x=start(p[0]);x<=p[0]+radius;x+=cell)for(let z=start(p[1]);z<=p[1]+radius;z+=cell){
    const d=g.space.get([x+cell/2,z+cell/2])
    if(!d?.env||!d.fieldwork||d.env.biome==='ice'||d.env.biome==='glacier'||!animal&&pickedToday(g,d.key))continue
    for(const f of stands(g,d,x,z)){
      // Vehicles and camp structures can move onto a cached stand.
      if(dist2(f.p,p)>radius*radius||g.space.solid(f.p,f.y,.55,1.2)||
        g.structures.some(b=>dist2(f.p,b.p)<1.65**2&&Math.abs(b.y-f.y)<1.5))continue
      out.push(f)
    }
  }
  return out.sort((a,b)=>dist2(a.p,p)-dist2(b.p,p))
}

// Keep the lens, ground captions and Journal inside the mesh budget.
export function patchView(g,radius=27){
  if(g.flight||g.pilot||g.driving||g.helm||g.trainTrip||g.room||g.passenger)return []
  const nearby=wildPatches(g,g.p,radius)
  if(nearby.length>5)nearby.length=5
  return nearby
}

// A contour can become wet before the ordinary ten-minute work finishes.
// Check the whole operation, including a crest just before the end.
export function minutesToFlood(g,p,horizon=pickMinutes){
  const band=surveyBand(g.space.get(p),p)
  if(band<=2)return Infinity
  const river=band>=110,level=band-(river?110:3)
  const covered=t=>{
    const stages=waterCycle(t)
    return (river?stages.flood:stages.tide)*100+1e-7>=level
  }
  for(let n=0;n<=horizon;n++){
    const t=g.clock+n
    if(covered(t)||level===100&&n&&covered(Math.floor(t)))return n
  }
  return Infinity
}

export const patchReach=2.6
export function patchOffer(g,f){
  if(f&&tileAt(g.p)!==f.key)return 'Step into the same square as the patch.'
  if(!f||g.support||dist2(g.p,f.p)>patchReach**2||Math.abs(g.y-f.y)>1.1||
    g.space.cast(g.p,g.y+1,f.p,f.y+.24,.025)<.99)return 'Stand within 2.6 m with a clear reach.'
  if(minutesToFlood(g,g.p)<=pickMinutes||minutesToFlood(g,f.p)<=pickMinutes)return 'Water rising · step back from the bank.'
  return ''
}

// Low mounds can hide a close stand even when the wall ray is clear.
// Describe only patches that can be seen from this side of the obstacle.
export function visibleSign(g,f){
  const x=f.p[0]-g.p[0],z=f.p[1]-g.p[1],span=Math.hypot(x,z)
  const y=g.y+(g.crouch?1.05:1.48),top=f.y+(f.type==='wildPatch'?.2:.035)
  if(Math.abs(top-y)>2+.47*span||g.space.cast(g.p,y,f.p,top,.012)<.99)return false
  for(let i=.8;i<span-.18;i+=1.25){
    const t=i/span,q=[g.p[0]+x*t,g.p[1]+z*t]
    if(!g.space.get(q)||g.space.height(q)>y+(top-y)*t)return false
  }
  return true
}
