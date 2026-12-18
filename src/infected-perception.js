import {add,dir,dist2,hash,roll,TAU} from './geo.js'

// A shout, impact or footstep stays where it happened. Keep a short local
// history so a second, faint noise cannot erase a shot for distant listeners.
// Only the resulting points and timers ever enter an actor's save record.
export class Soundscape{
  events=[]
  nextStep=0
  emit(g,p,radius,seconds,decoy,y=g.y){
    // An impact above head height can still be below the station ceiling.
    // Route to the floor under the cue without borrowing the street above.
    const deck=g.space.metro?.(p,y,true),metro=!!deck
    if(deck)y=deck.y
    const event={p:p.slice(),radius,until:g.time+seconds,at:g.time,decoy,metro,y}
    const sounds=this.events
    if(sounds.length===8){
      let index=0,lowest=Infinity
      for(let i=0;i<sounds.length;i++){
        const s=sounds[i],value=s.until<=g.time?0:s.decoy?Infinity:s.radius*(s.until-g.time)
        if(value<lowest){lowest=value;index=i}
      }
      sounds.splice(index,1)
    }
    sounds.push(event)
    return event
  }
  sample(g){
    // Use simulation time, independent of the rendered foot IK, audio
    // volume and frame rate. Footwear, stealth and engine noise set reach.
    const list=this.events
    for(let i=list.length-1;i>=0;i--)if(list[i].until<=g.time)list.splice(i,1)
    if(g.time>=this.nextStep&&g.volume>1.4&&!g.air&&!g.flight){
      const delay=g.driving?.35:g.sprint?.28:.46
      this.step={p:g.p.slice(),radius:g.volume,at:g.time,until:g.time+Math.max(.74,delay),y:g.y,
        metro:!!g.space.metro?.(g.p,g.y),motion:true}
      this.nextStep=g.time+delay
    }
    if(this.step?.until<=g.time)this.step=null
  }
}

export function listen(g,z,ground,sounds,step){
  let best=0,heard
  const probe={}
  // The last equally strong cue wins. Start there so a sound that cannot
  // beat it even with a clear line needs no collision sweep. At a busy
  // interchange one listener can hear hundreds of overlapping reports.
  for(let i=sounds.length+(step?1:0)-1;i>=0;i--){
    const e=sounds[i]||step
    if(e.until<=g.time||!!e.metro!==!!z.metro||z.see&&!e.decoy)continue
    const priority=e.decoy?10:0,age=1+(g.time-e.at)*.37
    if(priority+8/age<=best)continue
    const dy=ground-e.y,d2=dist2(z.p,e.p)+dy*dy*2.25
    if(d2>=e.radius**2)continue
    const falloff=4+Math.sqrt(d2)
    let score=priority+Math.min(8,e.radius/falloff)/age
    if(score<=best)continue
    // A wall cuts the range, particularly for light footfalls. A siren
    // or a blast still carries up a stairwell or through a closed door.
    const reach=e.radius*(e.motion?.48:.64)
    if(reach<8*falloff&&g.space.cast(z.p,ground+1.2,e.p,e.y+.91,.035,g.driving,true,false,null,null,probe)<.999){
      if(d2>=reach*reach)continue
      score=priority+Math.min(8,reach/falloff)/age
    }
    if(score>best){best=score;heard=e}
  }
  return heard
}

export function remember(z,p,y,seconds,decoy=false){
  z.memory=p.slice();z.memoryY=y;z.decoy=decoy
  z.alert=Math.max(z.alert,seconds)
  z.search=z.searchUntil=undefined
}

// Sample a few short, clear sweeps around the last clue. The player is
// deliberately absent from this calculation. Do not walk off a platform
// or choose an unreachable point on the opposite side of a partition.
export function searchNearby(g,z,ground){
  if(!z.search&&dist2(z.p,z.memory)>.96**2)return
  if(Math.abs(ground-z.memoryY)>1.34)return
  if(z.searchUntil>g.time)return
  const seed=hash(z.id,Math.floor(g.time*3))
  z.searchUntil=g.time+1.45+1.3*roll(seed,6)
  z.search=z.p.slice()
  for(let i=0;i<6;i++){
    const p=add(z.memory,dir(TAU*roll(seed,i)),1.8+3.1*roll(seed,i+7))
    if(dist2(p,z.p)<1.2||!g.space.get(p)||g.space.cast(z.p,ground+.84,p,ground+.84,.32)<.999)continue
    if(z.metro?!g.space.metro(p,ground):g.space.water(p))continue
    z.search=p
    break
  }
}
