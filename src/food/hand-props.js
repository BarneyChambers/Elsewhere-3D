import {T} from '../mesh.js'

// The origin is the grip, positive Z is the front label. Keep dimensions
// in millimetres until submitting each part to the single held mesh.
const mm=v=>v/1000
export function kitchen(m){
  function box(x,y,z,w,h,d,c,a=0,t=T.slab){
    m.box([mm(x),mm(z)],mm(y),mm(w),mm(h),mm(d),c,t,[Math.cos(a),Math.sin(a)],true)
  }
  function disc(x,y,z,r,h,c,top=r,n=12,t=T.slab){
    m.pole([mm(x),mm(z)],mm(y),mm(h),mm(r),c,t,n,mm(top),'both')
  }
  function rod(from,to,r,c,end=r,n=7,t=T.slab){
    m.beam(from.map(mm),to.map(mm),mm(r),c,t,n,mm(end),'both')
  }
  function oval(x,y,z,r,h,c,n=9){
    disc(x,y,z,r*.52,h*.29,c,r,n)
    disc(x,y+h*.29,z,r,h*.45,c,r*.91,n)
    disc(x,y+h*.74,z,r*.91,h*.26,c,r*.37,n)
  }
  // Counterclockwise sections in XZ for cuts of food, ZY for folded
  // cartons. The first point fans out across each end of the extrusion.
  function cut(points,y,h,c,top=c,fold=false){
    const edge=t=>points.map(([x,z])=>(fold?[t,z,x]:[x,t,z]).map(mm))
    const lower=edge(y),upper=edge(y+h)
    for(let i=0;i<points.length;i++){
      const j=(i+1)%points.length
      m.quad(lower[i],upper[i],upper[j],lower[j],c,T.slab)
      if(i>0&&j){
        m.tri(upper[0],upper[j],upper[i],top,T.slab)
        m.tri(lower[0],lower[i],lower[j],c,T.slab)
      }
    }
  }
  return {box,disc,rod,oval,cut}
}

const white=0xfff6d7,leaf=0x56953c,bark=0x6a3821
const fruits={orange:0xef7811,apple:0xb53725,pear:0xa0b83a,lemon:0xf5c136,tomato:0xd53c25,onion:0xc8893f,potato:0xb2834d}
function leaves(rod,x,y,z,r,count,tilt){
  for(let i=0;i<count;i++){
    const a=i*2*Math.PI/count
    rod([x,y,z],[x+Math.cos(a)*r,y+tilt,z+Math.sin(a)*r],6,i%2?leaf:0x84a62e,1,5)
  }
}

export function marketProduce({box,disc,rod,oval},id){
  if(Object.hasOwn(fruits,id)){
    const c=fruits[id],pear=id==='pear',lemon=id==='lemon',tomato=id==='tomato'
    const w=lemon?38:tomato?54:49
    disc(0,-46,0,lemon?10:25,21,c,w)
    disc(0,-25,0,w,tomato?35:43,c,pear?36:w)
    disc(0,tomato?10:18,0,pear?36:w,tomato?28:31,c,pear?19:34)
    disc(0,tomato?38:49,0,pear?19:34,8,c,lemon?10:17)
    if(tomato){
      leaves(rod,0,48,0,34,6,-11)
      rod([0,44,0],[8,60,0],4,leaf,3)
    }else if(id==='onion'){
      disc(0,53,0,16,21,c,6,8)
      for(const s of [-1,1]){
        rod([s*5,69,0],[s*18,83,4],4,0x946731,2)
        rod([s*6,-44,0],[s*13,-58,5],4,white,1)
      }
    }else if(id==='potato'){
      for(const [x,y,z] of [[20,0,44],[-34,16,33],[10,43,34],[-8,-26,46]])disc(x,y,z,5,4,bark,4,6)
    }else if(id==='orange'){
      // A partly peeled wedge hangs away from the pith.
      rod([0,53,0],[2,61,3],5,leaf,2)
      rod([-28,12,34],[12,13,46],9,white)
      rod([10,4,50],[35,-13,60],10,c,9,6)
      rod([35,-13,60],[28,-33,66],9,c,4,6)
    }else{
      rod([0,54,0],[13,76,3],4,bark,3)
      if(!lemon)rod([9,67,0],[pear?-27:33,78,15],7,leaf,1,5)
      if(pear)disc(0,50,0,18,15,c,13,10)
    }
  }else if(id==='carrot'){
    disc(0,-103,0,6,148,0xde7123,27,9)
    disc(0,45,0,27,11,0xf69226,18,9)
    for(let i=0;i<3;i++)rod([-11,36-i*29,23-i*4],[9,34-i*29,23-i*4],2,0xa44b20)
    for(let i=-1;i<=1;i++)rod([0,52,0],[i*24,85-Math.abs(i)*13,i*5],4,leaf,7,5)
  }else if(id==='greens'){
    for(let i=-2;i<=2;i++){
      const d=Math.abs(i)
      rod([0,-56,0],[i*22,42-d*8,0],7,i%2?leaf:0x8bb437,16,6)
      oval(i*20,18-d*10,0,20,49,leaf+(i+2)*0x050301,7)
      rod([i*5,-27,13],[i*18,37-d*11,16],3,0xe2e786,1,5)
    }
    disc(0,-49,0,16,30,white,27,10)
    disc(0,-39,0,22,6,0x9c6e40,24,10)
  }else if(id==='mushroom'){
    for(const [x,z,r,b] of [[-9,-5,43,2],[31,24,24,-25]]){
      disc(x,-54,z,r*.43,b+70,white,r*.27,10)
      disc(x,b,z,r*.8,10,0xb48153,r)
      disc(x,b+10,z,r,24,0x8f4d25,r*.73)
      disc(x,b+34,z,r*.73,12,0xc98747,r*.33)
      disc(x+2,b+46,z,r*.33,4,0xe5a563,r*.18,8)
    }
  }else if(id==='eggs'){
    box(0,-53,0,95,36,92,0x747956)
    for(const x of [-22,22])for(const z of [-21,21]){
      oval(x,-21,z,21,65,x*z>0?white:0xd8a376,8)
    }
    for(const s of [-1,1]){
      box(s*46,-20,0,5,18,89,0xa7a97f)
      box(0,-20,s*44,92,16,5,0x919762)
    }
    box(0,-18,0,4,26,88,0x8b9269)
  }else return false
  return true
}
