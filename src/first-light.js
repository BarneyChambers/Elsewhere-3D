import {dist2,hash,turn} from './geo.js'
import {keyName} from './key-bindings.js'
import {phrase} from './message-format.js'
import {campRequest,planCamp} from './camp-plan.js'
import {relayStages} from './mission-rules.js'
import {bearings,carts,firstLightEnding,lightRules,lockSeconds,radioNoise,windowSeconds} from './first-light-story.js'
import {findCrossing,sameLevel,siteName} from './first-light-sites.js'
import {coveredCall,dialNote,favourAction,signalAngle} from './crew/favours.js'
import {clearMemory,endWatch} from './crew/passbook.js'

const ready=(g,a)=>a?.joined&&a.settled&&a.round?.ending&&g.health>0&&a.health>0&&!g.dead&&
  !g.flight&&!g.driving&&!g.passenger&&!g.pilot&&!g.helm&&!g.trainTrip&&!g.seat&&!g.air&&!g.board&&
  !g.vault&&!g.descent&&!g.support&&!g.swimming&&!a.ride&&!a.board&&!a.vault&&!a.descent&&!a.travel&&
  !(a.immersion>.34)&&!a.air&&!a.support&&
  (g.mode==='explore'||g.mode==='survival'&&g.mission?.phase===relayStages.complete)
export {ready as crewReady}
const near=(p,q,r)=>dist2(p,q)<=r*r
const difference=(g,j)=>turn(g.camYaw,j.bearing*Math.PI/4)*180/Math.PI
const aimed=(g,j)=>Math.abs(difference(g,j))<=signalAngle(g,j)
const at=(g,j)=>near(g.p,j.p,j.route==='lamp'?3.5:lightRules.radius)&&
  g.space.get(j.p)&&sameLevel(g.space,g.p,g.y,j)
const crewHere=(g,a,j)=>near(a.p,j.p,lightRules.radius)&&sameLevel(g.space,a.p,a.y,j)&&
  sameLevel(g.space,g.p,g.y,a)
const label=i=>(i+1)+' / '+carts.length+' · '+carts[i].load

function clearPin(g,job){
  if(job&&g.marker&&near(g.marker,job.p,.1))g.marker=g.route=g.routePlan=g.directions=null
}
function call(g,a){
  g.sound('radio')
  if(g.mode==='survival')g.horde.hear(g.p,radioNoise(a))
}

// A command names the cart, so a repeated click can't launch the next leg.
// Only the authority chooses a stop. The partner frame brings it back to a
// dedicated client even when the two seats have different streets loaded.
export function firstLightAction(g,option,addresses,quietPost){
  const a=g.partner,f=a.firstLight,job=f?.job
  const i=f?.stops.length||0
  if(!a.round?.ending||i>=carts.length)return false
  if(job&&typeof option==='string'&&(option.startsWith('lightHelp')||option.startsWith('lightShort')))
    return favourAction(g,option,addresses,quietPost,ready,clearPin)
  const replace=option==='lightMove'+i&&job
  const route=replace?job.route:option==='lightLamp'+i?'lamp':option==='lightRadio'+i?'radio':null
  if(!route||!replace&&route===job?.route)return false
  if(g.serverReplica)return true
  if(!ready(g,a)){
    g.message('Stand on dry ground together before guiding a cart.',5)
    return false
  }
  const spot=route==='lamp'?findCrossing(g,addresses,quietPost):
    {p:g.p.slice(),y:g.y,name:siteName(g,g.room?.name)}
  if(!spot){
    g.message('No clear lamp site. Move onto an open street or guide this cart by radio here.',6)
    return false
  }
  const bearing=job?.bearing??(hash(g.seed+'|first light|'+a.outfit)+3*i)%bearings.length
  const next={...spot,route,bearing,cart:i,remaining:job?.remaining??windowSeconds(a),lock:job?.lock??0}
  if(a.passbook?.scout){clearPin(g,a.passbook.scout);delete a.passbook.scout}
  clearPin(g,job)
  a.firstLight={stops:f?.stops||[],job:next}
  endWatch(g,a)
  a.follow=true;a.trail=[];a.stuck=0
  const step=route==='lamp'?'Crouch at '+spot.name+' to set a lamp':'Face '+bearings[bearing]+' and stay together'
  g.log('First light · '+carts[i].name+' · '+step)
  g.message(label(i)+' · '+step,6)
  g.sound('page')
  return true
}

export function lightStop(a,key){
  const f=a.firstLight
  if(key==='scout')return a.passbook?.scout
  if(key==='watch')return a.passbook?.watch
  if(key==='ticket')return a.passbook?.ticket?.stop
  if(key==='light')return f?.job
  for(let i=0;i<(f?.stops.length||0);i++)if(key==='light'+i)return f.stops[i]
}

