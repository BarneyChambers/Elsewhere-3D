import {add,at,hash,random,rect,scale,segDist2,normal,dot,sub} from './geo.js'
import {districtFor} from '../Elsewhere/src/districts.js'
import {T} from './mesh.js'
import {cityAt} from './regions.js'
import {stalls,stallKind} from './yard-stock.js'

const amber=0xc1914c,trim=0xefdeba,brass=0xd1a351,steel=0x45494a,dark=0x2c2921
const spines=[0xab412d,0xe3b148,0x234e5c,0x849781,0xe5caa6,0x844540,0x443842,0x236a6c]
// Only the painted board changes language. The same household still
// offers its original items under the same storage and journal keys.
const signs={
  ru:{pantry:'С ГРЯДКИ',cuttings:'РАССАДА',books:'КНИГИ',records:'ОБМЕН КАССЕТ',clothes:'ОДЕЖДА ДАРОМ'},
  zh:{pantry:'农家鲜果',cuttings:'花苗',books:'图书交换',records:'磁带互换',clothes:'衣物赠送'},
  ar:{pantry:'من المزرعة',cuttings:'شتلات',books:'تبادل الكتب',records:'تبادل الأشرطة',clothes:'ملابس مجانية'}
}
function painter(tile,g,p,y,r,kind){
  const {u,out,facing}=g
  const m=tile.base,n=tile.near
  const paint=r.pick([0x9b3526,0x1a5d62,0xae661e,0x38566b,0x47715b])
  const wood=r.pick([0x785133,0x9b744c,0x6d4d40,0x765535])
  const q=(x,z)=>add(add(p,u,x),out,z)
  const a=(x,z,b)=>at(q(x,z),y+b)
  const block=mesh=>(x,z,b,w,h,d,c=wood,t=T.wood)=>mesh.box(q(x,z),y+b,w,h,d,c,t,u,true)
  const box=block(m),detail=block(n)
  const tag=(b,z,w,h,fallback)=>{
    const lang=districtFor(g.f.tags)?.region||cityAt(tile.world,g.id,g.o)?.lang
    const title=signs[lang]?.[kind]
    if(title)tile.label(q(0,z),facing,y+b,w,h,title,paint,-1,{ink:trim,rtl:lang==='ar'})
    else tile.label(q(0,z),facing,y+b,w,h,fallback,paint)
  }
  const legs=(ix,iz,b,h,d=.092)=>{
    for(const x of [-ix,ix])for(const z of [-iz,iz]){
      box(x,z,b,d,h-b,d)
    }
  }
  return {m,n,u,paint,wood,r,q,a,y,box,detail,tag,legs}
}

