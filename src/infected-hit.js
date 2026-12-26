import {add,clamp,dist2,dot,facing,hash,random,sub,unit} from './geo.js'
import {capsuleDepth,pointOnRay} from './actor-ray.js'
import {neutral} from './ragdoll.js'
import {arms,legs,head,trunk,crawling,limbs,firstJoint} from './injury.js'
import {lowPosture} from './injured-motion.js'
import {handling} from './fire-control.js'
import {heavyInfected} from './infected-identity.js'
import {fitSwipe} from './swipe-contact.js'

// The renderer holds the interpolated palette, while the solver owns any
// actor in flight. Both supply the same ordered list of 19 contact points.
function relativePoints(z,aim,y,palette){
  if(z.ragdoll)return z.ragdoll.joints.map(p=>[p.x-aim.p[0],p.y-aim.y,p.z-aim.p[1]])
  const [fx,fz]=facing(z.yaw),s=z.scale
  let pts=palette?.capture(z).points
  if(!pts){
    pts=neutral(z.model)
    if(crawling(z))pts=lowPosture(pts,z.phase)
    else if(z.attack>0&&!z.missing)fitSwipe(z,pts)
  }
  const x=z.p[0]-aim.p[0],h=y-aim.y,v=z.p[1]-aim.p[1]
  return pts.map(p=>[x+(fz*p.x+fx*p.z)*s,h+p.y*s,v+(fz*p.z-fx*p.x)*s])
}

export function regionHit(z,aim,y,palette,precise=false,coreOnly=false,minimum=0){
  const pts=relativePoints(z,aim,y,palette)
  let part=0,d=Infinity,near=0,soft=Infinity
  const check=(bit,i,j,r)=>{
    const t=capsuleDepth(aim.axis,pts[i],pts[j],r*z.scale)
    // Clip one limb, not the entire actor. A hand can already be past
    // the camera or behind the shooter while the chest is in plain view.
    if(t<minimum)return
    if(t<d){d=t;part=bit}
    else if(!precise&&!part&&!z.missing&&!z.ragdoll){
      // Continue a near miss against the relevant piece of the silhouette
      // before falling back to distant aim assist. Never bridge a lost limb.
      const extra=capsuleDepth(aim.axis,pts[i],pts[j],(r+.059)*z.scale)
      if(extra>=minimum&&extra<soft){soft=extra;near=bit}
    }
  }
  regions(z,check,coreOnly)
  return part?{d,part}:{d:soft,part:near,assist:true}
}

function regions(z,check,coreOnly=false){
  check(trunk,0,1,.197)
  check(trunk,3,7,.139)
  check(trunk,11,15,.121)
  if(!(z.missing&head))check(head,2,2,z.model%4===3?.178:.156)
  if(coreOnly)return
  for(const bit of limbs){
    if(z.missing&bit)continue
    const arm=bit&arms,i=firstJoint[bit]
    check(bit,i,i+1,arm?.103:.126)
    check(bit,i+1,i+2,arm?.083:.095)
    check(bit,i+2,i+3,arm?.071:.088)
  }
}

