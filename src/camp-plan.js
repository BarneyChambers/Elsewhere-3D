import {add,basis,dist2,facing,normal,overlaps,rect} from './geo.js'
import {inWell,reserved} from './stairs.js'
import {campContact} from './camp-contact.js'
import {visibleCamp,lamps} from './camp-light.js'
import {doorTarget,interactionView,objectTarget} from './targeting.js'

const lampSizes=Object.fromEntries(Object.entries(lamps).map(([id,l])=>[id,l.size]))
const sizes={...lampSizes,wall:[2.31,.26,1.85],fire:[1.06,1.06,.44],plot:[1.92,1.32,.25],bedroll:[1.94,.84,.18],
  stash:[.88,.68,.66],collector:[.87,.87,.92],snare:[1.16,1.23,.16],board:[1.86,.34,1.9]}
export const isCampItem=id=>Object.hasOwn(sizes,id)
export function campDimensions(type){
  const [w,d,h]=sizes[type]
  return {w,d,h}
}
export const campDistance=2.11
const validTurn=n=>Number.isInteger(n)&&n>=0&&n<24

// A preview never reserves a serial, trains a skill or changes a container.
// The authority independently computes the same footprint on confirmation.
export function planCamp(g,type,turn=0){
  if(!isCampItem(type)||!validTurn(turn))return {reason:'Choose a camp item'}
  const {w,d,h}=campDimensions(type),p=add(g.p,facing(g.camYaw),campDistance)
  const u=normal(facing(g.camYaw+turn*Math.PI/12))
  const y=g.space.get(p)?g.space.ground(p,g.y):g.y
  const plan={type,p,u,y,w,d,h,turn,reason:''}
  const deny=reason=>({...plan,reason})
  if(g.dead||g.health<=0||g.seat)return deny('Stand up to build')
  if(g.driving||g.passenger||g.board||g.flight||g.pilot||g.helm||g.trainTrip||g.swimming||g.support||g.air||
    g.vault||g.descent||g.interaction)return deny('Find solid ground')
  if(g.room?.stairs&&(inWell(g.room.stairs,g.p)||g.room.level&&type==='board'))return deny('Keep the stairs clear')
  if(type==='board'){
    const view=interactionView(g)
    const door=g.space.nearby(g.p,'doors',3.6).find(f=>!g.space.open.has(f.id)&&doorTarget(g,view,f))
    if(!door){
      const sealed=g.structures.find(s=>s.door&&objectTarget(g,view,s,'build',2.75)&&campContact(g,s))
      if(sealed)return {...plan,p:sealed.p.slice(),u:sealed.u.slice(),y:sealed.y,reason:'Door already sealed'}
      return deny('Aim at a closed door within reach')
    }
    if(g.structures.some(s=>s.door===door.id))return deny('Door already sealed')
    return {...plan,p:door.p.slice(),u:door.u.slice(),y:door.y,door:door.id}
  }
  if(!g.space.get(p)||!Number.isFinite(y))return deny('Wait for the ground to load')
  const room=g.space.room(p,y)
  if(reserved(room?.stairs,p,u,w,d))return deny('Keep the stairs clear')
  if(Math.abs(y-g.y)>1.22)return deny('Choose the same floor')
  if(room?.level)plan.story=room.level
  if(['fire','plot','collector'].includes(type)&&room)return deny('Place this outdoors')
  const boundary=rect(p,u,w+.14,d+.14)
  // Protect both sides of an entrance, even while the door is open and has
  // no solid collider. Boarding an aimed, closed leaf is a separate action.
  for(const f of [...g.space.nearby(p,'doors',4.8),...(room?.pockets||[])]){
    if(Math.abs(f.y-y)<1.5&&overlaps(boundary,rect(f.p,f.u,Math.max(1,f.w||1)+.6,2.58)))
      return deny('Keep the doorway clear')
  }
  for(const s of visibleCamp(g)){
    if(!s.w||!s.d||Math.abs(s.y-y)>=Math.max(h,s.h)+.12||dist2(s.p,p)>12)continue
    if(overlaps(boundary,rect(s.p,s.u,s.w,s.d)))return deny('Leave space beside your camp')
  }
  if(g.space.cast(g.p,g.y+.8,p,y+.8)<.999)return deny('Move closer on this side of the wall')
  // Test a rotated grid, including the four corners. Its spacing and probe
  // radius leave no gaps for thin dividers or posts, even on a long wall.
  const point=basis(p,u),nx=Math.ceil(w/.32),nz=Math.ceil(d/.32)
  const r=Math.hypot(w/nx,d/nz)/2+.009
  let low=y,high=y
  for(let iz=0;iz<=nz;iz++)for(let ix=0;ix<=nx;ix++){
    const q=point(w*(ix/nx-.5),d*(iz/nz-.5))
    if(!g.space.get(q))return deny('Wait for the ground to load')
    const level=g.space.ground(q,y)
    if(!Number.isFinite(level))return deny('Find solid ground')
    low=Math.min(level,low);high=Math.max(level,high)
    if(high-low>.28)return deny('Choose a more level spot')
    if(g.space.water(q))return deny('Choose dry ground')
    if(g.space.solid(q,level,r,h+.18))return deny('Leave the footprint clear')
  }
  return plan
}

export function campRequest(plan){
  if(!plan?.p||plan.reason)return null
  return {cmd:'place',k:plan.type,turn:plan.turn,point:plan.p.slice(),height:plan.y,axis:plan.u.slice(),target:plan.door??null}
}

function pair(value){return Array.isArray(value)&&value.length===2&&value.every(Number.isFinite)}

export function matchesCamp(plan,request){
  return !!request&&!plan.reason&&request.k===plan.type&&validTurn(request.turn)&&request.turn===plan.turn&&
    pair(request.point)&&dist2(plan.p,request.point)<.12**2&&pair(request.axis)&&dist2(plan.u,request.axis)<.01**2&&
    Number.isFinite(request.height)&&Math.abs(request.height-plan.y)<.1&&(plan.door??null)===request.target
}

export function refreshCamp(g){
  const pending=g.placement
  if(!pending)return
  if(g.dead||!g.bag[pending.type]){delete g.placement;return}
  pending.plan=planCamp(g,pending.type,pending.turn)
}

export function confirmCamp(g,online){
  const request=campRequest(g.placement?.plan)
  if(!request){g.message(g.placement?.plan?.reason||'Choose a clear spot');return false}
  if(!matchesCamp(planCamp(g,request.k,request.turn),request)){
    refreshCamp(g)
    g.message('The site changed. Check the new footprint.')
    return false
  }
  if(online?.dedicated){
    if(!online.command(request)){g.message('Wait for the host to reconnect');return false}
  }else if(!g.use(request.k,{placement:request}))return false
  delete g.placement
  return true
}
