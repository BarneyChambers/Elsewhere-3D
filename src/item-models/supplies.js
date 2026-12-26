import {packetCrops} from '../food/garden.js'
import {cropModel} from '../food/crop-props.js'
import {caseShape} from './care.js'

const wool=0xd2b77d,white=0xfff4db,pine=0x497242,leaf=0x769640,plum=0x874067,navy=0x344966
const red=0xc43924,teal=0x59bcbb,blue=0x4b7999,clay=0xc0754d,brown=0x75432b,wood=0xa5683e,iron=0x34383b
const steel=0x899496,brass=0xd89636,copper=0xa95f2b,sky=0x95cace
const band={
  beetroot:plum,radish:red,parsnip:wool,leek:leaf,cabbage:plum,spinach:pine,cauliflower:leaf,
  broccoli:pine,cucumber:blue,aubergine:plum,courgette:leaf,pepper:red,chilli:red,pumpkin:clay,
  runner:pine,strawberry:red
}

// A seed label is the actual cultivar, shrunk into shallow relief on a
// sealed envelope. The scale and depth leave the printed side visible.
function seed(m,{box},crop){
  const c=band[crop]
  box(0,-63,0,94,126,17,c)
  box(0,-43,9,85,88,4,white)
  for(const y of [-68,58])box(0,y,0,97,9,12,wool)
  for(let i=-3;i<=3;i++)box(i*10,-58,9,3,10,4,brown)
  cropModel(m,crop,[0,.011],0,.37)
}

function hardware(k,id){
  const {box,rod,disc}=k
  switch(id){
    case 'service':{
      const [,z]=caseShape(k,0xb35026,true)
      rod([-37,37,z+7],[20,92,z+7],8,steel)
      rod([20,92,z+7],[20,115,z+7],9,steel)
      rod([20,92,z+7],[43,92,z+7],9,steel)
      break
    }
    case 'powerStation':{
      const [,z]=caseShape(k,navy,true)
      box(0,28,z+3,269,66,11,iron)
      for(const x of [-81,-34,13])box(x,41,z+9,31,39,5,teal)
      box(83,42,z+10,39,39,6,red)
      for(const x of [-111,0,111])box(x,-6,0,29,24,178,brass)
      break
    }
    case 'roadTin':
      box(0,0,0,106,161,70,brass)
      for(const y of [0,159])box(0,y,0,110,5,74,steel)
      box(21,164,0,43,14,42,iron)
      for(const side of [-1,1]){
        box(0,41,side*36,77,76,3,red)
        const label=(x,y,w,h)=>box(x*side,y,side*38,w,h,2,white)
        label(-15,59,6,41);label(-20,94,9,6)
        label(8,59,6,41);label(17,59,19,6)
      }
      break
    case 'fuel':
      box(0,0,0,266,242,135,red)
      for(const x of [-1,1]){
        rod([x*-86,52,70],[x*86,176,70],8,clay)
        rod([x*59,244,0],[x*46,280,0],14,red)
      }
      rod([-48,280,0],[48,280,0],15,red)
      box(-96,241,0,46,22,72,iron)
      rod([0,91,78],[0,150,78],25,brass,2)
      break
    case 'parts':
      box(0,0,0,119,34,107,pine)
      box(-15,32,-11,59,24,57,iron)
      for(let i=0;i<5;i++)box(-43+i*17,12,47,11,23,26,brass)
      for(const z of [-34,-6,22])disc(39,34,z,11,37,sky)
      break
    case 'batterycase':
      box(0,0,0,155,106,88,0x747b63)
      box(0,87,0,159,20,93,iron)
      for(const x of [-39,39])disc(x,107,0,15,23,x<0?red:steel)
      box(0,23,44,117,49,5,wool)
      for(const y of [33,48])box(0,y,48,84,6,5,iron)
      break
    case 'lure':
      rod([0,89,-53],[0,89,43],84,red,84,13)
      rod([0,89,43],[0,89,49],72,white,72,13)
      for(const s of [-1,1]){
        disc(s*61,143,0,36,30,red,22)
        rod([s*34,47,0],[s*55,0,0],8,iron)
      }
      rod([0,89,52],[0,142,52],4,iron)
      rod([0,89,52],[33,72,52],5,iron)
      break
    case 'ammo':
      box(0,0,0,152,106,76,pine)
      box(0,53,0,154,38,81,leaf)
      box(0,4,42,26,85,10,brown)
      for(let i=-2;i<=2;i++){
        disc(i*27,106,0,11,23,brass)
        disc(i*27,129,0,10,19,copper,4)
      }
      break
    case 'pane':
      box(0,0,0,265,10,213,blue)
      box(0,10,0,248,3,199,sky)
      for(const x of [-12,26])box(x,13,0,19,2,151,white,.67)
      break
    case 'scrap':
      for(const x of [-1,0,1]){
        box(x*39,x*16,0,145,16,152,x?steel:copper,.45+x*1.1)
        for(const z of [-41,41])disc(x*40,x*16+16,z,8,6,iron,8,6)
      }
      break
    default:return false
  }
  return true
}

