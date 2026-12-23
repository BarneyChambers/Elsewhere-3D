import {scale} from './geo.js'

const tilework=[0x236061,0x1c5477,0x79402f,0x1a6c62]
const shutters=[0x734431,0x4d3228,0x275653,0x31535c,0x67412e]

export function courtFinish(a,fabric){
  const {city,quarter,block,seed}=a
  const cold=city.frozen||city.mountain,market=quarter.district==='souk'
  const hill=quarter.district==='hillside'
  const earth=fabric?.wall==='adobe'||!fabric&&city.arid&&quarter.district==='courts'
  const modern=quarter.form==='walkup'||quarter.form==='office'
  const wood=cold||earth?a.ink:shutters[((block>>>4)+(seed>>>11)%2)%shutters.length]
  const stone=scale(a.trim,hill?1.03:cold?.884:earth?.931:1.014)
  return {cold,market,hill,earth,modern,wood,stone,glaze:tilework[(block>>>5)%4],phase:seed%3}
}

// Align the seats, cheeks and roof of a projecting room to its bay.
// Sashes still vary in width from floor to floor. A wider window can
// push the stiles outwards, but never beyond its share of the pier.
export function bayLine(a,w,finish){
  const {len,front,facing,gap,cols,levels,fabric}=w
  const {modern,market,earth,cold,gallery}=finish
  const street=(front||facing>.731)&&gap>.84
  if(levels<2||!street&&!gallery)return
  const phase=(a.seed>>>6)%cols,step=len/cols
  const group=market&&cols<=5||modern&&cols<=4&&a.pattern.columns%2
  const screened=fabric?.balcony==='screened'||!cold&&!earth&&a.pattern.windows!==1
  const repeats=(screened||market||modern)&&cols>=4
  const open=gallery?!cold&&a.pattern.balcony%2:modern||market&&a.pattern.balcony%3||!screened
  const d=open?Math.min(gap-.157,.897+a.pattern.columns*.09):Math.min(gap-.132,.603+a.pattern.balcony*.064)
  const half=open?Math.min(step*.435,1.209+.031*a.variant):Math.min(step*.367,.972+.036*a.variant)
  const last=street?Math.min(5,levels-1):levels>2?1:0
  const has=k=>k===phase||street&&(group||repeats&&(k+cols-phase)%(market?2:3)===0)
  return {phase,step,group,open,d,half,last,has}
}

export function baySides(line,width=0,room=line.step*.5){
  const span=width*.5+room
  const half=Math.min(span-.115,Math.max(line.half,width*.5+(line.open?.189:.123)))
  return {half,spread:Math.min(.269,span-.099-half)}
}

// A roof above the last sash must meet the back wall at the same
// height in both meshes, including on steep streets above sea level.
export function bayHeight(open,base,h,ceiling){
  if(!open)return {low:base-.595,high:base+h+.478}
  const head=base+h+.017,rise=Math.min(.467,ceiling-head-.161)
  return {low:base-.579,high:head+rise+.074,head,rise}
}
