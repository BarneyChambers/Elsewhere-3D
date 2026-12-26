import {add,basis,dist2,facing,normal,overlaps,rect} from './geo.js'
import {inWell,reserved} from './stairs.js'
import {campContact} from './camp-contact.js'
import {visibleCamp,lamps} from './camp-light.js'
import {campTarget} from './camp/state.js'
import {carryPath,liftQuote} from './camp/handling.js'
import {surveyRain} from './camp/rain.js'
import {movedBarricade} from './shelter-care.js'
import {doorTarget,interactionView,objectTarget} from './targeting.js'

const lampSizes=Object.fromEntries(Object.entries(lamps).map(([id,l])=>[id,l.size]))
const hearth=[1.06,1.06,.44]
const sizes={...lampSizes,wall:[2.31,.26,1.85],fire:hearth,coldFire:hearth,plot:[1.92,1.32,.25],bedroll:[1.94,.84,.18],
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
export function planCamp(g,type,turn=0,source){
  if(!isCampItem(type)||!validTurn(turn))return {reason:'Choose a camp item'}
  return footprint(g,campDimensions(type),type,turn,source)
}

// The oilskin pouch is narrower and the mast much taller than a crate.
// Keep the survey separate from camp items so it can never be requested
// as a kit, and sample clearance all the way up to the finial.
export function pennantPlan(g){
  return footprint(g,{w:.90,d:.41,h:1.54},'pennant',0)
}

function footprint(g,{w,d,h},type,turn,source){
  const p=add(g.p,facing(g.camYaw),campDistance)
  const u=normal(facing(g.camYaw+turn*Math.PI/12))
  const y=g.space.get(p)?g.space.ground(p,g.y):g.y
  // A fire can only move as a cold hearth. Even on a blocked turn,
  // keep the preview, spawn radius and item caption consistent.
  const kit=source!==undefined&&type==='fire'?'coldFire':type
  const plan={type,kit,p,u,y,w,d,h,turn,reason:''}
  const deny=reason=>({...plan,reason})
  if(g.dead||g.health<=0||g.seat)return deny('Stand up to build')
  if(g.driving||g.passenger||g.board||g.flight||g.pilot||g.helm||g.trainTrip||g.swimming||g.support||g.air||
    g.vault||g.descent||g.interaction)return deny('Find solid ground')
  if(g.room?.stairs&&(inWell(g.room.stairs,g.p)||g.room.level&&type==='board'))return deny('Keep the stairs clear')
  let moving
  if(source!==undefined){
    moving=campTarget(g,source)
    if(!moving||moving.type!==type)return deny('This item changed. Check your camp again.')
    const quote=liftQuote(g,moving)
    if(quote.reason)return deny(quote.reason)
    plan.source=source
    plan.from=moving
    plan.cost=quote.cost
  }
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
  if(['fire','coldFire','plot','collector'].includes(type)&&room)return deny('Place this outdoors')
  const boundary=rect(p,u,w+.14,d+.14)
  // Protect both sides of an entrance, even while the door is open and has
  // no solid collider. Boarding an aimed, closed leaf is a separate action.
  for(const f of [...g.space.nearby(p,'doors',4.8),...(room?.pockets||[])]){
    if(Math.abs(f.y-y)<1.5&&overlaps(boundary,rect(f.p,f.u,Math.max(1,f.w||1)+.6,2.58)))
      return deny('Keep the doorway clear')
  }
  for(const s of visibleCamp(g)){
    if(s===moving||!s.w||!s.d||Math.abs(s.y-y)>=Math.max(h,s.h)+.12||dist2(s.p,p)>12)continue
    if(overlaps(boundary,rect(s.p,s.u,s.w,s.d)))return deny('Leave space beside your camp')
  }
  if(g.space.cast(g.p,g.y+.8,p,y+.8,.11,moving?.id)<.999)return deny('Move closer on this side of the wall')
  if(moving){
    const blocked=carryPath(g,moving,plan)
    if(blocked)return deny(blocked)
  }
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
    // Furniture needs a flat base. The dispatch stake extends into
    // the soil and its parcel hangs above it on a bracket.
    if(type==='pennant'?high-y>.185||y-low>.185:high-low>.28)return deny('Choose a more level spot')
    if(g.space.water(q))return deny('Choose dry ground')
    if(g.space.solid(q,level,r,h+.18,moving?.id))return deny('Leave the footprint clear')
  }
  return plan
}

