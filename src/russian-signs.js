import {isOpenAt} from '../Elsewhere/src/commerce.js'
import {storeType} from './regional-signs.js'
import {T} from './surfaces.js'
import {add,at,scale} from './geo.js'

const trades={
  florist:'ЦВЕТЫ',beauty:'САЛОН',optician:'ОПТИКА',convenience:'ПРОДУКТЫ',butcher:'МЯСО',shoes:'ОБУВЬ',
  hairdresser:'ПАРИКМАХЕРСКАЯ',jewelry:'ЮВЕЛИРНЫЙ',deli:'ГАСТРОНОМ',gift:'ПОДАРКИ',hardware:'ХОЗТОВАРЫ',
  supermarket:'СУПЕРМАРКЕТ',laundry:'ПРАЧЕЧНАЯ',doctors:'КЛИНИКА',dentist:'СТОМАТОЛОГИЯ',
  pub:'ПАБ',bar:'БАР',fast_food:'БИСТРО',ice_cream:'МОРОЖЕНОЕ',restaurant:'РЕСТОРАН',bakery:'ПЕКАРНЯ'
}
export function russianTrade(type,tags,seed){
  if(type==='restaurant'||type==='fast_food'){
    if(tags?.cuisine==='pizza')return 'ПИЦЦЕРИЯ'
    const name=tags?.name?.match(/(?:^|\s)(кафе|траттория|столовая|ресторан|трактир|бистро)(?:\s|$)/iu)
    if(name)return name[1].toUpperCase()
  }
  return trades[type]||storeType('ru',type,seed)
}

// A short enamel blade sits above the tenant's light and rain awning.
// Reserve the first upper bay and keep both faces below its sill.
export function tradeBlade(tile,a,w,course,level=w.dy+.227){
  const {q,u,out,len,y,flip}=w
  if(w.gap<1.376||w.levels<2||len<5.9)return
  const x=(a.block>>>4)%2?.432:len-.432,z=y+level
  const depth=Math.min(w.gap*.87,1.645),field=a.seed%2?0x235563:0x823b2d
  const title=russianTrade(w.type,w.door?.tags,a.seed)
  const m=tile.base,n=tile.near
  if(course)m.panel(q(len*.5,.086),u,z-.044,len,.118,course,T.slab)
  m.box(q(x,depth*.5),z+.131,.093,.139,depth,0x333f42,T.metal,u,true)
  const span=depth-.228,mid=depth-span*.5
  m.box(q(x,mid),z,.17,.463,span,field,T.enamel,u,true)
  n.box(q(x,mid),z-.021,.178,.039,span,0xf4ce8c,T.tube,u,true)
  for(const sign of [-1,1])
    tile.label?.(q(x+sign*.092,mid),out,z+.032,span-.063,.387,title,field,-flip*sign,{ink:0xffedcc})
}

const days={Mo:'ПН',Tu:'ВТ',We:'СР',Th:'ЧТ',Fr:'ПТ',Sa:'СБ',Su:'ВС'}
// The atlas owns schedules. Preserve the published intervals, including
// overnight service, split shifts and the later closing time on weekends.
export function hoursBoard(tile,tags,{q,u,flip,y},{centre,w}){
  const text=tags?.opening_hours
  if(!text||isOpenAt(tags,{day:0,minutes:0})===null)return
  const rows=text==='24/7'?['КРУГЛОСУТОЧНО']:
    text.replace(/Mo|Tu|We|Th|Fr|Sa|Su/g,key=>days[key]).replaceAll('-','–').split(/;\s*|,(?=\d)/)
  if(rows.length>3||rows.some(s=>/[a-z]/i.test(s)||s.length>21))return
  const frame=0x293a3c,blue=0x235369,ivory=0xe4dbbf
  const span=Math.min(.815,w),step=span*.186,h=step*(1.76+rows.length)
  const top=y+1.55+h*.5
  tile.base.box(q(centre,.091),top-h,span+.084,h,.173,frame,T.metal,u,true)
  tile.label(q(centre,.186),u,top-step*1.43,span,step*1.2,'РЕЖИМ РАБОТЫ',blue,flip,{ink:ivory})
  for(let i=0;i<rows.length;i++)
    tile.label(q(centre,.186),u,top-step*(2.49+i),span,step,rows[i],ivory,flip,{ink:frame})
  return true
}

