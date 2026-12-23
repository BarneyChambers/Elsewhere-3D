import {dist,scale} from './geo.js'
import {T} from './surfaces.js'

const bottom=()=>-.168,edge=h=>h*.61,level=h=>h
const approaches=new Set(['primary','secondary','tertiary'])
const restricted=new Set(['no','private','customers'])

// The road-facing arris takes the lime coat. The exposed heel of
// aggregate runs unpainted along the footway, even on a dropped block.
function facing(colour,skin,heel,split){
  return (strip,tint)=>{
    const top=scale(colour,tint)
    strip(-.055,bottom,-.055,edge,scale(colour,tint*.81),skin)
    strip(-.055,edge,-.028,level,top,skin)
    if(colour===heel)strip(-.028,level,.214,level,top,skin)
    else{
      strip(-.028,level,split,level,top,skin)
      strip(split,level,.214,level,scale(heel,tint))
    }
    strip(.214,level,.252,bottom,scale(heel,tint*.73))
  }
}

// Count the original stone pitches, including gaps at crossings. Neither
// a sector boundary nor a bend should restart the alternating stonework.
export function arabianKerbs(f,k,city,maxSpan){
  const t=f.tags,main=approaches.has(t.highway)
  if(!main&&t.highway!=='residential'&&t.highway!=='unclassified')return
  if(restricted.has(t.access)||restricted.has(t.foot)||t.motorroad==='yes'||t.bridge||t.tunnel)return
  let start=0
  for(let i=1;i<k;i++){
    const len=dist(f.p[i-1],f.p[i])
    if(len>=.02)start+=Math.ceil(len/maxSpan)
  }
  // Strong contrast at the town entrance. Quieter residential streets
  // keep more bare limestone between the darker headers.
  const pale=city.port?0xeee8d2:city.mountain?0xe5d9c1:0xf2e1bb
  const stone=city.port?0x294953:city.mountain?0x4d403a:0x383937
  const heel=city.port?0xb8b4a8:city.mountain?0xb4a28e:0xc4aa81
  const split=main?.149:.094
  const light=facing(main?pale:heel,main?T.limewash:T.slab,heel,split)
  const dark=facing(stone,T.slab,heel,split)
  return j=>(start+j)%(main?2:4)===0?dark:light
}
