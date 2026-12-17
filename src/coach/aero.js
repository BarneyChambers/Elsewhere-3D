import {mix,clamp} from '../../Elsewhere/src/math.js'
import {M,black,rubber,iron,steel,white,signs,lerp3,delta,sweep} from './mesh.js'
import {bonnet,widthAt,topAt} from './skin.js'

// A lens follows the local crown of the wing rather than the centre of
// the bonnet. Its two ends can rake independently around the wheel.
export function lens(m,p,s){
  const {face,F,w,key}=p
  const {lamp}=face
  const round=lamp==='round',blade=lamp==='blade',split=lamp==='split'
  const swept=lamp==='swept',pop=lamp==='pop'
  const wedge=key==='supercar'&&p.design.index===1&&swept
  const span=wedge?Math.min(.386,(F-p.axles.at(-1))*.411):(key==='prototype'?.571:blade?.238:round?.326:split?.356:.438)*face.headWidth
  const start=F-(round?.114:pop?.21:.083)
  const narrow=clamp(.34*face.headWidth,.277,.377)
  const base=wedge?.478:round?.514:blade?.326:split?.43:.462
  const at=(u,v,d=0)=>{
    const x=start-span*v-(wedge?.041:swept?.119:blade?.112:.028)*u
    const h=base+v*(wedge?.073:swept?.126:split?.067:.049)
    const t=mix(h,Math.min(.972,base+narrow+(blade?.215:.037)+v*.094),u)
    return [x,bonnet(p,x,t)+(wedge?.016:.027)+d,s*(widthAt(p,x)-p.waist)*t]
  }
  if(!m.near){
    const ring=[at(0,0),at(1,0),at(1,1),at(0,1)]
    m.quad(...ring,blade?0x9ea8b6:0x58595b,M.head)
    return
  }
  if(pop){
    const z=s*w*.644,x=F-.289,y=bonnet(p,x,.703)+.142
    const a=[x,y,z],b=[x-.306,bonnet(p,x-.306,.693)+.028,z]
    const row=([x,y,z],h)=>[[x,y-h,z-.17],[x,y,z-.17],[x,y,z+.17],[x,y-h,z+.17]]
    const end=row(a,.193)
    sweep(m,[end,row(b,.061)],white,M.paint,true)
    m.quad(...end,black,M.grille)
    const light=(u,v,d)=>[x+d,y+v,z+u]
    m.quad(light(-.139,-.16,.005),light(.139,-.16,.005),light(.139,-.032,.005),light(-.139,-.032,.005),0xc0bfb7,M.head)
    m.box(x+.008,y-.081,z,.027,.031,.328,iron,M.steel)
    return
  }
  const circle=(u,v,r,h,d,c,t)=>{
    const points=[]
    for(let i=0;i<12;i++){
      const a=i*Math.PI/6
      points.push(at(u+Math.cos(a)*r,v+Math.sin(a)*h,d))
    }
    for(let i=0;i<12;i++)m.tri(at(u,v,d+.019),points[i],points[(i+1)%12],c,t)
  }
  if(round){
    circle(.5,.5,.515,.47,0,iron,M.steel)
    circle(.5,.5,.454,.416,.008,black,M.rubber)
    circle(.5,.5,.417,.389,.014,0x979a99,M.head)
    circle(.47,.42,.281,.24,.027,0xddddce,M.head)
    return
  }
  const panel=(u,v,b,h,d,c,t)=>{
    const n=Math.ceil(4*(h-v)),k=Math.ceil(4*(b-u))
    for(let i=0;i<n;i++)for(let j=0;j<k;j++){
      const a=mix(v,h,i/n),e=mix(v,h,(i+1)/n)
      const low=mix(u,b,j/k),high=mix(u,b,(j+1)/k)
      m.quad(at(low,a,d),at(high,a,d),at(high,e,d),at(low,e,d),c,t)
    }
  }
  for(const [u,v,a,b] of [[0,0,1,0],[1,0,1,1],[1,1,0,1],[0,1,0,0]]){
    for(let i=0;i<4;i++){
      const l=t=>at(mix(u,a,t),mix(v,b,t),-.003)
      const f=l(i/4),g=l((i+1)/4)
      m.quad(f,g,delta(g,0,-.048),delta(f,0,-.048),iron,M.rubber)
    }
  }
  panel(0,0,1,1,-.003,rubber,M.rubber)
  panel(.046,.05,.964,.953,.002,0x333a43,M.matte)
  if(blade){
    for(const v of [.207,.499])panel(.084,v,.919,v+.122,.009,0xb7c7ce,M.head)
  }else{
    for(const u of [.283,.711]){
      const v=split?.626:swept?.432:.491
      circle(u,v,.186,.174,.011,0x505358,M.steel)
      circle(u,v,.139,.119,.016,0x8e9498,M.head)
      circle(u-.039,v-.039,.065,.054,.028,0xc6c6b7,M.head)
    }
    if(split||lamp==='projector'){
      panel(.102,.121,.896,.214,.016,0xd2d9d6,M.head)
      if(split)panel(.102,.293,.896,.328,.016,0x92999b,M.head)
    }
    if(swept)panel(.044,.861,.929,.919,.011,0x606368,M.steel)
  }
}

