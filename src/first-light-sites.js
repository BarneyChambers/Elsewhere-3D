import {add,dist,dist2,facing,hash} from './geo.js'
import {planCamp} from './camp-plan.js'
import {walkingRoute} from './walking-route.js'

const near=(p,q,r)=>dist2(p,q)<=r*r
export const siteName=(g,name)=>String(name||g.street||g.town||'Open ground').trim().slice(0,256)||'Open ground'
export const sameLevel=(s,p,y,site)=>Math.abs(y-site.y)<=1.2&&s.cast(p,y+1.15,site.p,site.y+1.15,.05)>.99

// Only run this probe at the endpoint of a successful walking search. The
// actual lamp still has to pass the ordinary placement checks at arrival.
function roomForMarker(g,approach){
  const {p,y}=approach
  const stance=Object.assign(Object.create(g),{p,y,room:g.space.room(p,y)})
  for(let i=0;i<8;i++){
    stance.camYaw=i*Math.PI/4
    if(!planCamp(stance,'markerLamp').reason)return true
  }
  return false
}

// Generate a single proposed crossing on a direct player request. Search
// only loaded sectors, leaving a reserve for a short walk on open ground.
// The seat suffix of a companion ID can change on export. Do not seed
// directions from it or from the order in which the tiles arrived.
export function findCrossing(g,addresses,quietPost,limit=Infinity){
  const a=g.partner,f=a.firstLight,s=g.space
  const avoid=[a.post,a.home,...a.round.sites,...(f?.stops||[])]
  if(f?.job)avoid.push(f.job)
  const index=f?.stops.length||0
  let budget=2800
  function test(p,y,name,visits){
    if(!Number.isFinite(y)||!s.get(p)||s.water(p,y)||near(p,g.p,14)||avoid.some(b=>near(b.p,p,14)))return
    if(dist(p,g.p)>limit)return
    const site={p:p.slice(),y,name:siteName(g,name)}
    const path=approach(g,site,Math.min(budget,visits))
    budget-=path.visits
    if(path.p&&roomForMarker(g,path))return site
  }
  const short=Number.isFinite(limit)
  const target=short?Math.min(32,limit-1):[76,103,88][index]
  const score=door=>Math.abs(dist(door.p,g.p)-target)
  const doors=addresses(g,true).filter(d=>!near(d.p,g.p,short?14:45)&&near(d.p,g.p,Math.min(125,limit)))
  doors.sort((u,v)=>score(u)-score(v)||u.id.localeCompare(v.id))
  for(const d of doors){
    if(budget<1350)break
    const site=test(d.p,d.y,d.name,530)
    if(site)return site
  }
  const angle=hash(g.seed+'|crossing|'+index)%360*Math.PI/180
  for(let i=0;i<30&&budget>0;i++){
    const u=facing(angle+i*2.39996)
    const metres=short?(i<8?target:Math.min(19,target)):i<6&&budget>720?target:i<14&&budget>400?48:24
    const q=add(g.p,u,metres)
    if(!s.get(q))continue
    const p=s.safeSpot(q,.62,true,6)
    if(!p)continue
    const y=s.ground(p)
    if(!quietPost(g,p,y))continue
    const road=s.road(p)
    const side=Math.abs(u[0])>Math.abs(u[1])?u[0]>0?'East':'West':u[1]>0?'South':'North'
    const name=road?.name&&road.d<16?road.name:side+' approach · '+(g.town||'Open ground')
    const site=test(p,y,name,metres>50?440:180)
    if(site)return site
  }
  return null
}

function approach(g,site,visits){
  const s=g.space
  const reach=(q,h)=>!s.room(q,h)&&sameLevel(s,q,h,site)&&near(q,site.p,2.4)
  return walkingRoute(s,g.p,g.y,site.p,reach,visits)
}
export function stillClear(g,site,quietPost){
  if(!g.space.get(site.p)||g.space.water(site.p,site.y)||!quietPost(g,site.p,site.y))return false
  const path=approach(g,site,650)
  return !!path.p&&roomForMarker(g,path)
}
