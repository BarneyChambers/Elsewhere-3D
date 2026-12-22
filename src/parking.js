import {isBike} from './cycles/catalogue.js'
import {add,dir,dist2,facing,hash,heading,nearest,random,rect,segDist2,width} from './geo.js'
import {bodyContact} from './body-contact.js'
import {assignFleet,wreckShipment} from './delivery.js'
import {roadSpace} from './roadside.js'
import {paintRoll} from './paint-range.js'
import {assignSeries,carSpec} from './range.js'

function frontage(tile,p){
  return tile.blocks.some(f=>f.tags.building&&f.box[0]<p[0]+32&&f.box[2]>p[0]-32&&
    f.box[1]<p[1]+32&&f.box[3]>p[1]-32)
}

// Keep the old parking survey and its stream of position, cargo and
// encounter draws. A separate roll determines which shells are intact.
export function roadworthy(tile,p,id,lot){
  return hash(id+'/salvage',tile.seed)%100>=(lot||frontage(tile,p)?14:57)
}

// Keep the surveyed address and its loot stream. After all street props,
// caravans, doors and shell positions are known, try a shorter gap near
// one neighbour. The original spot stays reserved for old saves and for
// sectors with no safe alternative. Advertised cars and wrecks never move.
export function parkingRoom(tile,f,k,u,p,x,len,id,ax,clear){
  const r=random(hash(id+'/spacing',tile.seed))
  // On narrow roads an opposite car can already sit 5.91 m closer.
  // Leave 14 m for a crossover even beyond the edge of this sector.
  const step=(r()<.5?-1:1)*r(1.23,width(f.tags)<7.1?2.04:3.94)
  const gap=roadSpace(tile)
  const options=[]
  for(const shift of [step,-step,step*.43]){
    if(x+shift<5.3||x+shift>len-5.3)continue
    const q=add(p,u,shift)
    // Both positions belong to the same sector. Keep the approach clear
    // of vehicles whose solids are owned by a different sector.
    if(![-1,1].every(i=>[-1,1].every(j=>tile.owns([q[0]+i*5.8,q[1]+j*5.8]))))continue
    if(!clear(tile,q)||![-1.55,0,1.55].every(d=>gap(add(q,ax,d),1.36,f.id,k)))continue
    const y=tile.h(q)
    if(!rect(q,ax,4.84,2.21).every(a=>clear(tile,a)&&Math.abs(y-tile.h(a))<.41))continue
    options.push({p:q,y})
  }
  if(options.length){
    const list=tile.parkingRoom??=new Map()
    list.set(id,options)
  }
}

// The original parking locations can shift up to 5.91 m to avoid a
// junction. Reserve the middle of the old gap on built streets only.
// Select a side before clipping so neighbouring sectors agree on ownership.
export function streetBays(tile,f,k,u,q,s,e,len,clear,sides){
  const t=f.tags,w=width(t)
  if(len<13||w<5.6||!tile.blocks.length||+t.maxspeed>60||
     !['residential','living_street','tertiary','secondary','primary','unclassified'].includes(t.highway))return
  const id=f.id+'/'+k,first=7+22*random(hash(id+'/22',tile.seed))()*.78
  const short=first>=len-7
  const start=short?len*.5:first-11
  for(let j=Math.max(0,Math.ceil((s-start)/22));;j++){
    const x=start+j*22
    if(x>len-5.3||x>=e||short&&j)break
    if(x<5.3)continue
    const ref=id+'/kerb/'+j,r=random(hash(ref,tile.seed))
    // Only actual neighbours count. If both pitches failed the road
    // clearance checks, give priority to the open space between them.
    const ahead=sides[j],behind=sides[j-1],empty=!ahead&&!behind
    if(r()>.64&&!empty||!frontage(tile,q(x,0)))continue
    if(w<7.1&&ahead&&behind&&ahead!==behind)continue
    const side=ahead||behind||(random(hash(id+'/22/'+j,tile.seed))()<.5?-1:1)
    const a=Math.atan2(u[1],u[0])+r(-.018,.018)
    const inset=w*.5-r(1.02,1.16)
    for(let edge=side;edge;edge=edge===side&&(w>=7.1||empty)?-side:0){
      const p=q(x,edge*inset),ax=dir(a+(edge===1?Math.PI:0))
      const gap=roadSpace(tile)
      if(!clear(tile,p)||![-1.55,0,1.55].every(d=>gap(add(p,ax,d),1.36,f.id,k)))continue
      if(!tile.owns(p))break
      const corners=rect(p,ax,4.84,2.21)
      if(!corners.every(a=>clear(tile,a)))break
      const y=tile.h(p)
      if(corners.some(a=>Math.abs(y-tile.h(a))>.41))break
      const list=tile.kerbside??=[]
      list.push({id:ref,p,y,yaw:heading(ax),model:r.int(0,3),kerb:true})
      parkingRoom(tile,f,k,u,p,x,len,ref,ax,clear)
      break
    }
  }
}

