import {at,scale} from './geo.js'
import {T} from './surfaces.js'
import {exchangeBase,exchangeCap,exchangeFinish} from './russian-exchange.js'
import {tradeBlade} from './russian-signs.js'
import {officeAxis} from './russian-office-bays.js'
import {pressedPanels} from './russian-transfer.js'
import {exchangeSteel} from './russian-tower-walls.js'

// The granite and limestone offices predate much of the curtain wall.
// Pair the recessed ribbon windows between closely spaced blade piers,
// or turn the old ministry's narrow columns across a long frontage.
function stonePiers(tile,a,w,t,axis){
  const {q,u,y,len,cols,top,dy,gap}=w
  const m=tile.base,n=tile.near,step=len/cols
  const start=y+dy+.317,h=top-start-.298
  const chamfer=t.early?.106:.066
  for(let i=0;i<=cols;i++){
    if(i===axis?.first||i===axis?.last)continue
    const end=i===0||i===cols
    const wide=end||(t.early?i%2===a.variant%2:(i+a.variant)%3===0)
    const width=end?.347:wide?.722:.293
    const x=end?(i?len-width*.5:width*.5):i*step
    const depth=Math.min(gap*.441,wide?t.early?.584:.383:.198)
    const from=x-width*.5,to=x+width*.5
    const colour=wide?t.stone:t.ink
    m.wall(q(from,depth),q(to,depth),start,h,colour,wide?T.dressedStone:T.metal)
    if(!wide)continue
    for(const side of [from,to])m.wall(q(side,.056),q(side,depth),start,h,t.granite,T.slab)
    if(!end){
      n.panel(q(x,depth+.024),u,start+.118,width-2*chamfer,h-.266,t.early?t.trim:t.metal,T.dressedStone)
      if(!t.early)n.panel(q(x,depth+.036),u,start+.118,.042,h-.266,t.trim,T.metal)
    }
    n.flat(q(x,depth*.5),u,start,width,depth,t.ink,T.metal)
  }
}

function ribbon(tile,w,t){
  const {q,u,levels,y,dy,len,windows}=w
  const m=tile.base,n=tile.near,mid=len*.5
  let prev
  for(const cut of windows){
    const {level,x,w:b,base,h}=cut
    if(!level)continue
    if(!t.early&&prev?.level===level){
      const l=prev.x+prev.w*.5+.029,r=x-b*.5-.029
      if(r>l)m.wall(q(l,.053),q(r,.053),base,h,t.ink,T.metal)
    }
    prev=cut
    if(level>3)continue
    for(const s of [-1,1]){
      const edge=x+s*(b*.5+.016)
      n.wall(q(edge,.057),q(edge,.167),base,h,t.ink,T.metal)
      n.panel(q(edge+s*.036,.169),u,base,.072,h,t.metal,T.metal)
    }
    n.flat(q(x,.097),u,base-.017,b+.218,.184,t.metal,T.metal)
  }
  for(let j=1;j<levels;j++){
    const base=y+dy*j
    const cap=j===levels-1,head=base+2.533
    m.panel(q(mid,.123),u,base+.596,len,.193,t.ink,T.metal)
    m.panel(q(mid,.138),u,head,len,.168,t.ink,T.metal)
    if(j===1)continue
    const split=t.early?cap:j%3===0
    const col=split?t.granite:t.stone
    const z=split?.206:.106
    m.panel(q(mid,z),u,base-.396,len,split?.672:.419,col,T.dressedStone)
    if(split){
      n.flat(q(mid,z*.5),u,base-.396,len,z,t.ink,T.metal)
      n.panel(q(mid,z+.033),u,base+.131,len,.067,t.metal,T.metal)
    }
  }
}

