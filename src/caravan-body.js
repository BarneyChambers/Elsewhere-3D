import {Batch,T} from './mesh.js'
import {TAU,scale} from './geo.js'
import {camper} from './caravan.js'

const paints=[0x196d70,0xb33f26,0x295476,0x8b3139,0xef9630]
const flesh=0xeadbc0,ink=0x2a3334,lead=0x626662,zinc=0x93928a,trim=0xc9bca2,gold=0xd49946
const black=0x161c1f,glass=0x28424d,ivory=0xf4e8cb
const across=[0,1],ahead=[1,0]
const arc=(n,q)=>Array.from({length:n+1},(_,i)=>q(i/n))
const round=(x,z,r,n)=>Array.from({length:4},(_,i)=>{
  const a=(x-r)*(i===0||i===3?1:-1),b=(z-r)*(i<2?1:-1)
  return arc(n,k=>{
    const t=(i+k)*TAU*.25
    return [a+r*Math.cos(t),b+r*Math.sin(t)]
  })
}).flat()

// Loft a pressed round-corner shell. A continuous belt wraps both ends.
// The two long sides stay planar at window height for the rubber seals.
function skin(m,c,detail){
  let last
  const band=(y,x,z,r,paint,mat=T.enamel)=>{
    const ring=round(x,z,r,detail?5:2).map(([a,b])=>[a,y,b])
    if(last){
      let s=0
      for(let i=0;i<ring.length;i++){
        const j=(i+1)%ring.length
        const w=Math.hypot(last[i][0]-last[j][0],last[i][2]-last[j][2])
        m.quad(last[j],last[i],ring[i],ring[j],paint,mat,w,y-last[i][1],null,s,last[i][1])
        s+=w
      }
    }
    last=ring
  }
  band(.397,1.701,.749,.19,lead)
  band(.443,1.799,.842,.235,lead,T.metal)
  band(.492,1.839,.893,.24,scale(c,.74))
  band(.764,1.849,.906,.254,c)
  band(.796,1.854,.909,.254,trim,T.metal)
  band(.841,1.854,.909,.254,ivory)
  band(.911,1.854,.909,.254,c)
  band(.946,1.854,.909,.254,gold)
  band(1.747,1.854,.909,.254,flesh)
  band(1.796,1.847,.903,.251,trim,T.metal)
  for(let i=1;i<=(detail?8:4);i++){
    const angle=Math.PI*.5*i/(detail?8:4)
    band(1.796+.468*Math.sin(angle),1.847-.584*(1-Math.cos(angle)),.903-.38*(1-Math.cos(angle)),.251-.16*(1-Math.cos(angle)),flesh)
  }
  for(let i=1;i<last.length-1;i++)m.tri(last[0],last[i+1],last[i],flesh,T.metal)
}

function sideLight(m,x,w,s,detail){
  const box=(a,b,width,height,d,c,t)=>m.box([x+a,s*(.918+d)],b,width,height,.027,c,t)
  box(0,1.125,w+.112,.568,0,trim,T.metal)
  box(0,1.143,w+.077,.537,.017,ink,T.metal)
  box(0,1.165,w,.486,.027,glass,T.glass)
  if(!detail)return
  for(const sign of [-1,1]){
    const end=x+sign*(w*.5-.036)
    const p=(a,y)=>[end-sign*a*w,y,s*.963]
    for(let i=0;i<4;i++){
      const l=i*.042,r=l+.042
      const cloth=i%2?0xab6a48:0xe5ac7a
      m.quad(p(l*.44,1.184),p(r*.44,1.184),p(r,1.647),p(l,1.647),cloth,T.cloth)
    }
  }
  box(0,1.146,.028,.522,.042,zinc,T.metal)
  box(0,1.499,w,.023,.042,zinc,T.metal)
  box(0,1.676,w+.153,.037,.037,ivory,T.metal)
}
function door(m,c,detail){
  const x=.953,box=(y,w,h,d,z,col,t)=>m.box([x,z],y,w,h,d,col,t)
  box(.461,.804,1.354,.049,.918,ink,T.metal)
  box(.471,.761,1.327,.056,.936,trim,T.metal)
  box(.51,.703,1.247,.034,.953,flesh,T.enamel)
  box(.513,.704,.366,.023,.971,c,T.enamel)
  box(.882,.704,.042,.023,.971,gold,T.metal)
  const port=(q,z,r,color,tex)=>m.beam([x,1.456,q],[x,1.456,z],r,color,tex,detail?20:9,r,true)
  port(.961,.987,.22,ink,T.metal);port(.984,.993,.193,trim,T.metal)
  port(.989,.997,.165,glass,T.glass)
  box(.354,.793,.072,.231,.946,lead,T.metal)
  if(!detail)return
  box(.425,.706,.018,.209,.958,ink,T.louver)
  box(1.021,.476,.171,.024,.968,lead,T.louver)
  m.box([x-.231,1],.968,.121,.041,.048,ink,T.metal)
  for(const y of [.687,1.546])m.pole([x+.364,.989],y,.129,.025,zinc,T.metal,7)
  m.box([x+.497,.954],1.427,.13,.057,.065,0xfee399,T.glass)
}
function mudguards(m,c,s,detail){
  const a=(r,z,t)=>[r*Math.cos(t),.331+r*Math.sin(t),z*s]
  const n=detail?14:6
  for(let i=0;i<n;i++){
    const p=Math.PI*i/n,q=Math.PI*(i+1)/n
    m.tri([0,.33,.926*s],a(.4,.926,p),a(.4,.926,q),black)
    m.quad(a(.406,.895,p),a(.406,1.036,p),a(.406,1.036,q),a(.406,.895,q),c,T.metal)
    m.quad(a(.351,1.036,p),a(.407,1.036,p),a(.407,1.036,q),a(.351,1.036,q),trim,T.metal)
  }
  m.box([-.417,s*.926],.167,.025,.245,.205,ink,T.cloth)
}

