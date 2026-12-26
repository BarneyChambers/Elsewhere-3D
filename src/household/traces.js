import {T} from '../mesh.js'
import {scale} from '../geo.js'
import {black,brass,ivory,metal,steel} from '../fitting-tools.js'

// Fixed belongings in the display niche. Everything fits the smallest
// open shelf (or the top of the low press). No loose stock or readable
// text is painted onto the grain. The Search sheet reads the small print.
const red=0xb64934,blue=0x275689,aqua=0x1c9186,honey=0xedaf34,clay=0xab5c3d
const palette=[0xad3533,0x297781,0xd2822c,0x694572,0x387458,0x304c8b]
export const binding=plan=>palette[(plan.seed>>>5)%palette.length]

// A local view printed twice. On a hurried departure one copy is in
// the portfolio. The other stays pinned behind the clothes, so a jacket
// can obscure it and taking that jacket exposes the very same print.
export function localPrint(g,bay){
  const {face,disc,pt,m}=g,{view,hand}=bay.plan
  const sun=hand*.049
  face(0,0,0,.221,.174,bay.dusty?0xe1c493:ivory)
  face(0,.002,.027,.197,.134,0x84b5b5)
  disc(sun,.004,.129,.026,honey,T.solid,8)
  if(view==='coast'){
    face(0,.006,.027,.197,.062,blue)
    face(0,.008,.042,.145,.009,aqua)
    m.tri(pt(-.053,.008,.079),pt(.007,.008,.079),pt(.007,.008,.138),ivory)
    face(-.011,.01,.061,.084,.013,red)
  }else if(view==='ridge'){
    for(const [x,c,z] of [[-.038,blue,.006],[.038,aqua,.008]])
      m.tri(pt(x-.06,z,.056),pt(x+.06,z,.056),pt(x,z,.134),c)
    face(0,.01,.027,.197,.033,0x305143)
  }else if(view==='field'){
    face(0,.006,.027,.197,.061,0xb07a2b)
    for(let i=0;i<3;i++)face(0,.008,.035+i*.014,.197,.007,honey)
    face(.028,.011,.061,.052,.043,ivory)
    m.tri(pt(-.005,.013,.104),pt(.062,.013,.104),pt(.028,.013,.13),red)
  }else{
    for(let i=0;i<4;i++){
      const b=[.04,.08,.059,.038][i],x=(i-1.5)*.049
      face(x,.006,.027,.049,b,[red,blue,clay,aqua][i])
      if(!bay.reduced)face(x,.008,.036,.012,.017,honey)
    }
  }
  face(0,.014,.154,.034,.029,brass,T.brass)
}

// A sewn signature travels from the matching folio on the bed to the
// spine of the press. Even a single-resident household has one stitch.
export function tabs(g,x,z,y,plan,horizontal){
  const n=Math.max(1,Math.min(plan.people||1,5))
  for(let i=0;i<n;i++){
    const X=x+(i-(n-1)*.5)*.022
    if(horizontal)g.flat(X,z,y,.013,.043,ivory,T.knit)
    else g.face(X,z,y,.013,.043,ivory,T.knit)
  }
}

function sampler(g,c,ink,card,small){
  const {box,disc,face,pole,rod}=g
  // A wooden hoop, a matched pair of spools and a stepped sampler.
  box(-.045,0,0,.197,.033,.112,ink,T.wood)
  disc(-.045,.008,.156,.139,clay,T.wood)
  disc(-.045,.011,.156,.123,card,T.knit)
  for(let i=-2;i<=2;i++){
    const w=.168-Math.abs(i)*.055
    face(-.045,.014,.137+i*.038,w,.037,i%2?c:ink,T.knit)
    if(!small)face(-.045,.017,.145+i*.038,w*.46,.019,i%2?ivory:honey)
  }
  box(-.045,0,.286,.043,.026,.033,brass,T.brass)
  for(let i=0;i<2;i++){
    const x=.126+i*.046,z=i?.064:-.018,h=i?.105:.143
    pole(x,z,0,h,.034,i?ink:c,T.knit,6)
    if(!small)pole(x,z,h,.01,.041,honey,T.wood,6)
  }
  if(!small)rod(.105,.082,.026,.044,.012,.176,.004,steel,T.metal,4)
}

