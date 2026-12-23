import {at,basis} from './geo.js'
import {T} from './surfaces.js'
import {sweptEave} from './chinese-roofs.js'

// A tiled span along the lintel. Dimensions include the raised corners.
// The two pitches and the short returns meet on the same ridge line.
export function stationTiles({tile,y},p,u,length,depth,peak,lift,colour,timber){
  const {base:m,near:n}=tile,q=basis(p,u),flare=Math.min(depth*.177,.225)
  const span=length-2*flare,h=y+peak
  for(const s of [-1,1]){
    const face={q:(x,z)=>q(x,s*z),u,flare,cover:T.greyTile,front:true}
    sweptEave(tile,face,0,span,h,depth,lift,colour,timber)
    const e=s*span*.5
    n.beam(at(q(e,0),h+.032),at(q(e+s*flare*.56,0),h+.235),.088,colour,T.greyTile,6,.045,true)
  }
  m.beam(at(q(-span*.5,0),h+.032),at(q(span*.5,0),h+.032),.081,colour,T.greyTile,6,.081,true)
}

// Folded metal decks use measured transverse sections. Each point is on
// the soffit. Keep both diagonals together where a wing turns upwards.
// The coloured reveal is a strip in the edge itself, clear of the signs.
export function foldedDeck(m,point,bays,section,depth,cover,lining,trim){
  const row=x=>section.map(([z,h])=>[0,depth*.31,depth].map(d=>point(x,z,h+d)))
  const edge=(a,b)=>{
    m.quad(a[0],b[0],b[1],a[1],trim,T.enamel)
    m.quad(a[1],b[1],b[2],a[2],cover,T.metal)
  }
  let previous=row(bays[0])
  for(let i=1;i<bays.length;i++){
    const next=row(bays[i]),span=bays[i]-bays[i-1]
    for(let j=1;j<section.length;j++){
      const a=previous[j-1],b=previous[j],c=next[j],d=next[j-1],w=section[j][0]-section[j-1][0]
      m.quad(a[2],b[2],c[2],d[2],cover,T.seam,w,span)
      m.quad(a[0],d[0],c[0],b[0],lining,T.metal,span,w)
      if(i===1)edge(a,b)
      if(i===bays.length-1)edge(c,d)
    }
    edge(next[0],previous[0])
    edge(previous.at(-1),next.at(-1))
    previous=next
  }
}

// An enamel seal on the outer face of the canopy. A white gate with
// turned-up eaves repeats in the smaller trackside panels.
export function stationSeal(m,point,r){
  const red=0xbd3126,white=0xf7f3e6
  const p=(x,h)=>point(x*r,h*r)
  m.quad(p(-1,-1),p(1,-1),p(1,1),p(-1,1),red,T.enamel)
  const f=(x,h)=>point(x*r,h*r,.009)
  for(const s of [-1,1]){
    m.quad(f(0,.695),f(s*.794,.357),f(s*.794,.122),f(0,.439),white,T.enamel)
    m.quad(f(s*.499,.296),f(s*.687,.205),f(s*.687,-.703),f(s*.499,-.586),white,T.enamel)
    m.quad(f(0,-.195),f(s*.735,-.11),f(s*.735,-.316),f(0,-.411),white,T.enamel)
  }
  m.quad(f(-.1,-.69),f(.1,-.69),f(.1,.151),f(-.1,.151),white,T.enamel)
}
