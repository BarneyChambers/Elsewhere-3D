import {attackOrder,orders} from './raid-lines.js'
import {add,clamp,dist,dist2,dot,facing,heading,inShape,normal,pick,roll,segDist2,sub,turn,unit} from './geo.js'
import {guns} from './field-kit.js'
import {issued} from './wardrobe/ratings.js'
import {biteOutfit} from './wardrobe/gameplay.js'
import {useDoor} from './interaction.js'
import {breakCrossed} from './windows.js'
import {blocksGuard,breach,repel} from './raid-contact.js'
import {footingClear} from './raider-sites.js'

const grace=5.5
const watchHeight=1.42
const height=t=>t.aimY??(t.y+(t.crouch?.84:t.driving?1.12:1.21))
const alive=t=>t&&t.raidActive!==false&&!t.paused&&!t.dead&&!t.flight&&!t.pilot&&!t.trainTrip&&!t.passenger
const awake=a=>a.hp>0&&!a.stun
const muzzle=a=>({p:a.p,y:a.y+watchHeight})

// Use the same openings as the player's ballistics, including boards,
// repaired panes, lintels and the slab between two flats. Hitting an
// occupied car reaches its chassis, never its protected occupant.
function shotPath(space,a,t){
  if(Math.abs(t.y-a.y)>3.3||dist2(a.p,t.p)>36**2)return false
  return space.cast(a.p,a.y+watchHeight,t.p,height(t),.036,t.driving||null,false,true)>.998
}
// Smoke breaks target acquisition, never the physical path of a round
// already fired by the owner of a shared encounter.
function sight(g,a,t){
  return shotPath(g.space,a,t)&&!g.effects.obscured(a.p,t.p,t.y)
}
export function receiveShot(g,a,power){
  if(!alive(g)||g.mode!=='survival'||g.benchmark||g.serverReplica||!a||a.hp<=0||
    !(power>0&&power<=22)||!shotPath(g.space,a,g))return false
  if(g.evading&&g.evading.progress>.13&&g.evading.progress<.8)return false
  if(g.driving){
    g.damageCar(power*.68)
    g.sound('hit',g.p,.84,g.y)
    return true
  }
  const mitigated=power*(1-(issued[g.equip.body]?.mitigation||0))
  g.health=Math.max(0,g.health-mitigated)
  g.damage=1
  g.pain=Math.min(100,g.pain+4)
  g.mood=Math.max(0,g.mood-2)
  biteOutfit(g)
  if(roll(a.seed,++g.serial)<(g.equip.body==='vest'?.035:.105))g.bleed=Math.min(4,g.bleed+1)
  if(!g.health)g.deathCause='Raider gunfire'
  g.sound('hurt')
  return true
}

function front(g,site,t){
  const delta=sub(t.p,site.p)
  if(dot(delta,site.door.out)<-.6)return false
  // A shout through the front door is audible before the door opens.
  // Never use this relaxed query to authorise a bullet.
  return g.space.cast(site.p,site.y+1.41,t.p,height(t),.05,site.door)>.995
}

function trespassing(g,group,site,t,leaving){
  if(!alive(t)||Math.abs(t.y-site.y)>2.45)return false
  if(inShape(t.p,site.room))return true
  if(dist2(site.p,t.p)<(leaving?10.8:8.6)**2&&front(g,site,t))return true
  return group.members.some(a=>a.hp>0&&dist2(a.p,t.p)<(leaving?8:5.3)**2&&sight(g,a,t))
}

function focus(g,group,site){
  const engaging=group.phase==='hostile'
  let actor,near=Infinity
  const consider=t=>{
    if(!alive(t))return
    const d=dist2(group.p,t.p)
    if(d>36**2||d>=near||Math.abs(t.y-site.y)>3.3)return
    if(!engaging&&!trespassing(g,group,site,t,group.phase==='warn'))return
    if(engaging&&d>14**2&&!group.members.some(a=>a.hp>0&&sight(g,a,t)))return
    actor=t;near=d
  }
  if(g.metroParty)for(const t of g.metroParty.values())consider(t)
  else consider(g)
  consider(g.coopWorld?.visitor)
  return actor
}

export function announce(g,target,phase,p,y,text,length,remaining){
  const clock=target.time??g.time
  const n={phase,p:p.slice(),y,text,until:clock+length}
  if(remaining!=null){n.end=clock+remaining;n.since=n.end-grace}
  if(target===g.coopWorld?.visitor)g.coopWorld.raidNotice?.(n)
  else if(target.raids)target.raids.notice=n
}

