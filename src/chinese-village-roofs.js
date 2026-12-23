import {add,at,dist,dot,middle,normal,scale,sub,unit} from './geo.js'
import {T} from './surfaces.js'
import {loftLight,loftOutline,villageStack} from './chinese-lofts.js'

// Limewashed party walls can continue over a gable. Finish a capped
// ridge just inside the masonry, leaving the tiles on the wall exposed.
// An open end rises from a broad saddle to a narrower fired clay tip.
function ridgeProfile(plan,part){
  const {left,right,inset,ps}=part,span=dist(left,right)
  if(part.pyramid||span<.91||part.depth<.8)return
  const axis=unit(sub(right,left)),across=normal(axis)
  const {curl}=plan.finish
  const foot=-Math.max(.113,.025+.27*part.rise/part.depth)
  const end=(i)=>{
    const x=t=>i?span-t:t
    if(!inset&&plan.fireWalls?.some(w=>w.p===ps[i]))return [[x(.067),.163,foot,.109]]
    const length=Math.min(.98,span*.232)
    if(length<.57)return [[x(.019),.167,foot,.109]]
    const h=length*curl
    // Bury the skirt in both pitches, even on a steep slate gable.
    // The upturn sits between the end of the roof and the nearest flue.
    const row=[
      [x(.054),.168+h,.104+h*.62,.046],
      [x(.135),.177+h*.49,foot,.116],
      [x(length*.62),.195+h*.112,foot,.125],
      [x(length),.167,foot,.109]
    ]
    return i?row.reverse():row
  }
  return {axis,across,rows:[...end(0),...end(1)]}
}

// The centre louvre replaces the exposed rectangular attic grille on a
// plain gable. A folded house may have an internal end in a roof valley.
function gableVent(tile,plan,part,y){
  if(plan.parts||plan.fireWalls||part.inset||part.rise<1.35||part.depth<4)return
  const {cold,cap,wood}=plan.finish,{ps,rise}=part
  const m=tile.base,n=tile.near,h=y+rise*.406,r=Math.min(.474,rise*.273)
  const center=middle(ps[0],ps[2])
  for(const [a,b] of [[ps[0],ps[3]],[ps[2],ps[1]]]){
    const p=middle(a,b),u=unit(sub(b,a)),v=normal(u)
    const out=dot(v,sub(p,center))<0?[-v[0],-v[1]]:v
    const q=(x,d)=>add(add(p,u,x),out,d)
    if(cold){
      m.panel(q(0,.036),u,h-r*.659,r*2.49,r*1.318,wood,T.wood)
      m.panel(q(0,.048),u,h-r*.491,r*2.13,r*.982,0x2d3334,T.louver)
      for(let i=-2;i<=2;i++)n.panel(q(i*r*.361,.062),u,h-r*.502,.041,r*1.004,wood,T.wood)
      n.box(q(0,.065),h-r*.734,r*2.75,.083,.155,cap,T.slab,u,true)
      continue
    }
    const point=(i,rad,d)=>at(q(Math.cos(i*Math.PI/4)*rad,d),h+Math.sin(i*Math.PI/4)*rad)
    for(let i=0;i<8;i++){
      m.tri(at(q(0,.033),h),point(i,r,.033),point(i+1,r,.033),0x252628,T.dark)
      n.quad(point(i,r*.817,.068),point(i+1,r*.817,.068),point(i+1,r,.068),point(i,r,.068),cap,T.stone)
    }
    n.panel(q(0,.048),u,h-r*.588,r*1.176,r*1.176,scale(wood,1.61),T.fret)
  }
}

function villageRidge(tile,plan,part,y){
  const shape=ridgeProfile(plan,part)
  if(!shape)return
  const {axis,across,rows}=shape,{cap,edge}=plan.finish
  const h=y+part.rise,m=tile.base,n=tile.near
  const pt=(x,d,z)=>at(add(add(part.left,axis,x),across,d),h+z)
  let last
  for(const [x,top,b,w] of rows){
    const row=[pt(x,-w,b),pt(x,-w,top),pt(x,w,top),pt(x,w,b)]
    if(!last||x===rows.at(-1)[0])m.quad(...row,cap,T.clay,.12,.16)
    if(last){
      const a=last.row,l=x-last.x
      for(let i=0;i<3;i++){
        m.quad(a[i],row[i],row[i+1],a[i+1],i===1?cap:edge,T.clay,l/1.38,.156)
      }
      if(b>0||last.b>0)m.quad(a[3],row[3],row[0],a[0],cap,T.clay,.17,.121)
      n.beam(last.tip,pt(x,0,top),.045,cap,T.clay,5)
    }
    last={x,b,row,tip:pt(x,0,top)}
  }
  gableVent(tile,plan,part,y)
}

function villageOutline(f,a,plan,seed,base,origin,vertex,indices,tenant){
  const distance=dist(origin,f.p[0])
  const point=(p,h,c)=>vertex(p[0]-origin[0],h,p[1]-origin[1],c,78)
  if(plan.finish.ridge&&distance<784){
    for(const part of plan.parts||[plan]){
      const shape=ridgeProfile(plan,part)
      if(!shape)continue
      const {axis,across,rows}=shape
      const side=dot(sub(origin,part.left),across)>0?1:-1
      const h=base+part.rise
      // A folded strip joins the visible foot to the far top edge.
      // Its width is still legible when looking down from a hill.
      let last
      for(const [x,top,b,w] of rows){
        const p=add(part.left,axis,x)
        const i=point(add(p,across,side*w),h+Math.max(0,b),plan.finish.edge)
        const j=point(add(p,across,-side*w),h+top,plan.finish.cap)
        if(last)indices.push(last[0],i,j,j,last[1],last[0])
        last=[i,j]
      }
    }
  }
  if(plan.finish.stack&&distance<984)loftOutline(f,plan,seed,tenant,base,point,indices,distance<641)
}

export function laneFinish(a,plan,finish,fabric){
  if(!plan.rise||plan.main||plan.shell||plan.pyramid||!a.lane&&!a.quay)return finish
  if(!plan.inset||plan.parts?.some(p=>!p.inset))finish.gable=a.c
  const tiled=finish.skin===T.greyTile||finish.skin===T.roof
  if(!tiled&&!fabric)return finish
  const {city,block,seed}=a
  const cold=city.frozen||city.mountain
  const warm=!cold&&(city.hot||city.port||city.humid)
  const sweep=warm&&(block>>>8)%4!==1
  finish.cap=a.roof
  finish.wood=a.ink
  finish.cold=cold
  finish.outline=villageOutline
  if(tiled){
    finish.ridge=villageRidge
    finish.curl=(sweep?.838:cold?.274:.512)*(.893+.041*((seed>>>5)%6))
    finish.edge=sweep&&(block>>>7)%3?0x874a38:scale(a.roof,1.397)
  }
  if(fabric){
    finish.stack=villageStack
    finish.dormer=loftLight
  }
  return finish
}
