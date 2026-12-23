import {black,grey,white,gold,sun,oak,walnut,bronze,red,rose,plum,leaf,green,teal,sky,blue,navy,
  sides,turned,wire,loop,pointer} from './enamel.js'
import {press} from './papers.js'

// Broken electronics have their controls facing up. Indicator glass here
// is ordinary coloured enamel and never supplies light to the scene.
function electronics(k,id){
  const {box,rod,disc}=k
  switch(id){
    case 'tapeDeck':
      box(0,0,0,145,53,183,black)
      box(0,52,0,139,11,178,bronze)
      for(const s of sides){
        box(36*s,28,-93,36,22,12,gold)
        box(36*s,63,-27,69,4,84,oak)
      }
      box(0,67,-27,113,5,61,black)
      box(0,72,-27,96,1,44,sky)
      for(const s of sides){
        disc(s*25,73,-27,14,2,white)
        disc(s*25,75,-27,8,2,black,7,6)
      }
      disc(40,63,47,18,12,grey)
      for(let j=0;j<4;j++)box(-26,63,28+j*12,59,4,6,black)
      break
    case 'coilPhone':
      box(0,0,0,198,47,177,navy)
      box(0,47,0,183,18,169,teal)
      turned(k,0,22,65,58,[[13,54,bronze],[4,51,white],[9,24,gold,24]])
      for(let i=0;i<10;i++){
        const a=i*Math.PI/5
        disc(39*Math.cos(a),82,22+39*Math.sin(a),7,3,black,6,6)
      }
      for(const s of sides)disc(s*88,57,-69,33,48,black,27)
      rod([-93,98,-69],[93,98,-69],19,black)
      wire(k,black,6,[-91,84,-69],[-137,51,-77],[-114,6,-35],[-130,6,17],[-92,17,27])
      break
    case 'shortAerial':
      turned(k,0,0,0,87,[[19,88,navy],[28,57,grey],[24,17,black]])
      rod([-11,51,0],[-173,263,0],8,grey,3)
      rod([-166,255,0],[-175,268,0],6,black)
      wire(k,grey,6,[9,57,0],[89,147,0],[171,144,0],[198,208,0])
      for(const s of sides)rod([26*s,79,0],[47*s,101,0],11,red)
      box(0,4,89,58,13,5,gold)
      break
    case 'tinSpeaker':
      box(0,0,0,194,83,213,walnut)
      box(0,83,0,186,7,201,oak)
      turned(k,0,0,90,83,[[14,82,black],[3,65,grey,69],[9,58,navy],[27,24,black,37],[11,13,oak]])
      for(const s of sides)for(const j of sides)disc(78*s,90,84*j,6,5,grey,6,6)
      press(k,111).pen(black,5,65,26,44,7,50,-4,27,-3)
      break
    case 'oldHeadset':
      wire(k,black,16,[-99,32,5],[-91,32,-61],[-54,32,-94],[0,32,-106],[54,32,-94],[91,32,-61],[99,32,5])
      for(const s of sides){
        rod([94*s,42,-18],[87*s,42,74],13,bronze)
        for(const [x,c] of [[69,grey],[87,navy],[110,black]])rod([s*(x-12),53,49],[s*(x+12),53,49],51,c,53,12)
        box(101*s,96,46,11,9,48,sky)
      }
      break
    case 'pagerShell':
      box(0,0,0,143,36,105,navy)
      box(0,36,-14,124,5,55,black)
      box(0,41,-14,112,3,46,leaf)
      box(36,36,30,37,7,16,red)
      for(let i=0;i<3;i++)box(-37,36,19+9*i,42,3,5,black)
      press(k,44).pen(black,3,-34,-7,-12,-9,-5,-26,26,-20,35,-39)
      box(-31,14,-54,39,13,17,grey)
      break
    case 'mainsCord':
      box(0,0,0,201,17,208,grey)
      turned(k,0,0,17,105,[[11,105,black],[75,101,bronze,101],[11,105,black,105],[16,59,gold,59]])
      for(let j=0;j<4;j++)disc(0,31+j*18,0,105,12,j%2?bronze:oak)
      for(const s of sides){
        disc(27*s,130,0,22,6,white)
        for(const j of sides)disc(27*s,136,9*j,5,3,walnut,5,6)
      }
      wire(k,bronze,9,[99,54,0],[142,39,13],[124,18,108])
      box(108,0,120,51,36,49,black)
      for(const x of [97,119])box(x,10,151,6,7,22,grey)
      break
    case 'dentedFlash':
      rod([0,49,-17],[0,49,117],29,bronze,27)
      rod([0,49,-71],[0,49,-15],57,gold,33)
      rod([0,49,-88],[0,49,-64],57,black,59,9)
      rod([0,49,-94],[0,49,-88],47,sky,47)
      rod([0,49,107],[0,49,127],31,walnut)
      box(0,74,17,25,11,38,red)
      for(let j=0;j<4;j++)rod([0,49,58+j*12],[0,49,65+j*12],30,gold)
      break
    case 'retiredMeter':
      box(0,0,0,172,87,207,black)
      box(0,87,0,164,9,199,grey)
      disc(0,96,-19,74,31,sky,67)
      box(0,127,-26,116,6,39,navy)
      for(let i=-2;i<=2;i++)box(i*21,133,-26,11,4,23,i===2?red:white)
      box(0,127,12,68,5,7,black)
      for(let i=-2;i<=2;i++)box(i*30,96,77,14,4,23,black)
      break
    case 'fuseBoard':
      box(0,0,0,139,24,188,black)
      box(0,24,0,132,9,181,green)
      for(const j of [-1,0,1]){
        const z=j*52
        rod([-43,51,z],[43,51,z],13,j===0?red:sun)
        for(const s of sides){
          box(49*s,33,z,19,34,27,grey)
          disc(49*s,67,z,7,4,white,7,6)
        }
      }
      wire(k,oak,4,[-51,34,-77],[18,34,-77],[18,34,-41],[-7,34,-41])
      break
    case 'deskFan':
      disc(0,0,0,91,19,teal,79)
      disc(0,19,0,19,171,navy)
      rod([0,174,-42],[0,174,43],43,teal,27,12)
      for(let i=0;i<4;i++){
        const a=i*Math.PI/2+.41
        rod([21*Math.cos(a),174+21*Math.sin(a),29],[91*Math.cos(a),174+91*Math.sin(a),29],11,sun,36,6)
      }
      for(let i=0;i<16;i++){
        const p=j=>[119*Math.cos(j*Math.PI/8),174+119*Math.sin(j*Math.PI/8),32]
        rod(p(i),p(i+1),8,teal)
      }
      rod([0,174,38],[0,174,67],29,bronze,17)
      break
    case 'doorChime':
      box(-24,0,0,117,53,156,grey)
      box(-24,53,0,106,9,146,white)
      for(let i=0;i<5;i++)box(-24,62,-53+i*16,72-i*7,4,6,grey)
      box(-24,62,44,93,5,27,teal)
      box(61,0,25,53,46,104,black)
      disc(61,46,34,19,12,gold,15)
      box(61,46,-8,24,4,9,sun)
      break
    case 'wireCoil':
      box(0,12,0,173,98,108,black)
      for(const s of sides)box(s*69,0,0,22,134,138,grey)
      rod([-57,66,0],[57,66,0],65,bronze)
      for(let j=-3;j<=3;j++)rod([j*16-5,66,0],[j*16+5,66,0],68,j%2?gold:oak)
      wire(k,bronze,5,[21,102,43],[21,124,99],[-91,39,98],[-119,39,72])
      break
    case 'slideProjector':
      box(0,0,0,229,103,186,oak)
      box(0,12,0,235,85,191,white)
      for(let i=0;i<5;i++)box(-95+i*13,27,95,7,46,7,black)
      disc(-14,103,-6,93,42,grey)
      disc(-14,145,-6,85,4,black)
      disc(-14,149,-6,17,8,grey)
      rod([42,52,95],[42,52,156],41,blue,39,12)
      rod([42,52,156],[42,52,168],41,black,42,12)
      rod([42,52,168],[42,52,172],34,sky,32,12)
      break
    case 'filmFlash':
      box(0,0,-26,136,58,84,black)
      box(0,58,-26,123,7,69,white)
      for(let i=-3;i<=3;i++)box(i*16,65,-26,9,3,54,sun)
      box(0,4,46,73,44,77,black)
      box(0,48,23,76,5,11,red)
      box(0,7,93,46,32,23,grey)
      break
    case 'stageMic':
      rod([0,43,-33],[0,43,142],28,black,13)
      for(const z of [-29,-15,121])rod([0,43,z],[0,43,z+9],z>0?17:29,grey)
      box(0,65,33,14,8,28,red)
      rod([0,43,-88],[0,43,-26],42,grey,33,11)
      rod([0,43,-106],[0,43,-83],26,grey,42,11)
      for(const z of [-94,-72,-51])rod([0,43,z],[0,43,z+6],z===-72?43:40,black,43,12)
      break
    default:return false
  }
  return true
}

