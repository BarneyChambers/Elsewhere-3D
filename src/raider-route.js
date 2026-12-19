import {add,dist,dist2,dot,heading,lerp,segDist2,sub} from './geo.js'
import {openAmount,useDoor} from './interaction.js'
import {local,onFlight,route} from './stair-frame.js'
import {storey} from './stairs.js'
import {avoids,canOpen,clearLeg,fieldFor,raiderFooting,RaiderPath} from './raider-route-grid.js'

export {raiderFooting}

const memory=new WeakMap(),budgets=new WeakMap(),passages=new WeakMap()
const reached=(a,b)=>dist2(a.p,b.p)<.14**2&&Math.abs(a.y-b.y)<.38

// Only routing observes this budget. A busy block still gets live contact
// and foot placement for everyone who already knows the next corner.
function allowance(g,a){
  let b=budgets.get(g)
  if(!b||b.time!==g.time||b.tick!==g.tick||b.seen.has(a)){
    const share=Math.max(1,Math.min(14,Math.floor(42/(b?.seen.size||1))))
    b={time:g.time,tick:g.tick,seen:new Set(),remaining:42,share}
    budgets.set(g,b)
  }
  b.seen.add(a)
  const n=Math.min(b.remaining,b.share)
  b.remaining-=n
  return n
}

// Snapshot only close bystanders for a detour. Never retain the other
// actor or reserve a route across a whole building for the first guard.
function neighbours(g,group,a,range,dest){
  const list=[]
  const include=(b,gap,infected=false)=>{
    if(!b?.p||b===a||b.dead||b.hp<=0||b.driving||b.flight&&!infected||b.pilot||b.helm)return
    if(dist2(a.p,b.p)>range*range&&(!dest||dist2(dest.p,b.p)>1.3**2))return
    const y=b.floorY??b.y??g.space.ground(b.p,a.y)
    list.push({p:b.p,y,gap:gap*gap,guard:b.group&&b.id})
  }
  include(g,.68)
  if(g.metroParty)for(const t of g.metroParty.values())if(t!==g)include(t,.68)
  include(g.coopWorld?.visitor??g.coopWorld?.peer,.68)
  if(g.partner?.joined&&g.partner.health>0)include(g.partner,.66)
  for(const b of group.members)include(b,.69)
  if(g.raids)for(const b of g.raids.actors.values())if(b.group!==group.id)include(b,.69)
  for(const z of g.enemies)include(z,.64,true)
  return list
}

// Change levels along the installed stair centreline. A landing is a
// normal walking goal. A flight is followed continuously between landings,
// including after turning back or loading a checkpoint halfway up.
function floorGoal(g,a,dest,state){
  const s=g.space
  const here=s.room(a.p,a.y),stair=here?.stairs
  const there=s.room(dest.p,dest.y),next=there?.stairs
  const current=stair?storey(stair,a.y):0
  const level=next?storey(next,dest.y):0
  const home=stair===next
  const inside=onFlight(stair,a.p,a.y)
  const target=onFlight(next,dest.p,dest.y)
  if(inside&&target&&home&&dist2(a.p,dest.p)<.65**2&&Math.abs(a.y-dest.y)<.42)return {lane:dest.p}
  const up=home?dest.y>a.y:!inside&&!current
  const flight=inside||current&&(!home||current!==level)?stair:level||target?next:null
  if(!flight||!inside&&!target&&home&&current===level){
    state.flight=null
    return {goal:dest,upper:current?here:null}
  }
  const sign=up?1:-1
  let f=state.flight
  // A turn partway up can finish back on the very storey where the
  // new order began. The last waypoint is a landing in either case.
  const landed=!inside&&f?.i&&(current!==f.from||f.i===f.lane.length-1)
  if(!f||f.stair!==flight||f.sign!==sign||landed){
    const side=flight.kind==='fork'&&local(flight,a.p)[1]>0?1:-1
    const lane=route(flight,sign,side)
    let i=0
    if(inside){
      let d=Infinity
      for(let j=1;j<lane.length;j++){
        const gap=segDist2(a.p,lane[j-1],lane[j])
        if(gap<d){d=gap;i=j}
      }
    }
    state.flight=f={stair:flight,sign,lane,i,from:current}
  }
  if(!f.i&&dist2(a.p,f.lane[0])>.12**2){
    return {goal:{p:f.lane[0],y:current?here.y:flight.y,open:dest.open},upper:current?here:null}
  }
  while(f.i<f.lane.length-1&&dist2(a.p,f.lane[f.i])<.045**2)f.i++
  return {lane:f.lane[f.i]}
}

