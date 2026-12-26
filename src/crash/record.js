import {heading,dist2} from '../geo.js'
import {coachPlan} from '../coach/plan.js'
import {settleBike} from '../cycles/contact.js'
import {runningGear,suspension} from '../vehicle-surface.js'

// Per running world, outside the survivor, the server and input prediction.
// Keep one second of the driver's approach in reusable slots. Only a new
// impact allocates a pair of tracks. Playback never simulates a second hit.
const sessions=new WeakMap()
// One physical scene can have several direct clips. Secondary strikes
// must never evict the driver's last three contacts or enter save data.
const scenes=new WeakMap(),sceneLimit=8
export function pileUp(cut){
  const scene=scenes.get(cut)
  return scene?.length>1?scene:null
}
const rate=30,lead=1,limit=3
// A car pushing a broadside sidecar down a wet grade can take more
// than twelve seconds to stop. Keep a hard cap even on an endless slope.
export const recordingLimit=24
export const followThrough=.42
const axes=['wheelPhases','flex','dents','dirt','flats']
function shared(g){return g?.coopWorld||g?.serverReplica||g?.roadSeat}
export function crashes(g){return !shared(g)&&sessions.get(g)?.clips||[]}

function pose(v,t,p={}){
  p.t=t;p.x=v.p[0];p.z=v.p[1];p.y=v.y
  // During contact the position and forward axis have already advanced.
  // The chassis commits yaw after solving the whole set of contacts.
  p.yaw=heading(v.u)
  p.offset=v.tumble?.offset||0
  p.speed=Math.hypot(v.v||0,v.lateral||0)
  p.bank=v.bank||0;p.pitch=v.pitch||0;p.ride=v.ride||0;p.tip=v.tip||0
  p.hp=v.hp;p.steer=v.steer||0;p.wheelAngle=v.wheelAngle||0
  p.travel=v.travel||0;p.brake=!!v.brake;p.signal=v.signal
  if(v.mount){
    p.mount??={}
    p.mount.yaw=v.mount.yaw;p.mount.pitch=v.mount.pitch
  }else p.mount=null
  for(const k of axes){
    const a=v[k]
    if(!a){p[k]=null;continue}
    const b=p[k]??=[0,0,0,0]
    for(let i=0;i<4;i++)b[i]=a[i]
  }
  return p
}
function remember(s,v){
  const i=s.cursor
  s.history[i]=pose(v,s.clock,s.history[i])
  s.cursor=(i+1)%(lead*rate+1)
  s.next=Math.max(s.next+1/rate,s.clock)
}

function reset(s){
  for(const cut of s.clips)if(!cut.ended)cut.ended='Interrupted'
  for(const cut of s.extras)if(!cut.ended)cut.ended='Interrupted'
  s.extras.length=0
  s.active=false
  s.history.length=0
  s.run=(s.run||0)+1
  s.cursor=s.next=s.clock=0
}

// Travel unloads the old road, so there is no remaining path to record.
// Keep the playable frames but never fabricate a landing at the new town.
export function interruptRecording(g){
  const s=sessions.get(g)
  if(s){reset(s);s.car=null}
}

export function beginDrive(g,v,dt,step){
  if(!g.mode||shared(g)||g.driveLoads||g.benchmark)return
  let s=sessions.get(g)
  if(!s){
    s={history:[],clips:[],extras:[],car:null}
    sessions.set(g,s)
  }
  // Returning to the same car after walking or fast travel must never
  // draw a sweep between the two locations.
  if(s.car!==v||Math.abs(g.time-dt-s.time)>.002||dist2(s.p,v.p)>.01){
    reset(s)
    s.car=v;s.p=v.p.slice()
    remember(s,v)
  }
  s.time=g.time;s.step=step
  return s
}

// The driver may get out first, especially if a second impact stops
// the car. Continue observing the loose machine without a second solver.
export function coastRecording(g,dt,steps){
  const s=sessions.get(g)
  if(!s?.active)return
  if(shared(g)||g.vehicles[s.car.id]!==s.car||Math.abs(g.time-dt-s.time)>.002){
    interruptRecording(g)
    return
  }
  s.time=g.time;s.step=dt/steps
  return s
}

