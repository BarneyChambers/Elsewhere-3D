import {add,clamp,dist,dot,inShape,lerp,nearest,normal,sub,unit} from './geo.js'
import {climateAt,exposureRates} from './climate.js'
import {dryingRate,wornMoisture} from './garment-care.js'
import {closedRide,nearbyCover,streetCover,underAwning} from './weather-cover.js'
import {walkShelters} from './weather-walks.js'
import {relativePlace} from './map-bearing.js'
import {phrase} from './message-format.js'
import {esc} from './icons.js'

// Suggest a patch of pavement, never a door centre. A short direct walk
// has to clear solid obstacles, steps and water. Only the open journal
// performs these tests. Neither the player's route nor their pin changes.
function accessible(g,f,p,length){
  const a=g.space
  if(!a.get(p))return false
  const y=a.ground(p,g.y)
  if(a.room(p,y)||a.solid(p,y,.32,1.74)||Math.abs(g.y-y)>2)return false
  if(f.walk?streetCover(g,p,y)?.walk!==f.walk:!underAwning(f,p,y))return false
  if(a.cast(g.p,g.y+.85,p,y+.85,.29)<.999)return false
  const n=Math.ceil(length/.74)
  let floor=g.y
  for(let i=1;i<=n;i++){
    const q=lerp(g.p,p,i/n),h=a.ground(q,floor)
    if(Math.abs(h-floor)>.37||!a.get(q)||a.water(q,h)||a.solid(q,h,.31,1.7))return false
    floor=h
  }
  return Math.abs(y-floor)<.2
}
const onFoot=g=>!g.room&&!g.driving&&!g.passenger&&!g.swimming&&!g.support&&!g.air&&!g.flight&&!g.pilot&&!g.helm&&!g.trainTrip
export function nearbyAwning(g){
  if(!onFoot(g))return
  const row=nearbyCover(g.space,g.p)
  if(!row)return
  let best=14,chosen
  for(const f of row.doors){
    const {awning:a,out,u}=f
    if(a.span<.86||a.depth<.6||underAwning(f,g.p,g.y))continue
    const w=a.span*.5-.38,centre=add(a.p,out,-a.depth*.45)
    // A bollard or planter can block just the middle of an arcade.
    const near=clamp(dot(sub(g.p,centre),u),-w,w)
    for(const offset of [near,0,w*.62,-w*.62]){
      const p=add(centre,u,offset),d=dist(g.p,p)
      if(d>=best||!accessible(g,f,p,d))continue
      best=d;chosen={door:f,p}
    }
  }
  return chosen
}

// Look along both sides of a cloister. Only suggest a pedestrian bay
// on this level, never a deck upstairs or a road tunnel below.
function coveredPassage(g){
  const d=g.space?.get?.(g.p)
  if(!onFoot(g)||!d?.isles||!d.surfaces?.length)return
  let best=14,chosen
  for(const r of walkShelters(d)){
    if(!['arcade','glass','hall'].includes(r.walk)||g.y<r.low-.4||g.y>=r.high+.4)continue
    for(const ring of [r.p,...(r.holes||[])])for(let i=0;i<ring.length;i++){
      const a=ring[i],b=ring[(i+1)%ring.length],q=nearest(g.p,a,b)
      if(dist(g.p,q)>=best)continue
      const axis=normal(unit(sub(b,a)))
      for(const side of [-.75,.75]){
        const p=add(q,axis,side),span=dist(g.p,p)
        if(span>=best||!inShape(p,r)||!accessible(g,r,p,span))continue
        best=span;chosen={roof:r,p}
      }
    }
  }
  return chosen
}

function sketch(roof,cabin,snow,wet){
  const line=cabin?
    '<path d="M4 31v-8l8-2 7-10h18l7 10 9 3v7M14 21h27M28 12v9M14 31h26"/><circle cx="10" cy="31" r="4"/><circle cx="45" cy="31" r="4"/>':
    (roof?'<path d="M6 34V9h10l23 6H8m29 0v4H8M17 10l-1 5m10-3-1 3"/>':'')+
    '<circle cx="24" cy="23" r="2"/><path d="M24 25v5m-4 4 4-4 4 4m-7-6 3-2 4 2"/>'
  const sky=snow?'M10 4h.1M30 7h.1M45 4h.1M52 10h.1M40 9h.1':'M10 2 8 5m14-2-2 3m12-1-2 3m14-4-2 3m10 1-2 3'
  const air=snow?'M44 18h.1M52 23h.1M46 30h.1':'M47 16l-2 4m9 2-2 4m-6 2-2 4'
  return '<svg width="58" height="40" viewBox="0 0 58 40" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+
    (wet?'<path stroke="#96cfe5" stroke-width="2.1" d="'+sky+(cabin?'':air+(!roof?'M17 13l-2 4m18 4-2 4M8 23l-2 4':''))+'"/>':'')+
    '<path stroke="#f2ae76" d="M4 36h48"/>'+line+'</svg>'
}

export function weatherGuide(g){
  if(g.benchmark||g.dead||g.swimming||g.trainTrip||g.flight||g.pilot||g.helm)return ''
  const wet=g.rain+.45*g.snow>.08
  const soak=wornMoisture(g)
  if(!wet&&!soak)return ''
  const cab=closedRide(g)
  const cover=g.room||cab||streetCover(g)
  const where=g.room?'Indoors':cab?'Closed cabin':cover?.awning?'Under the awning':cover?.walk==='arcade'?'Covered walk':
    cover?.walk==='hall'?'Under the upper floor':cover?.walk==='glass'?'Sheltered crossing':cover?'Open shelter':
    g.driving||g.passenger?'Open ride':'In the open'
  const degrees=Math.round(climateAt(g).degrees)
  const notes=[]
  if(cover?.awning)notes.push('The overhang keeps rain and snow off. Wind still reaches you.')
  else if(cover&&!cab&&!g.room)notes.push('This roof keeps you dry. Air still moves through.')
  else if(!cover&&wet){
    const next=nearbyAwning(g)||coveredPassage(g)
    if(next){
      const place=next.door?.name||next.roof?.name,direction=relativePlace(g.p,next.p)
      notes.push(place?phrase('weather.awning','Dry spot at {place} · {direction}',{place,direction}):
        next.roof?phrase('weather.passage','Covered passage · {direction}',{direction}):
          phrase('weather.canopy','Dry spot beneath an awning · {direction}',{direction}))
    }else if(g.driving||g.passenger)notes.push('Open seats leave you exposed. A closed cabin keeps you warm.')
    else notes.push('Look for a dry strip under an awning or go indoors to warm up.')
  }
  if(g.mode==='survival'&&soak&&(cover||!wet)){
    notes.push(phrase('weather.drying','About {minutes} min to dry all worn gear here.',{
      minutes:Math.ceil(soak/dryingRate(g,cover))}))
  }
  let rate=degrees+' °C'
  if(g.mode!=='explore'){
    const change=Math.round(exposureRates(g,false).warmth*600)/10
    rate=phrase('weather.warmth','{temperature} · {change} warmth/h at rest',{
      temperature:rate,change:(change>0?'+':'')+change})
  }
  return '<div class="setting">'+sketch(cover,cab,g.snow>g.rain,wet)+'<strong>'+esc(where)+'</strong><b>'+esc(rate)+'</b></div>'+
    notes.map(t=>'<p class="note">'+esc(t)+'</p>').join('')
}
