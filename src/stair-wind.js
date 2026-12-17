import {scale} from './geo.js'
import {T} from './mesh.js'
import {arc,spiralPoint,onStair,spiralTangent,windClear,pendantHeight} from './stair-frame.js'

// Sweep the round grasping section with a ring normal to the helix.
// Shared vertices at the joints leave no cracks or exposed end grain.
function roundRail(m,s,radius,y,rise,r,color,material,fine){
  const segments=s.steps*(m.coarse?1:Math.ceil(2*arc*radius/s.steps/.114))
  const sides=fine?10:6,base=m.n
  const slope=rise/(2*arc*radius),vertical=1/Math.hypot(1,slope)
  const length=Math.hypot(2*arc*radius,rise)
  for(let i=0;i<=segments;i++){
    const t=i/segments,angle=arc*(1-2*t)
    const [x,z]=spiralPoint(s,angle,radius),[dx,dz]=spiralTangent(s,angle)
    for(let j=0;j<sides;j++){
      const a=j*2*Math.PI/sides,C=Math.cos(a),Y=vertical*Math.sin(a)
      const X=-dz*C-dx*slope*Y,Z=dx*C-dz*slope*Y
      const p=[x+r*X,y+rise*t+r*Y,z+r*Z]
      m.vertex(p,[X,Y,Z],j/sides,length*t,material,color)
      if(!i)continue
      const k=base+i*sides,u=k+j,v=k+(j+1)%sides
      m.indices.push(u-sides,v-sides,u,u,v-sides,v)
    }
  }
}

