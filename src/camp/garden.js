import {barrelReaches,harvestPlan,harvestTime} from '../fieldwork.js'
import {phrase} from '../message-format.js'
import {coveredBarrel} from './rain.js'

// A dry barrel is useful to the person planning a garden, even before
// the first shower. Never count trees or beds already tended this crop.
function links(g,b,from){
  let add=0,lost=0,now=0
  for(const plot of g.structures){
    if(plot.type!=='plot'||plot.pear||plot.watered||harvestTime(plot)<=g.clock)continue
    const was=from&&barrelReaches(g,plot,from)
    if(barrelReaches(g,plot,b)){
      now++
      if(!was)add++
    }else if(was)lost++
  }
  return {add,lost,now}
}
function source(g,plot){
  let found
  for(const b of g.structures){
    if(b.type!=='collector'||!barrelReaches(g,plot,b))continue
    if(b.litres>=1)return b
    if(!found||found.catchment==='covered')found=b
  }
  return found
}

export function barrelAdvice(g,s){
  const {now}=links(g,s)
  if(!now)return ''
  const intro=now===1?'This barrel reaches 1 dry plot.':
    phrase('camp.water.reaches','This barrel reaches {count} dry plots.',{count:now})
  return ' '+intro+' Allow 1 L per plot to bring the harvest up to 3 hours closer.'
}

export function plotAdvice(g,s){
  if(harvestTime(s)<=g.clock){
    const {contents,blocked}=harvestPlan(g,s)
    return contents+'. '+(blocked?'The whole harvest stays on the plant until you make room. ':
      'The whole harvest fits in your pack. ')+
      'To store it directly, stand within reach of both the plot and a crate.'
  }
  if(s.pear)return 'Pear trees take compost instead of barrel water.'
  if(s.watered)return 'Already watered for this crop. Add compost to speed up growth.'
  const barrel=source(g,s)
  if(!barrel)return 'Place a rain barrel within 4 m with a clear path to this plot.'
  if(barrel.litres<1&&barrel.catchment==='covered')return phrase('camp.rain.dryPlot',
    'The nearby barrel is under cover. Move it into the open to collect rain.')
  if(barrel.litres<1)return 'A rain barrel is in reach. Wait for it to collect at least 1 L.'
  return 'Use this plot to spend 1 L from a nearby barrel and bring harvest up to 3 hours closer.'+
    (g.bag.compost?' '+phrase('camp.plot.choice','Stow compost before using the plot directly, or choose water at the workbench.'):'')
}

// Keep the footprint prompt brief. If a turn leaves every dry plot in
// reach, the player already saw the count at the bench.
export function gardenHint(g,plan){
  if(plan.reason)return ''
  if(plan.type==='collector'&&coveredBarrel(g,plan))return phrase('camp.rain.siting','Under cover · No rain reaches here')
  if(!g.structures?.length)return ''
  if(plan.type==='plot'){
    const barrel=source(g,plan)
    return !barrel?'':barrel.litres>=1?'Barrel ready · 1 L':'Barrel in reach'
  }
  if(plan.type!=='collector')return ''
  const from=plan.from,b=from?{p:plan.p,y:plan.y,id:from.id}:plan
  const {add,lost,now}=links(g,b,from)
  if(lost&&add)return phrase('camp.water.swaps','Plots in reach +{add} / −{lost}',{add,lost})
  if(lost)return lost===1?'Loses reach of 1 plot':phrase('camp.water.loses','Loses reach of {lost} plots',{lost})
  if(!add)return ''
  return now===1?'Reaches 1 dry plot':phrase('camp.water.plots','Reaches {count} dry plots',{count:now})
}
