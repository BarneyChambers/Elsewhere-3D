import {driveReadout} from './road-tests.js'
import {setupName} from './tuning.js'
import {esc,button} from './icons.js'
import {keyText} from './control-labels.js'
import {items} from './items.js'
import {stamp} from './inventory-art.js'
import {wheelAt,worstTyre,pressureLoss,tyreWarning} from './tyre-condition.js'
import {runningGear} from './coach/plan.js'
import {equipment} from './motor-goods.js'
import {nearbyWreck,installedPart} from './motor-service.js'
import {clamp} from './geo.js'
import {registration} from './motor-record.js'
import {fuelPercent} from './petrol.js'

// Keep the moving fill a solid colour. A clipped, repeating gradient on
// the first nonzero reading forced a long browser raster job on taxi.
export function powerBar(fraction){
  const value=Math.round(clamp(fraction)*100)
  const band=value>=89?'redline':value>=72?'high':''
  return '<div class="tach"><i class="'+band+'" style="width:'+value+'%"></i></div>'
}

export function tyreIndicator(v){
  const i=worstTyre(v)
  if(i<0)return v.chains?'<span class="winterGear">Chains</span>':''
  const fit=runningGear(v)
  return '<span class="flatLight" title="'+wheelAt(v,i,fit).name+' tyre">'+
    '<svg width="20" height="18" viewBox="0 0 20 18" fill="none" stroke="currentColor" stroke-width="2">'+
    '<path d="M5 2Q-1 8 4 15H16Q21 8 15 2M10 4V9M10 11V13"/></svg>'+tyreWarning(v,i,fit)+'</span>'
}

// A centre front hub has two half-loads in the simulation but just one
// pressure reading, spring displacement and contact patch on the road.
export function wheelDisplay(v,clock){
  if(!v?.supported)return ''
  const fit=runningGear(v)
  const tyre=i=>{
    const shared=fit.single&&i===3
    const travel=Math.round((shared?(v.flex[2]+v.flex[3])*.5:v.flex[i])*1000)
    const load=Math.round((v.supported[i]+(shared?v.supported[2]:0))*100)
    const soft=pressureLoss(v,fit,i)?' soft':''
    return '<div class="patchReadout'+soft+'"><strong>'+wheelAt(v,i,fit).code+'</strong><span>'+
      load+'%</span><i><em style="width:'+Math.min(100,load*2)+'%"></em></i><small>'+
      (travel>0?'+':'')+travel+' mm</small></div>'
  }
  const slip=Math.round(100*clamp(v.slip||0))
  const right=clamp(v.corner/9.81,-1.38,1.38),forward=clamp(v.accel/9.81,-1.38,1.38)
  const front=fit.single?'<article class="trike">'+tyre(3):'<article>'+tyre(2)+tyre(3)
  return '<header>'+(v.setup?setupName(v)+' · loads':'Wheel loads')+' <small>'+keyText('loads')+'</small></header>'+front+tyre(0)+tyre(1)+
    '<svg viewBox="-38 -38 76 76" width="70" height="70" fill="none" stroke="#d6e1de77">'+
    '<circle r="34"/><circle r="24" stroke-dasharray="3 3"/><path d="M0 -34V34M-34 0H34"/>'+
    '<circle cx="'+Math.round(right*23)+'" cy="'+Math.round(-forward*23)+'" r="4.6" stroke="#210f04" fill="#ffb049"/></svg></article>'+
    '<footer><span>'+esc(v.roadLabel||v.surface||'Road')+'</span><span>'+Math.hypot(forward,right).toFixed(2)+' g</span>'+
    '<span'+(slip>50?' class="soft"':'')+'>Slip '+slip+'%</span></footer>'+
    (clock?'<div class="roadClock">'+driveReadout(clock)+'</div>':'')
}

function pressures(v){
  const fit=runningGear(v)
  return (fit.single?[0,1,3]:[0,1,2,3]).map(i=>{
    const loss=pressureLoss(v,fit,i)
    return loss?wheelAt(v,i,fit).name+' · '+Math.round(100*(1-loss))+'%':''
  }).filter(Boolean).join(' / ')
}

export function gearStrip(g,v,boot){
  const tyre=worstTyre(v)
  const installed=equipment.map(([id,name])=>{
    const on=installedPart(v,id)
    if(id==='jack'||!on&&!boot[id]&&!g.bag[id]||id==='spare'&&tyre<0)return ''
    const label=on?'Remove':id==='handbook'&&g.telemetryKnown?(g.telemetry?'Hide loads':'Show loads'):items[id].action
    const accessory=id==='dice'||id==='pine'||id==='eightball'
    const text=on?'Remove '+name:label
    const title=accessory&&v.charm&&!on?'Swaps with '+items[v.charm].name:items[id].note
    return '<button type="button" title="'+esc(title)+'" aria-label="'+esc(text)+'" class="'+(on?'mounted':'')+
      '" data-do="service:'+id+'">'+stamp(id)+'<span>'+esc(on?name:label)+(on?'<small>Remove</small>':'')+'</span></button>'
  }).join('')
  const warning=tyre>=0?'<div class="tyreReport">'+tyreIndicator(v)+'<span>'+pressures(v)+
    '</span>'+(g.bag.spare||boot.spare?'Fit a spare below':'Use a spare wheel or a repair kit')+'</div>':''
  return warning+(installed?'<div class="motorParts">'+installed+'</div>':'')
}
export function wreckStrip(g,f){
  if(f.kind!=='car'||f.vehicle||!g.bag.jack||!g.space.decks.get(f.id)?.wreck)return ''
  if(g.salvaged?.[f.id])return '<div class="note">Spare wheel recovered</div>'
  if(!nearbyWreck(g,f.id))return '<div class="note">Stand closer to the wreck to use the jack.</div>'
  return '<div class="vehicleService">'+button('salvageWheel','Recover spare wheel · 5.6 kg','craft')+'</div>'
}
export function conditionTag(v){
  return registration(v)+'   /   '+fuelPercent(v)+'% fuel   ·   '+Math.round(v.hp)+'% condition   ·   '+
    (v.trail?'Trail tyres':'Road tyres')+(v.chains?' + chains':'')+(v.wax>0?'   ·   Wax '+(v.wax/1000).toFixed(1)+' km':'')
}
