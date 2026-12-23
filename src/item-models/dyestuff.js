import {dyes,transfers,dyeIds,printIds} from '../wardrobe/dyestuff.js'

const cork=0xdca865,paper=0xffefd2,rim=0x66512d
const inks=[0x4988ad,0x1c405b,0xc55369,0x9f293a,0xe19318,0x356338,0xc68b46,0x586274]

// Sheet lies flat on the work surface with its printed face uppermost.
function sheet({box,cut,disc},pattern,tone){
  box(0,-9,0,166,14,153,tone)
  box(0,-4,2,162,13,147,paper)
  for(const z of [-73,73])box(0,7,z,162,5,7,tone)
  function tile(x,z,w=34,d=w){box(x,9,z,w,4,d,tone)}
  if(pattern==='check'){
    for(let x=-1;x<2;x++)for(let z=-1;z<2;z++)if((x+z)%2===0)tile(x*43,z*41,38)
  }else if(pattern==='stripe'){
    for(const z of [-45,0,45])tile(0,z,140,23)
  }else if(pattern==='floral'){
    for(let i=0;i<6;i++){
      const a=i*Math.PI/3
      disc(36*Math.cos(a),9,36*Math.sin(a),24,5,tone,23,8)
    }
    disc(0,9,0,22,7,0xf5b341,20,8)
  }else if(pattern==='tartan'){
    for(const x of [-33,25])tile(x,0,x<0?26:13,125)
    for(const z of [-31,27])tile(0,z,140,z<0?23:11)
  }else if(pattern==='graphic'){
    cut([[-65,8],[15,-62],[5,8]],9,4,tone)
    cut([[-3,-7],[58,-9],[-19,62]],9,4,tone)
  }else if(pattern==='woodland'){
    for(const [x,z,a] of [[-34,-26,.32],[26,-21,-.6],[-46,29,-1],[19,28,.3]])
      box(x,9,z,53,5,34,tone,a)
  }else if(pattern==='desert'){
    for(const [x,z] of [[-21,0],[23,11]])cut([[x-48,z+28],[x,z-51],[x+46,z+34]],x<0?9:14,5,tone)
  }else{
    tile(-40,-28,53,36);tile(-24,-8,24);tile(28,-22,49,45);tile(45,-44,36)
    tile(-16,37,52,25);tile(18,33,43,46)
  }
  cut([[49,68],[78,42],[78,68]],15,5,cork)
}

function bottle({disc,box,rod},i,tone){
  const r=49+i%4*3,h=98+Math.floor(i/4)*11,lip=16+i%3*3
  disc(0,-68,0,r-7,9,rim,r,10)
  disc(0,-59,0,r,h,tone,r,10)
  disc(0,h-59,0,r,19,tone,28,10)
  disc(0,h-40,0,29,lip,rim,29,10)
  disc(0,h-40+lip,0,33,19,cork,36,10)
  box(0,-36,r-4,61,66,10,paper)
  const mark=(x,y,w,d)=>box(x,y,r+6,w,d,4,tone)
  if(i===0||i===1||i===11){
    for(const [x,y] of [[-11,-10],[11,-10],[0,i===0?-19:4]])
      rod([x,y,r+5],[x,y,r+13],12,tone,10,7)
    if(i===11)mark(-8,14,6,12)
  }else if(i===2||i===3||i===5||i===8){
    rod([0,-7,r+5],[0,-7,r+11],21,tone,19,i===3?5:8)
    if(i===2||i===5)mark(i===2?5:0,9,7,14)
    else box(0,-19,r+11,4,24,4,paper)
  }else if(i===4||i===6||i===7){
    rod([-18,-25,r+10],[15,16,r+10],7,tone,7,6)
    if(i!==7)mark(-14,-6,11,15)
    mark(9,-12,14,16)
  }else if(i===9){
    mark(-8,-24,24,27);mark(14,-7,14,23)
  }else{
    for(const [x,y] of [[-13,-14],[0,-5],[13,-11]])mark(x,y,15,14)
  }
}

export function dyeModel(k,id){
  if(Object.hasOwn(dyes,id))bottle(k,dyeIds.indexOf(id),dyes[id][1])
  else if(Object.hasOwn(transfers,id))sheet(k,transfers[id][1],inks[printIds.indexOf(id)])
  else return false
  return true
}
