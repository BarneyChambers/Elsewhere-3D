import {add,dist,dist2,hash,lerp,roll,segDist2,sub,unit} from './geo.js'
import {footSurface,stepReach} from './action-noise.js'
import {motorReach} from './vehicle-noise.js'
import {NIGHT_AGGRESSION,nightWatch} from './night-watch.js'

// The host and each dedicated seat publish just one motor. At road speed
// a new sample can leave the car before the previous one reaches a house.
// Keep that short flight in the simulation only, outside the event budget,
// saved observations and private-room packets.
const motors=new WeakMap(),soundSpeed=343,arrivalWindow=.3
// Remember which reports had already left a speaker when it came into
// view. Keep only a sequence number, never a reference to a live actor
// on a listener, event, or shared checkpoint.
const speakers=new WeakMap(),reports=new WeakMap()
export function emittedReport(e,source,height,ground){
  e.propagates=true
  if(height!=null)e.height=height
  if(ground!=null)e.ground=ground
  if(source){
    let speaker=speakers.get(source)
    if(!speaker)speakers.set(source,speaker={order:0})
    reports.set(e,{speaker,order:++speaker.order})
  }
  return e
}
function motorSample(e,old){
  const same=old?.vehicle===e.vehicle&&old.seat===e.seat&&old.at<=e.at
  const path=same&&motors.get(old)||[]
  // Allow a listener tick after even the longest night crossing. Private
  // samples are rate limited to one per 80 ms, local ones to one per 140.
  e.until=Math.max(e.until,e.at+e.radius*NIGHT_AGGRESSION/soundSpeed+arrivalWindow)
  while(path.length&&(path.length>=16||path[0].until<=e.at))path.shift()
  path.push(e)
  motors.delete(old)
  motors.set(e,path)
}

// Only the latest arrival can supply a bearing. A wave masked by a wall
// or overtaken by a direct sighting cannot play back in reverse order.
function arrival(e,z,ground,time,ear){
  const path=motors.get(e)
  if(!path)return e
  for(let i=path.length-1;i>=0;i--){
    const s=path[i]
    if(ear.seen===s.vehicle&&s.at<=ear.seenAt||ear.source?.vehicle===s.vehicle&&s.at<ear.source.at)return
    const age=time-s.at,d2=dist2(z.p,s.p)+(ground-s.y)**2
    if(age<0||d2>(age*soundSpeed)**2)continue
    // A distant crossing can still be in flight after it passed a
    // newly streamed neighbour. Keep only a short local catch-up window.
    if(s.until<=time||age>arrivalWindow&&d2<((age-arrivalWindow)*soundSpeed)**2)return
    return s
  }
}

// Schedule the next ear check at the wavefront when it arrives before
// the regular staggered listener tick. This never advances the clock for
// vision. A continuing alarm can still be heard after a door opens.
function arrived(e,range,ground,time,ear){
  if(e.resumed)return true
  if(!e.decoy){
    const report=ear.confirmed&&reports.get(e)
    if(report&&ear.confirmed.get(report.speaker)>=report.order||
      e.vehicle&&ear.source?.vehicle===e.vehicle&&ear.source.at>e.at){
      ear.spent.add(e)
      return false
    }
  }
  const rise=ground+1.2-(e.height??e.y+.91)
  const d2=range+rise*rise,age=time-e.at
  if(age<0||d2>(age*soundSpeed)**2){
    // Wake for the start of a burst, then stay on the normal sampling
    // budget even when a belt feeds faster than the ear can keep up.
    if(!(ear.recent>time))ear.next=Math.min(ear.next,e.at+Math.sqrt(d2)/soundSpeed)
    return false
  }
  if(!e.decoy&&age>arrivalWindow&&d2<((age-arrivalWindow)*soundSpeed)**2){
    ear.spent.add(e)
    return false
  }
  ear.recent=time+arrivalWindow
  return true
}

