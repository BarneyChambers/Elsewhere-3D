import {facing} from '../geo.js'

// Moving hulls are ordinary dynamic walls to swimmers and rays. Occupants
// skip their own walls for boarding, water clearance and exit line tests.
// Their exact plan outlines still block other boats through berthBlocked.
export function hullContacts(g,occupied,active=id=>occupied.has(id)){
  g.boatOccupied=active
  g.space.boatContacts=()=>{
    const list=[]
    for(const id of occupied.keys()){
      const b=g.boats.get(id)
      if(!b||b===g.helm||!active(id)||!g.space.get(b.p))continue
      const {p,u,waterY,plan}=b
      list.push({id,p,u,hull:true,underway:true,y:waterY-plan.draft-.35,w:plan.length*.92,d:plan.beam*.92,
        h:plan.draft+plan.freeboard+.74})
    }
    return list
  }
}

// Refresh the four local edges only. Rebuild the index when an entire
// hull crosses the boundary of this player's loaded terrain.
export function moveContacts(g,occupied,index){
  const {space}=g
  if(!space.boatContacts)hullContacts(g,occupied,g.boatOccupied)
  let count=0
  for(const id of occupied.keys()){
    const b=g.boats.get(id)
    if(!b||b===g.helm||!space.get(b.p))continue
    if(!space.hulls.has(id)){index(false);return}
    space.reposition(b)
    count++
  }
  if(space.hulls.size!==count)index(false)
}

function hullGap(q,p,u,along,across){
  const x=q[0]-p[0],z=q[1]-p[1]
  const a=Math.abs(x*u[0]+z*u[1])-along,c=Math.abs(z*u[0]-x*u[1])-across
  return a>0&&c>0?Math.hypot(a,c):Math.max(a,c)
}

// Sample before committing each movement substep. A swimmer cannot be
// swept inside the four walls between two room ticks. At existing contact
// always allow the pilot to ease away or turn clear.
export function occupiedWater(games,b,p,yaw){
  if(!games||games.size<2||games.length===0||p===b.p&&yaw===b.yaw)return false
  const {plan,waterY}=b,along=plan.length*.46,across=plan.beam*.46
  const range=along+across+.4
  let u
  for(const a of games.values()){
    if(a.ready===false||a.dead||a.helm||a.flight||a.pilot||a.trainTrip||a.driving||a.car||a.passenger||
      Math.abs(a.p[0]-p[0])>range||Math.abs(a.p[1]-p[1])>range||
      a.y>=waterY+plan.freeboard+.39||a.y+1.68<=waterY-plan.draft-.35)continue
    u??=facing(yaw)
    const next=hullGap(a.p,p,u,along,across)
    if(next<.39&&next<hullGap(a.p,b.p,b.u,along,across)-1e-8)return true
  }
  return false
}
