import {strikeBonus} from './skills.js'
import {strikeWindow} from './window-repair.js'
import {crawling,arms,legs,leftArm,leftLeg,trunk} from './injury.js'
import {cuttingEdge,exposedLimb,raiderChest} from './raider-injury.js'
import {raiderRay} from './raider-hit.js'
import {blades,weaponMove} from './melee-kit.js'
import {add,sub,unit,dot,dist,dist2,facing,right,heading,turn,clamp} from './geo.js'

const smooth=x=>clamp(x)**2*(3-2*clamp(x))
// Each time is measured in simulation seconds. The contact hold affects the
// two actors, never the camera, player input or the rest of the horde.
export const moves={
  jab:    {hand: 1,hit:.116,end:.302,hold:.034,cost: 8,damage:28,push:.117,stun:.301},
  cross:  {hand:-1,hit:.143,end:.365,hold:.041,cost:10,damage:36,push:.182,stun:.375},
  hook:   {hand: 1,hit:.185,end:.478,hold:.059,cost:13,damage:49,push:.794,stun:.547},
  shove:  {hand: 0,hit:.168,end:.513,hold:.041,cost:17,damage: 7,push:1.43,stun:.769},
  counter:{hand:-1,hit:.123,end:.411,hold:.062,cost: 6,damage:83,push:.829,stun:.604},
  rising: {hand:-1,hit:.226,end:.566,hold:.044,cost:13,damage:74,push:.418,stun:.52,clip:'A',peak:.547},
  return: {hand:-1,hit:.213,end:.623,hold:.047,cost:14,damage:79,push:.491,stun:.54,clip:'B',peak:.451},
  turn:   {hand:-1,hit:.211,end:.852,hold:.058,cost:19,damage:116,push:.876,stun:.63,clip:'C',peak:.097},
  riposte:{hand:-1,hit:.159,end:.572,hold:.071,cost: 8,damage:145,push:1.04,stun:.68,clip:'A',peak:.547}
}
const chain=['jab','cross','hook']
const cuts=['rising','return','turn']
const floor=(g,z)=>z.floorY??z.y??g.space.height(z.p)
// The mechanic has a shorter arm span and a different hip origin. These
// distances include the depth of the infected's animated upper body.
const range=g=>g.outfit==='female-mechanic'?.878:g.outfit==='fisherman'?.937:.981
// The front hand limits extension on long tools. At contact the two
// wrists must still reach both grips without stretching the forearms.
function toolReach(g,style){
  const {family,grip,length,n}=style
  const braced=family==='saw'||n===150
  const inset=braced?.37:grip?.163+grip*.00081:
    family==='cut'?.211-length*.0001:family==='stab'?.126:.153
  const span=range(g)-(g.outfit==='female-mechanic'?.044:g.outfit==='fisherman'?.014:0)
  const crouch=g.crouch?(grip?.209:.083):0
  return Math.max(.748,span+style.reach-inset-crouch)
}
function guardMark(g,a,kind){
  const chest=raiderChest(a,g.time)
  if(kind!=='shove'&&cuttingEdge(g.equip.blade)){
    const low=g.crouch&&!crawling(a)
    // Honour a deliberate limb aim. With no precise contact the return
    // stroke approaches from the other side and a low cut seeks a knee.
    const hit=g.aim&&raiderRay(g,a,g.aim)
    if(hit&&hit.part&(low?legs:arms|legs))return {...hit.contact,part:hit.part}
    const part=exposedLimb(a,g.p,low,kind==='return'?-1:1)
    if(part!==trunk){
      const side=part&(leftLeg|leftArm)?-1:1
      const p=add(a.p,right(a.yaw),side*(low?.132:.252))
      return {p,y:a.y+(low?chest*.38:chest-.088),part}
    }
  }
  return {p:a.p,y:a.y+(g.crouch?Math.min(chest,.93):chest),part:trunk}
}
function mark(g,z,kind){
  if(g.raids?.actors.get(z.id)===z)return guardMark(g,z,kind)
  if(crawling(z))return {p:add(z.p,facing(z.yaw),.24),y:floor(g,z)+.38*z.scale}
  const y=floor(g,z)+(z.model%4===2?1.13:1.23)*z.scale
  // From a low stance the same weapon meets the waist rather than
  // reaching up above the survivor's head to strike the chest.
  const low=g.crouch&&g.equip.blade?.315:0
  return {p:add(z.p,unit(sub(g.p,z.p)),.079*z.scale),y:clamp(y,g.y+.96,g.y+1.474)-low}
}
function candidates(g,yaw,r,cone,preferred,kind){
  const u=facing(yaw),out=[]
  const consider=z=>{
    if(z.hp<=0||dist2(g.p,z.p)>r*r)return
    const dy=floor(g,z)-g.y
    if(Math.abs(dy)>.598)return
    const delta=sub(z.p,g.p),d=Math.hypot(...delta),front=dot(delta,u)/(d||1)
    if(front<cone)return
    const point=mark(g,z,kind),origin=g.y+(g.crouch?.94:1.26)
    if(g.space.cast(g.p,origin,z.p,point.y,.069)<.997)return
    if(point.part&&point.p!==z.p&&g.space.cast(g.p,origin,point.p,point.y,.069)<.997)return
    const score=d+.91*(1-front)+Math.abs(dy)*.57-(z.attack>.46?.19:0)-(z===preferred?.17:0)
    out.push({z,d,score,point})
  }
  for(const z of g.enemies)consider(z)
  if(g.raids?.actors.size)for(const a of g.raids.actors.values())consider(a)
  return out.sort((a,b)=>a.score-b.score)
}

