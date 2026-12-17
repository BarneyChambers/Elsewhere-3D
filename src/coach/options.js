import {mix} from '../../Elsewhere/src/math.js'
import {M,black,white,ivory,steel,rubber,iron,chrome,brass,signs} from './mesh.js'
import {head} from './face.js'

// Details whose fittings depend on the shape of a specific body.
function lowrider(m,p){
  const {F,R,w,sill,axles,arch,hub}=p
  for(const s of signs){
    const z=w*s,x=axles[0]
    if(p.design.index===1||p.design.index===3){
      const outset=p.fender+.049
      const edge=(a,k)=>[x+Math.cos(a)*(arch+.037),hub+Math.sin(a)*(arch+.037),z+s*k]
      for(let j=0;j<10;j++){
        const t=Math.PI*j/10,u=Math.PI*(j+1)/10
        const a=edge(t,outset),b=edge(u,outset)
        const d=[a[0],hub+.017,a[2]],c=[b[0],hub+.017,b[2]]
        m.quad(a,b,c,d,white,M.paint)
        m.quad(a,b,edge(u,-.011),edge(t,-.011),white,M.paint)
        m.bar(d,c,.025,.041,chrome,M.chrome)
      }
    }
    if(!m.near)continue
    for(const [a,b] of [[R+.243,p.doorB],[p.doorB,p.doorA],[p.doorA,F-.196]]){
      const trim=()=>{
        m.box((b+a)/2,sill-.136,z+s*.031,b-a,.017,.021,brass,M.chrome)
        m.box((b+a)/2,sill-.164,z+s*.031,b-a,.009,.023,ivory,M.matte)
      }
      if(a===p.doorB)m.door(s,trim);else trim()
    }
    for(let i=0;i<3;i++){
      const a=axles[0]-.542+i*.102
      const k=s*(p.fender+.065)
      m.bar([a,sill-.363,z+k],[a+.077,sill-.193,z+k],.026,.035,chrome,M.chrome)
    }
    m.box(0,p.floor+.011,z+.015*s,axles[1]-axles[0]-arch*2,.076,.112,chrome,M.chrome)
    const c=[R+.336,p.tail-.04,s*w*.844]
    m.beam(c,[R+.283,p.tail+.629,s*w*.861],.008,chrome,M.chrome,5,.003)
  }
}
function raceKit(m,p){
  const {F,R,w,roof,sill,doorA,doorB,axles,arch,kit}=p
  const rally=p.key==='hillclimb'
  const y=Math.max(.097,p.floor-.053)
  const wing=p.cabEnd-.066
  if(rally){
    m.block(F-.136,y,0,.627,.071,w*2+.179,.096,rubber,M.steel)
    if(kit.wings&&p.order.spec?.wing==null){
      const h=roof+.091+p.design.index*.085
      const z=w*1.006
      for(const s of signs){
        m.bar([R+.196,sill+.013,s*w*.763],[wing-.158,h,s*z*.794],.113,.046,iron,M.steel)
        m.bar([wing+.007,roof,s*w*.711],[wing-.149,h,s*z*.741],.092,.051,iron,M.steel)
        m.box(wing-.039,h,z*s,.567,.277,.037,white,M.secondary)
      }
      m.box(wing-.033,h,0,.451,.066,z*2,black,M.steel)
      m.box(wing-.241,h+.055,0,.101,.051,z*2,white,M.paint)
    }
    m.block(p.crown-.272,roof+.039,0,.369,.158,.472,.047,white,M.paint,.039)
    m.box(p.crown-.083,roof+.047,0,.023,.086,.411,black,M.grille)
    for(const s of signs)for(let j=1;j<3;j++)head(m,F+.148,p.nose-.135,s*.233*j,.103,M.head,ivory,iron,.131)
  }else{
    m.block(F-.148,y+.05,0,.479,.123,w*2+.088,.051,white,M.secondary)
    if(m.near){
      for(let j=-2;j<=2;j++)m.bar([F+.083,y+.094,j*.303],[F+.027,p.nose-.177,j*.292],.017,.015,steel,M.steel)
      // Window net fixed to the door.
      for(const s of signs)m.door(s,()=>{
        const at=(u,v)=>[mix(mix(doorB+.07,doorA-.05,u),mix(doorB+.051,p.crown-.044,u),v),
          mix(sill+.012,p.top-.019,v),s*(mix(p.glassW,p.roofW,v)+.018)]
        for(let i=0;i<8;i++)m.bar(at(i/8,0),at(i/8,1),.021,.021,rubber,M.fabric)
        for(let j=0;j<5;j++)m.bar(at(0,j/5),at(1,j/5),.022,.022,rubber,M.fabric)
      })
    }
  }
  for(const s of signs){
    const a=axles[0]+arch,b=axles[1]-arch,z=s*(w+.055)
    m.bar([a,y+.052,z],[b,y+.052,z],.126,.177,white,M.secondary)
    if(m.near){
      m.door(s,()=>{
        const x=(doorA+doorB)/2
        m.box(x,sill-.394,z,.712,.43,.024,rally?ivory:0x27272a,M.matte)
        m.sideText(x,sill-.388,z+.021*s,.592,.384,40+p.motto,rally?black:ivory)
      })
      if(rally){
        for(const axle of axles)for(let j=0;j<2;j++){
          const offset=arch+.026+j*.048
          m.box(axle-offset,p.floor+.081,z,.044,.298,.218,0xb72823,M.rubber)
        }
      }else{
        m.beam([a+.274,y+.117,z],[a+.078,y+.117,z+s*.11],.053,chrome,M.steel,9)
        m.beam([a+.214,y+.117,z],[a+.018,y+.117,z+s*.11],.046,steel,M.steel,9)
      }
    }
  }
}
function security(m,p){
  const {w,doorB,rear,top,sill,roof,R}=p
  const length=doorB-rear
  for(const s of signs){
    const z=s*(w+.027)
    const ledge=(x,v)=>[x,mix(sill,top,v),s*(mix(p.glassW,p.roofW,v)+.031)]
    for(let j=1;j<4;j++){
      const x=rear+length*j/4
      m.bar(ledge(x,.023),ledge(x+.054,.991),.059,.069,0xb1b1b1,M.paint)
      m.box(x,sill-.346,z,.077,.726,.064,0xcdcdcd,M.paint)
    }
    m.box((rear+doorB)/2,sill-.212,z,length,.137,.046,0xb99b51,M.steel)
    m.box((rear+doorB)/2,sill-.287,z,length,.029,.052,black,M.rubber)
    m.quad(ledge(rear+.236,.321),ledge(doorB-.253,.321),ledge(doorB-.253,.506),ledge(rear+.236,.506),iron,M.steel)
    for(let i=0;i<3;i++){
      const v=rear+length*(.263+i*.236)
      m.quad(ledge(v-.083,.364),ledge(v+.088,.364),ledge(v+.094,.462),ledge(v-.077,.462),black,M.grille)
    }
    if(!m.near)continue
    const x=(p.doorA+doorB)/2
    m.door(s,()=>{
      m.disk([x,sill-.316,z],.184,0xc1a66c,M.chrome,8,2)
      m.disk([x,sill-.316,z+s*.007],.149,0x242f3b,M.matte,8,2)
      m.sideText(x,sill-.316,z+s*.014,.19,.139,40+p.motto,ivory)
    })
    m.box(R-.044,sill+.07,s*.351,.126,.123,.579,steel,M.steel)
    m.box(R-.081,sill+.071,s*.212,.071,.387,.064,iron,M.steel)
  }
  m.block((doorB+rear)/2,roof+.069,0,length*.607,.176,w*.693,.047,iron,M.steel)
}
function giant(m,p){
  const {axles,hub,track,floor,w,roof}=p
  for(const a of axles){
    const sign=Math.sign(a)
    for(const s of signs){
      const axle=[a,hub,s*track*.748],top=[a-sign*.551,floor+.592,s*w*.599]
      m.beam(axle,top,.055,chrome,M.chrome,7)
      m.beam(axle,[a-sign*.953,floor+.016,s*.396],.067,0xa82118,M.steel)
      m.beam(axle,[a+sign*.716,floor+.193,s*.372],.044,iron,M.steel)
      if(m.near){
        for(let j=0;j<7;j++){
          const at=t=>axle.map((n,k)=>mix(n,top[k],t))
          m.beam(at(.169+j*.1),at(.223+j*.1),.106,0xd75722,M.steel,8)
        }
      }
    }
  }
  m.block(p.hip[0]+.082,roof+.094,0,.402,.206,.622,.066,white,M.secondary,.064)
  m.box(p.hip[0]+.29,roof+.106,0,.034,.111,.493,black,M.grille)
}
function woody(m,p){
  const {rear,doorB,sill,top,R}=p
  for(const s of signs){
    const z=s*(p.w-.113)
    const x=(rear+doorB)/2,len=doorB-rear
    if(len<.241)continue
    m.box(x,sill-.196,z,len-.064,.303,.033,0x915527,M.wood)
    for(let j=0;j<4;j++)m.box(x,sill-.059-j*.094,z+.025*s,len,.043,.027,0xc69a5a,M.wood)
    if(p.open)continue
    for(let j=0;j<=3;j++){
      const x=mix(rear+.05,doorB-.044,j/3)
      m.bar([x,sill-.356,z+.039*s],[x,top,z-s*.118],.063,.069,0x9f672e,M.wood)
    }
    m.box(x,top-.059,z-s*.097,len,.156,.056,0x703f21,M.wood)
    if(m.near)for(const y of [sill-.311,sill-.099]){
      m.box(R+.217,y,z*.563,.093,.047,.396,iron,M.steel)
    }
  }
}
function campsite(m,p){
  const {rear,doorB,sill,top,w,glassW,roofW,crown,cabEnd}=p
  const a=rear+.071,b=doorB-.041,x=(a+b)/2,l=b-a
  const c=[0xa3472e,0x5b3827,0x295f69,0x385683][p.design.index]
  for(const s of signs){
    const z=w*s
    const at=(t,k,d)=>[mix(a,b,t),sill-.281+k*.047+Math.max(0,.561-t)*.244,z+s*d]
    for(const [height,col] of [[0,c],[2,0xc49043],[3,c]]){
      for(const [u,v] of [[.023,.561],[.561,1]]){
        m.quad(at(u,height,.028),at(v,height,.028),at(v,height+(height===0?1.731:.677),.028),
          at(u,height+(height===0?1.731:.677),.028),col,M.matte)
      }
    }
    m.box((crown+cabEnd)/2,top-.046,s*roofW,crown-cabEnd,.048,.093,chrome,M.steel)
    if(!m.near)continue
    if(s<0){
      const start=cabEnd+.047,end=crown-.257
      const z=s*(roofW+.092)
      m.beam([start,top+.027,z],[end,top+.027,z],.071,ivory,M.matte,8)
      for(const u of [start+.06,end-.06]){
        m.box(u,top+.015,z+.071,.077,.176,.188,steel,M.steel)
        m.bar([u,top-.008,z],[u,top-.253,-glassW-.016],.034,.036,chrome,M.chrome)
      }
    }
    const cx=x+l*.178
    const wall=(t,k)=>s*(mix(glassW,roofW,t)+k)
    for(let j=0;j<6;j++){
      const t=.224+j*.046
      m.box(cx,mix(sill,top,t),wall(t,.021),Math.min(.473,l*.213),.026,.036,iron,M.grille)
    }
    for(let j=0;j<9;j++){
      const t=(j+.5)/9,z=s*(glassW-.063)
      const mid=mix(a+.056,x-.026,t)
      const y=top-(top-sill)*(.213+.125*Math.cos(t*Math.PI*2))
      m.bar([mid,y,z],[mid,top,s*(roofW-.063)],.072,.152,j%2?0xb1a183:0xa79675,M.fabric)
    }
    m.box(cx+.193,sill-.494,z+s*.027,.381,.226,.029,steel,M.steel)
    m.box(cx+.193,sill-.491,z+s*.043,.359,.203,.019,white,M.paint)
    m.box(cx+.276,sill-.451,z+s*.053,.093,.033,.02,chrome,M.chrome)
  }
}
export function options(m,p){
  switch(p.key){
    case 'camper':return campsite(m,p)
    case 'lowrider':return lowrider(m,p)
    case 'hillclimb':
    case 'stock':return raceKit(m,p)
    case 'cash':return security(m,p)
    case 'monster':return giant(m,p)
    case 'depot':return woody(m,p)
    case 'cab':{
      const z=p.roofW*.981,x=p.crown-.115
      m.block(x,p.roof+.074,0,.245,.174,.473,.051,rubber,M.steel)
      m.endText(x+.128,p.roof+.076,0,.417,.141,8,0xf8bd39)
      for(const s of signs){
        head(m,x+.051,p.top+.047,z*s,.049,M.amber,0xe68522,iron)
        m.bar([p.rear,p.floor+.063,s*p.w],[p.front,p.floor+.063,s*p.w],.072,.182,iron,M.rubber)
      }
      break
    }
  }
}