// One shaft, a bottom flange and a collar carrying each tapered step.
// Timber caps sit on short steel brackets, with a slender tie between
// adjoining outer ends. There is no faceted wall around the spiral.
export function spiral(m,s,y,c,level){
  const {steps:n,half:w,core:r,rise:h}=s
  const a=2*arc/n,b=h/n,rail=w-.047,top=level===s.levels-1
  const metal=c.metal,grip=c.timber?c.handle:c.metal
  const material=c.timber?T.banister:T.metal
  const center=onStair(s,w,0),fine=!m.coarse&&!m.lightDetail
  const point=(i,rad)=>spiralPoint(s,arc-i*a,rad)
  const p=(i,rad,k)=>{const [x,z]=point(i,rad);return [x,y+k,z]}
  const radius=r+.013
  const stock=c.timber?c.oak:metal,post=m.n
  m.pole(center,y,top?1.047:h,r,metal,T.metal,m.coarse?8:16,r,top)
  if(!level){
    m.pole(center,y,.021,r+.094,metal,T.metal,14)
    m.pole(center,y+.019,.112,r+.038,metal,T.metal,12,r+.008)
    if(fine)for(let i=0;i<5;i++)m.pole(spiralPoint(s,i*Math.PI*.4,r+.069),y+.021,.017,.014,c.edge,T.metal,6)
  }else{
    m.pole(center,y,.068,r+.03,metal,T.metal,12,r+.011)
    m.pole(center,y+1.041,.034,r+.012,grip,material,14,r)
  }
  m.stairMark?.(post,'solidNewel')
  const gripHeight=1.06
  for(let i=0;i<n;i++){
    const end=(i+1)*b,t=c.timber?.051:.038
    if(!top){
      // Split the arc into small chords so the curved edge follows the
      // handrail. Extend each wedge over the one below it at the nose.
      const pieces=m.coarse?1:3,start=m.n
      const front=i-.039,side=r-.011
      for(let j=0;j<pieces;j++){
        const k=front+1.039*j/pieces,l=front+1.039*(j+1)/pieces
        const A=p(k,side,end),B=p(k,w,end),C=p(l,w,end),D=p(l,side,end)
        const e=p(k,side,end-t),f=p(k,w,end-t),g=p(l,w,end-t),u=p(l,side,end-t)
        const tone=scale(c.tread,1-((i*17)%9)*.013)
        m.quad(A,B,C,D,tone,c.steel?T.treadPlate:T.banister,w-r,a*w/pieces,[0,1,0])
        m.quad(e,u,g,f,scale(tone,.774),material,w-r,a*w/pieces)
        m.quad(f,g,C,B,stock,material,a*w/pieces,t)
        if(!j)m.quad(e,f,B,A,stock,material,w-r,t)
        if(j===pieces-1)m.quad(g,u,D,C,stock,material,w-r,t)
      }
      m.stairMark?.(start,'winder','tread','step')
      const z=end-t
      m.pole(center,y+z-.073,.069,radius,metal,T.metal,12,radius,false)
      m.pole(center,y+z-.009,.012,radius+.009,c.edge,T.metal,12)
      m.beam(p(i+.5,r,z-.044),p(i+.5,rail,z-.019),.035,metal,T.metal,6,.02,true)
      if(fine){
        m.beam(p(i-.019,radius,end-.007),p(i-.019,w-.006,end-.007),.007,grip,material,6)
        m.pole(point(i+.5,w-.127),y+z-.045,.045,.011,c.edge,T.metal,6)
      }
      // Land the handrail at the cylinder on the first and last tread.
      const posts=m.coarse?1:Math.ceil(a*rail/.119)
      for(let j=0;j<posts;j++){
        const v=i+j/posts
        const base=j?end:end-b-.014,top=gripHeight+b*v
        const width=j?.009:.015
        m.pole(point(v,rail),y+base,top-base,width,metal,T.metal,6,width,false)
        if(!j&&fine)m.pole(point(v,rail),y+end,.028,.027,metal,T.metal,7,.018)
      }
    }else{
      // Upper level guard on the slab itself. Finish every quadrant
      // with a load-bearing upright and an independent bottom rail.
      const x=w+.038,segments=m.coarse?1:Math.ceil(x*a/.116)
      for(let j=0;j<segments;j++){
        const k=i+j/segments
        const post=!j&&i%4===0
        m.pole(point(k,x),y+(post?0:.071),post?1.016:.94,post?.024:.01,metal,T.metal,5)
        if(post)m.pole(point(k,x),y,.024,.06,metal,T.metal,9)
      }
    }
  }
  if(top){
    const x=w+.038
    roundRail(m,s,x,y+1.011,0,.031,grip,material,fine)
    if(!m.coarse)roundRail(m,s,x,y+.077,0,.017,metal,T.metal,false)
    m.beam(p(0,r,1.011),p(0,x,1.011),.031,grip,material,8)
    const segments=Math.ceil((x-r)/(m.coarse?.236:.118))
    for(let i=1;i<segments;i++)m.pole(point(0,r+i*(x-r)/segments),y,1.02,.011,metal,T.metal,5)
    m.pole(point(n,x),y,1.024,.027,metal,T.metal,8)
    m.pole(point(n,x),y,.037,.067,metal,T.metal,9,.04)
    m.beam(p(n,x,1.011),p(n,rail,gripHeight),.032,grip,material,8)
  }else{
    const bend=m.n
    roundRail(m,s,rail,y+gripHeight,h,.031,grip,material,fine)
    m.stairMark?.(bend,'wreath','handrail')
    // End the screen below a tread, where the remaining headroom runs
    // out. The upper quarter of the spiral stays open at ground level.
    const k=windClear(s),end=k*b-(c.timber?.051:.038)
    const bars=m.coarse?3:5
    for(let j=0;j<bars;j++){
      const q=point(k,rail-(rail-r)*(j/bars)),width=j?.012:.025
      m.pole(q,y,end,width,metal,T.metal,7,width,false)
      if(!j)m.pole(q,y,.046,.052,metal,T.metal,8,.037)
    }
    m.beam(p(k,r,.057),p(k,rail,.057),.018,metal,T.metal,6)
    for(const [i,k] of [[0,0],[n,h]]){
      const q=point(i,rail)
      m.pole(q,y+k,1.092,.035,metal,T.metal,9)
      m.pole(q,y+k,.046,.068,metal,T.metal,9,.045)
      if(s.railing==='turned'){
        m.pole(q,y+k+.949,.033,.046,c.handle,material,9)
        m.pole(q,y+k+1.088,.047,.049,c.oak,material,9,.032)
      }
    }
    // Pendant over the inside curve. Clear of the slab, rail and head
    // of a person on the steepest part of the climb.
    const q=point(n/2,w*.559),base=pendantHeight(s)
    m.pole(q,y+h+base+.198,s.ceiling-base-.202,.008,metal,T.metal,5)
    m.pole(q,y+h+s.ceiling-.052,.055,.079,metal,T.metal,9)
    m.pole(q,y+h+base+.13,.079,.152,metal,T.metal,11,.029)
    m.pole(q,y+h+base+.016,.118,.072,0xffdb9c,T.light,11,.124)
    m.pole(q,y+h+base,.021,.084,c.edge,T.brass,9)
  }
}