function identity(g,v){
  const {id,source,model,scheme,variant,operator,fleet,military,finish,livery,rack,chains,headlights,crank,gear,nick}=v
  const loaded=Object.keys(g.cache?.['boot/'+id]||{}).length>0
  return {id,source,model,scheme,variant,operator,fleet,military,finish,livery,rack:!!rack,chains:!!chains,headlights,crank,gear,nick,loaded}
}
// A local tangent plane for the ruler. A missing neighbour and the lip
// of a bridge are both discontinuities, not an extreme road gradient.
function groundAxis(space,bike,x,z){
  const a=[bike.x-x,bike.z-z],b=[bike.x+x,bike.z+z]
  if(!space.get(a)||!space.get(b))return 0
  const height=space.height(b,bike.y)-space.height(a,bike.y)
  return Math.abs(height)<1.04?height*.5:0
}
// Contact axes are already in the driver's frame. Retain only numbers,
// never the live other body, a sector, or a handle back to the world.
function strikeData(g,v,c){
  if(g.testStrip||v.tumble)return
  const {nx,nz,depth,arm,x,z,lever,forward,side}=c
  return {hit:{nx,nz,depth,arm,x,z,lever,forward,side},long:v.v,lateral:v.lateral||0,spin:v.spin||0,
    ground:v.surface,finish:v.roadLabel,wet:g.wet||0,snow:g.packSnow||0}
}

function posedBike(g,b){
  if(b.bank!=null&&b.pitch!=null&&b.ride!=null)return pose(b,0)
  const parked={...b}
  settleBike(g.space,parked,coachPlan(b))
  return pose(parked,0)
}

// A bike can finish sliding, wait in the path of a second bike and
// move again. Preserve both the pause and the original landing.
function rejoin(s,prior,b){
  if(!prior.ended)return true
  const t=s.clock+s.step*.5-prior.start
  if(prior.ended!=='At rest'||t>=recordingLimit||t<prior.end||
    Math.hypot(b.p[0]-prior.x,b.p[1]-prior.z)>=.01)return false
  if(!s.clips.includes(prior)&&!s.extras.includes(prior)){
    if(s.extras.length>=sceneLimit)return false
    s.extras.push(prior)
  }
  if(t-prior.end>1/rate){
    const last=prior.frames.at(-1)
    prior.pauses??=[]
    prior.pauses.push([prior.end,t])
    prior.frames.push({t,bike:{...last.bike,t},car:pose(s.car,t),metres:prior.metres})
    prior.end=t;prior.next=t;prior.brush=false
  }
  prior.ended=null;s.active=true
  return true
}
function connect(s,cut,b){
  const last=s.clips[0]
  // Only join nearby impacts during one pass in the same car. A second
  // strike on the same machine starts a fresh scene.
  const prior=last?.run===cut.run&&scenes.get(last)
  const nearby=prior&&cut.start-last.start<1.25&&Math.hypot(cut.x-last.x,cut.z-last.z)<16
  const same=prior&&prior.find(c=>c.bike.id===cut.bike.id)
  // A knock-on followed by a direct hit gets a new replayable pair,
  // but stays a single body in the shared view.
  if(same&&same.parent!=null&&(nearby||cut.start-same.start<same.end+followThrough)&&rejoin(s,same,b)){
    scenes.set(cut,prior)
    return
  }
  const group=nearby&&prior.length<sceneLimit&&!same?prior:[]
  group.push(cut)
  scenes.set(cut,group)
}

// Record the first impulse between the sliding bike and a new neighbour
// before the neighbour's velocity, damage or fall changes. Use the real
// driver's pose for the common camera, even after the driver gets out.
export function recordKnock(g,from,b,kg,closing){
  const s=sessions.get(g)
  if(!s?.active||s.time!==g.time||closing<.44)return
  const source=cut=>!cut.ended&&cut.bike.id===from.id
  const parent=s.clips.find(source)||s.extras.find(source)
  const group=scenes.get(parent)
  if(!group)return
  const same=group.find(c=>c.bike.id===b.id)
  if(same){rejoin(s,same,b);return}
  if(group.length>=sceneLimit||s.extras.length>=sceneLimit)return
  const bike=posedBike(g,b),contact={t:0,bike,car:pose(s.car,0),metres:0}
  const cut={start:s.clock+s.step*.5,run:s.run,car:parent.car,bike:identity(g,b),contact,
    frames:[contact],language:parent.language,kg,closing,parent:group.findIndex(c=>c.bike.id===from.id),
    end:0,next:0,metres:0,x:bike.x,z:bike.z}
  group.push(cut)
  scenes.set(cut,group)
  s.extras.push(cut)
}