function pantry({m,n,paint,wood,q,a,y,box,detail,tag,legs,r}){
  legs(.885,.341,-.142,1.967)
  box(0,0,.127,1.81,.694,.728,paint,T.siding)
  box(0,0,.785,1.984,.083,.869,wood)
  tag(.317,.369,1.349,.311,'FARM  FRESH')
  // Canvas roof with twin eaves, a cut valance and timber gables.
  for(const s of [-1,1]){
    m.quad(a(-1.066,.522*s,1.949),a(1.066,.522*s,1.949),a(1.066,0,2.24),a(-1.066,0,2.24),paint,T.awning,5,2)
    m.wall(q(-1.066,.522*s),q(1.066,.522*s),y+1.785,.165,paint,T.awning,5,.65)
    n.wall(q(-1.066,.522*s),q(1.066,.522*s),y+1.728,.064,trim,T.lace,10,1)
    const x=.885*s
    m.tri(a(x,-.522,1.949),a(x,.522,1.949),a(x,0,2.24),wood,T.siding)
    detail(x,0,1.853,.099,.106,1.034,scale(wood,.82))
    detail(0,s*.36,.67,1.81,.048,.062,amber)
  }
  const f=r.pick([0xbd3821,0xe3b252,0xacc24d])
  box(-.372,0,.868,.845,.146,.594,amber)
  for(let i=0;i<4;i++)for(let j=0;j<3;j++){
    const p=q(-.673+.19*i+r(-.03,.03),-.18+j*.169+r(-.019,.019))
    const hue=scale(f,r(.68,1.21))
    n.pole(p,y+1.006,.056,.065,hue,T.solid,7,.083,false)
    n.pole(p,y+1.062,.037,.083,scale(hue,1.07),T.solid,7,.043)
    const top=at(p,y+1.095)
    n.tri(top,at(add(p,[.054,-.024]),y+1.137),at(add(p,[.022,.014]),y+1.123),0x526d26)
  }
  for(let j=0;j<2;j++)for(let i=0;i<3;i++){
    const x=.173+i*.211,z=j*.244-.114,p=q(x,z),h=.157+.079*j
    n.pole(p,y+.87,h,.085,j?0xb46323:0x922914,T.metal,7,.079)
    n.pole(p,y+.87+h,.026,.082,trim,T.enamel)
    n.pole(p,y+.909,h*.446,.086,trim,T.enamel,7,.084,false)
    // A fruit stamp on the cream band sits directly above the counter.
    const b=.909+h*.205,mark=(dx,lift)=>a(x+dx,z+.087,b+lift)
    n.quad(mark(-.024,0),mark(0,.021),mark(.024,0),mark(0,-.024),j?0xc57912:0xb42f20)
    n.tri(mark(0,.021),mark(.016,.032),mark(.017,.021),0x4d7132)
  }
}
function cuttings({n,u,q,a,y,paint,r,box,detail,tag,legs}){
  legs(.615,.231,-.157,.82)
  box(0,0,.182,1.374,.085,.57,paint)
  box(0,0,.713,1.464,.093,.672)
  box(0,.253,.374,1.348,.317,.061,paint)
  tag(.421,.293,1.074,.201,'CUTTINGS')
  box(0,-.242,.805,1.361,.53,.065,paint,T.siding)
  box(0,-.224,1.293,1.465,.057,.192,paint)
  for(let i=-2;i<=2;i++){
    const x=i*.256,h=r(.145,.261),p=q(x,.072)
    const c=r.pick([0xb96538,0xc6945b,0xa9502e])
    n.pole(p,y+.81,h,.076,c,T.clay,7,.112)
    n.pole(p,y+.78+h,.04,.119,c,T.clay,7,.118)
    n.pole(p,y+.824+h,.004,.102,0x3c261b,T.gravel,7)
    const tint=r.pick([0x6d8832,0x879348,0x366243,0x4c6c35])
    for(let j=0;j<4;j++){
      const s=j%2===0?-1:1,t=j<2?1:-1
      const tip=r(.12,.318)+.807+h
      n.tri(a(x-.038,.058,.816+h),a(x+.038,.115,.816+h),a(x+s*.118,.07+t*.127,tip),scale(tint,r(.7,1.33)),T.cloth)
    }
    n.panel(q(x,-.201),u,y+1.057,.182,.196,scale(trim,r(.67,1.14)),T.cloth)
    for(const s of [-1,1]){
      const tip=a(x+s*.068,-.195,1.214)
      n.tri(a(x,-.195,1.103),a(x+s*.054,-.195,1.155),tip,s<0?0x577336:tint)
    }
    n.panel(q(x,-.195),u,y+1.078,.143,.014,paint)
    detail(x,.155,.578,.031,.196,.124,amber)
    detail(x,.221,.606,.189,.023,.044,brass,T.metal)
  }
}
function books({m,n,paint,r,u,q,a,y,box,detail,tag}){
  box(0,0,-.124,.184,1.013,.184)
  box(0,0,.798,.796,.704,.394,paint)
  box(0,0,.773,.867,.091,.459,trim)
  box(0,.188,.878,.736,.584,.051,dark)
  for(const s of [-1,1]){
    const z=.261*s
    m.tri(a(-.423,z,1.477),a(.423,z,1.477),a(0,z,1.795),paint,T.siding)
    m.quad(a(.468*s,-.318,1.462),a(.468*s,.318,1.462),a(0,.318,1.814),a(0,-.318,1.814),0x594133,T.seam)
    detail(.369*s,.222,.871,.044,.579,.049,trim)
    n.beam(a(0,0,.461),a(.331*s,0,.809),.036,trim,T.wood,4)
  }
  for(let j=0;j<2;j++){
    const b=.888+j*.29
    detail(0,.224,b-.026,.765,.036,.106,trim)
    for(let i=0;i<12;i++){
      const x=-.302+i*.054,h=r(.133,.25)
      n.panel(q(x,.224),u,y+b+.01,.051,h,r.pick(spines),T.cloth)
      n.panel(q(x,.229),u,y+b+h-.027,.041,.012,brass)
    }
  }
  tag(1.434,.27,.589,.133,'LIBRARY')
}

