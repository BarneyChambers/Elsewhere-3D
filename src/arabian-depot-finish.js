import {scale} from './geo.js'
import {T} from './surfaces.js'
import {aatProfile} from './aat-roofs.js'
import {arabianDepot} from './arabian-depot-walls.js'

// The sheet supplier is shared by a yard. Coated seams run continuously
// along the high facets of a vault. Never paint a translucent return.
export function depotFinish(f,a,plan){
  if(!arabianDepot(f,a)||plan.main||plan.reservation||f.tags['roof:colour'])return
  const {city,seed,block}=a,cold=city.frozen||city.mountain
  const warm=!cold&&(city.hot||city.arid)
  const light=scale(cold?0xd0d2c9:warm?0xf9edcd:0xe5ddd0,.958+.011*((block>>>8)%6))
  const zinc=cold?0x70888c:city.port?0x63908b:warm?0x889b90:0x849395
  if(!plan.rise){
    if(!plan.utility||f.tags['roof:material'])return
    const paint=warm?light:cold?zinc:a.roof
    return {skin:T.tarRoof,colour:scale(paint,.819+.026*((seed>>>11)%5))}
  }
  if(plan.shell?.cover!=='metal')return
  const {shape}=plan.shell,coats=[]
  const edge=(seed>>>9)%2
  if(shape==='barrel'||shape==='pointed-barrel'){
    for(let j=1;j<=10;j++){
      const n=Math.min(j,11-j)
      coats[j]=n<=1+edge?zinc:n<=3+edge?a.roof:light
    }
  }else if(shape==='monitor'){
    coats[1]=coats[6]=edge?light:a.roof
    coats[3]=coats[4]=zinc
  }else if(shape==='sawtooth'){
    const {stations}=aatProfile(plan,plan.parts?.[0]||plan)
    const count=(stations.length-1)/2
    const mid=Math.floor((count-1+edge)/2)
    for(let k=0;k<count;k++)coats[2*k+1]=k===mid?zinc:edge?a.roof:light
  }
  return {skin:T.seam,colour:a.roof,gable:a.c,coats}
}
