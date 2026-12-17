import {T} from './mesh.js'
import {at,lerp,random,hash,scale} from './geo.js'
import {black,ivory,brass,metal,steel,vessel} from './fitting-tools.js'

// A pair of fixed berths. Keep the lower mattress at interaction
// height. The high guard and ladder share a single collision footprint.
export function bunk(g,f,s,r){
  const {m,box,cushion}=g,{w,d,h}=f,start=m.n
  const wood=s.wood,paint=r()<.5?metal:s.trim,tex=paint===metal?T.metal:T.wood
  const x=w/2-.031,z=d/2-.032
  for(const side of [-1,1]){
    for(const back of [-1,1])box(side*x,back*z,0,.057,h,.061,paint,tex)
    box(0,side*z,h-.245,w-.077,.219,.04,wood,T.wood)
    box(-x,0,h-(side===1?.049:.192),.044,.04,d-.063,wood,T.wood)
    box(x,-.211,h-(side===1?.049:.192),.044,.04,d-.48,wood,T.wood)
  }
  for(const top of [.414,h-.305]){
    box(0,0,top-.211,w-.04,.092,d-.058,paint,tex,0,true)
    cushion(0,0,top-.123,w-.088,.123,d-.149,ivory,T.cloth,0,.039)
    cushion(0,.223,top,w-.088,.065,d-.675,top<1?s.ink:s.fabric,T.knit,0,.032)
    box(0,-.378,top+.044,w-.077,.028,.161,s.spot,T.plaid)
    const pil=m.n
    cushion(0,-d*.337,top,w*.782,.123,.381,ivory,T.knit,r(-.049,.049),.048)
    m.observe?.(pil,'pillow')
  }
  const end=z-.426
  box(x,end,.041,.042,h-.05,.041,paint,tex)
  for(let j=0;j<5;j++)box(x,end+.213,.189+j*.233,.048,.037,.422,wood,T.wood)
  m.observe?.(start,'bunkBed')
}

