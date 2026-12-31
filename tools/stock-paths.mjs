import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'
import {mkdirSync,writeFileSync} from 'node:fs'
import {items,preparations} from '../src/items.js'
import {vehicleStock} from '../src/stock/transport.js'
import {sewingTable} from '../src/wardrobe/pattern-book.js'
import {costOf} from '../src/trade.js'
import {survey} from './stock-audit.mjs'
import {encounterExamples,gatherExamples,verifyOffers,checkedRecipes,checkTransfers} from './stock-actions.mjs'

// Seek out signed equipment counters, a weather station and the different
// levels of sealed cases. Record only the coordinates. Rebuild each sector
// from the pinned atlas to find out what it actually contains on a new save.
// Deliberately biased towards rare finds. Never use this to estimate odds.
export const extra={
  'Halcyon':[
    [0,13],[-13,21],[-11,21],[-5,16],[-14,13],[-16,16],[-9,-13],[22,10],
    [17,21],[5,21],[-1,22],[-20,6],[-3,3],[-5,5],[6,-5],[12,-4],
    [-73,-54],[-68,19],[15,10],[116,-122],[-33,76],[74,43],[-72,-117],[-7,40],
    [-61,-62],[79,-18],[-35,-75],[113,-91],[134,-135],[20,-37],[-89,-65],[38,75],
    [12,-30],[-85,-21],[26,94],[-28,86],[-20,20],[-128,47],[-52,6],[-3,-17],
    [73,115],[53,85],[4,22],[-19,-34],[-56,-111],[59,-56],[-43,104],[60,39],
    [-62,90],[-18,-83],[-67,-120],[-55,65],[82,-78],[89,-140],[-12,36],[-24,55],
    [94,30],[-1,-42],[-58,57],[-45,-71],[78,3],[-17,29],[-122,41],[-78,1],
    [57,-11],[18,37],[86,-135],[43,-107],[15,-45],[7,-36],[54,-58],[-14,-33]
  ],
  'barney':[
    [22,7],[18,17],[-14,14],[3,-14],[-8,15],[178,163]
  ],
  'Cold light':[
    [-4,57],[-9,-1]
  ]
}

export function worldExamples(){
  let place
  const stations={}
  const location=f=>({...place,container:f.id,name:vehicleStock[f.roadStock]?.name??f.name,position:f.p,venue:f.venue,
    business:f.business,place:f.place,workwear:f.workwear,issue:f.issue,
    ...(f.depth&&{depth:f.depth}),...(f.fitting&&{fitting:f.fitting})})
  return {
    extra,stations,search:{},buy:{},
    enter(seed,sector,d){
      place={seed,sector}
      if(!this.ground&&d.fieldwork?.materials)this.ground={...place,materials:d.fieldwork.materials}
      if(!stations.heat){
        const stove=d.fixtures?.find(f=>f.type==='stove')
        if(stove)stations.heat=location(stove)
      }
    },
    observe(kind,f,id,n){
      if(!stations.workbench&&f.fitting==='bench'&&!sewingTable(f))stations.workbench=location(f)
      if(!stations.sewing&&sewingTable(f))stations.sewing=location(f)
      if(!Object.hasOwn(this[kind],id))this[kind][id]={...location(f),n}
    }
  }
}

