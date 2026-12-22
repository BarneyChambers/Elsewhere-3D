import {scale} from './geo.js'
import {T} from './mesh.js'
import {black,ivory,metal,steel} from './fitting-tools.js'
import {lettering} from './interior-art.js'

const white=0xe5e8df,pine=0x28695c,blue=0x7399a3
function cross(g,x,z,y,size,c){
  g.face(x,z,y-size*.16,size,size*.32,c)
  g.face(x,z+.001,y-size*.5,size*.32,size,c)
}

function monitor(g,x,z,h){
  const {box,face,rod}=g
  box(x,z,h,.348,.265,.142,ivory,T.enamel)
  face(x,z+.072,h+.028,.301,.207,0x132632,T.glass)
  for(let i=0;i<5;i++)face(x-.063,z+.074,h+.042+i*.041,.153,.003,0x334446)
  // A single pulse repeated along two traces on the glass.
  for(let lane=0;lane<2;lane++){
    let prev=0
    for(const [j,step] of [0,0,.011,-.01,.047,-.018,.008,0,.012,0].entries()){
      const X=x-.137+j*.019,b=h+.093+lane*.081
      const c=lane?0x95deb4:0x5bbaca
      if(g.m.crowdedWard){
        // A screen trace is flat. Retain both full waveforms without
        // tubing every pulse on twenty beds and six portable monitors.
        const line=(u,h)=>g.pt(X+u,z+.077,b+h)
        g.m.quad(line(0,prev-.003),line(.019,step-.003),line(.019,step+.003),line(0,prev+.003),c,T.display)
      }else rod(X,z+.077,b+prev,X+.019,z+.077,b+step,.0026,c,T.display,3)
      prev=step
    }
    face(x+.097,z+.078,h+.083+lane*.081,.051,.008,lane?0x95deb4:blue,T.display)
  }
  for(let i=0;i<4;i++)g.disc(x+.068+i*.022,z+.075,h+.014,.007,i===3?pine:metal,T.enamel,5)
}

