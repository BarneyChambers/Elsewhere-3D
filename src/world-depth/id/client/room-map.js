import {publishDistrictVisits,clearDistrictVisits} from './district-walk.js'
import {validDistrictStops,districtSurvey} from './visited.js'
import {unavailableCompileRegions} from '../../reg/client/unavailable.js'

// Only a confirmed, personal host reply can populate the online list.
// A replacement socket or a closed map cannot confirm a late survey.
export async function checkRoomVisits(session,g,remember,current,deny=reason=>unavailableCompileRegions(reason).message){
  if(!current())return
  const socket=session.ws,survey=districtSurvey(g,{replica:true})
  const active=()=>current()&&g===session.game&&socket===session.ws&&socket?.readyState===1&&
    session.dedicated&&session.simReady&&session.districtVersion===1&&!session.suspended&&g.mode==='explore'
  if(!active()||!survey){
    clearDistrictVisits(g)
    return deny('room_only')
  }
  session.districtRequest?.finish(null)
  const seq=session.districtSeq=(session.districtSeq??0)+1
  const answer=await new Promise(resolve=>{
    const timer=setTimeout(()=>finish(null),30000)
    const finish=message=>{
      if(session.districtRequest?.seq!==seq)return
      clearTimeout(timer)
      session.districtRequest=null
      resolve(message)
    }
    let confirmed=false
    session.districtRequest={seq,finish,confirm(){
      if(confirmed)return
      if(!active()||!remember||!survey.current())return finish(null)
      confirmed=true
      try{socket.send(JSON.stringify({type:'districtCommit',seq}))}catch{finish(null)}
    }}
    try{socket.send(JSON.stringify({type:'districts',seq,remember}))}catch{finish(null)}
  })
  // A newer request or another socket owns its own answer. Keep a valid
  // walk while an unchanged refresh is pending, including on map close.
  if(session.districtSeq!==seq||!current())return
  if(!active()){
    clearDistrictVisits(g)
    return deny('disconnected')
  }
  if(!answer||!survey.current()||!validDistrictStops(answer.book,g.seed)||
     answer.here!==null&&!answer.book.rows.some(row=>row.role===answer.here)||
     !publishDistrictVisits(g,answer.book,active,answer.guide)){
    clearDistrictVisits(g)
    return deny('unconfirmed')
  }
  if(!remember)return 'Checked your visited districts.'
  return answer.here?'Visited '+answer.here+' · reserved ground.':'No district confirmed at your feet.'
}