// Two orders can send guards through the same opening in opposite
// directions. Step to the side on the waiting guard's own landing. A
// nearer guard already at the handle goes first in a same-way queue.
function yieldPassage(g,a,state,pass,guard){
  const {f,out,entry}=pass,other=memory.get(guard)?.pass
  if(other?.out===out){
    // A pause to aim can outlast the reservation. The guard already
    // ahead in the aperture must clear it before the next one resumes.
    if(pass.crossing&&dot(sub(a.p,guard.p),f.out)*out>.16)return
    if(!other.crossing&&dist2(a.p,entry.p)+.09<dist2(guard.p,entry.p))return
  }else if(other){
    const pad=add(f.p,f.out,-out*1.11)
    if(segDist2(a.p,f.p,pad)<.82**2){
      const side=dot(sub(a.p,f.p),f.u)<0?-1:1
      const crowd=neighbours(g,state.group,a,3.2)
      for(const x of [side,-side,0]){
        const p=x?add(pad,f.u,x*1.1):add(f.p,f.out,-out*2)
        const y=raiderFooting(g,p,f.y)
        if(y!=null&&avoids(crowd,a,p)&&clearLeg(g.space,a,{p,y}))return {cross:p}
      }
    }
  }
  return {wait:true}
}

// Stage at the real entrance before searching the street beyond it. In
// a narrow doorway two simultaneous diagonal approaches can leave both
// guards wedged against opposite jambs. Keep the crossing single file.
function porch(g,site,a,state,goal){
  const s=g.space
  let pass=state.pass
  if(!pass?.crossing){
    const here=s.room(a.p,a.y),there=s.room(goal.p,goal.y)
    if(here===there||here?.level||there?.level)return
    const room=here??there
    if(!room?.door)return
    const out=here?1:-1
    if(pass?.room!==room||pass.out!==out){
      const f=room===site.room?site.door:s.nearby(room.door,'doors',2).find(d=>d.id===room.id)
      if(!f?.out||f.metro||f.roller)return
      const p=add(f.p,f.out,-out*.66),exit=add(f.p,f.out,out*.91)
      const y=raiderFooting(g,p,f.y)
      if(y==null||raiderFooting(g,exit,f.y)==null)return
      state.pass=pass={room,out,f,entry:{p,y},exit}
    }
  }
  const {f,entry}=pass
  // The target may double back while the guard straddles the leaf.
  // Return down the same clear lane, rather than insisting on reaching
  // an exit that may now be occupied by the target or another guard.
  if(pass.crossing){
    const out=s.room(goal.p,goal.y)===pass.room?-1:1
    if(out!==pass.out){
      pass.out=out
      pass.exit=add(f.p,f.out,out*.91)
    }
  }
  const exit=pass.exit
  if(s.blocked.has(f.id)||!s.open.has(f.id)&&(!goal.open||!canOpen(g,f))){
    // A sealed one-door house is not a reason to flood the whole street
    // looking for a way through a wall. If it has another entrance, let
    // the normal search try that, with the same permissions at each leaf.
    if(pass.crossing){state.pass=null;return}
    if(pass.nav!==g.navVersion||pass.sectors!==s.sectors.size){
      pass.nav=g.navVersion
      pass.sectors=s.sectors.size
      pass.other=s.nearby(f.p,'doors',79).some(d=>d!==f&&d.out&&!d.metro&&!d.pocket&&
        Math.abs(d.y-f.y)<.55&&s.room(add(d.p,d.out,-.5),d.y)===pass.room)
    }
    if(pass.other)return
    if(dist2(a.p,entry.p)<.16**2){a.blocked=true;return {wait:true}}
    return {goal:{...entry,open:goal.open}}
  }
  const holder=passages.get(f)
  if(pass.crossing&&dist2(a.p,exit)<.1**2){
    if(holder?.actor===a)passages.delete(f)
    state.pass=null
    // The next stop may be another porch. Resolve that on the next
    // step before planning into a room on the far side of the street.
    return {wait:true}
  }
  const gap=dist2(a.p,f.p)
  if(gap<2**2&&holder&&holder.actor!==a&&holder.actor.hp>0&&holder.until>g.time){
    const wait=yieldPassage(g,a,state,pass,holder.actor)
    if(wait)return wait
  }
  if(gap<1.65**2){
    if(holder?.actor===a)holder.until=g.time+.76
    else passages.set(f,{actor:a,until:g.time+.76})
  }
  if(!pass.crossing&&dist2(a.p,entry.p)>.105**2)return {goal:{...entry,open:goal.open}}
  if(!s.open.has(f.id)){
    if(g.space.cast(a.p,a.y+1.19,f.p,f.y+1.19,.055,f)>.99&&useDoor(g,f,a.group))state.door=f
    else a.blocked=true
    return {wait:true}
  }
  if(openAmount(g,f)<.93)return {wait:true}
  pass.crossing=true
  return {cross:exit}
}

