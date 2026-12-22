import {T} from '../mesh.js'
import {TAU} from '../geo.js'

const brass=0xd8a951,iron=0x34403f,red=0xb44738,white=0xf4ebd5,wood=0x9a6843
const metal=0x8f9e9f,blue=0x315e8f,leaf=0x589249,glass=0x68a6ac,black=0x202526

export const marketSizes={
  bakery:[1.974,1.128,2.164],butcher:[2.015,.986,2.041],florist:[1.74,1.021,1.756],
  greengrocer:[2.224,1.318,1.492],supermarket:[2.538,1.117,1.984],gelato:[1.981,1.221,1.633]
}

function oven({box,bar,post,m,pt}){
  box(0,0,.017,1.893,1.046,.189,iron,T.treadPlate)
  box(0,-.028,.177,1.901,1.031,1.909,0x98462e,T.brick)
  box(0,0,2.039,1.964,1.119,.107,iron,T.ashlar)
  for(let i=0;i<3;i++){
    const y=.301+i*.568
    box(-.126,.493,y,1.542,.056,.437,black,T.dark)
    box(-.126,.504,y-.027,1.579,.107,.087,metal,T.metal)
    for(let j=0;j<5;j++){
      const x=-.698+j*.287
      m.beam(pt(x,.445,y+.192),pt(x,.534,y+.192),.122,brass,T.slab,9,.108,true)
      bar(x-.069,.541,y+.179,x+.017,.541,y+.227,.013,white,T.mark)
      bar(x+.032,.541,y+.159,x+.079,.541,y+.179,.011,white,T.mark)
    }
    box(.793,.485,y,.218,.092,.425,iron,T.enamel)
    post(.786,.526,y+.22,.044,.031,red,T.light)
    for(const h of [.114,.337])m.beam(pt(.791,.522,y+h),pt(.791,.565,y+h),.051,metal,T.metal,8,.05,true)
  }
}

function choppingBlock({box,bar,post,m,pt}){
  box(0,-.396,.109,1.987,.151,1.919,white,T.azulejo)
  for(const s of [-1,1])for(const a of [-1,1])
    box(s*.831,a*.337,.027,.161,.144,.877,wood)
  box(0,0,.769,1.952,.944,.247,wood,T.boards)
  box(-.283,.066,1.016,1.073,.631,.061,white,T.wood)
  box(-.349,.106,1.064,.522,.247,.128,red,T.cloth)
  box(-.638,.193,1.068,.078,.196,.121,white,T.slab)
  box(.605,.071,1.018,.364,.409,.093,iron,T.metal)
  post(.605,.049,1.109,.129,.388,red,T.enamel,.111)
  m.beam(pt(.605,.109,1.306),pt(.605,.203,1.306),.164,white,T.enamel,15,.164,true)
  bar(.605,.216,1.306,.524,.216,1.407,.015,iron)
  post(.605,.051,1.493,.163,.072,metal,T.metal,.234)
  bar(-.883,-.224,1.851,.842,-.224,1.851,.037,iron)
  for(let i=0;i<4;i++){
    const x=-.681+i*.281
    box(x,-.214,1.637,.051,.059,.279,iron,T.enamel)
    box(x+.029,-.211,1.328,.114,.033,.332,metal,T.metal)
  }
}

function bouquet({box,post,bar}){
  box(0,0,.021,1.694,.961,.33,0x3f7358,T.wood)
  box(0,-.213,.324,1.694,.479,.377,0x518367,T.siding)
  for(let j=0;j<2;j++)for(let k=-1;k<=1;k++){
    const x=k*.532,z=j?-.217:.231,h=j?.713:.346
    post(x,z,h,.133,.316,metal,T.metal,.189)
    post(x,z,h+.301,.197,.036,iron,T.metal)
    for(let i=0;i<3;i++){
      const X=x+(i-1)*.161,Z=z+(i===1?.077:-.035),H=h+.72+(i===1?.133:0)
      bar(x,z,h+.309,X,Z,H,.016,leaf,T.leaf)
      bar(x,z,h+.41,X+.049,Z,H-.118,.046,leaf,T.leaf)
      for(let a=0;a<5;a++){
        const angle=a*TAU/5
        post(X+.064*Math.sin(angle),Z+.064*Math.cos(angle),H,.046,.108,
          [0xe688a4,white,0xa76a98,red,brass,0xdc8057][k+1+j*3],T.cloth,.068,5)
      }
      post(X,Z,H+.059,.061,.086,brass,T.cloth,.027,6)
    }
  }
}

