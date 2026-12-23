import {add,at,normal,TAU} from './geo.js'
import {T} from './surfaces.js'

// Lay adjacent pieces in a single plane, even when the court is rotated
// or high above sea level. A small basin can occupy the inner octagon.
export function inlaidStar(m,p,u,y,r,blue,ochre,cream){
  const v=normal(u),center=at(p,y)
  const piece=(k,radius)=>{
    const a=k*TAU/16
    return at(add(add(p,u,r*radius*Math.cos(a)),v,r*radius*Math.sin(a)),y)
  }
  for(let i=0;i<8;i++){
    const k=i*2,a=piece(k-1,.497),b=piece(k+1,.497),tip=piece(k,.918)
    const l=piece(k-1,1),t=piece(k,1),h=piece(k+1,1)
    m.tri(center,b,a,i%2?ochre:cream,T.ashlar)
    m.tri(a,b,tip,blue,T.ceramic)
    m.quad(a,tip,t,l,i%2?cream:ochre,T.ashlar)
    m.quad(tip,b,h,t,i%2?ochre:cream,T.ashlar)
  }
}
