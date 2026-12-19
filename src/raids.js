import {dist2,heading,sub,roll} from './geo.js'
import {driverLook,raiderLoot,roleName} from './raider-kit.js'
import {loadCargo,manifest} from './delivery.js'
import {holdouts,holdoutId,claimedHome,findPosts,footingClear} from './raider-sites.js'
import {newGroup,newMember,postGuard,restoreRaidState,saveRaidState,rememberScar,clearScar,scarRows} from './raid-state.js'
import {woundRaider} from './raider-injury.js'
import {announce,think,provoke,receiveShot,flee} from './raider-ai.js'
import {moveGuard,armed} from './raider-tactics.js'
import {raiderFooting} from './raider-route.js'

const retireAt=154,admitAt=126
const present=(g,p,range)=>!g.dead&&!g.flight&&g.raidActive!==false&&dist2(p,g.p)<range*range
function nearParty(g,p,range){
  if(present(g,p,range))return true
  if(g.coopWorld?.visitor&&present(g.coopWorld.visitor,p,range))return true
  if(g.metroParty)for(const t of g.metroParty.values())if(present(t,p,range))return true
  return false
}
const remaining=(n,dt)=>Math.max(0,n-dt)

export class Raids{
  constructor(g,saved){
    this.g=g
    this.sites=new Map()
    this.reserved=new Set()
    this.shared={actors:new Map(),groups:new Map(),scars:new Map()}
    this.restore(saved?.raids)
  }
  get actors(){return this.shared.actors}
  get groups(){return this.shared.groups}
  get enabled(){return this.g.mode==='survival'&&!this.g.benchmark}
  restore(saved){
    restoreRaidState(this.g,this.shared,saved)
    this.scanIn=0;this.notice=this.glance=null
  }
  snapshot(){
    if(!this.enabled)return
    if(this.remote)return this.g.coopWorld?.raidSnapshot?.()
    if(!this.g.serverReplica)return saveRaidState(this.shared)
    // Exports have only poses and previously observed injuries. Rebuild
    // posts on the next visit, never guess a squad's timers or positions.
    const scars=scarRows(this.shared).filter(([id])=>!Object.hasOwn(this.g.killed,id))
    if(scars.length)return {groups:[],scars}
  }
  attach(d){
    if(!this.enabled||this.g.serverReplica)return
    for(const site of holdouts(d,this.g.seedInt)){
      this.sites.set(site.id,site)
      this.reserved.add(site.room.id)
    }
    this.scanIn=0
  }
  detach(key){
    for(const [id,site] of this.sites)if(site.room.owner===key){
      this.sites.delete(id);this.reserved.delete(site.room.id)
    }
    this.scanIn=0
  }
  holds(id){return this.reserved.has(id)}
  doorChanged(f,open,squad){
    if(!this.holds(f.id))return
    const group=this.groups.get(holdoutId(f.id,this.g.seedInt))
    if(!group)return
    // If a survivor has since used the door, leave it as they set it.
    group.unlatched=!!(open&&squad===group.id&&!(this.g.doorDamage[f.id]>=4))
    group.lockup=null
  }
  forget(group){
    for(const a of group.members){
      if(a.hp>0&&a.role!=='driver'&&(a.missing||a.hp<(a.role==='leader'?124:90)))rememberScar(this.shared,a.id,a.hp,a.missing)
      this.actors.delete(a.id)
    }
    this.groups.delete(group.id)
  }
  relocate(){
    this.sites.clear();this.reserved.clear()
    this.notice=this.glance=null;this.scanIn=0
    if(!this.g.seatId&&!this.remote)for(const group of this.groups.values())this.forget(group)
  }
  scan(){
    const g=this.g
    let count=0
    for(const group of this.groups.values()){
      const centre=group.phase==='flee'?group.members[0].p:group.p
      if(!nearParty(g,centre,retireAt)){this.forget(group);continue}
      if(dist2(g.p,group.p)<retireAt**2)count++
    }
    if(!this.sites.size||count>=8||g.space.metro(g.p,g.y))return
    const available=[]
    for(const site of this.sites.values()){
      if(site.empty||this.groups.has(site.id)||dist2(site.p,g.p)>admitAt**2||!g.space.get(site.p))continue
      if(g.raiderOwner&&!g.raiderOwner(site))continue
      if(nearParty(g,site.p,11.5)||claimedHome(g,site))continue
      available.push(site)
    }
    available.sort((a,b)=>dist2(g.p,a.p)-dist2(g.p,b.p))
    for(const site of available){
      if(count>=8)break
      if(site.blockedAt===g.navVersion||this.neighbour(site))continue
      const posts=findPosts(g.space,site)
      if(!posts.length){site.blockedAt=g.navVersion;continue}
      const group=newGroup(site.id,site.p,site.y)
      for(let i=0;i<posts.length;i++){
        const a=postGuard(g.seedInt,site,posts[i],i)
        if(Object.hasOwn(g.killed,a.id))continue
        a.hp=this.shared.scars.get(a.id)??a.hp
        if(this.shared.lost?.has(a.id))a.missing=this.shared.lost.get(a.id)
        clearScar(this.shared,a.id)
        group.members.push(a)
        this.actors.set(a.id,a)
      }
      if(!group.members.length){site.empty=true;continue}
      this.groups.set(group.id,group)
      count++
    }
  }
  neighbour(site){
    for(const b of this.groups.values())if(b.phase!=='flee'&&dist2(site.p,b.p)<28**2)return true
    return false
  }
  danger(){
    if(!this.enabled)return false
    for(const a of this.actors.values())if(armed(a)&&dist2(a.p,this.g.p)<15**2&&
      Math.abs(a.y-this.g.y)<3.5)return true
    return false
  }
  receive(a,power){return receiveShot(this.g,a,power)}
  hurt(a,power,source={}){
    const g=this.g
    if(!a||a.hp<=0||this.actors.get(a.id)!==a||!Number.isFinite(power)||power<=0||
      g.serverReplica||Object.hasOwn(g.killed,a.id))return false
    if(g.coopWorld?.raidHit?.(a,power,source))return true
    if(this.remote)return false
    const group=this.groups.get(a.group)
    if(!group)return false
    const site=this.sites.get(group.id)
    const attacker=source.visitor&&g.coopWorld?.visitor||g
    power=woundRaider(g,a,power,source)
    if(!(power>0))return false
    a.hp=Math.max(0,a.hp-Math.ceil(power))
    if(!source.infected&&(a.hp||group.members.some(b=>b.hp>0)))provoke(g,group,site,attacker,source)
    g.coopWorld?.raidCondition?.(a,source)
    a.hitAt=g.time
    a.stun=source.stun??(source.blast?.57:.34)
    a.delay=Math.max(.54,a.delay)
    if(!source.blast)g.sound('raiderHit',a.p,.9,a.y,a)
    if(a.hp>0)return true
    a.state='dead';a.deathAt=g.time;a.speed=0
    g.killed[a.id]=g.clock
    clearScar(this.shared,a.id)
    g.sound('bodyFall',a.p,1,a.y)
    const drop=g.addDrop(a.p,'raider',a.id,raiderLoot(a),a.y)
    drop.name=roleName(a.role)+' · belongings'
    if(!source.infected&&!source.visitor){
      const key=a.role==='driver'?'drivers':'raiders'
      g.stats[key]=(g.stats[key]||0)+1
      if(source.melee)g.train('fight',1.7)
      g.message(roleName(a.role)+' down',1.8)
    }
    if(site&&group.members.every(b=>b.hp<=0)){
      site.empty=true
      if(!source.visitor&&!source.infected){
        g.stats.holdouts=(g.stats.holdouts||0)+1
        g.log('Cleared the raider holdout at '+site.door.name+'.')
      }
      const text=source.infected?'The crew fell to the infected. Watch the entrance.':'Raiders down. Search their belongings.'
      announce(g,attacker,'clear',site.p,site.y,text,4.6)
    }
    return true
  }
  driverOut(v,pose,kind,hp=100,visitor=false){
    const g=this.g,look=driverLook(g.seedInt,v.id)
    if(!this.enabled||g.serverReplica||this.remote||this.actors.has(look.id)||Object.hasOwn(g.killed,look.id))return
    if(!pose){
      // A crash can wedge both doors against masonry. Keep the driver's
      // possessions accessible through the persistent boot in that case.
      if(kind==='dead'){
        loadCargo(g,v)
        const boot=g.cache[manifest(v).id]??={}
        for(const [id,n] of Object.entries(raiderLoot(look)))boot[id]=(boot[id]||0)+n
        g.killed[look.id]=g.clock
        if(visitor)return
        g.stats.drivers=(g.stats.drivers||0)+1
        g.message('Driver down · Search the boot',3.5)
      }
      return
    }
    const {p,y}=pose,group=newGroup(look.id,p,y)
    group.phase='flee';group.remaining=48
    const a=newMember(look,p,y,heading(sub(p,v.p)))
    a.hp=hp
    // The open exit can be a step behind the seat or on the far side.
    // Start across the sill, never along the path of the moving bumper.
    if(v.u&&(kind==='carjack'||kind==='dead')){
      const side=(p[1]-v.p[1])*v.u[0]-(p[0]-v.p[0])*v.u[1]
      a.yaw=heading(v.u)+(side<0?-Math.PI/2:Math.PI/2)
    }
    if(kind==='carjack'){
      // The landing itself is clear. Near a wall, brace along it rather
      // than reaching head-first into it on the first visible frame.
      for(const angle of [0,.78,-.78,1.49,-1.49]){
        const yaw=a.yaw+angle,q=[p[0]+Math.sin(yaw)*.31,p[1]-Math.cos(yaw)*.31]
        if(g.space.get(q)&&!g.space.solid(q,y,.36,1.65)){a.yaw=yaw;break}
      }
      // The driver group never fires. Its saved readiness timer is
      // independent of the hit delay, so a wound cannot restart the exit.
      group.volley=a.pitch=.84
    }
    group.members.push(a)
    this.groups.set(group.id,group);this.actors.set(a.id,a)
    if(kind==='dead'){
      a.pitch=.84
      this.hurt(a,300,{visitor})
    }else if(kind==='carjack'&&!visitor){
      g.stats.carjacks=(g.stats.carjacks||0)+1
      g.message('Car taken · Get clear of the horde',3.2)
    }
  }
  update(dt){
    const g=this.g
    if(this.glance?.until<=g.time)this.glance=null
    if(!this.enabled||this.remote||g.serverReplica||g.flight||g.firstVisit||g.raidActive===false)return
    if(this.notice?.until<=g.time)this.notice=null
    this.scanIn-=dt
    if(this.scanIn<=0){
      this.scanIn=.82
      this.scan()
    }
    for(const group of this.groups.values()){
      if(g.raiderOwner&&!g.raiderOwner(group))continue
      const outside=group.phase==='flee',site=this.sites.get(group.id)
      if(!outside&&!site)continue
      if(group.restored&&!outside){
        if(dist2(site.p,group.p)>.25||Math.abs(group.y-site.y)>.25){this.forget(group);continue}
        if(!g.space.get(site.p))continue
        let loaded=true
        for(const a of group.members){
          if(!g.space.get(a.p)){loaded=false;continue}
          if(raiderFooting(g,a.p,a.y)==null&&footingClear(g.space,site.room,a.post)){
            a.p=a.post.slice()
            a.y=site.y
          }
        }
        if(!loaded)continue
        group.restored=false
      }
      group.remaining=remaining(group.remaining,dt)
      group.volley=remaining(group.volley,dt)
      if(group.trail)group.trail.age=Math.min(60,group.trail.age+dt)
      const close=outside||nearParty(g,group.p,48)
      let living=0,bodies=0
      for(const a of group.members){
        if(a.hp<=0){
          if(g.time-a.deathAt>32)this.actors.delete(a.id)
          else bodies++
          continue
        }
        living++
        a.delay=remaining(a.delay,dt)
        a.reload=remaining(a.reload,dt)
        a.stun=remaining(a.stun,dt)
      }
      if(!living){
        if(!bodies)this.forget(group)
        continue
      }
      if(outside){
        const a=group.members[0]
        // A fleeing driver can cross a whole sector while a player is
        // following. Keep the checkpoint and retirement origin with them.
        if(!group.remaining&&!nearParty(g,a.p,130)){this.forget(group);continue}
        if(dt>0&&g.space.get(a.p))flee(g,a,dt)
        group.p=a.post=a.p;group.y=a.y
        continue
      }
      if(!close&&group.phase==='idle'&&!group.lockup&&!group.members.some(a=>a.hp>0&&a.state==='return'))continue
      group.think-=dt
      if(group.think<=0){
        group.think=.11+roll(site.seed,6)*.045
        think(g,group,site)
      }
      if(dt>0)for(const a of group.members)moveGuard(g,group,site,a,dt)
    }
  }
}
