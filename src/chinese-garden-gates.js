import {add,at,basis,dist,scale} from './geo.js'
import {T} from './surfaces.js'

const sides=[-1,1],iron=0x292f31,brass=0xc39c5b

// A miniature hip on the plaster or timber pier. Lay the tile courses
// down each face. A short overhanging ridge ties the two end hips in.
export function gateCoping(tile,p,u,top,w,trim,water){
  const m=tile.base,n=tile.near,q=basis(p,u)
  const half=Math.min(.228,w*.5+.053),end=half*(water?.46:.61)
  const rise=water?.104:.087,bottom=top+.068
  const eave=(x,z)=>at(q(x*half,z*half),bottom+.027)
  const apex=x=>at(q(x*end,0),bottom+rise)
  m.box(p,bottom-.004,2*half,.032,2*half,scale(trim,.74),T.seam,u,true)
  for(const s of sides){
    m.quad(apex(s),apex(-s),eave(-s,s),eave(s,s),trim,T.greyTile,half*.97,.128)
    m.tri(eave(s,s),eave(s,-s),apex(s),trim,T.greyTile,half*.97,.133)
    // A shallow stone inset under the weathering is visible from
    // both the garden and pavement, including after a panel breaks.
    const along=s>0?u:[-u[0],-u[1]]
    n.panel(q(0,s*(w*.5+.004)),along,top-.263,w*.81,.154,iron,T.woodwork)
    n.panel(q(0,s*(w*.5+.009)),along,top-.248,w*.72,.125,water?brass:0xbab29b,T.fret,2,1)
  }
  n.box(p,bottom+rise-.013,2*end+.058,.037,.059,scale(trim,.79),T.greyTile,u)
}

// The hinge, flap and inclined rain hood sit around the reserved address
// plate. Keep both its paint and the original search point on the front.
export function gardenLetterbox(tile,plan,a,p,mid,no,c){
  const {out,facing}=plan,m=tile.base,n=tile.near
  const u=[out[1],-out[0]],q=basis(p,u),run=dist(a,p)
  if(run>.24){
    // On a hedge the box sits in front of the leaves, farther from
    // the gatepost than on a wall. A shoe closes the gap to the timber.
    m.box(q(0,-run*.5),mid-.091,.126,.212,run-.106,iron,T.metal,u,true)
  }
  m.box(p,mid-.159,.433,.303,.198,c,T.enamel,u,true)
  m.panel(q(0,.102),u,mid-.143,.411,.187,iron,T.metal)
  m.panel(q(0,.106),u,mid-.136,.396,.174,c,T.enamel)
  const roof=(x,z,h)=>at(q(x*.226,z),mid+h)
  const edge=s=>roof(s,.122,.157),back=s=>roof(s,-.111,.186)
  const foot=(s,z)=>roof(s,z,.139)
  m.quad(back(1),back(-1),edge(-1),edge(1),scale(c,1.258),T.enamel)
  m.quad(foot(-1,.122),foot(1,.122),edge(1),edge(-1),scale(c,.69),T.metal)
  m.quad(foot(1,-.111),foot(-1,-.111),back(-1),back(1),c,T.enamel)
  for(const s of sides){
    m.quad(foot(s,s>0?.122:-.111),foot(s,s>0?-.111:.122),s>0?back(s):edge(s),s>0?edge(s):back(s),c,T.enamel)
    n.panel(q(.19*s,.111),u,mid-.112,.012,.034,brass,T.brass)
  }
  m.panel(q(0,.104),u,mid+.061,.332,.049,0x151e1c,T.metal)
  n.box(q(0,.11),mid+.095,.351,.025,.021,brass,T.brass,u)
  n.box(q(.183,.109),mid+.054,.024,.067,.017,brass,T.brass,u)
  if(no)tile.label(add(p,out,.125),facing,mid-.123,.36,.157,no,c,-1)
}
