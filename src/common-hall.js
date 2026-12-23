import {T} from './mesh.js'
import {hash,random,scale} from './geo.js'
import {fittingFrame,metal,ivory,steel,brass} from './fitting-tools.js'
import {lettering} from './interior-art.js'
import {interiorNotice} from './interior-notices.js'

// A common entrance and a sequence of daylit access galleries are
// meshed with the building. No free-floating signs at guessed centres.
export function commonHall(m,room,s,coarse){
  const {lobby,corridors,lining}=room.subdivision
  const top=room.stairs.ceiling,warm=lining==='panel'||lining==='tile'
  if(lobby){
    const first=m.n
    const {box,flat}=fittingFrame(m,lobby,room.y)
    box(0,0,top-.095,lobby.w,.092,lobby.d,s.trim,T.wood,0,true)
    flat(0,0,.013,1.446,1.078,0x594e42,T.knit)
    if(!coarse){
      const at=m.n
      flat(0,0,.015,1.301,.963,0x856845,T.rug)
      m.observe?.(at,'doormat')
      for(const x of [-.68,.68])box(x,0,top-.123,.061,.039,lobby.d,brass,T.metal)
    }
    m.observe?.(first,'entranceHall')
  }
  for(const run of corridors){
    const {w,d}=run,start=m.n
    const {box,flat}=fittingFrame(m,run,room.y)
    box(0,0,top-.079,w,.078,d,scale(s.wall,.82),T.limewash,0,true)
    flat(0,0,.007,w,d,warm?0xbda789:0x8f948f,T.terrazzo,0,w/1.5,d/1.5)
    for(const sign of [-1,1]){
      flat(0,sign*(d/2-.093),.009,w,.052,s.trim,T.ceramic)
      if(!coarse)box(0,sign*(d/2-.156),top-.117,w,.042,.061,s.wood,T.wood)
    }
    m.observe?.(start,'corridor')
  }
  if(coarse)return
  if(room.subdivision.board)bulletinBoard(m,room,s)
  for(const z of room.units){
    dado(m,room,z,s)
    wetServices(m,room,z)
  }
}

// A wall-mounted cork board. Every sheet has its own pin, edged
// header, line lengths and cut tabs. The frame is fixed to a solid
// party wall outside the pocket and above the common dado.
export function bulletinBoard(m,room,s){
  const f=room.subdivision.board,{w,h}=f
  const first=m.n,{box,face,disc,q:gPoint}=fittingFrame(m,f,room.y)
  const r=random(hash('neighbours',room.brief.seed))
  const y=1.568-h/2,c=r.pick([s.wood,s.trim,metal])
  box(0,0,y,w,h,.044,c,T.wood,0,true)
  face(0,.023,y+.027,w-.054,h-.054,0x94643d,T.clay,0,1.95,1.3)
  const n=w>.8?4:3,span=(w-.083)/n
  const cards=['MEET','FOUND','HELP','LOST','WATER','LIFT','RENT','SALE']
  const start=r.int(0,cards.length-1),sign=r()<.42?r.int(0,n-1):-1
  for(let i=0;i<n;i++){
    const x=(i-(n-1)/2)*span,z=.026+i*.0007
    const b=y+h*.241+r(-.041,.074),width=span*r(.77,.953),height=h*r(.459,.634)
    const paper=r.pick([ivory,0xdcc463,0xabc6ca,0xd48b6d,0xc8ccb1])
    if(sign===i){
      interiorNotice(m,gPoint(x,z),f.u,room.y+b,width,height,paper)
      continue
    }
    face(x,z,b,width,height,paper,T.solid)
    const head=b+height*.733
    face(x,z+.001,head,width*.86,height*.157,i%2?s.ink:s.trim)
    if(!m.lightDetail)lettering(m,gPoint(x,z+.003),f.u,room.y+head+height*.023,
      width*.75,height*.103,cards[(start+i)%cards.length])
    for(let j=0;j<5;j++){
      const length=r(.535,.876)*width
      face(x-width*.431+length/2,z+.002,b+height*(.68-j*.085),length,.006,metal)
    }
    if(i%2===0)for(let j=-2;j<=2;j++)
      face(x+width*j*.151,z+.002,b,.003,height*.194,0x8a7352)
    disc(x,z+.004,b+height-.013,.009,r.pick([s.spot,s.ink,brass]),T.enamel,6)
  }
  m.observe?.(first,'bulletinBoard')
}

