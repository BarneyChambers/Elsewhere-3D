import {add,at,basis,hash,heading,normal,random,scale,unit} from './geo.js'
import {T} from './mesh.js'

const pair=[-1,1]
const iron=0x424843,steel=0x8d968e,webbing=0x36382c,dark=0x212827,cream=0xe9e3cc
const rescue=0xc55732,teal=0x276562,amber=0xf2ae38

function frame(tile,p,y,u){
  const {base:m,near:n}=tile,q=basis(p,u),v=normal(u)
  const point=(x,z,h)=>at(q(x,z),y+h)
  const block=batch=>(x,z,h,w,d,t,c,tex=T.metal)=>batch.box(q(x,z),y+h,w,t,d,c,tex,u,h>0)
  const rod=batch=>(a,b,r,c,tex=T.metal,sides=5,end=r,cap=false)=>
    batch.beam(point(...a),point(...b),r,c,tex,sides,end,cap)
  return {tile,q,u,v,y,m,n,point,box:block(m),detail:block(n),beam:rod(m),wire:rod(n)}
}

function cot(k,s,z,aid,shade){
  const {tile,q,u,y,box,detail,wire}=k,x=s*2.24,h=aid?.77:.45
  box(x,z,h-.108,1.01,2.16,.112,iron)
  box(x,z,h,.968,2.112,.113,shade,T.cloth)
  box(x,z-.792,h+.108,.723,.424,.109,cream,T.cloth)
  detail(x,z+.449,h+.109,.982,1.203,.047,aid?0x5a8784:0x565948,T.cloth)
  detail(x,z-.134,h+.156,.983,.067,.008,aid?0x92b3a6:0x999473,T.cloth)
  tile.obstacle(q(x,z),u,1.01,2.16,y,h+.15)
  for(const j of pair){
    for(const a of pair)
      wire([x+a*.38,z+j*.766,.01],[x-a*.38,z+j*.766,h-.1],.026,steel,T.metal,4)
    if(aid)detail(x+j*.484,z,h+.1,.049,1.64,.117,steel)
  }
  if(!aid)return
  // Drip stand, screen hood and the faint green pulse on a dark display.
  const arm=x+s*.574
  wire([arm,z-.774,.012],[arm,z-.774,2.176],.023,steel)
  wire([arm,z-.774,2.16],[arm-s*.21,z-.774,2.16],.023,steel)
  detail(arm-s*.174,z-.774,1.87,.119,.073,.285,0xb9c8b3,T.frosted)
  wire([arm-s*.174,z-.774,1.872],[x,z-.44,h+.119],.007,0xd4dbc9,T.solid,4)
  const post=x+s*.16
  detail(post,z-1.08,h-.09,.056,.068,.66,iron)
  box(post,z-1.08,h+.56,.627,.124,.411,0x9eaaa2)
  detail(post,z-1.011,h+.594,.54,.018,.347,dark)
  const signal=[0,.022,-.02,.112,-.066,.027,0,0]
  for(let i=1;i<signal.length;i++){
    const at=i=>[post-.216+i*.061,z-.996,h+.751+signal[i]]
    wire(at(i-1),at(i),.008,0x6ff5bc,T.display,4)
  }
}

function locker(k,s,z,aid){
  const {tile,q,u,y,box,detail}=k,x=s*2.48
  box(x,z,0,.94,1.91,1.67,aid?0x96aa9c:0x5d6656,T.enamel)
  tile.obstacle(q(x,z),u,.94,1.91,y,1.67)
  for(const i of pair){
    const a=z+i*.46
    detail(x-s*.482,a,.058,.037,.88,1.535,aid?0xb6bdae:0x70765f,T.enamel)
    detail(x-s*.509,a-.31,.67,.044,.077,.28,dark)
    detail(x-s*.508,a,1.18,.035,.64,.236,iron,T.louver)
    detail(x-s*.509,a,1.026,.035,.258,.082,cream,T.solid)
  }
}

const eave=2.47,ridge=3.925,half=3.34,rear=-10.5,front=4.5,bay=3.75

