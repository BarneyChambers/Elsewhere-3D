import {M,joint,signs,white,iron,chrome,ivory,steel,black,rubber,sweep} from './mesh.js'
import {head,inset,plate} from './face.js'
import {screen,window} from './glass.js'
import {steering} from '../cabin.js'

const red=0xab2522,amber=0xec942d

// An open cab and a chassis built around asymmetric wheel diameters.
// Centre the seat and column on one-seat machines. The cart has a bench.
export function operatorSeat(m,p,bench=false){
  const [x,y,z]=p.hip
  const width=bench?p.w*1.658:.509
  const c=bench?0xcba87c:0x303337
  m.block(x+.069,y-.154,0,.491,.133,width,.046,c,M.fabric)
  m.bar([x-.164,y-.127,0],[x-.252,y+.399,0],.128,width*.98,c,M.fabric)
  if(!m.near)return
  for(const s of signs){
    m.bar([x-.158,y-.166,s*width*.38],[x-.27,y+.393,s*width*.38],.039,.041,iron,M.steel)
    m.box(x+.063,y-.095,s*width*.484,.396,.12,.041,c,M.fabric)
  }
  m.beam([x+.554,y+.26,z],[x+.62,y-.224,z],.042,iron,M.steel)
  const ranges=[]
  steering(m.solid,ranges,p.hip,p.model)
  for(const [a,b,u,v,t] of ranges)m.pivots.push([a,b,0,0,u,v,t-4,joint.rim])
}
function amberBeacon(m,x,y,z){
  m.beam([x,y-.059,z],[x,y+.046,z],.093,iron,M.steel,9)
  m.beam([x,y+.046,z],[x,y+.18,z],.082,amber,M.amber,11,.059)
}
function operatorCage(m,p,base,col=iron,t=M.steel){
  const {rear,crown,front,top,roofW,design}=p
  const beam=design.index===2?.077:.055
  for(const s of signs){
    const z=s*roofW
    m.bar([rear,base,z],[rear,top,z],beam,beam,col,t)
    m.bar([front,base,z],[crown,top,z],beam,beam,col,t)
    m.box((rear+crown)/2,top,z,crown-rear+.074,beam,beam,col,t)
    if(!p.open){
      const a=[rear+.025,base+.026,z],b=[front-.031,base+.026,z]
      const c=[crown-.03,top-.027,z],d=[rear+.024,top-.027,z]
      m.move(joint.door,front,0,z,()=>{
        m.quad(a,b,[b[0],p.sill,z],[a[0],p.sill,z],white,M.paint)
        window(m,[a[0],p.sill,z],[b[0],p.sill,z],c,d,{normal:[0,0,s],trim:iron,rail:M.steel})
        m.box(rear+.214,p.sill-.087,z+s*.026,.153,.036,.042,black,M.rubber)
      })
    }
  }
  if(!p.open){
    screen(m,p)
    const w=roofW-.029
    window(m,[rear,p.sill,-w],[rear,p.sill,w],[rear,top,w],[rear,top,-w],{normal:[-1,0,0]})
  }
}
export function cart(m,p){
  const {F,R,w,floor,hip,front,roofW,design,top,rear,axles,hub}=p
  const i=design.index,z=w-.063
  const base=floor+.113,end=F-.037
  m.block(.013,base,0,p.L-.323,.119,w*1.917,.079,rubber,M.tread)
  m.block(hip[0]-.086,hip[1]-.199,0,.724,.157,z*2,.061,white,M.paint)
  m.block(R+.331,.417,0,.623,.366,z*2,.084,white,M.paint)
  m.block(0,.157,0,F-R-.352,.136,w*1.434,.086,iron,M.steel)
  const fairing=(x,y,d)=>[[x,.334,-d],[x,y-.076,-d],[x,y,-d+.098],[x,y,d-.098],[x,y-.076,d],[x,.334,d]]
  const rows=[fairing(front-.096,.863,z),fairing(front+.103,.808,z+.023),fairing(end,.581,z-.071)]
  sweep(m,rows,white,M.paint,true)
  m.fan(rows[0],0x3a3731,M.fabric);m.fan(rows[2],white,M.paint)
  m.block(end-.008,.346,0,.166,.103,w*2,.065,rubber,M.rubber)
  for(const s of signs){
    const side=s*(z-.137)
    inset(m,end+.014,.481,side,.217,.111,M.head,ivory,iron)
    inset(m,R+.007,.461,side,.153,.088,M.tail,red,iron)
    m.bar([hip[0]-.207,.497,z*s],[hip[0]+.21,.496,z*s],.044,.047,rubber,M.rubber)
    m.bar([hip[0]-.202,.374,z*s],[hip[0]-.201,.497,z*s],.041,.041,rubber,M.rubber)
    for(const a of axles)m.beam([a,hub,0],[a,hub,s*p.track],.057,rubber,M.steel)
  }
  operatorSeat(m,p,true)
  operatorCage(m,p,base)
  if(p.open&&i!==2)screen(m,p)
  const lo=i===3?R+.021:rear-.211
  m.block((lo+front)/2,top+.036,0,front-lo+.128,.098,roofW*2+.114,.087,i===2?iron:ivory,i===2?M.steel:M.matte,.034)
  m.block(R+.222,.591,0,.509,.117,w*1.846,.034,iron,M.tread)
  if(i===2){
    for(const s of signs)m.box(R+.226,.743,z*s,.486,.244,.063,white,M.paint)
    m.box(R+.025,.737,0,.071,.251,z*2,white,M.paint)
    amberBeacon(m,rear,top+.097,0)
  }else{
    for(const s of signs){
      const z=s*.232
      m.beam([R+.191,.593,z],[R+.154,1.03,z],.137,s>0?0x734334:0x384946,M.fabric,9,.168)
      m.beam([R+.176,.859,z],[R+.171,.92,z],.169,rubber,M.rubber,9)
      if(m.near)for(let j=-1;j<=1;j++){
        const x=R+.126+j*.058
        m.beam([x,.992,z],[x-.049,1.236+.081*j,z+.066*j],.011,chrome,M.chrome)
        m.box(x-.054,1.262+.081*j,z+.066*j,.045,.062,.091,iron,M.steel)
      }
    }
  }
  plate(m,p,R-.041,.353)
}
function farm(m,p,base){
  const {F,R,w,hip,roof,top,front,rear,axles,rearRadius,track,hub,tyreWidth}=p
  const [a,b]=axles,z=track,x=(front+F)*.5,len=F-front
  const h=hip[1]+.166
  m.block(x-.036,h-.303,0,len+.097,.632,.936,.117,white,M.paint,.071)
  m.block(x-.078,h-.612,0,len-.164,.329,.699,.053,iron,M.steel)
  m.block(x,h+.011,0,len-.232,.081,.439,.044,0xe3e3e3,M.paint)
  inset(m,F+.022,h-.297,0,.739,.42,M.grille,black,iron,.067,.033,.041)
  for(let j=0;j<6;j++)m.box(F+.057,h-.451+j*.061,0,.016,.013,.664,steel,M.steel)
  m.block(F-.051,.537,0,.312,.274,1.113,.037,iron,M.steel)
  if(m.near)for(let j=-4;j<=4;j++)m.box(F+.102,.537,j*.104,.051,.262,.039,rubber,M.rubber)
  m.beam([x-.321,h-.041,-.349],[x-.321,roof+.134,-.349],.058,rubber,M.steel,10)
  m.beam([x-.321,h,-.349],[x-.321,roof-.167,-.349],.086,iron,M.steel,9)
  m.beam([x-.321,roof+.124,-.349],[x-.379,roof+.228,-.349],.057,rubber,M.steel,8)
  for(const s of signs){
    const d=s*(z+.013)
    const r=rearRadius+.067,cx=rearRadius+.012
    const edge=(a,t,k)=>[axles[0]+Math.cos(a)*t,cx+Math.sin(a)*t,d+s*k]
    const width=tyreWidth*.804
    for(let j=0;j<10;j++){
      const row=angle=>[edge(angle,r,-width),edge(angle,r+.057,-width),edge(angle,r+.057,width),edge(angle,r,width)]
      sweep(m,[row(.482+j*.229),row(.482+(j+1)*.229)],white,M.paint,true)
    }
    const h0=cx+r
    m.block(a-.176,h0+.069,d,.447,.062,width*1.906,.024,white,M.paint)
    head(m,a-.381,h0+.137,d,.062,M.tail,red,iron)
    head(m,F+.026,h-.081,s*.387,.099,M.head,ivory,chrome)
    m.beam([a,cx,0],[a,cx,d],.12,iron,M.steel,8)
    m.beam([b,hub,0],[b,hub,s*track],.064,iron,M.steel,8)
    m.bar([front-.079,base-.312,s*.63],[front-.247,base+.043,s*.63],.05,.057,iron,M.steel)
    for(let j=0;j<2;j++)m.box(front-.196,base-.348+j*.165,s*.658,.351,.044,.281,iron,M.tread)
    if(m.near){
      for(let j=0;j<6;j++)m.box(x+.186+j*.07,h-.249,s*.477,.032,.277,.028,black,M.grille)
      m.beam([front+.149,h-.479,s*.377],[F-.352,h-.479,s*.386],.038,steel,M.steel)
      m.beam([a,base-.068,s*.167],[R+.072,base-.231,s*.288],.034,iron,M.steel)
    }
  }
  m.box(R+.052,base-.238,0,.119,.091,.713,iron,M.steel)
  if(p.design.index===0){
    for(const s of signs)m.box(rear,top-.424,s*.516,.067,.982,.065,iron,M.steel)
    m.box(rear,top+.031,0,.071,.053,1.088,iron,M.steel)
  }else{
    operatorCage(m,p,base)
    m.block((front+rear)/2,roof-.024,0,front-rear+.299,.159,p.roofW*2+.171,.109,ivory,M.matte,.041)
    amberBeacon(m,rear+.016,roof+.063,-w*.517)
    for(const s of signs)head(m,front+.074,roof-.047,s*p.roofW*.818,.067,M.head,ivory,iron,.147)
  }
  plate(m,p,R+.043,base-.224)
}
function forklift(m,p,base){
  const {R,F,roofW,top,front,hip,cargoTop:h,rear,w,axles}=p
  const mast=front+.318,z=roofW,lo=R+.029
  m.block((lo+front)/2,.464,0,front-lo,.501,w*1.832,.126,white,M.paint,.111)
  m.block(R+.461,.661,0,.881,.528,1.852*w,.179,white,M.paint,.091)
  m.block(R+.366,.728,0,.731,.255,1.78*w,.087,0x373a3b,M.steel)
  m.box(hip[0],base-.062,0,1.002,.166,z*2,iron,M.tread)
  m.box(mast-.166,.378,0,.427,.34,w*.987,iron,M.steel)
  operatorCage(m,p,base-.194,rubber,M.steel)
  for(let j=-3;j<=3;j++)m.box((rear+p.crown)/2,top+.021,z*j*.284,p.crown-rear,.057,.041,rubber,M.steel)
  if(p.design.index===1)m.box((rear+front)/2,top+.054,0,front-rear,.054,2*z,white,M.paint)
  for(const u of [rear,p.crown])m.box(u,top+.022,0,.07,.063,z*2,rubber,M.steel)
  amberBeacon(m,rear,top+.084,-z*.667)
  const lift=base*.169+.018
  for(const s of signs){
    const d=s*.418
    m.box(mast,h*.5+.104,d,.164,h-.151,.104,iron,M.steel)
    m.box(mast+.084,h*.5+.123,d,.083,h-.221,.069,steel,M.steel)
    m.beam([mast-.092,.361,d*.593],[mast-.092,h-.307,d*.593],.042,chrome,M.chrome,7)
    m.beam([front-.36,base-.233,d],[mast-.069,h*.471,d],.047,iron,M.steel,7)
    m.box(mast+.161,lift+.486,s*.284,.076,.963,.124,rubber,M.steel)
    const row=(x,height)=>[[x,lift-height,d*.679-.079],[x,lift,d*.679-.079],[x,lift,d*.679+.079],[x,lift-height,d*.679+.079]]
    const tip=row(F-.012,.016)
    sweep(m,[row(mast+.116,.077),row(F-.277,.077),tip],iron,M.steel,true)
    m.quad(...tip,steel,M.steel)
    head(m,p.crown+.034,top-.089,z*s,.077,M.head,ivory,iron)
    m.box(R+.019,.565,s*.456,.029,.088,.177,red,M.tail)
    m.box((rear+front)/2,base-.188,z*s,.732,.068,.181,iron,M.tread)
    if(m.near){
      m.sideText(R+.402,.731,s*w*.899,.365,.143,40+p.motto,ivory)
      for(let j=0;j<5;j++)m.box(R+.191+j*.081,.493,s*w*.92,.036,.127,.023,rubber,M.grille)
    }
  }
  for(const y of [.287,h-.086,lift+.961])m.box(mast,y,0,.139,.094,.921,iron,M.steel)
  for(let j=-3;j<=3;j++)m.box(mast+.098,lift+.522,.094*j,.05,.766,.029,iron,M.steel)
  for(const x of axles)m.box(x,x<0?.223:.288,0,.112,.099,w*1.591,iron,M.steel)
  m.beam([rear-.228,1.017,-w*.611],[rear-.228,1.017,w*.611],.159,steel,M.steel,10)
  for(const s of signs)m.beam([rear-.228,1.017,s*w*.417],[rear-.228,1.017,s*w*.478],.165,iron,M.steel,10)
}
export function machine(m,p){
  const {hip,R,F}=p
  const base=hip[1]-.343
  const end=p.key==='farm'?F-.107:p.front
  m.block((R+end)*.5,base-.125,0,end-R,.262,p.roofW*1.397,.06,iron,M.steel)
  m.block(hip[0],base-.02,0,1.169,.096,p.roofW*2,.034,iron,M.tread)
  m.block(hip[0],base+.092,0,.538,.206,.398,.046,iron,M.steel)
  if(p.key==='farm')farm(m,p,base)
  else forklift(m,p,base)
  if(m.near)operatorSeat(m,p)
}
