import {clamp,dist2,facing,HALF,hash,roll} from './geo.js'

// Seed a whole strip of road beyond the last visible silhouette. The outer
// edge of the two-sector streaming ring is at least 192 m from the player.
export const populateAt=180
export const crowdRange=[100,126,150]
export const lastVisible=crowdRange.at(-1)

// Keep the same presence roll on every visit, including a co-op handover.
export const presentAt=(g,f)=>!(g.rules?.population<1&&roll(hash(f.id,g.seedInt),731)>=g.rules.population)

// Roamers have no authored floor. Check the first few strides where
// streamed land ends and reject steep banks under the contact capsule.
export function roamingGround(space,p,y){
  const d=space.get(p)
  if(!d)return false
  for(let axis=0;axis<2;axis++){
    const offset=p[axis]-d.origin[axis]
    const q=p.slice()
    if(Math.abs(offset)>HALF-5){
      q[axis]+=Math.sign(offset)*5
      if(!space.get(q))return false
    }
    q[axis]=p[axis]-.46
    if(Math.abs(space.height(q,y)-y)>.4)return false
    q[axis]=p[axis]+.46
    if(Math.abs(space.height(q,y)-y)>.4)return false
  }
  return true
}

export function crowdPresence(distance,quality,variation){
  // Each figure emerges separately through the haze, without a hard line
  // across the front of a large group. Keep nearby bodies fully opaque.
  const t=clamp((crowdRange[quality]-variation*12-distance)/34)
  return t*t*(3-2*t)
}

// The near plane can cut the skull of an actor chasing the survivor.
// Fade the whole silhouette inside the shoulder camera's sightline.
// Preserve actors on another storey and at the player's position.
export function lensCoverage(dx,dz,height,scale,ax,az,reach){
  const forward=dx*ax+dz*az
  if(forward>=reach||height<-.4||height>2.55*scale)return 1
  const side=Math.abs(dx*az-dz*ax)
  const edge=clamp((side/scale-.37)/.42)
  const vertical=clamp(Math.max(-height,(height/scale-1.98))/.41)
  const near=clamp((forward-.74*scale)/.87)
  const clear=clamp((forward-reach+.99)/.76)
  const t=Math.max(edge,vertical,near,clear)
  return t*t*(3-2*t)
}

// A cone around the entire screen diagonal covers rolled driver cameras,
// shoulder views and ultrawide windows. Include the height of the head and
// a little room to pan while a streamed sector is being admitted.
export function spawnExposed(g,p,floor){
  const d2=dist2(p,g.p)
  if(d2>(lastVisible+6)**2)return false
  const aim=g.aim
  // During initial loading the population is placed before the first frame.
  if(!aim&&!g.driving)return false
  if(d2<20**2)return true
  if(g.driving){
    // Looking out a side window must not populate the road under the car.
    if(d2<32**2)return true
    const [vx,vz]=g.velocity,speed=Math.hypot(vx,vz)
    if(speed>1){
      const dx=p[0]-g.p[0],dz=p[1]-g.p[1]
      const along=(dx*vx+dz*vz)/speed
      if(along>0&&along<Math.max(48,speed*2.5)&&Math.abs(dx*vz-dz*vx)<speed*13)return true
    }
  }
  const from=aim?.p||g.p
  const dx=p[0]-from[0],dz=p[1]-from[1]
  const dy=(floor??g.space.height(p))+1-(aim?.y??g.y+1.5)
  const [fx,fz]=facing(g.camYaw)
  const [x,y,z]=aim?.axis||[fx,0,fz]
  const tangent=Math.tan((aim?.fov||76)*Math.PI/360)*Math.hypot(1,aim?.aspect||2.5)
  const edge=Math.cos(Math.atan(tangent)+.15)
  return dx*x+dy*y+dz*z>=Math.hypot(dx,dy,dz)*edge-3
}

// Survival identities are stable across sector eviction. Keep only
// consequential wounds, never a position, active attack or last sighting.
// A confirmed death then lives exclusively in the killed index.
export function rememberInjury(g,z){
  if(g.mode!=='survival')return
  if(z.hp<=0||z.hp>98||Object.hasOwn(g.killed,z.id)){
    delete g.injuredInfected[z.id]
    return
  }
  const wound={hp:z.hp}
  if(z.missing)wound.missing=z.missing&15
  g.injuredInfected[z.id]=wound
}

// A returning seat can carry an older observation of an injured actor.
// Copy only a stale row so repeated current rows in a checkpoint continue
// to share storage. Never mutate a saved input during validation.
export function withInjury(g,z){
  if(z.hp<=0||!g.injuredInfected||!Object.hasOwn(g.injuredInfected,z.id))return z
  const wound=g.injuredInfected[z.id]
  if(z.hp===wound.hp&&(z.missing||0)===(wound.missing||0))return z
  return {...z,hp:wound.hp,missing:wound.missing||0}
}

// Earlier co-op poses carried a height without the underground flag.
// Match the actor's own surveyed deck, never the observer or a blended
// position. An absent sector can be retried when its geometry arrives.
export function restoreMetro(g,z,p=z.p){
  if(g.mode!=='survival'||z.metro!=null||z.hp<=0||!Number.isFinite(z.floorY))return
  const deck=g.space.metro(p,z.floorY)
  if(deck&&Math.abs(deck.y-z.floorY)<=.16)z.metro=true
}

// Network actors can become a solo export or the next simulation leader.
// Use the actual condition received, including its wire precision. The
// authoritative world already owns the loot of a downed actor.
export function observeCondition(g,z,hp,missing){
  const changed=z.hp!==hp||(z.missing||0)!==missing
  z.hp=hp;z.missing=missing
  if(g.mode!=='survival'||!g.injuredInfected)return
  if(hp<=0){
    g.killed[z.id]??=g.clock
    z.dropped=true
    delete g.injuredInfected[z.id]
  }else if(changed)rememberInjury(g,z)
  else{
    // A new baseline can replace an older local injury with a healthy
    // actor. Unchanged rows of an already injured actor stay untouched.
    const old=g.injuredInfected[z.id]
    if(old&&(old.hp!==hp||(old.missing||0)!==missing))delete g.injuredInfected[z.id]
  }
}
