import {T} from './mesh.js'
import {scale} from './geo.js'
import {black,metal,ivory,brass,steel,potPlant} from './fitting-tools.js'
import {controller,gallery,shelving,tvUnit,speaker,acoustic} from './collections.js'

function settee(g,f,s,r){
  const {box,cushion,face}=g,{w,d,low}=f
  const seat=f.seat||.458
  const bare=s.craft==='cane'||s.craft==='carved'||s.activity==='music'&&r()<.53
  const salon=s.craft==='zellij'||s.craft==='clay'
  const cloth=s.fabric
  const body=bare?s.wood:salon?s.spot:scale(cloth,.83)
  const cover=bare?T.wood:salon?T.fret:T.cloth
  const arm=Math.min(.174,w*.122)
  const count=Math.max(1,Math.round((w-.16)/.762))
  const width=(w-2*arm-.024)/count
  for(const hand of [-1,1])for(const depth of [-1,1]){
    box(hand*(w/2-.093),depth*(d/2-.109),.006,.092,.153,.082,s.trim,T.wood)
  }
  if(salon){
    box(0,0,0,w,seat-.132,d,s.wall,T.limewash)
    face(0,d/2+.003,.061,w-.082,.114,s.ink,T.azulejo,0,w*3,1)
  }else{
    cushion(0,0,.104,w-.023,seat-.25,d-.026,body,cover)
  }
  const back=d*.5-.09
  const top=low?.755:.993
  cushion(0,-back,.14,w,top-.14,.178,body,cover)
  for(const hand of [-1,1]){
    const X=hand*(w-arm)/2
    if(bare){
      for(let i=0;i<4;i++)box(X,.014,.23+i*.121,arm*.65,.083,d-.037,s.wood,T.wood)
      for(const z of [-1,1])box(X,(d*.5-.091)*z,.104,arm*.794,.535,.063,s.wood,T.wood)
    }else cushion(X,0,.132,arm,.511,d,body,cover)
  }
  for(let j=0;j<count;j++){
    const x=width*(j-(count-1)*.5)
    const c=scale(cloth,r(.966,1.04))
    cushion(x,.072,seat-.168,width-.012,.168,d-.159,c,T.cloth,0,.082)
    cushion(x,-d/2+.214,seat-.027,width-.022,top-seat+.075,.238,c,T.cloth,r(-.022,.022),.096)
    face(x,d/2-.004,seat-.106,width-.077,.011,scale(c,1.26),T.knit)
  }
  for(const hand of [-1,1]){
    if(w<1.35&&hand===1)continue
    const x=hand*(w/2-arm-.226),z=-d/2+.438
    const c=hand===1?ivory:s.spot
    const a=-hand*r(.09,.27)
    const w0=r(.35,.44)
    cushion(x,z,seat+.004,w0,.365,.163,c,hand===1?T.plaid:T.knit,a,.083)
    if(s.activity==='gaming'&&hand===-1){
      const pad=g.subframe(x,z+.085,seat+.072,a)
      for(let i=0;i<4;i++)for(let j=0;j<3;j++)
        if(i!==j&&i+j!==3)pad.face((i-1.5)*.053,.002,j*.056,.052,.055,black)
    }
    if(w>2.226&&hand===1)cushion(x-.382,z+.037,seat+.012,.331,.326,.164,s.ink,T.plaid,.18,.077)
  }
  if(s.activity==='gaming'&&w>1.96){
    cushion(-.134,-.021,seat+.019,.536,.257,.121,0xd0bca5,T.knit,-.033)
    face(-.135,.044,seat+.078,.441,.142,black)
    for(const i of [0,1])face(-.271,.046,seat+(i?.138:.092),i?.112:.041,i?.035:.117,ivory)
    for(const i of [0,1])g.disc(.034-i*.072,.047,seat+.143,.029,0xbd3837,T.enamel,7)
  }
  gallery(g,f,s)
}

function coffeeTable(g,f,s,r){
  const {w,d,h}=f,{box,flat,pole}=g
  const metalframe=s.activity==='music'
  for(const x of [-1,1])for(const z of [-1,1])
    box(x*(w*.5-.081),z*(d*.5-.064),0,.063,h-.027,.064,metalframe?metal:s.trim,metalframe?T.metal:T.wood)
  box(0,0,h-.053,w,.053,d,s.wood,T.wood,0,true)
  if(!f.low){
    box(0,0,.127,w-.071,.041,d-.045,s.wood,T.wood,0,true)
    for(let i=0;i<3;i++)box(-w*.174,0,.17+i*.043,.33,.042,.27,[s.ink,ivory,s.spot][i],T.cloth,r(-.064,.064))
  }
  if(w<.832)return
  for(let i=0;i<3;i++){
    const a=r(-.16,.16),x=-w*.265
    box(x,.029,h+i*.039,.251,.038,.204,[0x6d3938,0x375264,s.spot][i],T.cloth,a)
    flat(x,.029,h+i*.039+.038,.22,.172,ivory,T.paper,a)
  }
  if(s.activity==='gaming')controller(g,.013,0,h+.003,-.276)
  else if(s.activity==='records'){
    box(.047,0,h+.001,.241,.006,.249,s.ink,T.paper,.15)
    pole(.092,.021,h+.008,.011,.117,black,T.enamel,14)
    pole(.092,.021,h+.02,.003,.042,s.spot)
  }else{
    flat(.009,0,h+.003,.24,.286,ivory,T.paper,.18)
    box(.127,.03,h+.01,.018,.011,.162,s.ink,T.wood,-.269)
  }
  const x=w*.322
  pole(x,-.029,h,.113,.053,ivory,T.porcelain,9,.059)
  pole(x,-.029,h+.114,.003,.047,0x5a3321)
  for(const dy of [.03,.093])box(x+.068,-.029,h+dy,.053,.014,.014,ivory,T.porcelain)
  box(x+.092,-.029,h+.03,.011,.081,.014,ivory,T.porcelain)
}

