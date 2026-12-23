import {at,basis,scale} from './geo.js'
import {T} from './surfaces.js'
import {hangingLamp} from './medina.js'
import {merchantGoods} from './souq.js'
import {squareClock,squareFountain} from './arabian-fountains.js'
import {crossingShade} from './arabian-market-shades.js'

const sides=[-1,1],cream=0xf0dcac,gold=0xc98f47
const profile=[[-1,0],[-.948,.326],[-.809,.568],[-.573,.805],[-.27,.949],
  [0,1],[.27,.949],[.573,.805],[.809,.568],[.948,.326],[1,0]]

// A ribbed barrel roof shades both the selling side and the service
// side. The same section spans the seats of a garden pergola. Keep
// the supports, footings and clearances of the surveyed stall or bench.
function vault(tile,p,u,y,style,bench,index){
  const m=tile.base,n=tile.near,q=basis(p,u)
  const {wood,glaze,cold}=style
  const width=bench?2.466:2.374,d=bench?1.868:1.941
  const spring=y+(bench?3.001:2.724),rise=bench?1.274:1.097
  const roof=cold?glaze:index%3===1?0xa35432:index%3===2?0x357876:0xdeae6f
  const point=(i,z,t=0)=>{
    const [x,h]=profile[i]
    return at(q(width*x,z),spring+h*rise+t)
  }
  for(let i=0;i<profile.length-1;i++){
    const sky=i===4||i===5
    const c=sky&&!cold?0xe7cf94:i%2?roof:scale(roof,.893)
    m.quad(point(i,-d),point(i+1,-d),point(i+1,d),point(i,d),c,sky&&!cold?T.screen:T.seam,sky?3:1,15)
    for(const s of sides){
      const z=s*d
      const a=point(i,z),b=point(i+1,z)
      n.beam(a,b,.051,gold,T.brass,5)
      const low=j=>at(q(width*profile[j][0],z),spring-.032)
      m.quad(a,b,low(i+1),low(i),wood,T.screen,Math.max(1,Math.round((profile[i+1][0]-profile[i][0])*11)),5)
    }
  }
  m.beam(point(5,-d-.074),point(5,d+.074),.08,wood,T.woodwork,5)
  for(const s of sides){
    const x=s*(bench?2.02:2.03)
    m.box(q(x,0),spring-.072,.161,.136,2*d+.149,wood,T.woodwork,u,true)
    m.box(q(0,s*d),spring-.081,2*width,.158,.136,wood,T.woodwork,u,true)
    m.panel(q(0,s*(d+.069)),u,spring-.066,width*2,.129,glaze,T.azulejo,23,1)
    n.panel(q(0,s*(d+.079)),u,spring+.087,width*2-.248,.137,gold,T.fret,21,1)
    for(const t of sides){
      const support=q(x,t*(bench?1.36:1.323))
      m.pole(support,spring-.43,.307,.103,wood,T.woodwork,6,.167)
      n.pole(support,spring-.174,.096,.182,gold,T.brass,8,.176)
      n.beam(at(support,spring-.506),at(q(s*1.411,t*1.323),spring-.021),.059,wood,T.woodwork,4)
    }
    if(bench){
      n.panel(q(0,s*(d+.012)),u,spring-.332,width*2-.248,.253,wood,T.fret,18,1)
      hangingLamp(tile,q(0,s*d),u,spring-.593,.989)
    }
  }
}

function stallHeader(tile,node,y,style,title){
  const {p,u}=node,q=basis(p,u),m=tile.base,n=tile.near
  const {wood,glaze}=style,base=y+2.168
  const span=Math.min(3.03,Math.max(1.849,title.length*.157+.665))
  m.box(q(0,-2.031),base,span,.559,.164,wood,T.woodwork,u,true)
  n.panel(q(0,-2.122),u,base+.026,span-.062,.511,gold,T.brass)
  tile.label(q(0,-2.135),u,base+.055,span-.149,.451,title,glaze,-1,{ink:cream,rtl:true})
  for(const s of sides){
    const x=s*1.891
    m.box(q(x,-1.799),y+2.674,.124,.128,.772,wood,T.woodwork,u,true)
    hangingLamp(tile,q(x,-2.089),u,y+2.207,.886)
  }
}

function stallPanel(tile,node,y,c,style){
  const {p,u}=node,q=basis(p,u),m=tile.base,n=tile.near
  m.panel(q(0,-1.394),u,y+.068,3.684,.747,style.glaze,T.azulejo,16,3)
  for(const s of sides){
    n.panel(q(1.226*s,-1.406),u,y+.079,1.153,.73,style.wood,T.woodwork)
    n.panel(q(1.226*s,-1.421),u,y+.112,1.058,.672,c,T.rug)
  }
}

export function arabianMarket(city,medina,theme){
  const cold=city.frozen||city.mountain
  const wood=cold?0x4b3023:0x603724
  const glaze=[0x165653,0x1e5372,0x244a5b,0x76422d][theme]
  const style={cold,medina,wood,glaze}
  return {
    clock:u=>(tile,p,y)=>squareClock(tile,p,y,u,style),
    basin:u=>(tile,p,y,r)=>squareFountain(tile,p,y,r,u,style),
    // Spices and copperwares follow their sign in both markets. The
    // modern clothes shop still owns a solid rack behind the counter.
    goods:(tile,node,h)=>(medina||node.seller!=='clothes')&&merchantGoods(tile,node,h),
    shade:(tile,plan,node,gates)=>crossingShade(tile,plan,node,gates,style),
    pergola:(tile,p,u,y)=>vault(tile,p,u,y,style,true,theme),
    canopy:medina?null:(tile,node,y,c,index)=>vault(tile,node.p,node.u,y,style,false,index),
    header:medina?null:(tile,node,y,c,title)=>stallHeader(tile,node,y,style,title),
    panel:medina?null:(tile,node,y,c)=>stallPanel(tile,node,y,c,style)
  }
}
