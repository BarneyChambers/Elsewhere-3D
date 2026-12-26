import {add,sub,dot,clamp,hash,roll,dist2,nearest,centerBox} from './geo.js'
import {impactNoise} from './impact-noise.js'

// IDs depend on generator features and wall coordinates, not mesh slots.
// They survive streaming, changes to nearby plots and a saved expedition.
export const paneKey=(wall,cut,level)=>wall.room+'@'+wall.wall+'/'+level+'/'+Math.round(cut.x*1000)
const along=(wall,p)=>(p[0]-wall.a[0])*wall.u[0]+(p[1]-wall.a[1])*wall.u[1]

export function openPane(wall,p,y,r=0,trace,t,patches){
  const x=along(wall,p),dy=y-wall.y
  const level=Math.floor(dy/wall.rise),cuts=wall.levels[level]
  if(!cuts)return false
  const pad=.034+r
  for(const cut of cuts){
    if(cut.door)continue
    const dx=x-cut.x,h=dy-level*wall.rise-cut.b
    if(Math.abs(dx)>cut.w*.5-pad||h<pad||h>cut.h-pad)continue
    if(patches?.size&&patches.has(paneKey(wall,cut,level)))return false
    // Test only the actual timber strips, including their individual slant.
    if(cut.boards)for(const [bottom,slope] of cut.boards){
      const edge=bottom+slope*(.5+dx/(cut.w*1.16))
      if(h>=edge-r&&h<=edge+.19+r)return false
    }
    if(Array.isArray(trace))trace.push({t,id:paneKey(wall,cut,level),p,y,floor:wall.y+level*wall.rise,u:wall.u,out:wall.out})
    return true
  }
  return false
}

export function breakWindow(g,hit,source){
  const {id,p,y,u,out}=hit
  if(g.brokenPanes[id])return false
  g.brokenPanes[id]=true
  g.glassVersion++
  g.glassChanges?.set(id.slice(0,id.lastIndexOf('@')),g.glassVersion)
  g.sound('shatter',p,1,y)
  impactNoise(g,p,hit.floor??y-1.21,21,source,Number.isFinite(hit.t)?y:undefined)
  if(g.shards.length>=7)g.shards.shift()
  g.shards.push({p,y,u,out,seed:hash(id),time:g.time})
  return true
}
export function breakCrossed(g,from,to,r=.031,cover,source){
  const hits=[]
  const fraction=g.space.project(from.p,from.y,to.p,to.y,r,hits,cover)
  let shattered=false
  for(const hit of hits){
    if(hit.t>fraction+.00001)continue
    // A pane replaced or boarded after this shot must survive validation.
    if(cover&&(cover.broken.has(hit.id)||g.space.patches.has(hit.id)))continue
    shattered=breakWindow(g,hit,source)||shattered
  }
  return shattered
}

// Search at the existing, staggered perception cadence. A wall reference
// stays here in a weak table so it never serialises with an infected agent.
const contacts=new WeakMap()
export function windowSense(g,z,d,room=g.room,observe=true){
  if(!room||room.level>0||d>14||z.decoy||z.vault||z.support||z.hp<=0){
    contacts.delete(z);return false
  }
  const floor=z.floorY??g.space.height(z.p),radius=1.16
  let best=1.152**2,next
  g.space.each(z.p,radius,s=>{
    const w=s.glazing
    if(!w||w.room!==(room.stairs?.id||room.id)||s.y>floor+1.7||s.y+s.h<floor+.6)return
    const q=nearest(z.p,s.a,s.b),d2=dist2(q,z.p)
    if(d2>best||dot(sub(z.p,q),w.out)<.02)return
    const x=along(w,q),h=floor-w.y+1.32,level=Math.floor(h/w.rise)
    const cuts=w.levels[level]
    if(!cuts)return
    let pane,offset=Infinity
    for(const cut of cuts){
      if(cut.door||cut.b+.22>h-level*w.rise)continue
      const dx=Math.abs(cut.x-x)
      if(dx<offset&&dx<cut.w*.5-.156){pane=cut;offset=dx}
    }
    best=d2
    const step=pane&&!pane.boards?.614:.789
    const foot=add(q,w.out,step*clamp(z.scale||1,.926,1.078))
    const shift=pane?clamp(pane.x-x,-.068,.068):0
    next={w,foot:add(foot,w.u,shift),q,pane,level,floor}
  },centerBox(z.p,radius))
  if(!next){contacts.delete(z);return false}
  const prior=contacts.get(z)
  if(prior?.w===next.w&&prior.pane===next.pane){
    next.start=prior.start;next.beat=prior.beat;next.phase=prior.phase;next.id=prior.id
  }else{
    next.start=g.time
    next.id=next.pane?paneKey(next.w,next.pane,next.level):''
    next.beat=.93+roll(hash(z.id),52)*.64
    next.phase=roll(hash(z.id),27)*.56
  }
  contacts.set(z,next)
  return observe&&!!next.pane&&z.stagger<=.02&&g.space.project(z.p,floor+1.36,g.p,g.y+(g.crouch?.84:1.16),.046)>.999
}

