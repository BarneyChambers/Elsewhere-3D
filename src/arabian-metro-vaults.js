import {T} from './surfaces.js'

const ivory=0xffe3b6,copper=0xbc7340,bronze=0x463b33,teal=0x22616b,white=0xecf1e9
const sides=[-1,1]

// One structural section per pair of posts. A pinched, central lantern
// lights the deep halls. The folded concrete portals have two ridge lights.
const cavern=[3.063,3.292,3.581,3.92,4.123,3.92,3.581,3.292,3.063]
const folded=[3.063,3.433,3.844,4.043,3.727,4.043,3.844,3.433,3.063]
export function metroVault(b,badge){
  const {m,n,s,tile,point,box,iron,bright}=b
  const deep=s.style==='cavern',section=deep?cavern:folded
  const rim=deep?teal:ivory,skin=deep?T.enamel:T.precast
  const at=(x,i,h=0)=>point(x,1+(i-4)*.529,section[i]+h)
  for(const x of [-.552,0,2,4,6,8]){
    const front=x<0,width=front?.123:.071,base=front?-.152:-.096
    for(let i=0;i<8;i++){
      for(const side of sides){
        const a=x+side*width
        m.quad(at(a,i,base),at(a,i+1,base),at(a,i+1,.061),at(a,i,.061),rim,skin)
      }
      m.quad(at(x-width,i,base),at(x-width,i+1,base),at(x+width,i+1,base),at(x+width,i,base),iron,T.metal)
      m.quad(at(x-width,i,.061),at(x+width,i,.061),at(x+width,i+1,.061),at(x-width,i+1,.061),rim,skin)
      if(front){
        const a=x-width-.005
        n.quad(at(a,i,-.106),at(a,i+1,-.106),at(a,i+1,-.069),at(a,i,-.069),bright,T.light)
      }
    }
  }
  // Match the sixteen pieces of safety glass on the street survey.
  // Splitting at the centre frame keeps joints out of the stair aperture.
  for(let i=0;i<8;i++){
    for(const [a,c] of [[-.552,4],[4,8]]){
      tile.glass?.quad(at(a,i),at(c,i),at(c,i+1),at(a,i+1),deep?0x3a8393:0x8ea1ac,T.stairGlass,4,.658)
    }
    if(i)n.beam(at(-.549,i),at(8,i),.037,bronze,T.metal,5)
    if(i===0||i===7||!deep&&(i===3||i===4)){
      m.quad(at(-.547,i,.014),at(8,i,.014),at(8,i+1,.014),at(-.547,i+1,.014),deep?teal:copper,T.seam,5,.517)
    }
  }
  for(const s of sides){
    const z=1+s*2
    box(3.712,z,2.973,8.674,.262,.109,rim,skin)
    box(3.711,z+s*.145,3.008,8.658,.044,.063,copper,T.metal,n)
    for(const x of [.015,2,4,6,7.966]){
      n.beam(point(x,z,2.933),at(x,4+s*2,-.052),.043,copper,T.metal,5)
    }
  }
  box(-.633,1,3.032,.133,.178,section[4]-3.082,bronze)
  box(-.649,1,3.493,.153,1.377,.093,copper,T.brass)
  badge(-.773,1,3.552,.471)
  for(const x of [0,2,4,6,8])box(x,1,2.969,.114,4.09,.092,iron)
}

// Metal wings cant out above a central drain. Keep the glazed windbreak
// below the tie and the working lights under the soffit on the open lane.
function wing(b,s){
  const {point,m,n,box}=b
  const swept=b.s.style==='glass',c=swept?white:teal,trim=swept?teal:copper
  const span=[-1.123,0,1,2,3,4,5,6,7,8.179]
  const h=i=>swept?3.477+.548*(1-i/9)**2:3.507+(i%2?.022:.287)
  const p=(i,t,d=0)=>point(span[i],1+s*t*2.25,3.133+(h(i)-3.133)*t+d)
  for(let i=0;i<span.length-1;i++){
    const j=i+1
    m.tri(p(i,0),p(i,1),p(j,0),c,T.metal)
    m.tri(p(j,0),p(i,1),p(j,1),swept?c:bronze,T.metal)
    m.quad(p(i,1),p(j,1),p(j,1,-.157),p(i,1,-.157),trim,T.enamel)
    n.quad(p(i,1.004,-.119),p(j,1.004,-.119),p(j,1.004,-.082),p(i,1.004,-.082),ivory,T.light)
    if(i%2!==0){
      const x=span[i]
      if(s===1)box(x,1,2.993,.141,4.124,.066,bronze)
      n.beam(point(x,1+s*2,3.013),p(i,.783,-.049),.061,trim,T.metal,5)
    }
  }
  for(const i of [0,span.length-1]){
    m.quad(p(i,0),p(i,1),p(i,1,-.156),p(i,0,-.104),trim,T.metal)
  }
  for(let i=0;i<span.length;i++)m.beam(p(i,0,-.041),p(i,1,-.063),.053,c,T.metal,5)
  const z=1+s*2
  if(!swept)for(const x of [1,3,5,7]){
    m.panel(b.q(x,z+s*.022),b.u,b.y+3.041,1.929,.276,bronze,T.fret,6,1)
    box(x,z,3.291,1.966,.083,.056,copper,T.metal)
  }
}

export function metroPavilion(b,badge){
  const {box,bright,iron,line,face,u}=b
  for(const s of sides){
    wing(b,s)
    const z=1+s*2
    box(.68,z+s*.039,2.316,1.115,.126,.497,line,T.enamel)
    face(.68,z+s*.11,2.357,1.036,.413,'A1',line,white,'text',u,s)
    box(3.495,1+s*.511,2.959,9.312,.067,.081,bright,T.light,b.n)
  }
  box(3.521,1,3.003,9.382,.139,.173,iron)
  box(.383,-1.039,3.008,.155,.097,1.381,bronze)
  box(.383,-1.039,4.272,1.113,.104,.131,copper,T.brass)
  badge(.383,-1.039,4.381,.515,true)
  box(-.981,1,3.133,.091,.126,.735,bronze)
  badge(-1.084,1,3.842,.446)
}
