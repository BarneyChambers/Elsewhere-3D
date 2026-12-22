import {T} from '../mesh.js'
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
  const ring=(x,y,z,r,h,c,top=r,n=9)=>m.pole([x/1000,z/1000],y/1000,h/1000,r/1000,c,T.slab,n,top/1000)
  const oval=(x,y,z,r,h,c,n=9)=>{
    ring(x,y,z,r*.45,h*.39,c,r,n)
    ring(x,y+h*.39,z,r,h*.39,c,r*.88,n)
    ring(x,y+h*.78,z,r*.88,h*.22,c,r*.35,n)
  }
  if(Object.hasOwn(berryTones,id)||nutKinds.includes(id)||id==='dates'){
    const berry=Object.hasOwn(berryTones,id)
    const tone=berry?berryTones[id]:id==='dates'?0x833b24:kernels[id]
    const narrow=id==='dates'||id==='mulberry'||id==='pineNuts'
    const size=berry?14:narrow?15:20,count=berry?7:narrow?5:4
    // A paper twist lets the survivor hold small fruit in one hand.
    ring(0,-54,0,21,75,0xb88b54,50,7)
    ring(0,18,0,51,15,cream,54,7)
    for(let i=0;i<count;i++){
      const a=i*Math.PI*2/count,r=berry?33:29
      const x=r*Math.cos(a),z=r*Math.sin(a),y=21+i%3*3
      oval(x,y,z,size,narrow?47:33,tone,7)
      if(id==='blueberry'||id==='currant')ring(x,y+32,z,5,3,branch,3,5)
      if(id==='hazelnuts'||id==='chestnuts')ring(x,y+30,z,8,9,cream,1,5)
    }
    oval(0,29,0,size+3,narrow?42:36,tone)
    if(berry)m.beam([0,.061,0],[.033,.076,.008],.011,leaf,T.leaf,4,.004,true)
  }else if(Object.hasOwn(treeFruit,id)){
    const c=treeFruit[id],taper=id==='fig'||id==='guava'
    ring(0,-52,0,21,24,c,47)
    ring(0,-28,0,47,48,c,taper?36:49)
    ring(0,20,0,taper?36:49,taper?40:29,c,taper?12:24)
    ring(0,taper?60:49,0,5,19,branch,4)
    m.beam([0,.067,0],[.039,.078,.013],.013,leaf,T.leaf,5,.003,true)
    if(id==='peach')m.beam([0,.044,.029],[.003,-.026,.048],.003,0xdc5c41,T.slab,4)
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
