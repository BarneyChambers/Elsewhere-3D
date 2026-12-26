import {add,at,basis,dist2,dot,hash,inShape,normal,random,rect,scale,TAU} from './geo.js'
import {T} from './mesh.js'
import {interiorCaption} from './ticket-captions.js'
import {interiorNotice} from './interior-notices.js'
import {companies} from './companies.js'
import {mural,poster} from './frontage.js'
import {reserved} from './stairs.js'
import {homeStory,placeKind} from './places.js'
import {plateFor,goldCorner} from './neighbourhood/plates.js'

// The address and storey seed the design independently of the floor plan,
// saves and loot rolls. Thread a single accent through linen, paint and print.
const palettes=[
  [0x306965,0xbd592d,0xc3c2ad,0x624639], // sea green / burnt orange
  [0x9d3f33,0xd09343,0xcdb9a3,0x553e31],
  [0x43586b,0xc36c39,0xb8bfbe,0x6f5744],
  [0x656e42,0xb34632,0xc8c3a8,0x574031],
  [0xa0612c,0x43615c,0xcebeac,0x56423a]
]
export function interiorStyle(room){
  const r=random(hash('keepsakes',room.salt))
  const kind=placeKind(room),home=kind==='home',scene=home?homeStory(room):kind
  const [ink,spot,wall,trim]=palettes[r.int(0,palettes.length-1)]
  if(home&&room.tier<0)return {scene,ink:scale(ink,.77),spot,wall:scale(wall,.773),trim,home,sparse:r()<.474,print:r.int(0,3)}
  if(home&&room.tier>0)return {scene,ink,spot,wall:scale(wall,1.112),trim:0x523621,home,sparse:r()<.078,print:r.int(0,3)}
  const shop=room.level?undefined:companies[room.company]
  return {scene,photo:!!shop?.stock.includes('camera'),ink:shop?.ink??ink,spot:shop?.trim??spot,wall,trim,home,sparse:r()<.24,print:r.int(0,3)}
}

// Project each fitting into wall space. Curtains must end above a worktop
// and pictures should be visible past a tall cupboard or screen.
export function furnishingHeight(room,p,u,w,d){
  const v=normal(u)
  let height=0
  for(const f of room.fittings){
    const dx=f.p[0]-p[0],dz=f.p[1]-p[1]
    const x=Math.abs(dot(f.u,u)),z=Math.abs(dot(f.u,v))
    if(Math.abs(dx*u[0]+dz*u[1])>(w+f.w*x+f.d*z)*.5||Math.abs(dx*v[0]+dz*v[1])>(d+f.w*z+f.d*x)*.5)continue
    const top=f.gallery||f.uppers?2.68:f.type==='desk'||f.type==='kitchen'?1.49:f.h
    height=Math.max(height,top)
  }
  return height
}

// Fit prints to the solid piers *between* windows. Work in inward-facing
// coordinates so the picture always reads left to right, even upstairs.
export function pictureSpots(room){
  const r=random(hash('piers',room.salt)),options=[]
  for(const wall of room.walls){
    const {a,u,inward,len}=wall
    const right=dot(inward,normal(u))>0?u:[-u[0],-u[1]]
    let left=0
    for(let i=0;i<=wall.holes.length;i++){
      const cut=wall.holes[i],end=cut?cut.x-cut.w*.5:len
      const w=Math.min(1.14,end-left-.45),x=(left+end)/2
      if(cut)left=cut.x+cut.w*.5
      if(w<.43)continue
      const p=add(add(a,u,x),inward,.111)
      options.push({p,u:right,w,score:Math.min(w,.9)+r(0,.52)})
    }
  }
  options.sort((a,b)=>b.score-a.score)
  const spots=[],count=room.hall?1:room.store?3:2
  for(const o of options){
    if(spots.some(s=>dist2(o.p,s.p)<11))continue
    const {p,u,w}=o
    if(reserved(room.stairs,p,u,w,.17)||!rect(p,u,w,.066).every(q=>inShape(q,room)))continue
    if(furnishingHeight(room,p,u,w+.12,1.02)>=1.22)continue
    spots.push(o)
    if(spots.length===count)break
  }
  return spots
}

const cream=0xe9d2a2,dark=0x243437,brass=0xca9752
const chalkboard={coffee:'cafe',restaurant:'cafe',pub:'pub',bakery:'cafe',books:'archive',school:'archive',
  medical:'medical',salon:'salon',hardware:'wheel',auto:'wheel',clothes:'thread',bank:'bank'}
const symbols=new Set(Object.values(chalkboard))
const titles={coffee:'CAFE',restaurant:'MENU',pub:'ALES',bakery:'BAKERY',books:'BOOKS',school:'READ',
  medical:'AID',salon:'SALON',hardware:'TOOLS',auto:'TYRES',clothes:'CLOTH',bank:'BANK'}
