import {T} from './surfaces.js'

const teal=0x155457,verdigris=0x41817a,cream=0xf3e0b9,brick=0xad5938,brass=0xd6a452
const basalt=0x776859,ink=0x253e42,sides=[-1,1]

// The gable sits below the dial on the street and above the waiting
// room on the track side. Fit the grilles beneath the measured pitches.
function gable({m,n,d,pt,q,u,top,face},s){
  const z=d*.5*s,p=(x,h)=>pt(x*s,z+s*.051,h)
  face(p(-1.058,.279),p(1.058,.279),p(1.058,.882),p(-1.058,.882),ink,T.louver,2,1)
  if(!m)return
  m.box(q(0,z+s*.057),top+.157,2.471,.132,.213,cream,T.ashlar,u,true)
  for(const i of [-1,0,1]){
    const x=.744*i,base=top+.283,h=i?.601:.853
    if(!i)m.panel(q(x,z+s*.055),u,base+.583,.628,h-.583,ink,T.louver)
    m.panel(q(x,z+s*.073),u,base,.642,h,brass,T.screen,5,i?4:6)
    m.panel(q(x,z+s*.127),u,base+h-.018,.804,.389,brick,T.arch)
    for(const j of sides){
      if(i&&i!==j)continue
      n.box(q(x+j*.372,z+s*.052),base,.131,h+.018,.17,cream,T.ashlar,u)
    }
  }
  for(const dir of sides){
    const x=dir*2.94
    n.panel(q(x,z+s*.052),u,top+.246,3.119,.211,teal,T.azulejo,15,1)
    m.panel(q(x,z+s*.049),u,top+.465,3.201,.093,cream,T.ashlar)
  }
}

// Four open pointed arches carry the stepped pavilion. The lamp is set
// back behind a pierced bronze grille, with clear sky to either side.
function lantern(k,z,s,axis){
  const {pt,m,n,face}=k
  const p=(x,r,h)=>axis?pt(s*r,z-s*x,h):pt(s*x,z+s*r,h)
  const plane=(r,a,b,c,t,w,h)=>face(p(-.309,r,a),p(.309,r,a),p(.309,r,b),p(-.309,r,b),c,t,w,h)
  plane(.309,5.118,6.059,0xffdb91,T.tube,1,1)
  if(m)plane(.321,5.118,6.055,ink,T.screen,4,6)
  for(const i of sides){
    const a=i<0?-.963:0,b=i<0?0:.963,ha=a?5.463:5.94,hb=b?5.463:5.94
    face(p(a,1.263,ha),p(b,1.263,hb),p(b,1.263,6.063),p(a,1.263,6.063),cream,T.ashlar)
    if(!m)continue
    m.quad(p(a,.951,ha),p(b,.951,hb),p(b,1.263,hb),p(a,1.263,ha),basalt,T.ashlar)
    m.quad(p(a,.951,6.063),p(b,.951,6.063),p(b,.951,hb),p(a,.951,ha),cream,T.ashlar)
    n.quad(p(a,1.275,ha),p(b,1.275,hb),p(b,1.275,hb+.086),p(a,1.275,ha+.086),teal,T.azulejo,9,1)
  }
  if(!m)return
  n.quad(p(-1.319,1.461,6.155),p(1.319,1.461,6.155),p(1.319,1.461,6.282),p(-1.319,1.461,6.282),
    teal,T.azulejo,21,1)
  // Ceramic inlays flank the metal rim of each of the four clocks.
  const r=axis?1.471:1.421
  for(const i of sides){
    const x=i*1.237,a=x-.071,b=x+.071
    n.quad(p(a,r,2.192),p(b,r,2.192),p(b,r,4.314),p(a,r,4.314),teal,T.azulejo,1,15)
  }
}

