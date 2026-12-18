import {doorTarget,objectTarget} from './targeting.js'
import {doorHandle,openAmount} from './interaction.js'

// An intent identifies a live offer, not an array slot. A door that is
// now open, a looted bag or a newly lit fire needs a fresh decision.
export function choiceKey(prompt){
  if(!prompt)return ''
  const {action,item,label}=prompt
  return JSON.stringify([action,item?.id??(action==='water'?'shore':item?.p),label])
}

export function choiceIntent(g){
  return g.prompt?(g.pinnedChoice?'pick/':'aim/')+choiceKey(g.prompt):''
}

// Only an explicit cycle can choose an off-axis target. Point a second
// ray at its actual handle, fitting or body, retaining all reach and
// obstruction checks. Limit the cone from both the camera and actor.
export function sideTarget(g,view,item,action,range){
  if(!['door','search','exchange','workbench','fixture','build','partner'].includes(action))return
  const door=action==='door'
  if(door&&item.roller)return
  let p=item.p,y=item.y??g.space.height(p)
  if(door){
    if(!item.u||!item.out||!item.w)return
    const handle=doorHandle(item,openAmount(g,item))
    p=handle.p;y=handle.y
  }else if(action==='build')y+=Math.min(1,(item.h||.3)*.5)
  else if(action==='partner')y+=1.13
  const x=p[0]-view.p[0],z=p[1]-view.p[1],dy=y-view.y
  const depth=Math.hypot(x,z,dy)
  if(!(depth>.01))return
  const axis=[x/depth,dy/depth,z/depth]
  const facing=axis[0]*view.axis[0]+axis[1]*view.axis[1]+axis[2]*view.axis[2]
  if(facing<.55)return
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
  const selected=pin&&choices.find(f=>choiceKey(f)===pin)
  if(selected)g.pinnedChoice=pin
  return selected||choices.find(f=>f.tier<4)||null
}
export function choiceCaption(g){
  const choices=g.interactionChoices
  if(!g.prompt)return 'Choose nearby'
  const index=choices.indexOf(g.prompt)
  const p=g.prompt.item?.p
  const side=p?(p[0]-g.p[0])*Math.cos(g.camYaw)+(p[1]-g.p[1])*Math.sin(g.camYaw):0
  const direction=Math.abs(side)<.24?'ahead':side<0?'left':'right'
  return (index+1)+' / '+choices.length+(g.pinnedChoice?' · '+direction+' · '+g.prompt.d.toFixed(1)+' m':'')
}
export function cycleChoice(g,delta=1){
  if(g.driving||g.pilot||g.helm||g.board||g.flight||g.interaction||g.dead||g.placement||g.passenger)return false
  g.updateContext()
  const choices=g.interactionChoices
  if(!choices.length||choices.length===1&&g.prompt&&!g.pinnedChoice)return false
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
