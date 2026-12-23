import {cups} from './serving.js'

const bone=0xffefd4,sugar=0xfffaed,butter=0xffcd62,crust=0xbc652e,crumb=0xefba73,brown=0x69321c
const meat=0x9c3726,leaf=0x54883b,berry=0x852953,orange=0xf98b26,iron=0x393838,steel=0xb8b8b1
const teal=0x47948d,red=0xca352c,blue=0x305670,amber=0xe6922d
const glazes={
  ...cups,tea:[leaf,0x866529],soup:[bone,0xba3521],brew:[0x536b82,0x573420],latte:[0xd89c59,0xc58652]
}
export const mug=id=>Object.hasOwn(glazes,id)

function hotDrink({disc,rod,box},id){
  const [c,liquid]=glazes[id]
  const bowl=id==='soup'||id==='broth',r=bowl?68:id==='latte'?58:51
  const foot=id==='teaBrew'||id==='barleyTea'?29:bowl?36:42
  const trim=id==='hotCocoa'||id==='brew'?steel:id==='soup'||id==='latte'?teal:bone
  disc(0,-50,0,foot,10,trim)
  disc(0,-40,0,foot,99,c,r)
  disc(0,59,0,r+2,12,trim)
  disc(0,71,0,r-5,1,liquid)
  if(bowl){
    disc(0,28,0,60,7,trim,63)
  }else{
    rod([r-6,38,0],[r+29,38,0],7,trim)
    rod([r+27,40,0],[r+24,-12,0],8,trim)
    rod([r+25,-11,0],[foot-1,-23,0],7,trim)
  }
  const froth=(x,z,a,c=bone)=>disc(x,72,z,a,2,c,a,9)
  if(id==='tea'||id==='teaBrew'){
    rod([0,70,31],[0,74,55],1.4,sugar)
    rod([0,74,55],[0,18,52],1.4,sugar)
    box(0,-7,52,22,25,4,bone)
    box(0,1,55,14,5,2,brown)
    if(id==='teaBrew')for(const y of [-24,-14,-4])disc(0,y,0,34+(y+24)*.22,4,bone,35+(y+24)*.22)
    else rod([-12,73,9],[15,73,-8],7,leaf,2)
  }else if(id==='brew'){
    rod([-7,2,45],[8,23,47],13,brown)
    rod([-6,-3,58],[7,26,58],2,crust)
    for(const z of [-19,-10,0,9])froth(-33,z,4,crumb)
  }else if(id==='latte'){
    for(const x of [-12,12]){
      froth(x,-7,14)
      rod([x,73,-3],[0,73,22],10,bone,1,7)
    }
    for(const y of [-27,-17])disc(0,y,0,46,4,teal,46)
  }else if(id==='soup'){
    for(const s of [-1,1])rod([0,74,-9],[s*28,86,-21],8,leaf,1)
    for(const x of [-25,0,25])froth(x,25-Math.abs(x)*.5,8)
  }else if(id==='hotCocoa'){
    for(const [x,z] of [[0,14],[-12,-13],[17,-8]])box(x,72,z,21,12,17,bone,x*.05)
  }else if(id==='honeyTea'){
    froth(-14,-6,24,butter)
    disc(-14,74,-6,19,2,orange)
    for(const s of [-1,1])rod([-14,76,-6],[-14+s*12,76,-19],1.6,bone)
  }else if(id==='broth'){
    for(let i=-2;i<=2;i++){
      const x=i*17
      box(x,72,Math.cos(i*2)*20,14,5,8,i%2?orange:leaf,i*.4)
    }
  }else if(id==='milkTea'){
    froth(0,0,31,crumb)
    for(const x of [-22,0,22])box(x,74,0,17,4,21,bone,.2)
  }else if(id==='berryBrew'){
    for(const x of [-13,0,13])disc(x,72,x*.4,8,7,berry,5)
    rod([8,74,-2],[19,82,-26],6,leaf,1)
  }else if(id==='barleyTea'){
    for(let i=0;i<5;i++)rod([-14+i*6,73,6-i*2],[-9+i*6,73,15-i*2],3,crumb,2)
    rod([-12,5,47],[9,29,47],3,butter)
  }
}

