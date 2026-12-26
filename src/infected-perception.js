import {add,clamp,dir,dist2,dot,facing,hash,heading,lerp,roll,sub,TAU,turn,unit} from './geo.js'
import {heightOf} from './injury.js'
import {litSubject,lowProfile,withinRange} from './infected-attention.js'

export {Soundscape,listen} from './infected-hearing.js'

// Survival sight is directional outside arm's reach. A footfall behind a
// listener can turn its head, but the noise itself cannot confirm a face.
export function inView(g,z,t,d,aggression,following=t===g&&z.see&&!z.decoy){
  if(z.force&&t===g&&d<32)return true
  const sneak=lowProfile(g,t)
  const survival=g.mode==='survival'&&!z.force
  // A quiet approach from behind can reach the back of a coat. Only
  // near physical contact bypasses the facing check. Cover still wins.
  if(d<(survival?(sneak?.91:1.07):6))return true
  const light=litSubject(t)
  if(d>=43||t===g.partner&&!light&&d>=(sneak?7:17)*aggression)return false
  const cone=survival&&!light?(sneak?.22:-.15):-.23
  return dot(unit(sub(t.p,z.p)),facing(z.yaw))>cone&&withinRange(g,z,t,d,aggression,light,sneak,following)
}

// A blocked chest is usually a solid wall. Only spend a second ray if
// the top or an end of that obstruction could reveal a head or shoulder.
// Keep the sight ray on this side of actual glass and closed doors.
function silhouette(g,z,t,d,ground,aggression,following){
  if(!inView(g,z,t,d,aggression,following))return 0
  // A low approach can cross the forward cone. Directly overhead the
  // rotors are still audible, but the cabin is above the field of view.
  if(t.pilot?.airborne&&t.y-ground>Math.max(2.5,d*.7))return 0
  const low=lowProfile(g,t),eyes=ground+heightOf(z)+.1,chest=t.y+(low?.84:1.16)
  const probe=g.mode==='survival'&&!z.force&&d<20&&!t.driving&&!t.pilot?{nearest:true}:null
  const hit=g.space.cast(z.p,eyes,t.p,chest,.069,t.driving,false,false,null,null,probe)
  if(hit>=.999)return g.effects.obscured(z.p,t.p,t.y)?0:1
  const wall=probe?.wall
  if(!wall||wall.door||wall.glazing||g.effects.obscured(z.p,t.p,t.y))return 0
  const head=t.y+(low?1.04:1.61)
  if(wall.y+wall.h<Math.max(eyes,head)&&g.space.cast(z.p,eyes,t.p,head,.051)>=.999)return .48
  const dx=t.p[0]-z.p[0],dy=t.p[1]-z.p[1],length=Math.hypot(dx,dy)
  if(length<.6)return 0
  const ax=wall.a[0]-z.p[0],ay=wall.a[1]-z.p[1],bx=wall.b[0]-z.p[0],by=wall.b[1]-z.p[1]
  const a=(ay*dx-ax*dy)/length,b=(by*dx-bx*dy)/length
  const edge=Math.abs(a)<Math.abs(b)?a:b
  if(Math.abs(edge)>wall.r+.24)return 0
  const side=(a+b>0?-.19:.19)/length
  const shoulder=[t.p[0]-dy*side,t.p[1]+dx*side]
  return g.space.cast(z.p,eyes,shoulder,chest,.047)>=.999&&
    g.space.cast(t.p,chest,shoulder,chest,.037)>=.999?.34:0
}

export function companion(g){
  const a=g.partner
  return a?.joined&&a.health>0&&!a.ride&&!g.helm?.crew&&!g.pilot?.crew?a:null
}

// A dedicated simulator is chosen by distance. The nearest player may
// be behind a wall while another is exposed in the same street. Other
// seats still own all combat and boarding decisions at contact range.
export function subjectInSight(g,z,d,ground,aggression,party,prior,committed){
  const held=z.decoy?null:z.see?g:prior
  const exposure=(!committed||committed===g)&&!g.flight&&!g.dead&&silhouette(g,z,g,d,ground,aggression,held===g)
  let best=exposure?{subject:g,distance:d,exposure}:undefined
  if(committed===g)return best
  const ally=companion(g),guest=g.coopWorld?.visitor
  if(!ally&&!guest&&(!party||party.length<2))return best
  // A shoulder in the edge of a doorway shouldn't pull the gaze off
  // a clear chase. Drop this preference completely inside arm's reach.
  const cost=(t,range,portion)=>range+Math.max(0,range-1.55)*(.38*(1-portion)-(held===t?.19:0))
  let score=best?cost(g,d,exposure):Infinity
  function consider(t){
    if(committed&&committed!==t)return
    const range=dist2(z.p,t.p)+(ground-t.y)**2
    if(range>=43**2||range>=(held===t?score/.81:score)**2)return
    const distance=Math.sqrt(range)
    const sample=silhouette(g,z,t,distance,ground,aggression,held===t)
    if(!sample||!!z.metro!==!!g.space.metro?.(t.p,t.y))return
    const value=cost(t,distance,sample)
    if(value>=score)return
    best={subject:t,distance,exposure:sample};score=value
  }
  if(party)for(const peer of party){
    if(peer!==g&&!peer.dead&&!peer.passenger&&!peer.flight)consider(peer)
  }
  if(ally)consider(ally)
  if(guest&&g.coopWorld.shared.has(z.id)&&Math.abs(ground-guest.y)<1.08)consider(guest)
  return best
}

