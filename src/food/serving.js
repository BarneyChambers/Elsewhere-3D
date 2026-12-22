import {T} from '../mesh.js'

// Units are millimetres here. The hand grips the origin. A mug lip sits
// at +71 mm and the rim of a serving dish at +53 mm.
const paper=0xead7ae,white=0xf3ede0,steel=0xbac3bf,leaf=0x69844a,berry=0x662845
const honey=0xf0a536,bread=0xd59b52,brown=0x87512c,fat=0xf9ca9c,meat=0xab4330
const scarlet=0xc63931,navy=0x3b6273,teal=0x3f897d
// Each surface has a base colour, a glaze and two identifiable toppings.
const bowls={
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
  pasta:[navy,honey],lentils:[meat,0xff8739],barley:[brown,paper],cornmeal:[teal,0xf2c033],
  splitPeas:[leaf,0xa6b944],blackTea:[navy,0x373233],spices:[0xe48a36,meat],
  salt:[0x648ca9,white],yeast:[scarlet,bread],raisins:[berry,0x4a2236],nuts:[leaf,bread],trailMix:[berry,bread]
}
const preserve={
  honey:[honey,brown,0xffca41],pickles:[0xb96675,navy,0xd58d95],
  chutney:[0x9e4e23,teal,honey],nutSpread:[0xb8793f,scarlet,0xe6bf73]
}
const cans={
  sweetcorn:[leaf,honey],chickpeas:[teal,paper],cocoa:[0xab4939,0x623423],
  peaches:[scarlet,0xff973b],tuna:[navy,0xca8567]
}
const squares={
  butter:[paper,0xf5d672],stockCube:[0xdda445,brown],oatBar:[0xbe8137,paper],
  cornbread:[0xa35d27,0xffcf62],raisinLoaf:[brown,0xe0ad67],brownie:[0x48281e,0x753921]
}
export const cups={
  teaBrew:[0x3e6b79,0x7b3821],milkTea:[0x8b5142,0xbd7942],hotCocoa:[0xb9362b,0x582d20],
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
    if(id==='peaSoup'||id==='pudding'||id==='peachOats')
      m.beam([.033,.056,-.024],[.069,.137,-.032],.005,steel,T.metal,6,.007,true)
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
