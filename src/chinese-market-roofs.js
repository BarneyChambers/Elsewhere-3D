import {at,basis,dist,mix,normal,scale,sub,unit} from './geo.js'
import {T} from './surfaces.js'
import {sweptEave} from './chinese-roofs.js'
import {lantern} from './chinese-streets.js'

const sides=[-1,1],steel=0x284345,linen=0xf2e3c8,brass=0xbb8c48
const slate=[0x3b484d,0x444549,0x3b4b47,0x545353]
const tin=[0x42847d,0x376980,0x486557,0x6b848b]

// A pitched standing-seam canopy with high glazing over the sales floor.
// Both the apron and the monitor return at the ends. The exposed frame
// sits on the four steel poles already placed by the market.
export function marketShed(tile,{p,u},y,accent,theme){
  const m=tile.base,n=tile.near,q=basis(p,u),roof=tin[theme]
  const pt=(x,z,h)=>at(q(x,z),y+h)
  m.box(p,y+2.944,3.61,.343,1.135,0xcadbd2,T.frosted,u,true)
  for(const s of sides){
    const pitch=(x,z,top,d,rise,c)=>{
      const h=top+rise
      m.quad(pt(-s*x,z,h),pt(s*x,z,h),pt(s*x,z-s*d,top),pt(-s*x,z-s*d,top),c,T.seam,2*x,1)
      m.wall(q(-x,z-s*d),q(x,z-s*d),y+top-.073,.075,steel,T.metal)
    }
    pitch(2.39,-s*.548,2.706,1.327,.323,roof)
    pitch(1.929,0,3.286,.744,.129,scale(roof,1.12))
    const x=s*2.39
    m.box(q(s*2.098,0),y+2.977,.584,.052,1.105,roof,T.seam,u,true)
    m.quad(pt(x,-1.875,2.706),pt(x,1.875,2.706),pt(x,.548,3.029),pt(x,-.548,3.029),roof,T.enamel,3.75,.33)
    m.tri(pt(s*1.929,-.744,3.286),pt(s*1.929,.744,3.286),pt(s*1.929,0,3.415),steel,T.metal)
    m.box(q(0,s*1.827),y+2.454,4.782,.255,.093,accent,T.enamel,u,true)
    m.box(q(s*2.345,0),y+2.454,.092,.255,3.562,accent,T.enamel,u,true)
    n.panel(q(0,s*1.882),u,y+2.493,4.76,.041,linen,T.metal)
    n.panel(q(s*2.398,0),normal(u),y+2.493,3.692,.041,linen,T.metal)
    m.box(q(s*2.03,0),y+2.572,.111,.12,3.703,steel,T.metal,u,true)
    m.box(q(0,s*1.323),y+2.602,4.749,.122,.117,steel,T.metal,u,true)
    for(const t of sides){
      n.beam(pt(s*2.03,t*1.323,2.517),pt(s*2.03,t*.516,2.994),.04,steel,T.metal,4)
      n.beam(pt(s*2.03,t*1.323,2.232),pt(s*1.609,t*1.323,2.621),.042,steel,T.metal,4)
    }
    m.box(q(0,s*.572),y+3.023,3.687,.044,.059,steel,T.metal,u)
    for(let i=-3;i<=3;i++)n.box(q(i*.597,s*.569),y+3.039,.047,.264,.043,steel,T.metal,u)
  }
  m.box(q(0,-1.323),y+2.52,2.972,.091,.177,linen,T.metal,u,true)
  n.box(q(0,-1.323),y+2.481,2.859,.045,.088,0xffefd0,T.tube,u,true)
}

// The waterfront roof closes the short gables into two hips. The end
// faces collapse to a single ridge point, so use a triangle at each end.
function bargeRoof(tile,q,y,c,timber){
  const m=tile.base,n=tile.near
  for(const s of sides)for(const hip of [true,false]){
    let last
    for(const t of [-1,-.57,.57,1]){
      const pt=(k,h)=>{
        const w=1.028+k*1.365,d=1.823*k
        return at(hip?q(s*w,s*t*d):q(-s*t*w,s*d),y+h+.291*t**4*k*k)
      }
      const row=[pt(0,3.594),pt(.442,3.074),pt(1,2.819),pt(1,2.711),pt(.442,2.941),pt(0,3.448)]
      if(last){
        const v=last.row,width=(t-last.t)*(hip?.567:.737)
        if(hip){
          m.tri(row[1],v[1],v[0],c,T.greyTile,width,.31)
          m.tri(v[4],row[4],row[5],timber,T.wood,width,.31)
        }else{
          m.quad(v[0],row[0],row[1],v[1],c,T.greyTile,width,.31,null,last.t*.737)
          m.quad(v[4],row[4],row[5],v[5],timber,T.wood,width,.31)
        }
        m.quad(v[1],row[1],row[2],v[2],c,T.greyTile,width,.396,null,last.t*(hip?.567:.737),.31)
        m.quad(v[2],row[2],row[3],v[3],c,T.seam,width,.118)
        m.quad(v[3],row[3],row[4],v[4],timber,T.wood,width,.396)
      }else{
        n.beam(row[0],row[1],.077,c,T.greyTile,6,.059)
        n.beam(row[1],row[2],.062,c,T.greyTile,6,.073,true)
      }
      last={row,t}
    }
  }
}

