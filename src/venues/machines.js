import {dispatchRack,loadingBays} from './dispatch.js'
import {guestSizes,guestEquipment} from './guest-fixtures.js'
import {specialtySizes,specialtyEquipment} from './specialty-fixtures.js'
import {marketSizes,marketEquipment} from './market-fixtures.js'
import {waystationSizes,stationEquipment} from './waystation-kit.js'
import {transportSizes,serviceEquipment} from './transport.js'
import {fieldSizes,fieldEquipment} from './field-fittings.js'
import {serviceSizes,serviceDesk} from './service-fittings.js'
import {farmToolSizes,farmPiece} from './farm-tools.js'
import {T} from '../mesh.js'
import {TAU} from '../geo.js'
import {fixtureFrame} from './community-rooms.js'

export const machineSizes={...farmToolSizes,...serviceSizes,...fieldSizes,...transportSizes,...waystationSizes,...marketSizes,...specialtySizes,...guestSizes,
  'paint-works':[3.76,2.126,2.231],spares:[2.679,.977,2.267],
  'frame-shop':[2.274,1.041,1.935],'cycle-depot':[2.51,.892,1.516],
  sorting:[3.243,1.193,1.623],freight:[2.342,1.347,2.093],
  cannery:[2.873,1.213,2.317],'cold-store':[2.43,1.213,1.836],
  'coil-shop':[2.519,1.192,1.944],'signal-depot':[2.632,.949,2.233]
}

// Keep the real company's ordinary service counter, stock, access points
// and exits. A machine needs the same clear routes as a fitted workbench.
export function fitMachines(s){
  const {room,point,front}=s
  const machine=room.venue,dim=machineSizes[machine]
  if(!dim||room.level||room.fittings.some(f=>f.machine===machine))return
  if(Object.hasOwn(fieldSizes,machine))return
  if(Object.hasOwn(guestSizes,machine)||Object.hasOwn(specialtySizes,machine)||Object.hasOwn(marketSizes,machine)||
    machine==='service-station'||Object.hasOwn(waystationSizes,machine)||Object.hasOwn(serviceSizes,machine)){
    s.fit('table',point(.521,.492),'service',{machine},dim)
    return
  }
  let i=0
  for(const z of [.311,.559,.748])for(const x of [.327,.673]){
    if(s.place('table',point(x,z),front,'workshop',{machine},dim))i++
  }
  if(!i)s.island('table',point(.53,.448),'workshop',{machine},dim)
  loadingBays(s)
}

const white=0xeae3d1,red=0xaa3f31,green=0x437454,steel=0x83898c,iron=0x3b474e
const black=0x292b2b,gold=0xd39b48,navy=0x365474,wood=0xa67e55,glass=0x84adb6

function workTable({box},w,d,h){
  box(0,0,h-.119,w,d,.119,steel,T.metal)
  for(const i of [-1,1])for(const j of [-1,1])box(i*(w/2-.133),j*(d/2-.139),.013,.109,.116,h-.086,iron,T.metal)
}

// A face cap keeps the knobs visible from the aisle. Thin labels use
// one-sided quads, so the back of a crate stays bare.
function dial({m,pt},x,z,h,r,d,c){
  m.beam(pt(x,z,h),pt(x,z+d,h),r,c,T.metal,9,r,true)
}

function consignment({m,q,u,pt},x,z,h,band){
  const y=pt(x,z,h)[1]
  m.panel(q(x,z),u,y,.219,.141,white)
  m.panel(q(x,z+.002),u,y+.093,.219,.048,band)
  for(let i=-4;i<=4;i++)m.panel(q(x+i*.02,z+.002),u,y+.013,i%3?.009:.017,.063,black)
}

