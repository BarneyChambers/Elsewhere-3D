import {at,basis,normal,scale} from './geo.js'
import {T} from './mesh.js'

// Keep the full footprint free during planning. Navigation already uses
// the individual parts, including the opening on the front right.
export function expandRooms(room){
  room.bath=null
  for(let i=room.fittings.length-1;i>=0;i--){
    const {p,u,w,d,type,parts}=room.fittings[i]
    if(!parts)continue
    if(type==='bathroom'||type==='washroom')room.bath={p,u,w,d}
    room.fittings.splice(i,1,...parts)
  }
}

const opening=1.38
export function enclose(piece,zone,dimensions,ceiling){
  const {p,u,w,d,type}=piece,q=basis(p,u),v=normal(u)
  const [width,depth,height]=dimensions
  const side=.12,front=d/2-side/2
  const fixture={type,p:q(-(w-width)/2+.34,-d/2+depth/2+.17),u,w:width,d:depth,h:height,zone}
  const wall=(p,u,w)=>({type:'divider',p,u,w,d:side,h:ceiling})
  const door=wall(q(-opening/2,front),u,w-2*side-opening)
  door.frame=zone
  piece.entrance=q(w/2-side-opening/2,d/2+.62)
  piece.parts=[fixture,wall(q((side-w)/2,0),v,d),wall(q((w-side)/2,0),v,d),door]
}
export function bathroomParts({p,u,w,d,type}){
  const q=basis(p,u),v=normal(u)
  const shower=type==='washroom'?.938:0
  const left=-w/2,right=w/2

  const fittings=[
    {type:'bath',p:q(shower/2,-d/2+.388),u,w:w-.24-shower,d:.766,h:2.23},
    {type:'partition',p:q(left+.05,0),u:v,w:d,d:.1,h:2.45},
    {type:'partition',p:q(right-.05,0),u:v,w:d,d:.1,h:2.45},
    {type:'partition',p:q(-.6,d/2-.051),u,w:w-1.42,d:.1,h:2.45}
  ]
  if(shower)fittings.push({type:'shower',p:q(left+.57,-d/2+.57),u,w:.898,d:1.114,h:2.21})
  return fittings
}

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

