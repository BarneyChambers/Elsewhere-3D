import {T} from './mesh.js'
import {scale} from './geo.js'
import {black,brass,ivory,metal,steel} from './fitting-tools.js'
import {clinicalTrim} from './medical-fittings.js'
import {framedOpening} from './pocket-doors.js'
import {framedPrint,lettering} from './interior-art.js'

function partition(g,f,s,r){
  const {w,h,d,kind}=f,{box,flat,face}=g
  const glass=kind==='glass',tile=kind==='tile',paper=kind==='shoji'
  const steelFrame=glass||kind==='steel'
  const trim=steelFrame?metal:s.trim,post=glass?.057:.068
  const patterned=paper||['lattice','woven','mashrabiya','jali'].includes(kind)
  const wall=tile?0xc5c5b5:paper?0xf0e7cd:kind==='adobe'?0xccac86:s.wall
  // At street distance the glazing and openings still show through the
  // exterior. The battens, latches and framing are below a pixel here.
  if(g.m.streetBlock||g.m.coarse&&tile){
    const cloth=paper?T.frosted:kind==='jali'?T.fret:kind==='woven'?T.knit:T.screen
    box(0,0,.006,w,h-.01,d,wall,glass?T.partitionGlass:patterned?cloth:tile?T.wallTile:T.limewash)
    if(f.hallFace)face(0,d/2+.002,.006,w,h-.01,s.wall,T.limewash)
    if(f.frame)box((w+framedOpening)/2,0,2.117,framedOpening,h-2.117,d,wall,T.limewash)
    return
  }
  const base=glass?.873:patterned?.344:h-.01
  const fabric=tile?T.wallTile:kind==='adobe'?T.clay:glass?T.wainscot:T.limewash
  box(0,0,.006,w,base,d-.009,wall,fabric)
  // Continue the apartment finish round the entry. The tiles face the
  // basin and the little framed print faces the household.
  if(f.hallFace){
    face(0,d/2,.006,w,base,s.wall,T.limewash)
    box(0,d/2+.012,1.227,.836,.67,.023,trim,T.wood)
    face(0,d/2+.026,1.249,.792,.626,ivory,T.cloth)
    framedPrint(g.m,g.q(0,d/2+.029),g.u,g.y+1.302,.686,.52,s,r,r()<.5?'traveller':'garden')
  }
  if(patterned||glass){
    const n=Math.max(1,Math.round(w/(paper?.74:glass?1.37:.72)))
    const interval=w/n
    for(let i=0;i<n;i++){
      const x=w*((i+.5)/n-.5)
      const skin=glass?T.partitionGlass:paper?T.frosted:kind==='jali'?T.fret:kind==='woven'?T.knit:T.screen
      const c=glass?0x91b2c0:paper?ivory:s.wood
      face(x,0,base,interval,h-base,c,skin,0,1,paper?1:2)
      if(i)box(x-interval/2,0,base,post,h-base,d+.004,trim,T.wood)
      if(glass){
        for(const y of [1.12,1.173])face(x,.001,y,interval,.024,0xcdcdc6,T.frosted)
        for(const k of [-1,1])g.rod(x-.137*k,.003,1.55,x-.02*k,.003,1.71,.004,0xacc3c3,T.metal,4)
      }
      if(paper)for(let k=1;k<4;k++)box(x+(k/4-.5)*interval,0,base,.018,h-base,d*.414,trim,T.wood)
    }
    const spacing=paper?.386:.897
    if(!glass)for(let y=base+spacing;y<h;y+=spacing)box(0,0,y,w,.021,d*.423,trim,T.wood)
    box(0,0,base-.031,w,.066,d,trim,glass?T.metal:T.wood)
  }
  const band=steelFrame?T.metal:T.wood
  for(const y of [.016,h-.098]){
    if(g.m.lightDetail){
      for(const sign of [-1,1])face(0,sign*(d/2+.007),y,w,.079,trim,band,sign===1?0:Math.PI,w/2,.04)
    }else box(0,0,y,w,.079,d+.014,trim,band)
  }
  // The capping posts project past the cut face. Flush end grain and
  // plaster at a return used to compete for the same depth samples.
  for(const sign of [-1,1])box(sign*(w-post+.012)/2,0,0,post+.012,h,d+.016,trim,band)
  if(kind==='clinical')clinicalTrim(g,f,s)
  if(!f.frame)return
  const door=framedOpening,x=(w+door)*.5
  const transom=kind==='clinical'
  box(x,0,2.165,door,h-2.165,d-.018,glass?0x71878c:transom?0xb4c6c2:wall,glass?T.partitionGlass:transom?T.frosted:fabric)
  for(const hand of [-1,1])
    box(x+hand*(door-.049)/2,0,0,.067,h,d+.057,trim,steelFrame?T.metal:T.wood)
  box(x,0,2.117,door,.082,d+.052,trim,steelFrame?T.metal:T.wood)
  const threshold=g.m.n
  flat(x,0,.021,door,.151,trim,T.wood)
  g.m.observe?.(threshold,'threshold')
  if(f.letter){
    box(x,d/2,2.232,.297,.239,.043,metal,T.metal,0,true)
    lettering(g.m,g.q(x,d/2+.023),g.u,g.y+2.268,.217,.171,f.letter)
  }
  if(f.pocket)return
  if(paper||kind==='lattice'||tile){
    // The pocket panel is drawn parked, clear of the walkable opening.
    const width=Math.min(w-.16,1.326)
    box(w/2-width/2-.094,d/2+.014,.026,width,2.067,.037,tile?0xaab7b6:s.wood,tile?T.frosted:T.wood)
    box(w/2-.218,d/2+.041,.949,.037,.212,.029,steel,T.metal)
  }else{
    box(w/2-.172,d/2+.008,1.043,.102,.151,.02,ivory,T.porcelain)
    box(w/2-.172,d/2+.025,1.079,.043,.068,.024,metal,T.enamel)
  }
}

