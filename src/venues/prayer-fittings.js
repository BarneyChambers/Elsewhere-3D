import {at,basis,TAU} from '../geo.js'
import {T} from '../mesh.js'

const gold=0xdca148,bronze=0x936338,blue=0x18467e,red=0x9c3223
const jade=0x1d685d,teal=0x298384,walnut=0x4f2919,oak=0x8d4826
const stone=0xce915d,rose=0xb96d48,cream=0xffeaca,sand=0xe3b17c

export const prayerSizes={
  drumPier:[.56,.56,2.984],marblePost:[.78,.78,2.984],arcadePost:[.607,.607,2.984],
  lacquerPost:[.74,.74,2.984],carvedPost:[.842,.842,2.984],
  stoneShrine:[3.62,.883,2.902],sanctuaryDoors:[3.94,.264,2.816],screenLeaf:[2.38,.83,2.52],minbar:[1.18,1.923,2.81]
}

function pillar({type,box,pole,coarse}){
  if(type==='lacquerPost'){
    pole(0,.171,.371,0x8e8478,T.slab,12,.328)
    pole(.17,.111,.257,gold,T.brass,12)
    pole(.281,2.418,.232,red,T.wood,12,.207)
    for(const a of [.289,2.48,2.589])pole(a,.067,.234,gold,T.brass,12)
    box(0,0,2.653,.507,.507,.17,jade)
    box(0,0,2.82,.733,.733,.164,red)
  }else if(type==='carvedPost'){
    const steps=coarse?[[0,.842,.168,rose],[.168,.648,.606,stone],[2.25,.704,.357,stone],[2.606,.824,.376,sand]]:
      [[0,.842,.168,rose],[.168,.715,.123,sand],[.291,.609,.3,stone],[.591,.737,.09,sand],
      [.681,.652,.091,rose],[2.25,.683,.126,rose],[2.376,.743,.235,stone],[2.61,.832,.124,sand],[2.731,.792,.25,rose]]
    for(const [h,w,t,c] of steps)box(0,0,h,w,w,t,c,T.ashlar)
    pole(.772,1.482,.297,sand,T.ashlar,8,.257)
    for(const h of coarse?[.798,2.151]:[.798,.916,1.874,2.151])pole(h,.073,.317,stone,T.slab,8)
    if(!coarse)for(const a of [-1,1])for(const b of [-1,1]){
      pole(.998,.843,.034,rose,T.ashlar,6,.034,a*.19,b*.19)
      pole(2.373,.231,.069,sand,T.slab,6,.069,a*.327,b*.327)
    }
  }else{
    const marble=type==='marblePost',church=type==='drumPier'
    const w=marble?.78:church?.56:.607,r=w*.39,trim=marble?teal:church?blue:jade
    box(0,0,0,w,w,.194,trim,T.azulejo)
    pole(.194,.169,r*1.156,cream,T.slab,12,r*.921)
    pole(.362,2.053,r*.916,cream,T.limewash,12,r*.778)
    for(const h of [.356,2.387])pole(h,.092,r*1.008,gold,T.brass,12)
    pole(2.479,.232,r*.936,cream,T.ashlar,12,r*1.21)
    box(0,0,2.711,w,w,.171,trim,T.azulejo)
    box(0,0,2.882,w,w,.1,cream,T.slab)
  }
}

