import {add,clamp,dist,dist2,dot,facing,heading,normal,roll,segDist2,sub,TAU,turn,unit} from './geo.js'
import {crawling,disarmed,legs} from './injury.js'
import {footingClear} from './raider-sites.js'
import {guideRaider,raiderFooting} from './raider-route.js'
import {height,muzzle,sight} from './raider-senses.js'
import {raiderStep} from './raid-lines.js'
import {useDoor} from './interaction.js'
import {passageObstructed} from './pocket-doors.js'
import {evade} from './raider-cover.js'

const close=(a,b,r=.34)=>dist2(a.p,b.p)<r*r&&Math.abs(a.y-b.y)<.42
const away=(a,site)=>!close(a,{p:a.post,y:site.y},.35)
const home=(a,site)=>({p:a.post,y:site.y,open:true})
const occupied=(group,a,p,y)=>group.members.some(b=>b!==a&&b.hp>0&&Math.abs(b.y-y)<1.6&&
  (dist2(b.p,p)<.88**2||b.goal&&dist2(b.goal.p,p)<.8**2))
export const armed=a=>a.hp>0&&a.role!=='driver'&&!disarmed(a)&&!crawling(a)
export const stride=a=>crawling(a)?0:a.missing&legs?.44:1

// Only the assigned scouts leave the house. Keep the same assignment as
// they round a corner. Changing order every time two patrols cross makes
// them repeatedly swap flanks or both try to use the doorway at once.
export function dispatch(group){
  const crew=group.members.filter(armed)
  const rank=a=>(a.role==='sentry'?0:a.role==='leader'?2:3)+(a.missing&legs?4:0)
  crew.sort((a,b)=>rank(a)-rank(b)||dist2(a.post,group.p)-dist2(b.post,group.p))
  const count=group.phase==='hostile'||group.trail?.kind==='lure'?2:1
  group.scouts=crew.slice(0,Math.min(count,Math.max(1,crew.length-1)))
}

function order(a,state,goal,pace,face){
  a.state=state
  a.goal=goal
  a.pace=pace
  a.track=!!face
  if(face){
    a.look=heading(sub(face.p,a.p))
    a.pitch=Math.atan2(muzzle(a).y-height(face),Math.max(.15,dist(a.p,face.p)))
  }else a.pitch=0
}

function patrolPoint(g,group,site,a){
  a.round??=0
  const turn=roll(a.seed,++a.round+520)*TAU
  for(let i=0;i<12;i++){
    const p=add(a.post,facing(turn+i*2.4),i<6?3.35:1.86)
    if(dist2(p,site.p)<1.66**2||!footingClear(g.space,site.room,p)||occupied(group,a,p,site.y))continue
    // Routine circuits stay on the same side of fitted partitions.
    // Save the longer searches and door crossings for a real disturbance.
    if(g.space.cast(a.post,site.y+.38,p,site.y+.38,.33)<.999)continue
    // Leave the other watch points available for their owners.
    if(group.members.some(b=>a!==b&&b.hp>0&&dist2(b.post,p)<1))continue
    return {p,y:site.y,open:false}
  }
}

function watch(g,group,site,a){
  if(a.interest&&g.time-a.interest.at<.55){
    order(a,'guard',null,0,a.interest)
    return
  }
  // Sentries make short, staggered circuits. The chief watches the front
  // while the stretcher bearer periodically checks the back of the room.
  const anchor=group.members.find(armed)
  if(a.round==null){
    a.round=0
    a.nextRound=g.time+1.7+1.35*Number(a.id.at(-1))+.6*roll(a.seed,33)
  }
  let point=a.patrol
  if(a===anchor||a.missing&legs)point=a.patrol=null
  if(point){
    if(!a.pauseAt&&close(a,point,.24))a.pauseAt=g.time+1.3+roll(a.seed,a.round+710)*1.83
    if(g.time>a.endRound||g.time>a.pauseAt){
      a.nextRound=g.time+4.7+3.1*roll(a.seed,a.round+315)
      point=a.patrol=null
    }
  }
  if(!point&&away(a,site)){
    order(a,'return',home(a,site),1.87)
    return
  }
  if(!point&&a!==anchor&&!(a.missing&legs)&&g.time>=a.nextRound){
    point=a.patrol=patrolPoint(g,group,site,a)
    a.nextRound=g.time+5
    a.pauseAt=undefined
    a.endRound=g.time+8
  }
  if(point&&!a.pauseAt)order(a,'patrol',point,1.13+.35*roll(a.seed,42))
  else{
    order(a,'guard',null,0)
    const yaw=heading(sub(site.p,a.p)),sweep=Math.sin(g.time*.71+roll(a.seed,43)*TAU)
    a.look=point?heading(sub(point.p,a.post))+sweep*1.36:yaw+sweep*(a===anchor?.28:.82)
  }
}

