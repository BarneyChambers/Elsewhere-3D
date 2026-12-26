import {doorTarget,objectTarget} from './targeting.js'
import {doorHandle,openAmount} from './interaction.js'
import {reachPoint} from './coach/plan.js'
import {dist2,turn} from './geo.js'
import {salvagePart} from './camp/state.js'

// An intent identifies a live offer, not an array slot. A door that is
// now open, a looted bag or a newly lit fire needs a fresh decision.
export function choiceKey(prompt){
  if(!prompt)return ''
  const {action,item,label}=prompt
  // Stage and address are already encoded. Host and guest may be
  // reading different translations of the same offer.
  if(action==='corner'||action==='post'||action==='letterbox'||action==='cancelLift')return JSON.stringify([action,item?.id])
  // Key names can differ across seats. A deliberate emergency clear
  // stays valid under further hits, but never survives a repair or move.
  if(action==='build'&&item)
    return JSON.stringify([action,item.id,item.p,item.u,item.y,prompt.campOffer||salvagePart(item)||'kit'])
  return JSON.stringify([action,item?.id??(action==='water'?'shore':item?.p),label])
}

// Keep a deliberate side selection distinct from a reticle hit. The HUD
// and the command must agree even when there is only one side candidate.
export function offeredChoice(g){
  // While a reach owns the hands a fresh reticle hit cannot be used.
  // Only a still-open search is eligible for an immediate retry.
  if(g.interaction&&(!g.interaction.done||!g.prompt?.repeat))return null
  return g.prompt||(g.interactionChoices?.length===1?g.interactionChoices[0]:null)
}
export function choiceIntent(g){
  const offer=offeredChoice(g)
  return offer?(g.pinnedChoice||offer!==g.prompt||offer.repeat?'pick/':'aim/')+choiceKey(offer):''
}

// At hand contact the automatic approach can put a low lid below the
// reticle. Only keep that exact search from the same standing position.
export function repeatSearch(g){
  const last=g.lastSearch
  if(!last)return
  g.lastSearch=null
  if(dist2(g.p,last.p)>.15**2||Math.abs(turn(g.camYaw,last.yaw))>.14||Math.abs(g.pitch-last.pitch)>.14)return
  if(Object.keys(g.cache[last.id]||{}).length)return last
}

// Point a second ray at the actual handle, fitting or body, retaining
// all reach and obstruction checks from both the camera and actor.
export function sideTarget(g,view,item,action,range){
  if(!['door','search','exchange','workbench','sewing','fixture','build','partner','post','car'].includes(action))return
  const door=action==='door'
  if(door&&item.roller)return
  let p=item.p,y=item.y??g.space.height(p)
  if(door){
    if(!item.u||!item.out||!item.w)return
    const handle=doorHandle(item,openAmount(g,item))
    p=handle.p;y=handle.y
  }else if(action==='car'){
    p=reachPoint(item,g.p)
    y+=item.tip?.379:.73
  }else if(action==='build')y+=Math.min(1,(item.h||.3)*.5)
  else if(action==='post')y+=.76
  else if(action==='partner')y+=1.13
  const x=p[0]-view.p[0],z=p[1]-view.p[1],dy=y-view.y
  const depth=Math.hypot(x,z,dy)
  if(!(depth>.01))return
  const axis=[x/depth,dy/depth,z/depth]
  const facing=axis[0]*view.axis[0]+axis[1]*view.axis[1]+axis[2]*view.axis[2]
  if(facing<(action==='car'?.74:.55))return
  const ray={...view,axis}
  const ranked=door?doorTarget(g,ray,item):objectTarget(g,ray,item,action,range)
  if(!ranked)return
  if(!door&&g.space.cast(g.p,g.y+(g.crouch?.94:1.33),p,y,.012,item.id)<.97)return
  return {...ranked,tier:4,score:1-facing+ranked.d*.03}
}

export function resolveChoices(g,choices,pin){
  // Centre-ray ties retain their original priority. The stable key keeps
  // the selected object throughout changes in camera distance or ordering.
  choices.sort((a,b)=>a.tier-b.tier||a.score-b.score)
  // An occluded neighbour can disappear for just one camera sample.
  // Keep the chosen offer while it remains visible, even if briefly alone.
  const selected=pin&&choices.find(f=>choiceKey(f)===pin)
  if(selected)g.pinnedChoice=pin
  return selected||(g.lastSearch&&choices.find(f=>f.repeat))||choices.find(f=>f.tier<4)||null
}
export function choiceCaption(g){
  const choices=g.interactionChoices,offer=offeredChoice(g)
  if(!offer)return 'Choose nearby'
  const index=choices.indexOf(offer)
  const position=(index+1)+' / '+choices.length
  if(choices.length>1&&!g.pinnedChoice)return position
  const p=offer.doorHit?.p??offer.item?.p
  const side=p?(p[0]-g.p[0])*Math.cos(g.camYaw)+(p[1]-g.p[1])*Math.sin(g.camYaw):0
  const direction=Math.abs(side)<.24?'ahead':side<0?'left':'right'
  const location=direction+' · '+offer.d.toFixed(1)+' m'
  if(choices.length===1)return location
  return position+' · '+location
}
export function cycleChoice(g,delta=1){
  if(g.driving||g.pilot||g.helm||g.board||g.flight||g.interaction||g.dead||g.placement||g.passenger)return false
  g.updateContext()
  const choices=g.interactionChoices
  if(choices.length<2)return false
  const index=choices.indexOf(g.prompt)
  const next=index<0?(delta<0?choices.length-1:0):(index+delta+choices.length)%choices.length
  g.prompt=choices[next]
  g.pinnedChoice=choiceKey(g.prompt)
  return true
}
export function cancelChoice(g){
  if(!g.pinnedChoice)return false
  g.pinnedChoice=null
  g.updateContext()
  return true
}