function patientBed(g,f,s){
  const {box,cushion,pole,rod,disc}=g,{w,h,d}=f
  const dentistry=f.clinical==='dentist',vet=f.clinical==='veterinary'
  const child=f.department==='children',urgent=f.department==='emergency'
  const cover=child?0xf0c96a:urgent?0x6f93ac:dentistry?scale(s.fabric,1.22):vet?0x9daca8:0xb8cfc9
  if(dentistry){
    pole(-.067,0,0,.095,.341,metal,T.metal,10,.232)
    pole(-.067,0,.095,h-.265,.136,ivory,T.enamel,10,.121)
    for(let i=0;i<6;i++){
      const a=-.374-.087*i
      cushion(a,0,h-.077+i*.082,.16,.156,d*.744,cover,T.cloth)
    }
    cushion(-.952,0,h+.398,.182,.112,.386,cover)
    cushion(-.062,0,h-.123,.546,.13,d*.738,cover)
    cushion(.539,0,h-.174,.714,.134,d*.614,cover)
    box(.893,0,h-.224,.162,.153,.526,metal,T.metal)
    rod(.159,-.344,.372,.159,-.344,1.726,.028,steel)
    rod(.159,-.344,1.726,-.673,-.106,1.937,.024,white,T.enamel)
    rod(-.673,-.106,1.937,-.711,.003,1.651,.023,steel)
    box(-.711,.003,1.556,.292,.113,.211,ivory,T.enamel)
    box(-.711,.003,1.547,.242,.019,.174,0xdcefff,T.light)
    return
  }
  for(const a of [-1,1])for(const b of [-1,1]){
    const x=a*w*.384,z=b*d*.373
    disc(x,z,.072,.071,metal,T.metal,10)
    disc(x,z+.003,.072,.036,steel,T.metal,8)
    pole(x,z,.073,.449,.027,steel,T.metal,6)
  }
  box(0,0,.191,w-.297,.076,d-.236,steel,T.metal)
  for(const a of [-1,1]){
    rod(-.611,a*.21,.236,.533,a*.21,h-.188,.033,metal)
    rod(.611,a*.21,.236,-.533,a*.21,h-.188,.032,white,T.enamel)
    const X=a*(w/2-.062)
    box(X,0,h-.213,.053,.473,d-.04,ivory,T.enamel)
    box(X,0,h+.241,.062,.038,d-.047,blue,T.enamel)
  }
  box(0,0,h-.199,w-.08,.096,d-.02,scale(s.ink,.77),T.metal)
  cushion(0,0,h-.126,w-.156,.125,d-.054,ivory,vet?T.enamel:T.cloth)
  cushion(-.693,.014,h,.453,.134,.601,white,T.cloth,.038)
  cushion(.338,0,h-.006,1.117,.051,d-.031,cover,T.cloth)
  for(let j=0;j<3;j++)box(.581+j*.053,0,h+.045,.022,.005,d-.055,blue,T.cloth)
  if(!child)for(const k of [-1,1]){
    const z=k*(d/2-.024)
    for(let i=0;i<4;i++)pole(-.742+i*.201,z,h-.113,.341,.012,steel,T.metal,5)
    rod(-.779,z,h+.228,-.084,z,h+.228,.023,ivory,T.enamel)
  }
  const x=w/2-.041,z=d/2-.083
  pole(x,z,.339,1.597,.014,steel,T.metal,6)
  rod(x-.138,z,1.93,x+.082,z,1.93,.011,steel)
  box(x-.1,z,1.662,.121,.234,.056,0xc4dcdc,T.frosted)
  box(x-.1,z+.031,1.719,.085,.105,.008,white,f.department?T.solid:T.paper)
  rod(x-.089,z,1.661,x-.069,z,1.1,.005,0xc9d7d9)
  if(child){
    for(const sign of [-1,1]){
      for(let j=-4;j<=4;j++)pole(.203*j,sign*.398,h-.074,.553,.018,j%2?0x71a29a:0xd88453,T.enamel,6,.018,!g.m.crowdedWard)
      rod(-.892,sign*.397,h+.477,.884,sign*.397,h+.477,.037,white,T.enamel)
    }
    pole(-.69,-.358,h,.986,.019,pine,T.metal,6)
    rod(-.69,-.357,h+.972,-.385,.016,h+.972,.023,steel)
    for(let j=-1;j<=1;j++){
      const a=-.389+j*.186
      rod(a,0,h+.962,-.371,.013,h+.993,.014,steel)
      rod(a,0,h+.957,a,.013,h+.786,.008,steel)
      disc(a,.023,h+.741,.074,[0xda753a,0x78b6bc,0xe3b04a][j+1],T.enamel,8)
    }
  }
  if(urgent){
    box(.843,0,h+.067,.163,.154,.791,0xc64836,T.enamel)
    box(.842,0,h+.223,.071,.021,.673,white,T.enamel)
  }
  if(f.monitor){
    pole(-.891,-.363,.36,1.059,.024,steel,T.metal,7)
    monitor(g,-.834,-.309,1.174)
  }
}

function washStation(g,f,s){
  const {box,pole,rod,flat,face}=g,{w,h,d}=f
  const z=d/2
  box(0,0,.093,w-.042,h-.111,d-.038,s.cabinets,T.enamel)
  for(const hand of [-1,1]){
    box(hand*w*.25,z-.027,.119,w*.5-.022,h-.164,.029,white,T.enamel)
    box(hand*.063,z+.016,h-.292,.023,.206,.062,steel,T.metal)
  }
  box(0,0,h-.054,w,.054,d,ivory,T.porcelain)
  flat(0,0,h+.002,.56,.364,0x809598,T.metal)
  for(let i=0;i<3;i++)flat(0,0,h+.004+i*.002,.546-i*.035,.353-i*.032,scale(0x5e7374,1-.18*i),T.metal)
  pole(0,.061,h+.012,.006,.026,steel,T.metal,7)
  pole(0,-.239,h,.233,.025,steel,T.metal,7)
  rod(0,-.239,h+.233,0,-.091,h+.234,.022,steel)
  rod(0,-.096,h+.235,0,-.095,h+.18,.021,steel)
  pole(.384,-.097,h,.156,.053,pine,T.enamel,7,.038)
  box(.368,-.097,h+.156,.097,.03,.026,white,T.enamel)
  if(!f.windows?.length&&f.support==='wall'){
    box(0,-z+.008,h,w,.574,.032,white,T.wallTile)
    box(-.397,-z+.063,h+.411,.168,.229,.106,ivory,T.enamel)
    face(-.397,-z+.118,h+.471,.052,.076,blue,T.glass)
  }
}

