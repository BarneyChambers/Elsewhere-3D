// Exercise six families of plots, including very narrow runs, an L return,
// a central light well, a stair and a dwelling reached through a shop.
// Keep coordinates far from the origin so float rounding is exercised.
import {studyParcel} from '../../Elsewhere/tools/fabric-lab.mjs'
import {polygon} from '../../Elsewhere/src/math.js'
import {construct} from '../architecture-study.mjs'
import {upperRoom} from '../../src/interior.js'
import {walkingGrid,needsApproach} from '../../src/floor-space.js'
import {livingSpace} from '../../src/garage-space.js'
import {add,basis,dist2,normal,roll} from '../../src/geo.js'

const blocks=process.argv[4]==='--blocks'

function parcel(seed){
  const r=i=>roll(seed,1198+i)
  const family=seed%6,depth=3+7.5*r(1),width=3.1+6*r(2),angle=r(3)*Math.PI*2
  const u=[Math.cos(angle),Math.sin(angle)],origin=[-5464359.443657584,836366.0530256118]
  const cfg={use:family===5?'commercial':'house',origin,u,levels:family>2?3:1}
  if(blocks)return studyParcel(seed,{use:'apartments',origin,u,levels:3+Math.floor(r(4)*3),
    width:14+12*r(5),depth:14+12*r(6),
    context:{density:.68+.32*r(7),wealth:r(8),rural:false,year:1944+Math.floor(r(9)*81)}})
  if(family!==0&&family!==4)Object.assign(cfg,{width,depth})
  const example=studyParcel(seed,cfg)
  if(family===2||family===3){
    const {f}=example,project=basis(origin,u),point=(x,y)=>project(width*(x-.5),depth*y)
    const shell=family===2?[[0,0],[1,0],[1,.58],[.65,.58],[.65,1],[0,1]]:[[0,0],[1,0],[1,1],[0,1]]
    const holes=family===3?[[point(.37,.45),point(.37,.71),point(.63,.71),point(.63,.45)]]:undefined
    example.f=polygon(f.id,shell.map(t=>point(...t)),f.tags,{holes})
  }
  return example
}

function inspect(r,door){
  const entry=r.level?r.door:add(r.door,door.out,-.87)
  const grid=walkingGrid(livingSpace(r,r.garage),entry)
  const missing=[]
  if(!grid.walk(r.fittings))missing.push('stair')
  // A fixture must be in the household it serves. Seal all private
  // entrances at once before testing the common escape route.
  const common=r.fittings.filter(f=>!f.wing)
  if(r.subdivision){
    result.divided++
    const publicGrid=walkingGrid(livingSpace(r,r.garage),entry)
    if(r.units.length<2||!publicGrid.walk([...common,...r.units.map(z=>({...z,type:'partition',h:2.6}))],[]))
      missing.push('sealed stair')
    for(const z of r.units)if(!publicGrid.approach({...z,entrance:add(z.door,normal(z.u),.78)}))
      missing.push('public threshold')
    if(common.some(f=>['cot','bed','bath','kitchen','kitchenette','sinkUnit'].includes(f.type)))
      missing.push('communal private fitting')
  }else{
    for(const group of [['bed','cot'],['kitchen','kitchenette','sinkUnit'],['bath','cloakroom','washbasin']]){
      if(!common.some(f=>group.includes(f.type)))missing.push(group.join('/'))
    }
    if(!common.some(f=>f.hob!=null||f.type==='hearth'))missing.push('hob')
  }
  if(!r.brief.radial&&(!r.switch||!grid.approach(r.switch)))missing.push('switch')
  const doors=new Set()
  for(const f of r.pockets||[]){
    if(doors.has(f.id))missing.push('duplicate doorway')
    doors.add(f.id)
    if(f.leaves===1)result.single++
    else result.pairs++
    if(f.travel<=1||f.y!==r.y||!f.name||!r.zones.some(z=>z.role===f.role&&z.door&&dist2(z.door,f.p)<1e-8))
      missing.push('misplaced panel')
  }
  for(const z of r.zones||[]){
    if(z.wing)result.wings++
    if(z.wing&&z.unit){
      if(z.role==='studioApartment')result.studios++
      else if(z.role==='apartment')result.apartments++
      else missing.push('unknown dwelling')
      for(let i=1;i<z.brief?.rooms;i++)if(!doors.has(z.unit+'/bedroom/'+i+'/door'))missing.push('bedroom door')
      if(!doors.has(z.unit+'/door')||!doors.has(z.unit+'/bathroom/door'))missing.push('unit doors')
      if(!z.switch||!grid.approach(z.switch))missing.push('unit switch')
      const pieces=r.fittings.slice(z.first,z.last)
      for(const type of ['bath','bed'])
        if(!pieces.some(p=>p.type===type&&p.wing===z.wing))missing.push('unit '+type)
      if(!pieces.some(p=>['couch','armchair'].includes(p.type)&&p.wing===z.wing))missing.push('unit lounge')
      if(!pieces.some(p=>['kitchenette','kitchen'].includes(p.type)&&p.wing===z.wing))missing.push('unit kitchen')
      if(!pieces.some(p=>p.wing===z.wing&&p.sink!=null&&p.hob!=null))missing.push('unit tap or hob')
    }
    if((z.wing||z.unit)&&(!z.door||!grid.approach({p:z.door,u:z.gate||z.u,w:z.opening,d:.105,entrance:z.door})))
      missing.push(z.role+' passage')
  }
  for(const f of r.fittings){
    if(needsApproach(f)&&!grid.approach(f))missing.push(f.type+' approach')
    if(f.hob!=null&&(!grid.approach(f,f.hob)||!grid.approach(f,f.sink)))missing.push('individual tap or hob')
  }
  return missing
}

const count=Number(process.argv[2]??24000),start=Number(process.argv[3]??0)
if(!Number.isInteger(count)||count<1||!Number.isInteger(start)||start<0||start+count>2**32)
  throw Error('Use [number of plots] [first seed] [--blocks] inside the 32-bit range.')
const result={count,start,blocks,wings:0,studios:0,apartments:0,divided:0,single:0,pairs:0,floors:0,ground:0,upper:0,aboveShop:0,other:0,issues:{},failed:0,examples:[]}
for(let seed=start;seed<start+count;seed++){
  const {room,door}=construct(parcel(seed))
  if(!room?.fittings)throw Error('Missing plan for seed '+seed)
  for(let j=0;j<(room.stairs?.levels||1);j++){
    const v=j?upperRoom(room,j):room
    if(v.type!=='home'||v.hall||v.store){result.other++;continue}
    result.floors++
    if(j)result.upper++
    else result.ground++
    if(j&&room.store)result.aboveShop++
    const missing=inspect(v,door)
    if(!missing.length)continue
    result.failed++
    for(const item of missing)result.issues[item]=(result.issues[item]||0)+1
    if(result.examples.length<50)result.examples.push({seed,level:j,plan:v.layout,missing})
  }
}
console.log(JSON.stringify(result,null,2))
if(result.failed||!result.floors)process.exitCode=1