function sweepPoint(g,group,a,clue){
  const spin=(a.scan??=roll(a.seed,321)*TAU)
  for(let i=0;i<8;i++){
    const angle=spin+i*2.4
    const p=add(clue.p,facing(angle),i<4?3.9:2.1)
    const y=raiderFooting(g,p,clue.y)
    if(y==null||dist2(a.p,p)<1.25**2||occupied(group,a,p,y))continue
    a.scan=angle+2.4
    return {p,y,open:true}
  }
}

// Arrive, listen, then check a series of reachable places around the
// last observation. No player position is available to this search.
function follow(g,group,a,clue,index,hostile){
  const pace=hostile?3.75:2.13
  if(a.clue!==clue){
    a.clue=clue
    a.sweep=null
    a.searchAt=null
    a.stuckAt=null
    a.lead=index?offset(g,group,a,clue,2.18):null
  }
  const lead=a.lead||clue
  if(a.blocked)a.stuckAt??=g.time
  else a.stuckAt=null
  if(!a.searchAt){
    if(close(a,lead,1.16)||a.stuckAt!=null&&g.time-a.stuckAt>1.05){
      a.searchAt=g.time
      a.scanYaw=a.yaw
      a.sweepAt=g.time+.85
    }else{
      order(a,hostile?'pursue':'investigate',lead,pace)
      return
    }
  }
  if(a.sweep&&close(a,a.sweep)){
    a.scanYaw=a.yaw
    a.sweep=null
    a.sweepAt=g.time+1.36
  }
  if(g.time>=a.sweepAt){
    a.sweep=sweepPoint(g,group,a,clue)
    a.sweepAt=g.time+(a.sweep?4.6:1.55)
  }
  order(a,'search',a.sweep,hostile?2.34:1.46)
  a.look=a.scanYaw+Math.sin((g.time-a.searchAt)*3.2)*1.65
}

function offset(g,group,a,t,amount){
  const lateral=normal(unit(sub(t.p,group.p)))
  for(const k of [1,-1,.58,-.58]){
    const p=add(t.p,lateral,k*amount),y=raiderFooting(g,p,t.y)
    if(y!=null&&!occupied(group,a,p,y))return {p,y,open:true}
  }
}

function freeShot(group,a,t,p=a.p){
  return !group.members.some(b=>b!==a&&b.hp>0&&Math.abs(a.y-b.y)<1.67&&segDist2(b.p,p,t.p)<.35**2)
}

// Pick the best short strafe, including retreating behind a wall to
// reload. A position for leaning back out must have an actual firing lane.
function sidestep(g,group,site,a,t,cover,reserve){
  const f=unit(sub(t.p,a.p)),side=normal(f)
  const sign=(roll(a.seed,43)>.5?1:-1)*(a.shots%2?-1:1)
  let fallback
  for(const [x,z] of [[1,0],[-1,0],[1.83,.55],[-1.83,.55],[.48,1.28],[-.48,1.28],[0,-1.35]]){
    const p=add(add(a.p,side,x*sign),f,cover?-Math.abs(z):z)
    const y=raiderFooting(g,p,a.y)
    if(y==null||occupied(group,a,p,y)||reserve&&!footingClear(g.space,site.room,p)||
      dist2(p,site.p)<.95**2||g.space.cast(a.p,a.y+.88,p,y+.88,.32)<.995)continue
    const target={p,y,open:false}
    if(cover){
      if(!sight(g,{p,y,crouched:true},t))return target
      if(z<0)fallback=target
    }else if(freeShot(group,a,t,p)&&sight(g,{p,y},t))return target
  }
  return fallback
}