// Trapezoidal heat exchangers with body-colour reveals. All apertures
// stay behind the splitter even when the bumper narrows towards the nose.
function duct(m,x,y,z,w,h,tilt,wide,shade,tuner){
  const rectangle=(d,e,dx=0)=>[
    [x+d,y-h*.5+e,z-w*.5+e-tilt+dx],[x+d,y-h*.5+e,z+w*.5-e-tilt+dx],
    [x+d,y+h*.5-e,z+w*.5-e+tilt+wide+dx],[x+d,y+h*.5-e,z-w*.5+e+tilt-wide+dx]]
  const lip=rectangle(.073,.018),rear=rectangle(.005,.025)
  if(m.near){
    m.ring(rectangle(.069,0),lip,shade,M.paint)
    m.ring(lip,rear,0x353735,M.grille)
  }
  m.quad(...rear,black,M.grille)
  if(m.near){
    const count=tuner?6:3
    for(let j=1;j<count;j++){
      const a=lerp3(rear[0],rear[3],j/count),b=lerp3(rear[1],rear[2],j/count)
      m.quad(delta(a,.005),delta(b,.005),delta(b,.005,.012),delta(a,.005,.012),tuner?0x6f7372:iron,M.steel)
    }
  }
}
export function airDam(m,p,tuner){
  const {F,w,floor,nose,face}=p
  const h=nose-floor
  const gap=tuner?Math.min(.324,h*.49):Math.min(.283,h*.717)
  const lip=floor+.024
  const bottom=lip+gap
  const span=Math.min(w-.018,widthAt(p,F)+.042)
  const era=p.design.index
  const deep=p.key==='prototype'||p.key==='hypercar'
  const large=tuner||era===3,wide=span*(large?1.072:.972)
  const depth=tuner?.151:.113
  const side=w*(tuner?.969:.977)
  const shroud=(x,y0,y1,z)=>{
    const a=[x,y0,-z],b=[x,y1,-z*.976],c=[x,y1,z*.976],d=[x,y0,z]
    return [a,b,c,d]
  }
  // A continuous wraparound valance. The grille faces are placed at
  // increasing depths in front of this stamped back panel.
  const front=shroud(F+.032,lip,bottom,span)
  const reach=Math.min(.613,Math.max(.126,F-p.axles.at(-1)-p.arch+.016))
  const inner=shroud(F-reach,lip+.027,bottom+.095,side+.022)
  sweep(m,[inner,shroud(F-.115,lip,bottom+.023,side),front],white,M.paint,true)
  for(const s of signs){
    const z=s*side
    const y=bottom+.095
    m.quad([F-reach,lip+.027,z+s*.022],[F-reach,y,z+s*.022],
      [F-reach-.076,y,z-s*.096],[F-reach-.023,lip+.056,z-s*.108],0x747474,M.paint)
    if(!deep&&era===1)m.bar([F+.046,lip-.009,s*span],[F-reach,lip+.011,z+s*.034],.057,.074,0xdddddd,M.paint)
  }
  m.quad(...front,white,M.paint)
  const y=(lip+bottom)*.5
  const shape=deep?-.042:large?.058:.029
  duct(m,F+.032,y,0,wide,gap*.935,0,shape,0xebebeb,tuner)
  if(!tuner&&face.grille==='split')m.box(F+.113,y,0,.055,gap*.891,.058,white,M.paint)
  for(const s of signs){
    const z=s*span*(large?.762:.745)
    duct(m,F+.032,y-.006,z,span*(large?.25:.305),gap*(deep?.91:.793),s*(deep?.045:.016),-.011,0xdfdfdf,false)
    if(!tuner)lens(m,p,s)
    const ht=Math.min(nose-.061,bottom+.031)
    m.box(F+.008,ht,z,.041,.029,.134,0xe49b48,s<0?M.left:M.right)
    if(!m.near)continue
    if(deep||era===2){
      const a=[F+.142,lip+.012,s*span*.552],b=[F+.117,bottom+.026,s*span*.462]
      m.bar(a,b,.041,.069,tuner?white:rubber,tuner?M.paint:M.steel)
    }
    const v=s*side
    if(tuner||deep)m.bar([F-.39,lip+.013,v],[F+.074,lip+.006,s*span],.052,.081,iron,M.steel)
  }
  m.block(F+.008,floor+.006,0,depth*2.27,.038,span*2+.062,.091,deep?black:tuner?iron:0xcacaca,deep||tuner?M.steel:M.paint)
  if(tuner&&m.near)m.box(F+.112,lip-.032,0,.136,.026,1.991*span,black,M.rubber)
  if(!tuner&&m.fine){
    const x=F-.156,y=bonnet(p,x,0)+.012
    m.tri([x-.051,y+.018,-.044],[x-.051,y+.018,.044],[x+.048,y-.009,0],0xb6a565,M.chrome)
  }
  return bottom
}

