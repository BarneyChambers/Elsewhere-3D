import {hardback,press} from './papers.js'
import {black,grey,white,gold,sun,oak,walnut,bronze,red,rose,plum,leaf,green,teal,sky,blue,navy,
  sides,turned,wire,loop,eyes,pointer} from './enamel.js'

// Models are posed as they would rest on a table. A carved animal stands
// on its feet, a flat tile shows its glaze, a winding key lies on its side.
function architecture(k,id){
  const {box,disc,rod,cut}=k
  switch(id){
    case 'wayBell':
      turned(k,0,0,0,61,[[7,62,bronze],[10,49,sun],[46,32,gold],[18,13,gold],[8,17,bronze],
        [55,13,walnut,15],[7,19,gold],[13,14,oak]])
      break
    case 'roofHorse':
      for(const s of sides)for(const z of [-10,10])rod([48*s,1,z],[36*s,57,z],8,oak,13,5)
      box(0,42,0,96,39,38,oak)
      rod([35,61,0],[62,112,0],21,oak,14,6)
      box(74,98,0,54,21,30,oak)
      for(const s of sides){
        rod([57,117,9*s],[52,135,12*s],7,walnut,2)
        rod([68,111,14*s],[68,111,17*s],4,black)
      }
      box(-7,59,0,49,28,43,red)
      box(-7,87,0,23,3,42,gold)
      wire(k,walnut,8,[-43,70,0],[-73,61,0],[-85,25,0])
      break
    case 'clockWinder':
      box(0,10,0,143,14,20,grey)
      rod([-63,17,-77],[-63,17,9],15,walnut)
      for(const z of [-76,-61,-16])rod([-63,17,z],[-63,17,z+8],17,white)
      box(63,4,42,26,26,98,gold)
      box(63,1,78,32,32,32,bronze)
      box(63,8,94,17,17,2,black)
      break
    case 'rosePane':
      disc(0,0,0,78,10,black,78,10)
      disc(0,10,0,72,4,navy,72,10)
      for(let i=-1;i<=1;i++){
        const x=43*i
        rod([x,18,-43+22*Math.abs(i)],[x*.23,18,25],17,plum,11,8)
        rod([x,24,-43+22*Math.abs(i)],[x*.23,22,22],14,red,8,8)
        disc(x-4,37,-40+22*Math.abs(i),5,2,rose)
      }
      disc(0,21,31,16,12,gold,12)
      break
    case 'giltBrush':
      rod([0,14,89],[0,14,-20],13,walnut,10)
      box(0,1,-15,95,25,33,gold)
      box(0,0,-8,97,27,5,bronze)
      for(let i=-4;i<=4;i++){
        rod([i*9,13,-28],[i*15,12,-89+i*i*.5],9,white,12,6)
        if(i%3===0)box(i*15,16,-85,9,7,10,sun)
      }
      break
    case 'paperRoof':
      for(let i=-1;i<=1;i++){
        const x=i*66
        const h=i?45:87
        cut([[-64,0],[0,h],[0,h+5],[-64,5]],x-33,66,i?white:sky,white,true)
        cut([[0,h],[64,0],[64,5],[0,h+5]],x-33,66,i?blue:navy,white,true)
        for(let j=0;j<4;j++)box(x,5+h*(.21+j*.14),51-j*9,51-j*4,3,4,white)
      }
      break
    case 'tileStar':
      for(let i=0;i<2;i++){
        box(0,i,0,136,14,136,teal,i*Math.PI/4)
        box(0,15+i,0,117,4,117,white,i*Math.PI/4)
        box(0,20+i,0,85,4,85,navy,i*Math.PI/4)
      }
      disc(0,25,0,32,5,blue,27,8)
      disc(0,30,0,14,6,gold,11,6)
      break
    case 'cedarScreen':
      for(const s of sides){
        box(0,0,83*s,148,26,12,walnut)
        box(68*s,0,0,12,26,155,walnut)
        for(const i of [-1,0,1])box(0,s+4,60*i,12,15,i?88:191,oak,s*.65)
      }
      box(0,20,0,41,4,41,bronze,Math.PI/4)
      disc(0,24,0,12,9,gold)
      break
    case 'windFish':
      rod([-63,30,0],[-9,30,0],8,bronze,28,9)
      rod([-9,30,0],[49,30,0],28,bronze,12,9)
      rod([10,30,0],[39,30,0],26,teal,19)
      for(const s of sides){
        rod([-50,30,0],[-84,30,27*s],10,oak,18,5)
        rod([25,30,17*s],[25,30,23*s],5,black)
      }
      loop(k,-21,59,0,14,bronze)
      break
    case 'stoneElephant':
      for(const s of sides)for(const j of sides)disc(s*45-7,0,j*24,17,54,grey,20,7)
      box(-9,36,0,103,58,77,grey)
      for(const s of sides)rod([39,70,s*27],[39,70,s*58],38,grey,30,8)
      box(59,49,0,44,51,61,grey)
      wire(k,grey,12,[77,65,0],[84,18,0],[112,23,0],[117,44,0])
      for(const s of sides)rod([69,80,26*s],[69,80,32*s],4,black)
      break
    default:return false
  }
  return true
}

