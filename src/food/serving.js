import {T} from '../mesh.js'

// Units are millimetres here. The hand grips the origin. A mug lip sits
// at +71 mm and the rim of a serving dish at +53 mm.
const paper=0xead7ae,white=0xf3ede0,steel=0xbac3bf,leaf=0x69844a,berry=0x662845
const honey=0xf0a536,bread=0xd59b52,brown=0x87512c,fat=0xf9ca9c,meat=0xab4330
const scarlet=0xc63931,navy=0x3b6273,teal=0x3f897d
// Each surface has a base colour, a glaze and two identifiable toppings.
const bowls={
  cloudCream:[white,0xf3ad4b,honey,0xf18113],stewedPlums:[0x732846,leaf,0x992459,0xee6899],
  figSalad:[0x4d8430,paper,0xd24f71,brown],coconutRice:[white,teal,0xc69d66,0xfffad1],
  pineRice:[paper,0x38775b,0xcf8038,leaf],forestPan:[0x7f4327,navy,honey,leaf],
  dateBites:[0x8d4531,bread,0xcc9466,0x663922],
  slaw:[paper,teal,0x9e356a,0xd1637e],gazpacho:[0xb53f2c,white,0x71a253,0xd83e26],
  gardenSalad:[0x4c8937,navy,0x97ba58,honey],berryCream:[white,berry,scarlet,0xf68382],
  borscht:[0x891734,teal,0xac496d,white],soupLeek:[0xf1d59d,leaf,0x95b361,white],
  brocSoup:[0x75a344,paper,0x426335,white],dipSpinach:[0x547836,teal,0x89ae44,0xf1dfb7],
  beanChilli:[0x9e3624,navy,0xc78b61,0x6a943e],ratatouille:[0xcc5a26,teal,0x644364,0x87ab53],
  soupPumpkin:[0xec8520,white,0xffc263,leaf],
  peachOats:[paper,white,0xff9d35,0x974f29],tunaRice:[white,teal,0xce8071,honey],
  hummus:[0xe6be7c,navy,honey,leaf],chowder:[0xffdf93,scarlet,0xffb818,paper],
  peaSoup:[0x7c9637,white,0xb3cb5d,brown],lentilSoup:[0xcf5f2d,teal,0xf19a50,leaf],
  chickenSoup:[0xd69648,navy,paper,fat],barleyStew:[0x9c6e36,leaf,0xcda769,0x613e26],
  dal:[0xf2963f,berry,scarlet,leaf],polenta:[0xe5b740,teal,0xffe981,white],
  tomatoPasta:[0xbc3925,white,0xe68f41,leaf],pastaBake:[0xd68b37,navy,0xffda77,0xa44722],
  panChicken:[0xb76629,teal,0xffd553,leaf],friedCorn:[0xf3bd21,leaf,0xf8dc4e,paper],
  roastPeas:[0xb97431,scarlet,0xcd8939,0x96572d],crumble:[0xd4893c,berry,0xe6b761,brown],
  pudding:[0xe6cc9e,navy,berry,paper],pilaf:[0xc99254,leaf,0xf1cb8b,brown]
}
const packets={
  wheat:[bread,paper],rye:[teal,brown],oats:[0x498352,0xf0d79b],rawBarley:[honey,brown],rapeseed:[0xcca639,0x353029],
  pasta:[navy,honey],lentils:[meat,0xff8739],barley:[brown,paper],cornmeal:[teal,0xf2c033],
  splitPeas:[leaf,0xa6b944],blackTea:[navy,0x373233],spices:[0xe48a36,meat],
  salt:[0x648ca9,white],yeast:[scarlet,bread],raisins:[berry,0x4a2236],nuts:[leaf,bread],trailMix:[berry,bread]
}
const preserve={
  beetPickle:[0x8e1933,leaf,0xd53a67],jamBerry:[0xd92647,white,0xe34a4b],
  honey:[honey,brown,0xffca41],pickles:[0xb96675,navy,0xd58d95],
  chutney:[0x9e4e23,teal,honey],nutSpread:[0xb8793f,scarlet,0xe6bf73]
}
const cans={
  sweetcorn:[leaf,honey],chickpeas:[teal,paper],cocoa:[0xab4939,0x623423],
  peaches:[scarlet,0xff973b],tuna:[navy,0xca8567]
}
const squares={
  ryeBread:[0x573322,0xb07c42],crispbread:[0x7a4526,0xd2a56b],
  butter:[paper,0xf5d672],stockCube:[0xdda445,brown],oatBar:[0xbe8137,paper],
  cornbread:[0xa35d27,0xffcf62],raisinLoaf:[brown,0xe0ad67],brownie:[0x48281e,0x753921]
}
export const cups={
  berryBrew:[0xf3cf93,0xa71c48],barleyTea:[0xa66641,0x795225],teaBrew:[0x3e6b79,0x7b3821],milkTea:[0x8b5142,0xbd7942],hotCocoa:[0xb9362b,0x582d20],
  honeyTea:[0x507842,0xecad3c],broth:[0xe1af63,0xb57529]
}
export function drawServing(m,id){
  const box=(x,y,z,w,h,d,c,t=T.slab)=>m.box([x/1000,z/1000],y/1000,w/1000,h/1000,d/1000,c,t,[1,0],true)
  const disc=(x,y,z,r,h,c,top=r,n=10,t=T.slab)=>m.pole([x/1000,z/1000],y/1000,h/1000,r/1000,c,t,n,top/1000)
  const tube=(y,r,h,c,top=r,t=T.slab)=>disc(0,y,0,r,h,c,top,12,t)
  const gems=(y,a,b,size=9)=>{
    for(let i=0;i<9;i++){
      const angle=i*2.4,d=11*Math.sqrt(i)
      disc(Math.cos(angle)*d,y,Math.sin(angle)*d,i%3===0?size:size*.76,4+i%3,i%2?a:b,size*.5,6)
    }
  }
  if(bowls[id]){
    const [sauce,glaze,first,second]=bowls[id]
    tube(-39,32,9,glaze)
    tube(-30,34,71,glaze,64)
    tube(41,64,11,white,65)
    tube(52,65,3,glaze)
    tube(55,59,1,sauce)
    gems(55,first,second,10)
    if(id==='slaw'||id==='ratatouille'||id==='gardenSalad'){
      for(let i=-2;i<=2;i++)box(i*15,60,0,8,5,72-Math.abs(i*13),i%2?first:second)
    }
    if(id==='peaSoup'||id==='pudding'||id==='peachOats')
      m.beam([.033,.056,-.024],[.069,.137,-.032],.005,steel,T.metal,6,.007,true)
  }else if(id==='grapes'){
    for(let ring=0;ring<4;ring++)for(let i=0;i<ring+1;i++){
      const a=Math.PI*2*i/(ring+1),r=ring*11
      disc(Math.sin(a)*r,ring*27-63,Math.cos(a)*r,21,35,i%2?0x502747:0x864477,14,8)
    }
    tube(37,5,36,leaf)
    m.beam([0,.061,0],[.044,.075,.01],.008,leaf,T.leaf,5,.021,true)
  }else if(id==='sugarBeet'){
    tube(-100,4,104,paper,55)
    tube(4,55,48,white,19)
    tube(52,9,43,leaf,23)
  }else if(id==='radishToast'){
    box(0,-57,0,83,115,27,bread)
    box(0,-50,0,73,101,31,paper)
    for(let i=0;i<3;i++)for(const s of [-1,1]){
      const x=s*.018,y=-.036+i*.035
      m.beam([x,y,.015],[x,y,.021],.017,0xc62a4f,T.solid,9,.017,true)
      m.beam([x,y,.021],[x,y,.022],.014,white,T.solid,9,.014,true)
    }
  }else if(['gratin','roastRoots','rolls','charredEggplant','hotBeans','stuffedPeppers'].includes(id)){
    tube(-22,34,28,teal,72)
    tube(6,72,8,white)
    if(id==='gratin'){
      for(const x of [-28,0,28])for(const z of [-18,18])disc(x,14,z,21,27,paper,13,7)
      box(0,35,0,83,6,58,honey)
      gems(41,paper,0xf6b236,7)
    }else if(id==='rolls'){
      for(const x of [-28,0,28]){
        m.beam([x/1000,.031,-.037],[x/1000,.031,.037],.016,berry,T.slab,8,.017,true)
        box(x,15,0,32,32,9,0xa46588)
        box(x,23,37,18,16,3,paper)
      }
    }else if(id==='stuffedPeppers'){
      for(const x of [-25,25]){
        disc(x,14,0,23,34,scarlet,27)
        disc(x,48,0,22,6,paper,19)
        for(const z of [-10,10])disc(x,54,z,5,3,brown)
      }
    }else if(id==='charredEggplant'){
      for(let i=-1;i<=1;i++){
        const x=i*28,h=14+(i+1)*7
        disc(x,h,0,30,6,0x4d294e)
        disc(x,h+6,0,26,2,paper)
        for(const dx of [-10,6])box(x+dx,h+8,0,4,2,35,brown)
      }
    }else{
      const bean=id==='hotBeans'
      for(let i=-3;i<=3;i++){
        const c=bean?(i%2?leaf:0x9ab43e):i%2?paper:0xef7126
        m.beam([i*.014,.022,-.032],[i*.014,.024,.04],.008,c,T.slab,6,.006,true)
      }
      if(bean)for(const x of [-33,4,25])disc(x,30,x/2,6,3,scarlet)
    }
  }else if(id==='pumpkinPie'||id==='courgetteCake'){
    tube(-41,35,58,bread,61)
    tube(17,61,14,id==='pumpkinPie'?0xcb651f:leaf)
    tube(31,61,16,bread,55)
    tube(47,51,5,id==='pumpkinPie'?0xe17826:0xba8c39)
    gems(52,id==='pumpkinPie'?paper:leaf,id==='pumpkinPie'?brown:0x698c43,6)
  }else if(id==='chilliOil'){
    tube(-78,31,108,0xcb5725)
    tube(-24,32,39,scarlet)
    tube(30,31,22,0xbb421d,18)
    tube(52,18,27,0xb44327)
    tube(79,20,11,brown,20,T.wood)
  }else if(packets[id]){
    const [trim,contents]=packets[id]
    box(0,-52,0,77,110,39,paper,T.cloth)
    box(0,-45,0,80,77,41,trim,T.cloth)
    box(0,-27,0,56,43,44,contents)
    box(0,49,0,84,13,13,trim,T.cloth)
    for(const x of [-17,0,17])box(x,-19+x*.45,0,8,13,45,id==='trailMix'&&x===0?berry:paper)
  }else if(preserve[id]){
    const [filling,lid,print]=preserve[id]
    tube(-58,33,9,steel,44)
    tube(-49,44,84,filling)
    tube(-25,45,43,paper,45,T.cloth)
    tube(-19,46,14,print)
    tube(35,44,13,filling,35)
    tube(48,38,11,lid,38,T.metal)
  }else if(cans[id]){
    const [label,filling]=cans[id],base=id==='tuna'?-23:-54
    tube(base,44,50-base,label)
    for(const y of [base,49])tube(y,46,6,steel,46,T.metal)
    tube(base+14,45,22,paper)
    tube(55,42,1,filling)
    gems(55,filling,id==='tuna'?fat:paper)
  }else if(squares[id]){
    const [edge,centre]=squares[id]
    if(id==='stockCube'){
      for(const x of [-19,19]){
        box(x,-19,0,36,38,36,edge,T.metal)
        box(x,-11,0,37,13,37,centre)
      }
    }else{
      const width=id==='oatBar'?39:77
      box(0,-57,0,width,111,44,edge)
      box(0,-49,0,width-10,96,46,centre)
      if(['oatBar','butter'].includes(id))box(0,-58,0,width+3,49,48,paper,T.cloth)
      if(id!=='butter')for(const x of [-1,1])for(const y of [5,28,40])
        box(x*width*.21,y+x*4,0,6,6,48,id==='raisinLoaf'?berry:edge)
    }
  }else if(id==='oil'||id==='vinegar'){
    const tint=id==='oil'?honey:0xba602f
    tube(-82,36,102,tint)
    tube(-51,37,39,id==='oil'?leaf:paper)
    tube(20,36,27,tint,16)
    tube(47,16,31,tint)
    tube(78,18,15,id==='oil'?0xa03b27:leaf,18,T.metal)
  }else if(id==='cream'){
    box(0,-76,0,70,123,66,white,T.cloth)
    box(0,-55,0,71,51,67,scarlet,T.cloth)
    tube(47,31,28,white,15)
    tube(75,18,10,scarlet)
  }else if(id==='paste'){
    tube(-66,20,14,steel,26,T.metal)
    tube(-52,26,108,scarlet,20)
    tube(-40,26,25,paper)
    box(0,52,0,55,8,17,steel,T.metal)
    tube(-82,13,16,leaf)
  }else if(id==='chicken'){
    tube(-64,12,41,white)
    tube(-23,15,42,0xd18d78,41)
    tube(19,41,28,0xe8a391,32)
    tube(47,32,11,fat,20)
    for(const x of [-7,7])disc(x,-75,0,12,12,white)
  }else if(id==='satay'){
    tube(-98,4,167,brown,4,T.wood)
    for(let i=0;i<4;i++){
      box(0,-60+i*32,0,48,27,41,i%2?0xc87932:brown)
      box(0,-51+i*32,0,50,10,43,0xe69f4b)
    }
  }else if(id==='baconEggs'){
    tube(-21,41,32,navy,67)
    tube(11,67,9,white)
    for(const x of [-22,22]){
      disc(x,20,10,27,4,paper)
      disc(x,24,9,13,7,honey,10)
    }
    for(const z of [-34,-18]){
      box(0,20,z,76,7,13,meat)
      box(0,27,z,73,2,4,fat)
    }
  }else if(id==='bacon'){
    for(let i=0;i<3;i++){
      box(-24+i*24,-58,0,23,117,16,0xbd5b5b)
      box(-27+i*24,-54,0,7,109,18,fat)
    }
  }else if(id==='baconRoll'||id==='honeySandwich'){
    if(id==='baconRoll'){
      tube(-44,37,29,bread,49)
      for(const z of [-19,0,19])box(0,-15,z,101,14,18,meat)
      tube(-1,51,27,bread,48)
      tube(26,48,17,0xd58e3a,33)
      tube(43,33,9,brown,19)
    }else for(const [z,d,c] of [[-23,21,paper],[-7,10,brown],[4,12,honey],[21,22,paper]]){
      box(0,-51,z,87,104,d,c)
      if(c===paper)box(0,-49,z,90,95,d-5,bread)
    }
  }else if(id==='peaCakes'||id==='flatbread'){
    for(let i=0;i<3;i++){
      const y=-34+i*22
      tube(y,49,14,id==='flatbread'?paper:leaf,53)
      tube(y+14,53,8,bread,47)
    }
    gems(32,id==='peaCakes'?leaf:bread,brown,6)
  }else return false
  return true
}
