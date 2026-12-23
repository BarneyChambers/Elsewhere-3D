import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {featureList,featureCsv,visitLink,stages,catalogue,category,csv,outfitRows,outfitFilter,outfitCsv,priorities,phases,statuses,scopes} from '../tools/production/catalogue.mjs'
import {items as supplies} from '../src/items.js'
import {outfits as professions,rewards} from '../src/professions.js'
import {readLocation} from '../src/location.js'
import {postcards} from '../src/postcards.js'
import {scanMap} from '../Elsewhere/tools/codemap.mjs'

const items=JSON.parse(readFileSync('docs/Production-backlog.json','utf8'))
const changes=JSON.parse(readFileSync('tools/production/changes.json','utf8'))
const wardrobe=JSON.parse(readFileSync('docs/Zombie-outfits.json','utf8'))
const {select,reverse,index,categories}=catalogue(items)
test('the playable geography log opens the same Postcards as the paired atlas index',()=>{
  const features=JSON.parse(readFileSync('docs/Features.json','utf8'))
  const visits=scanMap().trails.filter(t=>t.status==='Visit')
  const listed=featureList(features,'Playable','Geography Halcyon Postcard')
  assert.equal(listed.length,visits.length)
  for(const {number,card} of visits){
    const row=listed.find(f=>f.geography===number)
    assert.ok(row,card)
    const href=visitLink(row),params=new URLSearchParams(href)
    assert.equal(params.get('capture'),'off')
    assert.equal(postcards.find(p=>p.id===params.get('postcard'))?.title,card)
    assert.ok(featureCsv([row]).includes(href))
  }
})
test('playtest feedback is independently searchable, exportable and tied to code',()=>{
  const features=JSON.parse(readFileSync('docs/Features.json','utf8'))
  assert.equal(new Set(features.map(f=>f.id)).size,features.length)
  for(const row of features){
    assert(stages.includes(row.state)&&row.title&&row.note&&row.area)
    if(row.state==='Playable'||row.commit)assert.match(row.commit,/^[a-f0-9]{7,40}$/)
    for(const [name,hash] of Object.entries(row.places||{})){
      assert(name.trim()&&hash.startsWith('#seed='))
      const location=readLocation(hash)
      assert(location?.view&&location.point)
      assert(featureList(features,'',name+' '+location.seed).includes(row))
      assert(featureCsv([row]).includes(hash))
    }
  }
  const visible=featureList(features,'Playable','handle door')
  assert.ok(visible.some(x=>x.id==='door'))
  assert.ok(featureList(features,'','300').some(x=>x.id==='fleet'))
  assert.equal(featureCsv(visible).split('\r\n').length,visible.length+1)
})
test('the production worklist reproduces the assessment and its dependency graph',()=>{
  assert.equal(index.size,237)
  assert.equal(categories.size,29)
  assert.equal([...reverse.values()].flat().length,411)
  for(const [key,values,counts] of [
    ['priority',priorities,[47,163,15,12]],['scope',scopes,[214,11,12]],
    ['status',statuses,[126,38,41,32]],['phase',phases,[16,46,123,43,5,4]]
  ])assert.deepEqual(values.map(v=>select({[key]:v}).length),counts)
  for(const row of items)for(const dep of row.dependencies){
    const prerequisite=index.get(dep)
    assert.ok(phases.indexOf(prerequisite.phase)<=phases.indexOf(row.phase),row.id+' needs '+dep)
    if(row.scope==='Core')assert.equal(prerequisite.scope,'Core',row.id+' needs '+dep)
  }
  for(const [id,change] of Object.entries(changes)){
    assert(index.has(id),id)
    assert(/^[0-9a-f]{7,40}$/.test(change[0]))
    assert(change[1].length>20)
  }
  assert.throws(()=>catalogue([{id:'PRD-01',dependencies:['PRD-01']}]),/Circular/)
})
test('regional architecture links the ongoing work to the seven Alpha tasks and their verification',()=>{
  const features=JSON.parse(readFileSync('docs/Features.json','utf8'))
  const [request]=featureList(features,'In progress','China Russia Arabic glass skyscrapers')
  assert.equal(request.track,'Regional architecture')
  const work=select({search:request.track})
  assert.deepEqual(work.map(i=>i.id).sort(),['ART-13','ART-14','ART-15','ART-16','QA-11','WLD-12','WLD-13'])
  assert(work.every(i=>i.track===request.track&&i.priority==='P1'&&i.scope==='Core'&&i.phase==='Alpha'))
  assert.match(csv(work,new Set(),changes),/"Regional architecture","72caafba"/)
  const updates=new Set(Object.keys(changes))
  assert.deepEqual(select({search:request.track,updates}).map(i=>i.id),work.map(i=>i.id))
  const report=csv(work,new Set(),changes)
  assert(work.every(item=>report.includes(changes[item.id][1])))
  assert.deepEqual(index.get('QA-11').dependencies,['WLD-13'])
  assert.deepEqual(index.get('WLD-13').dependencies.filter(d=>d.startsWith('ART-')),['ART-13','ART-14','ART-15','ART-16'])
  assert(select({search:'regional finish'}).some(i=>i.id==='ART-09'))
})

