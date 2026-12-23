import {at,scale,TAU} from '../geo.js'
import {T} from '../surfaces.js'

const brass=0xe7b769,light=0xffefce,blue=0x215567
const sides=[-1,1],enamel=[0x378789,0xcb783e,0xe2b448,0x446d8c,0x498464]

// The icon is raised above the uppermost glass. Even the tall hospital
// has an uninterrupted sightline from every occupied room.
function emblem(tile,w,style,x,z,b,r){
  const {q,u}=w,m=tile.base,n=tile.near
  const p=(dx,h,d=0)=>at(q(x+r*dx,z+d),b+r*h)
  const panel=(dx,h,W,H,d,c,t)=>m.panel(q(x+r*dx,z+d),u,b+r*h,W*r,H*r,c,t)
  if(style.medical){
    panel(0,-1,2,2,.043,blue,T.enamel)
    panel(0,-.81,.519,1.62,.067,light,T.light)
    panel(0,-.257,1.62,.514,.071,light,T.light)
    return
  }
  if(style.id==='conservatoire'){
    for(let i=-3;i<=3;i++){
      const length=1.81-.335*Math.abs(i)
      panel(i*.32,-.885,.212,length,.041,brass,T.brass)
      panel(i*.32,length-1.141,.191,.084,.064,0xffda8d,T.light)
    }
  }else if(style.id==='observatory'){
    const point=(i,inner)=>p(Math.cos(i*TAU/16)*(inner?.748:.921),Math.sin(i*TAU/16)*(inner?.748:.921),.046)
    for(let i=0;i<16;i++)m.quad(point(i,true),point(i+1,true),point(i+1,false),point(i,false),brass,T.brass)
    for(let i=0;i<16;i+=2){
      const tip=i=>p(Math.cos(i*TAU/16)*(i%2?.288:.695),Math.sin(i*TAU/16)*(i%2?.288:.695),.061)
      m.quad(p(0,0,.061),tip(i-1),tip(i),tip(i+1),light,T.light)
    }
    n.beam(p(-1.248,-.625,.081),p(1.248,.625,.081),.055,brass,T.brass,6)
  }else if(style.id==='botanical'){
    n.beam(p(0,-.967,.088),p(0,.79,.088),.056,brass,T.brass,6)
    for(const s of sides)for(let i=0;i<2;i++){
      const y=i*.74-.819
      m.quad(p(0,y,.063),p(s*.686,y+.122,.063),p(s*.93,y+.766,.063),p(s*.3,y+.61,.063),i?light:brass,T.enamel)
    }
  }else{
    // One folded leaf of a book on each side of the spine.
    for(const s of sides){
      m.quad(p(0,-.868,.119),p(s*1.221,-.576,.061),p(s*1.221,.692,.061),p(0,.427,.119),light,T.enamel)
      n.beam(p(0,-.953,.129),p(s*1.334,-.632,.073),.048,brass,T.brass,5)
    }
  }
}

export function campusGate(tile,wall,hall,shade,name,gap){
  const {q,u,flip,y,top,len,cols,mid,dw}=wall
  const {stone,trim,ink,accent,id}=hall.style
  const m=tile.base,n=tile.near
  const d=Math.min(gap-.109,shade.deep),w=shade.w,step=len/cols
  const depth=Math.min(d-.203,hall.style.depth+.223)
  const first=Math.max(1,Math.round((mid-w*.5)/step))
  const last=Math.min(cols-1,Math.round((mid+w*.5)/step))
  const edge=y+2.629
  if(d>.434&&last-first>=1&&Math.abs((first+last)*step*.5-mid)<step*.52){
    const centre=(first+last)*step*.5,width=(last-first)*step+.281
    for(const i of [first,last]){
      const x=i*step
      m.box(q(x,depth*.5),edge,.292,top-edge+.083,depth,stone,T.ashlar,u)
      n.panel(q(x,depth+.018),u,edge+.104,.218,top-edge-.133,accent,T.azulejo,1,24)
    }
    const lift=id==='children'?.281:.113
    m.box(q(centre,depth*.5),top-.088,width+.185,1.178+lift,depth+.137,trim,T.ashlar,u,true)
    n.panel(q(centre,depth+.082),u,top+.039,width,.915+lift,brass,T.screen,Math.ceil(width/.433),3)
    const z=depth+.133,h=top+.663
    m.box(q(centre,depth*.518),top-.296,2.874,1.948,depth+.185,ink,T.ashlar,u,true)
    if(id==='observatory'||id==='conservatoire'){
      const curve=(i,t)=>at(q(centre+1.451*Math.cos(i*Math.PI/10),t),top+1.614+.715*Math.sin(i*Math.PI/10))
      const base=i=>at(q(centre+1.451*Math.cos(i*Math.PI/10),z),top+1.612)
      for(let i=0;i<10;i++){
        const a=curve(i,z),b=curve(i+1,z)
        m.quad(base(i),base(i+1),b,a,ink,T.ashlar)
        m.quad(a,b,curve(i+1,.067),curve(i,.067),trim,T.seam)
        n.beam(a,b,.058,brass,T.brass,4)
      }
    }else m.box(q(centre,depth*.518),top+1.65,3.028,.171,depth+.321,stone,T.ashlar,u)
    emblem(tile,wall,hall.style,centre,z,h,.818)
  }
  for(const sign of sides){
    const x=mid+sign*(dw*.5+.114),px=mid+sign*w*.417
    m.box(q(x,.113),y+.013,.196,2.641,.237,trim,T.ashlar,u)
    n.panel(q(x,.242),u,y+.149,.086,2.297,brass,T.screen,1,15)
    n.box(q(px,.488*d),edge-.058,.163,.119,d*.791,light,T.light,u)
    const beam=(t,h,a,H)=>n.beam(at(q(px,t*d),edge+h),at(q(px,a*d),edge+H),.054,brass,T.brass,4)
    beam(.05,.021,.929,.48)
    beam(.069,.481,.887,.013)
  }
  // The existing covered drop-off controls the position of the canopy.
  // A long, low fascia leaves the first upper lights fully clear.
  m.box(q(mid,d*.5),edge+.044,w,.314,d,stone,T.ashlar,u,true)
  m.box(q(mid,d-.051),edge,w+.123,.983,.169,ink,T.enamel,u,true)
  const width=Math.min(w-.577,Math.max(2.28,name.length*.363))
  tile.label(q(mid,d+.054),u,edge+.166,width,.659,name,ink,flip,{ink:light,rtl:true})
  for(const b of [edge+.055,edge+.859])n.panel(q(mid,d+.062),u,b,w-.024,.051,brass,T.brass)
  const span=(w-width)*.5
  if(span>.413)for(const sign of sides)n.panel(q(mid+sign*(w-span)*.5,d+.066),u,edge+.153,span-.094,.651,accent,T.screen,Math.ceil(span/.231),3)
  if(id==='ateliers'||id==='children'){
    for(let i=0;i<11;i++)n.panel(q(mid+w*(i-5)/11,d+.068),u,edge+.918,w/11-.017,.122,enamel[i%5],T.enamel)
  }else m.box(q(mid,d*.5),edge+.968,w+.171,.145,d+.088,scale(trim,1.14),T.ashlar,u)
}
