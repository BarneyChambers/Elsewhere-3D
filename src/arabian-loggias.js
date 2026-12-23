import {at,dist,scale} from './geo.js'
import {outsideWall} from './facade-space.js'
import {T} from './surfaces.js'

const profile=[[1,0],[1,.336],[.684,.682],[0,.922]]
export const loggiaEnd=(a,f)=>(a.seed>>>8)%2?1:f.p.length-1

// The lower stone arcade occupies one or two floors. Carry its upper
// gallery on the same bay lines, turning over one exposed end wall.
// The other end and the service yard stay open to the weather.
export function hillLoggia(a,w,f,blocks){
  const {index,gap,cols,levels,len,dy,top,y}=w
  if(a.quarter.form!=='walkup'||f?.tags.building!=='apartments'||f.tags['roof:shape']!=='flat'||
      w.pitched||w.roof?.rise||levels<4||dy<3.08||cols<3||gap<1.57)return
  const hand=(a.seed>>>8)%2,side=index!==0
  if(side&&(index!==loggiaEnd(a,f)||dist(f.p[0],f.p[1])<5||
    (w.streetGap??outsideWall(f,0,levels,blocks)?.gap??0)<.873))return
  const cold=a.city.frozen||a.city.mountain
  const count=Math.min(cols-2,side?2:cold?3:3+a.pattern.tier%2)
  const step=len/cols,first=Math.floor((cols-count+hand)/2)
  const l=first*step+.022,r=(first+count)*step-.022
  const start=side?Math.max(2,levels-3):a.variant===2?2:3
  const low=y+start*dy-.097
  const depth=Math.min(gap*(side?.428:.49)-.073,cold?.773:1.04)
  const height=top+(side?.613:cold?.713:1.019)+.133*(a.pattern.tier%3)
  return {first,count,step,l,r,low,start,depth,height,cold}
}

// Paired openings admit the breeze over the slab. Keep the arch deeper
// than its shadow line so it reads from the roof as well as the street.
function windLights(tile,w,bay,h,t,stone,shade){
  const {q,u}=w,{l,r,depth:d,count}=bay,m=tile.base,n=tile.near
  const z=d-.129,span=r-l,step=span/(2*count),radius=step*.376,b=h+.147
  m.panel(q((l+r)/2,z),u,h,span,b-h,stone,T.ashlar,span*.49,.069)
  for(let k=0;k<count*2;k++){
    const x=l+step*(k+.5)
    for(const sign of [-1,1]){
      const point=(j,back=false,top=false)=>{
        const [a,c]=profile[j]
        return at(q(x+sign*a*radius,z-(back?.127:0)),top?t:b+c*(t-b))
      }
      const end=x+sign*step*.5,leg=x+sign*radius
      m.wall(q(leg,z),q(end,z),b,t-b,stone,T.ashlar)
      for(let i=0;i<3;i++){
        if(i)m.quad(point(i),point(i+1),point(i+1,false,true),point(i,false,true),stone,T.ashlar,.18,.29)
        n.quad(point(i),point(i,true),point(i+1,true),point(i+1),shade,T.ashlar,.078,.137)
      }
    }
  }
}

