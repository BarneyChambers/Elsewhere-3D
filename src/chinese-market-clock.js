import {at,basis,normal,scale,TAU} from './geo.js'
import {T} from './surfaces.js'
import {flared} from './chinese-pagodas.js'

const sides=[-1,1],stone=0xd9cdb3,granite=0x988f7e,brass=0xdeb466
const ink=0x243334,jade=0x24625a,cinnabar=0x962f20,umber=0x522920
const axes=u=>[u,normal(u),u.map(x=>-x),normal(u).map(x=>-x)]

// The scrollwork shader leaves its top and bottom rails solid. Give
// each row a complete panel so those rails frame only that row.
function lattice(m,p,u,y,w,h,c,modern,columns,rows){
  if(!modern)return m.panel(p,u,y,w,h,c,T.screen,columns,rows)
  for(let i=0;i<rows;i++)m.panel(p,u,y+h*i/rows,w,h/rows,c,T.fret,columns,1)
}

// The clock occupies the centre of a working fountain. Set the plinth
// inside the eight spouts and keep the name of this market on each face.
function pedestal(tile,k,city){
  const {m,n,p,u,y,q,modern,wharf,wood,tier,roof}=k
  const base=modern?stone:wood
  m.pole(p,y-.137,.458,1.759,granite,T.slab,16,1.674)
  m.pole(p,y+.307,.214,1.686,stone,T.slab,16,1.593)
  m.pole(p,y+.517,.13,1.639,brass,T.brass,16)
  tier(.627,.419,2.488,granite)
  tier(1.034,.181,2.673,stone)
  tier(1.213,.261,2.413,base,modern?T.ashlar:T.wood)
  tier(1.454,3.681,2.024,modern?granite:umber,modern?T.ashlar:T.wood)
  for(const a of sides)for(const b of sides){
    const post=q(a*1.052,b*1.052)
    m.box(post,y+1.195,.391,.389,.391,stone,T.dressedStone,u)
    if(modern){
      m.box(post,y+1.561,.276,3.556,.276,stone,T.ashlar,u)
      n.box(post,y+1.758,.319,.096,.322,jade,T.enamel,u)
    }else{
      m.pole(post,y+1.571,3.561,.143,wood,T.wood,8,.124)
      for(const h of [1.606,4.633])n.pole(post,y+h,.104,.153,brass,T.brass,8)
    }
    m.box(post,y+4.731,.352,.226,.352,wood,T.wood,u)
    n.box(post,y+4.942,.571,.104,.423,brass,T.wood,u)
  }
  const title=city.name&&city.name+(modern?'市场':'市集')
  for(const side of axes(u)){
    const w=basis(p,side),plate=wharf?0x174642:modern?0x952f21:0x712419
    m.panel(w(0,1.024),side,y+1.651,1.777,2.959,ink,T.louver,2,3)
    for(const s of sides){
      lattice(m,w(s*.632,1.044),side,y+1.786,.443,2.737,modern?jade:brass,modern,1,6)
      n.box(w(s*.852,1.062),y+1.631,.047,2.941,.096,brass,T.brass,side)
    }
    m.box(w(0,1.097),y+1.807,.79,2.689,.142,wood,T.wood,side,true)
    m.panel(w(0,1.174),side,y+1.841,.728,2.616,brass,T.brass)
    if(title)tile.label(w(0,1.186),side,y+1.876,.657,2.545,title,plate,1,{vertical:true,ink:0xffe4aa})
    for(const h of [1.561,4.544])m.box(w(0,1.078),y+h,1.862,.12,.211,base,T.wood,side,true)
  }
  tier(4.927,.197,2.548,base,modern?T.slab:T.wood)
  tier(5.089,.751,2.267,ink,T.wood)
  if(modern){
    tier(5.127,.411,2.716,stone)
    tier(5.527,.331,2.871,jade,T.enamel)
    tier(5.677,.079,2.927,brass,T.brass)
  }else roof(5.394,.492,1.107,2.042,1.096,.327,4)
  tier(5.828,.174,3.046,wood,T.wood)
  tier(5.991,.096,3.118,brass,T.brass)
}

function dials(k){
  const {m,n,p,q,u,y,tier,wood,modern}=k
  tier(6.069,3.136,2.848,modern?jade:wood,modern?T.enamel:T.wood)
  for(const s of sides)for(const t of sides){
    const post=q(s*1.383,t*1.383)
    m.pole(post,y+6.078,3.145,.099,modern?stone:ink,modern?T.dressedStone:T.wood,7)
    n.pole(post,y+6.121,.166,.114,brass,T.brass,7)
    n.pole(post,y+8.891,.216,.114,brass,T.brass,7)
  }
  for(const side of axes(u)){
    const w=basis(p,side),center=y+7.469
    // A single square clock panel gives the shader its full [0,1] dial.
    // The bezel and rails sit behind it, clear of the working hands.
    m.beam(at(w(0,1.404),center),at(w(0,1.566),center),1.262,brass,T.brass,24,1.194,true)
    m.panel(w(0,1.579),side,center-1.133,2.266,2.266,stone,T.clock)
    m.box(w(0,1.443),y+6.078,2.647,.116,.079,brass,T.brass,side)
    m.panel(w(0,1.443),side,y+8.786,2.596,.297,brass,T.screen,9,1)
  }
  tier(9.079,.22,3.009,ink,T.wood)
  tier(9.289,.134,3.224,wood,T.wood)
  tier(9.412,.091,3.359,brass,T.brass)
}

