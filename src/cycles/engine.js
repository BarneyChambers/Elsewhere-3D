import {M,black,iron,chrome,steel,white,signs,delta,lerp3} from '../coach/mesh.js'
import {band,tube,strut,hollow,alloy,carbon,bolt,ringAt} from './parts.js'

// A cylinder bank is built from a bore, cooling fins, head and pushrods.
// End points are also the start of the individual exhaust headers.
function cylinder(m,p,foot,top,width){
  const flat=p.unit==='flat',hue=p.has('army')?0x56594b:carbon
  strut(m,foot,top,width,hue,M.steel,width*1.1)
  if(!m.near)return
  const n=m.fine?7:3
  for(let j=0;j<n;j++){
    const a=.2+j*.568/n
    strut(m,lerp3(foot,top,a),lerp3(foot,top,a+.023),width*1.167,alloy,M.chrome)
  }
  const r=width*1.173
  m.beam(lerp3(foot,top,.796),top,r*.971,p.kit.hardware,M.chrome,m.fine?9:6,r)
  if(!m.fine)return
  for(const side of signs){
    const pt=k=>flat?delta(lerp3(foot,top,k),width*.46,width*.88*side):delta(lerp3(foot,top,k),-.058,0,width*.889*side)
    strut(m,pt(.077),pt(.864),.007,chrome,M.chrome)
  }
  if(!flat)tube(m,[delta(top,-.052,-.024),delta(top,-.087,.009),delta(foot,-.062,.143)],.006,black,M.rubber,4)
}

function exhaust(m,p,ports,x,y){
  const {kit,rear,seat,width,old,offroad,cruiser,has}=p
  const high=kit.exhaust==='High',twin=kit.exhaust==='Twin',short=kit.exhaust==='Short'
  const count=ports.length
  const solo=offroad||old||p.form==='cub'
  const pipeR=solo?.019:count>2?.018:.022
  const steelPipe=p.vintage?chrome:kit.pipes
  const depth=Math.max(width*.5+.079,solo?.147:.189)
  if(m.near)for(const [j,port] of ports.entries()){
    const s=twin&&j%2?-1:1,z=depth*s
    const low=y-.116+(j%2)*.031
    const neck=port[0]+(p.unit==='vee'&&j===0?-.079:.061)
    const path=[port,[neck,port[1]-.018,port[2]+s*.031],
      [neck+.027,port[1]-.068,port[2]+s*.047],[neck+.03,low+.047,z*.751],[neck-.031,low,z],
      [x-.038,low,z],[x-.174,y-.107,z]]
    tube(m,path,pipeR,steelPipe,M.chrome)
  }
  for(const s of twin&&!has('slash')?signs:[1]){
    const z=depth*s
    const start=[x-.169,y-.107,z]
    const tipX=short?rear+.214:rear-(cruiser?.216:.056)
    const tipY=high?seat-.023:short?y+.123:cruiser?y-.031:y+.206
    const tip=[tipX,tipY,z],neck=lerp3(start,tip,short?.181:high?.679:.448)
    tube(m,[start,lerp3(start,neck,.375),neck],pipeR*1.408,steelPipe,M.chrome)
    const wide=solo?.044:p.sport?.069:.051
    const can=kit.can===0?0x353638:kit.can===1?kit.hardware:alloy
    hollow(m,neck,tip,wide*.864,wide,can,can===0x353638?M.steel:M.chrome)
    if(m.fine){
      for(const t of [.119,.815])strut(m,lerp3(neck,tip,t),lerp3(neck,tip,t+.059),wide*(.922+t*.136),chrome,M.chrome)
      strut(m,lerp3(neck,tip,.577),[neck[0],Math.min(seat-.041,tipY+.199),z*.7],.009,iron)
    }
    if(twin&&has('slash')){
      const b=delta(tip,.041,.108)
      tube(m,[[x+.077,y+.037,z],[x-.04,y,z],delta(neck,0,.095)],pipeR,steelPipe,M.chrome)
      hollow(m,delta(neck,0,.095),b,.04,.049,chrome,M.chrome)
    }
  }
}

