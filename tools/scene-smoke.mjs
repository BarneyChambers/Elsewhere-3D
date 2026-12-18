import { launchReview } from '../Elsewhere/tools/check.cjs';
// Use only a fresh, offline synthetic run. The location and seed in a
// reproduction can be sensitive and never belong in an automatic report.
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {mkdir,readFile,writeFile} from 'node:fs/promises'
import {openScene,writeInspector} from './scene-inspector.mjs'

const {chromium}=createRequire(import.meta.url)('playwright')
const dir=resolve(process.env.ELSEWHERE_REVIEW||join('dist','review','scene-'+Date.now()))
await mkdir(dir,{recursive:true})
const release=JSON.parse(await readFile('dist/game-manifest.json','utf8'))
const result={build:release.build,source:release.source,atlas:release.atlas,generator:release.generator,passed:false,errors:[]}
const browser=await launchReview(chromium, {channel:process.env.ELSEWHERE_BROWSER||'chrome',headless:true})
const ctx=await browser.newContext({offline:true,acceptDownloads:true,reducedMotion:'reduce',viewport:{width:1440,height:900}})
const url=file=>pathToFileURL(resolve(file)).href+'?capture=off'
ctx.on('request',r=>{if(/^https?:/.test(r.url()))result.errors.push('Unexpected network request')})

async function visit(location){
  const p=await ctx.newPage()
  p.setDefaultTimeout(35000)
  p.on('pageerror',error=>result.errors.push(error.message.slice(0,300)))
  p.on('console',msg=>{if(msg.type()==='error')result.errors.push(msg.text().slice(0,300))})
  p.on('websocket',()=>result.errors.push('Unexpected network connection'))
  await p.goto(location,{timeout:120000})
  return p
}
async function download(p,target,name){
  const [job]=await Promise.all([p.waitForEvent('download'),target.click()])
  assert.equal(job.suggestedFilename(),'Elsewhere-scene.json')
  const file=join(dir,name+'.json')
  await job.saveAs(file)
  return file
}
const screenshot=(p,name)=>p.screenshot({path:join(dir,name+'.png')})

let p
try{
  p=await visit(url('dist/Elsewhere 3D.html')+'&inspect=on')
  const action=id=>p.locator('[data-do="'+id+'"]:visible').first().click()
  const field=id=>p.locator('[data-option="'+id+'"]')
  await action('settings')
  await action('runtime')
  assert.equal(await p.locator('#sceneTools').count(),0)
  await p.keyboard.press('Escape')
  await field('captureMouse').uncheck()
  await field('mute').check()
  await field('quality').selectOption('0')
  await p.keyboard.press('Escape')
  await action('new')
  await action('mode:horde')
  await p.fill('#seed','Halcyon')
  await action('begin')
  await p.locator('#hud:not([hidden])').waitFor({timeout:180000})
  await p.waitForTimeout(450)
  await p.keyboard.press('Escape')
  await action('settings')
  await action('runtime')
  const support=await p.locator('#reportBody').inputValue()
  assert(!Object.hasOwn(JSON.parse(support),'seed'))
  await p.locator('#sceneTools>summary').focus()
  await p.keyboard.press('Enter')
  await p.getByRole('button',{name:'Preview scene'}).click()
  await p.locator('#sceneBody').waitFor()
  assert.equal(await p.locator('#reportBody').inputValue(),support)
  await screenshot(p,'capture')
  const file=await download(p,p.getByRole('button',{name:'Save scene',exact:true}),'capture')
  const json=await readFile(file,'utf8')
  assert.equal(json,await p.locator('#sceneBody').inputValue())
  await p.close()
  const frame=openScene(file)
  const {report:r,mismatches}=frame
  for(const key of ['source','atlas','generator'])assert.equal(r[key],release[key])
  assert.equal(r.seed,'Halcyon')
  assert.equal(r.mode,'horde')
  assert(r.actors.length>0)
  assert.deepEqual(frame.view.cam.position.toArray(),r.camera.position)
  assert.deepEqual(frame.view.cam.quaternion.toArray(),r.camera.rotation)
  assert.equal(frame.space.waterClock,r.clock)
  Object.assign(result,{nonce:r.nonce,bytes:Buffer.byteLength(json),probes:r.probes.length,tiles:r.tiles.length,
    actors:r.actors.length,nearby:r.actorCount,mismatches})
  const inspector=writeInspector(frame,dir)
  p=await visit(url(inspector))
  const cursor=p.locator('#cursor')
  const at=await cursor.textContent()
  assert(at.includes(r.player.p[0].toFixed(2)))
  await screenshot(p,'inspector')
  await p.locator('#plan').focus()
  await p.keyboard.press('Shift+ArrowRight')
  assert.notEqual(at,await cursor.textContent())
  await p.keyboard.press('=')
  assert.equal(await p.locator('#scale').innerText(),'2×')
  await p.locator('#layer-solid').uncheck()
  if(r.actors.length>1)await p.locator('#agent').selectOption('1')
  await screenshot(p,'inspection')
  await p.locator('#center').click()
  assert.equal(at,await cursor.textContent())
  for(const width of [810,390,320]){
    await p.setViewportSize({width,height:850})
    await p.evaluate(()=>scrollTo(0,0))
    await screenshot(p,'inspector-'+width)
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth))
  }
  const copy=await download(p,p.getByRole('button',{name:'Save scene JSON'}),'reproduction')
  assert.equal(await readFile(copy,'utf8'),json)
  assert.deepEqual(mismatches,[])
  assert.deepEqual(result.errors,[])
  result.passed=true
  console.log(result.bytes+' bytes · '+result.probes+' matching probes · '+result.tiles+' tiles · '+result.actors+' captured infected')
}catch(error){
  result.errors.push(error.message.slice(0,700))
  if(p&&!p.isClosed())await screenshot(p,'failure').catch(()=>{})
  throw error
}finally{
  await browser.close()
  await writeFile(join(dir,'scene-review.json'),JSON.stringify(result,null,2)+'\n')
  console.log('Review folder '+dir)
}
