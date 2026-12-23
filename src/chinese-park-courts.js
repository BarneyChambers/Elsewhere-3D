import {add,at,lerp,middle,normal,random,scale,TAU} from './geo.js'
import {T} from './surfaces.js'
import {bedSpans,parkPlan} from './chinese-park-plans.js'
import {parkPavilion} from './chinese-pavilions.js'

const blossom=[0xde9557,0xd87986,0xdec3aa,0xcd4547]
const greens=[0x486139,0x4f693b,0x637632,0x40654b]

// Clipped azaleas edge the paving. They are low, soft ground cover,
// broken into short arcs wherever the mapped walks meet the court.
function flowerBed(tile,{a,b,i,first,last},theme){
  const m=tile.base,n=tile.near,r=random(theme+i*31)
  const ink=greens[theme%4],petals=blossom[(theme>>>5)%4]
  const point=(end,z,h)=>{
    const {p,d}=end
    const taper=(end===a?first:last)?.74:1
    return at(add(p,d,z*taper),tile.h(p)+h*taper)
  }
  const profile=[[-.346,-.101],[-.327,.211],[-.173,.367],[.191,.423],[.338,.196],[.373,-.105]]
  for(let j=0;j<5;j++){
    const c=scale(ink,r(.823,1.052)*(j===2?1.15:1))
    m.quad(point(a,...profile[j]),point(b,...profile[j]),
      point(b,...profile[j+1]),point(a,...profile[j+1]),c,T.hedge,.513,.39,null,0,j*.13)
  }
  for(const end of [a,b])if(end===a?first:last){
    const edge=profile.map(pair=>point(end,...pair))
    for(let k=1;k<5;k++)m.tri(edge[0],edge[k],edge[k+1],scale(ink,.876),T.hedge)
  }
  for(let k=0;k<5;k++){
    const t=(k+r(.05,.95))*.2,v=lerp(a.d,b.d,t),u=normal(v)
    const p=add(lerp(a.p,b.p,t),v,r(-.264,.224))
    const y=tile.h(p)+r(.321,.409)*(1-.26*((first?1-t:0)+(last?t:0)))
    const tip=(x,z,h)=>at(add(add(p,u,x),v,z),y+h)
    const c=scale(ink,r(.95,1.47))
    n.quad(tip(-.131,0,-.092),tip(.138,0,-.093),tip(.172,.082,.113),tip(-.131,.083,.103),c,T.leaf)
    if(r()<.32)continue
    const colour=scale(petals,r(.88,1.12))
    const center=tip(0,0,.047)
    const bloom=(angle,w)=>tip(Math.cos(angle)*w,Math.sin(angle)*w,.133)
    for(let j=0;j<5;j++){
      const a=TAU*j/5
      n.tri(center,bloom(a,.112),bloom(a+.967,.087),scale(colour,.88+.06*j),T.cloth)
    }
  }
}

export function parkCourt(tile,lot){
  const plan=parkPlan(tile,lot)
  if(!plan)return
  ;(tile.gardenCourts??=[]).push(plan)
  const {theme,shelter}=plan
  if(shelter&&tile.owns(shelter.p)){
    const seat=tile.fixtures.find(f=>f.type==='seat'&&f.id===shelter.id)
    if(seat)parkPavilion(tile,seat,theme)
  }
  for(const span of bedSpans(plan))if(tile.owns(middle(span.a.p,span.b.p)))flowerBed(tile,span,theme)
}