function negatives(g,c,ink,card,small){
  const {box,face,disc}=g
  // Photographs pegged up by their white borders. One dark exposure.
  box(0,0,0,.392,.031,.073,ink,T.wood)
  for(const s of [-1,1])box(s*.177,0,.03,.017,.25,.027,clay,T.wood)
  box(0,0,.248,.364,.009,.011,brass,T.metal)
  for(let j=-1;j<=1;j++){
    const x=j*.111,z=.015,b=.067+(j+1)*.009
    face(x,z,b,.104,.163,card,T.solid)
    face(x,z+.002,b+.024,.088,.132,j===1?black:blue)
    if(j!==1){
      face(x,z+.004,b+.024,.088,.048,j?aqua:ink)
      disc(x+j*.019,z+.005,b+.123,.018,j?ivory:honey)
    }
    box(x,z,.211,.017,.061,.024,j?c:honey,T.wood)
  }
  if(!small){
    face(0,.043,.01,.27,.035,metal)
    for(let i=-3;i<=3;i++)face(i*.039,.045,.017,.022,.018,0x96644b)
  }
}

function glaze(g,c,ink,card,small){
  const {box,pole,face}=g
  for(let i=-1;i<=1;i++){
    const x=i*.123,z=i===0?-.043:.047,h=i===0?.27:i<0?.141:.176
    const slip=i===0?aqua:i<0?red:honey
    pole(x,z,0,h*.51,.042,clay,T.limewash,7,.065)
    pole(x,z,h*.51,h*.32,.065,slip,T.porcelain,7,.029)
    pole(x,z,h*.83,h*.17,.029,slip,T.porcelain,7,.036)
    if(!small)pole(x,z,h,.002,.025,black,T.solid,7)
  }
  box(0,.075,0,.104,.081,.026,card,T.limewash)
  for(let i=-1;i<=1;i++)face(i*.032,.089,.015,.026,.059,[red,aqua,honey][i+1],T.porcelain)
}

function books(g,c,ink,card,small){
  const {box,face,flat}=g
  let x=-.19
  for(let i=0;i<5;i++){
    const w=[.038,.049,.031,.061,.044][i],b=[.222,.271,.249,.18,.237][i]
    const X=x+w*.5
    box(X,0,0,w,b,.174,[blue,c,red,ink,aqua][i],T.cloth)
    face(X,.088,.018,w-.005,.036,card,T.solid)
    if(!small){
      flat(X,0,b+.001,w-.007,.152,card,T.solid)
      for(const y of [.105,b-.035])face(X,.089,y,w-.005,.009,honey,T.brass)
    }
    x+=w+.003
  }
  box(.122,.022,0,.135,.079,.172,c,T.cloth)
  face(.122,.109,.01,.129,.06,card,T.solid)
  box(.122,.022,.079,.146,.012,.19,ink,T.cloth)
  face(.144,.112,.032,.017,.057,red,T.knit)
}

function plume(g,c,ink,card,small){
  const {box,pole,face,flat,rod,m,pt}=g
  box(-.092,.022,0,.199,.054,.155,card,T.solid)
  for(let i=0;i<(small?2:4);i++)face(-.092,.101,.008+i*.013,.196,.004,0xa8916c)
  flat(-.092,.022,.055,.032,.153,c,T.knit)
  face(-.092,.103,0,.032,.054,c,T.knit)
  pole(.088,0,0,.082,.059,ink,T.enamel,7,.044)
  pole(.088,0,.082,.041,.027,brass,T.brass,7)
  rod(.088,0,.097,.17,0,.298,.005,honey,T.wood,4)
  m.quad(pt(.109,.003,.15),pt(.17,.003,.224),pt(.174,.003,.311),pt(.102,.003,.233),card,T.cloth)
  if(!small)rod(.107,.006,.142,.167,.006,.292,.002,ink,T.metal,4)
}

function sums(g,c,ink,card,small){
  const {box,face,disc}=g
  box(0,0,0,.39,.033,.132,c,T.wood)
  for(const s of [-1,1])box(s*.158,0,.032,.022,.256,.036,ink,T.wood)
  box(0,0,.265,.337,.025,.037,ink,T.wood)
  for(let i=0;i<4;i++){
    const b=.061+i*.058
    face(0,0,b-.006,.306,.012,steel,T.metal)
    for(let j=0;j<4;j++){
      const x=(j<=i?-.122:-.031)+j*.051
      disc(x,.006,b,.024,[red,honey,blue,aqua][i],T.enamel,small?5:8)
    }
  }
}

