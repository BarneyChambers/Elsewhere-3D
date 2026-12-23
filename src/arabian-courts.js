import {districtFor} from '../Elsewhere/src/districts.js'
import {add,at,dir,hash,scale,TAU} from './geo.js'
import {T} from './surfaces.js'
import {cityAt,massing} from './regions.js'
import {hangingLamp} from './medina.js'
import {inlaidStar} from './arabian-inlay.js'

const sides=[-1,1]
const stone=0xf0dbb8,brass=0xb57a39

export function innerFinish(tile,f,d,center){
  const quarter=f.tags&&districtFor(f.tags)
  if(quarter?.region!=='ar')return
  const city=cityAt(tile.world,f.id,center),seed=hash(f.id,tile.seed)
  const trade=d.type==='commercial'||quarter.district==='souk'
  const cold=city?.frozen||city?.mountain
  const wood=[0x73402b,0x553224,0x5d4230,0x265251][(seed>>>5)%4]
  const glaze=[0x19535a,0x205480,0x18726e,0x9e4529][seed%4]
  return {...massing(f),seed,wood,glaze,cold,trade}
}

// The inner ring has solid walls. Use closed shutters and a pierced
// fanlight in its decorative frames. The outer wall alone owns the
// breakable glazing. Keep all boards in front of the new joinery.
export function innerCasement(tile,a,q,u,x,w,base,h,level,wall,k){
  const m=tile.base,n=tile.near
  const timber=[0x653720,0x245356,0x6b432b,0x274966][(a.block>>>4)%4]
  const accent=level||k%2?timber:scale(timber,1.43)
  const closed=(a.seed+k+wall*3+level*5)%5<3,leaf=(w-.088)*.5
  m.panel(q(x,.056),u,base,w,h,closed?scale(timber,.58):0x1f3235,T.wood)
  if(closed){
    for(const sign of sides){
      const p=q(x+sign*(leaf+.02)*.5,.073)
      m.panel(p,u,base+.038,leaf,h-.444,accent,T.louver,1,1.23)
      n.panel(q(x+sign*(leaf+.02)*.5,.084),u,base+.076,leaf-.047,.083,timber,T.woodwork)
    }
  }else m.panel(q(x,.073),u,base+.039,w-.058,h-.436,scale(timber,1.586),T.screen,Math.ceil(w/.153),8)
  m.panel(q(x,.089),u,base+h-.411,w,.065,accent,T.woodwork)
  n.panel(q(x,.074),u,base+h-.337,w,.325,scale(timber,1.961),T.screen,Math.ceil(w/.138),2)
  m.panel(q(x,.09),u,base+h-.338,w,.342,accent,T.arch)
  n.panel(q(x,.094),u,base+.014,.052,h-.414,timber,T.woodwork)
  if(level)n.panel(q(x,.104),u,base+h,w+.116,.111,timber,T.woodwork)
}

// Add a folded spray of leaves to each of the original pots
// and citrus beds. Both the planter centres and the clear path stay fixed.
export function innerPlant(n,p,y,s,finish){
  const tint=finish.seed%3===1?0xd14a4e:0xdf842c
  for(let i=0;i<5;i++){
    const a=dir(TAU*i/5),b=dir(TAU*i/5+Math.PI/2)
    const h=y+s*(i%2?.106:.045)
    const point=(x,z,lift)=>at(add(add(p,a,x*s),b,z*s),h+lift*s)
    const stem=point(.041,0,0),tip=point(.462,.036,-.118)
    n.quad(stem,point(.239,-.156,.122),tip,point(.261,.167,.132),i%2?0x48732a:0x6f8d2f,T.leaf)
    if(i%2===0&&!finish.cold){
      const fruit=add(p,a,.264*s)
      n.pole(fruit,h-.071*s,.059*s,.022*s,tint,T.cloth,5,.068*s)
      n.pole(fruit,h-.012*s,.073*s,.068*s,tint,T.cloth,5,.016*s)
    }
  }
}

