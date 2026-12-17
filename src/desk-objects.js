import {random,TAU} from './geo.js'
import {T} from './mesh.js'
import {metal,black,ivory,steel,brass,mug} from './fitting-tools.js'

const folders=[0x8c4c41,0x416875,0x536b5f,0xe1b45e,0x585256]

function inTray(g,x,z,count){
  const {m,box,flat,face}=g,first=m.n
  const tray=0x475254
  for(let j=0;j<2;j++){
    const y=.077*j,h=.006+((count+j)%4)*.008
    box(x,z,y,.263,.009,.338,tray,T.metal)
    for(const hand of [-1,1])box(x+hand*.127,z,y,.009,.074,.338,tray,T.metal)
    box(x,z-.001,y+.009,.212,h,.296,ivory,T.paper)
    flat(x,z+.011,y+.01+h,.212,.296,0xe4d8b0,T.paper,j?.047:-.018)
    face(x,z+.17,y,.256,.022,steel,T.metal)
    face(x,z+.172,y+.002,.083,.017,ivory,T.paper)
  }
  m.observe?.(first,'paperTray')
}

function binders(g,x,z,kit){
  const {m,box,face,disc}=g,first=m.n,n=Math.min(4,kit.paper+1)
  for(let j=0;j<n;j++){
    const X=x+.066*(j-(n-1)/2),h=.311+(j%2)*.008,c=folders[(j+kit.color)%folders.length]
    box(X,z,0,.061,h,.253,c,T.cloth)
    g.flat(X,z+.001,h+.001,.05,.236,ivory,T.paper)
    face(X,z+.128,.13,.043,.14,ivory,T.paper)
    face(X,z+.13,.234-.013*(j%3),.032,.005,metal)
    disc(X,z+.129,.062,.016,steel,T.metal,8)
    disc(X,z+.131,.062,.011,black,T.enamel,7)
  }
  m.observe?.(first,'binder')
}

function printer(g,x,z,hue){
  const {m,box,face,flat}=g,first=m.n
  const c=hue<2?0xc8c2b5:0x4a4c4c
  box(x,z,0,.382,.186,.309,c,T.enamel)
  box(x,z,.188,.387,.028,.31,c,T.enamel)
  face(x,z+.156,.081,.351,.089,black)
  box(x,z+.19,.081,.245,.016,.144,metal,T.enamel)
  box(x,z+.19,.097,.209,.004,.115,ivory,T.paper)
  flat(x+.096,z+.113,.217,.081,.032,black)
  flat(x+.122,z+.113,.218,.01,.012,0x68b99f,T.display)
  face(x,z+.157,.024,.331,.003,metal)
  m.observe?.(first,'printer')
}

function telephone(g,x,z,old){
  const {m,box,flat,rod}=g,first=m.n
  const c=old?0xa89c81:metal
  box(x,z,0,.219,.066,.223,c,T.enamel)
  // Curved handset and short coiled lead, entirely within the writing area.
  for(const a of [-1,1])box(x-.067,z+a*.086,.062,.06,.036,.063,black,T.enamel)
  box(x-.067,z,.094,.041,.029,.184,black,T.enamel)
  for(let i=0;i<6;i++){
    const at=j=>[x-.067-j*.017,z+.092+.049*Math.sin(j*Math.PI/6),.078-.012*j]
    rod(...at(i),...at(i+1),.006,black,T.enamel,4)
  }
  if(old){
    g.pole(x+.036,z,.067,.015,.061,steel,T.enamel,12)
    for(let j=0;j<10;j++)flat(x+.036+.045*Math.sin(TAU*j/10),z+.045*Math.cos(TAU*j/10),.083,.014,.014,black)
  }else{
    flat(x+.034,z-.067,.068,.119,.041,0x708b7e,T.enamel)
    for(let j=0;j<4;j++)for(let i=-1;i<=1;i++)
      flat(x+.034+i*.031,z-.022+j*.029,.068,.024,.018,ivory,T.enamel)
  }
  m.observe?.(first,'phone')
}

function fan(g,x,z,color){
  const {m,pole,rod,disc}=g,first=m.n,b=.272
  pole(x,z,.001,.022,.094,metal,T.metal,8)
  pole(x,z-.022,.021,b-.023,.021,steel,T.metal,6)
  rod(x,z-.084,b,x,z+.031,b,.043,metal,T.enamel,8)
  const point=(t,l,d)=>[x+l*Math.cos(t),z+d,b+l*Math.sin(t)]
  for(let j=0;j<12;j++){
    const a=TAU*j/12
    rod(...point(a,.157,.046),...point(a+TAU/12,.157,.046),.006,steel,T.metal,4)
    rod(...point(a,.021,.066),...point(a,.157,.046),.0026,steel,T.metal,3)
    if(j%3===0)rod(x,z+.006,b,...point(a+.37,.122,.006),.012,color,T.enamel,5,.033,true)
  }
  disc(x,z+.069,b,.034,metal,T.metal,9)
  m.observe?.(first,'deskFan')
}

