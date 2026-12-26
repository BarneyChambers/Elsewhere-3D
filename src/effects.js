import {crawling,trunk} from './injury.js'
import {metroVolume} from './underworld-space.js'
import {animalBody,animalDepth,animalTime} from './cattle.js'
import {getawayDriver,hitGetaway} from './getaway.js'
import {raiderRay} from './raider-hit.js'
import {raiderChest} from './raider-injury.js'
import {species} from './habitats.js'
import {add,sub,dot,unit,clamp,facing,lerp,mix,dist2,hash,segDist2} from './geo.js'
import {inWell,stairHeight} from './stairs.js'
import {breakWindow} from './windows.js'
import {impactNoise} from './impact-noise.js'
import {cancelField} from './field-state.js'
import {finishProjectile} from './shot-network.js'
import {guns} from './field-kit.js'
import {ordnance} from './ordnance.js'
import {nearbyDoors} from './pocket-doors.js'
import {doorPhase} from './interaction.js'
import {hurtSurvivor} from './after-action.js'

// Small, bounded simulation shared by the hand-thrown and propelled game
// objects. Only objects already released enter the save. The swipe, light,
// smoke, sound and screen response have no ownership of game state.
const limit=6
const canThrow=g=>!g.flight&&!g.swimming&&!g.dead&&!g.seat&&!g.driving&&!g.board&&!g.vault&&!g.evading&&
  !g.interaction&&!g.attack&&!g.air&&!g.reload&&g.stagger<=0&&!(g.handBusy>g.time)
const pair=p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)
const scorch={zone:true,kind:'fire',radius:1.51,power:7,length:1.41}
const spec=e=>typeof e.source==='string'&&(e.source==='fw188'?scorch:ordnance[e.source])
const launcher=id=>typeof id==='string'&&(guns[id]?.family==='launcher'||id==='fw190')?id:'comet'

// Both the local detonation and a relay check use the same catalogue.
// A switched weapon never changes an already released projectile.
export function blastProfile(e){
  const style=spec(e),kind=style?.kind
  const power=style?.power??(e.fast?guns[launcher(e.source)].power:161)
  const size=style?style.radius/6.36:e.fast?clamp(Math.sqrt(power/guns.comet.power),.69,1.12):.8
  return {power,size,radius:6.36*size,kind}
}
const eventValid=e=>e&&pair(e.p)&&pair(e.v)&&[e.y,e.rise,e.age].every(Number.isFinite)&&
  e.age>=0&&e.age<(e.stage&&spec(e)?.length||3)&&Math.abs(e.rise)<70&&Math.hypot(...e.v)<70&&
  typeof e.fast==='boolean'&&(!e.stage||(e.stage==='zone'?spec(e)?.zone:
    e.stage==='set'?spec(e)?.planted:e.stage==='jump'&&spec(e)?.kind==='bound'))