function roof(k,z){
  const {tiers,block,m,q,u,top}=k
  tiers(0,z,[[4.767,3.017,2.934,teal],[4.929,3.203,3.158,teal,T.seam],
    [5.041,3.203,3.158,cream,T.ashlar],[5.123,2.782,2.782,brass,T.metal]])
  for(const s of sides){
    for(const i of sides)block(i*1.107,z+s*1.107,5.107,.312,.312,.967,cream,T.ashlar)
    for(const axis of [0,1])lantern(k,z,s,axis)
    gable(k,s)
  }
  // Close the underside of the canopy above the real openings. The four
  // dials and clock footprint below remain those of the shared station.
  if(m)m.flat(q(0,z),u,top+6.051,2.704,2.704,basalt,T.slab)
  tiers(0,z,[[6.051,2.704,2.704,cream],[6.151,2.897,2.897,cream,T.ashlar],
    [6.292,2.897,2.897,teal,T.enamel],[6.377,2.611,2.611,cream,T.ashlar],
    [6.533,2.258,2.258,verdigris,T.seam],[6.603,2.258,2.258,teal,T.enamel],
    [6.834,.598,.598,verdigris,T.seam],[6.928,.565,.565,teal,T.metal],
    [7.088,.218,.218,brass,T.brass]])
}

// A narrow sliver of masonry beside the door can already hold a post.
// Use that post as the jamb instead of building a second one over it.
function opening(tile,{q,u,mid,dw,front},{x,w,h,base}){
  const m=tile.base,n=tile.near,b=base+h+.011
  const half=w*.5+.137,post=dw*.5+.223
  const l=front&&x>mid?Math.max(x-half,mid+post):x-half
  const r=front&&x<mid?Math.min(x+half,mid-post):x+half
  m.box(q((l+r)*.5,.077),base-.123,r-l,.118,.244,cream,T.ashlar,u,true)
  for(const s of sides){
    const end=x+s*(w*.5+.012)
    if(front&&Math.abs(end-mid)<dw*.5+.409)continue
    m.panel(q(end+s*.072,.119),u,base,.144,h+.013,cream,T.ashlar)
    n.wall(q(end,.016),q(end,.121),base,h,basalt,T.ashlar)
    n.panel(q(end+s*.069,.134),u,base+.077,.074,h-.144,teal,T.azulejo,1,19)
  }
  if(front){
    m.panel(q(x,.122),u,b,w+.194,.126,teal,T.azulejo,12,1)
    return
  }
  m.panel(q(x,.103),u,b,w+.229,.366,brick,T.arch)
  n.panel(q(x,.138),u,b,w+.311,.443,cream,T.arch)
  n.panel(q(x,.154),u,b+.229,.117,.217,teal,T.azulejo,1,2)
}

function wall(tile,w){
  const {q,u,y,len,mid,dw,top,front,windows}=w,m=tile.base,n=tile.near
  const apron=(a,b)=>{
    const bottom=Math.min(y-.047,tile.h(q(a)),tile.h(q(b)))-.019
    m.wall(q(a,.086),q(b,.086),bottom,y+.552-bottom,basalt,T.ashlar,(b-a)*.67,(y+.552-bottom)*.67)
    m.box(q((a+b)*.5,.074),y+.531,b-a,.092,.177,cream,T.ashlar,u,true)
  }
  if(front){
    apron(0,mid-dw*.5-.218)
    apron(mid+dw*.5+.218,len)
  }else apron(0,len)
  m.panel(q(len*.5,.145),u,top-.441,len,.222,teal,T.azulejo,Math.ceil(len/.222),1)
  for(const s of sides){
    const x=s<0?.217:len-.217
    m.box(q(x,.064),y+.592,.391,top-y-.809,.233,cream,T.quoin,u)
    n.panel(q(x,.194),u,y+.702,.172,top-y-1.188,brick,T.azulejo,1,13)
    n.box(q(x,.087),top-.547,.462,.111,.278,basalt,T.ashlar,u,true)
  }
  for(const cut of windows)opening(tile,w,cut)
}

function shade(tile,{q,u,y,mid},span,depth,width){
  const m=tile.base,n=tile.near
  const a=width*.5+.188,b=span*.5-.087
  for(const s of sides){
    const x=mid+s*(a+b)*.5
    m.panel(q(x,depth+.074),u,y+2.604,b-a,.219,teal,T.azulejo,21,1)
    m.panel(q(x,depth),u,y+2.386,b-a,.201,brass,T.fret,22,1)
    for(const h of [2.577,2.816])n.panel(q(x,depth+.084),u,y+h,b-a,.032,cream,T.enamel)
    for(let i=0;i<=4;i++){
      const jamb=mid+s*(a+(b-a)*i*.25)
      n.box(q(jamb,depth+.006),y+2.378,.071,.451,.151,brass,T.brass,u,true)
    }
  }
}

export const arabianTickets={finish:{c:0xdcb889,tex:T.ashlar,trim:teal,roof:verdigris},roof,wall,shade}