function medicines(g,f,s,r,stock){
  const {w,d,h}=f,{box,face}=g
  const n=Math.max(3,Math.floor((h-.15)/.328)),dz=d*.5
  const eye=f.dispensary==='optician'
  box(0,-dz+.036,.067,w,h-.089,.054,scale(s.ink,.77),T.wood)
  for(const hand of [-1,1])box(hand*(w-.048)/2,0,0,.047,h,d,white,T.enamel)
  box(0,0,h-.098,w,.098,d,white,T.enamel)
  face(0,dz+.001,h-.106,w-.039,.067,pine)
  for(let i=0;i<n;i++){
    const y=.151+i*(h-.236)/n
    box(0,0,y-.051,w,.051,d,ivory,T.enamel)
    face(0,dz+.003,y-.042,w-.03,.021,s.spot)
    if(stock===2)continue
    const count=eye?5:Math.floor(w/.148)
    for(let j=0;j<count;j++){
      const x=(w-.146)*((j+.5)/count-.5),color=r.pick([pine,0x75959e,0xb76542,0xba9c57,0x44718b])
      const ht=r(.136,.224)
      if(stock&&(i+j)%2||!stock&&ht<.151)continue
      if(eye){
        for(const sign of [-1,1]){
          g.disc(x+sign*.037,.11,y+.057,.034,metal,T.metal,8)
          g.disc(x+sign*.037,.112,y+.057,.028,color,T.glass,8)
          box(x+sign*.069,.051,y+.072,.009,.009,.123,metal,T.metal)
        }
        box(x,.109,y+.061,.023,.009,.006,metal,T.metal)
      }else if(i===1&&j%2===0){
        g.pole(x,.031,y,ht*.79,.054,0x70402d,T.enamel,6)
        g.pole(x,.031,y+ht*.79,.038,.051,white,T.enamel,6)
        face(x,.086,y+.024,.079,ht*.43,ivory,T.paper)
      }else{
        box(x,.036,y,.116,ht,.188,white,T.paper)
        face(x,.132,y+.014,.111,.046,color)
        face(x,.132,y+ht-.043,.079,.013,0x5f696c)
      }
    }
  }
}

// Gold display cases belong to fitted optical dispensaries. The lower
// shelf stock uses the same depleted and fully-looted states as a pharmacy.
function opticalCase(g,f,r,stock){
  const {w,d,h}=f,{box,face}=g
  const n=Math.max(3,Math.floor((h-.15)/.328)),dz=d*.5
  const brass=0xc19053,ink=0x20334c
  box(0,-dz+.036,.067,w,h-.089,.054,ink,T.wood)
  for(const hand of [-1,1])box(hand*(w-.048)/2,0,0,.047,h,d,brass,T.enamel)
  box(0,0,h-.098,w,.098,d,ink,T.enamel)
  face(0,dz+.001,h-.106,w-.039,.067,brass)
  for(let i=0;i<n;i++){
    const y=.151+i*(h-.236)/n
    box(0,0,y-.051,w,.051,d,ink,T.enamel)
    face(0,dz+.003,y-.042,w-.03,.021,brass)
    if(stock===2)continue
    const count=Math.max(2,Math.floor(w/.359))
    for(let j=0;j<count;j++){
      if(stock&&(i+j)%2)continue
      const x=(w-.146)*((j+.5)/count-.5),color=r.pick([pine,0x75959e,0xb76542,0xba9c57,0x44718b])
      box(x,-.036,y,.143,.041,.197,brass,T.brass)
      box(x,-.021,y+.039,.052,.116,.089,ivory,T.enamel)
      for(const sign of [-1,1]){
        const X=x+sign*.068
        g.disc(X,.113,y+.147,.063,j%2?brass:white,T.enamel,10)
        g.disc(X,.117,y+.147,.052,j%2?0x152531:color,T.glass,10)
        box(x+sign*.124,.031,y+.163,.012,.019,.164,brass,T.metal)
      }
      box(x,.115,y+.147,.033,.016,.012,brass,T.metal)
    }
  }
}

