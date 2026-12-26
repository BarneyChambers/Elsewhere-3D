import {esc} from '../icons.js'
import {cap} from '../control-labels.js'
import {phrase} from '../message-format.js'
import {bankGuide} from './controls.js'
import {approach,waterReading,onFoot} from './footing.js'
import {swimmingFree} from './routes.js'
import {planLadder} from './ladders.js'

const windRose=['N','NNE','NE','ENE','E','ESE','SE','SSE','S','SSW','SW','WSW','W','WNW','NW','NNW']
export function bearing(yaw,short=false){
  const degrees=(Math.round(yaw*180/Math.PI)%360+360)%360
  const name=windRose[Math.round(degrees/22.5)%16]
  return short?name:name+' '+degrees+'°'
}
export const metres=m=>m<.1?phrase('shore.short','Under 0.1 m'):(m<10?m.toFixed(1):Math.round(m))+' m'
export const rate=m=>m.toFixed(1)+' m/s'
export function depth(wet){
  if(!(wet.depth>0))return wet.immersion<.73?phrase('shore.wade','Wading'):phrase('shore.deep','Swimming')
  return (wet.estimated?'≈':'')+(wet.depth<1?Math.max(1,Math.round(wet.depth*100))+' cm':metres(wet.depth))
}
export function gradeName(angle){
  return angle>0?phrase('shore.up','{angle}° uphill',{angle:Math.round(angle)}):
    phrase('shore.down','{angle}° downhill',{angle:Math.round(-angle)})
}

export function edgeName(view){
  if(view.kind==='fall')return phrase('shore.landing','Landing · {height} below',{height:metres(view.drop)})
  if(view.kind==='drop')return phrase('shore.ledge','{height} drop in {distance}',{height:metres(view.drop),distance:metres(view.metres)})
  if(view.kind==='slope')return phrase('shore.grade','Steep ground · {angle}',{angle:gradeName(view.grade)})
  if(view.kind==='water'){
    const current=view.flow.rate>.3?' · '+rate(view.flow.rate)+' '+bearing(view.flow.bearing,true):''
    const detail=view.swimAt?phrase('shore.dropOff','Swim in {distance}',{distance:metres(view.swimAt)}):
      view.exit?phrase('shore.ford','Wade {distance}',{distance:metres(view.exit-view.metres)}):depth(view.wet)
    return phrase('shore.edge','Water in {distance} · {reading}',{distance:metres(view.metres),reading:detail})+current
  }
  return ''
}

function faceKey(active,moving=false){
  return '<button type="button" tabindex="-1" class="shoreFace" data-do="shore:'+(active?'off':'face')+'">'+
    (moving?esc(phrase('shore.pause','Stop'))+' · ':'')+cap('jump')+' '+
    esc(active?phrase('shore.stop','Stop guide'):phrase('shore.face','Face bank'))+'</button>'
}

function wetReading(g,settings){
  if(!swimmingFree(g))return ''
  const guide=bankGuide(g)
  if((guide?guide.arrived:settings.hints)&&planLadder(g)){
    const label=g.stamina<18?phrase('shore.restFirst','Rest · Need 18 stamina'):phrase('shore.climb','Climb ladder')
    return '<div class="action shoreLine shoreActive"><b>'+esc(phrase('shore.rescue','Quay ladder'))+'</b>'+
      '<button type="button" tabindex="-1" class="shoreFace" data-do="shore:climb">'+cap('jump')+' '+esc(label)+'</button></div>'
  }
  if(guide){
    const {route,stroke}=guide
    const move=settings.toggleForward?phrase('shore.toggle','Tap'):phrase('shore.hold','Hold')
    const goal=route.ladder?phrase('shore.rescue','Quay ladder'):route.entry?phrase('shore.back','Toward entry'):
      route.shoal?phrase('shore.shallower','Shallower water'):phrase('shore.bank','Bank')
    return '<div class="action shoreLine shoreActive"><b>'+esc(goal+' · '+metres(stroke.remaining))+'</b>'+
      '<span class="shoreKey">'+esc(move)+' '+cap('forward')+'</span>'+
      '<button type="button" tabindex="-1" data-bank-hold>'+esc(phrase('shore.press','Hold to swim'))+'</button>'+faceKey(true)+'</div>'
  }
  if(!settings.hints)return ''
  const wet=waterReading(g)
  if(!wet)return ''
  const drift=wet.rate>.08?' · '+rate(wet.rate)+' '+bearing(wet.bearing,true):''
  return '<div class="action shoreLine"><b>'+esc(depth(wet)+drift)+'</b>'+faceKey(false,Math.hypot(...g.velocity)>.2)+
    '<button type="button" tabindex="-1" class="shoreOpen" data-do="shore:open">'+cap('journal')+' '+
    esc(phrase('shore.options','Condition'))+'</button></div>'
}

// Respect loot, defence and fieldwork prompts. Route searches run only
// on explicit request.
export function shoreReading(g,settings,quiet=false){
  if(!onFoot(g)||g.interaction||g.glasses||g.damage>0)return ''
  if(g.swimming)return wetReading(g,settings)
  if(!settings.hints||quiet||g.immersion>.04)return ''
  const view=approach(g),label=view&&edgeName(view)
  return label?'<div class="action shoreLine shoreEdge">'+esc(label)+'</div>':''
}
