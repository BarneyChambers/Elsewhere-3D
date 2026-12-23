import {add,at,normal,scale,TAU} from './geo.js'
import {T} from './surfaces.js'

const sides=[-1,1],ivory=0xffe4ae,brass=0xd99b4a,wood=0x713f25

// Two tied palm beams carry narrow mats. The gaps between the strips
// and the projecting poles stay visible from below as well as overhead.
function arish({m,n,q,u,deck,paint,theme}){
  for(const s of sides){
    m.beam(at(q(-1.783,s*.919),deck+.054),at(q(1.783,s*.919),deck+.054),.062,wood,T.woodwork,7,.073,true)
    n.panel(q(0,s*1.021),u,deck-.234,3.122,.096,paint,T.fret,18,1)
    n.box(q(0,s*1.021),deck-.253,3.225,.039,.048,paint,T.wood,u,true)
  }
  const straw=theme%2?0xdfad6f:0xd69b57
  for(let i=-6;i<=6;i++){
    const length=2.36+.047*((i+7)%3),x=i*.265
    m.box(q(x,0),deck+.09,.239,.058,length,scale(straw,i%2?.956:1.08),T.boards,u,true)
    if(i%3)continue
    m.beam(at(q(x,-1.316),deck+.141),at(q(x,1.316),deck+.141),.061,wood,T.bark,7,.064,true)
    for(const s of sides){
      n.beam(at(q(x,s*1.15),deck+.141),at(q(x,s*1.231),deck+.141),.068,paint,T.wood,7)
    }
  }
}

// Opposite corners tension the cloth at different heights. Each curved
// selvage ends at the actual pin rising from the carrier below it.
function sail({m,n,q,deck,paint,theme}){
  const point=(x,z)=>{
    const s=theme%2?1:-1
    const lift=.64+s*.451*x*z-.118*(1-x*x)-.141*(1-z*z)
    return at(q(1.564*x*(1-.118*(1-z*z)),.921*z*(1-.107*(1-x*x))),deck+lift)
  }
  for(const x of sides)for(const z of sides){
    const pin=point(x,z),p=q(x*1.564,z*.921)
    m.pole(p,deck-.07,pin[1]-deck+.121,.052,paint,T.metal,7,.039)
    n.pole(p,pin[1]-.043,.108,.064,brass,T.brass,7,.052)
  }
  const stripe=[-1,-.888,-.818,-.694,-.36,0,.36,.694,.818,.888,1]
  const bands=[paint,ivory,0xc5823f,ivory,0xf7d695,0xf7d695,ivory,0xc5823f,ivory,paint]
  for(let k=1;k<=6;k++){
    const a=(k-1)/3-1,b=k/3-1
    for(let i=1;i<stripe.length;i++){
      const x=stripe[i-1],z=stripe[i]
      m.quad(point(x,a),point(z,a),point(z,b),point(x,b),bands[i-1],T.cloth,(z-x)*3,.657)
      if(k===1||k===6){
        const end=k===1?-1:1
        n.beam(point(x,end),point(z,end),.022,paint,T.metal,4)
      }
    }
    for(const s of sides)n.beam(point(s,a),point(s,b),.022,paint,T.metal,4)
  }
}

// The open trellis follows four cast ribs. Tie every crossbar to a rib
// joint so the stepped perforated panels have no unsupported corners.
function bower({m,n,q,deck,paint}){
  const arc=(x,i,h=0)=>{
    const a=(i-4)*Math.PI/8
    return at(q(x,.928*Math.sin(a)),deck-.027+h+.752*Math.cos(a))
  }
  for(let i=0;i<=8;i++){
    for(const x of [-1.48,-.811,.811,1.48]){
      if(i)m.beam(arc(x,i-1),arc(x,i),.057,paint,T.metal,6)
      n.beam(arc(x,i),arc(x,i,.094),.066,brass,T.brass,6,.052)
    }
    m.beam(arc(-1.753,i,.063),arc(1.753,i,.063),.061,wood,T.wood,6,.061,true)
    if(i)m.quad(arc(-1.648,i-1,.113),arc(1.648,i-1,.113),arc(1.648,i,.113),arc(-1.648,i,.113),
      i%3?ivory:brass,T.fret,14,1)
  }
}

function ridge({m,n,q,p,u,deck,paint}){
  const top=deck+1.039
  const corner=(x,z)=>at(q(x*1.769,z*1.231),deck+.122)
  const end=s=>at(q(s*.71,0),top)
  m.box(p,deck,3.536,.126,2.461,wood,T.wood,u,true)
  for(const s of sides){
    m.quad(corner(-1,s),corner(1,s),end(1),end(-1),paint,T.seam,3.12,1.047)
    m.tri(corner(s,-1),corner(s,1),end(s),paint,T.seam,2.09,1.047)
    for(const z of sides)n.beam(corner(s,z),end(s),.035,brass,T.brass,5)
    n.pole(q(s*.71,0),top-.048,.168,.068,brass,T.brass,7,.027)
    n.panel(q(0,s*1.24),u,deck+.019,3.465,.081,ivory,T.azulejo,23,1)
  }
  m.beam(end(-1),end(1),.084,wood,T.woodwork,6,.084,true)
}

