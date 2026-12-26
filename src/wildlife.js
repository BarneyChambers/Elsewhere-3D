import {add,clamp,decay,dist2,facing,heading,normal,roll,sub,turn,unit} from './geo.js'
import {animalBody,fallLivestock,restoreLivestock} from './cattle.js'
import {vehicleAnimal} from './wildlife-contact.js'
import {careHistory} from './livestock.js'
import {streamFamilies} from './husbandry.js'
import {celestial} from './climate.js'
import {domestic,encounters,free,populate,species} from './habitats.js'
import {grazeCourse,grazeStep} from './shire-herds.js'
import {browse,wildPatches} from './wild-signs.js'
import {forgetPrints} from './wild-sign-tracks.js'

export const animalLimit=32
const crow='hooded-crow',hare='mountain-hare'
const call={sheep:'bleat',pig:'oink','dairy-cow':'moo','hooded-crow':'crow'}
const nearby=(a,p,r)=>p&&dist2(a.p,p)<r*r

export function startle(g,a,from){
  if(a.down||a.kind==='bat')return
  let yaw=heading(sub(a.p,from))
  if(g.driving&&g.speed>2){
    const u=unit(g.velocity),line=normal(u),gap=sub(a.p,g.p)
    // Pick the nearest shoulder even when the animal is just off the
    // vehicle centreline. Running down the lane can't outrun a fast car.
    if(Math.abs(gap[0]*line[0]+gap[1]*line[1])<6){
      yaw=heading(line)+(gap[0]*line[0]+gap[1]*line[1]<0?Math.PI:0)
    }
  }
  if(!a.alert){
    a.timer=0;a.scan=0
    if(nearby(a,g.p,39)&&g.sound){
      if(a.kind===crow)g.sound('wings',a.p,1.87,a.y,a)
      if(call[a.kind])g.sound(call[a.kind],a.p,1.2,a.y,a)
    }
    if(a.kind===crow){
      a.launch=a.r(0,.157)
      a.altitude=a.r(4.5,8.5)
    }
  }
  a.alert=Math.max(a.alert,a.kind===crow?4.5:domestic(a.kind)?1.9:3.65)
  a.escape=yaw+a.r(-.29,.29)
}

function danger(g,a,noise){
  if(a.kind==='bat')return
  if(noise&&noise.until>g.time&&nearby(a,noise.p,Math.min(noise.radius*.88,105)))return noise.p
  if(!g.flight&&!(a.stay>0)&&Math.abs(g.y-a.y)<(g.driving?6:3.6)){
    const shy=species[a.kind].shy*(a.family?.trait==='Calm'?.6:1)
    const radius=g.driving?(g.speed>.76?Math.max(14,shy+8)+g.speed*1.14:shy*.61):
      g.crouch?shy*(g.speed>.17?g.sprint?.72:.38:.16):g.speed>3.4?shy*1.27+4:g.speed>.16?shy:shy*.45
    const familiar=g.livestock?.day===g.day&&g.livestock?.ids?.[a.id]&&!g.driving&&g.speed<3.46
    if(!familiar&&nearby(a,g.p,radius))return g.p
  }
  if(g.partner&&nearby(a,g.partner.p,6))return g.partner.p
  for(const z of g.enemies){
    if(z.hp>0&&nearby(a,z.p,8.6)&&Math.abs((z.floorY??g.space.height(z.p))-a.y)<3)return z.p
  }
}

function change(a,action){
  if(a.action===action)return
  a.last=a.action;a.previous=a.phase;a.blend=1
  a.action=action;a.phase=0
}

function advanceBody(a,dt){
  const data=species[a.kind]
  const base=a.action==='walk'?data.walk:['trot','hop'].includes(a.action)?data.trot:0
  a.phase+=dt*(base?clamp(a.speed/(base*a.size),.46,2):1/a.size)
  if(a.blend)a.previous+=dt
  a.blend=Math.max(0,a.blend-dt*(a.action==='fly'||a.action==='hop'?8:4.2))
}

// Only bias an ordinary wandering decision. A survivor's daily allowance
// is private and cannot change where the shared herd goes to feed.
function feedingGround(g,a){
  const crops=browse[a.kind]
  if(!crops||!nearby(a,g.p,55))return
  for(const f of wildPatches(g,a.p,a.kind===hare?4.5:10,true)){
    if(!crops.includes(f.crop)||dist2(a.home,f.p)>14**2||Math.abs(a.y-f.y)>2.3)continue
    if(g.space.cast(a.p,a.y+.32,f.p,f.y+.32,a.radius)<.999)continue
    return f.p
  }
}

