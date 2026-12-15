import {range} from './range.js'
import {schemes,paintRoll} from './paint-range.js'
import {add,dist2,facing,normal} from './geo.js'

// Sweep overlapping circles across the full length, including both
// bumpers. The extra headroom covers the short drop onto the suspension.
function clear(g,p,u,roof){
  const a=g.space,y=a.height(p),side=normal(u)
  if(!a.get(p)||!Number.isFinite(y)||g.partner?.p&&dist2(g.partner.p,p)<3.4**2)return false
  if(g.enemies.some(z=>z.hp>0&&dist2(z.p,p)<3.2**2))return false
  if(g.wildlife.animals.some(a=>a.y<y+roof+1.4&&dist2(a.p,p)<3.7**2))return false
  for(const x of [0,-1,1,-2,2]){
    const q=add(p,u,x)
    if(!a.get(q)||a.solid(q,y-.23,1.26,roof+1.24)||a.room(q))return false
    for(const z of [0,-1.04,1.04]){
      const edge=z?add(q,side,z):q
      if(!a.get(edge)||a.water(edge)||a.room(edge)||Math.abs(a.height(edge)-y)>.37)return false
    }
  }
  const eye=g.flight?.y??g.y+1.48
  return a.cast(g.p,eye,p,y+1,.078,g.driving)>.999
}
function landing(g,u,roof){
  const side=normal(u)
  // Work out from the sight line. Never spiral behind the player or
  // through a house just to find a place that happens to be empty.
  const start=g.driving?8:5
  for(let n=0;n<6;n++){
    const ahead=add(g.p,u,start+n*1.79)
    for(const k of [0,1,-1,2,-2,3,-3]){
      const offset=k*1.48
      if(Math.abs(offset)>(start+n*1.79)*.58)continue
      const p=k?add(ahead,side,offset):ahead
      if(clear(g,p,u,roof))return p
    }
  }
}
export function spawnCar(g,number,scheme){
  const model=range[number]
  if(g.mode!=='explore'||g.dead||!Number.isInteger(number)||!model)return {error:'Choose a car in Exploration.'}
  if(g.pilot||g.driving&&Math.abs(g.speed)>.35)return {error:'Stop driving or leave the aircraft first.'}
  if(!g.flight&&(g.room||g.swimming||g.vault||g.seat||g.air))return {error:'Stand outside on clear ground first.'}
  const yaw=g.camYaw,u=facing(yaw),p=landing(g,u,model.tune.roof)
  if(!p)return {error:'No clear landing spot. Face an open road or flat, dry ground.'}
  let id
  do{id='explore/car/'+ ++g.serial}while(g.vehicles[id])
  const paint=Number.isInteger(scheme)&&schemes[scheme]?scheme:paintRoll(id,g.seedInt)
  const v={id,model:model.model,variant:model.number,scheme:paint,trail:model.trail,
    p,u,y:g.space.height(p),yaw,type:'car',modified:true,hp:100,fuel:100,v:0}
  g.cache['boot/'+id]={}
  g.vehicles[id]=v
  g.arrival={id,time:g.time}
  g.reindex()
  if(g.flight){
    g.pitch=Math.atan2(g.flight.y-v.y-model.tune.roof*.5,Math.sqrt(dist2(g.p,p)))
    g.flight.level=false
  }
  g.message(model.name+' · '+schemes[paint].name+(g.flight?' · U to land':' · E to drive'),3)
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
