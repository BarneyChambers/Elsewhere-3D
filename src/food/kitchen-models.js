// Each plate rests at the same grip height, with space for a finger
// beneath the rim. The food is built at serving size in millimetres.
const white=0xfff9e5,cream=0xffdf99,eggs=0xffce22,red=0xd73321,tomato=0xa52219,berry=0x9d1839,pink=0xf77c79
const gold=0xf6af47,toast=0xb35727,brown=0x572816,meat=0x823a24,carrot=0xeb6328,rye=0xd89250
const leaf=0x518537,pea=0x9abe3c,green=0x224722,teal=0x287475,blue=0x315485,plum=0x663d5e,iron=0x504d53
const plates={
  carawaySausage:[white,blue],fishChips:[blue,white],paprikaSteak:[iron,carrot],
  misoEggplant:[cream,red],gingerGreens:[white,red],tahiniFish:[teal,cream],codPotato:[white,blue],
  nasiGoreng:[green,cream],basilGnocchi:[white,leaf],risotto:[plum,white],
  potstickers:[red,white],rolledEgg:[white,teal],samosa:[blue,cream]
}
const bowls={
  gobi:[teal,gold],shorsheFish:[red,carrot],yakhni:[blue,cream],beetSalad:[cream,berry],
  bulgurPilav:[white,rye],chestnutPasta:[teal,cream],chanaMasala:[gold,tomato],saag:[iron,leaf],
  coconutChicken:[red,gold],guavaRice:[teal,white]
}
function dish({disc,box,rod,cut},id){
  if(Object.hasOwn(plates,id)){
    const [base,rim]=plates[id]
    disc(0,-19,0,53,8,base,74,14)
    disc(0,-11,0,75,5,rim,77,14)
    disc(0,-6,0,71,3,base,68,14)
  }else if(Object.hasOwn(bowls,id)){
    const [base,sauce]=bowls[id]
    disc(0,-42,0,36,6,base)
    disc(0,-36,0,38,57,base,66)
    disc(0,21,0,64,6,cream,66)
    disc(0,27,0,60,3,sauce)
  }else return false
  const scatter=(count,r,place)=>{
    for(let i=0;i<count;i++){
      const a=2.4*i,d=r*Math.sqrt(i/count)
      place(d*Math.cos(a),d*Math.sin(a),i,a)
    }
  }
  switch(id){
    case 'carawaySausage':
      for(let i=-3;i<=3;i++)box(12*i,-3,-23-i%2*8,17,18+i*i,46,cream,.72*i)
      for(let i=-1;i<=1;i++){
        rod([i*29-14,14,32-i*i*11],[i*29+15,14,27-i*i*11],16,toast)
        rod([i*29-8,27,24-i*i*11],[i*29,27,35-i*i*11],3,meat)
      }
      break
    case 'fishChips':
      cut([[-61,16],[-45,3],[7,-2],[47,15],[13,38],[-36,41],[-59,32]],-3,21,rye,gold)
      for(let i=-2;i<=2;i++)box(-13+i*15,18,20+i*2,9,5,11+i*i,toast,.53)
      for(let i=-3;i<=3;i++)box(i*12,-3,-26,10,19+i%2*4,48,cream,.3*i)
      disc(33,0,32,17,12,eggs)
      break
    case 'paprikaSteak':
      for(let i=-2;i<=2;i++){
        const z=i*16
        box(-14,-3,z,77-i*i*5,20,18,meat,.09)
        box(-16,17,z+1,60-i*i*6,1,11,pink,.09)
        box(40,0,z,21,11,14,i%2?red:pea,i*.49)
      }
      break
    case 'misoEggplant':
      for(const t of [-1,1]){
        rod([25*t,13,-41],[25*t,13,30],12,plum,24,9)
        rod([25*t,13,30],[25*t,13,48],24,plum,10,9)
        box(25*t,27,3,27,7,72,rye)
        for(let n=-2;n<=2;n++)box(25*t,34,n*13,24,2,5,brown,.47)
        box(23*t,16,-45,16,9,17,green)
      }
      break
    case 'gingerGreens':
      scatter(9,50,(x,z,i,a)=>{
        rod([x*.75,-2,z*.75],[x,12,z],4,pea,7)
        disc(x,10,z,15,15,i%2?green:leaf,12,8)
        box(x,25,z,8,3,19,i%3?pea:cream,a)
      })
      break
    case 'tahiniFish':
      box(0,-3,0,108,19,63,rye,-.16)
      box(0,16,0,101,9,54,cream,-.16)
      for(let i=-3;i<=3;i++)box(i*12,25,i*5,6,4,17,white,.44)
      disc(-27,5,-30,18,12,eggs)
      disc(-27,17,-30,13,2,white)
      break
    case 'codPotato':
      disc(0,-3,0,49,16,gold,57)
      scatter(14,45,(x,z,i,a)=>box(x,12+i%4*4,z,7,7,39,i%3?cream:white,a))
      for(let i=-1;i<=1;i++)box(i*28,30,i*9,13,7,7,eggs,i)
      break
    case 'nasiGoreng':
      disc(0,-3,0,50,19,meat,47)
      disc(0,16,0,45,15,toast,33)
      disc(-4,31,4,35,5,white,39,10)
      disc(-2,36,3,17,9,eggs,11)
      for(let i=-2;i<=2;i++)box(i*19,10,45-i*i*5,8,15,6,i%2?red:pea,-.5)
      break
    case 'basilGnocchi':
      disc(0,-3,0,57,12,tomato)
      scatter(11,45,(x,z,i,a)=>{
        box(x,9,z,23,14,16,cream,a)
        box(x,23,z,5,2,15,i%3?rye:leaf,a)
      })
      break
    case 'risotto':
      disc(0,-3,0,52,16,cream,58)
      scatter(6,42,(x,z,i,a)=>{
        box(x,13,z,10,14,10,rye,a)
        disc(x,26,z,8,6,i%2?gold:toast,15,8)
      })
      break
    case 'potstickers':
      for(const [x,z] of [[-24,23],[23,23],[-24,-21],[24,-22]]){
        disc(x,-3,z,18,6,rye,23,8)
        disc(x,3,z,23,16,cream,12,8)
        for(let i=-1;i<=1;i++)box(x+i*8,18,z,7,8-i*i*3,14,white,.58)
      }
      break
    case 'rolledEgg':
      for(let i=-1;i<=1;i++){
        const x=32*i
        rod([x,17,-24],[x,17,24],18,gold,19,8)
        rod([x,17,24],[x,17,27],13,white,13,8)
        box(x-3,14,27,11,6,4,leaf,.1)
      }
      break
    case 'samosa':
      for(const t of [-1,1]){
        disc(t*21,-3,t*18,35,21,toast,39,3)
        disc(t*21,18,t*18,39,15,gold,24,3)
        for(let i=-1;i<=1;i++)box(t*21+8*i,32,t*18+5,5,2,7,t<0?rye:cream,i*.7)
      }
      break
    case 'gobi':
      scatter(8,42,(x,z,i,a)=>{
        box(x,29,z,23,18,20,i%2?gold:cream,a)
        disc(x,44,z,11,7,i%2?carrot:eggs,9,6)
      })
      break
    case 'shorsheFish':
      for(let i=-1;i<=1;i++){
        const x=26*i,z=i*12
        box(x,30,z,24,12,46,gold,.17)
        box(x,42,z,16,3,35,cream,.17)
      }
      rod([-33,47,-17],[28,48,14],6,leaf,2)
      break
    case 'yakhni':
      scatter(6,39,(x,z,i,a)=>box(x,30,z,17,16,26,i%2?toast:rye,a))
      scatter(12,44,(x,z,i,a)=>box(x,45,z,5,3,14,i%4?white:green,a))
      break
    case 'beetSalad':
      scatter(14,47,(x,z,i,a)=>box(x,28+i%3*4,z,19,20,17,[pink,berry,cream,carrot][i%4],a))
      break
    case 'bulgurPilav':
      scatter(19,47,(x,z,i,a)=>box(x,29,z,9,7,16,[gold,red,toast,cream,green][i%5],a))
      break
    case 'chestnutPasta':
      for(let i=-2;i<=2;i++){
        box(i*15,30,-3,13,11,86-i*i*5,gold,.22)
        box(i*15,40,8,12,7,72-i*i*7,cream,-.16)
      }
      for(const [x,z] of [[0,-22],[19,17],[-25,11]])disc(x,45,z,13,12,brown,9,7)
      break
    case 'chanaMasala':
      scatter(12,46,(x,z,i)=>disc(x,29,z,12,13,i%2?gold:rye,9,6))
      box(0,43,0,12,4,34,leaf,.71)
      break
    case 'saag':
      scatter(7,44,(x,z,i,a)=>{
        box(x,30,z,20,17,20,white,a)
        box(x,46,z,15,2,11,i%3?cream:leaf,a)
      })
      break
    case 'coconutChicken':
      scatter(6,41,(x,z,i,a)=>{
        box(x,30,z,25,20,25,rye,a)
        box(x,48,z,17,5,22,cream,a)
      })
      for(const t of [-1,1])rod([26*t,52,-22],[14*t,52,25],5,red,1)
      break
    case 'guavaRice':
      disc(0,30,0,42,6,pink,40)
      for(const x of [-22,0,22])box(x,36,x*.59,19,14,26,red,.54)
      for(let i=-3;i<=3;i++)box(13*i,50,-4*i,4,3,12,cream,.3*i)
      break
  }
  return true
}