function tell(g,group,site,t,phase){
  const a=group.members.find(a=>a.hp>0)
  if(!a)return
  const warn=phase==='warn',safe=phase==='safe',line=warn?pick(orders,a.seed,12):attackOrder
  const text=safe?'Keep moving. We’re done here.':line
  const duration=warn?group.remaining:safe?2.7:6.2
  const fresh=phase!==group.lastCall
  const previous=group.heard
  if(fresh){
    group.heard=new WeakSet()
    group.lastCall=phase
  }
  // Focus chooses the closest threat. Everyone at the entrance still has
  // to hear the same order, even when joining halfway through a warning.
  const notify=peer=>{
    if(!peer||group.heard.has(peer))return
    if(peer!==t&&!(safe?previous?.has(peer):trespassing(g,group,site,peer,true)))return
    group.heard.add(peer)
    announce(g,peer,phase,site.p,site.y,text,duration,warn?group.remaining:null)
    if(warn)peer.log?.('Armed raiders at '+site.door.name+'. They warned me to leave.')
  }
  notify(t)
  if(g.metroParty)for(const peer of g.metroParty.values())notify(peer)
  else notify(g)
  notify(g.coopWorld?.visitor)
  if(fresh&&!safe){
    g.sound(warn?'raidWarning':'raidHostile',site.p,1,site.y,{line:text})
    g.horde.hear(site.p,22,1.6,false,site.y)
  }
}

export function provoke(g,group,site,t=g){
  if(group.phase==='flee')return
  if(group.phase!=='hostile'){
    group.phase='hostile'
    group.volley=.68
    if(site)tell(g,group,site,t,'hostile')
    for(const a of group.members)if(a.hp>0)a.delay=Math.max(a.delay,.53+.85*roll(a.seed,17))
  }
  group.remaining=12
  group.think=0
}

function updateWarning(g,group,site,t){
  if(group.phase==='idle'){
    if(t){
      group.phase='warn'
      group.remaining=grace
      tell(g,group,site,t,'warn')
    }
  }else if(group.phase==='warn'){
    if(!t){
      group.phase='idle';group.remaining=0
      tell(g,group,site,group.lastTarget||g,'safe')
    }else if(!group.remaining)provoke(g,group,site,t)
    else if(t!==group.lastTarget||g.metroParty||g.coopWorld?.visitor)tell(g,group,site,t,'warn')
  }else if(t&&dist2(t.p,site.p)<14**2){
    if(t!==group.lastTarget||g.metroParty||g.coopWorld?.visitor)tell(g,group,site,t,'hostile')
    group.remaining=12
  }
  else if(!group.remaining){
    group.phase='idle'
    if(group.lastTarget)tell(g,group,site,group.lastTarget,'safe')
    group.lastCall=null
    group.heard=null
  }
  group.lastTarget=t
}

function occupied(group,a,p,radius){
  return group.members.some(b=>b!==a&&b.hp>0&&dist2(p,b.p)<radius*radius)
}
function clearLine(group,a,t,p=a.p){
  return !group.members.some(b=>b!==a&&b.hp>0&&segDist2(b.p,p,t.p)<.29**2)
}

// Pick a short step into a usable line of sight, or move back toward the
// original watch point. Never route a defender through a wall or outside.
function reposition(g,group,site,a,t){
  const delta=unit(sub(t.p,a.p)),side=normal(delta)
  const sign=roll(a.seed,34)>.5?1:-1
  const offsets=[[.84,0],[-.84,0],[1.44,.45],[-1.44,.45],[0,.94]]
  for(const [x,z] of offsets){
    const p=add(add(a.p,side,x*sign),delta,z)
    if(dist2(p,a.post)>5.4**2||dist2(p,site.p)<1.57**2||occupied(group,a,p,.88)||
      !footingClear(g.space,site.room,p)||g.space.cast(a.p,a.y+.86,p,a.y+.86,.27)<.995)continue
    if(sight(g,{p,y:a.y},t)&&clearLine(group,a,t,p))return p
  }
  return a.post
}

function fire(g,group,a,t){
  const gun=guns[a.gun],heavy=gun.voice==='warden'||gun.voice==='grouse'
  const distance=dist(a.p,t.p)
  const power=heavy?17:gun.voice==='courier'?10:12
  const chance=clamp(.92-distance*.026-(t.crouch?.13:0)-Math.min(.26,(t.speed||0)*.055),.18,.9)
  a.shotAt=g.time;a.shots++
  a.delay=(heavy?1.92:1.36)+.61*roll(a.seed,740+a.shots)
  group.volley=.62+.31*roll(a.seed,360+a.shots)
  if(++a.rounds>=Math.min(gun.size,heavy?3:5)){
    a.rounds=0
    a.reload=1.7
    a.reloadAt=g.time
  }
  g.sound(a.gun,a.p,1,a.y,a)
  g.horde.hear(a.p,74,2.7,true,a.y)
  breakCrossed(g,muzzle(a),{p:t.p,y:height(t)})
  if(roll(a.seed,500+a.shots)>chance)return
  if(t.infected)return repel(g,a,t,power)
  if(t===g.coopWorld?.visitor)g.coopWorld.raidShot?.(a,power)
  else t.raids.receive(a,power)
}

