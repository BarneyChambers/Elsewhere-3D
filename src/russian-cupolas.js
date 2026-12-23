import {clamp,dot,scale,sub,TAU} from './geo.js'
import {T} from './surfaces.js'

const gold=0xf4b83c,bright=0xffdc7e,bronze=0xb37838,oak=0x69432e,dark=0x394044
const sides=[-1,1]
const bulb=[[0,.66],[.13,.814],[.36,.964],[.614,1.027],[.828,.998],
  [1.073,.858],[1.339,.584],[1.598,.299],[1.819,.131],[2.06,.04]]

// The upper inscription and the inclined footrest are solid even from
// the end of the nave. Keep the whole profile in the distant batch too.
function cross(k,x,z,y,h){
  const t=h*.063
  k.block(x,z,y,t,t,h,gold,T.brass)
  for(const [height,span] of [[.834,.32],[.645,.637]])
    k.block(x,z,y+height*h,span*h,t*1.091,t,gold,T.brass)
  k.section(x,z,t*1.13,[[-.19,.346],[-.19,.411],[.19,.254],[.19,.189]]
    .map(([a,b])=>[a*h,y+b*h]),gold,T.brass)
}

function onion(k,x,z,y,r,colour){
  const gilded=colour===gold,skin=gilded?T.brass:T.seam
  const count=r>2.15?16:12
  const rings=bulb.map(([h,radius])=>[y+h*r,radius*r,colour,skin])
  rings.push([y+2.091*r,.086*r,gold,T.brass],[y+2.17*r,.054*r,gold,T.brass])
  k.drum(x,z,rings,count)
  cross(k,x,z,y+2.153*r,Math.max(1.06,r*.785))
  if(!k.m)return
  // Lay narrow seams on the actual joints of the spun skin. The gilded
  // stars sit on the facets between them and follow the changing pitch.
  for(let i=0;i<count;i++){
    const angle=(i+.5)*TAU/count
    const point=(a,h,radius)=>k.pt(x+Math.cos(a)*radius,z+Math.sin(a)*radius,h)
    const seam=(j,side)=>point(angle+side*.014,rings[j][0],rings[j][1]+.011)
    for(let j=1;j<bulb.length-1;j++)k.n.quad(seam(j-1,-1),seam(j-1,1),seam(j,1),seam(j,-1),
      gilded?bright:scale(colour,1.47),T.brass)
    if(gilded)continue
    const a=i*TAU/count,dx=Math.cos(a),dz=Math.sin(a)
    const star=(w,h)=>{
      const b=h>0?4:2,f=Math.abs(h)/(Math.abs(bulb[b][0]-.614))
      const radius=r*(1.027+(bulb[b][1]-1.027)*f)*Math.cos(Math.PI/count)+.018
      return k.pt(x+radius*dx-w*r*dz,z+radius*dz+w*r*dx,y+(.614+h)*r)
    }
    k.m.quad(star(-.107,0),star(0,-.145),star(.107,0),star(0,.145),bright,T.brass)
  }
}

function drum(k,hall,x,z,r,y,colour,base=-.046){
  const {c,trim,tex,roof}=hall.finish
  const neck=.74*r
  k.drum(x,z,[[base,r,c,tex],[y-1.346*r,r,c,tex],[y-1.237*r,r*1.054,trim,T.slab],
    [y-1.046*r,neck,roof,T.seam],[y-.163*r,neck,trim,T.limewash],
    [y-.119*r,.806*r,roof,T.seam],[y-.052*r,.816*r,trim],[y+.006*r,.739*r,gold,T.brass]],8)
  for(let i=0;i<8;i++){
    const a=i*TAU/8,dx=Math.cos(a),dz=Math.sin(a)
    const face=(w,h,d=0)=>{
      const radius=neck*Math.cos(Math.PI/8)+.019+d
      return k.pt(x+dx*radius-dz*w*r,z+dz*radius+dx*w*r,y+h*r)
    }
    k.face(face(-.089,-1),face(.089,-1),face(.089,-.343),face(-.089,-.343),0x293b4c,T.louver,1,1)
    k.face(face(-.024,-.94,.009),face(.024,-.94,.009),face(.024,-.399,.009),face(-.024,-.399,.009),bright,T.tube,1,1)
    if(!k.m)continue
    k.m.quad(face(-.089,-.345),face(.089,-.345),face(.089,-.229),face(-.089,-.229),0x293b4c,T.arch)
    for(const side of sides){
      const b=side*.117
      k.n.quad(face(b,-.935),face(b+side*.03,-.935),face(b+side*.03,-.327),face(b,-.327),bronze,T.brass)
    }
  }
  onion(k,x,z,y,r,colour)
}

