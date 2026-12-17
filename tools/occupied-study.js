import {studyParcel} from '../Elsewhere/tools/fabric-lab.mjs'
import {householdBrief} from '../Elsewhere/src/dwellings.js'
import {construct} from './architecture-study.mjs'
import {Batch,T,STRIDE} from '../src/mesh.js'
import {roomBatch,upperRoom} from '../src/interior.js'
import {livingSpace} from '../src/garage-space.js'
import {layFloor} from '../src/room-style.js'
import {wellOpening} from '../src/stairs.js'
import {inWell} from '../src/stair-frame.js'
import {add,area,basis,dist2,inShape,lerp,normal,segDist2,sub} from '../src/geo.js'
import {walkingGrid} from '../src/floor-space.js'

// Feed the same tag vocabulary to building() that real commercial
// parcels carry. The viewer and raster tests share the same list.
export const trades={
  doctors:['Clinic','bed'],dentist:['Dental surgery','bed'],hospital:['Hospital','counter'],
  pharmacy:['Pharmacy','shelf'],optician:['Optician','shelf'],veterinary:['Veterinary practice','bed'],
  office:['Office','desk'],bank:['Bank','counter'],post_office:['Post office','counter'],
  townhall:['Town hall','desk'],station:['Station','noticeboard'],school:['Classroom','noticeboard'],
  library:['Library','bookcase'],laboratory:['Laboratory','bench'],sports_centre:['Changing room','wardrobe'],
  grocery:['Grocer','market'],butcher:['Butcher','displayCase'],bakery:['Bakery','displayCase'],
  cafe:['Café','dining'],restaurant:['Restaurant','kitchen'],pub:['Pub','counter'],
  garage:['Garage','tyres'],hardware:['Hardware','industrial'],electronics:['Electronics','desk'],
  tailor:['Tailor','clothing'],hairdresser:['Salon','barber'],hotel:['Hotel','bed'],
  art:['Gallery shop','displayCase'],florist:['Florist','planter'],farm:['Farm store','rack']
}

// The game streams the courtyard lining with the outside walls, not
// with the furniture. Isolate those faces for the section viewer and
// rebase them from the parcel origin to the room batch.
function courtWalls(parcel,room,{data,indices}){
  if(!parcel.f.holes?.length)return
  const edges=[]
  for(const h of parcel.f.holes)for(let i=0;i<h.length;i++)
    edges.push([sub(h[i],parcel.origin),sub(h[(i+1)%h.length],parcel.origin)])
  const n=data.length/STRIDE,out=[],mask=new Uint8Array(n)
  for(let i=0;i<n;i++){
    const k=i*STRIDE,p=[data[k],data[k+2]]
    if(Math.abs(data[k+4])<.025&&edges.some(([a,b])=>segDist2(p,a,b)<.21**2))mask[i]=1
  }
  const shift=sub(parcel.origin,room.center),moved=new Map(),points=[]
  for(let i=0;i<indices.length;i+=3){
    if(!mask[indices[i]]||!mask[indices[i+1]]||!mask[indices[i+2]])continue
    for(let j=i;j<i+3;j++){
      const at=indices[j]
      if(!moved.has(at)){
        const vertex=data.slice(at*STRIDE,(at+1)*STRIDE)
        vertex[0]+=shift[0];vertex[2]+=shift[1]
        moved.set(at,points.length/STRIDE)
        points.push(...vertex)
      }
      out.push(moved.get(at))
    }
  }
  return {data:new Float32Array(points),indices:new Uint32Array(out)}
}

export function studyRoom(seed,options={},level=0,observe=false,trace){
  const parcel=studyParcel(seed,options)
  if(options.business)parcel.f.tags.shop=options.business
  const {room:base,door,batches}=construct(parcel)
  const storeys=base.stairs?.levels||1
  const room=level&&level<storeys?upperRoom(base,level):base
  const installed=observe?[]:null
  const b=roomBatch(room,false,null,0,null,observe?{installed,...trace}:trace)
  let adjacent
  if(room.gallery){
    const other=upperRoom(base,room.level+(room.gallery.deck?-1:1))
    adjacent={room:other,mesh:roomBatch(other)}
  }
  const fabric=new Batch(room.center)
  const floor=livingSpace(room,room.garage)
  const ceiling=room.stairs?.ceiling||2.92
  if(!room.level){
    layFloor(fabric,floor)
    const holes=[...(room.holes||[])]
    if(room.stairs)holes.push(wellOpening(room.stairs))
    fabric.poly(room.p,room.y+ceiling,0xe3dbcc,T.ceiling,holes)
  }
  const court=courtWalls(parcel,room,batches[0])
  const m2=Math.abs(area(floor.p))-(room.holes||[]).reduce((n,h)=>n+Math.abs(area(h)),0)
  return {room,door,parcel,storeys,installed,adjacent,court,batches:[b,fabric.bake()],m2}
}

