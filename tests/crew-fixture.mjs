import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {Land} from '../src/tiles.js'
import {Game} from '../src/game.js'
import {SharedState} from '../src/shared-state.js'
import {choiceIntent} from '../src/interaction-choice.js'
import {action} from '../src/server-actions.js'
import {aimAt} from './fixture.mjs'

// The two-seat skiff at the end of a real Claymoor pier. Both parties
// load the generated sectors independently into their collision indexes.
export const settings={seed:'Halcyon',mode:'explore',nonce:17}
export const start={seed:settings.seed,town:'Claymoor',p:[333801.34334401507,33299.821618864305],
  centre:[333801,33299],yaw:1.4}
export const id='boat/cape/2/waterfront/pier1/2/144'
const sectors=new Map()
let land
export function tile(x,z){
  const key=x+':'+z
  land??=new Land(new World(start.seed))
  if(!sectors.has(key))sectors.set(key,land.generate(x,z,0,'coarse'))
  return structuredClone(sectors.get(key))
}
export function player(room,role='host',saved){
  const g=new Game(saved??start,{...settings,saved,testKit:false})
  room?.bind(role,g)
  for(const [x,z] of [[2608,260],[2608,259],[2607,260],[2607,259]])g.integrate(tile(x,z))
  g.readyAtSpawn(true)
  return g
}
export function crew(){
  const room=new SharedState(settings),pilot=player(room),rider=player(room,'guest')
  room.sync()
  return {room,pilot,rider,b:pilot.boats.get(id)}
}
export function board(g){
  const b=g.boats.get(id)
  aimAt(g,b.p,b.waterY+.44)
  assert.equal(g.prompt?.action,'helm')
  assert.equal(g.prompt.item.id,id)
  assert(action(g,{cmd:'interact',choice:choiceIntent(g)}))
}
export const key=(g,k,shift=false)=>action(g,{cmd:'key',k,shift})
