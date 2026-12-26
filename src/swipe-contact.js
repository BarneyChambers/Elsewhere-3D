import {clamp,hash} from './geo.js'
import {infectedRig} from './infected-identity.js'
import {contact} from './infected-motion.js'

// Local metres measured on the four baked rigs. The two tints use the
// same skeleton. Each side has a head and palm at the contact key.
const point=(x,y,z)=>({x,y,z})
function path(chest,side,head,palm){
  const {x,y,z}=palm,low=side<0
  // Shoulder, elbow, wrist, palm. Precompute the three sparse keys
  // once per rig, outside the shot loop.
  return {
    head,
    wind:[point(side*.21,chest-.037,.01),point(side*.44,chest-.042,.016),
      point(side*.4,low?1.268:1.36,.185),point(side*.312,low?1.27:1.409,.336)],
    hit:[point(x+side*.109,y+.072,z-.65),point(x+side*.124,y-.027,z-.398),
      point(x+side*.061,y+.032,z-.154),palm],
    follow:[point(side*.14,chest-.09,.111),point(side*.21,chest-.337,.15),
      point(side*.096,.77,.346),point(side*.035,.653,.437)]
  }
}
function build(hip,chest,face,leftHead,leftPalm,rightHead,rightPalm){
  return {hip,chest,face,reach:(leftPalm.z+rightPalm.z)*.5,
    left:path(chest,1,leftHead,leftPalm),right:path(chest,-1,rightHead,rightPalm)}
}
const builds=[
  build(.899,1.22,point(-.028,1.412,.205),point(-.129,1.301,.313),point(-.074,.951,.864),
    point(.142,1.282,.331),point(.023,.982,.88)),
  build(.871,1.138,point(-.049,1.347,.068),point(-.126,1.26,.163),point(-.079,.944,.746),
    point(.102,1.228,.2),point(-.005,.97,.719)),
  build(.817,1.163,point(-.005,1.362,.266),point(-.115,1.239,.379),point(-.079,.872,.886),
    point(.182,1.221,.383),point(.04,.927,.936)),
  build(.943,1.281,point(-.079,1.478,.144),point(-.166,1.384,.239),point(-.113,1.049,.907),
    point(.095,1.339,.297),point(-.024,1.069,.879))
]
export const contactBuild=z=>builds[infectedRig(z.model)]??builds[0]
export const armReach=(z,limit)=>z.missing?limit:Math.min(limit,.42+contactBuild(z).reach*z.scale)

// Only at the contact beat. Allow the width of the hand and survivor,
// but no hit behind the sweep if the target passed during wind-up.
// Injured actors have their own close ranges and attack clips.
export function swipeReaches(z,ground,target,limit){
  const dx=target.p[0]-z.p[0],dz=target.p[1]-z.p[1],d2=dx*dx+dz*dz
  const front=dx*Math.sin(z.yaw)-dz*Math.cos(z.yaw)
  if(front<0||front*front<.55**2*d2)return false
  // A 35 cm survivor radius and a 7 cm hand keep even the shortest
  // intact rig in contact at the 1.08 m approach stop on level ground.
  const reach=armReach(z,limit)
  const rise=target.swimming?0:Math.max(0,Math.abs(target.y-ground)-.22)
  if(d2+rise*rise>=reach*reach)return false
  if(z.missing)return true
  // A pure distance and cone test still clipped a shoulder over half
  // a metre to either side of the actual hand. Sweep a capsule down
  // the extended arm, allowing for the two palms crossing the chest.
  const across=Math.max(0,Math.abs(dx*Math.cos(z.yaw)+dz*Math.sin(z.yaw))-.075*z.scale)
  const past=Math.max(0,front-contactBuild(z).reach*z.scale)
  return across*across+past*past+rise*rise<.42**2
}

// Match motionTrack's initial reach bit, toggled once by chooseCue.
export const firstSwipe=z=>hash(z.id)&64?1:-1
const smooth=x=>clamp(x)**2*(3-2*clamp(x))

// Headless fallback for an intact attacker. Fit the same wind-up, reach,
// rake and recovery as swipePose, directly to the scratch hit capsules.
// No animation textures, live rig, or per-actor pose cache on the host.
export function fitSwipe(z,p){
  const {hip,chest,face,left,right}=contactBuild(z)
  const t=1-z.attack,side=z.swipe||firstSwipe(z),arc=side>0?left:right
  const drive=smooth((t-.224)/(contact-.224))
  const wind=smooth(t/.245)*(1-drive)
  const rake=smooth((t-contact)/.23)
  const hit=drive*(1-rake),follow=rake*(1-smooth((t-.712)/.288))
  const lean=hit+.52*follow
  p[0].set(side*(.021*wind-.039*lean),hip+.015*wind-.063*lean,-.088+.067*lean)
  p[1].set(face.x*.38+side*(.03*wind-.071*lean),chest+.025*wind-.092*lean,-.01-.03*wind+.12*lean)
  p[2].copy(face).lerp(arc.head,lean)
  p[2].x+=side*.061*wind
  p[2].y+=.049*wind
  p[2].z-=.065*wind

  const i=side>0?11:15,other=side>0?15:11
  const resting=1-wind-hit-follow
  // The leading palm crosses the chest at contact. Keep the other
  // arm on its own side rather than mirroring a second attacking hand.
  for(let j=0;j<4;j++)p[i+j].multiplyScalar(resting).addScaledVector(arc.wind[j],wind)
    .addScaledVector(arc.hit[j],hit).addScaledVector(arc.follow[j],follow)
  p[other+2].x-=side*.08*lean
  p[other+3].x-=side*.124*lean
  p[other+3].z-=.215*lean
}
