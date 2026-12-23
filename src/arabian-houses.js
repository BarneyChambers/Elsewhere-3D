import {at,clamp,scale} from './geo.js'
import {T} from './surfaces.js'
import {hangingLamp} from './medina.js'
import {screenWall,terraceScreen} from './arabian-roofs.js'
import {marketShade,pointedArch} from './arabian-souk.js'
import {marketRoof} from './arabian-market-roofs.js'
import {squareEave} from './arabian-eaves.js'
import {laneWindow} from './arabian-lanes.js'
import {carriageBays} from './arabian-carriage-walls.js'
import {portFace} from './arabian-port.js'
import {hillFace} from './arabian-hills.js'
import {partyRoof} from './arabian-party-roofs.js'
import {hallWall} from './arabian-headwalls.js'
import {walkupBays,walkupFront,onGallery} from './arabian-walkups.js'
import {arabianPortico} from './arabian-porticos.js'
import {bayHeight,bayLine,baySides,courtFinish} from './arabian-bays.js'

const sides=[-1,1]
const linen=[0xbb692d,0x883033,0x265465,0xd3b384]
export const courtyardQuarter=a=>a?.quarter?.region==='ar'&&!a.glazed&&
  ['courts','souk','coastal','hillside'].includes(a.quarter.district)

// Limit both cheeks to the actual pier. A door may be off-centre, a
// garage takes several bays, and the floor above can have more windows.
function margin(w,cut){
  const {x,w:width,level}=cut
  let half=Math.min(x,w.len-x,w.len/w.cols*.5)
  if(!level)for(const hole of w.holes)if(hole.door)
    half=Math.min(half,Math.abs(x-hole.x)-hole.w*.5-.12)
  return Math.max(0,half-width*.5)
}

export function courtyardGate(tile,a,w,finish,limit=Infinity){
  const {mid,dw,q,u,y,top,dy,gap,holes}=w
  const {trim,ink}=a,{stone,wood,earth,modern,glaze}=finish
  const m=tile.base,n=tile.near,r=dw*.5
  // Retain the number plate, bell and porch lamp on the right pier.
  let edge=Math.min(mid,w.len-mid,r+.176)
  for(const b of holes){
    if(b.door&&Math.abs(b.x-mid)<.01)continue
    edge=Math.min(edge,Math.abs(b.x-mid)-b.w*.5-.042)
  }
  if(edge<r+.078||gap<.413)return
  const d=Math.min(gap-.06,modern?.664:.382+.031*a.pattern.entrance)
  const width=edge-r-.009,stonework=earth?trim:stone
  const head=y+2.554
  for(const s of sides){
    const cx=mid+s*(edge-width/2)
    m.box(q(cx,.155),y+.008,width,2.55,.31,stonework,T.ashlar,u)
    n.panel(q(cx,.317),u,y+.357,width-.023,1.815,earth?wood:glaze,earth?T.wood:T.azulejo,1,11)
    for(const b of [y+.014,y+2.223])n.box(q(cx,.179),b,width+.016,.153,.357,trim,T.ashlar,u)
  }
  const rise=Math.min(top+(w.pitched?-.186:.213),y+dy+.115,limit)-head
  if(rise>=.211&&gap>.742&&a.pattern.entrance!==3&&width>.131){
    const x=mid-r-.134
    n.beam(at(q(x,.26),y+2.374),at(q(x,.531),y+2.374),.026,ink,T.brass,5)
    n.pole(q(x,.531),y+2.289,.09,.014,ink,T.brass,4)
    hangingLamp(tile,q(x,.531),u,y+1.949,.638)
  }
  const gate={q,u,mid,r,d,edge,y,head,rise,gap,stonework,paint:ink,stain:trim,finish}
  // Only a garden with room for both real posts gets a deeper roof.
  // Keep the measured short head on every other door, including portals.
  if(w.home&&a.medina&&w.door&&!w.door.fittedPortal){
    const covers=tile.porchCovers??=new Map()
    covers.set(w.door,{...gate,dy,district:a.quarter.district,humid:a.city.humid,timber:true,draw:gateHead})
  }else gateHead(tile,gate)
}

