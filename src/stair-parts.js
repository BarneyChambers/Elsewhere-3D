import {span,T} from './mesh.js'
import {roll,scale} from './geo.js'
import {timberFrame,timberStep} from './stair-timber.js'
import {fittingFrame} from './fitting-tools.js'

// Every frame is oriented uphill. The final tread meets the landing at
// exactly its top elevation. A shallow lip projects towards the lower step.
export function flight(m,s,f,y,c){
  const {steps:n,run,rise,half}=f,d=s.design
  const g=fittingFrame(m,f,y+f.base),{q,pt,box,flat,rod}=g
  const a=run/n,b=rise/n,w=2*half-.012,v=w/2
  const t=c.timber?d.section.board:c.solid?.049:c.steel?.037:d.frame==='folded'?.114:.055
  const lip=c.timber?d.section.trim:c.steel?.019:d.frame==='folded'?.009:.029,deck=c.solid?.148:.071
  const fine=!m.coarse&&!m.lightDetail,finish=c.steel?T.treadPlate:c.skin
  const support=(z,width,below,h,color,mat)=>span(m,q(0,z),q(run,z),f.v,
    y+f.base-below,y+f.base+rise-below,width,h,color,mat)
  if(c.timber)timberFrame(g,s,f,c)
  else if(c.solid){
    // The stone section is cut through each step. Precast and plastered
    // stairs have a continuous inclined waist under their step blocks.
    if(d.frame!=='stone')support(0,w,t,deck,c.string,T.slab)
  }else if(d.frame!=='folded'){
    for(const sign of [-1,1]){
      const z=sign*(v-(c.cane?.129:.083))
      if(c.cane){
        rod(0,z,-.078,run,z,rise-.078,.074,c.dark,T.wood,7)
      }else if(c.steel){
        support(z,.036,t-.006,.185,c.metal,T.metal)
        for(const off of [t-.016,t+.16])support(z,.135,off,.022,c.metal,T.metal)
      }else{
        support(z,.083,t,.143,c.string,T.wood)
      }
    }
  }
  for(let i=0;i<n;i++){
    const start=m.n,x=i*a,h=(i+1)*b,center=x+(a-lip)/2
    const shade=roll(d.seed,142+i+(f.base?64:0))
    const tone=scale(c.tread,.94+shade*.12-d.wear*.05)
    if(c.timber){
      timberStep(g,s,f,c,i,tone)
      m.stairMark?.(start,'step','flier')
      if(d.runner){
        if(m.coarse)flat(center,0,h+.006,a+lip,w*.665,c.textile,T.cloth)
        else carpet(g,c,x,a,h,b,w,lip,t,fine)
      }
      continue
    }
    // The spandrel has a continuous raking underside, including where
    // the adjoining blocks lap one another. Only the nosing projects.
    if(d.frame==='stone'){
      const depth=.109,low=h-b-depth,high=h-depth
      const A=pt(x,-v,low),B=pt(x+a,-v,high),C=pt(x+a,v,high),D=pt(x,v,low)
      m.quad(A,B,C,D,scale(tone,.816),T.slab,Math.hypot(a,b),w)
      for(const side of [-v,v]){
        const L=pt(x,side,low),R=pt(x+a,side,high)
        const P=pt(x,side,h),Q=pt(x+a,side,h)
        if(side<0)m.quad(L,P,Q,R,tone,T.slab,b,a)
        else m.quad(R,Q,P,L,tone,T.slab,b,a)
        m.wall(q(x-lip,side),q(x,side),y+f.base+h-t,t,tone,T.slab)
      }
      if(i===n-1)m.wall(q(run,v),q(run,-v),y+f.base+high,depth,c.string,T.slab)
      m.stairMark?.(start,'spandrel')
      const nose=m.n
      m.wall(q(x-lip,-v),q(x-lip,v),y+f.base+h-t,t,tone,T.slab)
      m.quad(pt(x-lip,-v,h-t),pt(x,-v,h-t),pt(x,v,h-t),pt(x-lip,v,h-t),
        scale(tone,.749),T.slab,lip,w)
      m.stairMark?.(nose,'nosing')
      const board=m.n
      flat(center,0,h,a+lip,w,tone,T.slab,0,a+lip,w)
      m.stairMark?.(board,'tread')
    }else if(!m.coarse&&c.solid){
      const top=h-t,root=top-b
      m.tri(pt(x,-v,root),pt(x,-v,top),pt(x+a,-v,top),c.string,c.skin,a,b)
      m.tri(pt(x,v,root),pt(x+a,v,top),pt(x,v,top),c.string,c.skin,a,b)
    }
    if(d.frame!=='stone'){
      if(m.coarse){
        flat(center,0,h,a+lip,w,tone,c.skin,0,a+lip,w)
        m.wall(q(x-lip,-v),q(x-lip,v),y+f.base+h-t,t,tone,c.skin)
        for(const side of [-v,v])m.wall(q(x-lip,side),q(x+a,side),y+f.base+h-t,t,c.string,c.skin)
      }else if(c.cane){
        const pitch=(a+lip)/4
        for(let k=0;k<4;k++)box(x-lip+pitch*(k+.5),0,h-t,pitch-.005,t,w,scale(tone,1-k*.046),T.wood,0,true)
        for(const z of [-v+.129,v-.129])for(const shift of [-.015,.015])
          box(x+a*.42+shift,z,h-t-.021,.013,t+.024,.096,0x725135,T.cloth)
      }else if(d.frame==='folded'){
        // Chamfered sandwich tread. Its steel core is housed in the
        // bearing wall. The slight recess is visible below the oak cap.
        box(center,0,h-t+.008,a+lip-.004,t-.014,w-.003,tone,T.banister,0,true)
        box(center,0,h-t,a+lip-.016,.009,w-.012,c.handle,T.banister,0,true)
        box(center,0,h-.007,a+lip,.007,w,tone,T.banister,0,true)
        box(x+a*.466,v-.151,h-t-.017,a*.681,.025,.301,c.metal,T.metal,0,true)
        rod(x+a*.511,-v-.048,h-t*.49,x+a*.511,-v+.064,h-t*.49,.024,c.edge,T.metal,9,.023,true)
        if(fine)rod(x+a*.511,-v-.052,h-t*.49,x+a*.511,-v-.035,h-t*.49,.009,c.metal,T.metal,6,.008,true)
      }else{
        box(center,0,h-t,a+lip,t,w,tone,c.skin,0,true)
        if(c.steel)flat(center,0,h+.0015,a+lip-.006,w-.014,tone,finish,0,a+lip,w)
      }
    }
    if(d.frame!=='stone')m.stairMark?.(start,'tread',d.frame==='folded'&&'hanging')
    if(!d.open){
      const riser=m.n
      const face=c.solid&&d.frame==='stone'?.002:.007
      m.wall(q(x-face,-v),q(x-face,v),y+f.base+h-b,b-t+.001,c.riser,
        d.glazed?T.riserTile:c.solid?T.slab:c.skin,d.glazed?Math.round(w/.153):w/1.5,d.glazed?1:b)
      if(!m.coarse&&!c.solid)for(const z of [-v,v]){
        m.wall(q(x-.006,z),q(x+.019,z),y+f.base+h-b,b-t,c.riser,c.skin)
      }
      m.stairMark?.(riser,'riser')
    }
    m.stairMark?.(start,'step','flier',d.frame==='stone'&&'stone')
    if(m.coarse){
      if(d.runner)flat(center,0,h+.006,a+lip,w*.665,c.textile,T.cloth)
      continue
    }
    if(d.frame!=='stone'){
      // Fold the metal return down over the fascia. Bind split bamboo
      // with a round leading pole and finish a wall-hung oak block with
      // an eased wooden lip. Keep a profile at the intermediate LOD.
      const nose=m.n,r=c.cane?.014:c.solid?.011:.007
      if(c.steel)m.wall(q(x-lip-.001,-v),q(x-lip-.001,v),y+f.base+h-.021,.02,c.edge,T.metal)
      else if(!fine&&c.solid){
        // On large apartment floors a single bevel reads more clearly
        // than a low-sided cylinder buried halfway inside the slab.
        const x0=x-lip
        m.quad(pt(x0,-v,h),pt(x0,v,h),pt(x0-r,v,h-r),pt(x0-r,-v,h-r),scale(tone,1.052),c.skin,w,r)
        m.quad(pt(x0-r,-v,h-r),pt(x0-r,v,h-r),pt(x0,v,h-2*r),pt(x0,-v,h-2*r),tone,c.skin,w,r)
      }else rod(x-lip,-v,h-r,x-lip,v,h-r,r,scale(tone,1.052),d.frame==='folded'?T.banister:c.skin,fine?7:4,r,true)
      m.stairMark?.(nose,'nosing')
    }else if(fine){
      rod(x-lip,-v,h-.011,x-lip,v,h-.011,.011,scale(tone,1.09),c.skin,6,.011,true)
    }
    if(d.runner)carpet(g,c,x,a,h,b,w,lip,t,fine)
    else if(d.wayfinding||c.steel||d.trim==='ribbed'){
      const edge=d.wayfinding?c.accent:c.metal
      flat(x+.006,0,h+.003,.043,w-.024,edge,T.solid)
      flat(x+.006-lip,0,h+.004,.012,w-.015,d.clinic?0xf0b340:0xe6cf8a,T.metal)
      if(fine&&d.trim==='ribbed')for(const off of [.051,.074])flat(x+off,0,h+.003,.008,w-.063,c.metal,T.metal)
    }else if(fine&&d.trim==='brass')flat(x+.009-lip,0,h+.002,.016,w-.038,c.edge,T.brass)
    if(fine&&c.steel){
      // Angle cleats and the projecting heads of their through bolts.
      for(const sign of [-1,1]){
        const z=sign*(v-.079)
        box(x+a*.408,z,h-.089,a*.811,.053,.113,c.metal,T.metal,0,true)
        rod(x+a*.36,z,h-.067,x+a*.36,z+sign*.069,h-.067,.019,c.edge,T.metal,6,.019,true)
      }
    }
    // Wear follows the walking line and the edge touched by heels. A
    // refurbished stair can contain a single visibly replaced board.
    if(fine&&d.wear>.29&&!d.runner&&shade<d.wear){
      const z=(shade-.46)*.24,l=w*(.15+shade*.22)
      for(const side of [-1,1])flat(x+.071,z+side*.113,h+.0045,.026,l*.43,scale(tone,1.15),c.skin)
    }
  }
}


