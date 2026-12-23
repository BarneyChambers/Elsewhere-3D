import {add,bounds,hits,nearest,pad,roofHeight,segDist2} from './geo.js'
import {T} from './surfaces.js'

export const mastPitch=34
const standard=[-.72,-.4,.4,.72],steps=8
const setback=.265,limit=.72+setback,lead=mastPitch/steps
const arc=k=>4*k*(steps-k)/(steps*steps)
const wall=f=>f.tags.building&&roofHeight(f.tags)>5.5

// The mast lies outside the kerb. Positive offsets on the crossarm
// point at the building line. Measure each head independently so two
// consecutive spans agree on the four terminals, even at a sector edge.
export function mastPins(tile,p,v){
  let gap=limit
  for(const f of tile.blocks){
    const [l,t,r,b]=f.box
    if(p[0]<l-5||p[0]>r+5||p[1]<t-5||p[1]>b+5||!wall(f))continue
    for(let i=0,j=f.p.length-1;i<f.p.length;j=i++){
      const a=f.p[j],b=f.p[i],d=segDist2(p,a,b)
      // A gable at the end of the first straight segment may need
      // the terminal set back as well as a bend in the wire.
      const x=a[0]-p[0],z=a[1]-p[1],side=x*v[0]+z*v[1]
      const along=Math.abs(x*v[1]-z*v[0])
      if(side>0&&along<lead)gap=Math.min(gap,side+along*.09)
      if(d>=gap*gap)continue
      const q=nearest(p,a,b)
      if((q[0]-p[0])*v[0]+(q[1]-p[1])*v[1]>0)gap=Math.sqrt(d)
    }
  }
  if(gap===limit)return standard
  const reach=gap-setback
  // The outer terminal clears its porcelain skirt and the bar end.
  // For a very tight frontage carry one or both leads on the street side.
  if(reach>=.39)return [-.72,-.4,Math.min(.4,reach-.196),reach]
  if(reach>=.193)return [-.72,-.4,-.196,reach]
  return [-.72,-.546,-.372,-.198]
}

// Test the outer wire at the two ends of every wall and at each cable
// joint inside the wall's extent. A single sideways bow carries all four
// conductors round the corner without crossing them or raising the wires.
function deflection(tile,p,v,next,start,end){
  const extent=pad(bounds([p,next]),limit)
  let bend=0
  const test=(x,z)=>{
    const t=x/mastPitch,j=t*steps,i=Math.floor(j)
    const weight=arc(i)+(arc(i+1)-arc(i))*(j-i)
    const shortage=start+(end-start)*t+.25-z
    if(shortage>0&&weight>0)bend=Math.max(bend,shortage/weight)
  }
  for(const f of tile.blocks){
    if(!hits(f.box,extent)||!wall(f))continue
    const row=f.p.map(([x,z])=>[(x-p[0])*v[1]-(z-p[1])*v[0],(x-p[0])*v[0]+(z-p[1])*v[1]])
    if(row.every(a=>a[1]>.97)||row.every(a=>a[1]<0))continue
    for(let i=0,j=row.length-1;i<row.length;j=i++){
      const [a,h]=row[j],[b,k]=row[i]
      if(a>0&&a<mastPitch)test(a,h)
      if(a===b)continue
      const first=Math.max(1,Math.ceil(Math.min(a,b)*steps/mastPitch))
      const last=Math.min(steps-1,Math.floor(Math.max(a,b)*steps/mastPitch))
      for(let n=first;n<=last;n++){
        const x=n*mastPitch/steps
        test(x,h+(k-h)*(x-a)/(b-a))
      }
    }
  }
  return Math.min(bend,1.24)
}

export function wires(tile,p,v,next,pins){
  const end=mastPins(tile,next,v)
  const bend=deflection(tile,p,v,next,pins[3],end[3])
  // Outside a sector the relief sample can differ from the street
  // grade at the post. Each sector runs to its own measured contacts,
  // with the same midspan height and sag on either side of the join.
  const from=tile.owns(p),to=tile.owns(next),half=steps/2
  const first=from?0:half,last=to?steps:half
  const raw=q=>tile.relief.height(...q,tile.profiles,tile.airfields)
  const mid=from&&to?0:(raw(p)+raw(next))*.5+7.98
  const y=from?tile.h(p)+7.98:mid,h=to?tile.h(next)+7.98:mid
  for(let i=0;i<4;i++){
    const a=add(p,v,pins[i]),b=add(next,v,end[i])
    const dip=.6+Math.abs(standard[i])*.8
    let prev
    for(let j=first;j<=last;j++){
      const t=j/steps,bow=bend*arc(j)
      const height=y+(h-y)*((j-first)/(last-first))
      const q=[a[0]+(b[0]-a[0])*t-v[0]*bow,
        height-dip*4*t*(1-t),a[1]+(b[1]-a[1])*t-v[1]*bow]
      if(prev)tile.base.beam(prev,q,.021,0x272924,T.solid,3)
      prev=q
    }
  }
}
