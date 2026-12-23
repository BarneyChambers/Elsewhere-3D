import {at,basis,scale} from './geo.js'
import {T} from './surfaces.js'
import {marketShed,marketString,timberStall} from './chinese-market-roofs.js'
import {clockPavilion} from './chinese-market-clock.js'
import {lotusBasin} from './chinese-market-lotus.js'
import {marketPergola} from './chinese-market-pergolas.js'
import {teaParasol} from './chinese-market-parasols.js'

const enamel=0xede5cb,brass=0xd8ac5b,wood=0x583326,ink=0x1c3539
const colours={
  grocery:0x167158,bakery:0xb34021,florist:0x96324b,books:0x265589,
  clothes:0x695581,electronics:0x186673,hardware:0xb04b1e,coffee:0x563227
}
const sides=[-1,1]

// Keep each seller's four-character name in a single atlas cell. Extend
// the hangers back beyond the eaves onto the existing front lintel.
function marketBoard(tile,{u,p},ground,colour,title,modern,wharf){
  const m=tile.base,n=tile.near,q=basis(p,u)
  const back=modern?enamel:wood,edge=modern?colour:brass
  const plate=modern?scale(colour,.836):wharf?0x193e3a:0x741f17
  const z=-1.998,face=z-.091
  // A sloping aisle can rise between the counter and the front board.
  // Lift the board on its fixed hangers to keep the customer entrance open.
  let rise=0
  for(const x of [-1.535,0,1.535])rise=Math.max(rise,tile.h(q(x,face))-(ground+.09))
  const y=ground+Math.min(.393,rise)
  m.box(q(0,z),y+2.141,2.972,.646,.169,back,modern?T.enamel:T.wood,u,true)
  m.panel(q(0,face),u,y+2.169,2.897,.587,plate,T.metal)
  tile.label(q(0,face-.009),u,y+2.193,2.679,.537,title,plate,-1,{ink:modern?enamel:0xffdc89,glow:modern})
  for(const sign of sides){
    m.box(q(sign*1.162,-1.654),ground+2.556,.094,.106,.708,back,modern?T.metal:T.wood,u,true)
    n.box(q(sign*1.411,face-.003),y+2.216,.047,.495,.026,edge,T.brass,u,true)
    n.box(q(0,face),y+2.134+(sign+1)*.316,3.077,.041,.078,edge,modern?T.enamel:T.brass,u,true)
  }
  if(modern){
    m.box(q(0,z),y+2.782,2.547,.063,.181,colour,T.enamel,u,true)
  }else{
    m.box(q(0,z),y+2.774,3.204,.081,.236,wood,T.wood,u,true)
    for(const sign of sides)n.box(q(sign*1.495,z),y+2.746,.085,.176,.168,edge,T.brass,u,true)
  }
}

// The original display leaves a narrow strip of worktop at either end.
// A market scale, bamboo steamers and a teapot fit beside the stock.
function worktop(n,q,u,h,seller){
  const p=q(1.665,-.971)
  if(seller==='bakery'){
    for(let i=0;i<3;i++){
      n.pole(p,h+i*.109,.109,.19,0xcd9752,T.wood,10,.187,false)
      n.pole(p,h+i*.109+.082,.022,.193,0x8d532a,T.wood,10,.193,false)
    }
    n.pole(p,h+.326,.047,.194,0xe3ac59,T.wood,10,.146)
    n.box(p,h+.369,.094,.037,.033,wood,T.wood,u)
  }
  if(seller==='grocery'){
    n.box(p,h,.353,.122,.371,enamel,T.enamel,u)
    n.panel(q(1.665,-1.162),u,h+.028,.259,.071,ink,T.metal)
    n.panel(q(1.619,-1.168),u,h+.045,.115,.034,0x69dd7f,T.tube)
    n.pole(p,h+.117,.061,.071,ink,T.metal,6)
    n.pole(p,h+.174,.043,.107,0xb4c6c5,T.metal,9,.194)
    n.pole(p,h+.218,.011,.191,0xe0ddc8,T.metal,9)
  }
  if(seller==='coffee'){
    n.pole(p,h,.112,.088,0x984728,T.clay,9,.136)
    n.pole(p,h+.109,.079,.136,0x914124,T.clay,9,.08)
    n.pole(p,h+.187,.034,.093,0x863f22,T.clay,8,.036)
    n.pole(p,h+.218,.029,.026,wood,T.wood,6)
    n.beam(at(q(1.772,-.971),h+.084),at(q(1.866,-.971),h+.208),.041,0x984728,T.clay,6,.023)
    const handle=(x,z)=>at(q(x,-.971),h+z)
    n.beam(handle(1.579,.058),handle(1.486,.087),.014,wood,T.wood,4)
    n.beam(handle(1.486,.087),handle(1.486,.159),.014,wood,T.wood,4)
    n.beam(handle(1.486,.159),handle(1.595,.166),.014,wood,T.wood,4)
    n.pole(q(1.689,-1.228),h,.075,.052,0xe9e5d8,T.porcelain,7,.071)
  }
}

function apron(tile,{p,u,seller},y,colour,modern){
  const q=basis(p,u),m=tile.base,n=tile.near
  if(modern){
    m.panel(q(0,-1.398),u,y+.031,3.673,.848,enamel,T.wallTile,3.675,.866)
    m.panel(q(0,-1.409),u,y+.386,3.673,.179,colour,T.wallTile,3.675,.174)
    m.panel(q(0,-1.437),u,y+.873,3.83,.097,0x9aaca5,T.metal)
    for(const s of sides)n.box(q(s*1.816,-1.408),y+.022,.053,.843,.039,colour,T.enamel,u)
  }else{
    m.panel(q(0,-1.397),u,y+.072,3.663,.777,0x9c3620,T.wood,2.01,.62)
    for(const level of [.087,.787])m.box(q(0,-1.407),y+level,3.677,.078,.037,wood,T.wood,u)
    for(let i=-1;i<=1;i++){
      n.panel(q(i*1.205,-1.404),u,y+.196,1.105,.567,0x57251d,T.wood)
      n.panel(q(i*1.205,-1.415),u,y+.193,1.103,.569,0xb57c41,T.screen,3,1)
    }
    for(const x of [-1.802,-.603,.603,1.802])n.box(q(x,-1.407),y+.154,.063,.635,.038,wood,T.wood,u)
  }
  worktop(n,q,u,y+.973,seller)
}

export function chineseMarket(city,theme){
  const modern=city.chinese==='avenue',wharf=city.chinese==='wharf'
  return {
    clock:u=>(tile,p,y)=>clockPavilion(tile,p,y,u,city),
    basin:u=>(tile,p,y,radius)=>lotusBasin(tile,p,y,radius,u,city),
    pergola:(tile,p,u,y)=>marketPergola(tile,p,u,y,city,theme),
    parasol:(tile,p,u,y,c,id)=>teaParasol(tile,p,u,y,c,id,city),
    shade(tile,plan,node,gates,previous){
      marketString(tile,node,previous,modern)
    },
    canopy(tile,node,y,c,index){
      if(modern)marketShed(tile,node,y,colours[node.seller]??c,theme)
      else timberStall(tile,node,y,wharf,index)
    },
    header(tile,node,y,c,title){
      marketBoard(tile,node,y,colours[node.seller]??c,title,modern,wharf)
    },
    panel(tile,node,y,c){
      apron(tile,node,y,colours[node.seller]??c,modern)
    }
  }
}
