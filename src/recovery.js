import {keyName} from './key-bindings.js'
import {phrase} from './message-format.js'
import {add,clamp,dist,dist2,dot,facing,nearest,normal,sub,unit,width} from './geo.js'
import {approachReach,copyCrossing} from './copy-crossing.js'
import {walkingRoute} from './walking-route.js'
import {roofClear} from './roof-height.js'
import {roadSpeed} from './chassis.js'
import {inWell} from './stairs.js'
import {exitRoute,hasRider} from './vehicle-access.js'
import {isBike} from './cycles/catalogue.js'
import {dismountParty} from './cycles/access.js'
import {recoverCopiedCar} from './vehicle-copy.js'
import {recoverCopyDrops} from './copy-drops.js'

// Walk a bounded grid on the current floor. Crossing a sector boundary
// requires loaded ground. A door within reach is an ordinary way out,
// including a board the survivor can pick back up.
const directions=[[.48,0],[-.48,0],[0,.48],[0,-.48]]
function wayOut(s,p,y,room,budget,checkFrom){
  const range=room?8:2.4
  const doors=s.nearby(p,'doors',range+2.3)
  const seen=new Set([0]),queue=[[p,y,0,0]]
  for(const [q,h,i,j] of queue){
    if(budget&&--budget.steps<0)return false
    // At a changed outdoor spawn, a few steps may only reach the corner
    // of a new walled yard. Require an exit from the original 24 m square.
    const beyond=!checkFrom||Math.abs(checkFrom[0]-q[0])>=12||Math.abs(checkFrom[1]-q[1])>=12
    if(beyond&&dist2(p,q)>=range*range||room&&s.room(q,h)!==room)return true
    if(room?.stairs&&inWell(room.stairs,q))return true
    for(const d of doors){
      if(Math.abs(d.y-h)<1.22&&dist2(q,d.p)<2.18**2&&
        s.cast(q,h+1.13,d.p,d.y+1,.03,d,false,false,d.id)>.99)return true
    }
    for(const step of directions){
      const x=i+Math.sign(step[0]),z=j+Math.sign(step[1]),key=x+z*100
      if(seen.has(key))continue
      seen.add(key)
      const r=add(q,step)
      if(!s.get(r)||checkFrom&&s.water(r,h))continue
      const ground=s.ground(r,h)
      if(!Number.isFinite(ground)||Math.abs(ground-h)>.42||s.solid(r,ground,.33,1.24))continue
      queue.push([r,ground,x,z])
    }
  }
  return false
}

function clearOfPeople(g,p,y){
  const near=z=>z?.p&&!z.dead&&!(z.hp<=0)&&Math.abs((z.floorY??z.y??y)-y)<1.8&&dist2(z.p,p)<.92**2
  return !near(g.peer)&&!near(g.partner)&&!g.enemies.some(near)
}

// A new lot can replace the old pavement. Check the *new* walking surface
// from the nearest clear positions, including the walls of adjacent lots.
function copyStreets(s,origin){
  // A rear wall can separate the closest centreline from every opening
  // in this yard. Include approaches on the other sides of the block.
  const roads=new Map()
  for(const sector of s.sectors.values())for(const {p,tags:t,id} of sector.roads){
    if(!['living_street','residential','unclassified','tertiary','secondary','primary'].includes(t.highway)||
      t.bridge||t.tunnel||t.motorroad==='yes'||['private','no'].includes(t.foot)||
      t.access&&!['public','yes','permissive'].includes(t.access))continue
    for(let i=1;i<p.length;i++){
      const q=nearest(origin,p[i-1],p[i]),d=dist2(q,origin)
      if(d<72**2&&d<(roads.get(id)?.d??Infinity))roads.set(id,{p:q,d})
    }
  }
  const targets=[]
  for(const {p,d} of [...roads.values()].sort((a,b)=>a.d-b.d)){
    if(!targets.length&&d>=48**2)break
    if(!targets.some(q=>dist2(q,p)<6**2))targets.push(p)
    if(targets.length===3)break
  }
  return targets
}

// Leave enough ground to turn at the water's edge. Avoid a tilted
// shoreline, a new overhang and interiors at the actual landing height.
function openBank(s,p,y){
  return !s.room(p,y)&&!s.publicFloor(p,y)&&!s.water(p,y)&&directions.every(step=>{
    const q=add(p,step)
    return s.get(q)&&!s.water(q,y)&&Math.abs(s.ground(q,y)-y)<=.4
  })
}