function gateHead(tile,g){
  if(g.depth)return arabianPortico(tile,g)
  const {q,u,mid,r,d,edge,y,head,rise,gap,stonework,paint:ink,stain:trim,finish}=g
  if(rise<.211)return
  const {wood,earth,modern,glaze}=finish
  const m=tile.base,n=tile.near
  if(modern||earth){
    const span=2*edge
    const hood=Math.min(gap-.091,modern?.847:.688)
    m.box(q(mid,hood*.5),head,span,.143,hood,wood,T.boards,u,true)
    for(let i=-3;i<=3;i++){
      const cx=mid+span*i/7
      const tip=(t,b)=>at(q(cx+t,hood+.012),head+b)
      n.tri(tip(-.085,.025),tip(.085,.025),tip(0,.133),i%2?trim:glaze,T.plaster)
    }
    m.panel(q(mid,.115),u,head+.144,span,rise-.135,modern?glaze:ink,T.screen,9,2)
    for(const x of [mid-edge+.066,mid+edge-.066]){
      n.beam(at(q(x,.232),head-.218),at(q(x,hood-.089),head),.056,wood,T.wood,4)
    }
    return
  }
  const h=rise-.073
  m.panel(q(mid,.139),u,head,2*edge,rise,ink,T.wood)
  n.panel(q(mid,.156),u,head,2*r,h,scale(wood,1.933),T.screen,8,3)
  pointedArch(tile,q,mid,r+.027,.148,d,head,h,stonework,trim,.071)
  for(const s of sides){
    const x=mid+s*(r+.079)
    m.wall(q(x,.069),q(x,d),y+2.392,.165,stonework,T.ashlar)
    n.box(q(x,d-.059),y+2.436,.133,.121,.128,trim,T.ashlar,u,true)
  }
}

function reveal(tile,w,o,finish,room){
  const {q,u,front}=w,{x,w:width,base,h,level,retail}=o
  const {stone,wood,earth,glaze,modern,phase}=finish
  if(room<.064)return
  const n=tile.near,m=front?tile.base:n
  const jamb=Math.min(room*.74,retail?.094:front&&finish.hill?.172:.137)
  const span=width+2*jamb,head=base+h
  const d=Math.min(w.gap-.083,retail?.191:front?.294:.174)
  const tint=retail?wood:stone
  // Seat the sash in a dark reveal. Only the four returns reach the
  // opening, so a broken pane leaves the entire window clear.
  for(const s of sides){
    const edge=x+s*width*.5
    m.wall(q(edge,.038),q(edge,d),base,h,scale(tint,.693),T.plaster)
    n.panel(q(edge+s*jamb*.5,d),u,base,jamb,h,tint,retail?T.wood:T.ashlar,.074,h*.59)
  }
  m.flat(q(x,d*.5),u,head,span,d,scale(tint,.56),T.boards)
  m.panel(q(x,d),u,head,span,.104,tint,retail?T.wood:T.ashlar)
  n.flat(q(x,d*.5),u,base-.012,span,d,tint,T.ashlar)
  n.panel(q(x,d),u,base-.133,span,.121,tint,T.ashlar)
  if(retail)return
  // Leave room on the door pier for the bell and the enamel address.
  if(!modern&&room>.372&&w.gap>.633&&level<=2&&(phase+o.k+level+w.index)%3!==1&&
    (!front||level||Math.abs(x-w.mid)>width*.5+1.82)){
    const reach=Math.min(room-.066,.498),depth=d+.187
    for(const s of sides){
      const hinge=q(x+s*(width*.5+.063),d+.008)
      const edge=q(x+s*(width*.5+reach),depth)
      n.wall(hinge,edge,base,h,wood,T.louver)
      for(const y of [base+.071,head-.14]){
        n.wall(q(x+s*(width*.5+.063),d+.021),q(x+s*(width*.5+reach),depth+.013),
          y,.069,scale(wood,1.369),T.wood)
      }
    }
  }
  if(finish.gallery&&!level){
    n.box(q(x,.032),base-.539,span,.411,.089,stone,T.ashlar,u)
    n.panel(q(x,.087),u,base-.511,span-.052,.353,glaze,T.azulejo,Math.round(span/.177),2)
    return
  }
  if(!front&&!finish.gallery||finish.hill)return
  const left=w.y+(level+1)*w.dy-head
  const rise=finish.gallery?Math.min(.393,left-.137,w.top-head-.587):!modern&&left>.552?.308:0
  if(rise>.149){
    // The inner radius of the arch mask is .675. Cover that opening
    // while keeping both top corners of the grille inside the curve.
    const d=finish.gallery?.132:.102,light=span*.683
    n.panel(q(x,d-.009),u,head+.103,light,rise*.683,wood,T.screen,Math.ceil(light/.19),1)
    m.panel(q(x,d),u,head+.103,span,rise,earth?stone:glaze,T.arch)
  }else if(front&&left>.419)n.panel(q(x,.094),u,head+.132,width,.152,wood,T.louver)
}