// Two deep stone jambs carry the screen wall. Its capping projects clear
// of the stock coping, leaving the entire walkable terrace unoccupied.
export function loggiaFaces(a,w,f,quad,cap,tile,used,wood){
  const bay=hillLoggia(a,w,f,tile?.blocks)
  if(!bay)return
  const {first,count,step,l,r,low,start,depth:d,height,cold}=bay
  const {q,u,top,y,dy,levels}=w
  const tint=scale(a.trim,.859),shade=scale(tint,.673),lip=height-.188
  const edges=[l,r],back=.249,front=d+.067,head=top-.114
  const band=(z,b,h,c)=>quad(q(l,z),q(r,z),b,h,c)
  for(const x of edges){
    const end=x===l?x:x-.204
    quad(q(end,d+.014),q(end+.204,d+.014),low,lip,a.trim)
    quad(q(x,.035),q(x,d+.014),low,head,tint)
    quad(q(x,back),q(x,front),head,height,tint)
  }
  const fore=band(front,lip,height,a.trim),rear=band(back,lip,height,tint)
  cap?.(fore,rear)
  if(!w.index&&(a.variant%2||count===1)){
    const offset=Math.floor((count-1+(a.seed>>>8)%2)/2)
    const start=l+offset*step+.089,end=start+step-.222,peak=height+.389
    const block=z=>quad(q(start,z),q(end,z),height,peak,tint)
    const raised=block(d),inner=block(back)
    cap?.(raised,inner)
    if(tile){
      for(const x of [start,end])tile.base.wall(q(x,back),q(x,d),height,peak-height,shade,T.ashlar)
      const c=(start+end)/2
      tile.base.flat(q(c,(d+back)/2),u,peak,end-start,d-back,a.trim,T.ashlar)
      tile.near.panel(q(c,d+.006),u,height+.069,end-start-.177,.223,wood,T.fret,Math.round(step/.233),1)
    }
  }
  band(d,head-.181,head,a.trim)
  for(let level=start;level<levels;level++){
    const base=y+dy*level-.097
    band(d,base,base+.192,tint)
  }
  if(!tile)return
  const m=tile.base,n=tile.near,c=(l+r)*.5,span=r-l
  const rhythm=Math.round(span/.222)
  const panel=(z,b,t,col,tex,k=1,h=1)=>m.panel(q(c,z),u,b,span,t-b,col,tex,k,h)
  const lid=(b,col)=>m.flat(q(c,(back+front)/2),u,b,span,front-back,col,T.ashlar,span*.517,.327)
  lid(height,a.trim)
  lid(lip,shade)
  if(!cold&&!w.index&&(a.city.hot||a.variant!==3))windLights(tile,w,bay,head,lip,tint,shade)
  else panel(d-.129,head,lip,cold?tint:wood,cold?T.fret:T.screen,rhythm,cold?1:4)
  m.flat(q(c,d*.5),u,head-.181,span,d,shade,T.slab,span*.41,d*.41)
  n.flat(q(c,d*.5),u,head,span,d,tint,T.slab)
  n.panel(q(c,front+.005),u,lip+.057,span,.074,wood,T.woodwork)
  for(const o of w.windows)if(o.level>=start&&o.k>=first&&o.k<first+count)used.add(o)

  for(let i=0;i<=count;i++){
    const edge=i===0||i===count,x=!i?l+.102:i===count?r-.102:(first+i)*step
    const width=edge?.204:.157
    if(!edge)m.panel(q(x,d+.014),u,low,width,lip-low,a.trim,T.ashlar,.132,(lip-low)*.447)
    for(const sign of [-1,1]){
      if(!i&&sign<0||i===count&&sign>0)continue
      const end=x+sign*width/2
      m.wall(q(end,d-.165),q(end,d+.014),low,lip-low,shade,T.ashlar)
    }
    if(edge){
      const support=z=>at(q(x,z),low)
      n.tri(support(.041),support(d),at(q(x,.041),low-.445),shade,T.ashlar)
    }
  }
  for(let level=start;level<levels;level++){
    const floor=y+dy*level,base=floor-.097,seat=base+.192
    const ceiling=level+1===levels?head-.181:floor+dy-.097
    m.flat(q(c,d*.5),u,base,span,d,shade,T.slab)
    n.flat(q(c,d*.5),u,seat,span,d,tint,T.ashlar)
    panel(d-.069,seat,floor+.689,wood,cold?T.fret:T.screen,rhythm,cold?1:3)
    n.panel(q(c,d-.043),u,floor+.684,span,.067,wood,T.woodwork)
    // Every open head starts above the widest real sash at y + 2.51.
    const spring=floor+2.553
    if(cold)panel(d-.048,spring,ceiling,tint,T.ashlar,count,.266)
    else for(let i=0;i<count;i++){
      const width=span/count
      m.panel(q(l+(i+.5)*width,d-.048),u,spring,width,ceiling-spring,tint,T.arch)
    }
    n.panel(q(c,d+.023),u,spring-.014,span,.081,wood,T.woodwork)
    n.flat(q(c,d-.031),u,spring-.014,span,.108,shade,T.woodwork)
  }
}