function cover(g,group,site,a,t,reserve){
  if(!a.ducking){
    a.ducking=true
    a.hide=t&&sidestep(g,group,site,a,t,true,reserve)
  }
  a.crouched=!(a.missing&legs)
  order(a,a.reload?'reload':'retreat',a.hide,2.17,t)
}

function engage(g,group,site,a,t,index){
  const clear=sight(g,a,t)&&freeShot(group,a,t)
  const range=dist(a.p,t.p)
  if(index>=0&&!t.infected&&(!clear||range>(index?10.8:8.2))&&
    (dist2(t.p,site.p)>8.9**2||g.space.room(t.p,t.y)===site.room||!clear&&g.time-group.attackAt>5)){
    if(!a.mark||g.time>=a.rerouteAt||dist2(a.mark,t.p)>1.25**2){
      a.closeIn=index?offset(g,group,a,t,3.9):null
      a.mark=t.p.slice()
      a.rerouteAt=g.time+.7
    }
    order(a,clear?'aim':'pursue',a.closeIn||group.trail,clear?2.91:3.86,clear?t:null)
  }else if(!clear||range<2.8){
    if(g.time>=(a.peekAt??0)){
      a.peek=sidestep(g,group,site,a,t,false,index<0)
      a.peekAt=g.time+.79+roll(a.seed,a.shots)*.43
    }
    order(a,'aim',a.peek,1.91,t)
  }else{
    a.peek=null
    // A short bound between shots makes the next peek less predictable.
    // Do not step out of the house just to change the firing angle.
    if(!t.infected&&a.shots&&a.shifted!==a.shots&&g.time-a.shotAt>.17&&g.time-a.shotAt<1.14){
      a.shifted=a.shots
      a.shift=sidestep(g,group,site,a,t,false,index<0||g.space.room(a.p,a.y)===site.room)
      a.shiftUntil=g.time+.85
    }
    order(a,'aim',g.time<a.shiftUntil?a.shift:null,1.68,t)
  }
  return clear
}

function threshold(g,group,site,a){
  if(!a.threshold||a.threshold.nav!==g.navVersion){
    const base=add(site.p,site.door.out,-1.12)
    a.threshold={nav:g.navVersion}
    for(const side of [-.48,.48,0]){
      const p=add(base,site.door.u,side)
      if(footingClear(g.space,site.room,p)&&!occupied(group,a,p,site.y)){
        a.threshold.goal={p,y:site.y,open:false}
        break
      }
    }
  }
  return a.threshold.goal
}

function challenge(g,group,site,a,t){
  let goal
  if(group.scouts?.[0]===a&&!g.space.open.has(site.door.id)&&!g.space.blocked.has(site.door.id)&&
    dist2(site.p,t.p)<11**2&&g.space.room(a.p,a.y)===site.room&&g.space.room(t.p,t.y)!==site.room){
    goal=threshold(g,group,site,a)
  }
  order(a,'warn',goal,1.61,t)
}

// Whoever opened the door might not make it back. Hand the latch to
// the closest able guard, but never lock a returning scout outside or
// hold a patrol indefinitely if the passage has become impassable.
export function secure(g,group,site,contacts){
  if(!group.unlatched)return
  const id=site.door.id
  if(!g.space.open.has(id)||g.space.blocked.has(id)||g.doorDamage[id]>=4||group.lockup?.until<=g.time){
    group.unlatched=false
    group.lockup=null
    return
  }
  if(group.phase!=='idle'||group.relief||contacts||group.members.some(a=>a.hp>0&&
    (a.escape||a.stun||g.space.room(a.p,a.y)!==site.room))){
    group.lockup=null
    return
  }
  if(group.lockup&&armed(group.lockup.actor))return
  let actor
  for(const a of group.members)if(armed(a)&&!a.reload&&(!actor||dist2(a.p,site.p)<dist2(actor.p,site.p)))actor=a
  group.lockup=actor?{actor,until:g.time+6}:null
}