function study(k,id){
  const {box,rod,oval,disc}=k
  switch(id){
    case 'starWheel':
      disc(0,0,0,84,7,oak,84,24)
      disc(0,7,0,76,4,navy,76,24)
      disc(0,11,0,60,2,blue,60,24)
      for(let i=0;i<16;i++){
        const a=i*Math.PI/8
        box(68*Math.cos(a),11,68*Math.sin(a),10,2,3,white,a)
      }
      press(k,12).pen(white,2,-47,6,-30,-19,-7,-7,16,-37,35,5)
      for(const [x,z] of [[-47,6],[-30,-19],[-7,-7],[16,-37],[35,5]])disc(x,14,z,5,7,white,4,6)
      rod([-61,21,41],[55,21,-46],4,gold)
      disc(0,13,0,8,15,bronze)
      break
    case 'paintPan':
      box(0,0,0,168,23,103,navy)
      box(0,23,0,164,6,99,white)
      for(const [i,c] of [red,green,blue,plum,sun,sky].entries()){
        const x=(i%3-1)*53,z=i<3?-24:24
        disc(x,29,z,22,5,grey)
        disc(x,34,z,18,2,c)
      }
      rod([-81,24,-51],[81,24,-51],5,gold)
      break
    case 'tuningFork':
      wire(k,grey,8,[-29,8,-103],[-29,8,8],[-18,8,22],[18,8,22],[29,8,8],[29,8,-103])
      rod([0,8,22],[0,8,106],7,grey)
      for(const s of sides)box(s*29,0,-84,18,17,26,gold)
      disc(0,0,105,11,17,grey)
      break
    case 'leafPress':{
      const {pen,stripe}=hardback(k,walnut,145,175,46)
      stripe(0,0,101,134,white)
      for(const s of sides){
        box(48*s,0,0,14,53,184,oak)
        for(const z of [-70,70])disc(48*s,53,z,9,12,bronze,9,6)
        for(let i=0;i<3;i++)rod([0,51,i*19],[29*s,51,i*19-31],7,leaf,3,6)
      }
      pen(green,4,0,58,0,-57)
      break
    }
    case 'shiftTimer':
      turned(k,0,0,0,54,[[13,54,walnut],[12,39,sky,43],[59,6,sky],[53,37,sky],[16,43,sky],[13,54,walnut,54]],10)
      disc(0,14,0,44,21,gold,36)
      disc(0,84,0,7,27,sun,23)
      for(const s of sides)disc(s*48,11,0,5,143,bronze)
      break
    case 'braveBear':
      oval(0,3,0,47,84,oak)
      oval(0,79,0,48,75,oak)
      for(const s of sides){
        oval(s*36,127,2,18,34,oak,7)
        oval(s*32,0,37,24,38,oak,7)
        rod([s*36,67,5],[s*62,33,29],15,oak,20)
      }
      oval(0,88,38,22,31,white)
      disc(0,114,54,9,9,walnut)
      eyes(k,0,126,45,16)
      box(-13,38,44,24,26,5,plum)
      break
    case 'earScope':
      rod([0,22,104],[0,22,-50],16,navy,21,10)
      for(const z of [53,65,77])rod([0,22,z],[0,22,z+4],18,grey)
      disc(0,0,-56,36,49,grey,34,10)
      disc(0,49,-56,28,8,black)
      disc(0,57,-56,22,5,sky)
      rod([19,24,-56],[93,24,-56],23,navy,6)
      break
    case 'toothModel':
      for(const s of sides){
        rod([23*s,0,0],[19*s,75,0],7,white,33)
        oval(s*21,65,0,39,64,white)
      }
      box(0,67,34,77,29,17,rose)
      wire(k,red,6,[27,25,14],[17,77,41],[0,89,42],[-17,78,41],[-26,31,14])
      break
    case 'trialFrame':
      box(0,15,-5,45,7,10,gold)
      for(const s of sides){
        box(s*93,9,-71,8,9,149,walnut)
        loop(k,s*51,16,0,41,bronze,6)
        disc(s*51,12,0,38,6,s<0?sky:leaf)
        box(s*51,18,-39,8,10,31,gold)
        rod([s*67,20,-12],[s*51,20,9],3,white)
      }
      break
    case 'amberMortar':
      turned(k,0,0,0,47,[[12,38,bronze],[26,64,oak],[50,77,bronze],[11,79,gold,81]])
      disc(0,99,0,65,2,walnut)
      rod([-14,102,0],[102,194,0],23,gold,16)
      break
    default:return false
  }
  return true
}

