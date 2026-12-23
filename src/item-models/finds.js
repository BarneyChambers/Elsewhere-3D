import {recording} from '../recordings.js'
import {caseShape} from './care.js'
import {hardback,press,printed} from './papers.js'

const ink=0x25272e,steel=0x889395,sky=0x82cbda,navy=0x264360,blue=0x327b9b,teal=0x3d837f
const white=0xfff4d7,lemon=0xfdd550,orchard=0x739943,green=0x386642,red=0xc14232,plum=0x7b4165
const orange=0xdf7128,brass=0xca9038,wood=0x905430,leather=0x643c29

function sleeve(k,n){
  const bg=[orange,navy,sky,plum,sky,green,0x9f2e42,orchard,navy][n]
  k.box(0,0,0,93,19,118,ink)
  const {stripe,seal,pen,type}=press(k,19)
  stripe(0,0,87,113,white)
  stripe(0,-9,81,85,bg,2)
  type(0,38,2,64)
  switch(n){
    case 0:
      seal(19,-29,14,lemon,3)
      stripe(0,10,81,40,teal,3)
      pen(white,4,-31,29,9,8,-21,4,-8,-12)
      break
    case 1:
      for(let j=-3;j<=3;j++){
        stripe(j*11,10,9,41,white,3)
        if(j%3)stripe(j*11-5,4,6,25,ink,4)
      }
      pen(brass,4,-18,-20,-18,-40,8,-46,8,-24)
      break
    case 2:
      pen(blue,9,-31,9,-9,-29,5,0,17,-23,32,6)
      pen(white,4,-18,-17,-10,-31,0,-20)
      break
    case 3:
      seal(21,-32,12,lemon,3)
      stripe(0,7,68,26,ink,3)
      stripe(-21,-13,21,25,navy,4)
      for(const x of [-18,15])seal(x,20,8,steel,4)
      break
    case 4:
      stripe(0,20,81,23,blue,3)
      pen(white,5,-26,1,1,-37,1,0,-26,1)
      pen(brass,5,11,-29,26,-2,12,-2,12,-29)
      break
    case 5:
      for(const x of [-9,9])seal(x,-7,16,red,3)
      pen(orchard,4,1,-16,8,-35,23,-31)
      break
    case 6:
      stripe(0,-5,31,43,lemon,3)
      pen(ink,5,-21,-22,0,-40,21,-22)
      for(const x of [-19,19])stripe(x,-2,5,43,ink,3)
      break
    case 7:
      seal(-6,-11,19,lemon,3)
      pen(red,8,-18,19,7,-29,19,-26)
      seal(11,-31,4,ink,5)
      break
    case 8:
      stripe(0,-11,16,71,white,3)
      for(const z of [-9,11])stripe(0,z,18,9,red,4)
      pen(lemon,5,-34,-38,-6,-24,-31,-21)
      pen(lemon,5,34,-38,6,-24,31,-21)
      break
  }
}

export function binoculars({box,rod},rare=false){
  const c=rare?brass:green
  box(0,0,0,124,49,57,ink)
  for(const x of [-48,48]){
    rod([x,28,-87],[x,28,61],27,c,38,10)
    rod([x,28,-96],[x,28,-73],27,ink)
    rod([x,28,50],[x,28,78],39,ink,39,12)
    rod([x,28,78],[x,28,83],32,sky,32,12)
    if(rare)rod([x,28,-14],[x,28,8],37,navy)
  }
  rod([0,37,-28],[0,37,11],17,rare?lemon:brass)
}

export function camera({box,rod,disc},c=ink){
  box(0,0,0,158,104,60,c)
  box(0,81,0,161,23,63,steel)
  box(-12,101,0,62,23,55,steel)
  box(-12,109,28,39,11,5,white)
  disc(-56,105,0,13,11,red)
  rod([5,48,29],[5,48,96],42,ink,39,13)
  rod([5,48,86],[5,48,102],42,steel,42,13)
  rod([5,48,102],[5,48,106],31,blue,31,13)
  rod([16,59,106],[16,59,109],11,sky)
  for(const x of [-65,-55,-45])box(x,6,31,5,54,6,steel)
}

