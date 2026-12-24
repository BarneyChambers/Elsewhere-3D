import {add,at,basis,dir,dist,hash,normal,random,scale,TAU} from './geo.js'
import {T} from './mesh.js'

const sides=[-1,1]
const brass=0xb39455,iron=0x313532

// The atlas supplies the tangent. Its positive normal looks back along
// the path at the pump and in towards the centre from either oak.
export function greenFixture(tile,f){
  const {kind,u}=f.shire||{}
  if(kind!=='pump'&&kind!=='seat')return false
  const p=f.p[0]
  if(tile.owns(p)){
    const r=random(hash(f.id,tile.seed))
    if(kind==='pump')villagePump(tile,p,u,r)
    else memorialSeat(tile,p,u,r,f.id)
  }
  return true
}

function octagon(q,x,z,w,d,cut){
  return [q(x-w+cut,z-d),q(x+w-cut,z-d),q(x+w,z-d+cut),q(x+w,z+d-cut),
    q(x+w-cut,z+d),q(x-w+cut,z+d),q(x-w,z+d-cut),q(x-w,z-d+cut)]
}

// Rolled rim, hollow basin and a water stain on the inside of the bowl.
// The old pump is signed non-potable. It is deliberately not a water tap.
function trough(tile,q,u,y,stone){
  const m=tile.base,n=tile.near
  const ring=d=>octagon(q,0,.332,.505+d,.378+d,.113+d*.5)
  const base=ring(-.053),outer=ring(-.014),lip=ring(.012),inner=ring(-.098)
  const face=(a,h,b,k,colour,skin)=>{
    for(let i=0;i<8;i++){
      const j=(i+1)%8
      m.quad(at(a[i],y+h),at(a[j],y+h),at(b[j],y+k),at(b[i],y+k),
        colour,skin,dist(a[i],a[j]),Math.hypot(k-h,dist(a[i],b[i])))
    }
  }
  face(base,0,outer,.081,scale(stone,.72),T.dressedStone)
  face(outer,.081,outer,.362,stone,T.dressedStone)
  face(outer,.362,lip,.396,scale(stone,.81),T.dressedStone)
  face(lip,.396,lip,.452,stone,T.dressedStone)
  face(lip,.452,inner,.452,scale(stone,1.127),T.stone)
  face(inner,.452,inner,.391,scale(stone,.84),T.dressedStone)
  face(inner,.391,inner,.266,0x625f42,T.stone)
  m.poly(inner,y+.311,0x506458,T.pool)
  // An overflow through the front cheek. The sign shares one atlas
  // entry across the village and remains readable from the gravel walk.
  const pin=(x,z,h)=>at(q(x,z),y+h)
  n.beam(pin(.297,.687,.302),pin(.297,.719,.302),.036,0x7a6c4e,T.brass,10,.036,true)
  n.beam(pin(.297,.718,.302),pin(.297,.721,.302),.023,0x221f18,T.solid,9,.023,true)
  m.box(q(0,.705),y+.156,.483,.124,.024,0xd1c6a3,T.dressedStone,u)
  tile.label(q(0,.721),u,y+.169,.452,.098,'NOT DRINKING WATER',0x244053,1,{ink:0xf3ebcc})
  for(const side of sides)n.beam(pin(side*.23,.718,.218),pin(side*.23,.724,.218),.006,iron,T.metal,6,.006,true)
  tile.obstacle(q(0,.332),u,.985,.742,y,.452)
}

