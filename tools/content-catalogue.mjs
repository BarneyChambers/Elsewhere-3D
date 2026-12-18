import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {items,preparations,skills,pools,storageDraw,collection,handTools,throwables,starterIds} from '../src/items.js'
import {trades,deposits} from '../src/trade-goods.js'
import {companies} from '../src/companies.js'
import {stalls} from '../src/yard-stock.js'
import {stories,placeTypes} from '../src/places.js'
import * as local from '../src/local-stock.js'
import {occupationRoster,rewards,business,regional,travelling,related} from '../src/professions.js'
import {people} from '../src/company.js'
import {lines,replies,missionRules,waveRules} from '../src/mission-rules.js'
import {pressure,supplies,open,caches} from '../src/underworld-encounters.js'
import {journeys} from '../src/world-rules.js'
import {contentFormat,validateContent} from './content-validation.mjs'

// Export the assembled tables used in play. Resolve string pools in order,
// including deliberate repeats. A review must never mutate a live table.
export function contentCatalogue(){
  const {cold,wardrobe,paper,pantry,till,responseGear,homes,wild,stationIssue,serviceKits,relief}=local
  return structuredClone({
    format:contentFormat,items,skills,trades,recipes:preparations,
    supply:{
      pools:Object.fromEntries(Object.entries(pools).map(([k,p])=>[k,p.split(' ')])),
      draws:{storageDraw,collection,handTools,throwables,starterIds,deposits,cold,wardrobe,paper,pantry,till,responseGear},
      shops:local.trades,homes,wild,stories,placeTypes,food:[...local.food],chances:local.shopChances,
      companies,stalls,stationIssue,serviceKits,relief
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
    count(data.items)+' items',data.recipes.length+' recipes',count(data.supply.pools)+' pools',
    count(data.supply.shops)+' shops',count(data.supply.homes)+' households',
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
