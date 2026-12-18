import {keyName} from './key-bindings.js'
import {add,dist2,facing} from './geo.js'
import {roadSpeed} from './chassis.js'
import {inWell} from './stairs.js'
import {inGarage} from './garage-space.js'
import {exitPoint} from './boarding.js'
import {isBike} from './cycles/catalogue.js'
import {dismount} from './cycles/access.js'

// Walk a bounded grid on the current floor. Crossing a sector boundary
// requires loaded ground. A door within reach is an ordinary way out,
// including a board the survivor can pick back up.
const directions=[[.48,0],[-.48,0],[0,.48],[0,-.48]]
function wayOut(s,p,y,room,budget){
  const range=room?8:2.4
  const doors=s.nearby(p,'doors',range+2.3)
  const seen=new Set([0]),queue=[[p,y,0,0]]
  for(const [q,h,i,j] of queue){
    if(budget&&--budget.steps<0)return false
    if(dist2(p,q)>=range*range||room&&s.room(q,h)!==room)return true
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
      if(!s.get(r))continue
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
    const exit=isBike(v)?dismount(g,v):s.safeSpot(exitPoint(v),.41,true,5,inGarage(room,p)?room:null,s.publicFloor(p,y)?.y)
    if(exit&&wayOut(s,exit,s.ground(exit,y),s.room(exit,y)))
      return fail('There is room to get out. Resume and press '+keyName('exit')+'.')
    kind='exit'
  }else if(!loaded)kind='missing'
  else if(g.air||g.swimming)return fail('Reach steady ground first. In open water, use '+keyName('flight')+' to look for land.')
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
