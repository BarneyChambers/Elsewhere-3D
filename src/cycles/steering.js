import {instruments} from './instruments.js'
import {joint,M,black,iron,chrome,steel,white,rubber,signs,delta,lerp3} from '../coach/mesh.js'
import {tube,coil,band,strut,arch,carbon,alloy,amber,bolt,burgundy} from './parts.js'

function barSet(m,p){
  const {kit,head,grip,barX:x,barY:y,handleW:w,pedal,has,offroad,low,step}=p
  const raised=kit.bars==='Riser'||kit.bars==='Tall',drop=kit.bars==='Drop',swept=kit.bars==='Swept'
  const link=kit.bars==='Tall'?.375:raised?.109:swept?.047:.015
  const x0=p.cruiser?head[0]-.036:x+(swept?.126:drop?-.078:low?.044:.036)
  const y0=kit.bars==='Tall'?head[1]+.031:y-link
  const cross=[x0,y0,0]
  const colour=pedal&&p.vintage||p.cruiser?chrome:iron
  const radius=pedal?.013:.016
  if(head[1]<y0-.093){
    const top=[head[0],y0,0]
    strut(m,head,top,.022,kit.hardware,M.chrome)
    strut(m,top,cross,.02,colour)
    if(m.near)strut(m,head,lerp3(head,top,.25),.027,carbon)
  }else strut(m,head,cross,.024,kit.hardware,M.steel)
  if(step&&p.form==='step')m.block(x+.042,y-.011,0,.149,.089,w*1.543,.033,white,M.paint)
  if(m.near){
    m.box(x0,y0,0,.046,.043,.085,kit.hardware,M.steel)
    if(pedal&&!p.road){
      band(m,x,y+.023,w-.106,.025,.032,chrome,M.chrome)
      m.box(x-.023,y+.031,w-.102,.022,.013,.019,iron)
    }
    instruments(m,p,cross)
  }
  for(const s of signs){
    const end=[x,y,(w+.063)*s],mid=[x,y,(w-.066)*s]
    const path=[cross,[x0,y0,w*.316*s]]
    if(raised)path.push([x0-.031,y0+(y-y0)*.47,w*.457*s],[x+.076,y-.012,w*.568*s])
    else path.push([x0,y0,w*.591*s])
    path.push(mid,end)
    tube(m,path,radius,colour,M.chrome)
    band(m,x,y,w*s,radius+.005,.128,has('vintage')?0x6d4330:rubber,M.rubber)
    if(drop)tube(m,[end,delta(end,.041,-.031),delta(end,.057,-.087),delta(end,.016,-.146),delta(end,-.123,-.137)],
      .017,kit.leather,M.fabric)
    else if(kit.bars==='Aero')tube(m,[delta(cross,0,0,s*.082),delta(cross,.031,.042,s*.059),
      delta(cross,.226,.041,s*.045),delta(cross,.279,.093,s*.044)],.014,carbon,M.steel)
    if(!m.near)continue
    if(has('guard')||has('mx')||has('adventure')){
      const d=w*s
      m.block(x+.091,y,d,.048,.088,.198,.018,white,M.paint)
      strut(m,delta(end,0,0,s*.019),[x+.084,y,d+s*.08],.011,steel)
    }
    band(m,...mid,.027,.032,black)
    band(m,...end,.019,.012,kit.hardware,M.chrome)
    const lever=delta(mid,.054,.026,0)
    tube(m,[mid,lever,delta(lever,.01,-.007,s*.046),delta(lever,-.006,-.028,s*.141)],.007,chrome,M.chrome,5)
    if(m.fine){
      const top=delta(head,.053,-.06,.109*s)
      tube(m,[mid,delta(lever,.048,-.017,-s*.042),delta(lerp3(lever,top,.455),.092,-.07,s*.016),delta(top,.053,.094,s*.076),delta(top,.068,.041,s*.041),
        delta(top,.046,.004,s*.015),top,delta(head,.064,-.104,.061*s),delta(head,.036,-.142,.037*s)],.0046,black,M.rubber,4)
      m.box(...delta(mid,.013,.024),.015,.012,.019,s===1?0xd74526:0x717a7c)
      if(!pedal)m.block(...delta(mid,.029,.024,-s*.049),.053,.042,.052,.008,iron)
    }
    if(kit.mirrors!=='None'){
      const tip=kit.mirrors==='Bar end',a=tip?end:mid
      const round=p.vintage||p.cruiser||step||pedal||p.form==='classic'
      const c=delta(a,.037,tip?.105:.174,(tip?.036:.097)*s)
      tube(m,[a,delta(a,.041,.083,s*.02),c],.007,chrome,M.chrome,5)
      if(round){
        const r=pedal?.046:.061
        m.beam(delta(c,.022),c,r,kit.hardware,M.chrome,12)
        m.disk(delta(c,-.002),r*.873,0x92a0a2,M.chrome,12)
      }else{
        m.block(...c,.051,.077,.124,.014,carbon,M.steel)
        m.box(...delta(c,-.027),.004,.057,.104,0x91999e,M.chrome)
      }
    }
  }
  if(raised&&m.near)band(m,x+.018,y-.044,0,.019,w*1.196,offroad?carbon:chrome,M.steel)
}

