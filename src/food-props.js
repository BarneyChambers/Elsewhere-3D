import {Batch,T} from './mesh.js'
import {wildModel} from './food/picking.js'
import {cropModel} from './food/crop-props.js'
import {cups,drawServing} from './food/serving.js'

// Centres are the point gripped by the palm. The rim height is shared
// with the hand-to-mouth animation so tall bottles and mugs both line up.
const drinks=['water','waterjar','dirty','tea','soda','soup','juice','milk','lemonade','brew','latte','grapeJuice','guavaJuice']
const mugs={tea:0x508378,soup:0x8e4a2a,brew:0x52667a,latte:0xac3723}
for(const [id,[colour]] of Object.entries(cups))mugs[id]=colour
export const sip=id=>drinks.includes(id)||Object.hasOwn(cups,id)
export const gripOffset=id=>mugs[id]? .071:id==='soda'?.069:sip(id)?.129:.058
const fruits={orange:0xef7811,apple:0xb53725,pear:0x9bab3a,lemon:0xe0c83d,tomato:0xd34f25,onion:0xc99c42,potato:0xb2834d,greens:0x698544}
const jars={jam:0x953029,marmalade:0xe28229,beans:0xaa5427,fish:0x427275,stew:0x38594f,curry:0x9c761c,
  skillet:0x7e3725,roast:0x76372b,porridge:0x536453,berries:0x6f3650}
const slices=['sandwich','toast','bread','cheese','omelette','trailcakes']
Object.assign(jars,{relish:0xb44325,orchard:0xe2a047,driedfish:0x9f7559})
const tins={guavaJuice:0xee847f,grapeJuice:0x6e295b,juice:0xdd8a2d,milk:0xf6eae3,lemonade:0xdbc053}
const snacks={chocolate:0x65331f,cereal:0xcb6c32,crackers:0x966742,eggs:0xe2d0b6,rice:0xab714b,sugar:0xf1e7c3,
  mushroom:0xb2896b,spoiled:0x677448,sausage:0xa34325,steak:0x852f26,cookedfish:0xb57254,freshfish:0x607d89}
const cream=0xdec79f,steel=0xb9bbb1,leaf=0x4c772a,wood=0x694731
export function rationBatch(id){
  const m=new Batch(),o=[0,0]
  const tube=(h,l,r,c,t=T.metal,r2=r)=>m.pole(o,h,l,r,c,t,12,r2)
  const box=(x,z,y,w,h,d,c,t=T.slab)=>m.box([x,z],y,w,h,d,c,t,[1,0],true)
  if(cropModel(m,id)||drawServing(m,id)||wildModel(m,id))return m.bake()
  if(fruits[id]){
    const c=fruits[id],pear=id==='pear',w=id==='lemon'?.04:.051
    tube(-.046,.021,.026,c,T.slab,w)
    tube(-.025,.043,w,c,T.slab,pear?.036:w)
    tube(.018,.031,pear?.036:w,c,T.slab,pear?.019:.034)
    tube(.049,.008,pear?.019:.034,c,T.slab,.017)
    if(!['lemon','potato'].includes(id)){
      m.beam([0,.054,0],[.013,.076,.003],.004,wood,T.wood,5)
      m.tri([.008,.063,.005],[.037,.082,.01],[.03,.064,-.017],leaf,T.cloth)
    }
  }else if(id==='waterjar'){
    tube(-.108,.034,.043,0xba744b,T.slab,.065)
    tube(-.074,.11,.065,0x518882,T.slab,.059)
    tube(.036,.048,.059,0xba744b,T.slab,.03)
    tube(.084,.042,.03,cream,T.slab)
    tube(.12,.009,.035,0x518882,T.slab)
  }else if(mugs[id]){
    tube(-.055,.119,.038,mugs[id],T.slab,.052)
    tube(-.033,.017,.042,cream,T.slab,.044)
    tube(.064,.007,.054,cream)
    tube(.071,.002,.047,cups[id]?.[1]??(id==='soup'?0xa63f25:id==='latte'?0xcc985b:0x55371c),T.slab)
    box(.077,0,-.023,.014,.067,.015,cream)
    for(const y of [-.029,.035])box(.059,0,y,.041,.013,.014,cream)
  }else if(id==='water'||id==='dirty'||tins[id]){
    const c=tins[id]||(id==='dirty'?0x71633f:0x466973)
    tube(-.113,.178,.043,c)
    tube(.065,.032,.043,c,T.metal,.024)
    tube(.096,.034,.019,0x809a96)
    tube(.12,.009,.022,id==='milk'?0xbe382b:cream)
    tube(-.116,.011,.044,0x434744)
    tube(-.028,.057,.044,cream,T.cloth)
    tube(.011,.008,.0446,c)
  }else if(id==='soda'||jars[id]){
    const c=jars[id]||0xd68832,h=id==='soda'?.13:.11,r=id==='soda'?.035:.044
    tube(-h/2,h,r,c)
    for(const sign of [-1,1])tube(sign*h/2-.004,.008,r+.001,steel)
    tube(-.021,.036,r+.001,cream,T.cloth)
    tube(-.015,.006,r+.0015,c)
  }else if(slices.includes(id)){
    box(0,0,-.052,.081,.092,.023,id==='cheese'?0xcc8d28:0xaf612c)
    box(0,.002,-.048,.071,.083,.028,id==='cheese'?0xffcd4b:cream)
    if(id!=='bread')box(0,.022,-.043,.079,.078,.015,0xe5a72c)
    if(id==='sandwich'){
      box(0,.033,-.044,.08,.086,.012,leaf)
      box(0,.041,-.038,.074,.078,.011,0xb9352b)
      box(0,.056,-.05,.082,.093,.022,cream)
    }
  }else if(['pie','pastry','tart'].includes(id)){
    tube(-.04,.063,.035,0xb87a2b,T.slab,.057)
    tube(.023,.015,.057,0xe7a748,T.slab,.051)
    tube(.038,.012,.042,id==='tart'?0xe7c146:0x984528,T.slab,.036)
    for(const x of [-.02,0,.02])box(x,0,.048,.009,.008,.072,cream)
  }else if(id==='skewers'||id==='carrot'){
    if(id==='carrot'){
      tube(-.102,.154,.007,0xde7123,T.slab,.026)
      tube(.052,.021,.012,leaf,T.cloth,.024)
    }else{
      tube(-.087,.15,.006,wood,T.wood)
      for(let i=0;i<4;i++)box(0,0,-.059+.031*i,.046,.032,.05,[leaf,0xae5e31,0xcc5d22,0x9f3b1e][i])
    }
  }else{
    box(0,0,-.041,.067,.104,.044,snacks[id]||0xb27e45)
    box(0,0,-.046,.072,.06,.052,cream,T.cloth)
    box(0,0,-.026,.074,.015,.053,snacks[id]||0xb27e45,T.cloth)
  }
  return m.bake()
}
