import {scale} from './geo.js'
import {T} from './surfaces.js'

// A shift lights a single production aisle. The two faces of a monitor
// look onto it from opposite sides. A sawtooth picks it up again along
// the same line at intervals between the dark machine bays.
function workLight(a,monitor){
  const phase=(a.seed>>>9)+(a.block>>>4)
  const colour=a.tex===T.brick?0x886643:(a.block&2)?0x6c847b:0x937a52
  return (part,station,count,depth)=>{
    if(count<6||!monitor&&(station/2+phase)%3!==1)return
    const {ps,span}=part
    if(span*depth/count>8.85)return
    // Splitting a twisted quad would also change its supporting plane.
    // Retain the original diagonal on skew wings and tapered annexes.
    for(const i of [0,1])if(Math.abs((ps[1][i]-ps[0][i])-(ps[2][i]-ps[3][i]))>.001)return
    return {index:1+phase%(count-2),colour}
  }
}

export function foundryFinish(f,a,plan){
  const finish={gable:a.c},shape=plan.shell.shape
  if(plan.main||plan.reservation||plan.shell.cover!=='metal')return finish
  const monitor=shape==='monitor',saw=shape==='sawtooth'
  if(!monitor&&!saw)return finish
  if((a.seed>>>15)%5!==0)finish.glass=workLight(a,monitor)
  if(!f.tags['roof:colour']){
    // Replacement sheet on the lantern cover or one bay of the north
    // lights. The main planes retain the district's painted iron.
    const patch=scale((a.block&1)?0x425952:0x84503e,.897+.024*((a.seed>>>8)%7))
    const coats=[]
    if(monitor)coats[3]=coats[4]=patch
    else coats[1+((a.seed>>>7)%2)*2]=patch
    finish.coats=coats
  }
  return finish
}
