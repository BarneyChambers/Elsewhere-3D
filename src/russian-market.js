import {at,basis,normal,scale} from './geo.js'
import {marketClock,marketFlower} from './russian-market-clock.js'
import {russianGoods} from './russian-market-goods.js'
import {T} from './surfaces.js'

const cream=0xffe6bb,iron=0x2a4444,gold=0xe0ac4a,red=0xc85431,sides=[-1,1]
// All four sections share the original 4.06 × 2.646 m post grid and
// a central ridge at the height of the festoons between neighbours.
const roofs=[
  {paint:0x26766c,trim:0xebdeba,wall:0x91b1af,skin:T.glass,
    line:[[-2.39,2.787],[-.789,3.31],[-.608,3.788],[.608,3.788],[.789,3.31],[2.39,2.787]]},
  {paint:0x225b53,trim:0xc79d59,wall:0x699691,skin:T.glass,
    line:[[-2.39,2.766],[-2.071,3.131],[-1.472,3.465],[-.782,3.703],[0,3.803],
      [.782,3.703],[1.472,3.465],[2.071,3.131],[2.39,2.766]]},
  {paint:0x853b2c,trim:0xf4d59a,wall:0xa25b36,skin:T.boards,
    line:[[-2.39,2.772],[0,3.809],[2.39,2.772]]},
  {paint:0x375565,trim:0xced5c9,wall:0x456069,skin:T.louver,
    line:[[-2.39,2.844],[-1.712,3.136],[-.846,3.136],[-.614,3.789],[.614,3.789],
      [.846,3.136],[1.712,3.136],[2.39,2.844]]}
]

function canopy(tile,node,y,c,index,theme){
  const {p,u}=node,{paint,trim,wall,skin,line}=roofs[theme],m=tile.base,n=tile.near,q=basis(p,u)
  const wood=theme===2,metal=wood?0x6e422d:iron,frame=wood?T.wood:T.metal
  const pt=(x,z,h)=>at(q(x,z),y+h)
  const roof=wood&&index%3===1?0x2f594a:paint
  for(const s of sides){
    m.box(q(2.03*s,0),y+2.675,.113,.13,3.816,metal,frame,u,true)
    m.box(q(0,1.86*s),y+2.563,4.831,.168,.128,metal,frame,u,true)
    for(const a of sides){
      const x=2.03*a,z=1.323*s,post=q(x,z)
      n.pole(post,y+2.394,.209,.069,paint,T.enamel,6,.111)
      n.beam(pt(x,z,2.362),pt(x,.768*s,2.715),.046,metal,frame,5)
    }
  }
  for(let i=1;i<line.length;i++){
    const [x,a]=line[i-1],[r,b]=line[i]
    const left=(s,d=0)=>pt(x,s*1.894,a-d),right=(s,d=0)=>pt(r,s*1.894,b-d)
    m.quad(left(-1),left(1),right(1),right(-1),roof,T.seam,(r-x)*.88,2.348)
    m.quad(left(-1,.084),right(-1,.084),right(1,.084),left(1,.084),wood?wall:cream,wood?T.boards:T.slab)
    for(const s of sides){
      const z=s*1.855
      m.quad(left(s),right(s),right(s,.115),left(s,.115),trim,T.enamel)
      m.quad(pt(x,z,2.652),pt(r,z,2.652),pt(r,z,b-.069),pt(x,z,a-.069),wall,skin,r-x,.863)
      if(i>1&&!wood)n.beam(pt(x,s*1.878,a-.048),pt(theme===1?0:x,s*1.878,2.701),.024,trim,T.metal,4)
      if(wood)n.beam(left(s,.106),right(s,.106),.039,cream,T.wood,5)
    }
  }
  for(const s of sides){
    m.wall(q(2.39*s,-1.895),q(2.39*s,1.895),y+2.611,line[0][1]-2.611,roof,T.enamel)
    m.beam(pt(0,s*1.323,3.153),pt(0,s*1.323,3.777),.047,metal,frame,5)
    for(const a of sides)m.beam(pt(a*2.033,s*1.323,2.728),pt(0,s*1.323,3.181),.045,metal,frame,5)
    if(wood){
      const point=(x,h)=>pt(x,s*1.883,h)
      for(let i=-3;i<=3;i++){
        const x=i*.413,l=.33-Math.abs(i)*.083
        n.quad(point(x-.179,2.837+l),point(x,2.837+l*2),point(x+.179,2.837+l),
          point(x,2.837),i%2?cream:gold,T.wood)
      }
    }
  }
  m.beam(pt(0,-1.909,3.791),pt(0,1.909,3.791),.054,metal,frame,6)
  n.box(q(0,-1.784),y+2.589,2.178,.049,.071,0xffdda2,T.light,u,true)
}

