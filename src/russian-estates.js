import {at,roll,scale} from './geo.js'
import {T} from './surfaces.js'
import {castCore} from './russian-cores.js'
import {cheekCap,insulatedBay} from './russian-reveals.js'
import {loggiaStack} from './russian-loggias.js'
import {streetSigns} from './regional-signs.js'
import {tradeBlade} from './russian-signs.js'
import {estatePlan,exposedFloor} from './russian-panels.js'
import {lowRoofEdge,timberWalkup} from './russian-row-roofs.js'
import {stoneWindows} from './russian-windows.js'
import {streetOrder} from './russian-attics.js'
import {timberOpening} from './russian-casings.js'
import {joinery} from './russian-verges.js'

const paint=[0x647e76,0x3d6364,0x984e3b,0x58778e,0x4e5757,0x7b654b]
const steel=0x333f42
const sides=[-1,1]

// Keep the panel joints aligned with the structural grid, independent of
// the windows omitted at a stair, garage, or retail entrance.
function panels(tile,a,w,plan,raised){
  const {q,u,dy,len,cols,top,front,store}=w
  const y=w.y+raised*dy,levels=w.levels-raised
  const {masonry,step,seed,accent,series,wear,concrete}=plan
  const m=tile.base,n=tile.near
  const joint=scale(a.c,.681-wear*.231),h=top-y
  const seam=masonry?.061:.039
  if(levels>1){
    for(let j=1;j<cols;j++){
      const x=j*step
      if(masonry)continue
      const low=front&&(store||Math.abs(x-w.mid)<w.dw*.5+.85||w.bay)?y+dy:y+.58
      m.panel(q(x,.026),u,low,seam,top-low,joint,T.slab)
      if(roll(seed,117+j)>.68){
        const span=dy*Math.min(levels-1,1+((seed+j)%3))
        n.panel(q(x,.031),u,top-span,.078,span,concrete,T.plaster)
      }
    }
    for(let level=1;level<levels;level++){
      const at=y+dy*level
      if(level===1&&front&&store)continue
      const band=masonry?level===1:series%4===0&&level%3===0
      m.panel(q(len*.5,band?.106:.054),u,at-.048,len,band?.176:seam,band?concrete:joint,masonry?T.ashlar:T.slab,len*.377,.093)
    }
    for(const s of sides){
      const b=plan.point?.35:.192,x=s<0?b*.5:len-b*.5
      m.panel(q(x,.073),u,y+dy,b,h-dy,plan.point?accent:concrete,masonry?T.ashlar:T.wallTile,b,h-dy)
    }
  }
  // The retained overall roof edge stays beneath the existing gutter.
  m.panel(q(len*.5,.102),u,top-.315,len,.257,plan.point?accent:concrete,T.slab,len*.38,.101)
  m.flat(q(len*.5,.056),u,top-.315,len,.111,joint,T.slab)
  if(raised)return
  const apron=scale(a.ink,1.331-wear*.216)
  const ranges=front?[[0,w.mid-w.dw*.5-.179],[w.mid+w.dw*.5+.179,len]]:[[0,len]]
  if(w.bay){
    const x=w.mid+w.bay.offset,half=w.bay.w*.5+.154
    const i=w.bay.offset<0?0:1,[l,r]=ranges[i]
    ranges[i]=[l,x-half]
    ranges.push([x+half,r])
  }
  if(!w.dock&&!(front&&store))for(const [l,r]of ranges){
    if(r-l<.051)continue
    m.wall(q(l,.129),q(r,.129),y-.139,.731,apron,T.slab,(r-l)*.433,.312)
    n.wall(q(l,.146),q(r,.146),y+.581,.062,concrete,T.slab)
    m.flat(q((l+r)*.5,.069),u,y+.593,r-l,.137,concrete,T.slab)
    for(const x of [l,r])m.wall(q(x,.011),q(x,.13),y-.139,.731,apron,T.slab)
    if(r-l>3.6){
      const x=l+.736+(r-l-1.472)*roll(seed,147+Math.floor(l))
      n.panel(q(x,.138),u,y+.171,.674,.289,0x36393b,T.louver)
    }
  }
}

