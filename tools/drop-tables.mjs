// Designer view of local stock. This describes the rates in the working
// assortment before staff clothing or a workshop implement is added.
import {parseArgs} from 'node:util'
import {vehicleStock,bodyLoads,cycleLoads,companyRuns} from '../src/stock/transport.js'
import {companies} from '../src/companies.js'
import {harvests} from '../src/stock/gathering.js'
import {specialties,venueLines,businessLines,freightLines,salesFittings,fittingsByLine} from '../src/stock/specialties.js'
import {tableRates} from '../src/stock/drop-table.js'
import {items} from '../src/items.js'

const {values:{item,line,skill,json,harvest,vehicle}}=parseArgs({
  options:{vehicle:{type:'boolean'},harvest:{type:'boolean'},item:{type:'string'},line:{type:'string'},skill:{type:'string',default:'0'},json:{type:'boolean'}}
})
const level=Number(skill)
if(!Number.isInteger(level)||level<0||level>10)throw Error('Forage skill must be a whole number from 0 to 10')
if(item!=null&&!Object.hasOwn(items,item))throw Error('Unknown item '+item)
if(harvest&&vehicle)throw Error('Choose either --harvest or --vehicle')
const catalogue=vehicle?vehicleStock:harvest?harvests:specialties
if(line!=null&&!Object.hasOwn(catalogue,line))throw Error('Unknown '+(vehicle?'vehicle line ':harvest?'harvest ':'specialty ')+line)
const assigned=(source,key)=>Object.keys(source).filter(id=>source[id]===key)
const tables=[]
for(const [id,table] of Object.entries(catalogue)){
  if(line&&id!==line)continue
  const rates=tableRates(table,level)
  if(item&&!Object.hasOwn(rates,item))continue
  const list=Object.keys(rates).filter(k=>!item||item===k)
  const contents={id,name:table.name,draws:table.draws,extra:table.extra,items:list.map(k=>({id:k,name:items[k].name,...rates[k]}))}
  if(vehicle){
    const vehicles=[...assigned(bodyLoads,id),...assigned(cycleLoads,id)]
    const company=companyRuns.indexOf(id)
    if(company!==-1)vehicles.push(companies[company].name)
    tables.push({...contents,vehicles})
    continue
  }
  if(harvest){
    tables.push({...contents,kind:table.kind,regrowth:table.regrowth})
    continue
  }
  const counters=Object.entries(fittingsByLine).flatMap(([key,map])=>
    assigned(map,id).map(part=>({key,part,businesses:assigned(businessLines,key),venues:assigned(venueLines,key)})))
  tables.push({...contents,businesses:assigned(businessLines,id),venues:assigned(venueLines,id),pallets:assigned(freightLines,id),counters,
    overrides:fittingsByLine[id]??{}})
}
if(json)console.log(JSON.stringify({skill:level,fittings:harvest||vehicle?undefined:salesFittings,tables},null,2))
else{
  const pct=x=>(100*x).toFixed(2)+'%'
  if(vehicle)console.log('Vehicle luggage · Forage '+level+' · excludes freight, classic personal items and recordings')
  else if(harvest)console.log('Gathering sites · Forage '+level+' · first harvest and regrowth')
  else{
    console.log('Specialty shelves · Forage '+level+' · base goods and bundles only')
    console.log('The separate rolls for tools and uniforms are excluded.')
  }
  for(const {id,name,businesses=[],venues=[],pallets=[],counters=[],overrides={},regrowth,vehicles,draws,extra,items} of tables){
    console.log(`\n${name} (${id}) · ${draws.join('–')} draws · ${pct(extra.chance)} bundle`)
    if(vehicles)console.log('  Vehicles    '+vehicles.join(', '))
    if(regrowth)console.log('  Regrows     '+Object.entries(regrowth).map(([k,n])=>k+' × '+n).join(', '))
    if(businesses.length)console.log('  Businesses  '+businesses.join(', '))
    if(pallets.length)console.log('  Pallets     '+pallets.join(', '))
    if(venues.length)console.log('  Venues      '+venues.join(', '))
    for(const {key,part} of counters)console.log('  Also at     '+key+' / '+part)
    for(const [part,other] of Object.entries(overrides))if(other!==id)console.log('  Instead     '+part+' stocks '+other)
    console.log('  One draw   At least one   Mean count   Item')
    for(const entry of items.sort((a,b)=>b.chance-a.chance))
      console.log('  '+pct(entry.perDraw).padStart(7)+pct(entry.chance).padStart(15)+entry.units.toFixed(3).padStart(13)+
        '      '+entry.name+' ('+entry.id+')')
  }
  if(!tables.length)console.log(vehicle?'No vehicle loads match.':harvest?'No harvest matches.':'No working assortment matches. Check ordinary fittings, clothing, encounters and reserve cases.')
}
