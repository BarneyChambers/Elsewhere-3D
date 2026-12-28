import {FRAMES,rows,slotStart} from '../../../src/crowd.js'

export const counts=Object.freeze([1,10,50,100,250,500,1000])
export const seed=20261228
export const viewport=Object.freeze({width:1600,height:900})
const labels=['Hero','Nearby','Residents','Residents','Infected','Infected','Distant infected']

// Front-facing tiers make every submission visible. No occlusion, distance
// rejection, simulation spawning or alterations to live gameplay limits.
export function plan(count){
  if(!counts.includes(count))throw Error('Unsupported character load')
  const infected=count>=250,hero=count===1
  const near=count<=10?count:count===1000?0:4
  const middle=count===1000?0:infected?32:16
  const pitch=1.19,rise=2.29,aspect=viewport.width/viewport.height
  const lines=Math.max(1,Math.round(Math.sqrt(count*pitch/(rise*aspect))))
  const columns=Math.ceil(count/lines)
  const width=Math.max(pitch*columns,rise*lines*aspect)
  const actors=Array.from({length:count},(_,i)=>{
    const r=Math.floor(i/columns),size=Math.min(columns,count-r*columns)
    const x=(i%columns-(size-1)*.5)*pitch,y=((lines-1)*.5-r)*rise
    return {id:i+1,model:i%4,x,y:y-.96,centre:x*x+y*y,phase:(i*.61803398875+.19)%1,
      speed:.53+.21*((i*151)%157)/157}
  })
  actors.sort((a,b)=>a.centre-b.centre||a.id-b.id)
  const bands={}
  for(const [i,a] of actors.entries()){
    a.human=i<near
    a.lod=a.human?count===1?0:count===10?+(i>=2):infected?2:1+(i>=2):i<near+middle?1:2
    const label=(a.human?'HM08 ':infected?'Horde ':'Street ')+a.lod
    bands[label]=(bands[label]||0)+1
  }
  return {actors,infected,hero,near,columns,lines,width,height:width/aspect,bands,label:labels[counts.indexOf(count)]}
}

// Town actors use 24 walk keys plus a repeated end pose. The horde uses
// two skeletons per texture row and the live game's baked slot offsets.
export function phaseAt(actor,time,infected){
  const f=(actor.phase+time*actor.speed)%1
  return infected?actor.model*rows+slotStart(actor.id%5===0?0:1)+f*FRAMES:f*24
}