test('the fourth regional study preserves both times, all six samples and all five votes per frame',()=>{
  const study=JSON.parse(readFileSync('docs/Regional-sample.json','utf8'))
  assert.equal(study.study,'AI')
  assert.equal(study.routes.length,120)
  assert.equal(new Set(study.routes.map(r=>r.frame)).size,120)
  assert.equal(new Set(study.routes.map(r=>r.seed)).size,4)
  assert.equal(study.routes.filter(r=>r.alternate).length,6)
  for(const [i,r] of study.routes.entries()){
    assert.equal(r.route,i)
    assert.match(r.frame,/^[a-f0-9]{64}$/)
    assert.equal(r.camera.length,5)
    assert(r.camera.every(Number.isFinite))
    assert.equal(r.votes.length,5)
    assert(r.votes.every(v=>['zh','ru','ar','?'].includes(v)))
  }
  const totals=[]
  for(const region of ['zh','ru','ar'])for(const view of ['street','skyline']){
    const group=study.routes.filter(r=>r.region===region&&r.view===view)
    for(const time of ['day','night']){
      const frames=group.filter(r=>r.time===time)
      assert.equal(frames.length,10)
      for(const [area,n] of [['centre',4],['edge',4],['village',2]])
        assert.equal(frames.filter(r=>r.area===area).length,n)
      totals.push(frames.flatMap(r=>r.votes).filter(v=>v===region).length)
    }
  }
  assert.deepEqual(totals,[49,50,50,50,47,47,45,50,50,50,50,50])
})

test('building interiors has a focused review list and traceable source revisions',()=>{
  const work=select({search:'building interiors'})
  assert.deepEqual(work.map(i=>i.id).sort(),['ART-09','ART-10','ART-11','WLD-05','WLD-10','WLD-11'])
  assert(work.every(i=>i.track==='Building interiors'&&i.priority==='P1'&&i.scope==='Core'))
  const exportText=csv(work,new Set(),changes)
  assert.match(exportText,/"Building interiors","aa07870"/)
  assert.match(exportText,/"Building interiors","0b28c92"/)
})

