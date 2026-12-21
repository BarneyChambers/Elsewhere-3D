import {at,basis,scale,TAU} from './geo.js'
import {T} from './mesh.js'
import {bathLinen} from './bath-linen.js'
import {fittingFrame} from './fitting-tools.js'
import {showerFitting} from './shower-fitting.js'
import {displayCase} from './interior-stock.js'

const ivory=0xede4cd,chrome=0xb0bcbc,iron=0x383d40,glass=0x748e91,slate=0x526562
export function bathFloor(m,room,style){
  if(!room.bath)return
  const {p,u,w,d}=room.bath,q=basis(p,u),y=room.y
  m.flat(p,u,y+.017,w,d,0xb5b1a1,T.wallTile,w*.72,d*.72)
  m.flat(q(w/2-.72,.26),u,y+.022,.87,.52,style.ink,T.knit)
  for(const z of [.079,.442])m.flat(q(w/2-.72,z),u,y+.024,.86,.017,ivory,T.cloth)
  // A timber lintel, frosted transom and upright casing around a clear 1.2 m opening.
  const x=w*.5-.704,z=d*.5-.049
  m.box(q(x,z),y+2.076,1.23,.088,.153,style.trim,T.wood,u,true)
  m.box(q(x,z),y+2.16,1.18,.235,.038,glass,T.frosted,u,true)
  for(const side of [-1,1])m.box(q(x+side*.61,z),y,.077,2.43,.141,style.trim,T.wood,u)
  m.box(q(0,z),y+2.39,w,.07,.137,style.trim,T.wood,u,true)
  m.box(q(0,-d/2+.035),y+2.14,w-.12,.31,.06,ivory,T.wallTile,u,true)
  m.box(q(0,0),y+2.42,w,.067,d,0xc8c6bb,T.ceiling,u,true)
  m.box(q(0,.15),y+2.371,.59,.045,.245,0xf8d496,T.light,u,true)
}

// A rounded vessel with a rolled edge, a sloping inside and a button waste.
// Crowded floors retain the outline and waste with fewer concentric rings.
function vanityBowl(m,f,y,cx){
  const {pt,inset}=fittingFrame(m,f,y)
  const n=m.dense?7:m.lightDetail?9:22,first=m.n
  const profiles=m.lightDetail?[[.199,.133,.848],[.26,.178,.937],[.214,.129,.937],[.081,.05,.857]]:
    [[.196,.122,.848],[.237,.16,.87],[.259,.178,.922],[.259,.178,.943],
     [.247,.165,.947],[.236,.15,.933],[.179,.13,.88],[.069,.06,.856]]
  let last
  for(const [rx,rz,height] of profiles){
    const ring=[]
    for(let i=0;i<n;i++){
      const a=i*TAU/n
      ring.push(pt(cx+rx*Math.cos(a),-.01+rz*Math.sin(a),height))
    }
    if(last)for(let i=0;i<n;i++){
      const j=(i+1)%n
      m.quad(last[i],ring[i],ring[j],last[j],ivory,T.porcelain)
    }
    last=ring
  }
  const centre=pt(cx,-.01,.854)
  for(let i=0;i<n;i++)m.tri(last[i],centre,last[(i+1)%n],ivory,T.porcelain)
  inset(cx,-.01,.857,.029,iron,T.metal,8)
  inset(cx,-.01,.859,.023,chrome,T.metal,8)
  m.observe?.(first,'bathroomSink')
}

