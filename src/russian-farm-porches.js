import {at,scale,TAU} from './geo.js'
import {T} from './surfaces.js'

const cream=0xf1e4c3,gold=0xe7b84c,iron=0x41484a

function pediment(tile,t,w,D,W,head){
  const {q,u,mid}=w,m=tile.base,n=tile.near
  const p=(x,z,h)=>at(q(mid+x,z),head+h)
  const rise=t.house?.686:.434
  for(const s of [-1,1]){
    const x=s*(W/2+.094)
    m.quad(p(0,0,rise+.081),p(0,D+.153,rise),p(x,D+.153,0),p(x,0,.081),t.roof,T.seam,W/4,D/2.7)
    m.tri(p(0,D+.044,-.046),p(0,D+.044,rise+.006),p(x,D+.044,.006),t.gable,T.boards)
    m.beam(p(0,D+.146,rise),p(x,D+.146,0),.084,t.edge,T.woodwork,4)
    n.beam(p(0,D+.217,rise-.023),p(x,D+.217,-.023),.022,t.trim,T.woodwork,4)
    m.beam(p(x,0,.081),p(x,D+.15,0),.078,t.edge,T.woodwork,4)
    n.beam(p(s*.196,D+.065,.069),p(s*W*.237,D+.065,.21),.043,t.edge,T.woodwork,4)
  }
  const y=t.house?.307:.178
  if(t.kind==='honey'){
    for(const x of [-.424,0,.424]){
      const corner=i=>p(x+.194*Math.cos(i*TAU/6),D+.106,y+(x?-.029:.124)+.194*Math.sin(i*TAU/6))
      for(let j=0;j<6;j++)n.beam(corner(j),corner(j+1),.031,gold,T.brass,5)
    }
  }else{
    const midline=(x,h)=>p(x,D+.09,y+h)
    m.quad(midline(-.182,0),midline(0,.144),midline(.182,0),midline(0,-.144),t.edge,T.woodwork)
  }
  n.box(q(mid,D+.037),head-.03,W,.093,.213,t.edge,T.woodwork,u)
}

function shelter(tile,{wall:w,t,width,depth}){
  const {q,mid,u,y,dw,flip,awning}=w,m=tile.base,n=tile.near
  // A garden can add a wider pair of real posts. The recorded rain
  // shelter is unchanged and the same cap reaches the outer uprights.
  const W=Math.max(width,awning.span),D=Math.max(depth,awning.depth)
  const h=awning.y,H=t.field?.477:.469,head=h+H
  const metal=t.technical,skin=metal?T.metal:T.woodwork
  if(metal){
    m.box(q(mid,D*.5),head-.102,W+.117,.154,D+.218,t.trim,T.seam,u)
    m.box(q(mid,D*.5),head+.052,W+.181,.063,D+.278,iron,T.metal,u)
  }else pediment(tile,t,w,D,W,head)
  m.box(q(mid,D),h,W,H,.181,t.trim,skin,u)
  const bw=Math.min(W-.196,Math.max(2.593,t.title.length*.324+.463))
  n.box(q(mid,D+.094),h+.008,bw+.047,H-.016,.026,t.edge,T.enamel,u)
  tile.label(q(mid,D+.116),u,h+.033,bw,H-.066,t.title,t.ink,flip,{ink:cream})
  for(const s of [-1,1]){
    const x=mid+s*(dw*.5+.103)
    m.box(q(x,.134),y+.018,.176,2.52,.213,t.trim,skin,u,true)
    n.panel(q(x,.248),u,y+.124,.07,2.325,t.edge,skin)
    const foot=at(q(x,.21),y+2.226),tip=at(q(x,D-.056),h+.049)
    m.beam(foot,tip,.062,t.trim,skin,4)
    n.beam(at(q(x,.21),h+.061),tip,.039,iron,T.metal,4)
    if(metal){
      const end=mid+s*(W/2-.092)
      n.panel(q(end,D+.099),u,h+.026,.132,H-.052,gold,T.enamel)
    }else{
      const half=Math.max(0,(W-bw)*.5-.086)
      if(half>.206)n.panel(q(mid+s*(W*.5-half*.5-.049),D+.098),u,h+.068,
        half-.039,H-.136,t.edge,T.fret,Math.max(1,Math.round(half/.291)),1)
    }
  }
}

export function farmPorch(tile,w,t,door){
  const cover={wall:w,t,width:w.awning.span,depth:w.awning.depth,paint:t.edge,stain:scale(t.trim,.83),timber:true,draw:shelter}
  if(t.house&&door&&!door.fittedPortal)(tile.porchCovers??=new Map()).set(door,cover)
  else shelter(tile,cover)
}
