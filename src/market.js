import {gatheringSite} from './world-depth/activities/episodes/courtyard.js'
import {add,at,basis,dir,dist,hash,lerp,normal,random,rect,scale,TAU} from './geo.js'
import {tree} from './flora.js'
import {bench} from './streets.js'
import {T} from './mesh.js'
import {fountain} from './fountains.js'
import {coveredStall} from './chinese-streets.js'
import {cityAt,medinaAt} from './regions.js'
import {gateSites} from './courtyards.js'
import {marketStyle,marketTitle} from './market-style.js'
import {marketGate,souqStall} from './souq.js'

const cream=0xe6cf9e,wood=0x955f38,brown=0x51392d,iron=0x274345,gold=0xd69e47,copper=0x378680,stone=0xc3ac85
const palettes=[
  [0xae3729,0x216763,0xcb802c,0x445a7b],
  [0x2e617e,0x974545,0x818447,0xc77a30],
  [0xc24127,0x1b817e,0xe99724,0x31546d],
  [0x5d8053,0xb65433,0x27706d,0x983942]
]
const traders={
  grocery:['Sun orchard','food'],bakery:['Daily bread','food'],florist:['Wild stems','garden'],
  books:['Paper moon','library'],clothes:['Second wind','clothes'],electronics:['Radio days','parts'],
  hardware:['Copper & oak','tools'],coffee:['Night owl','food']
}

function festoon(tile,a,b,y,h,r){
  const m=tile.base,length=dist(a,b),count=Math.max(5,Math.round(length/.73))
  const drop=length*.062
  const point=t=>at(lerp(a,b,t),y+(h-y)*t-drop*4*t*(1-t))
  for(let i=0;i<count;i++){
    const x=point(i/count),z=point((i+1)/count)
    m.beam(x,z,.019,brown,T.metal,3)
    const mid=point((i+.5)/count)
    if(i%3!==1){
      const tip=[mid[0]+.08,mid[1]-r(.409,.62),mid[2]-.123]
      m.tri(x,z,tip,r.pick([0xc63f2b,cream,gold,copper]),T.cloth)
    }else{
      const k=[mid[0],mid[2]]
      m.pole(k,mid[1]-.21,.19,.084,0xffca77,T.light,6,.056)
      m.pole(k,mid[1]-.078,.073,.054,iron,T.metal,6)
    }
  }
}
function lantern(tile,node){
  const {p,u}=node,q=basis(p,u),m=tile.base,a=q(1.674,.48),y=tile.h(p)
  m.pole(a,y+.43,3.45,.098,iron,T.metal,6,.058)
  tile.solid(a,a,y+.43,3.45,null,.098)
  m.pole(a,y+3.73,.18,.11,gold,T.metal,6,.244)
  m.pole(a,y+3.91,.49,.212,0xf9cd7a,T.light,6,.252)
  m.pole(a,y+4.395,.25,.337,iron,T.metal,6,.062)
  m.pole(a,y+4.64,.148,.061,gold,T.metal,6,.017)
  for(let j=0;j<6;j++){
    const k=dir(j*TAU/6)
    m.beam(at(add(a,k,.213),y+3.91),at(add(a,k,.254),y+4.4),.022,iron,T.metal,3)
  }
  tile.lights.push({p:a,y:y+4.1,kind:'lamp'})
}
export function furnishCourts(tile){
  for(const plan of tile.courts){
    const gathering=tile.explore&&gatheringSite(tile.world,plan)
    const {nodes,theme}=plan,colors=palettes[theme]
    const city=cityAt(tile.world,plan.id,plan.p)
    const medina=medinaAt(city,plan.p)
    const style=marketStyle(city,medina,theme)
    const gates=medina?gateSites(plan,tile.fs):[]
    for(const gate of gates)if(tile.owns(gate.p))marketGate(tile,gate,theme,city)
    const banks=new Map()
    let i=0
    for(const o of nodes){
      const {type,p,id}=o
      if(type==='stall'||type==='cafe')i++
      const previous=type==='stall'&&banks.get(o.row+'/'+o.group)
      if(type==='stall')banks.set(o.row+'/'+o.group,o)
      if(!tile.owns(p))continue
      const r=random(hash(id,tile.seed)),c=colors[i%colors.length]
      if(type==='clock'||type==='fountain')basin(tile,o,style)
      if(type==='garden'||type==='island'){
        planter(tile,o,r)
        if(type==='garden'&&r()<.54)lantern(tile,o)
      }
      if(type==='pergola')pergola(tile,o,r,style.pergola)
      if(type==='cafe')parasol(tile,o,r,c,style.parasol,gathering)
      if(type==='stall'){
        stall(tile,o,r,c,style,theme+i)
        if(style.shade)style.shade(tile,plan,o,gates,previous)
        else if(previous&&dist(p,previous.p)<12)festoon(tile,p,previous.p,tile.h(p)+3.79,tile.h(previous.p)+3.79,r)
      }
    }
  }
}