export function stoneOffice(tile,f,a,w){
  if(w.gap<.315||w.levels<2)return
  const t=exchangeFinish(a,w.fabric),axis=officeAxis(a,w,t)
  exchangeBase(tile,w,t)
  stonePiers(tile,a,w,t,axis)
  ribbon(tile,w,t)
  exchangeCap(tile,a,w,t,axis)
  const {q,u,top,len,gap}=w
  const d=Math.min(.617,gap*.46),m=tile.base
  m.panel(q(len*.5,d),u,top-.336,len,.487,t.early?t.stone:t.ink,T.dressedStone)
  m.flat(q(len*.5,d*.5),u,top-.336,len,d,t.granite,T.slab)
  m.flat(q(len*.5,d*.5),u,top+.151,len,d,t.metal,T.metal)
  m.panel(q(len*.5,d+.017),u,top+.058,len,.098,t.metal,T.metal)
  if(w.front&&!w.dock&&w.store)tradeBlade(tile,a,{...w,type:w.type==='commercial'?'office':w.type},null,w.dy*2-.281)
}

// The curtain panes are fixed by the room builder. Opaque steelwork fits
// inside the 320 mm piers and 940 mm between adjacent storeys, including
// the smaller first-floor lights over occupied shops and public offices.
export function exchangeGlass(tile,a,w,gap){
  const t=exchangeFinish(a)
  const {q,u,len,cols,dy,y,levels,top}=w
  const m=tile.base,n=tile.near,step=len/cols
  const high=levels>=20,slim=Math.min(1,gap*.896)
  const steel=high&&exchangeSteel[a.variant]
  // The folded flashing starts at the same surveyed roof corners used
  // by the horizon. At party walls its lip stands flush with the roof.
  if(high){
    const d=.284*slim
    m.quad(at(q(0),top),at(q(len),top),at(q(len,d),top+.049),at(q(0,d),top+.049),t.metal,T.metal)
  }
  if(gap<.257)return
  const shaft=y+dy+.426,h=top-shaft-.199
  if(w.windows)exchangeBase(tile,{...w,gap},t)
  if(!high)exchangeCap(tile,a,{...w,gap},t)
  const seam=scale(t.ink,.741)
  for(let i=0;i<=cols;i++){
    const corner=i===0||i===cols
    const feature=corner||!high&&(i+a.variant)%3===0
    const width=corner?.148:feature?.251:.097
    const x=corner?(i?len-width*.5:width*.5):i*step
    const z=(feature?.339:.127)*slim
    m.panel(q(x,z),u,shaft,width,h,feature?(steel?.pier??t.trim):seam,T.metal)
    if(!feature)continue
    for(const side of [x-width*.5,x+width*.5])
      m.wall(q(side,.044),q(side,z),shaft,h,t.ink,T.metal)
    if(corner)n.panel(q(x,z+.017),u,shaft,.043,h,t.metal,T.metal)
  }
  for(let i=2;i<=levels;i++){
    const crown=i===levels,podium=i===2,brace=i%3===0
    const at=y+dy*i
    if(!brace&&!podium&&!crown){
      m.panel(q(len*.5,.083*slim),u,at-.164,len,.342,seam,T.metal)
      continue
    }
    const d=(crown?.284:podium?.731:.293)*slim
    const lo=at-.321,h=podium?.682:crown?.37:.484
    const course=steel?i%6?steel.course:steel.belt:t.trim
    if(podium&&levels>=4&&gap>.57){
      m.panel(q(len*.5,d),u,lo,len,.157,t.metal,T.metal)
      pressedPanels(m,w,a.variant,lo+.157,lo+h,d,.267*slim)
    }else m.panel(q(len*.5,d),u,lo,len,h,crown?t.ink:podium?t.metal:course,T.metal)
    m.flat(q(len*.5,d*.5),u,lo,len,d,t.ink,T.metal)
    if(podium||crown||i%6===0){
      m.panel(q(len*.5,d+.017),u,lo+.054,len,.081,t.lamp,T.tube)
      if(!crown||!high)m.flat(q(len*.5,d*.5),u,lo+h,len,d,t.metal,T.metal)
    }
  }
}