// An acoustic event belongs to a place and a deck. In particular, the
// vehicle to ignore during the ray belongs to the source, not the seat
// currently simulating the listener.
export class Soundscape{
  events=[]
  nextStep=0
  emit(g,p,radius,seconds,decoy,y=g.y,vehicle){
    const deck=g.space.metro?.(p,y,true),metro=!!deck
    if(deck)y=deck.y
    const event={p:p.slice(),radius,until:g.time+seconds,at:g.time,decoy,metro,y}
    if(!decoy&&g.mode==='survival'&&!nightWatch(g)?.night)event.daylightImpulse=true
    if(vehicle)event.vehicle=vehicle
    else if(!decoy&&g.driving&&dist2(p,g.p)<2.5**2&&Math.abs(y-g.y)<2)event.vehicle=g.driving
    const sounds=this.events
    // A passing engine is one moving source, not a row of overlapping
    // stationary alarms. Expire the old sample in a shared room too.
    if(vehicle&&decoy)for(let i=sounds.length-1;i>=0;i--){
      const old=sounds[i]
      if(old.vehicle!==vehicle||!old.decoy)continue
      old.until=g.time
      sounds.splice(i,1)
    }
    if(sounds.length===8){
      let index=0,lowest=Infinity
      for(let i=0;i<sounds.length;i++){
        const s=sounds[i],value=s.until<=g.time?0:s.decoy?Infinity:s.radius*(s.until-g.time)
        if(value<lowest){lowest=value;index=i}
      }
      // Include the newcomer in the same comparison. A faint tap
      // cannot evict a gunshot when alarms fill the other slots.
      if(!decoy&&lowest>radius*seconds)return event
      sounds.splice(index,1)
    }
    sounds.push(event)
    return event
  }
  contact(g,p,y,radius,delay,vehicle,sheltered){
    const deck=g.space.metro?.(p,y),old=this.step
    this.step={p:p.slice(),radius,at:g.time,until:g.time+.74,y:deck?.y??y,vehicle,
      metro:!!deck,motion:true,sheltered:!!sheltered,seat:g.seatId}
    // Keep the real source height for propagation. Investigate the
    // ground beneath a passing aircraft, never a point in mid-air.
    if(g.pilot?.airborne&&vehicle===g.pilot.id)this.step.ground=g.space.height(p)
    if(vehicle)motorSample(this.step,old)
    this.nextStep=g.time+delay
  }
  // Local companions and a private visitor share the normal event
  // budget. Do not leave a breadcrumb trail of engines behind a peer
  // or relay an accepted guest sound back as our own.
  otherStep(g,p,y,radius,vehicle,sheltered,ally=false){
    const key=ally?'ally':'visitorStep',old=this[key]
    if(old){
      const i=this.events.indexOf(old)
      if(i<0||!vehicle||vehicle!==old.vehicle)old.until=g.time
      if(i>=0)this.events.splice(i,1)
    }
    if(ally&&this.events.length>=6)return
    const e=this[key]=this.emit(g,p,radius,.74,false,y,vehicle)
    e.motion=e.world=true
    e.vehicle=vehicle
    e.seat=ally?'partner/'+(g.seatId||'local'):'visitor'
    e.sheltered=!!sheltered
    if(vehicle)motorSample(e,old?.until>g.time?old:null)
    return e
  }
  sample(g){
    const list=this.events
    for(let i=list.length-1;i>=0;i--)if(list[i].until<=g.time)list.splice(i,1)
    if(this.step?.until<=g.time)this.step=null
    if(g.dead||g.air||g.flight||g.passenger||g.helmSeat>0||g.vault||g.descent||g.swimming||g.board?.pickup||
      g.seat&&g.seat.phase!=='approach')return
    // Simulation time, independent of audio settings and rendered foot
    // IK. At road speed avoid gaps larger than a few car lengths. Starting
    // the engine must not have to wait for the last walking stride.
    const vehicle=g.driving||g.helm?.id||g.pilot?.id
    if(g.time<this.nextStep&&(!vehicle||this.step?.vehicle===vehicle))return
    if(vehicle){
      const delay=Math.min(.35,Math.max(.14,7/(g.speed||1)))
      const radius=motorReach(g)
      if(radius>1.4)this.contact(g,g.p,g.y,radius,delay,vehicle)
    }else if(g.volume>0&&(g.speed>=.15||g.volume>1.4)){
      // A direct radius supplied without a walking speed is already
      // calibrated. Even a trained, shod creep has a close-range sound.
      const surface=g.speed>=.15&&footSurface(g)
      this.contact(g,g.p,g.y,surface?stepReach(g.volume,surface):g.volume,g.sprint?.28:.46,
        null,surface?surface.covered:g.room)
    }
  }
}