function bell(k,x,z,y,r){
  k.block(x,z,y+1.189*r,.132*r,1.337*r,.162*r,oak,T.wood)
  k.drum(x,z,[[y+.066*r,.079*r,bronze],[y+.19*r,.079*r,bronze,T.brass],
    [y+.351*r,.044*r,dark],[y+.369*r,.495*r,bright,T.brass],[y+.417*r,.49*r,bronze,T.brass],
    [y+.507*r,.382*r,bronze,T.brass],[y+.932*r,.274*r,bronze,T.brass],[y+1.109*r,.12*r,bright,T.brass],
    [y+1.207*r,.068*r,bronze,T.brass]],8)
}

// Four open arches share the corner piers. The bell hangs from its beam,
// leaving real daylight on both sides when seen against the sky.
function belfry(k,hall,x,z,r,y,clock){
  const {c,tex,trim,roof}=hall.finish
  const box=(height,rad,h,col,t)=>k.block(x,z,y+height*r,rad*r*2,rad*r*2,h*r,col,t)
  k.block(x,z,-.028,r*1.85,r*1.85,y+.028,c,tex)
  box(-.132,1.027,.147,trim,T.slab)
  box(.014,.927,.072,roof,T.seam)
  for(const i of sides)for(const j of sides){
    const px=x+i*.729*r,pz=z+j*.729*r
    k.block(px,pz,y+.082*r,r*.363,r*.363,r*1.634,trim,T.limewash)
    k.block(px,pz,y+1.065*r,r*.436,r*.436,r*.126,gold,T.brass)
    if(k.m)k.m.box(k.q(x+i*.845*r,z+j*.845*r),k.top,.237*r,y-.131*r,.237*r,trim,T.slab,k.u)
  }
  for(const side of sides)for(const end of [false,true]){
    const p=(a,h,d=.891)=>end?k.pt(x+d*side*r,z+a*r,y+h*r):k.pt(x+a*r,z+d*side*r,y+h*r)
    let last
    for(const [a,h] of [[-.561,1.17],[-.443,1.392],[-.239,1.516],[0,1.576],[.239,1.516],[.443,1.392],[.561,1.17]]){
      const below=p(a,h),above=p(a,1.72)
      if(last){
        k.face(last.below,below,above,last.above,trim,T.limewash,1,1)
        if(k.m)k.m.quad(last.below,below,p(a,h,.641),last.inner,trim,T.slab)
      }
      last={below,above,inner:p(a,h,.641)}
    }
    if(!k.m)continue
    if(clock){
      const width=.529
      k.m.quad(p(-width,-1.375,.94),p(width,-1.375,.94),p(width,-.317,.94),p(-width,-.317,.94),trim,T.clock)
    }else for(const a of [-.27,.27]){
      k.m.quad(p(a-.105,-1.124,.94),p(a+.105,-1.124,.94),p(a+.105,-.285,.94),p(a-.105,-.285,.94),dark,T.louver)
    }
  }
  bell(k,x,z,y+.087*r,r*.98)
  box(1.693,.998,.147,trim,T.ashlar)
  box(1.839,1.045,.089,roof,T.seam)
  return y+1.924*r
}

function tent(k,hall,x,z,y,r){
  const {trim,roof}=hall.finish
  k.drum(x,z,[[y-.02*r,r,roof],[y+.246*r,.829*r,roof,T.seam],[y+.35*r,.912*r,trim,T.slab],
    [y+2.36*r,.211*r,roof,T.seam],[y+2.399*r,.24*r,gold,T.brass],
    [y+2.673*r,.222*r,trim,T.limewash]],8)
  if(k.n)for(let i=0;i<8;i++){
    const a=(i+.5)*TAU/8
    const p=(radius,h)=>k.pt(x+Math.cos(a)*radius*r,z+Math.sin(a)*radius*r,y+h*r)
    k.n.beam(p(.912,.35),p(.211,2.36),.019*r,bright,T.brass,4)
  }
  onion(k,x,z,y+2.667*r,.346*r,gold)
}

