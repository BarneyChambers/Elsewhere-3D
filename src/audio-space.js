import {closedRide} from './weather-cover.js'
import {footprint} from './coach/plan.js'
import {bikeType} from './cycles/catalogue.js'
import {classics} from './classics.js'
import {clamp,dist,dist2,lerp,right,facing,tile,SIZE} from './geo.js'
const engineNotes=[.972,1.035,.924,.874,...classics.map(v=>v.pitch)]

export const centre={gain:1,pan:0,cutoff:18000,distance:0,obstructed:false}

// A private visitor's validated alarm can outlast the throwing pose.
// Repeat one nearby alarm at a time, on the original deck. A periodic
// packet refresh must not restart the mixer's timer.
export function ringingLure(g){
  let own=g.lure?.until>g.time?g.lure:null
  const sounds=g.horde?.sounds,other=sounds?.visitorLure
  if(!own&&!other)return null
  const metro=!!g.space?.metro?.(g.p,g.y)
  if(own&&Number.isFinite(own.y)&&!!g.space?.metro?.(own.p,own.y,true)!==metro)own=null
  if(!other||other.until<=g.time||!sounds.events.includes(other))return own
  if(metro!==other.metro)return own
  if(!own||dist2(g.p,other.p)+(g.y-other.y)**2<dist2(g.p,own.p)+(g.y-own.y)**2)return other
  return own
}

// Test just the nearest plausible open door on this wall. A bend costs
// two short rays. Do not trace reflections from door to door.
function aroundDoor(g,p,ear,source,hit,d,owner){
  const s=g.space
  if(!s.open?.size||!s.nearby||d>18||Math.abs(ear-source)>1.54)return
  let best=d+3.4,door
  for(const f of s.nearby(lerp(g.p,p,hit),'doors',2.65)){
    if(!s.open.has(f.id)||s.blocked?.has(f.id)||!(Math.abs(g.y-f.y)<1.04))continue
    const path=dist(g.p,f.p)+dist(f.p,p)
    if(path<best){best=path;door=f}
  }
  if(!door)return
  const y=door.y+1.21,ride=g.driving||g.passenger
  if(s.cast(g.p,ear,door.p,y,.018,ride,true,false,owner)<.998||
     s.cast(door.p,y,p,source,.018,ride,true,false,owner)<.998)return false
  return .69/(1+.14*Math.max(0,best-d))
}

export function spatial(g,p,sourceY,critical=false,wallContact=false,owner){
  if(!g?.p||!p)return centre
  const px=p[0]-g.p[0],pz=p[1]-g.p[1],horizontal=Math.hypot(px,pz)
  const height=Number.isFinite(sourceY)?sourceY-g.y-(wallContact?1.21:0):0
  const distance=Math.hypot(horizontal,height)
  if(distance<.08)return centre
  const yaw=g.camYaw,look=facing(yaw),dx=px/(horizontal||1),dz=pz/(horizontal||1)
  const behind=clamp(-dx*look[0]-dz*look[1])
  const offset=clamp((px*Math.cos(yaw)+pz*Math.sin(yaw))/Math.max(1.32,horizontal),-1,1)
  const vertical=Math.abs(height)>1.96&&Math.abs(height)>.34*horizontal
  let transmission=1,muffle=Infinity
  // Trace the listener's end even for distant reports. Limiting the
  // swept length avoids both a map-wide ray and a gain jump at its end.
  if(distance>.36&&g.space?.cast){
    const ear=g.y+(g.crouch?.95:1.51),source=g.y+height+1.21
    const span=Math.min(1,54/distance),q=span<1?lerp(g.p,p,span):p,y=ear+(source-ear)*span
    const end=wallContact&&span===1?1-.164/Math.max(.36,horizontal):.999
    const panes=[],probe=wallContact?null:{},ride=g.driving||g.passenger
    const cut=g.space.cast(g.p,ear,q,y,.018,ride,true,panes,owner,null,probe)
    if(cut<end){
      transmission=.376;muffle=vertical?785:1190
      // A tap on a frame reaches the room. For other sounds count a
      // second partition, or check one short path around the first.
      const wall=probe?.wall
      if(wall&&!wall.entity){
        const bend=aroundDoor(g,p,ear,source,cut,distance,owner)
        if(bend){transmission=bend;muffle=2260}
        else if(bend===undefined&&g.space.cast(g.p,ear,q,y,.018,ride,true,true,owner,null,{skip:wall})<end){
          transmission=.192;muffle=vertical?550:712
        }
      }
    }else{
      let window
      for(const h of panes)if(h.t<end&&!g.brokenPanes?.[h.id]){
        if(window&&window!==h.id){transmission=.461;muffle=1650;break}
        window=h.id
        transmission=.674;muffle=2680
      }
    }
  }
  const cab=distance>.62&&insideCab(g)?clamp((distance-.62)/1.13):0
  let cutoff=17200/(1+.054*Math.max(0,distance-3)+2.2*behind)
  if(cab)cutoff=Math.min(cutoff,17200/(1+6.23*cab))
  if(vertical)cutoff=Math.min(cutoff,height>0?2870:1540)
  cutoff=Math.min(cutoff,muffle)
  if(critical){cutoff=Math.max(cutoff,2540);transmission=Math.max(transmission,.76)}
  const attenuation=1/(1+Math.max(0,distance-1.7)*.174)
  const gain=attenuation*transmission*(1-.33*cab)*(1-.108*behind)
  return {distance,obstructed:transmission<1,transmission,pan:offset*(.316+.541*transmission),cutoff,gain}
}

