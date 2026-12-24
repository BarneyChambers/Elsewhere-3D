import {add,clamp,dist,dist2,dot,heading,normal,segDist2,sub,turn,unit} from './geo.js'
import {exitPoint} from './boarding.js'
import {bodyContact} from './body-contact.js'
import {coveredBridgeSupport} from './levels.js'
import {resetCar} from './car-impact.js'
import {camper,hitch,hitchLength,linked,settleCaravan} from './caravan.js'
import {commissioned,footprint} from './coach/plan.js'
import {isBike} from './cycles/catalogue.js'
import {inGarage} from './garage-space.js'
import {placeCargo} from './mantle.js'
import {carSpec} from './range.js'

// A previous street may now run through the middle of a house. A car can
// fit between all four walls and still have no way through the front door.
// Leave real garage bays, stacked roads and ordinary shallow contact alone.
function trapped(space,v,length,width,roof){
  const {p,u}=v,y=v.y+(v.tumble?0:clamp(v.ride||0,-.17,1.9))
  if(!space.get(p)||space.publicFloor(p,y))return false
  const room=space.room(p,y)
  if(inGarage(room,p))return false
  if(room&&room.y<y+roof&&room.top>y+.14&&[-1,1].every(sign=>{
    const q=add(p,u,sign*length*.5)
    return space.room(q,y)===room&&!inGarage(room,q)
  }))return true
  // A vehicle step rejects corrections over 88 cm. Only fixed map walls
  // qualify here, never the driver's hull or another passing vehicle.
  return space.each(p,Math.hypot(length,width)+.4,s=>{
    if(!s.owner||s.entity||s.door||s.y>y+roof||s.y+s.h<y+.142)return
    if(!v.tumble&&coveredBridgeSupport(space,s,p,v.y))return
    return bodyContact(p,u,s,length,width)?.depth>.88
  })
}

const reach=48,levelTolerance=1.12
const streets=new Set(['living_street','residential','unclassified','tertiary','secondary','primary'])

// Integrating the new sectors has already settled the car on their terrain.
// Compare the old running surface with the new one at the contacts checked
// by moveCar and the hitch. A ford or water beside a parapet is not a drop.
function missingDeck(space,v,level,front,back=front){
  if(!Number.isFinite(level))return false
  for(const x of [0,front,-back]){
    const p=x?add(v.p,v.u,x):v.p
    if(space.get(p)&&space.water(p,level)&&level-space.height(p,level)>levelTolerance)return true
  }
  return false
}

// Use the same split junctions, signed lane directions and kerb offsets
// as traffic. Search both sides of a sector boundary in distance order.
function candidates(space,origin,front,rear,halfWidth){
  const choices=[]
  for(const tile of space.sectors.values()){
    for(const e of tile.streets?.lanes||[]){
      if(!streets.has(e.h)||e.walk||e.deck||e.la||e.lb||e.circle||e.width*.5<e.offset+halfWidth||
        segDist2(origin,e.a,e.b)>(reach+e.offset)**2)continue
      const tags=tile.roads.find(f=>f.id===e.way)?.tags
      if(tags?.motorroad==='yes'||tags?.foot==='no'||tags?.foot==='private')continue
      // Keep the complete vehicle clear of the cross street at either end.
      const margin=Math.max(3.5,e.width*.5)
      const last=dist(e.a,e.b)-front-margin,first=rear+margin
      if(last<first)continue
      for(const sign of [-1,1]){
        if(sign*e.one<0||(sign<0?e.reverseKph??e.kph:e.kph)>60)continue
        const a=sign>0?e.a:e.b,b=sign>0?e.b:e.a
        const u=unit(sub(b,a)),start=add(a,normal(u),e.offset)
        const near=clamp(dot(sub(origin,start),u),first,last)
        for(let step=-reach;step<=reach;step+=2){
          const x=near+step
          if(x<first||x>last)continue
          const p=add(start,u,x),r=dist2(origin,p)
          if(r<=reach**2)choices.push({p,u,r})
        }
      }
    }
  }
  return choices.sort((a,b)=>a.r-b.r||a.p[0]-b.p[0]||a.p[1]-b.p[1])
}