export function firstLightGoal(g){
  const a=g.partner,f=a.firstLight,j=f?.job
  if(!f){
    if(g.mode!=='survival'||!a.settled)return null
    return {title:a.round?'First light':'The last round',hint:'Optional · Talk to '+a.name+' · '+keyName('journal')+' Crew'}
  }
  const i=f.stops.length
  if(i===carts.length){
    if(g.mode==='explore')return null
    return {title:firstLightEnding(a).title,hint:'All carts home · Optional message · '+keyName('journal')+' Crew'}
  }
  if(!j)return {title:'First light · '+i+' / '+carts.length,hint:'Talk to '+a.name+' about '+carts[i].name,p:a.p}
  const title=label(i)
  if(!a.follow)return {title:'First light · Paused',hint:'Ask '+a.name+' to follow',p:a.p}
  if(!ready(g,a))return {title,hint:'Paused · Stand on dry ground together',p:j.p}
  const close=at(g,j)
  if(close&&!crewHere(g,a,j))return {title,hint:'Bring '+a.name+' closer on this side',p:a.p}
  if(j.route==='lamp'){
    const clock=j.remaining>0?' · Call in '+Math.ceil(j.remaining)+' s':' · Cart called in'
    if(!close){
      const next=a.passbook?.scout?phrase('crew.scout.ready','Shortcut ready · Talk to {name}',{name:a.name}):j.name
      return {title,hint:next+clock,p:j.p}
    }
    return {title,hint:(g.crouch?'Face clear ground':keyName('crouch')+' Crouch to set lamp')+clock}
  }
  if(!close)return {title,hint:'Return to the post or move it with '+a.name,p:j.p}
  const delta=difference(g,j),duration=lockSeconds(a)
  const dial={delta,angle:signalAngle(g,j),progress:j.lock/duration,held:aimed(g,j)}
  // A single letter can also be a movement key (especially S and W).
  const cue=dial.held?'Keep facing':delta>0?'Turn right to':'Turn left to'
  const note=dialNote(g,j)
  return {title,hint:cue+' '+bearings[j.bearing]+' · '+Math.ceil(duration-j.lock)+' s left'+(note?' · '+note:''),dial}
}

function home(g,a,j,spot){
  const f=a.firstLight,cart=carts[f.stops.length]
  f.stops.push({route:j.route,bearing:j.bearing,cart:j.cart,name:j.name,p:spot.p.slice(),y:spot.y,day:g.day,late:j.remaining===0})
  delete f.job
  clearMemory(a)
  if(a.passbook?.scout){clearPin(g,a.passbook.scout);delete a.passbook.scout}
  clearPin(g,j)
  g.log(cart.name+' · '+cart[j.route]+' '+cart.reply)
  const ending=firstLightEnding(a)
  if(ending){
    g.train(ending.skill,8);g.mood=100
    g.log(ending.title+' · '+a.name+' · “'+ending.words+'”')
    g.message('First light complete · '+ending.title+' · '+cart.reply+' · '+keyName('journal')+' Crew',9,'firstLight')
  }else{
    g.message(cart[j.route]+' · Talk to '+a.name+' for the next cart',7,'firstLight')
  }
  g.sound('page')
  g.onSave()
}

// Radio contact needs both people on the same floor with a clear path.
// Looking away, returning to a different town or changing methods never
// resets the lock or refreshes the driver's quiet window.
export function tickFirstLight(g,dt){
  const a=g.partner,j=a?.firstLight?.job
  if(!j||!(dt>0)||g.serverReplica||!ready(g,a)||!a.follow||!near(g.p,a.p,15))return
  if(j.route==='radio'){
    if(!at(g,j)||!crewHere(g,a,j)||!aimed(g,j))return
    const duration=lockSeconds(a),end=j.lock+dt
    if(!j.lock)call(g,a)
    if(j.lock<duration/2-1e-8&&end>=duration/2-1e-8&&!coveredCall(a,j))call(g,a)
    if(end>=duration-1e-8)home(g,a,j,j)
    else j.lock=end
    return
  }
  if(!near(g.p,j.p,180))return
  if(j.remaining>0){
    j.remaining=j.remaining<=dt+1e-8?0:j.remaining-dt
    if(!j.remaining){
      call(g,a)
      g.message(carts[a.firstLight.stops.length].name+' called in · You can still set the lamp',6)
      g.onSave()
    }
  }
  if(!g.crouch||g.tick%6!==0||g.placement||g.interaction||!at(g,j)||!crewHere(g,a,j))return
  // Use the ordinary construction path exactly once. This is a supplied
  // marker, not an inventory transfer. Even a full pack can guide a cart.
  const plan=planCamp(g,'markerLamp')
  if(plan.reason){
    if(!g.messages.some(m=>m.group==='lightSite'&&m.until>g.time))g.message(plan.reason+' · Turn or step aside',2,'lightSite')
    return
  }
  if(!g.build('markerLamp',campRequest(plan)))return
  g.clearMessage('lightSite')
  home(g,a,j,plan)
}
