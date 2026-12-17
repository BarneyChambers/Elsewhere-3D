import {T} from './mesh.js'
import {scale} from './geo.js'
import {brass,ivory,metal,steel} from './fitting-tools.js'

// Empty the rack through the same persistent search key as the clothes
// on it. Partial searches leave a scarf and the permanent structure.
function scarf(g,x,z,top,c){
  const {box,face}=g
  for(const side of [-1,1]){
    const h=side<0?.49:.351,b=top-h,X=x+side*.041
    box(X,z,b,.077,h,.036,c,T.knit)
    for(let j=0;j<3;j++)face(X,z+.019,b+.028+j*.017,.076,.007,ivory,T.knit)
  }
  box(x,z,top-.028,.161,.057,.045,c,T.knit)
}

function coat(g,x,z,top,c){
  const {box,face,pt,m,rod}=g
  const shoulder=top-.126,b=top-.775
  // Narrow neck with lapels, a change in width at the waist and an
  // opening in the hem. Both sleeves hang away from the lower body.
  const darker=scale(c,.73)
  box(x,z-.036,b,.314,.661,.087,c,T.cloth)
  for(const hand of [-1,1]){
    const edge=x+hand*.171,X=x+hand*.199
    const point=(w,h,d)=>pt(x+w*hand,z+d,h)
    m.quad(point(0,top,.023),point(.173,shoulder,.006),point(.145,b+.216,.03),point(.002,b+.207,.052),c,T.cloth)
    m.quad(point(.002,b+.207,.052),point(.145,b+.216,.03),point(.18,b,.022),point(.008,b+.011,.043),scale(c,.962),T.cloth)
    rod(edge,z,shoulder-.021,X,z+.014,b+.129,.061,darker,T.cloth,5,.041,true)
    if(!m.lightDetail){
      m.tri(point(0,top-.236,.054),point(.079,shoulder+.049,.041),point(.047,top-.024,.04),scale(c,1.49),T.knit)
      m.tri(point(0,top-.236,.053),point(.093,shoulder-.031,.045),point(.048,shoulder+.034,.042),darker,T.knit)
      face(x+hand*.093,z+.05,b+.171,.089,.019,darker,T.knit)
      rod(X,z+.014,b+.128,X,z+.014,b+.096,.043,c,T.knit,6,.042,true)
    }
  }
  face(x,z+.056,b+.035,.013,.529,darker,T.knit)
  for(let j=0;j<4;j++)face(x,z+.058,b+.115+j*.116,.014,.014,brass,T.metal)
}

export function shoes(g,x,z,b,c){
  for(const k of [-1,1]){
    const f=g.subframe(x+k*.058,z+k*.014,b,-k*.087)
    f.box(0,0,0,.095,.022,.237,metal,T.slab)
    f.box(0,-.04,.021,.091,.086,.149,c,T.cloth)
    if(g.m.lightDetail)f.box(0,.073,.022,.094,.042,.091,c,T.cloth)
    else{
      f.cushion(0,.051,.019,.094,.051,.141,c,T.cloth,0,.021)
      f.flat(0,-.063,.109,.068,.077,0x211e1e,T.cloth)
      for(const y of [.067,.081,.094])f.face(0,.036,y,.057,.005,ivory,T.knit)
    }
  }
}

export function hallStand(g,f,s,r,stock){
  const {box,rod,m}=g,first=m.n
  const x=f.w/2-.022,z=-f.d/2+.023
  const paint=r()<.44?metal:s.trim
  for(const k of [-1,1]){
    box(k*x,z,0,.033,f.h,.033,paint,T.metal)
    box(k*x,-z,0,.033,.436,.033,paint,T.metal)
    for(const y of [.061,.213,.406])box(k*x,0,y,.036,.031,-2*z,paint,T.metal)
  }
  for(const y of [1.49,1.747,f.h-.044])box(0,z,y,2*x,.043,.026,paint,T.metal)
  for(const y of [.08,.225])for(let j=0;j<5;j++)
    box(0,j*.061-.122,y,f.w-.044,.021,.023,steel,T.metal)
  box(0,0,.432,f.w,.041,f.d,s.wood,T.wood)
  for(let i=0;i<5;i++){
    const X=[-.295,-.118,.043,.178,.274][i],y=i===0||i===2?1.516:1.771
    rod(X,z,y,X,z+.086,y+.072,.011,brass)
  }
  if(stock!==2)scarf(g,.266,z+.093,1.821,s.spot)
  if(!stock){
    coat(g,-.118,z+.07,1.818,s.ink)
    shoes(g,.193,.022,.246,s.trim)
  }
  m.observe?.(first,'hallStand')
}

export function coatTree(g,f,s,r,stock){
  const {m,rod,pole}=g,start=m.n,c=r.pick([s.wood,metal,ivory,s.ink])
  const a=r(-.176,.176)+Math.PI*.184
  for(let i=0;i<3;i++){
    const t=a+i*Math.PI*2/3,x=Math.cos(t),z=Math.sin(t)
    rod(x*.297,z*.297,.013,-x*.165,-z*.165,f.h,.018,c,T.enamel,6,.018,true)
    rod(-x*.091,-z*.091,1.413,-x*.209,-z*.209,1.492,.012,c,T.enamel,6,.012,true)
    pole(x*.297,z*.297,0,.029,.022,metal,T.metal,6)
  }
  pole(0,0,.996,.118,.054,steel,T.metal,7)
  if(stock!==2)scarf(g,Math.cos(a)*-.182,Math.sin(a)*-.182,1.479,s.spot)
  if(!stock){
    rod(0,.116,1.528,.041,.213,1.581,.012,c,T.enamel,5)
    coat(g,.037,.211,1.584,s.fabric)
  }
  m.observe?.(start,'coatTree')
}

export function umbrellaStand(g,f,s,r,stock){
  const {m,box,rod,pole}=g,start=m.n,c=r()<.56?metal:ivory
  box(0,0,.017,.401,.041,.151,c,T.enamel)
  box(0,0,.059,.37,.006,.132,0x3e4449,T.slab)
  for(const k of [-1,1])box(k*.194,0,.003,.016,1.116,.029,c,T.enamel)
  box(0,0,1.082,.392,.032,.031,c,T.enamel)
  if(stock!==2)for(const side of stock?[-1]:[-1,1]){
    const x=side*.079,cloth=side===1?s.spot:s.ink,b=r(.106,.214)
    pole(x,.034,b,.861-b,.006,steel,T.metal,5,.006,false)
    pole(x,.034,b+.055,.839-b,.011,cloth,T.cloth,9,.066)
    pole(x,.034,.712,.032,.057,s.trim,T.wood,9)
    rod(x,.034,.843,x,.034,1.09,.009,steel)
    for(let j=0;j<7;j++){
      const a=j*Math.PI/7,t=a+Math.PI/7
      rod(x,.034*Math.cos(a),1.09+.035*Math.sin(a),
        x,.034*Math.cos(t),1.09+.035*Math.sin(t),.011,s.wood,T.wood,5)
    }
  }
  m.observe?.(start,'umbrellaStand')
}

export function outerwear(g,f,s,r,stock){
  if(f.type==='hallStand')hallStand(g,f,s,r,stock)
  else if(f.type==='coatTree')coatTree(g,f,s,r,stock)
  else umbrellaStand(g,f,s,r,stock)
}
