import {contains,add,dist,sub,unit,dot,lerp,heading,turn,clamp,segDist2} from './geo.js'

import {planCab,planRoof} from './mantle.js'

const radius=.337
export const mantleSpan=.617,clearance=.744
const smooth=t=>clamp(t)**2*(3-2*clamp(t))
const cross=(p,q)=>p[0]*q[1]-p[1]*q[0]

// Use walking capsules. Only tagged fences can exceed waist height.
// A building wall or the survivor's barricade never becomes a shortcut.
export function planVault(space,p,y,direction,support=null,avoid=null){
  const u=unit(direction)
  if(!u[0]&&!u[1])return null
  if(support)return planCab(space,p,y,u,support,avoid)
  const hits=[]
  space.each(add(p,u,1.1),1.65,s=>{
    const deck=s.entity&&space.decks.get(s.entity)
    if(s.door||s.entity&&!deck||s.h<.45||!deck&&s.y>y+.18)return
    const wall=sub(s.b,s.a)
    const d=cross(u,wall)
    if(Math.abs(d)<.00001)return
    const delta=sub(s.a,p)
    const at=cross(delta,wall)/d,t=cross(delta,u)/d
    if(t<0||t>1||at<.29||at>2.18)return
    if(deck){hits.push({at,deck,wall});return}
    const height=s.y+s.h-y
    if(height<.47||height>(s.fence?2.31:1.215))return
    const r=Math.min(s.r/.55,s.fence?.31:.12)
    hits.push({at,near:at-r,far:at+r,top:height,allow:Math.abs(dot(unit(wall),u))<.73,barrier:s})
  })
  if(!hits.length)return null
  hits.sort((a,b)=>a.at-b.at)
  const first=hits[0]
  if(first.at>1.24)return null
  if(first.deck)return planRoof(space,p,y,u,first,avoid)
  if(!first.allow)return null
  const front=first.near
  let back=first.far,high=first.top
  for(const s of hits.slice(1)){
    if(s.at>back+.95)break
    if(!s.allow||Math.abs(first.top-s.top)>.23)return null
    back=Math.max(s.far,back);high=Math.max(s.top,high)
  }
  if(back-front>1.02)return null
  const length=back+.985,land=add(p,u,length)
  const step=front-.504
  if(step<0&&space.solid(add(p,u,step),y,radius,1.84))return null
  if(!space.get(land)||space.water(land)||space.room(land)||space.room(p))return null
  const floor=space.ground(land)
  if(Math.abs(floor-y)>(first.barrier.fence?.53:.295)||space.solid(land,floor,.422,1.87))return null
  const blocked=space.each(add(p,u,length*.5),length*.5+.51,s=>{
    if(s.shape&&contains(land,s.shape))return true
    if(s.y+s.h<=y+.02||s.y>=Math.max(floor,y)+high+1.62)return false
    if(!s.entity&&!s.door&&s.y<y+.18&&Math.abs(s.y+s.h-y-high)<.24){
      // Never emerge between the two faces of a wide solid.
      if(s.h>.44&&(s.h<=1.25||s.fence&&s.h<=2.42))return false
    }
    for(let i=0;i<18;i++)if(segDist2(add(p,u,length*i/18),s.a,s.b)<(radius+s.r)**2)return true
  })
  if(blocked)return null
  const tall=high>1.215
  return {start:p.slice(),land,y,floor,heading:heading(u),u,length,front,back,step,high,progress:0,
    ledge:add(p,u,first.at),top:y+high,kind:tall?'fence':'vault',
    duration:.609+length*.109+(tall?.246+(high-1.215)*.268:0)}
}
export function startVault(g,plan){
  g.vault=plan;g.stamina-=18
  g.evading=null;g.attack=0;g.melee?.reset(g);g.focus=false
  g.sound('step',g.p,.93);g.train('fitness',.35)
}
export function travelFrame(actor,dt){
  const v=actor.vault
  const f=v.progress=Math.min(1,v.progress+dt/v.duration)
  const up=v.kind==='mantle'
  const cover=f<.236?v.step*smooth(f/.236):up?
    v.step+(v.length-v.step)*smooth((f-.291)/mantleSpan):
    f<.69?v.step+(v.back-v.step+clearance)*smooth((f-.236)/.454):
    v.back+clearance+(.985-clearance)*smooth((f-.69)/.31)
  const next=lerp(v.start,v.land,cover/v.length)
  const distance=dist(next,actor.p)
  actor.p=next;actor.yaw+=turn(actor.yaw,v.heading)*Math.min(1,dt*22)
  let y
  if(up){
    // Push through the arms, tuck both feet above the lip, then straighten
    // the legs as the leading foot plants on the vehicle.
    const tuck=smooth((f-.12)/.225)*smooth((.95-f)/.493)
    y=v.y+v.high*smooth((f-.039)/.385)-Math.min(.426,v.high*.387)*tuck
  }else{
    const rise=smooth(f/.33),fall=smooth((1-f)/.302)
    const gain=Math.max(.28,v.high-.306)+.075*Math.sin(Math.PI*f)
    y=v.y+(v.floor-v.y)*f+gain*rise*fall
  }
  if(f>=1){
    actor.vault=null;actor.p=v.land
    if(up)actor.support=v.support
    y=v.floor
  }
  return {distance,y}
}
export function vaultStep(g,dt){
  const v=g.vault,before=v.progress
  const {distance,y}=travelFrame(g,dt)
  g.stats.distance+=distance;g.speed=distance/dt
  g.y=y;g.volume=22;g.velocity=[0,0]
  if(before<.217&&v.progress>=.217)g.sound?.('climb',g.p,.84,v.top)
  if(!g.vault){
    g.velocity=add([0,0],v.u,g.support?.14:1.75);g.footfall(v.land)
  }
}

