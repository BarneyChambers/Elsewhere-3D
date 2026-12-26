import {scale} from '../geo.js'
import {T} from '../mesh.js'
import {brass,ivory} from '../fitting-tools.js'
import {binding,displayPiece,tabs,localPrint} from './traces.js'
import {opened} from './goods.js'

function tambour(g,w,d,h,s,bay){
  const {face,box,disc}=g
  const {plan,reduced}=bay,c=binding(plan),z=d*.5-.031
  const wood=scale(s.wood,1.14),low=h<1
  box(0,z-.018,.004,w-.009,h-.01,.035,wood,T.wood)
  face(0,z,.026,w-.052,h-.049,s.wood,T.wood)
  const y=h*(low?.41:.447)
  if(!reduced){
    const n=Math.ceil(h/.094)
    for(let i=1;i<n;i++)face(0,z+.002,i*h/n,w-.053,.006,s.trim)
    for(const a of [-1,1])face(a*(w*.5-.047),z+.004,.039,.023,h-.078,wood,T.wood)
  }
  const ribbon=plan.hand*w*.247
  face(ribbon,z+.007,.016,.063,h-.032,c,T.knit)
  if(plan.phase!==0)face(0,z+.009,y-.021,w-.024,.061,c,T.knit)
  box(0,z+.012,y,.197,.029,.029,brass,T.brass)
  face(ribbon,z+.012,y-.12,.1,.162,bay.dusty?0xc8ae82:ivory,T.solid)
  disc(ribbon,z+.015,y+.01,.028,brass,T.brass,7)
  if(!reduced){
    face(ribbon,z+.017,y-.103,.077,.022,c,T.cloth)
    face(ribbon,z+.017,y-.063,.053,.008,s.trim)
  }
}

function drawers(g,w,z,base,h,s,bay,n){
  const {box,face}=g
  for(let i=0;i<n;i++){
    const y=base+i*h/n,b=h/n-.013
    const c=i%2?s.wood:scale(s.wood,1.1)
    if(bay.reduced){
      face(0,z-.028,y,w-.008,b,c,T.wood)
      face(0,z-.009,y+b*.46,.124,.024,brass,T.brass)
      continue
    }
    box(0,z-.044,y,w-.008,b,.032,c,T.wood)
    face(0,z-.026,y+.021,w-.069,b-.042,scale(c,.877),T.wood)
    box(0,z-.018,y+b*.46,.124,.024,.033,brass,T.brass)
  }
}

function niche(g,w,d,h,s,bay,tall){
  const {box,face,flat,subframe}=g
  const {plan,reduced,dusty}=bay
  const z=d*.5,c=binding(plan)
  // Keep the low press clear of window sills. Its display sits forward,
  // while tall wardrobes have a recessed bay between doors and drawers.
  const b=tall?h*[.535,.483,.551][plan.phase]:h
  const shelf=tall?b+.437:h
  if(tall){
    drawers(g,w,z,.006,b-.024,s,bay,reduced?1:plan.phase===1?2:3)
    box(0,0,b-.024,w,.024,d,scale(s.wood,1.25),T.wood)
    box(0,0,shelf,w,.032,d,s.wood,T.wood)
    face(0,-z+.014,b,w,shelf-b,scale(s.wall,.828),T.wood)
    drawers(g,w,z,shelf+.032,h-shelf-.025,s,bay,1)
    if(!reduced){
      face(0,z+.002,shelf+.003,w,.014,c,T.knit)
      face(0,z-.023,shelf+.089,w-.084,h-shelf-.148,scale(s.wood,.793),T.wood)
    }
  }else drawers(g,w,z,.005,h-.051,s,bay,2)
  const edge=tall?b-.065:b-.102
  face(0,z-.019,edge,.176,.061,c,T.knit)
  tabs(g,0,z-.018,edge+.009,plan,false)
  const centre=z-.188
  if(!reduced){
    flat(0,centre,b+.001,w-.038,.294,dusty?0xb4906a:scale(s.wall,.83),T.knit)
    flat(0,centre+.134,b+.003,w-.038,.014,c,T.knit)
    if(dusty)for(let j=0;j<5;j++)flat((j-2)*w*.163,centre-.124+(j%2)*.028,b+.003,.046,.012,0xd4be9b,T.solid)
  }
  const turn=(((plan.seed>>>12)%23)-11)*.009
  const offset=(((plan.seed>>>17)%11)-5)*(w-.443)*.074
  displayPiece(subframe(offset,centre,b+.004,turn),bay)
}