// Ground animals choose a clear tangent a few times a second. The much
// shorter physical step still rejects new obstacles and gaps in streaming.
function route(g,a,want,range,animals){
  const space=g.space
  for(const offset of [0,.56,-.56,1.15,-1.15,1.82,-1.82,Math.PI]){
    const yaw=want+offset* (a.id%2?-1:1),q=add(a.p,facing(yaw),range)
    if(!free(space,q,a.radius)||a.meadow&&!grazeStep(space,a,q))continue
    const y=space.height(q)
    if(Math.abs(y-a.y)>range*.47||space.cast(a.p,a.y+.25,q,y+.25,a.radius)<.999)continue
    if(animals.some(b=>b!==a&&b.air<.45&&dist2(q,b.p)<(a.radius+b.radius+.23)**2))continue
    return yaw
  }
  return null
}
function ground(g,a,animals,dt){
  const space=g.space,data=species[a.kind],hop=a.kind===hare
  const resting=a.kind===crow
  if(a.stay>0&&!a.alert){
    a.stay-=dt;a.speed=a.gait=0;a.timer=1.6
    change(a,a.feeding?data.feed:'idle')
    return
  }
  a.feeding=false;a.stay=0
  if(!a.alert&&a.timer<=0){
    a.timer=a.r(3,7.2)
    if(!resting&&!a.gait&&a.r()<.59){
      a.gait=1;a.timer=hop?.52:a.r(1.9,4.68);a.scan=0
      a.wander=a.meadow?grazeCourse(a,animals):
        dist2(a.p,a.home)>11**2?heading(sub(a.home,a.p)):a.yaw+a.r(-1.53,1.53)
      a.browse=feedingGround(g,a)
      if(a.browse)a.wander=heading(sub(a.browse,a.p))
    }else{
      a.gait=0
      change(a,a.action===data.feed||a.r()<.31?'idle':data.feed)
    }
  }
  if(a.alert){a.gait=2;a.browse=null}
  else if(a.gait===2){a.gait=0;change(a,'idle');a.timer=1.8}
  if(a.browse){
    if(!a.gait||space.water(a.browse))a.browse=null
    else if(nearby(a,a.browse,a.radius+.86)){
      a.browse=null;a.gait=0;a.timer=4.2
      change(a,data.feed)
    }else a.wander=heading(sub(a.browse,a.p))
  }
  const target=a.gait===2?data.trot*(a.kind==='pig'?1.85:domestic(a.kind)?1.1:hop?1.21:1.68):
    a.gait===1?hop?data.trot:data.walk:0
  if(target&&a.scan<=0){
    a.scan=a.r(.16,.28)
    a.heading=route(g,a,a.alert?a.escape:a.wander,Math.max(1.21,target*.63),animals)
  }
  if(target&&a.heading!=null){
    const move=hop?'hop':a.gait===2&&a.kind!=='pig'?'trot':'walk'
    change(a,move)
    const angle=turn(a.yaw,a.heading),rate=dt*(a.alert?9.2:3.2)
    a.yaw+=clamp(angle,-rate,rate)
    a.speed=decay(a.speed,target*a.size*clamp(1.27-Math.abs(angle)*.57,0,1),a.alert?10:6,dt)
  }else{
    a.speed=decay(a.speed,0,12,dt)
    if(target)change(a,'idle')
  }
  if(a.speed<.04){a.speed=0;a.pitch=decay(a.pitch,0,5,dt);return}
  const len=a.speed*dt,q=add(a.p,facing(a.yaw),len)
  const h=space.height(q)
  if(!space.get(q)||Math.abs(h-a.y)>.04+.54*len||a.meadow&&!grazeStep(space,a,q)||
    space.room(q)||space.water(q)||space.solid(q,h,a.radius,2.2*a.radius)){
    a.speed=0;a.scan=0;return
  }
  // A tangent test only sees the end of a path. Reject steps into another
  // body or a stationary survivor, but always let a trapped animal back out.
  const intrudes=(p,r)=>dist2(q,p)<r*r&&dist2(q,p)<dist2(a.p,p)
  if(!g.flight&&Math.abs(h-g.y)<1.95&&intrudes(g.p,a.radius+.34)||
    animals.some(b=>b!==a&&b.air<.4&&intrudes(b.p,a.radius+b.radius+.08))){
    a.speed=0;a.scan=0;a.yaw+=dt*(a.id%2?4:-4);return
  }
  a.pitch=decay(a.pitch,Math.atan2(h-a.y,len)*.61,7,dt)
  a.p=q;a.y=h
}
function airborne(g,a,dt){
  if(a.launch>0){a.launch-=dt;return}
  change(a,'fly')
  const bat=a.kind==='bat',space=g.space
  a.angle+=dt*(bat?2.5:.8)
  if(a.avoid>0)a.avoid-=dt
  else if(bat||!a.alert){
    if(a.scan<=0){
      a.scan=a.r(.22,.52)
      a.heading=dist2(a.p,a.home)>(bat?7:53)**2?
        heading(sub(a.home,a.p))+Math.sin(a.angle)*.57:a.yaw+Math.sin(a.angle)*.84
    }
  }else a.heading=a.escape
  const rate=bat?4.7:2.96,steer=clamp(turn(a.yaw,a.heading??a.yaw),-dt*rate,dt*rate)
  a.yaw+=steer
  a.bank=decay(a.bank,.39*steer/(dt*rate),6,dt)
  a.speed=decay(a.speed,bat?4:a.alert?10.8:7,4,dt)
  const q=add(a.p,facing(a.yaw),dt*a.speed)
  const base=space.height(q)
  const descend=!bat&&!a.alert&&free(space,q,.45)
  const target=base+(descend?0:(bat?4.6:a.altitude??4.5)+.87*Math.sin(a.angle))
  const h=Math.max(base,a.y+clamp(target-a.y,-3.78*dt,5.6*dt))
  if(!space.get(q)||h>a.y+dt*7||space.solid(q,h,.18,.31)||space.room(q)){
    // Climb and bank off the facade, away from overhead obstructions.
    if(!(a.avoid>0)){
      a.heading=a.yaw+Math.PI*.77*(a.id%2?1:-1)
      a.avoid=a.scan=.84
    }
    const floor=space.height(a.p)
    if(a.y<floor+9&&!space.solid(a.p,a.y+.24,.18,.35))a.y+=dt*4.32
    a.air=Math.max(.05,a.y-floor);return
  }
  a.pitch=decay(a.pitch,Math.atan2(h-a.y,dt*Math.max(3,a.speed))*.68,6,dt)
  a.p=q;a.y=h;a.air=h-base
  if(descend&&a.air<.04){
    a.y=base;a.air=a.speed=a.bank=a.pitch=0;a.home=q.slice()
    change(a,'idle');a.timer=a.r(1,3.5)
  }
}

