import assert from 'node:assert/strict'
import {Game} from '../src/game.js'
import {add,sub,unit} from '../src/geo.js'
import {action,menuAction} from '../src/server-actions.js'
import {command,contact,height} from '../src/letterbox/play.js'
import {currentSheet} from '../src/letterbox/sites.js'
import {aimAt,flat} from './fixture.mjs'

export const wire=v=>JSON.parse(JSON.stringify(v))
export const order=(g,step,k)=>menuAction('letterbox',command(g,step,k))
export function field(saved,mode='explore'){
  const p=saved?.p||[0,0]
  const g=new Game({seed:'Unit',town:'Field',p,centre:[0,0],yaw:0},{mode,nonce:45,saved})
  for(let i=0;i<9;i++){
    const d=flat(2*i,0)
    d.env={name:'Pine field '+(i+1),biome:['forest','steppe','alpine','grass'][i%4],temperature:.51}
    g.integrate(d)
  }
  g.readyAtSpawn(!!saved)
  assert.ok(g.ready)
  return g
}
export function start(g,i=0){
  g.p=[256*i,0];g.y=0;g.updateContext()
  const {sheet,reason}=currentSheet(g)
  assert.ok(sheet,reason)
  assert.ok(action(g,order(g,'start',sheet.key)))
  return g.trailBoxes.job
}
export function face(g,k){
  const job=g.trailBoxes.job,stop=job?.[k]||g.trailBoxes.pages[k]?.tin
  const origin=job?.origin||g.trailBoxes.pages[k]?.origin
  g.p=add(stop.p,unit(sub(origin.p,stop.p)),1.48)
  g.y=stop.y
  aimAt(g,stop.p,height(stop,k))
  assert.ok(contact(g,String(k)))
  return stop
}
export function submit(g,step,k){
  face(g,k)
  assert.equal(action(g,order(g,step,k)),true,step+'/'+k)
}
export function complete(g,i,k='red',choice='leave'){
  start(g,i)
  submit(g,'read',k)
  submit(g,choice,'tin')
}
