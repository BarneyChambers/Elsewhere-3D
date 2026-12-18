import { launchReview } from '../Elsewhere/tools/check.cjs';
// A real-time, single-tab session against a built, unmodified offline game.
// Never attach to a running browser or a persistent player profile.
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {createHash} from 'node:crypto'
import {mkdir,readFile,writeFile,rename} from 'node:fs/promises'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {measurePageResources,readUsage} from './resource-probe.mjs'
import {enduranceSummary} from './endurance.mjs'
import {exportRun} from '../src/saves.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {tripState} from '../src/postcards.js'
import {readWorldSave} from '../Elsewhere/src/saves.js'
import {GENERATOR_ID} from '../Elsewhere/src/revision.js'

const {chromium}=createRequire(import.meta.url)('playwright')
const dist=resolve(process.env.ELSEWHERE_DIST||'dist')
const path=resolve(process.env.ELSEWHERE_REVIEW||join(dist,'review','endurance-'+Date.now()))
const manifest=JSON.parse(await readFile(join(dist,'game-manifest.json'),'utf8'))
const file=join(dist,'Elsewhere 3D.html')
const url=pathToFileURL(file).href+'?capture=off'
const minutes=Number(process.argv[2]||480)
const minimum=Number(process.argv[3]||1)
assert.ok(Number.isInteger(minimum)&&minimum>=1&&minimum<=4,'Choose one to four initial routes')
assert.ok(Number.isFinite(minutes)&&minutes>0&&minutes<=1440,'Expected minutes from 0 to 1440')
assert.equal(manifest.generator,GENERATOR_ID,'Use the atlas matching the release for the save controls')
assert.equal(createHash('sha256').update(await readFile(file)).digest('hex'),manifest.sha256)
await mkdir(path,{recursive:true})
const data={manifest,minutes,minimum,completed:false,cycles:0,elapsedMs:0,errors:[],network:[],
  samples:[],saves:[],imports:[],hordes:[],trips:[]}
const browser=await launchReview(chromium, {headless:true,channel:process.env.ELSEWHERE_BROWSER||'chrome',
  args:['--disable-background-timer-throttling','--disable-renderer-backgrounding']})