// A deep returning blade wraps the rear of each channel. The thin leading
// surfaces on the front door end at the same stations, but open with it.
function tunnel(m,p,s,q,rear,hi,front){
  const {floor,sill,doorB,doorA,design}=p
  const length=hi-rear,h=sill-floor
  const end=Math.min(front-.036,doorA-.047)
  const high=[.741,.84,.692,.758][design.index]
  const line=[[1,.276],[.513,.239],[.162,.279],[.031,.379],[.065,.562],[.303,.699],[.669,high],[1,high]]
  function rib([u,v]){
    const x=mix(rear,hi,u),y=floor+v*h
    const bulge=.097-.059*u
    return [q(x,y,bulge),q(x,y-.009,bulge-.044),q(mix(x,hi,.194),mix(y,floor+h*.49,.159),bulge*.27)]
  }
  const outer=line.map(rib)
  sweep(m,outer,white,M.paint)
  const inside=outer.map(row=>row[2])
  m.fan(inside,black,M.grille)
  for(let i=1;i<line.length;i++)m.bar(outer[i-1][0],outer[i][0],.048,.053,white,M.paint)
  if(m.fine)for(let j=0;j<4;j++){
    const x=hi-length*(.186+j*.098)
    m.bar(q(x,floor+.33*h,.035),q(x-.064,floor+.612*h,.049),.022,.011,iron,M.slat)
  }
  if(end-doorB<.226)return
  m.door(s,()=>{
    const a=q(doorB,floor+h*.276,.038),b=q(doorB,floor+h*high,.038)
    const c=q(end,floor+h*.316,.003)
    const d=q(mix(doorB,end,.272),floor+h*.304,.017)
    const e=q(mix(doorB,end,.421),floor+h*.463,.01)
    m.quad(a,d,e,b,black,M.grille)
    m.tri(d,c,e,0x353a3d,M.steel)
    m.bar(a,d,.044,.049,white,M.paint)
    m.bar(d,c,.041,.047,white,M.paint)
    m.bar(b,e,.049,.046,0xdfdfdf,M.paint)
    m.bar(e,c,.044,.048,0xdddddd,M.paint)
    m.bar(b,q(doorB+.012,floor+h*.81,-.024),.039,.048,white,M.paint)
  })
}
// On a mid-engined car, the intake turns inwards ahead of the rear tyre.
// Keep the parts aft of the moving door, with a short wall on the return.
export function airIntake(m,p,s){
  const {axles,arch,w,floor,sill,face,sport,key,doorB}=p
  const rear=axles[0]+arch+.026,front=axles.at(-1)-arch-.033
  if(front<=rear)return
  const z=w+.023
  const q=(x,y,d=0)=>[x,y,s*(z+d)]
  const a=q(rear,floor+.044),b=q(front,floor+.046)
  const c=q(front,floor+.134,.013),d=q(rear,floor+(sport?.207:.142),.081)
  m.quad(a,b,c,d,sport?0xb9b9b9:white,M.paint)
  if(!m.near)return
  m.bar(a,b,.053,.116,sport?0xcdcdcd:iron,sport?M.paint:M.steel)
  m.quad(a,d,delta(d,0,0,-s*.155),delta(a,0,0,-s*.096),iron,M.steel)
  m.quad(c,d,delta(d,0,0,-s*.104),delta(c,0,0,-s*.053),rubber,M.grille)
  if(!sport||key==='roadster')return
  const hi=doorB-.013
  const length=hi-rear
  if(length<.139)return
  if(key==='hypercar'||key==='prototype')return tunnel(m,p,s,q,rear,hi,front)
  const h=sill-.114,v=floor+.225,bent=face.vent===2
  const topLeft=q(rear,h,.032),bottomLeft=q(rear,v,.074)
  const topRight=q(hi,h-(bent?.112:.031),.005),bottomRight=q(hi-length*(bent?.57:.25),v+.072,.005)
  const edge=[bottomLeft,bottomRight,topRight,topLeft]
  const inner=edge.map((v,i)=>delta(v,i===0||i===3?.048:-.014,i<2?.024:-.019,-s*(i===3||i===0?.053:.005)))
  m.ring(edge,inner,0x777777,M.paint)
  m.quad(...inner,black,M.grille)
  m.bar(bottomLeft,bottomRight,.036,.052,0xcbcbcb,M.paint)
  m.bar(topLeft,topRight,.036,.054,white,M.paint)
  if(face.vent===1){
    const a=lerp3(bottomLeft,topLeft,.321),b=lerp3(bottomRight,topRight,.312)
    m.bar(a,b,.031,.069,white,M.paint)
    m.bar(bottomLeft,topLeft,.041,.049,white,M.paint)
    m.bar(delta(b,0,.005),q(doorB-.004,v+.137,.027),.035,.046,0xcacaca,M.paint)
  }
  if(face.vent===3||face.vent===0)for(let i=1;i<5;i++){
    m.bar(lerp3(inner[0],inner[3],i/5),lerp3(inner[1],inner[2],i/5),.019,.02,steel,M.steel)
  }
}
export function trackAero(m,p){
  const {R,F,w,roof,crown,cabEnd,floor,tail,axles,tub,glassW}=p
  // A central air box and a stabilising tail are confined to the closed
  // competition prototype. Lower side cars keep an uninterrupted canopy.
  if(tub){
    const x=crown-.079,h=roof+.132
    const row=(x,y,r,t)=>[[x,y-t,-r],[x,y+t*.427,-r],[x,y+t,-r*.698],
      [x,y+t,r*.698],[x,y+t*.427,r],[x,y-t,r]]
    const duct=row(x,h-.061,.203,.104),end=row(cabEnd-.124,roof-.005,.121,.15)
    const back=row(R+.514,tail,.035,.054)
    sweep(m,[duct,end,back],white,M.paint,true)
    m.fan(duct,iron,M.steel)
    m.fan(row(x+.009,h-.064,.17,.081),black,M.grille)
    const edge=R+.341
    for(const s of signs){
      const z=s*.021
      m.quad([edge,tail,z],[edge,roof+.043,z],[cabEnd-.066,roof+.096,z],[cabEnd-.066,tail,z],white,M.paint)
    }
    m.bar([edge,roof+.043,0],[cabEnd-.066,roof+.096,0],.027,.051,rubber,M.steel)
    m.bar([edge,tail,0],[edge,roof+.043,0],.04,.048,iron,M.steel)
  }
  if(!m.near)return
  for(const s of signs){
    // Follow the arched front wing with each louvred outlet.
    if(tub||p.design.index===1)for(let j=0;j<5;j++){
      const x=axles.at(-1)-.268+j*.052
      if(x>F-.499||x<p.front+.012)continue
      const at=u=>[x,bonnet(p,x,u)+.024,s*u*(widthAt(p,x)-p.waist)]
      m.bar(at(.721),at(.934),.018,.035,black,M.grille)
    }
    if(tub)for(const k of [0,1]){
      const v=floor+.076+k*.079
      m.bar([F-.197,v+.037,s*(w+.041)],[F+.026,v,s*(w-.107)],.022,.136,black,M.steel)
    }
    // Rear diffuser fences with a visible rising exit under the valance.
    for(let j=1;j<=3;j++){
      const z=s*(w*.207*j)
      const y=Math.max(.083,floor-.051)
      m.bar([R-.137,y+.033,z],[R+.541,y,z],.138,.022,rubber,M.steel)
    }
    if(!tub){
      const z=s*(glassW*.834)
      m.bar([R+.043,tail+.061,z],[R+.094,tail+.034,0],.043,.101,iron,M.steel)
    }
  }
}
// Ram air enters above the engine cover on track builds. Keep the
// intake on the spine, well clear of the hinges and shoulder belts.
function airbox(m,p,open){
  const x=open?Math.min(p.doorB-.051,p.hip[0]-.431):p.crown-.077
  const h=(open?p.top:p.roof)+.198
  const r=open?.135:.188
  const row=(a,b,u,v,y)=>[[a,y,-u],[a,b,-u],[a,b+v,-u*.526],[a,b+v,u*.526],[a,b,u],[a,y,u]]
  const start=row(x,h-.073,r,.073,open?p.sill-.014:p.roof-.027)
  const end=p.R+.318
  const root=open?p.rear-.19:p.cabEnd
  const shell=[start,row(root,h-.129,.143,.054,p.sill-.037),row(end,topAt(p,end)+.056,.061,.021,p.tail-.065)]
  sweep(m,shell,white,M.paint,true)
  m.fan(start,white,M.paint)
  m.fan(row(x+.003,h-.086,r-.023,.066,h-.158),black,M.grille)
  if(m.near){
    m.bar([x,h,0],[root,h-.069,0],.022,.073,white,M.secondary)
    m.bar([root,h-.069,0],[end,topAt(p,end)+.092,0],.022,.048,white,M.secondary)
  }
}