export function dado(m,room,z,s){
  const {lining}=room.subdivision
  const {box,face}=fittingFrame(m,z,room.y)
  const t=z.d/2,x=-.69,w=z.w-1.59
  const panel=lining==='panel',tile=lining==='tile'
  const start=m.n,c=panel?s.wood:tile?s.tile:scale(s.wall,.714)
  face(x,t+.012,.104,w-.05,.873,c,panel?T.wainscot:tile?T.wallTile:T.limewash,0,w/1.13,.926)
  box(x,t+.023,.939,w-.027,.069,.038,panel?s.trim:s.ink,panel?T.wood:T.enamel)
  if(panel){
    const bays=Math.round(w/.788)
    for(let i=0;i<=bays;i++)box(x+(w-.081)*(i/bays-.5),t+.023,.122,.034,.819,.021,s.trim,T.wood)
    m.observe?.(start,'wainscot')
  }
}

export function letterBoxes(g,f,s){
  const {box,face,m}=g,first=m.n
  const rows=Math.ceil(f.letters.length/f.cols)
  const y=f.h-.049-rows*.167
  for(const side of [-1,1])box(side*(f.w/2-.056),0,0,.038,y,.244,metal,T.metal)
  box(0,0,y-.036,f.w,f.h-y+.036,f.d,metal,T.metal,0,true)
  box(0,0,f.h-.034,f.w+.027,.034,.336,s.wood,T.wood)
  for(const [i,label] of f.letters.entries()){
    const x=(i%f.cols-(f.cols-1)/2)*.355,b=y+.167*Math.floor(i/f.cols),z=f.d/2
    box(x,z,b,.341,.155,.009,(i%3?steel:s.ink),T.enamel)
    face(x,z+.006,b+.102,.284,.019,0x241d17,T.solid)
    box(x,z+.011,b+.122,.289,.009,.029,steel,T.metal)
    box(x-.073,z+.008,b+.026,.141,.053,.011,ivory,T.paper)
    lettering(m,g.q(x-.073,z+.015),g.u,g.y+b+.031,.071,.041,label)
    g.disc(x+.113,z+.013,b+.05,.018,brass,T.metal,7)
    if((i+f.letters.length)%3===1)
      box(x+.012,z+.029,b+.091,.197,.01,.063,ivory,T.paper,.074)
  }
  m.observe?.(first,'mailbox')
}

// The shaft is common to the stack. A branch, collar and two clips
// attach the discharge stack to the wall behind the bathroom suite.
export function wetServices(m,room,z){
  const g=fittingFrame(m,{p:z.shaft,u:z.u},room.y)
  const h=room.stairs.ceiling,first=m.n
  const paint=z.brief.year<1960?0x494d49:0xaaa99e
  g.pole(0,0,0,h,.055,paint,T.enamel,8,.055,false)
  g.rod(0,0,.267,.391,0,.322,.033,paint,T.enamel,7)
  m.observe?.(first,'plumbingPipe')
  const collar=m.n
  g.pole(0,0,.196,.139,.069,steel,T.metal,8)
  for(const y of [.61,h-.337]){
    g.pole(0,0,y,.031,.061,metal,T.metal,7)
    g.box(-.052,0,y-.009,.028,.05,.147,metal,T.metal)
  }
  m.observe?.(collar,'pipeFitting')
}

export function airer(g,f,s){
  const {box,m,rod}=g,first=m.n,r=random(f.laundry)
  for(const side of [-1,1]){
    const z=.177*side
    for(const hand of [-1,1]){
      rod(.364*hand,z,.018,-.354*hand,z,.805,.013,steel,T.metal,5)
      box(.356*hand,z,0,.055,.033,.044,metal,T.metal)
    }
    rod(-.391,z,.805,.391,z,.805,.012,ivory,T.enamel,5)
  }
  for(let j=0;j<9;j++){
    const x=(j-4)*.091
    rod(x,-.187,.804,x,.187,.804,.0065,steel,T.metal,4)
    if(j%2||r()<.283)continue
    const c=r.pick([s.spot,s.ink,ivory,s.fabric]),h=r(.284,.592)
    box(x,0,.815-h,.027,h,.303,c,T.knit)
    box(x,0,.823-h,.029,.032,.304,ivory,T.cloth)
  }
  m.observe?.(first,'dryingRack')
}
