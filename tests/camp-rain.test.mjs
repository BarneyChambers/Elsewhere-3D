import test from 'node:test'
import assert from 'node:assert/strict'
import {flat,world} from './fixture.mjs'
import {SIZE} from '../src/geo.js'
import {forecast,seedClimate,setWeather} from '../src/climate.js'
import {gardenHint} from '../src/camp/garden.js'
import {campPanel} from '../src/camp/panel.js'
import {nextBottle} from '../src/camp/rain.js'
import {campTag} from '../src/camp/state.js'
import {campRequest,moveCamp,planCamp} from '../src/camp-plan.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {makeFrame,applyFrame} from '../src/server-frame.js'

const wet={temperature:.65,moisture:.91,biome:'woodland'}
const desert={temperature:.75,moisture:.05,biome:'dunes'}
const glacier={temperature:.12,moisture:.94,biome:'ice'}
const near=(a,b)=>assert(Math.abs(a-b)<1e-8,a+' vs '+b)
const wire=value=>JSON.parse(JSON.stringify(value))
const saved=g=>validateSurvivor(wire(g.snapshot()))
const desk=g=>campPanel({data:{campView:'bench'}},g)
function ground(site,index=0){
  const d=flat(index)
  d.env=site
  return d
}
function camp(site,mode='survival'){
  const g=world({testKit:false,mode},ground(site))
  g.readyAtSpawn()
  g.p=[0,0];g.camYaw=0;g.clock=1080.25;g.y=0;g.enemies=[]
  g.bag={collector:1};g.equip={}
  seedClimate(g)
  assert(g.use('collector'))
  return g
}
function away(g,env){
  g.space.remove('0:0')
  g.integrate(ground(env,800))
  g.p=[800*SIZE,0]
  seedClimate(g)
  assert(!g.space.get(g.structures[0].p))
}

test('a barrel follows its own front across a dry journey, an unloaded camp and a portable save',()=>{
  const home=camp(wet),traveller=camp(wet),[barrel]=home.structures
  const before=saved(home)
  const wait=nextBottle(home,barrel)
  assert(wait>60&&wait<120)
  assert.match(desk(home),/Next bottle in about/)
  assert.deepEqual(saved(home),before)
  away(traveller,desert)
  assert(traveller.advance(84.625,'travel'))
  assert.equal(traveller.rain,0)
  const h=world({saved:saved(traveller)},ground(desert,800))
  assert(h.advance(wait-84.625-.01))
  assert(h.structures[0].litres<1)
  assert(h.advance(.02))
  assert(h.structures[0].litres>1)
  assert(home.advance(wait+.01))
  near(h.structures[0].litres,barrel.litres)
  const end=1410.25
  for(let t=home.clock;t<end;t+=.25)home.advance(Math.min(.25,end-t))
  assert(h.advance(end-h.clock))
  near(h.structures[0].litres,barrel.litres)
  assert(barrel.litres>5.9&&barrel.litres<6.2)
  assert.equal(h.rain,0)
})

test('snow and a dry biome earn no rain from a distant storm, including legacy upgrades',()=>{
  for(const site of [glacier,desert]){
    const g=camp(site)
    const old=saved(g)
    delete old.structures[0].catchment
    const loaded=world({saved:validateSurvivor(old)},ground(site))
    assert(loaded.advance(.1))
    assert.deepEqual(loaded.structures[0].catchment,g.structures[0].catchment)
    away(loaded,wet)
    assert(loaded.advance(180))
    assert(loaded.rain>.5)
    assert.equal(loaded.structures[0].litres,0)
    if(site===glacier)assert(forecast(g.seedInt,1200,g.p,glacier).snow>.7)
  }
})

test('an awning blocks rain at the rim, moving keeps the contents and resamples the site',()=>{
  const d=ground(wet)
  d.doors.push({id:'shop',p:[1.8,-3.7],out:[0,1],u:[1,0],y:0,w:1,
    awning:{p:[1.8,-1.5],y:3.1,depth:2.2,span:5,left:0,right:0}})
  const g=world({mode:'explore',testKit:false},d)
  g.bag={collector:1,empty:1}
  setWeather(g,{sky:'Rain',minute:1050})
  const plan=planCamp(g,'collector')
  assert.equal(plan.reason,'')
  assert.match(gardenHint(g,plan),/Under cover/)
  assert(g.use('collector'))
  const [b]=g.structures
  b.litres=.73
  assert.equal(b.catchment,'covered')
  assert(g.advance(100))
  assert.equal(b.litres,.73)
  assert.match(desk(g),/Move the barrel/)
  g.useBuild(b)
  assert.match(g.messages.at(-1).text,/under cover/)
  g.camYaw=Math.PI/2
  const move=planCamp(g,'collector',0,campTag(g,b))
  assert.equal(move.reason,'')
  assert(!gardenHint(g,move).includes('Under cover'))
  assert(moveCamp(g,campRequest(move)))
  const [out]=g.structures
  assert.equal(out.litres,.73)
  assert.notEqual(out.catchment,'covered')
  assert(g.advance(100))
  near(out.litres,.73+.81*100*.031)
  setWeather(g,{sky:'Snow'})
  assert(g.advance(100))
  near(out.litres,.73+.81*100*.031)
  assert.match(desk(g),/next 12 hours/)
})

test('a catchment survives a shared frame, respects ownership and rejects corrupt metadata',()=>{
  const g=camp(wet),other=camp(desert)
  const [barrel]=g.structures
  g.otherSimulation=new Set([barrel])
  assert(g.advance(120))
  assert.equal(barrel.litres,0)
  g.otherSimulation=null
  assert(g.advance(30))
  assert(barrel.litres>.5)
  assert(applyFrame(other,wire(makeFrame(g)),{}))
  assert.deepEqual(other.structures[0],barrel)
  for(const value of [null,'open',[],[1,2],[0,.9,'roof'],[.5,.4,'ice',1]]){
    const state=saved(g)
    state.structures[0].catchment=value
    assert.throws(()=>validateSurvivor(state),/barrel catchment/)
    const frame=wire(makeFrame(g))
    frame.structures[0].catchment=value
    assert.throws(()=>applyFrame(other,frame,{}),/Invalid actor/)
  }
})

test('a full shared structures channel still carries all 128 surveyed barrels',()=>{
  const g=camp(glacier),[barrel]=g.structures
  g.structures=Array.from({length:128},(_,i)=>({
    ...barrel,id:'camp/'+(1000+i),u:[Math.cos(i),Math.sin(i)],y:Math.cos(i/7),
    p:[(i%16)*3+Math.sin(i/2),Math.floor(i/16)*3+Math.cos(i/2)],
    litres:2.123456789012345,catchment:[.1234,.9456,'glacier']
  }))
  const frame=makeFrame(g)
  assert.equal(frame.structures?.length,128)
  assert(JSON.stringify(frame.structures).length<=44000)
})
