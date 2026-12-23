import {T} from '../surfaces.js'
import {add,at,scale,TAU} from '../geo.js'

const gold=0xd7a45e,brass=0xa37848,lamp=0xffce80,shadow=0x263d38

// Two arcs meet at the horns. The finial is open to the sky, even
// against the small distant roof mesh.
export function crescent(k,x,z,h,r){
  const edge=(i,inside)=>{
    const t=TAU*(.385+.73*i/12)
    const d=inside?.968-.417*Math.sin(Math.PI*i/12):1
    return k.pt(x+Math.cos(t)*r*d,z,h+r*(1+Math.sin(t)*d))
  }
  for(let i=0;i<12;i++){
    k.face(edge(i,false),edge(i+1,false),edge(i+1,true),edge(i,true),gold,T.brass)
  }
}

// The slim lamp band can still be seen between the balcony corbels and
// the pierced balustrade when the individual balusters disappear.
function balcony(k,x,z,h,r,s,style){
  const point=(i,y,d)=>k.pt(x+d*Math.cos((i+.5)*TAU/8),z+d*Math.sin((i+.5)*TAU/8),y)
  for(let i=0;i<8;i++){
    const panel=(b,t,r,c,tex)=>k.face(point(i,b,r),point(i+1,b,r),point(i+1,t,r),point(i,t,r),c,tex)
    panel(h-.187*s,h-.071*s,r+.012*s,lamp,T.tube)
    if(!k.m)continue
    const rail=(j,y)=>point(j,h+y*s,r*.975)
    k.m.quad(rail(i,0),rail(i+1,0),rail(i+1,.81),rail(i,.81),style.trim,T.fret,4,2)
    k.n.quad(rail(i,.81),rail(i+1,.81),rail(i+1,.903),rail(i,.903),gold,T.brass)
    k.n.quad(rail(i-.042,0),rail(i+.042,0),rail(i+.042,.862),rail(i-.042,.862),style.stone,T.ashlar)
    k.n.tri(point(i,h-.244*s,r*.913),point(i+1,h-.244*s,r*.913),point(i+.5,h-.942*s,r*.617),style.stone,T.ashlar)
  }
}

export function minaret(k,x,z,s,style){
  const {drum,tiers}=k,{trim,stone,glaze}=style
  const h=(style.tall?1.14:1)*s
  tiers(x,z,[[0,3.39*s,3.39*s],[3.55*h,3.39*s,3.39*s,stone,T.ashlar],
    [3.81*h,3.47*s,3.47*s,trim,T.azulejo],[4.47*h,2.12*s,2.12*s,stone,T.limewash]])
  const lower=10.955*h,upper=16.962*h
  const courses=[
    [4.41*h,1.12],[5.23*h,1.07,trim,T.azulejo],[lower-1.18*s,.969,stone,T.limewash],
    [lower-.542*s,1.362,stone,T.ashlar],[lower-.269*s,1.778,trim,T.azulejo],
    [lower,1.807,stone,T.ashlar],[lower+.031*s,.914,stone,T.ashlar],
    [upper-.943*s,.811,stone,T.limewash],[upper-.43*s,1.281,stone,T.ashlar],
    [upper-.259*s,1.504,trim,T.azulejo],[upper,1.533,stone,T.ashlar],
    [upper+.026*s,.797,stone,T.ashlar],[19.328*h,.772,glaze,T.screen],
    [19.491*h,.957,stone,T.ashlar],[19.612*h,.921,gold,T.brass]
  ]
  if(style.tall)courses.push([20.733*h,.836,glaze,T.seam],[22.12*h,.423,glaze,T.seam])
  courses.push([22.568*h,.109,glaze,T.seam],[23.163*h,.074,gold,T.brass])
  drum(x,z,courses.map(([y,r,c,t])=>[y,s*r,c,t]),8)
  balcony(k,x,z,lower,1.807*s,s,style)
  balcony(k,x,z,upper,1.533*s,s,style)
  crescent(k,x,z,23.14*h,.609*s)
  if(!k.m)return
  for(let i=0;i<8;i++){
    const a=i*TAU/8,c=Math.cos(a),b=Math.sin(a),u=add(add([0,0],k.u,-b),k.v,c)
    const panel=(depth,base,w,rise,tint,skin)=>k.n.panel(k.q(x+c*depth*s,z+b*depth*s),u,
      k.top+base*h,w*s,rise*h,tint,skin,1,2)
    // The shaft narrows towards each balcony. Follow its slope so the
    // lower ends of the fretwork remain outside the octagonal drum.
    const fret=(bottom,high,w,d0,d1)=>{
      const edge=(offset,y,d)=>k.pt(x+s*(c*d-b*offset),z+s*(b*d+c*offset),y*h)
      k.n.quad(edge(-w,bottom,d0),edge(w,bottom,d0),edge(w,high,d1),edge(-w,high,d1),trim,T.fret,1,6)
    }
    fret(5.448,9.223,.157,.999,.932)
    fret(12.077,15.746,.148,.847,.772)
    panel(.747,17.591,.262,1.464,shadow,T.arch)
    panel(.751,17.831,.163,.747,lamp,T.light)
  }
}

