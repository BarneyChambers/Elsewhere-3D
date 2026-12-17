import {T} from './mesh.js'
import {scale} from './geo.js'
import {arc,onStair,spiralPoint} from './stair-frame.js'

// Each tread is cut from one tapered stone. Its inner drum is one rise
// deep. Laying these ends directly on one another forms the newel.
// The front is the thick end of the triangular section, and the thinner
// tail keys into the next block. Preserve the same soffit at both LODs.
export function turretStep(m,s,y,c,i){
  const {half:w,core:r,steps:n}=s,b=s.rise/n,a=2*arc/n,top=(i+1)*b
  const center=onStair(s,w,0),start=m.n
  const shade=1-.018*((s.seed+7*i)%6)
  const tone=scale(c.tread,shade),dark=scale(tone,.73)
  const mat=T.dressedStone,sides=m.coarse?12:24
  const point=(t,v,h)=>{
    const [x,z]=spiralPoint(s,arc-(i+t)*a,v)
    return [x,y+h,z]
  }
  // Two small chamfers expose the bed joint even on an unpainted shaft.
  m.pole(center,y+i*b+.006,b-.012,r,tone,mat,sides,r,false)
  m.pole(center,y+i*b,.006,r-.006,dark,mat,sides,r,!i)
  m.pole(center,y+top-.006,.006,r,tone,mat,sides,r-.006,i===n-1)
  m.stairMark?.(start,'solidNewel')
  const pieces=m.coarse?1:3,inner=r-.012
  for(let j=0;j<pieces;j++){
    const k=j/pieces,l=(j+1)/pieces
    const h=top-.085-(1-k)*b,H=top-.085-(1-l)*b
    const A=point(k,inner,top),B=point(k,w,top),C=point(l,w,top),D=point(l,inner,top)
    const e=point(k,inner,h),f=point(k,w,h),g=point(l,w,H),u=point(l,inner,H)
    const face=m.n
    m.quad(A,B,C,D,tone,mat,w-r,a*w/pieces,[0,1,0],0,k*a*w)
    m.stairMark?.(face,'tread')
    m.quad(e,u,g,f,scale(tone,.845),mat,a*w/pieces,w-r,null,k*a*w)
    m.quad(f,g,C,B,tone,mat,a*w/pieces,b,null,k*a*w)
    if(!j){
      const riser=m.n
      m.quad(e,f,B,A,scale(tone,.936),mat,w-r,b)
      m.stairMark?.(riser,'riser')
      if(!m.coarse){
        // A fine round arris catches the light along each leading edge.
        m.beam(point(0,r,top-.014),point(0,w-.005,top-.014),.013,tone,mat,8,.013,true)
      }
    }
    if(j===pieces-1&&i===n-1)m.quad(g,u,D,C,dark,mat,w-r,.085)
    // The exposed edge is deepened to a raking moulding. Keep its
    // underside clear of the screen that closes off the low treads.
    if(!m.coarse){
      m.beam(point(k,w-.011,h+.009),point(l,w-.011,H+.009),.033,dark,mat,7)
      m.beam(point(k,w-.003,h+.042),point(l,w-.003,H+.042),.016,tone,mat,7)
    }
  }
  m.stairMark?.(start,'turret','stone','winder','step')
}

export function turretEnd(m,s,c,y,top){
  const r=s.core,center=onStair(s,s.half,0),n=m.coarse?12:24
  const ring=(h,d,a,b,shade=1)=>m.pole(center,y+h,d,r+a,scale(c.tread,shade),T.dressedStone,n,r+b,true)
  const start=m.n
  if(!top){
    ring(0,.054,.072,.072,.83)
    ring(.054,.058,.071,.005)
  }else{
    ring(0,.082,.035,.014,.85)
    ring(.08,.869,.014,.004)
    ring(.949,.058,.004,.049,.84)
    ring(1.007,.059,.049,.049)
    ring(1.066,.025,.049,.021)
  }
  m.stairMark?.(start,top?'landingNewel':'newel')
}
