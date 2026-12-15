import {consumption} from './climate.js'
import {metroLayout} from '../Elsewhere/src/metro.js'
import {coastalPlaces,coastBelt} from '../Elsewhere/src/coast.js'
import {transport,findSites} from '../Elsewhere/src/network.js'
import {dist2,dist,centerBox,length,nearest,clamp} from './geo.js'

// Work on the generator's complete lines. A tile may only contain a short
// fragment of a route, and identical station names occur in different cities.
function measure(ps,p){
  let metres=0,along=0,best=Infinity
  for(let i=1;i<ps.length;i++){
    const a=ps[i-1],b=ps[i],q=nearest(p,a,b),d=dist2(q,p)
    if(d<best){best=d;along=metres+dist(a,q)}
    metres+=dist(a,b)
  }
  return best<1?along:undefined
}
const stationType=f=>f.tags.route==='ferry'?'Ferry':f.tags.railway==='subway'?'Metro':'Rail'
function trip(route,id,p,name,metres,stops=1,direction=''){
  const kind=stationType(route)
  const kmh={Ferry:29,Metro:56,Rail:84}[kind]
  const minutes=Math.ceil(metres*60/(kmh*1000)+(kind==='Ferry'?5:1)+stops*.67)
  return {kind,id,p,name,metres:Math.round(metres),stops,direction,minutes,
    line:route.id,ref:route.tags.ref||'',via:route.tags.name||kind}
}

function cityServices(w,st,result){
  const t=[w.home,...coastalPlaces(w)].find(t=>t.metro&&st.id.startsWith(t.id+'/metro/'))
  if(!t)return
  const network=metroLayout(w,t)
  const route=network.network.find(r=>r.tags.railway&&st.id.startsWith(r.id+'/stop'))
  if(!route)return
  const stops=network.stops.filter(f=>f.id.startsWith(route.id+'/stop'))
    .map(f=>({f,at:measure(route.p,f.p[0])})).filter(s=>s.at!==undefined).sort((a,b)=>a.at-b.at)
  const from=stops.findIndex(s=>s.f.id===st.id)
  if(from<0)return
  for(let i=0;i<stops.length;i++){
    if(i===from)continue
    const {f,at}=stops[i]
    const direction=stops.at(i<from?0:-1).f.tags.name
    result.push(trip(route,f.id,f.p[0],f.tags.name,Math.abs(stops[from].at-at),Math.abs(i-from),direction))
  }
}

function coastServices(w,st,result){
  const belt=coastBelt(w),stops=belt.filter(f=>f.tags.railway==='station')
  for(const route of belt){
    if(route.tags.railway!=='rail'||route.kind!=='line')continue
    const end=opposite(route,st.p[0])
    if(!end)continue
    const other=stops.find(s=>dist2(s.p[0],end)<.01)
    if(other)result.push(trip(route,other.id,end,other.tags.name,length(route.p)))
  }
}
function opposite(route,p){
  const first=route.p[0],last=route.p.at(-1)
  if(dist2(first,p)<.01)return last
  if(dist2(last,p)<.01)return first
}
function longDistance(w,st,result){
  const town=st.id.replace(/\/station$/,'')
  for(const route of transport(w,centerBox(st.p[0],80),0)){
    if(route.tags.railway!=='rail'||route.from!==town&&route.to!==town)continue
    const id=route.from===town?route.to:route.from
    const end=opposite(route,st.p[0])
    if(!end)continue
    const target=findSites(w,centerBox(end,20000),0).concat([w.home,...coastalPlaces(w)]).find(f=>f.id===id)
    if(!target)continue
    result.push(trip(route,id+'/station',end,target.name,length(route.p)))
  }
}

export function departures(w,fixture){
  const fs=w.query(centerBox(fixture.p,192),19)
  const entry=fs.find(f=>f.id===fixture.id)
  if(!entry)return {trips:[]}
  const id=entry.stationId||entry.id.replace(/\/platform$/,'')
  const st=fs.find(f=>f.id===id)||entry
  const t=st.tags,trips=[]
  const kind=t.amenity==='ferry_terminal'?'Ferry':t.station==='subway'?'Metro':'Rail'
  if(kind==='Ferry'){
    for(const route of fs){
      if(route.tags.route!=='ferry')continue
      const end=opposite(route,st.p[0])
      if(!end)continue
      const forward=end===route.p.at(-1)
      const to=route.id.slice(6).split('~')[forward?1:0]+'/waterfront/ferry'
      trips.push(trip(route,to,end,forward?route.tags.to:route.tags.from,length(route.p)))
    }
  }else if(st.id.includes('/metro/'))cityServices(w,st,trips)
  else if(st.id.endsWith('/halt'))coastServices(w,st,trips)
  else if(st.id.endsWith('/station'))longDistance(w,st,trips)
  trips.sort((a,b)=>a.metres-b.metres||a.id.localeCompare(b.id))
  return {id,name:t.name||entry.tags.name||kind,kind,ref:t.ref||'',trips}
}

// Prefer the actual street entrance or platform of the destination. Do this
// only for the chosen stop so opening the panel never generates a whole city.
export function arrival(w,to){
  const features=w.query(centerBox(to.p,194),19)
  const target=features.find(f=>f.id===to.id)
  const entrance=features.find(f=>f.stationId===to.id||f.id===to.id+'/platform')
  if(entrance||target)return (entrance||target).p[0].slice()
  // Some regional lines terminate at the main rail connection of a city
  // whose station feature is omitted. Stay exactly on the mapped terminus.
  return to.p.slice()
}

export function canTravel(g,to){
  if(g.mode==='horde')return 'Clear the horde on foot to finish this round.'
  if(g.mode==='explore')return ''
  if(g.bleed>0)return 'Dress your wounds before departing.'
  if(g.enemies.some(z=>z.hp>0&&dist2(g.p,z.p)<12**2))return 'Lose the infected near the station before boarding.'
  if(g.food<to.minutes*consumption.food||g.water<to.minutes*consumption.water)return 'Eat and drink before this journey.'
  return ''
}

export function finishTrip(g,to){
  g.advance(to.minutes,'travel')
  g.stamina=clamp(g.stamina+to.minutes*1.4,0,g.staminaLimit)
  g.stats.transit=(g.stats.transit||0)+to.metres
  g.stats.journeys=(g.stats.journeys||0)+1
  g.log(to.kind+' to '+to.name+' · '+to.minutes+' min')
  g.message('Arrived · '+to.name,4)
}

