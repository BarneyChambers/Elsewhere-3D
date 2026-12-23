import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs'
import {createServer} from 'node:http'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {join} from 'node:path'
import {items,recipes,preparations,skills} from '../src/items.js'
import {guideItems,outfitPieces,sourceGroups} from '../src/stock/guide.js'
import {presets} from '../src/wardrobe/catalogue.js'
import {offcuts} from '../src/wardrobe/offcuts.js'
import {uniformFor} from '../src/wardrobe/distributions.js'
import {sewAtTable} from '../src/wardrobe/pattern-book.js'
import {stamp} from '../src/inventory-art.js'
import {helpTopics,limitations} from '../src/player-help.js'
import {playGlossary} from '../src/play-glossary.js'
import {KeyBindings} from '../src/key-bindings.js'
import {trades,deposits} from '../src/trade-goods.js'
import {ingredients,dishes} from '../src/provisions.js'
import {range} from '../src/range.js'
import {cycles,bikeProfiles} from '../src/cycles/catalogue.js'
import {buildOrder,orderCode} from '../src/coach/catalogue.js'
import {draft} from '../src/coach/plan.js'
import {drivetrain} from '../src/cycles/book.js'
import {luggageName} from '../src/cycles/access.js'
import {roadRatings} from '../src/road-ratings.js'
import {petrolSpec,rangeKm} from '../src/petrol.js'
import {outfitRows} from './production/catalogue.mjs'
import {inspection} from './wiki/inspection.mjs'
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

// Use the same recipes for both directions of the ingredient index.
const provisions=new Set([...ingredients,...dishes].map(([id])=>id))
function itemPage(item,jobs,row,outfits){
  const recipe=recipes.find(r=>r.id===item.id)||preparations.find(r=>r.id===item.id)
  const uses=preparations.filter(r=>Object.hasOwn(r.cost,item.id))
  const facts=[['Group',item.group],['Weight',item.weight+' kg']]
  const links=[link('src/items.js'),link('src/survival.js')]
  const related=new Set()
  const supplies=sourceGroups(row).map(({label,list})=>[label,list])
  const groups=[]
  function group(label,source){
    if(!source)return
    const parts=Object.entries(source)
    groups.push([label,parts])
    for(const [id] of parts)related.add('item-'+id)
  }
  group('One batch',recipe?.cost)
  group('Unpick one spare',offcuts[item.id])
  group('Dismantle one',item.salvage)
  for(const {name} of outfitPieces(item.id))related.add(outfits.get(name).id)
  if(provisions.has(item.id))links.push(link('src/provisions.js'))
  if(item.slot)facts.push(['Wear or carry',item.slot])
  if(deposits.includes(item.id)||item.id==='waterjar'){
    facts.push(['Source',item.id==='waterjar'?'J → Trades · Fill a jar from two bottles':'J → Trades · Gather on open ground'])
    links.push(link('src/trade-school.js'))
    related.add('workshop-lessons')
  }
  for(const key of ['food','water','energy','warmth','mood','risk']){
    if(item[key])facts.push([key==='risk'?'Illness':key[0].toUpperCase()+key.slice(1),item[key]])
  }
  if(item.ingredient)facts.push(['Use','Recipe ingredient only'])
  if(item.returns)facts.push(['After use',items[item.returns].name])
  if(item.perish){
    facts.push(['Shelf life',item.perish/60+' h from fresh'],['Continuously powered fridge',item.perish*4/60+' h from fresh'])
    links.push(link('src/household.js'))
    related.add('keeping-a-household')
  }else if(item.group==='Provisions')facts.push(['Shelf life',item.id==='spoiled'?'Already spoiled':'Does not spoil'])
  if(recipe){
    const station=recipe.bench?(sewAtTable(recipe)?'Sewing table or workbench':'Workbench'):recipe.fire?'Kitchen hob, hearth, lit campfire, steam hob or caravan stove':'None'
    const costs=r=>Object.entries(r.cost).map(([id,n])=>n+' × '+items[id].name).join(' · ')
    facts.push(['Ingredients per batch',costs(recipe)],['Makes',recipe.n+' × '+item.name],
      ['Workstation',station],['Skill practice',skills[recipe.skill]])
    links.push(link('src/craft-plan.js'))
    for(const r of preparations)if(r.id===recipe.id){
      if(r.variant)facts.push(['With '+r.variant,costs(r)])
      if(r.trade){
        const name=trades[r.trade][0]
        if(r!==recipe)facts.push([r.edition,costs(r)+' → '+r.n+' × '+item.name+' · '+(r.fire?'Heat':r.bench?'Workbench':'By hand')])
        facts.push([r.lesson?'Lesson required':'Trade',name+(r!==recipe?' · '+r.edition:'')])
        links.push(link('src/trade-goods.js'))
        related.add('workshop-lessons')
      }
      for(const id of Object.keys(r.cost))related.add('item-'+id)
    }
    related.add('keeping-a-household')
  }
  if(uses.length){
    facts.push(['Used to make',[...new Set(uses.map(r=>items[r.id].name))].join(' · ')])
    for(const r of uses)related.add('item-'+r.id)
  }
  if(item.returns)related.add('item-'+item.returns)
  related.add('action-bar')
  for(const job of jobs)if(job.lootIds.includes(item.id)||job.rare?.id===item.id)related.add('role-'+job.id)
  return {id:'item-'+item.id,title:item.name,group:'Items',subtitle:item.group,
    body:[item.note||item.name],facts,links,related:[...related],supplies,groups}
}

