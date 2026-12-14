import {clamp,dist2,dot,right,facing,sub} from './geo.js'

export const centre={gain:1,pan:0,cutoff:18000,distance:0,obstructed:false}

export function spatial(g,p,sourceY,critical=false){
  if(!g?.p||!p)return centre
  const px=p[0]-g.p[0],pz=p[1]-g.p[1],horizontal=Math.hypot(px,pz)
  const height=Number.isFinite(sourceY)?sourceY-g.y:0
  const distance=Math.hypot(horizontal,height)
  if(distance<.08)return centre
  const yaw=g.camYaw,look=facing(yaw),dx=px/(horizontal||1),dz=pz/(horizontal||1)
  const behind=clamp(-dx*look[0]-dz*look[1])
  const offset=clamp((px*Math.cos(yaw)+pz*Math.sin(yaw))/Math.max(1.32,horizontal),-1,1)
  const vertical=Math.abs(height)>1.96&&Math.abs(height)>.34*horizontal
  let obstructed=false
  // One ray in the simulation's rebased space. This covers closed doors,
  // solid walls and upper-floor slabs. Never scan the full horde for occlusion.
  if(distance>1.38&&distance<37&&g.space?.cast){
    const ear=g.y+(g.crouch?.95:1.51),source=g.y+height+1.21
    obstructed=g.space.cast(g.p,ear,p,source,.018,g.driving||undefined)<.962
  }
  const cab=!!g.driving&&distance>1.28
  let cutoff=17200/(1+.054*Math.max(0,distance-3)+2.2*behind)
  if(cab)cutoff=Math.min(cutoff,2380)
  if(vertical)cutoff=Math.min(cutoff,height>0?2870:1540)
  if(obstructed)cutoff=Math.min(cutoff,vertical?785:1190)
  if(critical)cutoff=Math.max(cutoff,2540)
  const attenuation=1/(1+Math.max(0,distance-1.7)*.174)
  const gain=attenuation*(obstructed?(critical?.76:.376):1)*(cab?.67:1)*(1-.108*behind)
  return {distance,obstructed,pan:offset*(obstructed?.48:.857),cutoff,gain}
}

// Pick an audible representative on each flank, and a separate closest
// moving actor for ground contact. At most three actors acquire voices,
// regardless of whether 6 or 250 are pursuing.
export function closestThreats(g){
  let left,rightActor,moving,leftD=30**2,rightD=30**2,moveD=16**2,count=0
  const axis=right(g.camYaw)
  for(const z of g.enemies||[]){
    if(z.hp<=0||!(z.alert>0||z.attack>0))continue
    const distance=dist2(g.p,z.p)
    if(distance>=30**2)continue
    count++
    if(z.speed>.64&&distance<moveD){moving=z;moveD=distance}
    if(dot(axis,sub(z.p,g.p))<0){
      if(distance<leftD){left=z;leftD=distance}
    }else if(distance<rightD){rightActor=z;rightD=distance}
  }
  return {left,right:rightActor,moving,count}
}

// Probe a small compass rose only when the streaming tile has a shoreline.
// Cardinal probes plus diagonals avoid swapping channels at road crossings.
export function shore(g){
  if(g.swimming)return {p:g.p,gain:1}
  if(!g.space?.get(g.p)?.shore)return null
  for(const range of [3.1,9.3,19.8]){
    let dx=0,dz=0,count=0
    for(let i=0;i<8;i++){
      const a=i*Math.PI/4,x=Math.cos(a)*range,z=Math.sin(a)*range
      if(g.space.water([g.p[0]+x,g.p[1]+z])){count++;dx+=x;dz+=z}
    }
    if(count)return {p:[g.p[0]+dx/count,g.p[1]+dz/count],gain:1/(1+range*.093)}
  }
  return null
}

export function hearth(g){
  let best=17**2,fire=null
  for(const f of g.structures||[]){
    if(f.type!=='fire'||f.until<=g.clock)continue
    const d=dist2(g.p,f.p)
    if(d<best){best=d;fire=f}
  }
  return fire
}

export function drivingMix(car,acceleration=0){
  if(!car||!car.hp||!car.fuel)return null
  const speed=Math.abs(car.v),reverse=car.v<-.03
  const load=clamp(Math.abs(acceleration)/8)
  // Drop pitch briefly on each upshift, then rebuild it with the road speed.
  const gear=reverse?1:speed<5.2?1:speed<10.4?2:3
  const pitch=(.834+speed*[0,.193,.125,.095][gear]+load*.152)*([.972,1.035,.924,.874][car.model%4]||1)
  return {speed,rate:clamp(pitch,.681,2.768),motor:.196+.101*clamp(speed/12)+.055*load,
    road:.161*clamp(speed/14),cutoff:854+speed*71+load*955,
    skid:speed>5.6&&(car.brake||Math.abs(car.steer)>.86)}
}
