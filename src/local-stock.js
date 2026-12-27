import {bonusChances,extrasFor,rollExtras,rollCargo,privateStorage,uniformCase,extraLuggage} from './stock/extras.js'
import {rollRegion} from './stock/regional-food.js'
import {standStock} from './yard-stock.js'
import {outfitLoot,profession} from './professions.js'
import {hash,random} from './geo.js'
import {guns,weapons} from './field-kit.js'
import {contents,handful,storageBonus} from './stock/supplies.js'
import {fixtureStock,relief} from './stock/fixtures.js'
import {specialtyFor,specialties} from './stock/specialties.js'
import {vehicleStock} from './stock/transport.js'
import {drawTable} from './stock/drop-table.js'
import {gatheringFor} from './stock/gathering.js'
import {uniformStock} from './stock/workwear.js'
import {souvenirAt,souvenirIds} from './souvenirs.js'
import {homeSafe,safeStock} from './stock/home-safe.js'
import {equipmentStock,reserveStock,infectedMelee,infectedMeleeChance} from './stock/equipment.js'
import {militaryStock} from './stock/military.js'

// All natural civilian stock goes through one gate, including independent
// supplements. Issued gear, saved/player inventory and authored prizes have
// their own entry points. A new gun never becomes eligible via a family tag.
export const restricted=id=>Object.hasOwn(guns,id)||Object.hasOwn(weapons,id)||
  id==='ammo'||id==='sword'||id==='grenade'||id==='vaultRation'||id==='vaultSerum'

export function infectedStock(id,seed,outfit=profession(id,seed)){
  const bag=outfitLoot(id,seed,outfit)
  const r=random(hash(id+'/melee',seed))
  if(r()<infectedMeleeChance)bag[r.pick(infectedMelee)]=1
  return bag
}

// All callers use this path before the first interaction. Explicit manifests
// replace a generic roll and never consume an unrelated random stream.
export function stockFor(f,seed,skill=0){
  const bag=addStock(f,null,seed,skill)
  const souvenir=souvenirAt(f)
  if(souvenir)bag[souvenir]=1
  return bag
}

// Kept separate for authoring tools which inspect just the local contribution.
export function addStock(f,base,seed,skill=0){
  if(f.stall)return standStock(f,seed)
  if(f.pickup)return {[f.pickup]:1}
  if(privateStorage(f))return {}
  if(f.kind==='infected'&&!base)return infectedStock(f.id,seed,f.outfit)
  if(homeSafe(f))return safeStock(f,seed)
  if(f.military)return militaryStock(f,seed)
  if(f.reserve)return reserveStock(f,seed)
  if(f.metro&&f.stock!=='metro'){
    const sealed={}
    equipmentStock(f,(k,n=1)=>sealed[k]=(sealed[k]||0)+n,seed)
    return sealed
  }
  const clothes=f.workwear&&uniformStock(f,seed)
  // A labelled laundry drawer or clothing rail holds the clothes themselves.
  // The front desk still carries the tenant's normal sales line alongside.
  if(clothes&&uniformCase(f)){
    const bag=Object.fromEntries(Object.keys(clothes).map(id=>[id,1]))
    if(extraLuggage(f)&&random(hash(f.id+'/luggage',seed))()<bonusChances.extraLuggage){
      const extra=storageBonus(f.id,'clothes',seed)
      if(extra)bag[extra]??=1
    }
    return bag
  }
  const specialty=specialtyFor(f),id=f.stockId??f.id
  const result={}
  const put=(k,n=1)=>result[k]=(result[k]||0)+n
  const stock=(k,n)=>{if(!restricted(k)&&!souvenirIds.has(k))put(k,n)}
  const harvest=gatheringFor(f)
  if(harvest){
    if(!base)drawTable(harvest,id,seed,skill,stock)
    else for(const [k,n] of Object.entries(base))stock(k,n)
    return result
  }
  if(specialty){
    // A specific trade supplies the entire base here. The car repair,
    // medical or civic fallback would otherwise leak onto these shelves.
    if(!base)drawTable(specialties[specialty],id,seed,skill,stock)
    else for(const [k,n] of Object.entries(base))stock(k,n)
    if(clothes)for(const k of Object.keys(clothes))result[k]??=1
    equipmentStock(f,put,seed)
    return result
  }
  const pool=fixtureStock(f)
  const plan=extrasFor(f,pool)
  if(plan.transport){
    if(!base)drawTable(vehicleStock[plan.transport],id,seed,skill,stock)
    else for(const [k,n] of Object.entries(base))stock(k,n)
    rollCargo(f,plan,seed,stock)
    return result
  }
  base??=pool?handful(id,seed,skill,pool,1,2):contents(id,f.kind,seed,skill)
  rollExtras(f,pool,plan,result,seed,stock)
  rollRegion(f,seed,stock)
  if(f.metro&&f.stock==='metro'){
    const extra=random(hash(f.id+'/relief',seed)).pick(relief[f.kind]??relief.bag)
    stock(extra,extra==='cell'?2:1)
  }
  rollCargo(f,plan,seed,stock)
  for(const [id,n] of Object.entries(base))stock(id,n)
  if(clothes)for(const id of Object.keys(clothes))if(!result[id])stock(id)
  equipmentStock(f,put,seed)
  return result
}