function landings(tile,w,plan){
  const {stair,accent,concrete}=plan
  if(!stair)return
  const {q,u,y,dy,levels,top}=w,{left,right,mid,width,rise,projection:d,cheeks}=stair
  const m=tile.base,n=tile.near
  const bottom=y+dy+(w.front&&w.store?.34:0),edge=cheeks?Math.min(.313,(plan.step-1.68)*.5-.247):.131
  for(const side of sides){
    const x=side===-1?left:right
    const back=cheeks?q(side<0?cheeks.left:cheeks.right):q(x,.022)
    m.wall(back,q(x,d),bottom,top+rise-bottom,cheeks?.colour??scale(accent,.696),T.precast,d*.39,(top-bottom)*.39)
    m.panel(q(x-side*edge*.5,d),u,bottom,edge,top+rise-bottom,concrete,T.slab)
    n.wall(q(x-side*edge,.016),q(x-side*edge,d),bottom,top-bottom,accent,T.wallTile,d,top-bottom)
  }
  for(let j=1;j<levels;j++){
    const base=y+j*dy
    const low=j===1?bottom:base-(cheeks?Math.min(.436,dy-2.588):.22)
    m.panel(q(mid,.125),u,low,width,base+.682-low,accent,T.wallTile,width,base+.682-low)
    m.panel(q(mid,d-.013),u,base+.626,width,.071,concrete,T.slab)
    m.flat(q(mid,d*.5),u,base+.639,width,d,scale(concrete,.752),T.slab)
    // Mirrored ceramic inlays are confined to the solid spandrel.
    if(cheeks&&j>1){
      const step=width*.186,shift=step*((j+plan.series)%2?1:-1)
      for(const x of [mid-step,mid+step]){
        const pt=(l,h)=>at(q(x+l,.143),base+h)
        n.quad(pt(-step*.5-shift*.5,-.184),pt(-step*.5+shift*.5,.514),
          pt(step*.5+shift*.5,.514),pt(step*.5-shift*.5,-.184),concrete,T.wallTile,step,.698)
      }
    }
  }
  const z=top+rise
  m.panel(q(mid,d+.014),u,top-.305,width,rise+.305,accent,T.wallTile,width,rise+.305)
  m.flat(q(mid,d*.5),u,top-.304,width,d,scale(concrete,.69),T.slab)
  if(!rise)return
  if(cheeks)m.wall(q(cheeks.left),q(cheeks.right),top,rise,concrete,T.slab)
  else m.panel(q(mid,.083),u,top,width,rise,concrete,T.slab)
  m.panel(q(mid,d+.024),u,z-.563,width-.406,.414,steel,T.louver)
  if(cheeks)cheekCap(m,q,stair,d,z,steel,T.seam)
  else m.flat(q(mid,d*.5),u,z,width,d,steel,T.seam)
  m.panel(q(mid,d+.029),u,z-.111,width,.113,concrete,T.slab)
}

// Garden plots can already have a deeper porch with physical posts.
// Let the plot pass size this same concrete hood to those supports.
function canopy(tile,{q,u,y,mid,flip,depth,width,paint,stain}){
  const m=tile.base,n=tile.near,blue=0x21507a
  m.box(q(mid,depth*.5),y+2.533,width,.278,depth,paint,T.slab,u,true)
  m.panel(q(mid,depth+.009),u,y+2.776,width,.067,stain,T.metal)
  n.flat(q(mid,depth*.612),u,y+2.524,.632,.173,0xf5c983,T.tube)
  for(const dir of sides){
    const x=mid+dir*.823
    n.beam(at(q(x,.265),y+2.124),at(q(x,Math.min(depth-.064,.849)),y+2.543),.039,steel,T.metal,4)
  }
  m.panel(q(mid,depth+.016),u,y+2.553,1.541,.218,blue,T.enamel)
  tile.label?.(q(mid,depth+.028),u,y+2.564,1.472,.195,'ПОДЪЕЗД № 1',blue,flip,{ink:0xf4f4ec})
}