export function campRequest(plan){
  if(!plan?.p||plan.reason||!isCampItem(plan.type))return null
  const action=plan.source?{cmd:'moveCamp',source:plan.source}:{cmd:'place'}
  return {...action,k:plan.type,turn:plan.turn,point:plan.p.slice(),height:plan.y,axis:plan.u.slice(),target:plan.door??null}
}

function pair(value){return Array.isArray(value)&&value.length===2&&value.every(Number.isFinite)}

export function matchesCamp(plan,request){
  return !!request&&!plan.reason&&request.k===plan.type&&request.source===plan.source&&validTurn(request.turn)&&request.turn===plan.turn&&
    pair(request.point)&&dist2(plan.p,request.point)<.12**2&&pair(request.axis)&&dist2(plan.u,request.axis)<.01**2&&
    Number.isFinite(request.height)&&Math.abs(request.height-plan.y)<.1&&(plan.door??null)===request.target
}

// Replace the object so that loot menus retaining the old reference lose
// access. The persistent ID still owns exactly the same bag, dyes and food
// dates. Shared rooms index the replacement array for all seats.
export function moveCamp(g,request){
  if(g.serverReplica||request?.cmd!=='moveCamp'||typeof request.source!=='string')return false
  const plan=planCamp(g,request.k,request.turn,request.source)
  if(!plan.from||!matchesCamp(plan,request))return false
  const {from,p,u,y,w,d,h,story,cost}=plan
  const moved={...from,p,u,y,w,d,h}
  if(moved.type==='collector'){
    const site=surveyRain(g,moved)
    if(site)moved.catchment=site
    else delete moved.catchment
  }
  if(story)moved.story=story
  else delete moved.story
  g.structures=g.structures.map(s=>s===from?moved:s)
  if(moved.type==='wall')movedBarricade(g,moved)
  g.stamina-=cost
  g.reindex()
  g.gesture={name:'Fixing_Kneeling',length:1.07}
  g.sound('stow',p)
  g.message('Moved '+moved.name+' · '+cost+' stamina')
  return true
}

export function refreshCamp(g){
  const pending=g.placement
  if(!pending)return
  if(g.dead||!pending.source&&!g.bag[pending.type]){delete g.placement;return}
  pending.plan=planCamp(g,pending.type,pending.turn,pending.source)
}

export function cancelCamp(g){
  if(!g.placement)return
  g.message(g.placement.source?'Move cancelled · Kept in place':'Placement cancelled · kept in pack',2)
  delete g.placement
}

export function campButton(app,button){
  const g=app.game
  if(!app.playing||!g?.placement||g.dead||app.loading||app.graphicsLost)return
  if(button==='place')app.place()
  if(button==='cancel')cancelCamp(g)
  if(button==='turn'&&g.placement.type!=='board'){
    g.placement.turn=(g.placement.turn+1)%24
    refreshCamp(g)
  }
}

export function confirmCamp(g,online){
  const request=campRequest(g.placement?.plan)
  if(!request){g.message(g.placement?.plan?.reason||'Choose a clear spot');return false}
  if(!matchesCamp(planCamp(g,request.k,request.turn,request.source),request)){
    refreshCamp(g)
    g.message('The site changed. Check the new footprint.')
    return false
  }
  if(online?.dedicated){
    if(!online.command(request)){g.message('Wait for the host to reconnect');return false}
  }else if(request.source?!moveCamp(g,request):!g.use(request.k,{placement:request}))return false
  delete g.placement
  return true
}
