import {at,hash,scale,TAU} from './geo.js'
import {T} from './surfaces.js'
import {farmRoof} from './arabian-farm-roofs.js'

const names={
  gambrel:'مخزن التبن',oast:'مجفف الجنجل',dairy:'محلب الأبقار',elevator:'صومعة الحبوب',
  stable:'إسطبل الخيل',press:'معصرة البستان',mill:'طاحونة الهواء',
  honey:'بيت العسل',nursery:'مشتل',smokehouse:'بيت تدخين اللحوم',
  'seed-bank':'بنك البذور','wind-power':'محطة طاقة الرياح','solar-power':'محطة الطاقة الشمسية',
  'weather-station':'محطة الأرصاد',sawmill:'منشرة الخشب'
}
const sands=[0xc6986d,0xd2ae7f,0xc38962,0xcb9969]
const limes=[0xe2d7ba,0xd2c3a2,0xd9d1b6,0xe1cfac]
const colours=[0x195963,0x274966,0x235849,0x7d3726]
const sides=[-1,1],cream=0xffe9b9,brass=0xcd9849

// The catchment determines the masonry and roof. The house and its
// outbuildings share one batch of lime and one joinery colour.
function materials(f,city,model){
  const seed=hash(f.id.slice(0,f.id.lastIndexOf('/')),city.key)
  const cold=city.frozen||city.mountain,wet=cold||city.humid||city.biome==='forest'
  const clay=!wet&&(city.arid||city.biome==='savanna'||city.biome==='steppe')
  const {field,house}=model,id=model.id||model.storageFor
  const paint=field?0x215464:cold?0x753d29:colours[(seed>>>5)%4]
  const wood=cold?0x603829:clay?0x6b3922:0x593429
  const stone=clay?0xf3d09c:cold?0xdec8a1:0xeee1bf
  const c=field?0xd8d4bd:cold?0xbea385:(clay?sands:limes)[seed%4]
  const tex=field?T.plaster:cold?T.ashlar:clay?T.plaster:T.limewash
  const cover=cold?0x655951:wet?0xa25037:clay?scale(c,.871):0x66807c
  const skin=cold?T.seam:wet?T.clay:clay?T.slab:T.seam
  const finish={c,tex,trim:stone}
  const title=model.storageFor?id==='sawmill'?'مخزن الأخشاب':'مخزن الأجهزة':names[id]
  return {finish,id,field,house,title,cold,wet,clay,paint,wood,stone,skin,cover}
}

// Cut the stone plinth at the actual doorway. Set each pier in the
// masonry between the windows and keep both address plates uncovered.
function courses(tile,w,t){
  const {q,u,len,mid,front,y,top,dw,cols}=w,{stone,wood,paint,field,clay}=t
  const m=tile.base,n=tile.near,bed=scale(stone,.674)
  const runs=front?[[0,mid-dw*.5-.08],[mid+dw*.5+.08,len]]:[[0,len]]
  for(const [l,r] of runs){
    const b=Math.min(y-.143,tile.h(q(l)),tile.h(q(r)))-.057
    m.wall(q(l,.077),q(r,.077),b,y+.526-b,bed,T.ashlar,(r-l)*.612,(y+.526-b)*.612)
    n.wall(q(l,.084),q(r,.084),y+.463,.089,paint,T.enamel)
  }
  const step=len/cols
  for(let i=0;i<=cols;i++){
    const end=i===0||i===cols,x=!i?.121:i===cols?len-.121:i*step
    if(front&&Math.abs(x-mid)<1.706)continue
    const width=end?.231:clay?.343:.223
    const a=x-width*.5,b=x+width*.5,d=clay?.241:.178
    const foot=Math.min(y-.143,tile.h(q(a,d)),tile.h(q(b,d)))-.057
    m.panel(q(x,d),u,foot,width,top-foot-.158,field?paint:stone,field?T.metal:T.ashlar,1,2)
    for(const edge of [a,b])m.wall(q(edge,0),q(edge,d),foot,top-foot-.158,bed,T.ashlar)
    n.panel(q(x,d+.008),u,y+.116,width-.037,.448,wood,T.ashlar)
    if(end&&!field)n.panel(q(x,d+.013),u,y+.711,width-.062,top-y-1.031,paint,T.azulejo,1,13)
  }
  m.box(q(len*.5,.146),top-.217,len,.213,.341,field?paint:wood,field?T.enamel:T.woodwork,u,true)
  n.panel(q(len*.5,.322),u,top-.198,len,.142,clay?stone:paint,clay?T.fret:T.azulejo,Math.ceil(len/.24),1)
}

