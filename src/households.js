import {T} from './mesh.js'
import {TAU} from './geo.js'

// Each vignette shares a rotated tabletop, an accent colour and one
// physical pickup with the room plan. Keep instruments within +/- 30 cm
// front to back so they fit on the shallowest workbench at any angle.
const ink=0x1d2e32,brass=0xb88845,lemon=0xe8bc53,red=0xb63727,paper=0xf0dfb5,steel=0x8c928a
const mahogany=0x683e2a,blue=0x597e83,green=0x466338
export const householdFinds={
  bottling:['marmalade','Marmalade',-.287,.063],
  sewingRoom:['sewing','Sewing tin',.369,.096],
  birdwatch:['binoculars','Field glasses',.224,0],
  clocks:['watch','Brass pocket watch',.273,.049],
  cards:['coins','Old coins',.306,-.089],
  lateShow:['cassette','Handwritten mixtape',.275,.027],
  medic:['firstbox','Clinic tin',.207,.025],
  pieDay:['pie','Orchard pie',.277,.044],
  departure:['ticket','Old railway tickets',.343,.053],
  painter:['postcard','Picture postcard',.194,.125],
  seedlings:['seed','Vegetable seeds',.446,.065]
}

function bottling(s,c,accent,empty){
  // Preserving pan and a long wooden spoon
  s.pole(.24,-.029,0,.223,.185,0x904c27,T.metal,12,.204)
  s.pole(.24,-.029,.223,.014,.211,brass,T.metal,12)
  s.pole(.24,-.029,.237,.004,.191,0x97491d,T.slab,12)
  for(const side of [-1,1]){
    s.box(.24+side*.236,-.029,.153,.116,.029,.083,ink,T.metal)
    s.box(.24+side*.254,-.029,.181,.054,.002,.034,brass)
  }
  s.rod(.191,-.048,.241,.346,-.174,.543,.015,mahogany,T.wood,6,true)
  s.flat(-.346,0,.003,.47,.443,c,T.plaid,-.066)
  for(const x of [-.462,-.274]){
    s.pole(x,-.133,.005,.148,.072,0x948b5b,T.glass,8)
    s.pole(x,-.133,.153,.026,.074,accent,T.metal,8)
  }
  if(empty)return
  s.pole(-.287,.063,.005,.158,.086,0xc96819,T.glass,10)
  s.pole(-.287,.063,.163,.034,.089,red,T.metal,10)
  s.face(-.287,.152,.036,.135,.094,paper,T.cloth)
  s.badge(-.287,.154,.085,.037,lemon)
}

function sewingRoom(s,c,accent,empty){
  s.flat(-.134,0,.004,.782,.431,c,T.plaid,.053)
  s.box(-.167,-.037,.006,.657,.056,.252,mahogany,T.wood)
  s.box(-.167,-.037,.062,.598,.012,.19,ink,T.metal)
  s.box(.019,-.049,.074,.119,.257,.153,ink,T.metal)
  s.box(-.125,-.049,.293,.412,.093,.14,ink,T.metal)
  s.box(-.331,-.049,.184,.077,.194,.142,ink,T.metal)
  s.face(-.125,.025,.32,.397,.021,brass)
  s.face(.019,.033,.139,.061,.011,brass)
  s.rod(-.327,-.033,.075,-.327,-.033,.214,.006,steel)
  s.rod(.102,-.049,.324,.102,-.025,.324,.107,ink,T.metal,10)
  s.badge(.102,-.025,.324,.1,brass,T.metal,10)
  s.badge(.102,-.023,.324,.076,c,T.slab,10)
  s.badge(.102,-.02,.324,.019,ink,T.metal,8)
  s.pole(-.206,-.055,.386,.065,.023,red,T.cloth)
  s.pole(-.206,-.055,.451,.006,.029,paper)
  s.rod(-.226,-.058,.451,-.336,-.054,.383,.003,paper)
  for(let i=0;i<3;i++)s.pole(.27+i*.096,-.149,0,.11,.041,[paper,accent,c][i],T.knit)
  if(empty)return
  s.box(.369,.096,0,.23,.113,.173,0x621d25,T.metal)
  s.box(.369,.096,.103,.237,.033,.18,brass,T.metal)
  s.flat(.369,.096,.139,.21,.151,red,T.knit)
  for(let i=0;i<4;i++)s.pole(.289+.054*i,.096,.141,.018,.019,i===1?paper:ink,T.cloth,7)
}

