import {T} from './mesh.js'
import {hash,roll,scale} from './geo.js'
import {black,brass,ivory,metal,steel,potPlant,vessel} from './fitting-tools.js'
import {chairFrame} from './fitted-seats.js'
import {appliances} from './worktop.js'

function lower(g,f,s,r,runDepth=f.d){
  const cabinet=g.m.n
  const {box,face}=g
  const {w,h}=f,n=f.modules||Math.max(2,Math.round(w/.612)),step=w/n
  const z=runDepth/2
  const paint=s.cabinets
  const oven=f.hob!=null&&n>=3?Math.max(0,Math.min(n-1,Math.floor((f.hob+w*.5)/step))):-1
  box(0,-.037,.014,w-.062,.135,runDepth-.137,0x31302c,T.metal)
  box(0,-.029,.127,w-.021,h-.186,runDepth-.065,scale(paint,.56),T.wood)
  g.m.observe?.(cabinet,'kitchenCabinet')
  for(let i=0;i<n;i++){
    const x=step*(i+.5)-w/2
    const tone=scale(paint,r()<s.age*.114?1.22:r(.95,1.07))
    if(oven===i){
      const unit=g.m.n
      box(x,z-.023,.156,step-.012,h-.232,.039,metal,T.metal)
      face(x,z,.188,step-.065,h-.434,black,T.glass)
      face(x,z+.002,.221,step-.117,h-.525,0x3a3a36,T.glass)
      for(let n=0;n<3;n++)face(x,z+.004,.264+n*.087,step-.146,.008,0x68655e,T.metal)
      for(let j=-1;j<=1;j++)g.disc(x+j*step*.262,z+.008,h-.149,.038,steel,T.metal,9)
      box(x,z+.023,h-.259,step*.71,.028,.032,steel,T.metal)
      if(r()<.7){
        const towel=g.m.n
        box(x-.043,z+.036,h-.592,step*.43,.344,.022,s.ink,T.knit)
        for(const y of [h-.556,h-.531])face(x-.043,z+.049,y,step*.43,.014,ivory,T.knit)
        g.m.observe?.(towel,'dishTowel')
      }
      g.m.observe?.(unit,'oven')
      continue
    }
    const front=g.m.n
    const sink=f.sink!=null&&Math.abs(f.sink-x)<step*.674
    const drawers=!sink&&(r()<.46||i===n-1)
    const count=drawers?3:1
    for(let j=0;j<count;j++){
      const dy=(h-.202)/count,b=.13+dy*j
      if(g.m.lightDetail)face(x,z-.0095,b,step-.016,dy-.013,tone,T.wood,0,step/2,dy/2)
      else box(x,z-.032,b,step-.016,dy-.013,.045,tone,T.wood)
      if(!s.modern&&!drawers){
        face(x,z-.007,b+.051,step-.095,dy-.111,scale(tone,.81),T.wood)
        face(x,z-.006,b+.066,step-.124,dy-.139,scale(tone,1.028),T.wood)
      }
      const handle=drawers?.17:.122
      const X=drawers?x:x+(i%2?1:-1)*(step*.5-.134)
      box(X,z+.013,b+dy-.077,handle,.023,.045,s.hardware,T.brass)
    }
    g.m.observe?.(front,'kitchenCabinet')
  }
}