function paint(g){
  const {box,bar,loop}=g
  box(0,0,.019,3.654,2.061,.137,iron,T.plate)
  box(0,-.889,.154,3.62,.213,2.014,white,T.precast)
  for(const s of [-1,1]){
    box(s*1.722,0,.098,.213,2.021,2.068,white,T.precast)
    box(s*1.597,0,.411,.066,1.831,.211,red,T.enamel)
    box(s*1.593,-.041,1.783,.043,1.65,.097,0xd2e4ed,T.light)
  }
  box(0,0,2.052,3.673,2.094,.178,iron,T.metal)
  for(const s of [-1,1]){
    bar(-.89,s*.381,.164,.83,s*.381,.854,.047,steel)
    bar(.89,s*.381,.164,-.83,s*.381,.854,.047,steel)
  }
  box(0,0,.843,1.961,1.124,.166,red,T.enamel)
  box(0,-.199,1.003,1.768,.596,.073,red,T.enamel)
  if(g.m.coarse)return
  // Rear extractor with a short duct, blades and a protective grille.
  dial(g,.113,-.797,1.591,.39,.082,iron)
  loop(.113,-.664,1.591,.359,.351,.056,steel)
  for(let j=0;j<6;j++){
    const a=j*TAU/6
    bar(.113,-.69,1.591,.113+Math.cos(a)*.283,-.69,1.591+Math.sin(a)*.283,.053,steel)
  }
  dial(g,.113,-.716,1.591,.091,.113,red)
  for(let i=-2;i<=2;i++){
    const x=.113+i*.129,r=Math.sqrt(.359**2-(x-.113)**2)
    bar(x,-.606,1.591-r,x,-.606,1.591+r,.014,iron)
  }
  // Masking paper, the spray gun and its air hose.
  loop(-1.035,-.679,1.231,.348,.418,.033,navy)
  bar(-.695,-.681,1.191,-.69,-.611,1.67,.032,navy)
  bar(-.69,-.611,1.61,-.66,-.602,1.801,.045,iron)
  bar(-.771,-.603,1.79,-.435,-.603,1.79,.045,steel)
  box(-.642,-.603,1.809,.153,.141,.153,white,T.enamel)
  box(-.432,.13,1.007,.497,.369,.018,0xe3cc9d,T.plaster)
  for(const s of [-1,1])box(s*1.1,.912,.151,.663,.192,.009,gold,T.mark)
}

function tyres({box,m,pt,bar}){
  for(const s of [-1,1])box(s*1.243,0,0,.111,.939,2.244,gold,T.enamel)
  for(const h of [.093,1.113,2.106]){
    box(0,0,h,2.608,.938,.089,iron,T.metal)
    if(h>2)continue
    for(let i=-1;i<=1;i++){
      const x=i*.771
      const axle=(z,r,Z,c)=>m.beam(pt(x,z,h+.47),pt(x,Z,h+.47),r,c,T.metal,m.coarse?8:14,r,true)
      axle(-.373,.367,.289,black)
      if(m.coarse)continue
      for(const z of [-.281,-.115,.052,.219])axle(z,.382,z+.057,black)
      axle(.287,.235,.317,steel)
      axle(.315,.087,.359,iron)
      axle(.356,.043,.387,gold)
      for(let j=0;j<5;j++){
        const X=x+.158*Math.cos(j*TAU/5),H=h+.47+.158*Math.sin(j*TAU/5)
        m.beam(pt(X,.317,H),pt(X,.333,H),.041,black,T.metal,6,.041,true)
      }
    }
    box(0,.462,h+.015,2.59,.035,.058,red,T.enamel)
    for(const x of [-.385,.385])bar(x,-.397,h+.079,x,.391,h+.081,.043,iron)
  }
}

function jigTools({box,bar}){
  box(0,.252,.672,1.177,.262,.038,navy,T.enamel)
  for(let j=0;j<5;j++){
    const x=j*.196-.371
    bar(x,.194,.718,x,.312,.718,.017,steel)
    box(x,.317,.703,.079,.041,.031,steel,T.metal)
  }
  box(-.927,-.222,.671,.219,.413,.118,red,T.enamel)
}

