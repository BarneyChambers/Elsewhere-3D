import {at,dist,lerp,roll,scale} from '../geo.js'
import {T} from '../surfaces.js'

// Two lifts per cut. The same drill line, broken corners and crest feed
// the survey, the sector mesh and the contact edges. Keep the working
// apron and access to the conveyor clear, including on the shortest lift.
export function quarryColour(s){
  return roll(s,7)<.5?0xb18a62:0x928779
}

export function quarryPlan(q,s,ground,owns){
  const cuts=[]
  for(let i=0;i<5;i++){
    const z=-10+i*5.36,x=12+roll(s,i+35)*3.45,h=3.24+roll(s,i+43)*4.47
    for(const step of [0,1]){
      const mid=step?x-1.44:x+3.87,p=q(mid,z)
      if(owns&&!owns(p))continue
      const w=step?1.43:3.86,d=2.66,k=120+i*80+40*step
      const r=j=>roll(s,k+j)
      const corner=.38+r(0)*.71
      const rim=[
        [-w+corner,-d],[w-.3-r(1),-d],[w,-d+.46+r(2)],
        [w,d-.47-r(3)],[w-.44-r(4),d],[-w+.35+r(5),d],
        [-w,d-.39-r(6)],[-w+.05+.43*r(7),r(8)-.5],[-w,-d+corner]
      ].map(([a,b])=>q(mid+a,z+b))
      const bed=rim.map(ground),low=Math.min(...bed)-.19
      const high=Math.max(...bed)+(step?h*.36:h)
      const lip=rim.map((a,j)=>at(lerp(a,p,.028+.048*r(9+j)),high-.31*r(18+j)))
      cuts.push({p,rim,lip,low,high,k})
    }
  }
  return cuts
}

export function benches({m,n,q,tile,s}){
  const stone=quarryColour(s)
  for(const {p,rim,lip,low,high,k} of quarryPlan(q,s,a=>tile.h(a),a=>tile.owns(a))){
    const height=high-low,base=rim.map(a=>at(a,low)),crown=at(p,high+.08)
    // A dark recessed vein follows the dip across successive faces.
    const vein=rim.map((a,i)=>low+height*(.39+.08*roll(s,k+27+i))+.028*(a[0]-p[0]))
    const seam=rim.map((a,i)=>at(lerp(a,p,.023),vein[i]))
    const band=rim.map((a,i)=>at(lerp(a,p,.062),vein[i]+height*.058))
    for(let i=0;i<rim.length;i++){
      const j=(i+1)%rim.length,a=rim[i],b=rim[j]
      const w=dist(a,b)/2.1,tint=scale(stone,.77+.41*roll(s,k+41+i))
      m.quad(base[i],seam[i],seam[j],base[j],scale(tint,.83),T.stone,height*.21,w)
      m.quad(seam[i],band[i],band[j],seam[j],scale(tint,.55),T.stone,.24,w)
      m.quad(band[i],lip[i],lip[j],band[j],tint,T.stone,height*.26,w)
      m.tri(lip[i],crown,lip[j],scale(tint,1.08),T.stone,1.54,w)
      tile.solid(a,b,low,Math.max(lip[i][1],lip[j][1])-low)
      if(i===1||i===4||i>=6){
        const foot=lerp(lerp(a,b,.38),p,-.048),r=.13+roll(s,k+51+i)*.25
        n.pole(foot,tile.h(foot)-.09,r*.77,r,scale(tint,.94),T.stone,5,r*.55)
      }
    }
  }
}
