import {add,clamp,dist2,dot,hash,heading,lerp,mix,roll,sub} from './geo.js'
import {paneKey} from './windows.js'
import {crawling,disarmed} from './injury.js'

// Prospective routes are local to a streamed wall. Only a committed climb
// is saved, with plain points and a stable pane ID instead of scene objects.
const routes=new WeakMap()
const roomId=room=>room?.stairs?.id||room?.id
const smooth=x=>clamp(x)**2*(3-2*clamp(x))

function landing(g,w,q){
  const a=add(q,w.out,-.22),room=g.space.room(a)
  // The collision index holds the four edges of a counter or bed. A
  // landing completely inside that rectangle can miss all four edges.
  const crowded=p=>room?.fittings?.some(f=>{
    if(f.h<.26)return false
    const v=sub(p,f.p)
    return Math.abs(dot(v,f.u))<f.w/2+.35&&Math.abs(v[0]*f.u[1]-v[1]*f.u[0])<f.d/2+.35
  })
  for(const d of [.88,.64,1.16,1.46]){
    const p=add(q,w.out,-d)
    if(!g.space.get(p)||g.space.solid(p,w.y,.326,1.68)||crowded(p))continue
    if(g.space.cast(a,w.y+.88,p,w.y+.88,.133)<.997)break
    if(Math.abs(g.space.ground(p,w.y)-w.y)>.19)continue
    return p
  }
}

// Called on the staggered sight tick. A broken window is an alternative
// to searching for the door, even for agents standing on a masonry pier.
export function seekWindow(g,z,distance,room=g.room){
  routes.delete(z)
  const id=roomId(room)
  if(!id||!g.glassVersion||distance>22||z.decoy||z.support||z.vault||z.flight||
      z.descent||z.stagger>.02||crawling(z)||disarmed(z))return
  const space=g.space,y=z.floorY??space.height(z.p)
  if(space.room(z.p)?.id===id)return
  const seen=new Set(),candidates=[]
  space.each(z.p,5.8,s=>{
    const w=s.glazing
    if(!w||w.room!==id||seen.has(w)||Math.abs(y-w.y)>.57)return
    seen.add(w)
    if(dot(sub(z.p,w.a),w.out)<.18)return
    for(const cut of w.levels[0]||[]){
      if(cut.door||cut.boards?.length||cut.w<.706||cut.h<.88)continue
      const key=paneKey(w,cut,0)
      if(!g.brokenPanes[key]||space.patches.has(key)||g.horde.windowQueue.has(key))continue
      const q=add(w.a,w.u,cut.x),outside=add(q,w.out,.76)
      const d=dist2(z.p,outside)
      if(d>5.2**2)continue
      if(room.door&&space.open.has(id)&&!space.blocked.has(id)&&dist2(z.p,room.door)<d+1.5)continue
      // Wider shop windows can be partly obstructed by a counter.
      const offset=cut.w*.5-.443
      for(const side of offset>.2?[0,-offset,offset]:[0]){
        const approach=add(outside,w.u,side)
        candidates.push({id:key,room:id,q:add(q,w.u,side),w,cut,outside:approach,d:dist2(approach,z.p)+side*side*.67})
      }
    }
  })
  candidates.sort((a,b)=>a.d-b.d)
  for(const c of candidates){
    const {outside,w,q}=c
    if(!space.get(outside)||space.solid(outside,y,.295,1.61)||
       space.cast(z.p,y+.91,outside,y+.91,.238)<.996)continue
    const inside=landing(g,w,q)
    if(!inside)continue
    routes.set(z,{id:c.id,room:id,outside,inside,out:w.out,sill:w.y+c.cut.b,y:w.y})
    return true
  }
}

// One body per opening. The transition owns both the actor's floor and
// posture until its trailing foot clears the sill.
export function approachWindow(g,z,room=g.room){
  const r=routes.get(z)
  if(!r||g.space.patches.has(r.id)||g.horde.windowQueue.has(r.id)||r.room!==roomId(room)||z.stagger>.02||
     z.decoy||z.attack>0||z.vault||z.support||z.flight||z.descent)return
  const d=dist2(z.p,r.outside)
  const offset=sub(z.p,r.outside)
  // Neighbours can pin the lead actor closer to the wall. Never demand a
  // backwards step through the waiting crowd before starting the climb.
  if(d>.444**2||dot(offset,r.out)>.245||Math.abs(offset[0]*r.out[1]-offset[1]*r.out[0])>.266)return r.outside
  if(g.enemies.some(other=>other!==z&&other.hp>0&&
    (other.ingress?.id===r.id||Math.abs((other.floorY??r.y)-r.y)<1.18&&dist2(other.p,r.inside)<.57**2))||
    Math.abs(g.y-r.y)<1.16&&dist2(g.p,r.inside)<.49**2)return r.outside
  const startY=z.floorY??g.space.height(z.p)
  const duration=3.42+1.08*roll(hash(z.id),413)
  g.horde.windowQueue.add(r.id)
  z.ingress={...r,start:z.p.slice(),startY,progress:0,duration}
  z.yaw=heading(r.out)+Math.PI
  z.press=null;z.speed=0;z.stuck=0;z.attack=0;z.see=false
  routes.delete(z)
  g.sound('climb',r.outside,.72,r.sill,z)
  return r.outside
}

function release(z,through){
  const a=z.ingress
  z.p=through?a.inside:a.start
  if(through)z.floorY=a.y
  else delete z.floorY
  z.wait=.51;z.speed=0;z.sight=0;z.alert=Math.max(z.alert,4)
  delete z.ingress
}

export function interruptEntry(z){
  if(z.ingress)release(z,z.ingress.progress>=.55)
}

export function enterWindow(g,z,dt){
  const a=z.ingress
  if(!g.brokenPanes[a.id]||g.space.patches.has(a.id)||g.space.solid(a.inside,a.y,.291,1.62)){
    release(z,false);return false
  }
  if(z.hp<=0||z.ragdoll||z.stagger>.02||crawling(z)||disarmed(z)){
    interruptEntry(z);return false
  }
  const old=a.progress,t=a.progress=clamp(old+dt/a.duration)
  const lift=smooth((t-.07)/.285),drop=smooth((t-.65)/.28)
  const across=.18*smooth(t/.26)+.66*smooth((t-.21)/.57)+.16*smooth((t-.74)/.26)
  z.p=lerp(a.start,a.inside,across)
  z.floorY=mix(mix(a.startY,a.sill+.009,lift),a.y,drop)
  if(old<.49&&t>=.49)g.sound('groan',z.p,.73,z.floorY,z)
  if(t>=1){
    release(z,true)
    g.sound('climb',z.p,.57,a.y,z)
  }
  return true
}