function tools(k,id){
  const {box,disc,rod}=k
  switch(id){
    case 'wrench':
      box(0,0,0,41,23,266,steel)
      box(0,-3,0,47,29,98,orange)
      for(const s of [-1,1])for(const x of [-1,1]){
        rod([0,10,s*115],[x*35,10,s*153],14,steel)
        rod([x*35,10,s*153],[x*28,10,s*183],14,steel,9)
      }
      break
    case 'toolbox':
      caseShape(k,red,true)
      box(0,47,80,135,43,6,white)
      box(0,64,84,89,7,2,red)
      break
    case 'toolroll':
      rod([-88,57,0],[89,57,0],57,wood,57,11)
      for(const x of [-1,1])rod([x*38,57,0],[x*56,57,0],61,leather,61,11)
      for(let i=0;i<4;i++){
        const a=i*Math.PI*.5,y=57+Math.cos(a)*26,z=Math.sin(a)*26
        rod([61,y,z],[135-7*i,y,z],11,i%2?brass:steel)
      }
      break
    case 'spare':
      disc(0,0,0,304,28,ink,339,18)
      disc(0,28,0,339,148,ink,339,18)
      disc(0,176,0,339,29,ink,304,18)
      disc(0,205,0,195,6,steel)
      disc(0,211,0,111,16,navy,96)
      for(let i=0;i<6;i++)disc(Math.cos(i*Math.PI/3)*151,211,Math.sin(i*Math.PI/3)*151,22,4,ink)
      for(let i=0;i<22;i++){
        const a=i*Math.PI/11
        box(Math.cos(a)*334,29,Math.sin(a)*334,17,147,41,0x37383e,a)
      }
      break
    case 'jack':
      for(const s of [-1,1]){
        for(const z of [-44,44]){
          rod([0,19,z],[131*s,151,z],17,steel)
          rod([131*s,151,z],[0,270,z],17,ink)
        }
        box(0,s>0?268:0,0,s>0?201:272,22,131,red)
      }
      rod([-173,151,0],[170,151,0],13,brass)
      break
    case 'chains':
      for(let i=0;i<11;i++){
        const a=i*Math.PI*2/11,x=Math.cos(a)*117,z=Math.sin(a)*117
        for(const s of [-1,1]){
          const w=Math.cos(a)*s*18,d=Math.sin(a)*s*18
          box(x+w,0,z+d,14,16,87,steel,a)
          box(x-2*d,0,z+2*w,43,16,15,steel,a)
        }
      }
      for(const z of [-47,40])box(0,12,z,274,18,26,wood)
      break
    case 'wax':
      disc(0,0,0,71,51,blue)
      disc(0,51,0,73,18,steel)
      disc(0,69,0,63,2,navy)
      disc(0,71,0,51,2,brass,51,4)
      break
    case 'airhorn':
      box(0,0,0,213,28,107,ink)
      for(const s of [-1,1]){
        rod([s*56,48,-116],[s*56,48,57],23,red,26)
        rod([s*56,48,57],[s*56,48,131],27,red,54,12)
        rod([s*56,48,131],[s*56,48,135],47,ink,47,12)
        rod([s*56,48,10],[s*56,48,36],29,brass)
      }
      break
    case 'valve':
      disc(0,0,0,26,54,ink)
      disc(0,54,0,26,13,brass)
      k.oval(0,67,0,51,114,sky)
      for(const x of [-13,13])disc(x,-23,0,6,23,steel)
      break
    case 'dynamo':
      caseShape(k,green)
      box(0,49,57,110,36,11,brass)
      rod([61,63,41],[115,124,86],10,steel)
      rod([115,124,86],[115,124,156],17,ink)
      break
    default:return false
  }
  return true
}