function ticket(g,c,ink,card,small){
  const {box,face,disc,pt,m}=g
  box(0,0,.026,.363,.215,.149,c,T.cloth)
  for(const s of [-1,1]){
    box(s*.123,0,.021,.028,.226,.156,ink,T.knit)
    box(s*.123,.082,.178,.044,.04,.012,brass,T.brass)
    box(s*.073,0,.243,.018,.049,.029,metal,T.cloth)
    if(!small)for(const x of [-1,1])box(s*.145,x*.056,0,.044,.026,.029,ink,T.wood)
  }
  box(0,0,.279,.152,.021,.031,metal,T.cloth)
  face(-.027,.077,.081,.127,.085,card,T.solid)
  face(-.027,.079,.092,.126,.026,blue)
  m.tri(pt(-.087,.081,.113),pt(.001,.081,.113),pt(-.039,.081,.158),aqua)
  m.tri(pt(-.053,.082,.113),pt(.033,.082,.113),pt(-.007,.082,.144),ink)
  disc(.057,.079,.159,.043,honey)
  disc(.057,.081,.159,.029,red)
  if(!small){
    for(const s of [-1,1])for(const t of [-1,1])
      face(s*.163,.078,.118+t*.087,.033,.036,ink,T.knit)
    face(.057,.083,.153,.046,.012,card)
  }
}

function nursery(g,c,ink,card,small,dusty){
  const {rod,pole,box,m,pt}=g
  for(const s of [-1,1]){
    const x=s*.091,h=s<0?.189:.26
    pole(x,0,0,.104,.054,clay,T.limewash,8,.078)
    pole(x,0,.104,.018,.084,c,T.enamel,8)
    pole(x,0,.122,.002,.073,0x493524,T.slab,8)
    rod(x,0,.122,x+.017,0,h,.006,0x446138,T.wood,4)
    for(let i=0;i<(small?2:4);i++){
      const a=i%2?-1:1,b=h-i*.016,X=x+.01+a*.088
      m.quad(pt(x,0,b),pt(X,-.016,b+.037),pt(X,.019,b+.053),pt(x,.009,b+.014),
        dusty?i%2?0xa0863c:0x826b40:i%2?0x85a43b:0x427041,T.solid)
    }
    box(x-.038,.042,.121,.033,.08,.009,card,T.wood)
  }
}

function beat(g,c,ink,card,small){
  const {box,face,disc,rod,m,pt}=g
  box(-.054,0,0,.236,.042,.134,c,T.wood)
  m.quad(pt(-.162,.04,.039),pt(.054,.04,.039),pt(-.021,.04,.293),pt(-.087,.04,.293),ink,T.wood)
  face(-.054,.044,.084,.062,.192,card,T.solid)
  if(!small)for(let i=0;i<7;i++)face(-.054,.046,.102+i*.024,.038,.005,red)
  rod(-.054,.067,.089,-.135,.067,.307,.008,brass,T.brass,4)
  disc(-.054,.078,.088,.026,brass,T.brass)
  box(-.105,.077,.201,.048,.038,.017,honey,T.brass)
  for(let i=0;i<3;i++)box(.094+.037*i,0,0,.031,.142+i*.041,.097,[c,honey,aqua][i],T.cloth)
}

function vinyl(g,c,ink,card,small){
  const {box,face,disc}=g
  box(-.066,-.03,0,.257,.266,.09,c,T.solid)
  face(-.066,.018,.035,.208,.208,card,T.solid)
  disc(-.066,.02,.139,.084,blue,T.solid,10)
  disc(.053,.035,.147,.143,black,T.solid,small?12:20)
  if(!small){
    disc(.053,.037,.147,.114,0x413e41,T.solid,18)
    disc(.053,.039,.147,.107,black,T.solid,18)
  }
  disc(.053,.041,.147,.052,honey,T.solid)
  disc(.053,.043,.147,.009,ink)
  box(0,.061,0,.39,.053,.028,clay,T.wood)
}

function clockwork(g,c,ink,card,small){
  const {box,disc,face}=g
  box(0,0,0,.388,.039,.144,ink,T.wood)
  box(-.019,-.02,.038,.304,.219,.067,c,T.wood)
  for(const s of [-1,1]){
    const x=s*.075,y=s===1?.118:.194,r=s===1?.065:.087
    const n=small?8:14
    disc(x,.018,y,r,brass,T.brass,n)
    for(let i=0;i<n;i++){
      const a=i*Math.PI*2/n
      face(x+Math.sin(a)*r,.019,y+Math.cos(a)*r-.009,.017,.018,honey,T.brass)
    }
    disc(x,.02,y,r*.68,ink,T.wood,n)
    disc(x,.024,y,.027,steel,T.metal,8)
    face(x,.028,y-r*.42,.011,r*.84,honey,T.brass)
  }
}

function proofs(g,c,ink,card,small){
  const {box,face,disc}=g
  box(-.028,-.019,0,.295,.278,.044,ink,T.wood)
  face(-.028,.006,.018,.265,.246,card,T.solid)
  for(let i=-1;i<=1;i++)disc(-.03+i*.036,.01+i*.002,.146+i*.012,.07,[aqua,red,honey][i+1],T.solid,12)
  for(const s of [-1,1]){
    face(-.032+s*.104,.017,.034,.01,.026,metal)
    face(-.032+s*.104,.019,.042,.026,.009,metal)
  }
  for(let i=0;i<2;i++)box(.143,.064*i,0,.084,.04+i*.025,.061,i?c:blue,T.enamel)
}

