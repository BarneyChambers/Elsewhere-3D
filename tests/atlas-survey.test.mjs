import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {point,line,polygon,rect,centerBox,HALF} from '../src/geo.js'
import {World} from '../Elsewhere/src/world.js'
import {inventory} from '../Elsewhere/tools/feature-inventory.mjs'
import {mapRecords} from '../src/tiles.js'
import {compareGeometry,surveyPoint,tolerance,refits,rotating,seam} from '../tools/atlas-geometry.mjs'
import {buildReport,changes,verifyCoverage} from '../tools/atlas-survey.mjs'

const url=f=>new URL('../'+f,import.meta.url)
const read=f=>JSON.parse(readFileSync(url(f)))
const archive=read('Elsewhere/docs/feature-inventory.json'),policy=read('docs/Atlas-coverage.json')
const baseline=read('docs/Atlas-sample.json'),rows=read('docs/Atlas-corpus.json')

test('the N-297 survey still requires the mapped bore east of the deck and its physical surface',()=>{
  const row=rows.find(r=>r.name==='viaduct')
  const bore=row.surfaces.find(([,,kind])=>kind==='tunnel')
  assert.deepEqual(bore,[1,0,'tunnel','p0/-8/3~p1/-32/13:502'])
  assert.throws(()=>surveyPoint({...row,surfaces:[[0,0,bore[2],bore[3]]]}),/Missing tunnel/)
  assert.throws(()=>surveyPoint({...row,surfaces:[[0,0,'tunnel',row.source]]}),/Missing tunnel/)
})

test('both camera and game surveys require explicit tag decisions with live source paths',()=>{
  assert.ok(rows.length>=32)
  assert.equal(new Set(rows.map(s=>s.name)).size,rows.length)
  for(const kind of ['city','suburb','village','dairy','forest','desert','cirque','coast','flats','gorge','metro','rail'])
    assert.ok(rows.find(r=>r.name===kind)?.source)
  assert.deepEqual(baseline.geometry.samples.map(s=>s.name),rows.concat(rotating(1)).map(s=>s.name))
  assert.notDeepEqual(rotating(1),rotating(2))
  assert.throws(()=>rotating(NaN))
  for(const g of policy.groups)assert.ok(existsSync(url(g.source)),g.source)
  assert.equal(baseline.archive,archive.source)
  assert.deepEqual(baseline.delta,changes(archive,baseline.review))
  assert.deepEqual(baseline.tolerance,tolerance)
  const surveys=[baseline.review,baseline.geometry.inventory]
  assert.deepEqual(verifyCoverage(policy,surveys,[archive]),baseline.coverage)
  const fake={keys:{unplanned:2},values:{'highway=unplanned':1}}
  assert.throws(()=>verifyCoverage(policy,[...surveys,fake]),/unplanned/)
  const modified=structuredClone(surveys)
  for(const s of modified)delete s.values['building=house']
  assert.throws(()=>verifyCoverage(policy,modified,surveys),/Lost physical class/)
  assert.throws(()=>buildReport('x',{...baseline.review,windows:0},baseline.geometry,archive,policy),/cameras differ/)
})

test('the western approach records physical holdings, water and paths in the atlas survey',()=>{
  const seed='Sorrel-1UOCYIS'
  const features=new World(seed).query(centerBox([5191576,-9859460],422),19).filter(f=>f.fringe)
  const sample=inventory([{features,seed}])
  const decisions=verifyCoverage(policy,[sample])
  assert.equal(sample.keys['elsewhere:site'],1)
  assert.ok(sample.values['landuse=quarry']&&sample.values['access=destination'])
  for(const [field,key] of [['keys','elsewhere:site'],['values','man_made=water_tower'],['values','highway=path']]){
    assert.equal(sample[field][key],1,key)
    const without=structuredClone(sample)
    delete without[field][key]
    assert.throws(()=>verifyCoverage(policy,[without],[sample]),/Lost physical class/)
  }
  assert.deepEqual(decisions,baseline.coverage)
})

test('a fresh cross of five tower sectors preserves the public lift, both orders and all four edges',()=>{
  const windows=[],row=rows.find(r=>r.name==='tower')
  const result=surveyPoint(row,windows)
  assert.equal(windows.length,5)
  assert.ok(result.counts.lines>0&&result.counts.area>0&&result.counts.point>0)
  assert.ok(result.heightError<=tolerance.seam)
  verifyCoverage(policy,windows.map(w=>({keys:Object.fromEntries(w.features.flatMap(f=>Object.entries(f.tags))),values:{}})))
})

