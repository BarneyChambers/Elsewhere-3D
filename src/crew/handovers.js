import {add,dist,dist2,facing,hash} from '../geo.js'
import {sameLevel} from '../first-light-sites.js'
import {walkingRoute} from '../walking-route.js'
import {localName} from './passbook.js'

const addressesByCart=[
  ['clinic','school','hospital','farm','works','civic'],
  ['home','house','flats','apartments','residential','church'],
  ['bakery','restaurant','cafe','shop','market','station']
]

// A handover goes on a clear patch of ground at a real address or a
// roadside verge. A lit crossing may have a lamp in the middle, so keep
// the reachable walking cell, never the centre of the lamp or doorway.
// Probe only on a direct request, with one shared budget for all attempts.
export function findHandover(g,t,addresses,quietPost){
  const s=g.space,local=!t.ride,near=local?30:14,far=local?100:60
  let budget=2800
  function test(p,y,name,limit){
    const d=dist(p,g.p)
    if(d<near||d>far||!Number.isFinite(y)||!s.get(p)||s.water(p,y)||t.stop&&dist2(t.stop.p,p)<14**2)return
    const reach=(q,h)=>dist2(q,p)<=2.7**2&&!s.room(q,h)&&sameLevel(s,q,h,{p,y})&&quietPost(g,q,h)
    const path=walkingRoute(s,g.p,g.y,p,reach,Math.min(limit,budget))
    budget-=path.visits
    if(path.p)return {p:path.p,y:path.y,name:localName(g,name)}
  }
  if(local&&!t.stop){
    const crossing=g.partner.firstLight.stops[t.cart]
    const site=test(crossing.p,crossing.y,crossing.name,580)
    if(site)return site
  }
  const preferred=addressesByCart[t.cart]
  const target=local?60:32
  const score=d=>Math.abs(dist(d.p,g.p)-target)-(preferred.includes(d.kind)?22:0)
  const doors=addresses(g,true).filter(d=>dist(d.p,g.p)<=far)
  doors.sort((a,b)=>score(a)-score(b)||a.id.localeCompare(b.id))
  for(const d of doors){
    if(budget<1450)break
    const site=test(d.p,d.y,d.name,490)
    if(site)return site
  }
  const angle=hash(g.seed+'|return|'+t.cart)%360*Math.PI/180
  for(let i=0;i<28&&budget>0;i++){
    const u=facing(angle+i*2.39996)
    const q=add(g.p,u,i<6&&budget>590?target:near+6)
    if(!s.get(q))continue
    const p=s.safeSpot(q,.55,true,5)
    if(!p)continue
    const road=s.road(p)
    const side=Math.abs(u[0])>Math.abs(u[1])?u[0]>0?'East':'West':u[1]>0?'South':'North'
    const name=road?.name&&road.d<16?road.name:side+' verge · '+(g.town||'Open ground')
    const site=test(p,s.ground(p),name,target>40&&i<6?360:190)
    if(site)return site
  }
  return null
}
