import {dot,scale,sub} from './geo.js'
import {T} from './surfaces.js'
import {outsideWall} from './facade-space.js'

// Work against the actual rib of a pitched wing. The largest part can
// sit at the back of a bent house, and a clipped return can belong to
// two pitches. Only follow the part which meets the street corner.
export function eaveSection(w,f,blocks){
  const {roof,index,len,q,u,out}=w
  if(!roof?.rise||roof.main||roof.reservation||len<3.93||w.gap<.873)return
  if(index&&index!==1&&index!==f?.p?.length-1)return
  // If the front faces a party wall, do not run its side cheeks out
  // on their own. The street mesh can visit the flanks in either order.
  if(index&&(w.streetGap??outsideWall(f,0,w.levels,blocks)?.gap??0)<.873)return
  const start=q(0),atRight=index>1
  for(const part of roof.parts||[roof]){
    if(part.ps.length!==4)continue
    for(let j=0;j<4;j++){
      const a=sub(part.ps[j],start)
      if(Math.abs(dot(a,out))>.003)continue
      const b=sub(part.ps[(j+1)%4],start)
      if(Math.abs(dot(b,out))>.003)continue
      const x=dot(a,u),z=dot(b,u)
      const l=Math.max(0,Math.min(x,z)),r=Math.min(len,Math.max(x,z))
      if(r-l<3.91||(atRight?len-r:l)>.003)continue
      const main=!roof.parts||part===roof.parts[0]
      const raised=main&&!j&&roof.shell?.shape==='saltbox'
      // Leave the rain channel on the raised side of a saltbox clear.
      const limit=raised?part.rise*(.29+.13*roof.shell.variation)-.169:part.rise
      const h=Math.min(roof.rise,limit,3.04)-.077
      if(h<.485)return
      const gable=!!(j%2&&!part.inset&&!roof.shell)
      return {l:l+.256,r:r-.256,h,gable,atRight}
    }
  }
}

// On a stone gable, broad shoulders climb towards the ridge. On the
// draining slopes a broken head wall stands off the gutter. A short
// cheek turns the course round the corner onto the next bearing wall.
const gable=[[.166,.391],[.327,.749],[.673,1],[.834,.749],[1,.391]]
const cheek=[[.204,.439],[.796,.859],[1,.439]]
const fronts=[
  [[.219,.843],[.365,.568],[.619,.256],[.768,.508],[1,.789]],
  [[.172,.561],[.469,.917],[.657,.524],[1,.342]],
  [[.276,.349],[.443,.612],[.794,.867],[1,.437]],
  [[.367,.706],[.684,.311],[1,.709]]
]

function course(a,w,section){
  const {l,r,h,atRight}=section,width=r-l
  const phase=((a.block>>>7)+(a.seed>>>11)%3)%4
  const cold=a.city?.mountain||a.city?.frozen
  const high=section.gable?h:h*(cold?.831:a.city?.arid?.998:.917)
  const reverse=w.index?atRight:!!(a.seed&64)
  let pattern
  if(section.gable)pattern=w.index?cheek:gable
  else if(w.index)pattern=[[.387,.537],[1,.264]]
  else pattern=fronts[phase]
  const length=w.index&&!section.gable?Math.min(width*.56,3.57):width
  const stones=[]
  let start=0
  for(const [end,rise] of pattern){
    const left=reverse?r-length*end:l+length*start
    const right=reverse?r-length*start:l+length*end
    stones.push({left,right,height:high*rise})
    start=end
  }
  return reverse?stones.reverse():stones
}

// Recessed wood shutters vent the space under the eaves. The smaller
// ornamental courses follow the cut height and stop before the coping.
function vents(tile,w,a,stone,depth,ink){
  const {q,u,top}=w,{height:h,left,right}=stone
  const span=right-left,x=(left+right)/2,n=tile.near
  if(h<.57||span<.65)return
  if(h<1.01||span<1.34){
    n.panel(q(x,depth+.009),u,top+h-.342,span-.069,.157,a.trim,T.fret,Math.ceil(span/.226),1)
    return
  }
  const width=Math.min(.57,span*.253),height=Math.min(h*.415,.734)
  const head=top+h-.284
  const count=span>2.53?3:2
  const spacing=Math.min(width*1.442,(span-.167)/count)
  for(let i=0;i<count;i++){
    const cx=x+(i-(count-1)/2)*spacing
    n.panel(q(cx,depth+.007),u,head-height,width+.114,height+.105,a.trim,T.ashlar)
    tile.base.panel(q(cx,depth+.016),u,head-height+.046,width,height,ink,T.louver,1,1)
    n.panel(q(cx,depth+.024),u,head+.046-height*.514,width,height*.514,a.trim,T.arch)
  }
}

export function stoneEaves(a,w,f,quad,tile){
  const section=eaveSection(w,f,tile?.blocks)
  if(!section)return
  const {q,u,top}=w,stones=course(a,w,section)
  const depth=.292,back=.147,stone=scale(a.trim,a.city?.frozen?.771:.814)
  const ink=scale(a.ink,.839),lip=scale(a.trim,1.047),shade=scale(stone,.774)
  const m=tile?.base
  const first=stones[0].left,last=stones.at(-1).right
  if(m&&!w.front){
    // The front already has its broad limestone cornice. Carry the two
    // returns on ledges bonded into the flanks, below the roof covering.
    m.flat(q((first+last)/2,depth/2),u,top-.172,last-first,depth,shade,T.ashlar)
    m.wall(q(first,depth),q(last,depth),top-.172,.171,lip,T.ashlar)
    for(const x of [first,last])m.wall(q(x),q(x,depth),top-.172,.171,shade,T.ashlar)
  }
  for(let i=0;i<stones.length;i++){
    const {left,right,height}=stones[i],t=top+height
    const cap=t-Math.min(.155,height*.293),width=right-left
    const a0=q(left,depth),a1=q(right,depth)
    if(!tile&&(w.index||width<1.14||height<.664)){
      quad(a0,a1,top-.001,t,stone)
      continue
    }
    quad(a0,a1,top-.001,cap,stone)
    quad(a0,a1,cap,t,lip)
    if(!tile)continue
    // The eave beam ends .122 m out. Keep all masonry above the gutter
    // on its own side of that line, including the hidden back and ends.
    m.wall(q(right,back),q(left,back),top+.042,height-.042,shade,T.ashlar)
    const c=q((left+right)/2,(depth+back)/2)
    m.flat(c,u,t,width,depth-back,lip,T.ashlar)
    m.flat(c,u,top+.042,width,depth-back,shade,T.ashlar)
    for(const s of [-1,1]){
      const from=stones[i+s]?.height??.042,x=s<0?left:right
      if(from<height)m.wall(q(x,back),q(x,depth),top+from,height-from,stone,T.ashlar)
    }
    if(!w.index||section.gable)vents(tile,w,a,stones[i],depth,ink)
  }
}
