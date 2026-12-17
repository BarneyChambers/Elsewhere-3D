import {joint,M,white,black,rubber,iron,chrome,steel,signs,delta,lerp3} from '../coach/mesh.js'
import {strut,tube,arch,band,carbon,bolt,burgundy} from './parts.js'
import {signals,racePlate,headlight} from './steering.js'

export function rearGuard(m,p){
  const {kit,hubRear,rear,rr,width,has,seat:y,seatX:x,pedal}=p
  const extra=pedal?.024:.038
  if(kit.guard!=='Bare'){
    const skirt=has('skirt')
    const long=kit.guard==='Full length'
    const w=width*.572+(pedal?.007:.019)
    const rad=rr+extra
    const start=long?-1.566:p.cruiser||p.old?-.933:-.627
    arch(m,p,hubRear,rad,w,start,long?1.352:.97,skirt?.146:pedal?.011:.029,white,p.sport?M.secondary:M.paint)
    if(m.near)for(const s of signs){
      const pt=delta(hubRear,rad*Math.sin(start+.123),rad*Math.cos(start+.123),w*s)
      strut(m,delta(hubRear,0,0,s*(w+.009)),pt,pedal?.005:.009,steel)
    }
  }
  const far=pedal&&kit.guard==='Full length'
  const mount=far?delta(hubRear,-rr-extra,.015):pedal?[x-.043,y-.099,0]:[rear-rr*.561,rr*2+.042,0]
  if(!pedal){
    const tail=p.sport||p.offroad||p.form==='road'
    if(tail){
      mount[0]=p.tailX
      mount[1]=p.tailH-.061
    }
    const attach=[p.cruiser?rear:Math.min(rear+.288,x),tail?y-.054:2*rr+.012,0]
    strut(m,attach,mount,.026,carbon)
    if(m.near&&!p.race&&!p.old){
      const q=delta(mount,-.048,-.096)
      strut(m,delta(mount,.027),q,.016,iron)
      m.box(...q,.014,.109,.168,black)
      m.endText(q[0]-.008,q[1],0,.159,.093,0,white,M.plate)
    }
    signals(m,p,mount[0],mount[1]-.024,.159,true)
  }
  const size=pedal?.063:p.cruiser?.093:.157
  m.block(...mount,.069,.053,size+.016,.011,carbon)
  m.box(...delta(mount,-.034),.023,.039,size,burgundy,M.tail)
}
function basket(m,p){
  const {head,stem,barY,pedal,has}=p
  const z=pedal?.19:.206,h=pedal?.229:.268
  const y=Math.max(p.fr*2+.064,Math.min(barY-h+.039,head[1]-.129))
  const x=stem[0]+.218
  const wood=has('vintage')||p.form==='beach'||p.form==='stepbike'
  const colour=wood?0xc09562:iron,tex=wood?M.wood:M.steel
  m.box(x,y,0,.266,.031,z*1.68,colour,tex)
  if(pedal){
    const c=[x+.156,y+h*.138,0]
    headlight(m,p,c,.034)
    racePlate(m,p,delta(c,.019,h*.532))
  }
  for(const s of signs){
    strut(m,delta(stem,0,-.074,.022*s),[x-.067,y,s*.075],.009,chrome,M.chrome)
    const post=(d,u,l)=>[x+(d-.5)*(.238+.071*l),y+l*h,s*z*(.84+.16*l)*u]
    const n=m.fine?8:3
    const rod=(a,b,r)=>strut(m,a,b,r,colour,tex)
    if(m.near)for(let i=0;i<=n;i++){
      const q=i/n
      rod(post(q,1,0),post(q,1,1),wood?.009:.004)
      if(i<n)rod(post(s===1?1:0,-1+q*2,0),post(s===1?1:0,-1+q*2,1),wood?.011:.004)
    }
    for(let i=1;i<=(m.fine?5:1);i++){
      const h=m.fine?i*.2:1,d=h===1?.011:wood?.013:.004
      rod(post(0,1,h),post(1,1,h),d)
      rod(post(s===1?1:0,-1,h),post(s===1?1:0,1,h),d)
    }
    if(!m.near)m.box(x,y+h*.5,0,.257,h,z*1.7,colour,tex)
  }
  m.box(x+.164,y+h*.69,0,.029,.057,.086,0xd6cdac,M.head)
}
function roll(m,x,y,z,w,r,c){
  band(m,x,y,z,r,w,c,M.fabric,12)
  for(const s of signs){
    band(m,x,y,z+w*.319*s,r+.005,.021,carbon,M.fabric,10)
    if(m.near){
      band(m,x,y,z+w*.503*s,r*.828,.005,0x9a7c56,M.fabric,11)
      m.box(x-r-.004,y,z+w*.319*s,.009,.046,.035,chrome,M.chrome)
    }
  }
}
export function luggage(m,p){
  const {kit,has,rr,rear,hubRear,width,seatX:x,seat,step,pedal}=p
  if(kit.cargo==='Front basket')m.move(joint.fork,...p.hubFront,()=>basket(m,p))
  if(has('frontbag'))roll(m,p.barX+.143,p.barY-.039,0,.336,.092,0x63543e)
  const box=kit.trunk,bag=kit.panniers,bed=has('rack')||box||bag||kit.cargo==='Roll'
  if(!bed)return
  const army=has('army')||has('rat'),serve=has('patrol')||has('medical')
  const rackX=rear+(pedal?.023:-.071),longBox=p.form==='longtail'&&p.style===3
  const y=Math.max(rr*2+(longBox&&(box||kit.cargo==='Roll')?.454:.106),pedal?0:seat+(p.sport||p.offroad?.089:p.step?.017:.036))
  const raw=has('cases')&&!serve
  const soft=has('satchels')||pedal||army
  const col=army?0x605b41:soft?0x6a4e38:raw?0xb4b4aa:white
  const tex=soft?M.fabric:raw?M.steel:M.paint
  const w=pedal?.094:.151
  if(m.near){
    const l=pedal?.186:.221
    for(const s of signs){
      const a=delta(hubRear,.011,0,s*(width*.5+.048)),b=[rackX-l,y,s*w]
      strut(m,a,b,pedal?.008:.013,kit.hardware)
      strut(m,[x,seat-.117,s*.053],[rackX+l,y,s*w],.013,kit.hardware)
      strut(m,b,delta(b,2*l),.012,kit.hardware)
      for(let i=0;i<3;i++)band(m,rackX+l*(i-1),y,0,.009,w*2.1,kit.hardware)
    }
  }
  if(kit.cargo==='Roll')roll(m,rackX,y+.089,0,pedal?.364:.506,pedal?.079:.096,army?0x656046:0x955d32)
  if(bag){
    const half=pedal?.081:.119
    const z=width*.5+half+(pedal?.047:.082)
    const h=pedal?.292:has('skirt')?.383:.311
    const length=pedal?.277:p.cruiser?.557:.423
    const centre=rear+(pedal?.039:-.022),height=Math.min(y-.137,rr*2+(pedal?.021:-.033))
    for(const s of signs){
      const point=[centre,height,z*s],edge=z+half
      strut(m,point,[centre,height+.069,0],.019,iron)
      m.block(...point,length,h,half*2,.039,col,tex)
      m.block(...delta(point,0,h*.441),length+.013,.058,half*2+.015,.031,soft?0x473834:serve?white:carbon,soft?M.fabric:serve?M.paint:M.steel)
      if(!m.near)continue
      m.box(...delta(point,-length*.5,0),.011,.039,half*1.424,burgundy,M.tail)
      for(const j of signs){
        const u=centre+j*length*.321
        m.box(u,height,s*(edge+.004),.028,h,.011,soft?0x342d28:carbon)
        m.box(u,height+h*.211,s*(edge+.011),.033,.039,.01,chrome,M.chrome)
        if(raw)m.box(u,height+h*.538,z*s,.03,.017,2*half,iron)
      }
      if(serve){
        m.box(centre,height-.06,s*(edge+.013),length,.053,.015,has('medical')?0xdb391d:0x214681)
        m.sideText(centre,height+.035,s*(edge+.022),length*.757,.073,has('medical')?3:0,0x202432)
        m.block(centre-.064,height+h*.618,z*s,.124,.091,.152,.012,s<0?0x2663b4:0xd44036,s<0?M.blue:M.beacon)
      }
    }
  }
  if(box){
    const h=has('courier')?.393:pedal?.198:.259
    const l=has('courier')?.439:pedal?.227:.331,z=pedal?.149:.234
    m.block(rackX,y+h*.5,0,l,h,z*2,.036,col,tex)
    m.block(rackX,y+h,0,l+.026,.048,z*2+.029,.031,carbon)
    m.box(rackX-l*.5,y+.071,0,.016,.044,z*1.674,burgundy,M.tail)
    if(m.near){
      m.box(rackX-l*.5-.007,y+h-.051,0,.012,.044,.079,steel,M.chrome)
      if(has('courier')||has('medical'))for(const s of signs){
        m.sideText(rackX,y+h*.57,s*(z+.003),l*.778,.094,has('courier')?7:59,has('courier')?white:0xbc3524)
      }
    }
  }
}