function birdwatch(s,c,accent,empty){
  s.flat(-.274,0,.004,.439,.333,mahogany,T.cloth)
  for(const side of [-1,1]){
    const x=-.274+side*.106
    s.box(x,0,.004,.208,.029,.302,paper,T.cloth)
    for(let i=0;i<4;i++)s.flat(x,.04+i*.023,.035,.135-i*.009,.007,c)
    for(let i=0;i<2;i++)s.flat(x+(i?-.029:.029),-.063,.035,.079,.013,ink,T.solid,i?.43:-.43)
  }
  s.rod(-.547,.155,.011,-.553,-.099,.011,.009,accent,T.wood,6,true)
  if(empty)return
  s.box(.224,0,.054,.246,.048,.076,steel,T.metal)
  for(const sign of [-1,1]){
    const x=.224+sign*.081
    s.rod(x,-.124,.083,x,.117,.083,.074,ink,T.cloth,9)
    s.rod(x,-.17,.083,x,-.104,.083,.051,steel,T.metal,8,true)
    s.rod(x,.1,.083,x,.149,.083,.078,brass,T.metal,10)
    s.badge(x,.15,.083,.077,ink,T.metal,10)
    s.badge(x,.152,.083,.057,blue,T.glass,10)
    s.badge(x-.02,.154,.101,.014,paper,T.glass,6)
  }
}

function clocks(s,c,accent,empty){
  s.box(-.204,-.066,0,.458,.047,.203,mahogany,T.wood)
  s.box(-.204,-.066,.047,.362,.276,.164,mahogany,T.wood)
  s.rod(-.204,-.148,.282,-.204,.024,.282,.181,mahogany,T.wood,14,true)
  s.badge(-.204,.026,.275,.161,brass,T.metal,14)
  s.badge(-.204,.03,.275,.139,paper,T.slab,14)
  for(let i=0;i<12;i++)s.badge(-.204+.115*Math.sin(i*TAU/12),.033,.275-.115*Math.cos(i*TAU/12),.009,c,T.slab,5)
  s.rod(-.204,.036,.275,-.262,.036,.311,.009,ink,T.solid)
  s.rod(-.204,.036,.275,-.125,.036,.358,.006,ink,T.solid)
  s.flat(.283,.041,.003,.417,.303,c,T.knit)
  for(let i=0;i<3;i++)s.pole(.169+i*.136,-.166,0,.034,i===2?.036:.049,brass,T.metal)
  if(empty)return
  s.pole(.273,.049,.005,.038,.091,brass,T.metal,12)
  s.pole(.273,.049,.043,.006,.081,paper,T.slab,12)
  s.flat(.292,.051,.05,.089,.009,ink,T.solid,-.41)
  s.flat(.253,.031,.051,.053,.008,ink,T.solid,.65)
  s.pole(.273,-.05,.006,.03,.019,lemon,T.metal)
}

function cards(s,c,accent,empty,r){
  s.flat(-.022,0,.002,1.072,.477,0x245548,T.knit)
  for(let i=0;i<7;i++){
    const x=i<4?-.351+i*.061:-.087+(i-4)*.083,z=i<4?.121:-.105,a=r(-.24,.24)
    const h=.005+i*.003
    s.flat(x,z,h,.097,.14,paper,T.cloth,a)
    s.flat(x,z,h+.001,.033,.036,i%3?ink:red,T.solid,a+.67)
    s.flat(x-.025,z-.05,h+.001,.011,.016,i%3?ink:red,T.solid,a)
  }
  s.box(-.418,-.108,.006,.099,.094,.141,paper,T.cloth)
  s.flat(-.418,-.108,.103,.093,.136,c,T.plaid)
  for(let i=0;i<2;i++)s.pole(.178+i*.169,.13,.005,.023,.046,i===1?red:accent,T.metal)
  if(empty)return
  for(let i=0;i<4;i++){
    const x=.196+i*.071,z=-.064-(i%2)*.055,h=(i%3)*.022+.034
    s.pole(x,z,.003,h,.042,brass,T.metal,9)
    s.pole(x,z,h+.003,.006,.032,lemon,T.metal,9)
  }
}

