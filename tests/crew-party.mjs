import assert from 'node:assert/strict'
import {readWorldSave,saveWorld} from '../Elsewhere/src/saves.js'
import {World} from '../Elsewhere/src/world.js'
import {partnerRig,people,settle,speak} from '../src/company.js'
import {lockSeconds} from '../src/first-light-story.js'
import {tickFirstLight} from '../src/first-light.js'
import {Game} from '../src/game.js'
import {add,tile} from '../src/geo.js'
import {tickRound} from '../src/last-round.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {commitTravel} from '../src/travel-load.js'
import {standardRules} from '../src/world-rules.js'
import {flat} from './fixture.mjs'

export const seeds=['Hollow-18PWFT0','Halcyon','Briar-AFCQWT']
export const wire=v=>JSON.parse(JSON.stringify(v))
export const roles=Object.keys(people)
export const config={seed:seeds[0],nonce:93,mode:'survival'}
export const town='West <Field> & Pier'
export const platform={id:'platform/1',p:[16,12],y:1.29,type:'transit',name:'Whitstable'}
export const service={id:'Snow',line:'L3',ref:'M7',kind:'Rail',name:'Snow <Pier> & {stop}',minutes:4.25,metres:3141,p:[680,8]}

function load(g,saved=false,travel=false){
  const [i,j]=g.p.map(tile)
  for(let x=i-1;x<=i+1;x++)for(let z=j-1;z<=j+1;z++){
    const d=flat(x,z)
    if(!x&&!z){
      d.fixtures.push(structuredClone(platform))
      if(g.mode==='explore')d.doors.push({id:'house',name:'Amber Close',kind:'home',out:[0,1],u:[1,0],p:[0,-9],y:0})
    }
    g.integrate(d)
  }
  g.readyAtSpawn(saved,travel)
  return g
}
export function party(index=0,{mode='survival',saved,room,seat='host'}={}){
  const seed=seeds[index],outfit=roles.find(h=>partnerRig(seed,h)===roles[index])
  const g=new Game({seed,town:saved?.town||town,centre:[0,0],p:saved?.p||[0,0],yaw:0},
    {nonce:93,mode,outfit,saved,testKit:false,rules:{...standardRules,population:0}})
  room?.bind(seat,g)
  return load(g,!!saved)
}
export function beside(g,{p,y=0}){
  g.p=p.slice();g.y=y
  if(g.partner){
    g.partner.p=add(g.p,[1,0],1)
    g.partner.y=y;g.partner.stuck=0
  }
}
export function dawn(g){
  if(g.mode==='survival'){
    g.mission.phase=3
    beside(g,{p:add(g.mission.tower,[1,0],2)})
    g.activateRelay()
  }
  const a=g.partner
  beside(g,a.post)
  assert(speak(g,'join'))
  beside(g,a.home);settle(g)
  assert(speak(g,'round'))
  for(const s of a.round.sites){beside(g,s);tickRound(g,.1)}
  assert(speak(g,'transmit'))
  tickRound(g,31)
  assert.equal(a.round.ending,'radio')
  return g
}
export function tune(g,i){
  assert(speak(g,'lightRadio'+i))
  const j=g.partner.firstLight.job
  g.camYaw=j.bearing*Math.PI/4
  return j
}
export function breakfast(g){
  dawn(g)
  for(let i=0;i<3;i++){
    tune(g,i)
    tickFirstLight(g,lockSeconds(g.partner))
    assert.equal(g.partner.firstLight.stops.length,i+1)
  }
  return g
}
export async function reopen(g){
  const progress=validateSurvivor(structuredClone(g.snapshot()))
  const file=await saveWorld(new World(g.seed),{progress})
  const saved=validateSurvivor((await readWorldSave(file)).progress)
  const next=party(seeds.indexOf(g.seed),{mode:g.mode,saved})
  assert.deepEqual(next.partner?.passbook,g.partner?.passbook)
  assert.deepEqual(next.partner?.firstLight,g.partner?.firstLight)
  return next
}
export function travel(g,to=service,paid=true){
  const start={p:to.p.slice(),town:to.name,centre:to.p.slice(),yaw:0}
  const app={game:g,view:{reset(){}}}
  if(!commitTravel(app,paid?{to}:{q:{seed:g.seed}},{start}))return false
  load(g,false,true)
  return true
}