export function racePlate(m,p,[x,y,z]){
  if(p.kit.number!=='Numbered')return
  m.block(x,y,z,.022,.159,.215,.009,0xf5eeda,M.matte)
  m.endText(x+.012,y,z,.173,.117,p.kit.plate,black)
  if(m.near)for(const d of signs)m.beam([x,y+.063,z+d*.081],[x+.013,y+.063,z+d*.081],.007,steel,M.chrome,6)
}

export function headlight(m,p,pt,w=.105,choice=p.face.lamp){
  const classic=choice==='Round'||choice==='Twins'||choice==='Rally',stack=choice==='Stacked'
  const n=choice==='Twins'||stack?2:choice==='Rally'?3:1
  for(let j=0;j<n;j++){
    const i=j-(n-1)*.5,dx=stack?0:i*w*2.05/n
    const r=w*(stack?.526:1/n)
    const b=delta(pt,Math.abs(i)*-.009,stack?i*r*2.02:0,dx)
    const shell=p.vintage||p.cruiser?chrome:carbon
    if(classic||stack){
      const N=m.fine?16:9
      m.beam(delta(b,-r*1.364),b,r*.55,shell,M.chrome,N,r)
      m.beam(b,delta(b,.012),r*1.029,p.kit.hardware,M.chrome,N)
      if(m.near)m.beam(delta(b,.013),delta(b,.025),r*.911,0xe3d7bb,M.head,N,r*.786)
      else m.disk(delta(b,.014),r*.86,0xd2cdbb,M.head,8)
      if(m.fine&&p.has('army'))for(let i=-1;i<=1;i++)strut(m,delta(b,.027,r*.348*i,-r*.83),delta(b,.027,r*.348*i,r*.83),.006,iron)
    }else{
      const slim=choice==='Blade',h=r*(slim?.482:1.17)
      m.block(...delta(b,-.027),.081,h+.024,r*2.11,.018,carbon)
      m.block(...delta(b,.012),.023,h,r*1.91,.009,0xe9e5ce,M.head)
      if(m.fine)m.box(...delta(b,.025),.003,h*.063,r*1.89,steel)
    }
  }
}
export function signals(m,p,x,y,w,rear=false){
  if(!m.near||p.pedal||p.race||p.old)return
  for(const s of signs){
    band(m,x,y,(w-.042)*s,.009,.101,carbon)
    const a=[x,y,w*s]
    m.block(...a,.049,.038,.059,.009,iron)
    m.box(...delta(a,rear?-.026:.026),.01,.027,.048,amber,s===1?M.right:M.left)
  }
}
function fork(m,p){
  const {stem,hubFront:hub,pedal,kit,has,front,frontWidth,fr,offroad,mtb,bmx,old}=p
  const z=Math.max(pedal?.061:.086,frontWidth*.5+(pedal?.027:.038))
  const inverted=kit.fork==='Inverted',dual=kit.fork==='Dual crown'
  const rigid=kit.fork==='Straight'||kit.fork==='Curved'||kit.fork==='Truss'
  const heavy=inverted||dual||kit.fork==='Suspension'||offroad||p.form==='tour'
  const r=pedal?heavy?.018:.012:p.cruiser?.023:heavy?.026:.021
  const cap=lerp3(hub,stem,.971),neck=lerp3(hub,stem,.746)
  const legs=pedal&&!heavy?white:kit.hardware
  const t=pedal&&!heavy?M.paint:M.chrome
  band(m,...hub,pedal?.014:.022,z*2+.044,steel,M.steel,7)
  for(const s of signs){
    const a=delta(hub,0,0,z*s),b=delta(cap,0,0,z*s)
    const joint=lerp3(a,b,offroad?.581:.49)
    if(rigid){
      const bowed=kit.fork!=='Straight'
      const knee=delta(lerp3(a,b,.239),bowed?-.041:0)
      const top=lerp3(b,stem,.294)
      if(bowed)tube(m,[a,knee,lerp3(a,b,.743),top],r,legs,t)
      else strut(m,a,top,r*.837,legs,t,r*(p.road?1.471:1.061))
      if(kit.fork==='Truss'){
        const front=delta(lerp3(a,b,.68),.052)
        tube(m,[a,front,delta(stem,.023,.028,.023*s)],.006,chrome,M.chrome,5)
        strut(m,front,lerp3(a,b,.656),.007,iron)
      }
    }else if(kit.fork==='Springer'||kit.fork==='Girder'){
      const edge=kit.fork==='Girder'
      const shoe=delta(a,.043,-.011),tip=delta(b,.057,.024)
      const back=delta(lerp3(a,b,edge?.59:.873),edge?-.078:-.013)
      tube(m,[a,back,b],edge?.017:.024,legs,t)
      strut(m,shoe,tip,edge?.016:.012,chrome,M.chrome)
      strut(m,a,shoe,.018,legs,t)
      strut(m,b,tip,.017,kit.hardware,M.chrome)
      if(edge){
        const brace=lerp3(shoe,tip,.347)
        strut(m,brace,back,.011,legs,t)
        strut(m,back,lerp3(shoe,tip,.727),.013,legs,t)
        if(s===1&&m.near)coil(m,lerp3(hub,cap,.74),delta(cap,.062,.022),.026,chrome,8)
      }else if(m.near)coil(m,lerp3(shoe,tip,.72),tip,.023,iron,8)
    }else if(kit.fork==='Leading link'){
      const knuckle=delta(a,-.142,.007)
      tube(m,[knuckle,delta(lerp3(knuckle,b,.301),-.043),b],.024,white,M.paint)
      m.bar(knuckle,delta(a,.017),.051,.039,kit.hardware,M.steel)
      const mount=lerp3(knuckle,b,.581)
      if(m.near)coil(m,delta(a,-.029,0,.019*s),mount,.026,chrome,8)
      else strut(m,a,mount,.023,chrome)
      band(m,...knuckle,.029,.046,iron)
    }else{
      const end=dual?delta(b,-.017,.055):b
      const plated=inverted?(kit.rimFinish==='Gold'?0xe0aa49:0x9b8b57):chrome
      strut(m,a,joint,r*(inverted?1:1.26),inverted?chrome:iron,M.chrome)
      strut(m,joint,end,r*(inverted?1.271:.902),plated,M.chrome)
      if(m.near){
        strut(m,lerp3(a,joint,.931),lerp3(joint,b,.114),r*1.397,carbon)
        if(heavy)strut(m,a,lerp3(a,joint,.691),r*1.327,white,M.paint)
        if(kit.fork==='Gaiters')for(let j=0;j<8;j++)
          strut(m,lerp3(joint,b,j*.063),lerp3(joint,b,j*.063+.046),r*1.391,rubber,M.rubber)
      }
    }
    if(m.near){
      band(m,...delta(a,0,0,s*.016),r*.811,.026,bolt,M.chrome,6)
      if(has('pegs'))band(m,...delta(a,0,0,s*.067),.02,.127,iron)
      if(!old&&!p.vintage){
        const mount=delta(a,-(pedal?.061:.114),pedal?.033:.057,-s*.021)
        strut(m,a,mount,r*.84,iron)
        m.block(...mount,pedal?.046:.068,pedal?.068:.122,.047,.011,offroad?iron:0x9c3726,M.steel)
        if(m.fine&&s===-1)tube(m,[mount,delta(a,-.079,.225),delta(joint,-.034),delta(b,0,0,-s*.032)],.005,carbon,M.rubber,5)
      }
    }
  }
  if(dual)band(m,...delta(cap,-.017,.044),.022,z*2+.041,iron)
  for(const pt of [neck,cap])band(m,...pt,r*1.26,z*2+.039,legs,t)
  if(kit.guard!=='Bare'){
    const length=kit.guard==='Full length'
    const high=offroad&&!has('trials')
    const gap=high?.125:pedal?.021:.029
    const skirt=has('skirt')
    const start=length?-1.521:high?-.75:-.99,end=length?.944:high?.552:.864
    arch(m,p,hub,fr+gap,frontWidth*.575+.008,start,end,skirt?.149:pedal?.013:.032)
    if(m.near&&length)for(const s of signs)strut(m,delta(hub,0,0,s*z),delta(hub,-fr-.027,.038,s*(frontWidth*.5+.01)),.006,steel)
  }
  if(!p.cargoFork)barSet(m,p)
}
export function steering(m,p){
  m.move(joint.fork,...p.hubFront,()=>{
    fork(m,p)
    if(p.pedal&&p.kit.cargo!=='Front basket'&&p.key!=='baker'){
      const number=p.kit.number==='Numbered'
      const a=delta(p.stem,.093,number?-.128:-.071)
      strut(m,delta(p.stem,0,-.059),a,.009,iron)
      headlight(m,p,a,.035)
      if(number)racePlate(m,p,delta(p.stem,.085,-.005))
    }
  })
  if(p.cargoFork)m.move(joint.tiller,...p.head,()=>barSet(m,p))
}
