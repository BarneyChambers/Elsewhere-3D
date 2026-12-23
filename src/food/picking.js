import {T} from '../mesh.js'
import {pieces} from '../item-models/shapes.js'
import {berryTones,nutKinds} from './wild.js'

const branch=0x593e27,shell=0x94502b,cream=0xffefbc,leaf=0x66823b
// The tile records three of the actual leaf tips in metres, relative to
// the root. Attach short clusters there without moving the plant mesh.
export function drawBerries(m,{crop,sprays}){
  const tone=berryTones[crop]
  for(const [x,y,z] of sprays){
    m.pole([x,z],y-.075,.079,.009,branch,T.bark,4)
    for(let i=0;i<3;i++){
      const p=[x+(i-1)*.046,z+(i%2)*.028]
      const h=y-(i===1?.123:.092)
      m.pole(p,h,.053,.025,tone,T.slab,6,.043)
      m.pole(p,h+.053,.021,.043,tone,T.slab,6,.017)
    }
  }
}

const treeFruit={peach:0xf08a50,plum:0x693858,fig:0x70425a,guava:0xadbe47}
const kernels={walnuts:0xab6d43,chestnuts:0x743d25,hazelnuts:0xce8245,pineNuts:0xeecd95}
// A handful is modelled about the grip. The origin stays fixed through
// the eating animation. These dimensions are in millimetres.
export function wildModel(m,id){
  const {disc:ring,oval,rod}=pieces(m)
  if(id==='dates'||id==='currant'){
    // A date palm and a currant both yield a full stem. The currants
    // hang from little branches, the dates hang from the crown itself.
    const small=id==='currant',c=small?berryTones.currant:0x833b24
    rod([0,-18,0],[0,68,0],4,branch,3)
    for(let i=0;i<7;i++){
      const a=i*2.4,r=small?27:34,x=r*Math.cos(a),z=r*Math.sin(a)
      const y=small?41-i*13:29-i%3*13
      rod([0,small?y+15:54,0],[x,y,z],2,leaf)
      oval(x,y-(small?26:58),z,small?14:15,small?29:62,c,7)
    }
    rod([0,65,0],[35,70,0],10,leaf,1)
  }else if(Object.hasOwn(berryTones,id)||nutKinds.includes(id)){
    const berry=Object.hasOwn(berryTones,id)
    const tone=berry?berryTones[id]:kernels[id]
    const narrow=id==='mulberry'||id==='pineNuts',chestnut=id==='chestnuts'
    const size=chestnut?24:berry?14:narrow?12:20,count=chestnut?3:berry?7:narrow?5:4
    // The paper cone carries loose kernels and individual small fruits.
    ring(0,-54,0,21,75,0xb88b54,50,7)
    ring(0,18,0,51,15,cream,54,7)
    for(let i=0;i<count;i++){
      const a=i*Math.PI*2/count,r=berry?33:29
      const x=r*Math.cos(a),z=r*Math.sin(a),y=21+i%3*3
      oval(x,y,z,size,narrow?47:33,tone,7)
      if(id==='blueberry')ring(x,y+32,z,5,3,branch,3,5)
      if(id==='hazelnuts'||chestnut)ring(x,y+30,z,8,9,cream,1,5)
      if(chestnut)rod([x,25,z],[x*1.7,74,z*1.7],13,leaf,2,5)
      if(id==='blackberry'||id==='raspberry')ring(x,y+29,z,8,5,id==='blackberry'?0x6d416e:0xa41f2a,6,5)
    }
    oval(0,29,0,size+3,narrow?42:36,tone)
    if(id==='cloudberry')for(let i=0;i<5;i++){
      const t=i*Math.PI*.4
      rod([0,62,0],[Math.cos(t)*38,71,Math.sin(t)*38],8,leaf,2,5)
    }
    else if(berry)rod([0,61,0],[33,76,8],11,leaf,4,5)
    if(id==='raspberry')ring(0,63,0,10,6,0xa41f2a,6,7)
  }else if(Object.hasOwn(treeFruit,id)){
    const c=treeFruit[id],taper=id==='fig'
    ring(0,-52,0,21,24,c,47)
    ring(0,-28,0,47,48,c,taper?36:49)
    ring(0,20,0,taper?36:49,taper?40:29,c,taper?12:24)
    ring(0,taper?60:49,0,5,19,branch,4)
    rod([0,67,0],[39,78,13],13,leaf,3,5)
    if(id==='peach')rod([0,44,29],[3,-26,48],3,0xdc5c41,3,4)
    if(id==='guava'||taper){
      const radius=taper?23:32
      rod([0,-9,28],[0,-9,48],radius,cream,radius,12)
      rod([0,-9,48],[0,-9,50],radius-3,taper?0xad3551:0xf48877,radius-3,12)
      for(let i=0;i<5;i++){
        const x=Math.sin(2*i)*11,y=Math.cos(2*i)*11-9
        rod([x,y,50],[x,y,51],2,cream)
      }
    }
  }else if(id==='coconut'){
    ring(0,-63,0,29,42,branch,62,12)
    ring(0,-21,0,62,63,shell,65,12)
    ring(0,42,0,65,8,cream,64,12)
    ring(0,50,0,48,1,0xa3c8bd,48,12)
  }else if(id==='chanterelle'){
    for(const [x,z,y] of [[-22,5,0],[12,-20,12],[21,26,-17]]){
      ring(x,-58,z,8,70+y,0xfbc067,15,7)
      ring(x,12+y,z,15,23,0xdd852b,32,7)
      ring(x,35+y,z,32,8,0xffad26,34,7)
      ring(x,43+y,z,17,1,0xb85d19)
    }
  }else return false
  return true
}
