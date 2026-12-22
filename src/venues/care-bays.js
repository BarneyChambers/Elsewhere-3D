import {TAU} from '../geo.js'
import {T} from '../mesh.js'
import {lettering} from '../interior-art.js'

const white=0xe7ede5,ink=0x263642,steel=0x97acae,sea=0x367f88,blue=0x3474a1
const red=0xc53f36,yellow=0xf3b344,green=0x65a275,wood=0xae723b,navy=0x284c66
const hues=[red,yellow,green,sea,blue]

// A central resuscitation panel serves both beds in an open bay. Use a
// flush trace on the monitor and keep the outlets clear of the IV pole.
function emergencyWall({box,face,rod,disc,m,q,u,y,f}){
  box(0,-.272,0,4.128,2.463,.219,white,T.enamel)
  box(0,-.019,0,4.156,.894,.721,sea,T.enamel)
  box(0,-.001,.873,4.17,.075,.791,white,T.slab)
  for(let i=-2;i<=2;i++){
    const x=i*.802
    face(x,.349,.094,.783,.733,i%2?white:0xabcac9)
    box(x,.368,.7,.26,.029,.052,steel,T.metal)
  }
  for(const x of [-2.013,2.013])box(x,-.096,.913,.087,1.506,.314,navy,T.enamel)
  box(0,-.08,2.061,4.149,.415,.411,red,T.enamel)
  for(const x of [-1.798,1.798]){
    face(x,.132,2.214,.306,.094,white)
    face(x,.133,2.109,.094,.306,white)
  }
  lettering(m,q(0,.134),u,y+2.157,2.096,.243,'EMERGENCY')
  box(0,.049,2.033,3.751,.035,.129,0xe4faff,T.light)
  box(0,-.071,1.16,1.411,.809,.228,ink,T.enamel)
  face(0,.049,1.237,1.276,.653,0x102536)
  for(let j=0;j<6;j++)face(0,.054,1.287+j*.113,1.24,.004,0x275151)
  for(let i=0;i<2;i++){
    const c=i?0x5ef1a1:0x6bc9f2
    let prev=0
    for(const [j,a] of [0,.026,0,-.021,.144,-.079,.003,.042,0,0,.026,0,-.021,.144,-.079,.003,.042,0].entries()){
      const x=-.579+j*.048,b=1.364+.288*i
      rod(x,.063,b+prev,x+.048,.063,b+a,.009,c,T.display,3)
      prev=a
    }
    lettering(m,q(.43,.06),u,y+1.329+.289*i,.234,.175,i?'72':'98')
  }
  for(const s of [-1,1]){
    const x=s*1.341
    box(x,-.073,1.435,1.171,.299,.211,navy,T.enamel)
    for(let i=0;i<3;i++){
      const a=x+(i-1)*.343
      disc(a,.037,1.583,.094,[yellow,white,sea][i],T.enamel)
      disc(a,.041,1.583,.054,ink,T.enamel)
      disc(a,.045,1.583,.023,steel,T.enamel)
    }
    box(x,-.06,1.776,1.14,.143,.252,sea,T.enamel)
    lettering(m,q(x,.079),u,y+1.801,.69,.107,'BAY'+(1+f.variant*2+Number(s>0)))
    for(let j=0;j<2;j++){
      const a=x+(j-.5)*.291
      box(a,-.033,.949,.232,.251,.204,white,T.enamel)
      face(a,.074,1.031,.228,.058,j?red:sea)
    }
  }
}

function gases({box,disc,pole,rod}){
  box(0,0,.087,.836,.113,.642,navy,T.enamel)
  for(const s of [-1,1]){
    const x=.177*s
    disc(s*.324,.302,.089,.086,ink,T.metal,9)
    disc(s*.324,.31,.089,.041,steel,T.metal,7)
    pole(x,0,.193,1.031,.141,s<0?sea:blue,T.enamel,11)
    pole(x,0,1.224,.153,.141,white,T.enamel,11,.067)
    pole(x,0,1.377,.092,.046,steel,T.brass,7)
    rod(x-.097,0,1.459,x+.097,0,1.459,.029,yellow,T.brass)
    rod(x,0,1.437,x,.031,1.56,.027,steel)
    disc(x,.036,1.558,.097,ink)
    disc(x,.04,1.558,.078,white)
    rod(x,.05,1.558,x-.027,.05,1.611,.006,red)
    box(s*.371,-.121,.092,.044,1.437,.053,steel,T.metal)
  }
  box(0,-.121,1.516,.79,.063,.059,steel,T.metal)
  for(const h of [.444,.984])box(0,.149,h,.753,.059,.032,navy,T.enamel)
}

