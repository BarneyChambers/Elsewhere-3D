import {add,clamp,dist2,facing,TAU} from './geo.js'
import {makeAnimal} from './habitats.js'
import {capsuleDepth,pointOnRay} from './actor-ray.js'

// The herd is deterministic by pasture and day. Injuries outlive changes
// of sector and the night cycle. A new day's herd gets its own IDs.
export const cattleHealth=110
export function cowDepth(a,aim){
  const [fx,fz]=facing(a.yaw),s=a.size
  // Positive model X points to the animal's left.
  const x=a.p[0]-aim.p[0],y=a.y-aim.y,z=a.p[1]-aim.p[1]
  const q=(l,h,f)=>[x+(fz*l+fx*f)*s,y+h*s,z+(fz*f-fx*l)*s]
  let d=Infinity
  const body=(a,b,r)=>{d=Math.min(d,capsuleDepth(aim.axis,a,b,r*s))}
  body(q(0,1.12,-.61),q(0,1.12,.55),.373)
  body(q(0,.93,-.6),q(0,.97,.55),.31)
  const graze=(a.action==='graze'?1-a.blend:0)+(a.last==='graze'?a.blend:0)
  const look=a.action==='idle'?Math.max(0,-Math.cos(a.phase*TAU/6.03-.52))*.24:0
  const jaw=q(look,1.15-.89*graze,1.21-.22*graze)
  body(q(0,1.19,.62),jaw,.237)
  body(jaw,q(look,1-.91*graze,1.35-.32*graze),.154)
  const moving=a.action==='walk'||a.action==='trot'
  const beat=a.phase*TAU/(a.action==='walk'?1.3:.867)
  for(const side of [-1,1])for(const end of [-1,1]){
    const stride=moving?-.39*side*end*Math.cos(beat+(a.action==='walk'?1.19:0)):0
    const hip=.61*end,knee=hip+stride*.48+(end===1?.01:-.13)
    const hoof=(end===1?.71+graze*.06:-.63)+stride
    const mid=q(.2*side,.42,knee)
    body(q(.2*side,.85,hip),mid,.119)
    body(mid,q(.21*side,.073,hoof),.084)
  }
  return d
}
export function cattleInView(g,aim,self,depth,canReach,hits){
  for(const animal of g.wildlife?.animals||[]){
    if(animal.kind!=='dairy-cow'||animal.down||dist2(aim.p,animal.p)>(depth+2)**2)continue
    const d=cowDepth(animal,aim)
    if(d<.1||d>depth)continue
    const contact=pointOnRay(aim,d)
    if(!canReach(self,contact)||!canReach(aim,contact))continue
    hits.push({animal,contact,d,score:d*.031})
  }
}
function collapse(g,a,side,age){
  const f=facing(a.yaw),s=a.size*.68
  const slope=(g.space.height(add(a.p,f,s))-g.space.height(add(a.p,f,-s)))/(2*s)
  a.pitch=Number.isFinite(slope)?clamp(Math.atan(slope),-.38,.38):0
  a.down=true;a.feeding=false;a.stay=a.alert=a.gait=a.speed=a.bank=0
  a.last=a.action;a.previous=a.phase;a.blend=age?0:1
  a.action=side>0?'fallLeft':'fallRight'
  a.phase=age
}
export function fallCow(g,a,from){
  const [fx,fz]=facing(a.yaw)
  const side=(from[0]-a.p[0])*fz-(from[1]-a.p[1])*fx>=0?1:-1
  collapse(g,a,side,0)
  const f=g.addDrop(a.p,'carcass','cow/'+a.id,{steak:2},a.y)
  f.name='Fallen dairy cow'
  f.cow={id:a.id,yaw:a.yaw,side}
  g.stats.cattle=(g.stats.cattle||0)+1
  g.message('Dairy cow down',1.4)
  g.onSave()
}
export function restoreCattle(g,animals,limit){
  // Stock and expiry use the same records as other world drops. A looted
  // animal can stay in sight, but can never be collected twice.
  for(const d of g.drops){
    const cow=d.cow
    if(d.kind!=='carcass'||!cow||!Number.isInteger(cow.id)||!Number.isFinite(cow.yaw)||
      dist2(d.p,g.p)>189**2||!g.space.get(d.p)||animals.some(a=>a.id===cow.id))continue
    if(animals.length>=limit)break
    const a=makeAnimal('dairy-cow',d.p.slice(),g.space.height(d.p),cow.id)
    a.yaw=cow.yaw
    collapse(g,a,cow.side,2)
    animals.push(a)
  }
}