// Recessed tilework, a pointed head in one hall and a rounded horseshoe
// in the other. Both recesses face the prayer rows, with no lettering.
function niche({m,box,pt,pole,bar,square}){
  const edge=square?rose:teal,base=square?walnut:blue
  box(0,.22,0,2.227,.212,2.413,base,T.azulejo)
  box(0,.127,0,1.89,.059,2.296,cream,T.plaster)
  for(const s of [-1,1]){
    const x=s*.793
    box(s*.808,.013,0,.347,.198,1.49,cream,T.slab)
    pole(0,.163,.136,gold,T.brass,8,.118,x,-.191)
    pole(.163,1.076,.093,edge,T.wallTile,8,.088,x,-.191)
    pole(1.239,.132,.089,gold,T.brass,8,.133,x,-.191)
    box(s*1.026,.054,.025,.082,.174,2.358,gold,T.brass)
  }
  const n=m.coarse?10:20
  const arc=(i,r,z)=>{
    const t=i/n*2-1,a=t*1.816
    if(square)return [r*Math.sin(a),z,1.483+r*Math.cos(a)]
    return [r*t*(2-Math.abs(t)),z,1.367+r*(1.121-Math.abs(t))]
  }
  const tile=(i,h)=>pt(.66*Math.sin((i/n-.5)*Math.PI),-.204+.288*Math.sin(i/n*Math.PI),h)
  for(let i=0;i<n;i++){
    const a=arc(i,.687,-.276),b=arc(i+1,.687,-.276)
    m.quad(tile(i,.029),tile(i+1,.029),tile(i+1,1.423),tile(i,1.423),i%2?edge:base,T.wallTile)
    m.tri(pt(0,-.059,1.231),pt(...a),pt(...b),i%2?base:edge,T.ceramic)
    m.quad(pt(...a),pt(...b),pt(...arc(i+1,.821,-.257)),pt(...arc(i,.821,-.257)),i%2?cream:edge,T.ashlar)
    bar(a,b,.032,gold)
    if(!m.coarse)bar(arc(i,.835,-.269),arc(i+1,.835,-.269),.026,gold)
  }
  box(0,.056,2.325,2.231,.324,.097,gold,T.brass)
  pole(1.702,.327,.01,bronze,T.metal,4,.01,0,-.168)
  pole(1.63,.095,.078,gold,T.brass,8,.026,0,-.168)
  pole(1.467,.165,.069,cream,T.light,8,.078,0,-.168)
  pole(1.401,.067,.032,gold,T.brass,8,.082,0,-.168)
}

function pulpit({box,pole,bar,square}){
  const wood=square?walnut:oak
  for(let i=0;i<5;i++){
    const z=i*.27-.804,h=.18*(i+1)
    box(0,z,0,1.08,.27,h,wood)
    box(0,z-.013,h-.036,1.09,.28,.037,bronze,T.woodwork)
  }
  box(0,.662,0,1.081,.589,.903,wood)
  for(const s of [-1,1]){
    const x=s*.479
    bar([x,-.82,.997],[x,.462,1.715],.045,gold)
    for(let i=0;i<7;i++){
      const z=i*.193-.82,h=i*.109
      pole(h,.984,.033,wood,T.woodwork,6,.033,x,z)
    }
    box(x,.682,.903,.123,.549,.827,wood,T.woodwork)
    box(x,.682,1.723,.139,.555,.046,gold,T.brass)
    for(const z of [.46,.869])pole(1.769,.592,.052,wood,T.wood,8,.052,x,z)
  }
  box(0,.668,2.36,1.171,.583,.123,gold,T.brass)
  box(0,.668,2.483,.974,.514,.084,wood)
  pole(2.567,.17,.246,jade,T.enamel,8,.048,0,.665)
  pole(2.737,.069,.052,gold,T.brass,8,.012,0,.665)
}