test('the four outfit tasks cover 200 distinct roles and loot tables, including the rare roles',()=>{
  const work=select({search:'zombie outfits'})
  assert.deepEqual(work.map(i=>i.id).sort(),['ART-12','INF-09','INF-10','SRV-11'])
  assert.ok(work.every(i=>i.track===wardrobe.track&&i.revision===wardrobe.revision&&i.scope==='Core'&&i.priority==='P1'))
  assert.equal(new Set(wardrobe.groups.map(g=>g.name)).size,20)
  assert.ok(wardrobe.groups.every(g=>g.near&&g.outfits.length===10))
  const outfits=wardrobe.groups.flatMap(g=>g.outfits)
  assert.equal(outfits.length,200)
  for(const key of ['id','role','clothing']){
    assert.ok(outfits.every(o=>o[key].trim()))
    assert.equal(new Set(outfits.map(o=>o[key].trim().toLowerCase())).size,200,key)
  }
  for(const job of ['doctor','police','chef','office worker','mechanic']){
    assert.ok(outfits.some(o=>o.role.toLowerCase().includes(job)),job)
  }
  assert.equal(wardrobe.weights.reduce((sum,w)=>sum+w,0),100)
  assert.ok(wardrobe.weights.every(w=>w>0))
  const tables=new Set()
  for(const o of outfits){
    assert.equal(o.loot.length,wardrobe.weights.length,o.id)
    assert.equal(new Set(o.loot).size,o.loot.length,o.id)
    for(const id of o.loot)assert.ok(supplies[id]?.name,o.id+' '+id)
    const set=[...o.loot].sort().join('|')
    assert.ok(!tables.has(set),o.id+' repeats '+set)
    tables.add(set)
  }
  const bonuses=outfits.filter(o=>o.rare).map(o=>o.rare)
  assert.equal(wardrobe.rareEvery,1000)
  assert.equal(bonuses.length,8)
  assert.equal(new Set(bonuses.map(b=>b.name)).size,8)
  const ordinary=new Set(outfits.flatMap(o=>o.loot.map(id=>supplies[id].name)))
  assert.ok(bonuses.every(b=>b.name&&!ordinary.has(b.name)))
})

test('the tracker uses the same regular drops and exclusive effects as the game',()=>{
  const rows=outfitRows(wardrobe,supplies)
  assert.equal(rows.length,Object.keys(professions).length)
  for(const row of rows){
    const job=professions[row.id]
    assert.deepEqual(row.lootIds,job.loot)
    assert.deepEqual(row.loot,job.loot.map(id=>supplies[id].name))
    if(!job.rare){
      assert.equal(row.rare,null)
      continue
    }
    const reward=supplies[rewards[row.id].id]
    assert.equal(reward.exclusive,row.id)
    assert.deepEqual(row.rare,{id:reward.id,name:reward.name,action:reward.action||'Equip',use:reward.note})
  }
  const {skylark,...missing}=supplies
  assert.throws(()=>outfitRows(wardrobe,missing),/MED-10/)
  assert.throws(()=>outfitRows(wardrobe,{...supplies,duplicate:skylark}),/Duplicate.*MED-10/)
})

test('outfit search and export cover locations, clothing, regular loot and exclusive rewards',()=>{
  const rows=outfitRows(wardrobe,supplies)
  const rare=outfitFilter(rows,'rare','')
  assert.equal(rare.length,8)
  assert.equal(outfitFilter(rows,'rare','brass scope')[0].role,'Lighthouse keeper')
  assert.equal(outfitFilter(rows,'rare','six extra pockets equip')[0].id,'MED-10')
  assert.equal(outfitFilter(rows,'','routezero')[0].id,'PST-10')
  assert.equal(outfitFilter(rows,'rare','garage mechanic').length,0)
  assert.equal(outfitFilter(rows,'Hospitals and clinics','stethoscope doctor')[0].id,'MED-01')
  assert.ok(outfitFilter(rows,'','ambulance bays').length>=10)
  assert.ok(outfitFilter(rows,'',supplies.wrench.name).some(o=>o.role==='Garage mechanic'))
  for(const group of wardrobe.groups)assert.equal(outfitFilter(rows,group.name,'').length,10)
  const file=outfitCsv(rare,wardrobe.weights)
  assert.equal(file.split('\r\n').length,rare.length+1)
  assert.match(file,/Drop 50%,Drop 35%,Drop 15%,Guaranteed exclusive,Action,Effect,Status/)
  for(const {rare:r} of rare)assert.ok(file.includes(`"${r.name}","${r.action}","${r.use}"`)&&file.includes(`"${r.id}"`))
  const [header,...lines]=outfitCsv(rows,wardrobe.weights).split('\r\n')
  assert.match(header,/Drop ID 50%,Drop ID 35%,Drop ID 15%,Exclusive ID$/)
  assert.equal(lines.length,200)
  for(const [i,line] of lines.entries()){
    assert.ok(line.includes('"'+rows[i].loot.join('","')+'"'))
    assert.ok(line.includes('"Implemented","'+rows[i].lootIds.join('","')+'"'))
  }
})

