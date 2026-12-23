import {at,scale} from './geo.js'
import {T} from './surfaces.js'

const sides=[-1,1]

// Alternate a triangular sandrik with a segmental one over the principal
// storey. Both spring from the actual lintel, clear of the breakable pane.
function pediment(n,w,t,x,span,head,rise,curved){
  const half=span*.5
  const offsets=curved?[[0,1],[.56,.794],[1,.05]]:[[0,1],[1,.05]]
  const p=(s,j,h,d)=>at(w.q(x+half*s*offsets[j][0],d),head+offsets[j][1]*rise+h)
  for(const s of sides)for(let j=1;j<offsets.length;j++){
    const k=j-1
    n.quad(p(s,k,0,.191),p(s,j,0,.191),p(s,j,.084,.191),p(s,k,.084,.191),t.trim,T.slab)
    n.quad(p(s,k,0,.031),p(s,j,0,.031),p(s,j,0,.191),p(s,k,0,.191),t.shadow,T.slab)
  }
  n.panel(w.q(x,.206),w.u,head-.033,.169,rise+.143,t.trim,T.slab)
}

export function stoneWindows(tile,w,t){
  const {q,u,front,plaza,windows,levels}=w
  const m=tile.base,n=tile.near
  const street=front||plaza||w.facing>.83
  for(const {x,w:b,h,k,base,level,retail} of windows){
    if(retail||level>=(street?6:3))continue
    const span=b+.289,head=base+h
    const decorative=street&&!t.plain&&level<3
    const sill=decorative?.216:.164
    const mesh=street&&level<3?m:n
    mesh.panel(q(x,sill),u,base-.127,span,.116,t.trim,T.slab,span*.591,.107)
    if(level<3){
      n.flat(q(x,sill*.5),u,base-.011,span,sill,t.trim,T.slab)
      if(decorative)n.flat(q(x,sill*.5),u,base-.127,span,sill,t.shadow,T.slab)
    }
    const room=w.y+(level+1)*w.dy-head-(level===levels-1?.363:.184)
    if(room<.131)continue
    mesh.panel(q(x,.153),u,head+.013,span,.114,t.trim,T.slab,span*.591,.103)
    if(!decorative)continue
    for(const s of sides){
      const edge=x+s*(b*.5+.093)
      n.panel(q(edge,.136),u,base-.039,.099,h+.102,t.trim,T.plaster)
      n.wall(q(edge-s*.05,.058),q(edge-s*.05,.136),base,h,t.shadow,T.slab)
    }
    if(level===1&&room>.369){
      pediment(n,w,t,x,span+.087,head+.124,Math.min(.304,room-.244),t.curved||k%2===1)
    }else if(room>.226){
      n.panel(q(x,.163),u,head+.054,.216,.167,t.trim,T.slab)
      n.flat(q(x,.083),u,head+.013,span,.14,t.shadow,T.slab)
    }
  }
}

// Fit projecting baskets to one or two consecutive upper windows. Keep
// every railing below the glass, and over a shop lift the slab above its lamps.
export function ironBays(a,w,t){
  const bays=[]
  if(w.levels<2||w.cols<2||w.gap<1.35||!(w.front||w.facing>.86||w.plaza))return bays
  const pair=t.shop&&w.cols>3||w.cols%2===0&&!t.plain
  const first=Math.floor((w.cols-(pair?2:1))*.5)
  for(let j=1;j<Math.min(6,w.levels);j++){
    if(j>1&&(j%2===0||t.plain||j===w.levels-1&&a.seed%3===2))continue
    let k=first
    if(j>1&&w.cols>4&&(a.block>>>6)%2)k+=a.seed%2?1:-1
    const left=w.windows.find(o=>o.level===j&&o.k===k)
    const right=pair?w.windows.find(o=>o.level===j&&o.k===k+1):left
    if(!left||!right)continue
    const span=right.x-left.x+Math.max(left.w,right.w)+.344
    const mid=(left.x+right.x)*.5
    const shop=j===1&&w.front&&w.store
    if(mid-span*.5<(shop?.691:.211)||w.len-mid-span*.5<(shop?.691:.211))continue
    const base=left.base-(shop?.479:.701)
    const depth=Math.min(w.gap*.43,.57+(pair?.257:.114))
    bays.push({mid,span,base,depth,shop,top:left.base-.042,level:j})
  }
  return bays
}

export function ironBasket(tile,w,t,bay){
  const {q,u}=w,{span,mid,base,depth:d,top,shop,level}=bay
  const m=tile.base,n=tile.near
  const half=span*.5,height=top-base,edge=t.plain?0:.179
  const l=mid-half,r=mid+half
  const run=[[l,.029],[l,d-edge]]
  if(edge)run.push([l+edge,d],[r-edge,d])
  run.push([r,d-edge],[r,.029])
  const hinge=at(q(mid,.022),base),bottom=at(q(mid,.022),base-.097)
  for(let j=1;j<run.length;j++){
    const a=run[j-1],b=run[j]
    const start=q(...a),end=q(...b),h=Math.hypot(b[0]-a[0],b[1]-a[1])
    m.tri(hinge,at(start,base),at(end,base),t.base,T.slab)
    m.tri(bottom,at(end,base-.097),at(start,base-.097),t.shadow,T.slab)
    m.wall(start,end,base-.097,.097,t.trim,T.slab,h*.62,.096)
    m.wall(start,end,base+.059,height-.118,t.iron,T.iron,Math.ceil(h/.183),1)
    m.wall(start,end,top-.059,.059,t.iron,T.metal)
    m.wall(start,end,base,.059,t.iron,T.metal)
    n.pole(start,base-.017,height+.031,.029,t.iron,T.metal,4)
  }
  // A run of forged lozenges stands just proud of the vertical bars.
  const count=Math.max(2,Math.round((span-edge*2)/.477))
  const dx=(span-edge*2)/count
  for(let j=0;j<count;j++){
    const x=l+edge+(j+.5)*dx
    const point=(s,h,z)=>at(q(x+s*dx*.491,d+.013),base+height*h+z)
    for(const s of sides)for(const h of [.144,.859])
      n.quad(point(0,h,-.016),point(s,.5,-.016),point(s,.5,.016),point(0,h,.016),scale(t.iron,1.481),T.metal)
  }
  if(!shop)for(const s of sides){
    const x=mid+s*(half-.378)
    if(level===1&&w.front&&Math.abs(x-w.mid)<1.204)continue
    n.beam(at(q(x,.095),base-.336),at(q(x,d-.099),base-.099),.051,t.iron,T.metal,4)
  }
}
