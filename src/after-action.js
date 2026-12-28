import {MINUTES_PER_SECOND} from './climate.js'
import {dist,heading,sub,turn} from './geo.js'
import {incomingHit} from './incoming-hit.js'
import {markInjury} from './human/persistence.js'

// The view and the attacker may both turn or move before the fall ends.
// Keep a few scalar observations, never actors, map coordinates or input.
// They expire on reload and cannot change the next draw or checkpoint.
const recent=new WeakMap()
const contacts={'Infected attack':'bite','Raider gunfire':'shot','Caught in the fire':'fire',
  'Caught in an explosion':'blast','Aircraft impact':'air'}

export function hurtSurvivor(g,damage,cause,p,source,contact=contacts[cause]){
  const before=g.health
  if(!(before>0&&damage>0))return
  g.health=Math.max(0,before-damage)
  if(g.benchmark||g.serverReplica)return
  if(g.human)markInjury(g,before-g.health)
  if(!g.health)g.deathCause||=cause
  const hit={cause,source,before,after:g.health,at:g.time,clock:g.clock}
  incomingHit(g,contact,p,before-g.health)
  if(g.mode==='horde'){
    const r=g.round
    hit.round=r?.number
    // Explosions can land between crowd ticks. Retain only the time of
    // first damage, even if the player heals, travels or reloads.
    if(r?.series?.timing&&!r.cleared)r.series.timing.hit??=g.time-r.start
  }
  if(p&&g.p){
    hit.range=dist(p,g.p)
    if(hit.range>.1&&Number.isFinite(g.camYaw))hit.angle=turn(g.camYaw,heading(sub(p,g.p)))
  }
  const list=recent.get(g)||[]
  list.push(hit)
  if(list.length>5)list.shift()
  recent.set(g,list)
}

// A long sleep or rail journey advances the world clock without advancing
// the action clock. Neither should make an old wound look like a new hit.
export function recentHits(g){
  return (recent.get(g)||[]).filter(h=>(h.round===undefined||h.round===g.round.number)&&
    g.deathTime>=h.at&&g.deathTime-h.at<=30&&
    g.clock>=h.clock&&g.clock-h.clock<=30*MINUTES_PER_SECOND+.01)
}

export function localEndStatus(g){
  if(g.slotEnd==='pending')return 'Closing this local save and its recovery checkpoint…'
  if(g.slotEnd==='unconfirmed')return 'Run ended. The browser could not confirm removal of the local save and recovery checkpoint.'
  return 'Death ends this local save and its recovery checkpoint.'
}