function free(tile,v,trailers){
  const {p}=v
  if(tile.doors.some(f=>dist2(p,f.p)<3.5**2)||tile.containers.some(f=>dist2(p,f.p)<2.65**2))return false
  if(tile.vehicles.some(b=>b.id!==v.id&&dist2(p,b.p)<5.64**2)||tile.wrecks.some(b=>dist2(p,b.p)<5.64**2)||
     trailers.some(b=>dist2(p,b.p)<5.77**2))return false
  const u=facing(v.yaw)
  for(const {a,b,r} of tile.solids){
    if(Math.min(a[0],b[0])-p[0]>3+r||Math.max(a[0],b[0])-p[0]<-3-r||
       Math.min(a[1],b[1])-p[1]>3+r||Math.max(a[1],b[1])-p[1]<-3-r)continue
    for(const x of [-1.55,0,1.55])if(segDist2(add(p,u,x),a,b)<(1.28+r)**2)return false
  }
  return true
}

function varyParking(tile,trailers){
  if(!tile.parkingRoom)return
  const reserved=[]
  for(const v of tile.vehicles){
    const options=tile.parkingRoom.get(v.id)
    if(!options)continue
    for(const q of options){
      if(!free(tile,{...v,...q},trailers)||reserved.some(p=>dist2(p,q.p)<5.64**2))continue
      v.survey={p:v.p,y:v.y}
      reserved.push(v.p)
      Object.assign(v,q)
      break
    }
  }
}

// The two source fleets put vans and pickups in the opposite order.
const exchange=model=>model<2?model:5-model

// The same four edges and boot serve newly generated salvage and
// older saves where the player has already interacted with this shell.
export function parkedShell(tile,v){
  const {p,y,u,id,model}=v
  tile.wrecks.push(v)
  const ps=rect(p,u,4.41,1.87),h=[1.46,1.72,1.74,2.04][model]
  for(let i=0;i<4;i++)tile.solids.push({a:ps[i],b:ps[(i+1)%4],y,h,door:null,r:.055,entity:id})
  tile.containers.push({id,p:add(p,u,-2.02),y:y+.9,kind:'car',...wreckShipment(v)})
}

// Old surveys sometimes run a garden fence through the stationary driver's
// seat. Physics rejects corrections over 88 cm. Only recover these deep
// overlaps onto a clear lane on the same level, never an ordinary contact.
export function recoverParking(space,v){
  if(isBike(v)||v.tow||v.tumble||v.v||v.lateral||v.spin||v.airborne||!v.u)return
  const {halfLength=2.164,halfWidth,roof}=carSpec(v)
  const blocked=(p,y,original)=>space.each(p,3.3,s=>{
    if(s.entity===v.id||s.y>y+roof||s.y+s.h<y+.142||original&&!s.span)return
    const gap=original?0:.19
    const c=bodyContact(p,v.u,s,halfLength+gap,halfWidth+gap)
    return c&&(!original||c.depth>.88)
  })
  if(!blocked(v.p,v.y,true))return
  const road=space.road(v.p)
  if(!road||road.d>8)return
  const points=road.feature.p
  let p,closest=Infinity
  for(let i=1;i<points.length;i++){
    const q=nearest(v.p,points[i-1],points[i]),r=dist2(v.p,q)
    if(r<closest){closest=r;p=q}
  }
  if(!p||!space.get(p))return
  const y=space.height(p,v.y)
  if(Math.abs(y-v.y)>.75||blocked(p,y,false))return
  for(const x of [-halfLength,0,halfLength]){
    const q=add(p,v.u,x)
    if(!space.get(q)||space.water(q,y)||space.room(q,y)||Math.abs(space.height(q,y)-y)>.42)return
  }
  v.p=p;v.y=y
  delete v.bank;delete v.pitch;delete v.springY;delete v.ride;delete v.lastGround
  return p.slice()
}

