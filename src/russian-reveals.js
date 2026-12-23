import {blockCore} from './russian-cores.js'
import {at,scale} from './geo.js'
import {T} from './surfaces.js'
import {windowStyles} from './horizon-windows.js'

// The ends of a large precast panel splay out from the balcony to the
// load-bearing cross wall. Leave a drainage channel at the building's
// corner and a narrow movement joint between abutting castings. The
// leading edges stay on the surveyed balcony and stair glazing lines.
export function crossWalls(a,w,plan,exposed){
  const {cols,levels,len,gap}=w
  const {point,slab,masonry,early,step,stacks,stair,series}=plan
  if(!point&&!slab&&(masonry||early||levels<4||a.quarter.district!=='estate'))return
  const pad=Math.min((step-1.68)*.5-.084,point?.732:slab?.653:.539)
  if(pad<.136)return
  const white=scale(a.trim,1.048-plan.wear*.147)
  const tile=scale(plan.accent,.816)
  const core=blockCore(a,w,plan,exposed)
  const bays=stair||core?[...stacks,stair||core]:stacks
  function profile(left,right,colour){
    const l=Math.round(left/step)*step,r=Math.round(right/step)*step
    const before=bays.some(b=>b.right<=left&&b.right>l-.25)
    const after=bays.some(b=>b.left>=right&&b.left<r+.25)
    return {left:Math.max(.081,l+(before?.052:-pad)),right:Math.min(len-.081,r+(after?-.052:pad)),colour}
  }
  if(plan.loggia)for(const b of stacks){
    b.cheeks=profile(b.left,b.right,white)
    b.infill=tile
    // Taper the underside of the first tray back to the cross wall.
    // Leave street awnings and lower neighbours their full allowance.
    if(!exposed&&(!w.front||w.store)&&w.dy>2.991)b.drop=Math.min(.456,w.dy-2.759)
  }
  if(stair)stair.cheeks=profile(stair.left,stair.right,series%2?white:tile)
  if(core){
    core.cheeks=stair?.cheeks??profile(core.left,core.right,white)
    plan.core=core
  }
  // On a plain gable end a narrow insulated bay carries the same
  // ceramic infill as the stair. It is a lining around the real windows,
  // never an extra balcony. Keep folded returns and lower roofs clear.
  if(bays.length||cols<3||levels-plan.start<2||gap<=.81&&!exposed||plan.juliet||w.dy<2.788)return
  const span=cols%2?1:2
  const left=(cols-span)*.5*step+.176,right=len-left
  const depth=Math.min(.389*(exposed?2.15:gap),slab?.548:.394)
  plan.reveal={left,right,depth,span,cheeks:profile(left,right,white),tile}
}

// The same four bearing points close the cap and soffit at both scales.
// Layout and bake must visit the same vertices even on a sloped parcel.
export function cheekCap(m,q,b,z,y,colour,texture=T.slab){
  const {left,right,cheeks}=b
  m.quad(at(q(cheeks.left),y),at(q(cheeks.right),y),at(q(right,z),y),at(q(left,z),y),colour,texture,
    right-left,z,[0,1,0])
}

export function loggiaSoffit(m,q,b,y,colour){
  const {left,right,depth:z,drop,cheeks}=b
  if(!drop)return cheekCap(m,q,b,z,y,colour)
  const a=at(q(cheeks.left),y-drop),c=at(q(cheeks.right),y-drop)
  const l=at(q(left,z),y),r=at(q(right,z),y)
  m.quad(a,c,r,l,colour,T.slab,right-left,z)
  m.tri(a,l,at(q(cheeks.left),y),cheeks.colour,T.precast)
  m.tri(c,at(q(cheeks.right),y),r,cheeks.colour,T.precast)
}

export function insulatedBay(m,w,plan){
  const b=plan.reveal
  if(!b)return
  const {left,right,depth:z,span,cheeks,tile}=b
  const {y,dy,q,levels,top,u}=w
  const low=y+dy*plan.start,mid=(left+right)*.5,width=right-left
  for(const side of ['left','right']){
    m.wall(q(cheeks[side]),q(b[side],z),low,top-low,cheeks.colour,T.precast)
  }
  cheekCap(m,q,b,z,top,cheeks.colour,T.seam)
  cheekCap(m,q,b,z,low,plan.concrete)
  // Keep the recessed lining outside the widest possible apartment pane,
  // even if the elevation has no generated opening on that floor.
  const edge=Math.min(.473,(plan.step-1.68)*.5-.236)
  for(const side of [-1,1])m.panel(q(mid+side*(width-edge)*.5,z),u,low,edge,top-low,tile,T.wallTile,edge,top-low)
  if(span===2)m.panel(q(mid,z),u,low,edge*2,top-low,tile,T.wallTile,edge*2,top-low)
  for(let j=plan.start;j<=levels;j++){
    const base=y+dy*j
    const bottom=j===plan.start?base:base-Math.min(.421,dy-2.566)
    const h=(j===levels?top:base+.587)-bottom
    m.panel(q(mid,z-.032),u,bottom,width,h,tile,T.wallTile,width,h)
    if(j<levels)m.panel(q(mid,z+.014),u,base+.522,width,.083,cheeks.colour,T.slab)
  }
}

export function insulatedOutline(w,plan,base,height,quad,cap){
  const b=plan.reveal
  if(!b)return
  const {q,levels}=w,{left,right,depth:z,span,cheeks,tile}=b
  const low=base+height*plan.start/levels,top=base+height
  const side=x=>quad(q(cheeks[x]),q(b[x],z),low,top,cheeks.colour)
  const l=side('left'),r=side('right')
  cap?.(l,r)
  quad(q(left,z),q(right,z),low,top,tile,6,{style:windowStyles.panel,seed:plan.seed,cols:span,start:plan.start})
}
