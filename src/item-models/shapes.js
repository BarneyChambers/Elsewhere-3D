import {T} from '../mesh.js'

// Positive Z faces the label. The origin is the grip for held food. Keep dimensions
// in millimetres until submitting each part to the single mesh.
const mm=v=>v/1000
export function pieces(m){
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
  // cartons or XY for a front-facing cut. The first point fans out
  // across each end of the extrusion.
  function cut(points,y,h,c,top=c,fold=false){
    const edge=t=>points.map(([x,z])=>(fold==='front'?[x,z,-t]:fold?[t,z,x]:[x,t,z]).map(mm))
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
  return {box,disc,rod,oval,cut,reduced:m.sides<=6}
}