// Cast shaft with a beaded collar, raised flutes, brass spout, yoke and
// a swept lever. The lever lies beside the cistern, clear of its lip.
function villagePump(tile,p,u,r){
  const q=basis(p,u),m=tile.base,n=tile.near
  const stone=r.pick([0xb7aa92,0xafa182,0xbbae94,0xb9a37f])
  const paint=r.pick([0x203d32,0x263d36,0x313e3d,0x253731,0x58332a])
  const trim=scale(paint,1.31),pedestal=octagon(q,0,0,.648,.827,.147)
  const samples=pedestal.map(k=>tile.h(k)),ground=Math.min(...samples)-.137
  const y=Math.max(tile.h(p),...samples)+.079
  for(let i=0;i<8;i++){
    const a=pedestal[i],b=pedestal[(i+1)%8]
    m.wall(a,b,ground,y-ground,stone,T.limestone)
  }
  m.poly(pedestal,y,stone,T.dressedStone,[],1,u)
  tile.obstacle(p,u,1.252,1.591,ground,y-ground)
  trough(tile,q,u,y,stone)

  const z=-.363,post=q(0,z),point=(x,d,h)=>at(q(x,z+d),y+h)
  const mould=(h,k,a,b,c=paint,material=T.metal)=>m.pole(post,y+h,k-h,a,c,material,16,b,false)
  const cuff=(h,r,d=.016)=>n.pole(post,y+h,d,r,brass,T.brass,16,r,true)
  mould(0,.059,.227,.227,iron)
  mould(.059,.105,.227,.157,trim)
  mould(.105,.25,.157,.157)
  mould(.25,.322,.157,.124,trim)
  mould(.322,.369,.124,.133)
  mould(.369,.406,.133,.111,trim)
  mould(.406,1.061,.111,.103)
  mould(1.061,1.102,.103,.144,trim)
  mould(1.102,1.289,.144,.144)
  mould(1.289,1.324,.144,.172,trim)
  mould(1.324,1.386,.172,.142)
  mould(1.386,1.57,.142,.142)
  mould(1.57,1.622,.142,.179,trim)
  mould(1.622,1.665,.179,.179)
  mould(1.665,1.752,.179,.103,trim)
  mould(1.752,1.78,.103,.041)
  mould(1.78,1.836,.041,.068,trim)
  m.pole(post,y+1.836,.055,.068,paint,T.metal,16,.009)
  for(const [h,radius] of [[.111,.163],[.342,.139],[1.311,.174],[1.634,.184],[1.777,.065]])cuff(h,radius)
  for(let i=0;i<12;i++){
    const v=dir(TAU*i/12)
    n.beam(at(add(post,v,.108),y+.39),at(add(post,v,.101),y+1.082),.013,trim,T.metal,5,.011)
    if(!(i%3))n.pole(add(post,v,.193),y+.052,.033,.022,iron,T.metal,6)
  }
  const pipe=(a,b,rad,tip,c=paint)=>m.beam(point(...a),point(...b),rad,c,T.metal,12,tip,true)
  pipe([0,.127,1.19],[0,.213,1.19],.108,.076,trim)
  pipe([0,.207,1.19],[0,.56,1.154],.074,.05)
  pipe([0,.539,1.154],[0,.617,1.13],.057,.053)
  pipe([0,.604,1.139],[0,.665,1.057],.057,.053)
  pipe([0,.66,1.079],[0,.66,1.001],.053,.061)
  n.beam(point(0,.213,1.19),point(0,.247,1.186),.079,brass,T.brass,12,.079,true)
  n.pole(q(0,z+.66),y+.969,.044,.067,brass,T.brass,12,.061,true)
  n.pole(q(0,z+.66),y+.966,.004,.046,0x171a14,T.solid,12)
  m.beam(point(0,.091,.969),point(0,.424,1.137),.027,trim,T.metal,6,.029)
  // Brass pivot rivet on a splayed pair of links. The oak grip and
  // counterweight read separately from the dark castings in silhouette.
  const hand=r()<.5?-1:1
  const joint=(a,h,d=0)=>point(hand*a,d,h)
  m.box(q(hand*.165,z),y+1.39,.144,.154,.108,paint,T.metal,u,true)
  m.beam(joint(.197,1.477,-.126),joint(.197,1.477,.126),.047,brass,T.brass,10,.047,true)
  for(const d of [-.077,.077])m.beam(joint(.196,1.477,d),joint(.366,1.364),.036,trim,T.metal,6,.039)
  const curve=[[.34,1.38],[.465,1.227],[.54,1.037],[.56,.859],[.546,.728]]
  for(let i=1;i<curve.length;i++)m.beam(joint(...curve[i-1]),joint(...curve[i]),.043,paint,T.metal,7,.041,true)
  m.beam(joint(.546,.762),joint(.51,.498),.049,0x86603a,T.banister,9,.053,true)
  m.beam(joint(.513,.519),joint(.498,.445),.065,iron,T.metal,9,.051,true)
  tile.solid(post,post,y,1.891,null,.163)
  tile.solid(post,q(hand*.544,z),y+.434,1.116,null,.081)
  tile.solid(post,q(0,z+.658),y+.952,.352,null,.074)
  tile.shadows.push([p,.89,1.021,Math.atan2(u[1],u[0])])
}