function fittedBed(frame,f,s,r){
  const g=f.head?frame:frame.subframe(0,0,0,-Math.PI/2)
  const {box,cushion,flat,rod,pole,face}=g
  const w=f.head?f.w:f.d,d=f.head?f.d:f.w,h=f.h
  const paint=f.sleep==='painted',rope=f.sleep==='charpai'
  const mat=['futon','mat'].includes(f.sleep)
  const wood=paint?0xb74c23:s.wood
  const linen=r.pick([s.ink,scale(s.spot,.91),s.fabric,0xb7a791,0x567475])
  const sheet=r.pick([ivory,0xe5d3bc,0xbec8c4,0xdfc792])
  const thick=mat?.092:rope?.067:.158
  const deck=h-thick
  if(rope){
    for(const a of [-1,1]){
      box(0,a*(d/2-.053),deck-.095,w-.07,.089,.071,wood,T.wood)
      box(a*(w/2-.047),0,deck-.088,.073,.088,d-.08,wood,T.wood)
      for(const b of [-1,1]){
        const x=a*(w/2-.064),z=b*(d/2-.065)
        pole(x,z,0,deck+.026,.044,wood,T.wood,7,.06)
        for(const y of [.119,deck-.102])pole(x,z,y,.031,.069,s.spot,T.enamel,8)
      }
    }
    const n=Math.floor(d/.073)
    for(let i=0;i<n;i++){
      const z=(i+.5)*d/n-d/2
      rod(-w/2+.045,z,deck-.012,w/2-.045,z,deck-.012,.014,i%3?s.spot:ivory,T.knit,4)
    }
    for(let i=0;i<10;i++){
      const x=(i-4.5)*w/10
      rod(x,-d*.46,deck-.021,x,d*.46,deck-.021,.014,0xc69a65,T.knit,4)
    }
  }else if(mat){
    flat(0,0,.013,w+.027,d+.035,s.trim,T.knit)
    box(0,0,.014,w-.012,deck-.014,d-.012,0xc2a572,T.carpet)
  }else if(f.sleep==='platform'||f.sleep==='divan'){
    box(0,0,0,w,deck,d,s.wall,T.limewash)
    box(0,0,deck*.51,w+.011,.08,d+.013,s.spot,T.azulejo)
  }else{
    const upholstered=f.sleep==='upholstered'
    const base=upholstered?s.fabric:wood,finish=upholstered?T.cloth:T.wood
    for(const a of [-1,1])for(const b of [-1,1])
      box(a*(w/2-.077),b*(d/2-.081),0,.093,deck,.097,wood,T.wood)
    box(0,0,deck*.36,w,deck*.64,d,base,finish)
    if(upholstered)cushion(0,-d/2+.072,deck,w,.66,.145,base,T.knit)
    else{
      box(0,-d/2+.052,deck,w,.387,.091,wood,T.wood)
      box(0,-d/2+.042,deck+.387,w,.045,.126,scale(wood,1.17),T.wood)
      for(let i=0;i<6;i++){
        const c=paint?i%2?0x1f6062:brass:scale(wood,.79)
        if(g.m.lightDetail)face(w*(i/6-.417),-d/2+.107,deck+.154,w*.131,.211,c,T.wood)
        else box(w*(i/6-.417),-d/2+.099,deck+.154,w*.131,.211,.016,c,T.wood)
      }
    }
    if(paint)for(let i=0;i<5;i++)
      face(w*(i/5-.4),d/2+.002,deck*.47,w*.154,deck*.338,i%2?0x26555c:0xd69629,T.fret)
  }
  cushion(0,0,deck,w-.055,thick,d-.088,sheet,T.knit,0,.044)
  const fold=r(.105,.144),length=d*(.926-fold*2)
  cushion(0,fold*d,h-.015,w-.036,.081,length,linen,T.knit,0,.037)
  const near=fold*d-length/2
  cushion(0,near+.078,h+.042,w-.065,.041,.19,sheet,T.cloth,r(-.022,.022))
  for(let i=0;i<3;i++)flat(0,fold*d+length/2-.264+i*.051,h+.069,w-.102,i===1?.033:.009,
    i===1?s.spot:ivory,T.knit)
  const pillows=w>1.22?2:1
  for(let i=0;i<pillows;i++){
    const x=(i-(pillows-1)/2)*w*.46
    const pillow=g.m.n
    cushion(x,-d*.331,h+.001,w/pillows*.82,.136,.373,sheet,T.cloth,r(-.086,.086),.073)
    g.m.observe?.(pillow,'pillow')
    if(!mat&&r()<.39)cushion(x,-d*.208,h+.074,.316,.182,.239,s.spot,T.plaid,r(-.19,.19))
  }
}

function hearth(g,f,s,top){
  const {box,pole,rod,disc,face}=g
  if(!f.iron){
    pole(0,0,0,.118,.414,0xb8875b,T.clay,12,.372)
    pole(0,0,.111,.076,.324,0x554b3e,T.clay,10,.33)
    for(let i=0;i<7;i++)box(0,.014,.178+i*.011,.452,.062,.062,i%2?black:0x754332,T.wood,i*1.3)
    return
  }
  box(0,0,0,.636,.028,.638,0x887660,T.slab)
  for(const x of [-.196,.196])for(const z of [-.19,.19])box(x,z,.024,.06,.16,.061,metal,T.metal)
  box(0,0,.172,.49,.438,.471,0x383f3e,T.metal)
  face(0,.238,.246,.337,.26,0x191a19)
  face(0,.243,.271,.28,.213,0x585854,T.metal)
  for(let i=0;i<5;i++)face((i-2)*.046,.247,.291,.024,.047,black)
  disc(.092,.251,.421,.031,brass)
  box(0,0,.602,.562,.058,.537,black,T.metal)
  pole(.041,.079,.66,.018,.158,0x777370,T.metal,12)
  pole(.041,.079,.678,.118,.121,0x4a4d4d,T.metal,11,.104)
  pole(.041,.079,.796,.017,.12,steel,T.metal,11)
  pole(.041,.079,.813,.057,.037,metal,T.wood)
  if(f.flue){
    rod(0,-.12,.649,0,-.12,1.83,.079,metal,T.metal,9)
    rod(0,-.12,1.83,0,0,top,.078,metal,T.metal,9)
    pole(0,-.12,1.788,.072,.091,steel,T.metal,10)
    pole(0,0,top-.087,.086,.132,black,T.metal,10)
  }
}

