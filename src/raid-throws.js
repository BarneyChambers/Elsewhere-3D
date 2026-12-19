import {dist2} from './geo.js'
import {handThrow} from './effects.js'
import {ordnance} from './ordnance.js'

// These are the timed bouncing grenades. Contact weapons, charges and
// rockets need other evidence and remain subject to direct cover checks.
function fuse(id){
  if(id==='grenade')return 1.59
  const style=typeof id==='string'&&ordnance[id]
  return style&&(style.kind==='blast'||style.kind==='concuss')?style.length:0
}

// Advance the host's copy through real collisions without breaking panes,
// detonating, awarding damage or adding anything to the host's inventory.
function trace(g,t,until){
  const {e}=t
  while(!t.done&&e.age<until-1e-6){
    const dt=Math.min(1/60,until-e.age)
    t.done=g.effects.step(g,e,dt,0,true)
  }
}

export function observeThrows(w,near){
  const {peer,g,elapsed}=w
  if(!near||!w.visitor||g.dead||!g.raids.actors.size){
    w.throws=null;w.throwing=false
    return
  }
  const kit=peer.kit
  const id=kit?.[0],length=fuse(id)
  const released=length&&kit[3]==='toss'&&Number.isFinite(kit[4])&&kit[4]>=.427&&kit[4]<=1
  if(released&&!w.throwing&&!(w.nextThrow>elapsed)&&!peer.air&&
    Number.isFinite(kit[1])&&Number.isFinite(peer.yaw)&&g.space.get(peer.p)){
    const e=handThrow(g.space,peer,peer.yaw,kit[1],id)
    const at=elapsed-(kit[4]-.427)*.694
    const rows=w.throws??=[]
    if(rows.length===5)rows.shift()
    rows.push({id,e,at,length,done:false,hits:new Set()})
    w.nextThrow=elapsed+.5
  }
  w.throwing=!!released
  if(!w.throws)return
  for(let i=w.throws.length-1;i>=0;i--){
    const t=w.throws[i],age=elapsed-t.at
    if(age>t.length+.52)w.throws.splice(i,1)
    else trace(g,t,age)
  }
}

// A release and a damage receipt are sampled on different clocks. Require
// both a matching flight and a landing on the same side of the obstacle.
// One grenade can reach multiple people, at most once each.
export function landing(g,hit){
  const rows=g.coopWorld?.throws
  if(!rows?.length)return
  for(const t of rows){
    if(t.id!==hit.weapon||g.coopWorld.elapsed-t.at<t.length-.26)continue
    trace(g,t,t.length+.025)
    const {e}=t
    if(!t.done||dist2(e.p,hit.from)>1.16**2||Math.abs(e.y-hit.blastY)>.38||
      g.space.cast(e.p,e.y,hit.from,hit.blastY,.018)<.999)continue
    return t
  }
}
