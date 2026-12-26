import {clamp,hash} from './geo.js'
import {centre,insideCab,trafficMix} from './audio-space.js'

// In model order. Different amounts of sound cross the bulkhead in
// each car. Exhaust and induction respond separately to the driver's foot.
const soundproof=[.77,.69,.86,.81,.83,.96,.74,.92,.61,.89]
const strength=[.92,.88,.97,.98,1.11,1.05,.93,.89,1.02,.96]
const overrun=[.16,.18,0,.27,.91,.76,.09,.22,.42,.68]
const compressor=new Set([1,6,9])
const profile=model=>Number.isInteger(model)&&strength[model]?model:0

export function powertrainMix(v,m,cabin){
  const i=profile(v.model)
  const tone=clamp((m.rpm-860)/5700)
  const x=clamp((m.rpm-1170)/1110),cross=x*x*(3-2*x)
  const enclosure=cabin?soundproof[i]:1
  const damage=clamp((55-v.hp)/46)
  const glow=clamp(m.load*1.08)
  const pipe=strength[i]*(.87+.17*glow+.12*damage)
  return {i,tone,cross,damage,
    idleGain:(.226+.035*glow)*Math.sqrt(1-cross)*pipe*(cabin?.84:1),
    exhaustGain:(.196+.091*tone)*Math.sqrt(cross)*pipe*enclosure,
    intakeGain:(.04+glow*(.161+.127*tone))*Math.sqrt(cross)*(cabin?(i===5?1.1:.91):.92),
    idleRate:m.rpm/960,rate:m.rpm/3600,
    cutoff:(940+1680*tone+1330*glow+damage*923)*(cabin?.51*enclosure+.16:1),
    air:clamp((m.speed-6)/43)**1.08*(cabin?.164:.227),
    hiss:(cabin?1060:2670)+m.speed*(cabin?17:51)}
}

export function revs(sound,g,v,m,warm,t){
  const mixer=sound.mixer
  const detail=mixer.banks.has('engines')
  if(!detail)mixer.prepareEngine()
  const cab=g.cockpit&&insideCab(g),r=powertrainMix(v,m,cab)
  // Losing power doesn't stop air moving around the body. The common
  // wind recording bridges the optional powertrain bank's first load.
  if(!v.tumble&&r.air>=.002)mixer.loop('air',detail?'slipstream':'wind',r.air*(detail?1:.63),
    .71+.0122*m.speed,r.hiss,m.pan*.59,'effects',0,.142)
  else mixer.releaseLoop('air')
  if(!m.running)return
  if(!detail){
    // Compatible with an older sound pack or a device rejecting one
    // decoder. Never leave the driver waiting for audible throttle.
    mixer.loop('motor','motor',m.motor*warm,m.rate,m.cutoff,0,'effects',0,.049)
    mixer.loop('drive','drive',m.drive*warm,m.highRate,m.cutoff*1.56,0,'effects',0,.049)
    return
  }
  const {i,cutoff}=r
  const uneven=.67*Math.sin(t*19.7)+.33*Math.sin(t*51.24+i)
  const rpm=1+(.012+.097*r.damage)*uneven*(1-r.tone*.79)
  const chatter=1-r.damage*(.074+.09*Math.sin(t*47.3+i))
  warm*=chatter
  const pan=clamp(Math.sin((g.camYaw||0)-(v.yaw||0))*.37,-.37,.37)
  mixer.loop('motor','idle',r.idleGain*warm,r.idleRate*rpm,cutoff*1.78,pan*.54,'effects',i,.042)
  mixer.loop('drive','exhaust',r.exhaustGain*warm,r.rate*rpm,cutoff,-pan,'effects',i,.037)
  mixer.loop('throat','intake',r.intakeGain*warm,r.rate*rpm,cutoff*1.54,i===5?-pan*.59:pan,'effects',i,.037)
  if(v.gear===-1&&m.speed>.67)mixer.loop('transmission','whine',clamp(m.speed/9)*.108,
    .33+m.speed*.146,cab?1270:2250,0,'effects',0,.063)
  else mixer.releaseLoop('transmission')

  // A single short breath on a real lift under load. Repeated gear
  // updates and holding the brake cannot retrigger it.
  const prev=sound.throttle
  const shift=v.shift>0
  if(prev?.id===v.id&&prev.loaded&&(m.load<.4||shift)){
    prev.loaded=false
    const force=clamp((prev.rpm-3130)/2740)
    if(force>.12&&t>=prev.next){
      const env={...centre,pan:-pan,cutoff:cab?1650:5450}
      if(compressor.has(i))sound.layer('bypass',.104*force,.92+.32*force,.016,'effects',3,env,.031)
      if(overrun[i]>.22&&(!shift||overrun[i]>.59)){
        const pulse=overrun[i]*(.033+force*.106)*(shift?.64:1)*(cab?.71:1)
        sound.layer('overrun',pulse,sound.randomBetween(.861,1.196),.06,'effects',4,env,.082)
      }
      prev.next=t+.59
    }
  }
  if(!prev||prev.id!==v.id)sound.throttle={loaded:false,id:v.id,next:t,rpm:0}
  if(m.load>.74&&!shift){
    sound.throttle.loaded=true
    sound.throttle.rpm=m.rpm
  }
}

// One loop per passing vehicle, with its own stable position in the
// recording. Three identical cars starting together must not phase-lock.
export function passingEngines(sound,g,t){
  sound.lastPass=t
  sound.fastPass=false
  if(sound.opts.effects===0)return
  const m=sound.mixer,voices=trafficMix(g,m.loops)
  for(const key of m.loops.keys())if(typeof key==='string'&&key.startsWith('passing/')&&
    !voices.some(v=>v.key===key))m.releaseLoop(key,.109)
  if(!voices.length)return
  const detail=m.banks.has('engines')
  if(!detail&&voices.some(v=>v.gain>.012&&v.kind!=='rolling'))m.prepareEngine()
  for(const v of voices){
    const fast=v.distance<8||v.distance<22&&v.relativeSpeed>9
    if(fast)sound.fastPass=true
    let family='motor',rate=v.rate,gain=v.gain,index=0
    if(v.kind==='rolling'||v.kind==='electric'){
      const electric=detail&&v.kind==='electric'
      family=electric?'whine':'tyre'
      rate=(electric?.43+v.speed*.066:.68+clamp(v.speed/36)*.94)*v.doppler
    }else if(detail){
      const bike=v.kind==='bike'
      index=bike?9:profile(v.model)
      // The visual traffic pose supplies road speed, without a driven
      // tachometer. A hysteresis band keeps a creeping queue continuous.
      const idle=v.speed<(m.loops.get(v.key)?.plan.family==='idle'?5.5:1.8)
      family=idle?'idle':'exhaust'
      rate=v.rpm*v.doppler*(bike?1.46:1)/(idle?960:3600)
      gain*=strength[index]
    }else if(v.kind==='bike')rate*=1.44
    const phase=hash(v.key)/4294967296
    m.loop(v.key,family,gain,clamp(rate,.24,3.67),v.cutoff,v.pan,'effects',index,fast?.033:.083,phase)
  }
}
