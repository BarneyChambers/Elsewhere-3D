import {chineseFrames} from './chinese-tower-frames.js'
import {at,scale} from './geo.js'
import {T} from './surfaces.js'
import {boulevardRibs} from './arabian-towers.js'

// The mezzanine and mechanical floors are the fixing points. Both passes
// use the same outer profile. The detailed pass closes the returns, adds
// soffits and gives perforated sun shades a second, folded face.
export function towerRibs(a,wall,face,detail){
  const {quarter:{region},trim,ink,variant}=a
  const {q,len,cols,y,dy,levels,clearAbove=0}=wall
  const p=(x,level,d,h=0)=>at(q(x,d),y+level*dy+h)
  const shade=scale(ink,.74)
  const unit=len/cols
  if(region==='zh')return chineseFrames(a,wall,face,detail)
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
  boulevardRibs(a,wall,face,detail)
}
