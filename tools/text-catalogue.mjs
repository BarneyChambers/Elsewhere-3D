// The English source is the only product language. Generate a separate
// offline QA edition and a review file without changing release artifacts.
import {createHash} from 'node:crypto'
import {mkdirSync,readdirSync,readFileSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {compatible,placeholders,pseudoMessage} from '../src/message-format.js'
import {sourcePlan} from './text-sources.mjs'
import {textReview} from './text-review.mjs'

const root=fileURLToPath(new URL('..',import.meta.url))
const read=file=>readFileSync(resolve(root,file),'utf8').replaceAll('\r\n','\n')
const digest=bytes=>createHash('sha256').update(bytes).digest('hex')
const format='elsewhere-text/1'
const pseudo='en-XA'
const record=value=>value&&typeof value==='object'&&!Array.isArray(value)

// The actual evacuation and wayfinding lettering is drawn from game strings.
// Lock illustrated titles and fictional brands to the approved art as well.
const printed={
  'assets/word.webp':'Product wordmark',
  'assets/poster.webp':'Fictional films, drink and railway titles',
  'assets/murals.webp':'Local company advertising',
  'assets/parcels.webp':'Local company packaging',
  'assets/sleeves.webp':'Record sleeve illustrations'
}
const requiredSigns=[
  ['src/textures.js','notice',3],['src/underworld-branch.js','works',18],
  ['src/underworld-hall.js','roomNames',9],['src/underworld-hall.js','storySigns',12]
]

function artwork(){
  const known=JSON.parse(read('tools/runtime-assets.json'))
  return Object.entries(printed).map(([file,context])=>{
    const sha256=digest(readFileSync(resolve(root,file)))
    if(known[file]!==sha256)throw Error('Review lettering and register the art change for '+file)
    return {file,context,sha256}
  })
}

export function inventory(plans,printedArt=[]){
  const messages=new Map(),protectedFiles=[]
  for(const [file,plan] of plans){
    if(plan.protected)protectedFiles.push(file)
    for(const row of plan.rows){
      const {id,source,role,scope,line,fields}=row
      const info={file,scope,line,fields}
      const entry=messages.get(id)
      if(entry){
        if(entry.source!==source||entry.role!==role)throw Error('Conflicting sources for '+id)
        entry.locations.push(info)
      }else{
        const values=placeholders(source)
        const live=(file.startsWith('src/')||file.endsWith('/Zombie-outfits.json'))&&role!=='content'&&role!=='review'
        messages.set(id,{id,source,role,live,values,locations:[info]})
      }
    }
  }
  const entries=Array.from(messages.values()).sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0)
  const art=entries.filter(e=>e.role==='art').map(e=>e.id)
  const revision=digest(JSON.stringify([format,entries.map(e=>[e.id,e.source,e.role]),printedArt]))
  return {format,revision,language:'en',count:plans.size,protectedFiles,printedArt,art,entries}
}

export function sourceCatalogue(){
  const paths=['src','tools/wiki','tools/motor-pool','tools/wardrobe'].flatMap(dir=>
    readdirSync(resolve(root,dir),{recursive:true}).map(f=>dir+'/'+f.replaceAll('\\','/')))
    .filter(p=>/\.(?:m?js|html|css)$/.test(p)).sort()
  paths.push('docs/Zombie-outfits.json','docs/Play.md','docs/Wiki.md','tools/wiki.mjs','tools/field-guide.mjs','tools/player-help.mjs')
  const plans=new Map(paths.map(file=>[file,sourcePlan(file,read(file))]))
  const catalogue=inventory(plans,artwork())
  for(const [file,scope,min] of requiredSigns){
    const labels=catalogue.entries.filter(row=>row.role==='art'&&row.locations.some(ref=>ref.file===file&&ref.scope===scope))
    if(labels.length<min)throw Error('Check the required lettering in '+file+' · '+scope)
  }
  return {plans,catalogue}
}

export function makeEdition(catalogue,language='en'){
  if(!['en',pseudo].includes(language))throw Error('No automatic translation for '+language)
  const messages=Object.fromEntries(catalogue.entries.map(({id,source})=>[id,language===pseudo?pseudoMessage(source):source]))
  const artwork=Object.fromEntries(catalogue.printedArt.map(({file,sha256})=>[file,sha256]))
  return {format,revision:catalogue.revision,language,messages,artwork}
}