function worktop(g,f,s){
  const counter=g.m.n
  const {w,d,h,sink}=f,{box,flat}=g
  const c=s.counter,t=s.stone?T.slab:T.wood
  if(sink==null){
    box(0,0,h-.069,w,.069,d,c,t)
    g.m.observe?.(counter,'counterTop')
    return
  }
  const width=Math.min(.586,w*.431),depth=Math.min(.392,d-.22)
  const half=w*.5,L=sink-width*.5,R=sink+width*.5
  for(const [a,b] of [[-half,L],[R,half]]){
    if(b>a)box((a+b)/2,0,h-.069,b-a,.069,d,c,t)
  }
  const rim=(d-depth)/2
  for(const side of [-1,1])box(sink,(depth+rim)*side/2,h-.069,width,.069,rim,c,t)
  g.m.observe?.(counter,'counterTop')
  const bowl=g.m.n
  for(const side of [-1,1]){
    box(sink,depth*side/2,h-.14,width+.028,.149,.024,steel,T.metal)
    box(sink+side*width/2,0,h-.14,.021,.149,depth,steel,T.metal)
  }
  flat(sink,0,h-.124,width,depth,0x525d5d,T.metal)
  g.pole(sink,0,h-.123,.004,.038,black,T.metal)
  g.m.observe?.(bowl,'sink')
  const mixer=g.m.n
  // Arched tap with a side lever and downturned spout.
  const z=-depth/2-.063
  const tap=s.scheme<3?black:steel
  g.pole(sink,z,h,.251,.022,tap,T.metal)
  for(let j=0;j<6;j++){
    const d=j*Math.PI/6,a=d+Math.PI/6
    g.rod(sink,z+.101*(1-Math.cos(d)),h+.247+.101*Math.sin(d),
      sink,z+.101*(1-Math.cos(a)),h+.247+.101*Math.sin(a),.017,tap,T.metal,6)
  }
  g.pole(sink,z+.202,h+.201,.053,.022,tap,T.metal)
  g.rod(sink,z,h+.068,sink+.084,z,h+.068,.015,tap,T.metal)
  g.pole(sink+.08,z,h+.068,.111,.009,tap,T.metal,6)
  g.m.observe?.(mixer,'faucet')
}

function hob(g,f,s,r,salt){
  const {w,d,h,hob:x}=f
  const gas=!s.modern||r()<.47
  const width=Math.min(.618,w*.423)
  const length=Math.min(.48,d-.109)
  g.box(x,0,h+.002,width,.017,length,black,T.metal)
  const nx=w>1.79?2:1
  for(let i=0;i<nx;i++)for(let k=0;k<2;k++){
    const dx=width*((i+.5)/nx-.5),z=(k-.5)*.214
    if(g.m.lightDetail){
      g.inset(x+dx,z,h+.026,.092,gas?steel:0x8a8475,T.metal)
      g.inset(x+dx,z,h+.032,.08,black,T.metal)
    }else{
      g.pole(x+dx,z,h+.019,.007,.092,gas?steel:0x8a8475,T.metal,10)
      g.pole(x+dx,z,h+.026,.006,.08,black,T.metal,10)
    }
    if(gas){
      g.pole(x+dx,z,h+.032,.018,.053,0x404140,T.metal,8)
      for(const a of [0,Math.PI*.5])g.box(x+dx,z,h+.043,.204,.015,.016,metal,T.metal,a)
    }
  }
  if(w<1.33)return
  // Keep the choice independent of cupboard and plumbing random draws.
  const burner=salt!=null&&roll(hash('hob',salt))<.5?-1:1
  const panX=x+width*(nx===2?burner*.25:0)
  const pan=g.m.n
  g.pole(panX,-.095,h+.057,.127,.104,scale(metal,1.3),T.metal,12,.123)
  g.pole(panX,-.095,h+.184,.018,.127,steel,T.metal,12)
  g.pole(panX,-.095,h+.202,.028,.038,black,T.metal)
  if(gas||s.activity==='cooking'){
    const side=panX>0?-1:1
    g.rod(panX+side*.042,.005,h+.14,panX+side*.062,.049,h+.158,.018,steel)
    g.rod(panX+side*.062,.049,h+.158,panX+side*.133,.202,h+.184,.019,black,T.metal,7,.023,true)
    g.m.observe?.(pan,'saucepan')
  }else for(const side of [-1,1])g.box(panX+side*.139,-.095,h+.145,.056,.018,.079,black,T.metal)
}

