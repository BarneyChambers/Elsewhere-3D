import {viewWorldKey} from '../../../../Elsewhere/app/view-link.js'
import {districtReply,validDistrictStops,districtBarriers,sameDistrictBarriers,sameDistrictAccess} from '../client/visited.js'
import {districtFoot} from '../client/district-walk.js'

// The room decides where the player is. The socket supplies one boolean
// and a request number, never a role, a position or an earlier trail.
export function roomVisits({terrain,current,send,save}){
  const checking=new WeakMap()
  return async function visits(c,m){
    const {g,epoch}=c,{seq}=m
    const active=()=>current(c)&&c.epoch===epoch&&c.g===g&&c.active&&!c.travelling&&
      !g.dead&&g.mode==='explore'
    const reply=(book=null,here=null,guide)=>{
      if(current(c)&&c.epoch===epoch)send(c,{type:'districts',seq,book,here,...guide&&{guide}})
    }
    if(!Number.isSafeInteger(seq)||seq<=0||m.epoch!==epoch)return
    const last=checking.get(c)
    if(m.op==='districtCommit'){
      if(!last||last.seq!==seq||last.epoch!==epoch||!last.confirm)return
      const commit=last.confirm
      delete last.confirm
      try{
        if(await commit()&&active()&&last===checking.get(c))return reply(last.visible,last.here,last.guide)
      }catch{}
      return reply()
    }
    if(m.op!=='districts'||typeof m.remember!=='boolean'||!active())return reply()
    if(last?.epoch===epoch&&seq<=last.seq)return
    const previous=g.districtStops
    const stops=previous??{planKey:viewWorldKey(g.seed),rows:[]}
    const foot=m.remember?districtFoot(g):null
    const barriers=districtBarriers(g),access=barriers.length?g.districtAccess():null
    if(barriers.length&&!access)return reply()
    const task={seed:g.seed,stops,foot,...access&&{barriers,access}}
    const check={seq,epoch}
    checking.set(c,check)
    const stillHere=()=>{
      if(!active()||checking.get(c)!==check||g.districtStops!==previous||task.seed!==g.seed)return false
      if(!sameDistrictBarriers(g,barriers)||access&&!sameDistrictAccess(g,access))return false
      if(!foot)return true
      const now=districtFoot(g)
      return now&&foot.every((n,i)=>Math.abs(n-now[i])<=.01)
    }
    if(m.remember&&!foot||!validDistrictStops(stops,g.seed))return reply()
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
    const confirm=()=>save(c,next,()=>performance.now()<=until&&stillHere())
    Object.assign(check,{confirm,here,visible,guide})
    send(c,{type:'districtOffer',seq})
  }
}
