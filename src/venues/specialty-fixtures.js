import {T} from '../mesh.js'
import {TAU} from '../geo.js'

const brass=0xe4b95b,green=0x34634e,blue=0x2b5272,red=0xb24943,cream=0xf1e8d4
const iron=0x374045,steel=0x969c9e,glass=0x80aaac,black=0x1f252a,wood=0x8e5333

export const specialtySizes={
  bookshop:[2.173,1.147,1.988],tailor:[2.148,1.073,1.832],barber:[1.831,.89,2.111],
  jeweller:[2.113,.941,1.917],electronics:[2.416,1.084,1.964],laundrette:[2.313,1.094,1.791]
}

function newBooks({box,post,bar}){
  const ink=[0x75516a,green,red,blue,0xc37d4f]
  box(0,0,.031,2.129,1.103,.27,green,T.siding)
  for(let i=0;i<3;i++){
    const z=.328-i*.348,y=.369+i*.464
    box(0,z,.183,2.162,.327,y-.182,wood,T.boards)
    box(0,z+.166,y-.012,2.142,.051,.081,brass,T.brass)
    for(let j=0;j<7;j++){
      const x=(j-3)*.289,h=.246+((j+i)%3)*.056
      box(x,z,y,.234,.238,h,ink[(i*4+j)%5],T.cloth)
      box(x,z+.108,y+h*.593,.171,.042,.061,cream,T.solid)
      box(x,z+.131,y+h*.593+.019,.067+.023*(j%3),.007,.016,iron,T.solid)
      box(x-.084,z+.121,y+.013,.014,.02,h-.033,brass,T.brass)
    }
  }
  for(const s of [-1,1])post(s*.911,-.483,.188,.04,1.7,brass,T.brass)
  box(0,-.482,1.741,2.056,.109,.221,green,T.wood)
  for(const s of [-1,1]){
    const x=s*.157
    bar(0,-.404,1.78,x,-.404,1.821,.014,cream)
    bar(0,-.404,1.879,x,-.404,1.921,.014,cream)
    bar(x,-.404,1.821,x,-.404,1.921,.014,cream)
  }
}

function tailoring({box,post,bar,m,pt}){
  box(-.327,-.084,.792,1.424,.824,.109,wood,T.wood)
  for(const x of [-.923,.237])for(const z of [-.374,.227])box(x,z,.024,.073,.091,.782,iron,T.metal)
  box(-.411,.091,.904,.901,.366,.059,iron,T.metal)
  box(-.121,.043,.948,.208,.202,.376,green,T.enamel)
  box(-.356,.043,1.244,.686,.194,.168,green,T.enamel)
  box(-.647,.043,1.122,.154,.151,.203,green,T.enamel)
  post(-.649,.043,.965,.012,.202,steel)
  post(-.194,.043,1.411,.059,.131,red,T.cloth)
  m.beam(pt(-.073,.067,1.257),pt(.11,.067,1.257),.136,iron,T.metal,12,.136,true)
  box(-.721,.093,.966,.447,.442,.029,0xd8a7a3,T.cloth)
  for(let j=0;j<5;j++)box(-.719,-.069+j*.079,.993,.418,.037,.009,j%2?red:brass,T.cloth)
  const x=.698
  post(x,0,.026,.316,.051,iron,T.metal)
  post(x,0,.061,.033,.647,steel)
  for(const [y,r,h,R] of [[.543,.312,.381,.245],[.914,.251,.23,.177],[1.139,.177,.216,.231],
    [1.343,.239,.189,.217],[1.521,.227,.103,.078],[1.611,.077,.112,.077]])
    post(x,0,y,r,h,0x9c5266,T.cloth,R,11)
  post(x,0,1.721,.058,.102,brass,T.brass,.032)
  post(x,0,1.105,.194,.064,brass,T.brass,.187,12)
  for(const s of [-1,1])bar(x+.078*s,.081,1.596,x+.104*s,.216,1.231,.019,cream,T.cloth)
}

function washStand({box,post,bar}){
  box(0,-.351,.053,1.792,.157,2.013,blue,T.azulejo)
  box(0,-.018,.023,1.724,.776,.761,wood,T.wood)
  box(0,-.039,.757,1.799,.786,.096,cream,T.terrazzo)
  for(const j of [-1,1])box(j*.406,.362,.144,.752,.061,.512,blue,T.siding)
  box(0,-.256,1.214,1.314,.089,.783,steel,T.metal)
  box(0,-.207,1.246,1.253,.022,.721,glass,T.frosted)
  for(const s of [-1,1])bar(s*.77,-.216,1.169,s*.77,-.216,2.017,.051,cream,T.light)
  post(0,.046,.852,.247,.131,cream,T.slab,.339,14)
  post(0,.046,.98,.297,.026,glass,T.enamel,.306,14)
  bar(0,-.233,.893,0,-.233,1.185,.039,steel)
  bar(0,-.233,1.185,0,-.061,1.185,.039,steel)
  for(let j=0;j<3;j++){
    const x=.468+j*.138
    post(x,.035,.854,.066,.211,[blue,cream,red][j],T.enamel)
    post(x,.035,1.064,.034,.051,steel)
    bar(x,.035,1.116,x,.106,1.116,.011,iron)
    box(-.614,.019,.861+j*.077,.416,.351,.069,j%2?red:cream,T.cloth)
  }
}

