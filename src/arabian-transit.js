import {add,at,basis,centerBox,hash,segDist2,segments,street} from './geo.js'
import {arabianQuarter} from './arabian-street-fittings.js'
import {T} from './surfaces.js'
import {poster} from './frontage.js'

const sides=[-1,1],ink=0x263736,cream=0xffefcb,gilt=0xdca85c,teal=0x13605c,blue=0x1e566c
const minor=new Set(['residential','living_street','service','unclassified'])

// Use the surveyed stop point for both the flag and the shelter, even
// where the available seating position is on the far side of a corner.
function route(tile,f){
  const p=f.p[0],box=centerBox(p,25),kind=arabianQuarter(tile,p)
  let best=Infinity,road
  for(const path of tile.paths){
    if(!street(path.tags))continue
    segments(path,box,(a,b)=>{
      const d=segDist2(p,a,b)
      if(d<best){best=d;road=path.tags.highway}
    })
  }
  const small=minor.has(road)||!road&&!tile.district.large
  const coast=kind==='coastal',hill=kind==='hillside'||tile.district.frozen
  const shade=small||kind==='depot'?'lean':hill?'ridge':coast?'sail':kind==='boulevard'?'solar':'lantern'
  const paint=coast?blue:hill?0x8b4933:kind==='boulevard'?0x28465c:teal
  return {small,shade,paint,print:hill||kind==='boulevard'||kind==='souk'}
}

// The original stop pole carries a two-sided enamel flag and a timetable.
// Shorter roadside boards retain the complete Arabic service and stop name.
export function arabianBusPlate(tile,p,u,y,name,f){
  const {small,paint}=route(tile,f),q=basis(p,u),m=tile.base,n=tile.near
  const w=small?.619:.792,h=small?.344:.417,t=2.926-h
  const nw=small?1.135:1.279
  m.pole(p,y,3.08,.05,ink,T.metal,7)
  tile.solid(p,p,y,3.08,null,.05)
  n.pole(p,y+.027,.362,.064,paint,T.enamel,7)
  n.pole(p,y+3.031,.049,.058,gilt,T.brass,7,.022)
  m.box(p,y+t-.346,w,h+.433,.111,paint,T.enamel,u,true)
  if(name)m.box(p,y+t-.651,nw,.301,.114,ink,T.metal,u,true)
  m.box(p,y+1.128,.421,.636,.116,paint,T.enamel,u,true)
  for(const s of sides){
    const axis=u.map(v=>s*v)
    const panel=(batch,x,h,w,d,z,c)=>batch.panel(q(s*x,s*z),axis,y+h,w,d,c,T.solid)
    panel(m,0,t,w-.054,h,.059,cream)
    // The side profile shows a driver's pane and two round wheels.
    panel(m,0,t+h*.251,w*.761,h*.572,.064,ink)
    for(let i=0;i<4;i++)panel(n,w*(.27-i*.135),t+h*.524,w*.101,h*.219,.069,cream)
    panel(n,-w*.276,t+h*.391,w*.133,h*.352,.069,cream)
    for(const a of sides){
      const wheel=z=>at(q(a*w*.239,s*z),y+t+h*.248)
      m.beam(wheel(.059),wheel(.071),h*.134,ink,T.solid,8,h*.134,true)
    }
    panel(n,0,2.956,w-.067,.019,.059,gilt)
    tile.label(q(0,.065*s),u,y+t-.322,w-.038,.305,'حافلة',paint,s,{ink:cream,rtl:true},true)
    if(name)tile.label(q(0,.066*s),u,y+t-.634,nw-.038,.27,name,cream,s,{ink,rtl:true},true)
    panel(m,0,1.154,.375,.53,.061,cream)
    panel(n,.111,1.236,.012,.379,.068,paint)
    for(let i=0;i<4;i++){
      const k=1.217+i*.118
      panel(n,.111,k,.036,.036,.071,i===1?0xb14e2a:paint)
      panel(n,-.041,k+.009,i%2?.208:.163,.022,.068,ink)
    }
  }
}

