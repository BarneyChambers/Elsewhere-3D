import {at,scale} from './geo.js'
import {T} from './surfaces.js'

// The mezzanine and mechanical floors are the fixing points. Both passes
// use the same outer profile. The detailed pass closes the returns, adds
// soffits and gives perforated sun shades a second, folded face.
export function towerRibs(a,wall,face,detail){
  const {quarter:{region},trim,ink,variant}=a
  const {q,len,cols,y,dy,levels,clearAbove=0}=wall
  const p=(x,level,d,h=0)=>at(q(x,d),y+level*dy+h)
  const shade=scale(ink,.74)
  const unit=len/cols
  if(region==='zh'){
    // A series of projecting trays steps in towards the lantern.
    // The long lip turns the corner above each dark intake.
    const base=variant%2===0?0x2d6475:0x225468
    const light=[0x45e4ee,0xffb04b,0x91d9ee,0x26becc][variant]
    for(let i=2;i<=levels;i+=i===2?6:8){
      if(i*dy-1.37<clearAbove)continue
      const d=.495+.93*(1-i/levels)
      const strip=(lo,hi,a,b,c,mat)=>face(p(-a,i,a,lo),p(len+a,i,a,lo),p(len+b,i,b,hi),p(-b,i,b,hi),c,mat,len/2.55,.25)
      if(detail)strip(-.398,-.33,.194,d-.142,shade,T.metal)
      strip(-.33,.109,d-.142,d-.142,base,T.louver)
      strip(.109,.22,d-.142,d,trim,T.metal)
      strip(.22,.316,d,d,light,T.tube)
      if(detail){
        strip(.316,.411,d,.231,ink,T.metal)
        for(const t of [0,len]){
          const s=t?1:-1
          const j=(h,b)=>p(t+s*b,i,b,h)
          face(j(-1.37,.235),j(-.296,d-.166),p(t-.137*s,i,d-.166,-.296),p(t-.137*s,i,.235,-1.37),trim,T.metal)
        }
      }
    }
    // Two taller fins stand over the entrance, set on the opaque piers.
    const inset=Math.max(1,Math.floor(cols*.276))
    for(const k of new Set([inset,cols-inset])){
      const x=k*unit,z=levels-(variant%3)*2
      const d=variant%2?.742:.542
      const start=Math.max(2,Math.ceil(clearAbove/dy))
      if(start>=z)continue
      face(p(x-.138,start,d),p(x+.138,start,d),p(x+.138,z,d),p(x-.138,z,d),trim,T.metal)
      if(detail)for(const s of [-1,1]){
        const t=x+s*.138
        face(p(t,start,.091),p(t,start,d),p(t,z,d),p(t,z,.091),base,T.metal)
      }
    }
    return
  }
  if(region==='ru'){
    // Two rails climb from each corner to paired steel knees. Their
    // outline changes direction at the service floors, below the cut top.
    const span=Math.min(len*.436,unit*(1.17+variant*.348))
    const h=variant%2?6:5
    for(const dir of [1,-1]){
      const point=(x,i,d)=>p(dir>0?x:len-x,i,d)
      for(let i=2,n=0;i<levels;i+=h,n++){
        if(i*dy-.22<clearAbove)continue
        const end=Math.min(i+h,levels),rise=(end-i)/h
        const up=(n+variant)%2===0
        const low=.28+(up?0:span)
        const high=low+(up?1:-1)*span*rise
        const w=.213+.018*variant
        const rib=(from,to,d1,d2,c,mat)=>face(
          point(low+from,i,d1),point(low+to,i,d2),
          point(high+to,end,d2),point(high+from,end,d1),c,mat)
        rib(-w,w,.651,.651,trim,T.metal)
        if(detail){
          rib(-w,-w,.258,.651,shade,T.metal)
          rib(w,w,.651,.258,ink,T.metal)
          rib(-.065,.065,.666,.666,0x7498ad,T.metal)
          const t=dir>0?low:len-low
          face(p(t-.26,i,.674,-.22),p(t+.26,i,.674,-.22),p(t+.26,i,.674,.22),p(t-.26,i,.674,.22),ink,T.metal)
        }
      }
    }
    return
  }
  // Project a folded bronze shade beside alternate stacks of windows.
  // Daylight passes through the patterned returns onto the inner glass.
  const bronze=scale(trim,.76),highlight=scale(trim,1.086)
  for(let k=1;k<cols;k+=2){
    const x=k*unit
    const offset=variant%2===0?0:((k-1)%4===2?2:0)
    for(let i=2+offset;i<levels;i+=4){
      if(i*dy<clearAbove)continue
      const hi=Math.min(i+4,levels)
      const middle=(i+hi)*.5
      const s=Math.min(1,(hi-i)*.5),d=.762+.373*s
      for(const dir of [-1,1]){
        const inner=x+.103*dir,outer=x+(.281+unit*.153*s)*dir
        const a=p(inner,i,.387),b=p(inner,middle,d),c=p(inner,hi,.387)
        const tip=p(outer,middle,d-.212)
        face(b,c,tip,a,dir>0?bronze:highlight,T.brass)
        if(detail){
          const heel=p(outer,middle,.118)
          face(tip,c,heel,a,trim,T.screen,2,6*s)
        }
      }
      face(p(x-.103,i,.387),p(x+.103,i,.387),p(x+.103,middle,d),p(x-.103,middle,d),trim,T.brass)
      face(p(x-.103,middle,d),p(x+.103,middle,d),p(x+.103,hi,.387),p(x-.103,hi,.387),highlight,T.brass)
    }
  }
}
