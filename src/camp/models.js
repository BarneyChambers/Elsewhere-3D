import {T} from '../mesh.js'
import {defence,wear} from './state.js'

const centre=[0,0],across=[1,0]
const steel=0x47646a,edge=0x9aaea7,brass=0xdba850,wood=0x795335,char=0x352b23
const timber=[0x966441,0xab7850,0x83553b,0x9b6841,0x94623e,0xb78253,0x936039]

// A newly caught drop can wet the base. After that only quarter litres,
// whole damage bands, ignition and shelter changes rebuild a static mesh.
export function campAppearance(g,s){
  if(defence(s))return wear(s)
  if(s.type==='collector')return s.litres>0?Math.max(1,Math.floor(s.litres*4)):0
  if(s.type==='fire'&&!(s.until>g.clock))return 'ash'
  if(s.type==='bedroll'&&g.shelter?.some(site=>site.id===s.id))return 'watch'
}

export function drawCamp(m,s,look){
  if(s.type==='wall'||s.type==='board')barricade(m,s.type==='board',look)
  if(s.type==='snare')mat(m,look)
  if(s.type==='collector')barrel(m,look||0)
  if(s.type==='bedroll')bed(m,look==='watch')
  if(s.type==='coldFire'||s.type==='fire'&&look==='ash')coldFire(m)
}

// The inside of the barrel is open down to its metal floor. Both the
// floating cork and the two external gauges follow the same water line.
function barrel(m,ticks){
  const count=16,height=.094+ticks*.0265
  const point=(i,r,h)=>[Math.cos(i*Math.PI/8)*r,h,Math.sin(i*Math.PI/8)*r]
  m.pole(centre,.013,.069,.355,0x203738,T.metal,count,undefined,'both')
  m.pole(centre,.02,.857,.358,0x2f625e,T.enamel,count,.376,false)
  for(let i=0;i<count;i++){
    const a=point(i,.345,.888),b=point(i+1,.345,.888)
    m.quad(point(i,.333,.081),point(i+1,.333,.081),b,a,0x263738,T.metal,.16,.81)
    m.quad(point(i,.394,.888),a,b,point(i+1,.394,.888),edge,T.metal,.056,.16)
    if(ticks)m.tri([0,height,0],point(i+1,.346,height),point(i,.346,height),0x67bbb9,T.water,.22,.35)
  }
  for(const y of [.046,.405,.844])m.pole(centre,y,.044,y>.8?.394:.381,steel,T.metal,count,undefined,false)
  for(const side of [-1,1]){
    const z=side*.39
    m.box([0,z],.083,.131,.788,.027,0x242f2d,T.metal)
    m.box([-.011,z*1.037],.102,.058,.739,.009,0xdac698,T.enamel)
    if(ticks)m.box([-.011,z*1.057],.099,.054,height-.095,.008,0x51c9ce,T.enamel)
    for(let i=0;i<7;i++)m.box([.032,z*1.049],.193+i*.106,.052,.016,.012,i===6?brass:edge,T.metal)
    m.box([-.011,z*1.073],height-.009,.073,.021,.013,0xfc9e43,T.enamel)
    m.beam([side*.337,.715,-.102],[side*.407,.716,-.102],.028,brass,T.metal,6,.025,'both')
    m.beam([side*.337,.715,.102],[side*.407,.716,.102],.028,brass,T.metal,6,.025,'both')
    m.beam([side*.407,.716,-.102],[side*.407,.716,.102],.021,char,T.metal,7,.021,'both')
  }
  if(ticks){
    m.pole([.187,-.034],height-.009,.036,.052,brass,T.wood,8,undefined,'both')
    m.pole([.187,-.034],height+.027,.016,.046,0xda6126,T.enamel,8,undefined,'both')
  }
  m.beam([.161,.167,.291],[.161,.167,.403],.035,brass,T.metal,7,.028,'both')
  m.pole([.161,.396],.103,.07,.025,brass,T.metal,7,undefined,'both')
  m.box([.161,.375],.196,.106,.015,.031,0xc66a3d,T.enamel)
}

// Split slats still end at both posts. Pale torn fibres and the hanging
// brace are legible from either side of the actual collision surface.
function slat(m,span,z,y,h,d,i,broken){
  const tint=timber[i]
  if(!broken){
    m.box([0,z],y,span,h,d,tint,T.wood,across,true)
    return
  }
  const left=(i%3-1)*.32-.14,right=left+(broken===2?.49:.256)
  for(const [end,sign] of [[left,1],[right,-1]]){
    m.box([(end-sign*span*.5)*.5,z],y,span*.5+sign*end,h,d,tint,T.wood,across,true)
    for(let j=0;j<3;j++){
      const a=y+h*(.15+.34*j),length=j===1?.048:.106
      m.beam([end-sign*.02,a,z],[end+sign*length,a+sign*.026,z],d*.41,0xdca566,T.wood,4,.004)
    }
  }
}