// The handle and pump sit where a hand can reach them from the aisle.
// Drop small trim first in a subdivided block.
function mixer(g,cx,spot,detail){
  const {pole,rod,disc,box}=g
  const bottle=cx+.296
  pole(cx,-.229,.851,.186,.024,chrome,T.metal,9)
  rod(cx,-.229,1.017,cx,-.046,1.014,.019,chrome,T.metal,9)
  pole(cx,-.046,.986,.046,.019,chrome,T.metal,8)
  pole(bottle,.084,.852,.11,.034,spot,T.glass,8)
  pole(bottle,.084,.957,.038,.018,iron,T.metal,7)
  if(!detail)return
  pole(cx,-.229,.851,.014,.04,chrome,T.metal,12,.033)
  pole(cx,-.229,1.037,.005,.022,iron,T.metal,10)
  pole(cx,-.229,1.042,.024,.023,chrome,T.metal,10)
  box(cx,-.184,1.056,.035,.012,.121,chrome,T.metal,0,true)
  disc(cx-.005,-.204,1.049,.0036,0xa73423,T.enamel,6)
  disc(cx+.005,-.204,1.049,.0036,0x2b5c86,T.enamel,6)
  pole(cx,-.046,.982,.005,.017,iron,T.metal,8)
  box(bottle,.101,.992,.022,.012,.066,iron,T.metal,0,true)
  g.face(bottle,.119,.876,.042,.049,ivory,T.paper)
}

function toiletSeat(g,x){
  const {pt,m,inset,pole,box}=g
  // Water set below the seat. Connect the inner rim to the bowl instead
  // of painting a dark circle across a solid top.
  const n=g.m.lightDetail?9:18
  const profiles=[[.197,.185,.408],[.209,.212,.419],[.207,.209,.455],
    [.15,.163,.458],[.143,.157,.436],[.119,.122,.36],[.076,.086,.311]]
  let last
  for(const [rx,rz,h] of profiles){
    const ring=[]
    for(let i=0;i<n;i++){
      const a=i*TAU/n
      ring.push(pt(x+rx*Math.cos(a),.096+rz*Math.sin(a),h))
    }
    if(last)for(let i=0;i<n;i++){
      const j=(i+1)%n
      const color=h<.38?0xbbbdb6:h<.436?ivory:0xf5edda
      m.quad(last[i],ring[i],ring[j],last[j],color,T.porcelain)
    }
    last=ring
  }
  inset(x,.096,.314,.089,0x637576,T.glass,n)
  for(const s of [-1,1])pole(x+s*.104,-.09,.398,.055,.018,chrome,T.metal,6)
  box(x,-.1,.447,.342,.346,.026,0xe2dccb,T.porcelain,0,true)
  g.face(x,-.086,.477,.304,.295,ivory,T.porcelain)
}

