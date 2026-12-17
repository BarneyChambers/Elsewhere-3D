import {blades} from './melee-kit.js'
import {Forge,finish as f} from './weapon-mesh.js'

const iron=[0x41464a,f.steel],silver=[0x969fa3,f.steel],edge=[0xd7d9d5,f.steel],blue=[0x375570,f.paint]
const black=[0x232629,f.rubber],tape=[0x38332d,f.canvas],grip=[0x302d2b,f.grip],ash=[0xab7948,f.wood]
const brass=[0xc39346,f.brass],maple=[0xd6ae77,f.wood],wood=[0x784022,f.wood],red=[0xbc3623,f.paint]
const yellow=[0xebb12a,f.paint],orange=[0xc05420,f.paint],ivory=[0xe3d7bd,f.polymer],olive=[0x5c6142,f.paint]
const green=[0x286046,f.paint],light=[0x70caff,f.tritium]

// Every item uses a single vertex stream. The z-axis runs from the
// dominant palm along the handle. Plates can be layered on either face.
const sides=[-1,1]
function stud(b,w,z,y=0,r=3,m=brass){
  b.tube(iron,y,z,-w,w,r+1,12,0)
  b.tube(m,y,z,-w-.7,w+.7,r,12,0)
}
function band(b,m,z,r,w=8){
  b.turn(m,0,0,[[z,r-1.6],[z+1.1,r,.72],[z+w-1.1,r],[z+w,r-1.6,.58]],16)
}
function shaft(b,m,end,r=16,tail=-77){
  b.turn(m,0,0,[[tail,r*.91],[tail+4,r*1.09,.44],[-42,r],[63,r*.96],[end-18,r*.86],[end,r*.94]],16)
  band(b,iron,tail+2,r*1.12)
  band(b,brass,46,r*1.02,6)
}
function wrap(b,start,count,r,m=tape){
  for(let i=0;i<count;i++)band(b,m,start+10*i,r+(i%3)*.41,10)
}
function knives(b,{n,length:l}){
  const thin=n===113||n===114||n===115
  const dark=n===101||n===106||n===112
  const handle=n===113?yellow:n===114||n===107?ivory:n===112?olive:n===115?silver:dark?grip:n===103?black:wood
  const w=thin?6:12
  const radius=thin?10:16
  const stop=thin?43:65
  if(n===104){
    for(const sign of sides){
      b.block(silver,0,sign*8,0,16,14,139,2)
      b.block(iron,0,sign*8,54,18,15,25,2)
      for(let j=0;j<5;j++)stud(b,8.3,26-18*j,sign*8,4,black)
      stud(b,10,55,sign*8,4,silver)
    }
    b.block(brass,0,0,-68,18,21,8)
  }else{
    b.loft(handle,[[-67,-radius+5,radius-4,w-2],[-61,-radius,radius,w],[-23,-radius+2,radius,w],[37,-radius+3,radius-2,w],[stop,-radius,radius,w]])
    for(const z of [-49,6,stop-13])stud(b,w+.3,z,0,thin?1.65:3,n===108?ivory:brass)
    if(dark||n===115)for(let i=0;i<10;i++)b.block(iron,0,0,-38+8*i,w*2+1,radius*2,2,.32)
  }
  if(n===103)b.ring(iron,0,-78,-8,8,19,5,24,0)
  if([101,102,106,107,110,111,112].includes(n)){
    b.loft(n===102||n===111?brass:iron,[[-71,-12,10,11],[-69,-17,16,13],[-59,-17,16,13]])
    for(const s of sides){
      b.ring(brass,0,-49,s*13-1,s*13+1,6,2,14,0)
      b.tube(black,0,-49,s*14-1,s*14+1,3.7,12,0)
      b.plate(tape,s*12,1.4,[[-35,10],[-6,9],[15,-9],[-26,-10]],.48)
    }
  }
  if(n===105||n===114){
    stud(b,w+1,stop-6,0,5,brass)
    b.plate(silver,w+1,2,[[-54,8],[13,7],[24,2],[13,0],[-54,-2]],.6)
  }
  if(n===113){
    b.block(iron,0,7,9,13,7,34)
    b.block(black,0,12,17,16,6,21)
    b.block(black,0,0,-61,14,20,14)
  }
  if(n===112)b.ring(iron,33,62,-8,8,14,4,18,0)
  if([101,102,106,107,110,111,112].includes(n)){
    b.loft(n===102||n===111?brass:iron,[[52,-38,21,9],[57,-39,23,12],[65,-36,22,12]])
  }
  // These outlines control both the ground silhouette and the bright
  // secondary bevel, running from the spine around the point to the heel.
  const profiles={
    101:[[60,15],[171,15],[l,2],[202,-12],[164,-16],[80,-16],[75,-10],[60,-10]],
    102:[[60,22],[224,24],[235,21],[267,13],[302,12],[l,19],[327,-3],[290,-17],[224,-23],[82,-23],[72,-15],[60,-15]],
    103:[[49,16],[78,17],[119,6],[144,-12],[166,-47],[l,-83],[150,-50],[119,-27],[94,-19],[58,-12]],
    104:[[56,12],[146,13],[l,0],[149,-12],[72,-13],[56,-9]],
    105:[[36,11],[126,9],[l,0],[122,-10],[36,-11]],
    106:[[63,18],[216,18],[239,10],[l,1],[253,-13],[187,-18],[65,-17]],
    107:[[62,15],[206,18],[l,-3],[236,-13],[197,-19],[68,-19]],
    108:[[58,17],[213,17],[251,12],[l,-17],[228,-30],[75,-35],[75,-11],[58,-11]],
    109:[[58,14],[89,21],[l,31],[307,-81],[166,-84],[83,-82],[83,-16],[58,-11]],
    110:[[58,19],[453,31],[553,39],[l,28],[569,-9],[522,-29],[439,-39],[67,-19]],
    111:[[60,16],[144,24],[239,25],[353,-10],[l,-89],[393,-81],[310,-66],[240,-24],[183,-15],[125,-20],[63,-18]],
    112:[[58,17],[307,16],[l,4],[328,-15],[74,-16],[70,-9],[58,-9]],
    113:[[34,7],[l,7],[114,-9],[34,-9]],
    114:[[32,7],[145,10],[l,7],[157,-21],[62,-21],[57,-9],[32,-8]],
    115:[[32,5],[83,5],[l,2],[105,-3],[91,-6],[36,-5]]
  }
  const profile=profiles[n]
  const gauge=thin?2.3:n===109?6:4.8
  b.plate(edge,0,gauge,profile,gauge*.36)
  const inner=profile.map(([z,y])=>[stop+(z-stop)*.972,y*.84+1.2])
  for(const s of sides){
    b.plate(dark?iron:silver,s*gauge*.5,.93,inner,.32)
    if([101,102,106,107,112].includes(n)){
      b.plate(dark?silver:iron,s*2.93,.56,[[82,8],[l*.67,7],[l*.747,3],[87,2]],.21)
      b.plate(dark?iron:edge,s*3.24,.28,[[86,7],[l*.67,6],[l*.715,4],[88,4]],0)
    }
  }
  if(n===109)stud(b,4.3,292,14,8,black)
  if(n===106||n===113)for(let i=0;i<6;i++)for(const s of sides){
    const z=(n===113?49:88)+i*(n===113?10:15)
    b.plate(iron,s*(gauge*.5+1),.68,[[z,5],[z+3,5],[z+8,-5],[z+6,-5]],0)
  }
}
function axes(b,{n,length:l}){
  const pick=n===120||n===121
  const paint=n===116?red:n===121?blue:n===119?iron:wood
  const m=n===119?grip:n===121?blue:ash
  const z=l-(pick?31:55)
  shaft(b,m,z+24,pick?16:18)
  if(n===116||n===119||n===121)wrap(b,-58,12,20)
  band(b,iron,z-78,20,31)
  band(b,paint,z-89,19)
  if(pick){
    const span=n===120?257:143
    const outline=[[z-21,-32],[z-36,-span*.67],[z-84,-span],[z+3,-span*.715],[l,-39],[l,39],[z+2,span*.74],[z-35,span],[z-24,span*.55],[z-25,35]]
    b.plate(n===121?silver:iron,0,32,outline,3)
    if(n===121)for(let i=0;i<6;i++)b.plate(edge,0,17,[[z-23,-47-i*12],[z-49,-40-i*12],[z-28,-62-i*12]])
    else b.plate(silver,0,35,[[z-26,126],[z+9,167],[z-35,span]],2)
  }else{
    const h=n===116?151:n===117?139:109
    const poll=n===116||n===119?114:56
    const head=[[z-41,38],[z-42,-52],[z-61,-96],[z-96,-h+14],[z-72,-h+4],[z-13,-h],[l,-h+9],[l,-46],[z+38,35],[n===116||n===119?z+27:z+36,poll],[n===116||n===119?z+17:z-32,poll]]
    b.plate(n===116?red:iron,0,39,head,4)
    for(const s of sides){
      b.plate(silver,s*19.6,1.3,[[z-84,-h+13],[z-13,-h],[l,-h+9],[l-2,-h+34],[z-12,-h+27],[z-72,-h+29]],.51)
      b.plate(edge,s*20.16,1.1,[[z-85,-h+14],[z-13,-h],[l,-h+9],[l,-h+14],[z-12,-h+6]],0)
    }
    if(n===119)stud(b,20,z+19,-72,17,black)
  }
  b.block(paint,0,0,z,49,51,64,4)
  stud(b,25,z,0,9,silver)
  stud(b,25,z-18,0,3,silver)
  b.loft(m,[[z+27,-15,14,17],[z+35,-15,14,16]])
  b.block(iron,0,0,z+35,5,24,3,.6)
  if(n===118||n===116)for(const s of sides){
    b.plate(iron,s*20,2,[[z-25,-54],[z,-71],[z+25,-54],[z,-37]],.7)
    b.plate(brass,s*21,1,[[z-15,-55],[z,-65],[z+15,-55],[z,-46]],.3)
  }
}
function hammers(b,{n,length:l}){
  const long=n===125,z=l-(long?39:23)
  shaft(b,n===126?yellow:ash,z+8,long?19:15)
  if(n!==127)wrap(b,-61,12,long?21:17)
  if(long){
    b.turn(iron,z,0,[[-114,37],[-106,46,.75],[-65,45],[-36,41],[37,41],[66,45],[106,46],[114,37,.8]],8,1)
    for(const s of sides){
      b.tube(silver,z,0,s*112-3,s*112+3,37,8,1)
      b.tube(iron,z,0,s*115-1,s*115+1,31,8,1)
      b.ring(black,z,0,s*76-3,s*76+3,46.2,5,8,1)
      b.plate(black,s*41,3,[[z-14,-28],[z+14,-28],[z+14,28],[z-14,28]],1)
      for(const y of [-17,17])b.block(brass,s*43,y,z,2,4,16,.6)
    }
  }else{
    b.turn(silver,z,0,[[-83,18],[-78,20,.7],[-62,19],[-54,14],[-39,15],[-29,23],[27,23],[34,14]],16,1)
    if(n===126)for(const s of sides)b.plate(iron,s*9,13,[[z-21,18],[z+22,18],[z+17,46],[z+1,73],[z-24,91],[z-10,65],[z-7,49]],2)
    else b.turn(silver,z,0,[[26,11],[44,15],[49,20],[60,21],[70,17],[78,8],[79,3]],18,1)
  }
  stud(b,long?46:24,z,0,7,brass)
}
function wrenches(b,{n,length:l}){
  const pipe=n===128,m=pipe?red:silver
  const z=l-(pipe?123:92)
  b.loft(m,[[-68,-16,16,9],[-58,-23,23,10],[63,-17,17,10],[z,-29,29,14],[z+26,-34,37,15]])
  for(const s of sides)b.plate(iron,s*11,2,[[-25,10],[z-10,17],[z-31,-17],[-25,-9]],.73)
  stud(b,12,-48,0,8,black)
  if(pipe){
    b.plate(iron,0,36,[[z-31,16],[l,18],[l,-58],[l-32,-62],[l-35,-12],[z-30,-9]],3)
    b.block(silver,0,-38,z+23,33,61,28,2)
    for(let j=0;j<7;j++)b.block(silver,0,-12-j*7,l-33,34,3,7,.4)
  }else{
    b.plate(m,0,27,[[z-18,31],[z+46,59],[l-7,37],[l,16],[z+46,27],[z+25,16],[z+11,-17],[z+37,-28],[l-13,-23],[z+57,-54],[z-8,-37]],2)
    b.plate(iron,0,31,[[z+13,-14],[z+31,-19],[z+74,-22],[z+55,-40],[z+21,-39]],2)
  }
  for(let i=0;i<7;i++)b.tube(i%2?iron:silver,0,0,z-24+i*6,z-18+i*6,25,12)
}
function fieldTools(b,{n,length:l}){
  const fork=n===139,fold=n===138,z=l-(fork?291:fold?174:247)
  b.turn(fold?olive:ash,0,0,[[81,13],[109,18],[161,17],[z-62,14],[z+27,18]],16)
  // D grip and the riveted metal collar at the working end.
  for(const s of sides){
    b.plate(fold?olive:iron,0,22,[[-14,47*s],[-9,62*s],[32,62*s],[108,13*s],[96,0],[23,46*s]],2)
    b.tube(silver,0,0,s*52-4,s*52+4,17,16,1)
  }
  b.tube(grip,0,0,-53,53,16,16,1)
  for(let y=-40;y<=40;y+=10)b.tube(black,0,0,y-1,y+1,16.8,12,1)
  band(b,iron,83,20,48);stud(b,20,111,0,5,silver)
  band(b,iron,z-84,23,94)
  stud(b,23,z-56,0,6,silver)
  if(fork){
    b.block(iron,0,0,z,33,209,37,4)
    for(const y of [-93,-31,31,93])b.turn(silver,0,y,[[z,13],[z+54,10],[l-63,8],[l,1.25]],10)
  }else{
    const r=fold?78:111
    b.plate(fold?olive:iron,0,12,[[z-24,0],[z,-r],[l-81,-r],[l-21,-.56*r],[l,0],[l-21,.56*r],[l-81,r],[z,r]],3)
    for(const s of sides){
      b.plate(silver,0,14,[[l-81,r*s],[l-21,.56*r*s],[l,0],[l-13,0],[l-37,.53*r*s],[l-99,r*s]],1)
      b.plate(fold?iron:olive,0,21,[[z,r*s],[l-87,r*s],[l-81,(r-12)*s],[z+21,(r-12)*s]],2)
    }
    b.turn(fold?silver:iron,0,0,[[z-4,23],[z+22,20],[l-50,5]],12)
    if(fold){
      stud(b,31,z-29,0,19,iron)
      for(let i=0;i<6;i++)band(b,black,z-76+6*i,27,5)
    }
  }
}
function sports(b,{n,length:l}){
  if(n===122){
    b.turn(maple,0,0,[[-94,22],[-90,27,.71],[-82,27],[-72,16],[-42,14],[175,14],[369,21],[563,34],[681,37],[l-22,37],[l-6,32,.53],[l,21]],24)
    wrap(b,-69,21,15)
    band(b,red,659,38,15);band(b,blue,688,38,6)
    for(const s of sides)b.plate(wood,s*32,2,[[527,0],[571,16],[621,0],[571,-16]],.8)
  }else if(n===123){
    shaft(b,ash,258,15)
    wrap(b,-65,23,17,blue)
    b.loft(maple,[[179,-22,22,14],[248,-49,49,22],[l-21,-54,54,24],[l,-47,47,19]])
    for(const s of sides){
      b.plate(blue,22*s,4,[[248,-42],[379,-42],[481,39],[255,39]],1)
      b.plate(orange,24*s,3,[[401,-42],[429,-42],[521,39],[493,39]],1)
    }
    b.block(black,0,0,l-2,36,96,8,3)
  }else if(n===142){
    shaft(b,silver,l-23,9)
    wrap(b,-68,22,15)
    b.plate(iron,0,41,[[l-55,0],[l-46,12],[l-23,6],[l,-84],[l-16,-119],[l-42,-117],[l-56,-99]],4)
    b.turn(iron,0,0,[[l-95,10],[l-76,13],[l-43,14]],16)
    for(let i=0;i<7;i++)b.block(silver,0,-47-i*9,l-56,34,2,2,.47)
  }else if(n===143){
    b.block(blue,0,0,517,22,34,1234,3)
    for(let i=0;i<11;i++)b.block(tape,0,0,-82+i*15,25,37,14,1)
    for(let i=0;i<7;i++)b.block(tape,0,0,177+i*15,25,37,14,1)
    b.plate(wood,0,23,[[1103,-17],[1124,17],[1166,0],[l,-296],[l-18,-326],[l-67,-326]],2)
    for(let i=0;i<10;i++){
      const z=1148+6*i
      b.plate(tape,0,26,[[z,-110-i*18],[z+61,-110-i*18],[z+66,-126-i*18],[z+6,-126-i*18]],1)
    }
    for(let i=0;i<4;i++)b.block(i%2?red:ivory,0,0,901+i*25,23,35,16)
  }else{
    b.turn(wood,0,0,[[-212,15],[117,14],[345,12],[455,11]],18)
    b.turn(maple,0,0,[[436,11],[l-16,6.8]],16)
    band(b,black,-216,16,14);band(b,brass,432,12)
    wrap(b,-131,24,15,grip)
    for(const s of sides)b.plate(ivory,12*s,2,[[153,0],[281,8],[393,0],[281,-8]],.6)
    band(b,ivory,l-17,7.2,14);band(b,blue,l-4,7.4,5)
  }
}
function sticks(b,{n,length:l}){
  if(n===132){
    shaft(b,black,144,16)
    wrap(b,-69,18,17)
    b.tube(iron,0,0,134,352,12)
    b.tube(silver,0,0,344,l-6,9)
    band(b,silver,133,17,14);band(b,iron,326,14,24);band(b,iron,l-13,15,14)
  }else if(n===133){
    shaft(b,black,l,19,-153)
    b.tube(black,33,0,-8,137,17,18,1)
    b.tube(iron,33,0,114,131,24,16,1)
    for(let i=0;i<8;i++)b.tube(grip,33,0,27+i*9,32+i*9,19,18,1)
  }else if(n===136){
    shaft(b,black,l-32,19)
    wrap(b,-67,15,21)
    b.block(grip,0,0,186,51,53,138,4)
    stud(b,27,186,0,10,light)
    for(let i=0;i<9;i++)band(b,i%2?iron:light,294+i*22,21,9)
    band(b,silver,l-63,24,28)
    for(const y of [-14,14])b.tube(brass,0,y,l-39,l,5,12)
  }else{
    b.turn(black,0,0,[[-95,16],[-86,22],[-61,18],[86,18],[91,29],[104,29],[110,16],[l-23,19],[l-8,15],[l,6]],18)
    wrap(b,-67,15,19)
    band(b,silver,107,20);band(b,iron,l-42,20)
  }
}
function fists(b,{n}){
  if(n===134){
    for(let i=-1.5;i<2;i++){
      const z=42-2.7*i*i
      b.ring(brass,i*26,z,-10,10,16,5.5,22,0)
      b.plate(brass,0,17,[[z+11,i*26-10],[z+19,i*26-5],[z+19,i*26+5],[z+11,i*26+10]],1.5)
    }
    b.plate(brass,0,20,[[-22,-31],[-14,-46],[-7,-41],[-8,-23],[-2,0],[-8,23],[-7,41],[-14,46],[-22,31],[-16,0]],2)
    for(const s of sides)b.plate(brass,0,19,[[-12,36*s],[13,25*s],[27,34*s],[28,50*s],[7,37*s],[-6,42*s]],2)
  }else{
    b.loft(grip,[[-59,-26,24,45],[-29,-37,36,54],[32,-37,36,54],[56,-24,21,46]])
    b.block(tape,0,0,-47,104,65,23,6)
    for(let i=-1.5;i<2;i++){
      b.turn(iron,i*25,3,[[42,14],[55,14],[67,10,.72],[70,5]],12)
      b.block(black,i*25,31,24,21,19,57,4)
    }
    b.block(iron,0,34,-45,41,6,23,2)
    b.block(red,0,38,-45,24,3,5)
  }
}
function motor(b,{n,length:l,grip:rail}){
  const saw=n===145,color=saw?orange:green
  b.block(black,0,0,-28,41,39,153,5)
  b.plate(iron,0,39,[[-101,1],[-96,-77],[94,-85],[95,-65],[-72,-55],[-79,1]],3)
  b.block(red,0,-14,33,28,23,39,4)
  b.loft(color,[[55,-42,37,50],[92,-88,72,84],[216,-101,83,93],[299,-97,78,81],[332,-73,49,65]])
  b.block(black,0,-87,207,164,39,232,5)
  b.block(color,0,75,153,128,43,122,5)
  for(const s of sides){
    b.block(iron,s*93,0,189,13,113,163,4)
    for(let i=0;i<7;i++)b.block(black,s*101,31-11*i,181,4,6,94,1)
    for(const z of [111,264])stud(b,103,z,-38,6,silver)
    b.block(black,s*107,43,rail,27,177,26,5)
    b.plate(black,s*73,16,[[246,53],[283,132],[295,133],[284,36]],3)
  }
  b.tube(grip,126,rail,-118,118,15,18,0)
  for(const x of [-102,-56,56,102])b.tube(iron,126,rail,x-3,x+3,17,16,0)
  for(let i=0;i<5;i++)b.block(black,0,88,101+17*i,77,19,8,1)
  b.block(black,0,122,291,162,37,17,3)
  b.tube(black,132,0,94,113,27,14,1)
  b.block(ivory,0,21,329,156,36,9,2)
  if(saw){
    b.plate(silver,0,21,[[302,-69],[l-55,-69],[l-21,-57],[l,-24],[l,8],[l-22,36],[l-54,45],[302,45]],3)
    for(const s of sides){
      b.part=0
      b.plate(iron,s*11,2,[[391,-28],[671,-28],[722,-4],[416,-4]],.5)
      b.tube(iron,-12,740,11*s-1,11*s+1,33,18,0)
      b.tube(silver,-12,740,12*s-1,12*s+1,27,18,0)
      b.tube(iron,-12,740,13*s-1,13*s+1,7,10,0)
      b.part=s>0?11:12
      b.block(iron,0,-12+s*57,534,23,12,424,2)
      for(let i=0;i<17;i++){
        const z=346+24*i,a=-12+s*59
        b.plate(i%3?iron:silver,s*3,21,[[z-8,a],[z-6,a+s*10],[z+9,a+s*13],[z+4,a]],1)
      }
    }
  }else{
    b.block(iron,0,-12,569,21,33,552,2)
    for(const s of sides){
      b.part=s>0?11:12
      for(let i=0;i<16;i++){
        const z=329+i*32
        b.plate(s>0?silver:edge,s*4,9,[[z,-12],[z+1,-12+s*65],[z+9,-12+s*62],[z+23,-12]],1.8)
      }
    }
  }
  b.part=0
}
function salvage(b,{n,length:l}){
  if(n===124){
    b.turn(red,0,0,[[-71,15],[l-68,15]],8)
    b.plate(red,0,30,[[l-89,15],[l-33,15],[l,-16],[l,-83],[l-23,-84],[l-32,-33],[l-49,-14],[l-89,-14]],2.3)
    for(const s of sides)b.plate(silver,s*9,13,[[l-27,-66],[l,-68],[l-28,-129],[l-43,-126]],1)
    b.plate(silver,0,31,[[-65,12],[-115,3],[-129,-18],[-75,-11],[-65,-12]],2)
    for(const z of [-61,-55,l-116,l-110])b.tube(iron,0,0,z,z+2,15.5,8)
    for(const s of sides)b.plate(ivory,s*14,1,[[228,-5],[288,-5],[299,6],[239,6]],.4)
  }else if(n===130){
    b.ring(iron,0,0,-106,l,18,4)
    for(const z of [-76,l-33]){
      b.ring(silver,0,0,z,z+26,24,8,8)
      for(let i=0;i<5;i++)b.ring(iron,0,0,z+3+i*4,z+5+i*4,25,3,18)
    }
    wrap(b,-43,11,19)
  }else if(n===140){
    b.turn([0xbf7028,f.polymer],0,0,[[-77,8],[-66,17],[-51,20],[38,20],[51,12],[59,18],[66,18],[68,9]],12)
    b.tube(silver,0,0,59,l-16,5,12)
    b.loft(silver,[[l-21,-4,4,4],[l,-2,2,7,.6]])
    for(const y of [-17,17])b.block(black,0,y,-5,8,7,77,2)
    for(const x of [-17,17])b.block(black,x,0,-5,7,8,77,2)
    b.tube(iron,0,0,59,73,9,14)
    b.tube(brass,0,0,68,72,10,14)
  }else if(n===141){
    b.tube(iron,0,0,-78,l-13,13,12)
    b.tube(iron,l-13,0,-17,105,13,12,1)
    b.ring(silver,l-13,0,83,129,22,9,6,1)
    band(b,silver,l-41,16,17)
    b.loft(silver,[[-141,-3,3,13,1],[-77,-12,12,12]])
  }else if(n===147){
    const glass=[0x276042,f.polymer]
    b.turn(glass,0,0,[[-68,14],[-61,16],[-48,13],[12,16],[51,32],[67,34],[143,34]],28,2,false)
    band(b,green,-62,17)
    b.tube(black,0,0,-68,-65,12,18)
    b.tube(ivory,0,0,71,131,35,20)
    b.tube(red,0,0,83,98,36,20)
    // Close the thickness of each broken shard around the open rim.
    const at=(i,z,r)=>[r*Math.cos(i*Math.PI/14),r*Math.sin(i*Math.PI/14),z]
    const rim=i=>i%2?l-((i-1)*19%63):151+((i%28)*17%32)
    for(let i=0;i<28;i++){
      const a=at(i,rim(i),34),d=at(i+1,rim(i+1),34)
      const c=at(i,rim(i),31),e=at(i+1,rim(i+1),31)
      b.quad(at(i,143,34),at(i+1,143,34),d,a,glass)
      b.quad(at(i+1,130,31),at(i,130,31),c,e,green)
      b.quad(a,d,e,c,[0x9fc7a5,f.polymer],.83)
    }
  }else if(n===148){
    b.part=13
    for(let i=0;i<34;i++){
      const z=-43+22*i
      for(const s of sides){
        const x=s*(i%2?6:9)
        b.plate(i%2?iron:silver,x,3,[[z-5,-6],[z+25,-6],[z+29,-1],[z+26,6],[z-4,6],[z-7,1]],.63)
      }
      b.tube(iron,0,z,-11,11,4,9,0)
      b.tube(silver,0,z,-12,12,2,8,0)
    }
    b.part=0
  }else if(n===149){
    shaft(b,grip,231,17)
    b.block(iron,0,0,195,41,13,92,3)
    b.turn(iron,322,0,[[-23,104],[-18,121,.51],[17,140],[31,141,.73],[31,134],[18,133],[-12,116],[-13,3]],36,1)
    b.ring(silver,322,0,27,32,141,6,36,1)
    b.tube(brass,204,0,-28,14,7,16,1)
    b.tube(black,322,0,-24,-19,98,32,1)
    b.ring(iron,322,0,-24,-21,93,4,32,1)
    b.ring(silver,322,0,-24,-21,68,3,32,1)
    b.ring(iron,0,-75,-9,9,22,6,20,0)
  }else{
    b.tube(black,0,0,-85,96,18)
    b.plate(iron,0,25,[[-79,37],[1,24],[59,19],[96,4],[96,-29],[47,-4],[-79,21]],2)
    b.tube(brass,0,0,52,139,34)
    b.tube(silver,62,49,-16,16,31,24,0);stud(b,18,49,62,24,ivory)
    b.ring(brass,0,18,-26,-21,21,4,18,0)
    b.tube(silver,0,18,-24,24,4,12,0)
    for(const s of sides){
      const x=s*19.2
      b.plate(red,x,.8,[[47,61],[64,75],[51,59]],0)
      b.tube(iron,62,49,x-1,x+1,3,10,0)
      for(let j=-3;j<=3;j++){
        const y=62+18*Math.cos(j*.6),z=49+18*Math.sin(j*.6)
        b.tube(Math.abs(j)<2?green:red,y,z,x-.5,x+.5,2.8,10,0)
      }
    }
    b.turn(red,0,0,[[101,29],[117,62],[147,82],[173,85],[l-31,85],[l-11,73],[l,57]],28)
    band(b,black,172,87,14);band(b,black,238,87,14)
    b.block(grip,0,83,211,34,10,77,2)
    for(let j=0;j<7;j++)b.block(black,0,88,181+j*10,29,3,5,.9)
    b.tube(ivory,0,0,270,433,86,28)
    for(let i=0;i<5;i++)b.tube(i?black:red,0,0,294+23*i,301+23*i,87,26)
    b.tube(black,0,-99,51,440,16,16)
    b.tube(black,58,0,-108,-6,16,16,1)
    b.turn(black,0,-99,[[379,17],[449,29],[472,29]],18)
    band(b,black,l-42,87,24)
  }
}
export function meleeMesh(id){
  const b=new Forge(),style=blades[id],n=style.n
  if(n<=115)knives(b,style)
  else if(n<=121)axes(b,style)
  else if(n>=125&&n<=127)hammers(b,style)
  else if(n===128||n===129)wrenches(b,style)
  else if(n===122||n===123||n>=142&&n<=144)sports(b,style)
  else if(n===137||n===138||n===139)fieldTools(b,style)
  else if(n>=131&&n<=133||n===136)sticks(b,style)
  else if(n===134||n===135)fists(b,style)
  else if(n===145||n===146)motor(b,style)
  else salvage(b,style)
  return b.geometry()
}