// A masonry tower with a square lantern and smaller openings above its
// tiled gallery. Its coloured shafts turn all four corners.
export function squareTower(k,x,s,style){
  const {tiers,block,top,u,v,q}=k,{stone,trim,glaze}=style
  const h=(style.tall?1.09:1)*s
  const tiersAt=bands=>tiers(x,0,bands.map(([y,w,c,t])=>[y*h,w*s,w*s,c,t]))
  tiersAt([[0,4.672],[1.075,4.672,stone,T.ashlar],[1.268,4.496,trim,T.azulejo],
    [6.492,4.389,style.earth,T.limewash],[6.763,4.561,trim,T.azulejo],
    [6.977,4.611,stone,T.ashlar],[7.043,4.311,stone,T.ashlar],
    [12.33,4.311,style.earth,T.limewash],[12.623,4.526,trim,T.azulejo],
    [12.876,4.867,stone,T.ashlar],[13.159,4.867,stone,T.ashlar],
    [13.181,2.513,stone,T.ashlar],[16.415,2.513,stone,T.limewash],
    [16.537,2.868,gold,T.brass],[16.772,2.868,trim,T.azulejo],
    [18.281,.379,glaze,T.clay],[19.193,.128,brass,T.brass]])
  crescent(k,x,0,19.177*h,.771*s)
  for(const a of [-1,1])for(const b of [-1,0,1]){
    block(x+a*2.153*s,b*2.155*s,13.16*h,.469*s,.466*s,.731*s,stone,T.ashlar)
    if(!b)block(x,a*2.153*s,13.16*h,.469*s,.466*s,.731*s,stone,T.ashlar)
  }
  for(const sign of [-1,1])for(const [axis,out] of [[u,v],[v,u]]){
    const p=(dx,d)=>add(add(q(x,0),axis,dx*s),out,sign*s*d)
    const lampFace=(b,t,d,width)=>{
      const point=(dx,y)=>at(p(dx,d),top+y*h)
      k.face(point(-width,b),point(width,b),point(width,t),point(-width,t),lamp,T.tube)
    }
    lampFace(12.687,12.79,2.461,2.393)
    lampFace(14.035,15.634,1.27,.38)
    if(!k.m)continue
    const panel=(dx,d,b,w,height,c,t,repeat=1)=>k.n.panel(p(dx,d),axis,top+b*h,w*s,height*h,c,t,repeat,1)
    for(const dx of [-1,1]){
      panel(dx*1.926,2.204,7.064,.231,5.267,stone,T.ashlar)
      panel(dx*1.938,2.254,1.423,.232,5.066,stone,T.ashlar)
      panel(dx*.729,2.174,7.573,1.132,3.046,shadow,T.louver)
      panel(dx*.729,2.189,10.588,1.163,1.035,trim,T.arch)
      panel(dx*.729,2.198,7.576,1.131,3.042,trim,T.screen,4)
    }
    panel(0,2.269,2.083,2.519,3.842,scale(style.earth,.719),T.fret,5)
    panel(0,1.281,13.968,.913,1.809,trim,T.screen,2)
    panel(0,1.284,15.635,.928,.527,trim,T.arch)
  }
}
