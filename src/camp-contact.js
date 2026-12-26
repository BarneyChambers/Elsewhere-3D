import {isLamp} from './camp-light.js'
import {keyName} from './key-bindings.js'
import {dist2} from './geo.js'
import {rackLeft} from './camp/rack-time.js'

// All distances here are metres. A mat contacts feet, a barricade takes a
// chest-height blow and a fire needs an unobstructed path to the player.
// Only the target's own collider may be ignored, including a boarded leaf.
export function campContact(g,s,actor=g,effect='use'){
  if(!actor?.p||!s?.p)return false
  const mat=effect==='mat',blow=effect==='blow',heat=effect==='heat'
  const radius2=mat?1.7:blow?3.41:heat?25:2.75**2
  if(dist2(actor.p,s.p)>=radius2)return false
  if(actor===g&&(g.flight||g.pilot||g.helm||g.trainTrip||g.dead||g.driving||g.passenger||g.board))return false
  if(actor!==g&&(!(actor.hp>0)||actor.dead))return false
  if(!g.space.get(s.p)||!g.space.get(actor.p))return false
  // Street pursuers carry no floor override until they take a stair,
  // board a vehicle roof or enter a station. Use their own terrain.
  const y=actor===g?g.y:actor.floorY??actor.y??g.space.height(actor.p)
  const ground=s.y??g.space.ground(s.p,y)
  if(!Number.isFinite(y)||!Number.isFinite(ground)||Math.abs(y-ground)>(mat?.42:1.22))return false
  const door=s.door&&g.space.nearby(s.p,'doors',1).find(d=>d.id===s.door)
  const start=y+(mat?.16:blow?1:g.crouch?.88:1.17)
  const end=ground+(mat?.12:heat?.46:blow||s.door?1:Math.min(1,s.h??.5)*.8)
  return g.space.cast(actor.p,start,s.p,end,.022,door||s.id,false,false,s.door)>.995
}

export function packingReason(g,s){
  if(s.rack)return 'Empty the drying rack first'
  if(s.type==='stash'&&Object.keys(g.cache[s.id]||{}).length)return 'Empty the storage crate first'
  if(s.type==='fire'&&s.until>g.clock)return 'Wait for the fire to burn out before packing'
  if(s.type==='plot')return 'Garden plots stay in the ground'
  if(s.type==='bedroll'&&g.shelter?.some(site=>site.id===s.id))return 'This bedroll anchors a shelter and must stay here'
  if(s.type==='collector'&&s.litres>=1)return 'Bottle the remaining water before packing'
  return ''
}

export function campHint(g,s){
  if(isLamp(s.type)||['wall','board','snare'].includes(s.type))return ''
  if(s.type==='plot')return ' · Fixed plot'
  if(s.rack){
    const left=rackLeft(g,s)
    return ' · '+(left?s.until>g.clock?'Drying · '+Math.ceil(left)+' min':'Drying paused':'Collect at Camp workbench')
  }
  if(s.type==='fire')return s.until>g.clock?' · Pack when cold':' · '+keyName('ride')+' pack cold ring'
  if(s.type==='collector'&&s.litres>=1||s.type==='stash'&&Object.keys(g.cache[s.id]||{}).length)return ' · Empty to pack'
  if(s.type==='bedroll'&&g.shelter?.some(site=>site.id===s.id))return ' · Fixed shelter'
  return s.type==='collector'&&s.litres>0?' · '+keyName('ride')+' drain & pack':' · '+keyName('ride')+' pack'
}

export function triggerSnare(g,s){
  for(const z of g.enemies){
    if(z.slowUntil>g.time||!campContact(g,s,z,'mat'))continue
    z.slowUntil=g.time+4
    s.hp-=23
    // A mat that wore out on this creature cannot slow the rest of the wave.
    if(s.hp<=0){g.removeBuild(s,false,z.id);break}
  }
}