// A bay has three faces. Only the side lights and the two spandrels
// carry timber lattice. Splayed cheeks, bracket feet and corner stiles
// all land outside the cut, even when adjacent sashes differ in width.
function timberBay(tile,a,w,o,finish,line,room){
  const {q,u}=w,{x,w:width,base,h,level,k}=o
  const {wood,glaze}=finish
  const m=tile.base,n=tile.near
  const {d}=line,{half,spread}=baySides(line,width,room)
  const {low:l,high:t}=bayHeight(false,base,h)
  const shade=scale(wood,.63),rim=scale(wood,1.391)
  for(const y of [l,t-.109]){
    const corner=(sign,outer,h)=>at(q(x+sign*(half+.055+(outer?0:spread)),outer?d+.045:.018),y+h)
    const board=(batch,rise,tone)=>batch.quad(corner(-1,false,rise),corner(1,false,rise),
      corner(1,true,rise),corner(-1,true,rise),tone,T.boards,half*2,d)
    board(m,0,shade)
    m.panel(q(x,d+.045),u,y,2*half+.111,.113,wood,T.wood)
    board(n,.113,rim)
  }
  for(const s of sides){
    const back=x+s*(half+spread),end=x+s*half
    const foot=q(back,.063),tip=q(end,d)
    m.wall(foot,tip,l,t-l,wood,T.screen,Math.ceil(d/.183),11)
    m.panel(tip,u,l,.112,t-l,rim,T.wood)
    for(const y of [l,t-.109])n.wall(q(back+.055*s,.018),q(end+.055*s,d+.045),y,.113,shade,T.wood)
    n.panel(foot,u,l,.104,t-l,wood,T.wood)
    if(finish.gallery)m.beam(at(q(back,.079),l-.203),at(q(end,d-.074),l+.028),.067,wood,T.wood,4)
    else if(level>1||!w.store)n.beam(at(q(back,.084),l-.397),at(q(end,d-.05),l+.028),.069,wood,T.wood,4)
  }
  const repeats=Math.ceil(half*2/.195)
  for(const [bottom,rise] of [[l+.107,.441],[base+h+.041,.328]]){
    m.panel(q(x,d),u,bottom,half*2,rise,wood,T.screen,repeats,2)
    n.panel(q(x,d+.018),u,bottom-.014,half*2,.046,rim,T.wood)
    n.panel(q(x,d+.018),u,bottom+rise-.039,half*2,.046,rim,T.wood)
  }
  if((k+level+a.seed)%5===0){
    n.panel(q(x,d+.058),u,l+.027,width*.753,.508,linen[(a.seed+k)%4],T.rug)
  }else n.panel(q(x,d+.052),u,t-.094,half*1.91,.071,glaze,T.azulejo,repeats,1)
}

// Light passes through the open arcade between the parapet and the
// curved soffit. The piers straddle the upper windows, above any shop.
function loggia(tile,a,w,o,finish,line,room){
  const {q,u}=w,{x,w:width,base,h,level,k}=o
  const {stone,wood,glaze,modern}=finish
  const m=tile.base,n=tile.near
  const {d}=line,{half}=baySides(line,width,room),span=half*2
  const {low,head,rise,high}=bayHeight(true,base,h,w.y+(level+1)*w.dy)
  const tint=scale(stone,.774)
  m.flat(q(x,d*.5),u,low,span,d,tint,T.slab)
  m.panel(q(x,d),u,low,span,.193,stone,T.slab)
  n.flat(q(x,d*.5),u,low+.193,span,d,stone,T.ashlar)
  m.panel(q(x,d-.024),u,low+.192,span,.351,wood,T.screen,Math.round(span/.193),2)
  n.panel(q(x,d+.021),u,low+.486,span,.072,wood,T.wood)
  for(const s of sides){
    const side=x+s*half
    if(finish.gallery){
      const pier=side-s*.086
      m.beam(at(q(pier,.072),low-.228),at(q(pier,d-.09),low+.023),.071,wood,T.wood,4)
    }
    m.wall(q(side,.039),q(side,d),low,high-low,tint,T.plaster,d*.44,1.2)
    m.panel(q(side-s*.083,d+.008),u,low,.166,head-low,stone,T.ashlar)
    n.panel(q(side-s*.083,d+.017),u,low+.221,.112,head-low-.364,glaze,T.azulejo,1,12)
  }
  if(!modern&&rise>.186&&level<=3)pointedArch(tile,q,x,half,d-.237,d+.013,head,rise,stone,a.trim)
  else m.panel(q(x,d),u,head,span,rise+.074,stone,T.slab)
  m.flat(q(x,d*.5),u,high,span,d,stone,T.ashlar)
  if((a.seed+level*3+k)%4===0)n.panel(q(x,d+.037),u,low+.036,span*.591,.477,linen[(a.variant+k)%4],T.rug)
}