const rev=u=>[-u[0],-u[1]]
function tower(u){
  return (tile,p,y)=>{
    const m=tile.base,q=basis(p,u),v=normal(u)
    const tier=(h,d,w,c,t=T.slab)=>m.box(p,y+h,w,d,w,c,t,u,true)
    const drum=(h,d,a,b,c)=>m.pole(p,y+h,d,a,c,T.metal,12,b)
    drum(-.18,.68,2.13,1.95,stone)
    drum(.49,.14,1.96,2.02,cream)
    tier(.6,.38,2.84,stone)
    tier(.97,.28,2.69,cream)
    tier(1.21,4.6,2.22,0xb38555,T.brick)
    tier(1.49,.15,2.46,cream)
    tier(5.22,.21,2.49,cream)
    tier(5.41,.35,2.71,stone)
    tier(5.71,.22,3.12,iron,T.metal)
    tier(5.91,.13,3.23,gold,T.metal)
    tier(6.02,3.28,2.95,iron,T.metal)
    for(const s of [-1,1])for(const t of [-1,1]){
      m.box(q(s*1.06,t*1.06),y+1.17,.34,4.33,.34,cream,T.slab,u)
      m.pole(q(s*1.414,t*1.414),y+6,3.42,.14,gold,T.metal,7,.094)
      m.pole(q(s*1.62,t*1.62),y+9.47,.89,.11,gold,T.metal,6,.01)
    }
    for(const side of [u,v,rev(u),rev(v)]){
      const k=basis(p,side)
      m.panel(k(0,1.12),side,y+2.25,1.16,2.31,iron,T.metal)
      m.panel(k(0,1.134),side,y+2.34,.99,2.15,0x0a2729,T.louver,1,2)
      for(let i=-1;i<=1;i++)m.box(k(i*.36,1.16),y+2.36,.042,2.11,.05,gold,T.metal,side)
      for(const h of [2.11,4.59])m.box(k(0,1.136),y+h,1.37,.14,.21,cream,T.slab,side,true)
      m.beam(at(k(0,1.45),y+7.62),at(k(0,1.592),y+7.62),1.302,gold,T.metal,32,1.238,true)
      m.panel(k(0,1.602),side,y+6.466,2.308,2.308,cream,T.clock)
      m.box(k(0,1.496),y+9.094,2.95,.055,.067,gold,T.metal,side,true)
      const a=at(k(-1.74,1.74),y+9.56),b=at(k(1.74,1.74),y+9.56)
      m.quad(a,b,at(k(.64,.64),y+10.7),at(k(-.64,.64),y+10.7),copper,T.seam,3,2)
      m.beam(a,at(k(-.64,.64),y+10.7),.055,gold,T.metal)
    }
    tier(9.25,.18,3.23,stone)
    tier(9.42,.15,3.5,iron,T.metal)
    drum(10.68,.22,.97,.89,iron)
    drum(10.9,.73,.59,.59,0x1d3031)
    drum(11.61,.26,.98,.71,copper)
    drum(11.85,.82,.71,.218,copper)
    drum(12.61,.32,.29,.22,gold)
    drum(12.91,1.27,.079,.018,gold)
    for(let i=0;i<8;i++){
      const a=add(p,dir(TAU*i/8),.697)
      m.pole(a,y+10.84,.84,.06,gold,T.metal,5)
    }
    const flag=at(p,y+13.97)
    m.tri(flag,at(q(1.49,.22),y+13.52),at(p,y+13.24),0xb62d1b,T.cloth)
    tile.solid(p,p,y,13.87,null,1.36)
    tile.lights.push({p,y:y+7.45,kind:'room'})
  }
}
function basin(tile,{p,u,id,type},style){
  const clock=type==='clock',radius=clock?4.35:2.75
  const ring=Array.from({length:24},(_,i)=>add(p,dir(i*TAU/24),radius))
  const monument=clock?style.clock?.(u)||tower(u):null
  fountain(tile,p,{id,p:ring,kind:'area'},monument,clock?null:style.basin?.(u))
  if(!clock)return
  for(let i=0;i<8;i++){
    const d=dir(i*TAU/8+.18),m=tile.base,h=tile.h(p)
    const point=t=>at(add(p,d,2.05+t*1.45),h+.47+.58*(1-t)+2.45*t*(1-t))
    m.pole(add(p,d,1.92),h+.51,.54,.145,gold,T.metal,6,.071)
    for(let k=0;k<8;k++)m.beam(point(k/8),point((k+1)/8),.042,0x86b8b4,T.pool,4,.047)
    m.pole(add(p,d,3.5),h+.489,.12,.21,0xb4d2ce,T.pool,7,.1)
  }
}
function flowers(m,a,h,r,c){
  const stems=[0x365125,0x6d8124,0x365521]
  for(let i=0;i<7;i++){
    const b=add(a,dir(i*2.399),r(.046,.359)),top=h+r(.12,.35)
    const u=dir(i*2.328)
    const w=r(.1,.23)
    m.tri(at(add(b,u,-.054),h),at(add(b,u,w),top-.064),at(add(b,u,.082),h),stems[i%3],T.grass)
    m.tri(at(add(b,u,-.066),h),at(add(b,u,-w),top-.078),at(b,top-.032),stems[(i+2)%3],T.grass)
    m.beam(at(b,h),at(b,top),.014,stems[i%3],T.solid,3)
    m.pole(b,top-.04,.085,r(.039,.073),c,T.cloth,5,.045)
  }
}
function planter(tile,node,r){
  const {p,u,id,type}=node,q=basis(p,u),m=tile.base,n=tile.near,y=tile.h(p)
  const small=type==='island',w=small?2.01:4.18,d=small?1.62:2.07
  const wall=r.pick([0x985547,0x9e734f,0x86523e,0xb09772])
  const bottom=y-.24,rimW=w+.14,rimD=d+.14,soil=y+.611
  m.box(p,bottom,w,.742,d,wall,T.brick,u)
  m.box(p,y+.482,rimW,.133,rimD,stone,T.slab,u,true)
  m.box(p,soil,w-.32,.035,d-.34,0x433524,T.grass,u)
  // One continuous surface from rim to rim. The soil is 31 mm higher
  // than the coping, so support feet at its top, clear of both materials.
  tile.obstacle(p,u,rimW,rimD,bottom,soil+.035-bottom)
  tile.shadows.push([p,w*.76,d*.95,Math.atan2(u[1],u[0])])
  const shade=!node.low&&(r()<.71||small)
  if(shade)tree(tile,p,id+'/tree',r(small?4.8:6.4,small?7.8:11.8),'garden',true,false,id)
  const bloom=r.pick([0xdd3c2a,0xf0c131,0xdc746e,0xf0ead0,0xc25681])
  for(let i=0;i<(small?2:5);i++){
    const a=q(small?i-.5:(i-2)*.769,r(-.33,.33))
    if(!shade){
      for(let j=0;j<3;j++)m.panel(a,dir(i+1.047*j),y+.557,1.11,.54,0x5c7529,T.leaf)
    }
    flowers(n,a,y+.66,r,bloom)
  }
  if(small)return
  if(r()<.57)bench(tile,q(0,-1.568),u,id+'/bench')
  else{
    for(const s of [-1,1]){
      const k=q(s*1.41,-1.495)
      n.box(k,y,.186,.396,.29,iron,T.metal,u)
    }
    m.box(q(0,-1.44),y+.357,3.42,.11,.58,wood,T.wood,u,true)
    tile.obstacle(q(0,-1.44),u,3.42,.58,y,.47)
    tile.fixtures.push({id:id+'/seat',p:q(0,-1.44),y:y+.47,floor:y,type:'seat',name:'Sit by the flowers',front:rev(normal(u)),depth:.664,span:.58})
  }
}
function pergola(tile,{p,u,id},r,cover){
  const q=basis(p,u),m=tile.base,n=tile.near,y=tile.h(p)
  for(const a of [-1,1]){
    for(const b of [-1,1]){
      const c=q(a*2.02,b*1.36)
      m.box(c,y-.31,.18,3.34,.18,brown,T.wood,u)
      // Extend the stone to the lowest corner without lifting the post
      // or moving either part of its existing collision profile.
      let foot=y-.21
      for(const corner of rect(c,u,.34,.34))foot=Math.min(foot,tile.h(corner)-.014)
      m.box(c,foot,.34,y+.4-foot,.34,stone,T.slab,u)
      tile.obstacle(c,u,.34,.34,y-.21,.61)
      tile.obstacle(c,u,.18,.18,y+.4,2.63)
      m.beam(at(q(a*1.39,b*1.36),y+2.83),at(c,y+2.123),.086,wood,T.wood,4)
    }
    m.box(q(0,a*1.36),y+2.801,4.97,.22,.167,wood,T.wood,u,true)
    bench(tile,q(0,a*.94),a>0?u:rev(u),id+'/bench/'+a)
  }
  if(cover)cover(tile,p,u,y)
  else{
    for(let i=-5;i<=5;i++)m.box(q(i*.436,0),y+2.993,.113,.131,3.66,wood,T.wood,u,true)
    for(let j=0;j<10;j++){
      const a=q(r(-1.8,1.8),r(-1.26,1.26))
      m.flat(a,u,y+3.13+j*.011,1.22,1.16,0x597332,T.leaf)
      if(!(j%3)){
        const side=j%2?1:-1
        n.panel(q(r(-1.85,1.85),side*1.74),u,y+r(1.75,2.41),1.23,1.21,0x699735,T.ivy)
      }
    }
  }
  tile.shadows.push([p,3.69,2.55,Math.atan2(u[1],u[0])])
}