export function checkEdition(catalogue,edition){
  if(edition?.format!==format||edition.revision!==catalogue.revision)throw Error('Outdated text catalogue or edition format')
  const {language,messages,artwork}=edition
  if(typeof language!=='string'||!/^[a-z]{2,3}(?:-[a-zA-Z0-9]{2,8})*$/.test(language))throw Error('Invalid edition language')
  if(!record(messages)||!record(artwork))throw Error('Missing messages or artwork')
  for(const {file,sha256} of catalogue.printedArt){
    if(!Object.hasOwn(artwork,file)||artwork[file]!==sha256)throw Error('Missing or altered artwork '+file)
  }
  if(Object.keys(artwork).length!==catalogue.printedArt.length)throw Error('Unexpected artwork')
  const ids=new Set(Object.keys(messages))
  for(const {id,source,role,locations} of catalogue.entries){
    const {file,line}=locations[0]
    const fail=error=>{throw Error(file+':'+line+' · '+id+' · '+error)}
    if(!ids.delete(id))fail('Missing text')
    const value=messages[id]
    if(!compatible(source,value)||/[\p{Cc}\ue501\ue502]/u.test(value.replaceAll('\n','').replaceAll('\t','')))
      fail('Invalid text, markup or placeholders')
    if(language==='en'&&value!==source)fail('Changed source language')
    if(language!=='en'&&role==='art'){
      const lettering=s=>s.toLowerCase().replace(/[^\p{L}]/gu,'')
      if(!lettering(value)||lettering(value)===lettering(source))fail('Untranslated required artwork')
    }
    if(language===pseudo&&value!==pseudoMessage(source))fail('Expected expanded text with reversed fields')
  }
  if(ids.size)throw Error('Unexpected text key '+ids.values().next().value)
  return edition
}

function preview(plans,catalogue,edition){
  checkEdition(catalogue,edition)
  const files=new Map()
  const live=new Set(catalogue.entries.filter(e=>e.live&&e.role!=='named').flatMap(e=>e.locations.map(l=>l.file)))
  for(const file of live)files.set(file,plans.get(file).render(edition.messages))
  const messages=Object.fromEntries(catalogue.entries.filter(r=>r.role==='named').map(r=>[r.id,edition.messages[r.id]]))
  const language={code:edition.language,revision:edition.revision,messages}
  const scripts=new Map(Array.from(files,([file,text])=>[resolve(root,file),text]))
  const plugin={name:'language-preview',setup(build){
    build.onLoad({filter:/\.(?:js|json)$/},({path})=>scripts.has(path)?{contents:scripts.get(path),loader:path.endsWith('.json')?'json':'js'}:undefined)
  }}
  return {files,language,plugin}
}

export function pseudoPreview(plans,catalogue){
  return preview(plans,catalogue,makeEdition(catalogue,pseudo))
}

async function run(args){
  const {plans,catalogue}=sourceCatalogue()
  const english=checkEdition(catalogue,makeEdition(catalogue))
  const expanded=checkEdition(catalogue,makeEdition(catalogue,pseudo))
  const live=catalogue.entries.filter(e=>e.live).length
  console.log(catalogue.count+' sources · '+catalogue.entries.length+' keys · '+live+' live substitutions · '+catalogue.art.length+' required signs')
  if(args[0]==='--check'){
    if(args.length>2)throw Error('Check one edition at a time')
    if(args[1])checkEdition(catalogue,JSON.parse(read(args[1])))
    return
  }
  if(args.length&&!(args.length===1&&args[0]==='--preview'))throw Error('Use --check [file] or --preview')
  const out=resolve(root,'dist','text')
  mkdirSync(out,{recursive:true})
  for(const [name,data] of [['Catalogue',catalogue],['en',english],[pseudo,expanded]])
    writeFileSync(resolve(out,name+'.json'),JSON.stringify(data,null,2)+'\n')
  writeFileSync(resolve(out,'Review.html'),textReview(catalogue,expanded))
  console.log('Wrote '+out)
  if(args.length){
    const {compile}=await import('./build.mjs')
    await compile({textPreview:pseudoPreview(plans,catalogue)})
  }
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))await run(process.argv.slice(2))
