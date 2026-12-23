import {at,normal,scale} from './geo.js'
import {T} from './surfaces.js'
import {merchantParapet,merchantTrim,merchantVent} from './russian-parapets.js'

export function perimeterBlock(q){
  return q?.region==='ru'&&(q.district==='perimeter'&&['mansion','market','merchant','court'].includes(q.form)||
    q.district==='estate'&&(q.form==='row'||q.form==='court'))
}

// A block normally shares a builder. Surveyed construction dates, wall
// finishes and later renovations take priority over the street pattern.
export function streetOrder(a,d){
  const {quarter,block,seed}=a
  const row=quarter.district==='estate',brick=a.tex===T.brick,wood=a.tex===T.siding
  const shop=quarter.form==='merchant'||quarter.form==='market'
  const year=d?.year
  const simple=row?(quarter.form==='court'||seed%4===0):(block>>>6)%5===0
  const plain=wood||(year?year>=1957||year>=1918&&year<1933:simple)
  const curved=!plain&&(brick||shop||year>1861&&year<1918)
  const wear=d?.wear??.18
  const trim=scale(a.trim,1.037-wear*.21),shadow=scale(trim,.637)
  const base=scale([0x777269,0x6d6e70,0x826f65,0x696d65][(block>>>3)%4],1.05-wear*.27)
  const iron=[0x293637,0x302c2a,0x2b3945,0x30423b][(seed>>>9)%4]
  return {row,brick,wood,shop,plain,curved,trim,base,shadow,iron,year,roof:d?.roof}
}

// The attic is a short masonry screen over the central bays of the main
// facade. Its profile belongs to the lot, even on a street of attached houses.
export function atticPlan(a,w,t){
  if(w.index!==0||w.levels<2||w.len<6.71||w.gap<=.731||t.wood)return
  const k=(a.seed>>>7)%7
  if(t.plain&&!t.shop||!t.shop&&k===0||t.plain&&k>2)return
  const merchant=merchantParapet(a,w,t)
  if(merchant)return merchant
  const step=w.len/w.cols
  const span=Math.min(w.len-.83,8.66,Math.max(3.646,step*(w.cols>4?2.376:1.47)))
  const rise=t.plain?.762:Math.min(1.812,.538+span*.142)+(t.shop?.172:0)
  let profile
  if(t.plain||k===1)profile=[[-1,.59],[-.52,.59],[-.52,1],[.52,1],[.52,.59],[1,.59]]
  else if(!t.curved)profile=[[-1,.24],[0,1],[1,.24]]
  else if(k%2)profile=[[-1,.21],[-.68,.32],[-.44,.69],[-.32,.94],[0,1],[.32,.94],[.44,.69],[.68,.32],[1,.21]]
  else profile=[[-1,.26],[-.68,.26],[-.57,.57],[-.34,.881],[0,1],[.34,.881],[.57,.57],[.68,.26],[1,.26]]
  return {span,rise,profile}
}

// The lower edge meets the cornice, leaving the real roof and vents behind it.
function edges(w,g,top){
  const {profile,rise,span}=g
  const point=(i,d,offset=0)=>at(w.q(w.len*.5+profile[i][0]*span*.5,d),top+rise*profile[i][1]+offset)
  const foot=(i,d)=>at(w.q(w.len*.5+profile[i][0]*span*.5,d),top-.115)
  return {point,foot,z:.259}
}

// Share the arris between successive bays. A vertical step shares its
// foot, keeping a complete merchant frontage to at most 34 points.
function field(g,{point,foot,z},offset,put,indices){
  let lower,upper
  for(let j=0;j<g.profile.length;j++){
    const step=j&&g.profile[j-1][0]===g.profile[j][0]
    const l=step?lower:put(foot(j,z),j,false),h=put(point(j,z,offset),j,true)
    if(j&&!step)indices.push(lower,l,h,h,upper,lower)
    lower=l
    upper=h
  }
}

function screen(m,a,w,t,g,top){
  const frame=edges(w,g,top),{point,foot,z}=frame,{profile}=g
  // Keep courses level through every slope and aligned across the bays.
  const n=at(normal(w.u),0)
  const put=(p,i)=>m.vertex(p,n,(w.len+profile[i][0]*g.span)/5.1,(p[1]-top)/2.55,a.tex,a.c)
  field(g,frame,-.146,put,m.indices)
  for(let i=1;i<profile.length;i++){
    const j=i-1
    if(profile[j][0]!==profile[i][0]){
      m.quad(point(j,z,-.146),point(i,z,-.146),point(i,z),point(j,z),t.trim,T.slab)
      m.quad(foot(j,.009),point(j,.009),point(i,.009),foot(i,.009),t.shadow,T.plaster)
    }
    m.quad(point(j,.009),point(j,z),point(i,z),point(i,.009),a.roof,T.seam)
  }
  for(const i of [0,profile.length-1])
    m.quad(foot(i,.009),foot(i,z),point(i,z),point(i,.009),t.trim,T.slab)
}

export function atticOutline(a,w,t,top,origin,vertex,indices){
  const g=atticPlan(a,w,t)
  if(!g)return
  const put=(p,i,high)=>vertex(p[0]-origin[0],p[1],p[2]-origin[1],high?t.trim:a.c,78)
  field(g,edges(w,g,top),0,put,indices)
}

export function streetAttic(tile,a,w,t){
  const g=atticPlan(a,w,t)
  if(!g)return
  const {q,u,top,len}=w
  const m=tile.base,n=tile.near
  screen(m,a,w,t,g,top)
  if(g.merchant)merchantTrim(tile,a,w,t,g)
  const mid=len*.5
  const centre=g.merchant?Math.max(g.rise*.555,g.merchant.spring+.383):0
  if(t.year&&g.rise>1.06&&!t.plain&&a.seed%5){
    const s=g.merchant?1.238:1,level=g.merchant?top+centre-.364*s:top
    m.panel(q(mid,.282),u,level+.102*s,1.093*s,.527*s,t.trim,T.plaster)
    m.panel(q(mid,.291),u,level+.148*s,1.007*s,.433*s,t.iron,T.metal)
    tile.label?.(q(mid,.304),u,level+.168*s,.936*s,.391*s,String(t.year),t.iron,w.flip,{ink:t.trim})
  }else if(g.merchant)merchantVent(n,w,t,g,centre)
  else{
    const p=d=>at(q(mid,d),top+g.rise*.398)
    n.beam(p(.252),p(.319),g.rise*.193,t.trim,T.plaster,10,g.rise*.171,true)
    n.beam(p(.316),p(.349),g.rise*.129,t.iron,T.louver,10,g.rise*.112,true)
  }
}
