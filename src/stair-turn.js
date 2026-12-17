import {add,at,dist,normal,scale,sub,unit} from './geo.js'
import {T,span} from './mesh.js'
import {fittingFrame} from './fitting-tools.js'
import {lowerRise,onStair} from './stair-frame.js'
import {timberPost} from './stair-balustrade.js'

// Four radial cuts meet two squares. The inner one is the solid newel,
// the outer one is the wall lining. Both change faces on the diagonal.
// The first and last cut are normal to the two adjoining straight runs.
export function turningFlight(m,s,y,c){
  const {run:r,turn:w,half,winders:n,core}=s,L=half-w
  const {trim:lip,paint,board:t,cap}=s.design.section,skin=paint?T.solid:T.banister
  const rise=lowerRise(s),b=rise/s.steps,upper=s.rise-rise
  const {box,q}=fittingFrame(m,s,y),origin=q(r,L)
  const cut=(i,extent)=>{
    const a=Math.PI*.5*i/n,x=Math.sin(a),z=Math.cos(a),d=extent/Math.max(x,z)
    return q(r+d*x,L+d*z)
  }
  const frame=m.n,throat=core*2
  box(r,L,0,throat,upper+.058,throat,c.joinery,skin,0,true)
  box(r,L,upper+.049,throat+.023,.032,throat+.023,c.handle,T.banister)
  box(r,L,upper+.079,throat-.04,.029,throat-.04,c.joinery,skin)
  box(r,L,0,throat+.041,.123,throat+.041,c.joinery,skin)
  timberPost(m,s,c,origin,s.u,y+upper+.103,b+(.032+lip)*rise/r+cap-.134)
  m.stairMark?.(frame,'newel','landingNewel')
  for(let i=0;i<n;i++){
    const first=m.n,h=y+rise+b*(i+1),a=cut(i,core-.001),u=cut(i,w-.055)
    const d=cut(i+1,core-.001),v=cut(i+1,w-.055)
    const dir=unit(sub(u,a)),down=normal(dir),A=add(a,down,lip),B=add(u,down,lip)
    const tone=scale(c.oak,.929+.039*((s.seed+i)%4))
    const board=m.n
    m.quad(at(A,h),at(B,h),at(v,h),at(d,h),tone,T.oakTread,dist(a,u),1,[0,1,0],i*.37)
    m.stairMark?.(board,'tread')
    const nose=m.n
    m.wall(A,B,h-t,t,tone,T.banister,dist(a,u),t)
    m.quad(at(A,h-t),at(a,h-t),at(u,h-t),at(B,h-t),scale(tone,.71),T.banister,lip,dist(a,u))
    if(!m.coarse)m.beam(at(A,h-.012),at(B,h-.012),.011,tone,T.banister,7)
    m.stairMark?.(nose,'nosing')
    const face=m.n
    m.wall(a,u,h-b,b-t+.001,paint?c.enamel:scale(tone,.809),paint?T.paintedRiser:T.banister,dist(a,u),1)
    if(!m.coarse)span(m,a,u,down,h-t+.001,h-t+.001,.024,.012,c.joinery,skin)
    m.stairMark?.(face,'riser')
    // Close the sloping underside up to the receiving face at the exit.
    m.quad(at(a,h-b-.17),at(d,h-.17),at(v,h-.17),at(u,h-b-.17),c.under,T.limewash)
    m.stairMark?.(first,'step','winder')
    const edge=m.n,axis=i<n/2?s.v:s.u
    const outer=cut(i,w-.079),end=cut(i+1,w-.079)
    span(m,outer,end,axis,h+.053,h+.053,.047,b+.087,c.joinery,skin)
    m.stairMark?.(edge,'string','wallString')
  }
  // Change the direction of the outboard grip above the diagonal. Carry
  // both ends into the brackets of the adjacent wall-mounted handrails.
  const start=m.n,rail=w-.139
  const heights=[rise+cap-.031,upper+b+(.104+lip)*rise/r+cap-.031]
  const heightsAt=t=>y+heights[0]+(heights[1]-heights[0])*t
  const a=onStair(s,r-.102,L+rail),p=onStair(s,r+rail,L+rail),d=onStair(s,r+rail,L-.104)
  for(const [j,[A,B,out]] of [[a,p,s.v],[p,d,s.u]].entries()){
    const h=heightsAt((j+.5)/2),mid=add(A,sub(B,A),.5)
    m.beam(at(A,heightsAt(j/2)),at(B,heightsAt((j+1)/2)),.029,c.handle,T.banister,10,.029,true)
    if(m.coarse)continue
    const clip=m.n
    m.beam(at(mid,h-.081),at(mid,h-.018),.011,c.metal,T.metal,6)
    m.beam(at(mid,h-.077),at(add(mid,out,.094),h-.077),.012,c.metal,T.metal,6)
    m.stairMark?.(clip,'bracket')
  }
  m.stairMark?.(start,'handrail')
}