// A distant bell and a bird need stable direction as the camera turns,
// without per-voice collision rays or the falloff of arm's-length foley.
export function distant(g,p){
  const dx=p[0]-g.p[0],dz=p[1]-g.p[1],distance=Math.hypot(dx,dz)
  const pan=(dx*Math.cos(g.camYaw)+dz*Math.sin(g.camYaw))/Math.max(3,distance)
  const cover=g.room?.32:insideCab(g)?.42:1
  return {distance,pan:pan*.80,cutoff:cover<1?2010:14200/(1+distance*.019),
    gain:cover/(1+.019*Math.max(0,distance-12)),obstructed:cover<1}
}

export const sourceFloor=(g,a)=>a.floorY??a.y??g.space?.height?.(a.p)??g.y
function consider(slot,z,d){
  if(d<slot.d){
    slot.other=slot.z;slot.next=slot.d
    slot.z=z;slot.d=d
  }else if(d<slot.next){slot.other=z;slot.next=d}
}

// Two candidates per flank plus two for ground contact. Only the
// shortlist needs wall tests, even with a full 250-infected crowd.
export function closestThreats(g){
  const west={d:900,next:900},east={d:900,next:900},feet={d:256,next:256}
  let closest,near=Infinity,within=0,count=0,dx=0,dz=0
  const axis=right(g.camYaw)
  const underground=!!g.space?.metro?.(g.p,g.y)
  const street=g.space?.height?.(g.p)??g.y
  for(const z of g.enemies||[]){
    if(z.hp<=0||z.ragdoll||!(z.alert>0||z.attack>0)||!!z.metro!==underground)continue
    const dy=(z.floorY??z.y??street)-g.y
    const distance=dist2(g.p,z.p)+dy*dy*2.25
    if(distance>=54**2)continue
    if(distance<near){closest=z;near=distance}
    within++
    const x=z.p[0]-g.p[0],v=z.p[1]-g.p[1]
    dx+=x/(distance+16);dz+=v/(distance+16)
    if(distance>=30**2)continue
    count++
    if(z.speed>.64&&distance<256)consider(feet,z,distance)
    consider(axis[0]*x+axis[1]*v<0?west:east,z,distance)
  }
  const pan=(axis[0]*dx+axis[1]*dz)/Math.max(Math.hypot(dx,dz),within*.03,.05)
  const paths=new Map()
  const path=z=>{
    let r=paths.get(z)
    if(!r){r=spatial(g,z.p,sourceFloor(g,z));paths.set(z,r)}
    return r
  }
  const choose=({z,other})=>other&&path(z).obstructed&&path(other).gain>path(z).gain?other:z
  const left=choose(west),rightActor=choose(east),moving=choose(feet)
  if(left||rightActor)closest=!left||rightActor&&path(rightActor).gain>path(left).gain?rightActor:left
  return {left,right:rightActor,moving,count,within,closest,distance:Math.sqrt(near),pan,
    contact:moving&&path(moving),nearest:closest&&path(closest)}
}

