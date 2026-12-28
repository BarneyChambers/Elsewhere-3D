// Stream public identities by address. Use the same occupation mix as
// the contact sheets, so a single record can be replayed without its peers.
import {parseArgs} from 'node:util'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {readFileSync,statSync} from 'node:fs'
import {once} from 'node:events'
import {populationAt,encodeAppearance,decodeAppearance} from '../../Elsewhere/characters/appearance.js'
import {defaultWeights} from './inspect/catalogue.js'

export function parameters(args){
  const numeric={type:'string'}
  const {values,tokens}=parseArgs({args,tokens:true,options:{
    seed:numeric,start:numeric,count:numeric,region:{type:'string'},full:{type:'boolean'}
  }})
  if(tokens.length!==Object.keys(values).length)throw Error('Supply each population option once')
  const number=(value,d)=>{
    if(value===undefined)return d
    if(!/^\d{1,10}$/.test(value))throw Error('Supply unsigned decimal integers')
    return Number(value)
  }
  let region={}
  if(values.region!==undefined){
    const file=statSync(values.region)
    if(!file.isFile()||file.size>16384)throw Error('Use a region JSON file of at most 16 KiB')
    region=JSON.parse(readFileSync(values.region,'utf8').replace(/^\uFEFF/,''))
  }
  return {seed:number(values.seed,1),count:number(values.count,30),start:number(values.start,0),region,full:!!values.full}
}

export function* people({seed,start,count,region={},full}){
  if(!Number.isInteger(start)||start<0||!Number.isInteger(count)||count<1||start+count>2**32)
    throw Error('Use a non-empty range inside 0 to 4294967295')
  if(!region||typeof region!=='object'||Array.isArray(region))throw Error('Expected region settings')
  const options={weights:defaultWeights,...region}
  for(let index=start;index<start+count;index++){
    const person=populationAt(seed,index,options)
    const code=encodeAppearance(person)
    const row={index,seed:person.seed,profile:person.profile,version:person.version,assets:person.assets,code}
    if(full)row.person=decodeAppearance(code)
    yield row
  }
}

if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  try{
    for(const row of people(parameters(process.argv.slice(2)))){
      if(!process.stdout.write(JSON.stringify(row)+'\n'))await once(process.stdout,'drain')
    }
  }catch(error){
    console.error(error.message)
    process.exitCode=1
  }
}
