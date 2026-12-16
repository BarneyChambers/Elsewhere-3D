import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs'
import {createServer} from 'node:http'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {join} from 'node:path'
import {items} from '../src/items.js'
import {range} from '../src/range.js'
import {roadRatings} from '../src/road-ratings.js'
import {petrolSpec,rangeKm} from '../src/petrol.js'
import {outfitRows} from './production/catalogue.mjs'
import {roadWidths,roadSurfaces} from '../src/road-profile.js'
import {GENERATOR_ID} from '../Elsewhere/src/revision.js'

const root=fileURLToPath(new URL('../',import.meta.url))
const read=file=>readFileSync(join(root,file),'utf8').replaceAll('\r','')
const encoded=file=>readFileSync(join(root,file)).toString('base64')
const slug=s=>s.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')
const linkPattern=/\[([^\]]+)\]\(([^)]+)\)/g
const github='https://github.com/BarneyChambers/'
function link(file,label,atlas=false){
  const external=file.match(/^https:\/\/github\.com\/BarneyChambers\/(Elsewhere(?:-3D)?)\/blob\/main\/(.*)$/)
  if(external){atlas=external[1]==='Elsewhere';file=external[2]}
  file=file.replace(/^\.\.\//,'')
  if(file.startsWith('Elsewhere/')){file=file.slice(10);atlas=true}
  const local=(atlas?'Elsewhere/':'')+file
  if(!existsSync(join(root,local.split('#')[0]))||file.includes('..')||file.includes(':'))throw Error('Missing wiki reference '+local)
  return {label:label||file,file:local,url:github+(atlas?'Elsewhere':'Elsewhere-3D')+'/blob/main/'+file}
}
const sources=(s,atlas)=>Array.from(s.matchAll(linkPattern),([,name,file])=>link(file,name,atlas))

export function pages(){
  const rows=[]
  let group,page
  for(const line of read('docs/Wiki.md').split('\n')){
    if(line.startsWith('# '))group=line.slice(2)
    else if(line.startsWith('## ')){
      const title=line.slice(3)
      rows.push(page={id:slug(title),title,group,body:[],links:[]})
    }else if(line.startsWith('['))page.links.push(...sources(line))
    else if(line.trim())page.body.push(line)
  }
  const roster=JSON.parse(read('docs/Zombie-outfits.json'))
  const jobs=outfitRows(roster,items)
  const references=(...files)=>files.map(f=>link(f))
  rows.push({id:'road-guide',title:'Road widths and surfaces',group:'Elsewhere 3D',
    body:['The game chooses a road width from the route class and lane count. A mapped width overrides the default. Private driveways can be narrower.',
      'Each wheel samples its own surface. Gravel, dirt, clay and compacted ground soften into mud when soaked. Snow changes grip on paved roads too.'],
    facts:[['Widths in metres',roadWidths.join(' · ')],['Surfaces',roadSurfaces.map(s=>s.replaceAll('_',' ')).join(', ')]],
    links:references('src/road-profile.js','src/road-grip.js','tests/road-profile.test.mjs','tests/road-grip.test.mjs')})
  for(const car of range){
    const v={model:car.model,variant:car.number,fuel:100}
    const {mpg,litres}=petrolSpec(v)
    const [peak,seconds]=roadRatings[car.number]
    rows.push({id:'car-'+car.number,title:car.name,group:'Cars',subtitle:car.label,
      body:['Open **Shift + V** in Exploration, search for this model and choose **Spawn in front of me** on clear ground.',
        'Dry road speed is the peak reached from rest over two kilometres of level asphalt with automatic gears and factory tyres.',
        'The range estimate assumes steady travel on a level road. Cargo, hills, idling and acceleration affect the result.'],
      facts:[['Motor Book',car.label+' · '+car.style],['Economy',mpg+' UK mpg'],['Tank',litres+' L'],['Rated range',Math.round(rangeKm(v))+' km'],
        ['Dry road',peak+' km/h'],['0–100 km/h',seconds?seconds.toFixed(1)+' s':'Below 100 km/h'],
        ['Road',car.road],['Off-road',car.terrain],['Mass',Math.round(car.tune.kg)+' kg']],
      links:references('src/range.js','src/handling-run.js','src/road-ratings.js','src/petrol.js','tests/petrol.test.mjs'),related:['driving','road-guide']})
  }
  for(const item of Object.values(items)){
    const facts=[['Group',item.group],['Weight',item.weight+' kg']]
    if(item.slot)facts.push(['Wear or carry',item.slot])
    for(const k of ['food','water','energy'])if(item[k])facts.push([k,item[k]])
    const related=jobs.filter(j=>j.lootIds.includes(item.id)||j.rare?.id===item.id).map(j=>'role-'+j.id)
    rows.push({id:'item-'+item.id,title:item.name,group:'Items',subtitle:item.group,
      body:[item.note||item.name],facts,links:references('src/items.js','src/survival.js'),related:['action-bar',...related]})
  }
  for(const job of jobs){
    const rare=job.rare
    const body=[job.clothing,job.near,'Each encounter drops one item from the weighted list. Visible wearable gear can be recovered separately.']
    if(rare)body.push('The eight rare occupations share a 1 in '+roster.rareEvery.toLocaleString('en-GB')+' chance per eligible spawn. This one also drops **'+rare.name+'**. '+rare.use)
    rows.push({id:'role-'+job.id,title:job.role,group:'Infected',subtitle:(rare?'Super rare · ':'')+job.group,body,
      facts:job.loot.map((name,k)=>[roster.weights[k]+'%',name]),links:references('src/professions.js','src/infected-designs.js','tests/professions.test.mjs'),
      related:[...job.lootIds,...(rare?[rare.id]:[])].map(id=>'item-'+id)})
  }
  for(const atlas of [true,false]){
    const prefix=atlas?'Elsewhere/':'',product=atlas?'Elsewhere':'Elsewhere 3D'
    for(const line of read(prefix+'CODEMAP.md').split('\n')){
      if(!line.startsWith('| ')||!line.includes(']('))continue
      const [,name,path,checks]=line.split('|').map(s=>s.trim())
      const route=sources(path,atlas),tests=sources(checks,atlas)
      if(!route.length)continue
      rows.push({id:(atlas?'atlas-':'game-')+slug(name),title:name,group:'Code paths',subtitle:product,
        body:['Follow the files in order to trace this change in '+product+'.'],
        facts:[...route.map((s,i)=>[String(i+1).padStart(2,'0'),s.file]),...tests.map(s=>['Check',s.file])],links:[...route,...tests]})
    }
  }
  for(const f of JSON.parse(read('docs/Features.json')))rows.push({
    id:'feature-'+f.id,title:f.title,group:'Feature log',subtitle:f.area+' · '+f.state,body:[f.note],
    links:[link('docs/Features.json','Tracker data'),...(f.commit?[{label:'Revision '+f.commit,url:github+'Elsewhere-3D/commit/'+f.commit}]:[])]})
  const ids=new Set()
  for(const row of rows){
    if(ids.has(row.id)||!row.links.length||!row.body.length||!row.group)throw Error('Invalid wiki entry '+row.id)
    ids.add(row.id)
  }
  for(const page of rows)for(const id of page.related||[])if(!ids.has(id))throw Error('Missing related page '+id)
  return rows
}
export function wiki(rows=pages()){
  const font='@fontsource/bebas-neue'
  const data=JSON.stringify({rows,generator:GENERATOR_ID}).replaceAll('<','\\u003c')
  return read('tools/wiki/index.html')
    .replace('/*STYLE*/',()=>read('tools/wiki/wiki.css'))
    .replace('FONT_DATA',()=>encoded('node_modules/'+font+'/files/bebas-neue-latin-400-normal.woff2'))
    .replace('FONT_LICENSE',()=>read('node_modules/'+font+'/LICENSE').replaceAll('--','- -'))
    .replace('COVER_DATA',()=>encoded('assets/epic.webp'))
    .replace('WIKI_DATA',()=>data)
    .replace('/*SCRIPT*/',()=>read('tools/wiki/wiki.js'))
}
export function writeWiki(){
  const out=join(root,'dist','Elsewhere Wiki.html')
  mkdirSync(join(root,'dist'),{recursive:true})
  const rows=pages()
  writeFileSync(out,wiki(rows))
  console.log(rows.length+' wiki entries · '+out)
  return out
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const out=writeWiki()
  if(process.argv.includes('--serve')){
    const port=Number(process.env.WIKI_PORT||4176)
    createServer((req,res)=>{
      if(!['/','/index.html'].includes(req.url.split('?')[0]))return res.writeHead(404).end()
      res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'})
      res.end(readFileSync(out))
    }).listen(port,'127.0.0.1',()=>console.log('Wiki at http://127.0.0.1:'+port+'/'))
  }
}
