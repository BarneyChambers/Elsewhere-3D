import {dist2,lerp} from '../geo.js'
import {items,weight} from '../items.js'
import {inWell} from '../stairs.js'
import {campContact} from '../camp-contact.js'
import {phrase} from '../message-format.js'
import {campTag,campTarget,salvagePart} from './state.js'
import {workReach} from './work.js'
import {crateStock} from './harvest.js'

// Standing characters are not solid scenery. Check the actual oriented
// footprint on both ends so a live trap or an occupied bed cannot be slid
// out from under someone. A rider on another storey has their own floor.
export function occupied(g,s){
  const [x,z]=s.p,[ux,uz]=s.u,w=s.w*.5+.34,d=s.d*.5+.34
  const inside=a=>{
    if(!a?.p||a.dead||a.hp<=0||a.down)return false
    const dx=a.p[0]-x,dz=a.p[1]-z
    if(Math.abs(dx*ux+dz*uz)>w||Math.abs(dz*ux-dx*uz)>d)return false
    const y=a.floorY??a.y??g.space.height(a.p)
    return y<=s.y+s.h+.15&&y>=s.y-1.65
  }
  const local=seat=>{
    if(inside(seat)||inside(seat.partner)||seat.enemies?.some(inside)||seat.wildlife?.animals?.some(inside))return true
    // The edge of a mat trips feet beyond its visible planks.
    if(s.type==='snare'&&seat.enemies?.some(a=>campContact(seat,s,a,'mat')))return true
    if(seat.raids?.actors)for(const a of seat.raids.actors.values())if(inside(a))return true
    return false
  }
  if(local(g)||inside(g.peer)||g.peers?.some(inside))return true
  if(g.metroParty)for(const seat of g.metroParty.values())if(seat!==g&&local(seat))return true
  return false
}

function fixed(g,s){
  if(s.rack)return 'Empty the drying rack before moving it'
  if(s.type==='plot')return 'Plots stay rooted in the ground'
  if(s.type==='board')return salvagePart(s)?'Dismantling clears the doorway immediately':'Unseal the door to recover its boards'
  if(s.type==='fire'&&s.until>g.clock)return 'Put the fire out before moving it'
  if(s.type==='bedroll'&&g.shelter?.some(site=>site.id===s.id))return 'End shelter watch to free this bedroll'
  if(s.type==='wall'&&g.shelter?.some(site=>(site.stage===1||site.stage===2)&&site.walls.includes(s.id)))
    return 'Put the shelter fire out first'
  return ''
}

export function liftQuote(g,s){
  if(!s)return {reason:'This item changed. Check your camp again.'}
  const reason=fixed(g,s)||workReach(g,s)
  if(reason)return {reason}
  const source=campTag(g,s)
  if(!source)return {reason:'Check the contents first'}
  if(occupied(g,s))return {reason:'Wait for the item to be clear'}
  const contents=s.type==='stash'?weight(crateStock(g,s).bag):s.type==='collector'?Math.floor(s.litres):0
  const mass=items[s.type==='fire'?'coldFire':s.type].weight+contents
  if(mass>g.capacity+.00001)return {reason:phrase('camp.lift.heavy','Unload to {kg} kg including the crate',{kg:g.capacity.toFixed(1)})}
  const cost=2+Math.ceil(mass)
  if(!(g.stamina>=cost))return {reason:phrase('camp.lift.rest','Recover to {cost} stamina to lift',{cost})}
  return {source,cost}
}

export function liftItem(g,source){
  const s=campTarget(g,source)
  return liftQuote(g,s).source&&s
}

export function carryPath(g,s,plan){
  const {p,y,u}=plan,distance=dist2(s.p,p)
  if(distance>3**2)return 'Keep the move within 3 m'
  if(distance<.03**2&&dist2(s.u,u)<.01**2)return 'Turn it or choose a new spot'
  if(Math.abs(s.y-y)>.42)return 'Stay on the same level'
  const room=g.space.room(p,y),from=g.space.room(s.p,s.y)
  if(room?.id!==from?.id||room?.level!==from?.level)return 'Keep it in this room or open space'
  if(occupied(g,plan))return 'Someone is in the way'
  // Both endpoints can be in reach around a corner. Trace the object
  // directly too, including its shoulders. Only its original collider is
  // ignored. Never bridge a narrow gap of water or a stair opening.
  const r=Math.min(.24,s.w*.45,s.d*.45),width=s.w*.5-r
  const flip=u[0]*s.u[0]+u[1]*s.u[1]<0?-1:1
  for(const side of [0,-1,1]){
    const dx=width*side
    const a=[s.p[0]+s.u[0]*dx,s.p[1]+s.u[1]*dx],b=[p[0]+u[0]*dx*flip,p[1]+u[1]*dx*flip]
    for(const h of [.25,Math.max(.45,s.h-.1)])if(g.space.cast(a,s.y+h,b,y+h,r,s.id)<.999)
      return 'Clear the path between the two spots'
  }
  const n=Math.ceil(Math.sqrt(distance)/.23)
  for(let i=1;i<n;i++){
    const q=lerp(s.p,p,i/n)
    if(!g.space.get(q)||g.space.water(q)||room?.stairs&&inWell(room.stairs,q)||
      !(Math.abs(g.space.ground(q,y)-y)<=.42))return 'Keep the whole path on level dry ground'
  }
  return ''
}
