import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {mkdir,mkdtemp,writeFile} from 'node:fs/promises'
import {createRequire} from 'node:module'
import {dirname,join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {launchReview} from '../../Elsewhere/tools/check.cjs'
import {decodeAppearance,modifiers} from '../../Elsewhere/characters/appearance.js'
import {entry,buildInspector} from './inspect.mjs'
import {facePages as totalPages,sheetLabels} from './inspect/catalogue.js'

// Rank similar face-control settings to guide a human review. A short
// distance can point to a repetition, but cannot establish a visual match.
const facialRegions=new Set(['head','asym','ears','forehead','chin','cheek','mouth','nose','eyes','eyebrows'])
function compareFaces(people){
  const controls=modifiers.filter(m=>!m.adult&&facialRegions.has(m.category)&&
    people.some(p=>(p.morphs[m.id]??m.default)!==m.default))
  const points=people.map(p=>controls.map(m=>((p.morphs[m.id]??m.default)-m.min)/(m.max-m.min)))
  const best=[]
  if(controls.length){
    for(let i=0;i<points.length;i++)for(let j=0;j<i;j++){
      let sum=0
      for(let k=0;k<controls.length;k++)sum+=(points[i][k]-points[j][k])**2
      const distance=Math.sqrt(sum/controls.length)
      if(best.length===8&&distance>=best[7].distance)continue
      best.push({seeds:[people[j].seed,people[i].seed],distance})
      best.sort((a,b)=>a.distance-b.distance)
      if(best.length>8)best.pop()
    }
  }
  return {facialControls:controls.length,distinctFaceSettings:new Set(points.map(p=>p.join(','))).size,
    nearestFaceSettings:best}
}

export function diversity(records){
  const people=records.map(r=>decodeAppearance(r.human))
  const values=fn=>people.map(fn)
  const frequencies=fn=>{
    const counts={}
    for(const key of values(fn))counts[key]=(counts[key]??0)+1
    return counts
  }
  const span=fn=>[Math.min(...values(fn)),Math.max(...values(fn))]
  return {people:people.length,distinctSeeds:new Set(values(p=>p.seed)).size,
    distinctMorphs:new Set(values(p=>JSON.stringify(Object.entries(p.morphs).sort()))).size,
    age:span(p=>p.morphs.age),weight:span(p=>p.morphs.weight),height:span(p=>p.morphs.height),
    tone:span(p=>p.style.tone),profiles:frequencies(p=>p.profile),hair:frequencies(p=>p.style.hair),
    ...compareFaces(people)}
}

async function screenshots(page,folder){
  const snap=file=>page.screenshot({path:join(folder,file+'.png')})
  await snap('portrait')
  await page.locator('[data-frame="Body"]').click()
  await page.selectOption('#clip','walk')
  await page.selectOption('#joint','upperarm_l')
  await page.check('#skeleton')
  await page.waitForFunction(()=>window.humanInspector.stats().calls>5)
  await snap('weights')
  await page.uncheck('#skeleton')
  await page.selectOption('#shade','Surface')
  await page.click('#audit')
  await snap('coverage')
  await page.click('#details .close')
  const timing=await page.evaluate(()=>window.humanInspector.measure())
  assert.ok(timing.animated.samples===30&&timing.generated.samples===24)
  await page.click('#details .close')
  return timing
}

export async function openInspector(context,report){
  const url=pathToFileURL(entry)
  url.searchParams.set('capture','off')
  context.on('request',r=>{if(/^https?:/.test(r.url()))report.network.push(new URL(r.url()).origin)})
  const page=await context.newPage()
  page.setDefaultTimeout(60000)
  page.on('pageerror',e=>report.errors.push(e.message.slice(0,1000)))
  page.on('console',m=>{if(m.type()==='error')report.errors.push(m.text().slice(0,1000))})
  page.on('websocket',s=>report.network.push(new URL(s.url()).origin))
  await page.addInitScript(()=>Object.defineProperty(Element.prototype,'requestPointerLock',{value:undefined}))
  await page.goto(url.href)
  await page.waitForFunction(()=>window.humanInspector?.stats()?.calls>0)
  return page
}

export async function reviewInspector(browser,folder,{facePages=totalPages}={}){
  if(!Number.isInteger(facePages)||facePages<1||facePages>totalPages)throw Error('Invalid page count')
  if(!folder){
    const review=resolve(dirname(entry),'review')
    await mkdir(review,{recursive:true})
    folder=await mkdtemp(join(review,'human-'))
  }else await mkdir(folder,{recursive:true})
  const viewport={width:1440,height:900}
  const report={passed:false,viewport,browser:browser.version(),errors:[],network:[],sheets:[]}
  const context=await browser.newContext({offline:true,serviceWorkers:'block',viewport})
  try{
    const page=await openInspector(context,report)
    report.manifest=await page.evaluate(()=>window.humanInspector.manifest)
    report.timing=await screenshots(page,folder)
    const faces=[]
    for(const id of Object.keys(sheetLabels)){
      const n=id==='faces'?facePages:1
      for(let i=0;i<n;i++){
        const {sample,png}=await page.evaluate(async({id,i})=>{
          const sample=await window.humanInspector.renderSheet(id,i)
          return {sample,png:document.getElementById('sheet').toDataURL('image/png').split(',')[1]}
        },{id,i})
        const file=id+(n>1?'-'+(i+1):'')+'.png'
        await writeFile(join(folder,file),Buffer.from(png,'base64'))
        report.sheets.push({file,...sample})
        if(id==='faces')faces.push(...sample.records)
        if(id==='eyes'){
          assert.equal(sample.transitions.length,5)
          for(const {axis,endpoints} of sample.transitions)
            assert.ok(endpoints>1,axis+' has no visible effect on the reference eye')
        }
        if(id==='ageing'){
          assert.equal(sample.transitions.length,2)
          for(const {axis,oneStep,endpoints} of sample.transitions){
            assert.ok(oneStep<.75,axis+' texture jumped by '+oneStep)
            assert.ok(endpoints>1,axis+' endpoints look identical')
          }
        }
        for(const [index,record] of sample.records.entries()){
          assert.ok(record.covered>=5,file+' blank tile '+index)
          assert.ok(record.heightMetres>0&&record.triangles>0,file+' empty geometry '+index)
        }
        assert.deepEqual(report.errors,[])
        console.log(file,sample.records.length,'samples',Math.round(sample.elapsedMs),'ms')
      }
    }
    report.population=diversity(faces)
    assert.equal(report.population.distinctSeeds,faces.length)
    assert.equal(report.population.distinctMorphs,faces.length)
    assert.equal(report.population.distinctFaceSettings,faces.length)
    assert.deepEqual(report.errors,[])
    assert.deepEqual(report.network,[])
    report.passed=true
    return {folder,report}
  }catch(error){
    report.errors.push(error.message.slice(0,1000))
    throw error
  }finally{
    await context.close().finally(()=>writeFile(join(folder,'human-review.json'),JSON.stringify(report,null,2)))
  }
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const flags=process.argv.slice(2),dir=flags.find(x=>!x.startsWith('--'))
  if(!existsSync(entry))await buildInspector()
  const {chromium}=createRequire(import.meta.url)('playwright')
  const browser=await launchReview(chromium,{channel:process.env.ELSEWHERE_BROWSER||'chrome',headless:true})
  try{
    const {folder,report}=await reviewInspector(browser,dir&&resolve(dir),{facePages:flags.includes('--quick')?1:totalPages})
    console.log(report.population.people+' faces reviewed · '+folder)
  }finally{await browser.close()}
}
