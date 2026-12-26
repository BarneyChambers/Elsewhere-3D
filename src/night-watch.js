import {horizon,MINUTES_PER_SECOND} from './climate.js'
import {dist2} from './geo.js'
import {RUN_SPEED} from './pace.js'

export const NIGHT_POPULATION=10
export const NIGHT_AGGRESSION=2.5

// The local sun is the authority for both the countdown and the simulation.
// This cache has no clock of its own. Loading, travel, resting, changing
// latitude and a server correction can all move across either boundary.
const watches=new WeakMap()
export function nightWatch(g){
  if(g.mode!=='survival'||g.rules?.population===0)return null
  const {clock,seedInt:seed}=g,south=g.p[1]
  const old=watches.get(g)
  if(old&&old.seed===seed&&old.south===south&&clock>=old.start&&clock<old.end)return old
  const day=Math.floor(clock/1440),morning=clock-day*1440<720
  const crossing=horizon(seed,day,south,!morning)
  const before=clock<crossing,night=morning===before
  const evening=night&&morning?day-1:day
  const start=before?horizon(seed,evening,south,night):crossing
  const end=before?crossing:horizon(seed,night?day+1:day,south,!night)
  const watch={seed,south,night,evening,start,end}
  watches.set(g,watch)
  return watch
}

export function watchSeconds(g,watch){
  return Math.max(1,Math.ceil((watch.end-g.clock)/MINUTES_PER_SECOND-1e-9))
}

// The fastest 16 of the 80 permanent pursuit rolls become runners. Using
// the separate pursuit stream matters here. The body roll overlaps the
// roll that admits occupants at some addresses, biasing whole streets.
export function nightRunner(z){
  return z.pursuit>=RUN_SPEED*.84
}

// Count ground covered in a fast run. A blocked doorway or a long
// investigation cannot spend the burst. Breaking away and slowing to
// a walk gives the runner time to recover before the next encounter.
const fullSprint=80
export const nightSprintDistance=140
export function pursuitLimit(z,night){
  if(!night||!nightRunner(z)||z.runMetres>=nightSprintDistance)return z.pursuit
  const peak=RUN_SPEED*1.08+(z.pursuit-RUN_SPEED*.84)*2/3
  if(!z.runMetres||z.runMetres<=fullSprint)return peak
  const t=(z.runMetres-fullSprint)/(nightSprintDistance-fullSprint)
  return peak+(z.pursuit-peak)*t*t*(3-2*t)
}

// Rest and supply planning inspect the same broken panes, including a
// ground floor below the room the survivor is currently standing in.
export function openWindows(g,home){
  let count=0
  for(const id in g.brokenPanes){
    if(g.brokenPanes[id]&&id.startsWith(home+'@')&&id.split('/').at(-2)==='0'&&!g.space.patches.has(id))count++
  }
  return count
}

// Sleeping advances time without simulating movement. In an active
// district that shortcut is only safe behind a closed exterior. A remote
// campsite with no nearby infected can still be a quiet place to rest.
export function nightRestWarning(g,watch){
  if(!watch?.night||g.benchmark||g.space.metro?.(g.p,g.y))return ''
  if(!g.enemies.some(z=>z.hp>0&&!z.metro&&dist2(z.p,g.p)<=48**2))return ''
  if(!g.room)return 'Infected nearby · Get indoors to rest'
  const home=g.room.stairs?.id||g.room.id
  if(g.space.open.has(home)&&!g.space.blocked.has(home))return 'Close the front door before sleeping'
  if(openWindows(g,home))return 'Board up the broken ground-floor window before sleeping'
  return ''
}
