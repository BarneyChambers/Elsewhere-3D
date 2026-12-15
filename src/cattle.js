import {add,clamp,dist2,facing,TAU} from './geo.js'
import {makeAnimal,species} from './habitats.js'
import {capsuleDepth,pointOnRay} from './actor-ray.js'

// The herd is deterministic by pasture and day. Injuries outlive changes
// of sector and the night cycle. A new day's herd gets its own IDs.
export const cattleHealth=110,sheepHealth=60
export const livestockHealth=kind=>kind==='dairy-cow'?cattleHealth:kind==='sheep'?sheepHealth:0
// Solid body dimensions measured in the rigs' local frame. Exclude
// antler tips, wing tips and tails. Keep livestock targeting separate.
const body=(front,rear,width,height,kg,health,steak=0)=>({front,rear,width,height,kg,health,steak})
export const animalBody={
  'hooded-crow':body(.19,.15,.06,.25,.5,8),
  'mountain-hare':body(.23,.2,.1,.35,4,16,1),
  'red-fox':body(.45,.29,.1,.53,8,25),
  'roe-deer':body(.71,.4,.15,1.03,32,54,1),
  reindeer:body(.94,.58,.25,1.2,135,85,2),
  moose:body(1.74,1.01,.42,1.97,520,110,3),
  sheep:body(.68,.47,.25,.8,65,sheepHealth,1),
  pig:body(1,.69,.26,.74,145,78,2),
  'dairy-cow':body(1.43,.94,.35,1.49,590,cattleHealth,2),
  bat:body(.09,.04,.045,.04,.03,5)
}
export const cowDepth=(a,aim)=>herdDepth(a,aim,false)
export const sheepDepth=(a,aim)=>herdDepth(a,aim,true)
function herdDepth(a,aim,sheep){
  const [fx,fz]=facing(a.yaw),s=a.size
  // Positive model X points to the animal's left.
  const x=a.p[0]-aim.p[0],y=a.y-aim.y,z=a.p[1]-aim.p[1]
  const q=(l,h,f)=>[x+(fz*l+fx*f)*s,y+h*s,z+(fz*f-fx*l)*s]
  let d=Infinity
  const body=(a,b,r)=>{d=Math.min(d,capsuleDepth(aim.axis,a,b,r*s))}
  const graze=(a.action==='graze'?1-a.blend:0)+(a.last==='graze'?a.blend:0)
  const look=a.action==='idle'?Math.max(0,-Math.cos(a.phase*TAU/6.03-.52))*(sheep?.111:.24):0
  const moving=a.action==='walk'||a.action==='trot'
  if(sheep){
    // Follow the sheep's own fleece outline and quicker gait. The bent
    // neck leaves clear space where the raised muzzle would normally be.
    body(q(0,.555,-.276),q(0,.555,.19),.232)
    const neck=q(.2*look,.733-.41*graze,.458-.044*graze-.23*look)
    const jaw=q(look,.734-.588*graze+.38*look,.61-.117*graze-.47*look)
    body(q(0,.61,.256),neck,.126)
    body(neck,jaw,.101)
    body(jaw,q(look,.691-.61*graze,.648-.132*graze-.5*look),.059)
    const trot=a.action==='trot',beat=a.phase*TAU/(trot?.5:5/6)
    for(const side of [-1,1])for(const end of [-1,1]){
      const front=end===1
      const stride=moving?.218*side*(trot?-end*Math.cos(beat):front?Math.sin(beat-.41):Math.cos(beat)):0
      const mid=q(.092*side,front?.182:.237,(front?.227:-.372)+stride*.52)
      body(q(.104*side,.401,front?.258:-.289),mid,.059)
      body(mid,q(.09*side,.038,(front?.266+.02*graze:-.319)+stride),.033)
    }
    return d
  }
  body(q(0,1.12,-.61),q(0,1.12,.55),.373)
  body(q(0,.93,-.6),q(0,.97,.55),.31)
  const jaw=q(look,1.15-.89*graze,1.21-.22*graze)
  body(q(0,1.19,.62),jaw,.237)
  body(jaw,q(look,1-.91*graze,1.35-.32*graze),.154)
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
export function livestockInView(g,aim,self,depth,canReach,hits){
  for(const animal of g.wildlife?.animals||[]){
    if(!livestockHealth(animal.kind)||animal.down||dist2(aim.p,animal.p)>(depth+2)**2)continue
    const d=animal.kind==='sheep'?sheepDepth(animal,aim):cowDepth(animal,aim)
    if(d<.1||d>depth)continue
    const contact=pointOnRay(aim,d)
    if(!canReach(self,contact)||!canReach(aim,contact))continue
    hits.push({animal,contact,d,score:d*.031})
  }
}
function collapse(g,a,side,age){
  const f=facing(a.yaw),s=a.size*species[a.kind].radius
  const slope=(g.space.height(add(a.p,f,s))-g.space.height(add(a.p,f,-s)))/(2*s)
  a.pitch=Number.isFinite(slope)?clamp(Math.atan(slope),-.38,.38):0
  a.down=true;a.feeding=false;a.stay=a.alert=a.gait=a.speed=a.bank=0
  a.last=a.action;a.previous=a.phase;a.blend=age?0:1
  a.action=side>0?'fallLeft':'fallRight'
  a.phase=age
}
export function fallLivestock(g,a,from){
  const [fx,fz]=facing(a.yaw)
  const side=(from[0]-a.p[0])*fz-(from[1]-a.p[1])*fx>=0?1:-1
  collapse(g,a,side,0)
  const label=species[a.kind].label,steak=animalBody[a.kind].steak
  if(steak){
    const loot={steak}
    if(a.kind==='sheep'&&!g.livestock.ids[a.id])loot.thread=1
    const ref=a.kind==='dairy-cow'?'cow':a.kind
    const f=g.addDrop(a.p,'carcass',ref+'/'+a.id,loot,a.y)
    f.name='Fallen '+label.toLowerCase()
    f.animal={kind:a.kind,id:a.id,yaw:a.yaw,side}
  }
  const key=a.kind==='sheep'?'sheep':a.kind==='dairy-cow'?'cattle':a.kind==='pig'?'pigs':'wildlife'
  g.stats[key]=(g.stats[key]||0)+1
  g.message(label+' down',1.4)
  g.onSave()
}
export function restoreLivestock(g,animals,limit){
  // Stock and expiry use the same records as other world drops. A looted
  // animal can stay in sight, but can never be collected twice.
  for(const d of g.drops){
    const body=d.animal||d.cow // older saves only stored fallen dairy cows
    const kind=d.animal?.kind??'dairy-cow'
    if(d.kind!=='carcass'||!body||!animalBody[kind]?.steak||!Number.isInteger(body.id)||!Number.isFinite(body.yaw)||
      dist2(d.p,g.p)>189**2||!g.space.get(d.p)||animals.some(a=>a.id===body.id))continue
    if(animals.length>=limit)break
    const a=makeAnimal(kind,d.p.slice(),g.space.height(d.p),body.id)
    a.yaw=body.yaw
    collapse(g,a,body.side,2)
    animals.push(a)
  }
}