function barricade(m,door,look){
  const failing=look==='failing',worn=failing||look==='worn',iron=look==='braced'
  const count=door?4:7,span=door?1.853:2.305,z=door?.111:0
  for(const x of [-.988,.988])if(!door){
    m.box([x,0],0,.16,1.826,.211,0x543925,T.wood)
    m.box([x,0],.014,.184,.124,.232,steel,T.metal)
    m.box([x,0],1.798,.178,.05,.219,iron?edge:steel,T.metal)
  }
  for(const side of door?[-1,1]:[1]){
    for(let i=0;i<count;i++){
      const y=door?.394+i*.39:.071+i*.236
      const damage=failing&&(i===1||i===3||i===5)?2:worn&&i===count-2?1:0
      slat(m,span-(i%3)*.017,z*side,y,door?.263:.205,door?.044:.108,i,damage)
    }
  }
  for(const side of [-1,1]){
    const a=door?.735:.986,face=side*(door?.143:.104)
    for(const x of [-a,a]){
      if(iron||door)m.box([x,face],door?.351:.125,.098,door?1.516:1.55,.022,iron?steel:wood,iron?T.metal:T.wood,across,true)
      for(let i=0;i<count;i++){
        const y=door?.51+i*.39:.18+i*.236
        m.box([x,face+side*(door||iron?.018:0)],y,.031,.031,.014,iron?brass:edge,T.metal,across,true)
      }
    }
    if(!door){
      const start=[-.91*side,.17,side*.081],end=[.91*side,1.617,side*.081]
      const colour=iron?steel:worn?wood:0x59372a
      m.beam(start,failing?[.021,.554,side*.081]:end,.044,colour,iron?T.metal:T.wood,4,.044,'both')
      if(iron)m.beam([.91*side,.17,side*.087],[-.91*side,1.617,side*.087],.04,steel,T.metal,4,.04,'both')
    }
    if(iron){
      for(const y of door?[.492,1.662]:[.14,1.55]){
        m.box([0,side*(door?.145:.072)],y,span-.12,.083,.032,0x557b7e,T.metal,across,true)
        for(const x of [-.59,0,.59])m.box([x,side*(door?.163:.094)],y+.02,.038,.037,.012,brass,T.metal)
      }
    }else if(worn){
      const x=door?.735:.988,mark=door?.161:.115
      m.box([x,side*mark],1.09,.184,.235,.014,0xffaa32,T.cloth)
      m.box([x,side*(mark+.007)],1.173,.186,.042,.004,char,T.cloth)
    }
  }
}

function mat(m,look){
  const failing=look==='failing',worn=failing||look==='worn',iron=look==='braced'
  for(const z of [-.482,.482])m.box([0,z],.012,1.142,.046,.157,iron?steel:char,T.metal)
  for(let i=0;i<6;i++){
    const x=-.49+i*.196
    if(failing&&i===3){
      for(const end of [-1,1])m.box([x,end*.379],.019,.14,.042,.453,wood,T.wood)
    }else m.box([x,0],.035,.143,.044,1.21,iron?steel:timber[i],iron?T.metal:T.wood)
    for(const end of [-1,1]){
      m.pole([x,.49*end],.079,.015,.031,iron?brass:edge,T.metal,6,undefined,'both')
      if(i===0||i===5)m.box([x,.568*end],.079,.144,.008,.053,0xef9d37,T.enamel)
    }
  }
  for(let i=0;i<5;i++){
    const z=-.33+i*.164,snapped=i===2&&worn||failing&&(i===1||i===4)
    for(let j=0;j<6;j++){
      if(snapped&&j>1&&j<5)continue
      const x=-.55+j*.183,lo=.09,hi=snapped?.105:.145
      m.beam([x,j%2?hi:lo,z],[x+.183,j%2?lo:hi,z],iron?.014:.009,iron?edge:0x919392,T.metal,4)
    }
    if(snapped){
      m.beam([-.19,.09,z],[-.088,.112,z+.061],.012,0xda702f,T.rust,5,.004)
      m.box([-.045,z+.048],.104,.172,.011,.061,0xffac43,T.cloth,[.94,-.341])
    }
  }
  if(iron)for(const x of [-.392,.392])m.box([x,0],.084,.053,.011,1.152,brass,T.metal)
}

function bed(m,watch){
  m.box(centre,.009,1.93,.072,.825,0x4d5641,T.cloth)
  m.box([-.254,0],.079,1.367,.046,.799,0x976842,T.plaid)
  m.box([.68,0],.078,.398,.082,.653,0xcab99a,T.cloth)
  for(const z of [-.373,.373])m.beam([-.922,.094,z],[.402,.094,z],.034,0x765032,T.cloth,6,.034,'both')
  for(const x of [-.794,-.732,.303,.363])m.box([x,0],.125,.03,.01,.733,0xd5b06b,T.cloth)
  for(const z of [-.299,.299])m.box([.683,z],.16,.34,.008,.025,0x836345,T.cloth)
  if(watch){
    const gold=0xe8af53,green=0x395247
    m.box([-.479,.03],.125,.328,.025,.302,gold,T.cloth)
    m.box([-.479,.079],.15,.18,.008,.129,green,T.cloth)
    m.tri([-.609,.16,.036],[-.349,.16,.036],[-.479,.16,-.083],green,T.cloth)
    m.box([-.479,.108],.16,.057,.006,.079,gold,T.cloth)
  }
}

// The old flame mesh is a teepee. Once it goes cold, leave only the
// collapsed timbers, pale coals and irregular stone ring.
function coldFire(m){
  m.pole(centre,.011,.042,.363,0x3c3836,T.gravel,13,undefined,'both')
  for(let i=0;i<11;i++){
    const a=i*Math.PI*2/11,r=.37+.026*Math.cos(i*3)
    m.pole([r*Math.cos(a),r*Math.sin(a)],.006,.091+.018*(i%3),.099,i%2?0x726a63:0x665c55,T.stone,6,.073,'both')
  }
  for(let i=0;i<5;i++){
    const x=Math.cos(i*2.4),z=Math.sin(i*2.4)
    m.beam([x*.266,.08,z*.266],[-x*.186,.109+i*.009,-z*.15],.044,char,T.bark,6,.032,'both')
    m.box([x*.224,z*.224],.115,.065,.018,.051,0xb0a89b,T.gravel,[x,z])
  }
}
