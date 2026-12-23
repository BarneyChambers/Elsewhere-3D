import {add,at,basis,hash,normal} from './geo.js'
import {T} from './surfaces.js'
import {sweptEave} from './chinese-roofs.js'
import {foldedDeck} from './chinese-station-roofs.js'
import {busDistrict} from './chinese-bus-stops.js'
import {busGlass} from './chinese-bus-glass.js'

const sides=[-1,1],gold=0xcf9d57,white=0xe4e6dc,slate=0x58605e,charcoal=0x283739

// The street-facing roof is cantilevered from the two back posts. Keep
// both flanks open, especially the side holding the abandoned bag.
function tiledRoof({tile,m,n,u,q,pt,level,paint,district}){
  const trim=district==='quay'?0x417568:slate,peak=2.772
  for(const s of sides){
    const face={q:(x,z)=>q(x,z*s),u,cover:T.greyTile,flare:.108}
    sweptEave(tile,face,0,2.719,level+peak,.782,.23,trim,paint)
    const x=s*1.31
    m.box(q(x,-.028),level+2.341,.123,.121,1.439,paint,T.wood,u,true)
    n.box(q(x,.343),level+2.247,.131,.096,.533,paint,T.wood,u,true)
    n.box(q(x,.474),level+2.199,.18,.052,.237,gold,T.enamel,u,true)
    n.beam(pt(x,.53,2.163),pt(x,-.48,2.378),.038,paint,T.wood,5)
    m.box(q(x,0),level+2.431,.109,.234,.117,paint,T.wood,u,true)
    n.beam(pt(s*1.321,0,peak+.045),pt(s*1.433,0,peak+.196),.069,trim,T.greyTile,6,.037,true)
  }
  m.beam(pt(-1.369,0,peak+.021),pt(1.369,0,peak+.021),.072,trim,T.greyTile,6,.072,true)
  m.box(q(0,-.645),level+2.367,2.663,.093,.13,paint,T.wood,u,true)
  for(let i=-4;i<=4;i++){
    const x=i*.277
    n.quad(pt(x-.037,-.781,2.421),pt(x+.037,-.781,2.421),pt(x+.037,-.654,2.421),pt(x-.037,-.654,2.421),paint,T.wood)
    n.panel(q(x,-.781),u,level+2.421,.074,.083,paint,T.wood)
    n.panel(q(x,-.785),u,level+2.43,.053,.054,gold,T.enamel)
  }
  return 2.39
}

function metalRoof({m,n,u,q,pt,paint,level,wings,industrial}){
  const trim=industrial?0xe6aa43:wings?gold:0x219587
  const section=wings?[[-1.5,2.879],[-.9,2.483],[-.643,2.396],[.643,2.396],[.9,2.483],[1.5,2.879]]:
    industrial?[[-.795,2.736],[-.244,2.483],[.301,2.352],[.795,2.576]]:
    [[-.795,2.392],[-.681,2.511],[-.431,2.608],[.035,2.663],[.434,2.602],[.699,2.471],[.795,2.392]]
  const deck=wings?(z,x,h)=>pt(x,-z,h):pt
  foldedDeck(m,deck,wings?[-.794,.794]:[-1.5,1.5],section,.117,paint,white,trim)
  const head=wings?2.754:industrial?2.427:2.521
  for(const s of sides){
    const x=1.31*s
    for(let i=1;i<section.length;i++){
      const [a,h]=section[i-1],[b,k]=section[i]
      if(wings)n.beam(deck(.627*s,a*.987,h-.011),deck(.627*s,b*.987,k-.011),.026,paint,T.metal,5)
      else m.beam(pt(x,a*.966,h+.006),pt(x,b*.966,k+.006),.041,paint,T.metal,5)
    }
    if(wings)m.box(q(x,0),level+head-.093,.104,.096,1.496,paint,T.metal,u,true)
    const end=wings?head-.062:industrial?2.668:2.514
    m.beam(pt(x,.53,2.136),pt(x,-.667,end),.037,paint,T.metal,6)
    n.beam(pt(x,.53,2.266),pt(x,-.182,(end+2.136)*.5+.045),.024,trim,T.enamel,5)
  }
  return head
}

export function chineseShelter(tile,b,u,y,f){
  const m=tile.base,n=tile.near,q=basis(b,u),screen=add(b,normal(u),.54)
  const district=busDistrict(tile,f.p?.[0]||b),seed=hash(f.id+'/shelter',tile.seed)
  const old=district==='lilong'||district==='quay'||district==='arcade'
  const wings=district==='finance',industrial=district==='mill'||district==='workUnits'
  const paint=old?district==='quay'?0x382e2a:0x862e21:wings?0x23495e:industrial?0x3c695f:seed&2?0x196758:0x155f68
  const feet=sides.map(s=>q(1.31*s,.53)),heights=feet.map(p=>tile.h(p))
  const level=Math.max(y,tile.h(b),...heights),base=Math.min(...heights)+.128
  const pt=(x,z,h)=>at(q(x,z),level+h)
  const site={tile,m,n,q,u,pt,level,old,wings,industrial,district,paint,seed}
  const head=old?tiledRoof(site):metalRoof(site),skin=old?T.wood:T.metal
  for(let i=0;i<2;i++){
    const p=feet[i],foot=heights[i]-.046
    m.pole(p,foot,level+head-foot,.062,paint,skin,8,.062,false)
    n.pole(p,foot,heights[i]+.276-foot,.064,charcoal,T.metal,8,.064,false)
    n.pole(p,heights[i]+.266,.044,.065,old||wings?gold:white,T.enamel,8,.065,false)
  }
  m.panel(screen,u,base,2.62,level+2.282-base,old?0x706753:0x57818a,T.glass)
  for(const h of [base,level+2.276])m.box(screen,h-.046,2.631,.083,.128,paint,skin,u,true)
  for(const side of sides){
    const x=side*(old?.971:1.215)
    n.box(q(x,.54),base,.047,level+2.27-base,.125,paint,skin,u)
    if(old)m.panel(q(1.133*side,.515),u,level+.249,.25,1.969,paint,T.fret,1,4)
    busGlass(site,side)
    const name=f.tags.name
    if(name&&name!=='Bus')tile.label(q(0,.54+.059*side),u,level+2.039,1.77,.183,name,paint,side,{ink:0xfff0ce},true)
  }
  m.box(screen,level+2.029,2.537,.205,.105,paint,skin,u,true)
  n.box(q(0,.419),level+2.267,1.734,.061,.129,0xffcf84,T.light,u,true)
  tile.solid(add(screen,u,-1.31),add(screen,u,1.31),y,2.36,null,.075)
}
