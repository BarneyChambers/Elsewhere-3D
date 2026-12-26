import {alive,focus,front,height,muzzle,shotPath,listenOut,lostGlimpse,sight} from './raider-senses.js'
import {attackOrder,orders,patrolSignal} from './raid-lines.js'
import {add,clamp,dist,dist2,facing,heading,pick,roll,sub,turn,unit} from './geo.js'
import {guns} from './field-kit.js'
import {handling} from './fire-control.js'
import {protection,torsoGuard} from './wardrobe/loadout.js'
import {biteOutfit} from './wardrobe/gameplay.js'
import {useDoor} from './interaction.js'
import {breakCrossed} from './windows.js'
import {blocksGuard,repel} from './raid-contact.js'
import {defend} from './raider-support.js'
import {arms,crawling} from './injury.js'
import {changeCrouch,raiderReloadTime} from './raider-injury.js'
import {canOpen} from './raider-route-grid.js'
import {armed,decide,dispatch,secure,stride} from './raider-tactics.js'
import {hurtSurvivor} from './after-action.js'

const grace=5.5
const awake=a=>a.hp>0&&!a.stun

export function receiveShot(g,a,power){
  if(!alive(g)||g.mode!=='survival'||g.benchmark||g.serverReplica||!a||!armed(a)||
    !(power>0&&power<=22)||!shotPath(g.space,a,g))return false
  if(g.evading&&g.evading.progress>.13&&g.evading.progress<.8)return false
  if(g.driving){
    g.damageCar(power*.68,'carShot',a.p)
    g.sound('hit',g.p,.84,g.y)
    return true
  }
  const mitigated=power*(1-protection(g.equip))
  hurtSurvivor(g,mitigated,'Raider gunfire',a.p,a.gun)
  g.damage=1
  g.pain=Math.min(100,g.pain+4)
  g.mood=Math.max(0,g.mood-2)
  biteOutfit(g)
  if(roll(a.seed,++g.serial)<(torsoGuard(g.equip)>0?.035:.105))g.bleed=Math.min(4,g.bleed+1)
  g.sound('hurt')
  return true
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
    // The bearing belongs to the shout. A scout who intercepted someone
    // in the street does not shout from a door twenty metres behind them.
    if(!safe){
      group.origin=null
      for(const b of group.members){
        if(!armed(b)||b.stun||dist2(t.p,b.p)>10**2||g.space.room(b.p,b.y)===site.room||
          group.origin&&dist2(t.p,b.p)>=dist2(t.p,group.origin.p)||!sight(g,b,t))continue
        group.origin={p:b.p.slice(),y:b.y}
      }
    }
  }
  const origin=group.origin||site
  // Focus chooses the closest threat. Everyone at the entrance still has
  // to hear the same order, even when joining halfway through a warning.
  const notify=peer=>{
    if(!peer||group.heard.has(peer))return
    if(peer!==t&&!(safe?previous?.has(peer):group.seen?.has(peer)))return
    group.heard.add(peer)
    announce(g,peer,phase,origin.p,origin.y,text,duration,warn?group.remaining:null)
    if(warn)peer.log?.('Armed raiders at '+site.door.name+'. They warned me to leave.')
  }
  notify(t)
  if(g.metroParty)for(const peer of g.metroParty.values())notify(peer)
  else notify(g)
  notify(g.coopWorld?.visitor)
  if(fresh&&!safe){
    g.sound(warn?'raidWarning':'raidHostile',origin.p,1,origin.y,{line:text})
    g.horde.hear(origin.p,22,1.6,false,origin.y,group.id)
  }
}

function trail(group,clue){
  const {p,y,kind}=clue
  if(!Number.isFinite(y)||Math.abs(y-group.y)>14||dist2(p,group.p)>48**2)return
  group.trail={p:p.slice(),y,kind,age:0,open:true}
}

export function provoke(g,group,site,t=g,source={}){
  if(group.phase==='flee'||!group.members.some(armed))return
  if(group.phase!=='hostile'){
    group.phase='hostile'
    group.attackAt=g.time
    group.volley=.68
    if(site)tell(g,group,site,t,'hostile')
    for(const a of group.members)if(a.hp>0)a.delay=Math.max(a.delay,.53+.85*roll(a.seed,17))
  }
  // A bullet gives a bearing. A blast draws attention to the explosion,
  // never to the concealed survivor who threw it or lit the fuse.
  if(source.from)trail(group,{p:source.from,y:source.blast?source.blastY??site?.y:t.y,kind:'impact'})
  group.remaining=group.trail?17:12
  group.think=0
  dispatch(group)
}

function standDown(g,group,site){
  const target=group.lastTarget||group.challenged
  if(target)tell(g,group,site,target,'safe')
  // Respect someone who took the warning and ran. New gunfire, a lure
  // or turning back across the threshold still matters immediately.
  group.quietUntil=g.time+4
  group.phase='idle'
  group.remaining=0
  group.lastTarget=group.lastCall=group.heard=group.challenged=group.scouts=group.trail=null
  for(const a of group.members){
    a.clue=a.peek=a.closeIn=a.mark=a.interest=null
    a.nextRound=g.time+3+roll(a.seed,58)*4
  }
}