export function engine(m,p){
  const {unit,kit,crank,seat,seatX,hubRear,has,offroad}=p
  const narrow=p.form==='cub'||has('mini')||has('pioneer')
  const x=seatX+(p.step&&p.electric?-.176:p.cruiser?.289:p.old?.174:.188)
  const y=p.old?.326:offroad?Math.max(.337,seat-.497):p.step?.298:Math.max(.318,seat-.472)
  const h=seat-.108,z=narrow?.081:p.old?.096:.142
  if(p.electric){
    const base=Math.max(.177,y-.159)
    m.block(x,(h+base)*.5,0,p.step?.238:.371,h-base,.301,.049,carbon,M.steel)
    for(const s of signs){
      m.block(x,(h+base)*.5,.154*s,.29,h-base-.089,.027,.012,iron,M.steel)
      if(m.near){
        for(let j=0;j<7;j++)m.box(x-.091+.031*j,(h+base)*.5,s*.176,.011,h-base-.15,.018,steel,M.steel)
        m.box(x,h-.07,s*.176,.232,.027,.022,0x82deda,M.reflector)
        band(m,...delta(hubRear,0,0,s*.069),.117,.035,iron,M.steel)
      }
    }
    return
  }
  if(unit==='swing'){
    band(m,...delta(hubRear,.164,.034,.081),.13,.189,iron,M.steel)
    const a=delta(hubRear,.346,.021,.133)
    strut(m,delta(hubRear,0,0,.116),a,.083,0x656866)
    band(m,...a,.095,.055,steel)
    hollow(m,delta(hubRear,.154,-.007,.174),delta(hubRear,-.18,.094,.174),.045,.055,iron,M.steel)
    return
  }
  const r=narrow?.089:.129
  m.block(x-.038,y,0,r*2.227,r*1.608,z*1.799,.036,iron,M.steel)
  band(m,x-.072,y,0,r*.876,z*1.981,0x545657)
  band(m,x+.038,y+.019,0,r,z*2.12,0x474849)
  const ports=[]
  const bank=(a,b,w,dir)=>{
    cylinder(m,p,a,b,w)
    ports.push(delta(lerp3(a,b,.784),dir*w,0,0))
  }
  if(unit==='vee'){
    const height=Math.max(y+.209,Math.min(seat-.017,y+.366))
    for(const s of signs)bank([x,y+.062,.031*s],[x+s*.155,height,.039*s],.088,s)
    if(m.near){
      band(m,x,y+.214,.147,.081,.046,p.vintage?0xd6ac66:chrome,M.chrome,14)
      band(m,x,y+.214,.172,.061,.017,carbon,M.grille,14)
      band(m,x,y+.214,.184,.023,.011,chrome,M.chrome,9)
    }
  }else if(unit==='flat'){
    for(const s of signs)bank([x+.061,y+.116,.093*s],[x+.055,y+.173,.336*s],.089,1)
  }else{
    const n=unit==='four'?4:unit==='twin'?2:1
    const top=Math.max(y+.146,Math.min(y+.334,seat-.068))
    for(let i=0;i<n;i++){
      const d=(i-(n-1)/2)*(n===4?.079:.125)
      bank([x+.052,y+.048,d],[x+(narrow?.133:.126),top,d],n===4?.044:n===2?.063:.083,1)
    }
  }
  if(m.near){
    if(p.cruiser||p.old||p.form==='classic'){
      const top=[x+.084,seat-.04,0]
      tube(m,[[x-.139,y,0],[x-.171,y+.103,0],[x-.092,y+.238,0],top],.023,kit.hardware,M.chrome)
      if(m.fine)for(const side of signs)tube(m,[[x-.139,y+.034,.103*side],[x-.139,y+.121,.116*side],
        [x-.077,y+.174,.123*side],[x-.119,seat-.077,.079*side]],.007,p.vintage?0x6b432e:black,M.steel,5)
    }
    for(const s of signs){
      const pt=[x+(s===1?.029:-.068),y+.003,s*z*1.096]
      const face=s>0&&p.unit==='vee'?chrome:kit.hardware
      band(m,...pt,r*.794,.039,face,M.chrome,13)
      band(m,...delta(pt,0,0,.021*s),r*.574,.017,carbon,M.steel)
      if(m.fine){
        for(let i=0;i<6;i++)band(m,...ringAt(pt,r*.697,i,6,.028*s),.0055,.012,bolt,M.chrome,5)
        band(m,...delta(pt,0,0,s*.034),r*.263,.009,face,M.chrome)
      }
    }
  }
  exhaust(m,p,ports,x,y)
  if(!p.old&&!p.step&&m.near&&(p.sport||p.form==='road'||offroad||p.form==='tour')){
    const r=x+.206,h=y+.194
    m.block(r,h,0,.048,.211,.289,.012,carbon,M.grille)
    if(m.fine)for(let j=0;j<8;j++)m.box(r+.024,h-.083+j*.023,0,.008,.007,.277,iron)
  }
}
