import {at,scale} from './geo.js'
import {T} from './surfaces.js'
import {courtyardGate} from './arabian-houses.js'
import {hallWall} from './arabian-headwalls.js'
import {carriageBays} from './arabian-carriage-walls.js'
import {pointedArch} from './arabian-souk.js'
import {dryingRack} from './balcony-fittings.js'
import {villaFinish,villaFrame,villaShell} from './arabian-villa-forms.js'

const sides=[-1,1]
const brass=0xbe8950

// In a single-storey garden house the shade extends beyond the terrace.
// The rear bearing rests on the eave. Keep the fly roof, shade and every
// return outside the existing playable roof and its equipment.
function shade(tile,a,w,plan,finish){
  const {l,r,d,high,count}=plan
  const {q,u,top}=w,{wood,stone,glaze}=finish
  const m=tile.base,n=tile.near
  if(w.levels===1&&!w.store){
    // A broad cedar eave shades the full approach to a low garden home.
    const length=w.len-.216,reach=Math.min(d-.079,1.074),steps=Math.ceil(length/1.234)
    m.panel(q(w.len/2,reach),u,top-.23,length,.113,wood,T.woodwork)
    m.flat(q(w.len/2,reach*.5),u,top-.23,length,reach,scale(wood,.742),T.boards,length,reach)
    for(let i=0;i<=steps;i++){
      const x=.108+length*i/steps
      n.beam(at(q(x,.065),top-.297),at(q(x,reach+.091),top-.297),.073,wood,T.woodwork,4,.073,true)
    }
  }
  const opaque=(a.seed>>>9)%3===1
  const base=top+.281,h=high-.17-base,step=(r-l)/count
  const depth=d-.084
  for(let i=0;i<count;i++){
    const x=l+step*(i+.5),span=step-.26
    m.panel(q(x,depth),u,base,span,h,wood,T.screen,Math.ceil(span/.204),Math.ceil(h/.204))
    if(opaque)n.panel(q(x,depth-.084),u,base,span,h,scale(wood,.63),T.louver,1,h*1.69)
    if(i){
      m.panel(q(x-step/2,depth),u,base,.262,h,stone,T.ashlar)
      n.panel(q(x-step/2,d+.018),u,base,.099,h,glaze,T.azulejo,1,Math.ceil(h/.137))
    }
  }
  m.flat(q((l+r)/2,d*.5),u,top-.117,r-l,d,scale(wood,.737),T.boards,r-l,d)
  const sticks=Math.ceil((r-l)/.488)
  for(let i=0;i<sticks;i++){
    const x=l+(i+.5)*(r-l)/sticks
    n.beam(at(q(x,.043),high-.086),at(q(x,d+.104),high-.086),.068,wood,T.woodwork,4,.068,true)
  }
  n.panel(q((l+r)/2,d+.034),u,high-.127,r-l,.083,glaze,T.azulejo,Math.ceil((r-l)/.142),1)
}

// A terracotta trough hangs from the outside of a handrail. The foliage
// turns down over its lip, leaving even a low sash fully open.
function flowers(n,w,x,b,d,seed){
  const {q,u}=w
  const clay=seed%2?0xba572c:0x9f4129,blossom=seed%3?0xb62353:0xf7c458
  n.box(q(x,d-.01),b+.328,1.085,.229,.184,clay,T.clay,u,true)
  n.box(q(x,d-.01),b+.557,1.146,.057,.236,scale(clay,1.29),T.clay,u)
  n.flat(q(x,d-.01),u,b+.617,1.069,.164,0x45271a,T.gravel)
  for(let i=0;i<4;i++){
    const t=x+(i-1.5)*.279,tip=b+.748-.018*((seed+i*7)%4)
    const stem=(s,h,z)=>at(q(t+s,d+z),tip+h)
    n.quad(stem(-.201,-.137,-.056),stem(.242,-.113,-.068),
      stem(.194,.042,.079),stem(-.226,.026,.051),i%2?0x677d31:0x3d6127,T.leaf)
    n.quad(stem(-.226,.026,.051),stem(.194,.042,.079),
      stem(.11,-.291,.14),stem(-.146,-.232,.131),0x4c772d,T.leaf)
    n.quad(stem(-.069,-.043,.119),stem(.015,-.112,.135),
      stem(.088,-.052,.144),stem(.013,.029,.124),blossom,T.cloth)
  }
}