// The middle of a wide span can be farther from either bank than the
// ordinary search radius. Use the verges of the old road's new approaches.
// Check a walk to the road, since a hedge or retaining wall can separate
// the verge from the lane even when they are only a few metres apart.
function approachLanding(g,crossing){
  if(!crossing)return
  const s=g.space,options=[]
  for(const segments of crossing.approaches.values())for(const {a,b,t} of segments){
    const span=dist(a,b)
    if(span<4)continue
    const u=unit(sub(b,a)),v=normal(u),base=clamp(dot(sub(g.p,a),u),2,span-2)
    for(const offset of [0,-4,4,-9,9,-16,16]){
      const x=base+offset
      if(x<2||x>span-2)continue
      const target=add(a,u,x)
      for(const side of [-1,1]){
        const p=add(target,v,side*(.5*width(t)+1.15)),r=dist2(g.p,p)
        if(r<=approachReach**2)options.push({p,r,target})
      }
    }
  }
  options.sort((a,b)=>a.r-b.r||a.p[0]-b.p[0]||a.p[1]-b.p[1])
  let budget=3600
  for(const {p,target} of options){
    if(!s.get(p)||!s.get(target))continue
    const y=s.ground(p)
    if(!Number.isFinite(y)||!openBank(s,p,y)||s.solid(p,y,.42,1.84)||!clearOfPeople(g,p,y))continue
    const route=walkingRoute(s,p,y,target,(q,h)=>!s.room(q,h)&&dist2(q,target)<1.5**2,Math.min(300,budget))
    if(route.p)return {p,y}
    budget-=route.visits
    if(budget<=0)return
  }
}

function copyLanding(g,room,floor,bank=false){
  const s=g.space,origin=g.p
  const streets=room||floor?[]:copyStreets(s,origin)
  // A swimmer's feet are below the waterline. Search from the surface
  // instead, and require a dry walk back to a public road on this bank.
  const ref=bank?s.height(origin):g.y
  if(bank&&!streets.length)return
  const budget={steps:18000}
  let routes=6400,next=0
  for(let i=1;i<=450;i++){
    const p=add(origin,facing(i*2.39996),38*i/450)
    if(!s.get(p)||s.water(p,ref)||s.room(p,ref)!==room||s.publicFloor(p,ref)?.id!==floor?.id)continue
    if(room?.stairs&&inWell(room.stairs,p,.34)||floor?.kind==='roof'&&!roofClear(floor.base,p,.42))continue
    const y=s.ground(p,ref)
    if(!Number.isFinite(y)||Math.abs(y-ref)>(bank?5:1.12)||s.solid(p,y,.42,1.84)||!clearOfPeople(g,p,y))continue
    if(bank&&!openBank(s,p,y))continue
    if(streets.length){
      const street=streets[next%streets.length]
      // Reserve enough of the fixed search budget for a first route
      // around a whole terrace. Later attempts sample other approaches.
      const limit=next===0?1800:1100
      next++
      const route=walkingRoute(s,p,y,street,(q,h)=>!s.room(q,h)&&dist2(q,street)<1.5**2,Math.min(limit,routes))
      routes-=route.visits
      if(route.p)return {p,y}
      if(routes<=0)return
    }else{
      if(budget.steps<=0)return
      if(wayOut(s,p,y,room,budget,!floor&&!room&&origin))return {p,y}
    }
    // Spread failed searches across the ring instead of exhausting the
    // whole route budget on centimetre offsets inside one fenced pocket.
    i+=10
  }
}

// Run once after ordinary floor, prop and vehicle restoration, before
// restoring directions or writing the first checkpoint of a changed map.
export function checkMapCopy(g,previous){
  if(!previous||g.pilot||g.flight||g.helm||g.support)return
  if(g.driving)return recoverCopiedCar(g,previous)
  if(g.swimming){
    if(!previous.findBank)return
    const crossing=copyCrossing(g.space,g.p,previous.street),deck=crossing?.surface
    const keep=deck&&!g.space.solid(g.p,deck.y,.42,1.84)&&clearOfPeople(g,g.p,deck.y)
    const landing=keep?deck:copyLanding(g,null,null,true)??approachLanding(g,crossing)
    if(!landing)throw Error('No safe bank with a path to a road nearby. To resume swimming, open the copy again with the dry bank option off.')
    const origin=g.p
    g.p=landing.p;g.y=landing.y;g.room=null
    g.swimming=false;g.immersion=g.damp=0
    recoverCopyDrops(g,origin,previous.drops)
    g.navVersion++;g.updateContext()
    g.message(keep?'Map changed · back on the bridge':
      'Map changed · moved '+Math.sqrt(dist2(origin,g.p)).toFixed(1)+' m to a dry bank',6)
    return
  }
  const s=g.space,room=s.room(g.p,g.y),floor=s.publicFloor(g.p,g.y)
  // Every occupied multi-storey building records its own floor key. A
  // different key here can put an old pedestrian inside a new building.
  const newBuilding=room?.stairs&&previous.floor!==room.stairs.id
  const blocked=s.solid(g.p,g.y,.33,g.crouch?1.24:1.74)||floor?.kind==='roof'&&!roofClear(floor.base,g.p,.33)
  if(!newBuilding&&!blocked&&
    (floor||room?.level||g.y>s.ground(g.p,g.y)+.1||wayOut(s,g.p,g.y,room,null,!room&&g.p)))return
  const keep=room?.level||room&&blocked&&previous.floor===room.id
  const landing=copyLanding(g,keep?room:null,floor)
  if(!landing)throw Error('No safe landing nearby on this map. Open the original save in its matching game version.')
  const metres=Math.sqrt(dist2(g.p,landing.p))
  g.p=landing.p;g.y=landing.y;g.room=s.room(g.p,g.y)
  g.navVersion++;g.updateContext()
  g.message('Map changed · moved '+metres.toFixed(1)+' m to clear ground',6)
}