function writingTools(g,x,z,kit,r){
  const {m,pole,rod}=g,first=m.n
  pole(x,z,0,.112,.048,folders[kit.color],T.enamel,8)
  pole(x,z,.112,.002,.042,black,T.enamel,8)
  for(let j=-2;j<=2;j++){
    const b=r(.162,.224),X=x+j*.029,Z=z+.024*(j%2)
    rod(x+j*.013,z,.107,X,Z,b,.005,j%2?0xd49226:0x345963,T.wood,5)
    rod(X,Z,b,X+j*.003,Z,b+.013,.005,0xd9ba8e,T.wood,5,.0008)
  }
  m.observe?.(first,'pencil')
}

// One exclusive bay on each side of the input devices. Unlike the task
// chair and drawers these pieces do not consume any floor space.
export function officeKit(g,f,reports){
  const k=f.stationKit,r=random(k.seed),x=f.w*.354
  switch(k.left){
    case 'trays':inTray(g,-x,r(-.087,.07),k.paper);break
    case 'printer':printer(g,-x,-.116,k.color);break
    case 'binders':binders(g,-x,-.153,k);break
    default:reports(g,-x,r(-.104,.097),0,r,k.paper)
  }
  switch(k.right){
    case 'phone':telephone(g,x,r(-.079,.071),k.machine==='typewriter');break
    case 'pencils':writingTools(g,x,r(-.148,.101),k,r);break
    case 'fan':fan(g,x,-.128,folders[k.color]);break
    default:mug(g,x,r(-.082,.139),0,folders[k.color])
  }
  if(!f.screen||!k.pinned)return
  // The divider is 44 mm thick. The paper sits on the front face.
  for(let j=0;j<k.pinned;j++){
    const X=f.w*.307*(j%2?1:-1)+r(-.051,.051)
    const y=.076+Math.floor(j/2)*.107
    g.face(X,-.334,y,.087,.089,[0xe8d990,ivory,0xb8cda7][j%3],T.paper)
    g.face(X,-.332,y+.079,.05,.008,0xb7a86f)
    for(let i=1;i<4;i++)g.face(X,-.332,y+.015*i,r(.03,.064),.003,metal)
  }
}

function amplifier(g,x,z){
  const {m,box,face,disc}=g,first=m.n
  box(x,z,0,.396,.143,.253,black,T.enamel)
  for(let i=0;i<2;i++){
    const y=.013+i*.064
    face(x,z+.129,y,.381,.054,metal,T.metal)
    face(x-.112,z+.131,y+.011,.112,.032,0xcc7d3d,T.display)
    for(let j=0;j<6;j++)face(x-.154+j*.017,z+.133,y+.016,.005,.015+(j%3)*.004,0x592915)
    for(let j=0;j<4;j++)disc(x+.017+j*.044,z+.133,y+.026,j?.012:.021,steel,T.metal,9)
  }
  m.observe?.(first,'amplifier')
}

function headphones(g,x,z){
  const {m,pole,rod}=g,first=m.n
  pole(x,z,.143,.015,.085,black,T.metal,10)
  pole(x,z,.158,.245,.009,steel,T.metal,6)
  rod(x,z,.398,x,z+.062,.398,.015,metal,T.metal,7)
  const at=i=>[x+.101*Math.cos(i*Math.PI/10),z+.041,.291+.124*Math.sin(i*Math.PI/10)]
  for(let i=0;i<10;i++)rod(...at(i),...at(i+1),.016,black,T.enamel,6)
  for(const a of [-1,1]){
    const side=x+a*.087
    rod(side+a*.021,z+.041,.272,side-a*.009,z+.041,.272,.054,0x8a4530,T.enamel,10,.061,true)
    rod(side-a*.01,z+.041,.272,side-a*.041,z+.041,.272,.058,black,T.cloth,9,.058,true)
  }
  rod(x-.102,z+.042,.244,x-.137,z+.072,.15,.005,black,T.enamel,4)
  m.observe?.(first,'headphones')
}

function microphone(g,w){
  const {m,rod,pole}=g,first=m.n
  const x=-w*.449,X=-w*.197,z=.096
  pole(x,z,0,.031,.081,metal,T.metal)
  pole(x,z,.03,.281,.015,steel,T.metal,7)
  for(const gap of [0,.031]){
    rod(x,z,.245+gap,x+.147,z+.029,.498+gap,.008,black,T.metal,5)
    rod(x+.147,z+.029,.498+gap,X,z+.088,.385+gap,.008,black,T.metal,5)
  }
  rod(x+.147,z+.008,.514,x+.147,z+.047,.514,.027,metal,T.metal,7,.027,true)
  rod(X,z+.088,.419,X,z+.088,.345,.015,steel,T.metal,7)
  rod(X-.053,z+.082,.365,X+.04,z+.129,.312,.032,metal,T.metal,9,.037,true)
  rod(X+.04,z+.129,.312,X+.098,z+.157,.282,.044,black,T.cloth,10,.039,true)
  m.observe?.(first,'microphone')
}

export function studioKit(g,w){
  const x=w*.361
  amplifier(g,x,.162)
  headphones(g,x+.052,.137)
  microphone(g,w)
}