// Fit the returns in the inner ring's frame. Both the original riad
// arcade and the cantilevered eaves of plainer houses leave the passage
// through edge two clear up to its existing lintel.
function gallery(tile,plan,finish,i){
  const {q,u,v,y,w,h,width,depth,a,garden}=plan
  const {wood,glaze,dy,levels,trade}=finish
  const sign=i<2?1:-1,along=i%2?v:u
  const length=i%2?depth:width,total=i%2?h:w,half=(i%2?width:depth)*.5
  const point=(x,z=0)=>i%2?q(sign*(half-z),x):q(x,sign*(half-z))
  const m=tile.base,n=tile.near
  const span=length+(i%2?0:2*a)
  // Ring edge two is the positive v side. Split the tiled dado around
  // its actual 1.64 m opening, including the frame on both jambs.
  const dado=(x,len)=>{
    m.panel(point(x,.081-a),along,y+.096,len,.501,glaze,T.azulejo,Math.ceil(len/.254),2)
    n.panel(point(x,.092-a),along,y+.595,len,.087,stone,T.ashlar)
  }
  if(i===0&&plan.passage!==false)for(const s of sides)dado(s*(total*.25+.451),total*.5-.902)
  else dado(0,total)
  if(!garden){
    m.flat(point(0,-a*.5),along,y+2.769,span,a,wood,T.boards,span,a)
    m.panel(point(0),along,y+2.572,length,.216,wood,T.screen,Math.ceil(length/.187),1)
    const bays=Math.ceil(length/1.206)
    for(let k=0;k<=bays;k++){
      const x=length*(k/bays-.5)
      n.beam(at(point(x,.059-a),y+2.551),at(point(x,.078),y+2.792),.058,wood,T.wood,4)
    }
  }
  const depthFront=garden?.112:.014
  m.panel(point(0,depthFront),along,y+2.773,length,.139,wood,T.woodwork)
  n.panel(point(0,depthFront+.012),along,y+2.792,length,.107,glaze,T.azulejo,Math.ceil(length/.153),1)
  if(i%2===1){
    const p=point(0,-a*.52)
    n.pole(p,y+2.576,.168,.019,brass,T.brass,5)
    hangingLamp(tile,p,along,y+2.186,.748)
  }
  if(levels<2||dy<3.087)return
  // Place the upper posts on the same bay boundaries as the original
  // windows. The console, screen and rail finish below their sills.
  const line=y+dy,top=line+dy-.177
  m.panel(point(0),along,y+2.899,length,dy-2.806,stone,T.ashlar,length*.544,(dy-2.806)*.544)
  m.flat(point(0,-a*.5),along,line+.097,span,a,stone,T.ashlar,span*.59,a*.59)
  m.panel(point(0,.018),along,line+.083,length,.532,wood,T.screen,Math.ceil(length/.219),3)
  m.panel(point(0,.047),along,line+.609,length,.104,wood,T.woodwork)
  const cols=Math.max(1,Math.floor(total/2.7))
  for(let k=1;k<cols;k++){
    const x=total*(k/cols-.5)
    m.panel(point(x,.021),along,line+.087,.145,top-line-.087,wood,T.woodwork)
    n.wall(point(x-.069,.03),point(x-.069,-.147),line+.081,top-line-.081,wood,T.woodwork)
    n.panel(point(x,.036),along,line+2.383,.182,.126,glaze,T.azulejo)
  }
  m.flat(point(0,-a*.5),along,top,span,a,scale(wood,.716),T.boards,span,a)
  m.panel(point(0),along,top-.172,length,.198,wood,T.woodwork)
  n.panel(point(0,.026),along,line+2.565,length,top-line-2.704,
    trade?wood:stone,T.screen,Math.ceil(length/.209),2)
  n.panel(point(0,.019),along,top-.161,length,.139,glaze,T.fret,Math.ceil(length/.224),1)
}

// The two lengths of linen bear on the opposing cedar ledges. Leave
// the centre open to the sky and the first floor clear of the doorway.
function tradeShade(tile,plan,finish){
  const {q,width,depth,y}=plan,{dy,seed,glaze,wood}=finish
  const h=y+2*dy-.153,m=tile.base,n=tile.near
  const ink=seed%2?0xa14127:glaze
  for(const s of sides){
    const point=(i,j)=>{
      const x=i/8,z=j/4
      const sag=4*x*(1-x)*(.126+width*.041+.147*4*z*(1-z))
      return at(q((x-.5)*width,s*depth*(.126+z*.216)),h-sag)
    }
    for(let i=0;i<8;i++){
      for(let j=0;j<4;j++){
        const c=(j===0||j===3)?ink:s===1?0xe6ba70:0xe5d3a9
        m.quad(point(i,j),point(i+1,j),point(i+1,j+1),point(i,j+1),c,T.cloth,width*.099,.338)
      }
      for(const j of [0,4])n.beam(point(i,j),point(i+1,j),.023,wood,T.wood,4)
    }
  }
}

export function arabianCourt(tile,plan,finish){
  const {q,u,center,y,width,depth,garden}=plan
  const {glaze,dy,levels,cold,trade}=finish
  const size=Math.min(width,depth),m=tile.base,n=tile.near
  const radius=Math.min(size*(garden?.228:.312),2.087)
  const line=garden?Math.min(.64,size*.114):Math.min(.86,size*.151)
  for(const s of sides){
    n.flat(q(s*line,0),u,y+.026,.148,depth,glaze,T.azulejo,1,Math.ceil(depth/.148))
    n.flat(q(0,s*line),u,y+.029,width,.148,glaze,T.azulejo,Math.ceil(width/.148),1)
  }
  inlaidStar(m,center,u,y+.037,radius,glaze,brass,stone)
  if(garden){
    const r=Math.min(.59,size*.126)
    n.pole(center,y+.148,.053,r*1.012,brass,T.brass,12)
    n.pole(center,y+.681,.021,r*.554,brass,T.brass,10)
    n.pole(center,y+.701,.007,r*.452,0x66aaa7,T.pool,10)
  }
  for(let i=0;i<4;i++)gallery(tile,plan,finish,i)
  if(trade&&!cold&&levels>=2&&dy>=3.087&&size>4.8)tradeShade(tile,plan,finish)
}