// A moving survivor is usually the only obstruction at the very end
// of an open road. Track that bearing up to a safe stand-off instead of
// flooding the grid again after every half-metre of pursuit. Check both
// sight and the whole next stride, so a low counter still forces a turn.
function straight(s,plan,a){
  const {dest,crowd}=plan,d=dist(a.p,dest.p)
  if(d<.01||d>64)return false
  const occupied=crowd.some(b=>dist2(dest.p,b.p)<.5**2&&Math.abs(dest.y-b.y)<1.52)
  if((occupied||d>5)&&[.36,1.4].some(h=>s.cast(a.p,a.y+h,dest.p,dest.y+h,.33)<.999))return false
  const length=Math.min(5,d-(occupied?.78:0))
  if(length<.02){
    plan.partial=true
    plan.steps=[]
    return true
  }
  const p=length===d?dest.p:lerp(a.p,dest.p,length/d)
  const q={p,y:length===d?dest.y:s.ground(p,a.y)}
  if(!avoids(crowd,a,p)||!clearLeg(s,a,q))return false
  plan.extend=d-length>(occupied?.78:0)+.001
  plan.partial=occupied&&!plan.extend
  plan.steps=[q]
  return true
}

function begin(g,group,field,a,goal,detour){
  const dest={p:goal.p.slice(),y:goal.y,open:!!goal.open}
  const crowd=neighbours(g,group,a,detour?3.5:1.1,dest)
  const plan={field,dest,age:0,wait:0,index:0,crowd}
  if(!straight(g.space,plan,a))plan.path=new RaiderPath(field,a,dest,crowd)
  return plan
}