function lateShow(s,c,accent,empty){
  // A cream cassette recorder with piano keys.
  s.box(-.178,-.031,0,.452,.149,.356,c,T.slab)
  s.box(-.178,-.031,.136,.453,.022,.358,paper,T.slab)
  for(let i=0;i<5;i++)s.flat(-.291,-.133+i*.045,.16,.166,.014,ink)
  s.box(-.076,-.064,.158,.177,.012,.159,ink,T.solid)
  s.flat(-.076,-.064,.172,.134,.108,steel,T.glass)
  for(let i=0;i<5;i++)s.box(-.194+i*.047,.08,.154,.041,.036,.092,i?ink:red,T.slab)
  for(let i=0;i<2;i++){
    s.box(.423,-.082,.043*i,.202,.042,.145,i===1?ink:accent,T.cloth)
    s.face(.423,-.007,.043*i+.007,.166,.025,paper)
  }
  if(empty)return
  s.box(.275,.081,0,.212,.029,.133,ink,T.slab)
  s.flat(.275,.081,.031,.189,.096,paper)
  s.flat(.275,.053,.033,.189,.024,red)
  for(const x of [.226,.324])s.pole(x,.099,.033,.003,.022,steel,T.metal,8)
}

function medic(s,c,accent,empty){
  s.flat(-.047,.051,.003,.932,.406,paper,T.knit)
  for(let i=0;i<3;i++){
    const x=-.399+i*.131
    s.pole(x,-.053,.004,.216,.058,c,T.glass)
    s.pole(x,-.053,.218,.045,.055,steel,T.metal)
    s.face(x,.006,.043,.094,.101,paper,T.cloth)
    s.face(x,.009,.085,.078,.023,accent)
  }
  s.rod(-.397,.132,.064,-.206,.132,.064,.059,paper,T.knit,8,true)
  s.rod(-.34,.132,.064,-.291,.132,.064,.061,red,T.cloth,8)
  if(empty)return
  s.box(.207,.025,.004,.35,.143,.244,0xbac6bb,T.metal)
  s.box(.207,.025,.136,.362,.023,.249,steel,T.metal)
  s.box(.207,.025,.159,.358,.031,.246,paper,T.metal)
  s.flat(.207,.025,.192,.144,.05,red)
  s.flat(.207,.025,.193,.053,.159,red)
  for(const x of [.116,.298])s.face(x,.152,.094,.041,.084,brass,T.metal)
}

