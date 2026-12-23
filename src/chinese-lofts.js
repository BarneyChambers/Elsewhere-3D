import {add,at,dot,hash,normal,scale} from './geo.js'
import {T} from './surfaces.js'
import {cottageSurvey} from './attics.js'

// Keep each light within its surveyed bay. Its roof rejoins the main
// pitch at returnAt for the entire width, including both lifted corners.
function eyebrow(d,finish){
  const height=d.edge+d.apex
  const h=height-d.apex*.74
  const lift=Math.min(finish.cold?.073:.166,d.apex*.61)
  return {height,h,lift,lip:.154}
}

export function loftLight(tile,d,y,tex,colour,decor,plan){
  const {p,u,out,y0,half:w,returnAt:run}=d,m=tile.base,n=tile.near
  const {height,h,lift,lip}=eyebrow(d,plan.finish),base=y+y0
  const {wood,cap}=plan.finish
  const q=(x,z)=>add(add(p,u,x),out,z)
  const pt=(x,z,b)=>at(q(x,z),base+b)
  const face=dot(normal(u),out)<0?[-u[0],-u[1]]:u
  const seed=hash(Math.round(p[0]*11)+'/'+Math.round(p[1]*11),tile.seed)
  const frame=scale(wood,1.35)
  m.panel(p,face,base-.034,w*2,h+.034,wood,T.wood,w*.77,h*.42)
  const panes=d.wide&&w>1.02?2:1
  const glass=(w*2-.262)/panes-.109
  for(let j=0;j<panes;j++){
    const x=(j-(panes-1)*.5)*(glass+.109)
    m.panel(q(x,.016),face,base+.087,glass+.067,h-.175,frame,T.wood)
    m.panel(q(x,.029),face,base+.119,glass,h-.24,0x939500|((seed+47*j)&255),T.pane)
    for(let k=-1;k<=1;k++)n.panel(q(x+glass*.244*k,.041),u,base+.104,.036,h-.211,wood,T.wood)
    n.panel(q(x,.05),u,base+h*.637,glass,.036,wood,T.wood)
  }
  n.box(q(0,.044),base+.067,2*w-.115,.056,.119,frame,T.wood,u,true)

  const mid=.52*w
  for(const side of [-1,1]){
    const x=w*side
    m.tri(pt(x,0,-.026),pt(x,0,h+lift),pt(x,-run,height),wood,T.wood,run/2.54,h/2.54)
    m.tri(pt(x,0,h),pt(x,0,h+lift),pt(mid*side,0,h),wood,T.wood)
    n.panel(q(x-side*.054,.028),u,base,.095,h+lift-.067,frame,T.wood)
    n.beam(pt(x,0,.023),pt(x,-run,height),.035,cap,T.seam,4)
  }
  // Give the little eave its own soffit. The fascia follows each bend
  // instead of running straight through the lifted ends of the tile.
  let last
  for(const x of [-w,-mid,mid,w]){
    const b=Math.abs(x)===w?h+lift:h
    const row=[pt(x,-run,height),pt(x,0,b),pt(x,lip,b-.027),pt(x,lip,b-.112),pt(x,0,b-.085)]
    if(last){
      const du=(x-last.x)/3.69,uv=(last.x+w)/3.69,t=last.row
      m.quad(t[1],row[1],row[0],t[0],colour,tex,du,run/2.81,null,uv,.065)
      m.quad(t[2],row[2],row[1],t[1],colour,tex,du,.065,null,uv)
      m.quad(t[3],row[3],row[2],t[2],cap,T.clay,du,.041,null,uv)
      n.quad(t[4],row[4],row[3],t[3],wood,T.wood)
    }
    if(Math.abs(x)===w)n.quad(row[1],row[2],row[3],row[4],wood,T.wood)
    last={x,row}
  }
}

function flue(cold,brick,pots){
  const body=cold?scale(brick,.844):[0x716b63,0x716f66,0x696762][pots.length-1]
  return {body,rise:cold?.125:.182}
}

// A short hood on masonry piers shelters the stove flue. Keep the
// original width, centre, alignment and headroom of the chimney.
export function villageStack(tile,plan,y,{p,w,height,pots,brick}){
  const {u,rise,finish:{cap,cold}}=plan,v=normal(u),m=tile.base,n=tile.near
  const {body,rise:lift}=flue(cold,brick,pots)
  const foot=y+rise,head=foot+height,half=w*.5+.062
  const q=(x,z)=>add(add(p,u,x),v,z)
  const pt=(x,z,b)=>at(q(x,z),head+b)
  m.box(p,foot-.324,w,height+.282,.518,body,T.brick,u)
  m.box(p,head-.11,w+.119,.106,.638,scale(body,1.29),T.slab,u)
  m.box(p,head-.008,w-.061,.154,.428,0x252626,T.dark,u)
  n.box(p,foot-.22,w+.126,.266,.667,0x4b4a48,T.metal,u)
  for(const sign of [-1,1]){
    const x=half*sign
    n.box(q((half-.136)*sign,0),head-.014,.131,.166,.525,body,T.brick,u)
    m.tri(pt(x,-.33,.125),pt(x,.33,.125),pt(x,0,.125+lift),body,T.brick)
    m.quad(pt(-half,.33*sign,.125),pt(half,.33*sign,.125),pt(half,0,.125+lift),
      pt(-half,0,.125+lift),cap,T.greyTile,w/.87,.269)
  }
  m.flat(p,u,head+.125,half*2,.66,scale(cap,.72),T.slab)
  n.beam(pt(-half,0,.131+lift),pt(half,0,.131+lift),.044,cap,T.clay,5,.044,true)
}

// One low polygon per loft and a closed silhouette for the flue. The
// cottage survey reproduces the roof joiner's choices without rooms.
export function loftOutline(f,plan,seed,tenant,base,point,indices,detail){
  const survey=cottageSurvey(f,plan,seed,tenant)
  if(!survey)return
  const {cap,cold,wood,colour}=plan.finish
  const {chimney,lights}=survey
  if(chimney){
    const {w,p,height,pots,brick}=chimney,v=normal(plan.u)
    const {body,rise}=flue(cold,brick,pots)
    const lower=base+plan.rise-.2,upper=base+plan.rise+height+.125+rise
    const q=(x,z)=>add(add(p,plan.u,x),v,z)
    const rim=[]
    for(const sign of [-1,1])for(const side of [-1,1]){
      const a=q(sign*side*(w*.5+.062),sign*.33)
      rim.push(point(a,lower,body),point(a,upper,cap))
    }
    for(let i=0;i<8;i+=2){
      const j=(i+2)%8
      indices.push(rim[i],rim[j],rim[j+1],rim[j+1],rim[i+1],rim[i])
    }
    indices.push(rim[1],rim[3],rim[5],rim[5],rim[7],rim[1])
  }
  if(!detail)return
  for(const d of lights){
    const {p,u,out,half:w,returnAt:run}=d
    const {height,h,lift,lip}=eyebrow(d,plan.finish),y=base+d.y0
    const q=(x,z)=>add(add(p,u,x),out,z)
    const a=point(q(-w,0),y,wood),b=point(q(w,0),y,wood)
    const c=point(q(w,lip),y+h+lift-.027,cap),e=point(q(-w,lip),y+h+lift-.027,cap)
    const g=point(q(w,-run),y+height,colour),k=point(q(-w,-run),y+height,colour)
    indices.push(a,b,c,c,e,a,c,g,k,k,e,c,b,c,g,e,a,k)
  }
}
