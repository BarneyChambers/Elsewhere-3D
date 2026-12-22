import {random,scale,TAU} from '../geo.js'
import {T} from '../mesh.js'
import {framedPrint,lettering} from '../interior-art.js'
import {campusMat} from './campus-layout.js'
import {careBay} from './care-bays.js'

const chalk=0xf3ead3,iron=0x293945,brass=0xd49a37,oat=0xb97b45,walnut=0x6e3f25
const navy=0x162a45,blue=0x2775af,gold=0xe0a42f,rust=0xce502a,jade=0x27796c
const pigments=[blue,rust,gold,jade,0xa33e65]
const rugs={observatory:0x254467,ateliers:0xb38559,conservatoire:0x853d34,botanical:0x426e57,
  children:0x5a94a4,emergency:0x536976}

function workMat(g,id){
  const {w,d}=campusMat(id),{flat,inset}=g
  const z=2.217,field=rugs[id]
  // Adjacent cloth and binding share an edge, with no overlapping
  // coplanar rectangles to flicker at the far end of a classroom.
  const border=id==='emergency'?gold:0xe2c180
  flat(0,z,.008,w-.115,d-.115,field,T.cloth,0,w*.69,d*.69)
  for(const s of [-1,1]){
    flat(s*(w/2-.02875),z,.008,.0575,d,border)
    flat(0,z+s*(d/2-.02875),.008,w-.115,.0575,border)
  }
  if(id==='children'){
    for(let i=-3;i<=3;i++)for(let j=-2;j<=2;j++)
      flat(i*.779,z+j*.946,.011,.759,.928,[0x4b9c9a,0xeeba5c,0x5292b8,0xe68354][(i+j*3+12)%4])
  }else if(id==='ateliers'){
    for(let i=0;i<32;i++)inset(2.99*Math.cos(i*3.423),z+1.81*Math.sin(i*1.74),.011,.009+(i%5)*.011,pigments[i%5],T.solid)
  }else if(id==='emergency'){
    for(const side of [-1,1])for(let j=0;j<12;j++)
      flat(side*(w/2-.151),z+(j-5.5)*.397,.011,.067,.248,chalk)
  }
  if(id!=='children')contact(g,id,2.421,id==='emergency'?1.27:1.91,1.084)
}

// The mat covers the floor's ordinary contact shading. Fade the new
// contact patch back into the coloured fabric before the binding.
function contact({m,pt},id,z,w,d){
  const colour=rugs[id],n=[0,1,0]
  const first=m.vertex(pt(0,z,.015),n,0,0,T.cloth,scale(colour,.48))
  for(let i=0;i<=20;i++){
    const a=i*TAU/20,x=w*.5*Math.cos(a),b=d*.5*Math.sin(a)
    const k=m.vertex(pt(x,z+b,.015),n,x,b,T.cloth,colour)
    if(i)m.indices.push(first,k,k-1)
  }
}

// The cabinet can be approached from both sides. Plinth, drawers, worktop
// and the sample on top all live inside the same collision rectangle.
function cabinet({box,face},w,d,h,tone){
  box(0,0,0,w-.104,.097,d-.139,iron)
  box(0,-.02,.094,w-.051,h-.14,d-.091,tone,T.wood)
  for(let j=0;j<3;j++){
    const b=.119+j*(h-.175)/3
    face(0,d/2-.061,b,w-.099,(h-.196)/3,scale(tone,j%2?1.12:1),T.wood)
    box(0,d/2-.039,b+.091,w*.29,.029,.048,brass,T.brass)
  }
  box(0,0,h-.065,w,.065,d,scale(tone,1.32),T.wood)
}

