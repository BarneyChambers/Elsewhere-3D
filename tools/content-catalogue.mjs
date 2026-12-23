import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {vehicleStock,bodyLoads,cycleLoads,companyRuns} from '../src/stock/transport.js'
import {personalCargo} from '../src/delivery.js'
import {paperStories} from '../src/papers.js'
import {displays} from '../src/stock/displays.js'
import {dyes,transfers} from '../src/wardrobe/dyestuff.js'
import {sewingTables,needlework,sewAtTable,patternGroup} from '../src/wardrobe/pattern-book.js'
import {offcuts} from '../src/wardrobe/offcuts.js'
import {textiles} from '../src/wardrobe/textiles.js'
import {restaurants} from '../src/stock/kitchens.js'
import {markets} from '../src/food/seasonings.js'
import {prices,specialOrder,floatRange} from '../src/stock/prices.js'
import {counters,specialistCounters} from '../src/stock/merchants.js'
import {foodRates,importChance,menus,tableChance,cuisines} from '../src/stock/regional-food.js'
import {harvests} from '../src/stock/gathering.js'
import {items,preparations,skills} from '../src/items.js'
import {specialties,venueLines,businessLines,freightLines,salesFittings,fittingsByLine} from '../src/stock/specialties.js'
import {pools,storageDraw} from '../src/stock/supplies.js'
import {byBusiness,byVenue,ranges} from '../src/stock/workwear.js'
import {implementsByUse,issue,serviceKits} from '../src/stock/equipment.js'
import {trades,deposits} from '../src/trade-goods.js'
import {companies} from '../src/companies.js'
import {stalls} from '../src/yard-stock.js'
import {stories,placeTypes} from '../src/places.js'
import {fittings,chillers,trades as shops,homes,wild,shopChances as chances,motoring,relief} from '../src/stock/fixtures.js'
import {occupationRoster,rewards,business,regional,travelling,related} from '../src/professions.js'
import {people} from '../src/company.js'
import {lines,replies,missionRules,waveRules} from '../src/mission-rules.js'
import {pressure,supplies,open,caches} from '../src/underworld-encounters.js'
import {journeys} from '../src/world-rules.js'
import {contentFormat,validateContent} from './content-validation.mjs'

// Export the assembled tables used in play. Resolve string pools in order,
// including deliberate repeats. A review must never mutate a live table.
export function contentCatalogue(){
  return structuredClone({
    format:contentFormat,items,skills,trades,recipes:preparations,
    supply:{
      pools,draws:{storageDraw,deposits},fittings,chillers,motoring,
      shops,homes,wild,stories,placeTypes,chances,companies,stalls,harvests,paperStories,
      transport:{vehicleStock,bodyLoads,cycleLoads,companyRuns,personalCargo},
      fabrics:{dyes,transfers,textiles,offcuts,sewingTables,sewing:Object.fromEntries(preparations.filter(needlework)
        .map(r=>[r.key??r.id,{section:patternGroup(r),table:r.bench&&sewAtTable(r)}]))},
      markets:{staples:markets,foodRates,importChance,menus,tableChance,cuisines,restaurants},
      merchants:{counters,specialistCounters,prices,specialOrder,floatRange},
      departments:{specialties,displays,venueLines,businessLines,freightLines,salesFittings,fittingsByLine},
      implementsByUse,issue,serviceKits,relief,workwear:{byBusiness,byVenue,ranges}
    },
    occupations:{...occupationRoster,rewards,business:Object.fromEntries(business),regional,travelling,related},
    dialogue:{profiles:people,lines,replies},missions:missionRules,
    encounters:{journeys,waves:waveRules,underground:{pressure,supplies,open:[...open],caches}}
  })
}

export function checkContent(data=contentCatalogue()){
  validateContent(data)
  const count=o=>Object.keys(o).length
  return [
    count(data.items)+' items',Object.values(data.items).filter(it=>it.souvenir).length+' keepsakes',
    Object.values(data.items).filter(it=>it.salvage).length+' salvageable items',
    data.recipes.length+' recipes',count(data.supply.pools)+' pools',
    count(data.supply.shops)+' shops',count(data.supply.merchants.counters)+count(data.supply.merchants.specialistCounters)+count(data.supply.markets.restaurants)+' merchants',
    count(data.supply.markets.staples)+' regions',count(data.supply.departments.specialties)+' specialties',
    count(data.supply.paperStories)+' readable finds',Object.values(data.supply.paperStories).flat().length+' journal entries',
    count(data.supply.transport.vehicleStock)+' vehicle assortments',
    count(data.supply.departments.displays)+' table displays',count(data.supply.harvests)+' harvests',count(data.supply.homes)+' households',
    data.occupations.groups.reduce((n,g)=>n+g.outfits.length,0)+' occupations',
    count(data.dialogue.profiles)+' contacts',count(data.dialogue.replies)+' replies',
    count(data.missions)+' missions',count(data.encounters.underground.pressure)+' station histories'
  ].join(' · ')
}

function run(args){
  if(args.length&&(args[0]!=='--check'||args.length>2))throw Error('Use --check [file] to validate a draft')
  const data=args[1]?JSON.parse(readFileSync(args[1],'utf8')):contentCatalogue()
  console.log(data.format+' · '+checkContent(data))
  if(args.length)return
  const dir=fileURLToPath(new URL('../dist/',import.meta.url))
  mkdirSync(dir,{recursive:true})
  const file=resolve(dir,'Content catalogue.json')
  writeFileSync(file,JSON.stringify(data,null,2)+'\n')
  console.log('Wrote '+file)
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))run(process.argv.slice(2))
