import {scale} from './geo.js'
import {T} from './surfaces.js'
import {windowStyles} from './horizon-windows.js'

// A workshop supplies a whole estate block. A solid fired-brick shaft,
// double-height precast frames or a stepped sand-lime brick head recur
// over its entrances and on one side of the transverse bearing wall.
const stock=[
  {body:0x994d38,field:0xae6047,skin:T.brick},
  {body:0xc2bdb1,field:0x645e58,skin:T.precast},
  {body:0xd7c9a7,field:0x884637,skin:T.brick}
]
export function blockCore(a,w,plan,exposed){
  const {stair,point,slab,stacks,step,start}=plan
  if(a.quarter.district!=='estate'||!point&&!slab||w.pitched||w.levels<5||w.dy<3.024)return
  const series=(a.block>>>9)%3,paint=stock[series]
  if(stair?.rise){
    const span=Math.round(stair.width/step),first=(w.cols-span)*.5
    return {series,paint,first,span,start:1,depth:stair.projection,rise:stair.rise,
      left:stair.left,right:stair.right,landing:true}
  }
  if(!point||w.index%2!==1||stacks.length!==1||w.levels-start<3||plan.juliet)return
  const b=stacks[0]
  const before=!!((a.block>>>8)&1),free=before?b.first:w.cols-b.last
  if(!free)return
  const span=Math.min(free,series===0?1:2),first=before?b.first-span:b.last
  const depth=Math.min((exposed?2.15:w.gap)*.436,series===0?.927:series===1?.827:.969)
  return {series,paint,first,span,start,depth,rise:0,
    left:first*step+.176,right:(first+span)*step-.176}
}

// Keep an unbroken vertical opening for each real window. A landing has
// its original roof vent and hood. The side volume ends flush beneath
// the eaves and the entire ground storey retains its ordinary fittings.
export function castCore(w,plan,y,top,quad,cap,tile){
  const c=plan.core
  const {q,u,levels}=w,{depth,series,start,span,first,rise,landing,paint}=c
  const {left:l,right:r}=c.cheeks
  const {step,seed,concrete}=plan
  const dy=(top-y)/levels,low=y+start*dy+(landing&&w.front&&w.store?.34:0)
  const high=top+rise,head=top-.378,mid=(l+r)*.5,width=r-l
  const margin=Math.min(.681,step*.5-.915)
  const insideL=first*step+margin,insideR=(first+span)*step-margin
  const split=series===2&&levels-start>=6?levels-2:0
  const shallow=split?depth*.566:depth
  const field=shallow*.726
  const shade=scale(paint.body,.73)
  const m=tile?.base,n=tile?.near
  function panel(a,b,bottom,end,col,mat){
    if(m)m.wall(a,b,bottom,end-bottom,col,mat)
    else return quad(a,b,bottom,end,col)
  }
  function shaft(b,t,z){
    // End walls have no projecting head. Their outer corners bound
    // one coded face per step. Keep the exact shoulder and its lid,
    // preserving window phase through the change of depth.
    if(!m&&!landing){
      const left=quad(q(l),q(l,z),b,t,paint.body)
      const right=quad(q(r),q(r,z),b,t,paint.body)
      cap?.(left,right)
      quad(q(l,z),q(r,z),b,t,paint.field,6,
        {style:windowStyles.panel,seed:seed+first,cols:span,start:(b-y)/dy,end:(t-y)/dy})
      return
    }
    const pier=(x,inside)=>{
      const side=panel(q(x),q(x,z),b,t,shade,paint.skin)
      panel(q(x,z),q(inside,field),b,t,paint.body,paint.skin)
      if(m)m.wall(q(inside,field),q(inside,.022),b,t-b,shade,T.slab)
      return side
    }
    const left=pier(l,insideL),right=pier(r,insideR)
    if(m)m.flat(q(mid,z*.5),u,t,width,z,0x565c59,T.seam)
    else cap?.(left,right)
  }
  if(split){
    const lip=y+split*dy-.29
    shaft(low,lip,depth)
    shaft(lip,high,shallow)
  }else shaft(low,high,depth)
  if(!m&&!landing)return
  panel(q(l,shallow+.013),q(r,shallow+.013),head,high,paint.body,paint.skin)
  if(!m){
    quad(q(insideL,field),q(insideR,field),low,head,paint.field,6,
      {style:windowStyles.landing,seed:seed+first,cols:span,start,end:levels-.125})
    if(rise)quad(q(l),q(r),top,high,shade)
  }else{
    m.flat(q(mid,depth*.5),u,low,width,depth,shade,T.slab)
    m.flat(q(mid,shallow*.5),u,head,width,shallow,shade,T.slab)
    m.wall(q(insideL,field),q(insideR,field),head-.077,.077,paint.field,paint.skin)
    if(span===2){
      const x=(first+1)*step
      m.panel(q(x,field+.029),u,low,2*margin,head-low,paint.body,paint.skin,margin,(head-low)*.45)
      for(const side of [x-margin,x+margin])m.wall(q(side,.022),q(side,field+.029),low,head-low,shade,T.slab)
    }
    if(rise){
      m.wall(q(l),q(r),top,rise,shade,paint.skin)
      m.panel(q(mid,shallow+.025),u,high-.563,width-.406,.414,0x313939,T.louver)
      m.panel(q(mid,shallow+.031),u,high-.111,width,.111,concrete,T.slab)
    }
  }
  for(let j=start;j<levels;j++){
    const base=y+j*dy
    const bottom=j===start?low:base-.421
    const pair=series===1&&j>start&&(j-start)%2===0
    if(pair){
      const z=depth+.019
      panel(q(l,z),q(r,z),bottom,base+.606,concrete,T.slab)
      if(m)m.flat(q(mid,z*.5),u,bottom,width,z,shade,T.slab)
    }else if(m)m.wall(q(insideL,field),q(insideR,field),bottom,base+.606-bottom,paint.field,paint.skin)
    if(!m)continue
    const d=pair?depth+.03:field+.054
    m.panel(q(mid,d),u,base+.584,width,.087,concrete,T.slab)
    const ledge=pair?m:n
    ledge.flat(q(mid,d*.5),u,base+.637,width,d,shade,T.slab)
  }
}
