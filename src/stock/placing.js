import {dist,dist2,facing,add,lerp} from '../geo.js'
import {items} from '../items.js'
import {guns} from '../field-kit.js'
import {blades} from '../melee-kit.js'
import {garments} from '../wardrobe/catalogue.js'
import {inventoryGear} from '../wardrobe/ratings.js'
import {onRoof,roofAt} from '../vehicle-surface.js'
import {withinReach} from '../vicinity.js'
import {looseId} from './loose.js'

// Allow for the diagonal of the whole object, even when it is turned.
// The wardrobe and item tests measure the finished meshes against these
// clearances. A dedicated room can place them without loading a renderer.
const clothing={
  backpack:.42,shoulderBag:.17,trousers:.57,coat:.6,suit:.55,dress:.6,costume:.67,
  headwear:.32,helmet:.32,eyewear:.16,watch:.12,jewellery:.16,gloves:.35,footwear:.42,
  neckwear:.26,shorts:.36,holster:.18,radio:.18,pouches:.18,respirator:.23,faceCovering:.24
}
const firearm={
  pistol:.21,machinepistol:.21,revolver:.21,pdw:.32,smg:.38,carbine:.47,bullpup:.46,
  pump:.54,lever:.52,double:.46,launcher:.59,assault:.6
}
const blade={stab:.27,cut:.38,fist:.12,stun:.35,chain:.43,bash:.46,saw:.54,chop:.61}
export function dropRadius(id){
  if(!Object.hasOwn(items,id))return .31
  const it=items[id],cut=inventoryGear[id]
  if(id==='found_sashimono')return .74
  if(cut)return clothing[garments[cut].slot]??.5
  if(it.costume)return .28
  if(it.slot==='gun')return firearm[guns[id]?.family]??.74
  if(it.slot==='blade')return blade[blades[id]?.family]??.74
  if(it.group==='Provisions')return .15
  if(it.group==='Care'||it.throwable)return .2
  if(it.group==='Camp'||id==='spare')return .51
  if(it.group==='Finds'||it.group==='Salvage')return .24
  return .27
}

// Prefer the visible floor in front of the camera. Fill the sides and
// rear only after checking the whole forward arc, including its far edge.
// A final short reach helps in narrow rooms and between parked cars.
function* candidates(p,heading,r){
  const near=Math.max(.78,.41+r)
  for(const [start,end] of [[0,4],[5,7],[8,12]]){
    for(const d of [1.77,2.48,1.14,near]){
      if(d<near)continue
      for(let j=start;j<=end;j++){
        const a=j*Math.PI/12
        yield add(p,facing(heading+a),d)
        if(j&&j<12)yield add(p,facing(heading-a),d)
      }
    }
  }
}

function safeHeight(g,p,deck,room,ref){
  const s=g.space
  if(!s.get(p))return
  if(deck){
    const surface=roofAt(s,deck,p)
    if(onRoof(surface))return surface.y
  }else if(s.room(p,ref)===room&&!s.water(p,ref)){
    return s.ground(p,ref)
  }
}

const edges=[[1,0],[-1,0],[0,1],[0,-1]]
function fits(g,p,r,deck,room){
  const s=g.space,h=safeHeight(g,p,deck,room,g.y)
  if(!Number.isFinite(h)||Math.abs(h-g.y)>.21||s.solid(p,h,r,.69,g.support))return false
  if(!withinReach(g,{p,y:h+.12,support:g.support},room))return false
  // A hand-level ray alone could place things through a closed counter,
  // a railing or across a stairwell. Also check the low path and edges.
  if(s.cast(g.p,g.y+.21,p,h+.21,.045,g.support)<.999)return false
  const steps=Math.ceil(dist(g.p,p)/.24)
  for(let i=1;i<steps;i++){
    const t=i/steps,ref=g.y+(h-g.y)*t
    const crossing=safeHeight(g,lerp(g.p,p,t),deck,room,ref)
    if(!Number.isFinite(crossing)||Math.abs(crossing-ref)>.14)return false
  }
  for(const dir of edges){
    const y=safeHeight(g,add(p,dir,r),deck,room,h)
    if(!Number.isFinite(y)||Math.abs(y-h)>.07)return false
  }
  return true
}

// Manual drops alone choose a position. Kills, authored containers,
// recovery from a save and deliveries already have exact coordinates.
export function dropPoint(g,id){
  if(g.driving||g.flight||g.board||g.dead||g.air||g.vault||g.descent||g.swimming)return g.p
  const r=dropRadius(id),room=g.space.room(g.p,g.y)
  const deck=g.support&&g.space.decks.get(g.support)
  if(g.support&&!deck)return g.p
  const occupied=[]
  for(const f of g.drops){
    if(Math.abs(f.y-g.y)>1||dist2(g.p,f.p)>4.2**2)continue
    const size=dropRadius(looseId(g,f))
    occupied.push([f.p,(size+r+.04)**2])
  }
  for(const p of candidates(g.p,g.camYaw??g.yaw,r)){
    if(occupied.some(([q,d])=>dist2(p,q)<d))continue
    if(fits(g,p,r,deck,room))return p
  }
  // A cramped room or a narrow roof should still allow the player to
  // free a slot at their feet. Never move an older stack to make room.
  return g.p
}
