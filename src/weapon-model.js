import {Forge,bone,finish as f} from './weapon-mesh.js'
import {weaponFit} from './weapon-design.js'
import {guns} from './field-kit.js'

// Paint is in the same display space as the survivor. A matching swatch
// can appear on both steel and wood, but reflects light quite differently.
const steel=[0x52585c,f.steel],dark=[0x242930,f.steel],black=[0x101217,f.rubber]
const edge=[0x939590,f.steel],gold=[0xc19b58,f.brass],rubber=[0x292a29,f.rubber]
const glow=[0xc8f3b0,f.tritium],cream=[0xdccaa0,f.paint],red=[0xbc422b,f.paint]
const cases=[0x41494c,0x685f47,0x303c46,0x848780,0x484f39,0x644337,0x303337,0x52595a,0x665a46,0x303c3e]
const timber=[0x744126,0x914427,0x533123,0xa16334,0x764323,0x62301e,0x513829,0x77482c,0x905231,0x613022]
const inlay=[0xb99048,0xa24431,0xb4bfc4,0xc0995e,0xe7bd64,0xd5ccac,0xc57035,0x548583,0xd19452,0xcfc29c]
function palette(id,d){
  const i=d.number
  if(i){
    const timbered=[5,14,15,18,19,21,22,26,42,43,44,46,68,76,77,78,81,84,85,86,87,93,95,98,176,182].includes(i)
    const stainless=[8,20,21,23,24,26].includes(i),sand=[10,50,61,69,71,75,82,83].includes(i)
    const green=[51,55,72,79,80,94,99,176,177,178,179,180,181].includes(i)
    const body=[stainless?0x898987:sand?0x907958:green?0x585e43:[0x353a40,0x41454a,0x343438,0x43494b,0x2b3034][i%5],green||sand?f.paint:f.steel]
    const stock=timbered?[timber[i%10],f.wood]:[green?0x55563a:sand?0x70634b:0x303235,f.polymer]
    return {stock,body,panel:[timbered?0x5d351f:0x27282a,f.grip],accent:timbered?gold:edge}
  }
  const v=d.variant,k=(v+d.family.length)%10
  const wood=d.traditional||d.family==='revolver'||id==='falcon'||id==='courier'||[1,3,8].includes(v)&&!d.tube
  const body=[({burst:0x285659,comet:0x636243,courier:0x374456,falcon:0x424243})[id]??(d.legacy?0x47494a:cases[v]),d.tube||id==='burst'||[1,4,8].includes(v)?f.paint:f.steel]
  const stock=wood?[id==='falcon'?0x89351f:timber[k],f.wood]:[d.tube?0x59442a:cases[(k+4)%10],d.tube?f.canvas:f.polymer]
  return {stock,body,panel:[wood?timber[(k+2)%10]:0x343437,f.grip],accent:d.legacy?gold:[inlay[v],f.brass]}
}
function pin(b,x,y,z,r,mat=steel){
  for(const s of [-1,1]){
    const a=s*x
    b.tube(dark,y,z,a-1.1,a+1.1,r+.72,10,0)
    b.tube(mat,y,z,a-1.42,a+1.42,r,10,0)
    b.tube(black,y,z,a-1.61,a+1.61,r*.47,6,0)
  }
}
function badge(b,d,r,z,y){
  const {accent}=d
  for(const s of [-1,1]){
    const x=s*(r+.5)
    b.plate(dark,x,1.4,[[z-14,y],[z,y+10],[z+14,y],[z,y-10]],.3)
    b.plate(accent,x+s*.72,.9,[[z-12,y],[z,y+8],[z+12,y],[z,y-8]],.22)
    const tab=(d.variant%3)*2
    b.plate(d.body,x+s*1.25,.6,[[z-7,y],[z-tab,y+5],[z+7,y],[z+tab,y-5]],0)
    b.block(cream,x+s*1.7,y,z,1,2,3+tab,.24)
  }
}
function grip(b,d){
  const {variant:v,stock,panel,short}=d
  const heel=short?-75:-91,z=-19-(v%4)*4
  b.plate(stock,0,35,[[-39,33],[14,33],[12,6],[z+24,heel+16],[z+25,heel+3],[z+19,heel-2],[z-20,heel-2],[z-26,heel+5],[-38,0],[-45,17]],3)
  for(const s of [-1,1]){
    b.plate(panel,s*17,4.4,[[-31,20],[4,18],[z+17,heel+11],[z-17,heel+11]],1.1)
    if(!short)for(let i=0;i<4;i++)b.plate(dark,s*19.4,1,[[z-16,heel+19+5*i],[z+14,heel+18+5*i],[z+14,heel+20+5*i],[z-16,heel+21+5*i]],0)
  }
  pin(b,19.5,-1,-14,3.6,d.accent);pin(b,19.5,heel+21,z,3)
  b.plate(rubber,0,37,[[z-26,heel+5],[z+24,heel+5],[z+27,heel-4],[z-23,heel-5]],1.6)
}
function guard(b,d){
  const lever=d.action==='lever'
  if(lever)b.part=bone.lever
  const lower=lever?-49:-23
  b.plate(steel,0,12,[[4,9],[10,-12],[21,lower+5],[47,lower+5],[55,lower+12],[56,22],[64,22],[62,lower+9],[51,lower],[16,lower],[3,lower+10],[-4,7]],1.1)
  if(lever){
    b.plate(steel,0,12,[[8,-22],[-14,-47],[-59,-54],[-101,-37],[-118,-17],[-109,-20],[-94,-34],[-59,-46],[-18,-39],[1,-19]],1)
  }
  b.part=bone.body
  b.plate(d.variant%3?edge:gold,0,7,[[21,24],[37,24],[30,5],[31,-4],[39,-10],[31,-9],[24,-4],[23,3]],.7)
}
// Family-specific silhouettes. The curved comb and the open toe read
// particularly clearly as the gun is turned over during a reload.
function carbineStock(b,d){
  const h=-d.heel,m=d.stock
  b.turn(steel,0,59,[[h+16,16],[-118,16],[-114,19,.6],[-103,19],[-97,17,.5],[-70,17]],22)
  for(let j=0;j<4;j++)b.tube(dark,0,59,-115+4*j,-113+4*j,19.3,18)
  b.loft(m,[[h+10,26,76,22,6],[h+31,20,79,24,8],[h+117,24,78,22,8],[h+128,33,74,18,6]])
  b.plate(m,0,37,[[h+6,-48],[h+40,-40],[h+59,8],[h+118,19],[h+125,45],[h+7,57]],4)
  b.plate(dark,0,29,[[h+27,-48],[h+99,4],[h+105,21],[h+90,18],[h+32,-28]],2)
  for(const s of [-1,1]){
    b.plate(dark,20*s,4,[[h+22,28],[h+44,12],[h+101,23],[h+114,37],[h+47,37]],.9)
    b.block(black,s*23,49,h+31,4,26,9,1.1)
    b.block(steel,s*22,49,h+32,3,21,3,.5)
  }
  pin(b,21,1,h+32,6)
  b.block(rubber,0,15,h+5,46,128,13,4)
  for(let j=0;j<12;j++)b.block(black,0,-37+9*j,h-2,40,2,3,.4)
}
function stock(b,d){
  if([48,49,50,58,61,64,69,70,71,83].includes(d.number))return carbineStock(b,d)
  const {heel:h,variant:v,stock:m,traditional,body,family}=d
  const wire=family==='smg'||family==='machinepistol'||d.number===29||!traditional&&[0,4,7].includes(v)&&!d.legacy
  const solid=[42,43,44,47,53,56,66,67,77,98].includes(d.number)
  const modern=!traditional&&!wire&&!solid&&family!=='bullpup'&&family!=='pdw'
  const rear=-h,neck=traditional?-5:-56
  if(wire&&!solid){
    for(const x of [-15,15]){
      b.tube(steel,x,49,rear+8,-47,5.5,12)
      b.plate(body,x,9,[[rear+8,-32],[rear+12,-18],[-72,39],[-67,49],[rear+32,7]],1.8)
    }
    b.block(rubber,0,49,rear+66,42,25,105,3.5)
    b.block(body,0,10,rear+8,41,92,14,2)
  }else if(modern&&v%2===0&&!d.legacy){
    b.turn(steel,0,49,[[rear+30,16],[-99,16],[-94,19,.4],[-78,19]])
    b.loft(m,[[rear+9,-47,73,24],[rear+55,-40,73,26],[rear+118,11,73,24],[rear+134,30,60,19]])
    b.block(rubber,0,72,rear+72,44,10,107,2)
    for(let i=0;i<3;i++)pin(b,25,38,rear+35+29*i,5)
  }else if(family==='bullpup'||family==='pdw'||[74,82,92].includes(d.number)){
    b.loft(m,[[rear+7,-33,79,25],[rear+43,-22,87,27],[-78,13,87,26],[-51,15,81,23]])
    b.loft(rubber,[[rear+15,68,82,24],[rear+32,65,92,28],[-92,75,92,27],[-65,72,81,23]])
    for(let i=0;i<5;i++)pin(b,26,43,rear+40+i*19,3)
  }else{
    const rise=traditional?39:65,low=traditional?-91:-62
    b.loft(m,[[rear+8,low,rise-5,25,8],[rear+41,low+6,rise+2,27,10],[-175,-37,rise+1,26,9],[-115,-25,rise-4,22,7],[-80,-24,rise-13,18,7],[neck,-14,rise+5,22,6]])
    for(const s of [-1,1])b.plate(m,s*24,7,[[rear+22,rise-8],[-166,rise-8],[-193,4],[rear+32,low+31]],2)
    if(d.id==='grouse'||v===8)for(const a of [62,82])b.loft(cream,[[rear+a,low+9,rise+3,28,10],[rear+a+6,low+12,rise+3,28,10]])
    pin(b,26,4,rear+44,4,d.accent)
    b.block(steel,0,-17,-86,39,9,23,1)
  }
  const bottom=solid?-62:wire?-42:traditional?-90:modern?-56:-37,top=solid?65:wire?58:traditional?37:modern?68:83
  b.loft(rubber,[[rear,bottom+3,top-4,22,7],[rear+4,bottom,top,26,8],[rear+12,bottom,top,26,8],[rear+15,bottom+3,top-2,24,8]])
  for(let i=bottom+10;i<top-6;i+=9)b.block(black,0,i,rear,40,2,2,.3)
  for(const y of [bottom+17,top-15])b.tube(dark,0,y,rear-1.4,rear+2,5,10)
}
function magazine(b,d){
  const {variant:v,family,feed,short}=d
  const z=feed[2]*1000,y=feed[1]*1000,h=short?-85:Math.min(-55,y-23-1.15*d.size)
  const curve=[42,43,44,45,46,53,98].includes(d.number)
  const drift=curve?58:short?-6:d.number===28?31:[48,49,50,70].includes(d.number)?12:[0,3,6,9].includes(v)?25:family==='smg'?-12:6
  const w=short?17:family==='smg'?22:31
  b.part=bone.mag
  if(d.number===30){
    b.loft([0x745838,f.polymer],[[-162,78,97,24],[-85,78,103,26],[158,78,103,26],[176,78,93,22]])
    for(let i=0;i<22;i++)b.tube(gold,94,-99+11*i,-26,26,3.4,8,0)
  }else if(d.number===37){
    b.turn(dark,0,1,[[61,27],[69,30,.6],[352,30],[361,26,.6]],22)
    for(let j=72;j<350;j+=14)b.tube(steel,0,1,j,j+3,30.5,18)
  }else if(d.number===91){
    b.block(dark,0,1,z,43,56,50,4)
    b.turn(steel,0,-71,[[z-42,60],[z-37,66,.6],[z+25,66],[z+31,61,.6]],28)
    for(const a of [z-43,z+32]){
      b.tube(dark,0,-71,a-1,a+1,54,28)
      for(const r of [21,41])b.ring(steel,0,-71,a-2.3,a+2.3,r,3)
    }
  }else if(family==='support'&&d.number!==98){
    b.block(d.stock,17,-56,z,93,143,115,4)
    for(let j=0;j<4;j++)b.block(dark,17,-101+j*29,z,97,7,119,1)
  }else{
    const m=short||curve&&d.number!==44?dark:v===3?d.stock:steel
    const width=short?27:34
    const profile=(a,b,bottom,top)=>{
      const rows=[[a,top],[b,top]]
      const x=t=>drift*t*t*(curve?1.04:.94)
      for(let j=0;j<6;j++)rows.push([b+x(j/5),bottom*j/5])
      for(let j=5;j>=0;j--)rows.push([a+x(j/5),(bottom-(curve?18:4))*j/5])
      return rows
    }
    b.plate(m,0,width,profile(z-w,z+w,h,30),1.9)
    if(!short)for(const s of [-1,1])for(const off of [-w*.61,0,w*.61]){
      const a=z+off
      b.plate(curve?steel:dark,s*width/2,2.2,profile(a-3,a+3,h+12,5),.7)
    }
    const foot=z+drift
    if(curve)b.plate(rubber,0,width+4,[[foot-w-7,h-13],[foot+w-5,h+6],[foot+w+6,h-3],[foot-w,h-23]],1.7)
    else b.block(rubber,0,h-2,foot,width+4,9,w*2+6,1.7)
    // The follower and lips become visible only once the magazine is out.
    b.block(black,0,30,z,width-3,4,w*2-3,1)
    for(const s of [-1,1])b.block(steel,s*(width*.36),32,z-4,5,8,w*1.36,1.1)
    b.turn(gold,0,33,[[z-w+4,4],[z-w+6,6],[z+5,6],[z+10,4],[z+w-4,1.7]],12)
    if(v===2||v===6)b.block(d.accent,0,h+12,z+drift*.79,width+3,6,w*2+4,1)
  }
  b.part=bone.body
}
function muzzle(b,d,start,r=12){
  const {nose:z,axis:y,variant:v}=d
  const can=[60,78].includes(d.number)
  const end=can?24:v===4?14:17
  const len=Math.min(z-start-13,can?218:v===4?16:43+v*2)
  const a=z-len
  b.turn(steel,0,y,[[start,r+2],[start+7,r+2],[start+10,r,.55],[a,r],[a+1,r+1,.4]],20)
  b.turn(dark,0,y,[[a-1,r+1],[a+2,end,.85],[z-4,end],[z-2,end-.5,.63],[z,end-2,.86],[z,9,.35],[z-8,9]],22,2,false)
  b.tube(black,0,y,z-10,z-7,9.3)
  for(const u of can?[7,11,15,len-9]:[5])b.tube(steel,0,y,a+u,a+u+2,end+.4,22)
  if(!can&&len>27)for(let i=0;i<3;i++)for(const s of [-1,1])b.block(black,s*(end-.6),y,z-10-i*7,2,10,4,.45)
}
// The frame and grip scales stay in the hand while the cylinder or slide moves.
function revolverFrame(b,d){
  const {number:i,nose:z,axis:y,body,stock}=d
  const angular=i===25||i===27,ported=i===21||i===24
  const trim=i===24?red:i===21?gold:steel
  const rear=angular?101:95
  if(angular||i===23){
    b.loft(body,[[82,16,76,18,5],[rear,12,77,21,6],[z-14,i===25?16:27,77,20,6],[z-2,34,73,15,4]])
    for(const s of [-1,1]){
      b.plate(dark,20*s,1.5,[[rear,42],[rear+8,66],[z-25,66],[z-17,55],[z-25,42]],.48)
      const count=i===25?3:i===27?6:5
      for(let j=0;j<count;j++){
        const a=rear+12+j*(z-rear-34)/count
        b.plate(steel,21*s,1.6,[[a,45],[a+7,45],[a+11,63],[a+4,63]],.4)
      }
      b.block(i===25?gold:edge,s*19.9,35,(z+rear-15)/2,1.4,2,z-rear-34,.23)
    }
    b.ring(steel,0,y,z-9,z+.6,16,4,20)
  }else if(ported){
    b.loft(body,[[85,23,56,16],[z-18,22,48,13],[z-3,27,49,11]])
    for(const s of [-1,1]){
      b.block(steel,s*13,36,(z+82)/2,2,8,z-119,.6)
      for(let j=0;j<(i===24?6:4);j++)b.block(black,s*6,73,z-20-j*17,1.9,6,11,.44)
    }
    if(i===24)for(let j=0;j<4;j++)b.tube(black,z-10-8*j,0,75,77.6,2.6,10,1)
  }else{
    b.turn(steel,0,31,[[84,10],[102,10],[106,6,.7],[z-32,6],[z-30,5,.7]],16)
    b.block(body,0,41,z-43,17,23,22,3)
    if(i===26)b.block(body,0,71,121,26,13,72,2)
  }
  // A narrow bridge beneath the rear sight leaves its notch clear.
  b.loft(body,[[-51,48,60,12],[-35,47,75,16],[-17,44,77,17],[14,43,77,17]])
  b.block(dark,0,76,-20,27,6,33,1)
  for(const s of [-1,1]){
    b.plate(stock,s*16,9,[[-32,17],[2,10],[-4,-13],[-1,-42],[6,-72],[-3,-80],[-47,-79],[-53,-70],[-36,-26]],2)
    b.plate(d.panel,s*20,2.6,[[-27,4],[-7,-1],[-10,-28],[-4,-67],[-44,-67],[-31,-24]],.8)
    b.tube(trim,-12,-19,s*22-1,s*22+1,6.8,18,0)
    b.tube(dark,-12,-19,s*23-1,s*23+1,4,8,0)
    b.plate(body,s*16,5,[[-49,33],[-34,53],[-2,57],[4,24],[-22,8],[-36,12]],1.6)
    b.tube(steel,s*11.2,67,-42,-31,3.5,12)
    b.tube(black,s*11.2,67,-43,-41,1.8,6)
  }
  b.plate(dark,20,6,[[-33,34],[-24,46],[-8,47],[-6,36],[-12,31]],1)
  for(let j=0;j<5;j++)b.block(edge,23,39,-24+j*3,1.2,9,1,.2)
  pin(b,20,-57,-25,3.2,trim)
  pin(b,18.5,23,-23,3)
}
function sidearm(b,d){
  const {family,variant:v,top,body,axis:y,nose,heel}=d
  const wheel=family==='revolver',machine=family==='machinepistol',i=d.number
  const square=i>=1&&i<=4,open=i===6||i===7,round=[5,11,14,15,18,19].includes(i)
  grip(b,d);guard(b,d)
  b.plate(body,0,32,[[-heel,36],[-heel+8,57],[9,47],[82,45],[84,19],[72,14],[9,14],[3,1],[-30,4],[-36,24]],3)
  if(wheel){
    revolverFrame(b,d)
    b.plate(body,0,33,[[0,22],[9,76],[81,76],[94,52],[88,16],[73,11],[5,12]],2)
    b.part=bone.cylinder
    b.turn([21,23,26].includes(i)?body:steel,0,46,[[6,24],[10,28,.64],[68,28],[72,25,.75]],28)
    b.tube(dark,0,46,12,16,28.6,28)
    b.tube(edge,0,46,66,67.4,28.2,28)
    b.turn(steel,0,46,[[-1,6],[2,9],[7,10]],12)
    for(let i=0;i<d.size;i++){
      const a=Math.PI*2*i/d.size,x=Math.cos(a),t=Math.sin(a)
      b.tube(dark,x*24.5,46+t*24.5,27,65,4.7,10)
      b.tube(black,x*26,46+t*26,18,23,2.7,8)
      b.tube(edge,x*16,46+t*16,2.9,4.7,3.7,14)
      b.tube(gold,x*16,46+t*16,4,7,5.5,12)
      b.tube(dark,x*16,46+t*16,2.6,4,2,8)
    }
    b.part=bone.body
    b.block(body,0,top-5,45,29,10,102,2)
    b.turn(body,0,y,[[80,19],[91,19],[96,14,.7],[nose-3,14],[nose,12,.8]],v%2?20:8)
    b.tube(black,0,y,nose-1,nose+.35,7,18)
    b.block(steel,0,39,v%2?118:(nose+81)/2,20,16,v%2?72:nose-87,2)
    b.block(body,0,73,(nose+80)/2,12,8,nose-80,1)
    b.part=bone.hammer
    b.plate(steel,0,11,[[-38,48],[-19,60],[-27,76],[-49,84],[-50,79],[-36,71]],1)
  }else{
    const front=nose-(d.number===20?107:d.number===17?27:7)
    b.part=bone.slide
    if(open){
      b.loft(body,[[-heel,37,top-6,13],[-heel+6,34,top,17],[18,34,top,17],[29,34,top-16,17],[front-19,34,top-16,17],[front-14,34,top,17],[front,37,top-3,15]])
      b.tube(edge,0,y+4,22,front-10,14.6,22)
    }else if(i===20){
      b.turn(body,0,y,[[-heel,15],[-heel+5,19,.8],[-heel+16,19],[-heel+19,16,.8],[front,16]],24)
      for(let j=0;j<5;j++)b.tube(dark,0,y,-heel+5+j*2.5,-heel+6+j*2.5,19.45,20)
    }else{
      const bevel=square?2:round?8:5
      b.loft(square?dark:body,[[-heel,38,top-4,14],[-heel+6,33,top,17,bevel],[front-9,34,top,17,bevel],[front,38,top-(square?2:6),14]])
      if(round)b.tube(body,0,top-13,-heel+3,front-3,13.5,24)
    }
    b.block(dark,0,y,-heel,22,20,2,.42)
    for(const s of [-1,1]){
      for(let j=0;j<6+v%4;j++){
        const z=-heel+10+4.6*j,a=square?0:round?8:5
        b.plate(square?black:dark,s*17,1.6,[[z,38],[z+2,38],[z+a+2,top-7],[z+a,top-7]],.3)
      }
      if(square)b.block(steel,s*12,52,-heel-1,2,17,3,.38)
      if(v%3===1)for(let i=0;i<4;i++)b.block(black,s*17,51,front-9-i*6,1.2,18,2.6,.23)
    }
    b.block(dark,-17,y,41,1.8,16,42,.3)
    b.block(edge,-18,y+2,42,1.4,10,35,.22)
    if(!square&&!open&&i!==20)badge(b,d,17,front-23,y)
    if(square){
      b.block(black,0,top,37,23,1.2,42,.32)
      b.block(steel,0,top+.6,36,21,1,37,.23)
      b.block(edge,0,top+1,21,17,1,2,.2)
      if(i===2)b.tube(steel,61,-23,16,22,6,15,0)
    }else if(round||open||i===9||i===8){
      b.plate(steel,0,10,[[-heel+6,34],[-heel-10,40],[-heel-20,58],[-heel-11,61],[-heel+3,51]],1)
      b.ring(dark,57,-heel-15,-6,6,7,3,16,0)
      for(let j=0;j<4;j++)b.block(edge,0,54+j*2.4,-heel-22,10,1,2,.2)
    }
    b.part=bone.body
    if(square){
      b.plate(d.stock,0,24,[[6,7],[21,6],[15,-15],[9,-24],[9,-47],[1,-71],[-7,-73]],2)
      b.block(rubber,0,-1,59,15,35,11,2)
      for(let j=0;j<5;j++)b.block(black,0,8-j*5,65,12,2,2,.3)
    }else if(round||open){
      b.plate(body,0,24,[[-heel-17,35],[-heel+11,23],[-22,8],[-12,34],[-heel+4,40]],2)
      for(const s of [-1,1]){
        b.plate(steel,s*18,5,[[-38,28],[-33,34],[-7,31],[-9,26]],1)
        b.tube(red,24,-31,s*18-1,s*18+1,2.3,12,0)
        b.tube(d.accent,-23,-22,s*20-1,s*20+1,5,12,0)
      }
    }
    b.tube(steel,0,y,front-4,nose,11,20)
    b.tube(black,0,y,nose-.1,nose+.5,7,20)
    b.block(dark,0,27,(front+52)/2,28,17,front-53,2)
    b.block(steel,0,17,front-27,23,6,42,.9)
    magazine(b,d)
    if(machine&&d.number!==2){
      b.plate(d.stock,0,31,[[107,28],[154,28],[144,-60],[110,-66],[104,-59]],3)
      if(d.number===7)b.block(dark,0,-92,-19,34,39,44,1)
    }
  }
  b.part=bone.body
  pin(b,17,27,-14,3.6);pin(b,17,24,7,2.9)
}
function sporting(b,d){
  const {family,variant:v,stock:m,body,axis:y,nose,top}=d
  const pump=d.action==='pump',pair=family==='double',lever=family==='lever'
  stock(b,d);guard(b,d)
  b.loft(body,[[-56,-4,34,18],[-29,-6,top-14,22],[9,5,top,23],[115,7,top,23],[135,11,top-6,21]])
  b.plate(m,0,39,[[-108,25],[-64,23],[-31,13],[14,12],[11,-9],[-24,-35],[-57,-24],[-101,-16]],3)
  for(const s of [-1,1]){
    b.plate(steel,s*23,3,[[8,19],[13,50],[43,62],[97,58],[107,19]],1)
    if(v%3===0)b.plate(d.accent,s*24.6,.9,[[9,19],[104,19],[100,23],[30,22]],.2)
  }
  badge(b,d,25,35,39);pin(b,25,29,89,4);pin(b,23,32,-9,3)
  if(!pair){
    b.block(black,-23,y,77,3,19,73,.6)
    b.part=bone.bolt
    b.block(steel,-24,y,77,3,15,67,.6)
    if(!pump&&!lever){
      b.tube(edge,0,y,-29,97,17,18)
      b.plate(steel,-24,13,[[14,56],[24,58],[34,28],[23,23]],1)
      b.turn(steel,29,29,[[-51,7],[-48,11,.6],[-37,11],[-32,6,.5],[-20,5]],14,0)
    }
    b.part=bone.body
  }
  if(pair){
    pin(b,25,21,118,6,d.accent)
    b.part=bone.hinge
    for(const x of [-12.7,12.7]){
      b.turn(body,x,y,[[128,16],[166,16],[192,13.3,.3],[nose-2,12.7],[nose,12,.75]],22)
      b.tube(black,x,y,nose-1,nose+.3,10.5)
      b.tube(gold,x,y,126,130,11)
    }
    b.block(steel,0,66,(nose+132)/2,10,5,nose-132,1)
    for(let i=145;i<nose-30;i+=31)b.block(steel,0,62,i,8,11,9,.7)
  }else if(lever||family==='pump'){
    b.turn(steel,0,y,[[122,17],[154,17],[159,14,.56],[nose-3,14],[nose,12.6,.71]],lever&&v%2?8:20)
    b.tube(black,0,y,nose-1,nose+.4,11)
    const end=nose-(v%2?106:41)
    b.turn(body,0,22,[[123,13],[end,13],[end+3,14,.5],[end+9,14],[end+11,11,.85]])
    b.block(steel,0,39,end-9,21,43,12,2)
  }else muzzle(b,d,131,11)
  if(d.action==='auto')magazine(b,d)
  const start=pump?d.support[2]*1000-71:132
  const end=pump?start+154:Math.min(nose-101,pair?321+v*5:360+13*v)
  if(pump)b.part=bone.pump
  b.loft(m,[[start,-1,40,20,8],[start+8,-6,44,26,8],[end-16,-4,43,25,8],[end,9,41,19,8]])
  if(pump||v===3||d.id==='warden'){
    for(let i=0;i<12;i++){
      const z=start+11+10.4*i
      const cover=d.id==='warden'?[i===4?0xc8c3a0:0x767055,f.canvas]:d.panel
      b.loft(cover,[[z,-5,44,25,9],[z+1,-8,46,27,10],[z+8,-8,46,27,10],[z+9,-5,44,25,9]])
    }
  }else for(const s of [-1,1])b.plate(d.panel,s*24.5,3,[[start+13,16],[start+30,30],[end-29,30],[end-38,12]],1)
  if(!pump)b.loft(dark,[[end-17,-5,44,26,8],[end-8,-4,43,25,8]])
  b.part=bone.body
}
function controls(b,d,start,end){
  const {number:i,axis:y,stock:m,body,top}=d
  // Scalloped switch, witness marks and an inset latch on the side
  // exposed to the player as the off hand peels away.
  for(const s of [-1,1]){
    b.tube(dark,35,4,s*30-2,s*30+2,6,16,0)
    b.tube(steel,35,4,s*30-2.4,s*30+2.4,4,12,0)
    b.plate(body,32*s,3,[[-16,24],[-11,23],[9,33],[7,40],[1,40]],.7)
    for(const j of [-1,0,1])b.block(j<0?red:cream,s*29,48-j*j*4,4+j*10,1.1,2,4,.25)
    b.block(black,26*s,13,87,4,11,19,1.1)
    for(let j=0;j<4;j++)b.block(steel,28*s,13,81+j*4,1.7,8,1.7,.27)
  }
  if([42,43,44,45,46,53,98].includes(i)){
    b.turn(body,0,74,[[-80,11],[-65,22,.65],[118,22],[135,14,.6]],18)
    b.plate(steel,-29,4,[[-55,41],[-40,51],[87,42],[112,49],[115,41],[99,35],[-44,32]],.9)
    b.block(dark,-33,40,105,10,7,24,1)
    pin(b,31,43,-47,4)
    const front=Math.min(d.nose-36,end+68)
    b.turn(dark,0,y+17,[[end-31,10],[end+13,10],[end+20,8,.72],[front,8]],16)
    b.plate(steel,0,23,[[front-23,y+23],[front-11,y+22],[front+12,y+6],[front+17,y-11],[front,y-11],[front-4,y+6]],1)
    for(const s of [-1,1])for(let j=0;j<3;j++)b.block(black,28*s,51,start+38+39*j,4,11,23,1)
    b.loft(m,[[start+23,62,83,29,9],[start+42,60,89,31,9],[end-31,61,89,30,9],[end-22,60,83,28,9]])
  }else if([47,48,49,50,61,64,69,70,71].includes(i)){
    b.block(dark,0,81,-87,67,11,14,2)
    for(const s of [-1,1]){
      b.plate(body,27*s,4,[[55,29],[72,43],[128,43],[143,33],[143,-4],[65,-10]],1)
      b.block(steel,30*s,-5,103,4,6,84,.88)
      b.block(dark,28*s,y-13,10,6,5,96,.75)
      for(let j=0;j<3;j++)b.tube(steel,s*30,y-13,-33+j*33,-12+j*33,3.3,10)
    }
    const a=i===48||i===47
    for(let j=start+15;j<end-13;j+=a?12:24){
      if(a)b.loft(m,[[j,2,top-6,29,12],[j+3,-3,top-3,31,15],[j+8,-3,top-3,31,15],[j+10,2,top-6,29,12]])
      else for(const s of [-1,1])b.block(steel,30*s,44,j,6,19,9,.9)
    }
    b.tube(dark,0,y,end-8,end+17,17,22)
    if(a){
      b.plate(steel,0,13,[[end-20,y+6],[end+5,top+9],[end+13,top+9],[end+17,y+1],[end+10,y],[end+6,top-1],[end-11,y]],1)
      b.block(dark,0,top+8,end+8,20,7,16,1)
    }
  }else if([28,36,38,39,40,41].includes(i)){
    b.turn(dark,0,y-1,[[-82,18],[-56,28,.6],[112,28],[133,21,.4],[end,21]],24)
    b.plate(m,0,58,[[start,-3],[end-1,21],[end+6,63],[start+5,53]],3)
    b.tube(steel,0,y+11,end-15,end+11,17,20)
    b.tube(steel,y+9,start+42,-48,-14,6,16,0)
    b.tube(black,y+9,start+42,-48,-34,9,14,0)
    b.block(dark,0,top+3,-42,36,12,39,1.3)
  }else if(i===51||i===54||i===55){
    b.plate(m,0,39,[[176,27],[225,21],[212,-75],[203,-90],[180,-89],[173,-75]],3)
    for(let j=0;j<6;j++)b.block(d.panel,0,-12-j*11,196-j*.5,41,6,36,1.4)
    b.tube(steel,0,y,end-1,end+28,17,18)
  }
}
function tactical(b,d){
  const {family,variant:v,body,stock:m,top,axis:y,nose,feed}=d
  const compact=family==='pdw'||family==='smg',bull=family==='bullpup'||[30,74,82,92].includes(d.number)
  const support=family==='support',sniper=family==='marksman',falcon=d.id==='falcon'||[42,43,44,46,77,78,98].includes(d.number)
  const start=bull?106:compact?113:158,end=Math.min(nose-47,compact?253+v*5:bull?321:sniper?420+v*9:support?446:324+11*v)
  if(![31,32,33].includes(d.number))stock(b,d)
  grip(b,d);guard(b,d)
  const back=bull?-209:-83
  b.loft(body,[[back,29,top-9,20],[back+8,14,top,26,8],[start-8,14,top,26,8],[start+8,19,top-6,23,6]])
  b.loft(dark,[[back+12,43,top-3,26],[back+21,53,top+1,27],[start-14,50,top+1,27],[start,53,top-2,24]])
  const well=feed[2]*1000
  if(![29,30,31,32,33,37].includes(d.number)){
    b.plate(body,0,47,[[well-41,41],[well+43,42],[well+38,-6],[well-37,-14]],2.5)
    b.block(dark,0,-7,well,49,8,78,1.25)
  }
  for(const s of [-1,1]){
    b.block(steel,s*26.2,36,back+46,3,25,69,1.1)
    b.block(black,s*27,y+1,back+84,2,14,112,.42)
    b.part=bone.bolt
    b.block(steel,s*28,y+1,back+87,2.3,10,88,.7)
    if(s===-1)b.turn(steel,y+1,back+70,[[-47,5],[-44,7,.87],[-37,7],[-34,4,.6],[-26,4]],10,0)
    b.part=bone.body
    b.block(dark,s*27,26,40,2.7,6,40,.95)
    b.block(red,s*28,34,55,1.2,4,4,.55)
  }
  for(const z of [back+24,back+66,77,start-25])pin(b,27,39,z,3.8)
  badge(b,d,27,start-39,69)
  magazine(b,d)
  muzzle(b,d,start-1,support?15:11)
  b.tube(steel,0,y+19,start+4,end+18,7.8,14)
  b.loft(m,[[start,-1,top-8,23,8],[start+9,-4,top-5,28,9],[end-11,1,top-6,27,9],[end,8,top-11,23,7]])
  if(!falcon){
    const gaps=Math.max(3,Math.floor((end-start-17)/(v%2?26:19)))
    for(let i=0;i<gaps;i++){
      const z=start+19+i*(end-start-32)/gaps
      for(const s of [-1,1]){
        b.plate(dark,s*27.6,2.8,[[z-6,y-2],[z-2,y+9],[z+8,y+9],[z+5,y-2]],.72)
        b.plate(black,s*29,1.3,[[z-4,y-1],[z-1,y+7],[z+6,y+7],[z+4,y-1]],.37)
        if(!compact)b.block(dark,s*27.3,24,z,4,9,11,1)
      }
    }
  }else{
    b.loft(body,[[start+5,55,65,29],[end-5,56,66,28]])
    for(const s of [-1,1])b.plate(dark,s*28,2,[[190,48],[209,38],[299,38],[307,47]],.52)
  }
  for(const z of [start+6,end-10]){
    b.loft(steel,[[z,0,top-4,28.5,8],[z+7,0,top-4,28.5,8]])
    pin(b,28,42,z+4,3.1)
  }
  if(!falcon)for(let z=back+24;z<end-10;z+=13)b.block(steel,0,top+(z>start?-3:2.5),z,27,6,8,.92)
  if(d.number!==30)controls(b,d,start,end)
  if(bull){
    b.plate(m,0,28,[[5,-67],[54,-69],[100,-40],[117,16],[137,19],[112,-46],[58,-81],[4,-81]],3)
  }
  if((support||sniper)&&v!==4){
    for(const s of [-1,1]){
      b.turn(steel,s*28,6,[[end-159,5],[end-149,9,.77],[end-117,7],[end-97,6],[end+18,6]],12)
      b.block(black,s*28,6,end-155,18,25,20,2)
    }
    pin(b,31,9,end,9)
  }
  if(support){
    b.block(dark,0,3,100,60,29,80,3)
    for(let j=0;j<6;j++)b.turn(gold,30+j*4,54-j*4,[[68,5],[72,6,.55],[110,6],[122,2,.45]],10)
    b.block(body,0,top-6,29,64,18,154,3)
  }
}
function launcher(b,d){
  const {variant:v,body,axis:y,nose,heel,accent}=d
  grip(b,d);guard(b,d)
  b.plate(body,0,44,[[-63,39],[-57,4],[59,8],[88,36],[221,39],[211,67],[-19,64]],3)
  const h=-heel
  b.turn(body,0,y,[[h,60],[h+6,72,.75],[h+39,72],[h+44,65,.8],[-37,65],[90,65],[nose-44,65],[nose-38,70,.5],[nose-10,70],[nose,65,.8],[nose,54,.9],[nose-45,54]],32,2,false)
  b.tube(black,0,y,nose-52,nose-44,55,32)
  b.tube(dark,0,y,h-1,h+1,60,32)
  for(const z of [h+23,h+62,-49,53,74,nose-105,nose-41])b.tube(z===53||z===nose-105?accent:dark,0,y,z,z+10,73,32)
  for(let i=0;i<8;i++)b.tube(d.stock,0,y,118+i*16,133+i*16,67,26)
  b.part=bone.cover
  b.loft(steel,[[8,28,53,31],[147,28,53,31]])
  b.part=bone.body
  for(const s of [-1,1]){
    b.block(dark,s*65,y,14,6,48,85,2)
    b.block(body,s*68,y,14,4,42,77,1.2)
    for(let i=0;i<4+v%3;i++)b.block(cream,s*70,y+4,1+9*i,1,15,3,.2)
    b.block(dark,s*42,y-42,189,28,19,106,3)
  }
  badge(b,d,70,-9,y);pin(b,68,y-15,46,3)
  b.block(d.stock,0,-1,186,36,74,42,4)
  if(v%2===0)for(let i=0;i<4;i++)b.tube(steel,0,y,h+73+i*15,h+77+i*15,67,28)
}
function sights(b,d){
  const {optic,top,tube,short,family,action,accent,nose,variant:v}=d
  const y=d.sight*1000,near=short?-27:tube?-25:d.traditional?17:-46
  if(action==='slide')b.part=bone.slide
  if(optic==='iron'){
    const r=short?8:13,front=nose-(short?18:tube?61:d.traditional?36:74)
    b.block(dark,0,top+1,near,r*2+7,6,short?14:27,1)
    for(const s of [-1,1]){
      b.block(steel,s*(r-1),top+(y-top)*.56,near,short?6:8,y-top+3,short?9:18,1)
      b.tube(glow,s*(r-1),y-1,near-(short?5.1:10),near,1.5,10)
    }
    if(action==='break')b.part=bone.hinge
    const base=tube?top-8:d.axis+7
    if(!short)b.block(steel,0,(base+y-6)/2,front,13,y-6-base,14,1.3)
    b.block(dark,0,y-5,front,4,10,7,.6)
    b.tube(glow,0,y-1.7,front-4.1,front,1.35,10)
    if(!short&&!d.traditional&&!tube)b.ring(steel,0,y,front-5,front+6,13,2.2,20)
  }else if(optic==='scope'){
    const a=family==='marksman'?-80:-59
    for(const z of [a+66,a+159]){
      b.block(dark,0,top+7,z,35,27,31,2)
      b.ring(steel,0,y,z-10,z+10,25,6,22)
      pin(b,18,top+6,z,4)
    }
    b.turn(dark,0,y,[[a,23],[a+3,27,.9],[a+49,27],[a+60,20,.45],[a+174,20],[a+204,31],[a+257,31],[a+261,28,.8],[a+261,17,.25],[a,17],[a,23,.5]],32,2,false)
    for(const [z,r] of [[5,28],[13,28],[43,28],[61,21],[170,21],[217,32],[251,32]])b.ring(z===43?accent:steel,0,y,z+a,z+a+3,r,2,20)
    b.ring([0x24484e,f.paint],0,y,a-1,a+1,20,2.4,32)
    for(let j=0;j<12;j++){
      const t=j*Math.PI/6
      b.tube(j===0?red:edge,21*Math.sin(t),y+21*Math.cos(t),a-1.1,a,.78,6)
    }
    for(let i=0;i<22;i++){
      const t=i*Math.PI/11
      b.tube(steel,27*Math.cos(t),y+27*Math.sin(t),a+19,a+35,1.45,6)
    }
    b.tube(steel,y,a+112,-34,-17,12,20,0)
    b.turn(steel,a+112,0,[[y+18,11],[y+27,11],[y+28,14,.6],[y+38,14],[y+39,13,.66]],20,1)
    b.tube(dark,a+112,0,y+31,y+34,14.5,20,1)
    if(d.magnification===8){
      b.turn(steel,0,y,[[a+248,30],[a+260,35,.6],[a+311,35],[a+315,32,.7],[a+315,29,.4],[a+248,29]],36,2,false)
      b.ring(dark,0,y,a+277,a+301,36,2,24)
      b.ring(accent,0,y,a+302,a+305,36,2,24)
      b.ring([0x24536b,f.paint],0,y,a+311,a+314,30,2,24)
      b.ring(dark,0,y,a-16,a+2,27,6,32)
      b.ring(steel,0,y,a-17,a-14,27.5,7,32)
      b.tube(steel,a+112,0,y+39,y+48,13,24,1)
      for(let i=0;i<18;i++){
        const t=i*Math.PI/9
        b.tube(i%3?edge:cream,a+112+13*Math.sin(t),13*Math.cos(t),y+40,y+(i%3?43:46),.58,5,1)
      }
    }
  }else{
    const a=short?1:v%2?39:86
    b.block(steel,0,top+4,a,39,12,short?46:69,2)
    b.block(dark,0,top+9,a,35,9,38,1.3)
    b.ring(dark,0,y,a-10,a+14,22,4.3,28)
    b.ring(steel,0,y,a-11,a-7,22.5,4,28)
    b.ring([0x397676,f.paint],0,y,a-8,a-5,18.8,1.5,28)
    b.tube(steel,y-8,a,18,27,9,16,0)
    b.tube(dark,y-8,a,23,25,9.5,16,0)
    b.tube(red,10,top+6,a-(short?24:36),a,1.7,10)
  }
  b.part=bone.body
}
// Distinctive assemblies that change the outline, balance and animation.
function rotary(b,d){
  const {nose:z,axis:y,body}=d
  grip(b,d);guard(b,d)
  b.turn(body,0,y,[[-201,64],[-184,74,.8],[-82,74],[-72,84,.6],[119,84],[143,70,.8]],32)
  for(const start of [-163,-148,-62,99,115])b.tube(steel,0,y,start,start+7,start< -80?76:86,32)
  b.block(steel,0,6,85,68,51,108,4)
  b.plate(d.stock,0,36,[[132,42],[172,29],[194,-56],[235,-56],[222,45],[146,64]],3)
  b.part=10
  for(let j=0;j<6;j++){
    const a=j*Math.PI/3,x=43*Math.cos(a),h=y+43*Math.sin(a)
    b.turn(steel,x,h,[[133,19],[172,19],[184,13,.45],[z-19,13],[z-17,15,.45],[z,15]],18)
    b.tube(black,x,h,z-.4,z+.45,10)
    b.tube(dark,x,h,233,254,16)
  }
  for(const s of [156,304,z-67]){
    b.tube(dark,0,y,s,s+28,62,28)
    b.ring(steel,0,y,s+4,s+24,66,7,28)
  }
  b.part=bone.mag
  b.block(dark,78,18,16,56,81,105,4)
  for(let j=0;j<7;j++)b.tube(gold,110+j*4,13-j*11,-12,67,6,10)
  b.part=bone.body
}
function bow(b,d){
  const {nose:z,axis:y,body}=d
  stock(b,d);grip(b,d);guard(b,d)
  b.loft(body,[[-83,28,87,23],[112,-2,84,26],[z-92,11,73,25],[z,39,66,14]])
  b.block(d.stock,0,3,232,46,54,153,4)
  for(const s of [-1,1]){
    b.block(steel,s*14,y+15,(z-30)/2,8,9,z-34,1)
    for(const h of [y-22,y+10]){
      for(let j=0;j<6;j++){
        const a=s*(23+j*43),c=s*(66+j*43)
        const l=z-61-3.7*j*j,r=z-61-3.7*(j+1)**2
        const face=t=>[[a,h+t,l],[c,h+t,r],[c,h+t,r-41],[a,h+t,l-41]]
        const u=face(-5),v=face(5)
        b.quad(...u,body);b.quad(...v,body);b.bridge(u,v,d.stock)
      }
    }
    const axle=z-203
    b.ring(steel,axle,s*286,y-18,y+8,36,8,26,1)
    b.tube(dark,axle,s*286,y-26,y+16,11,16,1)
    for(let j=0;j<4;j++){
      const a=Math.PI*j/2
      b.block(dark,s*286+Math.cos(a)*17,y-4,axle+Math.sin(a)*17,Math.abs(Math.cos(a))*23+5,9,Math.abs(Math.sin(a))*23+5,1)
    }
    b.part=bone.bolt
    b.quad([0,y+18,12],[0,y+21,12],[s*304,y-3,axle],[s*304,y-6,axle],cream)
    b.part=bone.body
  }
  b.turn(steel,0,y+19,[[8,4],[z-32,4],[z-30,9],[z,1]],10)
}
function special(b,d){
  const {number:i,nose:z,axis:y,body,stock:m}=d
  grip(b,d);guard(b,d)
  if(i===189){
    const yellow=[0xd6a129,f.paint]
    b.plate(yellow,0,44,[[-57,22],[-49,62],[42,74],[z-14,68],[z-14,14],[70,16],[48,28]],3)
    b.block(dark,0,44,z-15,49,59,30,3)
    b.block(black,0,62,12,31,21,95,3)
    b.part=bone.mag
    b.block(yellow,0,-39,-20,40,78,47,4)
    b.part=bone.body
    for(const x of [-1,1]){
      b.block(dark,x*22,46,33,3,18,62,.8)
      b.block(yellow,x*24,46,30,2,8,38,.55)
      for(const h of [28,59])b.tube(edge,x*13,h,z-3,z+3,4,9)
    }
    return
  }
  if(i===188){
    b.plate(body,0,39,[[-74,24],[-43,68],[148,87],[231,74],[201,16],[-36,7]],3)
    b.tube(dark,0,y,-74,z,22,24)
    b.tube(steel,0,y-35,110,z,9,14)
    for(let a=137;a<343;a+=16)b.tube(m,0,y,a,a+13,31,18)
    b.turn(body,0,y,[[z-107,25],[z-41,41],[z-31,42,.7],[z,36]],24)
    b.tube(black,0,y,z-2,z+.5,31,22)
    b.tube(red,0,y,z-43,z-34,43,24)
    b.block(m,0,10,184,40,99,49,4)
    b.ring(steel,y-40,44,-33,-18,21,6,20,0)
    b.part=bone.cover
    b.turn(red,0,y,[[-235,22],[-216,55,.5],[-96,55],[-75,25,.62]],28)
    b.part=bone.body
    return
  }
  if(i===182||i===185)stock(b,d)
  b.loft(body,[[-62,24,97,25],[2,13,112,34],[140,24,112,36],[164,48,106,23]])
  b.block(m,0,6,186,41,107,40,4)
  if(i===185){
    b.part=bone.cylinder
    b.tube(body,0,53,52,216,76,32)
    for(let j=0;j<6;j++){
      const x=52*Math.sin(j*Math.PI/3),h=53+52*Math.cos(j*Math.PI/3)
      b.tube(dark,x,h,64,202,27)
      b.tube(steel,x,h,42,57,20)
    }
  }
  if(i===186){
    b.part=bone.mag
    b.block(m,60,11,71,95,144,131,6)
    b.block(steel,61,72,71,99,19,135,3)
  }
  b.part=i===182?bone.hinge:i===185?bone.body:bone.cover
  b.turn(body,0,y,[[133,39],[214,39],[219,32,.65],[z-16,32],[z-12,36,.65],[z,36]],28)
  b.tube(black,0,y,z-1,z+.4,28,26)
  for(let j=220;j<z-47;j+=15)b.tube(i===182?m:dark,0,y,j,j+11,37,22)
  b.part=bone.body
  b.block(steel,0,118,49,28,17,210,2)
  b.ring(steel,0,148,9,22,21,4)
}
function rearDetail(b,d){
  const {family,top,number:i,heel,axis}=d
  if(d.tube||i===100||i===190||i===189)return
  if(d.short){
    if(family==='revolver'){
      b.plate(dark,0,22,[[-49,37],[-51,52],[-36,67],[-15,70],[0,37]],1.5)
      b.part=bone.hammer
      for(let j=0;j<4;j++)b.block(dark,0,79+j*1.2,-41-j*2.4,13,2,1.4,.3)
      b.part=bone.body
    }else{
      b.part=bone.slide
      b.block(steel,0,axis,-heel-1.1,19,16,2,.7)
      for(let j=-2;j<=2;j++)b.block(dark,0,axis+2.8*j,-heel-2.3,18,1.1,1,.22)
      b.tube(dark,0,axis,-heel-3.2,-heel,3.4,12)
      b.tube(i%2?red:edge,0,axis,-heel-3.5,-heel,1.65,10)
      b.part=bone.body
    }
    return
  }
  if(d.traditional){
    b.turn(steel,0,axis-3,[[-48,9],[-47,12,.75],[-38,12],[-33,15,.6],[-10,15]],16)
    b.tube(dark,0,axis-3,-48.5,-46,6.4)
    b.tube(red,0,axis-3,-49,-47,2.4,10)
    return
  }
  const back=family==='bullpup'||[30,74,82,92].includes(i)?-209:-83
  const y=top-17
  b.block(dark,0,y,back-1,37,17,6,2.1)
  b.block(steel,0,y,back-4,29,11,3,1.1)
  for(const x of [-10,10]){
    b.tube(black,x,y,back-6,back-4,3.1,14)
    b.tube(edge,x,y,back-6.4,back-5,2.2,12)
    b.tube(black,x,y,back-6.8,back-6,1.4,6)
  }
  for(let j=-2;j<=2;j++)b.block(dark,j*2.1,y,back-6,.9,7,1.45,.16)
  for(const s of [-1,1]){
    b.plate(dark,s*22,3,[[back+9,top-14],[back+16,top-4],[back+40,top-4],[back+45,top-16]],1)
    b.tube(edge,s*16,top-4,back+5,back+8,2.1,10)
  }
  if(family!=='bullpup'&&family!=='pdw'&&family!=='smg'){
    // Bolster at the stock joint, visible in the lower part of the eye view.
    b.loft(dark,[[-112,30,64,19,5],[-108,28,69,23,6],[-92,26,69,23,6],[-88,23,67,21,5]])
    b.block(steel,0,68,-101,25,4,13,1)
    b.tube(dark,-101,0,69,70.5,4,12,1)
    b.tube(black,-101,0,70,71,2.5,6,1)
  }
}
function signature(b,d){
  const {number:i,top,axis:y,nose:z,body}=d
  if(i===8||i===20){
    b.turn(i===20?dark:steel,0,y,[[57,20],[84,21],[z-6,16],[z,14,.8]],i===20?22:8)
    b.tube(black,0,y,z-.4,z+.8,8)
  }
  if(i===6||i===7||i===13)b.tube(steel,0,y+4,23,z-7,14)
  if(i===21||i===24)for(let a=104;a<z-12;a+=18)b.block(dark,0,73,a,14,7,9,.8)
  if(i===34){
    b.plate(body,0,66,[[15,59],[92,72],[143,13],[117,-112],[44,-99],[21,-12]],4)
    for(const s of [-1,1])for(let j=0;j<6;j++)b.block(dark,s*33,-65+10*j,84,4,6,43,.9)
  }
  if([47,52,57,63,65].includes(i)){
    const h=top+(i===63?38:28)
    for(const x of [-17,17])b.plate(body,x,8,[[-75,top-10],[-50,h],[143,h],[197,top-5],[169,top-5],[138,h-11],[-35,h-11],[-49,top-10]],1.5)
  }
  if(i===73||i===74){
    b.block(dark,0,y,z-33,87,49,69,4)
    for(const x of [-42,42])for(const j of [18,43])b.block(black,x,y,z-j,6,33,14,2)
    b.tube(black,0,y,z-3,z+2,15,16)
  }
  if(i===89||i===92){
    b.loft(body,[[106,42,74,28],[z-81,45,72,27]])
    for(const s of [-1,1])for(let j=140;j<z-85;j+=27)b.block(black,s*28,57,j,2,12,16,.64)
  }
  if(i===176){
    b.turn(d.stock,0,y,[[z-188,60],[z-155,79,.7],[z-134,79],[z-16,15],[z,6]],24)
    b.tube(dark,0,y,z-146,z-137,80,24)
  }
  if(i===180||i===181){
    b.block(body,-88,y,-51,88,139,174,6)
    b.turn(dark,-92,y,[[-192,31],[-169,32],[-123,25],[64,39],[83,43,.66]],20)
    b.tube([0x32575b,f.steel],-92,y,82,84,36,24)
    for(const a of [-d.heel+25,z-52])b.block(rubber,0,y,a,181,179,53,8)
  }
}
export function weaponMesh(id,optic){
  const d={...guns[id],...weaponFit(id,optic),id}
  Object.assign(d,palette(id,d))
  const b=new Forge()
  if(d.number===100)rotary(b,d)
  else if(d.number===190)bow(b,d)
  else if(d.number>=182&&d.number!==187)special(b,d)
  else if(d.tube)launcher(b,d)
  else if(d.short)sidearm(b,d)
  else if(d.traditional)sporting(b,d)
  else tactical(b,d)
  signature(b,d)
  rearDetail(b,d)
  if(d.number!==100&&(!d.tube||d.number<=181))sights(b,d)
  return b.geometry()
}
