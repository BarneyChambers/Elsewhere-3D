import {waystationDesk} from './venues/waystation-kit.js'
import {T} from './mesh.js'
import {scale,TAU} from './geo.js'
import {black,brass,ivory,metal,steel,books,potPlant,vessel} from './fitting-tools.js'
import {speaker} from './collections.js'
import {chairFrame,writingDepth} from './fitted-seats.js'
import {officeKit,studioKit} from './desk-objects.js'

function taskChair(g,cloth){
  const witness=g.m.n
  const {rod,pole,cushion,box}=g
  pole(0,0,.067,.375,.037,steel,T.metal)
  pole(0,0,.149,.264,.053,metal,T.metal)
  for(let j=0;j<5;j++){
    const x=Math.cos(TAU*j/5)*.239,z=Math.sin(TAU*j/5)*.239
    rod(0,0,.156,x,z,.074,.021,metal,T.metal,5)
    pole(x,z,.012,.058,.037,black,T.enamel,7)
  }
  cushion(0,0,.407,.52,.086,.478,cloth,T.cloth,0,.069)
  box(0,.224,.337,.072,.527,.038,black,T.metal)
  cushion(0,.204,.611,.496,.483,.091,cloth,T.cloth,0,.043)
  for(const side of [-1,1]){
    pole(.23*side,.024,.417,.277,.017,metal,T.metal)
    box(.23*side,.024,.685,.057,.044,.339,black,T.enamel)
  }
  g.m.observe?.(witness,'officeChair','chair')
}

function monitor(g,x,z,b,w,crt,music,r){
  const witness=g.m.n
  const {box,face}=g
  const h=w*(crt?.831:.562),C=crt?0xc4c3b5:black
  const front=z+(crt?.173:.032)
  box(x,z,b,w*.48,.033,.243,metal,T.metal)
  box(x,z,b+.03,w*.108,.169,.088,metal,T.metal)
  const y=b+(crt?.044:.14)
  box(x,z,y,w,h,crt?.361:.064,C,T.enamel,0,true)
  const inset=crt?.064:.023,W=w-inset*2,H=h-inset*2
  face(x,front+.01,y+inset,W,H,music?0x152743:0x275477,T.display)
  face(x,front+.013,y+inset+H*.86,W,H*.14,0x78aab9,T.display)
  if(music){
    for(let i=0;i<7;i++){
      const total=r(.3,.94),v=H*(.029+i*.113)
      const c=[0xd67a74,0xe3ad57,0x8a75cc,0x6397c1,0x3d9679][i%5]
      face(x-W*.48+W*total*.5,front+.014,y+inset+v,W*total,H*.091,c,T.display)
      for(let j=0;j<7;j++)
        face(x-W*.445+W*total*j/7,front+.016,y+inset+v+.006,.005,H*r(.012,.062),0x222e51,T.display)
    }
    face(x+W*.133,front+.017,y+inset,.003,H,ivory,T.display)
  }else{
    const X=x+W*r(-.12,.12),v=y+inset+.021
    face(X,front+.015,v,W*.666,H*.696,0xb7cdce,T.display)
    for(let i=0;i<6;i++){
      const len=W*r(.203,.54)
      face(X-W*.268+len*.5,front+.018,v+H*(.121+i*.071),len,.006,0x2e4653,T.display)
    }
    face(x-W*.38,front+.018,v+H*.38,.014,.014,ivory,T.display)
    face(x,front+.019,y+inset+.006,W,.017,0x4e94ac,T.display)
    for(let i=0;i<3;i++)face(x+W*(.31+i*.049),front+.02,y+inset+.007,.012,.012,
      i===1?0x86c8a4:ivory,T.display)
  }
  if(crt)for(let i=0;i<3;i++)face(x+.126+.024*i,front+.012,y+.018,.014,.014,0x4d5b54)
  g.m.observe?.(witness,'monitor')
}

function records(g,x,z,b,r,count){
  const {box,flat}=g
  let y=b
  for(let i=0;i<count;i++){
    const tone=r.pick([0xdbceaf,0x6b8475,0x547396,0x985044,0xc99e68,0x968b73])
    const a=r(-.102,.102),height=r(.018,.034)
    box(x,z,y,.244,.007,.319,tone,T.cloth,a)
    box(x,z,y+.007,.225,height,.302,ivory,T.paper,a)
    y+=height+.007
    box(x,z,y,.244,.003,.319,tone,T.cloth,a)
    y+=.003
  }
  flat(x,z,y+.001,.187,.26,0xe6e1d7,T.paper,.102)
  for(let j=0;j<8;j++)flat(x,z-.104+j*.021,y+.004,r(.113,.162),.004,0x716a5e,T.solid,.11)
}

