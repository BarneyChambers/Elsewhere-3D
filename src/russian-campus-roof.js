import {at,clamp} from './geo.js'
import {T} from './surfaces.js'

const sides=[-1,1],ivory=0xffefd2,gold=0xf0b23d,iron=0x41474a,red=0xb64a32

// Set the raised end of the stair hall on the real opening grid.
// The two long elevations have their stair lights at opposite ends.
export function campusBay(w,hospital){
  const cols=clamp(Math.floor(w/2.7),1,28),step=w/cols
  const bays=cols>=18&&hospital?3:2
  const first=Math.max(1,Math.floor(cols*.286-bays*.5))
  const left=step*first-w*.5,width=bays*step
  return {width,left,centre:left+width*.5,first,bays,height:hospital?4.538:3.779}
}

// These are individual channel letters standing on rails above the roof.
// The two faces read from the street on opposite sides of the building.
const bowl=[[0,.51],[.543,.51],[.683,.39],[.683,.123],[.543,0],[0,0]]
const type={
  Б:[[[.627,1],[0,1],[0,0]],bowl],
  О:[[[.139,0],[.534,0],[.671,.13],[.671,.874],[.534,1],[.139,1],[0,.874],[0,.13],[.139,0]]],
  Л:[[[0,0],[.141,.154],[.212,1],[.676,1],[.676,0]]],
  Ь:[[[0,1],[0,0]],bowl],
  Н:[[[0,0],[0,1]],[[0,.509],[.647,.509]],[[.647,0],[.647,1]]],
  И:[[[0,1],[0,0],[.656,1],[.656,0]]],
  Ц:[[[0,1],[0,0],[.771,0],[.771,-.207]],[[.639,0],[.639,1]]],
  А:[[[0,0],[.312,1],[.401,1],[.712,0]],[[.115,.309],[.595,.309]]],
  Ш:[[[0,1],[0,0],[.698,0],[.698,1]],[[.349,1],[.349,0]]],
  К:[[[0,0],[0,1]],[[.646,1],[.101,.477]],[[.236,.596],[.671,0]]]
}

function lettering(k,hall,side,bay){
  const word=hall.hospital?'БОЛЬНИЦА':'ШКОЛА'
  const colour=hall.hospital?0xd8412c:0xce5828
  const x0=bay.left+bay.width+.682
  const h=Math.min(hall.hospital?2.357:2.141,(k.w*.5-x0-1.232)/word.length)
  const y=.881,z=k.d*.5,span=h*word.length
  const at=(x,b,depth)=>k.pt(side*(x0+h*x),side*(z+depth),y+h*b)
  for(const b of [.067,.837])k.block(side*(x0+span*.5),side*(z+.148),y+b*h,span,.085,.073,iron,T.metal)
  for(let i=0;i<word.length;i++){
    k.block(side*(x0+(i+.5)*h),side*(z+.083),.419,.084,.106,y+h*.866-.419,iron,T.metal)
    let j=0
    for(const path of type[word[i]])for(let t=1;t<path.length;t++){
      const [a,b]=path[t-1],[c,d]=path[t]
      const len=Math.hypot(c-a,d-b),ux=(c-a)/len,uy=(d-b)/len
      const depth=.298+j++*.009
      const pt=(x,y,s,end,z=depth)=>at(i+.141+x+s*uy*.081+end*ux*.061,y-s*ux*.081+end*uy*.061,z)
      const A=pt(a,b,-1,-1),B=pt(c,d,-1,1),C=pt(c,d,1,1),D=pt(a,b,1,-1)
      k.face(A,B,C,D,colour,T.tube,1,1)
      if(!k.m)continue
      const back=depth-.137
      const corners=[A,B,C,D],rear=[pt(a,b,-1,-1,back),pt(c,d,-1,1,back),pt(c,d,1,1,back),pt(a,b,1,-1,back)]
      for(let p=0;p<4;p++){
        const q=(p+1)%4
        k.n.quad(corners[p],corners[q],rear[q],rear[p],iron,T.metal)
      }
      k.m.quad(...rear,iron,T.enamel)
    }
  }
}

// Retain the whole deck for specialist services. Outside its edge, a
// stepped screen closes the glazed stair bays and frames the mosaic.
export function campusRoof(k,hall){
  const {w,d}=k,{trim,c,tex}=hall.finish
  const bay=campusBay(w,hall.hospital),{centre,width,height}=bay
  for(const side of sides){
    const course=(x,y,width,h,deep,col,t=T.precast)=>
      k.block(side*x,side*(d*.5+deep*.5),y,width,deep,h,col,t)
    course(0,-.116,w+.153,.528,.163,trim,T.slab)
    course(0,.409,w+.207,.087,.237,iron,T.metal)
    course(centre,-.478,width,height+.458,.508,c,tex)
    course(centre,height-.021,width+.374,.116,.648,iron,T.metal)
    course(centre,-.147,width+.214,.214,.617,trim,T.slab)
    for(const s of sides){
      const x=centre+s*(width*.5-.087),h=height+(s>0?.319:-.264)
      course(x,-.469,.346,h+.469,.623,trim,T.slab)
      course(x,h-.013,.417,.073,.663,iron,T.metal)
    }
    lettering(k,hall,side,bay)
    if(k.m)campusRelief(k,hall,side,bay)
  }
}