export function supplies(m,k,id){
  const {rod,disc,box,cut}=k
  if(Object.hasOwn(packetCrops,id))seed(m,k,packetCrops[id])
  else if(id==='cloth'||id==='linen'){
    const layers=id==='linen'?2:3
    for(let i=0;i<layers;i++){
      const a=(i%2?1:-1)*.06
      box(0,i*39,0,215,38,160,i%2?white:wool,a)
      box(-43,i*39,0,41,39,171,i%2?wool:pine,a)
    }
  }else if(id==='wood'){
    for(const [y,z] of [[45,-44],[45,44],[119,0]]){
      rod([-224,y,z],[224,y,z],44,brown,45,9)
      for(const s of [-1,1])rod([s*224,y,z],[s*226,y,z],36,wool,35,9)
    }
    for(const x of [-127,127])box(x,0,0,24,162,174,wood)
  }else if(id==='empty'){
    disc(0,0,0,42,49,sky)
    disc(0,49,0,43,17,white,29)
    disc(0,66,0,29,33,sky,44)
    disc(0,99,0,44,20,sky,17)
    disc(0,119,0,17,28,steel)
    disc(0,147,0,14,2,iron)
  }else if(id==='herbs'||id==='flax'||id==='rush'){
    const herb=id==='herbs',flax=id==='flax',h=herb?228:flax?360:420
    for(let i=-3;i<=3;i++){
      const y=h-Math.abs(i)*26,z=i%3*11
      rod([i*8,0,z],[i*19,y,z],7,i%2?leaf:pine,herb?11:4)
      if(flax){
        disc(i*19,y,z,16,12,blue,19,6)
        disc(i*19,y+12,z,7,4,brass)
      }else if(herb){
        rod([i*17,y-39,z],[i*34,y+2,z],10,leaf,4)
        disc(i*19,y,z,11,18,plum,7)
      }else rod([i*19,y,z],[i*21,y+37,z],4,wool,1)
    }
    box(0,61,0,107,24,69,wool)
  }else if(id==='worms'){
    disc(0,0,0,56,76,wood,61)
    disc(0,76,0,62,7,steel)
    disc(0,83,0,51,1,brown)
    for(let i=-1;i<=1;i++){
      const x=i*24
      rod([x,86,-22],[x-8,111,0],6,clay)
      rod([x-8,111,0],[x+6,85,27],6,clay)
    }
  }else if(id==='compost'){
    disc(0,0,0,84,81,brown,104,8)
    disc(0,81,0,104,91,brown,53,8)
    disc(0,172,0,52,31,wood,76,8)
    box(0,36,92,116,76,16,pine)
    rod([-28,52,102],[32,100,102],16,leaf,2)
  }else if(id==='rag'){
    box(0,0,0,158,24,187,0x889450,.11)
    for(const s of [-1,1])box(s*86,0,-41,64,23,81,0x7a8042,-.44*s)
    disc(0,23,-72,36,13,wool)
    disc(0,36,-72,26,2,iron)
    for(const x of [-42,12,36])box(x,25,49,6,2,31,brown,.41)
  }else if(id==='token'){
    box(0,0,0,133,37,188,navy)
    box(5,7,0,126,23,181,white)
    for(const y of [-54,46])box(0,37,y,111,3,12,brass)
    box(0,37,-5,71,3,29,white)
  }else if(id==='clay'){
    cut([[-97,-31],[-27,-68],[63,-55],[108,7],[41,67],[-92,54]],0,76,brown,clay)
    disc(0,76,0,55,17,clay,28,7)
  }else if(id==='gravel'){
    for(let i=0;i<8;i++){
      const x=Math.cos(i*2.4)*31*Math.sqrt(i),z=Math.sin(i*2.4)*31*Math.sqrt(i)
      disc(x,0,z,21,39,i%2?iron:steel,34,6)
      disc(x,39,z,34,31,i%2?iron:steel,12,6)
    }
  }else if(id==='sand'){
    disc(0,0,0,121,98,0xc79952,19,11)
    for(const x of [-22,0,19])disc(x,62,39,5,5,brown)
  }else if(id==='brick'){
    box(0,0,0,228,71,105,clay)
    box(0,71,0,185,2,65,brown)
    box(0,73,0,158,1,52,copper)
  }else if(id==='unfired'){
    disc(0,0,0,53,67,wood,101)
    disc(0,67,0,101,68,wood,89)
    disc(0,135,0,89,64,wood,43)
    disc(0,198,0,43,22,wood,58)
    disc(0,220,0,43,1,brown)
  }else return hardware(k,id)
  return true
}
