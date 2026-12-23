const white=0xfff5d6,cream=0xe6c797,wheat=0xd29d5f,leather=0x8a4b30,navy=0x244970,blue=0x4984b5
const green=0x486347,sage=0x859864,orange=0xff7620,lemon=0xffd454,gold=0xe39f34
const dark=0x24232c,grey=0x51545a,iron=0x6e7983,silver=0xc1cecf,wine=0x8c3854,pink=0xe67ea2

function layers({box,rod},c,w,d,count,h){
  for(let i=0;i<count;i++){
    const y=i*h-h*count/2,x=i%2?6:-6
    box(x,y,0,w,h-1,d,c,i%2?.026:-.021)
    const z=(i%2?1:-1)*d/2
    rod([x-w/2,y+h/2,z],[x+w/2,y+h/2,z],h/2,c,h/2,9)
  }
}
function binding({box},c,x,w,d,h){
  box(x,-h/2-2,0,w,4,d,c)
  box(x,h/2-2,0,w,5,d,c)
  for(const sign of [-1,1])box(x,-h/2,sign*d/2,w,h,4,c)
}
function roll({disc,box},c,h,width,band){
  disc(0,-h/2,0,width,h,c,width,14)
  disc(0,h/2,0,width*.58,2,cream,width*.58,12)
  disc(0,h/2+2,0,width*.39,2,leather,width*.39,12)
  for(const sign of [-1,1])disc(0,sign*(h*.5-8)-2,0,width+2,5,band,width+2,14)
  box(32,-h*.48,width-5,74,h*.94,6,c,.18)
}
function card({box}){
  box(0,-5,0,103,9,135,cream)
  box(0,2,0,98,6,128,white)
  box(0,8,-54,84,3,10,leather)
}

export function notionModel(k,id){
  const {box,disc,rod,oval,cut}=k
  switch(id){
    case 'duckCloth':
      layers(k,cream,194,124,4,20)
      binding(k,wheat,25,36,147,82)
      box(24,43,-16,29,4,42,leather)
      break
    case 'woolYarn':
      oval(0,-70,0,75,137,wine,12)
      for(let i=-1;i<=1;i++){
        const start=[i*17-32,22,42],bend=[i*18-15,55,21],top=[i*18,67,0]
        rod(start,bend,5,pink,5,5)
        rod(bend,top,5,pink,5,5)
        rod(top,[i*17+31,24,-39],5,pink,5,5)
      }
      disc(0,-18,0,79,42,white,76,12)
      box(0,-9,76,37,20,5,wheat)
      break
    case 'hidePatch':
      cut([[-86,9],[-61,-54],[-6,-76],[79,-28],[61,50],[9,76],[-68,62]],-8,13,leather)
      for(let j=-1;j<=1;j++)box(j*36,5,j*14-40,19,3,4,cream,.39)
      box(9,6,14,69,7,53,0x6f412c,-.34)
      break
    case 'denim':
      layers(k,navy,181,127,3,19)
      cut([[-32,-31],[42,-31],[42,21],[4,48],[-32,21]],28,8,blue)
      box(2,36,-20,61,4,5,wheat)
      for(const x of [-25,35])disc(x,35,-17,5,4,gold)
      break
    case 'rubberRoll':
      roll(k,dark,92,62,grey)
      for(let j=0;j<4;j++)box(40,-29+j*17,57,47,6,16,grey,.18)
      break
    case 'oiledCloth':
      layers(k,green,164,145,3,25)
      binding(k,sage,-28,37,174,76)
      for(const [x,z,r] of [[21,27,17],[39,-13,11],[9,-36,8]])oval(x,37,z,r,r*.78,0x55aa99)
      break
    case 'lining':
      layers(k,white,189,117,4,13)
      binding(k,cream,12,28,135,53)
      box(12,29,-17,25,6,38,pink)
      break
    case 'batting':
      for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)oval(i*57,-34,j*49,43,65,white,6)
      binding(k,blue,0,33,177,66)
      break
    case 'buttons':
      card(k)
      for(const x of [-24,24])for(const z of [-21,28]){
        disc(x,8,z,20,8,x*z>0?leather:0x439c99,20,12)
        for(const side of [-6,6])disc(x+side,16,z,3,3,dark,3,6)
      }
      break
    case 'zipper':
      for(const sign of [-1,1]){
        box(sign*15,-6,47,29,13,110,navy)
        box(sign*39,-6,-44,29,13,104,navy,sign*.52)
        for(let i=0;i<5;i++)box(sign*(16+i*9),7,-18-i*16,14,5,8,gold,sign*.52)
      }
      for(let i=0;i<6;i++)box(0,7,30+i*12,13,6,6,silver)
      box(0,7,6,38,17,40,iron)
      box(0,22,28,16,8,56,silver)
      break
    case 'laces':
      for(const sign of [-1,1]){
        const ends=[[0,8,0],[sign*56,10,-55],[sign*72,10,-19],[sign*9,13,9],[-sign*52,8,56]]
        for(let i=1;i<ends.length;i++)rod(ends[i-1],ends[i],6,white)
        rod(ends.at(-1),[-sign*66,8,72],7,leather)
      }
      oval(0,0,0,22,33,cream)
      break
    case 'webbing':
      roll(k,green,68,58,sage)
      box(37,-19,55,36,38,10,leather,.18)
      break
    case 'buckle':
      for(const sign of [-1,1]){
        box(sign*56,-9,0,17,18,99,gold)
        box(0,-9,sign*41,104,18,17,gold)
      }
      box(-17,-7,0,19,20,99,wheat)
      box(18,9,0,84,9,13,lemon)
      break
    case 'safetyTape':
      roll(k,orange,56,65,lemon)
      disc(0,-9,0,66,18,silver,66,14)
      box(42,-10,61,67,20,7,silver,.18)
      break
    case 'elastic':
      card(k)
      for(let i=-1;i<=1;i++)box(0,8,9+i*32,109,8,18,dark,.03)
      box(7,16,0,18,9,132,wheat,.24)
      break
    case 'soles':
      for(const s of [-1,1]){
        const x=s*52
        cut([[-39,-66],[-18,-103],[15,-104],[41,-67],[28,71],[17,105],[-25,101],[-33,65]].map(([a,b])=>[x+a,b]),-9,17,dark)
        box(x,7,69,57,13,55,leather)
        for(let i=0;i<4;i++)box(x,7,i*24-68,66,8,12,grey,s*.17)
      }
      break
    default:return false
  }
  return true
}
