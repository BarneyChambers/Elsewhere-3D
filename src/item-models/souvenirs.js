import {hardback,press} from './papers.js'
import {black,grey,white,gold,sun,oak,walnut,bronze,red,rose,plum,leaf,green,teal,sky,blue,navy,
  sides,turned,wire,loop,eyes} from './enamel.js'
import {landmark} from './landmarks.js'

function farms(k,id){
  const {box,disc,rod,oval}=k
  switch(id){
    case 'hayMouse':
      oval(-13,0,0,49,81,oak)
      rod([12,36,0],[79,26,0],38,gold,6,9)
      disc(79,22,0,7,11,black)
      wire(k,bronze,4,[-44,24,0],[-81,7,2],[-78,4,49],[-33,4,66],[5,4,52])
      for(const s of sides){
        rod([16,64,19*s],[24,68,34*s],20,gold,22,10)
        rod([24,68,34*s],[27,70,36*s],14,rose)
        rod([42,42,14*s],[42,42,24*s],5,black)
      }
      break
    case 'hopCup':
      rod([-73,37,0],[31,37,0],15,walnut,22)
      rod([3,37,0],[62,37,0],34,bronze,49,9)
      rod([62,37,0],[80,37,0],49,green,51,9)
      rod([80,37,0],[82,37,0],43,walnut,43,9)
      for(const x of [-39,-57])box(x,51,0,4,4,16,gold)
      break
    case 'milkPitcher':
      turned(k,0,0,0,46,[[16,56,blue],[28,54,white],[25,46,sky],[19,38,white],[11,34,blue],
        [21,44,white],[6,45,blue]])
      disc(0,126,0,39,1,navy)
      wire(k,blue,9,[37,99,0],[76,108,0],[82,52,0],[47,26,0])
      rod([-30,104,0],[-70,128,0],10,white,15,6)
      for(let i=0;i<4;i++)rod([81-i,55+i*14,4],[81-i,55+i*14,11],6-i,white,6-i,6)
      break
    case 'grainSieve':
      disc(0,0,0,96,32,oak,99,16)
      disc(0,32,0,94,3,walnut,95,16)
      for(let i=-5;i<=5;i++){
        const length=2*Math.sqrt(86**2-(i*16)**2)
        box(i*16,35,0,4,4,length,grey)
        box(0,38,i*16,length,4,4,grey)
      }
      loop(k,0,38,0,94,bronze,7,16)
      rod([67,43,-36],[81,44,-24],5,white,4)
      break
    case 'shoeCharm':
      for(const s of sides){
        wire(k,grey,14,[56*s,14,-60],[59*s,14,1],[40*s,14,45],[0,14,61])
        for(const [x,z] of [[57,-34],[57,-6],[47,26],[29,49]])disc(s*x,25,z,5,5,black,5,7)
        rod([0,28,-37],[36*s,28,-66],6,red,18,5)
      }
      box(0,4,-48,119,6,7,red)
      disc(0,15,-43,12,23,gold)
      break
    case 'pearMould':
      box(0,0,0,133,36,162,walnut)
      box(0,36,0,124,5,153,oak)
      for(const s of sides){
        disc(28*s,41,25,26,6,green,24)
        rod([28*s,45,23],[22*s,45,-21],23,green,12)
        rod([22*s,45,-20],[37*s,45,-54],4,walnut)
        rod([23*s,45,-28],[5*s,45,-44],8,leaf,3)
      }
      break
    case 'millModel':
      turned(k,0,0,0,63,[[12,65,walnut],[118,32,white,53],[51,6,bronze,42]],8)
      box(0,11,46,21,34,8,walnut)
      rod([0,104,15],[0,104,69],11,oak)
      for(const s of sides)for(const j of sides)
        rod([0,104,61],[71*s,104+71*j,61],6,oak,15,4)
      rod([0,104,64],[0,104,80],16,gold)
      break
    case 'beeSmoker':
      turned(k,14,0,0,51,[[9,51,walnut],[87,48,bronze,48],[9,51,walnut,51],[34,28,grey]])
      rod([14,131,0],[76,164,0],24,grey,11)
      box(-59,11,0,49,76,69,walnut)
      box(-89,6,0,12,89,85,oak)
      for(const y of [20,47,74])box(-57,y,0,51,11,73,bronze)
      disc(14,37,0,51,24,gold)
      break
    case 'gardenDibber':
      rod([0,18,-69],[0,18,126],20,oak,2)
      rod([-56,18,-77],[56,18,-77],18,walnut)
      for(const z of [-65,-49,-33])rod([0,18,z],[0,18,z+5],21,bronze)
      for(const z of [-102,-52])box(0,31,z,7,6,18,green)
      disc(0,34,-76,11,5,red,9)
      break
    case 'fishRack':
      box(0,0,0,192,14,118,walnut)
      for(const z of [-51,51])box(0,14,z,190,11,10,oak)
      rod([-57,20,0],[9,20,0],8,teal,34,8)
      rod([9,20,0],[78,20,0],34,teal,9,8)
      for(const s of sides)rod([-47,20,0],[-76,20,23*s],6,sky,13)
      disc(43,39,-3,9,9,black)
      for(let i=0;i<3;i++)rod([-27+i*21,40+i*4,-18],[-13+i*21,40+i*4,13],4,sky)
      break
    default:return false
  }
  return true
}

