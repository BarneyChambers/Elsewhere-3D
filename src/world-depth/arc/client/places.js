// A room publishes only map hints for this seat. Never retain a chapter,
// account, journal, rights list or offer in a player's survival snapshot.
const hosts=new WeakMap(),guides=new WeakMap()
const id=value=>typeof value==='string'&&value.length>0&&value.length<512
const seat=value=>value==='host'||value==='guest'
function matches(g,row){
  return row&&row.seat===g.roadSeat&&row.mode===g.mode&&row.seed===g.seed&&row.nonce===g.nonce
}

export function clearGuide(g){
  hosts.delete(g)
  guides.delete(g)
}

export function publishGuide(g,role){
  if(seat(role))hosts.set(g,{seed:g.seed,nonce:g.nonce,mode:g.mode,seat:role})
}

export function guideFrame(g){
  const grant=hosts.get(g),links=g.householdResume
  if(!links||!matches(g,grant)||g.serverReplica||g.replica)return
  const {siteId,at}=links.destination
  const guide={...grant,siteId,at:at.slice()}
  if(id(links.vehicle))guide.vehicle=links.vehicle
  if(id(links.freeRoam))guide.freeRoam=links.freeRoam
  if(g.householdDispatch&&id(links.jobBoard))guide.jobBoard=links.jobBoard
  const a=g.partner
  if(a?.joined&&a.id===links.companion&&links.available.includes(a.id))guide.companion=a.id
  return guide
}

// Each accepted frame replaces the entire projection, even on delta frames.
// Absence revokes the display without changing the player's own waypoints.
export function receiveGuide(g,row){
  guides.delete(g)
  if(!g.serverReplica||!matches(g,row)||!seat(row.seat)||!id(row.siteId)||
    !Array.isArray(row.at)||row.at.length!==3||!row.at.every(Number.isFinite))return
  const links={destination:{siteId:row.siteId,at:row.at.slice()},available:[]}
  for(const key of ['vehicle','freeRoam','companion','jobBoard'])
    if(id(row[key]))links[key]=row[key]
  if(links.companion)links.available.push(links.companion)
  guides.set(g,{seed:g.seed,mode:g.mode,nonce:g.nonce,seat:g.roadSeat,links})
}

export function householdMap(g){
  if(!g.serverReplica)return g.householdResume
  const data=guides.get(g)
  if(matches(g,data))return data.links
  guides.delete(g)
}