// The wiki runs independently of a survivor and its device preferences.
function referencePages(){
  const groups=new Map()
  for(const term of playGlossary({},new KeyBindings())){
    if(term.kind==='Item')continue
    const actions=term.kind==='Action',mode=term.kind==='Mode'
    const title=mode?'Game modes':term.section
    const id='reference-'+slug(term.kind+'-'+title)
    if(!groups.has(id))groups.set(id,{
      id,title,group:actions?'Controls':mode?'Modes':'Settings',
      subtitle:actions?'Default US keys':mode?'New game':title==='Survival settings'?'New survivor':'This device',
      body:[actions?'In the game, open **Field guide → Controls** for your assigned shortcuts. Change them under **Settings → Keyboard controls**.':
        mode?'Choose a mode in **New game**. Each survivor has a separate save.':
          title==='Survival settings'?'Set these options in **New game → Survival**. They stay with this survivor.':
            'Open **Settings** before starting or from Pause. These choices stay on this device.'],
      facts:[],links:[link('src/play-glossary.js'),link(actions?'src/control-actions.js':'src/panels.js'),link('tests/play-glossary.test.mjs')]
    })
    groups.get(id).facts.push([term.name,[term.shortcut,term.note].filter(Boolean).join(' · ')])
  }
  return [...groups.values()]
}

