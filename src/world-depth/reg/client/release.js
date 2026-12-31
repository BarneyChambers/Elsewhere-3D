// A queued notification can outlive its socket. Retain only a mutable
// callback slot in each listener so releasing it also drops the old map.
function forward(slot,key){
  return ()=>slot[key]?.()
}

// A disconnect keeps the active map subscribed for a read-only refresh.
// Rebinding, replacing the seat or closing the map retires the old lease.
export function releaseCompileRegions(session,lost,ready){
  session.releaseDistrictWatch?.()
  const slot={lost,ready}
  session.districtLost=forward(slot,'lost')
  session.districtReady=forward(slot,'ready')
  const release=()=>{
    if(session.releaseDistrictWatch!==release)return
    slot.lost=slot.ready=null
    session.releaseDistrictWatch=session.districtLost=session.districtReady=null
    // The pending request owns its timeout and any unconfirmed offer.
    session.districtRequest?.finish(null)
  }
  session.releaseDistrictWatch=release
  return release
}