export function remember(z,p,y,seconds,decoy=false){
  z.memory=p.slice();z.memoryY=y;z.decoy=decoy
  z.alert=Math.max(z.alert,seconds)
  z.search=z.searchUntil=z.peek=undefined
  // A single observation cannot inherit an old trail.
  z.seenVelocity=z.observedAt=z.strideClue=z.doorClue=z.paneSight=undefined
}

// A blow can turn a distracted listener back around. The impulse
// gives a bearing but says nothing about where the attacker is now.
// Never substitute the camera position for a delayed projectile.
export function feelImpact(g,z){
  z.sight=0
  z.focus=z.notice=undefined
  if(z.see&&!z.decoy||z.flight||z.support||z.vault||z.descent||!z.push[0]&&!z.push[1])return
  const ground=z.floorY??g.space.height(z.p)
  const p=add(z.p,z.push,-1.14)
  const hit=g.space.cast(z.p,ground+.85,p,ground+.85,.285)
  const q=hit>=.999?p:lerp(z.p,p,Math.max(0,hit-.08))
  remember(z,q,ground,4)
}

// A quiet listener looks up before committing to a route. A second-hand
// warning turns them towards the caller first, even if the reported point
// is behind them. Never sample the unseen survivor's position here.
export function notice(z,source,kind){
  // A lure can catch someone mid-stride. Plant and look back once,
  // without restarting the glance for each pulse of the same sound.
  const redirect=kind==='redirect'
  if(redirect)z.notice=undefined
  if(z.force||!redirect&&z.speed>.8||z.attack>0||z.stagger>0||z.missing||z.flight||z.support||z.vault||z.descent||
     z.ingress||z.press||z.ragdoll)return
  const range=dist2(z.p,source)
  if(range<(kind==='sight'?2.6:kind==='sound'?.54:.2)**2)return
  const bearing=heading(sub(source,z.p)),arc=turn(z.yaw,bearing)
  if((redirect||kind==='sound'&&range<2.6**2)&&Math.abs(arc)<.58)return
  // The clue is already known. Negative age staggers the first visible
  // response, especially for neighbours who only heard the call.
  const key=hash(z.id),reflex=roll(key,73)
  const delay=kind==='call'?.082+.155*reflex:kind==='sound'?.094*reflex:.046*reflex
  const duration=Math.max(.08+Math.abs(arc)/5.8,(kind==='sight'?.235:.32)+.16*roll(key,72))
  z.notice={bearing,side:arc>0?1:-1,duration,age:-delay}
}

// Give the head a short lead over the shoulders. The first step loads
// gradually and waits for the feet to face the route around any obstacle.
export function orient(z,target,speed,dt){
  const n=z.notice
  n.age+=dt
  const launch=n.age-n.duration
  const remaining=turn(z.yaw,launch<0?n.bearing:target)
  const step=Math.min(dt,Math.max(0,n.age-.064))
  const limit=5.8*step
  const weight=launch<0?1-(launch/(launch-step))**2:1
  z.yaw+=clamp(remaining*weight,-limit,limit)
  if(launch<0)return 0
  const error=Math.abs(remaining)-limit
  if(launch>.72||launch>=.18&&error<=.39){
    z.notice=undefined
    return speed
  }
  const t=clamp(launch/.18)*clamp((1.03-error)/.64)
  return speed*t*t*(3-2*t)
}

// A clear end point can be across a track, in a stair opening, beyond a
// low cupboard or on a different floor. Check the entire stride at the
// last known elevation. A station is allowed below a river.
function sameFloor(space,z,y,p){
  const steps=Math.ceil(Math.sqrt(dist2(z.p,p))/.4)
  if(steps>26)return false
  for(let i=1;i<=steps;i++){
    const q=i===steps?p:lerp(z.p,p,i/steps)
    if(!space.get(q)||!z.metro&&space.water(q,y))return false
    const floor=z.metro?space.metro(q,y)?.y:space.ground(q,y)
    if(floor==null||Math.abs(floor-y)>.42||space.solid(q,floor,.29,1.6))return false
  }
  return true
}

export function searchNearby(g,z,ground){
  if(!z.search&&dist2(z.p,z.memory)>.96**2)return
  if(Math.abs(ground-z.memoryY)>1.34)return
  if(z.searchUntil>g.time)return
  const walking=!z.force&&g.mode==='survival'&&!z.missing
  if(walking&&(z.notice||z.ingress||z.support||z.stagger>0||z.attack>0||z.press))return
  const seed=hash(z.id,Math.floor(g.time*3))
  z.searchUntil=g.time+1.45+1.3*roll(seed,6)
  z.search=z.p.slice()
  for(let i=0;i<6;i++){
    const p=add(z.memory,dir(TAU*roll(seed,i)),1.8+3.1*roll(seed,i+7))
    if(dist2(p,z.p)<1.2||!g.space.get(p)||g.space.cast(z.p,ground+.84,p,ground+.84,.32)<.999)continue
    if(!sameFloor(g.space,z,ground,p))continue
    z.search=p
    if(walking){
      notice(z,p,'redirect')
      const turnTime=z.notice?z.notice.duration-z.notice.age:0
      z.searchUntil=g.time+turnTime+.36+Math.sqrt(dist2(z.p,p))/clamp(z.pursuit,.5,1.45)
    }
    break
  }
}
