import { launchReview } from '../Elsewhere/tools/check.cjs';
// Fault injection uses a new offline browser profile and a synthetic survivor.
// All feature overrides are confined to this browser process.
import sharp from 'sharp'
import {createRequire} from 'node:module'
import {readFile,mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {resolve,join} from 'node:path'
import {pathToFileURL} from 'node:url'
const {chromium}=createRequire(import.meta.url)('playwright')
const dir=resolve(process.env.ELSEWHERE_REVIEW||join('dist','review','recovery-'+Date.now()))
await mkdir(dir,{recursive:true})
const url=pathToFileURL(resolve('dist/Elsewhere 3D.html')).href+'?capture=off'
const manifest=JSON.parse(await readFile('dist/game-manifest.json','utf8'))
const browser=await launchReview(chromium, {channel:process.env.ELSEWHERE_BROWSER||'chrome',headless:true,
  args:['--disable-background-timer-throttling','--disable-renderer-backgrounding']})
const ctx=await browser.newContext({viewport:{width:1280,height:720},offline:true,acceptDownloads:true})
const page=await ctx.newPage()
page.setDefaultTimeout(30000)
const result={build:manifest.build,generator:manifest.generator,passed:false,checks:[],errors:[]}
page.on('pageerror',e=>result.errors.push(e.message.slice(0,300)))
page.on('console',m=>{if(m.type()==='error')result.errors.push(m.text().slice(0,300))})
const at=performance.now()
function step(name){result.checks.push({name,ms:Math.round(performance.now()-at)});console.log(result.checks.at(-1))}
const visible=selector=>page.locator(selector+':visible').first()
const cmd=id=>visible('[data-do="'+id+'"]').click()
async function shot(name){
  const pixels=await page.screenshot({path:join(dir,name+'.png'),timeout:15000})
  if(!['explore','photo','horde','arrival'].includes(name))return
  // Sample the scene between the HUD elements, away from the character,
  // reticle and captions. A blank canvas with a live HUD is still a failure.
  const regions=[{left:280,top:177},{left:808,top:298}]
  const contrast=await Promise.all(regions.map(async region=>{
    const crop=await sharp(pixels).extract({...region,width:198,height:150}).removeAlpha().png().toBuffer()
    const {channels}=await sharp(crop).stats()
    return Math.max(...channels.map(c=>c.stdev))
  }))
  assert.ok(Math.max(...contrast)>3,name+' should contain rendered scenery')
}
const file=async(id,name)=>{
  const [job]=await Promise.all([page.waitForEvent('download'),cmd(id)])
  await job.saveAs(join(dir,name))
  return readFile(join(dir,name),'utf8')
}
async function graphics(selector,kind,delay=250){
  const report=await page.locator(selector).evaluate((c,{delay,kind})=>new Promise((resolve,reject)=>{
    const gl=c.getContext('webgl2'),ext=gl.getExtension('WEBGL_lose_context')
    if(!ext){reject(Error('The browser cannot test context loss.'));return}
    const overlay=document.querySelector('#graphicsPause')
    const start=performance.now(),timer=setTimeout(()=>reject(Error('Graphics did not recover')),60000)
    let restored,paints=0,covered=false
    function check(){
      const waiting=c.id==='game'&&!overlay.hidden
      if(waiting){
        paints++
        if(overlay.getClientRects().length)covered=true
        if(kind==='travel'&&document.querySelector('#loading').hidden){
          reject(Error('Travel completed without a rendered checkpoint'))
          return
        }
      }
      if(!restored||waiting){requestAnimationFrame(check);return}
      clearTimeout(timer)
      resolve({event:Math.round(restored-start),ready:Math.round(performance.now()-start),paints,covered})
    }
    c.addEventListener('webglcontextlost',e=>{
      if(!e.defaultPrevented){reject(Error('Graphics loss was not handled'));return}
      setTimeout(()=>ext.restoreContext(),delay)
      requestAnimationFrame(check)
    },{once:true})
    c.addEventListener('webglcontextrestored',()=>{restored=performance.now()},{once:true})
    ext.loseContext()
  }),{delay,kind})
  if(selector==='#game')assert.ok(report.covered&&report.paints>0,kind+' recovery overlay')
  await page.waitForTimeout(350)
  if(kind==='explore'||kind==='horde'){
    // Restoring graphics must never drop the player straight into danger.
    assert.equal(await page.locator('#hud').isHidden(),true)
    await visible('[data-do="resume"]').waitFor()
    await cmd('resume')
    await ready()
    await page.waitForTimeout(350)
  }
  await shot(kind)
  step(kind+' context in '+report.event+' ms · ready in '+report.ready+' ms · '+report.paints+' recovery frames')
}
const ready=async()=>page.locator('#hud:not([hidden])').waitFor({timeout:100000})
try{
  await page.goto(url,{timeout:120000})
  await page.evaluate(()=>{
    document.documentElement.requestFullscreen=async()=>{throw Error('denied')}
    Object.defineProperty(window,'AudioContext',{configurable:true,value:class{constructor(){throw Error('unavailable')}}})
  })
  await cmd('fullscreen')
  await page.locator('#runtimeHint').filter({hasText:'Fullscreen unavailable'}).waitFor()
  step('denied fullscreen and audio')
  await cmd('new')
  await page.locator('#stand canvas').waitFor()
  await page.waitForFunction(()=>document.querySelector('#stageStatus')?.textContent==='')
  await graphics('#stand canvas','preview')
  await cmd('mode:explore')
  await page.fill('#seed','#seed=Halcyon&x=0&y=0&z=16')
  await cmd('begin')
  await ready()
  await graphics('#game','explore')
  await page.keyboard.press('m')
  await page.locator('#fieldmap').waitFor()
  await cmd('atlas')
  await visible('[data-do="travel"]').waitFor()
  const frame=page.frameLocator('#atlas iframe')
  await frame.locator('[data-panel="places"]').click()
  await frame.locator('#search').fill('palace')
  await frame.locator('.nearby-entry').first().click()
  await frame.locator('#return-results').waitFor()
  await page.waitForFunction(()=>{
    const coords=document.querySelector('#where3d small')?.textContent
    return coords&&Math.abs(parseFloat(coords))>20
  })
  await cmd('travel')
  await page.locator('#loading:not([hidden])').waitFor()
  // Hold the context long enough for the worker to complete an arrival.
  await graphics('#game','travel',6500)
  await ready()
  await shot('arrival')
  await page.keyboard.press('Escape')
  await page.locator('#saveStatus').filter({hasText:'Saved on this device'}).waitFor()
  const state=JSON.parse(await file('export','arrived.json')).world.progress
  assert.equal(state.mode,'explore')
  assert.ok(Math.hypot(...state.p)>20)
  await cmd('resume')
  await ready()
  step('travel resumes on the far side and one Escape opens the saved destination')

  await page.evaluate(()=>{
    const c=document.querySelector('#game'),previous=c.toBlob
    c.toBlob=function(cb){c.toBlob=previous;cb(null)}
  })
  await page.keyboard.press('k')
  await page.locator('#retryPhoto').click()
  await page.locator('#photoDownload[href]').waitFor()
  step('retry failed photo encoding')
  await graphics('#game','photo')
  await page.locator('#photoDownload[href]').waitFor()
  await cmd('close')
  await ready()
  await page.keyboard.press('Escape')
  await page.locator('#saveStatus').filter({hasText:'Saved on this device'}).waitFor()
  await cmd('settings')
  await cmd('runtime')
  const body=page.locator('#reportBody')
  const clean=await body.inputValue()
  assert.equal(JSON.parse(clean).build,manifest.build)
  assert.ok(!clean.includes('Halcyon')&&!clean.includes('file:')&&!clean.includes('C:'))
  await page.locator('#reportIssue').selectOption('Saved games')
  await page.locator('#reportSeed').check()
  await page.locator('#reportMetrics').check()
  const explicit=await body.inputValue()
  assert.equal(JSON.parse(explicit).seed,'Halcyon')
  assert.equal(await file('reportFile','support.json'),explicit)
  await shot('diagnostics')
  step('opt-in diagnostic preview matches saved file')
  await cmd('close')
  await cmd('close')
  await cmd('home')
  await cmd('new')
  await cmd('mode:horde')
  await page.fill('#seed','Ember-Field')
  await cmd('begin')
  await ready()
  await graphics('#game','horde')
  await page.keyboard.press('Escape')
  await page.locator('#saveStatus').filter({hasText:'Saved on this device'}).waitFor()
  await cmd('home')
  await visible('[data-do="new"]').waitFor()
  await page.addInitScript(()=>{
    const context=HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext=function(kind,...args){
      return kind==='webgl2'?null:context.call(this,kind,...args)
    }
    Object.defineProperty(window,'Worker',{value:undefined})
  })
  await page.reload({timeout:120000})
  await cmd('new')
  await page.locator('#panel [role=alert]').filter({hasText:'WebGL 2'}).waitFor()
  await shot('unsupported')
  await page.locator('#panel [data-do=saves]').click()
  const raw=await file('archive:1','safe-backup.json')
  assert.equal(JSON.parse(raw).world.progress.mode,'explore')
  assert.equal(JSON.parse(raw).world.generator,manifest.generator)
  step('back up an existing survivor without WebGL or workers')
  assert.deepEqual(result.errors,[])
  result.passed=true
}catch(error){
  result.failure=error.message.slice(0,500)
  await shot('failure').catch(()=>{})
  throw error
}finally{
  await browser.close()
  await writeFile(join(dir,'recovery.json'),JSON.stringify(result,null,2)+'\n')
}
