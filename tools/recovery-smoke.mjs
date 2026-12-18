// Fault injection uses a new offline browser profile and a synthetic survivor.
// All feature overrides are confined to this browser process.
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
const browser=await chromium.launch({channel:process.env.ELSEWHERE_BROWSER||'chrome',headless:true,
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
const shot=name=>page.screenshot({path:join(dir,name+'.png'),timeout:5000})
const file=async(id,name)=>{
  const [job]=await Promise.all([page.waitForEvent('download'),cmd(id)])
  await job.saveAs(join(dir,name))
  return readFile(join(dir,name),'utf8')
}
async function graphics(selector,kind){
  const ms=await page.locator(selector).evaluate(c=>new Promise((resolve,reject)=>{
    const gl=c.getContext('webgl2'),ext=gl.getExtension('WEBGL_lose_context')
    if(!ext){reject(Error('The browser cannot test context loss.'));return}
    const start=performance.now(),timer=setTimeout(()=>reject(Error('Graphics did not recover')),12000)
    c.addEventListener('webglcontextlost',e=>{
      if(!e.defaultPrevented){reject(Error('Graphics loss was not handled'));return}
      setTimeout(()=>ext.restoreContext(),250)
    },{once:true})
    c.addEventListener('webglcontextrestored',()=>{
      clearTimeout(timer)
      requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(performance.now()-start)))
    },{once:true})
    ext.loseContext()
  }))
  await page.waitForTimeout(350)
  await shot(kind)
  step(kind+' restored in '+Math.round(ms)+' ms')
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
