import {at,basis,TAU} from '../geo.js'
import {T} from '../mesh.js'
import {fixtureFrame} from './community-rooms.js'

export const sportSizes={
  hoopStand:[1.87,1.349,2.573],ballRack:[1.847,.781,1.268],climbingWall:[2.448,1.116,2.547],
  boxingRing:[3.863,3.861,1.616],heavyBag:[1.169,1.135,2.289],bowlingLane:[1.941,7.618,1.887],
  danceMirror:[2.673,.724,2.453],arcadeCabinet:[.961,1.127,1.896],skateRamp:[3.713,2.366,1.281],
  swimTank:[2.752,5.782,1.324],billiardsTable:[2.831,1.634,.896],weightBench:[1.955,1.474,1.473]
}

const sports={
  gymnasium:'hoopStand',climbing:'climbingWall',boxing:'boxingRing',bowling:'bowlingLane',
  dance:'danceMirror',arcade:'arcadeCabinet',skate:'skateRamp',swimming:'swimTank',
  billiards:'billiardsTable',fitness:'weightBench'
}
const cream=0xe8dfc6,gold=0xcf9c42,blue=0x426587,navy=0x243852,green=0x386142
const clay=0xd76535,cherry=0xa83936,iron=0x46535c,steel=0x869499,coal=0x242626
const wood=0xa67249,dark=0x593820,sea=0x357e8b,hues=[cherry,sea,gold,blue,green,clay]

export function sportRoom(room,place,along,shapeOK,q,u,breadth,depth){
  const id=room.venue,type=sports[id]
  if(!type)return false
  const back=[-u[0],-u[1]],[w,d]=sportSizes[type],z=depth-d*.5-.396
  if(id==='gymnasium'){
    const centered=place(type,q(0,z),back)
    if(!centered)along(type)
    if(centered&&shapeOK(q(0,z-2.995),u,6.764,6.217))
      room.court={p:q(0,z-2.995),u}
    for(const side of [-1,1])for(const h of [3.5,8.214,13.177]){
      place('ballRack',q(side*5.079,h),back)
    }
    for(const extra of ['bench','bench','cabinet','bench'])along(extra)
  }else if(id==='climbing'||id==='dance'){
    for(let a=0;a<Math.min(breadth,13);a+=w+.381){
      for(const sign of a?[-1,1]:[1])place(type,q(a*sign,z),back)
    }
    for(let j=0;j<7;j++)along(type)
    along('bench')
    along(id==='dance'?'console':'rack')
    if(id==='dance'&&shapeOK(q(0,depth*.47),u,5.64,4.83))
      room.parquet={p:q(0,depth*.47),u}
  }else if(id==='boxing'){
    for(const a of [0,3.642,-3.642])if(place(type,q(a,z),back))break
    if(!room.fittings.some(f=>f.type===type))along(type)
    for(const s of [-1,1])for(let j=0;j<3;j++)place('heavyBag',q(s*3.17,2.44+j*2.583),u)
    along('heavyBag')
    along('bench')
  }else{
    const lane=id==='bowling'||id==='swimming'
    const limit=id==='arcade'?22:lane?8:14
    const across=lane?.624:1.732
    let index=0
    for(let x=w*.5+1.36;x<Math.min(breadth,14.02);x+=w+across){
      for(const s of [-1,1])for(let b=z;b>d*.5+.64;b-=d+1.932){
        if(index>=limit)break
        const piece=place(type,q(s*x,b),back)
        if(piece)piece.variant=index++
      }
    }
    if(!index)along(type)
    for(const extra of ['bench','rack',id==='swimming'?'sinkUnit':'counter'])along(extra)
  }
  return true
}