function endgame(g,c,ink,card,small){
  const {box,flat,pole}=g
  box(0,0,0,.391,.066,.264,c,T.wood)
  flat(0,0,.068,.372,.244,card,T.wood)
  for(let i=0;i<6;i++)for(let j=0;j<4;j++)
    if((i+j)%2)flat((i-2.5)*.062,(j-1.5)*.061,.069,.062,.061,ink,T.wood)
  for(const [i,j,h,paint] of [[0,1,.107,ink],[1,3,.168,ivory],[3,2,.128,ivory],[4,0,.139,ink]]){
    const x=(i-2.5)*.062,z=(j-1.5)*.061
    pole(x,z,.07,h*.74,.032,paint,T.wood,6,.014)
    pole(x,z,.07+h*.74,h*.26,.026,paint,T.wood,6,.031)
    if(!small&&i===1)box(x,z,h+.07,.021,.033,.029,honey,T.brass)
  }
}

function theatre(g,c,ink,card,small){
  const {box,face,disc}=g
  box(0,0,0,.386,.055,.155,c,T.wood)
  box(0,-.03,.053,.364,.225,.021,0x20336a,T.cloth)
  disc(.021,-.014,.186,.064,honey)
  disc(.001,-.011,.196,.054,0x20336a)
  for(const s of [-1,1]){
    box(s*.146,.014,.055,.06,.207,.056,red,T.knit)
    face(s*.146,.045,.127,.057,.023,honey,T.knit)
    if(!small)face(s*.126,.048,.06,.016,.202,0x812e28,T.cloth)
  }
  box(0,.017,.261,.38,.048,.064,red,T.cloth)
  face(0,.05,.263,.378,.009,honey,T.knit)
  disc(-.071,.034,.117,.027,card)
  box(-.071,.031,.054,.049,.052,.019,aqua,T.cloth)
}

function recipe(g,c,ink,card,small){
  const {box,face,pole}=g
  box(-.05,0,0,.265,.153,.169,c,T.enamel)
  box(-.05,-.071,.147,.266,.142,.024,ink,T.enamel)
  for(let i=0;i<(small?2:4);i++){
    const z=i*.032-.032,y=.222-i*.018
    box(-.05,z,.151,.234,y-.151,.012,card,T.solid)
    face(-.133+i*.053,z+.007,y-.012,.044,.024,[red,aqua,honey,blue][i])
  }
  face(-.05,.087,.038,.146,.076,card,T.solid)
  for(let i=0;i<3;i++)face(-.05,.089,.05+i*.019,.092,.006,ink)
  pole(.143,0,0,.139,.048,clay,T.wood,7)
  pole(.143,0,.139,.026,.055,honey,T.enamel,7)
}

function skiff(g,c,ink,card,small){
  const {box,rod,m,pt}=g
  box(0,0,0,.331,.033,.095,ink,T.wood)
  for(const x of [-.087,.087])box(x,0,.031,.026,.033,.067,brass,T.brass)
  box(0,0,.063,.277,.056,.064,c,T.wood)
  m.quad(pt(-.129,.034,.062),pt(.126,.034,.062),pt(.197,.034,.12),pt(-.194,.034,.12),red,T.wood)
  rod(-.014,0,.109,-.014,0,.302,.008,clay,T.wood,5)
  m.tri(pt(-.149,0,.132),pt(-.027,0,.137),pt(-.027,0,.269),card,T.cloth)
  m.tri(pt(-.001,0,.142),pt(.154,0,.139),pt(-.001,0,.284),ivory,T.cloth)
  m.tri(pt(-.014,0,.31),pt(.061,0,.31),pt(-.014,0,.278),honey,T.cloth)
  if(!small)rod(.004,0,.147,.064,0,.191,.009,aqua,T.cloth,4)
}

const traces={textiles:sampler,photography:negatives,ceramics:glaze,reading:books,writing:plume,
  study:sums,travel:ticket,garden:nursery,music:beat,records:vinyl,repair:clockwork,
  graphics:proofs,gaming:endgame,entertaining:theatre,cooking:recipe,collecting:skiff}

export function displayPiece(g,bay){
  const {plan,dusty,reduced}=bay
  const draw=traces[plan.activity]||ticket
  const c=binding(plan),ink=scale(c,.53),card=dusty?0xd7b984:0xf1e4c2
  draw(g,c,ink,card,reduced,dusty)
}
