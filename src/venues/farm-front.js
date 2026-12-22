import {Batch,T} from '../mesh.js'
import {at,scale,TAU} from '../geo.js'
import {doorHandle,doorHeight} from '../interaction.js'

const cream=0xe3d3ae,wood=0x865735,oak=0x674227,dark=0x383a38,brass=0xd09a48
const green=0x365847,red=0x913a2e

// The hinge, threshold, and two hand positions match the standard leaf.
export function farmLeaf(id){
  const m=new Batch(),u=[1,0],w=1.42,c=w/2
  const f={a:[0,0],out:[0,1],u,y:0,w}
  const paint=id==='gambrel'?red:id==='dairy'||id==='nursery'?green:id==='stable'?oak:wood
  const glass=id==='dairy'||id==='nursery'||id==='honey'
  const box=(x,z,y,W,D,H,col,t=T.woodwork)=>m.box([x,z],y,W,H,D,col,t,u,true)
  box(c,0,.007,w,.073,doorHeight-.012,scale(paint,.55))
  for(let j=0;j<8;j++){
    const x=w*((j+.5)/8)
    box(x,0,.039,w/8-.011,.101,doorHeight-.083,scale(paint,j%2?1:1.104),T.siding)
  }
  for(const side of [-1,1]){
    const z=side*.067
    const rail=(x,y,X,Y,r,col)=>m.beam([x,y,z],[X,Y,z],r,col,T.wood,4)
    if(glass){
      box(c,z,1.246,1.12,.048,.936,0x88aeab,T.frosted)
      box(c,z*1.221,1.261,.061,.041,.927,cream)
      for(const y of [1.263,1.702,2.146])box(c,z*1.21,y,1.15,.042,.049,cream)
    }else if(id==='stable'){
      box(c,z,1.311,1.094,.026,.754,dark,T.louver)
      for(let j=-3;j<=3;j++)box(c+j*.152,z*1.232,1.299,.026,.024,.796,cream,T.metal)
      box(c,z*1.206,1.203,1.307,.028,.119,cream)
    }else{
      rail(.111,1.281,w-.111,2.196,.067,cream)
      if(id==='gambrel'||id==='press')rail(.111,2.196,w-.111,1.281,.067,cream)
    }
    for(const y of [.108,1.057,2.182])box(c,z,y,1.32,.035,.117,cream)
    rail(.127,.164,w-.127,1.093,.061,cream)
    for(const y of [.166,1.124,2.235])box(.186,z*1.352,y-.032,.349,.02,.064,dark,T.metal)
    const {p:[x,Z],y}=doorHandle(f,0,side)
    box(x+.057,z*1.312,y-.144,.093,.026,.212,dark,T.metal)
    m.beam([x+.059,y,z],[x+.059,y,Z],.027,brass,T.brass,6,.027,true)
    m.beam([x+.072,y,Z],[x-.091,y,Z],.022,brass,T.brass,7,.021,true)
  }
  return m.bake()
}

export function farmFront(tile,site,wall,door){
  const {q,u,y,top,front,mid,dw,len,cols,flip}=wall,{id,trim,title,house}=site.model
  const {base:m,near:n}=tile
  const box=(a,z,h,w,d,H,c,t=T.wood)=>m.box(q(a,z),y+h,w,H,d,c,t,u,true)
  const pt=(a,z,h)=>at(q(a,z),y+h)
  const cap=top-y
  for(let j=0;j<=cols;j++){
    const x=j===0?.103:j===cols?len-.103:j*len/cols
    if(j&&j<cols&&(house||j%2))continue
    if(front&&Math.abs(x-mid)<dw*.5+.336)continue
    box(x,.054,.024,.164,.159,cap-.039,trim)
    box(x,.077,.03,.269,.217,.398,dark,T.ashlar)
  }
  box(len*.5,.086,cap-.188,len+.11,.237,.184,trim)
  if(!front)return
  const D=house?1.319:1.767,W=Math.min(len*.601,house?5.973:7.378)
  const x=mid,canopy=id==='mill'||id==='stable'||id==='nursery'||id==='honey'
  const skin=id==='nursery'?T.curtain:house?T.clay:T.seam
  const shade=id==='nursery'?0x7d9e99:house?0x8c5741:trim
  const H=canopy?.914:.326
  for(const side of [-1,1]){
    const a=x+side*W*.5
    m.quad(pt(x,.029,2.827+H),pt(x,D,2.783+H),pt(a,D,2.673),pt(a,.031,2.72),shade,skin)
    m.tri(pt(x,D,2.673),pt(x,D,2.783+H),pt(a,D,2.673),oak,T.boards)
    m.beam(pt(x,D,2.783+H),pt(a,D,2.673),.079,cream,T.wood,4)
    m.beam(pt(a,.031,2.717),pt(a,D,2.673),.084,oak,T.wood,4)
    n.beam(pt(a-.376*side,D-.042,2.667),pt(a-.376*side,.063,3.082),.073,oak,T.wood,4)
    box(x+side*(dw*.5+.099),.079,0,.187,.207,2.592,trim)
    box(x+side*(dw*.5+.13),.201,1.897,.176,.126,.303,dark,T.metal)
    box(x+side*(dw*.5+.13),.267,1.931,.138,.024,.216,0xf9dc9c,T.light)
  }
  box(x,D,2.419,W+.086,.188,.369,oak)
  tile.label(q(x,D+.102),u,y+2.441,Math.min(W-.19,title.length*.318+.677),.311,title,oak,flip,{ink:cream})
  if(door)door.awning={p:q(x,D),y:y+2.419,span:W,depth:D,
    left:tile.h(q(x-W*.5,D)),right:tile.h(q(x+W*.5,D))}
  if(id==='honey'){
    for(const a of [-.613,0,.613]){
      const z=D+.026,h=3.041+(a?0:.187)
      for(let j=0;j<6;j++){
        const p=i=>pt(x+a+.237*Math.cos(i*TAU/6),z,h+.237*Math.sin(i*TAU/6))
        n.beam(p(j),p(j+1),.039,brass,T.brass,5)
      }
    }
  }else if(id==='stable'){
    for(const s of [-1,1])n.beam(pt(x,D+.081,2.811),pt(x+s*.9,D+.081,3.25),.061,cream,T.wood,4)
  }else if(id==='nursery')for(let j=-2;j<=2;j++)
    n.pole(q(x+j*.617,D+.107),y+2.783,.224,.103,green,T.hedge,6,.171)
}