export class Wildlife{
  animals=[]
  visited=new Set()
  time=0
  refresh=0
  cycle=''
  reset(){
    forgetPrints(this)
    this.animals.length=0;this.visited.clear();this.refresh=0;this.cycle=''
  }
  strike(g,a,damage,from=g.p,impact=null){
    const health=animalBody[a.kind]?.health
    if(g.serverReplica||a.down||!health||!(damage>0))return
    if(g.livestock.day!==g.day)g.livestock=careHistory(g)
    const hurt=g.livestock.hurt
    hurt[a.id]=Math.min(health,(hurt[a.id]||0)+damage)
    if(!impact)g.sound('hit',a.p,.91,a.y+species[a.kind].focus*a.size)
    for(const b of this.animals){
      if(b!==a&&b.group===a.group&&nearby(a,b.p,29))startle(g,b,from)
    }
    if(hurt[a.id]>=health){
      if(impact||a.air>0){
        a.slide=impact||{p:a.p.slice(),y:a.y}
        if(a.air>0)a.slide.duration=clamp(Math.sqrt(2*a.air/9.81),.17,1.8)
        a.y-=a.air;a.air=0
      }
      if(a.family)g.livestock.families=g.livestock.families.filter(r=>r.id!==a.id)
      fallLivestock(g,a,from)
    }else{
      startle(g,a,from)
      if(impact)g.message(species[a.kind].label+' struck',1.1)
    }
  }
  stream(g){
    this.refresh=.37
    const night=celestial(g.seedInt,g.clock,g.p[1]).sun[1]<-.036
    const cycle=g.day+(night?'n':'d')
    const changed=this.cycle&&cycle!==this.cycle
    this.cycle=cycle
    if(changed)this.visited.clear()
    const sectors=g.space.sectors
    // Simulation tiles can remain cached after their animals leave the
    // active ring. A return trip should be able to discover the herd again.
    for(const key of this.visited){
      const d=sectors.get(key)
      if(!d||dist2(d.origin,g.p)>235**2)this.visited.delete(key)
    }
    this.animals=this.animals.filter(a=>g.space.get(a.p)&&dist2(a.p,g.p)<248**2&&
      (a.kind!=='bat'||night||nearby(a,g.p,32))&&(a.kind!==crow||!night||nearby(a,g.p,32)))
    restoreLivestock(g,this.animals,animalLimit)
    streamFamilies(g,this.animals,animalLimit)
    const queue=[]
    for(const d of sectors.values()){
      if(!d.features||!d.env||this.visited.has(d.key)||dist2(d.origin,g.p)>211**2)continue
      queue.push(d)
    }
    queue.sort((a,b)=>dist2(a.origin,g.p)-dist2(b.origin,g.p)||a.key.localeCompare(b.key))
    for(const d of queue){
      if(this.animals.length>=animalLimit)break
      for(const plan of encounters(d,g.day,night)){
        const birds=plan.kind===crow||plan.kind==='bat'
        if(this.animals.some(a=>!a.family&&a.sector===d.key&&a.winged===birds&&
          (birds?a.kind===plan.kind:true)&&a.group!==plan.key))continue
        const n=this.animals.length
        populate(g.space,d,plan,this.animals,animalLimit)
        const health=animalBody[plan.kind].health
        if(health&&g.livestock.day===g.day){
          for(let i=this.animals.length-1;i>=n;i--){
            if(g.livestock.hurt[this.animals[i].id]>=health)this.animals.splice(i,1)
          }
        }
      }
      this.visited.add(d.key)
    }
  }
  update(g,dt){
    if(!(dt>0)||!g.space.sectors.size)return
    this.time+=dt
    if((this.refresh-=dt)<=0)this.stream(g)
    const noise=g.horde.noise,moving=!g.flight&&(g.driving||g.rolling.size)
    // Reuse the vehicle poses from the horde pass. Peaceful roads skip
    // that pass entirely, so take one shared sample for the whole herd.
    if(moving&&this.animals.length&&!g.enemies.length&&!g.raids?.actors.size)g.horde.contacts.begin(g,dt)
    for(const a of this.animals){
      if(g.otherSimulation?.has(a))continue
      if(!g.space.get(a.p))continue
      const step=Math.min(.1,dt)
      if(a.down){
        const contact=a.slide?.duration??(a.kind==='sheep'?.445:.57)
        if(a.phase<contact&&a.phase+step>=contact)g.sound('bodyFall',a.p,a.kind==='sheep'?.69:1,a.y,a)
        a.phase=Math.min(2,a.phase+step)
        a.blend=Math.max(0,a.blend-step*5.5)
        continue
      }
      a.timer-=step;a.scan-=step;a.alert=Math.max(0,a.alert-step)
      if((a.sense-=step)<=0){
        a.sense=a.r(.12,.23)
        const threat=danger(g,a,noise)
        if(threat){
          if(!a.alert)for(const b of this.animals)if(a!==b&&!b.alert&&b.group===a.group&&nearby(a,b.p,16))startle(g,b,threat)
          startle(g,a,threat)
        }
      }
      const p=a.p,y=a.y,yaw=a.yaw
      if(a.kind==='bat'||a.kind===crow&&(a.alert||a.air))airborne(g,a,step)
      else ground(g,a,this.animals,step)
      if(moving){
        const from=vehicleAnimal(g,a,dt,p,y,yaw)
        if(a.down)continue
        if(from&&!a.alert)startle(g,a,from)
      }
      advanceBody(a,step)
      if(call[a.kind]&&!a.alert&&nearby(a,g.p,38)){
        a.callIn??=3+roll(a.id,61)*16
        if((a.callIn-=step)<=0){
          a.callIn=17+roll(a.id,Math.floor(this.time))*28
          g.sound?.(call[a.kind],a.p,.92,a.y,a)
        }
      }
    }
  }
}
