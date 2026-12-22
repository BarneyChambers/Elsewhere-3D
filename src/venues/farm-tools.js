import {T} from '../mesh.js'
import {TAU} from '../geo.js'

export const farmToolSizes={
  gambrel:[2.983,1.312,1.711],oast:[2.448,1.552,2.019],dairy:[2.347,1.127,1.623],
  elevator:[2.937,1.393,2.281],stable:[2.13,1.374,1.849],press:[1.917,1.413,2.161],
  mill:[2.226,2.227,2.283],honey:[1.972,1.084,1.48],nursery:[2.688,1.282,1.714],
  smokehouse:[2.179,1.165,2.133]
}

const wood=0x936337,oak=0x674127,straw=0xd2ac63,cream=0xe1dbb8,green=0x467345
const iron=0x4b4b45,steel=0x929997,rust=0x904635,stone=0x938e80

function hay({box}){
  for(const side of [-1,1])box(0,.439*side,.028,2.964,.207,.124,oak,T.boards)
  for(let j=0;j<3;j++)for(let i=0;i<3-j;i++){
    const x=(i-1+j*.5)*.971,h=.153+j*.507
    box(x,0,h,.957,1.199,.496,j===1?0xba904d:straw,T.cloth)
    for(const s of [-1,1])box(x+s*.244,0,h-.007,.046,1.21,.509,oak,T.clothDark)
  }
}

function hops({box,post}){
  for(const s of [-1,1])for(const t of [-1,1])box(s*1.119,t*.692,.013,.123,.121,1.982,oak,T.wood)
  for(let j=0;j<4;j++){
    const h=.188+j*.439
    box(0,0,h,2.371,1.498,.092,wood,T.boards)
    box(0,0,h+.091,2.243,1.376,.172,j%2?0x819047:0xa3a564,T.hedge)
    for(const s of [-1,1])box(0,s*.727,h+.096,2.316,.068,.104,oak,T.wood)
    for(let i=0;i<6;i++)post((i-2.5)*.344,.376,h+.236,.11,.096,green,T.leaf,.049)
  }
}

function churn({box,post,bar}){
  box(0,0,.022,2.314,1.09,.172,iron,T.plate)
  for(const j of [-1,0,1]){
    const x=j*.724
    post(x,0,.194,.293,.767,steel,T.seam,.306,12)
    post(x,0,.961,.306,.157,steel,T.metal,.19,12)
    post(x,0,1.118,.191,.103,iron,T.metal)
    post(x,0,1.221,.208,.057,steel,T.metal)
    for(const s of [-1,1])bar(x+s*.169,0,1.17,x+s*.319,0,.873,.029,iron)
    bar(x,0,1.268,x,-.391,1.484,.03,iron)
  }
  bar(-1.093,-.403,1.473,1.093,-.403,1.473,.049,steel)
  for(const s of [-1,1])bar(1.039*s,-.387,.117,1.039*s,-.402,1.474,.041,iron)
}

function meal({box,post}){
  for(const j of [-1,1]){
    const x=.71*j
    post(x,0,.522,.141,.773,steel,T.metal,.578,11)
    post(x,0,1.292,.579,.711,rust,T.seam,.576,11)
    post(x,0,2.001,.577,.084,iron,T.metal,.581,11)
    post(x,0,2.083,.516,.109,straw,T.gravel,.316,11)
    post(x,0,0,.284,.381,cream,T.cloth,.214)
    for(const s of [-1,1])for(const t of [-1,1])
      box(x+s*.418,t*.411,0,.084,.089,1.361,iron,T.metal)
  }
}

function tack({box,bar,loop}){
  for(const s of [-1,1])for(const t of [-1,1])
    bar(s*.828,t*.547,.033,s*.593,t*.088,1.496,.066,oak,T.wood)
  box(0,0,1.367,1.761,.36,.173,wood,T.boards)
  box(0,0,1.511,1.177,.619,.125,0x55311e,T.clothDark)
  for(const side of [-1,1]){
    box(side*.483,0,1.581,.206,.691,.168,0x643a22,T.clothDark)
    box(.056,side*.294,1.103,.824,.153,.509,0x765037,T.clothDark)
    bar(.236,side*.394,1.416,.262,side*.451,.747,.026,oak,T.cloth)
    loop(.264,side*.452,.634,.092,.143,.019,steel)
  }
}

