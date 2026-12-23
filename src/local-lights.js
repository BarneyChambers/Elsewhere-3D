import {dist2} from './geo.js'
import {poweredFloor,switchedOff,unitAt} from './room-power.js'

// Add only installed lights on the occupied floor. Switching off a lamp
// leaves the screens and audio equipment on their separate circuit.
export function fixtureLights(lights,g,room){
  if(!room?.luminaires||!poweredFloor(g,room.id))return
  const dark=switchedOff(g,room),circuit=unitAt(room,g.p)?.unit
  for(const f of room.luminaires){
    // Opaque returns separate the adjacent studios. Their glowing
    // fixtures remain in the mesh but cannot light this side of a wall.
    if(f.circuit!==circuit)continue
    const off=f.circuit?g.unlit?.[f.circuit]:dark
    if((off&&f.kind!=='accent')||dist2(f.p,g.p)>=144)continue
    const kind=f.kind==='panel'?'strip':f.kind==='accent'?'accent':'fitting'
    lights.push({p:f.p,y:room.y+f.h-.066,kind,ink:f.ink,
      fitting:true,bounds:room.box,floor:room.y,cold:!!f.cold,primary:f===room.primary})
  }
}

// Only six lamps enter the world shaders. Score them in world metres,
// retaining a small distance advantage for lights already on screen. A
// departing lamp fades where it was mounted, never across the pavement.
const count=6
const same=(a,b)=>a&&b&&a.p[0]===b.p[0]&&a.p[1]===b.p[1]&&a.y===b.y&&a.kind===b.kind
function power(l,day,time,steady){
  if(l.metro){
    const age=time+Math.abs(l.p[0]+l.p[1])%13
    const brownout=!steady&&l.flicker&&(age%5.7<.18||age%5.7>.87&&age%5.7<.99)
    return (brownout?.105:1)*(l.signal?1.36:.72)
  }
  if(l.primary)return .12
  switch(l.kind){
    case 'fitting':return .319-.104*day
    case 'accent':return 1.28-.49*day
    case 'porch':return .504*(1-day)
    case 'room':return .247
    case 'stair':return .82-.215*day
    case 'display':return .573-.167*day
    case 'strip':return .315
    case 'lantern':return l.light?l.light*(1-.69*day):1.24-.86*day
    case 'fire':return (.91-.653*day)*(steady?.96:.96+.105*Math.sin(time*16))
    case 'beacon':return .65
    case 'neon':return .542-day*.49
    default:return 1.22-day
  }
}
export class LampPool{
  constructor(){
    this.slots=Array.from({length:count},()=>({lamp:null,alpha:0}))
    this.chosen=Array(count)
    this.score=new Float64Array(count)
  }
  select(lights,p,y,day,shopPower){
    const {slots,chosen,score}=this
    chosen.fill(null)
    score.fill(Infinity)
    for(const l of lights){
      // Underground rooms and strip lights several storeys away should
      // not crowd out a lamp at the stairs or on the adjoining corner.
      const planar=dist2(p,l.p),dy=l.y-y-1.34
      if(planar>58**2||Math.abs(dy)>16)continue
      let rank=planar+dy*dy*1.46
      // One landing fitting serves the height of the opening. Keep it
      // visible from the foot even in a kitchen full of small pendants.
      if(l.metro&&l.signal)rank*=.28
      else if(l.kind==='lantern')rank*=.21
      else if(l.kind==='stair')rank*=.178
      else if(l.kind==='fascia'){
        // A twilight sign should not displace a working streetlight
        // while the brass shades are barely visible.
        if(!shopPower)continue
        rank*=.47/shopPower
      }
      else if(l.kind==='fire'||l.kind==='porch'||l.kind==='beacon')rank*=.53
      else if(l.kind==='display'||l.fitting)rank*=.758
      else if(l.bounds)rank=rank*1.34+14
      else if(l.kind==='neon')rank*=.78+day*.42
      if(rank*.824>score[count-1])continue
      for(let j=0;j<count;j++)if(same(l,slots[j].lamp)){rank*=.824;break}
      let i=count
      while(i>0&&rank<score[i-1])i--
      if(i===count)continue
      for(let j=count-1;j>i;j--){score[j]=score[j-1];chosen[j]=chosen[j-1]}
      chosen[i]=l;score[i]=rank
    }
  }
  write(u,lights,g,origin){
    const {slots,chosen}=this,day=u.day.value,p=g.p,dt=g.time-this.time
    const jump=this.time===undefined||dt<0||dt>.46||Math.abs(this.day-day)>.36||
      (p[0]-this.x)**2+(p[1]-this.z)**2>24**2
    this.time=g.time;this.day=day;this.x=p[0];this.z=p[1]
    if(jump)for(const s of slots){s.lamp=null;s.alpha=0}
    this.select(lights,p,g.flight?.y??g.y,day,u.shopPower?.value)
    for(const s of slots){
      if(!s.lamp)continue
      let j=0
      while(j<count&&!same(s.lamp,chosen[j]))j++
      if(j<count){
        s.lamp=chosen[j];chosen[j]=null
        s.alpha=Math.min(1,s.alpha+dt*6.5)
      }else{
        s.alpha=Math.max(0,s.alpha-dt*8)
        if(!s.alpha)s.lamp=null
      }
    }
    const [x,z]=origin
    let next=0
    for(let i=0;i<count;i++){
      const s=slots[i],v=u.pools.value[i],tint=u.paintLight.value[i]
      if(!s.lamp){
        while(next<count&&!chosen[next])next++
        if(next===count){v.w=0;tint.w=0;continue}
        s.lamp=chosen[next++]
        s.alpha=jump?1:Math.min(.23,dt*6.5)
      }
      const l=s.lamp,c=l.ink,b=l.bounds
      const energy=s.alpha*s.alpha*(3-2*s.alpha)
      if(l.kind==='fascia'){
        // The two brass shades share one slot. A tag above the neon
        // strength range uses the free box for normal, span and overhang.
        v.set(l.p[0]-x,l.y,l.p[1]-z,u.shopPower.value*energy)
        u.lampBounds.value[i].set(l.out[0],l.out[1],l.gap,l.depth||0)
        tint.set(1.54,.941,.456,4)
        continue
      }
      v.set(l.p[0]-x,l.y,l.p[1]-z,power(l,day,g.time,u.steadyLights?.value)*energy)
      if(b){
        // Negative w reserves a volume inside this storey. Positive w
        // is still the reflected colour strength of an outdoor sign.
        u.lampBounds.value[i].set(b[0]-x,b[1]-z,b[2]-x,b[3]-z)
        if(l.kind==='lantern'){
          if(l.tint)tint.set(...l.tint,l.floor-l.y-24)
          else tint.set(1.47,.865,.382,l.floor-l.y-24)
        }
        else if(l.kind==='accent')tint.set((c>>16)/155,((c>>8)&255)/155,(c&255)/155,l.floor-l.y-8)
        else if(l.kind==='stair'){
          const height=l.floor-l.y-16
          if(l.cold)tint.set(.836,1.015,1.122,height)
          else tint.set(1.462,.814,.364,height)
        }else if(l.cold)tint.set(.836,1.015,1.122,l.floor-l.y)
        else tint.set(1.37,.891,.443,l.floor-l.y)
      }else if(l.tint)tint.set(...l.tint,0)
      else if(c)tint.set((c>>16)/160,((c>>8)&255)/160,(c&255)/160,(2.35-day*1.98)*energy)
      else tint.set(1.4,.812,.394,0)
    }
  }
}
