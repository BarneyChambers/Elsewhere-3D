import {lamps} from './camp-light.js'
import {T} from './surfaces.js'

// One baked draw for the foot, enamel hood, luminous diffuser, wire guard
// and folding bail. Keep the light source inside the glass on every floor.
export function buildLantern(m,type='lantern'){
  if(type==='markerLamp')return marker(m)
  if(type==='workLight')return tripod(m)
  if(type==='lightMast')return balloon(m)
  const p=[0,0],iron=0x283636,paint=0x28746c,brass=0xd89b49
  m.pole(p,0,.036,.177,iron,T.metal,16)
  m.pole(p,.036,.079,.169,paint,T.enamel,16,.151)
  m.pole(p,.108,.022,.159,brass,T.brass,16)
  m.pole(p,.13,.258,.111,0xffe6a9,T.light,16,.126)
  for(let i=0;i<6;i++){
    const angle=i*Math.PI/3,x=Math.cos(angle),z=Math.sin(angle)
    m.beam([x*.138,.117,z*.138],[x*.148,.403,z*.148],.007,iron,T.metal)
  }
  for(const y of [.162,.338,.378])m.pole(p,y,.009,.134,brass,T.brass,16)
  m.pole(p,.388,.023,.174,iron,T.metal,16)
  m.pole(p,.409,.051,.171,paint,T.enamel,16,.085)
  m.pole(p,.46,.022,.08,brass,T.brass,12)
  m.pole(p,.48,.012,.067,iron,T.metal,12)
  for(const s of [-1,1]){
    m.beam([s*.13,.398,0],[s*.193,.398,0],.023,brass,T.brass,8,.021,true)
    m.beam([s*.179,.4,0],[s*.176,.515,0],.009,iron,T.metal)
    m.beam([s*.176,.515,0],[s*.084,.615,0],.009,iron,T.metal)
  }
  m.beam([-.09,.615,0],[.09,.615,0],.02,0x724429,T.wood,9,.02,true)
  m.beam([0,.072,.149],[0,.072,.185],.03,iron,T.metal,12,.028,true)
  m.beam([0,.072,.185],[0,.072,.19],.018,brass,T.brass,12,.018,true)
}

export function lanternSource(g,b){
  const room=g.space.room(b.p,b.y)
  const {bulb,light,tint}=lamps[b.type]
  return {kind:'lantern',p:b.p,y:b.y+bulb,bounds:room?.box,floor:b.y,light,tint}
}

// A magnetic road marker with a ribbed amber lens and thick rubber feet.
function marker(m){
  const p=[0,0]
  m.pole(p,0,.038,.13,0x26262a,T.metal,12)
  m.pole(p,.038,.054,.126,0xe24b25,T.enamel,12,.099)
  m.pole(p,.092,.013,.105,0x502920,T.metal,12)
  m.pole(p,.105,.083,.085,0xffa12a,T.light,14,.069)
  m.pole(p,.188,.021,.069,0xffd987,T.light,14,.044)
  m.pole(p,.125,.009,.083,0xffdc80,T.light,14,.08)
  for(let i=0;i<8;i++){
    const a=i*Math.PI/4,c=Math.cos(a),s=Math.sin(a)
    m.box([c*.115,s*.115],.011,.052,.048,.032,0x333436,T.metal,[s,-c],true)
    m.beam([c*.088,.101,s*.088],[c*.07,.189,s*.07],.004,0xcd5c21,T.enamel)
  }
}