// Diagnostic projection onto a plane perpendicular to the actual shot.
// Only the first contacted body is sampled, only on request. Centimetres
// keep this small and independent of the atlas's very large coordinates.
export function contactProfile(z,aim,y,palette){
  const [a,b,c]=aim.axis,h=Math.hypot(a,c)||1
  const points=relativePoints(z,aim,y,palette).map(([x,y,z])=>[
    Math.round(100*(a*z-c*x)/h),Math.round(100*(h*y-b*(a*x+c*z)/h))])
  const rows=[]
  regions(z,(_,i,j,r)=>rows.push([...points[i],...points[j],Math.round(100*r*z.scale)]))
  return rows
}
// Collect geometric candidates only. Resolve occlusion in score order in
// Horde.shoot so actors behind the first contact cost no further world rays.
export function infectedInView(g,aim,style,depth,hits,precise=false,history,boom){
  const [ax,ay,az]=aim.axis,wide=style.limit>1
  // Unit axes across and up in the view plane. An unnormalised ground
  // projection made a downward fan several times wider at the feet.
  const flat=Math.hypot(ax,az),u=flat?ax/flat:0,v=flat?az/flat:-1
  // Mounted shots start at the barrel and have no camera boom.
  const minimum=boom==null||!flat?.08:
    Math.max(.08,((g.p[0]-aim.p[0])*u+(g.p[1]-aim.p[1])*v-.15)/flat)
  const assistScale=1-.79*clamp((aim.spread||0)/.036)
  for(const actor of g.enemies){
    if(actor.hp<=0)continue
    const z=history?history.get(actor):actor
    if(dist2(z.p,aim.p)>(depth+1.9)**2)continue
    const x=z.p[0]-aim.p[0],dz=z.p[1]-aim.p[1]
    const side=Math.abs(x*v-dz*u)
    if(side>(wide?2.42:1.68)||precise&&!g.space.get(z.p))continue
    const y=z.ragdoll?.origin.y??z.floorY??g.space.height(z.p)
    const h=y+1.12*z.scale-aim.y,mid=x*ax+dz*az+h*ay
    if(mid< -1.6||mid>depth+2)continue
    if(side<1.68){
      const {d,part,assist}=regionHit(z,aim,y,g.horde.contacts.palette,precise,false,minimum)
      if(part&&d<=depth){
        const contact=pointOnRay(aim,d)
        hits.push({z:actor,contact,d,part,score:d*.031+(assist?1.51:0)})
        continue
      }
    }
    // Keep the original forgiving centre aim for a miss on a whole figure.
    // A gap where a limb used to be, or air over a crawler, must stay clear.
    const distance=mid-(boom??0)
    if(precise||z.missing||z.ragdoll||!wide&&distance<12||distance<.12||mid>depth+.34)continue
    const radius=wide?.49+Math.min(1.92,distance*style.fan):
      assistScale*(.49+Math.min(.66,distance*(g.focus?.018:.033)))
    const up=h*flat-(x*u+dz*v)*ay
    const error=(side*side+Math.max(0,Math.abs(up)-.58*flat)**2)/radius**2
    if(error>1)continue
    const contact={p:z.p.slice(),y:aim.y+h+clamp(flat?-up/flat:0,-.52,.47)}
    hits.push({z:actor,contact,d:mid,part:trunk,score:2+error+mid*.031,outer:true})
  }
}
function chooseLoss(z,shot,distance,blast,damage){
  if(blast){
    if(damage<Math.max(z.hp,86))return 0
    const r=random(hash(z.id,Math.round(damage)))
    const order=[...limbs,head].filter(bit=>!(bit&z.missing))
    if(!order.length||r()<.14)return 0
    const a=r.pick(order)
    if(damage<137||order.length===1)return a
    return a|r.pick(order.filter(v=>v!==a))
  }
  if(!shot||shot.part===trunk)return 0
  const strong=distance<handling[shot.id]?.injury
  return strong?shot.part&~z.missing:0
}
export function applyInjury(g,z,damage,shot,blast){
  const distance=Math.sqrt(dist2(g.p,z.p))
  let lost=chooseLoss(z,shot,distance,blast,damage)
  // Keep the normal limb wounds and the existing HP scale on disk and
  // on the wire. All damage, including prediction, passes through here.
  let power=damage
  if(!blast&&(lost&(arms|legs)))power=lost&legs?14:11
  if(heavyInfected(z.attire)){
    power/=5
    // Repeated fifths can leave a fraction of a trillionth of an HP.
    if(Math.abs(power-z.hp)<1e-9)power=z.hp
    // A helmet stops the instant kill. Keep the normal headshot bonus
    // and tumble, but never leave a living actor without a head.
    if(power<z.hp&&(blast||lost&head))lost=0
  }else if(lost&head)power=Math.max(power,z.hp)
  if(lost)z.missing=(z.missing||0)|lost
  const knock=!blast&&shot&&(distance<handling[shot.id]?.tumble||lost&legs)
  return {power,lost,knock}
}
export function rememberImpact(g,z,hit,shot,from,blast,melee){
  const list=g.effects.impacts
  // Both the wound spray and the contact spark start where the hand or
  // tool landed. Vehicle and relayed blows only carry a boolean.
  const contact=shot?.contact??melee?.point
  const yaw=facing(z.yaw),aim=unit(sub(z.p,from))
  const down=z.hp<=0,d=z.ragdoll
  const y=d?.origin.y??z.floorY??g.space.height(z.p)
  const event={
    id:z.id,at:g.time,p:contact?.p.slice()||add(z.p,yaw,.09),
    y:contact?.y??y+(crawling(z)?.37:1.1)*z.scale,
    base:y,dir:aim,loss:hit.lost,down,model:z.model,scale:z.scale,outfit:z.outfit,attire:z.attire,
    seed:hash(z.id,Math.round(g.time*1000)),power:blast?1.3:hit.knock?1:melee?.48:.65
  }
  if(hit.lost&15){
    const frame=g.horde.contacts.palette?.freeze?.(z)
    if(frame)event.segment={frame,p:z.p.slice(),yaw:z.yaw}
  }
  if(list.length>=64)list.shift()
  list.push(event)
  if(g.serverReplica){
    event.down=hit.power>=z.hp
    z.predictedReaction={at:g.time,pause:.022,length:.32,side:event.seed&1?.5:-.5,
      down:event.down,serial:shot?.serial}
    return
  }
  if(hit.knock){
    const side=dot([yaw[1],-yaw[0]],aim)
    const sign=Math.abs(side)>.15?Math.sign(side):event.seed&1?1:-1
    if(d){
      d.gettingUp=null;d.sleeping=false;d.quiet=0
      d.movingFor=d.age+.69
      for(const v of d.velocity){v.x+=aim[0]*1.34;v.z+=aim[1]*1.34;v.y+=.77}
    }else g.horde.contacts.scatter(g,z,aim,handling[shot.id]?.fan?4.26:3.19,sign)
  }else if(shot?.contact&&!d&&!blast&&!melee){
    // Lean away from the actual side of impact. Reuse the same short
    // contact hold and collision sweep as a punch, without stopping input.
    const offset=sub(shot.contact.p,z.p)
    const side=clamp((offset[0]*yaw[1]-offset[1]*yaw[0])*4,-1,1)
    const upper=shot.part===head?1.27:shot.part&legs?.69:1
    z.reaction={at:g.time,pause:.022*upper,length:z.stagger,
      side:Math.abs(side)>.12?side:event.seed&1?.38:-.38,push:.61*z.stagger*upper}
  }
}
