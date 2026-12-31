// The Field Map owns only its transient selection. A declined check must
// leave saved footprints, the player's marker and host permissions alone.
const recovery={
  solo_only:['open_explore','Visited districts are available in solo Explore.'],
  room_only:['open_room','Visited districts need a connected Explore room with district support.'],
  disconnected:['reconnect','Room connection interrupted. Check visited districts again after reconnecting.'],
  blocked:['check_ground','Stand on clear public ground on foot to check your position.'],
  moved:['check_ground','Your position changed. Check again on clear ground.'],
  unconfirmed:['check_ground','Could not confirm this visit. Check again on clear ground.'],
  invalid_sample:['refresh_visits','Could not verify the current district entrance. Try again.'],
  invalid_reply:['refresh_visits','Could not verify visited districts. Try again.']
}

export function unavailableCompileRegions(reason){
  if(typeof reason!=='string'||!Object.hasOwn(recovery,reason))reason='invalid_reply'
  const [action,message]=recovery[reason]
  return {reason,action,message,preview:null,inputLocked:false}
}