function pieDay(s,c,accent,empty){
  s.flat(-.214,0,.003,.639,.488,0xbb8c56,T.wood)
  s.rod(-.602,.113,.062,-.017,.113,.062,.024,mahogany,T.wood,7,true)
  s.rod(-.512,.113,.062,-.107,.113,.062,.055,0xd3ab75,T.wood,10,true)
  s.pole(-.291,-.091,.006,.143,.091,blue,T.slab,10,.156)
  s.pole(-.291,-.091,.149,.009,.141,paper,T.slab,10)
  s.pole(.277,.044,0,.054,.145,c,T.slab,14,.202)
  if(empty)return
  s.pole(.277,.044,.054,.057,.161,0xd48831,T.slab,14,.189)
  s.pole(.277,.044,.111,.015,.159,0x9a4924,T.slab,14)
  for(let i=-2;i<=2;i++){
    const w=Math.sqrt(.161**2-(i*.059)**2)*2
    s.box(.277+i*.059,.044,.126,.028,.01,w,0xe0aa57,T.slab)
    s.box(.277,.044+i*.059,.136,w,.01,.024,0xf2b969,T.slab)
  }
}
function departure(s,c,accent,empty){
  s.box(-.209,-.023,0,.601,.168,.389,mahogany,T.cloth)
  s.box(-.209,-.023,.158,.603,.012,.393,ink,T.metal)
  s.box(-.209,-.023,.17,.603,.064,.392,mahogany,T.cloth)
  for(const side of [-1,1]){
    s.box(-.209+side*.184,-.023,0,.043,.237,.403,brass,T.knit)
    s.face(-.209+side*.184,.181,.12,.045,.081,lemon,T.metal)
    s.box(-.209+side*.074,.193,.109,.018,.029,.067,ink)
  }
  s.box(-.209,.224,.109,.166,.028,.021,ink)
  s.flat(-.191,-.068,.237,.146,.098,paper,T.cloth,-.31)
  s.flat(-.142,.068,.237,.091,.078,accent,T.cloth,.61)
  s.box(.36,-.167,0,.189,.026,.156,c,T.cloth,.102)
  if(empty)return
  for(let i=0;i<2;i++){
    const x=.316+i*.072,z=.098-i*.087
    s.box(x,z,i*.011,.237,.011,.098,lemon,T.cloth,-.064+i*.23)
    s.flat(x+.064,z,.013+i*.011,.026,.079,red,T.solid,i*.112)
    s.flat(x-.032,z-.014,.013+i*.011,.117,.015,ink,T.solid,i*.112)
  }
}
function painter(s,c,accent,empty,r){
  s.box(-.266,-.083,.024,.421,.361,.038,paper,T.cloth)
  s.face(-.266,-.06,.05,.372,.304,blue)
  s.face(-.266,-.058,.05,.372,.098,0x394c54)
  s.face(-.325,-.056,.133,.169,.024,c)
  s.face(-.304,-.054,.154,.012,.083,mahogany)
  s.badge(-.178,-.055,.283,.045,lemon)
  s.box(-.266,-.065,0,.49,.036,.149,mahogany,T.wood)
  for(const sign of [-1,1])s.box(-.266+sign*.129,-.109,.029,.022,.381,.02,mahogany,T.wood)
  s.pole(.372,-.124,0,.189,.061,c,T.slab,9,.081)
  for(let j=0;j<4;j++){
    const x=.332+j*.031,end=r(.34,.489),X=x+.046*(j-1)
    s.rod(x,-.124,.188,X,-.081,end,.007,brass)
    s.rod(X,-.081,end,X,-.071,end+.039,.013,[blue,accent,paper,red][j],T.cloth)
  }
  for(let i=0;i<4;i++)s.pole(-.463+i*.107,.117,0,.045,.04,[red,lemon,green,blue][i],T.slab)
  if(empty)return
  s.box(.194,.125,.002,.243,.017,.157,paper,T.cloth)
  s.flat(.194,.125,.02,.214,.138,blue)
  s.flat(.194,.165,.022,.214,.054,green)
  s.pole(.257,.099,.023,.003,.027,lemon)
}

function seedlings(s,c,accent,empty,r){
  s.box(-.165,0,0,.694,.042,.416,mahogany,T.wood)
  for(let j=0;j<2;j++)for(let i=0;i<3;i++){
    const x=-.386+i*.223,z=-.097+j*.194
    s.pole(x,z,.042,.126,.061,0x9b482a,T.slab,7,.092)
    s.pole(x,z,.169,.005,.081,0x433124,T.slab,7)
    const high=r(.238,.414)
    s.rod(x,z,.174,x,z,high,.005,green,T.solid,4)
    for(const side of [-1,1])s.leaf(x,z,high-.064,x+side*.106,z,high+.038,.015,.047*side,side===1?green:0x89a947)
  }
  s.pole(.307,-.131,0,.139,.063,c,T.slab,8,.104)
  s.pole(.307,-.131,.141,.003,.091,ink,T.slab,8)
  if(empty)return
  for(let i=0;i<2;i++){
    const x=.368+i*.097
    s.box(x,.079,i*.022,.132,.022,.201,paper,T.cloth,.159)
    s.flat(x,.029,.023+i*.022,.113,.038,i?c:accent,T.cloth,.159)
    s.pole(x,.107,.025+i*.022,.003,.039,i?red:lemon,T.slab,8)
  }
}
const draw={bottling,sewingRoom,birdwatch,clocks,cards,lateShow,medic,pieDay,departure,painter,seedlings}
export function household(s,style,r,empty){
  const make=draw[style.scene]
  if(!make)return false
  make(s,style.ink,style.spot,empty,r)
  return true
}