function stalls({box,post}){
  for(let j=0;j<3;j++){
    const z=.421-j*.426,h=.53+j*.313
    box(0,z,.018,2.135,.421,h,wood,T.boards)
    box(0,z+.197,h-.026,2.19,.049,.196,0x34683d,T.enamel)
    for(let i=0;i<3;i++){
      const x=(i-1)*.707
      box(x-.32,z,h-.017,.046,.413,.209,wood)
      const c=[0xc64531,0x769539,0xe4ab35,0x4b6732,0xc27238,0x8f3544][(i+2*j)%6]
      for(let k=0;k<6;k++){
        const a=x+(k%3-1)*.182,b=z+(k<3?.074:-.087)
        post(a,b,h+.069,.074,.137,c,T.cloth,.093,7)
        post(a,b,h+.198,.092,.052,c,T.cloth,.051,7)
        post(a,b,h+.245,.018,.035,leaf,T.leaf,.008,5)
      }
      box(x,z+.23,h-.007,.164,.016,.111,white,T.solid)
      box(x,z+.241,h+.042,.101,.011,.024,c,T.solid)
    }
  }
}

function checkout({box,post,bar}){
  box(0,0,.038,2.382,1.023,.811,blue,T.enamel)
  box(0,0,.806,2.514,1.106,.099,metal,T.metal)
  box(-.296,0,.904,1.737,.963,.046,black,T.treadPlate)
  for(let i=0;i<10;i++)box(-1.107+i*.17,0,.947,.011,.933,.009,iron,T.metal)
  box(.783,0,.91,.374,.564,.053,glass,T.screen)
  box(.908,-.359,.902,.494,.314,.107,iron,T.enamel)
  post(.901,-.361,1,.046,.537,metal)
  box(.902,-.313,1.313,.572,.151,.362,iron,T.enamel)
  box(.902,-.231,1.352,.493,.021,.275,0x85b9ad,T.screen)
  for(let i=0;i<4;i++)box(.864,-.215,1.364+i*.063,.381-.044*i,.014,.033,blue,T.enamel)
  post(-1.117,-.426,.925,.035,.78,iron)
  box(-1.117,-.426,1.641,.23,.227,.317,0x589452,T.light)
  box(-.401,.128,.947,.409,.326,.446,white,T.solid)
  box(-.401,.128,1.084,.417,.339,.167,red,T.solid)
  for(const x of [-.782,-.033]){
    post(x,.173,.95,.077,.283,leaf,T.enamel)
    post(x,.173,1.219,.077,.077,leaf,T.enamel,.039)
    post(x,.173,1.292,.039,.131,leaf,T.enamel)
    post(x,.173,1.411,.044,.046,brass,T.metal)
    post(x,.173,1.016,.079,.146,white,T.solid)
  }
  bar(.54,.439,.952,.537,.144,1.048,.031,red,T.enamel)
}

function freezer({box,post,bar}){
  box(0,0,.014,1.836,1.119,.259,iron,T.metal)
  box(0,0,.163,1.905,1.141,.557,0xcb7165,T.enamel)
  box(0,.556,.394,1.929,.044,.152,white,T.enamel)
  box(0,0,.708,1.967,1.204,.143,metal,T.metal)
  for(let i=0;i<8;i++){
    const x=(i%4-1.5)*.436,z=i<4?.251:-.214
    box(x,z,.84,.388,.43,.061,white,T.terrazzo)
    const c=[0x8eb45e,0xe6d1a7,0xd98889,0x7d442f,0xcc8baf,0xefbf54,0xebe9c1,0x956e59][i]
    box(x,z,.885,.35,.393,.041,c,T.cloth)
    for(let j=0;j<4;j++)post(x+(j%2?.086:-.086),z+(j>=2?.084:-.084),.916,.087,.083,c,T.cloth,.047)
    box(x,z+.152,.946,.116,.037,.087,white,T.solid)
  }
  for(const s of [-1,1]){
    bar(s*.944,-.526,.831,s*.944,-.526,1.563,.037,iron)
    bar(s*.944,-.526,1.563,s*.944,.391,1.48,.041,metal)
    bar(s*.944,.391,1.48,s*.944,.568,.842,.039,metal)
  }
  box(0,-.103,1.534,1.951,.914,.057,glass,T.frosted)
  box(0,.357,1.471,1.962,.116,.091,white,T.light)
}

const draw={bakery:oven,butcher:choppingBlock,florist:bouquet,greengrocer:stalls,supermarket:checkout,gelato:freezer}
export function marketEquipment(g,id){draw[id](g)}