// One generation at a time. Never credit ingredients produced by an
// unseeded cycle. An observed shelf always wins over a less direct route.
export function resolvePaths(ids,observed,actions){
  const known=new Set(ids),paths=Object.create(null),counts={}
  const check=(id,n)=>{
    assert.ok(known.has(id),'Unknown item '+id)
    assert.ok(Number.isSafeInteger(n)&&n>0,'Invalid quantity for '+id)
  }
  const add=(id,row,steps)=>{
    if(paths[id])return
    check(id,row.n)
    paths[id]={...row,steps}
    counts[row.kind]=(counts[row.kind]||0)+1
  }
  for(const [id,row] of Object.entries(observed))add(id,row,0)
  for(const {id,cost,n} of actions){
    check(id,n)
    assert.ok(Object.keys(cost).length,'No requirements for '+id)
    for(const [input,units] of Object.entries(cost))check(input,units)
  }
  for(let steps=1;;steps++){
    const next=actions.filter(({id,cost})=>!paths[id]&&Object.keys(cost).every(k=>paths[k]))
    if(!next.length)break
    for(const row of next)add(row.id,row,steps)
  }
  const missing=ids.filter(k=>!paths[k])
  if(missing.length)throw Error('No acquisition path for '+missing.map(id=>{
    const blocked=actions.filter(a=>a.id===id).map(a=>Object.keys(a.cost).filter(k=>!paths[k]).join(' + '))
    return id+(blocked.length?' (needs '+blocked.join(' or ')+')':'')
  }).join(', '))
  return {paths,counts}
}

export function reportPaths(report,{search,buy,ground,stations}){
  for(const kind of ['workbench','heat','sewing'])assert.ok(stations[kind],'Missing station '+kind)
  const direct={}
  for(const [id,row] of Object.entries(search))direct[id]={...row,kind:'search'}
  const {drops,presets}=encounterExamples()
  const gathered=gatherExamples(ground)
  verifyOffers(buy)
  const purchases=Object.entries(buy).map(([id,row])=>({...row,id,kind:'buy',day:1,
    n:1,inStock:row.n,cost:{coins:costOf(id)}}))
  const actions=[...purchases,...checkedRecipes()]
  const {paths,counts}=resolvePaths(Object.keys(items),{...drops,...gathered,...direct},actions)
  // Keep alternatives too. A chef's drawer, an infected wearing the same
  // piece and a sewing pattern are three different demonstrations.
  const alternatives={}
  function offer(id,row){
    const first=paths[id]
    if(row.kind===first.kind&&row.key===first.key)return
    ;(alternatives[id]??=[]).push(row)
  }
  for(const [id,row] of Object.entries(drops))offer(id,row)
  for(const [id,row] of Object.entries(gathered))offer(id,row)
  for(const row of actions)offer(row.id,row)
  const {equipped,equipFirst}=checkTransfers()
  for(const id of equipFirst)paths[id].equipFirst=true
  const {seeds,sectors,visits,containers,distinct,launchers}=report
  return {world:{seeds,sectors,visits,containers,distinct,launchers:launchers.length,
    offered:purchases.length,stations},simulation:{presets,equipped,equipFirst,drops:Object.keys(drops).length,recipes:preparations.length},
    counts,total:Object.keys(paths).length,paths,alternatives}
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
  const flags=process.argv.slice(2)
  assert.ok(flags.every(k=>['--json','--studio'].includes(k)),'Use --json and/or --studio')
  const examples=worldExamples()
  const result=reportPaths(survey(1,examples),examples)
  if(flags.includes('--studio')){
    const {stockStudio}=await import('./stock-studio.mjs')
    const dist=new URL('../dist/',import.meta.url)
    mkdirSync(dist,{recursive:true})
    writeFileSync(new URL('Stock review.html',dist),await stockStudio(result))
    console.error('Built dist/Stock review.html')
  }
  if(flags.includes('--json'))console.log(JSON.stringify(result,null,2))
  else{
    const {world,simulation,counts,total}=result
    console.log(world.seeds+' seeds · '+world.sectors+' sectors · '+world.containers+' containers')
    console.log(world.distinct+' items in containers · '+world.offered+' offered on day one')
    console.log(simulation.presets+' simulated outfits · '+simulation.recipes+' recipes executed')
    const pickup=simulation.equipFirst.length?'equip directly from the source for '+simulation.equipFirst.join(', '):
      'all items fit individually in a bare pack'
    console.log(simulation.equipped+' pieces equipped · '+pickup)
    console.table(counts)
    console.log(total+' items with a demonstrated source or a chain of available inputs')
  }
}