// The two nearest distinct supporting planes fit in the same instance
// attributes as a facade and its window. Use the nearest point on the real
// segment so the end of a door jamb cannot extend across an open passage.
function solidContact(space,z,y,plane,opening,index){
  let x1=0,z1=0,r1=Infinity,x2=0,z2=0,r2=Infinity
  // The margin covers the door and hand offsets. The indexed extents
  // include each wall's own thickness, even on a wide pier.
  const reach=1.32*z.scale,radius=reach+.2
  space.each(z.p,radius,s=>{
    if(s.glazing||s.entity||s.fence||s.y>=y+1.8||s.y+s.h<=y+.65)return
    const q=nearest(z.p,s.a,s.b)
    const dx=z.p[0]-q[0],dz=z.p[1]-q[1],len=Math.hypot(dx,dz)
    if(len<.001)return
    const gap=Math.max(.025,len-Math.max(s.door?.135:.12,s.r+.025))
    if(gap>reach||gap>=r2)return
    const x=dx/len,v=dz/len
    if(x*x1+v*z1>.995){
      if(gap<r1){x1=x;z1=v;r1=gap}
    }else if(gap<r1){
      x2=x1;z2=z1;r2=r1
      x1=x;z1=v;r1=gap
    }else{
      x2=x;z2=v;r2=gap
    }
  },centerBox(z.p,radius))
  if(r1===Infinity)plane.setXYZW(index,0,0,0,0)
  else plane.setXYZW(index,x1,z1,r1,-2)
  opening.setXYZW(index,x2,z2,r2===Infinity?1:r2,0)
}

// A movement capsule protects the body. Animated forearms and fingers
// extend further. Send the current facade in character-relative metres
// to the instanced pose shader. This keeps the same buffers and draws
// for a single infected and a packed window. No world-scale GPU floats.
export function wallContact(g,z,y,plane,opening,index){
  const c=contacts.get(z)
  if(!c||z.ingress||z.vault||z.support||z.ragdoll||!g.room||(g.room.stairs?.id||g.room.id)!==c.w.room||
     dist2(z.p,c.q)>1.54){
    if(!z.ingress&&!z.vault&&!z.support&&!z.ragdoll&&g.space?.each&&
       (z.metro||z.floorY!=null||g.room)&&dist2(z.p,g.p)<48**2){
      solidContact(g.space,z,y,plane,opening,index)
      return
    }
    plane.setXYZW(index,0,0,0,0)
    return
  }
  const {w,pane,level}=c,ox=w.out[0],oz=w.out[1]
  const dx=z.p[0]-w.a[0],dz=z.p[1]-w.a[1]
  const distance=dx*ox+dz*oz
  if(distance<.004||distance>1.162){
    plane.setXYZW(index,0,0,0,0)
    return
  }
  const t=dx*w.u[0]+dz*w.u[1]
  if(g.space.open.has(w.room)&&!g.space.blocked.has(w.room)&&
     w.levels[level].some(c=>c.door&&Math.abs(c.x-t)<c.w*.5+.09)){
    plane.setXYZW(index,0,0,0,0)
    return
  }
  const free=pane&&!pane.boards&&!g.space.patches.has(c.id)
  const reach=free&&g.brokenPanes[c.id]?-.318:.064
  plane.setXYZW(index,ox,oz,distance,reach)
  if(!free){opening.setXYZW(index,0,0,0,0);return}
  const x=(pane.x-t)*(w.u[1]*ox-w.u[0]*oz)
  const sill=w.y+level*w.rise+pane.b-y
  opening.setXYZW(index,x,pane.w*.5-.085,sill+.097,sill+pane.h-.073)
}

export function leanOnWall(g,z,chase,dt,room=g.room){
  const c=contacts.get(z)
  if(!c||!chase||!room||room.level>0||z.decoy||z.stagger>.02||z.attack>0||z.vault||z.support||
    dist2(z.p,c.q)>1.18||(room.stairs?.id||room.id)!==c.w.room){
    z.press=null
    return null
  }
  const cycle=(g.time-c.start)/c.beat+c.phase,phase=cycle%1
  // Those on a pier or beside the door keep shuffling sideways. After
  // several attempts, even the first row will peel off to find the door.
  const passage=g.space.open.has(c.w.room)&&!g.space.blocked.has(c.w.room)
  if(room.door&&dist2(z.p,room.door)<(passage?2.54:1.69)**2){z.press=null;return null}
  // If the search for a door strands the same agent in the crush, it
  // tries the window again. Never pull it back from an available door.
  const retry=g.time-c.start-11.5-c.phase*4
  const again=!passage&&retry>0&&retry%(c.beat*6.7)<c.beat*2.34
  const hold=c.pane&&(cycle<(passage?1.05:3.2+c.phase*4)||again)
  if(!hold&&dist2(z.p,c.q)>.945**2){z.press=null;return null}
  const f=clamp((phase-.16)/.32),drive=f*f*(3-2*f)*(1-clamp((phase-.49)*2.15))
  const p=add(c.foot,c.w.out,.083*(1-drive))
  const id=c.id
  const patched=g.space.patches.has(id)
  const open=id&&g.brokenPanes[id]&&!c.pane.boards&&!patched
  const intensity=hold?1:.54
  z.press={phase,drive:intensity*drive,reach:open?(hold?.176:.086):0}
  if(hold&&phase>=.44&&phase-dt/c.beat<.44&&g.time>=(g.knockAt||0)){
    g.knockAt=g.time+.135
    const y=c.floor+1.34
    if(!g.brokenPanes[id]&&!c.pane.boards&&cycle>=2){
      breakWindow(g,{id,p:c.q,y,floor:c.floor,u:c.w.u,out:c.w.out},{world:true,instigator:z.id})
    }else if(!open)g.sound(patched||c.pane.boards?.length?'boardKnock':'windowKnock',c.q,.81,y)
    else if(g.time>=(g.rattleAt||0)){
      g.rattleAt=g.time+.84;g.sound('groan',z.p,.79,c.floor,z)
    }
  }
  return {p,out:c.w.out,hold}
}