export function drawFitting(m,f,y,style,timber,visited=0,brief){
  const witness=m.n
  const {type,p,u,w,d,h}=f,pt=basis(p,u)
  const {ink,spot,trim}=style
  const underside=!(f.shower&&m.dense)
  const box=(x,z,a,b,c,e,color,tex=T.wood)=>m.box(pt(x,z),y+a,b,c,e,color,tex,u,underside)
  const pole=(x,z,a,height,r,c,tex=T.metal,n=8,r2=r)=>m.pole(pt(x,z),y+a,height,r,c,tex,n,r2)
  const beam=(x,z,a,X,Z,A,r,c)=>m.beam(at(pt(x,z),y+a),at(pt(X,Z),y+A),r,c,T.metal,6)
  const pad=(x,z,a,b,e,c,tex=T.cloth)=>m.flat(pt(x,z),u,y+a,b,e,c,tex)
  if(type==='cot'){
    for(const side of [-1,1])for(const z of [-.383,.383])
      box(.923*side,z,0,.049,side<0?.613:.39,.049,trim)
    box(-.94,0,.251,.061,.359,d,trim)
    box(0,0,.239,w,.097,d,timber)
    box(0,0,.334,w-.088,.121,d-.047,ivory,T.cloth)
    box(-.701,0,.45,.346,.088,.61,ivory,T.knit)
    box(.273,0,.43,1.326,.061,d-.019,ink,T.knit)
    for(const x of [.684,.755])pad(x,0,.493,.035,d-.024,spot)
    return true
  }
  if(type==='sinkUnit'){
    box(0,0,.053,w-.058,.811,d-.039,timber)
    box(0,0,.854,w,.072,d,ivory,T.porcelain)
    box(0,d/2,.113,w-.13,.66,.036,ink)
    box(.275,d/2+.034,.591,.061,.042,.064,chrome,T.metal)
    box(.189,0,.925,.429,.029,.357,chrome,T.metal)
    pad(.189,0,.955,.368,.305,slate,T.glass)
    pole(.18,-.205,.941,.246,.018,chrome)
    beam(.18,-.205,1.18,.18,-.031,1.18,.018,chrome)
    pole(-.263,0,.927,.047,.158,iron)
    return true
  }
  if(type==='cloakroom'){
    // Hand basin on the cistern in the narrowest flats.
    box(0,-.362,0,w,h,.079,ivory,T.wallTile)
    box(0,-.205,.079,.489,.78,.229,ivory,T.porcelain)
    box(0,-.194,.859,.56,.073,.292,ivory,T.porcelain)
    pad(0,-.189,.933,.367,.187,glass,T.glass)
    pole(.181,-.293,.911,.163,.018,chrome)
    beam(.181,-.293,1.062,.053,-.213,1.062,.016,chrome)
    box(0,-.302,1.224,.466,.533,.045,glass,T.glass)
    m.observe?.(witness,'basin')
    const toilet=m.n
    pole(0,.128,.012,.391,.14,ivory,T.porcelain,10,.222)
    pole(0,.128,.408,.047,.224,ivory,T.porcelain,12)
    pole(0,.128,.456,.003,.166,iron,T.glass,12)
    m.observe?.(toilet,'toilet')
    for(const s of [-1,1])box(s*(w*.5-.028),0,0,.056,h,d,ink,T.wainscot)
    return true
  }
  if(type==='kitchenette'){
    box(0,0,.066,w-.058,.791,d-.072,ink)
    box(0,0,.851,w,.087,d,ivory,T.porcelain)
    for(const side of [-1,1]){
      box(side*.353,.292,.104,.677,.721,.035,timber)
      box(side*.119,.321,.708,.14,.026,.036,chrome,T.metal)
    }
    box(.299,0,.933,.553,.024,.375,chrome,T.metal)
    pad(.299,0,.96,.479,.305,slate,T.glass)
    pole(.297,-.221,.944,.291,.024,chrome)
    beam(.297,-.221,1.231,.297,-.061,1.231,.024,chrome)
    box(-.389,0,.937,.448,.047,.461,iron,T.metal)
    pole(-.389,0,.984,.016,.163,slate,T.metal,9)
    return true
  }
  if(type==='washbasin'&&f.compact){
    // Wall-hung porcelain, a shallow mirrored cabinet and a strip light.
    const back=-d*.5
    box(0,back-.014,.71,w,h-.71,.112,ivory,T.wallTile)
    if(h>=1.756){
      box(0,back+.093,1.128,w-.046,.562,.103,trim)
      box(0,back+.151,1.158,w-.094,.508,.023,glass,T.glass)
      box(0,back+.121,1.695,w-.036,.061,.142,ink,T.metal)
      box(0,back+.143,1.687,w-.114,.019,.104,0xffdfa3,T.light)
      for(const x of [-.149,-.11])beam(x,.002,1.432,x+.139,.002,1.617,.005,0xaac3c3)
    }
    // A recessed bowl, drain and mixer, with soap on the back ledge.
    box(0,0,.733,w-.036,.084,d-.025,ivory,T.porcelain)
    box(0,-.111,.817,w,.087,.108,ivory,T.porcelain)
    box(0,.144,.817,w,.087,.042,ivory,T.porcelain)
    for(const s of [-1,1])box(s*(w/2-.029),.033,.817,.058,.087,.18,ivory,T.porcelain)
    pad(0,.033,.819,w-.116,.18,0x9db4b1,T.porcelain)
    pole(0,0,.82,.004,.024,slate)
    pole(0,-.099,.904,.134,.014,chrome)
    beam(0,-.099,1.028,0,.014,1.028,.014,chrome)
    pole(0,.013,1.004,.026,.014,chrome)
    pole(.164,-.084,.905,.104,.033,spot,T.enamel)
    pole(.164,-.084,1.009,.027,.011,chrome)
    beam(.128,-.084,1.034,.169,-.084,1.034,.007,chrome)
    pole(0,0,0,.733,.029,chrome)
    // Keep the hanging towel inside the collision footprint.
    beam(-.191,.14,.694,.191,.14,.694,.012,chrome)
    for(const s of [-1,1])pole(s*.19,.14,.69,.051,.009,chrome)
    box(-.043,.14,.323,.205,.385,.041,ink,T.cloth)
    box(-.043,.161,.36,.204,.027,.004,spot,T.knit)
    m.observe?.(witness,'basin')
    return true
  }
  if(type==='bath'||type==='washbasin'){
    const compact=type==='washbasin',back=-d/2
    const cx=w*.228,tx=-w*.245
    const g=fittingFrame(m,f,y),detail=!m.lightDetail&&!f.wing
    // Tiled service wall and a mirrored medicine cabinet.
    box(0,back+.038,0,w,h,.066,compact?slate:0xc0c7bd,T.wallTile)
    box(0,back+.081,1.038,w,.056,.021,ink,T.porcelain)
    const cabinet=m.n
    box(cx,back+.133,1.139,.646,.677,.127,trim)
    box(cx,back+.204,1.176,.587,.605,.021,glass,T.glass)
    box(cx,back+.22,1.133,.68,.039,.164,ivory,T.porcelain)
    if(!m.lightDetail){
      // Two separate leaves, routed pulls and a small top valance.
      g.face(cx-.093,back+.216,1.176,.005,.605,iron,T.metal)
      for(const s of [-1,1])box(cx-.093+s*.024,back+.222,1.215,.009,.109,.013,chrome,T.metal)
      box(cx,back+.171,1.806,.67,.035,.197,trim)
    }
    m.observe?.(cabinet,'medicineCabinet')
    const basin=m.n
    // Vanity, enamel basin and steel mixer.
    box(cx,-.038,.064,.673,.709,.514,timber)
    box(cx,-.027,.768,.725,.083,.578,ivory,T.porcelain)
    for(const a of [-1,1]){
      box(cx+.162*a,.226,.117,.31,.576,.028,ink)
      box(cx+.061*a,.25,.56,.029,.084,.027,chrome,T.metal)
    }
    vanityBowl(m,f,y,cx)
    mixer(g,cx,spot,detail)
    m.observe?.(basin,'basin')
    if(f.laundry){
      // Woven hamper under the towel rail, folded linen on the rim.
      box(tx,.036,.016,.424,.503,.413,0xa57c4c,T.knit)
      for(const b of [.026,.487])box(tx,.036,b,.451,.042,.439,0x775231)
      for(const z of [-.107,.181])box(tx,z,.525,.122,.026,.046,trim)
      box(tx,.067,.527,.343,.062,.289,ivory,T.knit)
      box(tx+.023,.081,.589,.312,.058,.273,spot,T.plaid)
      bathLinen(m,f,y,style,brief)
      return true
    }
    const toilet=m.n
    // Cistern, flush button and a flared ceramic pedestal.
    box(tx,back+.183,.308,.427,.482,.202,ivory,T.porcelain)
    box(tx,back+.184,.789,.46,.044,.213,ivory,T.porcelain)
    pole(tx,back+.184,.834,.01,.042,chrome)
    if(detail){
      g.pole(tx,.096,.017,.24,.151,ivory,T.porcelain,14,.112,false)
      g.pole(tx,.096,.218,.197,.112,ivory,T.porcelain,18,.196,false)
      toiletSeat(g,tx)
    }else{
      pole(tx,.107,.017,.303,.152,ivory,T.porcelain,10,.113)
      pole(tx,.107,.21,.206,.125,ivory,T.porcelain,12,.218)
      pole(tx,.107,.416,.04,.228,0xe1dfd1,T.porcelain,12)
      pole(tx,.107,.456,.002,.159,0x768783,T.glass,12)
      box(tx,-.115,.418,.366,.043,.108,ivory,T.porcelain)
    }
    m.observe?.(toilet,'toilet')
    bathLinen(m,f,y,style,brief)
    if(f.shower)showerFitting(m,f.shower,y,style,brief)
    return true
  }
  if(type==='shower'){
    showerFitting(m,f,y,style,brief)
    return true
  }
  if(type==='screen'){
    for(const i of [-1,0,1]){
      const x=i*w/3,z=i===0?.043:-.027
      box(x,z,.133,w/3-.024,h-.201,.049,ivory,T.curtain)
      for(const h of [.126,.75,1.81])box(x,z,h,w/3,.051,.078,trim)
      box(x-w/6+.023,z,0,.048,1.876,.087,trim)
    }
    box(w/2-.022,-.027,0,.044,1.876,.081,trim)
    return true
  }
  if(type==='noticeboard'){
    for(const side of [-1,1])box(side*(w*.5-.194),0,0,.051,.892,.067,trim)
    box(0,0,.86,w,1.28,.114,trim)
    box(0,.064,.917,w-.123,1.159,.018,0x2d4e43,T.porcelain)
    box(0,.075,.86,w,.055,.09,timber)
    for(let i=0;i<7;i++)box(-1.07+.23*i,.089,1.617+.061*(i%2),.132,.013,.018,ivory,T.solid)
    return true
  }
  if(type==='hallstand'||type==='console'||type==='trunk'){
    const chest=type==='trunk',top=chest?.57:type==='console'?.84:.52
    box(0,0,.061,w-.064,top-.094,d-.041,timber)
    box(0,0,top-.049,w,.059,d,scale(timber,1.22))
    if(chest){
      for(const k of [-1,1])box(k*.32,0,.036,.051,top-.014,d+.006,iron,T.metal)
      box(0,d/2,.316,.105,.122,.036,0xaf9757,T.brass)
    }else for(const k of [-1,1]){
      box(k*w*.236,d/2-.023,.12,w*.45,top-.2,.036,ink)
      box(k*.105,d/2+.011,top-.214,.069,.028,.034,chrome,T.metal)
    }
    if(type==='hallstand'){
      box(0,-.193,.51,w-.069,1.39,.065,trim)
      box(0,-.029,1.813,w,.088,.42,timber)
      for(const k of [-1,0,1]){
        const x=k*.399
        box(x,-.115,1.599,.033,.046,.135,chrome,T.metal)
        if(k!==1){
          box(x,-.073,.742,.306,.859,.141,k?ink:spot,T.cloth)
          box(x,.002,.81,.036,.743,.018,iron,T.cloth)
          for(const j of [-1,1])box(x+j*.153,-.06,.914,.058,.598,.15,k?ink:spot,T.cloth)
        }
      }
    }else if(!chest){
      box(-.29,0,.855,.324,.059,.218,spot,T.cloth)
      pad(-.268,0,.918,.257,.144,ivory)
      pole(.359,0,.852,.229,.086,ink,T.porcelain,8,.059)
    }
    return true
  }
  if(type==='coffeeTable'||type==='island'||type==='pupilDesk'){
    const z=type==='pupilDesk'?-.194:0,top=type==='pupilDesk'?.75:h-.07
    const depth=type==='pupilDesk'?.61:d
    for(const side of [-1,1])for(const end of [-1,1])
      box(side*(w/2-.097),z+end*(depth/2-.093),0,.063,top,.063,iron,T.metal)
    box(0,z,top-.048,w,.063,depth,timber)
    if(type==='island'){
      box(0,0,.173,w-.126,.669,d-.129,ink)
      box(0,0,top,w,.057,d,ivory,T.porcelain)
    }else if(type==='pupilDesk'){
      for(const side of [-1,1])box(side*.179,.352,0,.038,1.019,.047,iron,T.metal)
      box(0,.284,.413,.446,.062,.416,timber)
      box(0,.354,.783,.44,.197,.043,timber)
      box(-.19,z,top+.016,.224,.027,.296,spot,T.cloth)
    }else{
      pad(-.18,0,top+.021,.369,.245,ivory,T.paper)
      pole(.29,.065,top+.015,.092,.054,spot,T.porcelain)
    }
    return true
  }
  if(type==='television'){
    box(0,0,.076,w,.367,d,timber)
    box(0,0,.441,.51,.088,.277,iron,T.metal)
    box(0,-.027,.518,1.34,.79,.111,iron,T.metal)
    box(0,.034,.557,1.26,.705,.021,0x243338,T.glass)
    return true
  }
  if(type==='displayCase'){
    displayCase(m,f,y,style,visited)
    return true
  }
  return false
}
