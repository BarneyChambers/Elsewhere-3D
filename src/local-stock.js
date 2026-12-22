import {addRecording} from './recordings.js'
import {standStock} from './yard-stock.js'
import {hash,random} from './geo.js'
import {companies} from './companies.js'
import {deliveryStock} from './delivery.js'
import {guns,weapons} from './field-kit.js'
import {contents,handful,storageBonus} from './stock/supplies.js'
import {fixtureStock,homes,wild,shopChances,relief,motoring} from './stock/fixtures.js'
import {specialtyFor,specialties,salesFittings} from './stock/specialties.js'
import {drawTable} from './stock/drop-table.js'
import {gatheringFor} from './stock/gathering.js'
import {uniformStock} from './stock/workwear.js'
import {equipmentStock,reserveStock} from './stock/equipment.js'

// All natural civilian stock goes through one gate, including independent
// supplements. Issued gear, saved/player inventory and authored prizes have
// their own entry points. A new gun never becomes eligible via a family tag.
export const restricted=id=>Object.hasOwn(guns,id)||Object.hasOwn(weapons,id)||
  id==='ammo'||id==='sword'||id==='grenade'||id==='vaultRation'||id==='vaultSerum'

const delivery={clothes:1,office:5,coffee:3,auto:0,electronics:7,hardware:2,gift:4,grocery:6}
const shelves=new Set(salesFittings)
const mementos=['watch','binoculars','camera','compass']
const keepsakes=['slides','shortbread','bell','orange','roadbook','parcel']

// All callers use this path before the first interaction. Explicit manifests
// replace a generic roll and never consume an unrelated random stream.
export function stockFor(f,seed,skill=0){
  return addStock(f,null,seed,skill)
}

// Kept separate for authoring tools which inspect just the local contribution.
export function addStock(f,base,seed,skill=0){
  if(f.stall)return standStock(f,seed)
  if(f.pickup)return {[f.pickup]:1}
  if((f.storage&&!f.vehicle&&f.fitting!=='fridge')||f.type==='stash')return {}
  if(f.reserve)return reserveStock(f,seed)
  if(f.metro&&f.stock!=='metro'){
    const sealed={}
    equipmentStock(f,(k,n=1)=>sealed[k]=(sealed[k]||0)+n,seed)
    return sealed
  }
  const clothes=f.workwear&&uniformStock(f,seed)
  // A labelled laundry drawer or clothing rail holds the clothes themselves.
  // The front desk still carries the tenant's normal sales line alongside.
  if(clothes&&['wardrobe','clothing','cabinet'].includes(f.fitting)){
    const bag=Object.fromEntries(Object.keys(clothes).map(id=>[id,1]))
    if(['rail','wardrobe'].includes(f.workwear)&&random(hash(f.id+'/luggage',seed))()<.3){
      const extra=storageBonus(f.id,'clothes',seed)
      if(extra)bag[extra]??=1
    }
    return bag
  }
  const specialty=specialtyFor(f),id=f.stockId??f.id
  const result={}
  const put=(k,n=1)=>result[k]=(result[k]||0)+n
  const stock=(k,n)=>{if(!restricted(k))put(k,n)}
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
  base??=pool?handful(id,seed,skill,pool,1,2):contents(id,f.kind,seed,skill)
  const {place,fitting}=f
  const main=fitting==='shelf'||fitting==='dispatch'
  const goods=shelves.has(fitting)&&!f.post&&!f.issue
  const company=goods&&main&&companies[f.company]
  const house=Object.hasOwn(homes,place)
  const r=random(hash(f.id+'/stock',seed))
  if(pool){
    if(r()<(shopChances[fitting]??.52)){
      const choice=r.pick(pool)
      stock(choice,choice==='coins'?r.int(2,6):1)
    }
    if(fitting==='till'&&!result.coins)stock('coins',r.int(1,4))
    if(goods&&main&&house&&r()<.014)stock(r.pick(mementos))
    if(fitting==='clothing'||fitting==='wardrobe'){
      const bonus=storageBonus(id,'clothes',seed)
      if(bonus)stock(bonus)
    }
  }else if(Object.hasOwn(wild,f.kind)&&r()<.41){
    const id=r.pick(wild[f.kind]);stock(id,id==='coins'?r.int(1,4):1)
  }
  if(company){
    const line=hash((f.room||f.id.replace(/\/(dispatch|shelf)$/,''))+'/line',seed)&1
    stock(company.products[fitting==='dispatch'?1-line:line])
  }else if(f.kind==='car'&&r()<.18)stock(r.pick(['roadbook','toolroll','toolbox','flask','roadbook']))
  else if(f.kind==='bag'&&r()<.14)stock(r.pick(['postbag','bell','parcel','slides','silk']))
  else if(goods&&fitting==='shelf'&&r()<.079){
    const seller=companies[delivery[place]]
    if(seller)stock(r.pick(seller.products))
    else if(house)stock(r.pick(keepsakes))
  }
  if(f.stock==='drums')stock(r()<.36?'fuel':'scrap')
  if(f.stock==='reels')stock('wire',r.int(2,4))
  if(f.stock==='lumber')stock('wood',r.int(2,4))
  if(f.stock==='skids')stock(r.pick(['parts','tape','cloth','scrap','gloves']))
  if(f.metro&&f.stock==='metro'){
    const extra=random(hash(f.id+'/relief',seed)).pick(relief[f.kind]??relief.bag)
    stock(extra,extra==='cell'?2:1)
  }
  const motor=goods&&(f.company===0||place==='auto'),car=f.kind==='car'
  if(motor||car||goods&&place==='hardware'){
    const roll=random(hash(f.id+'/motor',seed))
    if(roll()<(motor?.7:car?f.vehicle?.38:.21:.23))stock(roll.pick(motor?motoring.motor:car?motoring.car:motoring.hardware))
  }
  deliveryStock(f,stock,seed)
  if(!pool||goods||fitting==='trunk')addRecording(f,seed,stock)
  for(const [id,n] of Object.entries(base))stock(id,n)
  if(clothes)for(const id of Object.keys(clothes))if(!result[id])stock(id)
  equipmentStock(f,put,seed)
  return result
}