function files(g,f,r){
  const {w,d,h}=f,{box,face}=g,z=d/2
  const tint=r.pick([0x778179,0x787f80,0x66685b,0x695848,0xa3a090])
  box(0,0,0,w,h,d,scale(tint,.74),T.metal)
  const n=Math.max(2,Math.round(h/.376))
  for(let i=0;i<n;i++){
    const b=(i+.5)*h/n
    box(0,z,b-h/n*.452,w-.026,h/n*.904,.021,tint,T.metal)
    face(0,z+.012,b+.024,.142,.064,ivory,T.paper)
    box(0,z+.021,b-.059,.196,.032,.041,black,T.metal)
    g.disc(w*.323,z+.016,b+.034,.014,steel,T.metal,6)
  }
  for(let i=0;i<r.int(1,4);i++){
    const a=r(-.154,.14)
    box(.046,-.038,h+i*.041,.25,.04,.317,ivory,T.paper,a)
    box(.046,-.038,h+i*.041+.04,.27,.004,.321,r.pick([0xb0804d,0x56687c,0x515d50]),T.cloth,a)
  }
}

export function partitions(g,f,s,r){
  const witness=g.m.n
  if(f.type==='partition'){
    partition(g,f,s,r)
    g.m.observe?.(witness,f.partial?'divider':'partition')
    if(f.frame==='bedroom'||f.frame==='bathroom')g.m.observe?.(witness,f.frame)
  }else if(f.type==='files'){
    files(g,f,r)
    g.m.observe?.(witness,'files')
  }
  else if(f.type==='counter'&&f.service){
    const {w,d,h}=f,{box}=g
    box(0,0,0,w-.068,h-.078,d-.036,s.wood,T.wood)
    box(0,0,h-.079,w,.079,d,0x526371,T.slab)
    for(let j=0;j<5;j++)box(-.427,.098,h+j*.026,.238,.026,.304,j%2?ivory:s.ink,T.paper,r(-.089,.081))
    box(.325,.091,h+.002,.298,.068,.189,black,T.enamel)
    box(.325,.086,h+.071,.316,.063,.068,metal,T.enamel)
    box(0,d*.5,h-.326,w*.37,.143,.016,brass,T.brass)
  }else return false
  return true
}
