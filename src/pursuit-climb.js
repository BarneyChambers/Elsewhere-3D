import {impaired} from './injury.js'
import {add,dist2,dot,sub,unit,hash} from './geo.js'
import {PURSUIT_SPEED} from './pace.js'
import {clearance,mantleSpan,planVault,travelFrame} from './traversal.js'
import {deckFloor,dropFrame,shedRider} from './mantle.js'
import {parked} from './vehicle-surface.js'

export function clearClimb(z){
  delete z.vault;delete z.support;delete z.descent;delete z.air;delete z.tryAt
}
// A blocked step, rather than every chase tick, requests a full clearance
// probe. Lanes stay reserved until the occupant lands. In a horde only a
// handful of new paths need checking in any one simulation tick.
export class Climbers{
  constructor(){
    this.lanes=[]
    this.nextCue=0
  }
  begin(){
    this.probes=0
    this.lanes.length=0
  }
  reserve(z){
    if(z.vault)this.lanes.push(z.vault.land)
    else if(z.support)this.lanes.push(z.descent?.land||z.p)
  }
  cue(g,z,id,volume){
    if(g.time<this.nextCue||dist2(z.p,g.p)>19**2)return
    this.nextCue=g.time+.155
    g.sound(id,z.p,volume,z.floorY)
  }
  try(g,z,direction,aim){
    if(impaired(z)||this.probes>=5||g.time<z.tryAt||z.stagger>0||z.attack>0||z.flight||z.descent)return false
    this.probes++
    z.tryAt=g.time+.154+(hash(z.id)%11)*.013
    const y=z.floorY??g.space.ground(z.p)
    const target=g.support&&g.space.decks.get(g.support)
    let plan=planVault(g.space,z.p,y,direction,z.support,target&&g.p)
    if(!plan&&target&&z.support!==g.support&&dist2(target.v.p,z.p)<3.91**2){
      plan=planVault(g.space,z.p,y,unit(sub(target.v.p,z.p)),null,g.p)
    }
    if(!plan||plan.support&&plan.support===g.driving)return false
    // Avoid hopping back and forth across an obstacle after the target
    // changes direction or entering an already occupied landing lane.
    if(dot(sub(aim,z.p),plan.u)<plan.front-.06&&plan.support!==g.support)return false
    if(this.lanes.some(q=>dist2(q,plan.land)<.68**2))return false
    this.lanes.push(plan.land)
    // Keep even the peak of the smoothstep travel curve under the common
    // pursuit limit. The climb is slower for the heavier crowd animations.
    const span=plan.support?(plan.length-plan.step)/mantleSpan:(plan.back-plan.step+clearance)/.454
    plan.duration=Math.max(plan.duration*1.19,1.5*Math.max(span,Math.abs(plan.step)/.236)/PURSUIT_SPEED)
    z.vault=plan;z.floorY=y;z.speed=0;z.stuck=0
    z.alert=Math.max(z.alert,4)
    return true
  }
  step(g,z,dt){
    const id=z.vault?.support||z.support
    if(id&&!z.descent){
      const deck=g.space.decks.get(id)
      if(!parked(deck,g.driving)){
        // A driver can get in while a pursuer is part way up. Release
        // before the moving vehicle sweep takes over at road height.
        if(z.vault&&!z.support&&z.vault.progress<.42)z.p=z.vault.start
        else if(deck)shedRider(g.space,z,deck)
        z.vault=null
        if(!z.descent){z.support=null;delete z.floorY;return false}
      }
    }
    if(!z.vault&&!z.descent)return false
    const before=z.vault?.progress
    const {y,distance}=z.vault?travelFrame(z,dt):dropFrame(z,dt)
    z.floorY=y;z.speed=Math.min(PURSUIT_SPEED,distance/dt)
    z.stagger=Math.max(0,z.stagger-dt)
    if(before<.22&&z.vault?.progress>=.22)this.cue(g,z,'climb',.58)
    if(!z.vault&&!z.descent){
      z.sight=0;z.stuck=0;z.wait=Math.max(z.wait,.115)
      if(z.support){
        z.floorY=deckFloor(g.space,z)
        this.cue(g,z,'roof',.72)
      }else{
        this.cue(g,z,'step',.76)
        delete z.floorY
      }
    }
    return true
  }
}