// Match the weave across the riser, leading edge and horizontal run.
// The rod is on the lower tread, just ahead of the carpet on the riser.
function carpet({m,pt,rod},c,x,a,h,b,w,lip,t,fine){
  const start=m.n,edge=x-lip-.015,r=w*.332,phase=h+x+a
  const A=pt(edge,-r,h+.008),B=pt(edge,r,h+.008)
  m.quad(A,B,pt(edge+a,r,h+.008),pt(edge+a,-r,h+.008),c.textile,T.stairCarpet,1,a,[0,1,0],0,phase-a)
  m.quad(pt(edge,-r,h-b+.008),pt(edge,r,h-b+.008),B,A,c.textile,T.stairCarpet,1,b,null,0,phase-a-b)
  for(const z of [-r,r])m.quad(pt(edge,z,h-t),pt(edge+a,z,h-t),pt(edge+a,z,h+.008),pt(edge,z,h+.008),c.textile,T.cloth)
  m.stairMark?.(start,'carpet','runner')
  const rodStart=m.n,y=h-b+.029
  rod(edge-.018,-r-.074,y,edge-.018,r+.074,y,.012,c.edge,T.brass,6,.012,true)
  if(fine)for(const sign of [-1,1]){
    const z=(r+.045)*sign
    rod(edge-.018,z,y,edge-.018,z+.043*sign,y,.022,c.edge,T.brass,7,.009,true)
    rod(edge-.018,z,y,edge+.027,z,y-.014,.017,c.dark,T.metal,5)
  }
  m.stairMark?.(rodStart,'rods')
}