// An unobstructed floor remains ordinary walkable space. Only the
// actual backboard, racks and equipment enter the collision grid.
export function sportFloor(m,room){
  const field=room.court||room.parquet
  if(!field)return
  const {p,u}=field,q=basis(p,u),y=room.y+.016
  if(room.parquet){
    m.flat(p,u,y,5.64,4.83,wood,T.parquet)
    return
  }
  m.flat(p,u,y,6.756,6.208,0xc49764,T.boards)
  m.flat(q(0,1.431),u,y+.004,2.692,2.982,blue,T.enamel)
  for(const s of [-1,1]){
    m.flat(q(0,s*2.961),u,y+.008,6.451,.071,cream,T.mark)
    m.flat(q(s*3.213,0),u,y+.008,.071,5.946,cream,T.mark)
    m.flat(q(s*1.348,1.441),u,y+.008,.073,2.989,cream,T.mark)
  }
  const edge=(i,r)=>at(q(r*Math.cos(i*TAU/28),r*Math.sin(i*TAU/28)),y+.013)
  for(let i=0;i<28;i++)
    m.quad(edge(i,1.277),edge(i,1.352),edge(i+1,1.352),edge(i+1,1.277),cream,T.mark)
}

function hoop({box,m,pt,bar}){
  box(0,-.11,.01,1.462,.947,.167,navy,T.enamel)
  box(0,-.433,.169,.189,.184,2.18,iron,T.metal)
  bar(0,-.423,1.751,0,.022,2.173,.089,iron)
  box(0,.039,1.83,1.769,.123,.737,cream,T.enamel)
  for(const s of [-1,1]){
    box(s*.29,.108,2.057,.041,.014,.364,cherry,T.enamel)
    box(0,.109,2.221+s*.168,.601,.026,.038,cherry,T.enamel)
  }
  const p=(i,r,h)=>pt(r*Math.cos(i*TAU/16),.379+r*Math.sin(i*TAU/16),h)
  for(let i=0;i<16;i++){
    m.beam(p(i,.243,2.059),p(i+1,.243,2.059),.024,clay,T.enamel,5)
    if(i%2===0)m.beam(p(i,.241,2.049),p(i+1,.131,1.731),.012,cream,T.cloth,4)
  }
}

function balls({box,post}){
  for(const s of [-1,1])for(const t of [-1,1])box(s*.838,t*.294,.01,.061,.062,1.148,iron,T.metal)
  for(const h of [.131,.723]){
    box(0,0,h,1.769,.768,.062,steel,T.metal)
    for(let j=-2;j<=2;j++){
      const x=j*.321,c=j%2?clay:cream
      post(x,.021,h+.056,.048,.106,c,T.enamel,.141)
      post(x,.021,h+.161,.141,.088,c,T.enamel)
      post(x,.021,h+.248,.141,.107,c,T.enamel,.046)
    }
  }
}

function climbing({box,bar}){
  box(0,-.356,.043,2.391,.221,2.489,0xb19672,T.boards)
  box(0,0,0,2.424,1.102,.183,blue,T.cloth)
  for(let i=0;i<7;i++)for(let j=0;j<5;j++){
    const x=(j-2)*.421+.112*Math.sin(i*2.73+j)
    const h=.417+i*.311+.064*Math.sin(j*1.964)
    bar(x-.068,-.211,h-.029,x+.068,-.189,h+.037,.081,hues[(j+i*2)%6],T.enamel)
  }
  for(const s of [-1,1])bar(s*.754,-.178,2.449,s*.762,.083,.211,.018,cream,T.cloth)
}

function boxing({box,bar,post}){
  box(0,0,.034,3.741,3.732,.272,navy,T.cloth)
  box(0,0,.291,3.704,3.701,.056,blue,T.cloth)
  for(const s of [-1,1])for(const t of [-1,1]){
    post(s*1.793,t*1.791,.204,.101,1.397,s===t?cherry:cream,T.cloth,.117)
    for(let j=0;j<4;j++){
      const h=.621+.263*j
      if(s>0)bar(-1.789,t*1.788,h,1.79,t*1.788,h,.031,j%2?cream:cherry,T.cloth)
      if(t>0)bar(s*1.791,-1.787,h,s*1.791,1.788,h,.031,j%2?cream:cherry,T.cloth)
    }
  }
}

