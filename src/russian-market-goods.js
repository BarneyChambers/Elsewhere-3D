import {at,basis,scale} from './geo.js'
import {T} from './surfaces.js'

const gold=0xe9b145,brass=0xb87924,steel=0xb9c3bc,black=0x262825
const cream=0xffe8c5,blue=0x234779,red=0xbc3a22,oak=0xb5713f,sides=[-1,1]

function coffee(n,q,u,h,c,size){
  // A brass samovar with a ceramic lid, dark grips and a front tap.
  const a=q(-.618,-.956),s=.593+size[0]*.52
  const ring=(y,d,r,top,paint,t=T.brass)=>n.pole(a,h+y*s,d*s,r,paint,t,10,top)
  const pt=(x,z,y)=>at(q(x-.618,z-.956),h+y*s)
  const rod=(a,b,r,paint)=>n.beam(a,b,r,paint,T.metal,5)
  ring(0,.092,.182,.166,brass)
  ring(.087,.162,.131,.089,black,T.metal)
  ring(.237,.149,.122,.219,gold)
  ring(.383,.285,.219,.234,brass)
  ring(.663,.138,.235,.162,gold)
  ring(.796,.054,.191,.19,black,T.enamel)
  ring(.844,.085,.169,.083,cream,T.porcelain)
  ring(.923,.076,.033,.061,blue,T.porcelain)
  for(const side of sides){
    for(const y of [.46,.74])rod(pt(.17*side,0,y),pt(.327*side,0,y),.019,gold)
    rod(pt(.326*side,0,.445),pt(.326*side,0,.754),.032,black)
  }
  rod(pt(0,-.203,.429),pt(0,-.338,.429),.028,gold)
  rod(pt(0,-.322,.359),pt(0,-.322,.53),.024,brass)
  rod(pt(-.063,-.322,.529),pt(.063,-.322,.529),.019,black)

  n.box(q(.521,-1.081),h,1.115,.031,.411,steel,T.metal,u)
  for(let j=0;j<3;j++){
    const x=.131+j*.385,z=-1.092,k=q(x,z),l=.073+size[j+1]*.214,b=h+.031
    const paint=j===1?red:blue
    n.pole(k,b,.019,.142,cream,T.porcelain,8,.147)
    n.pole(k,b+.015,l,.059,cream,T.porcelain,8,.093)
    n.pole(k,b+l*.517,.026,.082,paint,T.enamel,8,.084)
    n.pole(k,b+l+.012,.009,.081,0x421e10,T.solid,8)
    const grip=y=>at(q(x+.133,z),b+y*l)
    n.beam(at(q(x+.066,z),b+.341*l),grip(.32),.012,paint,T.porcelain,4)
    n.beam(grip(.298),grip(.936),.012,paint,T.porcelain,4)
    n.beam(grip(.924),at(q(x+.08,z),b+.947*l),.012,paint,T.porcelain,4)
  }
  for(const side of sides){
    const tin=q(side*1.404,-.967),height=.14+size[4]*(side===1?.645:.402)
    n.pole(tin,h,height,.149,side===1?red:scale(c,.619),T.enamel,9)
    const band=h+height*.233
    n.pole(tin,band,.094,.152,cream,T.enamel,9,.152,false)
    const bean=(x,y)=>at(q(1.404*side+x,-1.122),band+.047+y)
    for(const j of sides)n.quad(bean(.013+j*.004,.036),bean(.011+j*.027,.014),
      bean(-.011+j*.027,-.014),bean(-.013+j*.004,-.036),0x552409)
    n.pole(tin,h+height-.005,.032,.155,gold,T.brass,9)
  }
}

function hardware(n,q,u,h,c,size){
  const bar=(x,z,y,w,d,t,paint,skin=T.metal)=>n.box(q(x,z),h+y,w,d,t,paint,skin,u)
  const pt=(x,y,z=-.946)=>at(q(x,z),h+y)
  const beam=(a,b,r,paint,t=T.metal)=>n.beam(a,b,r,paint,t,5)
  // Red enamel toolbox and two over-centre catches.
  const box=.097+size[0]*.367
  bar(-.758,-.996,0,.806,box,.484,red,T.enamel)
  bar(-.758,-.996,box-.008,.829,.074,.503,0xd3532d,T.enamel)
  for(const side of sides){
    bar(-.758+side*.237,-1.248,box-.061,.064,.111,.021,steel)
    bar(-.758+side*.139,-.996,box+.059,.038,.106,.048,black)
  }
  bar(-.758,-.996,box+.148,.312,.038,.047,black)
  // Front and rear slats hold the tools upright on their shafts.
  bar(.716,-.927,0,1.312,.067,.347,oak,T.wood)
  for(const x of [.118,1.315])bar(x,-.927,.061,.066,.212,.243,oak,T.wood)
  for(const z of [-.858,-1.008])bar(.716,z,.172,1.312,.076,.043,oak,T.wood)
  for(let j=0;j<2;j++){
    const x=.317+j*.37,y=.304+size[j+1]*.52
    beam(pt(x,.049),pt(x,y),.039,j?oak:0xce9952,T.wood)
    bar(x,-.946,y-.044,.261,.099,.093,j?black:steel)
    bar(x-.125,-.946,y-.056,.063,.121,.102,j?steel:black)
  }
  const blade=.305+size[3]*.554
  n.quad(pt(.964,.06),pt(1.064,.06),pt(1.199,blade),pt(.964,blade),steel,T.metal)
  for(let j=0;j<8;j++){
    const y=.067+(blade-.071)*j/8
    n.tri(pt(.964,y),pt(.931,y+.016),pt(.964,y+.039),steel,T.metal)
  }
  bar(1.082,-.946,blade-.01,.261,.131,.071,red,T.enamel)
  n.panel(q(1.082,-.984),u,h+blade+.023,.165,.058,black)
  for(const side of sides){
    const a=q(1.589*side,-.989),height=side===1?.181:.107+size[4]*.463
    n.pole(a,h,height,.147,side===1?black:c,T.enamel,8)
    n.pole(a,h+height-.009,.026,.151,steel,T.metal,8)
    n.pole(a,h+.032,.079,.151,cream,T.enamel,8,.151,false)
    const drop=(x,y)=>pt(1.589*side+x,y+.071,-1.144)
    n.quad(drop(-.028,-.009),drop(0,.032),drop(.028,-.009),drop(0,-.03),side===1?red:blue)
  }
}

// The shared hardware and coffee displays each use five height draws.
// Consume the same stream so adjacent bunting keeps its colour sequence.
export function russianGoods(tile,node,h,r,c){
  const {p,u,seller}=node
  if(seller!=='coffee'&&seller!=='hardware')return false
  const draw=seller==='coffee'?coffee:hardware
  draw(tile.near,basis(p,u),u,h,c,Array.from({length:5},()=>r(.22,.433)))
  return true
}