export function householdPress(g,f,s,bay){
  const {w,d,h}=f,{box,subframe,m}=g,start=m.n
  const tall=bay.plan.tall,base=.086,top=h-.046
  const hand=bay.plan.hand,wood=f.painted?0xb3562d:s.wood
  const rim=.039,centre=.034,inside=w-rim*2-centre
  const side=Math.max(inside*.42,.445),main=inside-side
  const depth=d-.036,H=top-base
  const bayX=hand*(main+centre)/2,mainX=-hand*(side+centre)/2
  box(0,0,0,w-.075,base,d-.102,s.trim,T.wood)
  box(0,0,base-.026,w,.026,d,wood,T.wood)
  if(!tall&&bay.goods!==null){
    // On a low press you look down into the top tray after reaching it.
    // Keep a solid lip within the original top and clear of the sill.
    box(bayX+hand*(rim-centre)*.5,0,top,side+rim+centre,.046,d,wood,T.wood)
    box(-hand*(w-rim)*.5,0,top,rim,.046,d,wood,T.wood)
    for(const z of [-1,1])box(mainX,z*(d-.032)*.5,top,main,.046,.032,wood,T.wood)
  }else box(0,0,top,w,.046,d,wood,T.wood)
  box(0,-d*.5+.015,base,w-.046,H,.03,scale(s.wood,.56),T.wood)
  for(const a of [-1,1])box(a*(w-rim)*.5,0,base,rim,H,d,wood,T.wood)
  box(hand*(main-side)*.5,0,base,centre,H,d,wood,T.wood)
  niche(subframe(bayX,.013,base),side,depth,tall?H:h-base,s,bay,tall)
  const storage=subframe(mainX,.013,base)
  if(bay.goods===null)tambour(storage,main,depth,H,s,bay)
  else{
    if(tall)localPrint(storage.subframe(0,-depth*.5+.011,H-.826),bay)
    opened(storage,main,depth,H,s,bay,tall)
  }
  m.observe?.(start,tall?'wardrobe':'cabinet')
}

// Keep the centre of the bed and both sides free. No invented pickup
// sits on the mattress. The thread, covers and liner match the press.
export function footFolio(frame,f,bay){
  const g=f.head?frame:frame.subframe(0,0,0,-Math.PI/2)
  const {plan,reduced,dusty}=bay
  const w=f.head?f.w:f.d,d=f.head?f.d:f.w
  const {phase,hand}=plan,c=binding(plan),trim=scale(c,.58)
  const paper=dusty?0xd0af7f:0xf1dfc1
  const x=hand*(w-.72)*.28,z=d*.242
  const h=f.h+.071
  const folio=g.subframe(x,z,h,phase===2?-.115*hand:phase===1?.079*hand:0)
  const {box,flat,face}=folio
  if(phase===0){
    // A folded woven runner at the foot of the bed.
    const span=Math.min(.893,w*.754)
    box(0,0,0,span,.042,.239,c,T.knit)
    for(const k of [-1,1])flat(0,k*.077,.044,span-.025,.018,ivory,T.knit)
    tabs(folio,0,0,.045,plan,true)
    return
  }
  // The closed portfolio has a strap over both covers. A hurried exit
  // leaves its lid open and a loose ribbon across the blank lining.
  box(0,0,0,.555,.061,.341,trim,T.cloth)
  flat(0,0,.062,.497,.302,paper,T.solid)
  face(0,.173,.009,.107,.041,brass,T.brass)
  if(phase===1){
    box(0,0,.063,.567,.027,.348,c,T.cloth)
    flat(0,0,.092,.064,.349,trim,T.knit)
    flat(0,.037,.094,.162,.091,brass,T.brass)
    tabs(folio,0,.037,.095,plan,true)
  }else{
    box(0,-.163,.057,.561,.302,.029,c,T.cloth)
    face(0,-.146,.087,.511,.24,paper,T.knit)
    for(const k of [-1,1]){
      flat(k*.123,.022,.064,.041,.309,c,T.knit,.19*k)
      face(k*.137,-.142,.089,.032,.234,trim,T.knit)
    }
    localPrint(folio.subframe(0,-.139,.119),bay)
    face(0,-.143,.297,.157,.051,c,T.knit)
    tabs(folio,0,-.141,.301,plan,false)
    if(!reduced){
      flat(.036,.123,.067,.301,.021,brass,T.knit,-.34)
      flat(-.124,.09,.067,.103,.059,brass,T.brass)
    }
  }
}
