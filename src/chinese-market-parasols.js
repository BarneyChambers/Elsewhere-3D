import {add,at,basis,dir,hash,scale,TAU} from './geo.js'
import {T} from './surfaces.js'

const bamboo=0xb17b45,gold=0xdba854,silk=0xf6dfa9,steel=0x324448
const papers=[0xae3823,0xc75832,0x246858,0xe2b765,0xc05330,0x33696a]

// Paint on the actual flat middle sheet between two bamboo ribs. The
// shape is repeated on the underside visible to a seated customer.
function plum(n,q,y,ink,flower){
  for(const face of [-1,1]){
    const pt=(r,z)=>at(q(r*Math.cos(Math.PI/18),z),y+3.342-.519*(r-.343)/1.517+.009*face)
    n.quad(pt(.637,-.046),pt(.637,-.021),pt(1.389,.068),pt(1.412,.056),ink,T.cloth)
    n.tri(pt(1.021,.012),pt(1.118,-.024),pt(1.187,-.137),ink,T.cloth)
    for(let i=0;i<5;i++){
      const a=i*TAU/5,tip=(t,w)=>pt(1.444+Math.cos(a+t)*w,.038+Math.sin(a+t)*w)
      n.quad(tip(0,.019),tip(-.544,.105),tip(0,.149),tip(.544,.105),flower,T.cloth)
    }
    n.quad(pt(1.42,.012),pt(1.426,.065),pt(1.466,.061),pt(1.468,.015),gold,T.cloth)
  }
}

function gore(m,p,y,k,next,w,d){
  const edge=(r,h)=>at(add(p,k,r),y+h)
  const sheet=(r,h,s,t,ink)=>m.quad(edge(r,h),at(add(p,next,r),y+h),
    at(add(p,next,s),y+t),edge(s,t),ink,T.cloth,w,d)
  return {edge,sheet}
}

function oilPaper(tile,p,y,angle,seed){
  const m=tile.base,n=tile.near,c=papers[seed%papers.length]
  const print=seed%papers.length===3?0xaa3826:silk
  for(let i=0;i<18;i++){
    const a=angle+TAU*i/18,k=dir(a),next=dir(a+TAU/18)
    const {edge,sheet}=gore(m,p,y,k,next,.41,.7)
    const tone=scale(c,i%2?1.036:.968)
    sheet(.077,3.408,.343,3.342,scale(tone,.671))
    sheet(.343,3.342,1.86,2.823,tone)
    sheet(1.86,2.823,2.033,2.697,scale(tone,.881))
    sheet(2.033,2.697,2.199,2.529,tone)
    sheet(2.199,2.529,2.313,2.437,scale(tone,.688))
    n.beam(edge(.037,3.398),edge(.343,3.319),.018,bamboo,T.wood,3)
    n.beam(edge(.343,3.319),edge(1.86,2.799),.018,bamboo,T.wood,3)
    n.beam(edge(1.86,2.799),edge(2.309,2.408),.019,bamboo,T.wood,3,.015)
    n.beam(edge(.047,2.396),edge(1.179,3.031),.019,bamboo,T.wood,3)
    if((i+seed)%3===0)plum(n,basis(p,dir(a+Math.PI/18)),y,steel,print)
  }
  m.pole(p,y+2.355,.104,.098,gold,T.brass,7,.117)
}

// A small octagonal hood overlaps the vent at the inner ends of the ribs.
// Shorten the hem where the ground rises beside a chair.
function terrace(tile,p,y,angle,c){
  const m=tile.base,n=tile.near
  let depth=.218
  for(let i=0;i<8;i++)depth=Math.max(.084,Math.min(depth,y+2.485-tile.h(add(p,dir(angle+i*TAU/8),2.304))-2.041))
  for(let i=0;i<8;i++){
    const a=angle+i*TAU/8,k=dir(a),next=dir(a+TAU/8)
    const {edge,sheet}=gore(m,p,y,k,next,1.31,1.25)
    sheet(.08,3.395,.766,3.199,c)
    sheet(.766,3.199,.839,3.143,silk)
    sheet(.468,3.072,1.894,2.621,scale(c,i%2?1.068:.931))
    sheet(1.894,2.621,2.044,2.573,silk)
    sheet(2.044,2.573,2.304,2.485,c)
    const bottom=y+2.485-depth
    m.wall(add(p,k,2.304),add(p,next,2.304),bottom,depth,scale(c,.654),T.cloth)
    n.wall(add(p,k,2.315),add(p,next,2.315),bottom+.019,depth-.044,silk,T.screen,9,1)
    n.beam(edge(.048,3.168),edge(2.303,2.453),.026,steel,T.metal,4)
    n.beam(edge(.049,2.41),edge(1.242,2.788),.02,steel,T.metal,4)
    m.beam(edge(.527,3.021),edge(.527,3.272),.019,steel,T.metal,3)
  }
  n.pole(p,y+2.356,.109,.077,steel,T.metal,8,.102)
}

// Leave the original cups, chair rotations and supply point on the outer
// ring. The small tray fits between the mast and the customer's place.
function tea(n,p,u,y){
  const q=basis(p,u),a=q(-.339,0)
  n.box(a,y+.9,.381,.031,.441,0x6b3527,T.wood,u)
  n.pole(a,y+.931,.099,.072,0xebe1c6,T.porcelain,8,.106)
  n.pole(a,y+1.029,.082,.106,0xe7e7d2,T.porcelain,8,.061)
  n.pole(a,y+1.109,.023,.071,0x34536b,T.porcelain,8,.048)
  n.pole(a,y+1.129,.031,.021,0x365874,T.porcelain,5,.014)
  n.beam(at(q(-.339,.064),y+1.002),at(q(-.339,.183),y+1.119),.035,0xe7e7d2,T.porcelain,6,.018)
  n.beam(at(q(-.339,-.073),y+.987),at(q(-.339,-.159),y+1.021),.013,0x365874,T.porcelain,4)
  n.beam(at(q(-.339,-.159),y+1.021),at(q(-.339,-.047),y+1.099),.013,0x365874,T.porcelain,4)
}

export function teaParasol(tile,p,u,y,c,id,city){
  const seed=hash(id,tile.seed)>>>0,angle=Math.atan2(u[1],u[0])
  if(city.chinese==='avenue')terrace(tile,p,y,angle,c)
  else oilPaper(tile,p,y,angle,seed)
  tea(tile.near,p,u,y)
}
