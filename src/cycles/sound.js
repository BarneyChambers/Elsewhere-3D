import {clamp} from '../geo.js'
import {coachPlan} from '../coach/plan.js'
import {redline} from './transmission.js'

// One loop per mechanical voice, generated on first use. A 2400 rpm
// reference gives exactly twenty four-stroke cycles in one second.
// Uneven firing order distinguishes the twins even with a closed throttle.
const ignition={single:[0],swing:[0,.5],twin:[0,.375],flat:[0,.5],vee:[0,.3125],four:[0,.25,.5,.75]}
const tau=2*Math.PI
function stroke(t){
  const f=t*50
  const bark=Math.sin(tau*(3.75*t+.74*(1-Math.exp(-f*.45))))
  const pipe=Math.sin(tau*7*t)+.48*Math.sin(tau*11*t)+.37*Math.sin(tau*16*t)
  return (1-Math.exp(-f*3))*(bark*Math.exp(-f*.162)+.42*pipe*Math.exp(-f*.25))
}
function hub(t){
  const tap=t*48%1
  const spring=Math.sin(tau*t*1728)+.36*Math.sin(tau*t*3360)
  return Math.exp(-tap*12)*spring*(.77+.23*Math.cos(tau*t*8))
}
function electric(t){
  const rotor=tau*t*292+.11*Math.sin(tau*t*38)
  return Math.sin(rotor)*.7+.21*Math.sin(2*rotor)+.08*Math.sin(5*rotor)
}
export function cycleSample(ctx,unit){
  const cache=samples.get(ctx)??new Map()
  if(cache.has(unit))return cache.get(unit)
  const phases=ignition[unit]
  if(!phases&&unit!=='battery'&&unit!=='freewheel')return
  const audio=ctx.createBuffer(1,32000,32000),data=audio.getChannelData(0)
  let peak=0,avg=0
  for(let i=0;i<data.length;i++){
    const t=i/data.length
    let x=0
    if(unit==='battery')x=electric(t)
    else if(unit==='freewheel')x=hub(t)
    else{
      for(const offset of phases)x+=stroke((20*t+1-offset)%1)
      x=Math.tanh(x*(unit==='swing'?1.05:1.59))*(.974+.026*Math.sin(tau*t*7))
    }
    data[i]=x;avg+=x;peak=Math.max(peak,Math.abs(x))
  }
  for(let i=0;i<data.length;i++)data[i]=.724*(data[i]-avg/data.length)/peak
  const sample={audio,offset:0,duration:1}
  cache.set(unit,sample);samples.set(ctx,cache)
  return sample
}
const samples=new WeakMap()

export function bikeSound(sound,g,v,m,t){
  const p=coachPlan(v),mixer=sound.mixer,speed=Math.abs(v.v)
  if(!m)return
  const pan=clamp(Math.sin(g.camYaw-v.yaw)*.24,-.24,.24)
  if(sound.rideId!==v.id){
    sound.rideId=v.id;sound.gears=v.shiftCount||0
  }
  if(!p.electric&&!mixer.banks.has('engines'))mixer.prepareEngine()
  if((v.shiftCount||0)!==sound.gears){
    sound.gears=v.shiftCount
    sound.play(p.pedal?'derailleur':'bikeShift',g)
  }
  if(p.pedal){
    if(v.pedalling&&speed>.2){
      const rpm=Math.abs(v.rpm)/88
      mixer.loop('links','chainRoll',.043+.028*v.load,clamp(.84*rpm,.234,1.66),4370,.21,'effects',0,.041)
    }else if(!p.fixed){
      mixer.loop('freewheel','cycle/freewheel',.12*clamp(speed/4.9),clamp(speed/(p.rr*14),.21,3.6),7180,.117,'effects',0,.036)
    }
  }else if(m.running){
    const rpm=v.rpm||0,load=v.load||0
    const band=clamp(rpm/redline(p)),rate=clamp(rpm/2400,.284,6.4)
    if(p.electric){
      mixer.loop('coil','cycle/battery',(.079+.046*load)*clamp(speed/4),.454+band*3.166,4100,pan,'effects',0,.063)
    }else{
      const gain=(.157+.107*load+.074*band)*(v.shift?.55:1)*clamp(rpm/790)
      const rateChange=1+Math.sin(t*18)*(.009+.046*clamp((60-v.hp)/60))*(1-band)
      mixer.loop('motor','cycle/'+p.unit,gain,rate*rateChange,1130+load*1810+band*2953,pan,'effects',0,.047)
      const voice=p.sport?5:p.cruiser||p.unit==='vee'?4:p.offroad?7:p.step?9:1
      mixer.loop('throat','intake',.033+load*.123,.476+band*2.3,1661+load*2785,pan*.6,'effects',voice,.056)
    }
  }
  const drag=clamp((speed-1.6)/(p.pedal?13:43))
  mixer.loop('road',m.family,m.road*(p.pedal?.398:.691),m.roadRate,m.roadCut,pan*.34,'effects',0,.104)
  mixer.loop('air','slipstream',drag*(p.pedal?.137:.276),.79+.481*drag,2342+1889*drag,pan*.45,'effects',0,.123)
}