function bicycle(g,jig){
  const {box,bar,loop}=g,H=jig?1.043:.423
  if(jig){
    workTable(g,2.241,.977,.671)
    for(const x of [-.724,.721]){
      box(x,-.03,.667,.131,.151,.397,iron,T.metal)
      dial(g,x,-.168,H,.09,.281,steel)
      bar(x,.108,H,x+.121,.126,H+.092,.026,red)
    }
    if(!g.m.coarse)jigTools(g)
  }else{
    for(const s of [-1,1]){
      const x=s*.721
      loop(x,0,H,.378,.378,.042,black)
      if(g.m.coarse)continue
      loop(x,0,H,.34,.34,.014,steel)
      dial(g,x,-.069,H,.053,.155,steel)
      box(x,0,.012,.49,.183,.042,navy,T.metal)
      for(const z of [-.099,.099])bar(x,z,.044,x,z*.536,H,.026,iron)
      for(let i=0;i<10;i++){
        const a=i*TAU/10
        bar(x,0,H,x+.364*Math.cos(a),0,H+.364*Math.sin(a),.008,steel)
      }
    }
  }
  bar(-.724,0,H,-.219,0,H+.464,.039,gold)
  bar(-.724,0,H,.069,0,H,.047,gold)
  bar(-.256,0,H+.584,.073,0,H,.044,gold)
  bar(.532,0,H+.487,.069,0,H,.041,gold)
  bar(-.203,0,H+.464,.543,0,H+.487,.04,gold)
  bar(.721,0,H,.468,0,H+.716,.041,navy)
  bar(.468,0,H+.712,.626,0,H+.737,.046,steel)
  box(-.293,0,H+.562,.314,.17,.066,black,T.clothDark)
  if(g.m.coarse)return
  loop(.067,.069,H,.106,.106,.026,iron)
  if(jig)return
  dial(g,.067,-.125,H,.047,.26,steel)
  for(const s of [-1,1]){
    bar(.628,0,H+.737,.591,s*.21,H+.807,.022,steel)
    bar(.591,s*.21,H+.807,.572,s*.358,H+.807,.031,black)
    bar(.067,s*.122,H,.19*s+.067,s*.122,H-.092*s,.022,steel)
    box(.19*s+.067,s*.19,H-.092*s-.018,.079,.15,.036,iron,T.enamel)
    bar(-.722,.085,H+s*.052,.066,.085,H+s*.112,.011,black)
  }
  box(.566,.312,H+.778,.039,.072,.062,red,T.mark)
  bar(.441,-.011,H+.674,.697,-.011,H+.551,.012,black)
  bar(.697,-.011,H+.551,.689,-.011,H+.345,.012,black)
  dial(g,-.724,.059,H,.063,.037,iron)
}

function conveyor(g){
  const {box,bar}=g
  for(const sign of [-1,1]){
    box(0,sign*.511,.603,3.179,.108,.343,navy,T.enamel)
    for(const x of [-1.373,1.373])box(x,sign*.51,.021,.143,.124,.617,iron,T.metal)
    box(0,sign*.51,.904,3.18,.114,.039,gold,T.enamel)
    bar(-1.397,sign*.512,.164,1.39,sign*.512,.164,.046,steel)
  }
  if(g.m.coarse)box(0,0,.758,3.03,.958,.166,steel,T.metal)
  else for(let i=-8;i<=8;i++){
    bar(i*.18,-.482,.846,i*.18,.482,.846,.087,steel)
    dial(g,i*.18,.557,.846,.031,.021,iron)
  }
  box(-1.109,0,.46,.672,.658,.312,iron,T.louver)
  for(let i=-1;i<=1;i++){
    const x=i*.971,h=i===0?.591:.369
    box(x,0,.93,.713,.602,h,i===0?wood:0xc19968,T.cloth)
    if(g.m.coarse)continue
    box(x,0,.935,.097,.609,h+.003,creamTape,T.solid)
    box(x,0,.932+h,.004,.603,.008,wood,T.solid)
    consignment(g,x-.174,.304,1.039,i===0?navy:red)
    // Paired upright marks on the other half of the folded carton.
    for(const dx of [.144,.219]){
      bar(x+dx,.309,1.018,x+dx,.309,1.132,.01,iron)
      for(const s of [-1,1])bar(x+dx,.309,1.132,x+dx+s*.026,.309,1.1,.009,iron)
    }
  }
}