// A level oak seat, even on sloping turf. End posts continue down to
// separate stone pads instead of balancing the downhill legs in mid-air.
function memorialSeat(tile,p,u,r,id){
  const front=normal(u),q=basis(p,u),m=tile.base,n=tile.near
  const oak=r.pick([0x946f50,0x966943,0x927455,0x976f49,0x896c50])
  const frame=scale(oak,.84),y=tile.h(p)
  const point=(x,z,h)=>at(q(x,z),y+h)
  const bolt=(x,z,h,w=.012)=>n.beam(point(x,z,h),point(x,z+.011,h),w,brass,T.brass,7,w*.8,true)
  let low=y
  // Deep side rails and pegged mortises under the seat.
  for(const side of sides){
    const x=side*.822
    for(const end of sides){
      const z=end*.212,foot=q(x,z),level=Math.min(tile.h(foot),y+.216)
      low=Math.min(low,level)
      m.box(foot,level-.092,.194,.133,.194,0x9e9687,T.dressedStone,u)
      m.box(foot,level+.036,.096,y-level+.406,.096,frame,T.banister,u)
      n.box(foot,level+.034,.106,.071,.106,iron,T.metal,u)
    }
    m.box(q(x,.007),y+.339,.101,.113,.594,oak,T.banister,u,true)
    m.box(q(0,side*.215),y+.354,1.648,.096,.066,frame,T.oakTread,u,true)
    m.beam(point(x,-.203,.411),point(x,-.284,1.039),.071,oak,T.banister,4,.067,true)
    m.box(q(x,-.282),y+1.025,.126,.036,.128,scale(oak,1.12),T.oakTread,u)
    // Swept arm terminates in a rounded handhold on a turned spindle.
    m.pole(q(x,.199),y+.43,.109,.044,frame,T.banister,8,.029)
    m.pole(q(x,.199),y+.539,.08,.029,oak,T.banister,8,.046)
    m.pole(q(x,.199),y+.619,.078,.046,oak,T.banister,8,.039)
    m.box(q(x,.009),y+.666,.518,.055,.136,oak,T.oakTread,front,true)
    m.pole(q(x,.267),y+.666,.055,.068,oak,T.banister,12)
    bolt(x,.303,.391)
    bolt(x,-.169,.561)
    bolt(x,-.196,.927)
    tile.obstacle(q(x,.017),u,.133,.568,y+.492,.229)
  }
  // Six eased slats. Preserve the seated animation's exact 49.2 cm plane.
  for(let i=0;i<6;i++){
    const z=-.189+i*.092
    m.box(q(0,z),y+.45,1.591,.042,.084,scale(oak,r(.91,1.12)),T.oakTread,u,true)
    for(const s of sides)n.pole(q(s*.712,z),y+.492,.003,.007,iron,T.metal,6)
  }
  // Rake the back and cut a shallow camber into the top rail.
  m.box(q(0,-.205),y+.507,1.632,.071,.074,frame,T.oakTread,u,true)
  const bars=r.pick([9,11,13]),pitch=1.548/bars
  for(let i=0;i<bars;i++){
    const x=(i-(bars-1)*.5)*pitch,w=pitch*.332
    const c=scale(oak,r(.9,1.13))
    const slat=(d,z)=>point(x+d*w,-.206-z*.058,.558+.352*z)
    for(const d of [-1,1]){
      const a=slat(d,0),b=slat(d,1)
      m.quad(a,b,point(x+d*w,-.299,.91),point(x+d*w,-.241,.558),frame,T.banister,.038,.358)
    }
    m.quad(slat(-1,0),slat(1,0),slat(1,1),slat(-1,1),c,T.banister,2*w,.36)
    m.quad(point(x-w,-.241,.558),point(x+w,-.241,.558),point(x+w,-.299,.91),
      point(x-w,-.299,.91),c,T.banister,2*w,.36)
  }
  const arch=r(.025,.061)
  for(let i=0;i<8;i++){
    const a=i*.206-.824,b=a+.206
    const top=x=>1.025+arch*(1-(x/.824)**2)
    for(const z of [-.312,-.218])m.quad(point(a,z,.892),point(b,z,.892),
      point(b,z,top(b)),point(a,z,top(a)),oak,T.oakTread,b-a,.142,null,a)
    m.quad(point(a,-.218,top(a)),point(b,-.218,top(b)),point(b,-.312,top(b)),
      point(a,-.312,top(a)),scale(oak,1.14),T.oakTread,b-a,.094,null,a)
  }
  m.box(q(0,-.265),y+.873,1.63,.028,.105,frame,T.oakTread,u,true)
  m.box(q(0,-.208),y+.928,.43,.094,.022,brass,T.brass,u)
  tile.label(q(0,-.19),u,y+.938,.377,.073,'IN LOVING MEMORY',0xad9357,1,{ink:0x34251b})
  for(const s of sides)for(const t of sides)bolt(s*.201,-.194,.974+t*.033,.005)

  tile.obstacle(p,u,1.84,.653,low-.06,y+.552-low)
  tile.obstacle(q(0,-.225),u,1.84,.203,y+.492,.59)
  tile.shadows.push([p,1.32,.61,Math.atan2(u[1],u[0])])
  tile.fixtures.push({id,p,y:y+.492,floor:y,type:'seat',name:'Sit on memorial bench',front,depth:.653,span:.49})
}