// Glazed tesserae surround an emblem of the school's subject, or a
// serpent and bowl on the hospital. The seams follow the outer wall.
function campusRelief({q,u,top,m,n,d},hall,side,{centre,height,width}){
  const s=(height-.331)/2.168,z=side*(d*.5+.519)
  const face=(x,depth)=>q(side*(centre+x*s),z+side*depth)
  const p=(x,y,depth=.057)=>at(face(x,depth),top+.152+(y+.184)*s)
  const strip=(a,b,x,y,c,t=T.enamel,width=.054)=>n.beam(p(a,b,.183),p(x,y,.183),width*s,c,t,4)
  const disk=(x,y,r,c)=>m.beam(p(x,y,.01),p(x,y,.064),r*s,c,T.enamel,16,r*s,true)
  const span=(width-.621)/s,scale=Math.min(1,span/3.146)
  m.panel(face(0,0),u,top+.152,width-.621,2.168*s,hall.enamel,T.wallTile,width-.621,2.168*s)
  for(const sign of sides)for(let j=0;j<6;j++){
    const x=sign*(span*.5-.17),y=.007+j*.352
    n.quad(p(x-.146,y,.023),p(x,y-.152,.023),p(x+.146,y,.023),p(x,y+.152,.023),
      j%3===0?red:j%3===1?gold:ivory,T.wallTile)
  }
  if(hall.hospital){
    const base=(x,y)=>p(x,y,.084)
    for(const sign of sides){
      m.quad(base(0,.957),base(.852*sign,.957),base(.386*sign,.446),base(0,.309),ivory,T.enamel)
      m.tri(base(0,.446),base(.181*sign,.347),base(0,.247),ivory,T.enamel)
      m.tri(base(0,.141),base(.476*sign,-.043),base(0,-.043),ivory,T.enamel)
    }
    strip(0,.132,0,.426,ivory,T.enamel,.086)
    const snake=[[-.44,.337],[.175,.517],[.287,.753],[-.219,1.031],[-.376,1.402],[-.191,1.719],[.167,1.752],[.402,1.556],[.364,1.354]]
    for(let i=1;i<snake.length;i++)strip(...snake[i-1],...snake[i],gold,T.brass,.077)
    disk(.339,1.336,.143,gold)
  }else if(hall.id==='observatory'){
    disk(0,.893,.683,gold)
    for(let i=0;i<16;i++){
      const a=i*Math.PI/8,b=(i+1)*Math.PI/8
      const orbit=t=>[1.317*scale*Math.cos(t),.891+.434*Math.cos(t)+.268*Math.sin(t)]
      strip(...orbit(a),...orbit(b),ivory)
    }
    disk(-.983*scale,1.387,.144,ivory)
  }else if(hall.id==='conservatoire'){
    for(let i=-5;i<=5;i++){
      const h=1.821-Math.abs(i)*.203
      n.panel(face(i*.231*scale,.057),u,top+.312*s,.188*s*scale,h*s,i%2?ivory:gold,T.brass)
      n.panel(face(i*.231*scale,.066),u,top+(.169+h)*s,.102*s*scale,.082*s,iron,T.solid)
    }
  }else if(hall.id==='botanical'){
    for(const sign of sides)for(let i=0;i<3;i++){
      const y=.121+.41*i,x=sign*(1.137-.191*i)*scale
      m.quad(p(0,y),p(x*.634,y+.129),p(x,y+.554),p(x*.374,y+.438),i%2?ivory:gold,T.enamel)
    }
    strip(0,.038,0,1.66,ivory)
    disk(0,1.591,.183,gold)
  }else{
    disk(0,1.134,.516,gold)
    for(const sign of sides){
      const x=sign*scale
      m.quad(p(.044*x,.037,.092),p(1.219*x,.302,.092),p(1.219*x,1.068,.092),p(.044*x,.784,.092),ivory,T.enamel)
      strip(0,.018,x*1.37,.298,hall.id==='ateliers'?red:gold)
      for(let j=0;j<3;j++)strip(.251*x,.291+j*.138,.992*x,.446+j*.138,hall.enamel,T.enamel,.022)
    }
  }
}