function clone(e){
  const out={p:[...e.p],v:[...e.v],rise:e.rise,y:e.y,fast:e.fast,age:e.age,bounced:!!e.bounced}
  if(typeof e.source==='string'&&Object.hasOwn(ordnance,e.source)||e.stage==='zone'&&e.source==='fw188')out.source=e.source
  else if(e.fast)out.source=launcher(e.source)
  if(e.stage)out.stage=e.stage
  if(Number.isFinite(e.heading))out.heading=e.heading
  if(typeof e.lock==='string'&&e.lock.length<=192)out.lock=e.lock
  return out
}
const arcing=id=>guns[id]?.number>=182&&guns[id]?.number<=186
const inArc=(e,p)=>e.source!=='fw163'||dot(unit(sub(p,e.p)),facing(e.heading||0))>.44
function visible(g,e,p,h,ignore){
  return inArc(e,p)&&g.space.cast(e.p,e.y,p,h,.019,ignore,false,true)>.997
}
function breached(g,e){
  for(const d of nearbyDoors(g.space,e,2.54)){
    if(g.space.open.has(d.id)||g.space.blocked.has(d.id)||Math.abs(e.y-d.y)>1.81)continue
    if(g.space.cast(e.p,e.y,d.p,d.y+1.12,.02,d.id)<.998)continue
    g.space.open.add(d.id);g.navVersion++
    g.doorDamage[d.id]=4
    g.doorTimers[d.id]={from:doorPhase(g,d.id,false),to:1,until:g.time+.255,length:.255}
    g.sound('doorBreak',d.p,1,d.y+1.16)
    break
  }
}
// A moving object has no foot position. Using the actor's nearest-floor
// heuristic sends a rising throw upstairs halfway to the ceiling. Select
// the last slab *under* it, including the opening above a stair flight.
function vertical(space,p,y){
  const volume=space.metroSectors?.size&&metroVolume(space.get(p),p,y)
  if(volume)return {ground:volume.y,ceiling:volume.y+volume.clearance}
  const room=space.room(p),s=room?.stairs
  if(!room)return {ground:space.ground(p),ceiling:Infinity}
  if(!s)return {ground:room.y,ceiling:room.y+2.827}
  const top=s.y+(s.levels-1)*s.rise
  if(inWell(s,p)){
    const ground=stairHeight(s,p,y-s.rise*.46)
    return {ground,ceiling:Math.min(top+2.827,ground+s.rise-.235)}
  }
  const level=clamp(Math.floor((y-s.y+.044)/s.rise),0,s.levels-1)
  space.level(room,level)
  const ground=s.y+level*s.rise
  return {ground,ceiling:ground+(level===s.levels-1?2.827:s.rise-.229)}
}

function enemyTime(g,e,q,h,t){
  const v=sub(q,e.p),len=dot(v,v)
  for(const z of g.enemies){
    if(z.hp<=0||dist2(z.p,e.p)>len*2+1.39)continue
    const f=clamp(dot(sub(z.p,e.p),v)/(len||1))
    const y=mix(e.y,h,f)-(z.floorY??g.space.height(z.p))
    if(y<-.04||y>z.scale*(crawling(z)?.65:1.88)||dist2(z.p,lerp(e.p,q,f))>.39**2)continue
    if(f<t){
      if(e.source==='fw190')e.victim=z
      t=f
    }
  }
  if(g.raids?.actors.size){
    const n=Math.hypot(v[0],h-e.y,v[1])
    if(!n)return t
    const aim={p:e.p,y:e.y,axis:[v[0]/n,(h-e.y)/n,v[1]/n]}
    for(const a of g.raids.actors.values()){
      if(a.hp<=0||dist2(a.p,e.p)>len*2+1.39)continue
      const hit=raiderRay(g,a,aim,0)
      if(!hit||hit.d>=t*n)continue
      if(e.source==='fw190'){e.victim=a;e.part=hit.part}
      t=hit.d/n
    }
  }
  return t
}

// The private host sees the throwing pose but not the guest’s inventory.
// Reuse the exact clearance, release height and initial motion on both.
export function handThrow(space,actor,yaw,angle,id){
  const style=ordnance[id]
  const forward=facing(yaw),pitch=clamp(angle,-.86,1.1)
  const shift=add(actor.p,forward,.29)
  const y=actor.y+(actor.crouch?1.05:1.49)
  const k=space.cast(actor.p,y,shift,y,.083)
  const lob=style?.kind==='lob',rocket=style?.kind==='rocket'
  const speed=style?.planted?4.4:rocket?28:lob?id==='fw173'?14:19:13.7
  const lift=style?.planted?1.1:rocket?0:lob?id==='fw173'?11:7.4:4.6
  const e={p:lerp(actor.p,shift,k*.96),y,v:forward.map(n=>n*speed*Math.cos(pitch)),
    rise:lift-Math.sin(pitch)*(rocket?speed:10),fast:rocket,age:0}
  if(style){e.source=id;e.heading=yaw}
  return e
}

