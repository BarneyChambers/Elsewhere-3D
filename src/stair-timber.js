import {stairCarriage} from '../Elsewhere/src/stair-concepts.js'
import {scale} from './geo.js'
import {span,T} from './mesh.js'
import {fittingFrame} from './fitting-tools.js'

// A domestic flight is built between strings. The board projects over
// the face of the riser, with its rounded arris and small cove below.
// Everything in this module is measured in metres in the uphill frame.
export function timberFrame(g,s,f,c){
  const {m,q,pt,y,box}=g,{run,rise,half,steps,base}=f
  const {cut,board:t,paint,trim:lip}=s.design.section
  const {open}=s.design,b=rise/steps,a=run/steps
  const skin=paint?T.solid:T.banister
  const r=(x,v,X,V,width,h,color,material)=>span(m,q(x,v),q(X,v),f.v,
    y+b+lip*b/a+x*b/a+V,y+b+lip*b/a+X*b/a+V,width,h,color,material)
  const bottom=-b-.048
  if(stairCarriage(s))carriage(g,s,f,c)
  if(!open){
    // The return has a real plastered soffit. Its lower end sits behind
    // the landing trimmer, its upper end meets the stairwell header.
    const h=half*2-.049
    r(.015,0,run,bottom,h,.145,scale(c.under,.936),T.limewash)
    if(base>0||s.kind==='straight'&&s.design.side==='lined'){
      const head=m.n
      box(run-.048,0,rise-.243,.096,.216,h+.051,c.joinery,skin,0,true)
      m.stairMark?.(head,'apron')
    }
  }
  for(const sign of [-1,1]){
    const start=m.n,wall=f.outer===sign&&wallSide(s,f)
    // The wall already occupies the outside 55–62 mm of the flight.
    // House the tread on its room face and let the bead clear the skirt.
    const z=sign*(half-(wall?.087:.032))
    const housed=!cut||wall
    if(housed){
      // Continuous housed board with a beaded top edge. The treads and
      // risers end in the groove, rather than projecting through the wall.
      const x=.022,X=run-a+.021
      r(x,z,X,.049,.045,.323,c.joinery,skin)
      if(!m.coarse)r(x,z,X,.061,.054,.016,c.joinery,skin)
      box((X+run)*.5,z,rise-.262,run-X,.314,.045,c.joinery,skin,0,true)
    }else{
      r(.028,z,run,-b-t,.055,.153,c.joinery,skin)
      if(!m.coarse)for(let i=0;i<steps;i++){
        const x=i*a,k=b*(i+1)-t
        for(const side of [-.028,.028]){
          const v=z+side
          m.tri(pt(x,v,k-b-.002),pt(x,v,k),pt(x+a,v,k),c.joinery,skin,a,b)
        }
        m.wall(q(x,z-.028),q(x,z+.028),y+k-b,b,c.joinery,skin)
      }
    }
    if(!open&&!m.coarse)r(.036,z,run,bottom-.122,.064,.041,c.joinery,skin)
    m.stairMark?.(start,'string',wall?'wallString':'faceString',!housed&&'openString')
  }
}

// A full-length carriage shares the pitch and thickness of the strings.
// Each bracket sits on the inclined member and meets the underside of
// one plank. The open gaps remain visible between individual brackets.
export function carriage({m,q,pt,box,y},s,f,c){
  const {run,rise,steps}=f,a=run/steps,b=rise/steps,t=s.design.section.board
  const first=m.n,w=.055,r=w/2,skin=T.banister,colour=c.dark
  span(m,q(0,0),q(run,0),f.v,y-t,y+rise-t,w,.151,colour,skin)
  if(!m.coarse)for(let i=0;i<steps;i++){
    const x=i*a,k=(i+1)*b-t
    for(const sign of [-1,1]){
      const z=sign*r
      m.tri(pt(x,z,k-b),pt(x,z,k),pt(x+a,z,k),c.joinery,skin,b,a)
    }
    m.wall(q(x,-r),q(x,r),y+k-b,b,c.joinery,skin)
    if(!m.lightDetail){
      // The two short cleats tie the bracket to the board above.
      for(const sign of [-1,1]){
        const z=sign*(r+.016)
        box(x+.081,z,k-.036,.085,.036,.032,c.handle,skin,0,true)
      }
    }
  }
  box(run-.036,0,rise-t-.183,.072,.159,.119,c.joinery,skin,0,true)
  m.stairMark?.(first,'carriage')
}

export function wallSide(s,f){
  if(s.kind==='wind')return false
  return f.outer&&!!(f.base?s.wallHigh:s.wallLow)
}

