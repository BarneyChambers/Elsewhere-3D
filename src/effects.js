import {crawling} from './injury.js'
import {livestockHealth} from './cattle.js'
import {species} from './habitats.js'
import {add,sub,dot,unit,clamp,facing,lerp,mix,dist2,hash} from './geo.js'
import {inWell,stairHeight} from './stairs.js'
import {breakWindow} from './windows.js'
import {cancelField} from './field-state.js'
import {guns} from './field-kit.js'

// Small, bounded simulation shared by the hand-thrown and propelled game
// objects. Only objects already released enter the save. The swipe, light,
// smoke, sound and screen response have no ownership of game state.
const limit=6
const canThrow=g=>!g.flight&&!g.swimming&&!g.dead&&!g.seat&&!g.driving&&!g.board&&!g.vault&&!g.evading&&
  !g.interaction&&!g.attack&&!g.air&&!g.reload&&g.stagger<=0&&!(g.handBusy>g.time)
const pair=p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)
const eventValid=e=>e&&pair(e.p)&&pair(e.v)&&[e.y,e.rise,e.age].every(Number.isFinite)&&
  e.age>=0&&e.age<3&&Math.abs(e.rise)<70&&Math.hypot(...e.v)<70&&typeof e.fast==='boolean'
const clone=e=>({p:[...e.p],v:[...e.v],rise:e.rise,y:e.y,fast:e.fast,age:e.age,bounced:!!e.bounced})
// A moving object has no foot position. Using the actor's nearest-floor
// heuristic sends a rising throw upstairs halfway to the ceiling. Select
// the last slab *under* it, including the opening above a stair flight.
function vertical(space,p,y){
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
    t=Math.min(t,f)
  }
  return t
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
  throw(g){
    if(this.toss||!canThrow(g)||g.cooldown>0||this.full)return false
    if(!g.bag.grenade){g.message('No grenades left');return false}
    cancelField(g)
    g.yaw=g.camYaw
    this.toss={at:g.time,progress:0,released:false}
    g.quickUntil=g.time+2.6
    return true
  }
  release(g){
    if(!g.give('grenade',-1))return
    const forward=facing(g.camYaw),pitch=clamp(g.pitch,-.86,1.1)
    const shift=add(g.p,forward,.29)
    const y=g.y+(g.crouch?1.05:1.49)
    const k=g.space.cast(g.p,y,shift,y,.083)
    this.flying.push({p:lerp(g.p,shift,k*.96),y,v:forward.map(n=>n*13.7*Math.cos(pitch)),
      rise:4.6-Math.sin(pitch)*10,fast:false,age:0})
    g.sound('throw')
  }
  launch(g,point,y){
    if(this.full)return
    const delta=sub(point.p,g.p),dh=point.y-y,forward=facing(g.camYaw)
    const length=Math.hypot(...delta,dh)
    // A camera clipped behind the avatar must not aim an object backwards.
    const blocked=dot(forward,delta)<0||length<.15
    const v=blocked?forward.map(x=>x*39):delta.map(x=>x*39/length)
    this.flying.push({p:[...g.p],y,v,rise:blocked?0:dh*39/length,age:0,fast:true})
  }
  update(g,dt){
    const a=this.toss
    if(a){
      a.progress=clamp((g.time-a.at)/.694)
      if(!canThrow(g)||a.progress>=1)this.toss=null
      else if(!a.released&&a.progress>=.427){
        a.released=true
        this.release(g)
      }
    }
    while(this.impacts.length&&g.time-this.impacts[0].at>33)this.impacts.shift()
    while(this.blasts.length&&g.time-this.blasts[0].time>3.4)this.blasts.shift()
    if(!this.flying.length)return
    const steps=Math.max(1,Math.ceil(dt/.021))
    for(let i=this.flying.length-1;i>=0;i--){
      const e=this.flying[i]
      for(let k=0;k<steps;k++){
        if(this.step(g,e,dt/steps)){
          this.detonate(g,e)
          this.flying.splice(i,1)
          break
        }
      }
    }
  }
  step(g,e,dt,depth=0){
    const acceleration=e.fast?0:-15.8
    const q=add(e.p,e.v,dt),h=e.y+(e.rise+.5*acceleration*dt)*dt
    const panes=[],s=g.space,r=.064
    const {ground:base,ceiling}=vertical(s,q,e.y)
    const floor=base+.078
    let t=s.project(e.p,e.y,q,h,r,panes)
    if(e.fast)t=enemyTime(g,e,q,h,t)
    const nearFloor=h<=floor
    const sliding=!e.fast&&nearFloor&&Math.abs(e.y-floor)<.017&&Math.abs(e.rise)<1.1
    const boundary=nearFloor?floor:e.y<=ceiling&&h>ceiling?ceiling:NaN
    const cross=Number.isFinite(boundary)&&!sliding?clamp((boundary-e.y)/(h-e.y||1)):Infinity
    const ground=nearFloor&&cross<=t,overhead=!nearFloor&&cross<=t
    t=Math.min(t,cross)
    for(const pane of panes)if(pane.t<=t+1e-5)breakWindow(g,pane)
    e.p=lerp(e.p,q,t)
    e.y=mix(e.y,h,t)
    e.rise+=acceleration*dt*t
    e.age+=dt
    if(sliding){
      e.y=floor;e.rise=0
      e.v=e.v.map(x=>x*Math.exp(-dt*8.7))
    }
    if(t<1||ground||overhead){
      if(e.fast)return true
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
      if(bounce&&g.time>=(e.soundAt||0)){
        g.sound('clang',e.p,.34,e.y)
        e.soundAt=g.time+.18
      }
      e.bounced=true
      // Preserve the unspent frame time on a bounce. Bound follow-up
      // contacts when caught between two solids or exactly on a plane.
      if(t>.0001&&t<.9999&&depth<2){
        const rest=(1-t)*dt
        e.age-=rest
        return this.step(g,e,rest,depth+1)
      }
    }
    return e.age>=(e.fast?1.72:1.59)
  }
  detonate(g,e){
    const {p,y,fast}=e,seed=hash(p.join('/')+'/'+g.time),size=fast?1:.8
    const radius=6.36*size,power=fast?guns.comet.power:161
    const {ground}=vertical(g.space,p,y),wet=g.space.water(p)&&y-ground<.43
    if(this.blasts.length>=limit)this.blasts.shift()
    this.blasts.push({p:[...p],y,seed,size,time:g.time,ground,wet})
    g.sound('boom',p,fast?1:.93,y);g.horde.hear(p,92,1.97)
    const hits=[],probe=(q,h)=>{
      const d2=dist2(q,p)+(h-y)**2
      if(d2>radius*radius)return 0
      const panes=[],stop=g.space.project(p,y,q,h,.022,panes)
      for(const pane of panes)if(pane.t<=stop+1e-6)breakWindow(g,pane)
      if(stop<.999)return 0
      return clamp(1-Math.sqrt(d2)/radius)
    }
    for(const z of g.enemies){
      if(z.hp<=0||dist2(z.p,p)>radius*radius)continue
      const k=probe(z.p,(z.floorY??g.space.height(z.p))+z.scale*(crawling(z)?.31:.875))
      if(k>.001)hits.push({z,k})
    }
    for(const a of g.wildlife?.animals||[]){
      if(!livestockHealth(a.kind)||a.down)continue
      const k=probe(a.p,a.y+species[a.kind].focus*a.size)
      if(k<=.001)continue
      g.wildlife.strike(g,a,power*Math.pow(k,.724),p)
      this.lastHit=g.time
    }
    hits.sort((a,b)=>b.k-a.k)
    const before=g.stats.kills
    let bodies=0
    for(const {z,k} of hits){
      g.horde.hurt(z,power*Math.pow(k,.724),.67+k,null,false,true,{from:p})
      const wave=dist2(z.p,p)<.004?facing(hash(z.id)%17):unit(sub(z.p,p))
      z.push=wave
      if(k>.16&&bodies<12&&g.horde.contacts.scatter(g,z,wave,3.27+k*5.4,hash(z.id)%2?1:-1))bodies++
    }
    if(hits.length)this.lastHit=g.time
    const down=g.stats.kills-before
    if(down)g.message(down===1?'Infected down':down+' infected down',1.68)
    if(g.mode==='explore'||g.benchmark||g.dead)return
    const k=probe(g.p,g.y+.91)
    if(k>0){
      if(g.driving)g.damageCar(31*k)
      else{
        g.health=Math.max(0,g.health-k*(fast?128:99))
        g.pain=clamp(g.pain+42*k,0,100)
        g.damage=Math.max(g.damage,k)
        g.stagger=Math.max(g.stagger,k*.73)
        if(!g.health)g.deathCause='Caught in an explosion'
      }
    }
  }
}