test('normalised road re-entry, holes and multiple cuts detect actual movement, omission and duplication',()=>{
  const origin=[19741568,-6197760],box=centerBox(origin,HALF)
  const at=(x,z)=>[x+origin[0],z+origin[1]]
  const ring=(x,w)=>rect(at(x,0),[1,0],w,32)
  const structure={start:33}
  const fs=[point('p',at(5,0),{name:'shop'}),
    line('road',[at(-90,0),at(0,0),at(100,0),at(100,45),at(22,52)],{highway:'primary'},{structure}),
    polygon('court',ring(0,60),{building:'yes'},{holes:[ring(0,15).map(p=>[p[0],origin[1]+(p[1]-origin[1])*.44])]}),
    polygon('field',ring(58,30),{landuse:'meadow'})]
  const features=mapRecords(fs,box)
  assert.equal(features.filter(f=>f.id==='road').length,2)
  const issues=items=>compareGeometry(fs,{origin,features:items}).issues
  assert.deepEqual(issues(features),[])
  for(const f of features){
    assert.ok(issues(features.filter(a=>a!==f)).length,f.id)
    assert.ok(issues([...features,f]).length,f.id)
  }
  for(const [id,change] of [['p',f=>f.p[0][0]+=.1],['road',f=>f.p[1][1]+=2],['court',f=>f.holes=[]],
    ['field',f=>f.p[0][0]+=3],['road',f=>f.structure.start++],['p',f=>f.p[0][0]=NaN]]){
    const sample=structuredClone(features)
    change(sample.find(f=>f.id===id))
    assert.ok(issues(sample).length,id)
  }
  assert.throws(()=>refits(fs,fs.slice(1),box),/Omitted/)
  assert.throws(()=>refits(fs,[point('p',at(6,0),{}),...fs.slice(1)],box),/Unclassified/)
  const d={origin,heights:new Float32Array(65*65)}
  const right={origin:at(128,0),heights:new Float32Array(65*65)}
  right.heights[65*32]=1
  assert.ok(seam(d,right)>tolerance.seam)
})

test('survey parts cover every original camera and sector exactly once and reject mismatched reports',async()=>{
  const {planSurvey,combineSurvey}=await import('../tools/atlas-survey.mjs')
  const sites=rows.concat(rotating(1))
  const cameras=['a','a','b','a','c','d','e','e','f','g'].map(seed=>({seed}))
  const plan=planSurvey({sites,cameras,round:1,archiveRound:7,game:'game',source:'atlas'},6)
  assert.deepEqual(plan.flatMap(p=>p.runs.flat()).map(c=>c.seed).sort(),cameras.map(c=>c.seed).sort())
  assert.equal(plan.flatMap(p=>p.runs).length,8)
  // A stored camera inventory must never remove a geometry sample or change
  // its index. Parts from a fresh replay cannot satisfy the cached plan.
  const input={sites,cameras,round:1,archiveRound:7,game:'game',source:'atlas'}
  const fresh=planSurvey(input,8),cached=planSurvey({...input,cameras:[]},8)
  assert.deepEqual(cached.map(p=>p.rows),fresh.map(p=>p.rows))
  assert.notEqual(cached[0].signature,fresh[0].signature)
  assert.deepEqual(cached.flatMap(p=>p.indices).sort((a,b)=>a-b),sites.map((_,i)=>i))
  for(const part of cached){
    assert.equal(part.runs.length,0)
    assert.deepEqual(part.rows,part.indices.map(i=>sites[i]))
  }
  const inv=windows=>({windows,keys:{place:windows},values:{}})
  const parts=plan.map(({id,signature,rows,runs})=>({id,signature,review:inv(runs.flat().length),
    geometry:{samples:rows.map(({name})=>({name})),inventory:inv(rows.length*5)}}))
  const result=combineSurvey(plan,parts.slice().reverse())
  assert.deepEqual(result.geometry.samples.map(r=>r.name),sites.map(r=>r.name))
  assert.equal(result.geometry.inventory.windows,210)
  assert.equal(result.review.seeds,7)
  assert.equal(result.review.keys.place,10)
  assert.throws(()=>combineSurvey(plan,parts.slice(1)),/Incomplete/)
  assert.throws(()=>combineSurvey(plan,[parts[1],...parts.slice(1)]),/mismatch/)
  for(const alter of [
    p=>{p.signature='stale'},p=>{p.geometry.samples.pop()},p=>{p.review.windows--},p=>{p.geometry.inventory.windows--}
  ]){
    const broken=structuredClone(parts)
    alter(broken[0])
    assert.throws(()=>combineSurvey(plan,broken))
  }
})