export function think(g,group,site){
  const t=focus(g,group,site)
  updateWarning(g,group,site,t)
  const engaged=group.phase==='hostile'&&t
  // A barred entrance is still solid. In plain sight of the porch a
  // defender opens the actual door, using the normal animation and sound.
  if(engaged&&!g.space.open.has(site.door.id)&&!g.space.blocked.has(site.door.id)&&
    dist2(t.p,site.p)<12**2&&front(g,site,t)&&group.members.some(a=>awake(a)&&
      g.space.cast(a.p,a.y+1.3,site.p,site.y+1.3,.06,site.door)>.997)){
    useDoor(g,site.door)
    group.volley=Math.max(group.volley,.52)
  }
  for(const a of group.members){
    if(!awake(a))continue
    const intruder=breach(g,group,a)
    const target=intruder||t||site
    a.look=heading(sub(target.p,a.p))
    a.pitch=target===site?0:Math.atan2(a.y+watchHeight-height(target),dist(a.p,target.p))
    if(target===site)a.look+=Math.sin(g.time*.53+roll(a.seed,43)*6.28)*.43
    a.state=a.reload?'reload':intruder||engaged?'aim':t?'warn':'guard'
    if(!(intruder||engaged)||a.reload){
      a.moveTo=a.post
      continue
    }
    if(!intruder&&(!sight(g,a,t)||!clearLine(group,a,t))){
      if(!a.moveTo||dist2(a.moveTo,a.p)<.15||a.blocked){
        a.moveTo=reposition(g,group,site,a,t)
        a.blocked=false
      }
      a.delay=Math.max(a.delay,.32)
      continue
    }
    a.moveTo=null
    if(!a.delay&&!group.volley&&Math.abs(turn(a.yaw,a.look))<.15)fire(g,group,a,target)
  }
}

export function moveGuard(g,group,site,a,dt){
  a.speed=0
  if(!awake(a))return
  if(a.look!=null)a.yaw+=clamp(turn(a.yaw,a.look),-dt*4.7,dt*4.7)
  const dest=a.moveTo
  if(!dest||dist2(dest,a.p)<.075**2)return
  const step=Math.min(dt*1.67,dist(a.p,dest))
  const q=g.space.move(a.p,add([0,0],unit(sub(dest,a.p)),step),a.y,.34,1.78)
  if(occupied(group,a,q,.7)||blocksGuard(g,a,q)||!inShape(q,site.room)||Math.abs(g.space.ground(q,a.y)-a.y)>.12||
    dist2(q,site.p)<1.5**2||dist2(q,a.p)<step*step*.03){a.blocked=true;return}
  const moved=dist(a.p,q)
  a.travel+=moved;a.speed=moved/dt;a.p=q
}

export function flee(g,a,dt){
  a.speed=0
  // A shove out of the seat, a catching step, then a full sprint. The
  // timer survives a checkpoint. The forward lean reaches spectators
  // without making them replay an exit when they join a chase in progress.
  a.pitch=clamp(g.raids.groups.get(a.group).volley,0,.84)
  if(!awake(a))return
  const t=1-a.pitch/.84,run=clamp((t-.25)/.75)
  const speed=.96+.91*clamp(1-t/.27)**2+3.86*run*run*(3-2*run)
  const away=a.pitch>.44||dist2(a.p,g.p)>=100?a.yaw:heading(sub(a.p,g.p))
  const first=roll(a.seed,12)<.5?1:-1
  for(const bias of [0,.67,-.67,1.38,-1.38,2.3]){
    const yaw=away+first*bias
    const q=g.space.move(a.p,add([0,0],facing(yaw),speed*dt),a.y,.34,1.78)
    const step=dist(q,a.p)
    if(step<speed*dt*.29||step>speed*dt+.08)continue
    const y=g.space.ground(q,a.y)
    if(blocksGuard(g,a,q)||!g.space.get(q)||Math.abs(y-a.y)>.34||g.space.water(q,y)||g.space.room(q,y)||g.space.solid(q,y,.34,1.78))continue
    const direction=unit(sub(q,a.p))
    if(a.pitch>.28&&g.space.solid(add(q,direction,.31),y,.36,1.65))continue
    a.yaw=heading(direction)
    a.p=q;a.y=y;a.travel+=step;a.speed=Math.min(4.82,step/dt)
    return
  }
}