function examLamp({box,pole,rod,disc}){
  for(let i=0;i<4;i++){
    const a=i*TAU/4
    rod(-.076,.001,.127,-.076+.323*Math.cos(a),.341*Math.sin(a),.041,.034,steel)
  }
  pole(-.076,0,.113,1.071,.044,white,T.enamel,9)
  rod(-.076,0,1.166,-.321,-.091,1.612,.034,steel)
  rod(-.321,-.091,1.612,.115,.035,1.708,.029,ink)
  rod(.115,.035,1.708,.115,.109,1.49,.038,white)
  rod(.115,.063,1.449,.115,.256,1.311,.177,sea,T.enamel,13,.293,true)
  rod(.115,.254,1.312,.115,.268,1.302,.256,0xf7f4d1,T.light,13,.251,true)
  for(let i=0;i<6;i++){
    const a=i*TAU/6
    disc(.115+.166*Math.cos(a),.281+.102*Math.sin(a),1.292+.137*Math.sin(a),.054,0xfffdec)
  }
  box(-.076,.051,.684,.243,.233,.126,white,T.enamel)
  disc(-.074,.116,.799,.068,sea)
}

// Paint the reading wall on the bookcase itself. Curved bands meet
// the clouds tangentially instead of jagged steps of coloured blocks.
function storyWall({box,face,disc,pt,m}){
  box(0,-.257,.006,4.128,2.437,.217,0x61a9bd,T.enamel)
  box(0,-.231,2.412,4.166,.078,.284,wood,T.wood)
  const z=-.144
  for(let j=0;j<5;j++){
    const arc=(i,d)=>pt(d*Math.cos(i*Math.PI/28),z,1.028+d*Math.sin(i*Math.PI/28))
    const r=1.302-j*.136
    for(let i=0;i<28;i++)m.quad(arc(i,r),arc(i+1,r),arc(i+1,r-.137),arc(i,r-.137),hues[j])
  }
  for(const s of [-1,1]){
    const x=s*1.261
    for(let i=-2;i<=2;i++)
      disc(x+i*.208,z+.005,1.189,.309-Math.abs(i)*.058,white,T.solid,12)
    for(const [a,b] of [[.973,2.244],[1.351,1.691],[1.891,1.964]]){
      face(a*s,-.131,b-.027,.128,.053,white)
      face(a*s,-.128,b-.064,.056,.128,white)
    }
    box(s*2.013,-.033,.013,.091,2.423,.56,wood,T.wood)
  }
  disc(0,-.13,1.382,.301,yellow,T.solid,19)
  for(const x of [-.117,.117])disc(x,-.123,1.453,.026,navy)
  for(let i=0;i<10;i++){
    const arc=(t,h=0)=>pt(.143*Math.cos(t*Math.PI*.1),-.11,1.361-h-.104*Math.sin(t*Math.PI*.1))
    m.quad(arc(i),arc(i+1),arc(i+1,.026),arc(i,.026),navy)
  }
  for(const b of [.036,.514,.989])box(0,-.008,b,4.159,.061,.737,wood,T.wood)
  for(let i=-1;i<=1;i++)box(i*.986,-.025,.089,.059,.931,.638,wood,T.wood)
  for(let j=0;j<4;j++){
    const x=(j-1.5)*.989
    box(x,.058,.101,.837,.319,.601,hues[j],T.enamel)
    face(x,.365,.296,.271,.062,navy)
    for(let i=0;i<6;i++){
      const a=x+(i-2.5)*.132,h=.268+((i+2*j)%4)*.041
      box(a,.127,.575,.123,h,.407,hues[(i+j)%5])
      face(a,.339,.592+h*.65,.1,.026,white)
    }
  }
}

function rockingHorse({rod,disc,box}){
  for(const s of [-1,1]){
    const z=s*.187
    for(let i=-6;i<6;i++){
      const p=j=>[j*.069,z,.052+j*j*.003]
      rod(...p(i),...p(i+1),.031,wood,T.wood,5)
    }
    for(const a of [-1,1])rod(a*.271,z,.094,a*.144,s*.069,.446,.039,wood,T.wood,5)
    rod(-.251,z*.14,.463,-.411,z*.34,.249,.024,navy,T.cloth)
    rod(-.144,z,.583,-.144,z,.42,.017,navy,T.cloth)
  }
  rod(-.259,0,.428,.208,0,.456,.146,0xda8737,T.solid,10,.139,true)
  rod(.094,0,.427,.218,0,.774,.138,0xda8737,T.solid,9,.085,true)
  rod(.13,0,.751,.366,0,.699,.094,0xda8737,T.solid,10,.073,true)
  rod(.199,-.254,.67,.199,.254,.67,.018,navy)
  rod(.112,0,.728,.038,0,.582,.056,navy,T.solid)
  for(const s of [-1,1]){
    rod(.171,s*.057,.759,.128,s*.079,.903,.043,wood,T.wood,6,.01)
    disc(.227,.104*s,.755,.022,ink)
  }
  box(-.068,0,.539,.273,.068,.312,red,T.enamel)
}

export function careBay(g,id,wall,left){
  if(id==='children'){
    if(wall)storyWall(g)
    else rockingHorse(g)
  }else if(wall)emergencyWall(g)
  else if(left)gases(g)
  else examLamp(g)
}