function lanternRoom(k){
  const {m,n,p,u,y,q,tier,wood,modern,roof}=k
  const sill=modern?10.458:10.79
  const top=modern?11.895:11.811
  tier(sill,.179,1.782,wood,T.wood)
  tier(sill+.166,top-sill-.138,1.397,0x6e492b,T.frosted)
  for(const side of axes(u)){
    const face=basis(p,side)
    m.panel(face(0,.713),side,y+sill+.213,1.277,top-sill-.26,0xffbe62,T.tube)
    lattice(m,face(0,.724),side,y+sill+.211,1.282,top-sill-.256,ink,modern,4,3)
    for(const t of sides)n.box(face(.317*t,.738),y+sill+.169,.044,top-sill-.138,.059,ink,T.metal,side)
  }
  for(const x of sides)for(const z of sides)m.pole(q(.727*x,.727*z),y+sill+.135,top-sill,.093,wood,T.wood,6)
  tier(top,.149,1.804,wood,T.wood)
  const rim=top+.365
  roof(rim,modern?.761:1.013,.188,modern?1.281:1.607,.717,modern?.166:.406,4)
  return rim+(modern?.761:1.013)
}

// Follow the underside of the tile sweep at its corner and three
// straight stations. Stop short of the fascia on every face.
function rafters(n,pt,h,span,bottom,lift,count){
  const slope=Math.tan(Math.PI/count)
  for(let i=0;i<count;i++){
    const a=TAU*i/count,c=Math.cos(a),s=Math.sin(a)
    for(const t of [-1,-.346,0,.346]){
      const tip=t===-1?lift:0
      const point=(r,y)=>pt(r*(s+t*slope*c),r*(-c+t*slope*s),y)
      const from=point(bottom,h-.347),to=point(bottom+(span-bottom)*.956,h-.347+(.17+tip)*.956)
      n.beam(from,to,t===-1?.086:.057,ink,T.wood,4,.041,true)
      if(t===0)n.beam(point(bottom-.029,h-.445),point(bottom+.284,h-.341),.072,jade,T.wood,4,.061)
    }
  }
}

export function clockPavilion(tile,p,y,u,city){
  const m=tile.base,n=tile.near,q=basis(p,u)
  const modern=city.chinese==='avenue',wharf=city.chinese==='wharf'
  const wood=modern?0x264d4d:wharf?0x653326:cinnabar
  const glaze=modern?0x27756f:wharf?0x36535c:0x45535a
  const site={m,pt:(x,z,h)=>at(q(x,z),y+h),face:(...args)=>m.quad(...args)}
  const hall={finish:{roof:glaze},skin:modern?T.seam:T.greyTile}
  const tier=(h,d,w,c,t=T.dressedStone)=>m.box(p,y+h,w,d,w,c,t,u,true)
  const roof=(h,rise,neck,span,bottom,lift,sides)=>{
    const rim=(w,z,l=0,c=glaze,t=hall.skin)=>[w,w,z,l,c,t]
    flared(site,hall,[
      rim(neck,h+rise),rim(neck+(span-neck)*.435,h+rise*.296,lift*.164),
      rim(span,h,lift),rim(span,h-.156,lift,ink,T.wood),
      rim(bottom,h-.326,0,wood,T.wood)
    ],span*.569,sides)
    if(!modern)rafters(n,site.pt,h,span,bottom,lift,sides)
  }
  const k={m,n,p,u,y,q,modern,wharf,wood,roof,tier}
  pedestal(tile,k,city)
  dials(k)
  let tip
  if(wharf){
    roof(9.804,2.566,.277,2.783,1.362,.784,8)
    tip=12.37
  }else{
    roof(9.802,modern?.761:1.131,.75,modern?2.046:2.437,1.361,modern?.216:.565,4)
    tip=lanternRoom(k)
  }
  m.pole(p,y+tip-.188,.303,.393,ink,T.metal,8,.327)
  m.pole(p,y+tip+.108,.168,.238,brass,T.brass,8,.211)
  m.pole(p,y+tip+.271,.117,.256,scale(brass,.92),T.brass,8,.135)
  m.pole(p,y+tip+.386,13.479-tip,.107,brass,T.brass,7,.015)
  tile.solid(p,p,y,13.87,null,1.36)
  tile.lights.push({p,y:y+7.45,kind:'room'})
}