function punchingBag({post}){
  post(0,0,0,.472,.164,coal,T.metal)
  post(0,0,.142,.086,.519,iron)
  post(0,0,.592,.213,.108,cherry,T.clothDark,.319)
  post(0,0,.698,.319,1.376,cherry,T.clothDark)
  post(0,0,2.073,.319,.122,coal,T.clothDark,.249)
  for(const h of [.834,1.743])post(0,0,h,.324,.106,cream,T.cloth)
}

function bowling({box,post}){
  box(0,0,.022,1.891,7.564,.144,dark,T.siding)
  box(0,0,.166,1.422,7.53,.037,0xdfba79,T.boards)
  for(const s of [-1,1])box(s*.819,0,.163,.192,7.508,.029,iron,T.metal)
  box(0,-3.583,.102,1.865,.322,1.691,navy,T.enamel)
  box(0,-3.401,.952,1.72,.052,.691,coal,T.display)
  for(let i=0;i<6;i++)box((i-2.5)*.262,-3.36,1.078,.209,.028,i%2?.349:.221,i%2?gold:sea,T.light)
  for(let i=0;i<4;i++)for(let j=0;j<=i;j++){
    const x=(j-i*.5)*.297,z=-1.772-i*.31
    post(x,z,.199,.072,.117,cream,T.enamel,.099)
    post(x,z,.313,.099,.139,cream,T.enamel,.036)
    post(x,z,.452,.036,.053,cherry,T.enamel,.033)
    post(x,z,.501,.043,.069,cream,T.enamel,.061)
  }
  post(.38,2.563,.205,.051,.087,cherry,T.enamel,.126)
  post(.38,2.563,.292,.126,.079,cherry,T.enamel)
  post(.38,2.563,.371,.126,.079,cherry,T.enamel,.054)
}

function mirror({box,bar}){
  box(0,-.199,.042,2.567,.174,2.392,dark,T.wood)
  box(0,-.097,.146,2.402,.048,2.141,0x9ab8bf,T.frosted)
  for(const s of [-1,1]){
    box(s*.462,-.064,.154,.036,.04,2.132,gold,T.brass)
    bar(s*1.01,-.092,.994,s*1.01,.28,1.074,.039,iron)
  }
  bar(-1.281,.278,1.073,1.282,.278,1.073,.057,wood,T.wood)
  box(0,-.013,2.203,2.254,.116,.058,cream,T.light)
}

function cabinet({box,bar,post},variant=0){
  const c=hues[variant%hues.length]
  box(0,-.071,.021,.902,.872,1.828,c,T.enamel)
  box(0,.369,.048,.833,.045,1.78,coal,T.metal)
  box(0,.401,.965,.697,.038,.593,navy,T.display)
  box(0,.402,1.64,.781,.056,.143,gold,T.light)
  box(0,.393,.786,.883,.316,.112,iron,T.enamel)
  post(-.23,.509,.888,.016,.113,iron)
  post(-.23,.509,1.002,.051,.037,cherry,T.enamel)
  for(let j=0;j<3;j++)post(.071+.092*j,.469,.897,.038,.034,hues[(j+1)%6],T.enamel)
  for(let j=0;j<5;j++){
    const x=.131*(j-2)
    box(x,.424,1.119+Math.sin(j+variant)*.089,.081,.027,.103,hues[(j+variant)%6],T.light)
  }
  bar(-.187,.447,1.436,.189,.447,1.436,.019,cream,T.light)
}

function ramp({m,pt,box,bar}){
  const h=t=>1.173-.986*Math.cos(t*Math.PI/2)
  box(0,0,0,3.661,2.34,.193,dark,T.wood)
  for(let j=-4;j<4;j++){
    const a=j*.454,b=(j+1)*.454
    const left=h(j*.25),right=h((j+1)*.25)
    m.quad(pt(a,-1.162,left),pt(b,-1.162,right),pt(b,1.162,right),pt(a,1.162,left),wood,T.boards)
    for(const s of [-1,1]){
      const z=s*1.162
      m.quad(pt(a,z,.084),pt(b,z,.084),pt(b,z,right),pt(a,z,left),blue,T.siding)
    }
  }
  for(const s of [-1,1]){
    box(s*1.811,0,.061,.051,2.334,1.096,navy,T.wood)
    bar(s*1.818,-1.173,1.183,s*1.818,1.173,1.183,.051,steel)
  }
}

