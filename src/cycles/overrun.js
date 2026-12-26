import {clamp,dist2} from '../geo.js'

// A wheel first runs up the compressed tyre, then the centre of the
// fallen frame. Keep these supports lower than the visible bike. The
// bars can turn, the fairing yields and the frame is still sliding.
function lift(p,x,z,lean){
  const front=(x-p.front)**2+(z-p.fr*lean)**2
  const rear=(x-p.rear)**2+(z-p.rr*lean)**2
  const tread=Math.max(0,1-front/(p.fr+.19)**2,1-rear/(p.rr+.19)**2)
  const mid=(p.front+p.rear)*.5
  const waist=Math.abs(x-mid)/(p.base*.54+.16)
  const width=Math.abs(z-p.seat*.62*lean)/(p.seat*.55+.135)
  const centre=clamp(1-waist*waist-width*width)
  const load=p.pedal?.065:clamp(.123+(p.kg-120)*.00025,.113,.178)
  return Math.max(tread*(p.pedal?.045:Math.min(.122,p.width*.72)),load*centre)
}

// Inspect only the few moving bodies, never every parked vehicle on a
// street. A pile shares one high point per wheel. Changes go to the
// spring contacts, not the road grade, tyre material or engine torque.
export function overrun(g,v,points,heights){
  let raised=false
  for(const b of g.rolling.values()){
    if(b.pushedBy!==v.id||Math.abs(b.tip||0)<.79||dist2(v.p,b.p)>36)continue
    const p=g.space.decks.get(b.id)?.plan
    if(!p?.cycle||p.sidecar)continue
    const angle=Math.abs(b.tip),weight=clamp((angle-.79)/.38),lean=Math.sin(angle)
    for(let i=0;i<4;i++){
      const q=points[i]
      if(Math.abs(heights[i]-b.y)>.46)continue
      const dx=q[0]-b.p[0],dz=q[1]-b.p[1]
      const x=dx*b.u[0]+dz*b.u[1],z=Math.sign(b.tip)*(dz*b.u[0]-dx*b.u[1])
      if(x<p.rear-p.rr-.19||x>p.front+p.fr+.19||z<-.22||z>p.top+.24)continue
      const h=weight*lift(p,x,z,lean)
      if(!h)continue
      if(!raised)raised=[0,0,0,0]
      raised[i]=Math.max(raised[i],h)
    }
  }
  if(!raised)return false
  for(let i=0;i<4;i++)heights[i]+=raised[i]
  return true
}
