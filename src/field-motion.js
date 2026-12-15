import {clamp} from './geo.js'
import {guns} from './field-kit.js'

const smooth=x=>clamp(x)**2*(3-2*clamp(x))
const ramp=(x,a,b)=>smooth((x-a)/(b-a))
const pulse=(x,start,rise,fall,end)=>ramp(x,start,rise)*(1-ramp(x,fall,end))

// All channels sample the simulation clock. Even a 30 Hz frame sees the
// impact, and the end of the animation lands on precisely the same frame as
// the HUD and the inventory transfer. The left palm is free during the arc.
export function reloadMotion(f=0){
  return {
    lower:pulse(f,0,.234,.734,1),
    travel:pulse(f,.093,.305,.346,.531),
    sweep:pulse(f,.146,.388,.429,.672),
    clasp:pulse(f,.382,.537,.593,.784),
    turn:pulse(f,.136,.272,.612,.858),
    bounce:pulse(f,.497,.535,.554,.66)+.81*pulse(f,.745,.821,.84,.93)
  }
}

// A fast start, a slower recovery and a brief settling motion. Querying the
// same timestamp from gameplay, animation or the HUD yields the same sample.
// Lens offsets never overwrite player input, so movement during recovery
// is retained. There is no per-frame oscillation or accumulated drift.
export function recoil(g){
  const fx=g.shotFX,style=guns[fx?.id]
  if(!style||g.equip.gun!==fx.id||g.dead||g.driving||g.flight)return null
  const age=g.time-fx.time
  const duration=Math.min(.57,style.period*.61+.107)
  if(age<0||age>=duration)return null
  const f=age/duration
  // Even the shortest repeat interval gets a full visible peak.
  const power=(.41+.59*smooth(age/.048))*(1-ramp(f,Math.max(.122,.048/duration),.83))**2
  const settle=pulse(f,.46,.7,.742,1)
  const s=Math.sin((fx.time+.17)*31.377)
  const bias=(s<0?-1:1)*(.34+Math.abs(s)*.66)
  const move=power-.077*settle
  const kick=style.kick*move*(fx.focused?.81:1)
  return {
    pitch:-kick,
    yaw:kick*bias*.233,
    roll:kick*bias*.186,
    body:move*style.weight,
    hand:(.54*power+.46*pulse(f,0,.196,.216,.634)-.109*settle)*style.weight,
    spread:power,flash:Math.max(0,1-age/.114),bias
  }
}

export function dryResponse(g){
  const age=(g.time-(g.dryAt??-1))/.2
  return age>=0&&age<1?Math.sin(age*Math.PI*2)*Math.exp(-age*3.1):0
}