data.browser=browser.version()
const context=await browser.newContext({acceptDownloads:true,offline:true,viewport:{width:1280,height:720}})
const page=await context.newPage()
const cdp=await context.newCDPSession(page)
page.setDefaultTimeout(100000)
await page.addInitScript(measurePageResources)
await page.addInitScript(()=>{
  // No desktop capture even if a setting later changes.
  Element.prototype.requestPointerLock=()=>{throw Error('Unexpected pointer lock request')}
  addEventListener('webglcontextlost',()=>console.error('Graphics context lost'),true)
})
let stage='launch',begin
const ms=()=>begin==null?0:Math.round(performance.now()-begin)
const log=what=>{
  stage=what
  console.log(new Date().toISOString(),data.cycles+1,ms(),stage)
}
const problem=e=>data.errors.push({stage,ms:ms(),message:String(e).slice(0,500)})
page.on('crash',()=>problem('Renderer crash'))
page.on('pageerror',problem)
page.on('console',msg=>{if(msg.type()==='error')problem(msg.text())})
context.on('request',r=>{if(/^https?:/.test(r.url()))data.network.push(new URL(r.url()).origin)})
const action=id=>page.locator('[data-do="'+id+'"]:visible').first()
const click=id=>action(id).click()
const hud=page.locator('#hud:not([hidden])')
const menu=async()=>{
  await action('new').waitFor()
  assert.equal(await page.locator('#home-footer b[title]').getAttribute('title'),manifest.build)
}
const sample=async(phase,collect=false)=>{
  const usage=await readUsage(page,cdp,collect)
  data.samples.push({phase,cycle:data.cycles+1,elapsedMs:ms(),usage})
  assert.equal(usage.locked,false)
  assert.deepEqual(data.network,[])
  assert.deepEqual(data.errors,[])
}
const store=async(name,obj)=>{
  const temp=join(path,name+'.tmp')
  await writeFile(temp,JSON.stringify(obj,null,2)+'\n')
  await rename(temp,join(path,name+'.json'))
}
async function flush(){
  data.elapsedMs=ms()
  await store('endurance',data)
  await store('summary',enduranceSummary(data))
}
const wait=async n=>page.waitForTimeout(n)
const keep=async(key,n)=>{
  await page.keyboard.down(key)
  try{await wait(n)}finally{await page.keyboard.up(key)}
}
const suffix='/kitchen/3/left/household/cupboard/陶器棚'
const cupboard=i=>'p0/2/41/townhouse/visited/'+i+'/storeys/2/fixtures'+suffix
const controls=['market','camp','dairy','forest']
async function buildCampaign(cycle){
  const id=controls[cycle%controls.length]
  const start=JSON.parse(await readFile(new URL('../assets/postcards/'+id+'.json',import.meta.url),'utf8'))
  const state=tripState({[id]:{start}},id,false,9471+cycle)
  const visits=105000+5000*(cycle%4)
  // These synthetic cabinet IDs sit outside the playable controls. They
  // exercise real persistent stock records without adding visible props.
  for(let i=0;i<visits;i++)state.cache[cupboard(i)]=i%50?{}:{beans:1}
  validateSurvivor(state)
  const bytes=Buffer.byteLength(JSON.stringify(state))
  assert.ok(bytes>8*1024*1024&&bytes<32*1024*1024)
  const compact=await exportRun(state)
  assert.equal(JSON.parse(compact).format,'elsewhere.world/gzip-1')
  return {id,bytes,visits,seed:state.seed,nonce:state.nonce,town:state.town,
    file:{name:'campaign.json',mimeType:'application/json',buffer:Buffer.from(compact)}}
}
async function importCampaign(c){
  log('open '+c.id+' in '+c.town)
  const began=ms()
  await page.locator('#file').setInputFiles(c.file)
  await click('copyRun')
  await hud.waitFor({timeout:160000})
  data.imports.push({id:c.id,seed:c.seed,town:c.town,visits:c.visits,bytes:c.bytes,
    portableBytes:c.file.buffer.length,importMs:ms()-began})
  await sample('open')
}
async function pauseAndSave(phase,allowDeath=false){
  const t=ms()
  if(!allowDeath||await hud.isVisible())await page.keyboard.press('Escape')
  const message=page.locator('#saveStatus').filter({hasText:/Saved on this device|Save failed/})
  if(allowDeath){
    // The HUD disappears before the last attack animation has finished.
    // Wait for the final screen or a confirmed checkpoint before deciding.
    const died=action('retry')
    await message.or(died).first().waitFor()
    if(await died.isVisible())return null
  }else await message.waitFor()
  const checkpointMs=ms()-t
  const text=await message.textContent()
  assert.match(text,/Saved on this device/)
  const row={phase,cycle:data.cycles+1,checkpointMs,text}
  data.saves.push(row)
  await sample('checkpoint')
  return row
}
async function backup(c){
  log('checkpoint, export and restore')
  const row=await pauseAndSave('storm')
  assert.match(row.text,/MiB/)
  const began=ms()
  const [download]=await Promise.all([page.waitForEvent('download'),click('export')])
  try{
    assert.equal(await download.failure(),null)
    row.exportMs=ms()-began
    const text=await readFile(await download.path(),'utf8')
    row.fileBytes=Buffer.byteLength(text)
    assert.ok(row.fileBytes<=8*1024*1024)
    assert.equal(JSON.parse(text).format,'elsewhere.world/gzip-1')
    const restored=await readWorldSave(text)
    const state=validateSurvivor(restored.progress,restored.seed)
    assert.equal(restored.seed,c.seed)
    assert.equal(state.nonce,c.nonce)
    assert.equal(state.climateControl.sky,'Storm')
    for(let i=0;i<c.visits;i++){
      const stock=state.cache[cupboard(i)]
      assert.ok(stock&&Object.keys(stock).length===(i%50?0:1))
      if(!(i%50))assert.equal(stock.beans,1)
    }
    row.verifiedCupboards=c.visits
    row.restoreMs=ms()-began-row.exportMs
  }finally{await download.delete()}
  await sample('export')
  await click('home')
  await menu()
  await click('saves')
  await click('loadRun:0')
  await hud.waitFor({timeout:160000})
  await sample('resume')
}
async function storm(){
  log('apply storm')
  await pauseAndSave('arrival')
  await click('photo:sky')
  const weather=page.locator('[data-sky="Storm"]')
  await weather.click()
  await page.locator('[data-sky="Storm"][aria-pressed="true"]').waitFor()
  await click('use-sky')
  await hud.waitFor()
  await sample('weather')
  log('settlement in storm')
  for(let i=0;i<4;i++){
    await keep(i%2?'s':'w',4800)
    await keep(i<2?'a':'d',1900)
    await wait(700)
  }
  await sample('storm')
}
async function travel(cycle){
  log('open atlas')
  await page.keyboard.press('m')
  await page.locator('#fieldmap').waitFor()
  await click('atlas')
  await action('pinAtlas').waitFor()
  const where=page.locator('#where3d')
  const origin=await where.textContent()
  const map=page.frameLocator('#atlas iframe').locator('#map')
  const rect=await map.boundingBox()
  assert.ok(rect?.width>600&&rect.height>300)
  const dx=cycle%2?1:-1,dy=cycle%4<2?1:-1
  for(let i=0;i<3;i++){
    const x=rect.x+rect.width*.5,y=rect.y+rect.height*.5
    await page.mouse.move(x,y)
    await page.mouse.down()
    await page.mouse.move(x+dx*245,y+dy*86,{steps:12})
    await page.mouse.up()
    await wait(1600)
  }
  const destination=await where.textContent()
  assert.notEqual(destination,origin)
  await sample('atlas')
  log('travel '+destination)
  const t=ms()
  await click('travel')
  await hud.waitFor({timeout:160000})
  data.trips.push({origin,destination,travelMs:ms()-t})
  await sample('travel')
  for(let k=0;k<6;k++){
    await keep(k%3===0?'a':k%3===1?'w':'d',2900)
    await wait(450)
  }
  await sample('walk')
  await pauseAndSave('travel')
  await click('home')
  await menu()
  await sample('quit')
}
async function horde(cycle){
  log('horde')
  const seed=['Halcyon','Jacaranda','Northwick','RoadTrip'][cycle%4]
  await click('new')
  await click('mode:horde')
  const siege=cycle%2===1
  await page.locator('#siege').setChecked(siege)
  await page.fill('#seed',seed)
  await click('begin')
  await hud.waitFor({timeout:160000})
  const telemetry=page.locator('#telemetry')
  await telemetry.filter({hasText:/\d+ infected/}).waitFor()
  const text=await telemetry.innerText()
  const count=Number(text.match(/(\d+) infected/)?.[1])
  assert.ok(count>0,'Empty horde')
  const row={seed,siege,count,telemetry:text}
  data.hordes.push(row)
  await sample('spawn')
  const begin=ms()
  for(let i=0;ms()-begin<55000&&await hud.isVisible();i++){
    await keep(['s','a','w','d'][i%4],1800)
    if(!await hud.isVisible())break
    await wait(550)
  }
  row.playMs=ms()-begin
  await sample('horde')
  const reached=await pauseAndSave('horde',true)
  row.outcome=reached?'survived':'death'
  await click(reached?'home':'quit')
  await menu()
}
// Limit the catalogue so that growing numbers of deliberately retained
// players cannot mask changes in resource ownership between menu samples.
async function clearControls(){
  await click('saves')
  const entries=page.locator('[data-do^="removeRun:"]:visible')
  await action('removeRun:0').waitFor()
  const count=await entries.count()
  assert.ok(count>=1&&count<=2)
  for(let n=count;n>0;n--){
    await click('removeRun:0')
    await click('deleteRun')
    await page.getByText('Deleted the selected survivor from this browser.',{exact:true}).waitFor()
    assert.equal(await entries.count(),n-1)
  }
  await click('close')
  await menu()
}