function header(tile,node,y,c,title,theme){
  const {u,p}=node,q=basis(p,u),m=tile.base,n=tile.near
  const field=theme===2?0x7a2b24:theme===1?0x143c3e:scale(c,.542)
  const frame=roofs[theme].trim
  // Keep the bottom rail and both drops above the uphill approach.
  const high=Math.max(tile.h(q(-1.797,-2.024)),tile.h(q(1.797,-2.024)))
  const h=y+Math.min(.29,Math.max(0,high-y-.157))
  m.box(q(0,-1.954),h+2.212,3.593,.571,.139,frame,T.enamel,u,true)
  tile.label(q(0,-2.032),u,h+2.242,3.51,.507,title,field,-1,{ink:cream})
  for(const s of sides){
    n.box(q(s*1.49,-1.723),y+2.631,.119,.091,.449,iron,T.metal,u,true)
    n.pole(q(s*1.741,-1.957),h+2.169,.051,.044,frame,T.brass,7)
  }
}

// Enamel trade emblems on the counter front keep each merchant
// identifiable even with the lettering above the player's view.
function emblem(n,q,y,seller){
  const p=(x,z,d=0)=>at(q(x,-1.427-d*.004),y+.448+z)
  const stroke=(x,z,r,h,c=gold,w=.021,d=1)=>{
    const f=w/Math.hypot(r-x,h-z),a=(z-h)*f,b=(r-x)*f
    n.quad(p(x-a,z-b,d),p(x+a,z+b,d),p(r+a,h+b,d),p(r-a,h-b,d),c)
  }
  const disc=(x,z,r,c,d=1)=>{
    const edge=i=>p(x+r*Math.sin(i*Math.PI/5),z+r*Math.cos(i*Math.PI/5),d)
    for(let i=0;i<10;i++)n.tri(edge(i),edge(i+1),p(x,z,d),c)
  }
  if(seller==='books'){
    for(const s of sides)n.quad(p(.017*s,-.158),p(.301*s,-.068),p(.301*s,.204),p(.017*s,.111),cream)
  }else if(seller==='coffee'){
    disc(.167,.002,.116,cream)
    disc(.167,.002,.071,iron,2)
    n.quad(p(-.224,.109,3),p(.158,.109,3),p(.091,-.128,3),p(-.152,-.128,3),cream)
    stroke(-.283,-.186,.223,-.186)
    for(const x of [-.106,.009])stroke(x-.027,.162,x+.045,.269,cream,.013)
  }else if(seller==='bakery'){
    n.quad(p(-.301,-.116),p(-.231,.067),p(.231,.067),p(.301,-.116),gold)
    n.tri(p(-.231,.067),p(0,.163),p(.231,.067),gold)
    for(const x of [-.146,0,.146])stroke(x-.039,.091,x+.047,-.053,cream,.019)
  }else if(seller==='clothes'){
    for(const s of sides)stroke(0,.091,.314*s,-.098,cream)
    stroke(-.319,-.114,.319,-.114,cream)
    stroke(0,.116,.048,.196)
    stroke(.052,.21,-.071,.21)
  }else if(seller==='electronics'){
    n.quad(p(-.244,-.169),p(.244,-.169),p(.244,.119),p(-.244,.119),cream)
    disc(-.084,-.018,.102,iron)
    stroke(.098,.061,.191,.061,red,.024)
    stroke(.098,-.054,.191,-.054,iron,.024)
    stroke(-.213,.137,.115,.265)
  }else if(seller==='hardware'){
    stroke(-.202,-.193,.104,.146,gold,.042)
    stroke(-.029,.248,.239,.027,cream,.063,2)
  }else if(seller==='grocery'){
    for(const s of sides)disc(.087*s,-.032,.164,s>0?red:gold,s>0?2:1)
    stroke(.013,.139,.103,.253,cream,.023,3)
  }else{
    for(let i=0;i<8;i++){
      const d=i*Math.PI/4,petal=a=>p(.237*Math.sin(a),.237*Math.cos(a))
      n.tri(p(0,0),petal(d-.257),petal(d+.257),cream)
    }
    disc(0,0,.086,gold)
  }
}

function panel(tile,node,y,c,theme){
  const {p,u,seller}=node,v=normal(u),q=basis(p,u),n=tile.near
  const {paint,trim}=roofs[theme]
  const field=theme===2?paint:scale(c,.692)
  tile.base.panel(q(0,-1.399),u,y+.054,3.674,.777,field,theme===2?T.boards:T.enamel,3.68,.777)
  n.panel(q(0,-1.413),u,y+.114,.927,.672,iron,T.enamel)
  for(const s of sides){
    n.panel(q(0,-1.414),u,y+.444+s*.34,3.674,.037,trim,T.enamel)
    for(let i=0;i<4;i++)n.panel(q((.485+i*.437)*s,-1.416),u,y+.103,.039,.69,trim,T.enamel)
    n.panel(q(.49*s,-1.411),v,y+.091,.064,.67,trim,T.metal)
  }
  emblem(n,q,y,seller)
}

export function russianMarket(theme){
  return {
    canopy:(tile,node,y,c,index)=>canopy(tile,node,y,c,index,theme),
    header:(tile,node,y,c,title)=>header(tile,node,y,c,title,theme),
    panel:(tile,node,y,c)=>panel(tile,node,y,c,theme),
    clock:marketClock,basin:marketFlower,goods:russianGoods
  }
}