// A mobile emergency station and a low activity table use different
// footprints. The children's play equipment stays inside the table edge.
function careCart(g,kind){
  const {box,pole,disc,rod}=g
  if(kind==='children'){
    const paints=[0xda673d,0xe6ae45,0x48897a,0x548fc3]
    for(const hand of [-1,1])for(const end of [-1,1])
      pole(hand*.638,end*.338,0,.498,.059,blue,T.enamel,8)
    box(0,0,.478,1.53,.083,.915,0xe6ae45,T.enamel)
    box(0,0,.562,1.437,.036,.821,ivory,T.enamel)
    for(const hand of [-1,1]){
      box(.149+hand*.498,-.193,.599,.071,.638,.089,pine,T.enamel)
      for(let j=0;j<3;j++){
        const a=.719+.161*j
        rod(-.346,-.184,a,.644,-.184,a,.021,metal)
        for(let i=0;i<5;i++)disc(i*.132-.21+j*.081,-.159,a,.067,paints[(i+j)%4],T.enamel,9)
      }
    }
    for(let j=0;j<4;j++)for(let i=0;i<4-j;i++){
      box(-.51+i*.189+j*.094,.177,.594+j*.169,.174,.169,.17,paints[(i+j)%4],T.enamel)
    }
    pole(.486,.177,.593,.452,.024,pine,T.metal)
    for(let j=0;j<4;j++)pole(.486,.177,.592+j*.079,.076,.152-j*.026,paints[j],T.enamel,10)
    return
  }
  for(const hand of [-1,1])for(const end of [-1,1]){
    disc(hand*.431,end*.323,.091,.089,black,T.metal,8)
    disc(hand*.431,end*.327,.091,.044,steel,T.enamel,8)
    pole(hand*.431,end*.323,.081,.164,.032,steel,T.metal)
  }
  box(0,0,.207,1.081,.723,.762,0xa23b33,T.enamel)
  for(let i=0;i<4;i++){
    box(0,.389,.241+i*.165,1.01,.144,.026,0xd05e43,T.enamel)
    box(0,.402,.318+i*.165,.46,.021,.014,ivory,T.enamel)
  }
  box(0,0,.925,1.112,.072,.802,steel,T.metal)
  box(-.202,-.176,.998,.513,.091,.292,blue,T.enamel)
  monitor(g,-.204,-.176,1.072)
  box(.281,-.147,.992,.366,.28,.391,0xe3b248,T.enamel)
  cross(g,.282,.066,1.143,.189,white)
  for(let i=0;i<4;i++)box(i*.14-.252,.249,1.011,.112,.031,.258,ivory,T.enamel)
}

// The large hospital blocks can seat forty people. Through the windows
// merge each bank of chairs into two padded silhouettes at seat height.
export function hospitalStreet({box},f,s){
  if(f.type==='bed'){
    box(0,0,0,f.w,f.h,f.d,f.department==='children'?0xf0c96a:blue,T.cloth)
    box(-f.w*.34,0,f.h,f.w*.198,.139,f.d*.83,white,T.cloth)
  }else if(f.waiting){
    box(0,0,.184,f.w,f.seat-.184,f.d,s.fabric,T.cloth)
    box(0,-f.d*.391,f.seat,f.w,f.h-f.seat,f.d*.218,s.ink,T.cloth)
  }else if(f.careCart){
    const play=f.careCart==='children'
    box(0,0,.112,f.w,play?.482:.881,f.d,play?0xe6ae45:0xc34836,T.enamel)
    box(0,0,play?.594:.993,f.w*.764,.354,f.d*.59,play?blue:white,T.enamel)
  }else return false
  return true
}