function fly(k,tone){
  const {q,m,n,u,y,point,beam,wire}=k
  // The canvas sinks between each pair of rigid hoops. Every strip
  // follows the same edge profile as its neighbour and the gable.
  const fold=(s,r,j,sag=0)=>[s*r*half,rear+j*bay,ridge-(ridge-eave)*r-.33*r*(1-r)-sag*(1-.7*r)]
  const skin=(s,r,j,sag)=>point(...fold(s,r,j,sag))
  for(const s of pair){
    for(let i=0;i<8;i++){
      const sag=i%2?.121:0
      for(let a=0;a<3;a++){
        const r=a/3,b=(a+1)/3
        m.quad(skin(s,r,i/2,sag),skin(s,b,i/2,sag),skin(s,b,(i+1)/2,.121-sag),skin(s,r,(i+1)/2,.121-sag),
          scale(tone,1-(i%2)*.034-a*.028),T.cloth,.7,.96,null,a*.7,i*.96)
      }
      const hem=(j,h)=>point(s*half,rear+j*bay,eave-(j%1?.036:0)+h)
      m.quad(hem(i/2,0),hem((i+1)/2,0),hem((i+1)/2,-.187),hem(i/2,-.187),scale(tone,.74),T.cloth,.94,.13)
    }
    for(let j=0;j<=4;j++){
      const z=rear+j*bay
      for(let a=0;a<3;a++)beam(fold(s,a/3,j),fold(s,(a+1)/3,j),.039,scale(tone,.61),T.cloth,4)
      beam([s*3.179,z,0],[s*3.179,z,eave],.044,iron,T.metal,5)
      if(j>0&&j<4)wire([s*3.17,z,eave-.025],[0,z,ridge-.125],.035,steel,T.metal,4)
      // A short tie-down protects the foot lane between tents.
      if(j%2===0){
        wire([s*half,z,eave],[s*4.08,z,.062],.017,0xcab787,T.cloth,4)
        n.pole(q(s*4.08,z),y,.24,.038,amber,T.metal,5)
      }
    }
    for(let j=0;j<4;j++){
      const a=rear+j*bay,b=a+bay,z=(a+b)*.5
      const wall=(z,h)=>point(s*(3.321-.04*h),z,h)
      m.quad(wall(a,0),wall(b,0),wall(b,eave),wall(a,eave),scale(tone,.91),T.cloth,1.875,1.24)
      m.quad(point(s*3.35,a,.013),point(s*3.35,b,.013),point(s*3.327,b,.26),point(s*3.327,a,.26),webbing,T.cloth)
      const panel=(x,w,h,d,c,t)=>m.panel(q(s*x,z),[s*k.v[0],s*k.v[1]],y+h,w,d,c,t)
      panel(3.31,1.703,1.138,.89,scale(tone,.515),T.cloth)
      panel(3.325,1.54,1.21,.742,0x284249,T.glass)
      for(const o of [-.42,0,.42])k.detail(s*3.337,z+o,1.209,.032,.036,.743,webbing)
      wire([s*3.338,z-.84,2.042],[s*3.338,z+.84,2.042],.077,tone,T.cloth,7,.077,true)
      const slit=q(s*3.22,z)
      n.panel(slit,k.v,y+1.2,1.54,.712,0x546968,T.glass)
      n.panel(q(s*3.21,z),k.v,y+1.54,1.62,.044,iron)
    }
    k.tile.solid(q(s*3.26,rear),q(s*3.26,front),y,eave,null,.084)
  }
  for(let i=0;i<8;i++){
    const cap=i=>fold(1,0,i/2,i%2?.121:0)
    beam(cap(i),cap(i+1),.053,webbing,T.cloth,6)
  }
  m.flat(q(0,-3),u,y+.014,6.54,14.91,0x565746,T.clothDark,3.26,6.95)
  n.flat(q(0,-3),u,y+.02,1.43,14.98,0x5e6259,T.treadPlate,1.43,14.98)
}

