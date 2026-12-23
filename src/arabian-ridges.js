import {at,scale} from './geo.js'
import {T} from './surfaces.js'

// Build up the two ends of a front wall independently. The low channel
// between the steps leaves the mapped roof, dormers and outlet visible.
function coping(a,w){
  const {index,len,gap,levels,top}=w
  const low=levels===1
  if(index||len<5||gap<.873||low&&(a.quarter.form!=='terrace'||w.pitched))return []
  const steps=[],tier=a.pattern.tier%3,side=(a.seed>>>13)%2
  const width=low?Math.min(2.37,len*.213):Math.min(3.86,len*.251),short=a.variant===0||a.variant===2
  for(let k=0;k<2;k++){
    const raised=short||k===side
    const ends=low?[.351,raised?1:.733]:raised?[.223,.548,1]:[.253,.682]
    const heights=low?[raised?1.21+tier*.093:1.033,.622+tier*.041]:raised?[1.53+.188*tier,1.02+.105*tier,.524+.036*tier]:[1.12,.581]
    let start=.014
    for(let i=0;i<ends.length;i++){
      const end=ends[i]*width
      steps.push({l:k?len-end:start,r:k?len-start:end,edge:!i,h:top+heights[i]})
      start=end
    }
  }
  return steps
}

// The wide front faces also supply the silhouette. Keep the rest of the
// stone and the small pierced motifs in the street mesh.
export function ridgeFaces(a,w,quad,tile){
  const {q,u,top}=w,body=scale(a.trim,.731),low=w.levels===1
  for(const {l,r,edge,h} of coping(a,w)){
    const x=(l+r)/2,width=r-l,cap=h-.146
    // The drainage mouth on the first edge is open to deck level.
    const bottom=low?top+.311:top
    if(low&&!tile){
      quad(q(l,.191),q(r,.191),bottom,h,body)
      continue
    }
    quad(q(l,.191),q(r,.191),bottom,cap,body)
    const lip=low?.191:.218
    quad(q(l,lip),q(r,lip),cap,h,a.trim)
    if(!tile)continue
    const m=tile.base,n=tile.near
    m.wall(q(r,-.123),q(l,-.123),bottom,h-bottom,body,T.ashlar)
    m.flat(q(x,(lip-.123)/2),u,h,width,lip+.123,a.trim,T.ashlar)
    // Close the exposed riser, and the outward cheek on the end pier.
    for(const s of [l,r]){
      if(!edge&&(s===l)===(x<w.len/2))continue
      m.wall(q(s,-.123),q(s,.191),bottom,h-bottom,body,T.ashlar)
    }
    if(edge){
      const c=cap-(low?.269:.406)
      const p=(dx,dy,z)=>at(q(x+dx*width,z),c+dy*(low?.664:1))
      for(const [size,z,tint] of [[.361,.203,a.trim],[.235,.217,a.ink]]){
        n.quad(p(0,-size,z),p(size,0,z),p(0,size,z),p(-size,0,z),tint,T.plaster)
      }
    }else if(!low)n.panel(q(x,.193),u,cap-.237,width,.166,a.trim,T.fret,Math.ceil(width/.294),1)
  }
}

// Alternating long and short limestone blocks turn the corner. Their
// length is bounded by the actual jambs on this floor, even at a shop.
export function cornerStones(tile,a,w){
  const {q,u,y,len,levels,dy,holes,windows}=w
  for(let k=0;k<2;k++){
    const x=k?len-.009:.009,sign=k?-1:1
    const room=Array(levels).fill(.537)
    const limit=(o,i)=>{
      room[i]=Math.min(room[i],Math.abs(x-o.x)-o.w*.5-.033)
    }
    for(const o of windows)limit(o,o.level)
    for(const o of holes)if(o.door)limit(o,0)
    for(let level=0;level<levels;level++){
      const width=room[level],b=y+level*dy
      if(width<.107)continue
      tile.base.wall(q(x,.011),q(x,.161),b,dy,scale(a.trim,.713),T.ashlar)
      tile.base.panel(q(x+sign*width*.332,.161),u,b,width*.664,dy,a.trim,T.ashlar,.186,dy*.533)
      for(let i=0;i<3;i++){
        const h=(dy-.16)/6
        tile.near.panel(q(x+sign*width*.5,.179),u,b+2*i*h,width,h-.018,scale(a.trim,i%2?.777:.882),T.ashlar,.281,.263)
      }
    }
  }
}