function tripod(m){
  const p=[0,0],yellow=0xf8a602,black=0x292d2e,alloy=0xa2adb3
  for(let i=0;i<3;i++){
    const a=i*2*Math.PI/3,c=Math.cos(a),s=Math.sin(a)
    const foot=[c*.379,.031,s*.379]
    m.beam([0,.62,0],foot,.022,yellow,T.enamel,8)
    m.beam([0,.218,0],[c*.175,.347,s*.175],.01,alloy,T.metal)
    m.pole([foot[0],foot[2]],0,.044,.038,black,T.metal,8)
  }
  m.pole(p,.19,.622,.034,yellow,T.enamel,10)
  m.pole(p,.8,.373,.023,alloy,T.metal,10)
  for(const y of [.202,.597,.8,1.142])m.pole(p,y,.043,.048,black,T.metal,10)
  m.box(p,1.166,.604,.044,.049,yellow,T.enamel,[1,0],true)
  m.box([0,.057],.42,.141,.23,.094,black,T.metal,[1,0],true)
  m.box([0,.108],.534,.108,.083,.018,yellow,T.enamel)
  m.beam([0,.631,.086],[.085,.89,.092],.008,black)
  m.beam([.085,.89,.092],[0,1.17,.031],.008,black)
  for(const sign of [-1,1]){
    const x=sign*.222,u=[.965,-sign*.262]
    const at=(dx,dz)=>[x+dx*u[0]-dz*u[1],dx*u[1]+dz*u[0]]
    m.box(at(0,0),1.195,.043,.097,.045,black,T.metal,u)
    m.box(at(0,0),1.257,.382,.241,.106,yellow,T.enamel,u,true)
    m.box(at(0,-.051),1.279,.333,.195,.044,black,T.metal,u,true)
    m.box(at(0,0),1.497,.228,.033,.036,black,T.metal,u,true)
    m.box(at(0,.057),1.275,.348,.205,.019,black,T.metal,u,true)
    for(let i=-2;i<=2;i++){
      m.box(at(i*.049,-.078),1.294,.018,.168,.025,0x515556,T.metal,u)
      m.box(at(i*.065,.071),1.3,.058,.151,.012,0xfff8cd,T.light,u,true)
    }
  }
}

// The portable tower has a wheeled battery base, a telescoping column
// and six stitched gores over a diffuse, nearly spherical light.
function balloon(m){
  const p=[0,0],teal=0x126274,steel=0x91a2a2,black=0x2b3337
  m.box(p,.078,.535,.352,.571,teal,T.enamel,[1,0],true)
  m.box(p,.383,.568,.088,.588,black,T.metal)
  for(const s of [-1,1]){
    m.beam([s*.245,.108,-.21],[s*.349,.108,-.21],.107,black,T.metal,12,.107,true)
    m.beam([s*.347,.108,-.21],[s*.355,.108,-.21],.053,steel,T.metal,10,.053,true)
    m.pole([s*.209,.207],0,.083,.04,black,T.metal,8)
    m.beam([s*.232,.345,-.25],[s*.232,.674,-.36],.017,steel,T.metal,8)
    m.box([s*.21,.289],.135,.036,.183,.018,0xe6aa49,T.enamel)
  }
  m.beam([-.246,.674,-.36],[.246,.674,-.36],.024,black,T.metal,9,.024,true)
  for(let i=-2;i<=2;i++)m.box([0,.287],.238+i*.026,.233,.013,.019,black,T.metal)
  m.pole(p,.47,.641,.059,steel,T.metal,10)
  m.pole(p,1.1,.504,.037,black,T.metal,10)
  for(const y of [.49,1.075,1.514])m.pole(p,y,.066,.08,teal,T.enamel,10)
  m.pole(p,1.553,.075,.078,black,T.metal,12,.202)
  const bands=[[1.626,.163],[1.731,.336],[1.852,.417],[2.01,.438],[2.153,.396],[2.27,.278],[2.318,.11]]
  for(let i=1;i<bands.length;i++){
    const [base,r]=bands[i-1],[y,top]=bands[i]
    m.pole(p,base,y-base,r,0xc7eeff,T.light,18,top,i===bands.length-1)
    for(let j=0;j<6;j++){
      const a=Math.PI*j/3,x=Math.cos(a),z=Math.sin(a)
      m.beam([x*r,base,z*r],[x*top,y,z*top],.006,0x719299,T.cloth)
    }
  }
  m.pole(p,2.315,.02,.113,teal,T.cloth,12)
}
