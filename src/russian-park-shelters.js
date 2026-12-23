import {add,at,normal,scale,TAU} from './geo.js'
import {T} from './surfaces.js'

const gold=0xd5a453,cream=0xf0e0c1,green=0x31564a,iron=0x283a38,red=0xb74529
const sides=[-1,1]

// The cast-iron summer house has an oval copper roof, a turned lantern
// and curved knees. The ribs follow the same meridians as the copper.
function dome({m,n,q,pt,y,paint}){
  const arc=(i,r,h)=>pt(1.936*r*Math.cos(i*TAU/16),1.314*r*Math.sin(i*TAU/16),h)
  const section=[[1,2.573],[1,2.709],[.934,2.761],[.791,3.088],[.599,3.344],[.378,3.506],[.113,3.59]]
  const centre=pt(0,0,2.573)
  let edge=section.map(([r,h])=>arc(0,r,h))
  for(let i=1;i<=16;i++){
    const next=section.map(([r,h])=>arc(i,r,h))
    m.tri(centre,next[0],edge[0],0x746040,T.wood)
    for(let j=1;j<edge.length;j++){
      const trim=j<3,c=trim?j===1?green:gold:i%2?paint:scale(paint,.86)
      m.quad(edge[j-1],next[j-1],next[j],edge[j],c,trim?T.enamel:T.seam,.591,trim?.13:.392)
      if(j>2&&i%2===0)n.beam(edge[j-1],edge[j],.023,0x997a45,T.brass,5)
    }
    n.quad(arc(i-1,1.008,2.567),arc(i,1.008,2.567),
      arc(i,1.008,2.698),arc(i-1,1.008,2.698),cream,T.fret,3,1)
    edge=next
  }
  const p=q(0,0)
  m.pole(p,y+3.56,.123,.284,iron,T.metal,10,.241)
  m.pole(p,y+3.677,.233,.191,0xe6bb77,T.tube,8)
  m.pole(p,y+3.901,.16,.293,paint,T.metal,10,.087)
  m.pole(p,y+4.056,.293,.072,gold,T.brass,7,.018)
  for(let i=0;i<8;i++){
    const a=i*TAU/8
    n.pole(q(.191*Math.cos(a),.191*Math.sin(a)),y+3.658,.276,.024,green,T.metal,5)
  }
  for(const s of sides){
    const point=i=>pt(s*(.402+.407*Math.cos(i*Math.PI/12)),-.225,2.07+.404*Math.sin(i*Math.PI/12))
    for(let j=0;j<6;j++)m.beam(point(j),point(j+1),.029,gold,T.brass,5)
  }
}

// A folded concrete canopy tapers to the tips of a paper aeroplane.
// Each wing sheds water back past the seat. A tilted orbit and its
// little silver satellite sit on the central rib, clear of both folds.
function flight({m,n,q,pt,y,paint}){
  const wing=[[0,-1.137,3.036,1.549,3.386],[.317,-1.041,2.721,1.264,2.798],
    [.904,-.923,2.769,1.099,2.899],[1.943,-.57,3.207,.64,3.53]]
  for(const s of sides){
    const tip=(i,front,d=0)=>{
      const [x,z,h,b,t]=wing[i]
      return pt(s*x,front?b:z,(front?t:h)-d)
    }
    for(let j=1;j<wing.length;j++){
      const a=j-1,h=.122
      m.quad(tip(a,0),tip(a,1),tip(j,1),tip(j,0),j===1?red:cream,T.slab)
      m.quad(tip(a,0,h),tip(j,0,h),tip(j,1,h),tip(a,1,h),j===3?paint:cream,T.slab)
      for(const end of [0,1]){
        m.quad(tip(a,end),tip(j,end),tip(j,end,h),tip(a,end,h),j===1?red:paint,T.enamel)
        n.beam(tip(a,end,.013),tip(j,end,.013),.022,cream,T.enamel,4)
      }
    }
    m.quad(tip(3,0),tip(3,1),tip(3,1,.122),tip(3,0,.122),red,T.enamel)
    m.beam(pt(s*.81,-.794,2.63),pt(s*.81,.834,2.742),.083,paint,T.metal,4)
    for(const z of [-.647,.657])m.pole(q(.81*s,z),y+2.527,z<0?.126:.209,.069,paint,T.metal,6)
  }
  m.pole(q(0,0),y+3.093,.552,.066,red,T.metal,6)
  const orbit=i=>pt(.588*Math.cos(i*TAU/16),.292*Math.sin(i*TAU/16),
    3.786+.298*Math.cos(i*TAU/16)+.093*Math.sin(i*TAU/16))
  for(let i=0;i<16;i++)m.beam(orbit(i),orbit(i+1),.027,red,T.metal,5)
  const p=q(0,0)
  for(let j=0;j<6;j++){
    const a=j*Math.PI/6,b=(j+1)*Math.PI/6
    m.pole(p,y+3.786-.231*Math.cos(a),.231*(Math.cos(a)-Math.cos(b)),.231*Math.sin(a),
      j===2?gold:0xc4d4d7,T.metal,10,.231*Math.sin(b),false)
  }
  for(const s of sides)m.beam(pt(0,0,3.786),orbit(s*4),.019,gold,T.brass,4)
}