function dining(g,f,s,r){
  const {box,flat}=g,{w,d,h,chairs}=f
  const depth=chairs?.821:d
  const trestle=s.radial||f.trestle
  for(const side of [-1,1]){
    if(trestle)box(side*(w/2-.141),0,.014,.094,h-.032,depth-.173,s.wood,T.wood)
    else for(const sign of [-1,1])box(side*(w/2-.104),sign*(depth/2-.084),.002,.082,h-.025,.083,s.trim,T.wood)
  }
  box(0,0,h-.063,w,.063,depth,s.wood,T.wood,0,true)
  if(!chairs)return
  const n=chairs/2
  for(let i=0;i<n;i++)for(const hand of [-1,1]){
    const x=w*((i+.5)/n-.5)
    const c=g.subframe(x,hand*.603,0,(hand>0?Math.PI:0)+r(-.08,.08))
    const wood=s.wood
    for(const a of [-1,1])for(const b of [-1,1])
      c.box(a*.179,b*.173,0,.047,b<0?.904:.444,.043,wood,T.wood)
    c.cushion(0,0,.402,.437,.067,.411,s.ink,T.cloth)
    for(const h of [.692,.832])c.box(0,-.173,h,.414,.083,.044,wood,T.wood)
    if(Math.abs(x)>.61)flat(x,hand*.192,.809,.346,.274,s.spot,T.knit)
  }
}

function storage(g,f,s,r){
  const {w,d,h}=f,{box,face}=g
  const wood=f.painted?0xb3562d:s.wood
  const tall=f.type==='wardrobe'&&h>1.23
  box(0,0,0,w-.093,.094,d-.127,s.trim,T.wood)
  box(0,-.018,.092,w-.043,h-.129,d-.046,scale(wood,.65),T.wood)
  box(0,0,h-.047,w,.047,d,wood,T.wood)
  const n=tall?Math.max(2,Math.round(w/.54)):Math.ceil(w/.8),drawers=tall?1:3
  const step=w/n,dy=(h-.161)/drawers
  for(let j=0;j<n;j++)for(let i=0;i<drawers;i++){
    const x=step*(j-(n-1)*.5),b=.103+i*dy,z=d*.5
    box(x,z-.029,b,step-.022,dy-.014,.033,scale(wood,r(.94,1.12)),T.wood)
    if(f.painted||tall)face(x,z-.01,b+.048,step-.099,dy-.109,f.painted?0x2e7261:scale(wood,.839),f.painted?T.fret:T.wood)
    if(tall)box(x+step*.32,z,b+dy*.43,.019,.192,.058,brass,T.brass)
    else box(x,z,b+dy*.48,.127,.028,.051,brass,T.brass)
  }
}

function lamp(g,s){
  const {pole}=g
  pole(0,0,.009,.047,.184,metal,T.metal)
  pole(0,0,.057,1.464,.017,brass,T.brass,7)
  pole(0,0,1.342,.091,.064,0xffcf83,T.light,9)
  pole(0,0,1.363,.319,.209,s.spot,T.cloth,12,.159,false)
  pole(0,0,1.365,.012,.201,0xffdfa3,T.light,12)
}

export function sittingRoom(g,f,s,r,stock){
  const {box}=g
  const z=f.d/2
  switch(f.type){
    case 'couch':case 'armchair':case 'sofa':settee(g,f,s,r);break
    case 'coffeeTable':coffeeTable(g,f,s,r);break
    case 'television':tvUnit(g,f,s,r);break
    case 'bookcase':shelving(g,f,s,r,stock);break
    case 'wardrobe':case 'cabinet':storage(g,f,s,r);break
    case 'lamp':lamp(g,s);break
    case 'plant':potPlant(g,0,0,0,Math.min(f.w*3.2,f.h*1.62),r);break
    case 'dining':case 'table':dining(g,f,s,r);break
    case 'amplifier':
      speaker(g,-.075,-.041,0,.402,.621)
      acoustic(g,.102,z-.105,.013,s)
      break
    case 'radiator':
      for(let i=0;i<13;i++)box((i-6)*.083,0,.112,.073,.591,.138,steel,T.metal)
      for(const b of [.18,.643])box(0,0,b,1.174,.05,.084,steel,T.metal)
      break
    case 'benchSeat':
      box(0,0,.391,f.w,.059,f.d,s.wood,T.wood)
      for(const x of [-.511,.511]){
        box(x,0,0,.063,.391,.37,s.trim,T.wood)
        for(const shift of [-.093,.062])box(x*.54+shift,0,0,.131,.109,.238,metal,T.cloth)
      }
      break
    default:return false
  }
  return true
}