export function clinicFitting(g,f,s,r,stock,ceiling){
  const {w,d,h}=f,{box,face,pole}=g
  if(f.type==='counter'&&f.clinical){
    const z=d/2
    box(0,0,0,w-.08,h-.017,d-.087,s.ink,T.enamel)
    box(0,-.021,h-.059,w,.059,d,ivory,T.slab)
    for(const k of [-1,1])box(k*(w/2-.147),0,.075,.187,h-.107,d-.028,s.wood,T.wood)
    box(0,z-.024,.087,w-.424,.089,.061,steel,T.metal)
    cross(g,-w*.253,z+.007,.592,.353,white)
    lettering(g.m,g.q(w*.076,z+.008),g.u,g.y+.492,w*.412,.219,f.station?'NURSE':'DESK')
    if(w>1.6){
      const X=w*.238
      box(X,0,h,.249,.031,.203,metal,T.metal)
      box(X,0,h+.026,.068,.192,.069,metal,T.metal)
      box(X,.003,h+.143,.559,.326,.073,black,T.metal)
      face(X,-.036,h+.164,.51,.276,0x527b85,T.display)
      box(X,-.167,h,.407,.032,.124,metal,T.metal)
      for(let i=0;i<4;i++)box(-.153,0,h+.021*i,.29,.021,.309,i%2?ivory:s.spot,T.paper,r(-.15,.12))
      box(-w*.286,.038,h,.323,.071,.188,0xe3dfcc,T.enamel)
      box(-w*.286,.038,h+.069,.225,.044,.043,metal,T.metal)
    }
    if(f.station){
      const bottom=Math.max(2.14,ceiling-.615)
      for(const hand of [-1,1])pole(hand*.617,0,bottom+.26,ceiling-bottom-.26,.009,steel,T.metal,4)
      box(0,0,bottom,1.567,.286,.092,s.ink,T.enamel)
      cross(g,-.556,.05,bottom+.142,.199,white)
      lettering(g.m,g.q(.142,.05),g.u,g.y+bottom+.072,1.059,.157,'NURSES')
      face(0,.049,bottom+.012,1.451,.016,0x91d9c4,T.light)
    }
  }else if(f.careCart)careCart(g,f.careCart)
  else if(f.type==='bed')patientBed(g,f,s)
  else if(f.type==='washbasin')washStation(g,f,s)
  else if(f.opticalCase)opticalCase(g,f,r,stock)
  else if(f.dispensary)medicines(g,f,s,r,stock)
  else if(f.curtain){
    box(0,0,ceiling-.084,w,.047,.074,steel,T.metal)
    if(f.department){
      // Join the pleats at their edges instead of overlapping two dozen
      // solid boxes. The track, full drawn width and collision stay put.
      const n=18,step=w/n
      for(let i=0;i<n;i++){
        const x=i*step-w/2,z=i%2?.047:-.047
        const c=f.department==='children'?[0xe2bb6e,0xd6a071,0x7198b1][Math.floor(i/6)]:0x6394ac
        const a=g.q(x,z),b=g.q(x+step,-z)
        if(i%3===1)g.rod(x+step/2,0,h,x+step/2,0,ceiling-.047,.008,metal,T.metal,4)
        g.m.wall(a,b,g.y+.217,h-.217,scale(c,i%2?.87:1.08),T.cloth)
        g.m.wall(g.q(x,z+.003),g.q(x+step,-z+.003),g.y+h-.312,.079,white,T.cloth)
      }
      return true
    }
    const n=24,step=w/n
    for(let j=0;j<n;j++){
      const x=(j+.5)*step-w/2
      const z=j%2?.028:-.028
      if(j%3===0)pole(x,0,h,ceiling-h-.031,.008,metal,T.metal,4)
      box(x,z,.217,step+.001,h-.217,.061,scale(0x83adae,j%2?.87:1.08),T.cloth)
      face(x,z+.032,h-.312,step,.079,white,T.cloth)
    }
  }else if(f.waiting){
    const n=f.type==='couch'?3:1
    box(0,-.024,.237,w-.091,.113,.103,metal,T.metal)
    for(let k=0;k<n;k++){
      const x=w*((k+.5)/n-.5),width=w/n-.064
      g.cushion(x,.028,f.seat-.098,width,.099,d*.699,k===1?s.ink:s.fabric)
      g.cushion(x,-d*.369,.411,width,h-.422,.114,k===1?s.ink:s.fabric)
      for(const a of [-1,1]){
        box(x+a*.191,-.005,.032,.041,.363,.042,steel,T.metal)
        box(x+a*.191,0,.015,.047,.04,.52,metal,T.metal)
      }
    }
    for(let j=0;j<=n;j++){
      const x=(w-.04)*(j/n-.5)
      box(x,0,.28,.036,.317,.035,steel,T.metal)
      box(x,-.021,.587,.051,.049,.423,metal,T.metal)
    }
  }else if(f.type==='coffeeTable'&&f.leaflets){
    for(const a of [-1,1])box(a*.392,0,0,.054,h-.037,.391,steel,T.metal)
    box(0,0,h-.051,w,.051,d,s.wood,T.wood)
    for(let k=0;k<4;k++)box((k-1.5)*.173,0,h+k*.011,.221,.011,.307,k%2?ivory:s.ink,T.paper,r(-.31,.41))
  }else return false
  return true
}

// Doors remain clear. A high transom brings light to the waiting space
// without exposing the consultation behind the opaque side panels.
export function clinicalTrim(g,f,s){
  const {w,d}=f,z=d/2+.017
  g.box(0,0,.862,w,.111,d+.016,s.ink,T.enamel)
  if(!f.frame)return
  g.box(0,z,1.513,1.16,.379,.041,0xf0eee4,T.enamel)
  g.box(.147,z+.022,1.52,.848,.362,.038,s.ink,T.enamel)
  cross(g,-.412,z+.025,1.707,.211,pine)
  lettering(g.m,g.q(.136,z+.044),g.u,g.y+1.63,.714,.164,'CARE')
}