function publicLife(k,id){
  const {box,disc,rod,oval,cut}=k
  switch(id){
    case 'shelterRadio':
      box(0,0,0,183,109,63,green)
      box(0,99,0,186,13,67,leaf)
      rod([-37,54,30],[-37,54,41],42,black)
      for(let i=-2;i<=2;i++)box(-37,51+i*13,41,83,6,7,grey)
      box(51,65,33,62,31,8,sky)
      box(33,65,38,4,29,4,red)
      for(const x of [33,67])rod([x,35,28],[x,35,47],14,black)
      rod([-64,106,0],[66,212,0],4,grey)
      for(let i=-1;i<=1;i++)box(51+i*12,72,39,6,11+i*3,3,sun)
      wire(k,grey,6,[87,71,0],[107,71,0],[107,20,0],[122,20,0])
      break
    case 'mallGlobe':
      turned(k,0,0,0,68,[[19,68,plum],[6,55,gold]])
      oval(0,25,0,78,143,sky,15)
      box(0,55,58,107,36,33,navy)
      for(let i=-2;i<=2;i++)box(22*i,55,75,13,31,4,white)
      rod([-61,91,72],[61,91,72],5,white)
      for(const s of sides)rod([60*s,93,72],[0,117,72],5,navy)
      for(const [x,y,z] of [[-37,134,51],[4,142,57],[32,122,61],[-54,109,50],[18,86,-72]])
        disc(x,y,z,4,7,white,3,6)
      wire(k,white,3,[-58,139,24],[-44,149,24],[-18,160,24])
      break
    case 'beatWhistle':
      disc(0,0,-27,35,48,grey)
      disc(0,48,-27,26,2,white)
      box(0,0,30,56,31,82,grey)
      box(0,17,72,40,9,3,black)
      box(0,30,20,39,4,21,black)
      loop(k,0,23,-77,18,gold)
      wire(k,blue,4,[0,23,-93],[49,5,-99],[88,4,-78],[92,4,13],[70,4,1],[64,4,-64],[0,23,-93])
      break
    case 'brigadePatch':
      cut([[-64,-73],[64,-73],[64,26],[0,78],[-64,26]],0,8,red,navy)
      cut([[-56,-64],[56,-64],[56,23],[0,68],[-56,23]],8,4,grey,red)
      box(-7,12,-5,73,4,43,bronze)
      box(25,12,4,31,6,26,sky)
      for(const s of sides)disc(s*25,15,18,11,4,black)
      press(k,13).pen(white,4,-39,-24,30,-48)
      break
    case 'stampBook':{
      const {stripe,seal}=hardback(k,plum,152,194,39)
      for(const s of sides)for(const j of sides){
        stripe(33*s+6,42*j,61,77,white)
        stripe(33*s+6,42*j,53,68,j<0?blue:red,2)
        seal(33*s+6,42*j,19,s===j?gold:teal,3,8)
        const dir=s+j===2?-1:1
        stripe(33*s+6,42*j,29,6,white,5)
        stripe(33*s+6,42*j-dir*3,6,27,white,6)
        stripe(33*s+6,42*j+dir*11,13,5,white,6)
      }
      break
    }
    case 'porcelainPig':
      oval(0,24,0,68,103,rose,11)
      for(const s of sides){
        for(const z of [-29,29])disc(s*39,0,z,13,46,rose,15)
        rod([s*36,97,23],[s*56,134,33],17,rose,4)
      }
      rod([0,67,37],[0,67,79],29,rose,25)
      for(const s of sides)rod([s*10,67,77],[s*10,67,82],6,plum)
      eyes(k,0,92,62,23)
      box(0,125,0,47,4,7,black)
      break
    case 'skiPin':
      for(const s of sides){
        box(0,4+s*4,0,23,8,171,navy,.75*s)
        box(0,12+s*4,0,16,3,161,sky,.75*s)
        disc(52*s,5+s*4,-56,12,14,gold,10)
      }
      disc(0,17,0,31,11,gold)
      cut([[-24,11],[0,-17],[24,11]],28,3,white)
      break
    case 'teaCosy':
      turned(k,0,0,0,87,[[9,86,walnut],[39,79,plum],[14,74,gold],[23,64,plum],[28,35,plum],[11,13,rose]],10)
      for(const s of sides)wire(k,white,6,[64*s,74,27],[36*s,96,47],[0,79,72])
      wire(k,walnut,6,[-14,117,0],[-9,143,0],[14,138,0],[13,114,0])
      break
    case 'roofVase':
      turned(k,0,0,0,43,[[8,46,bronze],[34,72,sky],[9,72,teal],[29,68,gold],[26,43,teal],[11,27,sky],
        [36,24,teal],[12,41,white],[5,42,gold]])
      disc(0,170,0,35,1,navy)
      for(let i=0;i<8;i++){
        const a=i*Math.PI/4
        rod([62*Math.sin(a),64,62*Math.cos(a)],[74*Math.sin(a),64,74*Math.cos(a)],11,teal,10,4)
      }
      break
    case 'doorKnocker':
      disc(0,0,-13,70,16,bronze,68,9)
      disc(0,16,-13,51,21,gold,44,8)
      for(const s of sides){
        disc(s*37,21,-51,16,9,sun)
        disc(s*19,37,-19,6,3,black)
      }
      disc(0,34,11,24,17,sun)
      disc(0,51,4,9,4,walnut,7,3)
      loop(k,0,38,67,46,bronze,11)
      break
    default:return false
  }
  return true
}