function river({cut,disc,box,rod},id){
  const fresh=id==='freshfish',grilled=id==='cookedfish'
  const c=fresh?0x4a8fa7:grilled?0xb26533:0x9f6444
  const shape=[[-79,-12],[-56,-31],[-16,-37],[25,-26],[59,-9],[59,9],[25,26],[-16,37],[-56,31],[-79,12]]
  cut(shape,-18,34,c,fresh?0x99c1cb:grilled?0xc37a43:0xb58b61)
  cut([[44,0],[92,-33],[83,2],[92,33]],-7,14,c)
  cut([[-36,-28],[-14,-56],[17,-25]],-4,11,c)
  rod([-57,16,0],[-49,16,5],6,bone,6)
  disc(-54,17,1,7,4,bone)
  disc(-54,21,1,4,1,iron)
  if(fresh){
    cut([[-8,3],[20,3],[4,24]],16,5,c)
    rod([-62,17,-11],[30,17,-6],3,bone,1)
    for(const x of [-5,9,23,37])rod([x,17,2],[x+8,17,11],2,steel)
  }else{
    for(const x of [-31,-11,9,29])box(x,16,0,5,3,x===29?32:51,grilled?brown:bone,.45)
    if(grilled){
      disc(-20,16,29,21,6,butter)
      disc(-20,22,29,15,2,0xffff73)
      for(const x of [-8,8])rod([-20,24,29],[-20+x,24,14],2,bone)
    }else{
      for(const y of [-21,18])box(0,y,0,24,4,75,bone)
      for(const z of [-36,36])box(0,-20,z,24,40,4,bone)
    }
  }
}

function cuts({cut,rod,disc,box},id){
  if(id==='cheese'){
    const triangle=[[-54,13],[44,-33],[53,39],[-52,22]]
    cut(triangle,-39,81,0xffbe39,butter)
    cut([[42,-34],[56,-29],[64,33],[52,40]],-41,85,0xb43120,red)
    for(const [x,z,a] of [[27,-6,10],[-23,10,5],[1,17,8]])disc(x,42,z,a,1,0xc47a1f)
    for(const [x,y,r] of [[-19,18,7],[20,-11,10]])rod([x,y,24],[x,y,33+x*.15],r,0xb96b21)
  }else if(id==='sausage'){
    const at=a=>[Math.sin(a)*46,11-Math.cos(a)*56,0]
    for(let i=-4;i<4;i++){
      const a=at(i*.62),b=at((i+1)*.62)
      rod(a,b,17,meat,17,9)
      rod([b[0],b[1],-12],[b[0],b[1],12],14,meat,14,8)
      rod([a[0],a[1],15],[b[0],b[1],15],2,crumb)
    }
    for(const sign of [-1,1]){
      const p=at(sign*2.48)
      rod(p,[sign*13,68,0],3,brown,8)
      rod([sign*39,21,0],[sign*34,33,0],20,sign===1?red:bone)
    }
  }else if(id==='steak'){
    const points=[[-65,-6],[-39,-42],[21,-51],[55,-33],[68,2],[54,34],[26,41],[-34,36],[-65,20]]
    cut(points,-20,37,0xe9957e,bone)
    cut(points.map(([x,z])=>[x*.89,z*.85]),17,4,red)
    disc(30,21,-13,17,3,bone)
    disc(30,24,-13,10,1,0xa2705f)
    rod([11,21,-5],[-17,21,29],5,bone,2)
    rod([-5,21,13],[-48,21,-5],4,bone,1)
  }else if(id==='spoiled'){
    disc(0,-41,0,45,46,0x726844,56,9)
    disc(0,5,0,56,22,0x818143,35,9)
    for(const [x,y,z,r] of [[9,25,6,20],[-31,14,16,12],[13,1,42,15],[-16,24,-8,14]]){
      disc(x,y,z,r,12,0x53743d,r*.7,7)
      disc(x,y+12,z,r*.7,4,0x90aa49,r*.45,7)
    }
  }else return false
  return true
}

