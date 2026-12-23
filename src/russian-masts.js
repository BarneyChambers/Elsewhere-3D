import {add,at,basis,normal,rect} from './geo.js'
import {streetQuarter} from './russian-streets.js'
import {T} from './surfaces.js'

const sides=[-1,1],chalk=0xe8e0c8,black=0x252923,rust=0x864528
const iron=0x324541,gold=0xc49a58,steel=0x556065,blue=0x1f5268

// The road is on the negative side of the crossarm. The enamel plate,
// with its raised lightning stroke, sits just above a pedestrian's head.
function warning(n,p,v,y){
  const q=basis(p,v),axis=normal(v)
  n.box(q(-.117,0),y+2.051,.277,.267,.073,0x343a35,T.metal,axis,true)
  n.panel(q(-.159,0),axis,y+2.066,.25,.237,chalk,T.enamel)
  const point=(x,h,d)=>at(q(-d,x),y+2.08+h)
  const triangle=(w,z,d,c)=>n.tri(point(-w,z,d),point(w,z,d),point(0,z+w*1.795,d),c,T.enamel)
  triangle(.117,0,.164,black)
  triangle(.096,.012,.168,0xf4be1a)
  const tip=(x,h)=>point(x,h,.172)
  n.quad(tip(.005,.14),tip(.027,.14),tip(-.013,.076),tip(-.03,.076),black)
  n.quad(tip(-.03,.076),tip(.023,.09),tip(.014,.075),tip(-.019,.064),black)
  n.tri(tip(.023,.09),tip(-.007,.027),tip(.003,.079),black)
}

// A single precast taper passes through all three painted courses. Its
// corners lie inside the same 135 mm radius as the round street columns.
function concrete(m,p,v,base,y,mill){
  const edge=h=>rect(p,v,.19-h*.008,.187-h*.008).reverse().map(q=>at(q,y+h))
  let row=edge(0).map(([x,,z])=>[x,base,z]),low=base
  for(const [h,c,t] of [[.846,mill?black:chalk,T.slab],[1.063,mill?0xd4982f:black,T.enamel],
    [1.376,mill?black:chalk,T.slab],[8.13,0xb6b1a4,T.concrete]]){
    const next=edge(h)
    for(let i=0;i<4;i++){
      const j=(i+1)%4
      m.quad(row[i],row[j],next[j],next[i],c,t,.093,(y+h-low)*.43)
    }
    low=y+h
    row=next
  }
  m.quad(...row,0x9e9e96,T.concrete)
}

function column({m,n,p,y,base,timber,arch}){
  const skin=timber?T.wood:T.metal,paint=timber?0x705138:arch?iron:steel
  // Each section starts at the end of the previous one. Open interior
  // caps keep bands flush around this tapered shaft.
  const tint=timber?chalk:arch?gold:blue
  const radius=h=>.134-.006*h
  m.pole(p,base,y+.943-base,.134,timber?0xb8ac99:paint,timber?T.concrete:skin,8,radius(.943),false)
  m.pole(p,y+.943,.172,radius(.943),tint,T.enamel,8,radius(1.115),false)
  m.pole(p,y+1.115,7.015,radius(1.115),paint,skin,8,radius(8.13))
  if(timber){
    for(const h of [1.133,1.451])n.pole(p,y+h,.078,.134,0x393831,T.metal,8)
  }else if(arch){
    n.pole(p,y+1.148,.065,.135,gold,T.brass,8)
    n.pole(p,y+8.087,.185,.101,iron,T.metal,8,.042)
    n.pole(p,y+8.267,.082,.061,gold,T.brass,6,.025)
  }
}

function crossarm({m,n,p,v,y,timber,arch,modern,mill,pins}){
  const colour=arch?iron:timber?0x72442d:modern?blue:mill?rust:steel
  const reach=Math.max(0,pins[3]),shift=reach-.72
  const point=(x,h)=>at(add(p,v,x>0?x*(reach/.72):x),y+h)
  if(modern){
    for(const s of sides){
      if(s>0&&!reach)continue
      const lo=(s>0?Math.max(.17,pins[2]):-pins.findLast(x=>x<0))-.113
      const hi=(s>0?reach:.72)+.093
      m.beam(point(0,6.524),point(.683*s,7.756),.087,steel,T.metal,6,.061)
      m.box(add(p,v,(lo+hi)*.5*s),y+7.699,hi-lo,.134,.142,blue,T.enamel,v,true)
    }
    n.pole(p,y+6.43,.217,.119,blue,T.enamel,7)
    return
  }
  m.box(add(p,v,shift*.5),y+7.699,1.651+shift,.134,.141,colour,timber?T.wood:T.metal,v,true)
  if(timber)m.box(add(p,v,shift*.369),y+7.008,1.063+shift*.738,.112,.126,0x483c2d,T.wood,v,true)
  if(arch)n.pole(p,y+6.593,.138,.118,gold,T.brass,8)
  for(const s of sides){
    if(s>0&&!reach)continue
    const end=point(.717*s,7.736)
    if(arch){
      const arc=[[0,6.655],[.113,7.091],[.261,7.417],[.464,7.631],[.729,7.738]]
      for(let j=1;j<arc.length;j++){
        const a=arc[j-1],b=arc[j]
        m.beam(point(s*a[0],a[1]),point(s*b[0],b[1]),.039,iron,T.metal,4)
      }
      n.beam(point(.358*s,7.495),point(.358*s,7.709),.023,gold,T.brass,4)
    }else if(timber){
      m.beam(point(.399*s,7.049),end,.035,rust,T.rust,5)
      n.beam(point(0,6.691),point(.403*s,7.072),.025,steel,T.metal,4)
    }else{
      m.beam(point(0,6.96),end,.047,colour,T.metal,4)
      n.beam(point(.336*s,7.305),point(.336*s,7.72),.026,steel,T.metal,4)
    }
  }
}

// All four pins are supplied by the cable pass. Their ceramic necks
// intersect the surveyed wires at 7.98 m, including at a sector seam.
export function russianMast(tile,p,v,y,pins,district=tile.district){
  const m=tile.base,n=tile.near,kind=streetQuarter(tile,p,district)
  const arch=kind==='perimeter',timber=kind==='timber',modern=kind==='exchange',mill=kind==='foundry'
  let base=y
  for(const q of rect(p,v,.272,.272))base=Math.min(base,tile.h(q))
  const g={m,n,p,v,y,base:base-.049,arch,timber,modern,mill,pins}
  if(arch||timber||modern)column(g)
  else concrete(m,p,v,g.base,y,mill)
  if(!arch&&!modern)warning(n,p,v,y)
  crossarm(g)
  const c=modern?0x7fb6bf:timber?0xa5c5a9:chalk
  for(const x of pins){
    const q=add(p,v,x)
    m.pole(q,y+7.812,.218,.061,c,T.porcelain,6,.043)
    n.pole(q,y+7.867,.058,.083,c,T.porcelain,6,.062)
    n.pole(q,y+7.958,.038,.057,black,T.metal,6)
  }
}