try{
  await page.goto(url,{timeout:160000})
  await menu()
  await click('settings')
  await page.locator('[data-option="fps"]').check()
  await click('close')
  await menu()
  begin=performance.now()
  data.began=new Date().toISOString()
  await sample('menu',true)
  await flush()
  while(data.cycles<minimum||ms()<minutes*60000){
    const cycle=data.cycles
    log('prepare campaign')
    const c=await buildCampaign(cycle)
    await importCampaign(c)
    await storm()
    await backup(c)
    await flush()
    await travel(cycle)
    await flush()
    await horde(cycle)
    log('return to menu')
    await clearControls()
    await wait(1500)
    await sample('menu',true)
    const last=data.samples.at(-1).usage
    assert.ok(!last.dedicated&&!last.workers.live,'Worker survived exit')
    assert.ok(last.device&&last.textures.created>0&&last.workers.created>0)
    data.cycles++
    await flush()
    console.log('completed',data.cycles,Math.round(last.heap/1048576)+' MiB',last.listeners,'listeners')
  }
  data.completed=true
}catch(error){
  data.failure={stage,ms:ms(),message:error.message?.slice(0,2000)}
  await page.screenshot({path:join(path,'failure.png'),timeout:12000}).catch(()=>{})
  throw error
}finally{
  data.ended=new Date().toISOString()
  try{await flush()}finally{await browser.close()}
  console.log(path)
}
