import {coastalPlaces} from '../../../../Elsewhere/src/coast.js'
import {rankCandidates} from '../../../../Elsewhere/src/world-depth/index.js'
import {basis,bounds,dist2,hash,heading,inShape,normal,pad,random,rect} from '../../../geo.js'
import {highwayStops} from '../../../highway-stops.js'
import {motorSite,forecourtAxis} from '../../../motor-sites.js'
import {placeCar} from '../../../streets.js'

const surveys=new WeakMap()

// Query the signed services on the resort roads once, never on a frame.
// Use the same stop survey, pump axis and customer parcel as the garage.
function choose(w){
  const towns=coastalPlaces(w).filter(t=>t.head)
  if(!towns.length)return
  const box=pad(bounds(towns.map(t=>t.p)),2100)
  const lanes=w.query(box,14,{roadsOnly:true})
  const lots=highwayStops(w,lanes,box,14).filter(f=>f.highwayStop&&motorSite(f))
  if(!lots.length)return
  const [id]=rankCandidates(w.seed,'world.placement','EV004',lots.map(f=>f.id))
  return lots.find(f=>f.id===id)?.highwayStop
}

export function guestMotel(w){
  if(!surveys.has(w))surveys.set(w,choose(w))
  return surveys.get(w)
}

export function postMotel(tile,d){
  const w=tile.world
  if(!w.earth?.head||!d.fixtures.some(o=>o.type==='garage'&&o.station?.startsWith('highway/')))return
  const stop=guestMotel(w)
  if(!stop)return
  const station=stop.id+'/carpark',f=tile.ids.get(station)
  if(f?.highwayStop?.id!==stop.id||d.fixtures.filter(o=>o.station===station).length!==2)return
  const site=motorSite(f)
  if(!site||dist2(site.p,stop.p)>.001)return
  const u=forecourtAxis(f,site),q=basis(site.p,u),v=normal(u)
  // Parallel to the 7.6 m drive-through. Even the outer clearance box
  // stays on the apron, behind the pumps, outside the lane and footpath.
  const p=q(5.55,8),box=rect(p,u,2.4,5.45),y=tile.h(p)
  if(!box.every(c=>inShape(c,f)&&Math.abs(tile.h(c)-y)<.42))return
  const id=station+'/guest-car',bay={vehicles:[],h:c=>tile.h(c)}
  placeCar(bay,p,v,id,random(hash(id,w.s)),true)
  const [car]=bay.vehicles
  d.motelGuest={seed:w.seed,station,room:stop.id+'/room/01',name:stop.name,car,box,
    guest:q(7.25,8),approach:q(8.55,8),path:q(10,8),walk:q(10,-6),yaw:heading(u)}
}
