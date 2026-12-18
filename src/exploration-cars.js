import {keyName} from './key-bindings.js'
import {parkBike} from './cycles/parking.js'
import {range} from './range.js'
import {readOrder,orderCode,orderVehicle,typeFor} from './coach/catalogue.js'
import {footprint} from './coach/plan.js'
import {schemes,paintRoll} from './paint-range.js'
import {add,dist2,facing,normal} from './geo.js'

// Sweep overlapping circles across the full length, including both
// bumpers. The extra headroom covers the short drop onto the suspension.
function clear(g,p,u,{h:roof,w:span,d:width,bike,offset}){
  const a=g.space,y=a.height(p),side=normal(u)
  const extra=Math.max(0,span*.5-2.23)
  if(!a.get(p)||!Number.isFinite(y)||g.partner?.p&&dist2(g.partner.p,p)<(3.4+extra)**2)return false
  if(g.enemies.some(z=>z.hp>0&&dist2(z.p,p)<(3.2+extra)**2))return false
  if(g.wildlife.animals.some(a=>a.y<y+roof+1.4&&dist2(a.p,p)<(3.7+extra)**2))return false
  const bound=Math.max(bike?.36:1.04,width*.5+(offset||0)),reach=span*.5-.23,steps=Math.ceil(reach)
  for(let i=-steps;i<=steps;i++){
    const x=reach*i/steps
    const q=add(p,u,x)
    if(!a.get(q)||a.solid(q,y-.23,bound+.22,roof+1.24)||a.room(q))return false
    for(const z of [0,-bound,bound]){
      const edge=z?add(q,side,z):q
      if(!a.get(edge)||a.water(edge)||a.room(edge)||Math.abs(a.height(edge)-y)>.37)return false
    }
  }
  const eye=g.flight?.y??g.y+1.48
  return a.cast(g.p,eye,p,y+1,.078,g.driving)>.999
}
function landing(g,u,bounds){
  const side=normal(u)
  // Work out from the sight line. Never spiral behind the player or
  // through a house just to find a place that happens to be empty.
  const start=(g.driving?8:bounds.bike?2.74:5)+Math.max(0,bounds.w*.5-2.23)
  for(let n=0;n<6;n++){
    const ahead=add(g.p,u,start+n*1.79)
    for(const k of [0,1,-1,2,-2,3,-3]){
      const offset=k*1.48
      if(Math.abs(offset)>(start+n*1.79)*.58)continue
      const p=k?add(ahead,side,offset):ahead
      if(clear(g,p,u,bounds))return p
    }
  }
}
export function spawnCar(g,number,scheme,code,stance){
  const model=range[number]
  if(g.mode!=='explore'||g.dead||!Number.isInteger(number)||!model)return {error:'Choose a car in Exploration.'}
  if(g.board?.pickup)return {error:'Finish lifting the bike first.'}
  const order=readOrder(code)
  if(code!=null&&(!order||order.variant!==number||order.scheme!==scheme))return {error:'Check the Motor Pool code and paint.'}
  if(g.helm)return {error:'Leave the boat before choosing a road vehicle.'}
  if(g.pilot||g.driving&&Math.abs(g.speed)>.35)return {error:'Stop driving or leave the aircraft first.'}
  if(!g.flight&&(g.room||g.swimming||g.vault||g.seat||g.air))return {error:'Stand outside on clear ground first.'}
  const bounds=order?footprint(orderVehicle(order)):{w:4.46,d:2.08,h:model.tune.roof}
  if(order&&typeFor(order.key).kind)bounds.bike=true
  const yaw=g.camYaw,u=facing(yaw),p=landing(g,u,bounds)
  if(!p)return {error:'No clear landing spot. Face an open road or flat, dry ground.'}
  let id
  do{id='explore/car/'+ ++g.serial+(order?'~'+orderCode(order):'')}while(g.vehicles[id])
  const paint=Number.isInteger(scheme)&&schemes[scheme]?scheme:paintRoll(id,g.seedInt)
  const v={id,model:model.model,variant:model.number,scheme:paint,trail:model.trail,
    p,u,y:g.space.height(p),yaw,type:'car',modified:true,hp:100,fuel:100,v:0}
  if(bounds.bike){
    parkBike(g,v,stance)
    if(stance==='side'&&!v.tip&&!bounds.offset)return {error:'No room to lay the bike down. Try a clearer spot or choose Upright.'}
  }
  g.cache['boot/'+id]={}
  g.vehicles[id]=v
  g.arrival={id,time:g.time}
  g.reindex()
  if(g.flight){
    g.pitch=Math.atan2(g.flight.y-v.y-bounds.h*.5,Math.sqrt(dist2(g.p,p)))
    g.flight.level=false
  }
  const description=order?typeFor(order.key).name:model.name
  const enamel=order?.spec?.paint!=null?'Custom mix':schemes[paint].name
  g.message(description+' · '+enamel+' · '+(g.flight?keyName('flight')+' to land':keyName('use')+(v.tip?' to pick up & ride':bounds.bike?' to ride':' to drive')),3)
  return {v}
}

// Presentation alone is animated. The reserved footprint and save always
// refer to the final grounded pose, even when saved during the drop.
export function arrivalHeight(elapsed){
  if(elapsed<0||elapsed>.72)return 0
  if(elapsed<.36)return .635*(1-(elapsed/.36)**2)
  const t=(elapsed-.36)/.36
  return -.076*Math.sin(3*Math.PI*t)*(1-t)**2
}