function landing(g,v,t,body,level){
  const s=g.space,offset=sub(exitPoint(v),v.p)
  const doorX=dot(offset,v.u),doorZ=dot(offset,normal(v.u))
  // Reserve room to pull forward and include the entire drawbar and
  // straightened caravan in both the clearance and the support checks.
  const front=body.w*.5+2.5,rear=(t?hitchLength(v)+camper.arm+camper.x:body.w*.5)+.5
  const halfWidth=Math.max(body.d*.5,t?camper.z:0)+.19,h=Math.max(body.h,t?camper.roof:0)
  const halfLength=(front+rear)*.5
  const people=[...g.enemies,...g.traffic.people.values(),...g.raids.actors.values()]
  if(g.partner&&g.partner.ride!==v.id)people.push(g.partner)
  for(const {p,u} of candidates(s,v.p,front,rear,halfWidth)){
    const y=s.height(p)
    if(!Number.isFinite(y)||Math.abs(y-level)>levelTolerance)continue
    const middle=add(p,u,front-halfLength),side=normal(u)
    if(s.each(middle,Math.hypot(halfLength,halfWidth)+.4,wall=>{
      if(wall.entity===v.id||t&&wall.entity===t.id||wall.y>y+h+.45||wall.y+wall.h<y-.45)return
      return bodyContact(middle,u,wall,halfLength,halfWidth)
    }))continue
    if(people.some(a=>a.p&&!a.dead&&!(a.hp<=0)&&Math.abs((a.floorY??a.y??y)-y)<h+1.8&&
      Math.abs(dot(sub(a.p,middle),u))<halfLength+.55&&Math.abs(dot(sub(a.p,middle),side))<halfWidth+.9))continue
    const exit=add(add(p,u,doorX),side,doorZ)
    if(!s.get(exit)||s.water(exit,y)||s.publicFloor(exit,y)||s.room(exit,y)||
      Math.abs(s.ground(exit,y)-y)>.42||s.solid(exit,y,.42,1.84,v.id))continue
    const steps=Math.ceil(front+rear)
    let clear=true
    for(let i=0;i<=steps&&clear;i++){
      const x=(front+rear)*i/steps-rear,axle=add(p,u,x)
      for(const z of [-halfWidth,0,halfWidth]){
        const q=add(axle,side,z),ground=s.height(q)
        if(!s.get(q)||s.water(q,ground)||s.room(q,ground)||s.publicFloor(q,ground)||
          Math.abs(ground-y)>.22+Math.abs(x)*.12||s.solid(q,ground+.14,.1,h,v.id)){
          clear=false
          break
        }
      }
    }
    if(clear)return {p,u,y}
  }
}

// Called only for a changed-map copy, after the complete starting ring is
// indexed and before any new checkpoint. Commit the move as one unit.
export function recoverCopiedCar(g,previous){
  const v=g.vehicles[g.driving]
  if(!v||isBike(v))return
  // Match moveCar's physical hull here. Reserve the wider deck including
  // mirrors only when assessing potential destinations.
  const t=linked(g,v),body=footprint(v),tune=carSpec(v),built=commissioned(v)
  const length=built?body.w*.5-.066:tune.halfLength||2.164
  const width=v.tumble?.width||(built?body.d*.5-.066:tune.halfWidth)
  const lost=missingDeck(g.space,v,previous.vehicleY,built?body.w*.5-.37:1.86)||
    t&&missingDeck(g.space,t,previous.trailerY,1.835,1.827)
  if(!lost&&!trapped(g.space,v,length,width,v.tumble?.height||body.h)&&
    !(t&&trapped(g.space,t,camper.x,camper.z,camper.roof)))return
  // Search at the old deck's elevation. The water can be several metres
  // below both banks and may have its own unrelated towpath or service road.
  const target=!v.tumble&&landing(g,v,t,body,lost?previous.vehicleY:v.y)
  if(!target)throw Error('No safe road nearby for this vehicle. Open the original save in its matching game version.')
  const {p,u,y}=target,metres=dist(v.p,p),yaw=heading(u)
  for(const drop of g.drops)if(drop.support===v.id){
    const local=sub(drop.p,v.p)
    drop.p=add(add(p,u,dot(local,v.u)),normal(u),dot(local,normal(v.u)))
    drop.y+=y-v.y
  }
  g.camYaw+=turn(v.yaw,yaw)
  v.p=p;v.y=y;v.yaw=yaw;v.modified=true
  resetCar(v)
  if(t){
    t.u=v.u.slice();t.yaw=yaw;t.p=add(hitch(v),t.u,-camper.arm);t.modified=true
    settleCaravan(g.space,t,v)
  }
  g.p=p.slice();g.y=y;g.yaw=yaw;g.velocity=[0,0];g.speed=g.vertical=g.immersion=g.damp=0
  g.room=null;g.air=g.swimming=false
  const a=g.partner
  if(a?.ride===v.id){
    a.p=p.slice();a.y=y;a.yaw=yaw;a.speed=a.immersion=0;a.velocity=[0,0]
    a.approach=a.board=null
  }
  g.reindex()
  for(const drop of g.drops)if(drop.support===v.id)placeCargo(g,drop,v.id)
  g.updateContext()
  g.message('Map changed · moved vehicle '+metres.toFixed(1)+' m to a clear lane',6)
}