// Tie the king posts to the original uprights. The sign and lantern
// brackets cantilever from the front lintel above the customer passage.
export function timberStall(tile,{p,u},y,wharf,index){
  const m=tile.base,n=tile.near,q=basis(p,u)
  const wood=wharf?0x613929:0x752e21,beam=wharf?0x352823:0x482b23
  const roof=slate[index%4],peak=wharf?3.594:3.446,half=wharf?1.028:2.109
  const pt=(x,z,h)=>at(q(x,z),y+h)
  if(wharf)bargeRoof(tile,q,y,roof,beam)
  else for(const side of sides){
    const face={u,q:(x,z)=>q(x,side*z),flare:.281,cover:T.greyTile}
    sweptEave(tile,face,0,half*2,y+peak-.042,1.841,.188,roof,wood)
  }
  m.beam(pt(-half-.063,0,peak),pt(half+.063,0,peak),.084,roof,T.greyTile,6,.084,true)
  m.box(p,y+2.641,4.162,.134,.128,wood,T.wood,u,true)
  for(const s of sides){
    const x=s*2.03,z=s*1.323,r=s*(half-.231)
    m.box(q(0,z),y+2.563,4.428,.174,.158,wood,T.wood,u,true)
    m.box(q(x,0),y+2.606,.156,.141,3.532,beam,T.wood,u,true)
    m.box(q(r,0),y+2.747,.123,peak-2.832,.142,beam,T.wood,u)
    n.beam(pt(x,0,2.688),pt(r,0,peak-.17),.062,wood,T.wood,4)
    m.panel(q(x,s*.016),normal(u),y+2.304,2.576,.319,wharf?brass:wood,T.screen,8,1)
    m.box(q(x,0),y+2.273,.083,.064,2.69,beam,T.wood,u,true)
    for(const t of sides){
      const leg=q(x,t*1.323)
      n.box(leg,y+2.379,.194,.214,.209,wood,T.wood,u,true)
      n.box(leg,y+2.519,.349,.083,.257,beam,T.wood,u,true)
      n.beam(at(leg,y+2.27),pt(s*1.63,t*1.323,2.63),.064,wood,T.wood,4)
    }
    const hook=s*1.837
    const slope=tile.h(q(hook,-1.856))-y
    const radius=Math.min(.128,(.623-slope)/4.69)
    if(radius>.072){
      m.beam(pt(hook,-1.323,2.667),pt(hook,-1.919,2.667),.047,wood,T.wood,4)
      hang(tile,q,hook,-1.856,y+2.667,radius,wharf?0xda441d:0xb82416)
    }
    if(wharf){
      m.beam(pt(-2.071,s*1.562,2.69),pt(2.071,s*1.562,2.69),.057,wood,T.wood,5)
      m.panel(q(0,s*1.562),u,y+2.37,3.93,.361,0xc59456,T.paperwall,2,1)
      n.beam(pt(-2.073,s*1.562,2.372),pt(2.073,s*1.562,2.372),.038,wood,T.wood,5)
    }
  }
}

function hang(tile,q,x,z,top,r,c){
  tile.base.pole(q(x,z),top-1.23*r,1.23*r,.021,brass,T.brass,4,.021,false)
  lantern(tile,{q},x,z,top-3.094*r,r,c)
}

// Stop at the outside of each eave, including at a sector boundary. The
// shop that owns the second counter owns the whole span and both brackets.
export function marketString(tile,a,b,modern){
  if(!b)return
  const length=dist(a.p,b.p)
  if(length>=12||length<5.84)return
  const m=tile.base,q=basis(a.p,unit(sub(b.p,a.p)))
  const left=tile.h(a.p),right=tile.h(b.p),c=modern?steel:0x522f23
  const reach=2.451,span=length-2*reach
  const steps=Math.round(span/.837)+1
  const drop=Math.min(span*.091,.332)
  const point=t=>at(q(reach+span*t,0),mix(left,right,t)+3.674-drop*4*t*(1-t))
  for(const t of [0,1]){
    const s=t?-1:1,x=t*length+s*reach,y=t?right:left
    const foot=at(q(x,0),y+2.648)
    m.beam(at(q(t*length+s*2.03,0),y+2.648),foot,.047,c,T.metal,4)
    m.beam(foot,point(t),.039,c,T.metal,5,.029)
    m.pole(q(x,0),y+3.649,.071,.058,brass,T.brass,6,.034)
  }
  for(let i=1;i<=steps;i++){
    const t=i/steps,end=point(t)
    m.beam(point((i-1)/steps),end,.016,c,T.metal,3)
    if(i===steps)continue
    const centre=i*2===steps
    hang(tile,q,reach+span*t,0,end[1],centre?.137:.103,modern&&!centre?0xffaf43:0xd33319)
  }
}