function extractor(g,x,w,top){
  const {box,m,pt}=g
  box(x,.041,1.691,w,.071,.429,black,T.metal,0,true)
  box(x,.168,1.678,w*.74,.014,.052,0xffce8a,T.light)
  const lower=[[-w/2,-.172],[w/2,-.172],[w/2,.253],[-w/2,.253]]
  for(let j=0;j<4;j++){
    const [a,b]=lower[j],[c,d]=lower[(j+1)%4]
    const high=(dx,dz)=>pt(x+dx*.36,dz*.57-.079,2.053)
    m.quad(pt(x+a,b,1.761),pt(x+c,d,1.761),high(c,d),high(a,b),0x28282b,T.metal)
  }
  box(x,-.055,2.05,w*.36,top-2.05,.241,0x2c2b2e,T.metal)
}

function provisions(g,x,z,y,width,r,plants){
  const n=Math.max(2,Math.floor(width/.209)),step=width/n
  for(let i=0;i<n;i++){
    const X=x-width/2+step*(i+.5)
    if(plants&&i===0){
      potPlant(g,X,z+.022,y,.61,r,true)
      continue
    }
    if(r()<.15)continue
    const h=r(.135,.284),tone=r.pick([0x72583f,0xcbbe95,0x5d6242,0x92734c,0x774537,0xb5c0b7,ivory])
    if(r()<.39){
      vessel(g,X,z,y,h,.072,tone)
    }else{
      const radius=r(.046,.077)
      g.pole(X,z,y,h,radius,tone,T.enamel,8)
      g.pole(X,z,y+h,.022,radius+.004,r()<.55?metal:0x896542,T.wood,8)
      g.face(X,z+radius+.002,y+h*.31,radius,.064,0xe9dab9,T.paper)
    }
  }
}

function cupboards(g,f,s,r,top){
  const {w,d,h}=f,{box,face}=g
  const z=-d/2+.012
  const dark=s.scheme<2
  // Split the backsplash at every window jamb. Transparent glass remains
  // in the structural shell and can still shatter during play.
  const masks=(f.windows||[]).slice().sort((a,b)=>a[0]-b[0])
  let edge=-w/2
  const back=x=>{
    if(x<=edge+.008)return
    const width=x-edge
    face((edge+x)/2,z,h,width,1.666,s.tile,dark?T.wallTile:T.ceramic,0,width*1.31,2.43)
    if(dark&&!g.m.lightDetail){
      for(let j=0;j<10;j++)face((edge+x)/2,z+.003,h+.154+j*.158,width,.004,scale(s.tile,1.51))
      for(let j=0;j<10;j++)for(let X=edge+.181+(j%2)*.197;X<x;X+=.394)
        face(X,z+.003,h+j*.158,.004,.153,scale(s.tile,1.36))
    }
  }
  for(const [l,r] of masks){
    back(Math.min(w/2,l-.073))
    edge=Math.max(edge,r+.073)
  }
  back(w/2)
  for(const unit of f.uppers){
    const {x,w,kind}=unit
    if(kind==='hood'){
      const hood=g.m.n
      extractor(g,x,w,top)
      g.m.observe?.(hood,'hood')
      continue
    }
    if(kind==='open'){
      const low=1.51+r(0,.078)
      for(let j=0;j<2;j++){
        const y=low+j*.438
        box(x,z+.131,y,w,.045,.271,s.counter,T.wood,0,true)
        for(const dx of [-.37,.37])box(x+w*dx,z+.032,y-.114,.026,.151,.041,metal,T.metal)
        provisions(g,x,z+.127,y+.046,w-.094,r,j===1&&w>.78)
      }
      box(x,z+.213,low-.016,w-.042,.017,.047,0xffd195,T.light)
      if(w>.73){
        g.rod(x-.24,z+.067,1.436,x+.24,z+.067,1.436,.011,steel,T.metal)
        for(let j=-1;j<=1;j++){
          g.pole(x+j*.121,z+.069,1.237,.201,.009,metal,T.metal,5)
          g.disc(x+j*.121,z+.077,1.214,.04,j?steel:brass,T.metal)
        }
      }
    }else{
      box(x,z+.16,1.485,w,.926,.326,scale(s.cabinets,.67),T.wood,0,true)
      const n=Math.max(1,Math.round(w/.49))
      for(let j=0;j<n;j++){
        const at=x+w*((j+.5)/n-.5)
        if(g.m.lightDetail)face(at,z+.343,1.501,w/n-.012,.892,s.cabinets,T.wood,0,w/n/2,.446)
        else box(at,z+.329,1.501,w/n-.012,.892,.027,s.cabinets,T.wood)
        box(at,z+.354,1.584,.14,.018,.027,s.hardware,T.brass)
      }
      box(x,z+.258,1.467,w-.052,.019,.041,0xffc678,T.light)
    }
  }
  appliances(g,f,s)
}