function arts(k,id){
  const {box,disc,rod,oval,cut}=k
  switch(id){
    case 'bookOwl':
      box(0,0,0,140,11,124,walnut)
      box(0,11,-54,140,144,14,walnut)
      oval(0,10,2,59,122,oak)
      for(const s of sides){
        rod([34*s,104,3],[56*s,153,3],20,walnut,4)
        rod([23*s,99,18],[23*s,99,56],27,white,24)
      }
      eyes(k,0,102,63,23,10)
      rod([0,86,50],[0,67,73],15,gold,1,5)
      break
    case 'filmSpool':
      turned(k,0,0,0,86,[[6,86,grey],[30,81,black,81],[6,86,grey,86],[15,14,bronze,14]])
      for(let i=0;i<6;i++){
        const a=i*Math.PI/3
        disc(Math.cos(a)*52,42,Math.sin(a)*52,21,1,black)
      }
      disc(0,57,0,7,1,black,7,6)
      box(66,6,76,91,29,2,walnut)
      break
    case 'sealPress':
      turned(k,0,0,0,47,[[9,47,gold],[20,38,bronze],[6,28,gold],[21,11,walnut],
        [30,19,plum],[13,39,plum],[26,42,plum],[6,36,rose]])
      disc(0,131,0,17,2,gold,15,5)
      break
    case 'moonGlobe':
      disc(0,0,0,65,13,navy,52)
      disc(0,13,0,13,42,gold,8)
      oval(0,35,0,68,136,white,14)
      for(const [x,y,r] of [[15,95,19],[-22,131,12],[41,125,8],[-20,88,6]])
        rod([x,y,32],[x,y,Math.sqrt(68**2-x*x-(y-104)**2)+3],r,grey,r*.8)
      wire(k,gold,6,[-41,36,0],[-78,73,0],[-78,134,0],[-44,173,0],[10,185,0],[46,166,0])
      rod([-53,26,0],[52,175,0],5,navy)
      break
    case 'jellyLamp':
      turned(k,0,0,0,72,[[12,72,bronze],[9,64,sun],[33,53,teal,61],[44,47,sky],[14,39,blue]],14)
      for(const x of [-24,0,24])wire(k,navy,4,[x,84,45],[x-7,63,50],[x+4,49,53],[x-1,32,58])
      disc(0,74,27,37,21,blue,23)
      disc(0,95,27,23,6,white,17)
      break
    case 'airMic':
      turned(k,0,0,0,66,[[9,61,navy],[10,20,grey],[58,10,grey,10]])
      wire(k,grey,7,[-56,146,0],[-56,77,0],[56,77,0],[56,146,0])
      box(0,93,0,80,118,62,grey)
      box(0,100,0,68,105,66,black)
      for(const s of sides)for(let i=0;i<5;i++)box(s*24,112+i*19,0,27,8,71,white)
      rod([-64,143,0],[64,143,0],10,gold)
      break
    case 'goldFrame':{
      box(0,0,0,134,19,172,gold)
      box(0,19,0,117,6,155,bronze)
      const {stripe,seal}=press(k,25)
      stripe(0,0,101,142,teal)
      seal(0,-23,35,walnut)
      seal(6,-12,28,oak,4)
      stripe(0,22,19,34,rose,3)
      stripe(0,50,82,40,plum,4)
      seal(13,-14,4,black,6)
      seal(0,47,8,gold,6)
      break
    }
    case 'clayWhistle':
      oval(0,0,0,44,75,bronze)
      rod([0,31,0],[-79,59,0],28,oak,10)
      oval(39,43,0,27,51,bronze)
      rod([55,68,0],[82,65,0],11,sun,2,6)
      rod([45,74,20],[45,74,28],5,black)
      rod([-23,37,33],[17,44,35],10,teal,20)
      disc(0,72,0,6,6,black)
      break
    case 'lockerKey':
      disc(0,0,-49,42,17,sky)
      disc(0,17,-49,34,4,white)
      press(k,20).pen(gold,5,-17,-63,16,-63,0,-32)
      box(0,3,32,18,11,94,gold)
      box(-13,3,71,21,11,16,gold)
      box(-10,3,48,16,11,12,gold)
      loop(k,0,13,-97,13,grey,3,8)
      break
    case 'stageMask':
      cut([[-85,-79],[85,-79],[63,28],[0,93],[-63,28]],0,21,gold,white)
      for(const s of sides){
        box(s*37,21,-17,49,6,15,black,-s*.29)
        box(s*41,21,-45,53,5,7,plum,s*.23)
        disc(s*34,21,11,13,2,rose)
      }
      rod([0,24,-16],[0,24,14],6,oak,13,5)
      press(k,22).pen(red,6,-38,23,-17,42,3,47,30,28)
      break
    default:return false
  }
  return true
}

