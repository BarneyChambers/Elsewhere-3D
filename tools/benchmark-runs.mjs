import { launchReview } from '../Elsewhere/tools/check.cjs';
// Run independent browser processes so each trial must bring up its own GL
// resources. Preserve raw exports even if a comparison has to reject one.
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {mkdir,readFile,writeFile} from 'node:fs/promises'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {compareTrials,validateTrial} from './compare-timings.mjs'
const {chromium}=createRequire(import.meta.url)('playwright')
const dist=resolve('dist')
const manifest=JSON.parse(await readFile(join(dist,'game-manifest.json'),'utf8'))
const dir=resolve(process.env.ELSEWHERE_REVIEW||join(dist,'review','timings-'+Date.now()))
const count=Number(process.argv.find(v=>v.startsWith('--runs='))?.slice(7)||5)
assert.ok(Number.isInteger(count)&&count>=1&&count<=20,'Expected --runs=1 through 20')
await mkdir(dir,{recursive:true})
const data=[]
async function trial(i,profile){
  const file=join(dir,profile+'-'+i)
  const browser=await launchReview(chromium, {headless:true,channel:process.env.ELSEWHERE_BROWSER||'chrome',
    args:['--disable-background-timer-throttling','--disable-renderer-backgrounding']})
  const problems=[]
  try{
    const context=await browser.newContext({acceptDownloads:true,offline:true,viewport:{width:1280,height:720}})
    const page=await context.newPage()
    page.setDefaultTimeout(135000)
    page.on('pageerror',e=>problems.push(e.message))
    page.on('request',r=>{if(/^https?:/.test(r.url()))problems.push('Network request')})
    const uri=pathToFileURL(join(dist,'Elsewhere 3D.html'))
    uri.search=new URLSearchParams({capture:'off',benchmark:'Ember-Field',profile})
    await page.goto(uri.href)
    const button=page.locator('[data-do="timings"]:visible').first()
    await button.waitFor()
    assert.equal(await page.evaluate(()=>!!document.pointerLockElement),false)
    await page.screenshot({path:file+'.png'})
    const [job]=await Promise.all([page.waitForEvent('download'),button.click()])
    await job.saveAs(file+'.json')
    const run=JSON.parse(await readFile(file+'.json','utf8'))
    assert.deepEqual(problems,[])
    assert.equal(run.build,manifest.build)
    assert.equal(run.generator,manifest.generator)
    assert.equal(run.environment.profile,profile)
    console.log(profile,i,run.status,run.flags,run.mean,run.low,run.graphics?.gpu)
    validateTrial(run)
    data.push(run)
  }finally{await browser.close()}
}
for(let i=1;i<=count;i++){
  for(const profile of i%2?['ordinary','gpu']:['gpu','ordinary'])await trial(i,profile)
}
const result=compareTrials(data,{instrumentCost:true})
await writeFile(join(dir,'summary.json'),JSON.stringify(result,null,2)+'\n')
console.log(result.ordinary.medianFps,result.gpu.medianFps,result.fpsChangePercent,dir)
