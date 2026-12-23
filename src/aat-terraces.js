import {roofLife,roofLifeCatalog as ids} from '../Elsewhere/src/roof-life.js'
import {T} from './mesh.js'
import {terraceFitting,terraceGarden} from './arabian-terraces.js'
import {parapetOutlet} from './aat-rain.js'
import {add,area,at,contains,dist,normal,sub,unit} from './geo.js'

// Prefer a front corner, leaving a central access strip for vents and
// tanks elsewhere on the deck. Check the return as well as the frontage.
export function terraceCorner(ps){
  const sign=Math.sign(area(ps))
  for(let i=0;i<ps.length;i++){
    const a=ps[i],b=ps[(i+1)%ps.length],u=unit(sub(b,a)),v=normal(u)
    const w=Math.min(2.72,dist(a,b)/2-.68)
    if(w<1.1)continue
    const q=(x,z)=>add(add(a,u,.31+x),v,sign*(.31+z))
    if([0,w/2,w].every(x=>[0,.76,1.56].every(z=>contains(q(x,z),ps))))return {w,q,u}
  }
}

export function drawTerrace(tile,f,d,y,reserve,regional){
  const details=roofLife(d)
  if(!details.length)return
  const has=id=>details.includes(String(id))
  const m=tile.base,n=tile.near,ps=f.p
  const c=d.cover==='earth'?0xbd8961:0xc4bba6
  for(let i=0;i<ps.length;i++){
    const a=ps[i],b=ps[(i+1)%ps.length],u=unit(sub(b,a)),len=dist(a,b)
    const p=x=>add(a,u,len*x)
    const cut=i===0&&len>2&&d.cover==='earth'
    if(i===0&&len>=3.4)parapetOutlet(m,a,u,len,y,c)
    else m.box(p(.5),y,len,.47,.144,c,T.plaster,u)
    if(cut){
      const count=Math.min(24,Math.ceil(len/.441))
      for(let j=0;j<=count;j++)m.box(p(j/count),y+.47,len/count*.49,.212,.144,c,T.plaster,u)
    }
    m.box(p(.5),y+(cut?.682:.47),len+.12,.078,.206,0x908471,T.slab,u)
  }
  if(details.length===1)return
  const deck=terraceCorner(ps)
  if(!deck)return
  const {q,u,w}=deck
  reserve?.(q(w/2,.78),u,w,1.56)
  if(has(ids.tank)){
    if(terraceFitting(regional,d,deck,y,true,tile))return
    const p=q(w/2,.77),r=Math.min(w*.43,.546),h=1.056+.07*(d.year%4)
    m.box(p,y,2*r+.063,.127,2*r+.063,0xb6aa91,T.slab,u)
    m.pole(p,y+.127,h,r,0x343c42,T.metal,12)
    m.pole(p,y+.127+h,.185,r,0x40484a,T.metal,12,.241)
    n.pole(p,y+.312+h,.092,.25,0x202a2f,T.metal,10)
    for(let i=1;i<4;i++)n.pole(p,y+.127+h*i/4,.048,r+.016,0x24282d,T.metal,12,undefined,false)
    const pipe=q(w/2+r+.061,.77)
    n.pole(pipe,y,.334,.039,0x91938b,T.metal,5)
    n.beam(at(pipe,y+.334),at(p,y+.334),.039,0x91938b,T.metal,5)
  }else if(has(ids.panel)){
    const count=Math.max(1,Math.floor(w/.89))
    const point=(x,z)=>at(q(x,z*1.56),y+.526+z*.53)
    for(let i=0;i<count;i++){
      const a=w*i/count+.022,b=w*(i+1)/count-.022
      m.quad(point(a,0),point(b,0),point(b,1),point(a,1),0x284869,T.photovoltaic)
      for(const x of [a,b]){
        m.beam(point(x,0),point(x,1),.033,0x9eaaa8,T.metal,4)
        // Keep the rack standing when nearby detail is culled.
        for(const z of [0,1])m.beam(at(q(x,z*1.56),y),point(x,z),.031,0x767878,T.metal,4)
      }
    }
  }else if(has(ids.garden)){
    const timber=0x765033
    m.box(q(w/2,.236),y,w-.32,.429,.356,0xa85f42,T.clay,u)
    n.box(q(w/2,.236),y+.426,w-.358,.025,.32,0x644432,T.gravel,u)
    const planted=terraceGarden(tile,regional,d,deck,y)
    const count=planted?0:Math.floor(w/.257)
    for(let i=0;i<count;i++){
      const p=q(.18+(w-.36)*(i+.5)/count,.236)
      m.pole(p,y+.434,.258+.107*((d.year+i)%4),.163,i%2?0x72884a:0x515f35,T.grass,5,.077)
    }
    for(const z of [.776,1.22]){
      const p=q(.226,z)
      m.pole(p,y,.386,.13,0xa44f34,T.clay,7,.19)
      if(!planted)m.pole(p,y+.391,.458,.23,0x618139,T.grass,6,.073)
    }
    if(has(ids.pergola)){
      if(terraceFitting(regional,d,deck,y,false,tile))return
      for(const x of [.067,w-.067]){
        for(const z of [0,1.56])m.box(q(x,z),y,.093,2.17,.093,timber,T.wood,u)
        m.box(q(x,.78),y+2.16,.11,.138,1.78,timber,T.wood,u)
      }
      for(let i=0;i<=6;i++)m.box(q(w/2,1.56*i/6),y+2.289,w+.119,.097,.119,timber,T.wood,u)
    }
  }
}
