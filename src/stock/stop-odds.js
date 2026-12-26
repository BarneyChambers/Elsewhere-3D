import {cargoProductChance} from '../delivery.js'
import {newGrowth} from '../fieldwork.js'
import {recording,recordings} from '../recordings.js'
import {souvenirAt} from '../souvenirs.js'
import {yardFinds} from '../yard-finds.js'
import {stalls} from '../yard-stock.js'
import {implementsByUse,implementUse,issue,issueChances,ammunition,toolChance} from './equipment.js'
import {bonusChances,extraLuggage,extrasFor,uniformCase} from './extras.js'
import {fixtureStock} from './fixtures.js'
import {homeSafe,safePistols,safeRounds} from './home-safe.js'
import {militaryLine} from './military.js'
import {gatheringFor} from './gathering.js'
import {importChance,regionalGoods} from './regional-food.js'
import {combineChances,quantities,uniformChances} from './search-chances.js'
import {shelfProfile} from './shelf-profiles.js'
import {specialties,specialtyFor} from './specialties.js'
import {guaranteed,pools,serumChance,storageChance,storageDraw} from './supplies.js'
import {vehicleStock} from './transport.js'
import {acceptsClothes,ranges} from './workwear.js'

const certain=[0,1],absent=[1]
const single=p=>p?[1-p,p]:absent
const oneOf=(pool,id)=>pool&&pool.includes(id)?pool.filter(k=>k===id).length/pool.length:0
function exact(n){
  if(!n)return absent
  return n===1?certain:[...Array(n).fill(0),1]
}
function loose(pool,id,coins=false){
  const result=[0]
  for(const bundle of pool){
    const n=bundle.split(' ').filter(k=>k===id).length
    if(coins&&n)for(let i=1;i<=4;i++)result[i]=(result[i]||0)+1/(4*pool.length)
    else{
      while(result.length<=n)result.push(0)
      result[n]+=1/pool.length
    }
  }
  return result
}

// A patrol tool and an evidence tool compete for the same slot.
function equipment(f,id){
  if(f.fitting==='shelf'&&f.issue){
    if(f.issue==='rescue')return single(oneOf(implementsByUse.rescue,id))
    if(f.issue!=='police'&&f.issue!=='sporting')return absent
    if(id==='ammo'){
      const [lo,hi]=ammunition[f.issue]
      return Array(hi+1).fill(0).fill(1/(hi-lo+1),lo)
    }
    const gun=oneOf(issue[f.issue],id)
    if(gun)return single(gun)
    const {patrol,evidence,hunting}=issueChances
    return single(f.issue==='sporting'?hunting*oneOf(implementsByUse.hunting,id):
      patrol*((1-evidence)*oneOf(implementsByUse.patrol,id)+evidence*oneOf(implementsByUse.evidence,id)))
  }
  const kit=implementUse(f)
  return single(kit?toolChance(f)*oneOf(implementsByUse[kit],id):0)
}

const general=Object.fromEntries(Object.entries(pools).map(([kind,pool])=>{
  const {stock}=shelfProfile(pool)
  return [kind,{kind,stock,draws:[2,4]}]
}))

function extras(f,plan,region,pool,id,base){
  const add=(p,stack=false)=>{
    if(!p)return
    const more=stack?[1-p,p/4,p/4,p/4,p/4]:single(p)
    base=base===absent?more:combineChances(base,more)
  }
  if(!plan.transport){
    if(plan.storage)add(storageChance[pool?'clothes':f.kind]*oneOf(storageDraw,id))
    if(!pool&&id===guaranteed[f.kind])add(1)
    if(!pool&&f.kind==='medical'&&id==='serum')add(serumChance)
    if(plan.wild)add(bonusChances.wild*oneOf(plan.wild,id),id==='coins')
    if(plan.keeps)add(bonusChances.keeps*oneOf(plan.keeps,id))
    if(plan.products)add(oneOf(plan.products,id))
    else{
      const travel=plan.travel?plan.travelChance:0
      add(travel*oneOf(plan.travel,id)+(1-travel)*bonusChances.consignment*oneOf(plan.consignment,id))
    }
    if(plan.motor)add(plan.motorChance*oneOf(plan.motor,id))
    if(region){
      add(region.rate*oneOf(region.local,id))
      add(importChance*oneOf(region.imports,id))
    }
  }
  if(plan.recording&&recording(id))add(plan.recording/recordings.length)
  if(plan.cargo){
    const {shop,personal}=plan.cargo
    add(oneOf(personal,id))
    if(shop){
      add(oneOf(shop.stock,id))
      add((f.vehicle?1:cargoProductChance)*oneOf(shop.products,id))
    }
  }
  return base
}

// A route is an estimate. Use only a public description and the player's
// skill. Paired company shelves can share a product line and two lists of
// possibilities can overlap. Never present this score as a stock promise.
export function stopOdds(skill=0){
  const tables=new Map(),uniforms=new Map()
  function draw(table,id){
    if(!table)return absent
    if(!tables.has(table))tables.set(table,new Map())
    const rows=tables.get(table)
    if(!rows.has(id)){
      const row=quantities(table,id,skill)
      rows.set(id,row[0]===1?absent:row)
    }
    return rows.get(id)
  }
  return (f,regrown=false)=>{
    if(regrown){
      const stock=newGrowth(f)
      return id=>exact(stock[id])
    }
    if(homeSafe(f)){
      const [lo,hi]=safeRounds
      return id=>id==='ammo'?Array(hi+1).fill(0).fill(1/(hi-lo+1),lo):single(oneOf(safePistols,id))
    }
    if(f.pickup)return id=>exact(Number(id===f.pickup))
    if(f.stall)return id=>f.stall==='records'&&recording(id)?single(1/recordings.length):
      loose(stalls[f.stall].stock,id,id==='coins')
    if(f.military){
      const source=militaryLine(f)
      if(!source)return ()=>absent
      return id=>Object.hasOwn(source.fixed,id)?exact(source.fixed[id]):
        single(oneOf(source.draws.find(group=>group.includes(id)),id))
    }
    const harvest=gatheringFor(f)
    if(harvest)return id=>draw(harvest,id)
    const line=f.workwear&&acceptsClothes(f)?ranges[f.workwear]:null
    if(line&&!uniforms.has(line))uniforms.set(line,uniformChances(line))
    const clothing=uniforms.get(line)
    if(clothing&&uniformCase(f))return id=>{
      const p=clothing[id]||0
      const spare=extraLuggage(f)?bonusChances.extraLuggage*storageChance.clothes*oneOf(storageDraw,id):0
      return single(p+(1-p)*spare)
    }
    const souvenir=souvenirAt(f),special=specialties[specialtyFor(f)]
    const pool=!special&&fixtureStock(f),plan=!special&&extrasFor(f,pool)
    const vehicle=plan?.transport&&vehicleStock[plan.transport]
    const table=special||vehicle||(pool?shelfProfile(pool,f.fitting):general[f.kind])
    const region=regionalGoods(f)
    const yard=!table&&yardFinds[f.kind]?.stock
    return id=>{
      if(id===souvenir)return certain
      const tool=!vehicle&&equipment(f,id)
      if(tool&&tool!==absent)return tool
      const base=yard?loose(yard,id):draw(table,id)
      const stock=plan?extras(f,plan,region,pool,id,base):base
      // A uniform can fill a gap on a sales fitting but never doubles a
      // piece already drawn from the main stock.
      if(!clothing?.[id])return stock
      const p=stock[0]*clothing[id]
      return [stock[0]-p,(stock[1]||0)+p,...stock.slice(2)]
    }
  }
}