function mixer(g,x,z,b,w){
  const {box,flat}=g
  box(x,z,b,w,.064,.225,metal,T.metal)
  const n=Math.max(9,Math.round(w/.037))
  for(let i=0;i<n;i++){
    const at=x+w*((i+.5)/n-.5)
    flat(at,z-.064,b+.066,w/n*.77,.041,i%4?steel:0xff7446,i%4?T.metal:T.display)
    flat(at,z+.031,b+.066,.01,.107,black)
    box(at,z+.03+Math.cos(i*1.93)*.038,b+.065,w/n*.724,.016,.024,ivory,T.enamel)
  }
}

function taskLight(g,x,z,b){
  const witness=g.m.n
  const {pole,rod}=g
  pole(x,z,b,.026,.086,metal,T.metal)
  rod(x,z,b,x-.072,z-.036,b+.299,.011,steel)
  rod(x-.072,z-.036,b+.299,x+.13,z+.028,b+.398,.013,metal)
  pole(x+.131,z+.028,b+.298,.106,.086,metal,T.enamel,8,.037,false)
  pole(x+.131,z+.028,b+.291,.018,.074,0xffcf8a,T.light)
  g.m.observe?.(witness,'deskLamp')
}

function typewriter(g,color){
  const {m,box,face,flat,rod}=g,first=m.n
  box(0,0,0,.384,.071,.331,color,T.enamel)
  box(0,-.092,.07,.365,.071,.137,color,T.enamel)
  rod(-.223,-.105,.157,.223,-.105,.157,.026,black,T.enamel,8,.026,true)
  for(const hand of [-1,1]){
    rod(.201*hand,-.105,.157,.232*hand,-.105,.157,.039,metal,T.metal,7,.039,true)
    g.pole(.089*hand,-.049,.141,.018,.034,black,T.enamel,8)
  }
  rod(-.174,-.097,.177,-.211,-.017,.219,.008,steel)
  face(0,-.126,.152,.219,.16,ivory,T.paper)
  face(0,-.127,.152,.219,.16,ivory,T.paper,Math.PI)
  for(let j=0;j<6;j++)face(-.013,-.124,.208+j*.014,.151-j%3*.018,.003,metal)
  flat(0,.071,.072,.346,.159,black)
  for(let j=0;j<4;j++)for(let i=0;i<11;i++)
    flat((i-5)*.029+(j%2)*.008,.012+j*.031,.074,.022,.022,ivory,T.enamel)
  box(0,.139,.073,.211,.012,.021,steel,T.enamel)
  m.observe?.(first,'typewriter')
}

