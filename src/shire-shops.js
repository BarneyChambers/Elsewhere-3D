import {at,normal,scale} from './geo.js'
import {T} from './surfaces.js'

const brass=0xc39a4a,iron=0x292723,cream=0xede1be
const villageShops={
  pub:'PUBLIC HOUSE   •   FREE HOUSE',bakery:'DAILY BREAD   •   CAKES & PIES',
  convenience:'GROCER   •   PROVISIONS',florist:'FLOWERS   •   SEEDS   •   PLANTS',cafe:'TEA   •   SCONES   •   PRESERVES'
}

// A carved sign with a brass cap, a curling wrought strap and two hangers.
// The painted art is on a shared sheet, legible from both directions.
function innBoard(tile,{q,u,y,flip,len,mid},paint,name){
  const {base:m,near:n}=tile,x=mid>len*.5?len-.542:.542
  const axis=normal(u).map(a=>a*flip)
  const z=.893,top=y+3.886,bottom=top-1.324
  const p=(a,h)=>at(q(x,a),top+h)
  m.box(q(x,.081),top-.527,.132,.615,.124,iron,T.metal,u)
  m.beam(p(.048,0),p(1.592,0),.037,iron,T.metal,6,.033,true)
  m.beam(p(.081,-.513),p(.635,0),.023,iron,T.metal,5)
  n.beam(p(1.48,0),p(1.57,0),.066,brass,T.brass,7,.019,true)
  const turn=t=>p(.498+.185*Math.cos(t),-.185+.185*Math.sin(t))
  for(let i=0;i<11;i++)n.beam(turn(i*.513),turn((i+1)*.513),.0151,iron,T.metal,4)
  for(const a of [z-.377,z+.377]){
    m.pole(q(x,a),top-.272,.295,.018,iron,T.metal,4)
    n.pole(q(x,a),top-.179,.084,.026,brass,T.brass,6)
  }
  m.box(q(x,z),bottom,1.058,1.091,.117,paint,T.woodwork,axis,true)
  for(const offset of [0,1.045])n.box(q(x,z),bottom+offset,1.138,.063,.179,brass,T.brass,axis,true)
  for(const d of [-1,1])tile.label(q(x+d*.063,z),axis,bottom+.067,1.017,.963,name,paint,-d*flip,{inn:true})
}

export function highStreet(tile,{q,u,y,len,flip,windows,...wall},finish,name){
  const {base:m,near:n}=tile,{paint,pub}=finish
  const band=len-.722,mid=len/2,h=y+2.615
  const c=scale(paint,1.128)
  m.box(q(mid,.11),h-.095,band,.53,.246,paint,T.woodwork,u,true)
  m.box(q(mid,.164),h+.414,band+.186,.075,.353,scale(c,.793),T.woodwork,u,true)
  n.box(q(mid,.186),h+.373,band+.092,.039,.246,scale(c,1.184),T.woodwork,u)
  n.box(q(mid,.20),h-.095,band+.037,.038,.165,scale(c,.704),T.woodwork,u,true)
  const face=Math.min(5.37,band-.716)
  tile.label(q(mid,.238),u,h-.071,face,.431,name.toUpperCase(),paint,flip,
    {ink:cream,subtitle:villageShops[finish.role]||'VILLAGE SHOP'})
  const l=(band-face)/2
  if(l>.453)for(const s of [-1,1]){
    const x=mid+s*(face+l)*.5
    const w=l-.27
    n.panel(q(x,.239),u,h-.023,w,.354,scale(paint,.779),T.woodwork)
    n.panel(q(x,.245),u,h+.011,w-.062,.294,c,T.woodwork)
    if(w>.24)n.beam(at(q(x,.242),h+.149),at(q(x,.283),h+.149),.114,brass,T.brass,8,.046,true)
  }
  // Low panelled stallrisers keep the stock off the damp cobbles.
  for(const {x,base,w,retail,panes} of windows)if(retail){
    const ht=base-y-.168
    m.box(q(x,.037),y+.055,w+.211,ht,.181,paint,T.woodwork,u,true)
    n.box(q(x,.09),y+.022,w+.369,.106,.258,scale(paint,.64),T.woodwork,u)
    for(let j=0;j<panes;j++){
      const a=x+w*((j+.5)/panes-.5),d=w/panes-.076
      n.panel(q(a,.134),u,y+.168,d,ht-.183,scale(paint,.592),T.woodwork)
      n.panel(q(a,.142),u,y+.204,d-.052,ht-.249,c,T.woodwork)
    }
    for(const s of [-1,1]){
      const a=x+s*(w/2+.082)
      n.box(q(a,.054),y,.098,2.551,.178,c,T.woodwork,u)
      n.box(q(a,.117),y+2.361,.163,.126,.212,scale(c,.846),T.woodwork,u,true)
    }
    if(pub){
      // A short brass grille protects the lower casement.
      n.beam(at(q(x-w*.52,.24),base+.14),at(q(x+w*.52,.24),base+.14),.026,brass,T.brass,6)
      for(const s of [-1,1])n.beam(at(q(x+s*w*.46,.24),base+.146),
        at(q(x+s*w*.46,.153),base-.028),.015,brass,T.brass,6)
    }
  }
  if(pub)innBoard(tile,{q,u,y,len,flip,...wall},paint,name)
}
