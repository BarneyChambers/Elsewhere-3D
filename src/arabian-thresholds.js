import {at,scale} from './geo.js'
import {T} from './surfaces.js'

const brass=0xd79f54,ivory=0xffe1a8,bronze=0x5b3827,sides=[-1,1]
const tilework=[0x214e65,0x2a675d,0x803826,0x45465c]

function household(f,room,style,seed){
  const {district,form}=room.district
  const hill=district==='hillside',port=district==='coastal'
  const earth=f.tags['building:material']==='adobe'
  const walkup=form==='walkup'||f.tags.building==='apartments'
  const villa=district==='villas'&&!walkup
  const field=port?0x1b5361:hill?0x473d35:earth?0x704126:tilework[(seed>>>4)%4]
  const stone=scale(style.trim,hill?.872:earth?.815:.976)
  return {field,stone,hill,port,earth,walkup,villa}
}

// The movement surface is the same 1.74 by .54 m slab on every
// approach. Continue its underside to grade on the downhill corner.
// Leave the hinge line bare so the inward-swinging leaf clears the mat.
function doorstep(tile,{q,u,y,mid,seed},finish){
  const {stone,field,hill,port,walkup,earth}=finish
  const n=tile.near
  let bottom=y-.13
  for(const x of [-.87,0,.87])for(const z of [-.03,.24,.51])
    bottom=Math.min(bottom,tile.h(q(mid+x,z))-.023)
  if(bottom<y-.13)n.box(q(mid,.24),bottom,1.735,y-.124-bottom,.535,scale(stone,.64),T.ashlar,u)
  const piece=(x,z,h,w,d,c,t,count=1)=>n.flat(q(mid+x,z),u,y+h,w,d,c,t,count,1)
  piece(0,.307,.013,1.689,.388,stone,hill?T.ashlar:T.terrazzo)
  piece(0,.483,.016,1.676,.027,hill?field:brass,hill?T.ashlar:T.brass)
  for(const s of sides){
    piece(.619*s,.306,.016,.149,.296,field,T.azulejo)
    piece(.759*s,.306,.016,.031,.296,field,T.ceramic)
  }
  if(walkup||hill&&seed%3===0){
    // A brush strip and parallel drainage slots on a shared stair.
    piece(0,.298,.015,1.011,.327,field,T.metal)
    piece(0,.298,.018,.961,.287,0x383936,T.louver)
    for(const s of sides)piece(.458*s,.298,.021,.026,.304,brass,T.brass)
    return
  }
  const dye=port?0x255456:earth?0x793320:seed%2?field:0x682d25
  piece(0,.298,.016,1.027,.322,bronze,T.cloth)
  piece(0,.298,.019,.986,.296,dye,T.rug)
  for(const s of sides)piece(.484*s,.298,.021,.011,.297,ivory,T.cloth)
}

function plaque(tile,g,finish){
  const {q,u,flip,y,x,mid,good,badge}=g
  if(!badge)return
  const n=tile.near,{stone,field,port,hill,earth,walkup}=finish
  if(!good){
    // On a narrow return the number rests on the existing lintel.
    tile.base.box(q(mid,.254),y+2.378,.556,.159,.054,brass,T.metal,u,true)
    tile.label(q(mid,.286),u,y+2.389,.473,.136,badge,field,flip,{ink:ivory})
    return
  }
  const trim=hill?stone:brass,w=walkup?.474:.426
  tile.base.box(q(x,.111),y+1.484,w,.356,.178,trim,hill?T.ashlar:T.brass,u,true)
  n.panel(q(x,.205),u,y+1.507,w-.039,.31,field,T.enamel)
  if(port||earth){
    n.panel(q(x,.192),u,y+1.835,w,.102,stone,T.arch)
    n.panel(q(x,.202),u,y+1.774,w-.078,.039,brass,T.brass)
  }else if(hill){
    n.box(q(x,.114),y+1.828,w+.04,.071,.218,field,T.ashlar,u,true)
  }
  tile.label(q(x,.211),u,y+1.541,w-.062,.242,badge,field,flip,{ink:ivory})
  for(const s of sides)n.panel(q(x+s*(w*.5-.039),.212),u,y+1.79,.017,.017,ivory,T.brass)
}

