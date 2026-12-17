import {isBike,isPedal} from './cycles/catalogue.js'
import {dist,dist2,clamp} from './geo.js'
import {coastPosition,coastStep,lapTime} from './coast-run.js'
import {factory,validSetup} from './tuning.js'

export const events=['launch','braking','drift','coast']
export const runNames=['0–80 km/h','80–0 km/h','Clean drift','S1 loop']
const rides=['launch','braking','sprint','coast']
const rideTests=(target,distance)=>({
  target,distance,speed:target/3.6,events:rides,
  names:['0–'+target+' km/h',target+'–0 km/h',distance+' m sprint','S1 loop']
})
const pedalTests=rideTests(20,100),motorTests=rideTests(50,400)
const carTests={target:80,speed:80/3.6,events,names:runNames}
export const roadTests=v=>!isBike(v)?carTests:isPedal(v)?pedalTests:motorTests
export const runValue=(key,n)=>key==='coast'?lapTime(n):key==='launch'||key==='sprint'?n.toFixed(2)+' s':n.toFixed(1)+' m'

export function restoreRuns(v){
  const keep={}
  for(const key of roadTests(v).events){
    const r=v.runs?.[key]
    if(!r||!Number.isFinite(r.value)||r.value<=0||r.value>3000||
      !validSetup(r.setup)||!Number.isSafeInteger(r.day)||r.day<1||
      !Array.isArray(r.line)||r.line.length<2||r.line.length>64||
      !r.line.every(p=>Array.isArray(p)&&p.length===2&&p.every(x=>Number.isFinite(x)&&Math.abs(x)<1e9))||
      r.line.some(p=>dist2(p,r.line[0])>3200**2))continue
    keep[key]={line:r.line,setup:r.setup,value:r.value,day:r.day,place:String(r.place||'').slice(0,90),
      surface:String(r.surface||'').slice(0,20),time:String(r.time||'').slice(0,5)}
    if(key==='coast'){
      const valid=(r.direction===1||r.direction===-1)&&Array.isArray(r.splits)&&r.splits.length===3&&
        [...r.splits].every((s,i)=>Number.isFinite(s)&&s>(i?r.splits[i-1]:0)&&s<r.value)
      if(!valid)delete keep[key]
      else Object.assign(keep[key],{direction:r.direction,splits:r.splits.slice()})
    }
  }
  if(Object.keys(keep).length)v.runs=keep
  else delete v.runs
}

function begin(g,v,p){
  return {line:[p.slice()],spacing:1.36,elapsed:0,metres:0,day:g.day,time:g.date,
    place:g.street||g.town,surface:v.surface,setup:(v.setup||factory).slice()}
}
function advance(r,p,dt){
  r.elapsed+=dt
  if(dist2(p,r.line.at(-1))>r.spacing**2){
    r.line.push(p.slice())
    // Decimate in place of letting a long slide grow the save indefinitely.
    if(r.line.length>=62){r.line=r.line.filter((p,i)=>!(i%2));r.spacing*=2}
  }
}
function finish(tracker,v,key,r,p,value){
  const runs=v.runs??={}
  const before=runs[key]?.value
  const best=before==null||(key==='drift'?value>before:value<before)
  if(best){
    const {line,day,time,place,surface,setup}=r
    if(dist2(line.at(-1),p)>1e-10)line.push(p.slice())
    runs[key]={line,day,time,place,surface,setup,value}
    if(key==='coast')Object.assign(runs[key],{direction:r.direction,splits:r.splits})
    v.modified=true
  }
  tracker.last={key,value,best,life:4}
}