function starChart(g){
  const {box,face,disc,m,pt,q,u,y}=g
  box(0,-.22,.546,5.57,1.934,.135,iron,T.metal)
  face(0,-.15,.611,5.46,1.796,navy)
  for(let j=-1;j<=1;j++){
    const x=j*1.808
    box(x,.001,0,1.802,.654,.721,0x384b63,T.enamel)
    face(x,.364,.104,1.713,.463,navy)
    box(x,.374,.497,.386,.038,.036,brass,T.brass)
    box(x,.007,.65,1.802,.068,.758,oat,T.wood)
  }
  for(const x of [-2.738,-1.104,1.104,2.738])box(x,-.126,.634,.037,1.805,.067,brass,T.brass)
  for(let i=1;i<82;i++){
    const x=2.64*Math.sin(i*1.757),b=1.518+.742*Math.sin(i*2.734)
    disc(x,-.144,b,i%5?.008:.015,chalk,T.solid,5)
  }
  // Flat diagrams are printed strokes. Only the instruments on either
  // side of the student use three-dimensional rings.
  function line(x,b,X,B,w,c){
    const l=w/Math.hypot(X-x,B-b),dx=(B-b)*l,db=(x-X)*l
    m.quad(pt(x+dx,-.137,b+db),pt(X+dx,-.137,B+db),
      pt(X-dx,-.137,B-db),pt(x-dx,-.137,b-db),c)
  }
  for(let k=0;k<4;k++){
    const r=.276+k*.219
    for(let j=0;j<32;j++){
      const orbit=a=>[r*Math.cos(a),1.505+r*.646*Math.sin(a)]
      line(...orbit(j*TAU/32),...orbit((j+1)*TAU/32),.006,0x95b2bb)
    }
    const a=k*1.693+.226
    disc(r*Math.cos(a),-.128,1.505+r*.646*Math.sin(a),.043+.009*k,[gold,rust,blue,jade][k])
  }
  disc(0,-.126,1.505,.159,gold,T.solid,21)
  disc(-.021,-.12,1.527,.126,0xffdf81,T.solid,20)
  lettering(m,q(0,-.121),u,y+2.192,1.41,.165,'ORBITS')
  for(const [x,stars] of [[-1.918,[[-.641,.16],[-.4,.284],[-.23,.211],[.014,.168],[.083,-.187],[.501,-.226],[.641,.115],[.014,.168]]],
    [1.918,[[-.647,.111],[-.347,-.223],[.05,.048],[.315,-.28],[.64,.287]]]]){
    for(const [j,[a,b]] of stars.entries()){
      if(j)line(x+stars[j-1][0],1.68+stars[j-1][1],x+a,1.68+b,.011,0x93bbd4)
      disc(x+a,-.121,1.68+b,.037,chalk,T.solid,8)
    }
    for(let j=0;j<5;j++){
      const a=x+(j-2)*.261
      disc(a,-.123,1.036,.097,chalk,T.solid,12)
      if(j!==2)disc(a+(j<2?.042:-.042)*(3-Math.abs(j-2)),-.116,1.036,.098,navy,T.solid,12)
    }
  }
}

function planet({pole},x,z,b,r,color){
  for(let i=-3;i<3;i++){
    const h=t=>r*Math.sin(t*TAU/12),width=t=>r*Math.cos(t*TAU/12)
    pole(x,z,b+h(i),h(i+1)-h(i),width(i),color,T.solid,10,width(i+1),false)
  }
}

function astronomy(g,left){
  const {rod,pole}=g
  cabinet(g,1.298,.879,.862,walnut)
  pole(0,0,.862,.054,.324,iron,T.metal,12,.27)
  pole(0,0,.916,.304,.061,brass,T.brass,8,.037)
  if(left){
    planet(g,0,0,1.376,.186,blue)
    for(let i=0;i<3;i++){
      const path=t=>{
        const x=(.39+.035*i)*Math.cos(t),r=.39*Math.sin(t),a=.23+i*1.09
        return [x*Math.cos(.46)-r*Math.cos(a)*Math.sin(.46),r*Math.sin(a),
          1.376+r*Math.cos(a)*Math.cos(.46)+x*Math.sin(.46)]
      }
      for(let j=0;j<22;j++)
        rod(...path(j*TAU/22),...path((j+1)*TAU/22),.015,brass,T.brass,4)
    }
  }else{
    pole(0,0,1.134,.361,.026,iron,T.metal,5)
    planet(g,0,0,1.506,.18,gold)
    for(const [i,[x,z]] of [[-.466,0],[.47,.17],[.216,-.266],[-.176,.346]].entries()){
      const h=1.003+.043*i,b=1.328+.127*(i%3)
      rod(0,0,h,x,z,h,.016,brass,T.brass,5)
      rod(x,z,h,x,z,b,.012,iron,T.metal,4)
      planet(g,x,z,b,i===0?.112:.073,pigments[i])
    }
  }
}