// A soft sound can arrive through a doorway or around a free wall end.
// Check both sides of each nearby opening. A short blocked bend must not
// mask a clear one or point a listener through a second partition.
function aroundOpening(space,z,ground,e,hit,probe,d,reach){
  if(d>=reach||d>18||Math.abs(ground-e.y)>1.34)return 0
  const near=lerp(z.p,e.p,hit)
  let best=reach,via
  const consider=(p,y)=>{
    const path=dist(z.p,p)+dist(p,e.p)
    if(path>=best||space.cast(z.p,ground+1.2,p,y+1.1,.035,e.vehicle,true)<.999||
       space.cast(p,y+1.1,e.p,e.height??e.y+.91,.035,e.vehicle,true)<.999)return
    via=p;best=path
  }
  if(space.open?.size&&space.nearby)for(const f of space.nearby(near,'doors',2.65)){
    if(!space.open.has(f.id)||space.blocked.has(f.id)||!Number.isFinite(f.y)||Math.abs(f.y-ground)>1.04)continue
    if(dist2(near,f.p)<=2.65**2)consider(f.p,f.y)
  }
  if(!via&&probe.nearest){
    const w=probe.wall
    if(!w.door&&!w.glazing&&w.h>=1.2){
      const edge=dist2(near,w.a)<dist2(near,w.b)?w.a:w.b
      if(dist2(near,edge)<2.36**2){
        const dir=unit(sub(edge,edge===w.a?w.b:w.a))
        consider(add(edge,dir,w.r+.45),ground)
      }
    }
  }
  if(!via)return 0
  probe.via=via
  return reach-(best-d)
}

const secondPartition=(e,soft)=>soft?.61:e.motion?.68:(e.propagates||e.lure)?.78:1
const atLeaf=(e,wall)=>!e.motion&&wall?.door&&segDist2(e.p,wall.a,wall.b)<(wall.r+.04)**2
// A brief impact made in daylight cannot travel farther because the
// listener arrived after dusk. A ringing alarm is still sounding.
const sensitivity=(e,hearing)=>hearing>1&&e.daylightImpulse&&!e.motion&&!e.decoy?1:hearing

