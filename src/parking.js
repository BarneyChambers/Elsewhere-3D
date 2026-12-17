import {isBike} from './cycles/catalogue.js'
import {add,dir,dist2,facing,hash,heading,nearest,random,rect,segDist2,width} from './geo.js'
import {bodyContact} from './body-contact.js'
import {assignFleet,shipment} from './delivery.js'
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

// The original parking locations can shift up to 5.91 m to avoid a
// junction. Reserve the middle of the 22 m gap on built streets only.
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
      break
    }
  }
}

function free(tile,v,trailers){
  const {p}=v
  if(tile.doors.some(f=>dist2(p,f.p)<3.5**2)||tile.containers.some(f=>dist2(p,f.p)<2.65**2))return false
  if(tile.vehicles.some(b=>dist2(p,b.p)<5.64**2)||tile.wrecks.some(b=>dist2(p,b.p)<5.64**2)||
     trailers.some(b=>dist2(p,b.p)<5.77**2))return false
  const u=facing(v.yaw)
  for(const {a,b,r} of tile.solids){
    if(Math.min(a[0],b[0])-p[0]>3+r||Math.max(a[0],b[0])-p[0]<-3-r||
       Math.min(a[1],b[1])-p[1]>3+r||Math.max(a[1],b[1])-p[1]<-3-r)continue
    for(const x of [-1.55,0,1.55])if(segDist2(add(p,u,x),a,b)<(1.28+r)**2)return false
  }
  return true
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
  tile.containers.push({id,p:add(p,u,-2.02),y:y+.9,kind:'car',...shipment(v.operator)})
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
  for(let i=d.vehicles.length-1;i>=0;i--){
    const v=d.vehicles[i],{id,p,y,operator}=v
    if(v.kerb){
      delete v.kerb
      if(g.vehicles[id])continue
      // New pitches may cover the saved position of a player, parked
      // vehicle or barricade. Never displace these to fill an extra bay.
      placed??=[...Object.values(g.vehicles).filter(b=>b.modified||!b.generated||g.driving===b.id),
        ...Object.values(g.wreckage),...Object.values(g.caravans).filter(t=>t.modified||!t.generated||g.vehicles[t.puller]?.modified),
        ...g.structures]
      if(dist2(p,g.p)<2.84**2||placed.some(b=>dist2(p,b.p)<5.68**2))d.vehicles.splice(i,1)
      continue
    }
    if(!v.former)continue
    delete v.former
    if(g.wreckage[id]){
      d.vehicles.splice(i,1)
      continue
    }
    if(g.vehicles[id]||!Object.hasOwn(g.cache,id)&&!g.salvaged?.[id]&&g.mission?.cache!==id)continue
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
  if(!running&&!tile.explore)return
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
}