function screen({m,pt,bar,box,pole,type}){
  const centre=type==='sanctuaryDoors',w=centre?3.93:2.365,h=centre?2.813:2.51
  const z=centre?.08:.187,v=centre?-.043:-.062
  box(0,z,0,w,centre?.098:.346,h,walnut)
  box(0,v,.135,w-.17,.038,h-.273,blue,T.enamel)
  for(const y of [.129,.438,h-.183])box(0,v-.029,y,w,.067,.062,gold,T.brass)
  const n=centre?4:2,span=(w-.13)/n
  for(let i=0;i<=n;i++){
    const x=(i-n*.5)*span
    pole(.206,h-.4,.067,gold,T.brass,8,.056,x,v-.018)
    if(i===n)break
    const c=x+span*.5,r=span*.381,top=h-.819
    box(c,v-.016,.516,r*2,.043,top-.526,centre?0x7b3436:0x3b5b89,T.wood)
    for(let j=0;j<8;j++){
      const arch=k=>[c+r*Math.sin((k/8-.5)*Math.PI),v-.059,top+.481*Math.cos((k/8-.5)*Math.PI)]
      const a=arch(j),b=arch(j+1)
      m.tri(pt(c,v-.032,top-.016),pt(...a),pt(...b),centre?0x7b3436:blue,T.wood)
      bar(a,b,.025,gold)
    }
    if(centre&&i>0&&i<3){
      box(c,v-.061,.925,.061,.021,.903,gold,T.brass)
      box(c,v-.061,1.431,.407,.026,.071,gold,T.brass)
    }else{
      for(const sign of [-1,1])for(const a of [-1,1])
        bar([c+sign*r*.686,v-.065,1.31],[c,v-.065,1.31+a*.534],.023,gold)
      m.beam(pt(c,v-.086,1.31),pt(c,v-.041,1.31),.138,gold,T.brass,8,.16,true)
    }
  }
}

function pew({box}){
  for(const s of [-1,1]){
    const x=s*1.231
    box(x,0,0,.145,.672,.436,0xc7baa5,T.precast)
    box(x,-.273,.421,.089,.083,.548,bronze,T.metal)
    box(x,-.291,.821,.137,.057,.114,gold,T.brass)
  }
  box(0,0,.368,2.741,.58,.088,oak)
  box(0,0,.456,2.692,.492,.049,jade,T.cloth)
  box(0,-.256,.552,2.758,.119,.364,0xc68f5c,T.wood)
  box(0,-.28,.92,2.755,.132,.091,walnut,T.wood)
}

function desk({box,bar}){
  box(0,0,0,.83,.611,.127,0xbfb7aa,T.precast)
  for(const s of [-1,1])bar([s*.127,-.194,.12],[s*.337,.096,1.078],.057,bronze)
  box(0,-.13,.236,.331,.124,.857,oak,T.woodwork)
  box(0,0,1.079,.804,.602,.076,0xc68f5c)
  box(0,0,1.155,.462,.307,.041,cream,T.paper)
}

function shrine({box,pole}){
  box(0,.327,.016,3.521,.173,2.811,rose,T.ashlar)
  box(0,.211,.017,2.487,.133,2.496,0x662e22,T.slab)
  for(const [h,w,d] of [[0,3.61,.874],[.144,3.446,.742],[2.129,3.529,.626],[2.326,3.609,.811],[2.514,3.216,.763],[2.708,2.856,.621]])
    box(0,0,h,w,d,.187,sand,T.ashlar)
  for(const s of [-1,1]){
    for(const x of [1.421,1.074]){
      pole(.328,1.822,.163,stone,T.ashlar,8,.132,x*s,-.108)
      for(const h of [.346,.594,1.824,1.986])pole(h,.107,.179,gold,T.slab,8,.172,x*s,-.108)
    }
    for(let j=0;j<5;j++)box(s*(.889-j*.124),-.041,1.552+j*.118,.257,.256,.124,j%2?stone:sand,T.slab)
    pole(.33,1.159,.045,gold,T.brass,8,.044,s*.684,-.12)
    pole(1.488,.083,.054,gold,T.brass,8,.163,s*.684,-.12)
    pole(1.571,.158,.037,cream,T.light,6,.008,s*.684,-.12)
  }
}

function pipes({box,pole}){
  box(0,0,0,2.351,.805,.934,walnut,T.woodwork)
  box(0,-.314,.88,2.27,.152,.107,cream,T.porcelain)
  for(let i=-8;i<=8;i++){
    const h=.636+.055*(i+8)
    pole(.932,h,.059,i%3?0xb9c2bc:bronze,T.metal,8,.059,i*.133,.13)
    box(i*.133,.073,1.069,.053,.015,.043,walnut,T.solid)
    box(i*.133,-.4,.023,.079,.029,.74,oak)
  }
}

