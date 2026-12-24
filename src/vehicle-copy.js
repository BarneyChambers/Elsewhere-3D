import {add,clamp,dist,dist2,dot,heading,key,normal,segDist2,sub,turn,unit,width as roadWidth} from './geo.js'
import {exitPoint} from './boarding.js'
import {bodyContact} from './body-contact.js'
import {coveredBridgeSupport} from './levels.js'
import {approachReach,copyCrossing} from './copy-crossing.js'
import {resetCar} from './car-impact.js'
import {camper,hitch,hitchLength,linked,onAxle,settleCaravan} from './caravan.js'
import {commissioned,footprint} from './coach/plan.js'
import {isBike} from './cycles/catalogue.js'
import {dismount} from './cycles/access.js'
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

const levelTolerance=1.12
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

// A bend can have samples every eight metres. Only the ends with a
// cross street, changed speed or missing continuation need the full
// junction setback. Stop at an unverified corner or a change of way.
function continuations(space){
  const ends=new Map()
  for(const d of space.sectors.values())for(const e of d.streets?.lanes||[]){
    if(e.walk)continue
    for(const p of [e.a,e.b]){
      const k=key(p,100)
      if(!ends.has(k))ends.set(k,[])
      ends.get(k).push(e)
    }
  }
  return (e,p,clearance,margin,tolerance)=>{
    const list=ends.get(key(p,100))
    if(list?.length!==2)return clearance+margin
    const next=list.find(n=>n!==e)
    if(!next||next.way!==e.way||next.deck||next.la||next.lb||next.circle||
      e.kph!==next.kph||e.reverseKph!==next.reverseKph||e.one!==next.one||e.offset!==next.offset)return clearance+margin
    const q=p===e.a?next.a:next.b
    if(dist2(p,p===e.a?next.b:next.a)>.0001||dist2(q,p)<.01)return clearance+margin
    const u=unit(sub(e.b,e.a)),v=unit(sub(q,p))
    const forward=dot(u,v)*(p===e.a?-1:1)
    if(forward<.94)return clearance+margin
    const run=dist(q,p)*forward,drift=Math.abs(dot(normal(u),v))
    // The furthest axle must still be in its own lane. The extra
    // junction setback is empty space and can follow a gentle bend.
    return Math.max(0,clearance+margin-run,clearance-tolerance*forward/Math.max(.0001,drift))
  }
}

// Use the same split junctions, signed lane directions and kerb offsets
// as traffic. Search both sides of a sector boundary in distance order.
function candidates(space,origin,front,rear,halfWidth,crossing){
  const choices=[],reach=crossing?approachReach:48
  const setback=crossing&&continuations(space)
  for(const tile of space.sectors.values()){
    for(const e of tile.streets?.lanes||[]){
      if(!streets.has(e.h)||e.walk||e.deck||e.la||e.lb||e.circle||e.width*.5<e.offset+halfWidth||
        segDist2(origin,e.a,e.b)>(reach+e.offset)**2)continue
      const tags=tile.roads.find(f=>f.id===e.way)?.tags
      if(tags?.motorroad==='yes'||tags?.foot==='no'||tags?.foot==='private'||
        tags?.access&&!['public','yes','permissive'].includes(tags.access)||
        tags?.motor_vehicle==='no'||tags?.motor_vehicle==='private')continue
      const allowed=crossing?.approaches.get(e.way)
      if(crossing&&!allowed)continue
      // Keep the complete vehicle clear of the cross street at either end.
      const margin=Math.max(3.5,e.width*.5)
      const span=dist(e.a,e.b),tolerance=Math.max(0,Math.min(e.offset,e.width*.5-e.offset)-halfWidth)
      for(const sign of [-1,1]){
        if(sign*e.one<0||(sign<0?e.reverseKph??e.kph:e.kph)>60)continue
        const a=sign>0?e.a:e.b,b=sign>0?e.b:e.a
        const first=setback?setback(e,a,rear,margin,tolerance):rear+margin
        const last=span-(setback?setback(e,b,front,margin,tolerance):front+margin)
        if(last<first)continue
        const u=unit(sub(b,a)),start=add(a,normal(u),e.offset)
        const near=clamp(dot(sub(origin,start),u),first,last)
        const range=Math.min(reach,Math.ceil((last-first)*.5)*2)
        for(let step=-range;step<=range;step+=2){
          const x=near+step
          if(x<first||x>last)continue
          const p=add(start,u,x),r=dist2(origin,p)
          if(r<=reach**2&&(!allowed||allowed.some(line=>segDist2(p,line.a,line.b)<(e.offset+.25)**2)))
            choices.push({p,u,r})
        }
      }
    }
  }
  return choices.sort((a,b)=>a.r-b.r||a.p[0]-b.p[0]||a.p[1]-b.p[1])
}

