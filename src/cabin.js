import {classics} from './classics.js'
import {T} from './mesh.js'
import {TAU} from './geo.js'

// In vehicle metres. The waist of a window and the upper rail have separate
// widths. Interpolate their coordinates in the original (unbent) body so
// windows still match the paintwork on steep roads and while steering.
export const cabins=[
  {hip:[.091,.491,.33],roof:1.358,sill:.943,top:1.328,
   sides:[-1.285,-.909,.733,.235],wind:[.678,.488,.663,.477],post:[-.22,-.287,-1.10,-.994]},
  {hip:[.162,.536,.34],roof:1.406,sill:.958,top:1.341,
   sides:[-1.795,-1.506,.733,.343],wind:[.731,.548,.642,.545],post:[-.035,-.047,-.917,-.708]},
  {hip:[.237,.93,.339],roof:1.879,sill:1.223,top:1.806,
   sides:[-.268,-.254,.861,.269],wind:[.639,.502,-1,-1],post:[-4,-4,-4,-4]},
  {hip:[1.027,.911,.363],roof:1.821,sill:1.249,top:1.727,
   sides:[.706,.71,1.764,1.306],wind:[.707,.577,.633,.609],post:[-4,-4,-4,-4]},
  ...classics.map(v=>v.cabin)
]
export const rim=.164
export const wheelTilt=.267,turnRange=.799
export function wheelCenter([x,y,z],column=0){return [x+.384,y+.306+column,z]}
// +x is forward, +z is right. Zero angle is the top spoke.
export function ringPoint(radius,angle,depth=0){
  const up=radius*Math.cos(angle),sin=Math.sin(wheelTilt),cos=Math.cos(wheelTilt)
  return [up*sin+depth*cos,up*cos-depth*sin,radius*Math.sin(angle)]
}
export function steering(m,ranges,seat,k){
  const deco=k===8,leather=k===4||k===7,sport=k===5||k===9
  const hide=deco?0xf1dbb5:leather?0x753b23:sport?0x231c23:0x1d2121
  const mark=deco?0x72b4a5:sport?0xf04324:0x997955
  const metal=deco||leather?0xb1ad9d:sport?0x473d3c:0x4a4f50
  const [x,y,z]=wheelCenter(seat,cabins[k].column)
  const p=(r,a,d)=>ringPoint(r,a,d).map((v,i)=>v+[x,y,z][i])
  m.beam(p(0,0,.035),p(0,0,.256),.043,0x272727,T.metal,7,.061,true)
  const start=m.n
  for(let i=0;i<24;i++){
    const a=i*TAU/24,b=(i+1)*TAU/24
    m.beam(p(rim,a-.009),p(rim,b+.009),.016,(i===0||i===23)?mark:hide,leather?T.wood:T.solid,6)
  }
  const spokes=deco?[-1.98,1.98]:k===6?[-1.71,1.71,-2.7,2.7]:[-1.71,1.71,Math.PI]
  for(const a of spokes){
    m.beam(p(.019,a,.02),p(rim,a),deco?.018:.029,metal,T.metal,6,.015)
    m.beam(p(.03,a,-.002),p(.142,a,-.01),.007,sport?mark:0x969ea0,T.metal,5)
    if(leather||sport)for(let j=0;j<3;j++){
      const r=.077+.023*j
      m.beam(p(r,a,-.013),p(r,a,-.018),.006,0x1a1c1c,T.solid,7,.006,true)
    }
  }
  m.beam(p(0,0,-.009),p(0,0,.047),.061,deco?0x81bdae:0x313436,T.solid,deco?14:8,.054,true)
  m.beam(p(0,0,-.012),p(0,0,-.006),.026,0xb49769,T.metal,12,.024,true)
  m.beam(p(0,0,-.014),p(0,0,-.012),.022,0x172b32,T.solid,12,.022,true)
  // Enamel wind rose pressed into the horn pad. Use the same ring
  // coordinates as the rim so the badge turns with the steering.
  for(let i=0;i<4;i++){
    const a=i*TAU/4
    m.tri(p(.02,a,-.015),p(.006,a+.812,-.015),p(0,0,-.016),0xffd882,T.metal)
    m.tri(p(.02,a,-.015),p(.006,a-.812,-.015),p(0,0,-.016),0xb86433,T.metal)
  }
  for(let i=0;i<5;i++){
    const a=i*TAU/5
    m.beam(p(.043,a,-.0115),p(.043,a,-.009),.004,0x7b807e,T.metal,5,.004,true)
  }
  ranges.push([start,m.n,x,y,z+4])
}
// Draw the short lever around the same pivot that the left palm reaches.
// A sequential box springs back to centre after each push or pull.
export function stickPivot([x,y]){return [x+.26,y+.059,0]}
export function shiftPoint(seat,a){
  const [x,y]=stickPivot(seat)
  return [x-.158*Math.sin(a),y+.158*Math.cos(a),0]
}
function shifter(m,ranges,seat){
  const [x,y]=stickPivot(seat)
  const p=h=>[x,y+h,0]
  m.beam(p(-.004),p(.019),.069,0x242326,T.cloth,7,.058)
  m.beam(p(.017),p(.031),.058,0x454039,T.cloth,7,.011)
  const start=m.n
  m.beam(p(.019),p(.143),.014,0xb6a587,T.metal,6,.009)
  m.beam(p(.117),p(.136),.012,0x2b1f17,T.cloth,8,.032)
  m.beam(p(.136),p(.145),.032,0xbda66c,T.metal,8,.035)
  m.beam(p(.145),p(.176),.035,0x543220,T.wood,8,.033)
  m.beam(p(.176),p(.184),.033,0x281e19,T.metal,8,.018)
  const cap=i=>[x+.018*Math.cos(i*TAU/8),y+.184,.018*Math.sin(i*TAU/8)]
  for(let i=1;i<7;i++)m.tri(cap(0),cap(i+1),cap(i),0xe7c47f,T.metal)
  ranges.push([start,m.n,x,y,8])
}
export function cabinGeometry(m,ranges,k,body){
  const {hip,roof}=cabins[k]
  const sill=body?body.sill-body.dy:cabins[k].sill
  const [x,y,z]=hip
  const rearSeats=body?body.hip[0]-body.rear>1.272&&body.fourDoor:k<2||k>=6
  const frame=0x242626,fabric=classics[k-4]?.cloth??(k===1?0x564332:k===0?0x3d4642:0x3b4047)
  const box=(a,b,c,w,h,d,color,t=T.solid)=>m.box([a,c],b,w,h,d,color,t,[1,0],true)
  if(body&&(body.brass||body.fins||body.form==='pontoon')){
    // Upholstery, scuttle and bench widths depend on the actual coach.
    steering(m,ranges,hip,k)
    shifter(m,ranges,hip)
    return
  }
  for(const side of [-1,1]){
    const sz=side*z
    box(x+.074,y-.254,sz,.521,.126,.506,frame,T.cloth)
    box(x+.082,y-.139,sz,.503,.05,.468,fabric,T.cloth)
    for(const s of [-1,1]){
      m.beam([x-.153,y-.118,sz+s*.217],[x-.254,y+.413,sz+s*.204],.069,frame,T.cloth,7,.048,true)
      box(x-.255,y+.401,sz+s*.074,.013,.163,.014,0x929393,T.metal)
    }
    const a=[x-.119,y-.127,sz],b=[x-.215,y+.457,sz]
    for(const dir of [-1,1]){
      const corner=(p,u)=>[p[0]+dir*.027,p[1],p[2]+u]
      m.quad(corner(a,-.226),corner(a,.226),corner(b,.202),corner(b,-.202),dir===1?fabric:frame,T.cloth,.54,.67)
    }
    box(x-.267,y+.476,sz,.108,.174,.285,frame,T.cloth)
    box(x-.252,y+.498,sz,.112,.137,.261,fabric,T.cloth)
    box(x-.128,y+.02,sz+side*.297,.028,.256,.046,0x15191a)
    if(rearSeats){
      box(x-.834,y-.204,sz,.493,.139,.58,frame,T.cloth)
      box(x-1.034,y-.098,sz,.117,.571,.58,fabric,T.cloth)
      box(x-1.069,y+.442,sz,.135,.145,.222,frame,T.cloth)
    }
  }
  const deck=k<4?(k<2?.118:.412):Math.max(.079,y-.367)
  box(x+.184,deck-.061,0,1.143,.064,1.36,frame,T.cloth)
  box(x-.039,deck,0,.443,y-deck-.246,1.242,frame)
  const dash=x+.767
  if(!body&&(k===7||k===8)){
    // The high bonnets sit above the door sills. A curved scuttle closes
    // the space between the demister vents and the foot of the glass.
    const sillY=cabins[k].stops[2],lip=k===8?.932:.894
    const edge=z=>[lip-.214*z*z,sillY-(k===7?-.002:.006),z]
    for(let i=-5;i<5;i++){
      const a=i*.141,b=(i+1)*.141
      m.quad([x+.731,sill-.007,a],[x+.731,sill-.007,b],edge(b),edge(a),0x252a2a,T.cloth)
      m.quad(edge(a),edge(b),[lip,sill-.158,b],[lip,sill-.158,a],frame)
    }
  }
  box(dash,sill-.337,0,.324,.259,1.275,frame)
  box(dash,sill-.091,0,.371,.068,1.319,0x393b3d,T.cloth)
  for(const s of [-1,1])box(dash-.173,sill-.191,s*.55,.018,.058,.12,0x16191a)
  box(dash-.179,sill-.198,0,.066,.105,.189,0x202427)
  box(dash-.214,sill-.163,0,.015,.034,.119,0x667c74)
  box(x+.231,y-.274,0,.674,.301,.15,0x222627,T.cloth)
  box(x+.226,y+.021,0,.179,.046,.15,fabric,T.cloth)
  // Keep the visor tucked into the headliner. The detailed cabin
  // adds the mirror and its live surface when viewed from the seat.
  const wind=body?body.crown-body.dx-.064:x+(k===2?.24:.18)
  const lining=body?body.top-body.dy:roof
  if(!body||!body.open&&body.key!=='targa'&&!body.brass)box(wind-.056,lining-.039,-.325,.185,.024,.347,0x565656,T.cloth)
  steering(m,ranges,hip,k)
  shifter(m,ranges,hip)
}

