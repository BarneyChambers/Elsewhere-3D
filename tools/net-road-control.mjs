import {add,clamp,dist,dot,facing,heading,normal,sub,turn,unit} from '../src/geo.js'

// Preserve the generator's original geometry. Distances are measured
// along the road centreline, before an optional lane offset is applied.
export function routeLine(points){
  const segments=[]
  let length=0
  for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i],d=dist(a,b)
    if(d<.01)continue
    const u=unit(sub(b,a))
    segments.push({a,b,u,d,start:length,end:length+d,yaw:heading(u)})
    length+=d
  }
  function at(s,offset=0){
    const segment=segments.find(f=>f.end>=s)??segments.at(-1)
    const {a,u,d,start,yaw}=segment
    return {p:add(add(a,u,clamp(s-start,0,d)),normal(u),offset),yaw,u}
  }
  function near(p,last){
    let best
    for(const {a,u,d,start,end} of segments){
      if(end<last-18||start>last+52)continue
      const z=clamp(dot(sub(p,a),u),0,d),q=add(a,u,z)
      const error=dist(p,q)
      if(!best||error<best.error)best={s:start+z,error,offset:dot(sub(p,q),normal(u))}
    }
    return best
  }
  return {length,segments,at,near}
}

// A virtual gamepad follows a point ahead of the car. Predict only to the
// next received command. The actual chassis, tyres and collisions are live.
export function steer(route,v,track,rtt,cruise=15){
  const speed=Math.max(0,v.v||0)
  const {s,error,offset}=route.near(v.p,track.s)
  track.s=s
  track.maxError=Math.max(track.maxError,error)
  track.top=Math.max(track.top,speed)
  const lag=.08+rtt/1000
  const yaw=v.yaw+(v.spin||0)*lag
  const u=facing(v.yaw+(v.spin||0)*lag*.5)
  const projected=add(add(v.p,u,speed*lag),normal(u),(v.lateral||0)*lag)
  const ahead=s+speed*lag,lead=clamp(5+.59*speed,5,18)
  const target=route.at(ahead+lead,track.lane)
  const angle=turn(yaw,heading(sub(target.p,projected)))
  const steer=clamp(2.35*angle-.24*(v.spin||0),-1,1)
  const remaining=track.end-ahead
  const bend=Math.abs(turn(route.at(ahead).yaw,route.at(ahead+lead*2).yaw))
  const curveSpeed=clamp(14-11*bend,5,cruise)
  const desired=remaining<2?0:Math.min(cruise,Math.sqrt(6*(remaining-2)),curveSpeed,
    Math.abs(offset-track.lane)>2?7:cruise)
  const gas=desired===0&&speed<.5?0:clamp((desired-speed)*.45,-1,1)
  const lock=remaining<2&&speed<2.5
  return {pad:{gas,steer,opposed:false,lock,slow:false}}
}
