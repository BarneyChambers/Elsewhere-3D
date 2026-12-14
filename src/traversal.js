import {contains,add,dist,sub,unit,dot,lerp,heading,turn,clamp,segDist2} from './geo.js'

const radius=.337
const smooth=t=>clamp(t)**2*(3-2*clamp(t))
const cross=(p,q)=>p[0]*q[1]-p[1]*q[0]

// The probe uses the same collision capsules as walking. Only a single low,
// narrow obstacle with a clear approach and a walkable landing is eligible.
export function planVault(space,p,y,direction){
  const u=unit(direction)
  if(!u[0]&&!u[1])return null
  const hits=[]
  space.each(add(p,u,1.1),1.65,s=>{
    if(s.door||s.entity||s.h<.45||s.y>y+.18)return
    const height=s.y+s.h-y
    if(height<.47||height>1.215)return
    const wall=sub(s.b,s.a)
    const d=cross(u,wall)
    if(Math.abs(d)<.00001)return
    const delta=sub(s.a,p)
    const at=cross(delta,wall)/d,t=cross(delta,u)/d
    if(t<0||t>1||at<.29||at>2.18)return
    const r=Math.min(s.r/.55,.12)
    hits.push({at,near:at-r,far:at+r,top:height,allow:Math.abs(dot(unit(wall),u))<.73})
  })
  if(!hits.length)return null
  hits.sort((a,b)=>a.at-b.at)
  const first=hits[0]
  if(first.at>1.24||!first.allow)return null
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
  if(Math.abs(floor-y)>.295||space.solid(land,floor,.422,1.87))return null
  const blocked=space.each(add(p,u,length*.5),length*.5+.51,s=>{
    if(s.shape&&contains(land,s.shape))return true
    if(s.y+s.h<=y+.02||s.y>=Math.max(floor,y)+high+1.62)return false
    if(!s.entity&&!s.door&&s.y<y+.18&&Math.abs(s.y+s.h-y-high)<.24){
      // Never emerge between the two faces of a wide solid.
      if(s.h>.44&&s.h<=1.25)return false
    }
    for(let i=0;i<18;i++)if(segDist2(add(p,u,length*i/18),s.a,s.b)<(radius+s.r)**2)return true
  })
  if(blocked)return null
  return {start:p.slice(),land,y,floor,heading:heading(u),u,length,front,back,step,high,progress:0,
    duration:.609+length*.109}
}
export function startVault(g,plan){
  g.vault=plan;g.stamina-=18
  g.evading=null;g.attack=0;g.pendingStrike=false;g.focus=false
  g.sound('step',g.p,.93);g.train('fitness',.35)
}
export function vaultStep(g,dt){
  const v=g.vault,old=v.progress
  const f=v.progress=Math.min(1,old+dt/v.duration)
  const cover=f<.236?v.step*smooth(f/.236):f<.69?v.step+(v.back-v.step+.549)*smooth((f-.236)/.454):
    v.back+.549+.436*smooth((f-.69)/.31)
  const next=lerp(v.start,v.land,cover/v.length)
  const path=dist(next,g.p)
  g.stats.distance+=path;g.speed=path/dt
  g.p=next;g.yaw+=turn(g.yaw,v.heading)*Math.min(1,dt*22)
  const rise=smooth(f/.33),fall=smooth((1-f)/.302)
  const gain=Math.max(.28,v.high-.306)+.075*Math.sin(Math.PI*f)
  g.y=v.y+(v.floor-v.y)*f+gain*rise*fall
  g.volume=22;g.velocity=[0,0]
  if(f>=1){
    g.vault=null;g.y=v.floor;g.p=v.land
    g.velocity=add([0,0],v.u,1.75);g.footfall(v.land)
  }
}

