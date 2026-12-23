import {stoneGate} from './chinese-lane-portals.js'
import {laneGable} from './chinese-lane-gables.js'
import {hipReturn} from './chinese-hip-returns.js'
import {laneEnds} from './chinese-lane-ends.js'
import {at,scale,clamp} from './geo.js'
import {T} from './surfaces.js'
import {chineseGate} from './chinese-streets.js'
import {storeType} from './regional-signs.js'
import {dryingRack,condenser} from './balcony-fittings.js'
import {laneCanopy} from './chinese-eaves.js'
import {villageSide} from './chinese-village-shades.js'
import {sweptEave} from './chinese-roofs.js'

function plinth(tile,a,w){
  const {q,len,holes,y}=w,m=tile.base
  const stone=a.lane==='shikumen'?scale(a.c,.626):0x545253
  let start=0
  function course(end){
    if(end-start>.091)m.wall(q(start,.037),q(end,.037),y-.23,.606,stone,T.ashlar,(end-start)/2.59,.221,start/2.59)
  }
  for(const h of holes.filter(h=>h.door||h.b<.377).sort((a,b)=>a.x-b.x)){
    course(h.x-h.w*.5)
    start=h.x+h.w*.5
  }
  course(len)
}

function shutter(n,w,opening,room,colour){
  const {x,w:width,base,h}=opening,{q}=w
  const reach=clamp(room-.17,.15,.474)
  for(const sign of [-1,1]){
    const pivot=q(x+sign*(width*.5+.048),.126)
    const end=q(x+sign*(width*.5+reach),.147+.544*reach)
    n.wall(pivot,end,base,h,colour,T.louver,1,1.84)
    const lo=q(x+sign*(width*.5+.048),.135)
    const hi=q(x+sign*(width*.5+reach),.156+.544*reach)
    for(const y of [base+.103,base+h-.166])n.wall(lo,hi,y,.059,scale(colour,1.24),T.wood)
  }
}

function opening(tile,a,w,o,old){
  const {x,w:width,h,base,level,k,retail}=o
  const {q,u,len,cols,y,top,dy,front}=w
  const {ink,trim,seed,pattern}=a
  const n=tile.near,m=front||w.plaza?tile.base:n
  const gap=(len/cols-width)*.5
  const span=width+Math.min(.389,gap*1.116)
  const head=base+h
  const room=Math.min(y+dy*(level+1),top)-head
  if(retail){
    for(const sign of [-1,1])n.panel(q(x+sign*(width*.5+.073),.15),u,base-.071,.141,h+.177,ink,T.wood)
    return
  }
  const edge=old?ink:trim
  const surface=old?T.wood:T.slab
  if(room>.109)m.panel(q(x,.123),u,head+.011,span,.093,edge,surface)
  n.panel(q(x,.211),u,base-.151,span+.058,.127,edge,surface)
  n.flat(q(x,.126),u,base-.024,span+.058,.174,edge,surface)
  const detail=(front||w.plaza||w.facing>.81)&&level<=3
  if(!detail)return
  if(old){
    for(const sign of [-1,1])n.panel(q(x+sign*(width*.5+.062),.148),u,base-.032,.118,h+.141,ink,T.wood)
    if(room>.378)n.panel(q(x,.109),u,head+.104,span-.068,Math.min(.297,room-.116),ink,T.screen,Math.ceil(span/.323),1)
    n.panel(q(x,.115),u,base-.41,width,.252,ink,T.fret,Math.ceil(width/.328),1)
    return
  }
  if(room>.324){
    // The brick soldier course splays around a stone keystone.
    for(const s of [-1,1]){
      const p=(t,b)=>at(q(x+s*t,.124),head+b)
      n.quad(p(.093,.108),p(span*.5,.108),p(span*.5+.056,.269),p(.128,.291),scale(a.c,.894),T.brick,span*.31,.107)
    }
    n.quad(at(q(x-.083,.142),head+.032),at(q(x+.083,.142),head+.032),
      at(q(x+.126,.142),head+.317),at(q(x-.126,.142),head+.317),scale(trim,1.092),T.slab)
  }
  const choice=(k+seed+level*3+pattern.windows)%5
  if(gap>.47&&(choice===0||choice===1)&&(!w.store||level)&&
    (level||!front||Math.abs(x-w.mid)>width*.5+w.dw*.5+.724)){
    const paint=[0x28443e,0x42312b,0x733428,0x38494d][(seed>>>5)%4]
    shutter(n,w,o,gap,paint)
  }else if(level&&choice>1&&(seed+level*7+3*k)%11>1&&(!front||level>1||Math.abs(x-w.mid)>width*.5+1.13)){
    // A short guard below the opening leaves the glass and sill clear.
    n.panel(q(x,.299),u,base-.584,span,.537,ink,T.iron,Math.ceil(span/.127),1)
    n.panel(q(x,.3),u,base-.079,span,.052,ink,T.metal)
    for(const s of [-1,1])n.wall(q(x+s*span*.5,.094),q(x+s*span*.5,.301),base-.584,.537,ink,T.iron,2,1)
  }
}