function vehicles(k,id){
  const {box,disc,rod}=k
  switch(id){
    case 'dashboardClock':
      box(0,0,0,153,15,119,black)
      box(0,15,0,145,9,113,walnut)
      for(const s of sides)for(const j of sides)disc(59*s,24,41*j,6,5,grey)
      pointer(k)
      break
    case 'tailLight':
      box(0,0,0,229,68,141,black)
      for(let i=-2;i<=2;i++){
        const c=[plum,red,red,bronze,gold][i+2]
        box(i*42,68,-26,39,29,74,c)
        box(i*42,68,37,39,23,41,i>0?gold:white)
        box(i*42,96,-34,37,3,8,i<1?rose:sun)
      }
      break
    case 'loomBundle':
      for(let j=-3;j<=3;j++){
        const x=j*29,c=[red,red,grey,sun,gold,teal,blue][j+3]
        wire(k,black,6,[x,21,-71],[x*.86,21,-44],[x*.27,21,19],[x*.16,21,91])
        box(x,9,-81,24,24,38,c)
        box(x,33,-87,9,3,13,black)
      }
      box(0,0,88,75,43,40,grey)
      box(0,0,12,74,45,21,bronze)
      break
    case 'carHorn':
      box(48,0,0,155,32,86,black)
      turned(k,-39,0,0,69,[[12,71,black],[46,64,red],[9,56,bronze],[13,32,grey,32],[6,9,black,9]])
      rod([-69,29,32],[74,29,41],22,red,33)
      rod([66,29,41],[108,29,41],28,red,46)
      rod([108,29,41],[114,29,41],41,black)
      break
    case 'cycleLight':
      rod([0,34,-49],[0,34,38],31,red,44)
      rod([0,34,28],[0,34,56],48,grey)
      rod([0,34,56],[0,34,69],42,sky,37)
      box(0,67,-23,23,8,18,black)
      box(0,0,-12,76,13,31,black)
      loop(k,0,9,-45,38,black,7,10)
      break
    case 'hubDynamo':
      rod([-111,54,0],[111,54,0],14,grey,14,6)
      rod([-67,54,0],[67,54,0],41,navy,41,12)
      for(const s of sides){
        rod([s*56,54,0],[s*70,54,0],60,grey,60,12)
        rod([s*71,54,0],[s*91,54,0],21,black,21,6)
      }
      press(k,94).pen(sun,6,8,-28,-13,1,9,1,-7,26)
      break
    case 'spokeBundle':
      for(let i=0;i<9;i++){
        const x=(i-4)*8,y=i*5
        wire(k,grey,4,[x-16,y,-132],[x,y,-112],[-x*.52,y,91],[-x,y,133])
        rod([-x,y,121],[-x,y,141],7,i%2?grey:bronze)
      }
      box(0,0,0,74,49,36,red)
      box(0,0,6,75,51,13,white)
      break
    case 'flashingBeacon':
      turned(k,0,0,0,104,[[16,105,black],[21,93,grey],[14,92,black],[64,79,bronze],[19,67,gold],[9,48,sun]])
      rod([0,78,71],[0,78,86],34,gold,32)
      rod([0,78,86],[0,78,89],21,sun)
      break
    case 'clockWorks':
      box(0,0,0,143,15,161,walnut)
      for(const [x,z,r,c,y] of [[-21,-21,52,bronze,15],[27,28,39,grey,29]]){
        disc(x,y,z,r,15,c)
        for(let i=0;i<12;i++){
          const a=i*Math.PI/6
          box(x+r*Math.cos(a),y+1,z+r*Math.sin(a),16,13,13,c,a)
        }
        disc(x,y+15,z,r*.52,4,black)
        disc(x,y+19,z,r*.26,13,gold,10,7)
      }
      rod([-56,54,71],[61,54,-48],9,grey)
      break
    case 'twinBell':
      pointer(k)
      for(const s of sides){
        rod([s*21,11,-27],[s*38,11,-50],6,grey)
        rod([s*24,12,25],[s*44,12,64],7,black)
        rod([s*37,13,-41],[s*56,13,-62],25,red,13)
      }
      rod([0,13,-47],[0,13,-67],4,grey)
      break
    case 'weatherVane':
      disc(0,0,0,74,18,grey,66)
      disc(0,18,0,11,215,navy)
      for(const s of sides){
        rod([0,101,0],[s*108,101,0],6,grey)
        rod([0,209,0],[s*85,209,0],8,black)
        rod([s*85,209,-19*s],[s*85,209,21*s],17,teal,35,9)
        rod([s*85,209,21*s],[s*85,209,22*s],29,navy,29)
        rod([66,101+s*21,0],[107,101,0],8,red,5)
      }
      box(-77,77,0,42,48,9,teal)
      disc(0,189,0,24,40,gold,20)
      break
    case 'brokenScope':
      box(0,0,0,171,47,113,navy)
      box(0,12,0,175,27,119,blue)
      disc(0,47,0,43,46,grey,31)
      rod([-102,108,0],[102,108,0],36,navy)
      for(const x of [-83,70])rod([x,108,0],[x+16,108,0],44,grey)
      rod([0,108,29],[0,108,61],57,black)
      rod([0,108,61],[0,108,80],43,gold,41)
      rod([0,108,80],[0,108,84],34,sky)
      for(const x of [-48,-15,18,51])disc(x,45,43,8,8,x===51?red:grey)
      break
    case 'aerator':
      turned(k,0,0,0,76,[[14,76,black],[8,82,navy],[34,78,blue],[32,51,sky],[14,31,sky]])
      for(const y of [29,46])disc(0,y,0,81,6,navy)
      wire(k,sky,9,[0,102,0],[0,142,0],[34,164,0],[97,164,0],[122,143,0],[122,13,0])
      disc(122,0,0,19,46,navy,19)
      break
    case 'shipLight':
      turned(k,0,0,0,83,[[14,82,walnut],[14,69,bronze],[102,61,red,61],[9,73,bronze,73],[22,42,walnut],[6,29,gold]])
      for(let i=0;i<5;i++)disc(0,37+i*19,0,64,9,plum)
      for(const s of sides)disc(66*s,22,0,6,113,gold)
      wire(k,bronze,7,[-42,157,0],[-32,198,0],[0,211,0],[32,198,0],[42,157,0])
      break
    default:return false
  }
  return true
}