test('both interior surveys cover the same playable stops and their totals reconcile',async()=>{
  const {postcards}=await import('../src/postcards.js')
  const {tileAt}=await import('../src/geo.js')
  const original=JSON.parse(readFileSync('docs/Interior-sample.json','utf8'))
  const current=JSON.parse(readFileSync('docs/Interior-current.json','utf8'))
  assert.equal(original.revision,'ee68cad')
  assert.equal(current.revision,changes['WLD-10'][0])
  assert.deepEqual(current.stops.map(s=>s.id),original.stops.map(s=>s.id))
  for(const {stops,totals} of [original,current]){
    assert.equal(stops.length,12)
    assert.equal(new Set(stops.map(s=>s.id)).size,12)
    assert.equal(new Set(stops.map(s=>s.seed)).size,1)
    assert.equal(new Set(stops.map(s=>s.sector)).size,stops.length)
    for(const s of stops){
      assert.equal(postcards.find(c=>c.id===s.id)?.title,s.title)
      const data=JSON.parse(readFileSync('assets/postcards/'+s.id+'.json','utf8'))
      assert.equal(data.seed,s.seed)
      assert.equal(tileAt(data.p),s.sector)
      for(const key of Object.keys(totals))assert.ok(Number.isSafeInteger(s[key])&&s[key]>=0,s.id+' '+key)
      assert.ok(s.commonStart<=s.homes&&s.homes<=s.floors)
      assert.ok(s.bath<=s.homes&&s.upperHomes<=Math.min(s.upper,s.homes))
      assert.ok(s.homesAboveStore<=s.upperHomes)
      assert.ok(s.homesAboveStore<=s.aboveStore&&s.aboveStore<=s.upper)
      assert.equal(s.upper+s.buildings,s.floors)
    }
    for(const [key,sum] of Object.entries(totals))assert.equal(stops.reduce((n,s)=>n+s[key],0),sum,key)
  }
  for(const s of current.stops){
    assert.equal(s.checked,s.floors)
    assert.equal(s.blocked+s.outOfReach,0)
    for(const key of ['beds','kitchens','bath'])assert.equal(s[key],s.homes)
    assert.ok(s.shower<=s.bath)
  }
  for(const group of [current.layouts,current.households])
    assert.equal(Object.values(group).reduce((n,count)=>n+count,0),current.totals.homes)
})

test('search, categories, review marks, and follow-ups filter the original evidence independently',()=>{
  assert.deepEqual(select({search:'8 MiB'}).map(i=>i.id),['SAV-07'])
  assert.deepEqual(select({search:'sav-01'}).map(i=>i.id),['SAV-01'])
  assert.deepEqual(select({area:'SAV',priority:'P0',updates:new Set(Object.keys(changes))}).map(i=>i.id).sort(),
    ['SAV-01','SAV-02','SAV-03','SAV-04','SAV-05','SAV-06','SAV-07'])
  assert.deepEqual(select({area:'SAV',search:'SAV 01',priority:'P0',updates:new Set(Object.keys(changes))}).map(i=>i.id),['SAV-01'])
  assert(select({area:'WLD'}).every(i=>category(i)==='WLD'))
  const checked=new Set(['PRD-01'])
  assert.equal(select({review:'Reviewed'},checked).length,1)
  assert.equal(select({review:'Unread'},checked).length,index.size-1)
  const data=csv([index.get('PRD-01'),index.get('SAV-01')],checked,changes)
  assert.match(data,/"Yes"\r\n"SAV-01"/)
  assert(data.includes(changes['SAV-01'][1]))
  assert(data.endsWith('"No"'))
})
