import {add,at,basis,clamp,TAU} from './geo.js'
import {nearestQuarter} from './street-quarter.js'
import {T} from './surfaces.js'

const ink=0x233b3b,tea=0x215b54,brass=0xcf984f,cream=0xffedc9,sides=[-1,1]

export function arabianQuarter(tile,p,district=tile.district){
  const fallback=district?.port?'coastal':district?.mountain?'hillside':district?.large?'boulevard':'courts'
  return nearestQuarter(tile,p,'ar',fallback)
}

// An eight-sided lantern carried on a rising bracket. The lamp socket
// also sets the width of the shade when the post lies on its side.
function lantern(m,n,tip,y,souk,lit){
  const paint=souk?0x8c552e:tea
  const band=(h,r,t,w,c,skin)=>m.pole(tip,y+h,t,r,c,skin,8,w)
  band(-.212,.063,.129,.136,paint,T.metal)
  band(-.086,.125,.344,.168,lit?0xffcf78:0xe4c696,lit?T.light:T.frosted)
  band(.257,.179,.036,.179,brass,T.brass)
  band(.292,.184,.093,.064,paint,T.enamel)
  n.pole(tip,y+.38,.037,.068,brass,T.brass,6,.05)
  n.pole(tip,y+.412,.113,.032,ink,T.metal,6,.007)
  n.pole(tip,y-.113,.046,.141,brass,T.brass,8)
  for(let i=0;i<8;i++){
    const a=i*TAU/8,v=[Math.sin(a),Math.cos(a)]
    n.beam(at(add(tip,v,.13),y-.074),at(add(tip,v,.17),y+.263),.012,ink,T.metal,4)
  }
}

// A broad reflector on a shallow double bend, or a pendant marine lamp.
// Keep the lens centred on the same point light as the original post.
export function arabianLamp(tile,p,u,y,metal,lit,district=tile.district){
  const m=tile.base,n=tile.near,kind=arabianQuarter(tile,p,district),tip=add(p,u,1.21)
  const point=(x,h)=>at(add(p,u,x),y+h)
  const lens=lit?T.light:T.frosted,c=lit?0xffe0a2:0xc7d0cb
  const arm=(x,h,z,k,r,paint=metal)=>m.beam(point(x,h),point(z,k),r,paint,T.metal,6)
  const tie=(x,h,z,k,r)=>n.beam(point(x,h),point(z,k),r,brass,T.brass,5)
  if(kind==='courts'||kind==='souk'){
    arm(0,-.32,.605,-.195,.053,ink)
    arm(.584,-.195,1.244,-.195,.052,ink)
    tie(0,-.96,.293,-.536,.027)
    tie(.293,-.536,.766,-.193,.027)
    n.pole(p,y-.275,.391,.072,brass,T.brass,6,.013)
    lantern(m,n,tip,y,kind==='souk',lit)
  }else if(kind==='boulevard'){
    arm(0,-.348,.428,-.057,.069,ink)
    arm(.402,-.074,.908,.154,.068,ink)
    tie(0,-.587,.972,.123,.032)
    m.box(tip,y+.103,.929,.092,.347,ink,T.metal,u,true)
    for(const s of sides){
      const q=basis(tip,u),v=s*.094
      m.box(q(0,v),y+.051,.806,.061,.128,lit?0xfff1d4:c,lens,u,true)
      n.beam(at(q(-.447,v),y+.188),at(q(.43,v),y+.247),.027,brass,T.brass,4)
    }
  }else{
    const coast=kind==='coastal',ridge=kind==='hillside'
    const paint=coast?0x21596a:ridge?0x954523:kind==='depot'?metal:tea
    arm(0,-.197,.51,.288,.046)
    arm(.474,.263,1.25,.344,.048)
    tie(0,-.763,.629,.281,.028)
    m.pole(tip,y+.157,.221,.068,metal,T.metal,6)
    if(coast){
      m.pole(tip,y+.143,.167,.184,paint,T.enamel,8,.061)
      m.pole(tip,y-.095,.241,.092,c,lens,8,.124)
      n.pole(tip,y+.133,.037,.185,brass,T.brass,8)
      n.pole(tip,y-.148,.071,.042,ink,T.metal,8,.103)
      for(const x of sides)n.beam(point(1.21+x*.112,-.087),point(1.21+x*.124,.137),.015,ink,T.metal,5)
    }else{
      m.box(tip,y+.116,.64,.108,.34,paint,T.enamel,u,true)
      m.box(tip,y+.037,.53,.084,.249,c,lens,u,true)
      n.box(tip,y+.217,.381,.046,.217,metal,T.metal,u)
      for(const s of sides)n.box(add(tip,u,s*.222),y+.029,.019,.094,.261,ink,T.metal,u,true)
    }
  }
  return tip
}

// Follow the two end irons and their measured feet on the bench model.
// The central seat and its approach remain clear on sloping streets.
export function arabianBench(tile,p,u,y){
  const n=tile.near,q=basis(p,u)
  for(const s of sides){
    const x=.886*s
    n.beam(at(q(x,-.193),y+.787),at(q(x,.148),y+.787),.033,brass,T.brass,6,.033,true)
    n.panel(q(x,-.026),[-u[1],u[0]],y+.571,.29,.209,tea,T.fret,3,1)
    for(const z of [-.282,.182]){
      const a=q(x,z),ground=Math.min(y,tile.h(a))-.025
      n.box(a,ground,.066,y+.091-ground,.086,ink,T.metal,u)
    }
  }
}

// Town and street boards retain their surveyed width and two-sided name.
// Each face shares an atlas cell with its reverse, including the RTL style.
export function arabianPlaque(tile,p,u,y,text,place=false){
  const m=tile.base,n=tile.near,q=basis(p,u)
  const w=place?2.79:clamp(text.length*.123,1.55,3.3),h=place?.78:.461
  const bottom=y+(place?2.08:2.13),d=place?.075:.034,trim=place?.178:.104
  const field=tile.district.port?0x184f6a:tea
  m.pole(p,y,place?2.97:2.66,place?.053:.042,ink,T.metal,7)
  m.box(p,bottom,w,h,d*2,brass,T.enamel,u,true)
  n.pole(p,bottom-.093,.088,.063,brass,T.brass,7)
  n.pole(p,bottom+h,.072,.063,brass,T.brass,7,.018)
  for(const s of sides){
    const c=place?cream:field,letter=place?field:cream
    tile.label(q(0,s*(d+.01)),u,bottom+.026,w-2*trim,h-.052,text,c,s,{ink:letter,rtl:true},!place)
    for(const end of sides){
      const a=q(end*(w-trim)*.5,s*(d+.009))
      n.panel(a,u,bottom+.026,trim-.027,h-.052,field,T.azulejo,1,5)
    }
  }
}
