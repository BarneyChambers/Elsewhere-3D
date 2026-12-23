import {hash} from './geo.js'
import {T} from './surfaces.js'

const white=0xe8e6ce,steel=0x66777b,rubber=0x334549,amber=0xf0bb33
const sides=[-1,1]
const sets=[
  {paint:0x176954,cover:0x1d8775,trim:white,kind:0},
  {paint:0x235782,cover:0x2b78a1,trim:amber,kind:1},
  {paint:0x22777c,cover:0x315863,trim:0xe6c657,kind:2}
].map(style=>({...style,stand,post}))

// Box-section steel bent towards the board. Matching rings share a bend,
// so the white side flashes turn with the column instead of floating.
function elbow({m,pt},rows,paint,trim){
  let prev
  for(const [y,z,w,d] of rows){
    const ring=[pt(-w,z-d,y),pt(w,z-d,y),pt(w,z+d,y),pt(-w,z+d,y)]
    if(prev)for(let i=0;i<4;i++){
      const j=(i+1)%4
      m.quad(prev[i],prev[j],ring[j],ring[i],i%2?trim:paint,T.enamel,.14,.317)
    }
    prev=ring
  }
  m.quad(...prev,paint,T.enamel)
}

function stand(frame,style,foot){
  const {m,pt,bar,box,threads:n}=frame,{paint,cover,trim,kind}=style
  frame.paint=paint
  const z=-1.061
  // Embed the foot under the pole, then join the main support to the
  // back face of the same regulation board and keep the lane open.
  box(0,z,foot-.102,.427,.343,.161,steel,T.metal)
  if(kind===0){
    elbow(frame,[[foot+.043,z,.113,.11],[1.751,z,.113,.11],[2.208,-.941,.11,.139],
      [2.683,-.608,.108,.15],[3.126,-.204,.104,.123]],paint,white)
    for(const s of sides){
      bar(0,-.777,2.48,s*.502,-.102,3.127,.044,paint)
      bar(0,-.57,2.738,s*.377,-.111,3.658,.042,paint)
    }
  }else if(kind===1){
    for(const s of sides){
      const x=s*.089
      m.beam(pt(x,z,foot+.049),pt(x,z,2.682),.073,paint,T.enamel,7,.073,true)
      bar(x,z,1.929,s*.432,-.109,3.117,.06,paint)
      bar(x,z,2.61,s*.452,-.109,3.592,.072,paint)
      bar(x,z,2.577,s*.271,-.522,2.622,.031,trim)
    }
    box(0,z,2.409,.354,.187,.081,trim,T.enamel)
  }else{
    m.beam(pt(0,z,foot+.056),pt(0,z,3.512),.104,paint,T.enamel,8,.077,true)
    box(0,z,3.379,.501,.122,.096,steel,T.metal)
    for(const s of sides){
      bar(0,z,2.273,s*.502,-.108,3.094,.051,paint)
      bar(s*.197,z,3.417,s*.502,-.108,3.57,.054,paint)
    }
  }
  const h=kind===2?1.215:1.65
  box(0,z,foot+.055,.354,.286,h,cover,T.cloth)
  box(0,z,foot+.053,.37,.296,.142,rubber,T.cloth)
  for(const y of [h-.101,h-.216])box(0,z,foot+y,.362,.295,.051,trim,T.cloth)
  for(const s of sides)for(const a of sides){
    const bolt=(v)=>pt(s*.18,z+a*.139,foot+v)
    n.beam(bolt(.045),bolt(.088),.022,steel,T.metal,6,.022,true)
  }
}

function post(tile,p,y,r,{paint,trim},tennis){
  const m=tile.base,n=tile.near||m
  m.pole(p,y-.061,.217,r+.019,steel,T.metal,8)
  m.pole(p,y+.152,tennis?.537:.374,r+.009,paint,T.enamel,8)
  for(const h of tennis?[.523,.589]:[.363,.439])
    n.pole(p,y+h,.033,r+.014,trim,T.enamel,8)
}

export function chineseSports(f,city){
  return sets[hash(f.id,city.key)%sets.length]
}
