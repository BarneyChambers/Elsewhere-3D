import {at,basis,dir,gridHash,normal,random,TAU} from './geo.js'
import {T} from './surfaces.js'
import {sweptEave} from './chinese-roofs.js'

const sides=[-1,1],wood=0x713f29,brown=0x4b2e25,brass=0xc28c49
const jade=0x245a51,slate=0x364347,cream=0xe4d6b5

// Both arch ribs bear on the ends of the original two lintels. The short
// struts transfer the load of the high middle slats back onto those beams.
function arcade(tile,q,u,y,theme){
  const m=tile.base,n=tile.near,tone=theme%2?jade:0x306876
  for(const s of sides){
    const z=s*1.36
    n.panel(q(0,s*1.457),u,y+2.812,4.946,.194,tone,T.enamel)
    n.panel(q(0,s*1.466),u,y+2.844,4.857,.031,brass,T.brass)
    for(const t of sides)n.box(q(t*2.02,z),y+2.642,.221,.135,.221,tone,T.enamel,u,true)
    let last
    for(let i=-6;i<=6;i++){
      const x=i*.405,h=3.096+.631*(1-i*i/36),p=q(x,z),tip=at(p,y+h)
      if(last)m.beam(last,tip,.093,slate,T.metal,4)
      if(i%2===0)m.box(p,y+3.007,.069,h-3.007,.085,brass,T.metal,u)
      if(s===1){
        const slat=i%3?cream:tone
        m.box(q(x,0),y+h+.049,.235,.135,3.73,slat,T.enamel,u,true)
      }
      last=tip
    }
  }
}

// Stagger the individual flowers around a single hanging stem. Taper the
// loose tip of each cluster and keep it clear of rising ground.
function wisteria(tile,q,y,x,z,r){
  const n=tile.near,p=q(x,z),h=y+3.044
  const drop=Math.min(r(.498,.818),h-tile.h(p)-2.187)
  if(drop<.25)return
  n.pole(p,h-drop*.904,drop*.904,.006,0x556533,T.wood,3,.021,false)
  const angle=r(0,TAU)
  for(let i=0;i<28;i++){
    const t=i/28,pt=basis(p,dir(angle+i*2.393))
    const a=h-t*drop*.866,w=(1-.664*t)*r(.112,.199)
    const ink=t>.747?0xddd1f0:r.pick([0x8464ad,0xb08bca,0x9376be,0xd4b5dc])
    n.quad(at(p,a),at(pt(w*.71,-w*.51),a-drop*.066),
      at(pt(w,w*.11),a-drop*r(.126,.165)),at(pt(w*.757,w*.52),a-drop*.122),ink,T.cloth)
  }
}
function trellis(tile,q,u,y,r){
  const m=tile.base,n=tile.near
  for(const s of sides){
    m.box(q(s*2.02,0),y+2.833,.187,.174,3.491,brown,T.wood,u,true)
    for(const t of sides){
      const top=q(s*2.02,t*1.36)
      m.box(top,y+2.704,.442,.11,.296,wood,T.wood,u,true)
      n.box(top,y+2.621,.28,.085,.266,brass,T.brass,u,true)
    }
  }
  for(let i=-5;i<=5;i++){
    const x=i*.432
    m.box(q(x,0),y+3.014,.131,.146,3.807,wood,T.wood,u,true)
    if(i%2===0||r()<.24)wisteria(tile,q,y,x,1.707*(r()<.5?-1:1),r)
  }
  for(const side of sides){
    let last
    for(let i=-3;i<=3;i++){
      const x=i*.647,z=side*r(.763,1.157),p=q(x,z)
      const point=at(p,y+r(3.167,3.226)),green=r.pick([0x719836,0x4b773a,0x668638])
      if(last)n.beam(last,point,.051,brown,T.wood,4,.032)
      last=point
      const h=y+3.208+(i%2)*.058
      m.quad(at(q(x-.563,z-.901),h),at(q(x+.563,z-.901),h+.217),
        at(q(x+.563,z+.901),h+.164),at(q(x-.563,z+.901),h-.049),green,T.leaf)
      n.panel(q(x,side*1.724),u,y+r(2.658,2.913),1.026,.526,green,T.ivy)
    }
  }
}

// A covered walk at a wharf, with ridge pole, end trusses and screens.
// Match the sweep and slate courses on the adjacent riverside shops.
function gallery(tile,q,u,y){
  const m=tile.base,n=tile.near
  for(const s of sides){
    sweptEave(tile,{u,q:(x,z)=>q(x,s*z),flare:.315,cover:T.greyTile},
      0,4.462,y+3.874,1.923,.391,slate,wood)
    const x=s*2.02
    m.box(q(x,0),y+3.011,.195,.139,3.577,brown,T.wood,u,true)
    m.box(q(x,0),y+3.149,.146,.605,.146,wood,T.wood,u,true)
    for(const t of sides){
      m.beam(at(q(x,t*1.368),y+3.125),at(q(x,0),y+3.673),.079,wood,T.wood,4)
      n.box(q(x,t*1.36),y+2.721,.444,.106,.358,wood,T.wood,u,true)
      n.box(q(x,t*1.36),y+2.637,.279,.085,.286,brass,T.brass,u,true)
    }
    m.box(q(x,0),y+2.398,.127,.091,2.71,brown,T.wood,u,true)
    m.box(q(x,0),y+2.808,.127,.082,2.71,wood,T.wood,u,true)
    n.panel(q(x,0),normal(u),y+2.486,2.576,.326,wood,T.screen,7,1)
    n.box(q(x,0),y+2.483,.139,.342,.105,jade,T.enamel,u,true)
    m.box(q(0,s*1.36),y+3.149,4.207,.251,.117,brown,T.wood,u,true)
  }
  m.beam(at(q(-2.293,0),y+3.916),at(q(2.293,0),y+3.916),.084,slate,T.greyTile,6,.084,true)
}

// Use the existing four posts, two lintels, benches and fixed clearances.
// A private seed keeps plant variation independent of the square's goods.
export function marketPergola(tile,p,u,y,city,theme){
  const q=basis(p,u)
  if(city.chinese==='avenue')arcade(tile,q,u,y,theme)
  else if(city.chinese==='wharf')gallery(tile,q,u,y)
  else trellis(tile,q,u,y,random(gridHash(tile.seed+3921,Math.round(p[0]),Math.round(p[1]))))
}