function gallery(g){
  const {box,face,disc,q,u,m,y,f}=g
  box(0,-.198,.228,5.606,2.192,.095,0xe4d9bd,T.plaster)
  for(const x of [-2.748,-.903,.903,2.748]){
    box(x,-.146,.011,.064,2.466,.092,oat,T.wood)
    box(x,0,0,.117,.089,.735,iron,T.metal)
  }
  for(const h of [.653,2.39])box(0,-.057,h,5.58,.077,.447,oat,T.wood)
  for(const side of [-1,1]){
    const x=side*1.823
    box(x,-.106,.854,1.527,1.378,.079,walnut,T.wood)
    face(x,-.063,.899,1.442,1.284,chalk)
    framedPrint(m,q(x,-.056),u,y+.964,1.307,1.16,{ink:side<0?jade:navy,spot:side<0?gold:rust},
      random(f.variant+13),side<0?'garden':'traveller')
  }
  box(0,-.111,.819,1.38,1.458,.081,walnut,T.wood)
  face(0,-.066,.859,1.294,1.38,chalk)
  for(let i=0;i<7;i++)for(let j=0;j<4;j++){
    const x=(i-3)*.165
    face(x,-.06,1.005+j*.274,.158,.264,scale(pigments[(i+f.variant)%5],.72+j*.177))
  }
  for(let i=0;i<17;i++)disc((i-8)*.297,.171,2.426,.037,pigments[i%5],T.solid,8)
}

function artBench(g,left){
  const {pole,rod,box}=g
  cabinet(g,1.283,.898,.852,oat)
  if(left){
    // A still life in earthenware, enamel and fruit.
    for(const [x,z,r,h,c] of [[-.282,-.09,.202,.229,0x297c8c],[.169,-.142,.116,.296,rust]]){
      pole(x,z,.852,h,r*.68,c,T.enamel,12,r)
      pole(x,z,.852+h,h*.69,r,c,T.enamel,12,r*.42)
      pole(x,z,.852+h*1.69,h*.45,r*.42,c,T.enamel,12,r*.52)
    }
    pole(.217,.207,.85,.068,.165,chalk,T.enamel,10,.198)
    for(let j=0;j<3;j++)planet(g,.217+(j-1)*.108,.224,.963+(j%2)*.073,.079,j===1?rust:gold)
  }else{
    for(let i=0;i<5;i++)for(let j=0;j<2;j++){
      const x=(i-2)*.142-.195,z=.194-j*.188
      pole(x,z,.852,.162,.064,pigments[(i+j)%5],T.enamel,7)
      pole(x,z,1.013,.026,.068,chalk,T.enamel,7)
    }
    pole(.404,0,.852,.248,.108,jade,T.enamel,8,.14)
    for(let j=0;j<8;j++){
      const x=.404+.189*Math.cos(j*2.53),z=.198*Math.sin(j*2.53),b=1.292+(j%3)*.08
      rod(.404,0,.897,x,z,b,.014,walnut,T.wood,4)
      box(x,z,b,.042,.08,.022,pigments[j%5])
    }
  }
}

function pianoWall({box,face,pole,f}){
  box(0,-.261,.131,5.594,2.337,.158,walnut,T.wood)
  for(const s of [-1,1]){
    box(s*2.667,0,0,.226,.218,.774,walnut,T.wood)
    box(s*2.092,-.125,.315,1.198,1.987,.187,f.variant%2?0x324539:0x742931,T.cloth)
    for(let i=0;i<8;i++)box(s*(1.522+i*.167),-.021,.33,.074,1.973,.088,oat,T.wood)
  }
  face(0,-.179,.252,2.813,2.062,0x342225)
  for(let i=-7;i<=7;i++){
    const x=i*.18,h=2.337-Math.abs(i)*.119
    pole(x,-.047,.476,h-.476,.078,0xb2aea1,T.metal,9)
    pole(x,-.047,h-.085,.055,.086,brass,T.brass,9)
    face(x,.035,.749,.097,.128,iron)
  }
  for(const h of [.169,.436,2.386])box(0,-.071,h,5.62,.093,.482,walnut,T.wood)
  box(0,.182,.439,5.505,.072,.089,brass,T.brass)
}

