import {isBike} from './cycles/catalogue.js'
import {items,weight,change} from './items.js'
import {charms} from './motor-goods.js'
import {roomFor} from './packing.js'
import {luggageLimit} from './garage.js'
import {wheels,worstTyre,restoreTyre} from './tyre-condition.js'
import {dist2} from './geo.js'

export function nearbyWreck(g,which){
  if(g.driving||g.flight||g.seat||g.swimming||g.vault||g.room||g.support||g.dead)return
  let best=4.22**2,found
  for(const {wreck,v} of g.space.decks.values()){
    if(!wreck||v.rolling||g.salvaged?.[v.id]||which&&which!==v.id)continue
    const d=dist2(g.p,v.p)
    if(d>best||Math.abs(g.y-v.y)>1.23)continue
    if(g.space.cast(g.p,g.y+1.18,v.p,v.y+1.19,.045,v.id)<.975)continue
    best=d;found=v
  }
  return found
}

export function salvageWheel(g,which){
  if(!g.bag.jack)return false
  const v=nearbyWreck(g,which)
  if(!v){g.message('Stand beside a wreck with a spare left');return false}
  const error=roomFor(g,{spare:1})
  if(error||!g.give('spare')){g.message(error||'Make room for the spare');return false}
  g.salvaged??={}
  g.salvaged[v.id]=true
  g.gesture={name:'Fixing_Kneeling',length:1.16}
  g.sound('craft');g.train('drive',2)
  g.message('Recovered a spare wheel')
  return true
}

export function studyHandbook(g){
  if(!g.telemetryKnown){
    g.telemetryKnown=true
    g.telemetry=false
    g.train('drive',8)
    g.log('The handbook shows how to read the load at each wheel. Shift + P while driving.')
  }
  toggleTelemetry(g)
  return true
}
export function toggleTelemetry(g){
  if(isBike(g.vehicles?.[g.driving])){
    g.bikeTelemetry=!g.bikeTelemetry
    g.message(g.bikeTelemetry?'Ride computer on · Shift P to hide':'Ride computer off')
    return true
  }
  if(!g.telemetryKnown&&g.mode!=='explore'){
    if(g.bag.handbook)return studyHandbook(g)
    g.message('Read a driver’s handbook to see live suspension data')
    return false
  }
  g.telemetry=!g.telemetry
  g.message(g.telemetry?'Wheel instruments on · Shift P in a car to hide':'Wheel instruments off')
  return true
}

export const installedPart=(v,id)=>charms.includes(id)?v.charm===id:(id==='chains'||id==='airhorn')&&!!v[id]
export function installPart(g,v,id,access){
  if(isBike(v))return false
  const tyre=worstTyre(v)
  const charm=charms.includes(id)
  const takeOff=installedPart(v,id)&&!!access
  const boot=g.cache['boot/'+v.id]
  const valid=access?.id==='boot/'+v.id&&!v.sealed
  if(access&&(!valid||!boot)||!access&&!g.bag[id])return false
  const inBoot=valid&&!!boot[id]
  if(!takeOff&&!g.bag[id]&&!inBoot)return false
  if(!access&&installedPart(v,id)){g.message('Already fitted · press O to remove');return false}
  if(id==='spare'&&tyre<0){g.message('No punctures');return false}
  if(id==='wax'&&v.wax>7800&&!v.dirt?.some(Boolean)){g.message('Finish already protected');return false}
  if(id==='handbook')return studyHandbook(g)
  if(!charm&&!['spare','chains','airhorn','wax'].includes(id))return false
  // Swapping a pendant returns the previous one. A full storage container
  // must not swallow either part. Check the entire swap before committing.
  const back=takeOff?id:charm?v.charm:null
  const source=takeOff?null:inBoot?boot:g.bag
  let put
  if(back){
    const delta={[back]:1}
    if(source===g.bag)delta[id]=-1
    const fitsBoot=valid&&weight(boot)+items[back].weight-(source===boot?items[id].weight:0)<=luggageLimit(v)+.00001
    if(fitsBoot)put=boot
    else if(!roomFor(g,delta))put=g.bag
    else{g.message('Make room for '+items[back].name);return false}
  }
  if(source===g.bag&&!g.give(id,-1))return false
  if(source===boot)change(boot,id,-1)
  if(put&&put===boot)change(boot,back,1)
  if(put===g.bag)g.give(back)
  let text=items[id].name+(takeOff?' removed':' fitted')
  if(charm){
    if(takeOff)delete v.charm
    else v.charm=id
    delete v.swing
  }else if(id==='spare'){
    restoreTyre(v,tyre)
    text=wheels[tyre]+' tyre replaced'
    g.train('drive',2)
  }else if(id==='wax'){
    delete v.dirt
    v.wax=8000
    text='Waxed · protected for 8 km'
  }else if(takeOff)delete v[id]
  else v[id]=true
  v.modified=true
  if(!g.driving)g.gesture={name:'Fixing_Kneeling',length:1.16}
  g.sound(charm?'pack':id==='wax'?'squeegee':'craft')
  g.message(text)
  return true
}