function chapel(k,hall){
  const {w,d,rise}=k,{c,trim,roof,tex}=hall.finish
  const x=-w*.33,s=clamp(d/5,.63,1.28),y=rise+.33*s
  k.footprint(x,0,1.06*s,2.18*s)
  k.block(x,0,-.08,.749*s,1.921*s,y+.08,c,tex)
  k.block(x,0,y,.959*s,2.079*s,.159*s,trim,T.slab)
  for(const side of sides)k.block(x,side*.752*s,y+.153*s,.709*s,.399*s,1.47*s,trim,T.limewash)
  bell(k,x,0,y+.169*s,s)
  k.tiers(x,0,[[y+1.607*s,.775*s,1.94*s,trim],[y+1.86*s,.853*s,2.053*s,trim,T.limewash],
    [y+1.931*s,1.047*s,2.161*s,roof,T.seam],[y+2.441*s,.81*s,.787*s,roof,T.seam]])
  onion(k,x,0,y+2.433*s,.511*s,gold)
}

// Follow the occupied outlines of the original venue models exactly.
// The unmodelled parish keeps its original off-centre spire reservation.
export function parishRoof(k,hall){
  const {w,d,rise}=k,s=Math.min(w/31,d/13),id=hall.id
  if(id==='bell-gable')return chapel(k,hall)
  if(id==='stave'){
    k.footprint(0,0,w*.62,d*.49)
    const y=rise+.684*s
    k.tiers(0,0,[[-.06,w*.55,d*.384,oak],[y,w*.55,d*.384,oak,T.siding],
      [y+.052,w*.62,d*.49,dark,T.wood],[y+2.27*s,w*.398,d*.144,hall.finish.roof,T.seam]])
    return tent(k,hall,0,0,y+1.218*s,d*.228)
  }
  if(id==='onion'){
    const turret=(x,z,r,h,colour)=>{
      k.footprint(x,z,2.17*r,2.17*r)
      drum(k,hall,x,z,r,h,colour)
    }
    turret(0,0,3.57*s,rise+5.373*s,gold)
    for(const i of sides)for(const j of sides)
      turret(i*7.64*s,j*3.47*s,1.966*s,rise+1.969*s,hall.enamel)
    return
  }
  if(id==='basilica'){
    for(const side of sides){
      const x=-w*.362,z=side*d*.264,r=1.76*s
      k.footprint(x,z,2.29*r,2.29*r)
      const y=belfry(k,hall,x,z,r,rise+3.214*s,false)
      tent(k,hall,x,z,y,r)
    }
    k.footprint(w*.173,0,6.3*s,6.3*s)
    return drum(k,hall,w*.173,0,2.932*s,rise+5.961*s,gold)
  }
  let x=-w*.34,z=0,r=2.755*s
  if(id==='parish')k.footprint(x,0,5.51*s*1.1,5.51*s*1.1)
  else if(id==='folded'){
    x=-w*.35
    r=2.133*s
    k.footprint(x,0,4.47*s,5.61*s)
  }else{
    const offset=sub(hall.spire.p,k.p)
    x=dot(offset,k.u)
    z=dot(offset,k.v)
    r=hall.spire.r
  }
  const y=belfry(k,hall,x,z,r,rise+r*1.543,id==='parish')
  if(id==='parish')return tent(k,hall,x,z,y,r)
  if(id==='folded'){
    for(const i of sides){
      const h=i===1?3.114:2.337
      k.tiers(x+i*.493*r,z,[[y-.03*r,.896*r,1.786*r,hall.finish.trim],
        [y+h*r,.896*r,.14*r,hall.finish.trim,T.precast]])
    }
    return cross(k,x+.493*r,z,y+3.106*r,2.216*s)
  }
  // The collar belongs on the cap, clear of the open bell chamber.
  drum(k,hall,x,z,r*.911,y+1.341*r,hall.enamel,y-.011*r)
}
