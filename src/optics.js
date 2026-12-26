import {add,clamp,facing,readableDistance} from './geo.js'
import {throughGlasses,noteAnimal} from './observations.js'
import {infectedInLens} from './infected-lens.js'
import {noteOccupation} from './infected-notes.js'
import {releaseFocus} from './field-state.js'

export const eyeHeight=g=>g.y+(g.crouch?1.08:1.594)
export const opticFov=(angle,power)=>Math.atan(Math.tan(angle*Math.PI/360)/power)*360/Math.PI
export function lookThrough(g){
  if(!g.bag.binoculars&&!g.bag.keeper){g.message('Find a pair of field glasses');return false}
  if(g.flight||g.driving||g.board||g.seat||g.swimming||g.air||g.evading||g.vault||g.dead||g.interaction){
    g.message('Find your footing first');return false
  }
  releaseFocus(g)
  g.glasses=g.lastZoom||4
  g.introAt=-6
  g.sound('wear')
  return true
}
export function zoomGlasses(g,steps){
  if(!g.glasses||!Number.isFinite(steps))return
  g.lastZoom=g.glasses=clamp(g.glasses+Math.sign(steps),2,10)
}
// Resolve a mark only on explicit input. March the local ground in short
// spans so the spatial index never needs a region the size of the horizon.
export function surveyPoint(g){
  const axis=facing(g.camYaw),slope=Math.tan(g.pitch),eye=eyeHeight(g)
  const {space,p}=g
  let a=p,h=eye,start=0
  for(let end=12;end<=396;end+=12){
    const b=add(p,axis,end),z=eye-end*slope
    const ratio=space.cast(a,h,b,z,.029,null,true,true)
    const span=Math.min(end,start+12*ratio)
    for(let d=start+1;d<=span;d++){
      const q=add(p,axis,d)
      if(!space.get(q))return null
      if(space.height(q)>=eye-d*slope)return {p:q,d}
    }
    if(ratio<1)return space.get(b)||space.get(add(p,axis,span))?{p:add(p,axis,span),d:span}:null
    start=end;a=b;h=z
  }
  return null
}
export function markView(g){
  if(!g.glasses)return false
  if(noteAnimal(g,throughGlasses(g)))return true
  if(noteOccupation(g,infectedInLens(g)))return true
  const hit=surveyPoint(g)
  if(!hit||hit.d<=3){
    g.message(hit?'Too close to mark':'Point at nearer ground or a building')
    return false
  }
  g.route=null;g.marker=hit.p
  g.sound('shutter')
  const label='Marked  ·  '+readableDistance(hit.d)
  if(g.bag.keeper){
    const bearing=(Math.round(g.camYaw*180/Math.PI)%360+360)%360
    const text=label+'  ·  '+bearing+'° from '+(g.street||g.town)
    g.log(text);g.message(text,5)
  }else g.message(label)
  return true
}