const creamTape=0xdeb57e
function freightCage(g){
  const {box,bar}=g
  for(const j of [-1,1])for(const i of [-1,1])
    box(j*1.104,i*.614,.003,.093,.082,2.063,iron,T.metal)
  for(const h of [.129,1.117,1.913])box(0,0,h,2.331,1.312,.103,steel,T.plate)
  for(const sign of [-1,1])for(const front of [false,true])for(const h of [.228,1.217]){
    const x=sign*.501,z=front?.309:-.309
    box(x,z,h,.947,.569,.617,front?wood:0x9b784c,T.boards)
    if(g.m.coarse)continue
    for(const side of [-1,1]){
      box(x+side*.31,z,h-.002,.068,.584,.63,navy,T.cloth)
      if(!front)continue
      box(x+side*.31,z+.294,h+.097,.093,.022,.092,steel,T.metal)
      box(x,z+.288,h+.276+side*.247,.94,.037,.074,0xca9562,T.wood)
    }
    if(front)consignment(g,x,.598,h+.219,sign<0?red:green)
  }
  for(const sign of [-1,1]){
    bar(sign*1.106,-.604,.151,sign*1.106,.601,1.93,.037,gold)
    bar(sign*1.106,.601,.151,sign*1.106,-.604,1.93,.037,gold)
  }
}

function fruitLine(g){
  const {box,post,bar}=g
  workTable(g,2.807,1.14,.812)
  for(const s of [-1,1]){
    post(s*.857,-.143,.816,.333,.943,steel,T.seam,.427,12)
    post(s*.857,-.143,1.754,.427,.213,green,T.enamel,.442,12)
    post(s*.857,-.143,1.954,.442,.231,white,T.metal,.127,12)
    if(g.m.coarse)continue
    post(s*.857,-.143,2.18,.117,.094,iron)
    bar(s*.857,-.143,2.231,0,-.143,2.231,.043,steel)
    // Valves, filling heads and return pipes.
    bar(s*.857,.157,1.576,s*.857,.462,1.576,.074,iron)
    post(s*.857,.429,1.317,.038,.273,steel,T.metal,.078)
    dial(g,s*.857,.471,1.576,.068,.09,red)
    post(s*1.222,.396,.804,.03,.098,iron)
  }
  if(g.m.coarse){
    box(0,.421,.812,2.731,.281,.206,green,T.enamel)
    return
  }
  box(0,-.143,.812,.452,.369,.839,green,T.enamel)
  post(0,-.143,1.646,.042,.589,steel)
  dial(g,0,.031,1.443,.149,.042,iron)
  dial(g,0,.069,1.443,.119,.017,white)
  bar(0,.091,1.443,.073,.091,1.489,.012,red)
  box(0,.421,.897,2.731,.281,.121,green,T.enamel)
  for(let j=-4;j<=4;j++){
    post(j*.28,.431,1.014,.092,.149,j%2?gold:red,T.enamel)
    post(j*.28,.431,1.03,.094,.033,white,T.solid)
    post(j*.28,.431,1.163,.097,.028,steel,T.metal)
  }
}

function coldRoom({box,m,pt}){
  box(0,-.476,.012,2.381,.183,1.764,green,T.enamel)
  for(const sign of [-1,1])box(sign*1.116,0,0,.121,1.173,1.801,white,T.enamel)
  for(let i=0;i<3;i++){
    const z=.177-i*.181,h=.373+.419*i
    box(0,z,h,2.242,.663,.082,steel,T.metal)
    box(0,z+.316,h+.061,2.137,.051,.14,wood,T.boards)
    const tint=[red,gold,green][i]
    if(m.coarse){
      box(0,z+.127,h+.082,1.942,.192,.176,tint,T.solid)
      continue
    }
    for(let j=-4;j<=4;j++){
      const x=j*.213,H=h+.17+(j%2)*.012
      const layer=(y,b,r,R,c,n,cap=false)=>m.beam(pt(x,z+.127,y),pt(x,z+.127,b),r,c,T.solid,n,R,cap)
      layer(h+.082,H,.058,.101,tint,6)
      layer(H+.077,H,.049,.101,tint,6,'base')
      layer(H+.114,H+.074,.009,.012,wood,4,'base')
    }
    for(const x of [-.971,-.34,.34,.971]){
      box(x,z+.119,h+.079,.036,.354,.185,wood,T.boards)
      box(x,z+.348,h+.078,.103,.022,.076,white,T.solid)
    }
  }
  box(0,0,1.661,2.392,1.196,.161,white,T.enamel)
  box(0,.454,1.628,2.126,.133,.039,glass,T.light)
  box(0,.584,1.686,1.596,.035,.111,iron,T.louver)
  box(-.946,.592,1.685,.262,.024,.103,green,T.display)
  box(0,-.045,.017,2.183,.695,.309,iron,T.louver)
}