function bakery({disc,rod,box,cut},id){
  if(id==='bread'){
    for(const x of [-29,29])disc(x,-40,0,37,54,crust,45)
    box(0,-35,0,61,56,85,crust)
    for(let i=-2;i<=2;i++){
      disc(i*22,12,0,37,21,crust,31,10)
      disc(i*22,33,0,31,12,crumb,14,10)
    }
    for(const x of [-31,-10,11,32])box(x,36,0,5,10,54,bone,.3)
  }else if(id==='toast'){
    box(0,-55,0,91,93,28,crust)
    rod([0,23,-14],[0,23,14],52,crust,52,12)
    box(0,-47,0,79,86,32,crumb)
    rod([0,23,-16],[0,23,16],44,crumb,44,12)
    box(0,-34,17,70,82,8,butter)
    box(17,-44,20,12,18,7,butter)
    for(const [x,y] of [[-19,5],[9,33],[18,-18]])rod([x,y,21],[x,y,22],5,amber)
  }else if(id==='sandwich'){
    for(const [y,c] of [[-48,crust],[21,crust]]){
      box(0,y,0,103,27,101,c)
      box(0,y+2,0,104,23,102,bone)
      box(0,y+24,0,87,4,86,bone)
    }
    box(0,-20,0,111,9,108,leaf,.11)
    for(const x of [-24,24])for(const z of [-24,24])disc(x,-11,z,30,17,red)
    box(0,6,0,107,15,105,butter,-.14)
    for(const x of [-29,15,-4])disc(x,49,x/2,3,1,crumb)
  }else if(id==='pie'||id==='tart'){
    const pie=id==='pie',r=pie?66:53
    disc(0,-41,0,r-19,67,crust,r)
    disc(0,26,0,r,11,crumb,r-3)
    disc(0,37,0,r-10,5,pie?0xce7a35:butter)
    for(let i=0;i<12;i++){
      const a=Math.PI*i/6
      disc(Math.cos(a)*(r-6),34,Math.sin(a)*(r-6),10,10,crumb,5,6)
    }
    if(pie){
      for(const s of [-1,1])rod([0,43,4],[s*23,55,-15],9,leaf,2)
      for(let i=-1;i<=1;i++)box(i*20,42,22,5,2,24,brown,-.31)
    }else{
      disc(0,42,0,22,10,bone,15)
      disc(0,52,0,15,10,sugar,5)
      rod([0,59,0],[9,69,0],6,sugar,1)
    }
  }else if(id==='pastry'){
    for(const x of [-30,27]){
      const y=x<0?-42:-6
      disc(x,y,0,29,25,crust,41)
      disc(x,y+25,0,41,14,crumb,34)
      let p=[x,y+39,0]
      for(let i=1;i<=13;i++){
        const a=i*.81,next=[x+Math.cos(a)*i*2,y+39,Math.sin(a)*i*2]
        rod(p,next,3,brown,3,5)
        p=next
      }
    }
  }else if(id==='omelette'){
    disc(0,-31,0,44,56,iron,74)
    disc(0,25,0,74,6,steel)
    disc(0,31,0,68,2,iron)
    rod([50,13,0],[137,37,0],12,iron,16)
    cut([[-61,-8],[62,-8],[53,20],[21,47],[-25,49],[-52,32]],33,19,amber,butter)
    for(const [x,z] of [[-21,10],[14,24],[32,2]])box(x,52,z,6,3,14,leaf,.36)
    for(const x of [-34,-10,10,29])disc(x,32,-20,10,5,x<0?crust:leaf)
  }else return false
  return true
}

function dinner({disc,rod,box},id){
  if(id==='skewers'){
    for(const s of [-1,1]){
      rod([-52*s,-86,s*19],[46*s,73,s*19],4,brown,3)
      for(let i=0;i<4;i++){
        const y=i*29-39
        box(y*s*.6,y,s*19,35,26,32,[leaf,red,crust,amber][(i+(s<0?1:0))%4],s*.43)
      }
    }
  }else if(id==='skillet'){
    disc(0,-27,0,53,41,iron,71)
    disc(0,14,0,71,8,steel)
    disc(0,22,0,66,2,iron)
    rod([60,7,0],[147,29,0],13,iron,16)
    disc(-25,24,10,33,9,sugar,31,10)
    disc(-29,33,9,16,10,butter,12)
    for(const z of [-28,19])disc(32,24,z,19,14,red,15)
    rod([9,40,43],[39,40,-37],11,crust)
    rod([-41,33,-26],[15,34,-31],9,meat)
  }else if(id==='roast'){
    disc(0,-26,0,38,30,teal,73)
    disc(0,4,0,73,7,bone)
    for(const [x,z] of [[31,-25],[-29,32],[20,31],[-40,-24]])disc(x,11,z,19,25,butter,14,8)
    rod([-41,31,-17],[59,48,11],11,bone)
    rod([-33,37,-15],[24,42,5],36,crust,21,9)
    for(const x of [-20,-3,14])box(x,61-x*.16,x*.24,5,7,23,brown,.14)
    for(const x of [54,65])disc(x,44,11,11,15,bone,10,7)
  }else if(['curry','stew','porridge'].includes(id)){
    const oats=id==='porridge',curry=id==='curry',c=oats?teal:curry?blue:crust
    disc(0,-47,0,35,12,c)
    disc(0,-35,0,36,76,c,65)
    disc(0,41,0,66,10,bone)
    disc(0,-6,0,49,7,bone,51)
    disc(0,51,0,62,3,oats?0xf6d9a2:curry?0xb15522:0x7f2e19)
    if(oats){
      rod([29,53,-14],[72,122,-39],5,steel,7)
      for(const [x,z] of [[5,12],[-19,-8],[0,-10]])disc(x,54,z,11,10,berry,7)
    }else if(curry){
      for(const z of [-24,0,24])disc(-23,54,z,22,8,sugar,16,8)
      for(const z of [-26,0,24])box(23,54,z,21,13,21,z===0?butter:orange,.3)
      rod([-16,62,0],[-29,68,21],6,leaf,3)
    }else{
      for(let i=0;i<8;i++){
        const x=Math.cos(i*2.4)*14*Math.sqrt(i),z=Math.sin(i*2.4)*14*Math.sqrt(i)
        box(x,54,z,14,10+i%3,16,[leaf,orange,brown,crumb][i%4],i*.5)
      }
    }
  }else return false
  return true
}

export function dishes(k,id){
  if(mug(id))hotDrink(k,id)
  else if(['freshfish','cookedfish','driedfish'].includes(id))river(k,id)
  else return cuts(k,id)||bakery(k,id)||dinner(k,id)
  return true
}