// Active timers exist only during a continuous drive. Do not join a partial
// stop or slide across saves, noclip, a change of vehicle or a collision.
export function trackDrive(g,v,dt){
  if(!v||g.board&&!g.board.bike||g.dead||g.flight||v.tumble||!v.hp){g.roadClock=null;return}
  const {speed,distance}=roadTests(v)
  const now=Math.hypot(v.v,v.lateral||0)
  const t=g.roadClock
  if(!t||v!==t.v){
    g.roadClock={v,p:v.p,speed:now,hp:v.hp,armed:now<.15,coast:coastPosition(g,v)}
    return
  }
  const was=t.speed,from=t.p,d=dist(from,v.p)
  const angle=Math.atan2(Math.abs(v.lateral||0),Math.abs(v.v))*180/Math.PI
  const impact=t.hp>v.hp||d>(Math.max(was,now)+12)*dt+.4||was-now>dt*34+.25
  t.p=v.p;t.speed=now;t.hp=v.hp;t.angle=angle
  if(t.last&&(t.last.life-=dt)<=0)t.last=null
  if(impact||v.airborne||v.v<-.25||!v.fuel&&!isPedal(v)){
    t.launch=t.braking=t.drift=t.lap=t.coast=t.sprint=null;t.armed=false;t.last=null
    return
  }
  const gate=coastStep(g,v,t,from,dt,d)
  if(gate){
    const {p,direction,fraction,extra,complete}=gate
    if(complete)finish(t,v,'coast',t.lap,p,t.lap.elapsed+fraction*dt)
    t.lap={...begin(g,v,p),direction,metres:extra,splits:[],place:'Meridian · '+(direction>0?'Clockwise':'Anticlockwise')}
    advance(t.lap,v.p,(1-fraction)*dt)
  }else if(t.lap)advance(t.lap,v.p,dt)
  const fraction=clamp((speed-was)/(now-was||1))
  const at=f=>[from[0]+(v.p[0]-from[0])*f,from[1]+(v.p[1]-from[1])*f]
  if(angle>9&&now>2)t.launch=t.braking=null
  if(t.armed&&now>.18){
    t.launch=begin(g,v,from);t.armed=false
    if(distance)t.sprint=begin(g,v,from)
  }
  if(t.launch){
    const r=t.launch
    if(now>=speed){
      finish(t,v,'launch',r,at(fraction),r.elapsed+dt*fraction)
      t.launch=null
    }else if(now<.08||v.brake||r.elapsed>=25)t.launch=null
    else advance(r,v.p,dt)
  }
  if(t.sprint){
    const r=t.sprint
    if(now<.08||r.elapsed>120)t.sprint=null
    else if(r.metres+d>=distance){
      const f=clamp((distance-r.metres)/(d||1))
      finish(t,v,'sprint',r,at(f),r.elapsed+dt*f)
      t.sprint=null
    }else{
      r.metres+=d
      advance(r,v.p,dt)
    }
  }
  if(v.brake&&(!v.handbrake||distance)&&was>=speed&&now<speed&&angle<9){
    t.braking=begin(g,v,at(fraction))
    t.braking.metres=-d*fraction
  }
  if(t.braking){
    const r=t.braking
    r.metres+=d
    if(now<.18){
      if(r.metres>(distance?.42:4))finish(t,v,'braking',r,v.p,r.metres)
      t.braking=null
    }else if(!v.brake||v.handbrake&&!distance||r.elapsed>=15||now>was+.1)t.braking=null
    else advance(r,v.p,dt)
  }
  if(distance){
    if(now<.08)t.armed=true
    return
  }
  if(angle>68||now<4)t.drift=null
  else if(angle>9&&now>7.5){
    const r=t.drift??=begin(g,v,from)
    r.metres+=d
    r.release=0;r.end=v.p
    advance(r,v.p,dt)
    if(r.metres>2990)t.drift=null
  }else if(t.drift){
    const r=t.drift
    if(angle<6&&!v.handbrake)r.release+=dt
    else r.release=0
    if(r.release>.19){
      if(r.metres>3.5&&r.elapsed>.18)finish(t,v,'drift',r,r.end,r.metres)
      t.drift=null
    }
  }
  if(now<.08)t.armed=true
}


export function driveReadout(t){
  if(!t)return ''
  const {names,events,distance}=roadTests(t.v)
  const value=(key,n)=>names[events.indexOf(key)]+' · '+runValue(key,n)
  if(t.drift)return 'Slide '+Math.round(t.angle)+'° · '+t.drift.metres.toFixed(1)+' m'
  if(t.braking)return value('braking',t.braking.metres)
  if(t.launch)return names[0]+' · '+t.launch.elapsed.toFixed(1)+' s'
  if(t.last)return (t.last.best?'Best · ':'')+value(t.last.key,t.last.value)
  if(t.sprint)return Math.floor(t.sprint.metres)+' / '+distance+' m · '+t.sprint.elapsed.toFixed(1)+' s'
  if(t.armed)return names[0]+' · Ready'
  return distance?'Stop to reset timers':'Slide angle · '+Math.round(t.angle||0)+'°'
}