function luggage({box,detail,paint,r}){
  for(const [x,z,b,w,h,d,c] of [[0,0,-.134,1.396,.591,.775,paint],[-.184,-.044,.457,.929,.35,.56,r.pick(spines)],[.482,.046,.457,.316,.442,.518,0x824037]]){
    const t=b+h
    box(x,z,b,w,h,d,c,T.clothDark)
    box(x,z,t-h*.31,w+.013,.044,d+.013,amber)
    for(const s of [-1,1]){
      const l=x+s*w*.347
      detail(l,z,b,.046,h+.006,d+.024,0x593322,T.cloth)
      detail(l,z+d/2+.021,t-.146,.052,.077,.008,brass,T.metal)
    }
    if(w>.54){
      detail(x,z+d/2+.035,t-.193,.191,.039,.04,dark,T.clothDark)
      for(const s of [-1,1])detail(x+.093*s,z+d/2+.019,t-.2,.033,.06,.062,brass,T.metal)
    }
  }
}
function records({n,u,q,y,r,paint,box,detail,tag,legs}){
  legs(.73,.267,-.14,.69,.081)
  box(0,0,.681,1.819,.086,.754,paint)
  box(0,.269,.389,1.491,.275,.085,paint)
  tag(.421,.316,1.164,.206,'TAPE  SWAP')
  box(-.359,0,.769,.894,.207,.637,amber)
  for(let j=-1;j<2;j++)for(let i=0;i<8;i++){
    const b=.979+(i%2)*.018,x=-.36+j*.262,z=-.261+i*.069
    n.panel(q(x,z),u,y+.974,.242,b-.855,r.pick(spines),T.cloth)
    n.panel(q(x,z+.004),u,y+b+.059,.212,.023,trim)
    if(i===7)for(const s of [-1,1])n.panel(q(x+s*.053,z+.004),u,y+b+.009,.032,.031,dark)
  }
  // Twin speakers flanking a split tape window and tuning scale.
  box(.457,-.031,.769,.703,.389,.236,steel,T.metal)
  detail(.457,-.031,1.264,.419,.035,.043,steel,T.metal)
  for(const s of [-1,1]){
    const x=.457+s*.216
    detail(x,-.031,1.157,.035,.141,.043,steel,T.metal)
    n.panel(q(x,.093),u,y+.805,.199,.218,dark,T.louver)
  }
  detail(.457,.093,.81,.219,.178,.02,0x191918,T.metal)
  detail(.457,.105,.901,.166,.04,.017,0xb59167)
  detail(.457,.088,1.058,.626,.028,.034,trim,T.metal)
}
function clothes({n,q,a,box,detail,paint,r,tag}){
  for(const s of [-1,1]){
    box(.731*s,0,-.151,.08,1.944,.083,steel,T.metal)
    box(.731*s,0,-.13,.12,.247,.74,steel,T.metal)
  }
  box(0,0,1.741,1.632,.053,.06,brass,T.metal)
  box(0,0,.091,1.488,.349,.602,paint,T.siding)
  tag(.153,.311,1.147,.205,'FREE  CLOTHES')
  for(let j=-1;j<=1;j++){
    const x=j*.451,h=r(.592,.982),tone=r.pick(spines)
    detail(x,0,1.591,.014,.162,.012,steel,T.metal)
    for(const s of [-1,1]){
      n.beam(a(x,0,1.633),a(x+s*.192,0,1.506),.018,amber,T.wood,4)
      n.beam(a(x+s*.134,0,1.49),a(x+s*.204,.094,1.54-h*.76),.069,tone,T.cloth,5,.049,true)
    }
    box(x,0,1.552-h,.292,h,.181,tone,j?T.cloth:T.plaid)
    detail(x,.091,1.57-h,.013,h-.048,.017,scale(tone,.49),T.knit)
    detail(x,0,1.507,.174,.062,.204,scale(tone,1.38),T.knit)
  }
}
const build={pantry,cuttings,books,luggage,records,clothes}