// Keep each enamel plate outside the moving leaf. Projected brick piers
// and granite cladding can swallow a label laid directly on the wall.
export function shopAddress(tile,door,{q,u,flip,y,len,mid,dw,marquee},address,number){
  const rim=0xe3dacc,blue=0x234969,ink=0xf2f0e1
  function plaque(p,base,z,w,h,d,text){
    tile.base.box(add(p,door.out,z),base,w,h,d,rim,T.enamel,u,true)
    tile.label(add(p,door.out,z+d*.5+.007),u,base+.011,w-.022,h-.022,text,blue,flip,{ink})
  }
  if(address){
    // The marquee carries the tenant's name. Hang its address below that
    // board, or attach directly to a service canopy or striped valance.
    const a=door.awning,w=dw+.169
    if(!a)plaque(door.p,y+2.372,.282,w,.141,.098,address)
    else if(marquee)plaque(a.p,a.y-.144,.026,w,.171,.046,address)
    else if(a.y-y>2.12)plaque(a.p,a.y+.082,.014,w,.175,.052,address)
    else plaque(a.p,a.y+.005,.01,w,.141,.028,address)
  }
  if(number){
    // Face away from the barber pole or jeweller's crest. The two
    // sconces at a restaurant leave room just below their brackets.
    const side=mid>len*.5?1:-1
    const base=y+(door.shopfront==='dining'?1.241:1.555)
    plaque(q(mid+side*(dw*.5+.123)),base,.239,.23,.191,.089,number)
  }
}

// A rigid enamel case bridges both the cladding and any stepped pilaster.
// The lamp and doorbell still attach to their own brackets on the jamb.
export function houseNumber(tile,{q,u,flip,y},x,badge){
  const blue=0x21456a,ivory=0xe8e8df
  tile.base.box(q(x,.102),y+1.548,.517,.312,.206,blue,T.enamel,u,true)
  tile.near.panel(q(x,.209),u,y+1.559,.49,.283,ivory,T.enamel)
  tile.label(q(x,.214),u,y+1.573,.455,.254,badge,blue,flip,{ink:0xf4f1e5})
  for(const side of [-1,1])tile.near.panel(q(x+side*.236,.216),u,y+1.691,.011,.013,0x768697,T.metal)
}

// The letterbox keeps its real gatepost, house number and pickup point.
// Two short welded brackets span the extra setback at a clipped hedge.
export function enamelPost(tile,{u,out,facing},post,p,mid,no,colour){
  const m=tile.base,n=tile.near
  const blue=colour===0x23473a?0x356964:colour===0x224658?0x28547b:0x365c79
  const q=(x,z)=>add(add(p,u,x),out,z)
  for(const h of [mid-.136,mid+.112])
    m.beam(at(post,h),at(q(0,-.06),h),.037,0x343a39,T.metal,4)
  m.box(p,mid-.209,.386,.406,.187,blue,T.enamel,u,true)
  m.box(p,mid+.191,.416,.035,.218,scale(blue,1.24),T.metal,u,true)
  n.panel(q(0,.099),u,mid+.076,.292,.039,0x18222a,T.solid)
  n.box(q(0,.12),mid+.108,.327,.032,.069,scale(blue,1.46),T.metal,u,true)
  n.panel(q(.124,.101),u,mid-.021,.037,.041,0xb0966c,T.brass)
  if(no)tile.label(q(0,.106),facing,mid-.162,.231,.133,no,blue,-1,{ink:0xe7ebe5})
}