function journeys(k,id){
  const {box,disc,rod,cut}=k
  switch(id){
    case 'seedSlide':
      box(0,0,0,167,11,83,grey)
      box(0,11,0,151,3,73,white)
      for(let i=-2;i<=2;i++){
        box(28*i,14,0,24,3,52,sky)
        rod([28*i-5,19,11],[28*i+5,19,-13],8,i%2?walnut:bronze,3)
        box(28*i,17,31,17,2,4,black)
      }
      break
    case 'rotorModel':
      box(0,0,0,119,13,72,walnut)
      disc(0,13,0,12,128,grey,9)
      rod([0,141,-14],[0,141,28],18,navy,16)
      for(let i=0;i<3;i++){
        const a=i*2*Math.PI/3
        const arm=(r,z)=>[r*Math.sin(a),141+r*Math.cos(a),z]
        rod(arm(17,28),arm(105,28),13,white,7,4)
        rod(arm(86,28),arm(94,28),9,red,9,4)
      }
      rod([0,141,26],[0,141,44],16,gold,7)
      break
    case 'sunCell':
      box(0,0,0,148,15,125,grey)
      for(let i=-1;i<=1;i++)for(const s of sides){
        box(i*47,15,s*30,44,6,56,navy)
        for(const z of [-19,0,19])box(i*47,21,z+s*30,43,2,3,blue)
      }
      disc(43,23,-31,18,6,gold)
      for(const s of sides)for(const j of sides)rod([s*14+43,25,j*14-31],[s*24+43,25,j*24-31],4,sun)
      break
    case 'windCup':
      turned(k,0,0,0,29,[[111,15,bronze],[16,25,navy,25],[5,12,gold]],8)
      for(let i=0;i<3;i++){
        const a=i*2*Math.PI/3,x=Math.sin(a),z=Math.cos(a)
        const p=(u,v)=>[u*x+v*z,119,u*z-v*x]
        rod(p(14,0),p(78,0),5,grey)
        rod(p(78,-14),p(78,23),11,bronze,31)
        rod(p(78,23),p(78,26),27,walnut)
      }
      break
    case 'woodRule':
      for(const s of sides){
        box(0,s*7+7,0,32,14,205,gold,s*.8)
        for(let j=-5;j<=5;j++){
          const a=s*.8
          box(16*j*Math.sin(a),21+s*7,-16*j*Math.cos(a),j%2?14:24,2,3,black,a)
        }
      }
      disc(0,27,0,14,6,grey)
      break
    case 'cargoPlane':
      cut([[-139,37],[-136,14],[-32,-37],[32,-37],[136,14],[139,37]],18,11,grey,white)
      box(0,27,76,103,9,31,grey)
      rod([0,25,-81],[0,25,95],23,white,11,10)
      rod([0,25,-81],[0,25,-106],23,navy,10,10)
      rod([0,29,67],[0,69,93],15,red,6,4)
      for(const s of sides){
        rod([56*s,14,-32],[56*s,14,25],14,navy,9)
        box(113*s,29,21,14,3,25,red)
        box(10*s,42,-58,7,6,13,sky)
      }
      break
    case 'roomFob':
      cut([[-47,0],[0,-77],[47,0],[0,77]],0,13,bronze,gold)
      cut([[-37,0],[0,-61],[37,0],[0,61]],13,3,teal)
      loop(k,0,16,-73,21,grey,4)
      press(k,18).pen(white,5,-17,-19,15,-19,-5,21)
      break
    case 'oilCan':
      turned(k,0,0,0,65,[[8,63,walnut],[36,59,red],[27,25,red],[17,22,grey,22],[17,9,walnut,9]])
      rod([18,72,0],[101,182,0],12,grey,3)
      rod([-69,104,0],[23,104,0],8,red)
      rod([0,33,49],[0,33,62],14,gold)
      break
    case 'peakBadge':
      cut([[-79,33],[0,-76],[79,33],[46,68],[-46,68]],0,16,gold,green)
      cut([[-61,33],[0,-52],[61,33]],16,5,sky)
      cut([[-56,33],[-2,-26],[44,33]],21,5,white)
      cut([[-56,33],[-1,0],[44,33]],26,2,navy)
      disc(0,23,34,15,9,bronze)
      break
    case 'ticketPunch':
      for(const s of sides){
        rod([s*28,19,94],[-s*23,19,-69],13,grey)
        box(s*22,0,63,29,37,89,walnut,-s*.28)
        box(s*29,3,-65,29,31,57,grey)
      }
      box(0,14,-71,39,10,8,grey)
      disc(0,20,0,23,20,black)
      disc(0,40,0,13,5,gold)
      break
    default:return false
  }
  return true
}