function slice({cut,box,disc},id){
  const shape=[[-62,-47],[0,-58],[62,-47],[4,61],[-5,61]]
  cut(shape,-14,17,toast,gold)
  cut([[-53,-37],[0,-44],[53,-37],[0,55]],3,5,tomato,cream)
  box(-27,1,-44,56,12,15,rye,-.17)
  box(27,1,-44,56,12,15,rye,.17)
  for(const [x,z] of [[-25,-22],[17,-18],[1,17]]){
    if(id==='margherita'){
      disc(x,8,z,14,5,red)
      box(x+3,13,z,11,3,19,leaf,x*.03)
    }else if(id==='fungiSlice'){
      disc(x,8,z,13,7,meat,10,7)
      box(x,15,z+6,9,2,13,rye)
    }else{
      disc(x,8,z,16,5,red,15,10)
      box(x,13,z,13,3,5,cream,.71)
    }
  }
}

export function kitchenModel(k,id){
  if(dish(k,id))return true
  const {disc,box,cut}=k
  switch(id){
    case 'leekTart':
      disc(0,-16,0,50,25,toast,61,14)
      disc(0,9,0,58,5,gold)
      for(const [x,z] of [[-21,12],[3,-23],[25,15],[-32,-15],[0,30]]){
        disc(x,14,z,12,6,leaf,13,7)
        disc(x,20,z,8,2,cream,7,7)
      }
      break
    case 'forestToast':
      box(0,-17,0,99,20,84,brown,.09)
      box(0,3,0,95,4,80,white,.09)
      for(let n=-2;n<=2;n++){
        const x=n*18,z=15*Math.cos(n*3)
        box(x,7,z,10,10,11,rye)
        disc(x,17,z,9,8,gold,17,7)
        box(x,25,z,19,2,6,green,.39*n)
      }
      break
    case 'margherita':case 'fungiSlice':case 'diavola':
      slice(k,id)
      break
    case 'calzone':
      cut([[-72,0],[-41,-40],[0,-55],[41,-40],[72,0],[65,33],[-61,33]],-19,34,rye,gold)
      for(let i=-4;i<=4;i++)box(i*14,15,22,10,8,20,toast,.22)
      for(const t of [-1,1])box(t*17,15,-17,8,3,30,brown,.37)
      box(62,-6,4,13,13,20,leaf,.14)
      break
    case 'bruschetta':
      box(0,-21,0,119,23,71,toast,.1)
      box(0,2,0,105,5,65,cream,.1)
      for(let i=-2;i<=2;i++){
        box(i*18,7,-11,22,15,21,i%2?red:tomato,.82*i)
        box(i*18,7,11,19,16,23,i%2?tomato:red,.62*i)
        box(i*14,23,i*5,12,3,27,leaf,i*.7)
      }
      break
    case 'peachPanna':
      disc(0,-35,0,43,8,white,66)
      disc(0,-27,0,51,45,cream,38)
      disc(0,18,0,39,6,carrot,36)
      for(let i=-1;i<=1;i++)box(i*16,24,5*i,13,9,33,gold,.77)
      break
    case 'naan':
      cut([[-58,25],[-39,-33],[-6,-63],[17,-68],[45,-21],[59,19],[23,62],[-31,57]],-14,23,rye,cream)
      for(let i=-2;i<=2;i++){
        disc(i*17,9,i*i*7-14,11-i,4,toast,7,7)
        disc(i*11,9,31-i*i*8,7,4,gold,6,7)
      }
      break
    default:return false
  }
  return true
}