export function findRoom(start,category,level=0){
  const business=Object.hasOwn(trades,category)?category:null
  const standard=!category||category==='any'
  const traditional=['felt','reed','clay','carved','zellij','tatami','log','cane','lattice'].includes(category)
  const options=standard||traditional?{use:'house'}:business?{use:'commercial',width:15,depth:19,levels:4,business}:
    {use:'house',width:12.6,depth:13.6,levels:1,context:{year:2008,wealth:.88,density:.22}}
  for(let i=0;i<20000;i++){
    const seed=(start+i)>>>0
    if(!business&&!standard){
      const p=studyParcel(seed,options),b=householdBrief(p.f.tags)
      if(traditional?b.craft!==category:b.activity!==category||!['mixed','timber','modern','deco'].includes(b.craft))continue
    }
    const study=studyRoom(seed,options,level)
    const {room}=study
    if(business&&level===0&&room.business!==business)continue
    if(category==='cooking'){
      const kitchen=room.fittings.find(f=>f.type==='kitchen')
      if(!kitchen?.island||!kitchen.uppers.some(q=>q.kind==='open')||!kitchen.uppers.some(q=>q.kind==='hood'))continue
    }
    if(['gaming','records'].includes(category)&&(!room.fittings.some(f=>f.gallery&&f.facing)||
      !room.fittings.some(f=>f.type==='coffeeTable')))continue
    if(category==='music'&&!room.fittings.some(f=>f.type==='desk'))continue
    return study
  }
  throw Error('No matching occupied floor in the search range.')
}

function hits(f,p,h){
  const x=p[0]-f.p[0],z=p[1]-f.p[1]
  return (f.h>h||f.type==='wardrobe'||f.type==='bookcase')&&Math.abs(x*f.u[0]+z*f.u[1])<f.w*.5+.071&&
    Math.abs(z*f.u[0]-x*f.u[1])<f.d*.5+.071
}

// Choose an observation point on the same walkable grid as the player.
// Score views by distance and line of sight to both ends of the fitting.
export function inspection({room:r,door},f,detail){
  const space=livingSpace(r,r.garage),entry=r.level?r.door:add(r.door,door.out,-.87)
  const grid=walkingGrid(space,entry)
  grid.walk(r.fittings)
  const q=basis(f.p,f.u),stove=f.type==='hearth'
  const goal=detail?.goal||(f.type==='kitchen'?(f.island?4.55:3.05):stove?2.54:Math.min(4.08,f.w*.57+2.13))
  const height=detail?.height||(f.type==='kitchen'?1.54:f.type==='desk'?1.414:1.348)
  const target=detail?.target||add(f.p,normal(f.u),f.island?.772:0)
  const focus=detail?.focus??(f.type==='kitchen'?1.27:f.type==='desk'?1.079:f.h<.7?.68:1.05)
  let score=-Infinity,eye=grid.approach(f)||entry
  const visible=(p,t)=>{
    for(let i=1;i<16;i++){
      const a=i/16,k=lerp(p,t,a)
      if(!inShape(k,space)||r.stairs&&inWell(r.stairs,k))return false
      for(const o of r.fittings)if(o!==f&&hits(o,k,height+(focus-height)*a))return false
    }
    return true
  }
  for(const a of [.31,-.32,.12,-.08,.54,-.58,.82,-.82,1.07,-1.07,1.37,-1.37,2.47,-2.47,2.91,-2.91]){
    for(let d=goal+.64;d>1.16;d-=.46){
      const p=grid.approach({...f,entrance:q(Math.sin(a)*d,Math.cos(a)*d)})
      if(!p||dist2(p,f.p)<1.21||!visible(p,detail?target:f.p))continue
      const bonus=[-1,1].filter(s=>visible(p,q(s*f.w*.436,0))).length
      const rank=bonus*1.71-Math.abs(Math.abs(a)-.357)*1.39-Math.abs(goal-d)*1.24
      if(rank>score){eye=p;score=rank}
    }
  }
  return {eye,height,target,focus}
}
