const paper=0xead7ae,white=0xf3ede0,steel=0xbac3bf,leaf=0x69844a,berry=0x662845
const honey=0xf0a536,bread=0xd59b52,brown=0x87512c,fat=0xf9ca9c
const scarlet=0xc63931,navy=0x3b6273,teal=0x3f897d
// Each surface has a base colour, a glaze and two identifiable toppings.
const bowls={
  cloudCream:[white,0xf3ad4b,honey,0xf18113],stewedPlums:[0x732846,leaf,0x992459,0xee6899],
  figSalad:[0x4d8430,paper,0xd24f71,brown],coconutRice:[white,teal,0xc69d66,0xfffad1],
  pineRice:[paper,0x38775b,0xcf8038,leaf],forestPan:[0x7f4327,navy,honey,leaf],
  dateBites:[0x8d4531,bread,0xcc9466,0x663922],
  slaw:[paper,teal,0x9e356a,0xd1637e],gazpacho:[0xb53f2c,white,0x71a253,0xd83e26],
  gardenSalad:[0x4c8937,navy,0x97ba58,honey],berryCream:[white,berry,scarlet,0xf68382],
  borscht:[0x891734,teal,0xac496d,white],soupLeek:[0xf1d59d,leaf,0x95b361,white],
  brocSoup:[0x75a344,paper,0x426335,white],dipSpinach:[0x547836,teal,0x89ae44,0xf1dfb7],
  beanChilli:[0x9e3624,navy,0xc78b61,0x6a943e],ratatouille:[0xcc5a26,teal,0x644364,0x87ab53],
  soupPumpkin:[0xec8520,white,0xffc263,leaf],
  peachOats:[paper,white,0xff9d35,0x974f29],tunaRice:[white,teal,0xce8071,honey],
  hummus:[0xe6be7c,navy,honey,leaf],chowder:[0xffdf93,scarlet,0xffb818,paper],
  peaSoup:[0x7c9637,white,0xb3cb5d,brown],lentilSoup:[0xcf5f2d,teal,0xf19a50,leaf],
  chickenSoup:[0xd69648,navy,paper,fat],barleyStew:[0x9c6e36,leaf,0xcda769,0x613e26],
  dal:[0xf2963f,berry,scarlet,leaf],polenta:[0xe5b740,teal,0xffe981,white],
  tomatoPasta:[0xbc3925,white,0xe68f41,leaf],pastaBake:[0xd68b37,navy,0xffda77,0xa44722],
  panChicken:[0xb76629,teal,0xffd553,leaf],friedCorn:[0xf3bd21,leaf,0xf8dc4e,paper],
  roastPeas:[0xb97431,scarlet,0xcd8939,0x96572d],crumble:[0xd4893c,berry,0xe6b761,brown],
  pudding:[0xe6cc9e,navy,berry,paper],pilaf:[0xc99254,leaf,0xf1cb8b,brown]
}

// Use one glaze per recipe. Cold sweets sit in small footed cups, a
// skillet has a short handle, and layered bakes keep their cut edges.
function vessel({disc,box,rod},id,base,glaze){
  if(['polenta','pastaBake','panChicken','forestPan'].includes(id)){
    const pan=id==='panChicken'||id==='forestPan'
    disc(0,-19,0,45,45,pan?0x383637:glaze,73)
    disc(0,26,0,73,9,pan?steel:white)
    disc(0,35,0,68,3,base)
    if(pan)rod([54,16,0],[148,35,0],10,0x383637,15)
    return 38
  }
  const dessert=['cloudCream','berryCream','stewedPlums','dateBites','crumble','pudding'].includes(id)
  const r=dessert?53:65
  disc(0,-39,0,32,10,glaze)
  if(dessert){
    disc(0,-29,0,24,24,white,18)
    disc(0,-5,0,20,49,glaze,r)
  }else{
    disc(0,-29,0,34,73,glaze,r)
    disc(0,18,0,56,7,white,59)
  }
  disc(0,44,0,r,8,white,r+2)
  disc(0,52,0,r+2,3,glaze)
  disc(0,55,0,r-4,2,base)
  return 57
}