function games(k,id){
  const {box,rod,disc,cut}=k
  switch(id){
    case 'pennant':
      cut([[-81,-99],[81,-99],[69,36],[0,106],[-69,36]],0,6,plum)
      box(0,6,-99,199,11,11,gold)
      cut([[-44,-64],[44,-64],[23,-4],[0,15],[-23,-4]],6,5,gold,sun)
      box(0,6,24,14,5,41,gold)
      box(0,6,43,60,5,11,gold)
      for(const s of sides)box(s*65,6,-30,6,4,106,red,.08*s)
      break
    case 'chalkBag':
      turned(k,0,0,0,49,[[35,68,plum],[68,61,plum],[18,66,sky],[8,69,walnut]],10)
      disc(0,129,0,60,1,black)
      disc(0,130,0,47,3,white,45)
      wire(k,walnut,8,[-49,111,0],[-91,111,0],[-99,55,0],[-57,43,0])
      wire(k,gold,4,[-37,63,52],[-16,89,63],[8,62,66],[16,77,64],[38,62,54])
      break
    case 'cornerGong':
      turned(k,0,0,0,92,[[9,92,walnut],[12,83,gold],[8,73,bronze],[6,65,gold],[5,39,bronze],[12,32,gold]])
      rod([6,65,-13],[119,65,93],8,walnut)
      disc(12,52,-8,26,31,red,23)
      disc(12,83,-8,23,4,oak)
      break
    case 'pinTrophy':
      box(0,0,0,93,26,77,walnut)
      box(0,5,39,64,14,3,gold)
      turned(k,0,0,26,25,[[36,36,gold],[62,14,gold],[6,13,red],[7,14,sun],[6,15,red],[21,25,gold],[18,21,gold],[7,11,sun]])
      break
    case 'danceShoe':
      box(0,0,0,66,11,171,plum)
      for(const z of [-79,76])disc(0,0,z,34,37,rose,38)
      box(0,9,0,73,29,151,rose)
      box(0,38,-17,57,3,133,plum)
      for(const s of sides)rod([s*32,40,-78],[-s*32,44,14],6,white)
      box(0,38,85,67,5,9,red)
      break
    case 'joyStick':
      box(0,0,0,161,33,118,black)
      box(0,33,0,149,5,105,navy)
      disc(45,38,22,18,11,gold)
      turned(k,-19,0,38,34,[[12,24,black],[68,8,grey,8],[18,33,red],[29,31,red],[14,15,rose]])
      break
    case 'skateWheel':
      turned(k,0,0,0,59,[[8,65,plum],[31,65,plum],[9,58,bronze],[3,55,plum,55],[4,26,grey,26],[2,17,black,17]],18)
      for(let i=0;i<6;i++){
        const a=i*Math.PI/3
        rod([32*Math.cos(a),52,32*Math.sin(a)],[54*Math.cos(a+.4),52,54*Math.sin(a+.4)],5,i%2?sky:rose,3)
      }
      break
    case 'paceClock':
      pointer(k)
      box(0,3,-52,14,13,15,grey)
      box(0,1,-61,31,18,10,grey)
      loop(k,0,14,-64,19,grey)
      press(k,26).pen(blue,4,-24,17,4,23,19,16)
      break
    case 'cueChalk':
      box(0,0,0,135,39,78,walnut)
      box(0,9,-43,136,91,12,oak)
      box(0,39,0,122,3,66,black)
      for(const s of sides){
        box(29*s,32,0,51,26,49,blue)
        box(29*s,58,0,50,6,49,sky)
        disc(29*s,64,0,14,2,navy)
        box(s*44,22,40,14,25,6,gold)
      }
      break
    case 'ironBell':
      turned(k,0,0,0,39,[[32,62,black],[43,56,black],[17,27,grey]],10)
      box(0,32,58,56,33,11,gold)
      wire(k,black,15,[-39,75,0],[-51,128,0],[-34,149,0],[34,149,0],[51,128,0],[39,75,0])
      break
    default:return false
  }
  return true
}