function pool({box,bar}){
  box(0,0,.046,2.743,5.751,.601,sea,T.azulejo)
  box(0,0,.647,2.651,5.684,.044,0x548fa6,T.pool)
  for(const s of [-1,1]){
    box(s*1.283,0,.631,.161,5.726,.178,cream,T.porcelain)
    box(0,s*2.795,.631,2.678,.144,.178,cream,T.porcelain)
    for(let j=-7;j<=7;j++)box(s*.831,j*.341,.689,.069,.336,.073,j%3?cream:cherry,T.enamel)
    const x=s*.353
    bar(x,2.783,.791,x,2.783,1.231,.031,steel)
    bar(x,2.783,1.232,x,2.347,1.232,.037,steel)
    bar(x,2.347,1.234,x,2.347,.639,.037,steel)
  }
  box(0,-2.503,.698,1.109,.416,.366,blue,T.enamel)
  box(0,-2.281,.788,.911,.062,.167,iron,T.louver)
}

function billiards({box,post,bar}){
  for(const s of [-1,1])for(const t of [-1,1])post(s*1.086,t*.544,.016,.111,.668,dark,T.wood,.143)
  box(0,0,.62,2.771,1.607,.18,dark,T.wood)
  box(0,0,.799,2.649,1.445,.036,green,T.cloth)
  for(const s of [-1,1]){
    box(s*1.349,0,.786,.091,1.578,.082,wood,T.wood)
    box(0,s*.752,.789,2.77,.099,.082,wood,T.wood)
    for(let j=-1;j<=1;j++)post(1.271*j,s*.714,.841,.069,.034,coal,T.dark)
  }
  for(let j=0;j<3;j++)for(let i=0;i<=j;i++)
    post(.351+j*.098,(i-.5*j)*.115,.834,.041,.078,hues[(i+j*2)%6],T.enamel)
  post(-.674,-.141,.839,.042,.078,cream,T.enamel)
  bar(-1.121,.637,.849,.537,.361,.852,.019,cream,T.wood)
}

function weights({box,bar}){
  for(const s of [-1,1]){
    box(s*.483,-.269,.038,.109,.112,1.283,iron,T.metal)
    box(s*.483,-.269,.015,.174,.791,.077,iron,T.metal)
    bar(0,s*.485,.055,0,s*.485,.442,.058,iron)
    box(0,s*.485,.037,.781,.133,.103,iron,T.metal)
  }
  box(0,0,.421,.417,1.322,.144,navy,T.clothDark)
  bar(-.893,-.269,1.289,.894,-.269,1.289,.041,steel)
  for(const s of [-1,1]){
    bar(s*.576,-.269,1.289,s*.701,-.269,1.289,.163,cherry)
    bar(s*.716,-.269,1.289,s*.794,-.269,1.289,.126,coal)
  }
}

export function sportPiece(m,f,y){
  const frame=fixtureFrame(m,f,y)
  switch(f.type){
  case 'hoopStand':return hoop(frame)
  case 'ballRack':return balls(frame)
  case 'climbingWall':return climbing(frame)
  case 'boxingRing':return boxing(frame)
  case 'heavyBag':return punchingBag(frame)
  case 'bowlingLane':return bowling(frame)
  case 'danceMirror':return mirror(frame)
  case 'arcadeCabinet':return cabinet(frame,f.variant)
  case 'skateRamp':return ramp(frame)
  case 'swimTank':return pool(frame)
  case 'billiardsTable':return billiards(frame)
  case 'weightBench':return weights(frame)
  }
}
