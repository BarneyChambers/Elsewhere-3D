import {horizon,MINUTES_PER_SECOND} from './climate.js'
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

export function pursuitLimit(z,night){
  return night&&nightRunner(z)?RUN_SPEED*1.08+(z.pursuit-RUN_SPEED*.84)*2/3:z.pursuit
}