function market(k,id){
  const {box,disc,rod,cut,oval}=k
  switch(id){
    case 'ferryModel':
      cut([[-103,-43],[67,-43],[117,0],[67,43],[-103,43]],0,32,navy,white)
      box(-6,32,0,132,43,74,white)
      box(-8,75,0,161,7,84,navy)
      box(-31,82,0,33,33,26,red)
      for(const s of sides)for(let i=-2;i<=2;i++)box(25*i-6,48,37*s,15,17,5,blue)
      rod([42,80,0],[42,148,0],3,grey)
      box(59,131,0,37,21,5,gold)
      break
    case 'prismDrop':
      turned(k,0,0,0,16,[[66,64,blue],[10,64,sky],[71,23,sky],[7,18,gold]],5)
      for(let i=0;i<5;i++){
        const a=i*Math.PI*.4
        rod([64*Math.cos(a),74,64*Math.sin(a)],[23*Math.cos(a),146,23*Math.sin(a)],4,i%2?white:sun,3)
      }
      break
    case 'pastryWheel':
      rod([0,16,12],[0,16,117],16,oak,13)
      rod([0,16,-37],[0,16,24],7,grey)
      disc(0,16,-46,54,6,grey,54,20)
      for(let i=0;i<16;i++){
        const a=i*Math.PI/8
        box(53*Math.cos(a),16,53*Math.sin(a)-46,17,6,15,grey,a)
      }
      for(let i=0;i<4;i++)box(0,22,-46,94,4,6,white,i*Math.PI/4)
      disc(0,23,-46,15,8,gold)
      break
    case 'shopWeight':
      turned(k,0,0,0,74,[[9,76,bronze],[67,53,gold],[7,58,sun],[9,42,bronze]],6)
      box(0,31,54,38,22,7,walnut)
      wire(k,black,10,[-23,89,0],[-33,116,0],[-22,137,0],[21,137,0],[33,116,0],[23,89,0])
      break
    case 'flowerFrog':
      oval(0,0,0,67,77,leaf)
      for(const s of sides){
        disc(32*s,47,15,26,35,green,23)
        rod([32*s,75,30],[32*s,75,46],17,white)
        rod([32*s,75,45],[32*s,75,50],9,black)
        disc(34*s,82,15,9,2,black)
        box(41*s,0,41,43,18,43,green)
      }
      rod([0,35,41],[0,35,68],28,white,17)
      disc(0,75,-13,9,3,black)
      break
    case 'priceSlate':{
      box(0,0,0,175,14,152,oak)
      box(0,14,0,155,4,132,black)
      const {pen,seal,type}=press(k,18)
      seal(-37,2,25,leaf)
      pen(green,9,-37,-7,-35,-38)
      pen(white,4,-34,-33,-22,-45)
      type(33,-42,4,51,white)
      pen(white,4,8,1,47,1,33,32,55,32)
      break
    }
    case 'trolleyToy':
      for(const s of sides){
        for(const x of [-38,45])rod([x,17,s*32],[x,17,s*47],17,red)
        wire(k,grey,5,[-91,136,44*s],[-72,136,44*s],[-47,23,44*s],[61,23,44*s])
        for(const x of [-38,0,38])rod([x,51,44*s],[x,103,44*s],4,grey)
      }
      for(const y of [51,77,103])wire(k,grey,4,[-67,y,-44],[72,y,-44],[72,y,44],[-67,y,44],[-67,y,-44])
      box(1,49,0,139,7,84,grey)
      rod([-91,136,-48],[-91,136,48],8,red)
      break
    case 'creamScoop':
      rod([0,32,-57],[0,16,104],10,grey)
      for(let i=0;i<6;i++)rod([0,20-i,9+i*17],[0,19-i,26+i*17],14,i%2?red:white)
      turned(k,0,-53,0,16,[[14,34,grey],[25,46,grey],[8,47,white],[2,41,navy,41]])
      wire(k,grey,5,[0,43,-45],[36,38,-25],[28,28,46])
      break
    case 'catMarker':
      cut([[-42,-68],[42,-68],[21,52],[0,91],[-21,52]],0,9,bronze,gold)
      cut([[-55,-94],[0,-57],[-45,-49]],9,7,walnut)
      cut([[55,-94],[45,-49],[0,-57]],9,7,walnut)
      disc(0,9,-43,44,9,walnut,44,7)
      for(const s of sides){
        disc(17*s,18,-48,11,4,white)
        disc(17*s,22,-48,5,3,black)
      }
      disc(0,18,-31,7,4,rose,7,3)
      box(0,9,13,9,5,64,white)
      break
    case 'silverThimble':
      turned(k,0,0,0,39,[[12,38,grey],[6,37,plum],[53,31,grey],[11,27,white],[6,19,grey]])
      for(let i=0;i<10;i++){
        const a=i*Math.PI/5
        for(const y of [34,54])rod([Math.cos(a)*30,y,Math.sin(a)*30],[Math.cos(a)*37,y,Math.sin(a)*37],5,navy,4,5)
      }
      break
    default:return false
  }
  return true
}