// The existing sash is the clear opening on every floor. Returns, shafts
// and shutters fit in the opaque strip between adjacent rooms.
function gallery(tile,a,w,plan,finish,level){
  const {q,u,len,cols,dy,y,windows}=w
  const {l,r,d,colour,count,first}=plan
  const {stone,timber,modern,glaze,wood}=finish
  const m=tile.base,n=tile.near
  const step=len/cols,b=y+level*dy,c=(l+r)/2,span=r-l
  const shade=scale(wood,.656),arched=!modern&&!timber
  m.flat(q(c,d*.5),u,b-.117,span,d,shade,T.boards,span,d)
  n.flat(q(c,d*.5),u,b+.071,span,d,stone,T.ashlar,span,d)
  m.panel(q(c,d-.077),u,b+.072,span-.281,.543,wood,T.screen,Math.round(span/.194),3)
  n.panel(q(c,d+.029),u,b-.096,span,.139,glaze,T.azulejo,Math.ceil(span/.165),1)
  const seed=(a.seed+level*13)>>>0,x0=l+(.5+(seed>>>7)%count)*span/count
  if(!finish.cold&&seed%4===1)flowers(n,w,x0,b,d,seed)
  else if(finish.walkup&&seed%5===2)dryingRack(tile,w,x0,b,step-.381,d-.041,seed)
  else if(seed%8===3)n.panel(q(x0,d+.043),u,b+.086,.823,.627,glaze,T.rug)
  for(let i=1;i<count;i++){
    const x=step*(first+i)
    if(arched){
      m.panel(q(x,d-.009),u,b+2.533,.328,dy-2.642,stone,T.ashlar)
      n.panel(q(x,d+.013),u,b+2.603,.214,.214,glaze,T.azulejo)
      m.pole(q(x,d-.097),b+.087,2.465,.123,stone,T.ashlar,7,.094)
      for(const h of [b+.11,b+2.401])n.box(q(x,d-.088),h,.341,.148,.327,stone,T.ashlar,u)
      n.pole(q(x,d-.097),b+2.348,.077,.144,brass,T.brass,7,.162)
    }else{
      m.panel(q(x,d),u,b+.074,.157,dy-.185,colour,modern?T.limewash:T.woodwork)
      n.wall(q(x+.072,d-.247),q(x+.072,d),b+.074,dy-.185,shade,T.woodwork)
    }
  }
  for(const o of windows){
    if(o.level!==level||o.k<first||o.k>=first+count)continue
    const {x,base,h}=o,head=base+h+.024
    if(arched){
      const rise=b+dy-.182-head
      if(rise>.21)pointedArch(tile,q,x,step*.5-.157,d-.242,d,head,rise,stone,glaze,.067)
      continue
    }
    // A slatted side cheek and a pierced upper light keep the glazing
    // unobstructed. The deep shade of the soffit remains visible below.
    const room=(step-o.w)*.5-.196
    if(room>.097)for(const sign of sides){
      const edge=x+sign*(o.w*.5+.012)
      const end=edge+sign*(room-.019)
      m.wall(q(edge,d-.249),q(end,d-.097),base-.117,h+.157,wood,T.louver,1,h*.79)
      n.panel(q(edge,d-.217),u,base-.154,.022,h+.216,glaze,T.wood)
    }
    const hLight=b+dy-.171-head
    if(hLight>.108){
      m.panel(q(x,d-.063),u,head,step-.289,hLight,wood,T.screen,Math.round(step/.219),Math.ceil(hLight/.208))
      n.panel(q(x,d-.047),u,head,step-.227,.066,modern?brass:glaze,T.woodwork)
    }
  }
}

function loggia(tile,a,w,plan,finish){
  const {l,r,d,high,low,floor,count}=plan
  const {q,u,levels}=w,{flat,wood,modern}=finish
  const m=tile.base,n=tile.near
  villaShell(w,plan,finish,(p,q,b,t,c,mat)=>{
    m.wall(p,q,b,t-b,c,mat===6?T.woodwork:T.limewash)
  })
  if(flat)shade(tile,a,w,plan,finish)
  else m.flat(q((l+r)/2,d*.5),u,high-.171,r-l,d,scale(wood,.717),T.boards,r-l,d)
  for(let i=floor;i<levels;i++)gallery(tile,a,w,plan,finish,i)
  if(modern){
    n.panel(q((l+r)/2,d+.028),u,low+.014,r-l-.295,.049,0xffd38e,T.shopLamp)
  }else for(let i=0;i<=count;i++){
    const x=l+.113+(r-l-.226)*i/count
    n.beam(at(q(x,.06),low-.366),at(q(x,d-.137),low+.014),.082,wood,T.woodwork,4)
  }
}