function deskEquipment(g,f,s,r){
  const {box,flat,pole,rod}=g,{w,activity}=f
  const music=activity==='music',business=s.office
  if(['textiles','ceramics','repair','writing','photography'].includes(activity)){
    if(activity==='ceramics'){
      pole(.087,0,0,.054,.196,steel,T.metal,14)
      vessel(g,.087,0,.054,.259,.137,0xbc7d5a,T.clay)
      for(const x of [-.46,.453])vessel(g,x,-.078,0,r(.131,.284),.079,r.pick([s.ink,s.spot,ivory]))
    }else if(activity==='writing'){
      records(g,-.29,.031,0,r,1)
      typewriter(g.subframe(.2,-.029),metal)
    }else if(activity==='textiles'){
      box(.039,0,0,.427,.068,.273,ivory,T.enamel)
      box(.193,0,.066,.109,.24,.186,ivory,T.enamel)
      box(.051,0,.219,.406,.087,.169,ivory,T.enamel)
      box(-.118,0,.148,.074,.166,.096,ivory,T.enamel)
      pole(-.118,0,.079,.071,.005,steel,T.metal)
      for(let j=0;j<4;j++)pole(-.391+j*.083,.167,0,.104,.038,j%2?s.spot:s.ink,T.knit)
    }else{
      const x=.113
      box(x,0,0,.239,.166,.112,metal,T.metal)
      rod(x,.041,.092,x,.216,.092,.076,black,T.enamel,11,.082,true)
      g.disc(x,.218,.092,.056,0x2c444c,T.glass)
      flat(-.293,.051,.009,.281,.263,s.ink,T.paper,.225)
    }
    taskLight(g,-w*.393,-.179,0)
    return
  }
  if(f.stationKit?.machine==='typewriter'){
    typewriter(g,0x627371)
    officeKit(g,f,records)
    return
  }
  const crt=f.crt??(!s.modern&&business)
  const mw=music?Math.min(w*.373,.946):crt?.473:Math.min(.68,w*.46)
  monitor(g,0,-.158,0,mw,crt,music,r)
  const keys=g.m.n
  box(0,.149,.001,Math.min(.477,w*.437),.034,.143,crt?ivory:metal,T.enamel)
  for(let j=0;j<4;j++)flat(-.021,.097+.031*j,.037,.366,.018,crt?steel:black)
  g.m.observe?.(keys,'keyboard')
  const mouse=g.m.n
  g.cushion(.32,.149,.004,.074,.041,.103,crt?ivory:metal,T.enamel,.106)
  g.m.observe?.(mouse,'mouse')
  if(music){
    const offset=w*.31
    for(const side of [-1,1]){
      const x=side*offset,width=Math.min(.344,w*.166)
      speaker(g,x,-.151,0,width,width*1.562,0x47372c)
      rod(x,-.291,.077,x,-.396,-.295,.008,black)
      rod(x,-.396,-.295,0,-.38,-.491,.008,black)
    }
    if(w>1.9)mixer(g,-w*.261,.164,0,.509)
    if(w>2.21)studioKit(g,w)
  }else if(f.stationKit){
    officeKit(g,f,records)
  }else if(business){
    if(w>1.34)records(g,-w*.333,.066,0,r,r.int(2,6))
    const x=w*.344
    pole(x,.067,0,.127,.057,metal,T.metal,8)
    for(let i=-2;i<=2;i++)rod(x,.067,.104,x+i*.027,.079,r(.193,.261),.006,i%2?0x3d7289:brass)
    if(!crt&&r()<.46)taskLight(g,-w*.411,-.222,0)
    else if(w>1.35)books(g,-w*.316,-.221,.002,.317,.261,r)
    if(w>1.34&&r()<.48)box(x,-.19,.005,.24,.061,.206,black,T.metal)
  }else{
    taskLight(g,-w*.414,-.208,0)
    if(w>1.39)potPlant(g,w*.364,-.136,.001,.714,r)
  }
}

export function workstation(g,f,s,r,venue){
  const witness=g.m.n
  const {w,d}=f,{box}=g
  const thickness=writingDepth(f)
  const z=(thickness-d)/2,wood=s.office?0x968268:s.wood,legs=s.office?0x5e615a:metal
  box(0,z,.723,w,.057,thickness,wood,T.wood,0,true)
  if(s.office)box(0,z,.779,w-.032,.012,thickness-.025,0xcbc5af,T.slab)
  box(0,z-thickness*.5+.054,.294,w-.066,.429,.042,scale(wood,.653),T.wood)
  const dx=Math.min(.439,w*.264),X=w/2-dx*.5-.047
  for(const side of [-1,1]){
    const x=X*side
    if(side===1||w>2.234){
      box(x,z,.071,dx,.653,thickness-.113,legs,T.metal)
      for(let i=0;i<3;i++){
        box(x,z+thickness*.5-.039,.099+i*.198,dx-.021,.187,.046,scale(legs,1.12),T.metal)
        box(x,z+thickness*.5-.009,.223+i*.198,.137,.027,.037,steel,T.metal)
        if(s.office)g.face(x,z+thickness*.5-.013,.134+i*.198,.14,.041,ivory)
      }
    }else for(const a of [-1,1])box(side*(w/2-.073),z+a*(thickness*.5-.096),.003,.062,.724,.059,legs,T.metal)
  }
  const equipment=g.subframe(0,z,s.office?.791:.781)
  if((venue==='keeper'||venue==='refuge')&&w>1.13&&thickness>.5)waystationDesk(equipment,venue)
  else deskEquipment(equipment,f,s,r)
  if(f.chair){
    const {x,z,angle}=chairFrame(f)
    taskChair(g.subframe(x,z,0,angle),
      f.activity==='music'?0xbc4d45:r.pick([s.fabric,0x3d4247,0x3e586a,0x707853]))
  }
  if(f.screen){
    box(0,-d/2+.026,.717,w,.526,.044,0x657787,T.cloth)
    box(0,-d/2+.026,1.243,w,.024,.049,metal,T.metal)
    if(!f.stationKit)for(let j=0;j<4;j++){
      const x=-w*.341+r(-.164,.152)
      g.face(x,-d/2+.05+j*.003,.844+j*.082,.086,.087,j%2?0xead88c:ivory,T.paper)
    }
  }
  g.m.observe?.(witness,'desk')
}