// Eight clipped corners rise to a louvred drum. A solid soffit and a
// closed metal cap keep the two levels legible from either side.
function lantern({m,n,q,p,deck,paint}){
  const rim=[[1.223,1.24],[-1.223,1.24],[-1.78,.716],[-1.78,-.716],
    [-1.223,-1.24],[1.223,-1.24],[1.78,-.716],[1.78,.716]]
  const centre=at(p,deck),cap=at(p,deck+1.704)
  function profile(i){
    const [x,z]=rim[i%8],a=(i+1.5)*TAU/8
    const tip=(r,h)=>at(q(r*Math.cos(a),r*Math.sin(a)),deck+h)
    return [at(q(x,z),deck),at(q(x,z),deck+.142),tip(.523,.831),
      tip(.497,.889),tip(.497,1.212),tip(.642,1.259),tip(.642,1.331)]
  }
  const panels=[[wood,T.wood],[paint,T.seam],[brass,T.brass],[wood,T.louver],
    [wood,T.woodwork],[brass,T.brass]]
  for(let i=0;i<8;i++){
    const a=profile(i),b=profile(i+1)
    m.tri(centre,b[0],a[0],wood,T.wood)
    for(const [j,[c,t]] of panels.entries()){
      m.quad(a[j],b[j],b[j+1],a[j+1],c,t,j===1?1.174:.576,j===1?1.25:.393)
    }
    m.tri(a[6],b[6],cap,paint,T.seam)
    n.beam(a[1],a[2],.032,brass,T.brass,5)
    n.beam(a[3],a[4],.039,brass,T.metal,6)
  }
  m.pole(p,cap[1]-.064,.158,.144,brass,T.brass,8,.077)
  n.pole(p,cap[1]+.079,.157,.049,wood,T.woodwork,6,.018)
}

const covers={arish,sail,bower,ridge,lantern}
const colours={
  arish:[0x985327,0x235549],sail:[0x20576b,0x177a77],bower:[0x2a6154,0x464c53],
  ridge:[0x42625d,0x6a4238],lantern:[0x347272,0x9f5730]
}

// Work within the two measured ends of the seat back up to head height.
// The suspended knees and cantilevers only spread above the approach.
export function gardenShade(tile,{p,front,floor:y},{cover,theme}){
  const u=normal(front),q=(x,z)=>add(add(p,u,x),front,z)
  const m=tile.base,n=tile.near,paint=colours[cover][theme&1]
  let ground=y
  for(const x of sides)for(const z of sides)ground=Math.max(ground,tile.h(q(x*1.78,z*1.31)))
  const deck=ground+2.909
  const beam=cover==='sail'?0x304a4e:wood
  const ends=cover==='lantern'?2.806:3.291
  for(const s of sides){
    const x=s*.811,foot=q(x,-.224),knee=at(foot,deck-.681)
    m.pole(foot,y+.925,deck-y-1.172,.084,beam,T.woodwork,8,.078)
    for(const h of [y+.978,deck-.734])n.pole(foot,h,.088,.096,brass,T.brass,8)
    m.pole(foot,deck-.524,.199,.082,paint,T.woodwork,8,.161)
    m.box(q(x,0),deck-.304,.173,.178,2.232,beam,T.wood,u,true)
    for(const z of sides){
      m.beam(knee,at(q(x,z*.927),deck-.228),.072,beam,T.wood,6,.05)
      n.box(q(x,z*1.082),deck-.305,.182,.181,.085,brass,T.brass,u,true)
    }
    m.beam(knee,at(q(s*1.391,-.224),deck-.327),.064,beam,T.wood,6)
    m.box(q(0,s*.921),deck-.143,ends,.143,.179,paint,T.woodwork,u,true)
    n.panel(q(0,s*1.015),u,deck-.129,ends-.082,.114,ivory,T.fret,16,1)
  }
  m.box(q(0,-.224),deck-.437,2.898,.161,.189,beam,T.wood,u,true)
  n.panel(q(0,-.224),u,deck-.748,1.514,.329,paint,T.arch)
  n.box(q(0,-.224),deck-.776,1.57,.041,.081,brass,T.brass,u,true)
  covers[cover]({m,n,p,u,q,deck,paint,theme})
  tile.shadows.push([p,1.942,1.392,Math.atan2(u[1],u[0])])
}