function trades(k,id){
  const {box,disc,rod,cut}=k
  switch(id){
    case 'colourFan':
      for(const [i,c] of [blue,green,sun,red,white,sky].entries()){
        const a=(i-2.5)*.28
        box(Math.sin(a)*62,5*i,-Math.cos(a)*62,42,5,159,grey,a)
        for(let j=0;j<3;j++)box(Math.sin(a)*(52+j*34),5*i+5,-Math.cos(a)*(52+j*34),39,1,31,j===0?white:c,a)
      }
      disc(0,0,0,10,35,gold)
      break
    case 'wingBadge':
      cut([[-111,-34],[111,-34],[81,14],[0,39],[-81,14]],0,9,navy,grey)
      for(const s of sides)for(let j=0;j<3;j++)box(55*s,9,-23+j*15,83-16*j,4,6,white,-s*.08)
      disc(0,11,0,42,8,gold,42,5)
      disc(0,19,0,34,3,navy,32,5)
      press(k,25).pen(sun,6,-19,-4,1,12,19,-8)
      break
    case 'jointLug':
      rod([-51,22,51],[51,22,-51],21,gold,21,12)
      rod([-41,23,-41],[41,23,41],22,bronze,22,12)
      disc(0,33,0,28,15,gold)
      disc(0,48,0,15,2,red)
      for(const s of sides)for(const d of sides){
        rod([s*43,22,43*d],[s*55,22,55*d],24,gold)
        rod([s*55,22,55*d],[s*56,22,56*d],16,walnut)
      }
      break
    case 'wheelGauge':
      pointer(k)
      box(0,1,-22,158,12,24,grey)
      box(0,3,66,33,19,73,navy)
      for(const s of sides)box(s*75,0,-43,14,29,33,grey)
      for(let i=0;i<4;i++)box(0,22,59+i*10,23,2,3,grey)
      break
    case 'postHorn':
      loop(k,0,37,0,60,gold,13,16)
      rod([-68,37,-56],[54,37,-56],26,bronze,9)
      rod([-71,37,-56],[-12,37,-56],38,gold,11)
      rod([-72,37,-56],[-69,37,-56],31,walnut)
      rod([45,37,-56],[95,37,-56],9,gold,17)
      for(const s of sides)rod([0,37,58],[34*s,37,94],12,red,17,5)
      break
    case 'weighHook':
      box(0,0,0,83,32,98,bronze)
      box(0,32,0,68,4,86,white)
      for(let i=-3;i<=3;i++)box(-13,36,i*11,i%2?24:34,2,4,black)
      box(17,39,-9,33,3,7,red)
      loop(k,0,17,-65,19,gold,5)
      wire(k,gold,7,[0,16,43],[0,16,89],[-22,16,99],[-37,16,86],[-32,16,72])
      break
    case 'canProof':
      turned(k,0,0,0,48,[[6,48,grey],[105,46,white,46],[6,48,grey,48],[3,44,white,44]])
      rod([0,52,41],[0,52,49],31,bronze,30)
      rod([0,52,48],[0,52,52],27,gold)
      rod([1,78,46],[23,94,46],8,green,3)
      box(0,120,0,17,5,47,grey,.65)
      break
    case 'iceGauge':
      pointer(k,sky)
      box(0,25,17,37,5,13,green)
      for(const s of sides)box(s*42,16,0,14,17,26,navy)
      box(0,0,-52,27,15,24,grey)
      break
    case 'crystalSet':
      box(0,0,0,156,39,103,walnut)
      for(const s of sides)rod([47*s,22,42],[47*s,22,61],11,gold)
      rod([-69,68,-14],[69,68,-14],29,bronze)
      for(let i=-3;i<=3;i++)rod([15*i,68,-14],[15*i+5,68,-14],31,oak)
      wire(k,grey,4,[64,54,-14],[64,116,-14],[-41,116,-14],[-41,97,-14])
      rod([-46,42,36],[21,48,36],10,black)
      break
    case 'lineTester':
      box(0,0,0,123,39,158,bronze)
      box(0,39,0,111,6,146,black)
      box(0,45,-31,93,5,61,white)
      press(k,49).pen(red,4,0,-4,-23,-51)
      disc(0,45,28,22,24,grey)
      box(0,69,28,28,3,5,black,-.7)
      for(const s of sides)
        wire(k,s<0?black:red,4,[s*39,47,57],[s*55,42,93],[s*89,3,49],[s*77,3,-60])
      break
    default:return false
  }
  return true
}

export function landmark(k,id){
  return architecture(k,id)||study(k,id)||arts(k,id)||games(k,id)||trades(k,id)
}
