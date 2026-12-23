import {districtFor} from '../Elsewhere/src/districts.js'
import {add,at,basis,clamp,normal,segDist2} from './geo.js'
import {T} from './surfaces.js'

const iron=0x283737,bronze=0xad8144,blue=0x1c4576,white=0xfff5df,sides=[-1,1]
export const russianStreet=tile=>tile.district?.lang==='ru'

// Use the closest mapped frontage in the sector's survey margin. At a
// corner the same address wins even if the two lots load in reverse order.
export function streetQuarter(tile,p){
  let best=36**2,kind=tile.district.large?'estate':'timber',id
  for(const f of tile.blocks||[]){
    const [x,z,r,b]=f.box
    if(Math.max(x-p[0],0,p[0]-r)**2+Math.max(z-p[1],0,p[1]-b)**2>best)continue
    const local=districtFor(f.tags)
    if(local?.region!=='ru')continue
    for(let i=0,j=f.p.length-1;i<f.p.length;j=i++){
      const d=segDist2(p,f.p[j],f.p[i])
      if(d<best||d===best&&f.id<id){
        id=f.id
        best=d
        kind=local.district
      }
    }
  }
  return kind
}

// Both boards fit their original posts. Route labels are submitted on
// both faces with identical lettering so the atlas shares one cell.
export function russianPlaque(tile,p,u,y,text,place=false){
  const m=tile.base,n=tile.near,v=normal(u),w=place?2.79:clamp(text.length*.123,1.55,3.3)
  const h=place?.78:.461,bottom=y+(place?2.08:2.13),d=place?.075:.034
  const c=place?white:blue,ink=place?0x22272b:white
  m.pole(p,y,place?2.97:2.66,place?.053:.042,iron,T.metal,7)
  m.box(p,bottom,w,h,d*2,place?ink:c,T.enamel,u,true)
  for(const s of sides){
    const q=add(p,v,(d+.009)*s)
    tile.label(q,u,bottom+.023,w-.062,h-.046,text,c,s,{ink},!place)
    for(const a of sides)n.panel(add(q,u,a*(w*.5-.018)),u,bottom+h*.44,.016,.044,0xa3aea4,T.metal)
  }
  for(const z of [bottom-.067,bottom+h+.003])n.pole(p,z,.055,.072,0x747d78,T.metal,6)
}

// The arm caps and cast shoes follow the existing end irons on the
// bench model. On a slope each shoe runs down to its own ground point.
export function benchIron(tile,p,u,y){
  const n=tile.near,q=basis(p,u)
  for(const s of sides){
    const end=(z,h)=>at(q(.886*s,z),y+h)
    n.beam(end(-.216,.768),end(-.149,.808),.033,bronze,T.brass,6)
    n.beam(end(-.161,.808),end(.144,.808),.033,bronze,T.brass,6,.033,true)
    for(const z of [-.282,.182]){
      const a=q(s*.886,z),foot=Math.min(y,tile.h(a))-.032
      n.box(a,foot,.067,y+.073-foot,.086,iron,T.metal,u)
    }
  }
}

// The folded reflector projects along the arm. Its narrow side fits
// above the ground when an impact turns the bracket onto its side.
function reflector(m,p,u,y,paint){
  const q=basis(p,u)
  const rim=(i,h,w,d)=>at(q(w*Math.cos(i*Math.PI/4),d*Math.sin(i*Math.PI/4)),y+h)
  const top=i=>rim(i,.301,.074,.074),lip=i=>rim(i,.13,.303,.181),base=i=>rim(i,.092,.303,.181)
  for(let i=0;i<8;i++){
    m.quad(lip(i),top(i),top(i+1),lip(i+1),paint,T.enamel)
    m.quad(base(i),lip(i),lip(i+1),base(i+1),white,T.enamel)
    m.tri(at(p,y+.092),base(i),base(i+1),white,T.solid)
  }
}

// All fittings are inside the original breakable post's captured ranges.
// The lens and the night halo share the same projection from the column.
export function russianLamp(tile,p,u,y,metal,lit){
  const m=tile.base,n=tile.near,kind=streetQuarter(tile,p),tip=add(p,u,1.21)
  const point=(x,h)=>at(add(p,u,x),y+h)
  const lens=lit?T.light:T.frosted,c=lit?0xffd797:0xb4bcb6
  const strut=(a,b,d,col=metal)=>n.beam(point(...a),point(...b),d,col,T.metal,5)
  if(kind==='perimeter'){
    m.beam(point(0,-.034),point(1.21,-.034),.047,iron,T.metal,6)
    const arch=[[0,-1.04],[.108,-.602],[.382,-.276],[.772,-.111],[1.21,-.044]]
    for(let i=1;i<arch.length;i++)strut(arch[i-1],arch[i],.031,iron)
    for(const x of [.224,.547,1.21])n.pole(add(p,u,x),y-.078,.093,.07,bronze,T.brass,7)
    m.pole(tip,y-.117,.135,.075,iron,T.metal,6,.146)
    m.pole(tip,y+.012,.412,.139,c,lens,6,.165)
    m.pole(tip,y+.418,.071,.186,iron,T.metal,6)
    m.pole(tip,y+.484,.156,.182,iron,T.metal,6,.048)
    n.pole(tip,y+.63,.17,.051,bronze,T.brass,6,.008)
    for(let i=0;i<6;i++){
      const a=[Math.cos(i*Math.PI/3),Math.sin(i*Math.PI/3)]
      n.beam(at(add(tip,a,.144),y),at(add(tip,a,.172),y+.43),.012,iron,T.metal,4)
    }
    n.pole(p,y-.03,.223,.074,bronze,T.brass,7,.009)
  }else if(kind==='timber'){
    const paint=0x325e4e
    m.beam(point(0,-.237),point(.782,.406),.045,metal,T.metal)
    m.beam(point(.758,.403),point(1.21,.403),.048,metal,T.metal)
    strut([0,-.964],[.742,.364],.028)
    m.pole(tip,y+.216,.243,.079,metal,T.metal,7)
    reflector(m,tip,u,y,paint)
    m.pole(tip,y-.109,.093,.056,c,lens,8,.129)
    m.pole(tip,y-.022,.126,.129,c,lens,8,.121)
    n.pole(p,y-.27,.299,.064,paint,T.enamel,7,.035)
  }else if(kind==='exchange'){
    m.beam(point(0,-.211),point(.749,.145),.069,iron,T.metal,6)
    m.box(tip,y+.11,.987,.106,.314,iron,T.metal,u,true)
    m.box(tip,y+.063,.901,.052,.263,lit?0xffead4:c,lens,u,true)
    n.box(tip,y+.198,.996,.026,.322,0xaabbb9,T.metal,u,true)
    strut([0,-.597],[.88,.135],.031,iron)
  }else{
    const paint=kind==='foundry'?0x924b34:0x567170
    m.beam(point(0,-.391),point(.734,.176),.048,metal,T.metal,6)
    m.beam(point(.7,.168),point(1.206,.178),.049,metal,T.metal,6)
    strut([0,-1.219],[.82,.173],.027)
    n.pole(p,y-.45,.147,.077,paint,T.enamel,8)
    m.box(tip,y+.107,.856,.131,.332,paint,T.enamel,u,true)
    m.box(tip,y+.035,.774,.084,.271,lit?0xffbc64:c,lens,u,true)
    n.box(tip,y+.226,.561,.061,.239,0x9eaaa2,T.metal,u)
    for(const s of sides)n.box(add(tip,u,s*.28),y+.023,.024,.095,.286,metal,T.metal,u,true)
  }
  return tip
}