// A low planter has no collision wall. Test its complete footprint,
// including the space where the player would stand to search the stall.
function obstructsCounter(tile,g,p,w,d){
  const {u,out}=g
  const end=add(p,out,3.01)
  if(tile.solids.some(s=>s.h>1.72&&s.a[0]===s.b[0]&&s.a[1]===s.b[1]&&
    segDist2(s.a,p,end)<(s.r+.613)**2))return true
  for(const [q,a,b,v] of tile.yardSpace){
    const offset=sub(q,p)
    const side=normal(v)
    if(Math.abs(dot(offset,u))>w*.5+.218+a*Math.abs(dot(u,v))+b*Math.abs(dot(u,side)))continue
    const along=dot(offset,out),reach=d*.5+.17+a*Math.abs(dot(out,v))+b*Math.abs(dot(out,side))
    if(along<=reach+1.11&&along>=-reach)return true
  }
  return false
}

export function yardSale(tile,g,roomFor){
  if(g.front<3.73||g.wide<4.85)return
  const r=random(hash(g.id+'/exchange',tile.seed))
  if(r()>.357)return
  const kind=stallKind(g.id,tile.seed)
  const {name,size:[w,d,h],capacity}=stalls[kind]
  const s=r()<.5?-1:1,z0=g.front-r(1.41,1.988)
  // Leave a place to stand between the counter and the front boundary.
  for(const sign of [s,-s])for(const z of [z0,z0-1.477]){
    if(z<2.18)continue
    const x=g.aim*z+sign*(g.corridor+w*.5+.49)
    if(x-w*.5<g.left+.057||x+w*.5>g.right-.057)continue
    const p=g.q(x,z),front=add(p,g.out,d*.5+.193)
    const standing=add(front,g.out,.373)
    if(!roomFor(tile,g,p,g.u,w,d,.314)||!roomFor(tile,g,standing,g.u,.32,.32,.248))continue
    if(obstructsCounter(tile,g,p,w,d))continue
    const y=tile.h(p)
    if([...rect(p,g.u,w,d),standing].some(v=>Math.abs(tile.h(v)-y)>.125))continue
    build[kind](painter(tile,g,p,y,r,kind))
    tile.yardSpace.push(g.reserve(add(p,g.out,.723),w+1.08,d+2.548))
    tile.shadows.push([p,w*.704+.162,d*.748+.162,Math.atan2(g.u[1],g.u[0])])
    const id=g.id+'/exchange'
    tile.obstacle(p,g.u,w,d,y-.123,h+.123,id)
    for(let j=1;j<=4;j++)tile.solids.at(-j).garden=true
    tile.loot(id,front,y+Math.min(h*.904,1.198),'crate',name,null,{stall:kind,storage:true,capacity})
    return
  }
}
