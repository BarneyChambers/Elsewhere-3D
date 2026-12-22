import {T} from '../mesh.js'
import {TAU} from '../geo.js'

const iron=0x303a40,steel=0x868a85,cream=0xe6dbc4,yellow=0xeac039
const red=0xb8382c,blue=0x24456f,wood=0x815036,gold=0xb99856

export const serviceSizes={
  police:[2.413,1.086,1.831],firehouse:[2.184,1.073,2.172],
  'post-office':[2.232,.87,2.184],bank:[2.277,1.337,2.44]
}

export function serviceDesk({box,bar,post,loop},id){
  if(id==='police'){
    box(0,-.027,.017,2.377,.93,.788,blue,T.louver)
    box(0,0,.793,2.41,1.028,.094,iron,T.enamel)
    for(const x of [-.68,.022]){
      post(x,-.201,.888,.057,.556,iron)
      box(x,-.207,1.189,.688,.146,.56,iron,T.metal)
      box(x,-.125,1.216,.61,.019,.472,0x698692,T.screen)
      box(x,.157,.894,.57,.264,.071,steel,T.louver)
    }
    box(.765,-.217,.916,.59,.469,.7,iron,T.louver)
    for(const h of [1.095,1.33]){
      box(.671,.021,h,.282,.036,.11,0x74ad8e,T.screen)
      for(const x of [.907,.99])bar(x,.037,h,x,.117,h,.039,cream)
    }
    bar(.974,-.36,1.59,.974,-.36,1.814,.017,steel)
    box(.608,.31,.931,.453,.214,.131,steel,T.metal)
    bar(.408,.31,1.136,.819,.31,1.136,.068,iron)
  }else if(id==='firehouse'){
    box(0,-.379,0,2.164,.221,2.121,red,T.enamel)
    box(0,0,.011,2.162,1.036,.208,iron,T.treadPlate)
    box(0,0,2.011,2.16,1.04,.148,iron,T.treadPlate)
    for(const s of [-1,1])box(s*1.024,0,.016,.117,1.044,2.113,red,T.enamel)
    for(const x of [-.61,0,.61]){
      post(x,.06,1.671,.229,.074,yellow,T.enamel)
      post(x,.06,1.74,.189,.178,yellow,T.enamel,.096,9)
      box(x,.012,.634,.446,.35,.908,0x3e4849,T.cloth)
      for(const h of [.711,1.198])box(x,.018,h,.461,.36,.077,yellow,T.enamel)
      for(const s of [-1,1]){
        const a=x+s*.125
        box(a,.047,.234,.161,.211,.358,iron,T.clothDark)
        box(a,.145,.221,.172,.363,.124,iron,T.clothDark)
        box(a,.048,.448,.174,.231,.071,yellow,T.enamel)
      }
    }
  }else if(id==='post-office'){
    box(0,-.338,.026,2.216,.163,2.128,wood,T.wood)
    for(let j=0;j<=5;j++)box(0,.02,j*.408+.077,2.22,.787,.056,wood,T.boards)
    for(let i=0;i<=5;i++)box((i-2.5)*.424,.011,.121,.073,.783,1.985,wood,T.wood)
    for(let i=-2;i<=2;i++)for(let j=0;j<5;j++){
      const x=i*.424,z=.073,h=j*.408+.143
      if((i+j+2)%5===0)continue
      if((i+j)%3===0){
        box(x,z,h,.325,.549,.309,0xb78652,T.cloth)
        box(x,z+.28,h+.062,.127,.026,.097,cream,T.solid)
        box(x,z,h,.039,.561,.318,0xe0b77f,T.solid)
      }else{
        for(let k=0;k<2+(j+i+2)%3;k++)
          box(x,.088,h+.042*k,.309,.441,.033,k===1?0xac896b:cream,T.solid)
      }
    }
  }else if(id==='bank'){
    box(0,-.088,0,2.26,1.137,2.417,iron,T.treadPlate)
    box(0,.447,.131,2.043,.163,2.133,steel,T.metal)
    loop(0,.544,1.185,.864,.864,.069,iron)
    loop(0,.591,1.185,.435,.435,.048,gold,T.brass)
    for(let i=0;i<6;i++){
      const a=i*TAU/6
      bar(0,.591,1.185,.541*Math.cos(a),.591,1.185+.541*Math.sin(a),.027,iron)
      bar(.742*Math.cos(a),.538,1.185+.742*Math.sin(a),
        .925*Math.cos(a),.538,1.185+.925*Math.sin(a),.071,steel)
    }
    bar(0,.556,1.185,0,.643,1.185,.123,gold,T.brass)
    for(const x of [-.986,.986])for(const h of [.573,1.529])box(x,.503,h,.172,.246,.278,iron,T.metal)
  }
}
