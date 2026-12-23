import {shops,shopLeaf} from './high-street.js'
import {campusDoor} from './arabian-campus-door.js'
import {prayerDoor} from './arabian-prayer-door.js'
import {Batch,T} from '../mesh.js'
import {doorHandle,doorHeight} from '../interaction.js'

const brass=0xd4ae5f,iron=0x313b3e,white=0xeae2ce
const paint={refuge:0xb63f2d,keeper:0x285469,tickets:0x305741,ferry:0x287488,police:0x244570,firehouse:0x9f332d,'post-office':0x813c32,bank:0x27574a,
  chalet:0x86512f,cottage:0x34664a,villa:0x2b7575,townhouse:0x793936,
  'seed-bank':0x365d46,'wind-power':0x2a5573,'solar-power':0x3a5057,'weather-station':0x316989,sawmill:0x975d32,
  'air-cargo':0x265478,motel:0x2c726c,'service-station':0xb2352e}

// Width belongs to the interactive opening, including both hand poses.
// Cache these leaves by design and width so a door can open from either side.
export function venueDoor(id,w){
  if(id==='ar-school'||id==='ar-hospital')return campusDoor(id,w)
  if(id==='friday'||id==='square-minaret')return prayerDoor(id,w)
  const m=new Batch(),u=[1,0],q=(x,z)=>[x,z],c=w*.5,d=paint[id]??shops.find(v=>v.id===id)?.trim
  const f={a:[0,0],u,out:[0,1],w,y:0}
  function box(x,z,y,width,h,b,col,t=T.metal){
    m.box(q(x,z),y,width,h,b,col,t,u,true)
  }
  box(c,0,.008,w,doorHeight-.018,.081,d)
  for(const s of [-1,1]){
    const z=s*.053
    function rail(x,h,X,H,r,col){
      m.beam([x,h,z*1.35],[X,H,z*1.35],r,col,T.brass,5)
    }
    for(const a of [.069,w-.069])box(a,z,.012,.091,2.31,.032,iron)
    if(!paint[id])shopLeaf(id,box,c,z,w,m)
    else if(id==='keeper'||id==='refuge'){
      const red=id==='refuge'
      for(let j=0;j<6;j++)box(c+(j-2.5)*.185,z,.119,.171,1.112,.035,red?0x994629:d,T.woodwork)
      for(const y of [.196,1.148])box(c,z*1.29,y,w-.27,.081,.02,iron,T.metal)
      const porthole=(r,Z,col,t)=>m.beam([c,1.69,z*.7],[c,1.69,z*Z],r,col,t,16,r,true)
      porthole(.361,1.13,brass,T.brass)
      porthole(.294,1.34,0x73949f,T.frosted)
      if(red){
        box(c,z*1.49,1.514,.102,.351,.017,white,T.mark)
        box(c,z*1.49,1.644,.351,.102,.017,white,T.mark)
      }
    }else if(id==='ferry'||id==='tickets'){
      const ticket=id==='tickets'
      box(c,z,.077,w-.198,.211,.032,ticket?brass:iron,T.metal)
      box(c,z,.349,w-.378,1.766,.03,0x9fb6b4,T.frosted)
      for(let i=0;i<(ticket?3:2);i++)box(c,z*1.273,.676+i*(ticket?.541:.928),w-.321,.065,.022,ticket?d:white)
      if(ticket)box(c,z*1.29,.341,.049,1.803,.02,d)
    }else if(id==='motel'||id==='air-cargo'||id==='service-station'){
      const cargo=id==='air-cargo',shop=id==='service-station'
      box(c,z,.116,w-.247,.221,.036,iron,T.treadPlate)
      box(c,z,1.286,w-.524,.766,.036,0x97aeb1,T.frosted)
      if(shop){
        box(c,z,.462,w-.524,.554,.036,0x97aeb1,T.frosted)
        box(c,z*1.26,1.068,w-.451,.078,.021,0xe5b32c,T.mark)
      }else{
        for(let j=0;j<5;j++)box(c,z,.454+j*.116,w-.376,.053,.039,cargo?iron:white,T.enamel)
        box(c,z*1.298,1.247,.044,.858,.019,cargo?iron:white,T.enamel)
      }
    }else if(id==='wind-power'||id==='solar-power'){
      box(c,z,.196,w-.316,.587,.031,iron,T.louver)
      for(const h of [.876,1.967])box(c,z,h,w-.172,.063,.038,0xebae35,T.mark)
      if(id==='solar-power'){
        for(let j=0;j<3;j++)box(c,z,1.374+j*.158,.731,.116,.034,0x7399aa,T.frosted)
      }else{
        rail(c+.113,1.877,c-.167,1.546,.049,brass)
        rail(c-.167,1.546,c+.161,1.546,.049,brass)
        rail(c+.161,1.546,c-.125,1.233,.049,brass)
      }
    }else if(id==='seed-bank'||id==='weather-station'){
      box(c,z,.232,w-.263,.736,.029,white,T.treadPlate)
      const slots=id==='seed-bank'?2:1
      for(let j=0;j<slots;j++)box(c+(j-.5*(slots-1))*.461,z,1.276,slots===2?.361:.794,.744,.028,0xa5c0c3,T.frosted)
      if(slots===1)box(c,z*1.316,1.621,.824,.041,.024,white,T.enamel)
    }else if(id==='sawmill'){
      box(c,z,.037,w-.092,2.264,.026,d,T.boards)
      for(const h of [.126,1.113,2.117])box(c,z*1.287,h,w-.17,.119,.027,iron,T.metal)
      rail(.148,.194,w-.167,1.105,.052,white)
      rail(.148,1.19,w-.167,2.14,.052,white)
    }else if(id==='chalet'||id==='cottage'){
      for(let j=0;j<7;j++)box(w*(j+.5)/7,z,.02,w/7-.012,2.311,.021,d,T.woodwork)
      for(const h of [.147,.935,2.165])box(c,z*1.21,h,w-.12,.089,.022,iron)
      if(id==='chalet'){
        for(const side of [-1,1]){
          rail(c,.197,c+side*.527,.923,.038,white)
          rail(c+side*.527,1.067,c,1.925,.038,white)
        }
      }else{
        box(c,z*1.216,1.341,.718,.693,.029,0x95afa3,T.frosted)
        box(c,z*1.406,1.323,.047,.741,.018,white,T.woodwork)
        box(c,z*1.406,1.658,.764,.052,.018,white,T.woodwork)
      }
    }else if(id==='townhouse'||id==='villa'){
      for(const a of [-1,1]){
        const x=c+a*w*.174
        box(x,z,.166,.393,.633,.031,id==='villa'?0xb2d0bf:0x5e2822,T.woodwork)
        box(x,z,1.347,.411,.697,.031,id==='villa'?0xb0d8d0:0xb9b395,T.frosted)
        if(id==='villa')for(const h of [1.474,1.714,1.877])box(x,z*1.35,h,.416,.038,.018,white,T.woodwork)
      }
      if(id==='townhouse')box(c,z*1.25,1.043,.537,.111,.019,brass,T.brass)
      else for(let j=0;j<7;j++)box(c+(j-3)*.149,z*1.146,.958,.094,.096,.019,brass,T.brass)
    }else if(id==='bank'){
      box(c,z,.382,w-.421,1.634,.019,iron,T.frosted)
      for(let i=0;i<7;i++){
        const a=c+(i-3)*.207
        box(a,z*1.211,.347,.031,1.738,.022,brass,T.brass)
      }
      for(const h of [.293,.771,1.91,2.039])box(c,z*1.32,h,w-.331,.049,.027,brass,T.brass)
      for(const side of [-1,1])rail(c,1.89,c+side*.587,1.267,.033,brass)
      box(c,z,.04,w-.262,.143,.044,brass,T.brass)
    }else if(id==='police'){
      box(c,z,.698,w-.607,1.339,.021,0x779098,T.partitionGlass)
      for(let i=0;i<8;i++)for(let j=0;j<2;j++)
        box(c+(i-3.5)*.153,z*1.31,1.315+j*.146,.153,.146,.022,(i+j)%2?0xf3cb35:d,T.enamel)
      box(c,z,.121,w-.262,.244,.033,iron,T.treadPlate)
    }else if(id==='firehouse'){
      for(let i=0;i<7;i++)box(c,z,.067+i*.19,w-.253,.026,.032,iron)
      for(let i=-1;i<=1;i++)box(c+i*.468,z,1.329,.423,.709,.028,0x92a7ae,T.frosted)
      for(const a of [.193,.432])box(c,z*1.282,a,w-.228,.116,.023,0xf1c02e,T.mark)
      box(c,z,2.111,w-.234,.096,.026,white,T.enamel)
    }else{
      for(const side of [-1,1]){
        const a=c+side*w*.19
        box(a,z,.279,w*.326,.466,.026,0x653626,T.woodwork)
        box(a,z,1.387,w*.334,.683,.026,0xb6b79d,T.frosted)
        box(a,z*1.324,1.382,.054,.704,.025,white,T.woodwork)
      }
      box(c,z,.946,w*.487,.211,.034,brass,T.brass)
      box(c,z*1.321,.998,w*.439,.107,.019,iron,T.dark)
      box(c,z,2.139,w-.259,.067,.032,white,T.woodwork)
    }
    const {p:[x,Z],y}=doorHandle(f,0,s)
    box(x,z*1.182,y-.161,.111,.286,.037,iron,T.metal)
    m.beam([x+.044,y,z],[x+.044,y,Z],.025,brass,T.brass,7,.025,true)
    m.beam([x+.061,y,Z],[x-.123,y,Z],.027,brass,T.brass,7,.027,true)
  }
  return m.bake()
}
