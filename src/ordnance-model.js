import {Forge,finish as f} from './weapon-mesh.js'
import {ordnance} from './ordnance.js'

const dark=[0x282c2e,f.steel],edge=[0x82888b,f.steel],black=[0x181b1d,f.rubber]
const chalk=[0xe6dfc8,f.paint],amber=[0xe2a349,f.paint],brass=[0xae8d51,f.brass]
const web=[0x484631,f.canvas],red=[0xb23f2b,f.paint],olive=[0x555938,f.paint]
const light=[0xee6d39,f.tritium],mint=[0x94dd9c,f.tritium]
const paints=[0x565c39,0x4c5051,0x556338,0x994b32,0x5c5545,0x3f5838,0x414446,
  0x9f9f91,0x52758b,0x373d42,0x505a43,0x394235,0x586046,0x5e6442,0x826647,
  0x676041,0x454b46,0x98382b,0x93805b,0x515943,0x55523e,0x626342,0x535747,0x3a4741,0x596443]

// Small embossed field label. Body, painted stripes and hardware all
// share the weapon shader and a single geometry upload.
function tag(b,x,y,z,accent,code){
  const s=Math.sign(x)
  b.block(dark,x,y,z,2,21,25,.4)
  b.block(accent,x+s*1.1,y+6,z,.58,3,21,.2)
  for(let i=0;i<6;i++)b.block(chalk,x+s*1.1,y-3,z-9+i*3.4,.58,4+(code>>i&1)*4,1.65,.1)
}
function flask(b,body){
  b.turn(body,0,0,[[-83,26],[-80,32,1],[-75,33],[31,33],[39,31,.5],[54,19],[64,14],[105,13],[106,16,.7],[114,16],[116,14,.8]],22,1)
  b.tube([0xceba8e,f.canvas],0,0,-61,-3,33.8,22,1)
  b.tube(red,0,0,-48,-27,34.2,22,1)
  for(const s of [-1,1])tag(b,s*34,-34,0,chalk,21)
  for(let i=0;i<5;i++)b.tube(web,0,0,77+i*6,83+i*6,15+i%2,18,1)
  b.plate([0xc1b392,f.canvas],2,15,[[-9,115],[8,115],[17,137],[42,140],[63,122],[79,122],[68,115],[55,116],[38,126],[6,123],[-4,124]],1.2)
}
function canister(b,body,i){
  if(i===5)return flask(b,body)
  const round=i<3||i===9,r=round?[36,31,34,0,0,0,0,0,0,39][i]:26+i%3
  const top=round?43+i%4:61+i%5*3
  const trim=[amber,chalk,red,red,amber,red,chalk,chalk,[0x264486,f.paint],amber][i]
  const rings=round?[[-47,r*.38],[-43,r*.63,.6],[-36,r*.81],[-23,r*.94],[-9,r],
    [10,r],[26,r*.91],[36,r*.74],[top,18,.7]]:
    [[-top,r-3],[-top+2,r+1,.7],[-top+6,r+1],[-top+8,r],[top-9,r],[top-7,r+1,.7],[top-3,r+1],[top,18,.5]]
  b.turn(body,0,0,rings,24,1)
  if(round){
    for(const y of [-23,-9,10,26]){
      const radius=y===-23?.94*r:y===26?.91*r:r
      b.tube(y===10?trim:dark,0,0,y-1,y+1.6,radius+1.1,24,1)
    }
    if(i===0||i===9)for(let j=0;j<12;j++){
      const a=j*Math.PI/6
      for(const y of [-16,0,18]){
        const rad=r*(y===0?1:.958)
        b.tube(i===9?black:body,Math.sin(a)*rad,Math.cos(a)*rad,y-5.7,y+5.7,3.3,7,1)
      }
    }
  }else{
    b.tube(trim,0,0,top-29,top-16,r+.61,24,1)
    b.tube(dark,0,0,-top+13,-top+18,r+.61,24,1)
    if(i===6||i===4)for(let j=0;j<10;j++){
      const a=j*Math.PI/5
      b.tube(dark,r*Math.sin(a),r*Math.cos(a),-top+21,top-32,2.5,8,1)
    }
    for(const s of [-1,1])tag(b,s*(r+1),-6,0,trim,i+8)
  }
  b.turn(dark,0,0,[[top-1,16],[top+4,17,.7],[top+9,12],[top+21,12]],16,1)
  b.tube(brass,0,0,top+8,top+11,13,16,1)
  b.plate(edge,0,14,[[-18,top+22],[14,top+22],[r+8,top+4],[r+10,-29],[r+5,-31],[r+2,top-1],[11,top+16],[-17,top+16]],1.1)
  b.tube(edge,top+11,-9,-16,16,3,12,0)
  b.ring(edge,top+7,-25,11,14,14,2.5,24,0)
}
function mine(b,body,i){
  if(i===12){
    b.loft(body,[[-87,-40,40,13],[-68,-44,44,19],[0,-45,45,22],[68,-44,44,19],[87,-40,40,13]])
    for(const side of [-1,1]){
      b.plate(edge,side*14,8,[[side*39,-28],[side*47,-29],[side*62,-76],[side*55,-76]],.9)
      tag(b,side*22,3,0,amber,21)
      b.block(dark,0,44,side*48,24,11,22,2)
    }
    b.block(light,0,44,0,20,4,12)
    return
  }
  const r=i===10?58:i===11?89:42,h=i===13?61:23
  b.turn(body,0,0,[[-h,r-9],[-h+5,r,.6],[h-9,r],[h-4,r-5,.7],[h,r*.76]],28,1)
  for(const y of [-h+9,h-16])b.tube(dark,0,0,y,y+4,r+1,28,1)
  b.tube(black,0,0,h-2,h+4,r*.62,22,1)
  b.tube(body,0,0,h+4,h+9,r*.55,22,1)
  b.tube(light,0,0,h+9,h+11,4,10,1)
  for(let j=0;j<10;j++){
    const a=.2*Math.PI*j,x=Math.cos(a)*r*.78,z=Math.sin(a)*r*.78
    b.tube(edge,z,x,h-3,h+2,3.5,6,1)
    b.tube(black,z,x,h+1,h+2.3,1.7,6,1)
  }
  for(const s of [-1,1])tag(b,s*r,-1,0,i===11?red:amber,i)
}
function pack(b,body,i){
  const width=i===15?92:i===16?41:68,h=i===15?97:i===16?48:66,d=114+(i%5)*12
  if(i===17){
    for(const x of [-13,13])for(const y of [-13,13]){
      b.turn(red,x,y,[[-88,10],[-84,13,.68],[84,13],[88,10,.56]],14)
      b.tube(chalk,x,y,-88.4,-88,8,14)
    }
  }else b.block([body[0],i===15?f.canvas:f.polymer],0,0,0,width,h,d,5)
  const w=i===17?53:width,v=i===17?53:h
  for(const s of [-1,1]){
    b.block(web,0,0,s*d*.316,w+5,v+5,14,2.3)
    b.block(edge,0,v/2+4,s*d*.316,w*.52,4,19)
    b.block(black,0,v/2+6,s*d*.316,w*.38,2,10)
    tag(b,s*w/2,0,0,i===15?chalk:amber,i)
  }
  if(i===15){
    b.plate(web,0,22,[[-49,52],[-36,76],[35,76],[49,52],[40,52],[30,67],[-30,67],[-40,52]],1.5)
  }else if(i!==17){
    b.block(dark,0,h/2+6,0,w*.79,15,49,1.7)
    b.block(black,0,h/2+14,0,w*.65,4,38)
    for(let j=0;j<4;j++)b.block(i===20?red:mint,0,h/2+16,-12+j*8,12,1.5,3,.3)
    if(i===19)b.turn(black,-16,12,[[h/2+12,5],[h/2+21,4],[h/2+61,2]],9,1)
  }
}
function shell(b,body,i){
  const length=[109,131,181,145][i-21],r=[25,37,29,43][i-21]
  b.turn(body,0,0,[[-length,12],[-length+13,16,.5],[-length*.49,16],[-length*.29,r*.87],
    [-length*.16,r,.74],[length*.47,r],[length*.72,r*.76],[length*.97,9],[length,4,.7]],22)
  b.tube(dark,0,0,-length,-length+8,19,20)
  b.tube(i===23?red:amber,0,0,length*.29,length*.398,r+1,22)
  b.tube(brass,0,0,-length*.115,-length*.056,r+1.1,22)
  b.tube(edge,0,0,length*.93,length*.974,11,16)
  for(const s of [-1,1]){
    b.plate(dark,0,4,[[-length+3,14*s],[-length+3,35*s],[-length*.78,35*s],[-length*.58,14*s]],.95)
    b.block(dark,s*21,0,-length*.82,19,4,length*.27)
    tag(b,s*r,0,length*.13,chalk,i)
  }
}
export function ordnanceMesh(id){
  const i=id==='grenade'?0:Number(id.slice(2))-151
  const b=new Forge(),body=id==='grenade'?olive:[paints[i],f.paint]
  if(i<10)canister(b,body,i)
  else if(ordnance[id].category==='Mine')mine(b,body,i)
  else if(i<21)pack(b,body,i)
  else shell(b,body,i)
  return b.geometry()
}
