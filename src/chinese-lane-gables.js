import {dist2,scale} from './geo.js'
import {T} from './surfaces.js'

// On a gable facing the alley, the two short brick wings rise to either
// side of the attic vent. They are supported by the street wall itself.
// Keep the accessible roof and its original peak, including the ridge
// tile, entirely behind them. A hip, a divided house, or an existing
// full-height fire wall already has its own termination.
export function laneGable(a,w,roof,tile,sky){
  if(a.lane!=='shikumen'||!w.front||!w.open||w.len<5.16||
    !roof?.rise||roof.rise<1.31||roof.inset||roof.parts||roof.shell||
    roof.pyramid||roof.utility||roof.main||roof.fireWalls)return
  const {q,len,top,u}=w,{left,right,rise,depth}=roof
  if(!left||!right||Math.abs(depth-len)>.016)return
  const centre=q(len*.5)
  if(Math.min(dist2(centre,left),dist2(centre,right))>.016**2)return
  const form=(a.block>>>8)%3
  const count=form===1||len<6.69?1:2
  const shoulder=form===1?.279:form===2?.379:.344
  const run=Math.min(len*shoulder,len*.5-1.04)
  const ink=a.roof,body=form===0?scale(a.trim,.916):scale(a.c,1.036)
  const joint=scale(body,.827),skin=form===0?T.limewash:a.tex
  const face=.181,cap=.219,rear=.012
  const m=tile?.base,n=tile?.near
  for(const side of [-1,1]){
    const x=t=>side<0?t:len-t
    let l=.047,prev=top-.057
    for(let i=1;i<=count;i++){
      const r=run*(i/count),width=r-l,cx=x((l+r)*.5)
      const high=top+Math.min(rise-.153,2*rise*r/len+(form===1?.31:.226))
      const a0=q(x(l),face),a1=q(x(r),face)
      if(m){
        m.wall(a0,a1,top-.057,high-top+.057,body,skin,width/2.55,(high-top+.057)/2.55,l/2.55)
        m.wall(q(x(l),rear),q(x(r),rear),top,high-top,joint,skin)
        m.wall(q(x(l),rear),a0,prev,high-prev,joint,skin)
        if(i===count)m.wall(q(x(r),rear),a1,top-.057,high-top+.057,joint,skin)
        m.flat(q(cx,(rear+cap)*.5),u,high,width,cap-rear,ink,T.greyTile,width/2.1,.115)
        m.panel(q(cx,cap),u,high-.142,width,.142,ink,T.seam,width/.264,1)
        n.panel(q(cx,.207),u,high-.256,width,.119,a.trim,T.ashlar,width/2.04,.088)
        // Recess a small cast stone panel beneath the exposed end.
        const toe=x(l+.134)
        n.panel(q(toe,.195),u,high-.485,.236,.229,a.ink,T.slab)
        n.panel(q(toe,.204),u,high-.467,.198,.19,a.trim,T.fret)
      }else{
        sky.quad(a0,a1,top-.057,high,body)
        if(sky.detail)sky.quad(q(x(l),cap),q(x(r),cap),high-.142,high,ink)
      }
      prev=high
      l=r
    }
  }
}