// Probe a small compass rose only when the streaming tile has a shoreline.
// Cardinal probes plus diagonals avoid swapping channels at road crossings.
export function shore(g){
  if(g.swimming)return {p:g.p,gain:1}
  if(!g.space?.get)return null
  const local=g.space.get(g.p)
  if(!local?.shore){
    // Water can be just over a 128 m stream boundary. Restrict the extra
    // probes to tiles within earshot of that boundary.
    let nearby=false
    for(let i=tile(g.p[0]-20);i<=tile(g.p[0]+20);i++)
      for(let j=tile(g.p[1]-20);j<=tile(g.p[1]+20);j++)
        if(g.space.get([i*SIZE,j*SIZE])?.shore)nearby=true
    if(!nearby)return null
  }
  for(const range of [3.1,9.3,19.8]){
    let dx=0,dz=0,count=0
    for(let i=0;i<8;i++){
      const a=i*Math.PI/4,x=Math.cos(a)*range,z=Math.sin(a)*range
      if(g.space.water([g.p[0]+x,g.p[1]+z])){count++;dx+=x;dz+=z}
    }
    if(count)return {p:[g.p[0]+dx/count,g.p[1]+dz/count],gain:1/(1+range*.093)}
  }
  return null
}

export function hearth(g){
  let best=17**2,fire=null
  for(const f of g.structures||[]){
    if(f.type!=='fire'||f.until<=g.clock)continue
    const d=dist2(g.p,f.p)
    if(d<best){best=d;fire=f}
  }
  return fire
}

// Seat authority transfers immediately. An unhurried driver only starts
// the motor once in the seat, so turning back on the walk up is quiet.
export function waitingToStart(g){
  const b=g.passenger?g.rideBoard:g.board
  return b&&!b.exit&&!b.bike&&b.id===(g.driving||g.passenger)&&b.seated<.65&&Math.abs(g.vehicles?.[b.id]?.v||0)<=.54
}
export function insideCab(g){
  return closedRide(g)&&!waitingToStart(g)
}
export function occupiedVehicle(g){
  const id=g.driving||g.passenger
  return id&&!waitingToStart(g)?g.vehicles?.[id]:null
}
// A long coach can scrape the kerb well behind its driver. Test the
// actual bumper and mirror extents without boosting an adjacent lane.
export function contactVehicle(g,p,y){
  const car=occupiedVehicle(g)
  if(!car||!p)return car
  if(Math.abs((y??g.y)-(car.y??g.y))>1.58)return null
  if(!car.p||!car.u)return dist2(g.p,p)<3.6**2?car:null
  const {w,d}=footprint(car),[x,z]=car.u,dx=p[0]-car.p[0],dz=p[1]-car.p[1]
  return Math.abs(x*dx+z*dz)<=w*.5+.37&&Math.abs(x*dz-z*dx)<=d*.5+.37?car:null
}
export function drivingMix(car,acceleration=0){
  if(!car)return null
  const lateral=car.lateral||0,speed=Math.hypot(car.v||0,lateral)
  const running=!car.tumble&&car.hp>0&&car.fuel>0
  if(!running&&speed<.21)return null
  const reverse=car.gear===-1||car.v<-.03
  const clutch=clamp((car.shift||0)/.114)
  const load=clamp(car.load??Math.max(0,acceleration)/8)*(1-.68*clutch)
  // Older saves can appear before the first powertrain tick. Use this
  // estimate only until the simulation supplies the tachometer reading.
  const band=reverse?1:speed<5.2?1:speed<10.4?2:3
  const estimated=1080+speed*[0,249,161,123][band]+load*183
  const rpm=clamp(car.rpm||estimated,690,7400)
  const character=(engineNotes[car.model]||1)*(reverse?1.047:1)
  const cross=clamp((rpm-1120)/1510)
  const moving=clamp(speed/18),tone=clamp(rpm/6200)
  const material=surfaceProfile(car.surface)
  const [family,volume,pitch,lowpass,rubber]=material
  const measured=Number.isFinite(car.slip)||Number.isFinite(car.skid)
  const slip=measured?Math.max(car.slip||0,car.skid||0,Math.abs(lateral)*.072):
    car.brake||Math.abs(car.steer)>.86?.804:0
  const slide=car.airborne||car.tumble?0:Math.max(car.burnout||0,clamp(Math.max(slip,car.handbrake?.65:0)-.084)*clamp((speed-2.8)/4.4))
  return {speed,running,rpm,load,rate:clamp(rpm/1290*character,.56,2.714),highRate:clamp(rpm/2400*character,.46,3.112),
    motor:(.208+.064*load)*Math.sqrt(1-cross),drive:(.128+.133*load+.067*tone)*Math.sqrt(cross),
    cutoff:917+tone*1338+load*1036+(reverse?247:0),family,road:car.airborne||car.tumble?0:.178*clamp(speed/12)**.714*volume,
    roadRate:(.714+.6*moving)*pitch,roadCut:lowpass*(.69+.31*moving),squeal:slide*rubber*.24,
    skid:slide>.127,slide,pan:clamp(lateral*.043,-.45,.45)}
}