export function recordStrike(g,v,b,c,kg,closing){
  const s=sessions.get(g)
  if(s?.car!==v||s.time!==g.time)return
  for(const prior of s.clips){
    if(prior.run!==s.run)break
    if(prior.bike.id!==b.id)continue
    if(!prior.ended)return
    // A frame under the bumper can stop briefly and catch again on
    // the very next substep. Keep the original strike and its approach.
    const elapsed=s.clock-prior.start
    if(elapsed<prior.end+followThrough){
      rejoin(s,prior,b)
      const original=pileUp(prior)?.find(c=>c!==prior&&c.bike.id===b.id)
      if(original)rejoin(s,original,b)
      return
    }
    break
  }
  if(closing<.44)return
  const start=s.clock+s.step*.5
  const approach=s.history.filter(p=>p.t>=start-lead).sort((a,b)=>a.t-b.t)
  // A pitch that has never been on camera may still be missing its
  // suspension pose. Reconstruct it without changing the live frame.
  const car=pose(v,0),bike=posedBike(g,b)
  const frames=approach.map(p=>{
    const a={...p,t:p.t-start,mount:p.mount&&{...p.mount}}
    for(const k of axes)if(a[k])a[k]=a[k].slice()
    return {t:a.t,car:a,bike,metres:0}
  })
  const contact={t:0,car,bike,metres:0}
  frames.push(contact)
  const point=[car.x+v.u[0]*c.x-v.u[1]*c.z,car.z+v.u[1]*c.x+v.u[0]*c.z]
  const cut={start,run:s.run,car:identity(g,v),bike:identity(g,b),frames,contact,point,kg,closing,
    reverse:v.v<0,strike:strikeData(g,v,c),
    language:g.space.get(b.p)?.census?.language,
    slope:[groundAxis(g.space,bike,1,0),groundAxis(g.space,bike,0,1)],
    place:g.street||g.town,surface:v.roadLabel||v.surface,day:g.day,end:0,next:0,
    metres:0,x:bike.x,z:bike.z}
  if(!g.testStrip)connect(s,cut,b)
  s.clips.unshift(cut)
  if(s.clips.length>limit){
    const old=s.clips.pop()
    if(!old.ended&&pileUp(old)){
      if(s.extras.length<sceneLimit)s.extras.push(old)
      else old.ended='Interrupted'
    }
  }
  s.active=true
}

export function captureStep(s,g,v){
  s.clock+=s.step
  s.p[0]=v.p[0];s.p[1]=v.p[1]
  if(s.clock>=s.next&&g.driving===v.id)remember(s,v)
  if(!s.active)return
  s.active=false
  for(let i=0;i<s.clips.length+s.extras.length;i++){
    const cut=s.clips[i]||s.extras[i-s.clips.length]
    if(cut.ended)continue
    const b=g.vehicles[cut.bike.id]
    if(!b){cut.ended='Interrupted';continue}
    const t=s.clock-cut.start
    cut.metres+=Math.hypot(b.p[0]-cut.x,b.p[1]-cut.z)
    cut.x=b.p[0];cut.z=b.p[1]
    const landed=!!b.fall?.hit&&!cut.landing
    if(landed)cut.landing=t
    if(!b.rolling&&!b.fall)cut.ended='At rest'
    else if(t>=recordingLimit)cut.ended='Time limit'
    else s.active=true
    if(!landed&&!cut.ended&&t<cut.next)continue
    // Replace sub-frame stops when the bumper keeps brushing the bike.
    // Preserve the first impulse and the exact landing frame.
    if(cut.brush&&t-cut.end<1/rate)cut.frames.pop()
    cut.brush=!landed&&t<cut.next
    const bike=pose(b,t),last=cut.frames.at(-1)
    // A bumper can carry the frame even when its free velocity is zero.
    // Measure the actual path between samples, excluding the initial
    // separation correction and the final, stationary pose.
    if(b.pushedBy&&!cut.ended&&last.t>0&&t>last.t)bike.speed=(cut.metres-last.metres)/(t-last.t)
    // Getting out clears the dynamic suspension. The renderer may not
    // have visited this parked car yet, especially with another mount.
    let car=v
    if(g.driving!==v.id&&(v.ride==null||v.bank==null||v.pitch==null)){
      car={...v,tumble:v.tumble&&{...v.tumble}}
      suspension(g.space,car,runningGear(car))
    }
    cut.frames.push({t,car:pose(car,t),bike,metres:cut.metres})
    cut.end=t
    if(t>=cut.next)cut.next+=1/rate
  }
  // Finished tracks stay in the scene, out of the live capture loop.
  for(let i=s.extras.length-1;i>=0;i--)if(s.extras[i].ended)s.extras.splice(i,1)
}
