import {at,scale} from './geo.js'
import {T} from './surfaces.js'

const bronze=[0xa87242,0x9e6c3d,0xc08750,0x966243]
const stone=[0xf7dfb4,0xf3e4cb,0xd2c8b3,0xf5ebd7]
const dark=[0x203e47,0x284b47,0x423633,0x213944]
const sides=[-1,1]

// The outer frame hangs from the floor beams. Leave an open passage
// below and return the last blade to the rear wall at the roof line.
function frame(a,w){
  const {levels,len,cols,y,dy,top,gap}=w
  if(gap<.484||cols<2||levels<3)return
  const phase=(a.seed>>>9)%4,glass=a.glazed
  const depth=Math.min(gap-.138,.947+phase*.158)
  const count=phase%2?3:2,step=len/cols
  const shade=dark[phase],trim=stone[phase],gold=bronze[phase]
  const rail=glass?gold:trim
  const start=y+dy+.281,high=top-.139
  const stacks=[]
  for(let i=0;i<=cols;i++){
    const corner=i===0||i===cols
    if(!corner&&i%count)continue
    const width=glass?(corner?.139:.254):(corner?.207:.395)
    const x=corner?i===0?width/2+.009:len-width/2-.009:i*step
    stacks.push({x,width})
  }
  const bands=[]
  for(let level=2;level<=levels;level++){
    if(level!==levels&&level%count!==1)continue
    const cap=level===levels,line=y+level*dy
    const b=line-(glass?.401:.549),t=cap?line+.215:line+.364
    bands.push({b,t,cap})
  }
  return {depth,shade,trim,gold,rail,start,high,stacks,bands}
}

// Share the exposed faces, including the actual floor cadence, with
// the skyline. Keep the returns and the brass fretwork at street range.
function panels(w,plan,quad,tile){
  const {q,u,len}=w,{depth:d,shade,trim,gold,rail,start,high,stacks,bands}=plan
  for(const {x,width} of stacks){
    const l=x-width/2,r=x+width/2
    quad(q(l,d),q(r,d),start,high,rail)
    if(!tile)continue
    for(const edge of [l,r]){
      tile.base.wall(q(edge,.054),q(edge,d),start,high-start,shade,T.metal)
    }
    tile.near.panel(q(x,d+.011),u,start,width*.372,high-start,gold,T.brass)
  }
  for(const {b,t,cap} of bands){
    const depth=d+.046
    quad(q(.014,depth),q(len-.014,depth),b,t,cap?trim:shade)
    if(!tile)continue
    const m=tile.base,n=tile.near
    const width=len-.028
    m.flat(q(len*.5,depth*.5),u,b,width,depth,shade,T.metal)
    if(cap)m.flat(q(len*.5,depth*.5),u,t,width,depth,trim,T.metal)
    n.panel(q(len*.5,depth+.011),u,b+.064,width,t-b-.153,cap?gold:trim,T.fret,Math.ceil(width/.476),1)
    m.panel(q(len*.5,depth+.019),u,t-.071,width,.071,gold,T.brass)
    if(cap)n.panel(q(len*.5,depth+.019),u,b+.044,width,.05,0xffcd82,T.tube)
    for(const x of [.014,len-.014])m.wall(q(x,.026),q(x,depth),b,t-b,shade,T.metal)
  }
}

// Spandrels in the rendered office wall have room for a deep fan of
// pleated sunscreen. The outer fold ends above the window aperture.
function blade(tile,w,o,plan){
  const {q,u}=w,{x,base,h,w:width}=o
  const {shade,trim,gold,depth}=plan
  const z=Math.min(depth-.026,.719),head=base+h+.041
  const half=width*.5+.079,m=tile.base,n=tile.near
  const rise=Math.min(.462,w.y+(o.level+1)*w.dy-.056-head)
  m.panel(q(x,.119),u,base-.211,2*half,.201,shade,T.metal)
  if(rise<.155)return
  for(const s of sides){
    const l=x+half*s
    m.wall(q(l,.046),q(l,z),base-.212,h+.272,shade,T.metal)
    n.panel(q(l,.013+z),u,base-.177,.093,h+.188,trim,T.ashlar)
    const tip=at(q(x,z),head),outer=at(q(l,z),head),back=at(q(l,.046),head+rise)
    m.tri(tip,outer,back,gold,T.brass)
    m.tri(tip,back,at(q(x,.046),head+rise),trim,T.screen)
  }
  n.flat(q(x,z*.5),u,base-.061,2*half,z,shade,T.metal)
}

// No posts in the walkway. The upper section of each pier unfolds into
// a cantilever, with dark stone down at the shopfronts and door.
function promenade(tile,a,w,gap){
  const {q,u,cols,len,y,dy,mid,dw}=w,m=tile.base,n=tile.near
  const step=len/cols,phase=(a.seed>>>9)%4
  const depth=Math.min(1.474,gap-.062),trim=stone[phase],shade=dark[phase],gold=bronze[phase]
  const line=y+dy+.011
  m.flat(q(len/2,depth/2),u,line,len,depth,shade,T.metal)
  m.panel(q(len/2,depth),u,line,len,.276,trim,T.ashlar,len*.462,.149)
  n.panel(q(len/2,depth+.011),u,line+.017,len,.063,gold,T.brass)
  for(let k=0;k<=cols;k++){
    const edge=k===0||k===cols
    const x=edge?k===0?.108:len-.108:k*step
    if(Math.abs(mid-x)<dw*.5+.426)continue
    const span=edge?.173:.347
    m.box(q(x,.136),y+.009,span,line-y,.258,shade,T.ashlar,u)
    n.panel(q(x,.273),u,y+.197,span*.587,line-y-.66,gold,T.screen,1,10)
    for(const s of sides){
      const p=(d,b)=>at(q(x+s*span*.44,d),line-b)
      n.tri(p(.182,.491),p(.182,0),p(depth-.061,0),gold,T.brass)
    }
    if(!edge&&k%2===0)n.panel(q(x,depth+.014),u,line+.084,span,.158,shade,T.screen)
  }
}

export function boulevardFront(tile,a,w,gap){
  if(gap<.331||w.dock)return
  if(w.front)promenade(tile,a,w,gap)
  if(w.levels>=20)return
  const plan=frame(a,{...w,gap})
  if(!plan)return
  if(!w.index)panels(w,plan,(p,q,b,t,c)=>tile.base.wall(p,q,b,t-b,c,T.metal),tile)
  else{
    const {q,u,top,len,dy,y,levels}=w
    const d=Math.min(plan.depth,.528)
    for(let i=2;i<=levels;i++){
      const line=y+i*dy
      tile.base.panel(q(len/2,d),u,line-.281,len,.351,plan.trim,T.ashlar,len*.479,.179)
      tile.near.flat(q(len/2,d/2),u,line-.281,len,d,plan.shade,T.metal)
    }
    tile.near.panel(q(len/2,d+.014),u,top-.223,len,.165,plan.gold,T.fret,Math.ceil(len/.312),1)
  }
  if(!a.glazed)for(const o of w.windows){
    if(!o.level)continue
    if(!w.index||o.level<3)blade(tile,w,o,plan)
    else tile.near.panel(w.q(o.x,.114),w.u,o.base-.144,o.w+.178,.136,plan.shade,T.metal)
  }
}

export function boulevardOutline(a,w,quad){
  const plan=frame(a,w)
  if(plan)panels(w,plan,quad)
}
