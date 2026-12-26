// Opt-in supply comparison. No renderer, slot, network, travel skips,
// dropped-in provisions or commands that directly change the survivor.
import {parseArgs} from 'node:util'
import {journeys} from '../src/world-rules.js'
import {starts,terrain} from './supply/ground.mjs'
import {recorder} from './supply/record.mjs'
import {route} from './supply/route.mjs'

const strategies=['home','walk']
const optional=['yard','survey','move','sort','ladder','contour','rack']
const help=[
  'node tools/supply-trial.mjs [options]',
  '  --days N           Days per run (default 7)',
  '  --start LIST       Comma-separated, default all · '+starts.join(', '),
  '  --route LIST       Comma-separated, default both · home, walk',
  '  --journey NAME     '+Object.keys(journeys).join(' | '),
  '  --skip LIST        Decline any of '+optional.join(', '),
  '  --json             Emit one campaign per line, including daily counts',
  '  --detail           Include pack contents and successful actions in JSON'
].join('\n')

function list(value,allowed){
  if(value===undefined)return allowed.slice()
  const selected=value.split(',').map(name=>name.trim())
  for(const name of selected)if(!allowed.includes(name))throw Error('Choose from '+allowed.join(', '))
  return [...new Set(selected)]
}
export function readOptions(args){
  const word={type:'string'},flag={type:'boolean'}
  const {values:v}=parseArgs({args,options:{
    days:word,start:word,route:word,journey:word,skip:word,json:flag,detail:flag,help:flag
  }})
  if(v.help)return {help}
  const days=Number(v.days??7),journey=v.journey??'Cross country'
  if(!Number.isSafeInteger(days)||days<1)throw Error('Days must be a positive integer')
  if(!Object.hasOwn(journeys,journey))throw Error('Unknown journey '+journey)
  return {days,journey,starts:list(v.start,starts),routes:list(v.route,strategies),
    skip:v.skip===undefined?[]:list(v.skip,optional),json:!!(v.json||v.detail),detail:!!v.detail}
}

function work(g,r,ledger,moving){
  if(moving){
    if(r.structure('bedroll'))r.tend('bedroll',true)
    if(r.structure('fire')?.until<=g.clock)r.tend('fire',true)
    return r.travel()
  }
  const nearby=r.findPost()
  ledger.here??=g.p.slice()
  const success=nearby&&r.stores()
  if(!g.dead)r.back(ledger.here)
  return success
}

function campaign(options,name,strategy,world){
  let g=world.load()
  const start=g.p.slice(),clock=g.clock,moving=strategy==='walk'
  const result=recorder(start,options.detail)
  const ledger={dir:name==='ponor'?4.57:1.38,tally:result.tally,skip:new Set(options.skip)}
  const checks=new Set([1,3,7,14,21,options.days]),resumed=[],days=[]
  for(let day=1;day<=options.days&&!g.dead;day++){
    ledger.action=result.begin(g)
    const r=route(g,world,ledger,moving)
    if(day>1)r.eat()
    const success=work(g,r,ledger,moving)
    if(!g.dead)r.supplies(day)
    if(!g.dead)r.night(clock+day*1440)
    days.push(result.finish(g,day,success))
    if(!g.dead&&checks.has(day)){
      g=world.reload(g)
      resumed.push(day)
    }
  }
  return {name,strategy,seed:world.seed,nonce:world.nonce,start,clock,
    target:options.days,journey:options.journey,skip:options.skip,resumed,days}
}

export function* trials(options){
  for(const name of options.starts){
    const world=terrain(name,journeys[options.journey])
    for(const strategy of options.routes)yield campaign(options,name,strategy,world)
  }
}

function report(result){
  const checkpoints=new Set([1,7,21,42,result.days.length])
  for(const row of result.days){
    if(!checkpoints.has(row.day))continue
    const {vitals:v,taken:t,outdoor:s,totals:c}=row
    console.log([result.name.padEnd(10),result.strategy,String(row.day).padStart(3),
      [v.health,v.food,v.water,v.warmth,v.energy].join('/'),(row.distance/1000).toFixed(2),
      row.handovers,row.stamps,c.spoiled||0,c.dried||0,t.units,t.food,t.water,s.care,s.supplies,s.fuel,row.donors,row.cause||''].join('\t'))
  }
}

if(import.meta.main){
  const options=readOptions(process.argv.slice(2))
  if(options.help)console.log(help)
  else{
    if(!options.json){
      console.log(options.journey+' · unopposed survival'+(options.skip.length?' · skip '+options.skip.join(', '):''))
      console.log('Start     \tPlan\tDay\tHP/Food/Water/Heat/Energy\tkm\tSlips\tStamps\tSpoiled\tDried\tTaken\tFood\tWater\tCare¹\tSupply¹\tFuel¹\tCars²')
      console.log('¹ Outside stock first seen within 60 m of a daily stop. Food and water are safe points taken.')
      console.log('² Distinct nearest petrol donors seen within 180 m. No fuel is moved.')
    }
    for(const result of trials(options)){
      if(options.json)console.log(JSON.stringify(result))
      else report(result)
    }
  }
}