function toppings({disc,rod,box,cut},id,h,a,b){
  const spiral=(n,s,put)=>{
    for(let i=0;i<n;i++){
      const r=s*Math.sqrt(i)
      put(r*Math.cos(i*2.4),r*Math.sin(i*2.4),i)
    }
  }
  const round=(x,z,r,c,h2=8,y=h)=>disc(x,y,z,r,h2,c,r*.71,7)
  const flecks=(n,s,c,size=6)=>spiral(n,s,(x,z,i)=>round(x,z,size+i%3,c,5))
  const herb=(x,y,z,c)=>{
    for(const d of [-1,1])rod([x,y,z],[x+d*18,y+10,z-13],6,c,1,5)
  }
  const spoon=()=>rod([23,h,-18],[61,h+66,-33],4,steel,7)
  const kernels=(n,s,c)=>spiral(n,s,(x,z,i)=>rod([x-4,h+4,z+3],[x+4,h+4,z-1],3,c,i%2?4:2,5))
  switch(id){
    case 'cloudCream':
      for(const [x,z] of [[-19,9],[14,15],[5,-15]]){
        for(let i=-1;i<=1;i++)round(x+i*7,z+Math.abs(i)*7,9,i?a:b,12)
        round(x,z,8,b,6,h+10)
      }
      break
    case 'berryCream':
      spiral(5,18,(x,z,i)=>{
        disc(x,h,z,6,15,i%2?a:b,13,7)
        herb(x,h+14,z,leaf)
      })
      break
    case 'stewedPlums':
      for(const [x,z] of [[-17,12],[14,-9]]){
        round(x,z,20,a,8)
        round(x,z,15,b,3,h+8)
        round(x,z,6,brown,3,h+11)
      }
      rod([-21,h+8,-24],[28,h+8,25],3,brown)
      break
    case 'dateBites':
      spiral(6,15,(x,z,i)=>{
        round(x,z,15,b,11)
        round(x,z,14,0x824324,9,h+11)
        box(x+2,h+20,z,10,2,4,a,i)
      })
      break
    case 'peachOats':
      for(let i=-1;i<=1;i++){
        disc(i*24,h,i*-8,21,8,a,20,9)
        disc(i*24+8,h+8,i*-8,14,3,paper)
      }
      spoon()
      break
    case 'crumble':
      spiral(13,11,(x,z,i)=>box(x,h,z,14,7+i%4,11,i%3?a:b,i*.4))
      break
    case 'pudding':
      disc(0,h,0,29,17,b,24)
      disc(0,h+17,0,25,4,a)
      for(const x of [-8,6])round(x,0,10,a,9,h+21)
      spoon()
      break
    case 'coconutRice':
      kernels(17,11,a)
      for(let i=-1;i<=1;i++)box(i*15,h+6,i*9,10,7,45,b,.57)
      break
    case 'pineRice':
      kernels(15,12,a)
      herb(0,h+4,0,b)
      break
    case 'pilaf':
      kernels(17,10,a)
      for(const x of [-28,0,24])for(const z of [-19,19])round(x,z,6,b,6,h+5)
      break
    case 'tunaRice':
      flecks(15,12,b,4)
      for(let i=-1;i<=1;i++)box(i*17,h+4,0,14,9,55,a,.4)
      break
    case 'panChicken':
      rod([-16,h+17,-20],[49,h+16,27],9,white)
      rod([-34,h+17,-29],[18,h+17,6],26,0x995336,14,9)
      for(let i=-1;i<=1;i++)box(i*11-7,h+35-i*3,i*9-12,5,5,27,brown,.8)
      round(-21,29,19,a)
      herb(19,h+4,-15,b)
      break
    case 'forestPan':
      spiral(7,19,(x,z,i)=>{
        disc(x,h,z,6,10,paper,4)
        disc(x,h+10,z,7,9,a,15,7)
        if(i%2)herb(x+8,h+7,z,b)
      })
      break
    case 'figSalad':
      for(const x of [-22,21])for(const z of [-18,20]){
        round(x,z,18,berry,9)
        round(x,z,14,a,4,h+9)
        round(x,z,6,paper,1,h+13)
      }
      herb(0,h+7,0,leaf)
      break
    case 'slaw':
      for(let i=-4;i<=4;i++){
        const z=i*9
        box(i%2*10,h+1+Math.abs(i),z,72-Math.abs(i)*4,6,8,i%2?a:b,i*.37)
      }
      break
    case 'gardenSalad':
      spiral(9,14,(x,z,i)=>rod([x,h,z],[x+(i%2?14:-14),h+16,z+10],6,a,13,6))
      for(const x of [-24,0,24])round(x,Math.sin(x)*15,8,b,9,h+15)
      break
    case 'ratatouille':
      for(let i=0;i<9;i++){
        const t=i*Math.PI/4.5
        round(Math.cos(t)*30,Math.sin(t)*30,17,[a,b,scarlet][i%3],10+i%3*2)
      }
      herb(0,h+6,0,b)
      break
    case 'soupLeek':
      spiral(7,15,(x,z)=>{
        disc(x,h,z,10,6,a)
        disc(x,h+6,z,7,1,b)
      })
      break
    case 'brocSoup':
      for(const x of [-20,20]){
        rod([x-2,h,20],[x,h+12,-6],6,b,7)
        for(const dx of [-1,0,1])round(x+dx*9,dx*dx*8-13,11,a,12,h+5)
      }
      break
    case 'borscht':
      for(let i=-2;i<=2;i++)box(i*13,h,0,8,6,62,a,i*.24)
      round(-11,5,20,b,8,h+5)
      herb(0,h+12,3,leaf)
      break
    case 'gazpacho':
      spiral(12,13,(x,z,i)=>box(x,h,z,12,7,11,[a,b,paper][i%3],i*.39))
      break
    case 'soupPumpkin':
      for(let i=-1;i<=1;i++)rod([i*19-12,h+3,12],[i*19+11,h+3,-8],4,a)
      herb(13,h+6,0,b)
      break
    case 'lentilSoup':
      flecks(19,10,a,5)
      herb(-23,h+5,16,b)
      break
    case 'peaSoup':
      flecks(12,13,a,8)
      box(6,h+6,-7,21,11,15,b,.38)
      spoon()
      break
    case 'chickenSoup':
      for(let i=-2;i<=2;i++){
        box(i*16,h,i*4,11,6,i%2?49:60,a,.44)
        round(i*13,i*-11,9,b,8,h+6)
      }
      break
    case 'barleyStew':
      kernels(12,14,a)
      for(const [x,z] of [[-16,-22],[25,-7],[8,26]])box(x,h+5,z,22,12,18,b,z)
      break
    case 'beanChilli':
      spiral(12,13,(x,z)=>rod([x-5,h+4,z-3],[x+5,h+4,z+3],7,a,7,6))
      rod([-22,h+12,19],[26,h+18,-12],6,scarlet,2)
      herb(-24,h+10,20,b)
      break
    case 'chowder':
      flecks(14,13,a,5)
      for(const x of [-16,14])for(const z of [-20,15])box(x,h+4,z,12,9,16,b,z*.37)
      break
    case 'dal':
      flecks(16,11,honey,6)
      round(-19,-5,17,a,7,h+6)
      rod([-10,h+15,24],[32,h+13,-12],7,b,2)
      break
    case 'polenta':
    case 'pastaBake':{
      const pasta=id==='pastaBake'
      for(let i=0;i<(pasta?4:2);i++){
        box(0,h+8*i,0,77,6,66,i%2?a:paper)
        box(0,h+8*i+6,0,74,2,63,pasta?b:honey)
      }
      if(pasta)for(const z of [-21,-7,7,21])box(0,h+32,z,57,3,5,a,.24)
      else cut([[-21,20],[-6,-22],[20,16]],h+16,6,b)
      break
    }
    case 'tomatoPasta':
      spiral(11,13,(x,z,i)=>{
        const dx=Math.cos(i)*11,dz=Math.sin(i)*11
        rod([x-dx,h+5,z-dz],[x+dx,h+5,z+dz],6,a,6,7)
        rod([x+dx,h+5,z+dz],[x+dx*1.15,h+5,z+dz*1.15],3,brown)
      })
      herb(0,h+10,2,b)
      break
    case 'roastPeas':
      spiral(11,14,(x,z,i)=>round(x,z,11,i%3?a:b,15))
      break
    case 'friedCorn':
      spiral(19,10,(x,z,i)=>box(x,h,z,11,8+i%4,12,i%4?a:b,i))
      break
    case 'hummus':
    case 'dipSpinach':{
      let p=[0,h+2,0]
      const hummus=id==='hummus'
      for(let i=1;i<=18;i++){
        const t=.6*i,q=[Math.cos(t)*i*2.4,h+3,Math.sin(t)*i*2.4]
        rod(p,q,4,hummus?a:b,4,5)
        p=q
      }
      if(hummus)herb(0,h+5,0,b)
      else box(-24,h+7,7,13,11,39,a,.37)
      break
    }
  }
}

export function garnish(k,id){
  if(!Object.hasOwn(bowls,id))return false
  const [base,glaze,a,b]=bowls[id]
  const surface=vessel(k,id,base,glaze)
  toppings(k,id,surface,a,b)
  return true
}
