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
}

const white=0xeae3d1,red=0xaa3f31,green=0x437454,steel=0x83898c,iron=0x3b474e
const black=0x292b2b,gold=0xd39b48,navy=0x365474,wood=0xa67e55,glass=0x84adb6

function workTable({box},w,d,h){
  box(0,0,h-.119,w,d,.119,steel,T.metal)
  for(const i of [-1,1])for(const j of [-1,1])box(i*(w/2-.133),j*(d/2-.139),.013,.109,.116,h-.086,iron,T.metal)
}

function paint({box,bar,loop}){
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
  loop(.113,-.664,1.591,.359,.351,.056,iron)
}

function tyres({box,m,pt}){
  for(const s of [-1,1])box(s*1.243,0,0,.111,.939,2.244,gold,T.enamel)
  for(const h of [.093,1.113,2.106]){
    box(0,0,h,2.608,.938,.089,iron,T.metal)
    if(h>2)continue
    for(let i=-1;i<=1;i++){
      const x=i*.771
      const axle=(z,r,Z,c)=>m.beam(pt(x,z,h+.484),pt(x,Z,h+.484),r,c,T.metal,14,r,true)
      axle(-.373,.367,.289,black)
      axle(.287,.235,.317,steel)
      axle(.315,.087,.359,iron)
      for(let j=0;j<5;j++){
        const X=x+.158*Math.cos(j*TAU/5),H=h+.484+.158*Math.sin(j*TAU/5)
        m.beam(pt(X,.317,H),pt(X,.333,H),.041,black,T.metal,6,.041,true)
      }
    }
  }
}

function bicycle(g,jig){
  const {box,bar,loop}=g,H=jig?1.043:.423
  if(jig){
    workTable(g,2.241,.977,.671)
    for(const x of [-.779,.779])box(x,-.029,.667,.131,.248,.497,iron,T.metal)
  }else{
    for(const s of [-1,1]){
      const x=s*.721
      loop(x,0,H,.378,.378,.042,black)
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
  loop(.067,.069,H,.106,.106,.026,iron)
}

function conveyor({box,bar}){
  for(const sign of [-1,1]){
    box(0,sign*.51,.603,3.179,.112,.343,navy,T.enamel)
    for(const x of [-1.373,1.373])box(x,sign*.51,.021,.143,.124,.617,iron,T.metal)
  }
  for(let i=-8;i<=8;i++)bar(i*.18,-.482,.846,i*.18,.482,.846,.087,steel)
  for(let i=-1;i<=1;i++){
    const x=i*.971,h=i===0?.591:.369
    box(x,0,.93,.713,.602,h,i===0?wood:0xb89168,T.paper)
    box(x,0,.926,.097,.608,h+.016,creamTape,T.paper)
    box(x-.149,.311,1.031,.209,.013,.127,white,T.paper)
  }
}

const creamTape=0xdeb57e
function freightCage({box,bar}){
  for(const j of [-1,1])for(const i of [-1,1])
    box(j*1.104,i*.614,.003,.093,.082,2.063,iron,T.metal)
  for(const h of [.129,1.117,1.913])box(0,0,h,2.331,1.312,.103,steel,T.plate)
  for(const sign of [-1,1])for(let i=0;i<6;i++){
    const x=sign*.501
    const z=i%2?.309:-.309,h=i<2?.217:1.218
    if(i===2||i===3)continue
    box(x,z,h,.947,.569,.617,i%2?wood:0x9b784c,T.boards)
    box(x,z,h+.039,.096,.589,.601,navy,T.cloth)
    box(x+.208,z+.294,h+.257,.246,.024,.153,white,T.paper)
  }
  bar(-1.077,.624,.151,1.073,.624,1.93,.037,gold)
}

function fruitLine(g){
  const {box,post}=g
  workTable(g,2.807,1.14,.812)
  for(const s of [-1,1]){
    post(s*.857,-.143,.816,.333,.943,steel,T.seam,.427,12)
    post(s*.857,-.143,1.754,.427,.213,green,T.enamel,.442,12)
    post(s*.857,-.143,1.954,.442,.231,white,T.metal,.127,12)
  }
  box(0,.421,.897,2.731,.281,.121,green,T.enamel)
  for(let j=-4;j<=4;j++){
    post(j*.28,.431,1.014,.092,.149,j%2?gold:red,T.enamel)
    post(j*.28,.431,1.163,.097,.028,steel,T.metal)
  }
}

function coldRoom({box,post}){
  box(0,-.476,.012,2.381,.183,1.764,green,T.enamel)
  for(const sign of [-1,1])box(sign*1.116,0,0,.121,1.173,1.801,white,T.enamel)
  for(let i=0;i<3;i++){
    const z=.177-i*.181,h=.373+.419*i
    box(0,z,h,2.242,.663,.082,steel,T.metal)
    box(0,z+.316,h+.061,2.137,.051,.14,wood,T.boards)
    for(let j=-4;j<=4;j++)post(j*.213,z+.127,h+.082,.094,.179,i===0?red:i===1?gold:green,T.enamel,.089,7)
  }
  box(0,0,1.661,2.392,1.196,.161,white,T.enamel)
  box(0,.454,1.628,2.126,.133,.039,glass,T.light)
}

function coilWinder(g){
  const {box,post,bar}=g
  workTable(g,2.467,1.153,.864)
  for(const sign of [-1,1]){
    const x=sign*.709
    for(const h of [.877,1.739])post(x,0,h,.439,.117,iron,T.metal,.439,12)
    post(x,0,.977,.316,.791,rustWire,T.metal)
    for(let j=0;j<7;j++)post(x,0,1.018+j*.101,.341,.053,rustWire,T.brass)
  }
  bar(-.413,.169,1.313,.431,.174,1.516,.021,rustWire,T.brass)
  box(0,.169,.864,.363,.361,.271,navy,T.enamel)
}
const rustWire=0xb26b38

function receiver({box,bar}){
  for(let j=-1;j<=1;j++){
    const x=j*.842
    box(x,0,.066,.774,.897,2.054,iron,T.metal)
    for(let i=0;i<6;i++){
      const h=.141+i*.323
      box(x,.444,h,.696,.051,.28,i%2?navy:steel,T.enamel)
      box(x-.097,.477,h+.051,.359,.026,.179,black,T.display)
      box(x-.124,.494,h+.117,.189,.014,.03,green,T.light)
      bar(x+.201,.487,h+.132,x+.201,.509,h+.132,.078,white)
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
