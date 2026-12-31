import {viewWorldKey} from '../../../../Elsewhere/app/view-link.js'
import {districtReply,validDistrictStops,districtSurvey} from '../client/visited.js'
import {districtFoot} from '../client/district-walk.js'
import {visibilityCompileRegions} from '../../reg/client/visibility.js'

// The room decides where the player is. The socket supplies one boolean
// and a request number, never a role, a position or an earlier trail.
export function roomVisits({terrain,current,send,save}){
  const checking=new WeakMap(),writing=new WeakMap()
  return async function visits(c,m){
    const {g,epoch,role}=c,{seq}=m
    const visibleTo=visibilityCompileRegions(c)
    const active=()=>current(c)&&c.epoch===epoch&&c.g===g&&c.role===role&&c.active&&!c.travelling&&
      !g.dead&&g.mode==='explore'
    const reply=(book=null,here=null,guide,project=visibleTo)=>{
      if(!current(c)||c.epoch!==epoch)return
      const result=book&&project(c,{book,here,guide})
      send(c,{type:'districts',seq,...(result??{book:null,here:null})})
    }
    if(!g||!Number.isSafeInteger(seq)||seq<=0||m.epoch!==epoch)return
    const last=checking.get(c)
    if(m.op==='districtCommit'){
      if(!last||last.seq!==seq||last.epoch!==epoch||!last.confirm)return
      const commit=last.confirm
      delete last.confirm
      // A replacement socket can arrive before the writer's decision.
      // Keep the promise with its player, regardless of the socket epoch.
      try{
        const result=commit()
        if(result)writing.set(g,result)
        if(await result&&active()&&last===checking.get(c)&&last.survey.current())
          return reply(last.visible,last.here,last.guide,last.visibleTo)
      }catch{}finally{writing.delete(g)}
      return reply()
    }
    if(m.op!=='districts'||typeof m.remember!=='boolean'||!active())return reply()
    if(last?.epoch===epoch&&seq<=last.seq)return
    // A newer request supersedes an outstanding offer even if its own
    // survey fails before the worker starts.
    const check={seq,epoch}
    checking.set(c,check)
    const foot=m.remember?districtFoot(g):null
    const survey=districtSurvey(g)
    if(!survey||m.remember&&!foot)return reply()
    // Capture the request's position and ground before the wait, its
    // durable book afterwards. An unrelated seat never queues here.
    const outstanding=writing.get(g)
    if(outstanding)try{await outstanding}catch{}
    const previous=g.districtStops
    const stops=previous??{planKey:viewWorldKey(g.seed),rows:[]}
    const {barriers,access}=survey
    const task={seed:g.seed,actor:c.role,stops,foot,...access&&{barriers,access}}
    const stillHere=()=>{
      if(!active()||checking.get(c)!==check||g.districtStops!==previous||!survey.current())return false
      if(!foot)return true
      const now=districtFoot(g)
      return now&&foot.every((n,i)=>Math.abs(n-now[i])<=.01)
    }
    if(outstanding&&!stillHere()||!validDistrictStops(stops,g.seed))return reply()
    let answer
    try{answer=await terrain.ask('districts',task)}catch{return reply()}
    if(!stillHere()||!districtReply(task,answer))return reply()
    const {known,here,guide}=answer
    const visible={planKey:stops.planKey,rows:stops.rows.filter(row=>known.includes(row.role))}
    if(!here||known.includes(here))return reply(visible,here,guide)
    const visit={role:here,at:foot}
    visible.rows.push(visit)
    const next={planKey:stops.planKey,rows:[...stops.rows.filter(row=>row.role!==here),visit]}
    // A slow survey can outlive the map. Ask the same client if the
    // request is still open before putting anything in the checkpoint.
    const until=performance.now()+15000
    // Check at confirmation and again after any older save completes.
    const pending=()=>performance.now()<=until&&stillHere()
    const confirm=()=>pending()&&save(c,next,pending)
    Object.assign(check,{confirm,here,visible,guide,survey,visibleTo})
    send(c,{type:'districtOffer',seq})
  }
}