// Check the real pane opening, including planks and repairs. A closed
// pane passes more sound than masonry. Breaking it opens the acoustic
// path, even though an actor still needs a climb to pass the sill.
function transmission(g,z,ground,e,radius,d,probe,soft){
  const space=g.space,height=e.height??e.y+.91
  probe.nearest=!!e.motion&&!e.vehicle&&g.mode==='survival'&&!z.force
  const panes=g.brokenPanes?(probe.panes??=[]):false
  if(panes)panes.length=0
  let hit=space.cast(z.p,ground+1.2,e.p,height,.035,e.vehicle,true,panes,null,null,probe)
  const wall=probe.wall
  // Slamming the door is audible on both sides of its own leaf. Another
  // intervening wall must still muffle it.
  if(hit<.999&&atLeaf(e,wall)){
    if(panes)panes.length=0
    hit=space.cast(z.p,ground+1.2,e.p,height,.035,e.vehicle,true,panes,null,null,{skip:wall})
    if(hit<.999)return radius*.64
  }
  if(hit>=.999){
    let first
    if(panes)for(const pane of panes)if(!g.brokenPanes[pane.id]){
      if(first&&first!==pane.id)return radius*(soft?.58:.72)
      first=pane.id
    }
    return first?radius*(soft?.73:.85):radius
  }
  // A soft tread behind masonry has a bearing but no reliable range.
  // Approach the face that carried the sound. A bend through a real open
  // doorway below may replace this point. Keep the source event immutable.
  if(e.motion&&!e.vehicle&&wall&&!wall.door&&!wall.glazing&&!wall.entity&&
    Math.abs(ground-e.y)<1.05&&g.mode==='survival'&&!z.force){
    probe.via=lerp(z.p,e.p,Math.max(0,hit-.51/Math.max(.01,dist(z.p,e.p))))
  }
  const through=radius*(e.motion?.48:.64)
  if(!wall||wall.entity||secondPartition(e,soft)===1)return through
  if(soft&&(probe.nearest||d>=through)){
    const bend=aroundOpening(space,z,ground,e,hit,probe,d,radius*.91)
    if(bend>d)return Math.max(bend,through)
  }
  if(d>=through)return through
  // Loud reports still cross two walls better than an engine or a
  // footfall. Two pieces meeting at one jamb count as one obstruction.
  const next={skip:wall}
  const hit2=space.cast(z.p,ground+1.2,e.p,height,.035,e.vehicle,true,true,null,null,next)
  if(hit2<.999&&Math.abs(hit2-hit)*d>.23&&!atLeaf(e,next.wall))return through*secondPartition(e,soft)
  return through
}

// A voice has a location. It carries no description, heading, seat or
// destination. Only a listener's own eyes can turn this call into sight.
export function hearsCall(g,z,caller,reach){
  const ground=z.floorY??g.space.height(z.p)
  const d2=dist2(z.p,caller.p)+(ground-caller.y)**2*2.25
  if(d2>reach**2)return false
  const d=Math.sqrt(d2)
  return transmission(g,z,ground,caller,reach,d,{},true)>d
}

export function listen(g,z,ground,sounds,step,hearing=1,ear){
  let best=0,heard
  const probe={}
  const watching=ear?ear.watching:z.see
  // Engines in two seats seldom pulse on the same tick. Compare a new
  // one to the last arrival, even in the short gap between pulses. A
  // marginal lead cannot turn a listener back and forth across a road.
  const current=ear?.source
  const hold=current?.motion&&current.vehicle&&activeSound(z,g.time)?
    ear.strength*1.16/(1+Math.max(0,g.time-ear.heardAt-.22)*1.25):0
  // The last equally strong cue wins. A sound that cannot beat it even
  // with a clear line needs no collision sweep. A busy dedicated room
  // can hold hundreds of overlapping reports.
  for(let i=sounds.length+(step?1:0)-1;i>=0;i--){
    let e=sounds[i]||step
    if(ear&&e.motion&&e.vehicle){
      e=arrival(e,z,ground,g.time,ear)
      if(!e)continue
    }
    if(e.until<=g.time||e.at>g.time+.000001||!!e.metro!==!!z.metro)continue
    let range
    if(ear){
      // The history spans several staggered samples. Hear each impulse
      // once, including ones masked by a louder event or by direct sight.
      // A ringing alarm is still checked on subsequent sight samples.
      if(!e.decoy&&ear.spent.has(e))continue
      if(e.propagates||e.lure){
        range=dist2(z.p,e.p)
        if(range>=(e.radius*sensitivity(e,hearing))**2){ear.spent.add(e);continue}
        if(!arrived(e,range,ground,g.time,ear))continue
      }
      ear.spent.add(e)
    }
    // Breaking through a barrier can attract bystanders. The infected
    // doing the breaking already has a destination beyond that barrier.
    if(e.instigator&&e.instigator===z.id||watching&&!e.decoy)continue
    const priority=e.decoy?10:0,age=1+Math.max(0,g.time-e.at)*.37
    if(priority+8/age<=best)continue
    const dy=e.height==null?ground-e.y:ground+1.2-e.height,d2=(range??dist2(z.p,e.p))+dy*dy*2.25
    const rain=e.motion&&!e.vehicle&&!e.metro&&!e.sheltered&&g.rain>.5?1-(g.rain-.5)*.48:1
    const radius=e.radius*sensitivity(e,hearing)*rain
    if(d2>=radius**2)continue
    const d=Math.sqrt(d2),falloff=4+d
    let score=priority+Math.min(8,radius/falloff)/age
    if(score<=best)continue
    const soft=e.motion&&!e.vehicle||e.radius<28
    const minimum=radius*(e.motion?.48:.64)*secondPartition(e,soft)
    const competing=hold&&e.motion&&e.vehicle&&(e.vehicle!==current.vehicle||e.seat!==current.seat)
    // A lone motor or lure inside even its muffled radius can be heard
    // unconditionally. Footfalls still need the direction of the opening.
    const certain=ear&&!competing&&(e.decoy||e.motion&&e.vehicle)&&sounds.length+!!step===1&&d2<minimum*minimum&&
      (!activeSound(z,g.time)||ear.source.decoy||ear.source.motion)
    probe.via=undefined
    if(!certain&&minimum<8*falloff){
      const reach=transmission(g,z,ground,e,radius,d,probe,soft)
      if(d2>=reach*reach)continue
      score=priority+Math.min(8,reach/falloff)/age
    }
    if(competing&&score<hold)continue
    if(score>best){
      best=score;heard=e
      if(ear)ear.via=probe.via
    }
  }
  if(ear)ear.score=best
  return heard
}

