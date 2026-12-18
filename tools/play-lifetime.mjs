import { launchReview } from '../Elsewhere/tools/check.cjs';
// Offline lifetime trial on the built game. Use a fresh temporary profile,
// with no authentic users, browser state or remote servers.
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {createHash} from 'node:crypto'
import {mkdir,readFile,writeFile} from 'node:fs/promises'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {measurePageResources,readUsage} from './resource-probe.mjs'

const {chromium}=createRequire(import.meta.url)('playwright')
const dist=resolve(process.env.ELSEWHERE_DIST||'dist')
const report=resolve(process.env.ELSEWHERE_REVIEW||join(dist,'review','lifetime-'+Date.now()))
const manifest=JSON.parse(await readFile(join(dist,'game-manifest.json'),'utf8'))
const file=join(dist,'Elsewhere 3D.html')
assert.equal(createHash('sha256').update(await readFile(file)).digest('hex'),manifest.sha256)
const url=pathToFileURL(file).href+'?capture=off'
const cycles=Number(process.argv[2]??50),warmup=Number(process.argv[3]??3)
const emptyMenu=process.argv[4]==='--empty-menu'
assert.ok(!process.argv[4]||emptyMenu,'Use --empty-menu to remove each synthetic save in this isolated context')
assert.ok([cycles,warmup].every(n=>Number.isInteger(n)&&n>0&&n<=200),'Expected cycles and warm-up counts from 1 to 200')
const out={
  manifest,began:new Date().toISOString(),cycles,warmup,emptyMenu,rows:[],errors:[],network:[],completed:false
}
await mkdir(report,{recursive:true})
const flush=()=>writeFile(join(report,'lifetime.json'),JSON.stringify(out,null,2)+'\n')
const browser=await launchReview(chromium, {headless:true,channel:process.env.ELSEWHERE_BROWSER||'chrome',
  args:['--disable-background-timer-throttling','--disable-renderer-backgrounding']})
const context=await browser.newContext({acceptDownloads:true,offline:true,viewport:{width:1280,height:720}})
const page=await context.newPage()
const cdp=await context.newCDPSession(page)
await page.addInitScript(measurePageResources)
page.setDefaultTimeout(90000)
page.on('pageerror',e=>out.errors.push(e.message))
page.on('crash',()=>out.errors.push('Renderer crashed'))
page.on('console',msg=>{if(msg.type()==='error')out.errors.push(msg.text().slice(0,500))})
context.on('request',request=>{if(/^https?:/.test(request.url()))out.network.push(new URL(request.url()).origin)})
const action=id=>page.locator('[data-do="'+id+'"]:visible').first()
const click=id=>action(id).click()
const hud=page.locator('#hud:not([hidden])')
const menu=async()=>{
  await action('new').waitFor()
  assert.equal(await page.locator('#home-footer b[title]').getAttribute('title'),manifest.build)
}
const begin=performance.now()
let stage
function log(step){
  stage=step
  console.log(Math.round(performance.now()-begin),step)
}
async function round(n){
  const start=performance.now()
  log('new '+n)
  await click('new')
  await click('mode:explore')
  await page.fill('#seed','#seed=Halcyon&x=0&y=0&z=16')
  await click('begin')
  await hud.waitFor({timeout:150000})
  log('atlas')
  await page.keyboard.press('m')
  await page.locator('#fieldmap').waitFor()
  await click('atlas')
  await action('pinAtlas').waitFor()
  const where=page.locator('#where3d')
  const origin=await where.textContent()
  const map=page.frameLocator('#atlas iframe').locator('#map')
  const rect=await map.boundingBox()
  assert.ok(rect?.width>600&&rect.height>300)
  const x=rect.x+rect.width*.63,y=rect.y+rect.height*.58
  await page.mouse.move(x,y)
  await page.mouse.down()
  await page.mouse.move(x-270,y-96,{steps:8})
  await page.mouse.up()
  await page.waitForFunction(origin=>document.getElementById('where3d')?.textContent!==origin,origin)
  await page.waitForTimeout(650)
  const destination=await where.textContent()
  assert.notEqual(destination,origin)
  log('travel '+destination)
  await click('travel')
  await hud.waitFor({timeout:150000})
  await page.keyboard.down('w')
  await page.waitForTimeout(500)
  await page.keyboard.up('w')
  log('photo')
  await page.keyboard.press('k')
  const photo=page.locator('#photoDownload[href]')
  await photo.waitFor()
  const [download]=await Promise.all([page.waitForEvent('download'),photo.click()])
  assert.equal(await download.failure(),null)
  await download.delete()
  await click('close')
  await hud.waitFor()
  const active=await readUsage(page,cdp,false)
  log('quit')
  const saving=performance.now()
  await page.keyboard.press('Escape')
  await page.locator('#saveStatus').filter({hasText:'Saved on this device'}).waitFor()
  const checkpointMs=Math.round(performance.now()-saving)
  await click('home')
  await menu()
  if(emptyMenu){
    // This context was created here without any user storage or profile.
    // Exercise the actual deletion path, with one synthetic survivor only.
    await click('saves')
    await action('removeRun:0').waitFor()
    const buttons=page.locator('[data-do^="removeRun:"]:visible')
    assert.equal(await buttons.count(),1)
    await click('removeRun:0')
    await click('deleteRun')
    await page.getByText('Deleted the selected survivor from this browser.',{exact:true}).waitFor()
    assert.equal(await buttons.count(),0)
    await click('close')
    await menu()
  }
  await page.waitForTimeout(1100)
  const home=await readUsage(page,cdp)
  out.rows.push({cycle:n,origin,destination,active,home,checkpointMs,elapsedMs:Math.round(performance.now()-start)})
  console.log('menu',n,home.dedicated,home.urls,home.listeners,home.bitmaps.live,home.textures.live,home.buffers.live,Math.round(home.heap/1048576))
  await flush()
  assert.ok(active.textures.created>0&&active.workers.created>0&&active.device)
  assert.ok(!home.locked&&!active.locked)
  assert.deepEqual(out.network,[])
  assert.deepEqual(out.errors,[])
}
try{
  out.browser=browser.version()
  await page.goto(url,{timeout:150000})
  await menu()
  for(let i=1-warmup;i<=cycles;i++)await round(i)
  out.completed=true
}catch(err){
  out.failure={stage,message:err.message?.slice(0,1600)}
  await page.screenshot({path:join(report,'failure.png'),timeout:12000}).catch(()=>{})
  throw err
}finally{
  out.ended=new Date().toISOString()
  await flush()
  await browser.close()
  console.log(report)
}
