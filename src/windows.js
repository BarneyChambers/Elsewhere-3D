import {add,sub,dot,clamp,hash,roll,dist2,nearest} from './geo.js'

// IDs depend on generator features and wall coordinates, not mesh slots.
// They survive streaming, changes to nearby plots and a saved expedition.
export const paneKey=(wall,cut,level)=>wall.room+'@'+wall.wall+'/'+level+'/'+Math.round(cut.x*1000)
const along=(wall,p)=>(p[0]-wall.a[0])*wall.u[0]+(p[1]-wall.a[1])*wall.u[1]

export function openPane(wall,p,y,r=0,trace,t){
  const x=along(wall,p),dy=y-wall.y
  const level=Math.floor(dy/wall.rise),cuts=wall.levels[level]
  if(!cuts)return false
  const pad=.034+r
  for(const cut of cuts){
    if(cut.door)continue
    const dx=x-cut.x,h=dy-level*wall.rise-cut.b
    if(Math.abs(dx)>cut.w*.5-pad||h<pad||h>cut.h-pad)continue
    // Test only the actual timber strips, including their individual slant.
    if(cut.boards)for(const [bottom,slope] of cut.boards){
      const edge=bottom+slope*(.5+dx/(cut.w*1.16))
      if(h>=edge-r&&h<=edge+.19+r)return false
    }
    if(Array.isArray(trace))trace.push({t,id:paneKey(wall,cut,level),p,y,u:wall.u,out:wall.out})
    return true
  }
  return false
}

export function breakWindow(g,hit){
  const {id,p,y,u,out}=hit
  if(g.brokenPanes[id])return false
  g.brokenPanes[id]=true
  g.glassVersion++
  g.sound('shatter',p,1,y)
  if(g.shards.length>=7)g.shards.shift()
  g.shards.push({p,y,u,out,seed:hash(id),time:g.time})
  return true
}
export function breakCrossed(g,from,to,r=.031){
  const hits=[]
  const fraction=g.space.project(from.p,from.y,to.p,to.y,r,hits)
  let shattered=false
  for(const hit of hits)if(hit.t<=fraction+.00001)shattered=breakWindow(g,hit)||shattered
  return shattered
}

// Search at the existing, staggered perception cadence. A wall reference
// stays here in a weak table so it never serialises with an infected agent.
const contacts=new WeakMap()
export function windowSense(g,z,d){
  if(!g.room||g.room.level>0||d>14||z.decoy||z.vault||z.stagger>.02||z.support||z.hp<=0){
    contacts.delete(z);return false
  }
  const floor=z.floorY??g.space.height(z.p),room=g.room
  let best=.99**2,next
  g.space.each(z.p,1.1,s=>{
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
    const foot=add(q,w.out,pane?.554:.623)
    const shift=pane?clamp(pane.x-x,-.041,.041):0
    next={w,foot:add(foot,w.u,shift),q,pane,level,floor}
  })
  if(!next){contacts.delete(z);return false}
  const prior=contacts.get(z)
  if(prior?.w===next.w&&prior.pane===next.pane){
    next.start=prior.start;next.beat=prior.beat;next.phase=prior.phase
  }else{
    next.start=g.time
    next.beat=.93+roll(hash(z.id),52)*.64
    next.phase=roll(hash(z.id),27)*.56
  }
  contacts.set(z,next)
  return !!next.pane&&g.space.project(z.p,floor+1.36,g.p,g.y+1.16,.046)>.999
}

export function leanOnWall(g,z,chase,dt){
  const c=contacts.get(z)
  if(!c||!chase||!g.room||g.room.level>0||z.decoy||z.stagger>.02||z.attack>0||z.vault||z.support||
    dist2(z.p,c.q)>1.18||(g.room.stairs?.id||g.room.id)!==c.w.room){
    z.press=null
    return null
  }
  const cycle=(g.time-c.start)/c.beat+c.phase,phase=cycle%1
  // Those on a pier or beside the door keep shuffling sideways. After
  // several attempts, even the first row will peel off to find the door.
  const passage=g.space.open.has(c.w.room)&&!g.space.blocked.has(c.w.room)
  if(g.room.door&&dist2(z.p,g.room.door)<(passage?2.54:1.69)**2){z.press=null;return null}
  const hold=c.pane&&cycle<(passage?1.05:3.2+c.phase*4)
  if(!hold&&dist2(z.p,c.q)>.73**2){z.press=null;return null}
  const f=clamp((phase-.16)/.32),drive=f*f*(3-2*f)*(1-clamp((phase-.49)*2.15))
  const p=add(c.foot,c.w.out,.083*(1-drive))
  const id=c.pane?paneKey(c.w,c.pane,c.level):''
  const open=id&&g.brokenPanes[id]&&!c.pane.boards
  const intensity=hold?1:.47
  z.press={phase,drive:intensity*drive,reach:hold&&open?.19:0}
  if(hold&&phase>=.44&&phase-dt/c.beat<.44&&g.time>=(g.knockAt||0)){
    g.knockAt=g.time+.135
    const y=c.floor+1.34
    if(!g.brokenPanes[id]&&!c.pane.boards&&cycle>=2){
      breakWindow(g,{id,p:c.q,y,u:c.w.u,out:c.w.out})
      g.horde.hear(c.q,21,.88)
    }else if(!open)g.sound('windowKnock',c.q,.81,y)
    else if(g.time>=(g.rattleAt||0)){
      g.rattleAt=g.time+.84;g.sound('groan',z.p,.79,c.floor,z)
    }
  }
  return {p,out:c.w.out,hold}
}

