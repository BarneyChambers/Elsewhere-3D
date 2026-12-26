import {add,dist,dist2,facing,heading,lerp} from './geo.js'
import {walkingRoute,walkStep} from './walking-route.js'

// A trail is a suggestion for a short walk in loaded scenery. Do not
// send a dry camp or pennant approach through a room or up a staircase.
export function fieldStep(space,a,b,h){
  const height=walkStep(space,a,b,h,.35,.34)
  if(height===undefined||space.room(b,height))return
  return height
}

export function fieldWalk(g,points,ground){
  const {space}=g
  let budget=ground==='road'?1360:880
  function sight(a,y,b){
    const n=2*Math.ceil(dist(a,b)/1.16)
    let from=a
    for(let i=1;i<=n;i++){
      if(--budget<0)return
      const q=i===n?b:lerp(a,b,i/n)
      y=fieldStep(space,from,q,y)
      if(y===undefined)return
      from=q
    }
    return y
  }
  const p=[points[0].slice()]
  let y=g.y,metres=0
  // Replace the grid's sawtooth turns only when the same walker can
  // take every step of the shortcut. Keep real corners and switchbacks.
  for(let i=0;i<points.length-1;){
    let j=Math.min(i+36,points.length-1)
    for(;;){
      const level=sight(points[i],y,points[j])
      if(level!==undefined){y=level;break}
      if(budget<=0||j===i+1)return
      j=i+Math.floor((j-i)/2)
    }
    metres+=dist(points[i],points[j])
    if(metres>(ground==='road'?196:96))return
    p.push(points[j].slice())
    i=j
  }
  return {p,metres,seconds:metres*.75,mode:'walk',ground}
}

// All eight grid headings can be too steep where a traverse would work.
// Resolve a walking direction against the local gradient, trying a
// gentler line if the slope changes underfoot. The same dry step, solid
// and room checks apply. Reject a cliff instead of increasing step height.
function gradient(s,p,y){
  const h=(x,z)=>{
    const q=add(p,[x,z])
    return s.get(q)?s.ground(q,y):NaN
  }
  return [h(.5,0)-h(-.5,0),h(0,.5)-h(0,-.5)]
}

export function* contourTrails(g){
  const s=g.space,first=gradient(s,g.p,g.y)
  if(!(Math.hypot(...first)>.48))return
  for(const climb of [1,-1])for(const side of [1,-1]){
    const points=[g.p]
    let p=g.p,y=g.y,flats=0
    for(let step=0;step<120;step++){
      const slope=step?gradient(s,p,y):first
      const grade=Math.hypot(...slope),across=heading(slope)
      if(!Number.isFinite(grade))break
      if(step&&grade<.95){
        // Try the newly reached shoulder before walking off it.
        if(flats++%3===0)yield {p,y,across,points}
        if(flats>=13)break
      }
      if(grade<.001)break
      let moved=false
      for(const rise of [.54,.36,.18,0]){
        const angle=across+side*Math.acos(climb*Math.min(1,rise/grade))
        const q=add(p,facing(angle),.47)
        const level=fieldStep(s,p,q,y)
        if(level===undefined)continue
        y=level
        points.push(q)
        p=q
        moved=true
        break
      }
      if(!moved||step>6&&dist2(p,points.at(-7))<.75**2)break
    }
  }
}

// Only the original point, purpose and destination survive a reload.
// Reconstruct with the current terrain and colliders, from today's feet.
export function recoverWalk(g,target,ground,origin){
  if(!g.space?.get?.(target)||dist2(g.p,target)>64**2||g.room||g.swimming)return
  const close=q=>dist2(q,target)<.7**2
  const {points}=walkingRoute(g.space,g.p,g.y,target,close,1400,fieldStep)
  let plan
  if(points){
    if(dist2(points.at(-1),target)>1e-9)points.push(target)
    plan=fieldWalk(g,points,ground)
  }
  if(!plan)for(const trail of contourTrails(g)){
    if(dist2(trail.p,target)>2.5**2)continue
    const route=dist2(trail.p,target)<1e-9?trail.points:[...trail.points,target]
    plan=fieldWalk(g,route,ground)
    if(plan)break
  }
  if(plan?.p.length>1)return {...plan,origin:origin.slice()}
}
