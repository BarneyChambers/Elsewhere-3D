import {at,basis,TAU} from './geo.js'
import {T} from './surfaces.js'

// Enamel case and brass dial. The handle and seal change only after a
// search. All parts stay inside the obstacle even in a narrow hallway.
export function drawGunSafe(m,f,y,visited,coarse){
  const {u,w,d,h}=f,p=basis(f.p,u),front=d/2,empty=visited===2
  const iron=0x1b2225,edge=0x535f60,enamel=0x2d4445,brass=0xc89948,cream=0xf0d291
  const box=(x,z,b,s,a,l,c,t=T.metal)=>m.box(p(x,z),y+b,s,a,l,c,t,u,true)
  const pos=(x,z,r)=>at(p(x,z),y+r)
  const disk=(x,b,z,r,c,n=12)=>m.beam(pos(x,front+z-.015,b),pos(x,front+z,b),r,c,T.metal,n,r,true)
  const face=front-.075
  box(0,-.018,.046,w,h-.06,d-.05,enamel)
  box(0,-.02,.005,w-.047,.068,d-.087,iron)
  box(0,-.02,h-.026,w,.026,d-.04,edge)
  box(0,face+.018,.1,w-.064,h-.18,.037,iron)
  box(0,face+.035,.116,w-.092,h-.212,.023,empty?0x202f30:enamel)
  box(0,face+.047,h-.196,w-.096,.021,.004,brass)
  for(const b of [.148,h-.238]){
    box(w/2-.053,face+.047,b,.064,.078,.042,edge)
    m.pole(p(w/2-.037,face+.047),y+b-.009,.096,.016,brass,T.brass,6)
  }
  const mid=h*.54
  disk(.055,mid,-.017,.083,iron)
  disk(.055,mid,-.009,.069,brass)
  disk(.055,mid,-.004,.045,edge)
  disk(-.13,mid,-.012,.038,brass,8)
  const angle=visited?-1.19:.23
  m.beam(pos(-.13,front-.014,mid),pos(-.13+.095*Math.cos(angle),front-.014,mid+.095*Math.sin(angle)),
    .012,cream,T.brass,6,.014,true)
  if(!visited)box(-.194,face+.05,.196,.044,.123,.006,0xcd4834,T.solid)
  if(coarse)return
  for(let i=0;i<12;i++){
    const a=i*TAU/12
    box(.055+.056*Math.cos(a),front-.007,mid+.056*Math.sin(a)-.005,.007,.01,.004,i%3?iron:cream,T.solid)
  }
  box(.055,front-.002,mid+.011,.007,.03,.004,cream,T.solid)
  for(const x of [-1,1])for(const b of [.08,h-.061])
    disk(x*(w/2-.029),b,-.032,.008,brass,6)
  // Stamped sidearm on the small identification plate.
  box(0,face+.05,.153,.169,.103,.006,brass,T.brass)
  box(.006,face+.055,.211,.119,.017,.005,iron,T.solid)
  box(-.034,face+.055,.179,.026,.039,.005,iron,T.solid)
  box(-.008,face+.055,.198,.021,.012,.005,iron,T.solid)
}
