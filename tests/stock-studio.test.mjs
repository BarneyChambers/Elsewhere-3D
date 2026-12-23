import {test} from 'node:test'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {study,forecast} from '../tools/stock-studio/model.js'
import {stockStudio} from '../tools/stock-studio.mjs'
import {contentCatalogue,checkContent} from '../tools/content-catalogue.mjs'
import {compareChances} from '../src/stock/search-chances.js'
import {items} from '../src/items.js'
import {occupationRoster} from '../src/professions.js'

const close=(p,q)=>assert.ok(Math.abs(p-q)<1e-10,p+' vs '+q)
test('offline forecasts agree with the playable guide at each type of source',()=>{
  const lab=study(contentCatalogue())
  assert.equal(lab.sources.size,535)
  assert.equal([...lab.sources.values()].filter(s=>s.original).length,160)
  assert.equal(lab.byItem.has('comet'),false)
  for(const skill of [0,10])for(const id of Object.keys(items)){
    for(const entry of compareChances(id,skill,2)){
      const source=lab.sources.get(entry.type+'/'+entry.key)
      const row=forecast(source,lab.current(source),id,skill,3,2)
      close(row.one,entry.one)
      close(row.chance,entry.three)
      close(row.mean,entry.mean*3)
      close(1,row.distribution.reduce((p,n)=>p+n))
    }
  }
})

test('each infected job has exactly one weighted pocket draw and any special reward',()=>{
  const lab=study(contentCatalogue())
  for(const group of occupationRoster.groups)for(const job of group.outfits){
    const t=lab.sources.get('Pockets/'+job.id)
    assert.equal(t.goods.size,job.rare?4:3)
    for(const [i,id] of job.loot.entries()){
      const p=occupationRoster.weights[i]/100
      const result=forecast(t,null,id,10,4,4)
      close(result.one,0)
      close(result.chance,p**4)
      close(result.mean,p*4)
    }
    if(job.rare)assert([...t.goods].some(([id,p])=>!job.loot.includes(id)&&p===1))
  }
})

test('weight and bundle experiments never modify the game, the starting file or other tables',()=>{
  const input=contentCatalogue(),lab=study(input)
  for(const type of ['Specialist','Vehicle','Harvest']){
    const source=[...lab.sources.values()].find(t=>t.type===type&&(type==='Harvest'||Object.keys(t.original.stock).length>1))
    const id=Object.keys(source.original.stock)[0]
    if(type!=='Harvest'){
      const before=forecast(source,source.original,id,0,5,1)
      lab.revise(source,{id},500)
      const after=forecast(source,lab.current(source),id,0,5,1)
      assert(after.chance>before.chance)
    }
    lab.revise(source,{chance:true},50)
    lab.revise(source,{bundle:0},7)
  }
  assert.deepEqual(input,contentCatalogue())
  assert.equal(lab.drafts.size,3)
  const exported=lab.exportDraft()
  checkContent(exported)
  const restored=study(contentCatalogue())
  restored.reopen(JSON.parse(JSON.stringify(exported)))
  assert.deepEqual(restored.exportDraft(),exported)
  assert.deepEqual(lab.drafts,restored.drafts)
  assert.notEqual([...lab.drafts.values()][0],[...restored.drafts.values()][0])
})

test('a failed import leaves prior changes in place and a live weight undoes its own edit',()=>{
  const input=contentCatalogue(),lab=study(input),table=lab.sources.get('Specialist/sweets')
  lab.revise(table,{id:'chocolate'},21)
  const out=lab.exportDraft()
  for(const edit of [
    d=>{d.supply.departments.specialties.sweets.stock.comet=1},
    d=>{d.supply.departments.specialties.sweets.stock.chocolate=0},
    d=>{d.supply.departments.specialties.sweets.extra.chance=2},
    d=>{d.supply.departments.specialties.sweets.draws=[4,4]},
    d=>{d.items.chocolate.name='<broken>'}
  ]){
    const next=structuredClone(out)
    edit(next)
    assert.throws(()=>lab.reopen(next))
    assert.equal(lab.current(table).stock.chocolate,21)
  }
  for(const value of [0,-1,.5,1001,Infinity,NaN,'50'])assert.throws(()=>lab.revise(table,{id:'sugar'},value))
  assert.throws(()=>lab.revise(table,{id:'comet'},2))
  assert.throws(()=>lab.revise(table,{chance:true},101))
  assert.throws(()=>lab.revise(lab.sources.get('Shop/grocery_shelf'),{id:'apple'},1))
  lab.revise(table,{id:'chocolate'},table.original.stock.chocolate)
  assert.equal(lab.drafts.size,0)
  assert.deepEqual(input,lab.exportDraft())
})

test('the review page embeds its own catalogue, type, application and licences',async()=>{
  const html=await stockStudio()
  const data=html.match(/<script id="data" type="application\/json">([\s\S]*?)<\/script>/)
  assert.ok(data)
  checkContent(JSON.parse(data[1]))
  const sheet=readFileSync(new URL('../assets/armory.webp',import.meta.url)).toString('base64')
  assert.ok(html.includes('--armory:url(data:image/webp;base64,'+sheet+')'))
  assert.ok(html.includes('id="studio-notices"')&&html.includes('data:font/woff2;base64,'))
  assert.ok(!/<script[^>]+src=|<link[^>]+href=/.test(html))
})
