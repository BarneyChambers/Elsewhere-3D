import {scale} from './geo.js'
import {T} from './surfaces.js'

const bronze={tile:0x713e2d,ceramic:0xd5b991,alloy:0x55433a}
const units=[
  {tile:0x326261,ceramic:0xe8e4ce,alloy:0xb9c6c2},
  {tile:0x834832,ceramic:0xe6d1af,alloy:0xc0b6a3},
  {tile:0x3d5b70,ceramic:0xe7dec7,alloy:0xc1c9c9}
]

// The central door is in the middle of either a bay or a pair of bays.
// Keep that run free of laundry. A later enclosed balcony sits opposite
// an open iron one on long faces, with the same centres as the real sash.
export function unitBays(a,w,step,phase,put){
  const {cols,front,store,dock}=w
  const start=Math.floor((cols-1)*.5),end=cols-start
  const left=phase%2===0,offset=cols>8&&phase%3?1:0
  const wide=Math.min(start-offset,cols>=10?3:2)
  const narrow=cols>=8?2:1
  const wideL=left?offset:cols-offset-wide
  const narrowL=left?cols-offset-narrow:offset
  const old=a.tex===T.ashlar||a.tex===T.brick&&phase%3===0
  const palette=old?bronze:units[(a.block>>>13)%units.length]
  if(cols>=6)put(narrowL,narrowL+narrow)
  put(wideL,wideL+wide,true)
  const landing=front&&!store&&!dock?{start,end,l:start*step+.107,r:end*step-.107}:null
  return {palette,landing}
}

export function unitLanding(tile,w,plan){
  const {q,u,levels,y,dy,top}=w
  const {tile:paint,ceramic}=plan.unit.palette
  const {l,r}=plan.unit.landing
  const m=tile.base,n=tile.near
  const span=r-l,mid=(r+l)*.5,low=y+dy-.118
  for(const x of [l,r]){
    const dir=x===l?1:-1
    m.panel(q(x+dir*.067,.353),u,low,.134,top-low,ceramic,T.wallTile,.172,(top-low)/2.8)
    m.wall(q(x,.041),q(x,.353),low,top-low,paint,T.precast)
  }
  // Pierced concrete blocks back the little landing windows. The
  // field ends below the window, including the uppermost vent.
  for(let j=1;j<levels;j++){
    const h=y+dy*j,drop=j===1?.118:.393
    m.panel(q(mid,.283),u,h-drop,span,drop+.704,paint,T.wallTile,span*.413,.38)
    m.panel(q(mid,.294),u,h+.086,span-.181,.515,ceramic,T.screen,Math.round(span*2.03),1)
    n.flat(q(mid,.146),u,h-drop,span,.282,scale(paint,.714),T.slab)
  }
  m.panel(q(mid,.354),u,top-.263,span,.291,ceramic,T.precast)
  m.flat(q(mid,.18),u,top-.263,span,.348,paint,T.slab)
  m.flat(q(mid,.18),u,top+.028,span,.348,ceramic,T.slab)
  if(span>4.5)m.panel(q(mid,.336),u,low,.272,top-low,ceramic,T.wallTile)
}

// A retrofit encloses the short sides of an existing washing gallery.
// Partitions follow only the solid dividers between openable windows.
export function unitGallery(tile,w,plan,bay,first){
  const {q,u,levels,y,dy,top}=w,{step,depth:d}=plan
  const {tile:paint,ceramic,alloy}=plan.unit.palette
  const {mid,span,left,right}=bay
  const m=tile.base,n=tile.near
  const low=y+first*dy-.097
  for(const x of [left,right])m.wall(q(x,.017),q(x,d),low,top-low,scale(paint,.77),T.precast)
  for(let col=bay.first;col<=bay.last;col++){
    const x=col===bay.first?left+.062:col===bay.last?right-.062:col*step
    m.panel(q(x,d+.016),u,low,.124,top-low,alloy,T.metal)
    n.wall(q(x,.083),q(x,d),low,top-low,paint,T.metal)
  }
  for(let level=first;level<levels;level++){
    const h=y+dy*level
    const infill=(plan.phase+level)%4===0?ceramic:paint
    m.flat(q(mid,d*.5),u,h-.097,span,d,scale(ceramic,.688),T.slab)
    m.panel(q(mid,d),u,h-.097,span,.258,ceramic,T.precast)
    m.panel(q(mid,d),u,h+.161,span,.519,infill,T.wallTile,span*.522,.301)
    m.panel(q(mid,d),u,h+.68,span,.095,alloy,T.metal)
    // A shallow band of obscure glass begins above the upstairs sash.
    const lintel=h+dy-(level===levels-1?.191:.097)
    const vent=Math.min(.319,lintel-h-2.625)
    if(vent>.106){
      m.panel(q(mid,d),u,lintel-vent,span,vent,0x48616c,T.frosted)
      n.panel(q(mid,d+.006),u,lintel-vent,span,.041,alloy,T.metal)
    }
  }
  m.flat(q(mid,d*.5),u,top-.155,span,d,paint,T.slab)
  m.panel(q(mid,d+.02),u,top-.191,span,.239,alloy,T.metal)
}
