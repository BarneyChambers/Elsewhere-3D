import {add,at,basis,dir,normal,TAU} from './geo.js'
import {T} from './surfaces.js'
import {inlaidStar} from './arabian-inlay.js'

const stone=0xe9d5ad,cream=0xffedcf,bronze=0x815431,gold=0xc78b38
const sides=[-1,1]

// Follow the original 24-sided coping exactly. Keep the water ports on
// the outer lip, with the tiled band below and the inlay just inside it.
function coping(n,p,y,r,glaze){
  for(let i=0;i<24;i++){
    const q=(j,d)=>add(p,dir((i+j)*TAU/24),r+d)
    n.wall(q(0,.013),q(1,.013),y-.419,.259,glaze,T.azulejo,r>3?4:3,1)
    n.wall(q(0,.017),q(1,.017),y-.171,.042,bronze,T.brass)
    n.quad(at(q(0,-.257),y+.151),at(q(1,-.257),y+.151),
      at(q(1,-.146),y+.151),at(q(0,-.146),y+.151),i%3?glaze:bronze,T.ceramic)
  }
}

// Each petal rises from the same foot. A thin sheet of stone surrounds
// a recessed water surface, with a separate bronze lip for each spout.
function bowl(m,p,y,u,r,c){
  const q=basis(p,u),ring=[]
  const point=(i,t)=>{
    const a=i*TAU/32,k=r*t*(i%4===0?1:i%2?.932:.812)
    return q(Math.cos(a)*k,Math.sin(a)*k)
  }
  for(let i=0;i<32;i++){
    const a=point(i,1),b=point(i+1,1),l=point(i,.863),h=point(i+1,.863)
    const front=i%4===1||i%4===2
    m.quad(at(point(i,.361),y-.31*r),at(point(i+1,.361),y-.31*r),
      at(b,y-.092*r),at(a,y-.092*r),front?stone:cream,T.ashlar,.182,.147)
    m.wall(a,b,y-.093*r,.093*r,front?c:gold,T.ceramic)
    m.quad(at(a,y),at(l,y),at(h,y),at(b,y),stone,T.ashlar)
    m.wall(l,h,y-.052,.053,bronze,T.metal)
    ring.push(l)
  }
  m.poly(ring,y-.034,0x488793,T.pool)
}

function jet(m,p,u,y,r,height,landing){
  const point=t=>at(add(p,u,r+(landing-r)*t),y+height*(1-t)+1.53*t*(1-t))
  for(let i=0;i<7;i++)m.beam(point(i/7),point((i+1)/7),.03,0x9ed9d6,T.pool,4,.027)
  m.pole(add(p,u,landing),y+.003,.079,.123,0xb2d9d5,T.pool,6,.049)
}

// The market basin owns a circular 2.22 m central exclusion. Keep all
// masonry and brass within it and let only water reach beyond the bowl.
export function squareFountain(tile,p,y,radius,u,style){
  const {glaze,wood,cold,medina}=style
  const m=tile.base,n=tile.near
  coping(n,p,y,radius/Math.cos(Math.PI/24),glaze)
  m.pole(p,y-.118,.258,.862,stone,T.ashlar,8,.786)
  m.pole(p,y+.137,.096,.775,glaze,T.ceramic,8,.817)
  m.pole(p,y+.231,.136,.577,stone,T.ashlar,8,.424)
  m.pole(p,y+.366,.193,.394,bronze,T.brass,12,.423)
  const height=cold?.623:.846
  bowl(m,p,y+height,u,1.179,glaze)
  if(cold){
    // A lantern in the winter court replaces the high summer jets.
    m.pole(p,y+.579,.145,.409,wood,T.woodwork,8,.476)
    m.pole(p,y+.722,.604,.367,0xffd89d,T.shopLamp,8,.367)
    for(let i=0;i<8;i++){
      const q=j=>add(p,dir((i+j)*TAU/8),.399)
      n.wall(q(0),q(1),y+.719,.608,bronze,T.screen,2,4)
      m.pole(q(0),y+.699,.661,.037,bronze,T.brass,5)
    }
    m.pole(p,y+1.31,.091,.54,glaze,T.ceramic,8,.563)
    m.pole(p,y+1.399,.237,.544,bronze,T.brass,8,.084)
    m.pole(p,y+1.63,.079,.106,gold,T.brass,8,.014)
    return
  }
  m.pole(p,y+.799,.314,.214,bronze,T.brass,8,.108)
  if(medina){
    m.pole(p,y+1.102,.204,.117,stone,T.ashlar,12,.482)
    m.pole(p,y+1.302,.077,.478,glaze,T.ceramic,12)
    m.pole(p,y+1.378,.011,.416,0x609d97,T.pool,12)
  }else{
    m.pole(p,y+1.108,.17,.231,stone,T.ashlar,8,.342)
    m.pole(p,y+1.272,.106,.35,gold,T.brass,8,.248)
    inlaidStar(n,p,u,y+1.384,.223,glaze,bronze,cream)
  }
  m.pole(p,y+1.373,.19,.104,bronze,T.brass,8,.045)
  m.pole(p,y+1.557,.086,.056,0xa9dad9,T.pool,7,.021)
  const turn=Math.atan2(u[1],u[0])
  for(let i=0;i<8;i++){
    const d=dir(turn+TAU*i/8)
    n.pole(add(p,d,1.114),y+.814,.085,.072,gold,T.brass,6,.042)
    jet(n,p,d,y,1.118,.889,1.939)
  }
  for(const sign of sides)jet(m,p,add([0,0],u,sign),y,.087,1.383,1.522)
}