function basketPress({box,post,bar}){
  for(const s of [-1,1])box(s*.816,0,.038,.179,.478,2.032,oak,T.wood)
  box(0,0,.018,1.901,1.356,.184,oak,T.boards)
  box(0,0,1.771,1.878,.481,.217,wood,T.wood)
  post(0,0,.202,.582,.762,wood,T.boards,.574,14)
  for(const h of [.297,.783])post(0,0,h,.592,.092,iron,T.metal,.596,14)
  post(0,0,.962,.513,.122,oak,T.wood)
  post(0,0,1.069,.06,1.039,iron,T.metal)
  for(let j=0;j<7;j++)post(0,0,1.131+j*.086,.084,.036,steel,T.metal)
  bar(-.617,0,2.073,.618,0,2.073,.047,wood,T.wood)
}

function grindstone({box,post,bar}){
  post(0,0,.016,1.037,.431,stone,T.dressedStone,1.043,16)
  post(0,0,.424,1.031,.182,iron,T.metal,1.028,16)
  post(0,0,.603,1.007,.387,0xb7af98,T.dressedStone,.962,16)
  for(let j=0;j<8;j++){
    const x=Math.cos(j*TAU/8),z=Math.sin(j*TAU/8)
    bar(.214*x,.214*z,.988,.926*x,.926*z,.988,.019,stone,T.slab)
  }
  post(0,0,.989,.148,1.107,oak,T.wood)
  for(const side of [-1,1])box(side*1.026,-.301,.034,.112,.209,2.133,oak,T.wood)
  box(0,-.296,2.059,2.158,.247,.147,wood,T.boards)
  post(0,0,1.199,.209,.634,wood,T.boards,.498,9)
}

function apiary({box,post}){
  for(const s of [-1,1]){
    const x=s*.478
    for(const t of [-1,1])box(x,t*.384,.017,.853,.181,.251,oak,T.wood)
    for(let i=0;i<3;i++){
      const y=.264+i*.296
      box(x,0,y,.818,.876,.289,i===0?0xb69052:s>0?cream:0x6f9a84,T.siding)
      box(x,.441,y+.114,.266,.014,.047,iron,T.dark)
    }
    box(x,0,1.149,.921,.961,.086,steel,T.seam)
    box(x,.429,.24,.732,.206,.077,oak,T.wood)
    for(let i=-1;i<2;i++){
      post(x+i*.233,0,1.232,.093,.193,0xd78d34,T.enamel)
      post(x+i*.233,0,1.416,.1,.034,cream,T.metal)
    }
  }
}

function potting({box,post,bar}){
  for(const s of [-1,1])for(const t of [-1,1])box(s*1.21,t*.507,.016,.103,.104,.838,wood,T.wood)
  box(0,0,.746,2.643,1.203,.137,wood,T.boards)
  for(let i=-2;i<=2;i++)for(const j of [-1,1]){
    const x=i*.496,z=j*.272,h=1.467+.153*Math.sin(i*1.623+j)
    post(x,z,.881,.154,.303,0xb36941,T.clay,.202)
    post(x,z,1.177,.171,.02,oak,T.gravel)
    bar(x,z,1.186,x,z,h,.02,green,T.wood)
    for(const s of [-1,1])bar(x,z,h-.099,x+.155*s,z+.071,h,.061,s>0?0x628339:green,T.leaf)
  }
}

function rack({box,bar}){
  for(const s of [-1,1])for(const t of [-1,1])box(s*.994,t*.489,.018,.126,.131,1.986,oak,T.wood)
  box(0,0,1.94,2.139,1.06,.141,iron,T.seam)
  box(0,0,.186,2.123,1.075,.166,iron,T.plate)
  for(const s of [-1,1]){
    const z=.347*s
    bar(-.964,z,1.753,.964,z,1.753,.047,iron)
    for(let i=-3;i<=3;i++){
      const x=i*.247,h=.672+.213*Math.sin(i*3.842)
      bar(x,z,1.761,x,z,1.509,.018,steel)
      bar(x,z,h,x,z,1.509,.084,i%2?rust:0xa5663c,T.clothDark)
      bar(x,z,h+.184,x,z,h+.221,.088,cream,T.cloth)
    }
  }
}

export function farmPiece(g,id){
  switch(id){
  case 'gambrel':return hay(g)
  case 'oast':return hops(g)
  case 'dairy':return churn(g)
  case 'elevator':return meal(g)
  case 'stable':return tack(g)
  case 'press':return basketPress(g)
  case 'mill':return grindstone(g)
  case 'honey':return apiary(g)
  case 'nursery':return potting(g)
  case 'smokehouse':return rack(g)
  }
}