function casement(tile,a,w,o,finish){
  const {q,u,front,len,cols,gap}=w,{x,base,h,level}=o
  const {glaze,wood,stone,modern}=finish
  const m=front?tile.base:tile.near,n=tile.near
  let margin=len/cols*.5-o.w*.5
  if(!level)for(const cut of w.holes)if(cut.door)
    margin=Math.min(margin,Math.abs(x-cut.x)-(cut.w+o.w)*.5-.181)
  if(margin<.076)return
  const jamb=Math.min(margin*.796,.147),span=o.w+2*jamb
  const head=base+h,d=Math.min(gap-.116,front?.297:.178)
  const trim=modern?wood:stone
  m.panel(q(x,d),u,base-.126,span,.113,trim,T.ashlar)
  n.flat(q(x,d*.5),u,base-.013,span,d,stone,T.ashlar)
  if(!front&&level>1){
    if((a.seed+o.k)%3!==1)n.panel(q(x,d),u,head+.04,span,.175,glaze,T.fret,Math.ceil(span/.234),1)
    else n.panel(q(x,d),u,head,span,.103,trim,T.ashlar)
    return
  }
  for(const side of sides){
    const edge=x+o.w*.5*side
    m.wall(q(edge,.038),q(edge,d),base,h,scale(trim,.63),T.plaster)
    n.panel(q(edge+side*jamb*.5,d),u,base,jamb,h,trim,modern?T.woodwork:T.ashlar)
    if(margin<.361||!front||gap<.612||(a.seed+o.k+level)%4===1)continue
    const wing=Math.min(margin-.088,.514)
    n.wall(q(edge+side*.052,d+.019),q(edge+side*wing,d+.142),base,h,modern?wood:glaze,T.louver)
  }
  m.flat(q(x,d*.5),u,head,span,d,scale(wood,.718),T.woodwork)
  m.panel(q(x,d),u,head,span,.126,trim,modern?T.wood:T.ashlar)
  if(front&&!o.retail&&w.y+(level+1)*w.dy-head>.563){
    n.panel(q(x,.103),u,head+.129,o.w,.267,wood,T.screen,Math.ceil(o.w/.213),1)
    m.panel(q(x,.116),u,head+.126,span,.307,glaze,modern?T.fret:T.arch,modern?Math.ceil(span/.381):1,1)
  }
}

export function villaWall(tile,f,a,w){
  if(w.dock)return
  const finish=villaFinish(f,a),plan=villaFrame(a,w,finish)
  const {wood,stone,timber,glaze}=finish
  const {q,u,top,len,gap,front,y,windows}=w
  if(front&&!w.store)courtyardGate(tile,a,w,finish,plan&&plan.low-.044)
  if(gap<.324)return
  if(w.home&&!front)carriageBays(tile,f,a,w,finish)
  if(w.pitched)hallWall(f,a,w,tile)
  if(plan)loggia(tile,a,w,plan,finish)
  const d=Math.min(.288,gap-.078)
  tile.base.panel(q(len/2,d),u,top-.18,len-.024,.167,timber?wood:stone,timber?T.woodwork:T.ashlar)
  tile.near.flat(q(len/2,d*.5),u,top-.18,len-.024,d,scale(wood,.83),T.boards,len,d)
  if(front)tile.near.panel(q(len/2,d+.009),u,top-.15,len-.031,.103,glaze,T.azulejo,Math.ceil(len/.198),1)
  for(const x of [.106,len-.106]){
    if(w.holes.some(o=>o.door&&Math.abs(o.x-x)<o.w*.5+.115))continue
    tile.near.panel(q(x,.081),u,y,.194,top-y-.18,timber?wood:stone,timber?T.woodwork:T.quoin,.98,(top-y)/.636)
  }
  for(const o of windows){
    if(plan&&o.level>=plan.floor&&o.k>=plan.first&&o.k<plan.first+plan.count)continue
    casement(tile,a,w,o,finish)
  }
}