function openings(tile,a,w,finish,lane){
  const plan=walkupBays(a,w,finish)
  if(plan)walkupFront(tile,w,plan)
  const line=!plan&&bayLine(a,w,finish)
  for(const o of w.windows){
    if(o===lane||plan&&onGallery(plan.bays,o))continue
    const room=margin(w,o)
    if(line&&o.level&&o.level<=line.last&&room>.359&&line.has(o.k)){
      if(line.open)loggia(tile,a,w,o,finish,line,room)
      else timberBay(tile,a,w,o,finish,line,room)
    }else if(o.level<4||w.front)reveal(tile,w,o,finish,room)
  }
}

function coping(tile,a,w,finish,screen){
  const {top,len,q,u,front,levels,dy,y}=w
  const {earth,glaze,wood,stone}=finish
  const m=tile.base,n=tile.near
  const tiled=w.fabric?.ornament==='tile'||!earth&&a.pattern.columns===3
  const shade=scale(a.c,.689)
  const d=Math.min(.246,w.gap-.056)
  const span=len-.04
  m.panel(q(len/2,d),u,top-.175,span,.156,stone,T.ashlar,len*.437,.097)
  n.flat(q(len/2,d*.5),u,top-.175,span,d,shade,T.ashlar)
  if(front){
    if(tiled)n.panel(q(len/2,d+.015),u,top-.171,span,.125,glaze,T.azulejo,Math.round(span/.179),1)
    else if(w.gap>.561){
      const count=clamp(Math.round(len/(earth?.616:1.08)),3,19)
      for(let i=0;i<count;i++){
        const x=(i+.5)*len/count
        n.beam(at(q(x,.079),top-.132),at(q(x,d+.174),top-.132),.078,wood,T.wood,5,.082,true)
      }
    }
  }
  // The terrace pass owns a real drainage break and any rooftop gardens.
  // Close the other flat edges, including the front range of a ring.
  const terrace=w.fabric&&w.fabric.plan!=='ring'&&w.home
  if(!terrace&&!screen&&!w.pitched&&!w.store){
    const h=.454+.082*a.variant
    m.box(q(len/2,.014),top,len,h,.166,a.c,T.limewash,u)
    m.box(q(len/2,.035),top+h,len,.081,.249,stone,T.ashlar,u)
    if(front&&earth)for(const s of sides){
      const x=s<0?.215:len-.215
      m.box(q(x,.013),top+h+.061,.361,.283,.196,a.c,T.limewash,u)
    }
  }
  if(earth&&levels>1)n.panel(q(len/2,.094),u,y+dy-.082,span,.164,a.trim,T.limewash)
}

export function courtyardWall(tile,f,a,w){
  const finish=courtFinish(a,w.fabric),{wood,hill,market,stone}=finish
  const port=a.quarter.district==='coastal'
  const screen=!w.index&&!w.pitched&&w.gap>.213&&terraceScreen(f,a,w.fabric)
  if(screen)screenWall(tile,screen,w.top)
  if(w.front&&!w.dock){
    if(w.store)marketShade(tile,a,w,wood)
    else courtyardGate(tile,a,w,finish)
  }
  if(!w.dock&&(port||hill)&&w.roof?.rise&&w.gap<.873)partyRoof(a,f,w,tile.blocks,tile)
  if(w.gap<.311||w.dock)return
  const lane=laneWindow(tile,f,a,w,finish)
  if(w.home&&!w.front)carriageBays(tile,f,a,w,finish)
  if(port||hill){
    const used=port?portFace(tile,a,w,f):hillFace(tile,a,w,finish,f)
    for(const o of w.windows){
      if(o===lane||used.has(o))continue
      if(w.front||!o.level)reveal(tile,w,o,finish,margin(w,o))
      else tile.near.panel(w.q(o.x,.127),w.u,o.base-.139,o.w+.197,.133,stone,T.ashlar)
    }
    return
  }
  if(market&&w.plaza)finish.gallery=squareEave(tile,a,w,finish)
  coping(tile,a,w,finish,screen)
  if(w.pitched)hallWall(f,a,w,tile)
  if(market&&w.store&&w.pitched)marketRoof(a,w,f,finish,tile)
  openings(tile,a,w,finish,lane)
}