function fabrics(k,id){
  const {box,disc,rod,cut,oval}=k
  switch(id){
    case 'signalFlag':
      wire(k,oak,6,[-186,5,-72],[0,5,-50],[186,5,-72])
      for(const [j,c] of [blue,red,sun].entries()){
        const x=(j-1)*111,z=j===1?-52:-65
        cut([[x-53,z],[x+53,z],[x,103-Math.abs(x)*.22]],0,6,c)
        cut([[x-48,z],[x+48,z],[x,-2]],6,2,white)
      }
      break
    case 'canvasRoll':
      rod([-137,69,0],[137,69,0],67,white,70,12)
      for(const s of sides){
        rod([132*s,69,0],[141*s,69,0],54,oak)
        rod([141*s,69,0],[145*s,69,0],41,white)
        rod([145*s,69,0],[147*s,69,0],14,walnut)
        rod([67*s,69,0],[109*s,69,0],72,blue,72,12)
        box(88*s,59,72,27,27,5,gold)
      }
      break
    case 'offcutBox':
      box(0,0,0,227,91,153,oak)
      box(0,26,76,121,49,5,white)
      box(0,91,0,212,4,142,walnut)
      for(let i=-2;i<=2;i++)box(41*i,95,4,37,54+i%2*19,99,[teal,red,plum,gold,white][i+2],i*.13)
      break
    case 'darnKit':
      turned(k,0,0,0,79,[[21,82,walnut],[36,93,oak],[14,97,bronze]])
      disc(0,71,0,92,2,walnut)
      for(let i=-1;i<=1;i++)oval(53*i,68,i?11:-27,38,57,[plum,leaf,bronze][i+1])
      for(const s of sides)rod([0,87,26],[89*s,192,26],5,grey)
      for(let i=0;i<12;i++){
        const a=i*Math.PI/6
        rod([78*Math.sin(a),9,78*Math.cos(a)],[97*Math.sin(a),72,97*Math.cos(a)],5,gold)
      }
      break
    case 'tornCurtain':
      box(0,0,0,153,41,262,plum)
      for(let i=-3;i<=3;i++){
        const x=i*31
        rod([x,42,-133],[x*.6,44,29],19,i%2?red:plum,12)
        rod([x*.6,44,28],[x,39,103+(i%2)*21],11,red,21)
      }
      box(0,0,28,141,67,37,gold)
      box(0,57,-129,239,18,26,gold)
      box(59,63,62,18,8,81,oak,-.52)
      break
    case 'balletSkirt':
      cut([[-147,83],[-69,-91],[69,-91],[147,83]],0,11,plum,rose)
      for(let i=-3;i<=3;i++)rod([i*19,16,-73],[i*43,17,77+(i%2)*21],9,i%2?rose:white,21,5)
      box(0,10,-85,162,27,33,plum)
      for(const s of sides)rod([34,39,-84],[34+32*s,39,-81],7,white,15,6)
      disc(34,37,-82,14,13,red)
      break
    case 'linenBundle':
      for(let i=0;i<4;i++){
        box(0,39*i,0,228-i*5,39,177,[white,leaf,sky,white][i])
        box(0,39*i+6,87,211-i*5,14,9,i%2?white:grey)
      }
      for(const s of sides)box(64*s,0,0,26,166,192,oak)
      box(0,153,0,240,9,27,walnut)
      break
    case 'flourSacks':
      for(let i=0;i<3;i++)box(0,26*i,0,176,27,249,i%2?white:oak,(i-1)*.071)
      for(const z of [-74,74])box(0,0,z,205,84,24,navy)
      disc(0,79,0,59,7,walnut)
      disc(0,86,0,52,5,white)
      for(const s of sides)for(let i=0;i<3;i++)rod([0,96,i*22-8],[s*22,96,i*22-26],6,gold,12)
      box(0,90,0,7,16,85,bronze)
      break
    case 'oldGaiters':
      for(const s of sides){
        box(48*s,0,0,96,34,176,green)
        box(54*s,17,-64,98,23,67,leaf)
        for(const z of [-32,31]){
          box(48*s,29,z,96,13,24,walnut)
          box(65*s,41,z,29,5,28,gold)
        }
        box(51*s,14,89,107,31,32,black,.19*s)
      }
      break
    case 'patchedApron':
      loop(k,0,15,-121,46,sky,8)
      cut([[-126,101],[-61,-107],[61,-107],[126,101]],0,21,navy,blue)
      box(0,21,9,207,9,27,white)
      box(-17,21,54,103,8,65,navy)
      disc(-53,32,36,22,4,gold)
      disc(59,21,57,14,6,red)
      disc(36,21,-72,10,5,white)
      wire(k,oak,6,[-95,27,4],[-139,26,-2],[-153,9,47])
      break
    default:return false
  }
  return true
}