function closeDoor(g,group,site,a){
  a.patrol=null
  const f=site.door,d=dist2(a.p,f.p)
  if(d<.83**2||d>1.54**2||Math.abs(a.y-site.y)>.42||g.space.cast(a.p,a.y+1.19,f.p,site.y+1.19,.055,f)<.99){
    order(a,'return',threshold(g,group,site,a),1.87)
    return
  }
  order(a,'guard',null,0,site)
  group.lockup.ready??=g.time+.24
  if(group.lockup.ready<=g.time&&dot(facing(a.yaw),unit(sub(f.p,a.p)))>.88&&
    dist2(g.p,f.p)>=.81**2&&!passageObstructed(g,f))useDoor(g,f,group.id)
}

export function decide(g,group,site,a,t,intruder){
  a.crouched=false
  if(group.phase!=='idle')a.patrol=null
  const escape=!crawling(a)&&(a.escape||g.effects.flying.length||g.coopWorld?.throws?.length)&&evade(g,group,a)
  if(escape){
    a.crouched=!escape.goal&&!(a.missing&legs)
    const threat=intruder||(group.phase==='hostile'&&t)
    if(escape.sheltered&&armed(a)&&threat){
      order(a,a.reload?'reload':'aim',null,0,threat)
      return !a.reload&&sight(g,a,threat)&&freeShot(group,a,threat)
    }
    a.delay=Math.max(a.delay,.38)
    a.patrol=null
    order(a,'retreat',escape.goal,4.43)
    return
  }
  if(!armed(a)){
    if(!a.refuge)a.refuge=patrolPoint(g,group,site,a)||home(a,site)
    order(a,'retreat',crawling(a)?null:a.refuge,2.85)
    return
  }
  const hostile=group.phase==='hostile'
  const index=group.scouts?.indexOf(a)??-1
  const target=intruder||(hostile?t:null)
  const relief=group.relief
  if(relief?.scout===a&&away(a,site)){
    // Do not finish a standing reload in biting range. Backpedal with
    // the sights up, or run for the door while changing magazines.
    const face=!a.reload&&intruder
    a.patrol=null
    order(a,a.reload?'reload':face?'aim':'return',home(a,site),face?2.76:3.94,face)
    return face&&sight(g,a,face)&&freeShot(group,a,face)
  }
  if(a.reload||a.pinnedUntil>g.time||a.hitAt!=null&&g.time-a.hitAt<.97&&hostile){
    cover(g,group,site,a,target,index<0)
    return
  }
  a.ducking=false
  if(target)return engage(g,group,site,a,target,index)
  if(t){challenge(g,group,site,a,t);return}
  if(relief?.cover===a){
    a.patrol=null
    order(a,'guard',relief.goal,3.46,relief.point)
    return
  }
  if(group.phase==='idle'){
    if(group.lockup?.actor===a)closeDoor(g,group,site,a)
    else watch(g,group,site,a)
    return
  }
  if(index>=0&&group.trail){follow(g,group,a,group.trail,index,hostile);return}
  order(a,'guard',away(a,site)?home(a,site):null,2.37,group.trail||site)
}

export function moveGuard(g,group,site,a,dt){
  a.speed=0
  if(a.hp<=0||a.stun)return
  const speed=a.pace*stride(a)
  if(a.goal&&speed>0){
    guideRaider(g,group,site,a,a.goal,dt,speed)
    if(a.speed>.1){
      if(!a.track)a.look=a.moveYaw
      raiderStep(g,a)
    }
  }
  if(a.look!=null){
    const angle=dt*(a.state==='guard'?2.34:5.5)
    a.yaw+=clamp(turn(a.yaw,a.look),-angle,angle)
  }
}