// Listener clocks are separate from the staggered eye checks. A short
// sound near a distant guard must not disappear because the player is
// far away. Only a resulting point, posture and deadline enter a save.
const ears=new WeakMap()
function listener(z,time){
  let ear=ears.get(z)
  if(!ear||time<ear.at){
    const delay=roll(hash(z.id),105)
    ear={at:time,next:time+.092*delay,interval:.098+.046*delay,spent:new WeakSet()}
    ears.set(z,ear)
  }
  return ear
}
export function dueToListen(g,z,sounds,step,aggression,ground){
  const ear=listener(z,g.time)
  if(g.time<ear.next)return false
  ear.next=g.time+ear.interval
  // Something may have opened between us and a sustained alarm. Retry
  // even when the quieter listener is far from every survivor.
  const retry=ear.repeat<=g.time||ear.nav!==g.navVersion||ear.glass!==g.glassVersion
  for(let i=sounds.length+(step?1:0)-1;i>=0;i--){
    let e=sounds[i]||step
    if(e.motion&&e.vehicle){
      e=arrival(e,z,ground,g.time,ear)
      if(!e)continue
    }
    if(e.until<=g.time||e.at>g.time+.000001||!!e.metro!==!!z.metro||!(retry&&e.decoy)&&ear.spent.has(e))continue
    // Out-of-range sounds cannot change the cadence of sight checks.
    const range=dist2(z.p,e.p)
    if(range<(e.radius*sensitivity(e,aggression))**2){
      if(!e.propagates&&!e.lure||arrived(e,range,ground,g.time,ear))return true
      continue
    }
    ear.spent.add(e)
  }
  return false
}
export function hearingEvidence(z){
  const ear=ears.get(z)
  if(!ear?.source||ear.memory!==z.memory)return
  const e=ear.source
  const kind=e.vehicle&&(e.decoy||e.motion)?'engine':e.decoy?'lure':e.motion?'step':'report'
  return {kind,at:e.at,radius:e.radius,p:ear.memory.slice(),y:e.height??e.y}
}
export function activeSound(z,time){
  const ear=ears.get(z)
  const e=ear?.source
  return e&&ear.memory===z.memory&&(e.motion&&e.vehicle?ear.heardAt+.62:e.until)>time
}
export function hearClue(g,z,ground,sounds,step,aggression,watching){
  if(!sounds.length&&!step)return
  const ear=listener(z,g.time)
  ear.at=g.time
  ear.next=g.time+ear.interval
  ear.repeat=g.time+.34
  ear.nav=g.navVersion;ear.glass=g.glassVersion
  ear.watching=watching
  const cue=listen(g,z,ground,sounds,step,aggression,ear)
  if(!cue)return
  // A much weaker sound in the next sample cannot erase the crash.
  // Allow a moving source to recede, and never let an old step or shot
  // overwrite a newer observation once the stronger event has expired.
  if(!cue.decoy&&activeSound(z,g.time)&&!ear.source.decoy){
    const old=ear.source
    const continuing=cue.motion&&old.motion&&cue.vehicle===old.vehicle&&cue.seat===old.seat
    const age=Math.max(0,g.time-old.at)
    const strength=ear.strength*(old.motion?.52:1)/(1+age*1.8)
    if(!continuing&&ear.score<strength)return
  }
  return cue
}
// One loud passing step can take longer than a quiet walk to reach.
// Give a listener enough time to cross a street and look around, but
// never let a receding engine lead a pursuit indefinitely in silence.
export function listeningTime(z,cue,p=cue.p){
  if(cue.decoy)return 5.8
  if(!cue.motion)return Math.min(13,5+cue.radius*.09)
  const walk=dist(z.p,p)/Math.max(1.6,z.pace)
  return Math.min(8.4,Math.max(4.2,walk+1.8))
}
export function soundBearing(z,cue){
  return ears.get(z).via||cue.p
}
// Infer a short continuation from three successive footfalls. Two steps
// from separate seats, a single tap around a corner or a moving engine
// can never supply a runner's heading. No live velocity is consulted.
export function heardStride(z,cue){
  const ear=ears.get(z),last=ear.source,prior=ear.stride
  ear.stride=undefined
  if(!cue.motion||cue.vehicle||ear.via||!last?.motion||last.vehicle||ear.bent||
    last.seat!==cue.seat||ear.memory!==z.memory||Math.abs(last.y-cue.y)>.57)return
  const dt=cue.at-last.at
  if(dt<.16||dt>.66)return
  const x=(cue.p[0]-ear.memory[0])/dt,y=(cue.p[1]-ear.memory[1])/dt
  const speed=Math.hypot(x,y)
  if(speed<1.55||speed>7.5)return
  ear.stride=[x,y]
  if(prior&&(prior[0]*x+prior[1]*y)>.77*speed*Math.hypot(...prior))return [x,y]
}
export function seenSource(z,subject,time){
  const speaker=speakers.get(subject),vehicle=subject.driving||subject.pilot?.id||subject.helm?.id
  if(!speaker&&!vehicle)return
  const ear=listener(z,time)
  if(speaker)(ear.confirmed??=new WeakMap()).set(speaker,speaker.order)
  if(!vehicle)return
  ear.seen=vehicle
  ear.seenAt=time
  ear.observation=z.memory
}
export function followsMotor(z,cue){
  // Alternating exhaust and turret reports come from one moving hull.
  // Keep the glance turning instead of planting again for every burst.
  if(!cue.vehicle||cue.decoy||!cue.motion&&!cue.propagates)return false
  const ear=ears.get(z)
  if(ear.seen===cue.vehicle&&ear.observation===z.memory&&ear.at-ear.seenAt<.74)return true
  const previous=ear.source
  return ear.memory===z.memory&&previous?.vehicle===cue.vehicle&&!previous.decoy&&
    (previous.motion||previous.propagates)&&previous.seat===cue.seat&&cue.at-previous.at<.74
}
export function heardPoint(z,cue){
  const ear=ears.get(z)
  ear.source=cue
  ear.bent=!!ear.via
  ear.heardAt=ear.at
  ear.strength=ear.score
  ear.memory=z.memory
}
