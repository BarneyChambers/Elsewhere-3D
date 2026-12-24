import {hash,scale,TAU} from './geo.js'
import {T} from './surfaces.js'
import {lettering} from './interior-art.js'
import {bakeryDisplay,flowerPail,flowerStand,marketStand,pantry} from './shire-interiors-stock.js'

const gold=0xc7984e,ivory=0xf0e4c8,black=0x282423

// Each face has recessed panels, then rails proud of the stiles. The
// full top and the customer's foot rail fit inside the reserved footprint.
function joinery(g,f,s,bar,coarse){
  const {box,face,rod}=g,{w,d,h}=f
  const wood=bar?s.wood:s.cabinets,z=d/2-.147
  box(0,-.061,.011,w-.119,.139,d-.183,s.trim,T.wood)
  box(0,-.052,.148,w-.078,h-.207,d-.19,wood,T.wood)
  box(0,0,h-.077,w,.077,d,bar?scale(s.wood,1.155):s.counter,T.wood,0,true)
  if(coarse)return
  const bays=Math.max(2,Math.round(w/.463)),step=(w-.14)/bays
  const trim=scale(wood,.74),wear=scale(wood,1.231)
  for(const edge of [1,-1]){
    if(edge<0&&f.support)continue
    const a=edge<0?Math.PI:0
    const front=edge<0?-z-.104:z
    for(let i=0;i<bays;i++){
      const x=step*(i+.5-bays/2)
      face(x,front+edge*.003,.192,step-.051,h-.337,trim,T.wood,a)
      face(x,front+edge*.005,.207,step-.082,h-.371,wear,T.wood,a)
      face(x,front+edge*.007,.215,step-.094,h-.385,wood,T.wood,a)
      if(i)box(x-step/2,front+edge*.009,.139,.047,h-.218,.033,trim,T.wood)
    }
    for(const b of [.122,h-.136])box(0,front+edge*.016,b,w-.043,.061,.051,trim,T.wood)
    face(0,front+edge*.043,h-.116,w-.087,.012,bar?gold:wear,bar?T.brass:T.wood,a)
  }
  for(const sign of [-1,1])
    box(sign*(w/2-.056),z-.028,.139,.089,h-.212,.105,trim,T.wood)
  if(!bar)return
  const fz=d/2-.028
  rod(-w*.461,fz,.172,w*.461,fz,.172,.023,gold,T.brass,8,.023,true)
  for(const x of [-w*.419,0,w*.419]){
    rod(x,z,.209,x,fz,.172,.017,gold,T.brass)
    rod(x,z+.022,.209,x,z+.049,.202,.048,gold,T.brass,8,.041,true)
  }
}

function alePump(g,x,base,i,hue,coarse){
  const {box,disc,pole,rod}=g,z=.026
  const y=base+.026
  pole(x,z,y,.235,.039,gold,T.brass,8,.032,false)
  rod(x,z,y+.205,x,z+.069,y+.485,.026,black,T.enamel,8,.042,true)
  if(coarse){
    disc(x,z+.085,y+.236,.069,hue,T.enamel,8)
    return
  }
  pole(x,z,y,.033,.068,gold,T.brass,10,.056)
  pole(x,z,y+.028,.133,.048,black,T.enamel,8,.037,false)
  for(const h of [.054,.136,.183])pole(x,z,y+h,.018,.049,gold,T.brass,8,.046)
  rod(x,z,y+.139,x,z-.085,y+.119,.014,gold,T.brass)
  rod(x,z-.085,y+.119,x,z-.098,y+.052,.013,gold,T.brass,7,.011,true)
  rod(x,z+.055,y+.411,x,z+.061,y+.451,.041,ivory,T.porcelain,8,.043,true)
  rod(x,z+.065,y+.471,x,z+.069,y+.504,.048,gold,T.brass,8,.034,true)
  const b=y+.249
  rod(x,z+.021,b,x,z+.063,b,.078,gold,T.brass,12,.078,true)
  disc(x,z+.065,b,.069,ivory,T.enamel,12)
  disc(x,z+.067,b,.059,hue,T.enamel,12)
  box(x,z+.065,b-.022,.133,.047,.012,hue,T.enamel)
  lettering(g.m,g.q(x,z+.073),g.u,g.y+b-.017,.119,.043,['ALE','IPA','RYE','OLD'][i])
}