function cello({box,rod,pole,disc}){
  box(0,0,0,.995,.061,.532,iron,T.metal)
  pole(0,0,.057,.352,.022,iron,T.metal)
  rod(0,-.143,.055,0,-.146,.968,.034,iron)
  // Swept ribs narrow at the waist and open again at the shoulders.
  const radii=[.061,.202,.262,.244,.152,.131,.168,.197,.169,.056]
  for(let i=1;i<radii.length;i++){
    const a=radii[i-1],b=radii[i]
    pole(0,0,.278+(i-1)*.092,.092,a,0xac5022,T.wood,12,b,false)
  }
  box(0,.09,.781,.083,.866,.093,0x2d1b1a,T.wood)
  box(0,.247,.513,.151,.057,.069,oat,T.wood)
  box(0,.216,.312,.084,.199,.071,iron)
  for(let i=0;i<4;i++){
    const x=(i-1.5)*.018
    rod(x,.246,.362,x,.291,.557,.0029,chalk,T.metal,3)
    rod(x,.291,.557,x,.134,1.627,.0031,chalk,T.metal,3)
    rod((i%2?.109:-.109),.074,1.497+.048*i,0,.074,1.497+.048*i,.013,iron)
  }
  rod(0,.082,1.558,0,.082,1.744,.053,walnut,T.wood)
  disc(0,.142,1.718,.08,walnut)
  disc(0,.146,1.718,.036,oat)
  for(const side of [-1,1]){
    rod(side*.116,.191,.531,side*.093,.104,.782,.013,0x241517)
    rod(side*.162,-.1,.598,side*.282,.046,.524,.021,iron)
  }
  // The bow rests in a fork on the same stand as the instrument.
  rod(0,-.144,.934,.348,.051,.934,.017,iron)
  rod(.348,.051,.934,.381,.098,.976,.016,iron)
  rod(.461,-.076,.059,.266,.121,1.555,.011,walnut)
  rod(.48,-.058,.059,.283,.125,1.557,.004,chalk)
}

function musicStand({box,rod,pole,face,disc}){
  for(let i=0;i<3;i++)rod(0,0,.353,.409*Math.sin(i*TAU/3),.409*Math.cos(i*TAU/3),.019,.021,iron)
  pole(0,0,.276,.862,.024,iron,T.metal)
  box(0,0,1.098,1.01,.62,.057,iron,T.metal)
  box(0,.068,1.063,1.049,.048,.192,iron,T.metal)
  for(const s of [-1,1]){
    const x=s*.222
    face(x,.033,1.117,.439,.566,chalk)
    for(let j=0;j<3;j++){
      const b=1.204+j*.155
      for(let i=0;i<5;i++)face(x,.038,b+i*.015,.392,.004,iron)
      for(let i=0;i<6;i++){
        const X=x+(i-2.5)*.061,h=b+(i*j+2*i)%5*.015
        disc(X,.041,h,.013,iron,T.solid,6)
        face(X+.01,.043,h,.005,.056,iron)
      }
    }
  }
}

function bench(g,id){
  const {box,f}=g,tone=id==='conservatoire'?0x292322:id==='botanical'?jade:oat
  for(const x of [-.427,.427])for(const z of [-.172,.172])
    box(x,z,.009,.062,.391,.061,walnut,T.wood)
  box(0,0,.295,.946,.101,.391,walnut,T.wood)
  box(0,0,.38,f.w,f.seat-.38,f.d,tone,id==='conservatoire'?T.cloth:T.wood)
}

export function campusFitting(g,id,coarse){
  const {f,box}=g,{campusKit:kit,w,h,d}=f
  const wall=kit==='wall',left=kit==='left'
  if(coarse){
    box(0,0,0,w,wall?h:Math.min(h,.931),wall?.236:d,rugs[id])
    return
  }
  if(f.mat)workMat(g,id)
  if(f.onMat&&id!=='children')contact(g,id,0,w*1.084,d*1.078)
  if(kit==='seat')bench(g,id)
  else if(id==='observatory'){
    if(wall)starChart(g)
    else astronomy(g,left)
  }else if(id==='ateliers'){
    if(wall)gallery(g)
    else artBench(g,left)
  }else if(id==='conservatoire'){
    if(wall)pianoWall(g)
    else if(left)cello(g)
    else musicStand(g)
  }else if(id==='botanical'){
    planting(g,wall,left)
  }else careBay(g,id,wall,left)
}