// A deep wooden pediment carries an inset sun wheel on both faces.
// Carved boards meet the standing seam at the same double pitch.
function timber({m,n,q,pt,y,u,paint}){
  const slope=[[0,4.018],[.43,3.777],[1.169,2.992],[1.807,2.708]]
  for(const s of sides){
    const tip=(i,z,d=0)=>pt(s*slope[i][0],z,slope[i][1]-d)
    for(let j=1;j<slope.length;j++){
      const a=j-1
      m.quad(tip(a,-1.167),tip(a,1.167),tip(j,1.167),tip(j,-1.167),paint,T.seam,.823,2.334)
      m.quad(tip(a,-1.167,.139),tip(j,-1.167,.139),tip(j,1.167,.139),tip(a,1.167,.139),0x66452b,T.wood)
      for(const side of sides){
        const z=1.167*side
        m.quad(tip(a,z),tip(j,z),tip(j,z,.139),tip(a,z,.139),cream,T.woodwork)
        n.quad(tip(a,z*1.008,.027),tip(j,z*1.008,.027),
          tip(j,z*1.008,.212),tip(a,z*1.008,.212),cream,T.lace,j===2?4:3,1)
        m.tri(pt(0,side,2.58),tip(a,side,.114),tip(j,side,.114),0x80452d,T.siding)
      }
    }
    m.quad(tip(3,-1.167),tip(3,1.167),tip(3,1.167,.139),tip(3,-1.167,.139),paint,T.woodwork)
    m.box(q(0,s),y+2.536,3.604,.16,.152,paint,T.woodwork,u,true)
    const sun=(i,r,d)=>pt(Math.sin(i*TAU/16)*r,d*s,3.124+r*Math.cos(i*TAU/16))
    for(let i=0;i<16;i++){
      n.tri(sun(i,.164,1.036),sun(i+.5,i%2?.339:.389,1.036),sun(i+1,.164,1.036),i%2?gold:cream,T.woodwork)
      m.tri(sun(0,0,1.04),sun(i,.166,1.04),sun(i+1,.166,1.04),gold,T.enamel)
    }
    m.pole(q(0,s*1.069),y+3.961,.278,.061,paint,T.woodwork,6,.086)
    m.pole(q(0,s*1.069),y+4.23,.205,.095,cream,T.woodwork,6,.006)
  }
  m.box(q(0,0),y+2.556,3.342,.087,2.047,0x775035,T.wood,u,true)
}

const designs=[dome,flight,timber]
const colours=[[0x376d64,0x547967],[0x215678,0x11736d],[0x315764,0x79352b]]

// Both posts land inside the existing backrest. Lift the cantilevers
// above the high corner on a slope, leaving the seat and approach free.
export function parkShelter(tile,seat,theme,name){
  const {p,front,floor}=seat,u=normal(front),q=(x,z)=>add(add(p,u,x),front,z)
  const m=tile.base,n=tile.near,kind=theme%3,paint=colours[kind][theme>>>5&1]
  const accent=kind===1?red:gold,skin=kind===2?T.woodwork:T.metal
  let y=floor
  for(const s of sides)for(const a of sides)y=Math.max(y,tile.h(q(1.9*s,1.32*a)))
  const pt=(x,z,h)=>at(q(x,z),y+h)
  for(const s of sides){
    const x=s*.81,foot=q(x,-.224)
    m.pole(foot,floor+.925,y-floor+1.601,.089,paint,skin,kind===2?4:8)
    n.pole(foot,floor+.95,.156,.097,accent,T.enamel,8,.089)
    n.pole(foot,y+2.044,.105,.098,accent,T.enamel,8)
    m.box(q(x,0),y+2.452,.148,.137,1.687,paint,skin,u,true)
    for(const z of [-.749,.795]){
      m.beam(pt(x,-.224,2.091),pt(x,z,2.503),.059,paint,skin,5)
      n.beam(pt(x,-.224,2.211),pt(x,z,2.535),.024,accent,T.enamel,5)
    }
  }
  m.box(q(0,-.224),y+2.47,2.389,.118,.174,paint,skin,u,true)
  m.box(q(0,.824),y+2.421,2.413,.154,.156,paint,skin,u,true)
  if(name){
    m.box(q(0,.865),y+2.161,2.284,.302,.108,accent,T.enamel,u,true)
    tile.label(q(0,.927),u,y+2.178,2.247,.265,name,paint,-1,{ink:cream})
  }
  designs[kind]({m,n,pt,q,y,u,paint})
  tile.shadows.push([p,2.063,1.442,Math.atan2(u[1],u[0])])
}