function waterJar(g,f,s,r){
  const {pole,box,rod}=g
  const h=f.h
  box(0,0,.021,f.w-.032,.094,f.d-.046,s.wood,T.wood)
  vessel(g,-.141,0,.113,h-.158,.226,r.pick([0x9b5835,0x9f7853,s.ink]),T.clay)
  pole(-.141,0,h-.032,.027,.127,s.wood,T.wood,10)
  pole(-.141,0,h-.005,.035,.032,brass)
  rod(-.141,.183,.341,-.141,.256,.341,.024,brass,T.brass,7)
  pole(-.141,.251,.285,.068,.023,brass,T.brass,6)
  box(-.141,.216,.384,.129,.021,.021,steel,T.metal)
  pole(.223,0,.115,.179,.134,steel,T.metal,8,.172)
  pole(.223,0,.292,.016,.174,0x768781,T.enamel,8)
  pole(.223,0,.308,.008,.155,0x455758,T.glass,8)
}

export function bedchamber(g,f,s,r,top){
  const witness=g.m.n
  const {box,pole}=g
  if(f.berth)bunk(g,f,s,r)
  else if(f.type==='cot'||f.type==='bed')fittedBed(g,f,s,r)
  else if(f.type==='hearth')hearth(g,f,s,top)
  else if(f.waterJar)waterJar(g,f,s,r)
  else if(f.basin&&s.radial){
    for(const x of [-1,1])box(x*.238,0,.019,.054,.619,.348,s.wood,T.wood)
    box(0,0,.617,.714,.051,.477,s.wood,T.wood)
    pole(-.082,0,.666,.162,.121,0xacc0b7,T.enamel,11,.216)
    pole(-.082,0,.827,.021,.218,ivory,T.porcelain,11)
    pole(-.082,0,.848,.003,.198,0x6d898b,T.glass,11)
    vessel(g,.231,-.039,.668,.204,.096,s.spot)
    box(.134,.21,.452,.164,.232,.037,s.ink,T.knit)
  }else if(f.type==='nightstand'){
    box(0,0,0,.384,.483,.491,s.wood,T.wood)
    box(0,0,.48,.414,.05,.51,s.trim,T.wood)
    for(const b of [.104,.312])box(0,.248,b,.084,.026,.018,brass,T.brass)
    g.m.observe?.(witness,'nightTable')
    const lamp=g.m.n
    pole(0,0,.531,.047,.096,s.trim,T.wood)
    pole(0,0,.577,.266,.018,brass,T.brass)
    const shade=g.m.n
    pole(0,0,.755,.179,.138,0xffdb9a,T.light,10,.092)
    g.m.observe?.(shade,'lampShade')
    g.m.observe?.(lamp,'tableLamp')
  }else return false
  if(g.m.observe){
    if(f.type==='bed'||f.type==='cot'){
      g.m.observe(witness,'bed')
      if(!f.berth&&f.sleep==='futon')g.m.observe(witness,'futon')
    }
  }
  return true
}

export function radialCeiling(m,room,s){
  const {y,center,p}=room,top=room.stairs?.ceiling||2.92
  const r=random(hash('crown',room.salt))
  const felt=room.brief.craft==='felt',clay=room.brief.craft==='clay'
  const timber=felt?0xb34821:s.wood
  for(let i=0;i<p.length;i++){
    const a=p[i],b=p[(i+1)%p.length]
    const edge=t=>lerp(center,lerp(a,b,t),.974)
    const crown=t=>lerp(center,lerp(a,b,t),.162)
    const rise=top-.079
    m.quad(at(edge(0),2.46+y),at(edge(1),2.46+y),at(crown(1),rise+y),at(crown(0),rise+y),
      scale(s.wall,r(.83,1.07)),felt?T.cloth:clay?T.limewash:T.grass)
    const bars=clay?1:3
    for(let j=0;j<bars;j++){
      const t=j/bars
      m.beam(at(edge(t),2.435+y),at(crown(t),rise+y-.036),clay?.059:.03,timber,T.wood,5)
    }
    for(const h of [rise-.024,rise-.122])m.beam(at(crown(0),y+h),at(crown(1),y+h),.055,timber,T.wood,6)
  }
  m.pole(center,y+top-.065,.04,.33,felt?0xb5d9de:s.trim,felt?T.frosted:T.wood,16)
}
