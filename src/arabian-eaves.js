import {at,bounds,clip,dot,hits,inShape,pad,sub,width} from './geo.js'
import {T} from './surfaces.js'
import {hangingLamp} from './medina.js'

const walks=new Set(['footway','steps','pedestrian','path','cycleway'])
const brass=0xc49956
const canvas=[0xbd693a,0x2d7470,0xa95635,0xb1864c,0x284f62]

// Clip whole road segments in the shop's frame. A narrow corner of an
// angled delivery lane can enter the overhang between two sampled points.
function vehicleLane(tile,w,depth){
  const {q,u,out,len}=w
  const origin=q(0),box=bounds([origin,q(len),q(0,depth),q(len,depth)])
  const local=p=>{
    const d=sub(p,origin)
    return [dot(u,d),dot(out,d)]
  }
  for(const f of tile.paths||[]){
    const {tags:t,p}=f
    if(t.tunnel||walks.has(t.highway))continue
    const reach=width(t)*.5+.36
    if(!hits(pad(box,reach),f.box))continue
    const clear=[-reach,-reach,len+reach,depth+reach]
    for(let i=1;i<p.length;i++)if(clip(local(p[i-1]),local(p[i]),clear))return true
  }
  return false
}

// The shopping street has the door and its own canopy. Only the opposite
// face, looking into an actual public square, can carry a second eave.
// Reserve the full rear service wall on buildings large enough for the
// escape stairs, including the final ladder just above the first floor.
export function squareEave(tile,a,w,finish){
  const {q,u,out,cols,len,gap,dy,y}=w
  if(!w.plaza||w.front||!w.store||w.dock||w.bay||w.holes?.some(h=>h.door)||
    gap<1.12||len<5||w.levels>=3&&cols>=4&&len>=10.9)return
  const mid=q(len*.5)
  if(!tile.courts?.some(c=>inShape(mid,c.area)&&dot(out,sub(c.p,mid))>4))return
  const {cold,wood,glaze,stone}=finish
  const depth=Math.min(gap-.176,cold?1.28:a.city.hot||a.city.arid?1.94:1.711)
  const high=y+Math.min(3.178,dy-.076)
  const low=high-(cold?.251:.132)
  const foot=high-.552
  if(w.windows.some(o=>!o.level&&o.base+o.h>foot-.068))return
  if(vehicleLane(tile,w,depth+.123))return
  const steps=Math.ceil(len/.924)
  let floor=y
  for(let i=0;i<=steps;i++)for(const z of [.19,depth*.55,depth+.107])
    floor=Math.max(floor,tile.h(q(len*i/steps,z)))
  if(Math.min(foot,low-.393)<floor+2.41)return

  const m=tile.base,n=tile.near
  const l=.331,r=len-l,span=r-l
  const hue=canvas[(a.seed>>>4)%canvas.length]
  const cloth=!cold&&a.pattern.entrance===1
  const reed=!cold&&!cloth&&a.pattern.windows%2===0
  const colour=cold?glaze:cloth?hue:wood
  const tip=j=>j===0?l:j===cols?r:j*len/cols
  for(let j=0;j<=cols;j++){
    const x=tip(j)
    const wall=at(q(x,.028),high-.063),end=at(q(x,depth+.094),low-.058)
    m.beam(wall,end,.076,wood,T.wood,5,.067,true)
    n.box(q(x,.103),foot,.158,high-foot,.206,wood,T.woodwork,u)
    n.beam(at(q(x,.153),foot+.064),at(q(x,depth*.792),low-.058),.054,wood,T.wood,4)
    if(j===Math.ceil(cols/2)&&low>floor+2.877)
      hangingLamp(tile,q(x,depth-.262),u,low-.457,.841)
    if(!j)continue
    const left=tip(j-1),step=x-left
    const panel=(s,t,tint,tex)=>{
      const p=(k,z)=>at(q(k,z*depth),high+(low-high)*z)
      const a=p(left,s),b=p(x,s),c=p(x,t),d=p(left,t)
      const repeat=tex===T.screen?Math.round(step/.123):step*.92
      const pitch=tex===T.screen?2:(t-s)*depth*.91
      if(w.flip>0)m.quad(d,c,b,a,tint,tex,repeat,pitch)
      else m.quad(a,b,c,d,tint,tex,repeat,pitch)
    }
    if(reed){
      panel(0,.611,wood,T.boards)
      panel(.611,.769,stone,T.screen)
      panel(.769,1,wood,T.boards)
    }else panel(0,1,colour,cold?T.seam:cloth?T.cloth:T.boards)
    if(cloth)n.panel(q(left+step*.5,depth+.021),u,low-.39,step,.219,hue,T.arch)
  }
  m.panel(q(len*.5,depth),u,low-.192,span,.216,wood,T.woodwork,span*.819,.32)
  m.panel(q(len*.5,depth+.011),u,low-.162,span,.149,cloth?hue:glaze,T.azulejo,Math.round(span/.164),1)
  if(!cloth)m.panel(q(len*.5,depth),u,low-.361,span,.172,cold?wood:stone,T.fret,Math.round(span/.188),1)
  n.panel(q(len*.5,depth+.014),u,low+.018,span,.037,brass,T.brass)
  for(const x of [l,r])n.pole(q(x,depth+.069),low-.244,.307,.037,brass,T.brass,5,.029)
  return true
}