function approach(g,group,site,a,state,goal,upper,dt){
  const field=fieldFor(g,group,site,upper)
  let plan=state.plan
  if(plan)plan.age+=dt
  if(!plan||plan.field!==field||plan.dest.open!==!!goal.open||Math.abs(plan.dest.y-goal.y)>.65||
    plan.retry<=0||plan.extend&&dist2(a.p,plan.steps[0].p)<.55**2||
    plan.age>.3&&dist2(plan.dest.p,goal.p)>Math.max(.62**2,dist2(a.p,goal.p)*(plan.path?.35:.056))){
    plan=state.plan=begin(g,group,field,a,goal,plan?.wait>0)
  }
  if(plan.path){
    const result=plan.path.advance(g,allowance(g,a))
    if(!result)return
    plan.path=null
    plan.age=0
    Object.assign(plan,result)
  }
  const {steps}=plan
  while(plan.index<steps.length&&dist2(a.p,steps[plan.index].p)<.012**2)plan.index++
  if(plan.index===steps.length){
    // A shorter path can end at a teammate's former position. Recheck
    // those few guards before telling tactics this clue is unreachable.
    if(plan.partial&&plan.retry==null&&plan.crowd.some(b=>{
      const other=b.guard&&g.raids?.actors.get(b.guard)
      return other&&(other.hp<=0||Math.abs(other.y-b.y)>1||dist2(other.p,b.p)>.42**2)
    })){plan.retry=0;return}
    a.blocked=!!plan.partial
    plan.retry=(plan.retry??(plan.partial?1.33:.08))-dt
    return
  }
  // Cut gentle bends, but never skip a crossing or shave off a jamb.
  if(plan.corner!==plan.index){
    const i=plan.index
    let end=i
    while(end+1<steps.length&&end<i+6&&!steps[end].door&&!steps[end+1].door)end++
    for(let k=end;k>i;k--)if(avoids(plan.crowd,a,steps[k].p)&&clearLeg(g.space,a,steps[k])){
      plan.index=k
      break
    }
    plan.corner=plan.index
  }
  const next=steps[plan.index]
  const f=next.door
  if(f&&!g.space.open.has(f.id)){
    const centre=f.pocket?add(f.b,f.u,-f.travel*.5):f.p
    if(goal.open&&canOpen(g,f)&&Math.abs(a.y-f.y)<.64&&dist2(a.p,centre)<1.21**2&&
      g.space.cast(a.p,a.y+1.19,centre,f.y+1.19,.055,f.pocket?f.id:f)>.99&&useDoor(g,f,a.group)){
      state.door=f
      return
    }
    plan.retry=0
    a.blocked=true
    return
  }
  return next.p
}

// The path is advisory. Test the current loaded world and all live bodies
// again at every small step, even on a long frame or a moving chase.
function walk(g,group,a,p,dt,speed,flight,plan){
  const length=dist(a.p,p)
  if(!length)return 0
  const metres=Math.min(speed*dt,length)
  const end=metres===length?p:lerp(a.p,p,metres/length)
  const crowd=neighbours(g,group,a,metres+.8)
  const from=a.p,n=Math.ceil(metres/.13)
  for(let i=1;i<=n;i++){
    const q=lerp(from,end,i/n),y=raiderFooting(g,q,a.y)
    if(y==null){
      // A moving vehicle can invalidate a cached edge between changes
      // of navVersion. Discard it only on a persistent physical block.
      if(plan?.wait>=.12)plan.field.stale=true
      break
    }
    if(!avoids(crowd,a,q)||!flight&&onFlight(g.space.room(q,y)?.stairs,q,y))break
    const door=g.space.stepAt(q,.29)
    if(door&&Math.abs(door.y-y)<1&&g.space.open.has(door.id)&&openAmount(g,door)<.85)break
    a.p=q
    a.y=y
  }
  const d=dist(from,a.p)
  if(d>0){
    a.moveYaw=heading(sub(a.p,from))
    a.travel=(a.travel||0)+d
    a.speed=d/dt
  }
  return d
}

export function guideRaider(g,group,site,a,dest,dt,speed){
  a.speed=0
  a.blocked=false
  if(!dest||dt<=0||speed<=0||a.hp<=0||a.stun)return false
  if(reached(a,dest)){memory.delete(a);return true}
  let state=memory.get(a)
  if(!state||state.space!==g.space||state.group!==group){
    state={space:g.space,group}
    memory.set(a,state)
  }
  if(state.door){
    const f=state.door
    if(g.space.open.has(f.id)&&!g.space.blocked.has(f.id)&&openAmount(g,f)<.93)return false
    state.door=null
  }
  const {goal,upper,lane}=floorGoal(g,a,dest,state)
  const gate=!lane&&!upper&&porch(g,site,a,state,goal)
  // The guard in front can occupy the approach when we first plan.
  // Drop that stopping point as soon as we join the doorway queue.
  if(gate?.wait){state.plan=null;return false}
  if(lane||gate?.cross)state.plan=null
  const p=lane??gate?.cross??approach(g,group,site,a,state,gate?.goal??goal,upper,dt)
  if(p){
    const moved=walk(g,group,a,p,dt,speed,!!lane,state.plan)
    if(!moved){
      const plan=state.plan
      if(plan){
        plan.wait+=dt
        if(plan.wait>=.18)plan.retry=0
      }else a.blocked=true
    }else if(state.plan)state.plan.wait=0
  }
  return reached(a,dest)
}