function candidate(g,origin,y,room,kind){
  // Search nearest first. A point in another building or on a different
  // storey is never an exit. Prefer remaining in the same room when a
  // furnishing blocks the feet, even if a street is closer through a wall.
  const s=g.space,max=kind==='exit'?7:kind==='sealed'?9:4.5
  const budget={steps:18000}
  for(const outside of room?[false,true]:[true]){
    if(outside&&room?.level||!outside&&kind==='sealed')continue
    for(let n=1;n<=max*4;n++){
      const distance=n*.25,steps=Math.ceil(distance*11)
      for(let k=0;k<steps;k++){
        const p=add(origin,facing(k*2*Math.PI/steps),distance)
        if(!s.get(p)||s.water(p,y))continue
        const h=s.ground(p,y)
        if(!Number.isFinite(h)||Math.abs(h-y)>1.12||s.room(p,h)!==(outside?null:room))continue
        if(s.solid(p,h,.42,1.84)||!clearOfPeople(g,p,h))continue
        if(kind==='exit'&&distance<1.25)continue
        if(directions.some(step=>{
          const q=add(p,step,.75)
          return !s.get(q)||s.water(q,h)||Math.abs(s.ground(q,h)-h)>.42
        }))continue
        if(budget.steps<=0)return
        if(!wayOut(s,p,h,outside?null:room,budget))continue
        return {kind,p,y:h,distance}
      }
    }
  }
}

// Recomputed by the simulation on confirmation. The client supplies no
// coordinates and cannot use recovery to make progress along a clear road.
export function recoveryPlan(g){
  const fail=reason=>({reason})
  if(!g?.ready||g.dead||g.health<=0||g.benchmark)return fail('Recovery is unavailable during this run.')
  if(g.flight||g.pilot||g.helm||g.passenger||g.trainTrip||g.board||g.vault||g.descent||g.evading||g.seat||g.interaction||g.support)
    return fail('Finish the current action or leave the seat first.')
  const s=g.space,v=g.vehicles[g.driving],p=v?.p??g.p,y=v?.y??g.y
  if(g.driving&&!v)return fail('Wait for the vehicle to load, then try again.')
  if(!Number.isFinite(y))return fail('Wait for the ground to load, then try again.')
  const loaded=s.get(p),room=loaded?s.room(p,y):null
  let kind
  if(v){
    if(roadSpeed(v)>.1||v.airborne||v.tumble&&!v.tumble.rest||v.fall)
      return fail('Stop the vehicle completely before checking for a way out.')
    const pair=hasRider(g,v)
    const exit=(isBike(v)?dismountParty(g,v,null,pair):exitRoute(g,v,{pair}))?.p
    if(exit&&wayOut(s,exit,s.ground(exit,y),s.room(exit,y)))
      return fail('There is room to get out. Resume and press '+keyName('exit')+'.')
    kind='exit'
  }else if(!loaded)kind='missing'
  else if(g.air)return fail('Reach steady ground first.')
  else if(g.swimming)return fail(phrase('shore.recover','Stop moving and press {key} to face a bank. Check {journal} Condition for safer headings and soundings.',{key:keyName('jump'),journal:keyName('journal')}))
  else if(s.solid(p,y,.33,g.crouch?1.24:1.74))kind='embedded'
  else if(wayOut(s,p,y,room))return fail('There is a route out on this floor. Try walking, crouching or opening a nearby door.')
  else kind='sealed'
  if(kind==='sealed'&&g.structures.some(b=>b.door&&dist2(b.p,p)<11**2&&Math.abs(b.y-y)<1.22))
    return fail('A door nearby is boarded. Remove the boards with '+keyName('use')+' before leaving.')
  return candidate(g,p,y,room,kind)??fail(loaded?
    'No clear landing nearby on this floor. Check the doors or use '+keyName('flight')+' to look for an exit.':
    'No loaded ground nearby. Wait for the next sector or reopen the last checkpoint.')
}

export function recoverSurvivor(g,expected){
  const plan=recoveryPlan(g)
  if(plan.reason){g.message(plan.reason,5);return false}
  if(expected&&(plan.kind!==expected.kind||dist2(plan.p,expected.p)>.01||Math.abs(plan.y-expected.y)>.1)){
    g.message('The landing changed. Check it again.',4);return false
  }
  if(plan.kind==='exit'){
    g.drive(g.vehicles[g.driving],true,false,plan.p)
    if(g.driving)return false
  }else{
    g.p=plan.p
    g.velocity=[0,0];g.speed=0
  }
  g.y=plan.y;g.vertical=0;g.air=g.sprint=false
  g.waitingTerrain=g.aim=g.prompt=null
  g.room=g.space.room(g.p,g.y)
  g.updateContext()
  const text='Moved '+plan.distance.toFixed(1)+' m to clear ground'
  g.log(text);g.message(text,4)
  return true
}
