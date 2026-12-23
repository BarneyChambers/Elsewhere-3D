import {hash,random} from '../geo.js'
import {companies} from '../companies.js'
import {addRecording,recordingOdds,recordings} from '../recordings.js'
import {deliveryStock,cargoFor} from '../delivery.js'
import {homes,wild,shopChances,motoring} from './fixtures.js'
import {storageBonus,storageDraw,hasStorageDraw} from './supplies.js'
import {transportFor} from './transport.js'
import {salesFittings} from './specialties.js'

const delivery={clothes:1,office:5,coffee:3,auto:0,electronics:7,hardware:2,gift:4,grocery:6}
const shelves=new Set(salesFittings)
export const bonusChances={keeps:.014,extraLuggage:.3,wild:.41,consignment:.079}
export const mementos=['watch','binoculars','camera','compass']
export const homeDeliveries=['slides','shortbread','bell','orange','roadbook','parcel']
export const travel={car:['roadbook','toolroll','toolbox','flask','roadbook'],bag:['postbag','bell','parcel','slides','silk']}
const music=recordings.map(r=>r.id)
const get=(table,key)=>Object.hasOwn(table,key)?table[key]:undefined
const company=key=>Number.isInteger(key)?companies[key]:undefined

export const privateStorage=f=>(f.storage&&!f.vehicle&&f.fitting!=='fridge')||f.type==='stash'
export const uniformCase=f=>['wardrobe','clothing','cabinet'].includes(f.fitting)
export const extraLuggage=f=>f.workwear==='rail'||f.workwear==='wardrobe'

// One decision for the rolling code and the map. It describes possibilities
// only. A private roll, address or seed is never needed to list them.
export const stockChance=fitting=>get(shopChances,fitting)??.52
export function extrasFor(f,pool){
  const transport=transportFor(f)
  if(transport)return {transport,cargo:cargoFor(f),recording:recordingOdds(f)}
  const {place,fitting,kind}=f
  const main=fitting==='shelf'||fitting==='dispatch'
  const goods=shelves.has(fitting)&&!f.post&&!f.issue
  const seller=goods&&main&&company(f.company)
  const house=Object.hasOwn(homes,place)
  const motor=goods&&(f.company===0||place==='auto'),car=kind==='car'
  return {
    chance:stockChance(fitting),
    till:!!pool&&fitting==='till',
    keeps:pool&&goods&&main&&house?mementos:null,
    storage:pool?fitting==='clothing'||fitting==='wardrobe':hasStorageDraw(kind),
    wild:!pool&&get(wild,kind),
    products:seller?.products,
    travel:!seller&&get(travel,kind),
    travelChance:car?.18:.14,
    consignment:!seller&&goods&&fitting==='shelf'&&(company(get(delivery,place))?.products??(house?homeDeliveries:null)),
    motor:motor?motoring.motor:car?motoring.car:goods&&place==='hardware'?motoring.hardware:null,
    motorChance:motor?.7:car?f.vehicle?.38:.21:.23,
    cargo:cargoFor(f),
    recording:!pool||goods||fitting==='trunk'?recordingOdds(f):0
  }
}

export function possibleExtras(plan,ids){
  if(plan.till)ids.push('coins')
  if(plan.storage)ids.push(...storageDraw)
  if(plan.recording)ids.push(...music)
  for(const list of [plan.keeps,plan.wild,plan.products,plan.travel,plan.consignment,plan.motor,
    plan.cargo?.personal,plan.cargo?.shop?.stock,plan.cargo?.shop?.products]){
    if(list)ids.push(...list)
  }
}

// Preserve order within the original roll stream. Freight, recordings,
// motoring and storage have independent streams for existing saves.
export function rollExtras(f,pool,plan,result,seed,stock){
  const r=random(hash(f.id+'/stock',seed))
  if(pool){
    if(r()<plan.chance){
      const choice=r.pick(pool)
      stock(choice,choice==='coins'?r.int(2,6):1)
    }
    if(plan.till&&!result.coins)stock('coins',r.int(1,4))
    if(plan.keeps&&r()<bonusChances.keeps)stock(r.pick(plan.keeps))
    if(plan.storage){
      const bonus=storageBonus(f.stockId??f.id,'clothes',seed)
      if(bonus)stock(bonus)
    }
  }else if(plan.wild&&r()<bonusChances.wild){
    const id=r.pick(plan.wild);stock(id,id==='coins'?r.int(1,4):1)
  }
  if(plan.products){
    const line=hash((f.room||f.id.replace(/\/(dispatch|shelf)$/,''))+'/line',seed)&1
    stock(plan.products[f.fitting==='dispatch'?1-line:line])
  }else if(plan.travel&&r()<plan.travelChance)stock(r.pick(plan.travel))
  else if(plan.consignment&&r()<bonusChances.consignment)stock(r.pick(plan.consignment))
}

export function rollCargo(f,plan,seed,stock){
  if(plan.motor){
    const roll=random(hash(f.id+'/motor',seed))
    if(roll()<plan.motorChance)stock(roll.pick(plan.motor))
  }
  if(plan.cargo)deliveryStock(f,stock,seed,plan.cargo)
  if(plan.recording)addRecording(f,seed,stock,plan.recording)
}
