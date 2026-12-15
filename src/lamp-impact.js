import {add,clamp,dir,dist2,dot,normal,turn} from './geo.js'
import {T,STRIDE} from './mesh.js'

// Bake the intact light once into the normal tile batches. On impact keep
// only the few vertex ranges that must flex. The plinth remains static.
export const socket=.189
const bearing=v=>Math.atan2(v[1],v[0])
const postKey=(d,s)=>d.key+'/lamp/'+s.a.map(n=>Math.round(n*64).toString(36)).join(',')

function strike(d,s,record,at){
  const [yaw,angle,twist,life]=record,light=s.lamp
  if(light.source)d.lights=d.lights.filter(l=>l!==light.source)
  const last=light.bend
  s.snapped=angle>1
  light.bend={yaw,angle,twist,at,life,from:last?.angle||0,prev:last?.yaw??yaw}
  if(!last)(d.struck??=[]).push(s)
  d.lampRev=(d.lampRev||0)+1
}
export function restoreLamp(g,d,s){
  const r=g.breaks.get(postKey(d,s))
  if(!Array.isArray(r)||r.length!==4||!r.every(Number.isFinite)||Math.abs(r[0])>7||
     !(r[1]>0&&(r[1]<=.41||r[1]>=1.18&&r[1]<2))||Math.abs(r[2])>3.15||r[3]<.2||r[3]>2)return
  strike(d,s,r,-Infinity)
}

// Test both sides of the kerb for a clear landing. The outreach arm twists
// to lie parallel to the ground. Prefer the side away from the vehicle.
function landing(g,s,v,out){
  const sp=g.space,h=s.h+.26,p=s.a
  const side=normal(out)
  const prefer=(p[0]-v.p[0])*side[0]+(p[1]-v.p[1])*side[1]>.01?1:-1
  const standard=bearing(s.lamp.u)
  for(const offset of [.82,1.32,-.86,.38,-1.36,1.75,0,-.34,-1.81]){
    const yaw=bearing(out)+prefer*offset,u=dir(yaw),q=add(p,u,h)
    if(sp.cast(p,s.y+.53,q,s.y+.53,.177,v.id)<1)continue
    let rise=-.36
    for(let j=1;j<=6;j++){
      const reach=h*j/6,a=add(p,u,reach)
      rise=Math.max(rise,((sp.get(a)?sp.height(a):s.y)-s.y+(j>=5?.074:-.032))/reach)
    }
    if(rise>.33)continue
    const arm=dot(s.lamp.u,normal(u))>0?1:-1
    for(const sign of [arm,-arm]){
      const tip=add(q,normal(u),sign*1.72)
      if(sp.cast(q,s.y+.46,tip,s.y+.46,.24,v.id)<1)continue
      const lift=Math.max(rise,((sp.get(tip)?sp.height(tip):s.y)-s.y+.053)/h)
      if(lift>.33)continue
      const twist=turn(standard,yaw+sign*Math.PI/2)
      return [yaw,Math.PI/2-Math.atan(lift),twist]
    }
  }
  return null
}

// Low-energy contacts only rock the post. Once buckled the next hit needs
// less work to finish the break. Blocked landings retain a solid pedestal.
export function buckle(g,d,s,v,kg,inverse,speed,out){
  const old=s.lamp.bend
  if(old&&g.time-old.at<.19)return 0
  const impact=kg*speed*speed*.5/inverse
  if(impact<9700)return 0
  const cost=71300*(1-(old?.angle||0)*1.48)
  let seat=null
  if(impact>cost){
    s.snapped=true
    seat=landing(g,s,v,out)
    s.snapped=false
  }
  const record=seat?[...seat,clamp(1.21-.0184*speed,.44,1.04)]:
    [bearing(out),clamp(Math.max(old?.angle||0,.086+impact/274000),.096,.36),0,.58]
  strike(d,s,record,g.time)
  g.breaks.set(postKey(d,s),record)
  g.sound('postBend',s.a,.88)
  if(!seat)return 0
  g.tipping.add(s)
  return cost
}
export function landLamps(g){
  for(const s of g.tipping){
    const b=s.lamp.bend
    if(g.time<b.at+b.life)continue
    g.tipping.delete(s)
    if(!g.space.sectors.has(s.owner)||dist2(g.p,s.a)>140**2)continue
    const u=dir(b.yaw),p=add(add(s.a,u,(s.h+.23-socket)*Math.sin(b.angle)),dir(bearing(s.lamp.u)+b.twist),1.21)
    g.sound('shatter',p,.54)
    g.sound('clang',p,.7)
    g.horde.hear(p,39,1.04)
    g.lensImpact={time:g.time,p,y:g.space.height(p)+.208,out:u,intensity:.36}
  }
}

function deform(buf,start,count,backup,px,py,pz,u,c,s,c2,s2){
  const ar=buf.array,first=start*STRIDE,len=count*STRIDE
  const a=backup||ar.slice(first,first+len)
  const x=u[0],z=u[1]
  for(let j=0;j<len;j+=STRIDE){
    const k=first+j
    for(let n=0;n<=3;n+=3){
      const dx=a[j+n]-(n?0:px),dy=a[j+n+1]-(n?0:py),dz=a[j+n+2]-(n?0:pz)
      const rx=dx*c2-dz*s2,rz=dz*c2+dx*s2
      const proj=rx*x+rz*z,shift=(c-1)*proj+s*dy
      ar[k+n]=rx+x*shift+(n?0:px)
      ar[k+n+1]=dy*c-proj*s+(n?0:py)
      ar[k+n+2]=rz+z*shift+(n?0:pz)
    }
    if(a[j+8]===T.light||a[j+8]===T.signal){ar[k+8]=T.metal;ar[k+9]=0x484238}
  }
  buf.addUpdateRange(first,len)
  buf.needsUpdate=true
  return a
}
export function bendLamps(t,time){
  const d=t.d
  if(!d.struck||t.settled===d.lampRev)return
  let settled=0
  for(const post of d.struck){
    const l=post.lamp,b=l.bend
    if(b.complete){settled++;continue}
    const a=clamp((time-b.at)/b.life),k=clamp((a-1)/.39)
    // The first impulse buckles the sleeve. Gravity accelerates the head
    // through the last part of the fall, followed by two smaller rebounds.
    const hard=post.snapped
    const f=hard?a*(.52+.48*a):1-(1-a)*Math.exp(-6*a)*Math.cos(10*a)
    const angle=b.from+(b.angle-b.from)*f-(hard?.113*Math.abs(Math.sin(k*6.283))*(1-k)**2:0)
    const twist=b.twist*a*(2-a)
    const px=post.a[0]-d.origin[0],pz=post.a[1]-d.origin[1]
    const u=dir(b.prev+turn(b.prev,b.yaw)*clamp(a*3.7))
    const params=[px,post.y+socket,pz,u,Math.cos(angle),Math.sin(angle),Math.cos(twist),Math.sin(twist)]
    l.main=deform(t.base.geometry.attributes.position.data,l.base,l.n,l.main,...params)
    l.detail=deform(t.near.geometry.attributes.position.data,l.near,l.m,l.detail,...params)
    if(k>=1){
      b.complete=true;settled++
      if(hard)l.main=l.detail=null
    }
  }
  if(settled===d.struck.length)t.settled=d.lampRev
}