function joinery(k,id){
  const {box,disc,rod}=k
  switch(id){
    case 'paintFrame':
      for(const s of sides){
        box(126*s,0,0,27,33,292,walnut)
        box(0,0,157*s,278,33,26,oak)
      }
      box(0,5,0,248,15,311,white)
      box(0,20,0,183,6,217,sky)
      disc(0,26,-39,51,7,walnut)
      disc(14,33,-24,37,5,rose)
      box(0,26,68,127,6,82,navy)
      box(27,38,-29,14,2,5,black)
      break
    case 'rollerSet':
      for(const s of sides){
        const x=s*89
        rod([x-62,27,-83],[x+62,27,-83],31,s===1?sky:oak)
        rod([x-42,27,-83],[x-23,27,-83],32,s===1?teal:gold)
        wire(k,grey,6,[x+54,27,-83],[x+81,27,-83],[x+81,21,-16],[x,21,-4],[x,20,54])
        rod([x,20,38],[x,20,116],14,s===1?red:walnut,18)
      }
      break
    case 'packingCase':
      box(0,0,0,328,23,253,walnut)
      for(const s of sides){
        box(s*151,19,0,27,159,253,oak)
        box(0,18,s*114,275,159,24,bronze)
        rod([-127*s,26,126],[127*s,169,126],13,oak,13,4)
        box(s*150,11,0,36,26,266,grey)
        box(s*150,146,0,36,26,266,grey)
      }
      break
    case 'palletEnds':
      for(const s of sides){
        box(s*36,0,0,72,58,371,s>0?oak:bronze)
        for(let j=0;j<3;j++)box(54*s,58,j*114-123,7,3,98,walnut)
        for(const z of [-161,164])disc(s*35,58,z,8,4,grey,7,6)
      }
      box(0,0,0,148,65,29,walnut)
      break
    case 'oldClamp':
      wire(k,black,21,[68,21,-95],[-88,21,-95],[-88,21,59],[44,21,59])
      box(53,0,-82,63,45,44,bronze)
      rod([39,21,-19],[39,21,149],11,grey)
      for(let j=0;j<4;j++)rod([39,21,-22+j*19],[39,21,-14+j*19],13,white)
      rod([39,21,-31],[39,21,-12],24,grey)
      rod([-24,21,136],[111,21,136],16,oak)
      break
    case 'crateBands':
      for(const y of [0,29,58])for(let i=0;i<14;i++){
        const a=i*Math.PI/7
        box(Math.cos(a)*92,y,Math.sin(a)*92,8,28,43,y===29?navy:grey,a)
      }
      box(0,0,93,33,86,13,walnut)
      box(0,24,99,42,34,6,bronze)
      break
    case 'trayHandle':
      box(0,0,0,245,11,145,navy)
      for(const s of sides){
        box(0,11,65*s,242,66,16,teal)
        box(113*s,11,0,15,66,116,teal)
      }
      wire(k,bronze,12,[-97,6,0],[-97,161,0],[97,161,0],[97,6,0])
      box(0,144,0,139,31,32,oak)
      box(-31,31,73,115,26,7,white)
      break
    case 'hingeSet':
      for(const s of sides){
        box(37*s,0,0,67,13,148,grey,.09*s)
        for(const z of [-51,0,51])disc(s*43,13,z,11,3,black,11,8)
      }
      rod([0,14,-87],[0,14,87],15,bronze)
      for(let i=0;i<3;i++)rod([0,14,-81+54*i],[0,14,-54+54*i],17,gold)
      box(91,0,0,28,19,147,walnut)
      rod([91,17,-86],[91,17,81],9,grey)
      disc(91,21,0,13,22,bronze)
      break
    default:return false
  }
  return true
}

export function salvageModel(k,id){
  return electronics(k,id)||vehicles(k,id)||fabrics(k,id)||joinery(k,id)
}