export function drawFitting(m,f,y,style,timber){
  const {type,p,u,w,d,h}=f,pt=basis(p,u)
  const {ink,spot,trim,wall}=style
  const box=(x,z,a,b,c,e,color,tex=T.wood)=>m.box(pt(x,z),y+a,b,c,e,color,tex,u,true)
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
    pole(0,.128,.012,.391,.14,ivory,T.porcelain,10,.222)
    pole(0,.128,.408,.047,.224,ivory,T.porcelain,12)
    pole(0,.128,.456,.003,.166,iron,T.glass,12)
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
    box(0,back+.093,1.128,w-.046,.562,.103,trim)
    box(0,back+.151,1.158,w-.094,.508,.023,glass,T.glass)
    box(0,back+.121,1.695,w-.036,.061,.142,ink,T.metal)
    box(0,back+.143,1.687,w-.114,.019,.104,0xffdfa3,T.light)
    for(const x of [-.149,-.11])beam(x,.002,1.432,x+.139,.002,1.617,.005,0xaac3c3)
    // A recessed bowl, drain and mixer, with soap on the back ledge.
    box(0,0,.733,w-.036,.084,d-.025,ivory,T.porcelain)
    box(0,-.111,.817,w,.087,.108,ivory,T.porcelain)
    box(0,.144,.817,w,.087,.042,ivory,T.porcelain)
    for(const s of [-1,1])box(s*.216,.033,.817,.058,.087,.18,ivory,T.porcelain)
    pad(0,.033,.819,.374,.18,0x9db4b1,T.porcelain)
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
    return true
  }
  if(type==='bath'||type==='washbasin'){
    const compact=type==='washbasin',back=-d/2
    const cx=w*.228,tx=-w*.245
    // Tiled service wall and a mirrored medicine cabinet.
    box(0,back+.038,0,w,h,.066,compact?slate:0xc0c7bd,T.wallTile)
    box(0,back+.081,1.038,w,.056,.021,ink,T.porcelain)
    box(cx,back+.133,1.139,.646,.677,.127,trim)
    box(cx,back+.204,1.176,.587,.605,.021,glass,T.glass)
    box(cx,back+.22,1.133,.68,.039,.164,ivory,T.porcelain)
    // Vanity, enamel basin and steel mixer.
    box(cx,-.038,.064,.673,.709,.514,timber)
    box(cx,-.027,.768,.725,.083,.578,ivory,T.porcelain)
    for(const a of [-1,1]){
      box(cx+.162*a,.226,.117,.31,.576,.028,ink)
      box(cx+.061*a,.25,.56,.029,.084,.027,chrome,T.metal)
    }
    box(cx,-.01,.849,.521,.064,.357,0xdfe1d5,T.porcelain)
    pad(cx,-.01,.916,.436,.274,glass,T.glass)
    pole(cx,-.213,.851,.188,.021,chrome)
    beam(cx,-.213,1.036,cx,-.058,1.036,.019,chrome)
    pole(cx+.274,.078,.857,.116,.037,spot,T.glass)
    pole(cx+.274,.078,.96,.045,.021,ivory)
    // Cistern, flush button and a flared ceramic pedestal.
    box(tx,back+.183,.308,.427,.482,.202,ivory,T.porcelain)
    box(tx,back+.184,.789,.46,.044,.213,ivory,T.porcelain)
    pole(tx,back+.184,.834,.01,.042,chrome)
    pole(tx,.107,.017,.303,.152,ivory,T.porcelain,10,.113)
    pole(tx,.107,.21,.206,.125,ivory,T.porcelain,12,.218)
    pole(tx,.107,.416,.04,.228,0xe1dfd1,T.porcelain,12)
    pole(tx,.107,.456,.002,.159,0x556265,T.glass,12)
    box(tx,-.115,.418,.366,.043,.108,ivory,T.porcelain)
    beam(tx-.214,back+.138,1.434,tx+.214,back+.138,1.434,.018,chrome)
    box(tx,back+.15,1.123,.29,.33,.044,spot,T.knit)
    box(tx,back+.175,1.157,.291,.024,.008,ivory,T.cloth)
    return true
  }
  if(type==='shower'){
    box(0,0,.018,w,.088,d,ivory,T.porcelain)
    pad(0,0,.108,w-.094,d-.11,slate,T.wallTile)
    pole(.175,.269,.109,.009,.051,chrome)
    box(0,-d/2+.04,.097,w,h-.1,.068,0x86a9a3,T.wallTile)
    pole(.056,-.412,.921,1.067,.018,chrome)
    beam(.056,-.412,1.978,.056,-.16,1.978,.018,chrome)
    pole(.056,-.16,1.896,.092,.118,chrome,T.metal,9,.025)
    box(.056,-.397,.89,.25,.074,.066,chrome,T.metal)
    for(const z of [-.45,.46])pole(w/2-.021,z,.108,1.99,.019,chrome)
    box(w/2-.021,0,.115,.022,1.946,.915,glass,T.frosted)
    beam(-.415,.451,2.092,.415,.451,2.092,.015,chrome)
    for(let j=0;j<6;j++)box(-.39+j*.041,.449+.034*(j%2),.179,.06,1.911,.038,j%2?ink:scale(ink,1.27),T.curtain)
    return true
  }
  if(type==='partition'||type==='divider'){
    const tiled=type==='partition'
    box(0,0,.008,w,h-.012,d-.017,tiled?0xb6beba:wall,tiled?T.wallTile:T.plaster)
    for(const a of [.023,tiled?1.024:.843,h-.115])box(0,0,a,w,.071,d+.015,a<.4?trim:ink)
    for(const side of [-1,1])box((w/2-.038)*side,0,0,.076,h,d+.026,trim)
    if(f.frame){
      // An open door, glazed fanlight, threshold and two-sided casing.
      const x=(w+opening)*.5
      box(x,0,2.12,opening,h-2.12,d-.017,wall,T.plaster)
      box(x,0,2.19,opening-.12,.29,d+.002,glass,T.frosted)
      for(const a of [2.08,2.47])box(x,0,a,opening,.081,d+.041,trim)
      for(const side of [-1,1])box(x+side*(opening-.062)*.5,0,0,.062,2.55,d+.044,trim)
      pad(x,0,.023,opening-.128,.185,trim,T.wood)
      box(w/2-.19,d/2,1.097,.087,.128,.025,ivory,T.porcelain)
      box(w/2-.19,d/2+.015,1.132,.037,.057,.011,iron,T.metal)
      // The inside face of each return backs onto a reserved aisle. Keep
      // its shallow wall fittings on this face, clear of neighbouring loot.
      const x0=-.09
      if(f.frame==='bedroom'){
        box(x0,-.096,1.79,.87,.083,.122,trim)
        for(const side of [-1,1]){
          const a=x0+side*.216
          box(a,-.142,1.68,.045,.15,.043,chrome,T.metal)
          box(a,-.126,.92,.268,.779,.056,side>0?spot:ink,T.cloth)
          box(a,-.158,.955,.267,.043,.013,ivory,T.knit)
        }
      }else if(f.frame==='treatment'){
        box(x0,d/2,1.26,.54,.54,.036,ivory,T.porcelain)
        for(const a of [.12,.38])box(x0,d/2+.02+a*.01,1.53-a/2,.5-a,a,.012,0x2e746f,T.enamel)
      }else if(f.frame==='study'){
        box(x0,-.064,1.17,.89,.61,.04,timber)
        for(const a of [-.266,0,.266])box(x0+a,-.09,1.23,.217,a?.297:.39,.012,ivory,T.paper)
      }else{
        // A steel kick plate and a pair of horizontal push rails.
        box(0,0,.05,w-.11,.38,d+.027,slate,T.metal)
        for(const a of [1.01,1.15])box(0,0,a,w-.13,.051,d+.047,chrome,T.metal)
      }
      box(x0,-.115,2.02,.44,.105,.153,trim,T.metal)
      box(x0,-.132,1.987,.346,.033,.124,0xffe6b1,T.light)
    }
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
    box(0,0,0,w,.66,d,ink)
    for(const k of [-1,1])for(const j of [-1,1])box(k*(w/2-.033),j*(d/2-.032),.657,.051,.591,.052,chrome,T.metal)
    for(const k of [0,1]){
      const base=.657+k*.277
      box(0,0,base,w,.044,d,ivory,T.porcelain)
      for(let i=0;i<5;i++){
        const x=(i-2)*.346
        if(['bakery','coffee','restaurant'].includes(style.scene))pole(x,.069,base+.042,.127,.153,0xbc8144,T.porcelain,7,.091)
        else box(x,.019,base+.042,.232,.144,.379,i%2?spot:slate,T.cloth)
      }
    }
    box(0,0,1.239,w,.048,d,trim)
    return true
  }
  return false
}