function island(frame,f,s,r){
  const {w,counterDepth:d,h,stools}=f
  const offset=(d-f.d)/2
  const g=frame.subframe(0,offset),{box,rod,pole}=g
  const depth=d-.476
  const base=g.subframe(0,-(d-depth)/2,0,Math.PI)
  lower(base,f,s,r,depth)
  for(const a of [-1,1]){
    const x=a*(w/2-.037)
    box(x,-.22,0,.074,h-.076,depth+.034,s.cabinets,T.wood)
  }
  box(0,-.226,.096,w-.079,h-.192,depth-.003,scale(s.cabinets,.84),T.wood)
  const counter=g.m.n
  box(0,0,h-.086,w,.086,d,s.counter,T.wood,0,true)
  if(s.stone)g.flat(0,-.181,h+.003,w-.063,d-.476,0x767679,T.slab)
  g.m.observe?.(counter,'counterTop')
  const bent=r()<.61
  for(let j=0;j<stools;j++){
    const stool=g.m.n
    const seat=chairFrame(f,j),X=seat.x,z=seat.z-offset
    for(const a of [-1,1])for(const b of [-1,1])
      rod(X+.183*a,z+.182*b,.016,X+.137*a,z+.135*b,.629,.019,metal,T.metal,6)
    for(const a of [-1,1]){
      rod(X+.169*a,z-.161,.22,X+.169*a,z+.161,.22,.013,metal)
      rod(X-.161,z+.169*a,.22,X+.161,z+.169*a,.22,.013,metal)
    }
    if(bent){
      g.cushion(X,z,.623,.452,.072,.373,s.wood,T.wood)
      g.cushion(X,z+.154,.669,.439,.16,.058,s.wood,T.wood)
    }else pole(X,z,.624,.072,.193,s.wood,T.wood,12)
    g.m.observe?.(stool,'stool')
  }
  const x=-w*.27
  g.flat(x,.021,h+.005,.52,.39,s.ink,T.knit,.092)
  pole(x,.021,h+.006,.081,.11,s.wall,T.porcelain,12,.162)
  for(let i=0;i<6;i++){
    const t=Math.PI*i/3
    pole(x+Math.cos(t)*.084,.02+Math.sin(t)*.084,h+.072,.068,.044,i%2?0xba4928:0xc99b39,T.slab,7,.029)
  }
  vessel(g,w*.23,-.084,h+.004,.272,.09,s.ink)
  pole(w*.32,.038,h+.004,.119,.049,steel,T.enamel,9,.06)
}

export function kitchen(g,f,s,r,top,salt){
  const witness=g.m.n
  if(f.type==='island')island(g,f,s,r)
  else if(f.sink!=null){
    lower(g,f,s,r)
    worktop(g,f,s)
    hob(g,f,s,r,salt)
    if(!f.mobile)cupboards(g,f,s,r,top)
    g.m.observe?.(witness,'kitchen')
    if(f.type==='kitchenette')g.m.observe?.(witness,'kitchenette')
  }else if(f.type==='worktop'){
    lower(g,f,s,r)
    worktop(g,f,s)
    provisions(g,0,-.139,f.h,Math.min(f.w-.12,.81),r,false)
  }else return false
  return true
}