function livingFloor(tile,a,w,o){
  const {k,x,level,base,w:width}=o,{len,cols,mid,q,u}=w
  const {ink,seed}=a
  const cadence=(seed+7*level+3*k)%11
  if(!level||level>3||!w.front||w.gap<.975)return
  const band=len/cols-.21
  if(w.store&&level===1||level===1&&Math.abs(mid-x)<band*.5+1.421)return
  if(a.lane==='timber'){
    const n=tile.near,m=tile.base
    const depth=.441+.06*(seed%3)
    const span=Math.min(band,width+.66)
    const low=base-.73,wood=scale(ink,1.193)
    m.box(q(x,depth*.5),low,span,.096,depth,ink,T.wood,u,true)
    m.panel(q(x,depth-.015),u,low+.096,span,.487,wood,T.screen,Math.round(span/.257),1)
    m.panel(q(x,depth+.011),u,low+.563,span,.081,ink,T.wood)
    for(const sign of [-1,1]){
      const end=x+sign*(span*.5-.031)
      n.wall(q(end,.086),q(end,depth-.02),low+.095,.503,wood,T.screen,2,1)
      m.panel(q(end,depth+.023),u,low+.094,.079,.576,wood,T.wood)
    }
    if(cadence<3)dryingRack(tile,w,x,low,span,depth+.239,seed+level)
  }else if(a.lane==='shikumen'){
    if(cadence===0)condenser(tile,w,x,base-.709,seed+k)
    else if(cadence===1)dryingRack(tile,w,x,base-.746,Math.min(band,1.94),.58,seed+level)
  }
}

function frame(tile,a,w,old){
  const {q,u,y,top,len,cols,dy,levels,front}=w
  const {ink,trim}=a,m=tile.base,n=tile.near
  const colour=old?ink:scale(trim,.849)
  for(let j=0;j<=cols;j++){
    const end=!j||j===cols
    if(!end&&(!old||!w.open||!front&&j%2))continue
    const x=clamp(j*len/cols,.088,len-.088)
    const blocked=w.holes.some(h=>h.door&&Math.abs(x-h.x)<h.w*.5+.296)
    const z=blocked?y+dy+.059:y+.069
    if(top-z<.326)continue
    if(w.home&&!blocked)w.posts?.push([x-.087,x+.087])
    if(old){
      m.panel(q(x,.098),u,z,.159,top-z,ink,T.wood,.067,(top-z)/2)
      if(!blocked)n.panel(q(x,.116),u,z,.172,.48,0x696566,T.ashlar)
    }else{
      n.panel(q(x,.058),u,z,.173,top-z,colour,T.quoin,1,Math.ceil((top-z)/.713))
    }
  }
  for(let j=1;j<levels;j++){
    const floor=y+j*dy
    if(old){
      m.panel(q(len*.5,.142),u,floor-.152,len,.201,ink,T.wood,len/2,.12)
      if(w.open&&front&&(!w.store||j>1)){
        const d=.411+(j%2)*.105
        n.flat(q(len*.5,d*.5),u,floor+.051,len,d,a.roof,T.greyTile,len/2,.166)
        n.panel(q(len*.5,d),u,floor-.055,len,.106,ink,T.seam,len/.22,1)
      }
    }else{
      m.panel(q(len*.5,.078),u,floor-.023,len,.122,colour,T.slab,len/2,.069)
      n.panel(q(len*.5,.083),u,floor-.126,len,.066,colour,T.slab)
      if(front&&w.open&&j>1&&a.pattern.columns%2){
        const gap=len/cols
        for(let k=0;k<cols;k++){
          n.panel(q((k+.5)*gap,.125),u,floor+.132,gap-.61,.331,a.ink,T.screen,Math.round(gap/.395),1)
        }
      }
    }
  }
}

function cornice(tile,a,w,old,stonePortal){
  const {q,u,len,top,front}=w,{ink,trim,roof}=a
  const m=tile.base,n=tile.near
  const canopy=laneCanopy(a,w)
  if(canopy){
    sweptEave(tile,{...w,stonePortal,flare:0,cover:T.greyTile},len*.5,len,top-.029,canopy.depth,canopy.lift,roof,ink)
    return
  }
  if(hipReturn(a,w,w.roof,tile))return
  const stone=old?ink:scale(trim,.84)
  const d=w.open?.283:.147
  m.panel(q(len*.5,d),u,top-.167,len,.182,stone,old?T.wood:T.slab)
  m.flat(q(len*.5,d*.5),u,top+.015,len,d,roof,T.greyTile,len/2,.135)
  n.flat(q(len*.5,d*.5),u,top-.167,len,d,stone,T.slab)
  if(front&&!old)n.panel(q(len*.5,.159),u,top-.289,len,.121,stone,T.quoin,Math.ceil(len/.28),1)
}

export function laneWall(tile,f,a,w){
  const old=a.lane!=='shikumen'
  plinth(tile,a,w)
  frame(tile,a,w,old)
  const gate=!old&&w.front&&!w.store&&!w.dock&&w.open?stoneGate(tile,a,w):undefined
  cornice(tile,a,w,old,gate)
  if(!old&&w.front)laneGable(a,w,w.roof,tile)
  else if(!w.front)laneEnds(a,w,w.roof,tile)
  if(w.front&&!w.dock&&(w.store||old)){
    if(w.gap>(w.store?1.16:.99))chineseGate(tile,a,{...w,flare:0,cover:T.greyTile})
    else if(w.store){
      const span=Math.min(w.len-.197,6.11)
      tile.label?.(w.q(w.len*.5,.197),w.u,w.y+2.565,span,.443,
        w.title||storeType('zh',w.type,a.seed),a.ink,w.flip,{ink:0xffde9e})
    }
  }
  if(!w.open)return
  for(const o of w.windows){
    opening(tile,a,w,o,old)
    livingFloor(tile,a,w,o)
  }
  if(a.lane==='village')villageSide(tile,f,a,w)
}
