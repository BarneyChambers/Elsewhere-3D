import { launchReview } from '../Elsewhere/tools/check.cjs';
// Run against packaged files only. All browser contexts are temporary and
// offline. No storage injection, real profiles or pointer capture.
import assert from 'node:assert/strict'
import {readFile,writeFile,mkdir,mkdtemp,copyFile,unlink,rmdir} from 'node:fs/promises'
import {createRequire} from 'node:module'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {readWorldSave} from '../Elsewhere/src/saves.js'
import {verifyPlayerGuide} from './player-help.mjs'

const {chromium}=createRequire(import.meta.url)('playwright')
const dist=resolve('dist')
const guide='Start here.html',game='Elsewhere 3D.html'
const release=JSON.parse(await readFile(join(dist,'game-manifest.json'),'utf8'))
verifyPlayerGuide(release,await readFile(join(dist,guide),'utf8'))
const out=resolve(process.env.ELSEWHERE_REVIEW||join('dist','review','help-'+Date.now()))
await mkdir(out,{recursive:true})
const moved=await mkdtemp(join(out,'moved-'))
for(const name of [guide,game])await copyFile(join(dist,name),join(moved,name))
const report={version:release.version,build:release.build,passed:false,steps:[],errors:[]}
const browser=await launchReview(chromium, {channel:process.env.ELSEWHERE_BROWSER||'chrome',headless:true})
const note=text=>{report.steps.push(text);console.log(text)}
const shot=(page,name)=>page.screenshot({path:join(out,name+'.png')})
const press=(page,key)=>page.keyboard.press(key)
const button=(page,name)=>page.getByRole('button',{name,exact:true}).first()
const choose=(page,name)=>button(page,name).click()
const ready=page=>page.locator('#hud:not([hidden])').waitFor({timeout:180000})
const visit=(base,name)=>pathToFileURL(join(base,name)).href+'?capture=off'

async function clean(scripts=true){
  const context=await browser.newContext({offline:true,acceptDownloads:true,javaScriptEnabled:scripts,
    viewport:{width:1280,height:760},reducedMotion:'reduce'})
  context.on('request',request=>{
    if(/^https?:/.test(request.url()))report.errors.push('Unexpected network request')
  })
  const page=await context.newPage()
  page.setDefaultTimeout(35000)
  page.setDefaultNavigationTimeout(120000)
  page.on('websocket',()=>report.errors.push('Unexpected network connection'))
  page.on('pageerror',error=>report.errors.push(error.message.slice(0,240)))
  page.on('console',msg=>{if(msg.type()==='error')report.errors.push(msg.text().slice(0,240))})
  return page
}

async function open(page,base){
  await page.goto(visit(base,guide))
  const start=page.getByRole('link',{name:'Open game with drag controls'})
  assert.equal(await start.getAttribute('href'),'./Elsewhere%203D.html?capture=off')
  await start.click()
  await page.waitForURL(visit(base,game))
  await button(page,'New game').waitFor()
  await choose(page,'Saved games')
  await page.getByText('No survivors yet.').waitFor()
  await press(page,'Escape')
  note((base===dist?'Original':'Moved')+' file opened from the sheet in a clean profile')
}

async function tune(page,first){
  await choose(page,'Settings')
  const quality=page.getByRole('combobox',{name:'Graphics',exact:true})
  await quality.selectOption({label:'Performance'})
  await page.getByLabel('Adaptive resolution',{exact:true}).check()
  await page.getByLabel('Capture mouse',{exact:true}).uncheck()
  await page.getByRole('checkbox',{name:'Mute sound',exact:true}).check()
  await page.getByRole('combobox',{name:'Camera movement',exact:true}).selectOption({label:'Reduced'})
  await page.getByRole('combobox',{name:'Flash effects',exact:true}).selectOption({label:'Reduced'})
  if(first){
    note('Graphics and motion options are available through Settings')
    await choose(page,'Keyboard controls')
    await page.getByLabel('Find a control').fill('Move forward')
    const key=page.getByRole('button',{name:/Move forward · Second key · Add/})
    await key.focus()
    await press(page,'Enter')
    await page.getByText('Waiting for a key…').waitFor()
    await press(page,'Numpad1')
    await page.getByRole('button',{name:/Move forward · Second key · Num 1/}).waitFor()
    await shot(page,'bindings')
    await press(page,'Escape')
  }
  await choose(page,'Done')
  if(first){
    await page.reload()
    await choose(page,'Settings')
    assert.equal(await quality.inputValue(),'0')
    assert(!await page.getByLabel('Capture mouse',{exact:true}).isChecked())
    await choose(page,'Browser & diagnostics')
    const diagnostic=JSON.parse(await page.locator('#reportBody').inputValue())
    assert.equal(diagnostic.build,release.build)
    assert(!Object.hasOwn(diagnostic,'seed'))
    await press(page,'Escape')
    await choose(page,'Done')
    note('Lower detail, controls and local diagnostics survive a reload')
  }
}

