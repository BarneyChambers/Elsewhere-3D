import {at,roll,scale} from './geo.js'
import {T} from './surfaces.js'

const sides=[-1,1]

// Nalichniki are applied to the reveal around a single window. Cut the
// lintel in the house pattern and leave room for the rain lip above it.
function crest(n,w,t,o,half,head,room){
  const {q,u}=w,{x}=o
  const high=Math.min(room-.066,t.pattern===2?.377:.295)
  if(high<.158)return
  const p=(a,h,z=.222)=>at(q(x+a,z),head+h)
  const centre=t.pattern===1?half*.642:t.pattern===2?.061:half*.329
  for(const s of sides){
    const l=half*s,r=centre*s
    n.quad(p(l,.073),p(r,.073),p(r,high),p(l,.145),t.paint,T.woodwork)
    n.quad(p(l,.128,.239),p(r,high-.037,.239),p(r,high+.01,.239),p(l,.176,.239),t.pale,T.woodwork)
  }
  n.panel(q(x,.223),u,head+.071,centre*2,high-.071,t.paint,T.woodwork)
  n.panel(q(x,.239),u,head+high-.037,centre*2,.047,t.pale,T.woodwork)
  const h=high*.516+.033
  n.quad(p(-.113,h,.245),p(0,h-.083,.245),p(.113,h,.245),p(0,h+.084,.245),t.pale,T.woodwork)
}

function shutter(n,w,t,o,s,room){
  const {x,w:b,h,base}=o,{q,u}=w
  const width=Math.min(room-.256,.536)
  if(width<.183)return
  const mid=x+s*(b*.5+.181+width*.5)
  n.box(q(mid,.094),base-.024,width,h+.035,.083,t.paint,T.woodwork,u,true)
  for(const k of [0,1]){
    n.panel(q(mid,.139),u,base+.051+k*h*.5,width-.083,h*.5-.117,t.dark,T.woodwork)
    n.panel(q(mid,.147),u,base+.078+k*h*.5,width-.124,h*.5-.176,t.stock,T.boards)
    n.panel(q(mid-s*width*.32,.158),u,base+.137+k*(h-.287),width*.46,.052,0x444241,T.metal)
  }
}

export function timberOpening(tile,w,t,o,seed){
  const {q,u,len,cols,gap,front,plaza,mid,dw,bay}=w
  const {x,w:b,h,base,level,k,retail}=o
  const m=tile.base,n=tile.near
  const street=front||plaza||w.facing>.8
  if(retail||level>4&&!street)return
  const head=base+h,margin=(len/cols-b)*.5,half=b*.5+Math.min(.193,margin-.043)
  const sill=base-.122,room=w.y+(level+1)*w.dy-head
  const apron=level||!w.store
  const show=street&&level<3&&!t.plain
  for(const s of sides){
    const edge=x+s*b*.5
    m.panel(q(edge+s*.084,.174),u,sill,.147,h+.239,t.pale,T.woodwork,.171,h*.45)
    if(level<2)n.wall(q(edge+s*.013,.046),q(edge+s*.013,.174),base,h,t.paint,T.woodwork)
    if(!show)continue
    n.panel(q(edge+s*.087,.185),u,base+.122,.048,h-.241,t.paint,T.woodwork)
    n.panel(q(edge+s*.087,.187),u,base-.171,.111,.316,t.pale,T.fret,1,1)
    if(level>1||gap<.866||roll(seed,k+level*211+6)>.72)continue
    let free=margin
    if(front&&!level){
      if((mid-x)*s>0)free=Math.min(free,Math.abs(mid-x)-(dw+b)*.5-.789)
      if(bay&&(mid+bay.offset-x)*s>0)free=Math.min(free,Math.abs(mid+bay.offset-x)-(bay.w+b)*.5-.181)
    }
    shutter(n,w,t,o,s,free)
  }
  m.panel(q(x,.193),u,sill,half*2,.113,t.pale,T.woodwork)
  n.flat(q(x,.117),u,base-.012,half*2,.202,t.pale,T.woodwork)
  if(apron&&show){
    const count=Math.max(3,Math.round(b/.288))
    n.panel(q(x,.182),u,base-.286,2*half-.073,.168,t.paint,T.woodwork)
    n.panel(q(x,.198),u,base-.299,2*half-.084,.171,t.pale,T.lace,count,1)
  }
  if(room<.136)return
  m.panel(q(x,.206),u,head+.012,2*half,.121,t.pale,T.woodwork)
  if(!show)return
  n.flat(q(x,.109),u,head+.016,2*half,.198,scale(t.paint,.69),T.woodwork)
  if(t.pattern===0){
    n.panel(q(x,.191),u,head+.119,2*half-.123,.147,t.paint,T.woodwork)
    n.panel(q(x,.21),u,head+.119,2*half-.123,.153,t.pale,T.fret,Math.ceil(b/.287),1)
  }else crest(n,w,t,o,half,head,room)
}
