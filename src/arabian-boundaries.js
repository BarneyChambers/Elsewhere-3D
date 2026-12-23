import {districtFor} from '../Elsewhere/src/districts.js'
import {add,dist,hash,scale} from './geo.js'
import {T} from './surfaces.js'
import {courtyardHome} from './arabian-gates.js'

const brass=0xc8995d

// Keep the surveyed fence height, section widths and material for debris.
// A timber screen breaks with its rails. A stone plinth stays on the plot.
export function gardenScreen(f){
  const q=districtFor(f.tags)
  if(!courtyardHome(q))return
  const clay=f.tags['building:material']==='adobe',seed=hash(f.tags['addr:street']||f.id)
  const c=clay?0xb57950:q.district==='coastal'?0xdfcfb0:0xceac81
  const glaze=[0x104a4d,0x774126,0x264563,0x85402a][seed%4]
  if(q.district==='villas'){
    const colour=[0xe6c995,0xd2b58d,0xe4cec2,0xf0dcb7][(seed>>>5)%4]
    const wood=[0x663826,0x365352,0x663823][(seed>>>3)%3]
    return {villa:true,c:colour,glaze,trim:0xffeacb,wood}
  }
  return {c,glaze,trim:clay?0xeac691:0xf1dfbf,wood:clay?0x673216:0x4e3525}
}

export function courtPier(tile,p,u,style,y,gate){
  const {h,kind,court:{c,glaze,trim,wood}}=style
  const timber=!gate&&(kind==='picket'||kind==='rail')
  const w=gate?.361:timber?.123:.269,top=y+h+(gate?.19:.062)
  const m=tile.base
  m.box(p,y-.113,w,top-y+.113,w,timber?wood:c,timber?T.wood:T.limewash,u)
  if(!gate&&timber)return
  if(gate&&style.court.villa){
    // A warm strip beneath the cap lights the existing opening. Short
    // stone courses keep it within the old gatepost footprint and height.
    m.box(p,top,w-.032,.068,w-.032,0xffcd82,T.shopLamp,u)
    m.box(p,top+.068,w+.059,.076,w+.059,trim,T.ashlar,u,true)
    const n=tile.near
    n.box(p,top-.174,w+.016,.132,w+.016,glaze,T.limewash,u)
    for(const s of [-1,1])n.panel(add(p,[-u[1],u[0]],s*.194),u,top-.16,w-.042,.104,glaze,T.azulejo,3,1)
    n.box(p,top-.042,w+.011,.042,w+.011,brass,T.brass,u)
    return
  }
  m.box(p,top,w+.059,.071,w+.059,trim,T.ashlar,u)
  if(gate){
    m.box(p,top+.071,w*.816,.073,w*.816,c,T.limewash,u)
    tile.near.box(p,top-.078,w+.009,.073,w+.009,glaze,T.azulejo,u)
  }
}

export function courtSection(style,len,ribbon,top,stain){
  const {court:{c,glaze,trim,wood,villa},kind,h}=style
  const timber=kind==='rail'||kind==='picket',iron=kind==='iron'
  const w=timber?.051:.13,body=timber?scale(wood,.73)+scale(stain,.27):c,cap=timber?scale(wood,1.31):trim
  const foot=villa?h*(timber?.61:iron?.497:.694):h*(timber?kind==='rail'?.234:.518:iron?.373:.652)
  const count=Math.max(3,Math.round(len/.208))
  for(const sign of [-1,1]){
    ribbon(w*sign,timber?.069:-.125,foot,body,timber?T.boards:T.limewash,len*.571,foot*.361)
    ribbon((w+.009)*sign,foot-.033,foot+.044,timber?cap:glaze,timber?T.wood:T.azulejo,count,1)
    ribbon((w+.014)*sign,h-.076,h,cap,timber?T.wood:T.ashlar,len*.517,.083)
  }
  top(w+.009,foot+.044,cap,timber?T.wood:T.ashlar,len*.519)
  if(villa&&h-foot<.413){
    const repeats=Math.max(2,Math.round(len/.248))
    ribbon(0,foot+.033,h-.065,iron?0x403328:wood,T.fret,repeats,1)
  }else ribbon(0,foot+.033,h-.065,iron?0x453932:wood,T.screen,count,Math.max(1,Math.round((h-foot)/.213)))
  top(w+.014,h,cap,timber?T.wood:T.ashlar,len*.519)
}

// The searchable point is still the face of the slot. A masonry reveal
// bridges the deeper setback required when the adjoining screen is a hedge.
export function courtPost(tile,plan,a,front,mid,court){
  const {out,u,facing,f}=plan,{c,glaze}=court
  const m=tile.base,n=tile.near,d=dist(a,front),p=z=>add(front,out,z)
  const no=f.tags['addr:housenumber']
  m.box(p(-d*.5),mid-.173,.349,.356,d-.012,c,T.ashlar,u)
  m.box(p(-.019),mid+.167,.377,.046,.104,glaze,T.ashlar,u,true)
  n.panel(front,u,mid-.149,.323,.293,brass,T.brass)
  n.panel(p(.008),u,mid+.064,.253,.038,0x211c17,T.dark)
  n.box(p(.017),mid+.104,.266,.019,.058,glaze,T.metal,u,true)
  if(no)tile.label(p(.014),facing,mid-.121,.281,.151,no,glaze,-1,{rtl:true,ink:0xf5dfaa})
}