function publicBar(g,f,s,state,coarse){
  const {box,pole,inset,face}=g,{w,h}=f
  joinery(g,f,s,true,coarse)
  if(!f.return){
    const count=w<1.5?2:w>=2.2&&s.print%2===0?4:3
    const mid=w*.063
    box(mid,-.018,h,count*.217+.067,.026,.254,gold,T.brass)
    if(!coarse){
      box(mid,-.068,h+.026,count*.217+.054,.004,.114,black,T.metal)
      for(let j=0;j<4;j++)
        box(mid,-.115+j*.025,h+.03,count*.217,.006,.009,gold,T.brass)
    }
    for(let i=0;i<count;i++)
      alePump(g,mid+(i-(count-1)/2)*.217,h,i,[s.fabric,s.ink,0x37506b,0x60322c][i],coarse)
  }
  if(coarse)return
  // Cork runners and brass service bell remain after the shelf empties.
  const bell=w*.382
  pole(bell,-.033,h,.017,.089,s.trim,T.wood,10)
  pole(bell,-.033,h+.019,.069,.081,gold,T.brass,10,.041)
  pole(bell,-.033,h+.089,.029,.012,gold,T.brass,6,.009)
  pole(bell,-.033,h+.118,.014,.025,black,T.enamel,7)
  const x=-w*.332
  box(x,-.026,h,.308,.012,.258,s.ink,T.cloth)
  if(state!==2)for(let j=0;j<(state===1?1:2);j++){
    const X=x+(j-.5)*.128
    pole(X,-.036,h+.012,.019,.039,ivory,T.frosted,9,.043)
    pole(X,-.036,h+.031,.135,.039,0xbdb7a7,T.partitionGlass,9,.052,false)
    pole(X,-.036,h+.166,.008,.053,ivory,T.frosted,9,.052,false)
    inset(X,-.036,h+.029,.034,0x96a095,T.glass)
  }
  if(f.return){
    box(0,0,h,.388,.051,.284,s.trim,T.wood)
    face(0,.146,h+.012,.291,.027,gold,T.brass)
    if(state!==2)for(const x of [-.129,0,.129]){
      if(state===1&&x===0)continue
      pole(x,0,h+.051,.166,.047,0x3a4738,T.glass,6,.047,false)
      pole(x,0,h+.217,.045,.047,0x3a4738,T.glass,6,.021,false)
      pole(x,0,h+.262,.058,.021,0x3a4738,T.glass,6)
      face(x,.049,h+.104,.072,.068,ivory,T.cloth)
    }
  }
}

function pubStool(g,f,s,coarse){
  const {rod,pole}=g,h=f.seat
  const half=.178
  for(const a of [-1,1])for(const b of [-1,1]){
    rod(a*half,b*half,0,a*.122,b*.122,h-.061,.024,s.trim,T.wood,6,.032,true)
    if(coarse)continue
    rod(a*half,b*half,.007,a*.174,b*.174,.043,.027,gold,T.brass,6,.028)
    rod(a*.154,b*.154,.251,a*.149,b*.149,.303,.035,s.wood,T.wood,7,.026)
    rod(a*.162,b*.162,.196,b*.162,-a*.162,.196,.018,b===a?gold:s.wood,b===a?T.brass:T.wood)
  }
  pole(0,0,h-.127,.062,.202,s.wood,T.wood,12,.224)
  pole(0,0,h-.069,.069,.226,s.fabric,T.cloth,12,.199)
  if(coarse)return
  pole(0,0,h-.079,.017,.229,scale(s.fabric,.77),T.cloth,14,.229,false)
  for(let j=0;j<14;j++){
    const a=j*TAU/14
    pole(.221*Math.cos(a),.221*Math.sin(a),h-.059,.014,.008,gold,T.brass,4)
  }
  for(const sign of [-1,1])rod(sign*.141,-.14,h-.119,sign*.162,-.196,f.h-.051,.022,s.trim,T.wood)
  g.box(0,-.197,f.h-.099,.357,.092,.056,s.wood,T.wood)
}