function frame(m,c,detail){
  m.box([0,0],.352,3.631,.085,1.595,ink,T.metal,ahead,true)
  m.box([-1.862,0],.337,.132,.153,1.873,lead,T.metal)
  for(const s of [-1,1]){
    m.beam([1.37,.366,s*.671],[3.096,.403,s*.026],.092,lead,T.metal,4)
    m.box([0,.653*s],.268,3.61,.114,.094,lead,T.metal)
    m.box([-1.855,s*.687],.592,.071,.183,.243,ink,T.metal)
    m.box([-1.896,s*.687],.608,.023,.106,.198,0x8e1a17,T.glass)
    m.box([-1.896,s*.687],.719,.023,.04,.198,gold,T.glass)
    m.box([1.894,s*.562],1.629,.041,.074,.127,0xffae63,T.glass)
  }
  m.box([2.113,0],.415,.436,.442,.943,c,T.enamel)
  m.box([2.113,0],.85,.488,.06,1.012,zinc,T.metal)
  m.box([3.039,0],.372,.314,.125,.142,trim,T.metal)
  m.pole([camper.arm,0],.36,.159,.085,lead,T.metal,8)
  m.box([-1.904,0],.432,.038,.148,.577,0xd6ad63,T.metal)
  if(!detail)return
  // Toolbox strap, friction lock and lead on the A frame.
  m.box([2.343,0],.719,.046,.152,.094,ink,T.metal)
  m.pole([2.781,.154],.243,.588,.041,zinc,T.metal,7)
  m.box([2.728,.154],.808,.157,.036,.037,black,T.metal)
  m.beam([2.905,.492,0],[3.036,.56,0],.036,lead,T.metal,6)
  for(let i=0;i<8;i++)m.box([-1.926,(i-3.5)*.059],.477,.009,.062,i%3===1?.016:.033,ink)
  for(const k of [-1,1])m.box([-1.891,k*.542],.674,.045,.094,.069,0xffe8b3,T.glass)
}

export function shell(paint,detail){
  const m=new Batch(),c=paints[paint]
  skin(m,c,detail)
  frame(m,c,detail)
  for(const s of [-1,1]){
    sideLight(m,-.624,1.411,s,detail)
    if(s>0)door(m,c,detail)
    else sideLight(m,.967,.816,s,detail)
    mudguards(m,c,s,detail)
  }
  m.box([1.848,0],1.123,.072,.523,1.219,ink,T.metal)
  m.box([1.887,0],1.151,.017,.466,1.157,glass,T.glass)
  m.box([1.903,0],1.151,.024,.466,.041,zinc,T.metal)
  m.box([-.151,0],2.257,.778,.069,.711,zinc,T.metal)
  m.box([-.151,0],2.324,.679,.059,.615,0xb2b6a2,T.glass)
  m.box([0,.822],2.109,2.884,.104,.107,c,T.metal)
  m.box([-1.867,0],.929,.066,.865,1.338,ink,T.metal)
  if(detail){
    m.box([-1.901,0],.989,.023,.719,1.219,0x876344,T.wood)
    m.box([-1.918,.319],1.136,.016,.481,.487,0x364946,T.louver)
    for(let i=0;i<3;i++){
      const z=-.501+i*.192
      m.box([-1.963,z],1.28,.086,.212,.142,[0x9a533b,ivory,c][i],T.metal)
      m.box([-1.957,z],1.489,.097,.042,.091,lead,T.metal)
    }
    m.box([-1.954,-.311],1.253,.189,.042,.613,trim,T.metal)
    for(let i=-1;i<2;i++)m.beam([-1.92,1.065,i*.169],[-1.993,1.065,i*.169],.043,trim,T.metal,7,.043,true)
    m.box([-.861,-.929],.552,.591,.152,.039,ink,T.louver)
  }
  return m.bake()
}