// Across the street a raised lantern, sail, ridge or photovoltaic leaf
// changes the outline. Quiet streets have one shallow metal rain hood.
const profiles={
  lantern:[[-1.477,.036],[-.657,.176],[-.512,.424],[-.291,.503],[.291,.503],[.512,.424],[.657,.176],[1.477,.036]],
  sail:[[-1.477,.593],[-1.219,.412],[-.741,.211],[-.18,.071],[.457,.023],[1.026,.044],[1.477,.137]],
  ridge:[[-1.477,.021],[-.327,.453],[0,.517],[.327,.453],[1.477,.021]],
  solar:[[-1.477,.076],[1.477,.076]],lean:[[-1.477,.027],[1.477,.027]]
}
function hood({m,n,q,u,pt,level,paint,shade,seed}){
  const sail=shade==='sail',solar=shade==='solar',plain=shade==='lean',lantern=shade==='lantern'
  const roof=profiles[shade],peak=sail||lantern
  const top=solar?0xa0b2b7:sail?0xf4d99c:plain?0x9aada7:seed&1?0x477878:0xa25131
  const skin=solar?T.photovoltaic:sail?T.cloth:T.seam
  const rise=solar?.229:plain?.087:0
  const point=([x,h],s,up=0)=>pt(x,s*.774,2.384+h+rise*(1-s)*.5+up)
  const trim=peak?gilt:paint
  for(let i=1;i<roof.length;i++){
    const a=roof[i-1],b=roof[i],count=Math.max(1,Math.round((b[0]-a[0])*5))
    m.quad(point(a,1,.068),point(b,1,.068),point(b,-1,.068),point(a,-1,.068),top,skin,solar?3:count,2)
    m.quad(point(a,-1),point(b,-1),point(b,1),point(a,1),cream,plain?T.enamel:T.boards)
    for(const s of sides){
      const l=point(a,s),r=point(b,s),v=point(a,s,.068),w=point(b,s,.068)
      m.quad(l,r,w,v,trim,T.enamel)
      if(!plain&&!solar)m.quad(pt(a[0],s*.774,2.358),pt(b[0],s*.774,2.358),r,l,paint,T.fret,count,1)
      if(peak)n.beam(v,w,.024,trim,T.brass,5)
    }
  }
  for(const s of sides){
    const edge=roof[s===-1?0:roof.length-1]
    m.quad(point(edge,-1),point(edge,1),point(edge,1,.068),point(edge,-1,.068),paint,T.metal)
    m.box(q(0,s*.746),level+2.297,2.984,.092,.083,paint,T.enamel,u,true)
    const x=s*1.31
    m.beam(pt(x,.601,2.332),pt(x,-.768,2.332),.06,paint,T.metal,4)
    n.beam(pt(x,.54,2.037),pt(x,-.312,2.326),.035,trim,T.metal,5)
    if(plain||solar){
      for(const k of sides)m.beam(pt(x,k*.731,2.343),point([x,edge[1]],k*.944,.012),.039,paint,T.metal,5)
      n.beam(pt(x,.543,2.349),point([x,edge[1]],-.944,.012),.037,trim,T.metal,5)
    }
    if(peak)n.panel(q(0,s*.794),u,level+2.304,2.853,.077,cream,T.azulejo,31,1)
  }
}

export function arabianShelter(tile,b,u,y,f){
  const q=basis(b,u),level=Math.max(y,tile.h(b)),m=tile.base,n=tile.near
  const {paint,shade,print}=route(tile,f),pt=(x,z,h)=>at(q(x,z),level+h)
  const screen=q(0,.54),seed=hash(f.id+'/shelter',tile.seed)
  const lantern=shade==='lantern',sail=shade==='sail',plain=shade==='lean'
  const frame=lantern?0x74442a:paint,trim=plain?0x9bada6:gilt
  for(const s of sides){
    const foot=add(screen,u,s*1.31),base=Math.min(y,tile.h(foot))-.046
    m.pole(foot,base,level+2.368-base,.064,frame,T.metal,8)
    n.pole(foot,base,level+.217-base,.074,ink,T.metal,8)
    n.pole(foot,level+.207,.041,.073,trim,T.enamel,8)
  }
  const sill=plain?.458:.863
  for(const h of [.135,sill,2.277])m.box(screen,level+h,2.634,.089,.113,frame,T.metal,u,true)
  m.panel(screen,u,level+.219,2.562,sill-.216,plain?paint:cream,plain?T.enamel:T.azulejo,17,4)
  m.panel(screen,u,level+sill+.082,2.575,2.197-sill,lantern?frame:sail?0x719eab:0x92ada8,
    lantern?T.screen:T.glass,14,7)
  for(const s of sides){
    n.box(q(s*.427,.54),level+.213,.039,2.074,.107,frame,T.metal,u)
    n.panel(q(0,.54+s*.018),u,level+1.459,2.556,plain?.044:.094,trim,T.enamel)
  }
  if(lantern)for(const x of [-.854,0,.854]){
    if(!print||x)n.panel(q(x,.51),u,level+1.764,.843,.493,gilt,T.arch)
  }
  if(print&&!plain){
    m.box(screen,level+1.012,.832,1.195,.087,frame,T.metal,u,true)
    for(const s of sides)poster(m,q(0,.54+s*.052),u,level+1.041,.755,seed%4,s)
  }
  hood({m,n,q,u,pt,level,paint,shade,seed})
  n.box(q(0,.434),level+2.261,1.742,.052,.112,0xffd594,T.light,u,true)
  tile.solid(add(screen,u,-1.31),add(screen,u,1.31),y,2.36,null,.075)
}