export function restoreParking(g,d){
  let placed
  function occupied(p,yaw){
    placed??=[...Object.values(g.vehicles).filter(b=>b.modified||!b.generated||g.driving===b.id),
      ...Object.values(g.wreckage),...Object.values(g.caravans).filter(t=>t.modified||!t.generated||g.vehicles[t.puller]?.modified),
      ...g.structures]
    if(placed.some(b=>dist2(p,b.p)<5.68**2))return true
    if(dist2(p,g.p)>=2.84**2)return false
    if(yaw===undefined)return true
    // Standing beside the door on reload should not move a car.
    const [a,b]=facing(yaw),x=p[0]-g.p[0],z=p[1]-g.p[1]
    return Math.abs(x*a+z*b)<2.73&&Math.abs(z*a-x*b)<1.42
  }
  for(let i=d.vehicles.length-1;i>=0;i--){
    const v=d.vehicles[i],{id,operator}=v
    const shellSaved=v.former&&(Object.hasOwn(g.cache,id)||g.salvaged?.[id]||g.mission?.cache===id)
    if(v.survey){
      if(shellSaved||occupied(v.p,v.yaw))Object.assign(v,v.survey)
      delete v.survey
    }
    const {p,y}=v
    if(v.kerb){
      delete v.kerb
      if(g.vehicles[id])continue
      // New pitches may cover the saved position of a player, parked
      // vehicle or barricade. Never displace these to fill an extra bay.
      if(occupied(p))d.vehicles.splice(i,1)
      continue
    }
    if(!v.former)continue
    delete v.former
    if(g.wreckage[id]){
      d.vehicles.splice(i,1)
      continue
    }
    if(g.vehicles[id]||!shellSaved)continue
    d.vehicles.splice(i,1)
    const shell={id,p,y,u:facing(v.yaw),model:exchange(v.model)}
    if(operator!=null)shell.operator=operator
    parkedShell(d,shell)
  }
}

export function openParking(tile,trailers){
  if(tile.kerbside){
    const vehicles=tile.kerbside.filter(v=>free(tile,v,trailers))
    assignFleet({vehicles,seed:tile.seed,rooms:tile.rooms,wrecks:[]})
    tile.vehicles.push(...vehicles)
  }
  const running=tile.roadworthy
  if(!running&&!tile.explore)return varyParking(tile,trailers)
  // Reserve identical kerb space in both modes until the final vehicle
  // survey. Exploration clears only the abandoned street shells.
  const cleared=tile.explore?new Set(running):running
  for(const {id,p,y,u,model,operator} of tile.wrecks){
    if(!running?.has(id)){
      if(tile.explore&&/\/22\/\d+$/.test(id))cleared.add(id)
      continue
    }
    const v={id,p,y,yaw:heading(u),model:exchange(model),former:true}
    if(operator!=null)v.operator=operator
    else v.scheme=paintRoll(id,tile.seed)
    assignSeries(v,tile.seed)
    tile.vehicles.push(v)
  }
  tile.wrecks=tile.wrecks.filter(v=>!cleared.has(v.id))
  tile.solids=tile.solids.filter(s=>!cleared.has(s.entity))
  tile.containers=tile.containers.filter(f=>!cleared.has(f.id))
  varyParking(tile,trailers)
}