function recoil(g,z,move,side,power){
  const at=g.time,pause=move.hold,length=move.stun
  z.reaction={at,pause,length,side,push:move.push*power}
  z.push=unit(sub(z.p,g.p))
  z.stagger=pause+length;z.wait=z.stagger+.14;z.attack=0;z.stuck=0
}
// The integral of an ease-out curve, fed into the normal collision sweep.
// A slow frame spanning the end of contact must not double its impulse.
export function recoilDistance(reaction,t,dt){
  const age=t-reaction.at-reaction.pause
  const span=reaction.length*.793
  const left=s=>(1-clamp(s/span))**2
  return reaction.push*(left(age-dt)-left(age))
}

export class Melee{
  constructor(){this.reset()}
  reset(g){
    this.active=this.queue=this.counter=this.event=null
    this.held=false;this.guardSince=null;this.nextParry=0
    this.index=this.readyUntil=this.linkUntil=0
    if(g)g.attack=0
  }
  // A click in recovery is kept for one follow-up only. A continuously held
  // key is polled at the next hand-off and never enqueues a phantom swing.
  update(g,input,dt){
    if(g.dead||g.flight||g.swimming||g.air||g.evading||g.vault||g.seat||g.driving||g.board||
       g.equip.gun||g.effects?.toss||g.cooldown>0||input.jump||g.interaction&&!input.hit){
      if(this.active||this.readyUntil||this.queue||this.guardSince!==null||this.held)this.reset(g)
      return
    }
    if(g.focus)this.guardSince??=g.time-dt
    else this.guardSince=null
    if(this.counter&&(g.time>this.counter.until||this.counter.foe.hp<=0))this.counter=null
    if(input.tap||input.shove||input.hit&&!this.held)
      this.queue={shove:!!(input.shove||input.run),until:g.time+.246}
    this.held=!!input.hit
    if(this.queue&&g.time>this.queue.until)this.queue=null

    let start=g.time-dt
    if(this.active){
      const a=this.active
      const next=a.start+a.move.end+a.pause
      if(g.time>=next){
        start=next
        this.active=null;g.attack=0
      }
    }
    if(!this.active&&(this.queue||input.hit)&&g.stagger<=.194){
      this.start(g,this.queue?.shove??input.run,start)
    }
    const a=this.active
    if(!a)return
    a.previous=a.age
    a.age=g.time-a.start-Math.min(a.pause,Math.max(0,g.time-a.start-a.move.hit))
    g.attack=clamp(1-a.age/a.move.end)
    // Steer the body only. Moving the mouse stays one-to-one and the next
    // swing can address a different target without dragging the camera.
    if(!a.checked){
      if(a.foe&&a.foe.hp>0){
        const yaw=heading(sub(a.foe.p,g.p))
        a.yaw+=clamp(turn(a.yaw,yaw),-dt*4,dt*4)
        a.point=mark(g,a.foe,a.kind)
      }
      g.yaw=a.from+turn(a.from,a.yaw)*smooth(a.age/(a.move.hit*.81))
    }else{
      const f=smooth((a.age-a.move.hit)/(a.move.end-a.move.hit))
      g.yaw+=turn(g.yaw,g.camYaw)*Math.min(1,dt*12*f)
    }
  }
  start(g,shove=false,start=g.time){
    if(this.active||g.attack>0||g.stagger>.194||g.equip.gun||g.cooldown>0||
       g.dead||g.flight||g.air||g.swimming||g.evading||g.vault||g.seat||g.driving||g.board)return
    if(g.time>this.linkUntil)this.index=0
    const blade=!!g.equip.blade&&!shove
    const kind=shove?'shove':this.counter?(blade?'riposte':'counter'):(blade?cuts:chain)[this.index]
    const style=blade&&blades[g.equip.blade]
    const move=style?weaponMove(style,kind):moves[kind]
    const cost=move.cost*(g.equip.hands?.8:1)
    if(g.stamina<cost){
      if(this.queue)g.message('Catch your breath',1.22)
      this.queue=null
      return
    }
    this.queue=null
    const reach=style?toolReach(g,style):range(g)+(blade?.785:shove?-.03:0)
    const target=candidates(g,g.camYaw,reach+.555,move.cone??(shove?.31:.547),this.counter?.foe,kind)[0]
    const foe=target?.z
    const yaw=foe?heading(sub(foe.p,g.p)):g.camYaw
    this.active={kind,move,foe,reach,style,from:g.yaw,yaw,start,age:0,previous:0,pause:0,
      step:0,budget:clamp((target?.d||0)-reach,0,.532),point:target?.point}
    this.index=shove||this.counter?0:(this.index+1)%chain.length
    this.linkUntil=start+move.end+.37
    this.readyUntil=start+move.end+1.22
    this.counter=null
    g.attack=1;g.stamina-=cost
    if(style)g.sound('meleeSwing',null,.71+.21*style.mass)
    else g.sound(blade?'sword':'swing',null,kind==='jab'?.81:kind==='cross'?1:1.24)
    g.horde.hear(g.p,style?.family==='saw'?29:shove?13:8)
  }
  // Self-propelled motion uses the same swept capsule as walking. No step
  // on a miss, across a ledge, into water or against an explicit retreat.
  motion(g,delta,input){
    const a=this.active,z=a?.foe
    if(!z||z.hp<=0)return delta
    const u=unit(sub(z.p,g.p)),d=dist(g.p,z.p)
    const front=dot(delta,u)
    if(!a.checked&&!input.s&&a.budget>0){
      const reach=t=>smooth(t/a.move.hit)
      const step=Math.min(a.budget*(reach(a.age)-reach(a.previous)),d-a.reach-front)
      if(step>0){
        const q=add(g.p,u,step)
        if(!g.space.water(q)&&Math.abs(g.space.ground(q,g.y)-g.y)<.318){
          delta=add(delta,u,step)
          a.step+=step
        }
      }
    }
    const excess=dot(delta,u)-Math.max(0,d-a.reach+.076)
    return excess>0?add(delta,u,-excess):delta
  }
  impact(g){
    const a=this.active
    if(!a||a.checked||a.age<a.move.hit)return
    a.checked=true
    const {kind,move}=a,shove=kind==='shove',blade=!!move.clip,sweep=kind==='hook'||blade
    // Test again at the contact frame. A doorway can close, another infected
    // can step in front, or the original target can already be down.
    const targets=candidates(g,g.yaw,a.reach+(shove?.238:a.style?.052:.126),move.cone??(shove?.273:sweep?.459:.726),a.foe,kind)
    if(!targets.length){
      if(strikeWindow(g,a.reach+.159))a.pause=move.hold
      return
    }
    const z=targets[0].z
    a.point=targets[0].point;a.pause=move.hold;a.age=move.hit;a.foe=z
    g.attack=1-a.age/move.end
    const damage=(move.damage+strikeBonus(g.skill('fight'),shove))*(g.equip.hands?1.17:1)
    const hits=Math.min(targets.length,move.limit??(shove?4:blade?kind==='turn'?4:3:sweep?2:1))
    for(let i=0;i<hits;i++){
      const target=targets[i].z
      const power=damage*(i===0?1:shove?.76:blade?.72:.48)
      if(g.raids?.actors.get(target.id)===target){
        g.raids.hurt(target,power,{melee:true,from:g.p,stun:move.hold+move.stun,
          part:targets[i].point.part,weapon:blade?g.equip.blade:undefined})
        continue
      }
      g.horde.hurt(target,power,1,null,true)
      if(!g.serverReplica)recoil(g,target,move,move.hand,i===0?1:shove?.81:.48)
    }
    this.event={...a.point,at:g.time,kind,side:move.hand,hits,down:z.hp<=0,weapon:a.style?g.equip.blade:null}
    if(a.style)g.sound('meleeHit',z.p,.81+.16*a.style.mass)
    else g.sound(shove?'shove':blade?'clang':sweep||kind==='counter'?'heavy':'strike',z.p,kind==='jab'?.87:1)
    g.horde.hear(g.p,shove||sweep?16:11)
  }
  block(g,z){
    if(!g.focus||this.guardSince===null||g.stagger||g.equip.gun||g.attack>.18||
       dot(unit(sub(z.p,g.p)),facing(g.camYaw))<.352)return false
    const age=g.time-this.guardSince
    if(age<.044)return false
    const timed=age<.255&&g.time>=this.nextParry
    const cost=timed?4:14
    if(g.stamina<cost)return false
    g.stamina-=cost
    const side=turn(g.camYaw,heading(sub(z.p,g.p)))<0?1:-1
    if(timed){
      this.nextParry=g.time+.618
      this.counter={foe:z,until:g.time+.617}
      g.train('fight',.33)
    }
    const kind=timed?'parry':'guard'
    recoil(g,z,{hold:.027,stun:timed?.49:.271,push:timed?.19:.117},side,1)
    this.event={kind,side,p:add(g.p,unit(sub(z.p,g.p)),.363),y:g.y+(g.crouch?1.02:1.39),at:g.time}
    g.sound(g.equip.blade?'clang':kind,z.p)
    return true
  }
}