// A concrete hood on steel braces covers the real latch and sill.
// The right pier retains the existing house number, bell and porch lamp.
function entrance(tile,w,plan){
  const {q,u,mid,dw,len,y,dy,flip,gap}=w
  const free=w.bay?Math.abs(w.bay.offset)-w.bay.w*.5:len
  const width=Math.min(dw+1.17+.126*(plan.series%4),2*Math.min(mid,len-mid,free)-.111)
  const depth=Math.min(.461*gap,.728+.085*(plan.series%5))
  if(width<dw+.381||depth<.393||dy<2.958)return
  const m=tile.base,n=tile.near
  const trim=paint[plan.seed%paint.length]
  const hood={q,u,y,mid,flip,depth,width,paint:plan.concrete,stain:trim,draw:canopy}
  if(w.door&&!w.door.fittedPortal){
    const covers=tile.porchCovers??=new Map()
    covers.set(w.door,hood)
  }else canopy(tile,hood)
  for(const dir of sides){
    const x=mid+dir*(dw*.5+.113)
    m.box(q(x,.159),y+.033,.183,2.526,.287,trim,T.wallTile,u,true)
    n.panel(q(x,.308),u,y+.047,.118,2.485,scale(trim,1.22),T.metal)
  }
  const x=mid-dw*.5-.113
  n.box(q(x,.321),y+1.171,.172,.441,.039,steel,T.metal,u,true)
  n.panel(q(x,.343),u,y+1.487,.133,.099,0x8e928d,T.louver)
  n.panel(q(x,.347),u,y+1.414,.104,.036,0x95d88b,T.tube)
  for(let i=0;i<3;i++)for(let j=0;j<3;j++)
    n.panel(q(x+.042*(i-1),.345),u,y+1.247+j*.052,.029,.029,0xb3b4a9,T.metal)
}

function openings(tile,w,plan){
  const {q,u,windows}=w
  const n=tile.near
  for(const cut of windows){
    const {level,k,base,x,w:span,h,retail}=cut
    if(level>4||retail||level>=plan.start&&plan.stacks.some(b=>b.first<=k&&b.last>k))continue
    const margin=Math.min(span+.237,plan.step-.328)
    const metal=roll(plan.seed,level*97+k)>.38?plan.concrete:0x838581
    const worn=plan.wear>.18&&roll(plan.seed,level*103+k+241)<plan.wear+.116
    n.panel(q(x,.161),u,base-.117,margin,.103,worn?scale(metal,.77):metal,worn?T.rust:T.metal,margin,.121)
    n.flat(q(x,.087),u,base-.015,margin,.151,metal,T.metal)
    n.panel(q(x,.118),u,base+h+.017,margin,.117,plan.masonry?plan.concrete:0x898880,T.slab)
  }
}

// Older walk-ups between the cottages keep their original brick lintels
// and window joinery. Fit only the reveals outside a later balcony.
function walkupWindows(tile,a,w,plan){
  const windows=w.windows.filter(o=>o.level<plan.start||!plan.stacks.some(b=>b.first<=o.k&&b.last>o.k))
  if(a.tex!==T.siding)return stoneWindows(tile,{...w,windows},streetOrder(a,w.fabric))
  const t=joinery(a,w.fabric)
  for(const cut of windows)timberOpening(tile,w,t,cut,a.seed)
}

export function estateWall(tile,f,a,w){
  const exposed=exposedFloor(f,w,tile.blocks)
  if(w.gap<.315&&!exposed)return
  const plan=estatePlan(a,w,w.fabric,exposed)
  panels(tile,a,w,plan,w.gap<.315?exposed:0)
  if(plan.core)castCore(w,plan,w.y,w.top,null,null,tile)
  else landings(tile,w,plan)
  insulatedBay(tile.base,w,plan)
  for(const bay of plan.stacks)loggiaStack(tile,w,plan,bay)
  if(w.gap<.315)return
  const walkup=timberWalkup(a.quarter)
  if(walkup&&!w.index)lowRoofEdge(tile,a,{...w,stair:plan.stair})
  if(w.front&&!w.dock&&!w.store)entrance(tile,w,plan)
  if(w.front&&!w.dock&&w.store)tradeBlade(tile,a,w,plan.concrete)
  if(w.plaza&&w.store&&w.gap>.586)streetSigns(tile,a,w)
  if(!w.dock&&w.open){
    if(walkup&&a.tex!==T.precast)walkupWindows(tile,a,w,plan)
    else openings(tile,w,plan)
  }
}