async function fieldGuide(page){
  await choose(page,'Field guide')
  for(const id of ['playerHelp','help-restore','help-issues']){
    const summary=page.locator('#'+id+' > summary')
    await summary.focus()
    await press(page,'Enter')
    await page.locator('#'+id+'[open]').waitFor()
  }
  assert((await page.locator('#help-restore').innerText()).includes('Open as a copy'))
  assert((await page.locator('#help-issues').innerText()).includes(release.version))
  await shot(page,'field-guide')
  await page.locator('#playerHelp > summary').click()
  await page.getByRole('heading',{name:'Controls',exact:true}).waitFor()
  await page.getByLabel('Find a control').fill('Move forward')
  assert.match(await page.locator('[data-action=forward]').first().innerText(),/Num 1/)
  await press(page,'Escape')
  note('Keyboard finds recovery, dated limitations and the new assignment')
}

async function pause(page){
  await ready(page)
  await press(page,'Escape')
  await page.getByText('Saved on this device',{exact:false}).first().waitFor()
}
async function download(page,name,action){
  const [job]=await Promise.all([page.waitForEvent('download'),action()])
  assert.match(job.suggestedFilename(),/^Elsewhere-3D-backup-\d{4}-\d\d-\d\dT\d{9}Z-(?:run-\d+|copy-[a-f0-9]{8})-[a-f0-9]{8}\.json$/)
  const path=join(out,name+'.json')
  await job.saveAs(path)
  const {progress}=await readWorldSave(await readFile(path,'utf8'))
  assert.equal(progress.seed,'Halcyon')
  assert.equal(progress.mode,'explore')
  assert(progress.bag&&progress.outfit&&Number.isFinite(progress.nonce))
  const reference=progress.slot?'copy-'+progress.slot.slice(0,8):'run-'+progress.nonce
  assert.ok(job.suggestedFilename().includes('-'+reference+'-'))
  return {path,progress}
}

let page
try{
  page=await clean(false)
  await page.goto(visit(dist,guide))
  await page.getByRole('heading',{name:'First game and recovery'}).waitFor()
  await shot(page,'start')
  await page.setViewportSize({width:390,height:740})
  await page.getByRole('navigation').getByText('Find a missing local save').click()
  await page.getByText(/Look in Saved games/).first().waitFor()
  await shot(page,'missing')
  assert(page.url().includes('?capture=off#missing'))
  await page.context().close()
  note('The guide and its recovery links work offline with JavaScript disabled')

  page=await clean()
  await open(page,dist)
  await tune(page,true)
  await fieldGuide(page)
  await choose(page,'New game')
  await page.getByRole('button',{name:/^Exploration/}).first().click()
  await page.getByLabel('World seed or Elsewhere link').fill('Halcyon')
  await choose(page,'Start game')
  await ready(page)
  await page.keyboard.down('Numpad1')
  await page.waitForTimeout(700)
  await page.keyboard.up('Numpad1')
  await pause(page)
  const backup=await download(page,'first',()=>choose(page,'Export save'))
  await choose(page,'Save and quit')
  await page.locator('#messages').filter({hasText:backup.progress.town}).waitFor()
  await choose(page,'New game')
  await page.getByLabel('World seed or Elsewhere link').fill('Wintercove')
  await choose(page,'Export latest save')
  const source=await page.locator('.save-review').innerText()
  assert(source.includes('Halcyon')&&!source.includes('Wintercove'))
  const last=await download(page,'latest',()=>choose(page,'Export save'))
  assert.equal(last.progress.nonce,backup.progress.nonce)
  await press(page,'Escape')
  assert.equal(await page.locator('#seed').inputValue(),'Wintercove')
  await press(page,'Escape')
  await choose(page,'Saved games')
  const archived=await download(page,'archive',()=>page.getByRole('button',{name:/^Export save 1/}).click())
  assert.equal(archived.progress.slot,backup.progress.slot)
  await page.context().close()
  note('A solo game exported from Pause and Saved games')

  page=await clean()
  await open(page,moved)
  await tune(page,false)
  await choose(page,'Saved games')
  const [picker]=await Promise.all([page.waitForEvent('filechooser'),choose(page,'Load file')])
  await picker.setFiles(backup.path)
  await page.getByRole('heading',{name:'Import survivor'}).waitFor()
  await shot(page,'import')
  await choose(page,'Open as a copy')
  await pause(page)
  const {progress}=await download(page,'restored',()=>choose(page,'Export save'))
  assert.notEqual(progress.slot,backup.progress.slot)
  for(const key of ['nonce','mode','seed','outfit','bag'])assert.deepEqual(progress[key],backup.progress[key],key)
  assert(Math.hypot(...progress.p.map((v,i)=>v-backup.progress.p[i]))<8)
  await choose(page,'Save and quit')
  await button(page,'New game').waitFor()
  await page.reload()
  await choose(page,'Saved games')
  await page.getByRole('button',{name:/^Export save 1/}).waitFor()
  await shot(page,'recovered')
  note('The moved game restored a separate survivor and retained the new save after a reload')
  assert.deepEqual(report.errors,[])
  report.passed=true
}catch(error){
  report.errors.push(error.message.slice(0,850))
  if(page&&!page.isClosed())await shot(page,'failure').catch(()=>{})
  throw error
}finally{
  await browser.close()
  await writeFile(join(out,'help-review.json'),JSON.stringify(report,null,2)+'\n')
  for(const name of [guide,game])await unlink(join(moved,name))
  await rmdir(moved)
  console.log('Review folder '+out)
}