function shops(k,id){
  const {box,disc,rod,cut,oval}=k
  switch(id){
    case 'latherBrush':
      turned(k,0,0,0,49,[[11,48,walnut],[32,32,green],[9,34,gold],[15,41,grey],[36,55,oak],[29,61,white],[17,32,white]])
      for(let i=0;i<13;i++){
        const a=i*2*Math.PI/13,x=Math.cos(a),z=Math.sin(a)
        rod([42*x,85,42*z],[57*x,141,57*z],9,i%2?oak:white,11,5)
      }
      break
    case 'eyeLoupe':
      box(0,0,0,89,22,111,walnut)
      disc(0,0,56,45,22,bronze)
      disc(0,22,53,27,4,oak)
      disc(0,22,-37,9,17,gold)
      wire(k,gold,9,[0,30,-37],[21,30,-52],[32,30,-62])
      turned(k,61,-82,3,59,[[12,61,bronze],[21,59,gold],[6,51,black,51],[2,46,sky,46]])
      press(k,42).pen(white,5,29,-83,57,-115)
      break
    case 'pocketGame':{
      box(0,0,0,181,32,107,blue)
      box(0,32,0,114,6,93,black)
      const {stripe,pen,seal}=press(k,38)
      stripe(0,0,99,79,green)
      stripe(0,0,52,79,grey,2)
      for(const z of [-29,-9,11,31])stripe(0,z,4,9,white,3)
      stripe(-13,-16,17,23,navy,3)
      stripe(13,22,17,23,red,3)
      pen(black,6,-73,-18,-73,17)
      pen(black,6,-85,0,-61,0)
      for(const s of sides)seal(73,s*13,9,s<0?red:gold,3)
      break
    }
    case 'toyIron':{
      const sole=[[-56,-49],[31,-49],[101,0],[31,49],[-56,49]]
      cut(sole,0,12,grey)
      cut(sole,12,26,gold)
      wire(k,walnut,12,[-49,37,0],[-36,82,0],[36,82,0],[66,31,0])
      box(-8,38,0,71,7,73,white)
      break
    }
    case 'pedalReflector':
      box(0,0,0,142,24,72,black)
      box(0,24,0,132,6,61,grey)
      box(0,30,0,116,5,45,bronze)
      for(let i=-2;i<=2;i++)for(const s of sides)disc(i*22,35,s*11,11,7,i%2?red:gold,6,4)
      for(const s of sides)disc(65*s,30,0,5,3,black)
      break
    case 'deskBell':
      turned(k,0,0,0,81,[[12,83,walnut],[12,73,walnut],[6,68,black],[21,64,gold],[23,51,gold],
        [16,25,sun],[6,13,bronze],[22,8,grey,8],[8,25,gold,26],[6,17,sun]],16)
      break
    case 'dartFlights':
      box(0,0,0,157,12,188,walnut)
      box(0,12,0,145,5,173,plum)
      for(let i=-1;i<=1;i++){
        const c=[red,white,blue][i+1],x=i*44
        rod([x,27,81],[x,27,27],2,grey,7)
        rod([x,27,54],[x,27,3],9,gold)
        rod([x,27,3],[x,27,-76],4,grey)
        box(x,23,-51,36,5,43,c)
        box(x,23,-51,6,29,43,c)
      }
      box(0,36,21,152,12,36,oak)
      for(const s of sides)box(s*69,17,21,12,21,34,oak)
      break
    case 'handMill':
      box(0,0,0,112,97,104,walnut)
      box(0,12,52,93,64,11,oak)
      rod([0,49,54],[0,49,77],7,gold,13)
      box(0,97,0,123,11,115,oak)
      turned(k,0,0,108,39,[[35,54,bronze],[8,58,gold,58],[6,15,walnut,19],[29,7,grey,7]])
      rod([0,186,0],[86,186,0],6,grey)
      disc(86,181,0,6,36,gold)
      oval(86,200,0,17,32,walnut)
      break
    case 'menuStand':
      disc(0,0,0,67,12,gold,59,9)
      rod([42,38,0],[-66,55,0],37,gold,10)
      wire(k,gold,13,[32,34,0],[47,68,0],[39,113,0],[55,136,0],[74,132,0])
      rod([65,133,0],[96,114,0],11,bronze,2)
      rod([54,138,0],[54,138,15],4,black)
      box(-18,52,0,84,76,4,white)
      for(let i=0;i<3;i++)box(-22,111-12*i,2,55-5*i,4,3,walnut)
      break
    case 'hornMute':
      turned(k,0,0,0,77,[[13,74,bronze],[8,69,gold],[110,29,bronze],[16,26,oak],[19,23,bronze],[8,27,gold,27]])
      disc(0,174,0,17,1,black)
      for(let i=0;i<3;i++){
        const a=i*Math.PI*2/3
        rod([49*Math.sin(a),77,49*Math.cos(a)],[28*Math.sin(a),146,28*Math.cos(a)],9,oak,8,4)
      }
      break
    default:return false
  }
  return true
}

export function souvenir(k,id){
  return landmark(k,id)||farms(k,id)||publicLife(k,id)||journeys(k,id)||market(k,id)||shops(k,id)
}