function jewels({box,bar,post}){
  box(0,-.01,.033,2.041,.839,.728,0x26534b,T.wood)
  box(0,0,.723,2.097,.911,.116,brass,T.brass)
  box(0,0,.833,1.978,.829,.056,black,T.cloth)
  for(const s of [-1,1])for(const j of [-1,1])post(.977*s,.388*j,.803,.024,.978,brass,T.brass)
  box(0,0,1.768,2.084,.913,.104,brass,T.brass)
  for(let i=-1;i<=1;i++){
    const x=i*.615
    post(x,0,.891,.219,.163,iron,T.cloth,.131,12)
    post(x,0,1.043,.121,.261,iron,T.cloth,.257,12)
    post(x,0,1.285,.257,.165,iron,T.cloth,.107,12)
    post(x,0,1.436,.107,.132,iron,T.cloth)
    post(x,0,1.713,.079,.071,cream,T.light)
    for(const s of [-1,1]){
      bar(x+.087*s,.083,1.451,x+.166*s,.206,1.312,.019,brass,T.brass)
      bar(x+.166*s,.206,1.312,x,.227,1.164,.021,brass,T.brass)
    }
    post(x,.237,1.082,.021,.093,[green,red,glass][i+1],T.enamel,.079,6)
    post(x,.237,1.174,.079,.029,[green,red,glass][i+1],T.enamel,.066,6)
  }
}

function homeCinema({box,bar,post,m,pt}){
  box(0,0,.021,2.374,1.049,.651,iron,T.siding)
  box(0,0,.654,2.397,1.057,.093,steel,T.metal)
  box(0,-.204,.812,1.481,.129,1.087,black,T.enamel)
  box(0,-.122,.869,1.393,.054,.965,0x597f96,T.screen)
  for(let i=0;i<5;i++)box(-.423,-.069,1.034+i*.123,.377,.051,.046,i===3?red:cream,T.enamel)
  bar(-.458,-.254,.883,-.585,-.063,.747,.029,iron)
  bar(.458,-.254,.883,.585,-.063,.747,.029,iron)
  for(const s of [-1,1]){
    const x=.961*s
    box(x,-.061,.746,.391,.489,1.067,black,T.clothDark)
    for(const [h,r] of [[1.002,.136],[1.368,.111],[1.647,.059]]){
      m.beam(pt(x,.148,h),pt(x,.224,h),r,steel,T.metal,12,r,true)
      m.beam(pt(x,.224,h),pt(x,.244,h),r*.814,iron,T.enamel,12,r*.671,true)
    }
  }
  box(-.039,.29,.758,1.019,.307,.131,iron,T.enamel)
  for(let i=0;i<6;i++)post(-.441+i*.074,.437,.817,.021,.026,i%2?blue:glass,T.light)
  box(.271,.437,.796,.233,.024,.069,steel,T.display)
}

function laundry({box,post,m,pt}){
  for(const s of [-1,1]){
    const x=.567*s
    box(x,0,.041,1.089,1.006,1.487,cream,T.enamel)
    box(x,0,1.426,1.105,1.012,.219,blue,T.enamel)
    box(x,.502,1.478,.339,.026,.103,black,T.display)
    box(x,.505,.194,.803,.028,.111,steel,T.louver)
    const circle=(h,z,r,c,t=T.metal)=>m.beam(pt(x,.448,h),pt(x,z,h),r,c,t,18,r,true)
    circle(.868,.506,.443,steel)
    circle(.868,.531,.384,iron)
    circle(.868,.548,.304,glass,T.frosted)
    for(let i=0;i<6;i++){
      const a=TAU*i/6
      post(x+.194*Math.cos(a),.549,.829+.174*Math.sin(a),.037,.073,i%2?cream:blue,T.cloth)
    }
    for(const side of [-1,1])m.beam(pt(x+.341*side,.487,1.539),pt(x+.341*side,.56,1.539),.061,steel,T.metal,8,.061,true)
    for(let j=0;j<3;j++)box(x,.116,1.645+.047*j,.468,.396,.045,j%2?blue:cream,T.cloth)
  }
}
const draw={bookshop:newBooks,tailor:tailoring,barber:washStand,jeweller:jewels,electronics:homeCinema,laundrette:laundry}
export function specialtyEquipment(g,id){draw[id](g)}