export function flyingButtress(m,p){
  const {cabEnd,rear,R,roofW,top,w,sill,key}=p
  const speedster=key==='speedster',prototype=key==='prototype'
  const wedge=key==='supercar',cut=p.formCut
  if(p.ramAir)airbox(m,p,speedster)
  if(!speedster&&!prototype&&key!=='hypercar'&&!(wedge&&p.open))return
  if(speedster&&cut===2){
    const x=p.doorB-.084,y=top+.029,z=p.roofW*.924
    m.beam([x,y,-z],[x,y,z],.037,steel,M.steel,8)
    for(const s of signs){
      m.beam([x,sill-.078,s*(z+.031)],[x,y,s*z],.037,steel,M.steel,8)
      const t=z*.819*s,u=(p.R+rear)/2
      m.beam([u,topAt(p,u)-.032,t],[x,y,t],.032,iron,M.steel,8)
    }
    return
  }
  for(const s of signs){
    const end=R+.223
    const width=speedster?[.153,.289,0,.219][cut]:prototype?.172:p.open?.157:.122
    const z=s*(speedster?.393:roofW-.023)
    const arc=(x,mid,y,h,b)=>[[x,y,mid-b],[x,y+h*.752,mid-b*.741],[x,y+h,mid-b*.261],
      [x,y+h,mid+b*.261],[x,y+h*.752,mid+b*.741],[x,y,mid+b]]
    const base=topAt(p,end)+.021
    const move=speedster?Math.min(p.doorB-.052,rear+(cut===1?.276:.138)):cabEnd+(p.open?.135:.021)
    const h=speedster?(cut===0?.123:cut===1?top-sill+.097:top-sill-.054):top-sill+.016
    const sections=[arc(end,z,base-.071,.097,.051),arc(mix(end,move,.58),z,sill-.072,h*.68,width*.785),arc(move,z,sill-.044,h+.036,width)]
    sweep(m,sections,white,M.paint,true)
    m.fan(sections[2],speedster?0x363637:white,speedster?M.fabric:M.paint)
    if(m.near&&speedster&&cut!==1){
      const x=move+.019
      m.beam([x,sill-.026,z-.144],[x,top-.044,z-.109],.031,iron,M.steel,8)
      m.beam([x,sill-.026,z+.144],[x,top-.044,z+.109],.031,iron,M.steel,8)
      m.beam([x,top-.044,z-.109],[x,top-.044,z+.109],.031,iron,M.steel,8)
    }
    if(m.near&&prototype)for(let j=0;j<6;j++){
      const x=p.axles[0]-.167+j*.067
      const height=topAt(p,x)+.077
      m.box(x,height,s*(w-.171),.039,.022,.164,rubber,M.grille)
    }
  }
}