function coilWinder(g){
  const {box,post,bar}=g
  workTable(g,2.467,1.153,.864)
  for(const sign of [-1,1]){
    const x=sign*.709
    for(const h of [.877,1.739])post(x,0,h,.439,.117,iron,T.metal,.439,12)
    post(x,0,.977,.316,.791,rustWire,T.metal)
    if(g.m.coarse)continue
    for(let j=0;j<7;j++)post(x,0,1.018+j*.101,.341,.053,rustWire,T.brass)
  }
  if(g.m.coarse)return
  // A guide under tension joins the two spools to the motor housing.
  bar(-.453,.169,1.313,0,.174,1.526,.017,rustWire,T.brass)
  bar(0,.174,1.526,.441,.174,1.516,.017,rustWire,T.brass)
  post(0,.162,1.124,.041,.407,steel)
  dial(g,0,.092,1.513,.087,.143,iron)
  dial(g,0,.232,1.513,.044,.034,gold)
  for(const x of [-.709,.709]){
    post(x,0,1.854,.104,.085,steel)
    box(x,0,.37,.654,.637,.387,navy,T.louver)
    post(x,0,.128,.071,.286,iron)
  }
  box(0,0,.124,2.36,.966,.087,iron,T.metal)
  box(0,.169,.864,.363,.361,.271,navy,T.enamel)
  for(const s of [-1,1])dial(g,s*.077,.333,1.004,.052,.057,s<0?red:green)
}
const rustWire=0xb26b38

function receiver(g){
  const {box}=g
  for(let j=-1;j<=1;j++){
    const x=j*.842
    box(x,0,.012,.757,.869,.076,black,T.metal)
    box(x,-.057,.066,.774,.817,2.054,iron,T.metal)
    box(x,.352,2.049,.736,.061,.064,black,T.louver)
    for(let i=0;i<6;i++){
      const h=.141+i*.323
      box(x,.349,h,.696,.051,.28,i%2?navy:steel,T.enamel)
      if(g.m.coarse)continue
      box(x-.097,.387,h+.051,.359,.026,.179,black,T.display)
      const bright=(j+i)%3===0,w=bright?.231:.133
      box(x-.219+w*.5,.401,h+.117,w,.014,.03,bright?0x9def80:green,bright?T.light:T.enamel)
      dial(g,x+.201,.37,h+.132,.078,.059,white)
      box(x+.201,.433,h+.144,.017,.014,.05,black,T.solid)
      for(const s of [-1,1])box(x+.142+s*.034,.381,h+.244,.031,.021,.016,s>0?green:gold,T.enamel)
    }
  }
}

export function machinePiece(m,f,y){
  const g=fixtureFrame(m,f,y)
  if(Object.hasOwn(guestSizes,f.machine))return guestEquipment(g,f.machine)
  if(Object.hasOwn(specialtySizes,f.machine))return specialtyEquipment(g,f.machine)
  if(Object.hasOwn(marketSizes,f.machine))return marketEquipment(g,f.machine)
  if(Object.hasOwn(waystationSizes,f.machine))return stationEquipment(g,f.machine)
  if(Object.hasOwn(transportSizes,f.machine))return serviceEquipment(g,f.machine)
  if(Object.hasOwn(fieldSizes,f.machine))return fieldEquipment(g,f.machine,f.stored)
  if(Object.hasOwn(serviceSizes,f.machine))return serviceDesk(g,f.machine)
  if(Object.hasOwn(farmToolSizes,f.machine))return farmPiece(g,f.machine)
  switch(f.machine){
  case 'dispatchRack':return dispatchRack(g,f)
  case 'paint-works':return paint(g)
  case 'spares':return tyres(g)
  case 'frame-shop':return bicycle(g,true)
  case 'cycle-depot':return bicycle(g,false)
  case 'sorting':return conveyor(g)
  case 'freight':return freightCage(g)
  case 'cannery':return fruitLine(g)
  case 'cold-store':return coldRoom(g)
  case 'coil-shop':return coilWinder(g)
  case 'signal-depot':return receiver(g)
  }
}