function parasol(tile,{p,u,id},r,c,cover,gathering){
  const m=tile.base,n=tile.near,y=tile.h(p)
  m.pole(p,y-.18,3.61,.067,wood,T.wood,7,.048)
  m.pole(p,y+.017,.143,.46,iron,T.metal,9,.26)
  m.pole(p,y+3.36,.16,.122,gold,T.metal,8,.068)
  if(cover)cover(tile,p,u,y,c,id)
  else for(let i=0;i<12;i++){
    const k=dir(i*TAU/12),j=dir((i+1)*TAU/12),a=add(p,k,2.32),b=add(p,j,2.32)
    const tone=i%2?c:cream
    m.tri(at(a,y+2.476),at(b,y+2.476),at(p,y+3.41),tone,T.cloth)
    m.wall(a,b,y+2.26,.222,tone,T.cloth)
    n.beam(at(a,y+2.46),at(p,y+3.31),.027,iron,T.metal,3)
    n.beam(at(add(p,k,1.21),y+2.872),at(p,y+2.38),.021,iron,T.metal,3)
  }
  m.pole(p,y+.74,.124,.91,brown,T.wood,12)
  m.pole(p,y+.856,.044,.94,cream,T.slab,12)
  tile.solid(p,p,y,.9,null,.94)
  tile.solid(p,p,y,3.52,null,.067)
  tile.shadows.push([p,2.85,2.79,0])
  const phase=r()*TAU
  for(let i=0;i<4;i++){
    // The seating animation keeps the player's body .713 m in front
    // of the chair. Leave that point and its radius clear of the table.
    const vector=dir(phase+i*TAU/4),axis=normal(vector),k=add(p,vector,r(2.04,2.14))
    const a=add(p,vector,.707)
    n.pole(a,y+.901,.019,.11,cream,T.slab,9)
    n.pole(a,y+.92,.131,.056,i%2?c:cream,T.metal,7,.074)
    if(i===3&&r()<.43)continue
    m.box(k,y+.386,.487,.086,.476,c,T.wood,axis,true)
    const back=add(k,vector,.204)
    m.box(back,y+.68,.47,.226,.045,c,T.wood,axis,true)
    const folding=gathering&&i<3&&gathering.cafes.some(t=>t.id===id&&dist(t.p,p)<.001)
    if(folding){
      for(const side of [-1,1]){
        const mid=add(k,axis,.193*side)
        for(const hand of [-1,1]){
          const foot=add(mid,vector,.204*hand),top=add(mid,vector,-.204*hand)
          n.beam(at(foot,Math.min(y-.04,tile.h(foot)-.018)),at(top,y+.4),.031,iron,T.metal,5)
        }
        n.beam(at(add(mid,vector,.2),y+.397),at(add(mid,vector,.2),y+.889),.031,iron,T.metal,5)
      }
    }else for(const leg of rect(k,axis,.39,.393)){
      const height=(leg[0]-k[0])*vector[0]+(leg[1]-k[1])*vector[1]>.1?.891:.39
      const foot=Math.min(y-.111,tile.h(leg)-.018)
      n.pole(leg,foot,y+height-foot,.033,iron,T.metal,4)
    }
    tile.obstacle(k,axis,.487,.476,y-.111,.583)
    tile.solid(add(back,axis,-.235),add(back,axis,.235),y+.472,.434,null,.024)
    const chair=id+'/chair/'+i
    const meeting=folding?{site:gathering.site,table:id,number:gathering.chairs.indexOf(chair)}:null
    tile.fixtures.push({id:chair,p:k,y:y+.475,floor:y,type:'seat',name:'Sit under parasol',
      front:rev(vector),depth:.55,span:.27,...meeting&&{meeting}})
  }
  if(r()<.34)tile.loot(id+'/lunch',add(p,u,.56),y+.909,'food','Café table',null,{place:'coffee',fitting:'market'})
}
function display(tile,node,r,h,c){
  const {p,u,seller}=node,n=tile.near,q=basis(p,u)
  if(seller==='grocery'||seller==='bakery'){
    const bread=seller==='bakery'
    for(let i=-1;i<=1;i++){
      const x=i*.981,a=q(x,-.964),color=bread?0xc3883f:[0xa7361b,0x90ab30,0xeea21a][i+1]
      n.box(a,h,.891,.117,.653,wood,T.wood,u)
      for(const side of [-1,1])n.box(q(x,-.958+side*.312),h+.088,.884,.084,.041,wood,T.wood,u)
      for(let j=0;j<(bread?5:10);j++){
        const a=q(x+((j%5)-2)*.158,-.96+(bread?0:j<5?-.119:.119)+r(-.044,.033))
        const col=scale(color,r(.8,1.13))
        if(bread){
          n.beam(at(add(a,normal(u),-.22),h+.18),at(add(a,normal(u),.22),h+.285),.074,col,T.slab,6,.057,true)
        }else{
          n.pole(a,h+.089,.11,.043,col,T.solid,5,.1)
          n.pole(a,h+.198,.072,.1,col,T.solid,5,.046)
        }
      }
    }
  }else if(seller==='florist'){
    for(let i=-2;i<=2;i++){
      const a=q(i*.603,-1.01)
      n.pole(a,h,.37,.124,0xbb6536,T.clay,8,.194)
      flowers(n,a,h+.33,r,[0xeeb629,0xca4640,0xecbdaf,cream,0xbb4b67][i+2])
    }
  }else if(seller==='books'){
    for(let i=-3;i<=3;i++){
      const x=i*.396,count=r.int(2,8)
      for(let j=0;j<count;j++){
        const k=q(x+r(-.044,.044),-.96+r(-.06,.06))
        n.box(k,h+j*.057,.277,.064,.38,r.pick([c,iron,cream,wood,0x652722]),T.cloth,u)
        n.panel(add(k,normal(u),-.193),u,h+j*.057+.007,.245,.039,cream,T.solid)
      }
    }
  }else if(seller==='clothes'){
    n.box(q(0,.91),h+1.13,3.64,.07,.094,iron,T.metal,u,true)
    for(let i=-4;i<=4;i++){
      const k=q(i*.37,.91),tone=scale(r.pick([iron,c,cream,brown]),r(.56,.96))
      n.pole(k,h+.938,.22,.029,gold,T.metal,4)
      n.box(k,h+.086,.319,.92,.49,tone,T.cloth,u)
      n.box(q(i*.37,-.95),h,.316,r(.074,.27),.396,tone,T.knit,u)
    }
    tile.obstacle(q(0,.91),u,3.279,.49,h+.086,1.114)
  }else{
    for(let i=0;i<5;i++){
      const a=q((i-2)*.574,-.92),k=add(a,normal(u),-.185)
      const height=r(.22,.433)
      if(seller==='coffee'){
        n.pole(a,h,height,.126,i%2?iron:cream,T.metal,8,.133)
        n.pole(a,h+height,.044,.131,gold,T.metal,8,.117)
        n.pole(a,h+height+.04,.071,.04,brown,T.metal,6)
      }else{
        n.box(a,h,.449,height,.36,i%2?c:iron,T.metal,u)
        n.panel(k,u,h+.035,.37,height*.67,0x252326,T.louver)
        n.box(add(k,u,.08),h+height-.057,.134,.047,.046,gold,T.metal,u)
      }
    }
  }
}
function stall(tile,node,r,c,style,index){
  const {lang,medina,canopy,header,panel}=style
  const {p,u,id,seller}=node,m=tile.base,n=tile.near,q=basis(p,u),y=tile.h(p),h=y+.973
  const [name,kind]=traders[seller]
  const old=!medina&&tile.district?.chinese&&tile.district.chinese!=='avenue'
  // Extend the downhill foot of each support without moving the
  // counter surface, its stock or the shared collision volumes.
  const drop=(a,w,d,base)=>{
    let low=base
    for(const corner of rect(a,u,w,d))low=Math.min(low,tile.h(corner)-.025)
    return base-low
  }
  const casework=(a,base,w,height,d,paint)=>{
    const extra=drop(a,w,d,base)
    m.box(a,base-extra,w,height+extra,d,paint,T.wood,u)
  }
  for(const sign of [-1,1]){
    for(const end of [-1,1]){
      const leg=q(end*2.03,sign*1.323)
      m.pole(leg,y-.21,2.97,.056,medina?brown:iron,medina?T.wood:T.metal,5)
      const extra=drop(leg,.372,.372,y-.18)
      m.pole(leg,y-.18-extra,.39+extra,.186,stone,T.slab,6,.121)
      tile.solid(leg,leg,y-.18,.39,null,.16)
      tile.solid(leg,leg,y+.21,2.55,null,.056)
      if(!canopy)n.beam(at(leg,y+2.64),at(q(end*2.03,0),y+(old?3.193:medina?3.407:3.73)),.053,brown,T.wood,4)
    }
    if(canopy||old||medina)continue
    const top=2.68,a=q(-2.42,sign*1.936),b=q(2.42,sign*1.936)
    m.quad(at(a,y+top),at(b,y+top),at(q(2.42,0),y+3.8),at(q(-2.42,0),y+3.8),c,T.awning,7,2.3)
    m.wall(a,b,y+2.39,.302,c,T.awning,7,.3)
    m.beam(at(a,y+2.393),at(b,y+2.393),.034,gold,T.metal,4)
    m.tri(at(q(sign*2.42,-1.936),y+top),at(q(sign*2.42,1.936),y+top),at(q(sign*2.42,0),y+3.8),c,T.cloth,2,1)
    m.wall(q(sign*2.42,-1.935),q(sign*2.42,1.935),y+2.39,.299,c,T.cloth)
    for(let j=0;j<14;j++){
      const a=-2.416+j*.345
      n.tri(at(q(a,sign*1.936),y+2.39),at(q(a+.345,sign*1.936),y+2.39),at(q(a+.17,sign*1.936),y+2.23),j%2?cream:c,T.cloth)
    }
  }
  if(canopy)canopy(tile,node,y,c,index)
  else if(medina)souqStall(tile,node,y,index)
  else if(old)coveredStall(tile,q,u,y)
  else m.beam(at(q(-2.51,0),y+3.801),at(q(2.51,0),y+3.801),.045,brown,T.wood)
  const title=marketTitle(lang,seller,name)
  if(header)header(tile,node,y,c,title)
  else{
    // A clear header leaves the lane visible from the stock side as well.
    m.box(q(0,-2.018),y+2.197,2.83,.542,.145,scale(c,.42),T.wood,u,true)
    const lettering=lang==='ar'?{local:title,rtl:true,ink:0xffde9f}:lang==='zh'?{ink:cream}:2
    tile.label(q(0,-2.099),u,y+2.233,2.706,.469,lang==='ar'?name.toUpperCase():title,scale(c,.51),-1,lettering)
    for(const s of [-1,1])n.box(q(1.29*s,-1.796),y+2.616,.123,.088,.423,iron,T.metal,u)
  }
  const counter=q(0,-.986)
  casework(counter,y-.156,3.68,1.074,.798,brown)
  m.box(counter,y+.865,3.83,.108,.891,wood,T.wood,u,true)
  if(panel)panel(tile,node,y,c)
  else if(!medina)m.panel(q(0,-1.392),u,y+.107,3.67,.731,old?0x812e21:c,old?T.wood:T.awning,9,1.15)
  for(const t of [-1,1]){
    const crate=q(t*1.571,.93)
    casework(crate,y-.12,.761,.826,.714,wood)
    tile.obstacle(crate,u,.761,.714,y-.12,.826)
  }
  tile.obstacle(counter,u,3.83,.891,y-.156,1.129,id)
  tile.shadows.push([p,3.31,2.8,Math.atan2(u[1],u[0])])
  if(!style.goods?.(tile,node,h,r,c))display(tile,node,r,h,c)
  tile.loot(id,counter,h,kind,name,null,{place:seller,fitting:'shelf',counter:true,court:true})
}