// The wheel rotates about local +Z. The offset section rounds each
// shoulder instead of presenting a straight black cylinder edge on.
export function touringWheel(){
  const m=new Batch()
  const hub=(r,z,t=0)=>[Math.cos(t)*r,Math.sin(t)*r,z]
  const seg=(r,z,s,w,c,t=T.solid,n=18)=>{
    for(let j=0;j<n;j++){
      const p=j*TAU/n,q=(j+1)*TAU/n
      m.quad(hub(r,z,p),hub(r,z,q),hub(s,w,q),hub(s,w,p),c,t)
    }
  }
  seg(.273,-.097,.324,-.063,black,T.cloth)
  seg(.324,-.063,.324,.052,ink,T.cloth)
  seg(.324,.052,.298,.094,0x252422,T.cloth)
  seg(.298,.094,.243,.101,0x242727)
  seg(.243,.101,.222,.101,0xc6bc9e,T.metal)
  seg(.222,.101,.187,.102,ink)
  seg(.187,.102,.152,.108,trim,T.metal)
  seg(.152,.108,.111,.096,lead,T.metal)
  seg(.111,.096,.085,.127,zinc,T.metal)
  seg(.085,.127,0,.142,trim,T.metal)
  for(let i=0;i<6;i++){
    const a=TAU*i/6
    m.beam(hub(.134,.097,a),hub(.134,.111,a),.022,ink,T.metal,6,.018,true)
  }
  m.beam([0,0,-.085],[0,0,-.091],.284,ink,T.metal,12,.267,true)
  return m.bake()
}

export function galleyCover(paint){
  const m=new Batch()
  m.box([0,0],-.878,.071,.878,1.303,flesh,T.enamel,ahead,true)
  m.box([.041,0],-.853,.013,.811,1.256,0xd0b286,T.wood)
  m.box([-.039,0],-.783,.019,.073,1.275,paints[paint],T.metal)
  m.box([-.06,0],-.728,.057,.039,.245,ink,T.metal)
  // A winged sunburst is stamped into the access hatch.
  for(const s of [-1,1])for(let i=0;i<3;i++){
    const h=-.29-.059*i,w=.394-i*.071
    m.panel([-.047,s*(.103+.5*w)],across,h,w,.038,paints[paint],T.metal)
  }
  m.beam([-.036,-.33,0],[-.051,-.33,0],.145,paints[paint],T.metal,16,.142,true)
  m.beam([-.052,-.33,0],[-.057,-.33,0],.096,gold,T.metal,16,.094,true)
  return m.bake()
}
export function galleyShelf(){
  const m=new Batch()
  m.box([0,0],0,.04,.62,1.208,0xd9bd94,T.wood,ahead,true)
  for(const z of [-.305,.305]){
    m.beam([.022,.326,z],[.068,.326,z],.211,ink,T.metal,12,.189,true)
    m.beam([.067,.326,z],[.071,.326,z],.144,0x91452d,T.metal,12,.144,true)
    m.beam([.068,.326,z],[.074,.326,z],.096,ink,T.metal,12,.096,true)
  }
  return m.bake()
}

export function awning(){
  const m=new Batch()
  m.quad([-1.451,0,0],[1.451,0,0],[1.451,-.082,1.432],[-1.451,-.082,1.432],0x93382b,T.awning,9,4)
  m.beam([-1.471,-.082,1.427],[1.471,-.141,1.427],.035,zinc,T.metal,6)
  for(const x of [-1.393,1.393]){
    m.beam([x,-.24,0],[x,-.092,1.383],.021,zinc,T.metal,5)
    m.beam([x,-.001,0],[x,-.092,1.421],.024,zinc,T.metal,6)
  }
  for(let i=0;i<18;i++){
    const x=i*.161-1.447,y=x+.161
    m.quad([x,-.082,1.432],[y,-.082,1.432],[y,-.195,1.432],[x,-.195,1.432],0x93382b,T.awning,.5,1,null,i*.5,0)
    m.tri([x,-.195,1.432],[y,-.195,1.432],[x+.081,-.226,1.432],i%2===0?0xe1bf8c:0xb25137,T.cloth)
  }
  return m.bake()
}

export function runningLights(amber=false){
  const m=new Batch()
  for(const z of amber?[0]:[-.687,.687]){
    m.box([-1.912,z],amber?.72:.611,.01,amber?.042:.102,.204,amber?0xff9d27:0xff391f,T.light)
  }
  return m.bake()
}

export function parkedJack(){
  const m=new Batch()
  for(const x of [-1.612,1.594])for(const z of [-.717,.717]){
    m.beam([x,.369,z],[x*1.091,-.014,z],.038,lead,T.metal,5)
    m.box([x*1.091,z],-.03,.189,.074,.136,ink,T.metal)
  }
  m.pole([2.781,.154],.047,.327,.037,lead,T.metal,7)
  m.box([2.781,.154],.003,.211,.068,.159,ink,T.metal)
  return m.bake()
}

export function drawPin(){
  const m=new Batch()
  m.box([.223,0],-.077,.573,.071,.081,ink,T.metal)
  m.pole([0,0],-.047,.093,.052,trim,T.metal,8)
  m.beam([0,-.036,.041],[.146,-.112,.084],.018,lead,T.metal,4)
  m.beam([.146,-.112,.084],[.314,-.038,.212],.018,lead,T.metal,4)
  return m.bake()
}