// Four working dial faces, the light and the collision volume use the
// same centre and elevations as other clock squares.
export function squareClock(tile,p,y,u,style){
  const {wood,glaze}=style
  const m=tile.base,n=tile.near,v=normal(u),q=basis(p,u)
  const tier=(z,h,w,c,t=T.ashlar)=>m.box(p,y+z,w,h,w,c,t,u,true)
  coping(n,p,y,4.35,glaze)
  m.pole(p,y-.184,.71,2.13,stone,T.ashlar,16,1.973)
  tier(.52,.389,2.719,glaze,T.ceramic)
  tier(.907,4.689,2.223,stone)
  tier(5.473,.261,2.66,stone)
  tier(5.733,.285,3.013,wood,T.woodwork)
  tier(6.016,3.38,2.902,glaze,T.ceramic)
  tier(9.29,.293,3.414,stone)
  for(const s of sides)for(const t of sides){
    m.box(q(s*1.066,t*1.066),y+.857,.297,4.711,.297,cream,T.ashlar,u)
    m.pole(q(s*1.41,t*1.41),y+6,3.312,.129,gold,T.brass,7)
  }
  for(const side of [u,v,[-u[0],-u[1]],[-v[0],-v[1]]]){
    const k=basis(p,side)
    m.panel(k(0,1.132),side,y+1.721,1.227,2.718,wood,T.louver,1,2)
    n.panel(k(0,1.168),side,y+1.742,1.219,2.675,gold,T.screen,6,13)
    m.panel(k(0,1.172),side,y+3.793,1.258,.686,cream,T.arch)
    m.panel(k(0,1.154),side,y+4.812,2.236,.389,glaze,T.azulejo,6,1)
    m.beam(at(k(0,1.428),y+7.62),at(k(0,1.588),y+7.62),1.314,gold,T.brass,24,1.229,true)
    m.panel(k(0,1.599),side,y+6.466,2.308,2.308,cream,T.clock)
    m.panel(k(0,1.725),side,y+9.341,3.42,.182,glaze,T.azulejo,13,1)
  }
  m.pole(p,y+9.58,.359,1.75,bronze,T.brass,8,1.267)
  m.pole(p,y+9.93,.681,1.081,wood,T.louver,8)
  for(const [z,h,r,b] of [[10.61,.207,1.413,1.49],[10.811,.531,1.495,1.415],
    [11.332,.56,1.42,1.127],[11.884,.511,1.127,.639],[12.389,.367,.64,.18]]){
    m.pole(p,y+z,h,r,glaze,T.ceramic,16,b)
  }
  m.pole(p,y+12.74,.287,.201,gold,T.brass,8,.137)
  m.pole(p,y+13.027,.737,.067,gold,T.brass,6,.015)
  tile.solid(p,p,y,13.87,null,1.36)
  tile.lights.push({p,y:y+7.45,kind:'room'})
}
