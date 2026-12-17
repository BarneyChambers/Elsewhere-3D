import {joint,M,signs,black,iron,ivory,chrome,white,steel,rubber,delta,lerp3} from '../coach/mesh.js'
import {TAU} from '../geo.js'
import {band,strut,tube,bolt,carbon,ringAt} from './parts.js'
import {footPoint} from './rig.js'

function chainRing(m,p,centre,r,z){
  const {pedal}=p,n=m.fine?26:12
  const pt=(i,rad,d=0)=>ringAt(centre,rad,i,n,z+d)
  for(let i=0;i<n;i++){
    m.quad(pt(i,r),pt(i+1,r),pt(i+1,r*.77),pt(i,r*.77),iron,M.steel)
    if(m.fine){
      m.quad(pt(i,r,-.004),pt(i+1,r,-.004),pt(i+1,r,.004),pt(i,r,.004),steel,M.steel)
      m.quad(pt(i,r),pt(i+.41,r),pt(i+.41,r+.004),pt(i,r+.004),chrome,M.chrome)
    }
  }
  for(let j=0;j<5;j++){
    const i=j*n/5
    m.quad(pt(i-2,r*.18),pt(i+2,r*.18),pt(i+.39,r*.81),pt(i-.39,r*.81),steel,M.steel)
    if(m.fine)m.disk(pt(i,r*.854,.001),.0047,chrome,M.chrome,6,2)
  }
  band(m,centre[0],centre[1],z,.024,.026,pedal?iron:steel,M.chrome)
}
export function drive(m,p){
  const {crank:c,crankLength:r,pegZ,hubRear:h,kit,form,pedal,seatX,rr}=p
  const [x,y]=c
  if(m.near&&!p.electric&&p.unit!=='swing'){
    const z=pedal?Math.max(.067,p.width/2+.015):-(p.width/2+.028)
    const small=pedal?.039:.09,large=pedal?p.bmx?.061:.097:.051
    const b=pedal?c:[x+.018,y+.049,0]
    const back=delta(h,0,0,z)
    m.move(joint.rear,...h,()=>{
      band(m,...back,small,.017,iron,M.steel)
      if(m.fine&&pedal&&p.gears>1)for(let j=1;j<=4;j++)band(m,h[0],h[1],z-.006*j,small+.006*j,.005,steel,M.steel)
    })
    for(const s of signs){
      const a=delta(h,0,small*s,z),end=delta(b,0,large*s,z)
      const offset=pedal&&s<0&&p.gears>1?[delta(h,-.043,-.147,z),delta(h,.025,-.122,z)]:[]
      tube(m,[a,...offset,end],pedal?.004:.009,iron,M.steel,4)
      if(m.fine){
        for(const pt of offset)band(m,...pt,.021,.012,iron)
        if(offset.length)strut(m,back,offset[0],.009,carbon)
        for(let j=1;j<24;j+=2){
          const start=offset.at(-1)??a
          strut(m,lerp3(start,end,j/24),lerp3(start,end,(j+.65)/24),pedal?.0047:.0097,steel)
        }
      }
    }
    if(!pedal)band(m,b[0],b[1],z,large,.026,iron,M.steel)
  }
  if(pedal){
    m.move(joint.crank,...c,()=>{
      if(m.near)chainRing(m,p,c,p.bmx?.061:.097,Math.max(.067,p.width/2+.015))
      band(m,x,y,0,.018,2*pegZ-.056,steel,M.steel)
      for(const side of signs){
        const z=side*(pegZ-.043)
        strut(m,[x,y,z],[x+side*r,y,z],.015,kit.hardware,M.steel,.011)
        band(m,x+side*r,y,z,.013,.036,chrome,M.chrome)
        if(m.fine)band(m,x,y,z+side*.009,.014,.021,carbon)
      }
    })
    for(const side of signs){
      const pt=footPoint(p,side,0)
      m.move(joint.pedal,...pt,()=>{
        m.box(...pt,.082,.022,.091,rubber,M.rubber)
        if(m.near){
          m.box(...delta(pt,0,0,side*.046),.063,.012,.003,0xe4972d,M.reflector)
          for(const j of signs)m.box(...delta(pt,j*.032,.012),.014,.006,.086,steel)
        }
      })
    }
  }else{
    for(const s of signs){
      const end=[x,y,s*pegZ]
      if(p.step||p.cruiser){
        m.block(x,y,s*pegZ,p.step?.268:.183,.024,.119,.027,rubber,M.rubber)
        m.box(x,y-.017,s*pegZ,.161,.011,.104,chrome,M.chrome)
      }
      strut(m,[x,y,0],end,.015,iron)
      band(m,...end,.02,.098,rubber,M.rubber)
      if(m.fine){
        const a=[x+.119,y+.036,s*(pegZ-.012)]
        strut(m,delta(end,.008,0,-.047*s),a,.008,steel,M.chrome)
        band(m,...a,.012,.052,iron)
      }
    }
  }
  if(!p.sidecar&&m.near){
    const point=[x-.137,y-.003,-(pedal?.033:.085)]
    const foot=[x-.274,.019,-(pedal?.216:.284)]
    m.move(joint.stand,...point,()=>{
      strut(m,point,foot,pedal?.009:.014,iron)
      m.box(...foot,.062,.018,.031,black)
      if(!pedal&&m.fine)strut(m,delta(point,.059,.01),lerp3(point,foot,.57),.006,steel)
    })
  }
}