// Two planes meet along the spine of each leaf. The solid material keeps
// seedlings still indoors and avoids sampling the tree-canopy cutout.
export function seedling({m,pt},x,z,h,size,kind=0){
  for(let i=0;i<8;i++){
    const a=i*2.382+kind,t=i%3,r=size*(.77-.203*t)
    const side=Math.sin(a),dx=Math.cos(a),b=h+size*(.58+.244*t)
    const base=pt(x,z,h),tip=pt(x+dx*r,z+side*r,b)
    const spine=pt(x+dx*r*.58,z+side*r*.58,b-size*.038)
    const c=[0x328353,0x75a636,0x41752c,0x719c47][(i+kind)%4]
    for(const sign of [-1,1]){
      const w=size*sign*.131
      const edge=pt(x+dx*r*.52+side*w,z+side*r*.52-dx*w,b-size*.257)
      m.tri(base,edge,spine,c)
      m.tri(spine,edge,tip,scale(c,1.136))
    }
  }
}

function pot(g,x,z,h,r,index){
  g.pole(x,z,h,r*1.18,r*.743,0xbc6842,T.solid,8,r)
  g.pole(x,z,h+r*1.07,r*.176,r*1.083,0xd99457,T.solid,8)
  g.pole(x,z,h+r*1.239,.011,r*.968,0x503920,T.solid,8)
  seedling(g,x,z,h+r*1.236,r*2.484,index)
}

function planting(g,wall,left){
  const {box,pole,rod}=g,green=0x246259
  if(wall){
    for(let i=-1;i<=1;i++){
      const x=i*2.698
      box(x,0,0,.094,2.488,.134,green,T.metal)
      box(x,0,0,.153,.088,.761,green,T.metal)
    }
    for(const b of [.454,1.321,2.42]){
      box(0,0,b,5.6,.065,.758,oat,T.wood)
      if(b>.5)box(0,.074,b-.037,5.238,.036,.133,0xffefcf,T.light)
    }
    // Vary spacing and foliage across the two growing tiers.
    for(let i=0;i<2;i++)for(let j=-4;j<=4;j++){
      if(!j)continue
      const x=j*.651-.224*Math.sign(j),z=(j%2===0?.036:-.053)
      const r=.138+.017*((j+5*i+4)%3)
      pot(g,x,z,.518+i*.867,r,(j+4+i)%4)
    }
    for(const side of [-1,1]){
      const x=side*1.678
      for(const s of [-1,1])rod(x+s*.154,.124,2.181,x,.124,2.431,.009,iron,T.metal,4)
      pole(x,.13,2.053,.139,.092,green,T.enamel,8,.172)
      for(let j=-1;j<=1;j++){
        const X=x+.143*j
        rod(x,.104,2.146,X,.195,1.984,.013,jade,T.metal,4)
        seedling(g,X,.195,1.927,.19,j+1)
      }
    }
  }else{
    cabinet(g,1.276,.882,.834,walnut)
    if(left){
      pot(g,-.302,-.074,.834,.162,2)
      pole(.212,0,.834,.364,.157,green,T.enamel,11,.175)
      rod(.337,.041,.943,.584,.02,1.359,.061,green,T.enamel,7,.032)
      rod(.568,.02,1.337,.611,.02,1.395,.037,brass,T.brass,7,.054,true)
      for(let i=0;i<11;i++){
        const p=a=>[.212+.197*Math.cos(a),0,1.121+.24*Math.sin(a)]
        rod(...p(i*Math.PI/11),...p((i+1)*Math.PI/11),.019,green,T.enamel,4)
      }
    }else{
      for(const s of [-1,1])box(s*.421,-.246,.834,.042,.972,.045,green,T.metal)
      for(let j=0;j<4;j++)box(0,-.231,.978+.237*j,1.061,.044,.046,oat,T.wood)
      for(const s of [-1,1]){
        const x=.303*s
        pot(g,x,0,.834,.166,s+1)
        rod(x,0,1.033,x,-.174,1.691,.016,green,T.solid,4)
        seedling(g,x,-.11,1.323,.29,s+2)
        seedling(g,x,-.156,1.566,.252,s+1)
      }
    }
  }
}
