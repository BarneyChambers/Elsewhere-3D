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

// Swift bodies already have a distinct pace roll (3.87–4.75 m/s, versus
// 2.18–3.53). Use that roll to keep runners recognisable across saves and
// hosts. Never write the night sprint back into the permanent pursuit roll.
export function nightRunner(z){
  return z.pace>=3.87
}

export function pursuitLimit(z,night){
  return night&&nightRunner(z)?RUN_SPEED*(1.08+.1*Math.min(1,(z.pace-3.87)/.88)):z.pursuit
}