export function timberStep(g,s,f,c,i,tone){
  const {m,pt,q,y,box}=g,{steps,run,rise,half}=f
  const {cut,board:t,trim:lip,paint}=s.design.section
  const {open}=s.design,b=rise/steps,a=run/steps,x=i*a,h=b*(i+1)
  const w=half-(cut?.003:.041),end=x+a
  const X=x-lip
  if(i===0&&f.base===0&&s.roundStart){
    const start=m.n
    starter(g,s,f,c,tone,w)
    m.stairMark?.(start,'commode','bullnose')
  }
  const U=(i*.379)%1,board=m.n
  // One continuous plank, including the leading edge. Leave the
  // overhang visible from below on open flights.
  const A=pt(X,-w,h),B=pt(X,w,h),C=pt(end,w,h),D=pt(end,-w,h)
  m.quad(A,B,C,D,tone,T.oakTread,2*w,1,[0,1,0],U,0)
  m.stairMark?.(board,'tread')
  const e=pt(X,-w,h-t),j=pt(X,w,h-t),k=pt(end,w,h-t),l=pt(end,-w,h-t)
  m.quad(A,D,l,e,tone,T.banister,t,a+lip)
  m.quad(B,j,k,C,tone,T.banister,t,a+lip)
  if(open||!m.coarse){
    m.quad(e,l,k,j,scale(tone,.73),T.banister,a+lip,2*w)
    if(open)m.quad(l,D,C,k,tone,T.banister,2*w,t)
  }
  const nose=m.n
  if(m.coarse)m.wall(q(X,-w),q(X,w),y+h-t,t,tone,T.banister)
  else{
    const radius=Math.min(.012,t*.42)
    let p=e,v=j
    for(const [dx,dy] of [[-.78*radius,.004],[-radius,radius],[-radius,t-radius],[-.78*radius,t-.004],[0,t]]){
      const P=pt(X+dx,-w,h-t+dy),V=pt(X+dx,w,h-t+dy)
      m.quad(p,v,V,P,tone,T.banister,2*w,dy)
      if(p!==e){m.tri(e,p,P,tone,T.solid);m.tri(j,V,v,tone,T.solid)}
      p=P;v=V
    }
  }
  m.stairMark?.(nose,'nosing')
  if(open)return
  const riser=m.n
  const width=w-(cut?.033:0)
  const face=paint?c.enamel:scale(tone,.803)
  m.wall(q(x,-width),q(x,width),y+h-b,b-t,face,paint?T.paintedRiser:T.banister,2*width,1)
  if(!m.coarse){
    box(x-.006,0,h-t-.013,.013,.014,width*2,scale(face,.784),paint?T.solid:T.banister)
    box(x-.012,0,h-t-.005,.013,.006,width*2,scale(face,.87),paint?T.solid:T.banister)
  }
  m.stairMark?.(riser,'riser')
}

// A plastered cheek below the rake reads as a wall on the other side
// of the stair. The cap and base follow the surrounding room skirting.
export function stairCheek(m,s,f,y,c,sign){
  const {pt,q,box}=fittingFrame(m,f,y)
  const under=s.bay&&f.base+f.rise===s.rise?s.bay:0
  const r=f.run-under,z=sign*(f.half-.028),b=f.base
  const delta=.196,pitch=f.rise/f.run,a=Math.max(0,(delta-b)/pitch)
  const top=b+pitch*r-delta
  if(top<=0)return
  const V=pt(a,z,Math.max(.006,b-delta))
  m.quad(pt(a,z,0),pt(r,z,0),pt(r,z,top),V,c.under,T.limewash,r,top)
  const start=Math.max(a,(delta+.106-b)/pitch)
  if(start>=r)return
  box((start+r)/2,z,.005,r-start,.115,.038,c.enamel,T.solid)
  if(!m.coarse)box((start+r)/2,z,.116,r-start,.019,.043,c.enamel,T.solid)
  const t=b+pitch*a-delta
  span(m,q(a,z),q(r,z),f.v,y+t+.058,y+top+.058,.039,.063,c.joinery,c.paint?T.solid:T.banister)
}

// A rounded starter is a real, wider first step. The riser follows
// the curve at a smaller radius and the overhang returns into the board.
export function starter(g,s,f,c,tone,w){
  const {m,pt}=g,{board,trim,paint}=s.design.section
  const a=f.run/f.steps,b=f.rise/f.steps
  const mid=(a-trim)/2,R=(a+trim)*.5,r=R-trim
  const n=m.coarse?6:16,top=pt(mid,w,b),bottom=pt(mid,w,b-board)
  const q=(i,rad,y)=>pt(mid-rad*Math.cos(i*Math.PI/n),w+rad*Math.sin(i*Math.PI/n),y)
  const ink=paint?c.enamel:scale(tone,.871)
  for(let j=0;j<n;j++){
    const A=q(j,R,b),B=q(j+1,R,b),D=q(j,R,b-board),C=q(j+1,R,b-board)
    m.tri(top,A,B,tone,T.banister,.072,.141)
    m.quad(D,C,B,A,tone,T.banister,.044,board)
    m.tri(bottom,C,D,scale(tone,.667),T.banister,.053,.114)
    m.quad(q(j,r,0),q(j+1,r,0),q(j+1,r,b-board),q(j,r,b-board),ink,
      paint?T.paintedRiser:T.banister,.033,1)
  }
}
