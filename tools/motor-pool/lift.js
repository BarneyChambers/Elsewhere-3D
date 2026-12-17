import {fallStep} from '../../src/cycles/parking.js'
import {tipPose} from '../../src/cycles/balance.js'
import {bikeBoard,liftPlan} from '../../src/cycles/mount.js'
import {clamp,mix} from '../../src/geo.js'

// Record one run of the game's pendulum, including the rebound. Playback
// may then run backwards or seek to a particular hand contact without
// integrating backwards in time or changing the selected build.
export function liftSequence(p,side=1){
  if(!p.cycle||p.sidecar)return
  const rate=180,angles=[0]
  const v={fall:{delay:.246,side,speed:.286},crank:0,tip:0}
  while(v.fall&&angles.length<rate*3){
    fallStep(v,p,1/rate)
    angles.push(v.tip)
  }
  const k=liftPlan(p,v.tip,0),drop=(angles.length-1)/rate
  const start=drop+.489,duration=p.pedal?.726:.829
  const end=start+k.time+duration,total=end+1.226
  const goal=[k.x,k.z*side]
  const board={pickup:k,bike:true,goal,steps:[],side,yaw:Math.PI/2,distance:0,
    y:0,travel:.1,duration,clearance:p.pedal?.498:.592}
  function sample(t){
    const time=clamp(t,0,total)
    const righting=time-start,roll=Math.max(0,time-end-.186)
    const b={...board,elapsed:.1+Math.max(0,righting)}
    bikeBoard(b,{p:[0,0],yaw:Math.PI/2})
    const f=Math.min(time*rate,angles.length-1),j=Math.floor(f)
    const tip=mix(angles[j],angles[j+1]??angles[j],f-j)*(1-b.rise)
    const {pitch,height}=tipPose(p,tip)
    const phase=time<drop?'Falling':righting<0?'At rest':righting<k.bend?'Reaching':
      righting<k.time?'Lifting':time<end?'Mounting':p.pedal?'Pedalling':'Riding'
    return {time,total,side,phase,tip,ride:height-.004,pitch,board:b,roll:roll>0,
      travel:roll*(p.pedal?2.7:1.94)*Math.min(1,roll*2.667)}
  }
  return {total,side,drop,start,end,sample}
}