function entrance(k,tone,mark,aid){
  const {tile,q,m,u,y,box,detail,point,beam,wire}=k
  const badge=aid?teal:0x383f31
  for(const z of [rear,front]){
    // Both thresholds are open. A runner can pass all the way through.
    for(const s of pair){
      const x=s*2.173
      m.panel(q(x,z),u,y,2.255,eave,scale(tone,.91),T.cloth,1.127,1.235)
      tile.solid(q(s*1.044,z),q(s*3.29,z),y,eave,null,.065)
      beam([s*1.05,z,.012],[s*1.05,z,eave],.061,iron,T.metal,5)
      const offset=z===rear?-.086:.086
      for(let i=0;i<3;i++){
        const fold=s*(1.128+i*.12),tuck=offset*(i%2?1.32:1)
        m.quad(point(fold,z+tuck,.032),point(fold+s*.176,z+tuck,.032),point(fold+s*.25,z+offset,eave),
          point(fold-s*.112,z+offset,eave),scale(tone,.625+.125*i),T.cloth,.11,1.22)
      }
      detail(s*1.269,z+offset*1.62,1.086,.434,.073,.086,webbing,T.cloth)
      // Keep the gable profile flush with the three pitches on the fly.
      for(let i=0;i<3;i++){
        const edge=r=>point(s*r*half,z,ridge-(ridge-eave)*r-.33*r*(1-r))
        m.tri(point(0,z,eave),edge(i/3),edge((i+1)/3),tone,T.cloth,1.16,.78)
      }
    }
    beam([-1.24,z,2.417],[1.24,z,2.417],.132,webbing,T.cloth,9,.132,true)
    tile.solid(q(-1.05,z),q(1.05,z),y+2.29,1.64,null,.08)
    for(const x of [-.77,.77])wire([x-.048,z,2.417],[x+.048,z,2.417],.142,iron,T.cloth,9,.142,true)
  }
  box(0,front+.039,2.75,2.38,.067,.517,badge,T.enamel)
  tile.label(q(0,front+.08),u,y+2.788,2.24,.434,mark,badge,1,{ink:cream})
  box(-2.36,front+.039,.92,1.065,.034,1.065,badge,T.cloth)
  if(aid){
    box(-2.36,front+.069,1.064,.261,.016,.775,cream,T.solid)
    box(-2.36,front+.081,1.326,.774,.016,.254,cream,T.solid)
  }else{
    for(let i=0;i<2;i++)for(const s of pair){
      const a=1.047+i*.323,b=front+.067
      m.quad(point(-2.36+s*.332,b,a),point(-2.36,b,a+.218),point(-2.36,b,a+.379),
        point(-2.36+s*.332,b,a+.161),cream,T.cloth)
    }
  }
  for(const s of pair){
    beam([s*1.26,front,2.62],[s*1.26,front+2.64,2.512],.058,steel,T.metal,5)
    box(s*1.26,front+2.49,0,.099,.107,2.476,iron)
    detail(s*1.26,front+2.49,.49,.106,.114,.27,amber,T.enamel)
    tile.solid(q(s*1.26,front+2.49),q(s*1.26,front+2.49),y,2.48,null,.06)
  }
  m.quad(point(-1.41,front,2.67),point(1.41,front,2.67),point(1.41,front+2.64,2.556),
    point(-1.41,front+2.64,2.556),scale(tone,.93),T.cloth,1.414,1.335)
  box(0,front+2.577,2.328,2.822,.138,.231,badge,T.cloth)
  box(0,front+2.536,2.284,1.18,.11,.073,0xffe0a5,T.light)
}

export function fieldShelters(tile,p,y,u,code,triage=false){
  const line=basis(p,u)
  for(let i=0;i<3;i++){
    const centre=line((i-1)*10,0),k=frame(tile,centre,y,u)
    const r=random(hash(code+'/'+centre,tile.seed)),tone=triage?i===1?0xbab292:0x8b9077:
      i===1?r.pick([0xb19b75,0x81805e]):r.pick([0x666e4d,0x636a54,0x595f46])
    fly(k,tone)
    entrance(k,tone,code+'  /  '+(triage?'M':'B')+(i+1),triage)
    for(const s of pair)for(let j=0;j<4;j++){
      const z=rear+(j+.5)*bay
      if(j===(s<0?1:2))locker(k,s,z,triage)
      else cot(k,s,z,triage,r.pick(triage?[0xbdcabf,0xcbd3c0]:[0x96957b,0xa29e84,0x7e826a]))
    }
    for(const z of [-6.75,.75]){
      const c=triage?0xd0f6ff:0xffe5ae
      for(const s of pair)k.wire([s*.681,z,ridge-.446],[s*.681,z,2.901],.021,iron)
      k.box(0,z,2.848,1.7,.278,.118,iron)
      k.box(0,z,2.786,1.565,.201,.069,c,T.light)
      tile.lights.push({p:k.q(0,z),y:y+2.764,kind:'strip',ink:c})
    }
  }
}

export function landingPad(tile,p,y,u,code){
  const q=basis(p,u),m=tile.base,v=normal(u),bearing=unit(add(u,v,.396))
  // The shaft is the aircraft origin. A vacated pad keeps only its
  // deck furniture. Moved airframes are restored by their stable ID.
  const id='kestrel/'+tile.key+'/'+code
  ;(tile.planes??=[]).push({id,type:'kestrel',paint:code==='02'?1:0,p:q(.5,-.94),u:bearing,yaw:heading(bearing),y})
  for(let i=0;i<14;i++){
    const a=Math.PI*2*i/14,socket=q(12.43*Math.cos(a),12.43*Math.sin(a))
    if(Math.sin(a)>.79)continue
    m.pole(socket,y,.087,.239,dark,T.metal,7,.195)
    m.pole(socket,y+.087,.062,.126,i===0||i===7?amber:0x76efc4,T.light,7)
  }
  // Share the airfield's wind-driven fabric, including its altitude cue.
  const pole=q(11.72,-10.4)
  m.pole(pole,y,.239,.624,0xaba894,T.precast,8)
  for(let j=0;j<7;j++)m.pole(pole,y+.231+.81*j,.81,.076,j%2?cream:rescue,T.metal,6)
  tile.solid(pole,pole,y,5.92,null,.102)
  ;(tile.socks??=[]).push({p:pole,y:y+5.93})
}