// Fit the doorbell, household letter slot or shared call panel to the
// same unbroken pier as the number. Nothing rests on breakable glazing.
function bell(n,{q,u,x,y,seed},{field,walkup,villa,port}){
  const w=walkup?.242:villa?.297:.164
  const metal=port?0x27474b:bronze
  n.box(q(x,.099),y+1.113,w,.324,.128,metal,T.metal,u,true)
  const tab=(dx,z,h,b,d,c,t)=>n.panel(q(x+dx,z),u,y+h,b,d,c,t)
  tab(0,.167,1.126,w-.022,.297,brass,T.brass)
  tab(0,.171,1.303,w-.045,.094,field,walkup?T.louver:T.fret)
  if(walkup){
    for(const s of sides)for(let i=0;i<3;i++)
      tab(s*.049,.171,1.147+i*.052,.072,.032,i===seed%3?ivory:metal,T.enamel)
  }else{
    if(villa)tab(0,.171,1.253,.211,.022,0x2d1e15,T.metal)
    n.beam(at(q(x,.17),y+1.19),at(q(x,.199),y+1.19),.037,field,T.enamel,7,.024,true)
  }
}

function lamp(n,{q,u,x,y},{port,hill,walkup,field}){
  const p=q(x,.273),screen=port||walkup,colour=screen?field:bronze
  n.box(q(x,.103),y+1.977,.112,.269,.142,colour,T.metal,u,true)
  n.box(q(x,.207),y+2.187,.047,.044,.211,brass,T.brass,u,true)
  n.pole(p,y+1.921,.053,.046,colour,T.brass,6,.079)
  n.pole(p,y+1.969,.176,.077,0xe5b974,T.tube,6,screen?.078:.094)
  n.pole(p,y+2.141,.082,.113,colour,T.metal,6,.041)
  if(hill||screen)n.pole(p,y+2.039,.021,.087,brass,T.brass,6)
}

// Crop the heading and radio footer out of the stock paper. All sites
// in a sector share the four atlas cells, including the smaller sheets.
function noticeBoard(tile,q,u,flip,x,y,d=.217,k=1){
  const m=tile.base,cream=0xe1cca1,ink=0x3f3224
  if(d>.2)for(const h of [.046,.492]){
    m.box(q(x,(d-.101)*.5),y+h,.348,.062,d-.101,bronze,T.woodwork,u,true)
  }
  m.box(q(x,d-.074),y-.008*k,.429*k,.589*k,.127,bronze,T.woodwork,u,true)
  m.panel(q(x,d-.007),u,y,.395*k,.565*k,cream,T.solid)
  m.panel(q(x,d-.002),u,y+.152*k,.372*k,.184*k,0xece2c7,T.paper,1,.463,0,.18)
  const line=(h,b,title,c,paint,rtl=true)=>tile.label(q(x,d),u,y+h*k,.372*k,b*k,title,c,flip,{ink:paint,rtl})
  line(.431,.113,'إخلاء',0x772918,0xffefcf)
  line(.341,.086,'اتبع الإشارة',cream,ink)
  line(.084,.064,'إذاعة الطوارئ',cream,ink)
  line(.014,.066,'88.4 FM',cream,ink,false)
  for(const s of sides)tile.near.panel(q(x+s*.183*k,d),u,y+.546*k,.015*k,.015*k,brass,T.brass)
}

// Keep a clear reveal above the tool shop's enamel plate and below its
// air grille. On a mosque or a campus, the case spans the stone pilaster.
function storeSheet(tile,q,u,flip,x,y){
  noticeBoard(tile,q,u,flip,x,y+.608,.159,.816)
}
function gateSheet(tile,q,u,flip,x,y){
  noticeBoard(tile,q,u,flip,x,y,.322)
}
export function arabianNotice(hall){
  return hall?.store?storeSheet:hall?gateSheet:noticeBoard
}

export function arabianThreshold(tile,f,room,style,g){
  const {mid,notice,clear,lit,good}=g,n=tile.near
  const finish=household(f,room,style,g.seed)
  doorstep(tile,g,finish)
  plaque(tile,g,finish)
  if(good)bell(n,g,finish)
  if(lit)lamp(n,g,finish)
  if(notice&&clear(mid-1.339,.246))noticeBoard(tile,g.q,g.u,g.flip,mid-1.339,g.y+1.082,.159)
}
