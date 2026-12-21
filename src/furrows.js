import {hash} from './geo.js'
import {furrowFrequency} from './ground-cover.js'

// Quantise the normal to the longest field edge. Integer turns per
// 1024 m render block keep rows continuous through origin shifts.
const lanes=Array.from({length:8},(_,i)=>[Math.round(668*Math.cos(i*Math.PI/8)),Math.round(668*Math.sin(i*Math.PI/8))])
export function fieldCode(f,seed){
  let longest=0,angle=0,prev=f.p.at(-1)
  for(const p of f.p){
    const x=p[0]-prev[0],z=p[1]-prev[1],d=x*x+z*z
    if(d>longest){
      longest=d
      angle=Math.atan2(x,-z)
    }
    prev=p
  }
  // Only farmland uses these sixteen otherwise unpainted blue codes.
  return 112+((Math.round(angle*8/Math.PI)+8)%8)+(hash(f.id,seed)&8)
}
export function fieldAxis(code){
  const [x,z]=lanes[code&7]
  return [x/668,z/668]
}
// Shared between the terrain and the meadow vertex pass. Leave vineyards
// and the surveyed polder plots on their old alignment.
export const fieldProfile=`
float furrow(vec2 p,int code){
  if(code<112||code>=128)return sin(p.x*${furrowFrequency});
  const vec2 rowNormal[8]=vec2[8](${lanes.map(([x,z])=>'vec2('+x+'.,'+z+'.)').join(',')});
  vec2 n=rowNormal[(code-112)&7];
  float drift=sin(dot(p,vec2(.01840776945,.03067961576)));
  return sin(dot(p,n)*.006135923152+drift*.81);
}
`