// Contact recording, level, playback speed, filter cutoff and tyre bite.
const surfaces={
  asphalt:['tyre',1,1,3970,1], gravel:['gravel',1.22,1.12,6210,.23],
  grass:['gravel',.88,.81,1230,.106], snow:['gravel',.813,.766,1890,.238],
  sand:['gravel',.94,.96,2290,.114], mud:['gravel',1.03,.746,2680,.144]
}
export const surfaceProfile=name=>Object.hasOwn(surfaces,name)?surfaces[name]:surfaces.asphalt

// Follow the same interpolated pose as the visible driver. Neither a
// passenger nor the walk to a parked car creates another engine.
function driver(peer){
  const car=peer?.car,b=car?.board
  return car&&!peer.dead&&!peer.paused&&!peer.passenger&&!b?.exit&&
    (!b||b.seated>=.65||Math.abs(peer.speed)>.54)&&typeof car.id==='string'
}
function otherDriver(g,id){
  if(!id)return false
  if(g.peers?.length)return g.peers.some(peer=>driver(peer)&&peer.car.id===id)
  return !!driver(g.peer)&&g.peer.car.id===id
}

// A rider can join or leave a running car while its driver stays seated.
// Real loss of power while seated still has a stop, even when rolling.
export function ignition(g,car,mix,previous,sameSeat){
  const id=car&&(g.driving||g.passenger)
  if(mix?.running){
    if(id!==previous&&mix.speed<1&&(sameSeat||!g.passenger||!otherDriver(g,id)))return 'engineStart'
  }else if(previous&&(car||!otherDriver(g,previous)))return 'engineStop'
}