export class Effects{
  impacts=[]
  constructor(saved=[]){
    this.flying=Array.isArray(saved)?saved.filter(eventValid).slice(0,limit).map(clone):[]
    this.blasts=[]
    this.toss=null
    this.lastHit=-10
  }
  get full(){return this.flying.length>=limit}
  snapshot(){return this.flying.map(clone)}
  throw(g,id='grenade'){
    if(this.toss||!canThrow(g)||g.cooldown>0)return false
    if(id==='fw170'||id==='grenade'){
      const index=this.flying.findIndex(e=>e.source==='fw170'&&e.stage==='set')
      if(index>=0){
        this.detonate(g,this.flying.splice(index,1)[0])
        return true
      }
    }
    if(id!=='grenade'&&!Object.hasOwn(ordnance,id))return false
    if(this.full){g.message('Six active throws already');return false}
    if(!g.bag[id]){g.message('No '+(ordnance[id]?.name||'grenades')+' left');return false}
    cancelField(g)
    g.yaw=g.camYaw
    this.toss={id,at:g.time,progress:0,released:false}
    return true
  }
  release(g){
    const id=this.toss.id
    if(this.full||!g.give(id,-1))return
    const e=handThrow(g.space,g,g.camYaw,g.pitch,id)
    this.flying.push(e)
    g.sound('throw',g.p,1,g.y)
    impactNoise(g,g.p,g.y,e.fast?14:3.4)
  }
  launch(g,point,y,id='comet',target){
    if(this.full)return
    const delta=sub(point.p,g.p),dh=point.y-y,forward=facing(g.camYaw)
    const length=Math.hypot(...delta,dh)
    // A camera clipped behind the avatar must not aim an object backwards.
    const blocked=dot(forward,delta)<0||length<.15
    const source=launcher(id),speed=source==='fw190'?46:arcing(id)?24:39*clamp(guns.comet.weight/guns[source].weight,.85,1.14)
    const v=blocked?forward.map(x=>x*speed):delta.map(x=>x*speed/length)
    const lift=arcing(id)?Math.min(5.6,length*.19):0
    const e={p:[...g.p],y,v,rise:blocked?0:dh*speed/length+lift,age:0,fast:true,source}
    if(target&&(id==='fw180'||id==='fw181'))e.lock=target
    this.flying.push(e)
  }
  // Fixed count, distance culled and only consulted when a sight probe
  // would otherwise succeed. Concealment never blocks a physical shot.
  obscured(a,b,y){
    for(const e of this.flying){
      if(e.stage!=='zone'||Math.abs(e.y-y)>2.6||e.source!=='fw158'&&e.source!=='fw159')continue
      const r=spec(e).radius*clamp(e.age*1.8)*clamp((spec(e).length-e.age)*1.1)
      if(segDist2(e.p,a,b)<r*r)return true
    }
    return false
  }
  stun(g,z,duration,push=0){
    if(z.hp<=0||g.serverReplica||g.coopWorld?.following)return
    z.attack=0;z.press=null;z.stagger=duration;z.wait=duration+.16
    z.push??=facing(z.yaw)
    z.reaction={at:g.time,pause:push?.027:duration-.18,length:push?duration:.18,side:.47,push}
  }
  scorch(g,point){
    if(this.full||g.time<this.scorchAt||this.flying.some(e=>e.source==='fw188'&&dist2(e.p,point.p)<1.4))return
    this.scorchAt=g.time+.29
    this.flying.push({source:'fw188',stage:'zone',age:0,p:point.p.slice(),y:point.y+.09,v:[0,0],rise:0,fast:false})
  }
  // Persistent effects use a separate slow cadence. A row of smoke
  // screens costs no actor scans or repeated physics collision sweeps.
  stationary(g,e,dt){
    const style=spec(e),before=e.age
    e.age+=dt
    if(e.stage==='jump'){
      e.y+=dt*3.8
      if(e.age<.31)return false
      this.detonate(g,e)
      return true
    }
    if(e.age>=style.length){
      if(style.kind==='charge'||style.kind==='breach')this.detonate(g,e)
      return true
    }
    if(e.stage==='zone'){
      if(style.kind==='smoke')return false
      if(before>0&&Math.floor(before/.32)===Math.floor(e.age/.32))return false
      const burning=style.kind==='fire'
      if(burning&&g.space.water(e.p,e.y))return true
      const radius=style.radius
      for(const z of g.enemies){
        if(z.hp<=0||dist2(z.p,e.p)>radius*radius)continue
        const y=(z.floorY??g.space.height(z.p))+(crawling(z)?.31:.84)
        if(Math.abs(y-e.y)>1.94||!visible(g,e,z.p,y))continue
        if(burning)g.horde.hurt(z,style.power,.28,null,false,true,{from:e.p})
        else this.stun(g,z,.61)
        this.lastHit=g.time
      }
      if(g.raids?.actors.size)for(const a of g.raids.actors.values()){
        if(a.hp<=0||dist2(a.p,e.p)>radius*radius)continue
        const y=a.y+Math.min(.84,raiderChest(a,g.time))
        if(Math.abs(y-e.y)>1.94||!visible(g,e,a.p,y))continue
        // A new pulse arrives every .32 s. A normal blast stun here
        // would pin a human in the hazard until the entire zone expired.
        if(burning)g.raids.hurt(a,style.power,{blast:true,from:e.p,blastY:e.y,weapon:e.source,stun:.07})
        else if(!g.serverReplica&&!g.raids.remote)a.stun=Math.max(a.stun,.11)
        this.lastHit=g.time
      }
      if(burning&&!g.serverReplica&&!g.benchmark&&g.mode!=='explore'&&!g.dead&&
         dist2(g.p,e.p)<radius*radius&&Math.abs(g.y-e.y)<1.9&&visible(g,e,g.p,g.y+.85)){
        hurtSurvivor(g,style.power*.28,'Caught in the fire',e.p,e.source)
        g.damage=Math.max(g.damage,.3)
      }
      return false
    }
    if(style.kind==='remote')return false
    if(style.category!=='Mine'){
      if(Math.floor(e.age*2)!==Math.floor(before*2)){
        g.sound('chargeTick',e.p,1,e.y)
        impactNoise(g,e.p,e.y,5)
      }
      return false
    }
    if(e.age<.49||Math.floor(e.age*10)===Math.floor(before*10))return false
    const vehicle=style.kind==='vehicle'
    const triggers=a=>{
      if(a.hp<=0||!a.p||dist2(a.p,e.p)>(vehicle?9:style.kind==='directional'?19:5.3)||!inArc(e,a.p))return false
      const y=(a.floorY??a.y??g.space.height(a.p))+.39
      return Math.abs(e.y-y)<=1.86&&visible(g,e,a.p,y,vehicle?a.id:null)
    }
    let tripped=(vehicle?Object.values(g.vehicles):g.enemies).some(triggers)
    if(!tripped&&!vehicle&&g.raids?.actors.size)for(const a of g.raids.actors.values()){
      if(triggers(a)){tripped=true;break}
    }
    if(!tripped)return false
    if(style.kind==='bound'){
      e.stage='jump';e.age=0;g.sound('clang',e.p,.37,e.y)
      impactNoise(g,e.p,e.y,9)
      return false
    }
    this.detonate(g,e)
    return true
  }
  settle(g,e){
    const style=spec(e)
    if(style?.planted||style?.zone){
      if(style.kind!=='breach')e.y=vertical(g.space,e.p,e.y).ground+.078
      e.stage=style.planted?'set':'zone'
      e.age=0;e.rise=0;e.v=[0,0]
      if(style.planted){
        g.sound('chargeSet',e.p,1,e.y)
        impactNoise(g,e.p,e.y,6)
        if(style.kind==='remote')g.message('Charge ready · Use the same slot again to detonate')
      }else{
        if(e.source==='fw156')g.sound('shatter',e.p,.57,e.y+1.21)
        g.sound(style.kind==='fire'?'kindle':'airRelease',e.p,1,e.y)
        g.horde.hear(e.p,e.source==='fw156'?21:13,1.2,false,e.y)
      }
      return false
    }
    if(e.source==='fw190'){
      const id=e.source,z=e.victim
      if(z&&g.raids?.actors.get(z.id)===z)
        g.raids.hurt(z,guns[id].power,{weapon:id,part:e.part,from:add(z.p,e.v,-1)})
      else if(z)g.horde.hurt(z,guns[id].power,guns[id].weight,null,false,false,
        {id,part:trunk,contact:e,from:add(z.p,e.v,-1)})
      if(e.animal)g.wildlife.strike(g,e.animal,guns[id].power)
      if(z||e.animal)this.lastHit=g.time
      if(e.age<1.72){
        const y=Math.max(e.y-1.21,vertical(g.space,e.p,e.y).ground)
        g.sound('boltStrike',e.p,.83,y)
        impactNoise(g,e.p,y,z||e.animal?6:11)
      }
      finishProjectile(g,e,e.age>=1.72?'expired':z||e.animal?'actor':'surface',
        z||e.animal?1:0,z?.hp<=0||e.animal?.down?1:0)
      return true
    }
    this.detonate(g,e)
    return true
  }
  update(g,dt){
    const a=this.toss
    if(a){
      a.progress=clamp((g.time-a.at)/.694)
      if(!canThrow(g))this.toss=null
      else{
        if(!a.released&&a.progress>=.427){
          a.released=true
          this.release(g)
        }
        if(a.progress>=1)this.toss=null
      }
    }
    while(this.impacts.length&&g.time-this.impacts[0].at>33)this.impacts.shift()
    while(this.blasts.length&&g.time-this.blasts[0].time>3.4)this.blasts.shift()
    if(!this.flying.length)return
    const steps=Math.max(1,Math.ceil(dt/.021))
    for(let i=this.flying.length-1;i>=0;i--){
      const e=this.flying[i]
      if(e.stage){
        if(this.stationary(g,e,dt))this.flying.splice(i,1)
        continue
      }
      if(e.lock){
        const z=g.enemies.find(z=>z.hp>0&&z.id===e.lock)
        if(!z)delete e.lock
        else{
          const diff=sub(z.p,e.p),k=clamp(dt*7)
          const y=(z.floorY??g.space.height(z.p))+.84-e.y
          const scale=Math.hypot(...e.v,e.rise)/(Math.hypot(...diff,y)||1)
          e.v[0]=mix(e.v[0],scale*diff[0],k)
          e.v[1]=mix(e.v[1],scale*diff[1],k)
          e.rise=mix(e.rise,scale*y,k)
        }
      }
      for(let k=0;k<steps;k++){
        if(this.step(g,e,dt/steps)){
          if(this.settle(g,e))this.flying.splice(i,1)
          break
        }
      }
    }
  }
  step(g,e,dt,depth=0,trace=false){
    const style=spec(e),arc=arcing(e.source)
    const acceleration=e.fast?arc?-9.2:0:-15.8
    const q=add(e.p,e.v,dt),h=e.y+(e.rise+.5*acceleration*dt)*dt
    const panes=[],s=g.space,r=.064
    const {ground:base,ceiling}=vertical(s,q,e.y)
    const floor=base+.078
    let t=s.project(e.p,e.y,q,h,r,panes)
    const contact=style?.kind==='impact'||style?.kind==='lob'||style?.kind==='fire'
    if(e.source==='fw190'){
      t=enemyTime(g,e,q,h,t)
      const len=Math.hypot(q[0]-e.p[0],h-e.y,q[1]-e.p[1])||1
      const aim={p:e.p,y:e.y,axis:[(q[0]-e.p[0])/len,(h-e.y)/len,(q[1]-e.p[1])/len]}
      for(const animal of g.wildlife?.animals||[]){
        const fraction=animalDepth(animal,aim,len*t)/len
        if(fraction<t){t=fraction;e.victim=null;e.animal=animal}
      }
    }else if(e.fast||contact)t=animalTime(g,e,q,h,enemyTime(g,e,q,h,t))
    const nearFloor=h<=floor
    const sliding=!e.fast&&nearFloor&&Math.abs(e.y-floor)<.017&&Math.abs(e.rise)<1.1
    const boundary=nearFloor?floor:e.y<=ceiling&&h>ceiling?ceiling:NaN
    const cross=Number.isFinite(boundary)&&!sliding?clamp((boundary-e.y)/(h-e.y||1)):Infinity
    const ground=nearFloor&&cross<=t,overhead=!nearFloor&&cross<=t
    if(cross<t&&e.source==='fw190')e.victim=e.animal=null
    t=Math.min(t,cross)
    if(!trace)for(const pane of panes)if(pane.t<=t+1e-5)breakWindow(g,pane)
    e.p=lerp(e.p,q,t)
    e.y=mix(e.y,h,t)
    e.rise+=acceleration*dt*t
    e.age+=dt
    if(sliding){
      e.y=floor;e.rise=0
      e.v=e.v.map(x=>x*Math.exp(-dt*8.7))
    }
    if(t<1||ground||overhead){
      if(e.fast||contact||style?.planted||style?.zone)return true
      const bounce=Math.abs(e.rise)>2.2||!e.bounced
      if(ground){
        e.y=floor
        e.rise=e.rise<-1.1?-e.rise*.39:0
        e.v=e.v.map(x=>x*(bounce?.58:Math.exp(-dt*8.7)))
      }else if(overhead){
        e.rise=-Math.abs(e.rise)*.55
      }else{
        e.v=e.v.map(x=>-x*.39)
        e.rise*=.72
      }
      if(!trace&&bounce&&g.time>=(e.soundAt||0)){
        const speed=Math.min(12,Math.hypot(...e.v,e.rise))
        const y=Math.max(base,e.y-1.21)
        g.sound('clang',e.p,.18+.022*speed,y)
        impactNoise(g,e.p,y,3+.8*speed)
        e.soundAt=g.time+.18
      }
      e.bounced=true
      // Preserve the unspent frame time on a bounce. Bound follow-up
      // contacts when caught between two solids or exactly on a plane.
      if(t>.0001&&t<.9999&&depth<2){
        const rest=(1-t)*dt
        e.age-=rest
        return this.step(g,e,rest,depth+1,trace)
      }
    }
    return e.age>=(e.fast?arc?2.65:1.72:style?.zone||style?.planted?1.71:style?.length??1.59)
  }
  showBlast(g,e){
    const {p,y,fast}=e,seed=hash(p.join('/')+'/'+g.time)
    // Retain the launcher's identity even after a weapon switch or save.
    // Old snapshots default to the original Comet. Never trust damage data
    // in a saved projectile, only the familiar catalogue key.
    const {power,size,radius,kind}=blastProfile(e)
    const {ground}=vertical(g.space,p,y),wet=g.space.water(p,y)&&y-ground<.43
    if(this.blasts.length>=limit)this.blasts.shift()
    this.blasts.push({p:[...p],y,seed,size,time:g.time,ground,wet,kind})
    g.sound(!power?'flashPop':'boom',p,fast?1:.93,y)
    return {power,radius,kind,ground}
  }
  detonate(g,e,covered){
    const {p,y,fast}=e
    const {power,radius,kind,ground}=this.showBlast(g,e)
    g.horde.report(p,power?92:38,1.97,{source:null,y:ground,height:y})
    if(kind==='breach'&&!g.serverReplica)breached(g,e)
    const hits=[],probe=(q,h,ignore)=>{
      const d2=dist2(q,p)+(h-y)**2
      if(d2>radius*radius||!inArc(e,q)||covered?.(q,h,ignore))return 0
      const panes=[],stop=g.space.cast(p,y,q,h,.022,ignore,false,panes)
      if(power)for(const pane of panes)if(pane.t<=stop+1e-6)breakWindow(g,pane)
      if(stop<.999)return 0
      return clamp(1-Math.sqrt(d2)/radius)
    }
    for(const z of g.enemies){
      if(z.hp<=0||dist2(z.p,p)>radius*radius)continue
      const k=probe(z.p,(z.floorY??g.space.height(z.p))+z.scale*(crawling(z)?.31:.875))
      if(k>.001)hits.push({z,k})
    }
    let humanHits=0,humanDown=0
    if(g.raids?.actors.size)for(const a of g.raids.actors.values()){
      if(a.hp<=0)continue
      const k=probe(a.p,a.y+Math.min(.91,raiderChest(a,g.time)))
      if(k<=.001)continue
      if(power)g.raids.hurt(a,power*Math.pow(k,.724),{blast:true,from:p,blastY:y,weapon:e.source||'grenade'})
      else if(!g.serverReplica&&!g.raids.remote)a.stun=Math.max(a.stun,kind==='flash'?1.89+1.84*k:.74+.71*k)
      humanHits++
      if(!a.hp)humanDown++
    }
    if(power&&g.traffic?.cars.size)for(const car of g.traffic.cars.values()){
      if(!car.getaway||dist2(car.p,p)>(radius+3)**2)continue
      const driver=getawayDriver(car),k=probe(driver.p,driver.y-.18,car.id)
      if(k<=.001)continue
      hitGetaway(g,car,power*Math.pow(k,.724),false,{blast:true,from:p,blastY:y,weapon:e.source||'grenade'})
      humanHits++
      if(!car.driverHP)humanDown++
    }
    if(humanHits)this.lastHit=g.time
    if(!power){
      for(const {z,k} of hits){
        if(!g.serverReplica)z.push=unit(sub(z.p,p))
        this.stun(g,z,kind==='flash'?1.89+1.84*k:.74+.71*k,kind==='stun'?k*1.26:0)
      }
      if(hits.length)this.lastHit=g.time
      return
    }
    if(!g.serverReplica&&(kind==='vehicle'||kind==='rocket'||e.source==='fw178'||e.source==='fw179')){
      for(const v of Object.values(g.vehicles)){
        if(!v.p||v.wreck||!(v.hp>0)||v.id===g.driving||dist2(v.p,p)>radius*radius)continue
        const k=probe(v.p,(v.y??g.space.height(v.p))+.57,v.id)
        if(k>0){
          v.hp=Math.max(0,v.hp-k*power*.53)
          if(!v.hp){v.load=0;v.headlights=false}
        }
      }
    }
    let animalsHit=0
    for(const a of g.wildlife?.animals||[]){
      if(!animalBody[a.kind]||a.down)continue
      const k=probe(a.p,a.y+species[a.kind].focus*a.size)
      if(k<=.001)continue
      animalsHit++
      g.wildlife.strike(g,a,power*Math.pow(k,.724),p)
      this.lastHit=g.time
    }
    hits.sort((a,b)=>b.k-a.k)
    const before=g.stats.kills
    let bodies=0
    for(const {z,k} of hits){
      g.horde.hurt(z,power*Math.pow(k,.724),.67+k,null,false,true,{from:p})
      if(g.serverReplica)continue
      const wave=dist2(z.p,p)<.004?facing(hash(z.id)%17):unit(sub(z.p,p))
      z.push=wave
      if(k>.16&&bodies<12&&g.horde.contacts.scatter(g,z,wave,3.27+k*5.4,hash(z.id)%2?1:-1))bodies++
    }
    if(hits.length)this.lastHit=g.time
    const down=g.stats.kills-before
    finishProjectile(g,e,'blast',hits.length+animalsHit+humanHits,down+humanDown)
    if(down&&!e.mounted)g.message(down===1?'Infected down':down+' infected down',1.68)
    const tally={hits:hits.length,kills:down}
    if(g.serverReplica||g.mode==='explore'||g.benchmark||g.dead)return tally
    const k=probe(g.p,g.y+.91,g.driving)
    if(k>0){
      if(g.driving)g.damageCar(31*k,'carBlast',p)
      else{
        hurtSurvivor(g,k*(fast?128:99),'Caught in an explosion',p,e.source)
        g.pain=clamp(g.pain+42*k,0,100)
        g.damage=Math.max(g.damage,k)
        g.stagger=Math.max(g.stagger,k*.73)
      }
    }
    return tally
  }
}
