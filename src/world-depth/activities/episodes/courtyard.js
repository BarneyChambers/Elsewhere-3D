import {Space} from '../../../space.js'
import {courtAccess} from '../../../courtyard-meeting.js'
import {coastalPlaces} from '../../../../Elsewhere/src/coast.js'
import {rankCandidates} from '../../../../Elsewhere/src/world-depth/index.js'
import {centerBox,dist2,inside,tile} from '../../../geo.js'
import {courtyards} from '../../../courtyards.js'
import {streetFeatures} from '../../../street-lots.js'

const choices=new WeakMap()
const tables=plan=>plan.nodes.filter(n=>n.type==='cafe')

// Never count an incomplete block at the edge of a survey. A full
// market layout needs the surrounding pavement as well as the parcel.
function select(w,city){
  const box=centerBox(city.p,680)
  const region={fs:streetFeatures(w,box)}
  const plans=courtyards(region.fs,region,w.s,centerBox(city.p,515))
  const viable=plans.filter(p=>p.id.startsWith(city.id+'/')&&dist2(city.p,p.p)<=515**2&&
    p.area.p.every(x=>inside(x,centerBox(city.p,650)))&&tables(p).length>=6)
  if(!viable.length)return
  const size=Math.max(...viable.map(p=>tables(p).length))
  const [best]=rankCandidates(w.seed,'world.placement','EV020',viable.filter(p=>tables(p).length===size).map(p=>p.id))
  const court=viable.find(p=>p.id===best),cafes=tables(court)
  const order=rankCandidates(w.seed,'world.placement','EV020',cafes.map(f=>f.id))
  const seats=[]
  // The market owner supplies three regular chairs. A variable fourth
  // remains an ordinary free seat. Spread the meetings across tables.
  for(let i=0;i<3;i++)for(const id of order)seats.push(id+'/chair/'+i)
  return {site:court.id,source:court.area.id,form:court.kind,cafes,chairs:seats.slice(0,16)}
}

export function gatheringSite(w,plan){
  if(plan&&tables(plan).length<6)return
  if(!choices.has(w)){
    const city=w.earth?.bay&&coastalPlaces(w).find(t=>t.form==='bay')
    if(!city||plan&&(!plan.id.startsWith(city.id+'/')||dist2(city.p,plan.p)>515**2))return
    choices.set(w,select(w,city))
  }
  const site=choices.get(w)
  if(!plan||plan.id===site?.site)return site
}

// A map search checks the actual table and the public aisle in the
// generator worker. The live game still owns weather and obstructions.
export function meetingVisit(land,number,nonce){
  const site=gatheringSite(land.w),id=site?.chairs[number]
  const cafe=id&&site.cafes.find(t=>id.startsWith(t.id+'/chair/'))
  if(!cafe)return null
  const space=new Space(),seats=[]
  const [x,y,u,v]=centerBox(cafe.p,6).map(tile)
  for(let i=x;i<=u;i++)for(let j=y;j<=v;j++){
    const d=land.generate(i,j,0,'explore','full',nonce)
    space.add(d)
    for(const f of d.fixtures)if(f.meeting?.table===cafe.id)seats.push(f)
  }
  const chair=seats.find(f=>f.id===id&&f.meeting.number===number)
  if(!chair||seats.length!==3)return null
  const access=courtAccess(space,chair,seats.filter(f=>f!==chair))
  if(!access)return null
  for(const {p,exit} of access.lanes){
    const arrival=space.safeSpot(exit,.86,true,11)
    if(arrival&&dist2(arrival,exit)<.001)return {id,seed:land.w.seed,number,p:exit,approach:p}
  }
  return null
}