// Cast-iron till with a brass drawer, stepped keys and a glazed total.
function till(g,s){
  const {box,face,rod,pole}=g
  box(0,0,0,.441,.088,.368,s.trim,T.wood)
  box(0,0,.086,.399,.094,.337,black,T.enamel)
  box(0,.072,.179,.373,.112,.183,s.ink,T.enamel)
  box(0,.072,.289,.384,.026,.19,gold,T.brass)
  for(let row=0;row<2;row++)for(let j=0;j<6;j++)
    pole((j-2.5)*.052,-.123+.061*row,.179,.026+row*.018,.017,j===5?s.spot:ivory,T.enamel,6)
  box(0,.089,.312,.328,.119,.089,black,T.enamel)
  face(0,.134,.326,.298,.088,gold,T.brass)
  face(0,.136,.335,.281,.07,0x293833,T.glass)
  lettering(g.m,g.q(0,.138),g.u,g.y+.346,.213,.054,'000')
  face(0,.186,.013,.392,.056,gold,T.brass)
  face(0,.188,.019,.374,.044,s.trim,T.wood)
  rod(-.067,.206,.039,.067,.206,.039,.013,gold,T.brass,6,.013,true)
  rod(.191,.036,.167,.231,.036,.167,.022,gold,T.brass)
  rod(.231,.036,.167,.231,-.071,.258,.013,gold,T.brass)
  rod(.226,-.071,.258,.291,-.071,.258,.019,s.trim,T.wood,7,.019,true)
}

// Mechanical dial, needle and a shallow punched weighing pan.
function scalePan(g,s,state){
  const {box,disc,rod,pole}=g
  box(0,0,0,.378,.045,.269,black,T.metal)
  box(0,0,.044,.238,.214,.181,s.ink,T.enamel)
  rod(0,-.08,.168,0,.104,.168,.151,s.ink,T.enamel,12,.151,true)
  disc(0,.107,.168,.139,gold,T.brass,16)
  disc(0,.109,.168,.129,ivory,T.porcelain,16)
  for(let j=-6;j<=6;j++){
    const t=j*.386
    rod(.103*Math.sin(t),.111,.168+.103*Math.cos(t),.122*Math.sin(t),.111,.168+.122*Math.cos(t),.0028,black,T.solid,4)
  }
  const a=state===2?0:.91
  rod(0,.114,.168,.091*Math.sin(a),.114,.168+.091*Math.cos(a),.005,0x9f3b2e,T.solid,5,.002)
  disc(0,.12,.168,.013,black)
  pole(0,0,.296,.057,.044,gold,T.brass,8,.067)
  pole(0,0,.353,.063,.098,gold,T.brass,12,.204)
  if(state!==2)for(const x of [-.067,.067]){
    if(x>0&&state)continue
    const c=x>0?0x81873d:0xa23f2b
    pole(x,0,.413,.061,.039,c,T.cloth,7,.064,false)
    pole(x,0,.474,.046,.064,c,T.cloth,7,.032)
    rod(x,0,.515,x+.006,0,.537,.004,s.trim,T.wood,4)
  }
}

function shopCounter(g,f,s,kind,state,coarse){
  joinery(g,f,s,false,coarse)
  if(coarse){
    g.box(f.w*.22,0,f.h,.414,.317,.304,s.trim,T.wood)
    return
  }
  till(g.subframe(f.w*.226,-.025,f.h),s)
  const q=g.subframe(-f.w*.217,.017,f.h)
  if(kind==='florist')flowerPail(q,0,0,0,s.fabric,7,state)
  else scalePan(q,s,state)
}

export function tradeFitting(g,f,room,s,state,coarse){
  const kind=room.finish.shire,start=g.m.n
  if(f.type==='barstool'&&kind==='pub'){
    pubStool(g,f,s,coarse)
    if(!coarse)g.m.observe?.(start,'barstool')
  }else if(f.type==='counter'||f.type==='till'){
    if(kind==='pub')publicBar(g,f,s,state,coarse)
    else shopCounter(g,f,s,kind,state,coarse)
    if(!coarse)g.m.observe?.(start,'counter')
  }else if(f.type==='displayCase'){
    bakeryDisplay(g,f,s,kind==='coffee',state,coarse)
  }else if(f.type==='market'&&kind==='grocery'){
    marketStand(g,f,s,state,coarse)
  }else if(f.type==='shelf'||f.type==='rack'){
    pantry(g,f,s,kind,state,coarse)
  }else if(f.type==='planter'&&kind==='florist'){
    flowerStand(g,f,s,hash('flowers/'+room.fittings.indexOf(f),room.salt),coarse)
  }else return false
  return true
}