// Hand-lettered shop cards. Stroke endpoints are pairs on a four by six
// grid. The small alphabet shares the room material and works in workers.
const strokes={
  0:'103041453616050110',1:'052620 0040',2:'051636454433100040',3:'063645443323 3342413000',
  4:'360242 3630',5:'460603334241301001',6:'4516050110304142330313',7:'064620',
  8:'103041423313020110 1304051636454433',9:'1030414536160504133344',
  G:'45361605011030414323',P:'00063645443303',V:'062046',W:'0600234046',X:'0640 0046',
  J:'064641301001',Q:'103041453616050110 2240',Z:'06460040',
  A:'002640 1232',B:'00063645433303 33424000',C:'4536160501103041',D:'00062645412000',E:'46060040 0333',F:'460600 0333',H:'0006 4046 0343',
  I:'0646 2620 0040',K:'0006 460340',L:'060040',M:'0006234640',N:'00064046',O:'103041453616050110',
  R:'00063645443303 2340',S:'45160604034341401001',T:'0646 2620',U:'060110304146',Y:'062346 2320'
}
export function lettering(m,p,u,y,w,h,text,limit=h){
  const cell=m.words?.(text)
  if(cell)return interiorCaption(m,cell,p,u,y+h*3/7,w,limit)
  const unit=Math.min(w/(text.length*6),h/7),pt=basis(p,u)
  const q=(x,b)=>at(pt((x-text.length*3+1)*unit,0),y+b*unit)
  for(let i=0;i<text.length;i++)for(const stroke of strokes[text[i]].split(' ')){
    for(let j=2;j<stroke.length;j+=2){
      const x=i*6+Number(stroke[j-2]),a=Number(stroke[j-1])
      const X=i*6+Number(stroke[j]),b=Number(stroke[j+1])
      const k=.495/Math.hypot(X-x,b-a),dx=(X-x)*k,dy=(b-a)*k
      m.quad(q(x-dx+dy,a-dy-dx),q(X+dx+dy,b+dy-dx),q(X+dx-dy,b+dy+dx),q(x-dx-dy,a-dy+dx),cream)
    }
  }
}
// An original set of small screen prints. Pigment layers sit just above
// the mat. Give the sun a round silhouette even on portrait-format cards.
export function framedPrint(m,p,u,y,w,h,style,r,scene){
  const {ink,spot}=style,pt=basis(p,u)
  const q=(x,v,z)=>at(pt((x-.5)*w,z),y+h*v)
  const band=(x,b,width,height,z,c)=>m.panel(pt((x-.5)*w,z),u,y+h*b,w*width,h*height,c,T.cloth)
  const tri=(a,b,c,z,color)=>m.tri(q(...a,z),q(...b,z),q(...c,z),color)
  const disk=(x,v,rad,z,color)=>{
    const atAngle=a=>q(x+Math.cos(a)*rad,v+Math.sin(a)*rad*w/h,z)
    const n=rad<.046?5:rad>.3?24:14
    for(let i=0;i<n;i++)m.tri(q(x,v,z),atAngle(TAU*i/n),atAngle(TAU*(i+1)/n),color)
  }
  if(scene==='clock'){
    band(.5,0,1,1,0,ink)
    disk(.5,.5,.445,.002,brass);disk(.5,.5,.411,.004,cream)
    for(let j=0;j<12;j++){
      const a=TAU*j/12
      disk(.5+Math.cos(a)*.348,.5+Math.sin(a)*.348,j%3?.014:.027,.006,dark)
    }
    const hour=r.int(0,11)*TAU/12
    const dx=.021*Math.cos(hour),dy=.021*Math.sin(hour)
    tri([.5-dx,.5+dy],[.5+dx,.5-dy],[.5+.216*Math.sin(hour),.5+.216*Math.cos(hour)],.008,dark)
    tri([.519,.472],[.488,.511],[.247,.69],.009,dark)
    disk(.5,.5,.041,.012,spot)
    return
  }
  if(symbols.has(scene)){
    band(.5,0,1,1,0,dark)
    if(scene==='wheel'){
      disk(.5,.704,.213,.002,cream)
      disk(.5,.704,.134,.004,ink)
      disk(.5,.704,.059,.006,brass)
      for(let i=0;i<6;i++)disk(.5+Math.cos(i*TAU/6)*.099,.704+Math.sin(i*TAU/6)*.099*w/h,.02,.008,dark)
    }else if(scene==='bank'){
      for(let i=0;i<4;i++)band(.32+.12*i,.585,.058,.194,.004,cream)
      band(.5,.526,.586,.042,.004,cream)
      tri([.19,.796],[.5,.913],[.81,.796],.004,brass)
    }else if(scene==='pub'){
      m.quad(q(.381,.535,.004),q(.619,.535,.004),q(.693,.855,.004),q(.307,.855,.004),brass)
      band(.5,.831,.394,.054,.006,cream)
    }else if(scene==='thread'){
      band(.5,.564,.341,.28,.002,spot)
      for(const b of [.529,.835])band(.5,b,.471,.039,.004,cream)
      for(let i=0;i<5;i++)band(.5,.59+i*.046,.33,.009,.006,dark)
    }else if(scene==='cafe'){
      // Enamel cup chalked above a menu, with a band for the specials.
      disk(.69,.7,.124,.002,cream);disk(.69,.7,.082,.004,dark)
      band(.445,.58,.38,.209,.006,cream)
      band(.445,.761,.33,.023,.008,spot)
      band(.473,.535,.587,.025,.002,cream)
      for(const x of [.37,.46,.55])tri([x,.83],[x+.034,.83],[x+.04,.93],.003,brass)
    }else if(scene==='medical'){
      band(.5,.53,.135,.347,.002,cream)
      band(.5,.64,.414,.123,.004,cream)
    }else if(scene==='archive'){
      for(const s of [-1,1]){
        const outer=.5+.301*s
        m.quad(q(.5,.54,.003),q(outer,.606,.003),q(outer,.883,.003),q(.5,.808,.003),cream)
      }
      band(.5,.557,.014,.245,.006,brass)
    }else{
      band(.5,.536,.35,.37,.002,cream)
      for(let i=0;i<3;i++){
        const b=.548+i*.113
        m.quad(q(.325,b,.004),q(.675,b+.071,.004),q(.675,b+.125,.004),q(.325,b+.054,.004),i===1?ink:spot)
      }
    }
    band(.5,.455,.84,.018,.002,brass)
    band(.5,.069,.84,.013,.002,brass)
    const title=titles[style.scene]
    const height=Math.min(.288*h,.84*w*7/(6*title.length))
    lettering(m,pt(0,.005),u,y+h*.269-height*3/7,.84*w,height,title,.304*h)
    return
  }
  const sea=['traveller','transit','hotel'].includes(scene),sky=r()<.48?0xe6a557:0x86a2a0
  band(.5,0,1,1,0,sky)
  disk(r(.25,.74),.735,.166,.002,cream)
  for(let i=0;i<3;i++){
    const x=.13+i*.317
    tri([Math.max(0,x-.41),.365],[x,r(.55,.79)],[Math.min(1,x+.43),.365],.004+i*.001,i===1?spot:scale(ink,1.42))
  }
  band(.5,0,1,.399,.008,ink)
  for(let i=0;i<6;i++)band(r(.21,.79),.066+i*.051,r(.13,.36),.012,.01,i%2?dark:brass)
  if(sea){
    m.quad(q(.21,.249,.012),q(.74,.249,.012),q(.83,.328,.012),q(.15,.328,.012),dark)
    tri([.18,.35],[.529,.35],[.529,.735],.012,cream)
    tri([.557,.35],[.786,.35],[.557,.632],.012,brass)
  }else{
    for(const x of [.16,.345,.785]){
      const height=r(.34,.62)
      for(let j=0;j<3;j++){
        const b=.061+j*height*.257,s=.14-.024*j
        tri([x-s,b],[x+s,b],[x,b+height*.49],.012,dark)
      }
    }
  }
}