export function finds(k,id){
  const {box,disc,rod,oval,cut}=k,tape=recording(id)
  if(tape)sleeve(k,tape.index)
  else if(printed(k,id))return true
  else if(id==='camera')camera(k)
  else if(id==='keeper'||id==='binoculars')binoculars(k,id==='keeper')
  else if(id==='perfume'){
    disc(0,0,0,42,77,plum,56,7)
    disc(0,77,0,56,35,plum,13,7)
    disc(0,112,0,19,19,brass)
    disc(0,131,0,27,31,sky,35,6)
    rod([0,63,41],[0,63,59],17,brass,17,4)
  }else if(id==='bouquet'){
    for(let i=-2;i<=2;i++){
      const y=195-Math.abs(i)*19
      rod([i*12,0,0],[i*33,y,0],5,green)
      rod([i*19,102,3],[i*48,171,0],6,orchard,15,5)
      disc(i*33,y,0,16,29,i%2?blue:sky,27,7)
      disc(i*33,y+29,0,13,5,lemon)
    }
    box(0,54,0,77,21,51,brass)
  }else if(id==='coins'){
    for(const [x,z,n] of [[-19,-12,6],[17,14,2],[22,-23,4],[-24,24,1]]){
      for(let i=0;i<n;i++)disc(x,i*6,z,18,6,i%2?lemon:brass)
      disc(x,n*6,z,10,1,lemon,10,4)
    }
  }else if(id==='firstbox'){
    box(0,0,0,146,69,99,white)
    box(0,45,0,151,11,104,steel)
    for(const t of [0,1])box(0,69+t,0,t?23:86,2,t?76:23,teal)
  }else if(id==='handbook'||id==='redline'){
    const race=id==='redline',{stripe,pen,type}=hardback(k,race?red:navy)
    stripe(0,-9,103,79,white)
    if(race)pen(orange,9,-27,6,0,-34,4,-6,31,-29)
    else pen(blue,9,-37,10,-20,-26,20,-26,38,10,-37,10)
    type(0,47,3,81,brass)
  }else if(id==='pine'){
    for(let i=0;i<3;i++){
      const r=21+i*9,z=-53+i*29
      cut([[-r,z+39],[0,z],[r,z+39]],3*i,4,green)
    }
    box(0,0,58,21,5,29,wood)
    disc(0,5,-38,6,3,brass)
  }else if(id==='silk'){
    oval(0,0,0,158,309,sky,12)
    for(let i=0;i<6;i++){
      const a=i*Math.PI/3
      rod([0,9,0],[Math.cos(a)*151,129,Math.sin(a)*151],12,white)
      rod([Math.cos(a)*151,129,Math.sin(a)*151],[0,306,0],12,white)
    }
    disc(0,116,0,161,47,red,161,12)
  }else if(id==='flask'){
    disc(0,0,0,53,239,red)
    for(const h of [0,109,134,221])disc(0,h,0,56,13,h===0||h===221?steel:ink)
    for(let i=0;i<7;i++)disc(Math.cos(i*.898)*52,15,Math.sin(i*.898)*52,4,205,brass,4,5)
    disc(0,234,0,47,53,steel,43)
  }else if(id==='shortbread'){
    disc(0,0,0,94,79,blue)
    disc(0,79,0,96,7,steel)
    for(let i=-2;i<=2;i++){
      const d=149-Math.abs(i)*24
      box(i*29,86,0,27,14,d,brass)
      for(const z of [-21,12])disc(i*29,100,z,3,1,leather)
    }
  }else if(id==='citrus'){
    box(0,0,0,288,118,211,wood)
    for(const h of [11,73])box(0,h,0,302,32,224,brass)
    for(const x of [-86,0,86])for(const z of [-49,49])oval(x,87,z,41,79,orange)
    rod([0,141,13],[38,188,0],11,green,1)
  }else if(id==='departure'){
    disc(0,0,0,49,21,brass)
    disc(0,21,0,41,2,navy)
    box(0,7,-51,28,13,20,brass)
    const {pen}=press(k,23)
    pen(white,3,0,-35,0,0,24,7)
    pen(brass,5,-26,9,24,9)
  }else if(id==='winterpear'){
    box(0,0,0,116,17,148,blue)
    disc(0,17,9,25,3,brass)
    disc(0,17,-13,17,3,brass)
    rod([0,22,-28],[18,22,-44],6,green,1)
  }else if(id==='ridgeline'){
    const {pen}=hardback(k,green,158,199,28)
    pen(blue,10,-61,13,-16,-51,29,21,43,7)
    pen(white,7,-39,-21,-14,-51,5,-21)
    pen(brass,4,-56,41,0,9,28,53,66,18)
  }else if(id==='pier'){
    box(0,0,0,112,15,73,navy)
    box(0,15,0,88,2,51,orange)
    for(const x of [-22,22]){
      disc(x,17,0,15,3,ink)
      disc(x,20,0,9,1,lemon)
    }
  }else return tools(k,id)
  return true
}
