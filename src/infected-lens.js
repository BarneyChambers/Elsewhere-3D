import {capsuleDepth,pointOnRay} from './actor-ray.js'
import {regionHit} from './infected-hit.js'
import {arms,head,trunk} from './injury.js'
import {humansInView} from './raider-hit.js'
import {dist2} from './geo.js'
import {metroVolume} from './underworld-space.js'
import {isWearable} from './infected-gear.js'
import {costumeFor} from './wardrobe/costume-loot.js'
import {outfits} from './professions.js'
import {knownOccupation,sightingRange} from './infected-notes.js'

function inFront(a,aim,d){
  if(!a?.p||a.health<=0||a.dead)return false
  const x=a.p[0]-aim.p[0],z=a.p[1]-aim.p[1],y=a.y-aim.y
  return capsuleDepth(aim.axis,[x,y+.25,z],[x,y+(a.crouch?.99:1.52),z],.24)<d
}

// Only the first body under the crosshair pays for a terrain and cover
// check. Match the displayed sector, deck, smoke and unpatched windows.
function clear(g,aim,d){
  const {space}=g,{p,y,axis}=aim,end=pointOnRay(aim,d)
  if(g.effects.obscured(p,end.p,g.y)||space.project(p,y,end.p,end.y,.018,true)<1)return false
  if(inFront(g.partner,aim,d)||inFront(g.peer,aim,d)||inFront(g.coopWorld?.peer,aim,d))return false
  const people=[]
  humansInView(g,aim,d,d,people)
  if(people.length)return false
  for(let t=.46;t<d;t+=.54){
    const q=[p[0]+axis[0]*t,p[1]+axis[2]*t],h=y+axis[1]*t
    const tile=space.get(q)
    if(!tile)return false
    const floor=space.metroSectors.size?metroVolume(tile,q,h)?.y:undefined
    if((floor??space.height(q))>h+.01)return false
  }
  return true
}

// Use precisely the camera and animated pose that supplied the last
// glasses frame. A dormant actor behind a wall or beyond the renderer's
// capacity must not acquire a label. No aim assist or simulation writes.
export function infectedInLens(g){
  if(!g.glasses||g.dead||g.flight||g.benchmark)return null
  const aim=g.aim,palette=g.horde?.contacts?.palette
  if(!palette?.figures?.length||!aim?.axis||!aim.p||!(aim.fov>0)||dist2(aim.p,g.p)>.04)return null
  const [ax,ay,az]=aim.axis
  // A uniform must occupy roughly a tenth of the view. Zooming in
  // extends recognition, within the clear part of the lowest detail band.
  const light=g.dark?(g.torch?34:24):g.weather==='Mist'||g.rain>.6?36:sightingRange
  const limit=Math.min(light,8/Math.tan(aim.fov*Math.PI/360))
  let nearest=null,part,d=limit
  for(const figure of palette.figures){
    const {z,y,inside,slot}=figure
    if(!inside||slot<0)continue
    const x=z.p[0]-aim.p[0],v=z.p[1]-aim.p[1],h=y+.94*z.scale-aim.y
    const mid=x*ax+v*az+h*ay
    if(mid< -1.7||mid>d+1.7||Math.abs(x*az-v*ax)>1.65||Math.abs(h-mid*ay)>1.75)continue
    const hit=regionHit(z,aim,y,palette,true)
    if(hit.d>=d)continue
    d=hit.d;part=hit.part;nearest=figure
  }
  const z=nearest?.z
  if(!z||d<.36||z.hp<=0||z.dropped||!knownOccupation(z.outfit)||!g.enemies.includes(z)||!g.space.get(z.p))return null
  // A runner's own forearm crosses the chest twice per stride. Keep the
  // reading only if the centre ray continues through that same body and
  // the full path is clear. A lone hand around a corner cannot identify it.
  if(part&arms)d=regionHit(z,aim,nearest.y,palette,true,true).d
  else if(!(part&(head|trunk)))return null
  if(d>limit||!clear(g,aim,d))return null
  const preset=z.attire&1023,gear=isWearable(z.gear)&&!costumeFor(preset)?z.gear:null
  return {job:z.outfit,label:outfits[z.outfit].role,range:Math.round(d),preset,gear}
}