// Shallow grilles and arched air holes belong to the solid spandrel,
// never the breakable sash. Industrial panes leave room for paired vents.
function opening(tile,w,t,o){
  const {q,u,y,dy}=w,{paint,stone,wood,field,house}=t,{x,w:width,base,h,level}=o
  const m=tile.base,n=tile.near,side=width*.5+.073
  const head=base+h,span=width+.257
  for(const s of sides){
    const end=x+s*span*.5
    n.wall(q(end,0),q(end,.179),base-.119,h+.251,wood,T.woodwork)
    n.panel(q(x+s*side,.139),u,base-.017,.116,h+.071,field?paint:wood,field?T.metal:T.woodwork)
  }
  m.panel(q(x,.179),u,base-.119,span,.118,stone,T.ashlar)
  for(const lift of [-.119,-.001])n.flat(q(x,.0895),u,base+lift,span,.179,stone,T.ashlar)
  const depth=field?.26:house?.371:.469
  m.flat(q(x,depth*.5),u,head+.024,span,depth,wood,T.boards)
  n.flat(q(x,depth*.5),u,head+.132,span,depth,field?paint:wood,T.boards)
  m.panel(q(x,depth),u,head+.024,span,.108,field?paint:wood,field?T.enamel:T.woodwork)
  const high=y+(level+1)*dy-.294,rise=high-head-.163
  if(rise<.151)return
  const paired=t.id==='stable'||t.id==='press'||t.id==='mill'
  const count=paired?2:1,bay=width/count
  for(let i=0;i<count;i++){
    const centre=x+bay*(i+.5-count*.5)
    const b=head+.163,wide=bay-.136
    m.panel(q(centre,.108),u,b,wide,rise,wood,T.louver)
    if(field)n.panel(q(centre,.121),u,b+.021,wide-.051,rise-.044,paint,T.screen,9,4)
    else if(!paired&&!house){
      m.panel(q(centre,.132),u,b,wide,rise,paint,T.screen,9,4)
      for(const off of [-.5,-.166,.166,.5])n.panel(q(centre+wide*off,.149),u,b,.092,rise,stone,T.ashlar)
      n.panel(q(centre,.151),u,b+rise-.103,wide+.108,.135,stone,T.ashlar)
    }else{
      n.panel(q(centre,.121),u,b+.018,wide-.063,rise-.048,paint,T.screen,Math.round(wide/.213),house?2:5)
      if(paired)m.panel(q(centre,.143),u,b,bay,rise,stone,T.arch)
    }
  }
}

// One canopy replaces both the farm sign and the garden roof. The
// measured rain shelter stays on the door even where a wider verandah
// needs the existing deck posts. A short bracket carries the other eaves.
function canopy(tile,{wall:w,palette:t,width,depth}){
  const {mid,u,q,y,awning,flip,dw}=w,{stone,wood,paint,id,title,wet,field}=t
  const m=tile.base,n=tile.near
  const d=Math.max(awning.depth,depth||0),span=Math.max(awning.span,width||0),r=span*.5
  const p=(x,z,h)=>at(q(mid+x,z),y+h)
  const rise=field?.042:wet?.276:.087
  const material=field?T.seam:wet?T.clay:T.boards,colour=field?paint:wet?t.cover:scale(wood,1.527)
  m.flat(q(mid,d*.5),u,y+2.571,span,d,wood,T.boards,span*.71,d*.71)
  for(const s of sides){
    const x=r*s
    m.quad(p(0,0,3.061+rise),p(0,d,2.992+rise),p(x,d,2.992),p(x,0,3.061),colour,material,d,span*.25)
    m.tri(p(0,d,2.992),p(0,d,2.992+rise),p(x,d,2.992),paint,T.wood)
    m.quad(p(x,0,2.571),p(x,d,2.571),p(x,d,2.992),p(x,0,3.061),wood,T.woodwork)
    const arm=(dw*.5+.136)*s
    n.box(q(mid+arm,.225),y+2.213,.138,.142,.133,field?paint:wood,T.metal,u,true)
    n.beam(p(arm,.252,2.287),p(arm,d-.081,2.589),.053,field?paint:wood,field?T.metal:T.wood,4)
    if(width){
      const support=(width*.5-.224)*s
      m.box(q(mid+support,depth-.174),y+2.523,.324,.068,.32,stone,T.ashlar,u,true)
    }
  }
  m.box(q(mid,d),y+2.552,span,.449,.164,paint,T.enamel,u,true)
  const W=Math.min(span-.343,Math.max(1.417,title.length*.193+.287))
  tile.label(q(mid,d+.088),u,y+2.58,W,.392,title,paint,flip,{ink:cream,rtl:true})
  for(const s of sides){
    const run=(span-W)*.5-.097
    if(run<.137)continue
    const x=(r-(run+.061)*.5)*s
    if(id==='honey'&&run>.819){
      for(let j=0;j<6;j++){
        const corner=i=>p(x+.181*Math.cos(i*TAU/6),d+.105,2.778+.181*Math.sin(i*TAU/6))
        n.beam(corner(j),corner(j+1),.027,brass,T.brass,5)
      }
    }else n.panel(q(mid+x,d+.091),u,y+2.598,run,.352,stone,field?T.fret:T.azulejo,Math.round(run/.245),1)
  }
}

function entrance(tile,w,door,t){
  const {q,u,mid,y,dw}=w,{field,house,wood,paint,stone}=t
  const m=tile.base,n=tile.near
  for(const s of sides){
    const x=mid+s*(dw*.5+.097)
    m.panel(q(x,.216),u,y+.012,.176,2.554,field?paint:stone,field?T.metal:T.ashlar)
    n.panel(q(x,.224),u,y+.23,.104,2.211,field?brass:paint,field?T.mark:T.azulejo,1,14)
    if(field)continue
    m.box(q(x,.242),y+1.849,.158,.337,.151,wood,T.brass,u,true)
    n.panel(q(x,.321),u,y+1.892,.117,.232,0xffd495,T.light)
    n.panel(q(x,.332),u,y+1.892,.117,.232,wood,T.screen,1,2)
  }
  const g={wall:w,palette:t,paint,stain:stone,timber:true,draw:canopy}
  if(house&&door&&tile.doors){
    const covers=tile.porchCovers??=new Map()
    covers.set(door,g)
  }else canopy(tile,g)
}

function front(tile,f,hall,wall,name,door){
  const t=hall.exterior.palette
  courses(tile,wall,t)
  for(const o of wall.windows)opening(tile,wall,t,o)
  if(wall.front)entrance(tile,wall,door,t)
}

export function arabianFarm(f,city,model){
  const palette=materials(f,city,model)
  if(!palette.title)return
  return {finish:palette.finish,palette,front,roof:(k,original)=>farmRoof(k,original,palette)}
}