export const markedPicture=(room,spots)=>plateFor(room,()=>spots||pictureSpots(room))

// This is the subject of the first print, even if a notice or clock also
// hangs in the room. Village pubs have a marked menu on their second pier.
export function pictureSubject(room){
  const village=room.finish.shire
  if(village)return village==='home'?'pastoral':'menu'
  if(room.company!=null)return 'mural'
  const {scene}=interiorStyle(room)
  return chalkboard[scene]||(['traveller','transit','hotel'].includes(scene)?'sail':'pines')
}

export function hangPictures(m,room,style){
  const r=random(hash('frames',room.salt))
  const spots=pictureSpots(room),plate=markedPicture(room,spots)
  for(const [i,spot] of spots.entries()){
    // Give the second solid pier to the clock in a clerical office.
    if(room.office&&i===1)return spot
    const {p,u}=spot,pt=basis(p,u),notice=i===1&&style.scene==='radio'
    const advertise=i===0&&room.company!=null&&!room.level
    const bill=i===1&&!notice&&(!style.home||style.print%2===1)
    const clock=i===1&&!notice&&!bill
    const w=Math.min(spot.w,advertise?1.923:clock?.49:notice?.596:bill?.824:1.14)
    const tall=chalkboard[style.scene]
    const h=advertise?(w-.085)*.5+.085:clock?w:bill?(w-.085)*1.5+.085:Math.min(1.15,w*(i||tall||w<.8?1.28:.79))
    const y=room.y+1.68-h*.5
    m.box(p,y,w,h,.037,style.trim,T.wood,u,true)
    m.panel(pt(0,.02),u,y+.019,w-.038,h-.038,brass,T.metal)
    m.panel(pt(0,.023),u,y+.026,w-.052,h-.052,cream,T.cloth)
    if(advertise)mural(m,pt(0,.026),u,y+.0425,w-.085,room.company)
    else if(bill)poster(m,pt(0,.026),u,y+.0425,w-.085,style.print,1,0xdfccaf)
    else if(notice)interiorNotice(m,pt(0,.027),u,y+.048,w-.096,h-.096,0xead7b5)
    else framedPrint(m,pt(0,.026),u,y+.051,w-.102,h-.102,style,r,clock?'clock':i?'traveller':tall||style.scene)
    if(i===plate?.index)goldCorner(m,spot,w,h,plate.y)
  }
}