function playerPages(){
  const {version}=JSON.parse(read('package.json')),notes=limitations[version]
  const base={group:'Player help',subtitle:'Elsewhere 3D '+version,
    links:[link('docs/Play.md'),link('src/player-help.js'),link('tests/player-help.test.mjs')]}
  const topics=helpTopics.map(t=>({...base,id:'help-'+t.id,title:t.title,
    body:[t.intro,...t.steps.map((step,i)=>(i+1)+'. '+step),t.note],
    related:['help-launch','help-backup','help-restore','help-issues'].filter(id=>id!=='help-'+t.id)}))
  const issues={...base,id:'help-issues',title:'Known limitations · '+version,
    body:notes?['Reviewed '+notes.reviewed+' for Elsewhere 3D '+version+'.',
      ...notes.issues.map(issue=>'**'+issue.name+'**. '+issue.text)]:['Use the notes supplied with this game version.'],
    related:notes?[...new Set(notes.issues.map(issue=>'help-'+issue.topic))]:[]}
  return [...topics,issues]
}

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
  rows.push(...playerPages(),...referencePages())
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
  for(const t of cycles){
    const order=buildOrder('Sunrise',t.key)
    const p=draft(order),group=t.pedal?'Bicycles':'Motorbikes'
    rows.push({id:'bike-'+t.key,title:t.name,group,subtitle:t.group,
      body:['In **Shift + V → Model guide → '+group+'**, choose **'+t.name+'**. Try seed **Sunrise** in Exploration to ride this example.',
        t.pedal?'Use **W** to pedal and hold **Shift** to sprint. '+(p.fixed?'On a fixed gear, the crank turns with the wheel.':'Ease off to coast.'):
          p.electric?'Braking recovers energy. Use **O** at a stop to fit a battery.':'Use **W** to accelerate and open luggage with **O** to refuel at a stop.',
        p.sidecar?'This sidecar stays upright. A co-op passenger uses **Shift + E** beside the chair.':
          'Press **E** beside a fallen bike to lift it and mount. Press **E** again to cancel. At a stop, **E** lets the bike tip over and **Shift + E** parks it upright. Preview either side with **Fall & lift** in Motor Pool.',
        'Try the '+bikeProfiles(t).join(', ').replace(/, ([^,]+)$/,' and $1')+' profiles in Motor Pool. The dimensions and equipment below are for the Sunrise build.'],
      facts:[['Drive',drivetrain(p)],['Profile',p.design.name],['Owner history',p.owner.name],[t.pedal?'Frame':'Bodywork',p.kit.bodywork],['Fork',p.kit.fork],
        ['Wheelbase',p.base.toFixed(2)+' m'],['Seat height',p.seat.toFixed(2)+' m'],['Mass',p.kg+' kg'],
        [luggageName(p),p.capacity+' kg'],['Seats',p.sidecar?'2':'1'],['Build code',orderCode(order)]],
      links:references('src/cycles/catalogue.js','src/cycles/plan.js','src/cycles/riding.js','src/cycles/parking.js','src/cycles/mount.js','tests/bike-balance.test.mjs','tests/riding.test.mjs'),
      related:['riding-bikes','road-guide']})
  }
  const entries=guideItems(),outfits=new Map()
  for(const row of entries)for(const {name,ids} of outfitPieces(row.id)){
    if(outfits.has(name))continue
    const preset=presets.find(p=>p.name===name&&!p.stagewear)
    const weight=ids.reduce((n,id)=>n+items[id].weight,0)
    const pieces=ids.map(id=>[id,1])
    outfits.set(name,{id:'outfit-'+preset.id,title:name+' outfit',group:'Outfits',subtitle:ids.length+' pieces · '+Number(weight.toFixed(2))+' kg',
      body:['Select a piece to check where to look for it. In the game, choose **3D → Full set** on a piece to see this look and **Track outfit** to plan a trip.'],
      groups:[['Wear together',pieces]],links:references('src/wardrobe/catalogue.js','src/wardrobe/dressing.js','src/stock/guide.js'),
      related:[...ids.map(id=>'item-'+id),'help-fitting','help-sewing','help-loot']})
  }
  rows.push(...outfits.values())
  for(const row of entries)rows.push(itemPage(items[row.id],jobs,row,outfits))
  for(const job of jobs){
    const rare=job.rare,pattern=uniformFor(job.id)
    const outfit=outfits.get(presets.find(p=>p.id===pattern)?.name)
    if(!outfit)throw Error('Missing work outfit for '+job.id)
    outfit.related.push('role-'+job.id)
    const body=[job.near,'Each person carries one pocket item. You can also recover the clothing and gear you see. Dress varies by neighbourhood and conditions.']
    if(rare)body.push('The eight rare occupations share a 1 in '+roster.rareEvery.toLocaleString('en-GB')+' chance per eligible spawn. This one also drops **'+rare.name+'**. '+rare.use)
    rows.push({id:'role-'+job.id,title:job.role,group:'Infected',subtitle:(rare?'Super rare · ':'')+job.group,body,
      groups:[['Pocket draw',job.lootIds.map((id,i)=>[id,roster.weights[i]+'%'])],...(rare?[['Extra reward',[[rare.id,1]]]]:[])],
      example:outfit.id,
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
export function wiki(rows=pages(),models=''){
  const font='@fontsource/bebas-neue'
  // Index images once. Each displayed illustration uses the same background
  // as the pack. No hard-coded image paths or copies in search results.
  const art=Object.fromEntries(Object.keys(items).map(id=>{
    const match=stamp(id).match(/^<i aria-hidden="true" class="painted" style="([^"]+)"><\/i>$/)
    if(!match)throw Error('Missing wiki drawing '+id)
    return ['item-'+id,match[1]]
  }))
  const data=JSON.stringify({rows,art,generator:GENERATOR_ID}).replaceAll('<','\\u003c')
  return read('tools/wiki/index.html')
    .replace('/*STYLE*/',()=>read('tools/wiki/wiki.css'))
    .replace('ARMORY_DATA',()=>encoded('assets/armory.webp'))
    .replace('FONT_DATA',()=>encoded('node_modules/'+font+'/files/bebas-neue-latin-400-normal.woff2'))
    .replace('FONT_LICENSE',()=>read('node_modules/'+font+'/LICENSE').replaceAll('--','- -'))
    .replace('COVER_DATA',()=>encoded('assets/epic.webp'))
    .replace('WIKI_DATA',()=>data)
    .replace('<!--MODELS-->',()=>models)
    .replace('/*SCRIPT*/',()=>read('tools/wiki/wiki.js'))
}
export async function writeWiki(){
  const out=join(root,'dist','Elsewhere Wiki.html')
  mkdirSync(join(root,'dist'),{recursive:true})
  const rows=pages()
  writeFileSync(out,wiki(rows,await inspection()))
  console.log(rows.length+' wiki entries · '+out)
  return out
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const out=await writeWiki()
  if(process.argv.includes('--serve')){
    const port=Number(process.env.WIKI_PORT||4176)
    createServer((req,res)=>{
      if(!['/','/index.html'].includes(req.url.split('?')[0]))return res.writeHead(404).end()
      res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'})
      res.end(readFileSync(out))
    }).listen(port,'127.0.0.1',()=>console.log('Wiki at http://127.0.0.1:'+port+'/'))
  }
}
