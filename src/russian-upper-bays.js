import {at,dot,scale} from './geo.js'
import {T} from './surfaces.js'

// A timber gallery under a small cross gable. The boards frame complete
// top-floor openings. Keep the back of the raised roof outside the rain
// channel so the original sheet, drainage and walkable pitch stay intact.
export function upperBay(w,roof,a,runs){
  if(roof.shell?.shape!=='skillion'||roof.rise<.97||runs.length)return
  if(w.index&&Math.abs(dot(roof.u,w.u))<.999)return
  const {len,cols,levels,gap,dy}=w
  if(levels<2||cols<3||gap<1.77||!(dy>3.109))return
  const step=len/cols,span=cols%2&&cols>3?3:2
  const first=Math.floor((cols-span)/2)+(cols===3?a.seed%2:0)
  const mid=(first+span*.5)*step,half=span*step*.5-(cols===3?.241:.163)
  const depth=Math.min(.969,gap*.438)
  const lift=Math.min(roof.rise-.121,half*(.311+.067*((a.block>>>7)%3)))
  return {step,span,mid,half,depth,lift}
}

// The front frieze, soffit, corner posts and both slopes are visible
// from the road. Keep exactly the same outer profile on the horizon.
export function gallery(w,a,t,roof,b,top,put,face,tile){
  const {mid,half,depth,lift,step,span}=b
  const paint=t.paint,cream=a.trim,metal=scale(roof.finish?.colour??roof.colour,.889)
  const side=scale(paint,.697),timber=a.tex===T.siding
  const base=top-w.dy+.182,sill=base+.438,head=top-.347
  const p=(x,y,z=depth)=>at(w.q(mid+x,z),y)
  const panel=(l,r,h,k,d,c,skin=T.woodwork)=>{
    const v=(x,y)=>put(p(x,y,d),c)
    face(v(l,h),v(r,h),v(r,k),v(l,k),c,skin,(r-l)*.433,(k-h)*.433)
  }
  const width=half+.139,edge=top-.039,crest=top+lift,d=depth+.093
  const ridge=put(p(0,crest,d),metal),back=put(p(0,crest,.374),metal)
  panel(-half,half,base,sill,depth,paint,timber?T.boards:T.siding)
  panel(-half,half,head,edge,depth,cream)
  for(const s of [-1,1]){
    const x=s*half,r=s*width
    const strip=(h,k,c)=>{
      const v=(z,y)=>put(p(x,y,z),c)
      face(v(.013,h),v(depth,h),v(depth,k),v(.013,k),c,T.wood,.415,k-h)
    }
    strip(base,head,side)
    panel(x,x-s*.153,sill,head,depth,cream)
    face(put(p(r,edge,.374),metal),put(p(r,edge,d),metal),ridge,back,metal,T.seam,width*.417,.47)
    // Each half of the pediment is a board with a real horizontal
    // bottom edge. The narrow end disappears into the white lintel.
    for(const z of [depth,.374]){
      const g=(k,y)=>put(p(k,y,z),paint)
      face(g(0,edge),g(x,edge),g(x,edge+(crest-edge)*(1-half/width)),g(0,crest),paint,T.boards,half*.41,.76)
    }
    if(!tile)continue
    const m=tile.base,n=tile.near
    m.wall(w.q(mid+x,.374),w.q(mid+x,depth),head,edge-head,side,T.wood)
    const board=(k,h)=>p(k,h,d+.004)
    m.quad(board(0,crest-.155),board(r,edge-.155),board(r,edge),board(0,crest),cream,T.woodwork,width*.37,.104)
    m.quad(p(0,crest-.155,d),p(0,crest-.155,.374),p(r,edge-.155,.374),p(r,edge-.155,d),side,T.wood)
    m.quad(p(r,edge-.155,d),p(r,edge-.155,.374),p(r,edge,.374),p(r,edge,d),paint,T.wood)
    n.panel(w.q(mid+x-s*.078,depth+.011),w.u,sill,.066,head-sill,paint,T.woodwork)
  }
  if(!tile)return
  const m=tile.base,n=tile.near
  m.flat(w.q(mid,(depth+.374)*.5),w.u,edge,2*half,depth-.374,side,T.wood)
  for(const h of [base,sill,head])m.flat(w.q(mid,depth*.5),w.u,h,2*half,depth,side,T.wood)
  for(let i=1;i<span;i++){
    const x=mid+step*(i-span*.5)
    m.box(w.q(x,depth-.082),sill,.129,head-sill,.152,cream,T.woodwork,w.u)
  }
  const run=(z,y,h,c,skin,steps)=>n.panel(w.q(mid,depth+z),w.u,y,2*half,h,c,skin,steps,1)
  run(.011,base+.044,.052,cream,T.woodwork,2)
  run(.013,sill-.141,.119,cream,T.lace,Math.ceil(half*6))
  run(.014,head+.049,.181,paint,T.fret,Math.ceil(half*4))
  const h=top+lift*.337,z=depth+.013
  const radius=Math.min(.226,lift*.181)
  n.quad(p(-radius,h,z),p(0,h-radius,z),p(radius,h,z),p(0,h+radius,z),cream,T.woodwork)
}