function occupants(g,v){
  const people=[...g.enemies,...g.traffic.people.values(),...g.raids.actors.values()]
  if(g.partner&&g.partner.ride!==v.id)people.push(g.partner)
  if(g.peer?.p)people.push(g.peer)
  return people
}

function occupied(people,middle,u,y,h,halfLength,halfWidth){
  const side=normal(u)
  return people.some(a=>a.p&&!a.dead&&!(a.hp<=0)&&Math.abs((a.floorY??a.y??y)-y)<h+1.8&&
    Math.abs(dot(sub(a.p,middle),u))<halfLength+.55&&Math.abs(dot(sub(a.p,middle),side))<halfWidth+.9)
}

function landing(g,v,t,body,level,crossing){
  const s=g.space,bike=isBike(v),offset=bike?[0,0]:sub(exitPoint(v),v.p)
  const doorX=dot(offset,v.u),doorZ=dot(offset,normal(v.u))
  // Reserve room to pull forward and include the entire drawbar and
  // straightened caravan in both the clearance and the support checks.
  const front=body.w*.5+2.5,rear=(t?hitchLength(v)+camper.arm+camper.x:body.w*.5)+.5
  const halfWidth=Math.max(body.d*.5,t?camper.z:0)+.19,h=Math.max(body.h,t?camper.roof:0)
  const halfLength=(front+rear)*.5
  const people=occupants(g,v)
  for(const {p,u} of candidates(s,v.p,front,rear,halfWidth,crossing)){
    const y=s.height(p)
    if(!Number.isFinite(y)||!crossing&&Math.abs(y-level)>levelTolerance)continue
    const middle=add(p,u,front-halfLength),side=normal(u)
    if(s.each(middle,Math.hypot(halfLength,halfWidth)+.4,wall=>{
      if(wall.entity===v.id||t&&wall.entity===t.id||wall.y>y+h+.45||wall.y+wall.h<y-.45)return
      return bodyContact(middle,u,wall,halfLength,halfWidth)
    }))continue
    if(occupied(people,middle,u,y,h,halfLength,halfWidth))continue
    const exit=bike?dismount(g,{...v,p,u,y,yaw:heading(u)}):add(add(p,u,doorX),side,doorZ)
    if(!exit||!s.get(exit)||s.water(exit,y)||s.publicFloor(exit,y)||s.room(exit,y)||
      Math.abs(s.ground(exit,y)-y)>.42||s.solid(exit,y,bike?.37:.42,1.84,v.id))continue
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

// The water may have risen above the old road, or the new deck may be
// higher than the saved bonnet. Confirm the new surface under both wheel
// tracks, including the hitch, before accepting an in-place change of grade.
function onDeck(g,v,t,body,deck){
  if(!deck)return
  const s=g.space
  const front=body.w*.5,rear=t?hitchLength(v)+camper.arm+camper.x:front
  const h=Math.max(body.h,t?camper.roof:0),side=normal(v.u)
  const half=Math.max(body.d*.5,t?camper.z:0)
  const n=Math.ceil(front+rear)
  for(let i=0;i<=n;i++){
    const x=(front+rear)*i/n-rear,p=add(v.p,v.u,x)
    for(const z of [-half,0,half]){
      const q=add(p,side,z),y=s.height(q,deck.y)
      if(!s.get(q)||!Number.isFinite(y)||Math.abs(y-deck.y)>.25+Math.abs(x)*.12||
        s.water(q,y)||s.room(q,y)||s.solid(q,deck.y,.1,h,t&&x<-hitchLength(v)?t.id:v.id,v.p))return
    }
  }
  // Do not rotate the car or drive a trailer into a parapet at a bend.
  const middle=add(v.p,v.u,(front-rear)*.5)
  if(occupied(occupants(g,v),middle,v.u,deck.y,h,(front+rear)*.5,half))return
  if(s.each(middle,Math.hypot((front+rear)*.5,half)+.4,wall=>{
    if(wall.entity===v.id||t&&wall.entity===t.id||wall.y>deck.y+h||wall.y+wall.h<deck.y+.14||
      coveredBridgeSupport(s,wall,v.p,deck.y))return
    return bodyContact(middle,v.u,wall,(front+rear)*.5,half)
  }))return
  return {p:deck.p,u:v.u,y:deck.y}
}

// Called only for a changed-map copy, after the complete starting ring is
// indexed and before any new checkpoint. Commit the move as one unit.
export function recoverCopiedCar(g,previous){
  const v=g.vehicles[g.driving]
  if(!v)return
  // Match moveCar's physical hull here. Reserve the wider deck including
  // mirrors only when assessing potential destinations.
  const t=linked(g,v),bike=isBike(v),body=footprint(v),tune=carSpec(v),built=commissioned(v)
  if(bike){
    body.h=Math.max(body.h,1.9)
    body.d+=2*Math.abs(body.offset||0)
  }
  const length=built?body.w*.5-.066:tune.halfLength||2.164
  const width=v.tumble?.width||(built?body.d*.5-.066:tune.halfWidth)
  const lost=missingDeck(g.space,v,previous.vehicleY,built?body.w*.5-.37:1.86)||
    t&&missingDeck(g.space,t,previous.trailerY,1.835,1.827)
  // While attached, the caravan still has the old survey's axle height.
  // Check the proposed new position before changing any of its state.
  const axle=t&&onAxle(g.space,t,v).floor
  const wet=g.space.water(v.p,v.y)||t&&g.space.water(t.p,axle)
  // A shallow riverbank can leave the vehicle on dry soil underneath
  // its own bridge. Compare the deck as well as the two map heights.
  const otherLevel=Math.abs(g.space.height(v.p)-v.y)>1||
    Math.abs(previous.vehicleY-v.y)>1||t&&Math.abs(t.y-axle)>levelTolerance
  // A removed junction can leave a short bike pointing directly at
  // the parapet of the surviving bridge without touching it yet.
  const road=previous.street&&g.space.road(v.p)
  const replaced=road?.feature?.tags.bridge&&road.name!==previous.street&&
    road.d<=roadWidth(road.feature.tags)*.5+width&&
    [0,length+.3,-length].some(x=>{
      const p=add(v.p,v.u,x),line=road.feature.p
      const room=Math.max(0,roadWidth(road.feature.tags)*.5-width)
      return !line.some((b,i)=>i&&segDist2(p,line[i-1],b)<=room**2)
    })
  const clearance=!previous.floor||/\/bridge\/\d+$/.test(previous.floor)
  const crossing=clearance&&(lost||wet||otherLevel||replaced)?copyCrossing(g.space,v.p,previous.street):undefined
  const regraded=crossing&&(replaced||crossing.surface&&Math.abs(crossing.surface.y-v.y)>1||
    t&&Math.abs(axle-v.y)>levelTolerance)
  if(bike&&(!crossing||v.tip||!lost&&!wet&&!regraded))return
  if(!lost&&!regraded&&!(wet&&crossing)&&!trapped(g.space,v,length,width,v.tumble?.height||body.h)&&
    !(t&&trapped(g.space,{...t,y:axle},camper.x,camper.z,camper.roof))){
    if(t&&Math.abs(t.y-axle)>.05&&!wet){
      settleCaravan(g.space,t,v)
      g.reindex()
    }
    return
  }
  // Prefer the surviving deck and then clear lanes near the saved height.
  // Only a matching approach to this crossing may extend the search onto
  // a bank where the entire road and water level have changed together.
  const target=!v.tumble&&(onDeck(g,v,t,body,crossing?.surface)||
    landing(g,v,t,body,lost?previous.vehicleY:v.y)||
    crossing?.approaches.size&&landing(g,v,t,body,previous.vehicleY,crossing))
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
  g.message(metres<.05?'Map changed · vehicle back on the bridge':
    'Map changed · moved vehicle '+metres.toFixed(1)+' m to a clear lane',6)
}
