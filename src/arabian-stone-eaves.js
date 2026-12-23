import {dot,scale,sub} from './geo.js'
import {T} from './surfaces.js'
import {outsideWall} from './facade-space.js'

// Work against the actual rib of a pitched wing. The largest part can
// sit at the back of a bent house, and a clipped return can belong to
// two pitches. Only follow the part which meets the street corner.
export function eaveSection(w,f,blocks){
  const {roof,index,len,q,u,out}=w
  if(!roof?.rise||roof.main||roof.reservation||len<3.93||w.gap<.873)return
  const rear=index>1&&index!==f?.p?.length-1
  // Exclude the short crossing walls at a notch or courtyard entrance.
  if(rear&&(!f?.p||dot(u,sub(f.p[1],f.p[0]))>-.5))return
  // If the front faces a party wall, do not run its side cheeks out
  // on their own. The street mesh can visit the flanks in either order.
  if(index&&(w.streetGap??outsideWall(f,0,w.levels,blocks)?.gap??0)<.873)return
  const start=q(0),atRight=index>1&&!rear
  for(const part of roof.parts||[roof]){
    if(part.ps.length!==4)continue
    for(let j=0;j<4;j++){
      const a=sub(part.ps[j],start)
      if(Math.abs(dot(a,out))>.003)continue
      const b=sub(part.ps[(j+1)%4],start)
      if(Math.abs(dot(b,out))>.003)continue
      const x=dot(a,u),z=dot(b,u)
      const l=Math.max(0,Math.min(x,z)),r=Math.min(len,Math.max(x,z))
      if(r-l<3.91||!index&&l>.003)continue
      const main=!roof.parts||part===roof.parts[0]
      const raised=main&&!j&&roof.shell?.shape==='saltbox'
      // Leave the rain channel on the raised side of a saltbox clear.
      const limit=raised?part.rise*(.29+.13*roof.shell.variation)-.169:part.rise
      const h=Math.min(roof.rise,limit,3.47)-.077
      if(h<.485)return
      const gable=!!(j%2&&!part.inset&&!roof.shell)
      return {l:l+.256,r:r-.256,h,gable,atRight,rear}
    }
  }
}

// On a stone gable, broad shoulders climb towards the ridge. On the
// draining slopes a broken head wall stands off the gutter. Extend the
// upper courses along both exposed flanks of the same measured wing.
const gable=[[.139,.619],[.264,.831],[.736,1],[.861,.831],[1,.619]]
const cheek=[[.176,.693],[.824,.969],[1,.693]]
const sides=[
  [[.316,.932],[1,.722]],
  [[.229,.633],[.841,.886],[1,.584]],
  [[.674,.812],[1,.622]],
  [[.201,.587],[.787,.834],[1,.627]]
]
const fronts=[
  [[.219,.966],[.365,.739],[.619,.441],[.768,.671],[1,.899]],
  [[.172,.684],[.469,.954],[.657,.727],[1,.538]],
  [[.276,.469],[.443,.711],[.794,.94],[1,.537]],
  [[.367,.839],[.684,.502],[1,.832]]
]

function course(a,w,section){
  const {l,r,h,atRight}=section,width=r-l
  const phase=((a.block>>>7)+(a.seed>>>11)%3)%4
  const cold=a.city?.mountain||a.city?.frozen
  const high=section.gable?h:h*(cold?.946:a.city?.arid?.998:.978)
  const reverse=w.index?atRight:!!(a.seed&64)
  let pattern
  if(section.gable)pattern=w.index?cheek:gable
  else if(w.index)pattern=sides[(phase+w.index)%sides.length]
  else pattern=fronts[phase]
  const stones=[]
  let start=0
  for(const [end,rise] of pattern){
    const left=reverse?r-width*end:l+width*start
    const right=reverse?r-width*start:l+width*end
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

// A recessed run of louvres sits below a continuous lime lintel. The
// stone piers and arched heads are still in the main street mesh when
// seen from the road across an orchard or the far side of the valley.
function atticLights(tile,a,w,stone,ink,quad){
  const {q,u,top}=w,{left,right,height}=stone
  const span=right-left,x=(left+right)/2
  const width=Math.min(5.86,span*.778),n=Math.min(5,Math.max(2,Math.round(width/1.106)))
  const h=Math.min(.926,height*.479),y=top+height-h-.248
  const l=x-width/2
  if(!tile){
    quad(q(l,.303),q(l+width,.303),y,y+h,ink)
    return
  }
  const m=tile.base,step=width/n
  m.panel(q(x,.303),u,y,width,h,ink,T.louver,n,1)
  m.panel(q(x,.308),u,y-.093,width+.217,.093,a.trim,T.ashlar)
  for(let i=0;i<=n;i++){
    const px=l+step*i
    m.panel(q(px,.312),u,y,.136,h,a.trim,T.ashlar)
    if(i)m.panel(q(px-step/2,.317),u,y+h*.514,step-.112,h*.486,a.trim,T.arch)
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
  const light=stones.reduce((best,s)=>s.height*(s.right-s.left)>best.height*(best.right-best.left)?s:best)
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
    const loft=w.index&&stones[i]===light&&width>2.171&&height>1.021
    if(loft&&(tile||width>4.27))atticLights(tile,a,w,stones[i],ink,quad)
    if(!tile){
      quad(a0,a1,top-.001,t,stone)
      continue
    }
    quad(a0,a1,top-.001,cap,stone)
    quad(a0,a1,cap,t,lip)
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
    if(!loft&&(!w.index||section.gable))vents(tile,w,a,stones[i],depth,ink)
  }
}