const searchBudget=(group,lead)=>clamp(10+dist(group.p,lead.p)/2,14,29)
function observe(g,group,site,t,noise){
  if(t){
    // A confirmed position supersedes every partial glimpse of the approach.
    for(const a of group.members)a.interest=null
    trail(group,{p:t.p,y:t.y,kind:'sight'})
    if(group.phase==='idle'||group.phase==='investigate'){
      group.phase='warn'
      group.remaining=grace
      group.challenged=t
    }
    if(group.phase==='warn'&&!group.remaining)provoke(g,group,site,t)
    tell(g,group,site,t,group.phase)
    if(group.phase==='hostile')group.remaining=17
    group.lastTarget=t
    return
  }
  if(group.phase==='warn'){standDown(g,group,site);return}
  if(noise&&!(noise.kind==='step'&&g.time<group.quietUntil)){
    const lead=group.trail
    const relevant=!lead||lead.age>.65||noise.kind!=='step'&&lead.kind!=='sight'
    if(relevant&&!(lead?.kind==='lure'&&lead.age<4&&noise.kind==='step')){
      trail(group,noise)
      if(group.phase!=='hostile')group.phase='investigate'
      group.remaining=group.phase==='hostile'?17:searchBudget(group,noise)
      if(!group.scouts)dispatch(group)
    }
  }
  // A trip around the block can take much longer than the straight
  // distance suggests. Grant one extension to a scout still en route.
  // Lead age survives a reload, so the same clue cannot keep a crew out.
  if(group.phase==='investigate'&&group.remaining<1.2&&group.trail&&
    group.trail.age<=searchBudget(group,group.trail)&&group.scouts?.some(a=>
      a.hp>0&&a.state==='investigate'&&a.speed>.25&&!a.blocked))group.remaining+=6
  if(group.phase!=='idle'&&!group.remaining)standDown(g,group,site)
}

function fire(g,group,a,t){
  const gun=guns[a.gun],heavy=gun.voice==='warden'||gun.voice==='grouse'
  const distance=dist(a.p,t.p)
  const power=heavy?17:gun.voice==='courier'?10:12
  const impaired=!!(a.missing&arms)
  const chance=clamp(.92-distance*.026-(impaired?.23:0)-(a.speed>2?.16:0)-(t.crouch?.13:0)-Math.min(.26,(t.speed||0)*.055),.18,.9)
  a.shotAt=g.time;a.shots++
  a.delay=(heavy?1.92:1.36)+.61*roll(a.seed,740+a.shots)+(impaired?.55:0)
  group.volley=.62+.31*roll(a.seed,360+a.shots)
  if(++a.rounds>=Math.min(gun.size,heavy?3:5)){
    a.rounds=0
    a.reload=raiderReloadTime(a)
    a.reloadAt=g.time
  }
  g.sound(a.gun,a.p,1,a.y,a)
  const from=muzzle(a)
  g.horde.report(a.p,handling[a.gun].noise,1.18,{source:a,y:a.y,height:from.y,squad:group.id})
  breakCrossed(g,from,{p:t.p,y:height(t)},.031,null,{squad:group.id})
  if(roll(a.seed,500+a.shots)>chance)return
  if(t.infected)return repel(g,a,t,power)
  if(t===g.coopWorld?.visitor)g.coopWorld.raidShot?.(a,power)
  else t.raids.receive(a,power)
}

export function think(g,group,site){
  const ready=group.members.some(armed)
  const t=ready&&focus(g,group,site)
  if(ready)observe(g,group,site,t,listenOut(g,group)||!t&&lostGlimpse(g,group))
  else if(group.phase!=='idle')standDown(g,group,site)
  if(group.phase!=='idle'&&(!group.scouts||group.scouts.some(a=>!armed(a))))dispatch(group)
  if(group.phase==='hostile'&&t&&!g.space.open.has(site.door.id)&&canOpen(g,site.door)&&
    dist2(t.p,site.p)<12**2&&front(g,site,t)&&group.members.some(a=>awake(a)&&armed(a)&&
      Math.abs(a.y-site.y)<.42&&dist2(a.p,site.p)<1.74**2&&
      g.space.cast(a.p,a.y+1.3,site.p,site.y+1.3,.06,site.door)>.997)){
    useDoor(g,site.door,group.id)
    group.volley=Math.max(group.volley,.52)
  }
  const contacts=defend(g,group,site)
  if(group.relief&&group.phase==='investigate')standDown(g,group,site)
  secure(g,group,site,contacts)
  for(const a of group.members){
    if(!awake(a))continue
    const intruder=contacts?.get(a)
    const previous=a.state,lowered=a.crouched
    const clear=decide(g,group,site,a,t,intruder)
    changeCrouch(a,lowered,g.time)
    // Wait for the visible muzzle to rise and sample the sightline again
    // on the next decision before allowing a shot over low cover.
    if(lowered&&!a.crouched)a.delay=Math.max(a.delay,.21)
    patrolSignal(g,a,previous)
    if(!clear){
      if(a.state==='pursue')a.delay=Math.max(a.delay,.23)
      continue
    }
    if(!a.delay&&!group.volley&&Math.abs(turn(a.yaw,a.look))<.15)fire(g,group,a,intruder||t)
  }
}

export function flee(g,a,dt){
  a.speed=0
  // A shove out of the seat, a catching step, then a full sprint. The
  // timer survives a checkpoint. The forward lean reaches spectators
  // without making them replay an exit when they join a chase in progress.
  a.pitch=clamp(g.raids.groups.get(a.group).volley,0,.84)
  if(!awake(a)||crawling(a))return
  const t=1-a.pitch/.84,run=clamp((t-.25)/.75)
  const speed=(.96+.91*clamp(1-t/.27)**2+3.86*run*run*(3-2*run))*stride(a)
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