// Three nearby motors are enough to locate passing traffic. Keep each
// voice with its own car as their distance order changes on the street.
export function trafficMix(g,active){
  if(g.flight||g.pilot||g.helm||!g.traffic?.cars?.size&&!g.peer&&!g.peers?.length)return []
  const voices=[],seat=!waitingToStart(g)&&(g.driving||g.passenger)
  function add(v,velocity){
    if(v.parked||v.id===seat||!v.p||!v.u||dist2(g.p,v.p)>48**2||Math.abs(g.y-v.y)>13)return
    const {distance,pan,cutoff,gain}=distant(g,v.p)
    const d=Math.hypot(distance,(v.y??g.y)-g.y)
    if(d>=48)return
    const vx=(velocity?.[0]??v.u[0]*v.v)-(g.velocity?.[0]||0)
    const vz=(velocity?.[1]??v.u[1]*v.v)-(g.velocity?.[1]||0)
    const approach=((g.p[0]-v.p[0])*vx+(g.p[1]-v.p[1])*vz)/Math.max(d,1)
    // The driver fights a faltering engine while creeping forward.
    // Modulate the existing voice, retaining road speed for Doppler.
    const rev=v.getaway&&v.signal===2?.61*Math.max(0,Math.sin(4.75*g.time))**2:0
    const speed=Math.abs(v.v),moving=clamp(speed/16+rev)
    const type=bikeType(v)
    const kind=v.hp===0||v.fuel===0||v.tumble||type?.pedal?'rolling':type?.unit==='battery'?'electric':type?'bike':'car'
    const strength=kind==='rolling'?.068*clamp(speed/17):kind==='electric'?.071*clamp(speed/11):.029+.095*moving
    const level=gain*strength*(1-d/48)**2/(1+.053*d)
    if(!(level>=.0025)||!Number.isFinite(approach))return
    const doppler=clamp(339/(339-approach),.84,1.19)
    const rate=(.68+.52*moving+.14*clamp((speed-16)/31))*(engineNotes[v.model]||1)*doppler
    const rpm=920+126*speed/(1+.011*speed)+rev*1950
    const key='passing/'+v.id
    const x=v.p[0]-g.p[0],z=v.p[1]-g.p[1]
    const sector=Math.abs(x)>Math.abs(z)?(x<0?1:2):(z<0?4:8)
    voices.push({car:v,sector,weight:active?.has(key)?1.12:1,mix:{id:v.id,key,model:v.model,kind,pan,rate,
      speed,rpm,doppler,distance:d,relativeSpeed:Math.hypot(vx,vz),gain:level,cutoff:Math.min(cutoff,1070+1850*moving)}})
  }
  const peers=g.peers?.length?g.peers:g.peer?[g.peer]:[]
  const shared=peers.length&&new Set()
  for(const peer of peers){
    if(!driver(peer))continue
    const car=peer.car,id=car.id
    if(shared.has(id)||id===seat)continue
    shared.add(id)
    const state=g.serverReplica&&Object.hasOwn(g.vehicles||{},id)?g.vehicles[id]:null
    add({id,p:car.p??peer.p,y:car.y??peer.y,u:facing(car.yaw??peer.yaw??0),v:peer.speed,
      model:car.model,variant:car.variant,hp:state?.hp,fuel:state?.fuel,tumble:state?.tumble},peer.velocity)
  }
  if(g.traffic?.cars?.size)for(const v of g.traffic.cars.values())if(!shared||!shared.has(v.id))add(v)
  // Only trace the strongest candidates. A nearby engine behind a
  // building should not always displace one on the listener's street.
  // A small margin keeps nearly tied cars from exchanging the last
  // voice on every tick. It has no effect on the actual playback level.
  const loudest=(a,b)=>b.mix.gain*b.weight-a.mix.gain*a.weight
  voices.sort(loudest)
  if(voices.length>4){
    // Reserve the spare ray for a different approach if a line of
    // traffic behind one facade would otherwise fill every slot.
    const used=voices[0].sector|voices[1].sector|voices[2].sector
    for(let i=3;i<voices.length;i++)if(!(voices[i].sector&used)){voices[3]=voices[i];break}
    voices.length=4
  }
  for(const {car,mix:voice} of voices){
    const r=spatial(g,car.p,car.y,false,false,car.id)
    voice.gain*=r.transmission??1
    voice.cutoff=Math.min(voice.cutoff,r.cutoff)
    if(r.obstructed)voice.pan=r.pan
  }
  return voices.sort(loudest).slice(0,3).map(v=>v.mix)
}