function writingTable({box,pole,bar}){
  for(const s of [-1,1]){
    box(s*.784,0,0,.152,.726,.749,walnut)
    box(s*.764,0,.028,.294,.783,.105,red)
    box(s*.386,0,.441,.731,.738,.292,red)
    box(s*.386,.38,.584,.127,.052,.063,gold,T.brass)
  }
  box(0,0,.731,1.916,.813,.12,walnut)
  box(0,0,.853,1.593,.731,.039,jade,T.cloth)
  box(0,0,.897,.711,.467,.011,cream,T.paper)
  for(const x of [-.362,.362])bar([x,-.249,.934],[x,.242,.934],.039,cream,T.paper)
  pole(.893,.174,.075,red,T.wood,8,.101,.592,-.131)
}

function gong({m,box,pt,bar}){
  for(const s of [-1,1]){
    box(s*.805,0,0,.296,.674,.151,walnut)
    box(s*.805,0,.151,.139,.199,1.74,red)
    box(s*.805,0,1.763,.248,.255,.124,gold,T.brass)
    bar([s*.358,0,1.419],[s*.358,0,1.968],.022,walnut,T.cloth)
  }
  box(0,0,1.894,1.925,.32,.135,walnut)
  box(0,0,2.029,1.953,.413,.098,jade,T.enamel)
  const disc=(z,r,c)=>m.beam(pt(0,z,1.04),pt(0,z+.072,1.04),r,c,T.brass,24,r,true)
  disc(-.026,.647,bronze)
  disc(-.071,.581,gold)
  disc(-.124,.398,bronze)
  disc(-.183,.209,gold)
  bar([.813,-.156,.368],[.469,-.245,.809],.025,walnut,T.wood)
  bar([.433,-.31,.846],[.475,-.154,.792],.091,red,T.cloth)
}

function lamps({box,pole,coarse}){
  box(0,0,0,1.602,1.116,.183,rose,T.ashlar)
  box(0,0,.183,1.37,.948,.348,sand,T.ashlar)
  box(0,0,.531,1.522,1.041,.134,stone,T.slab)
  box(0,0,.663,1.455,.988,.046,gold,T.brass)
  for(const i of [-1,0,1]){
    const x=i*.472,h=i?1.184:1.636
    pole(.705,.159,.181,gold,T.brass,10,.074,x)
    pole(.864,h-.861,.059,bronze,T.brass,8,.043,x)
    for(const a of i?[h]:[h-.35,h]){
      pole(a,.103,.081,gold,T.brass,12,.207,x)
      const count=coarse?3:7
      for(let j=0;j<count;j++){
        const b=j*TAU/count
        pole(a+.097,.142,.037,0xffb057,T.light,5,.006,x+.17*Math.sin(b),.17*Math.cos(b))
      }
    }
  }
}

export function prayerPiece(m,{p,u,type,prayer},y){
  const q=basis(p,u),pt=(x,z,h)=>at(q(x,z),y+h)
  const box=(x,z,a,w,d,h,c,t=T.wood)=>m.box(q(x,z),y+a,w,h,d,c,t,u,true)
  const pole=(a,h,r,c,t,n=8,end=r,x=0,z=0)=>m.pole(q(x,z),y+a,h,r,c,t,n,end)
  const bar=(a,b,r,c,t=T.brass)=>m.beam(pt(...a),pt(...b),r,c,t,6)
  const k={m,pt,box,pole,bar,type,coarse:m.coarse,square:prayer==='square-minaret'}
  if(type==='desk')return writingTable(k)
  if(type==='pew')return pew(k)
  if(type==='lectern')return desk(k)
  if(type==='stoneShrine')return shrine(k)
  if(type==='minbar')return pulpit(k)
  if(type==='prayerNiche')return niche(k)
  if(type==='organ'&&prayer==='folded')return pipes(k)
  if(type==='screenLeaf'||type==='sanctuaryDoors')return screen(k)
  if(type==='gong')return gong(k)
  if(type==='lampStand')return lamps(k)
  pillar(k)
}
