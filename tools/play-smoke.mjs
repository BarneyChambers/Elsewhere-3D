import { launchReview } from '../Elsewhere/tools/check.cjs';
// Clean-profile test of the shipped file. No app internals, real user state
// or remote services. Like net-browser, use a locally installed Playwright.
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {mkdir,readFile,writeFile} from 'node:fs/promises'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
const {chromium}=createRequire(import.meta.url)('playwright')
const dist=resolve('dist')
const manifest=JSON.parse(await readFile(join(dist,'game-manifest.json'),'utf8'))
const dir=resolve(process.env.ELSEWHERE_REVIEW||join(dist,'review','play-'+Date.now()))
await mkdir(dir,{recursive:true})
const url=pathToFileURL(join(dist,'Elsewhere 3D.html')).href+'?capture=off'
const evidence={build:manifest.build,source:manifest.source,atlas:manifest.atlas,generator:manifest.generator,
  began:new Date().toISOString(),steps:[],errors:[],network:[],runs:[],passed:false}
const begin=performance.now()
const record=(step,extra={})=>{
  const ms=Math.round(performance.now()-begin)
  evidence.steps.push({step,ms,...extra})
  console.log(ms,step)
}
const browser=await launchReview(chromium, {headless:true,channel:process.env.ELSEWHERE_BROWSER||'chrome',
  args:['--disable-background-timer-throttling','--disable-renderer-backgrounding']})
const context=await browser.newContext({acceptDownloads:true,offline:true,viewport:{width:1280,height:720}})
const p=await context.newPage()
p.setDefaultTimeout(45000)
p.on('pageerror',e=>evidence.errors.push(e.message))
p.on('console',m=>{if(m.type()==='error')evidence.errors.push(m.text().slice(0,500))})
context.on('request',r=>{if(/^https?:/.test(r.url()))evidence.network.push(new URL(r.url()).origin)})
const action=id=>p.locator('[data-do="'+id+'"]:visible').first()
async function click(id){
  await action(id).click()
  record(id)
}
const snap=async name=>{
  await p.screenshot({path:join(dir,name+'.png'),timeout:15000})
  record(name+'.png')
}
const pause=async()=>{
  await p.locator('#hud:not([hidden])').waitFor({timeout:120000})
  await p.keyboard.down('w')
  await p.waitForTimeout(650)
  await p.keyboard.up('w')
  await p.keyboard.press('Escape')
  await p.locator('#saveStatus').filter({hasText:'Saved on this device'}).waitFor()
  assert.equal(await p.evaluate(()=>!!document.pointerLockElement),false)
  record('move and checkpoint')
}
const download=async(target,file)=>{
  const [job]=await Promise.all([p.waitForEvent('download'),target.click()])
  await job.saveAs(join(dir,file))
  record(file)
  return job.suggestedFilename()
}
// Recreate the short-display fight with real captions and the normal
// keyboard bindings. Keep the clean profile's original settings afterwards.
const compact=async on=>{
  await click('settings')
  const option=key=>p.locator('[data-option="'+key+'"]')
  await option('hudScale').selectOption(on?'150':'100')
  await option('captionMode').selectOption(on?'2':'0')
  await p.keyboard.press('Escape')
  await p.setViewportSize(on?{width:800,height:480}:{width:1280,height:720})
}
const reloadCheck=async()=>{
  await p.keyboard.down('s')
  await p.keyboard.down('t')
  try{
    await p.locator('#loadNotice .empty').waitFor({timeout:8000})
    await p.keyboard.up('t')
    await p.locator('#soundCaptions li').first().waitFor({timeout:5000})
    // A hit between input and the next frame interrupts the reload. Check
    // the actual displayed frame, then retry only if the prompt disappeared.
    const measure=async state=>{
      const result=await p.waitForFunction(state=>{
        const cue=document.querySelector('#loadNotice .'+state)
        if(!cue?.getClientRects().length){
          if(state==='loading'&&!document.querySelector('#loadNotice .empty'))return {interrupted:true}
          return false
        }
        const a=cue.getBoundingClientRect()
        const panels=document.querySelectorAll('#ammoHud,#soundCaptions,#telemetry,#playMessages,#minimap,#reticle')
        const overlaps=[...panels].filter(el=>{
          const b=el.getBoundingClientRect()
          return Math.min(a.right,b.right)>Math.max(a.left,b.left)&&Math.min(a.bottom,b.bottom)>Math.max(a.top,b.top)
        }).map(el=>el.id)
        return {overlaps}
      },state,{timeout:4000})
      const data=await result.jsonValue()
      await result.dispose()
      record('compact reload '+state,data)
      if(!data.interrupted)assert.deepEqual(data.overlaps,[])
      return !data.interrupted
    }
    for(let attempt=0;attempt<4;attempt++){
      await measure('empty')
      await p.keyboard.press('r')
      if(await measure('loading'))return
    }
    assert.fail('No visible reload after four interrupted attempts')
  }finally{
    await p.keyboard.up('t')
    await p.keyboard.up('s')
  }
}
const menu=async()=>{
  await action('new').waitFor()
  assert.equal(await p.locator('#home-footer b[title]').getAttribute('title'),manifest.build)
  record('menu')
}
try{
  evidence.browser=browser.version()
  await p.goto(url,{timeout:120000})
  await menu()
  await snap('home')
  for(const mode of ['explore','survival','horde']){
    if(mode==='horde')await compact(true)
    await click('new')
    await click('mode:'+mode)
    await p.fill('#seed',mode==='explore'?'#seed=Halcyon&x=0&y=0&z=16':mode==='horde'?'Ash-1YI9X2J':'Halcyon')
    await click('begin')
    await p.locator('#hud:not([hidden])').waitFor({timeout:120000})
    const gpu=await p.locator('#game').evaluate(canvas=>{
      const gl=canvas.getContext('webgl2'),ext=gl?.getExtension('WEBGL_debug_renderer_info')
      return gl&&{device:ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER),
        width:canvas.width,height:canvas.height,texture:gl.getParameter(gl.MAX_TEXTURE_SIZE)}
    })
    assert.ok(gpu?.width>0&&gpu.height>0)
    if(process.argv.includes('--hardware'))assert.ok(/nvidia|radeon|apple|intel|adreno|mali/i.test(gpu.device)&&!/swiftshader|llvmpipe|software/i.test(gpu.device),gpu.device)
    evidence.runs.push({mode,gpu})
    record('ready '+mode,gpu)
    if(mode==='horde')await reloadCheck()
    if(mode==='explore'){
      const original=p.viewportSize()
      await p.keyboard.press('Tab')
      for(const height of [540,600]){
        await p.setViewportSize({width:960,height})
        await p.locator('#pocketList [data-inv="pick:water"]').click()
        await p.locator('[data-inv="stack:water"]').click()
        const list=p.locator('#nearList'),drop=list.locator('.vicSource').first()
        const box=await list.boundingBox(),group=await drop.boundingBox()
        assert.ok(group&&box&&group.y>=Math.max(0,box.y)&&group.y+group.height<=Math.min(height,box.y+box.height),
          'Vicinity must show the whole dropped stack and heading')
        const gear=await p.locator('.wearGrid').boundingBox(),bar=await p.locator('.barEditor').boundingBox()
        assert.ok(gear.y+gear.height<=bar.y,'Equipped must fit above the action bar')
        await drop.locator('.moveCount').click()
        await p.getByRole('button',{name:'Take 1',exact:true}).click()
        await drop.getByRole('button',{name:/^Take Spring water/}).click()
        record('selective pickup',{height,listHeight:box.height})
      }
      await p.keyboard.press('Escape')
      await p.setViewportSize(original)
      await p.keyboard.press('m')
      await p.locator('#fieldmap').waitFor()
      await click('copyView')
      const view=await p.locator('#viewLink').inputValue()
      assert.match(view,/^#seed=Halcyon&.*&alt=/)
      assert.doesNotMatch(view,/file:|Users|capture=/)
      await click('close')
      await p.locator('#fieldmap').waitFor()
      await click('inspect')
      await p.locator('.survey').waitFor()
      await snap('survey')
      await click('close')
      await click('atlas')
      await action('pinAtlas').waitFor()
      const frame=p.frameLocator('#atlas iframe')
      await frame.locator('#link').click()
      const shared=await frame.locator('#share-url').inputValue()
      assert.match(shared,/^#seed=Halcyon&/)
      assert.doesNotMatch(shared,/file:|Users|capture=/)
      await frame.locator('#share-view [type=submit]').click()
      record('path-free atlas and 3D link previews')
      await frame.locator('[data-panel="places"]').click()
      record('places')
      await frame.locator('#search').fill('palace')
      await frame.locator('.nearby-entry').first().click()
      await frame.locator('#return-results').waitFor()
      record('inspect atlas landmark')
      await snap('atlas')
      await click('pinAtlas')
      await p.locator('#hud:not([hidden])').waitFor()
      await p.keyboard.press('k')
      const photo=p.locator('#photoDownload[href]')
      await photo.waitFor()
      await snap('photograph')
      assert.equal(await download(photo,'view.jpg'),'Elsewhere-3D-photo.jpg')
      const pixels=await p.evaluate(async()=>{
        const blob=await (await fetch(document.querySelector('#photoDownload').href)).blob()
        const bitmap=await createImageBitmap(blob)
        const {width,height}=bitmap
        bitmap.close()
        return {width,height,type:blob.type}
      })
      assert.equal(pixels.type,'image/jpeg')
      assert.ok(pixels.width>0&&pixels.height>0)
      record('decode JPEG',pixels)
      await click('close')
    }
    await pause()
    if(mode==='explore'){
      await click('guide')
      await click('credits')
      await p.locator('#noticeList > summary').click()
      const audio=p.locator('#noticeList details').filter({hasText:'Sound and music'})
      await audio.locator('summary').click()
      assert.ok((await audio.locator('pre').innerText()).includes('NatalieMaynor'))
      await snap('notices')
      await click('close')
      // Credits restores the exact place in the field guide before Back
      // returns to the pause menu.
      assert.ok(await action('credits').isVisible())
      await click('close')
    }
    await snap(mode)
    await click('home')
    await menu()
    if(mode==='horde')await compact(false)
  }
  await click('saves')
  await action('loadRun:2').waitFor()
  await click('removeRun:0')
  await p.keyboard.press('Escape')
  await action('loadRun:2').waitFor()
  const file=join(dir,'backup.json')
  const suggestion=await download(action('archive:1'),'backup.json')
  assert.match(suggestion,/^Elsewhere-3D-backup-\d{4}-\d\d-\d\dT\d{9}Z-(?:run-\d+|copy-[a-f0-9]{8})-[a-f0-9]{8}\.json$/)
  assert((await p.locator('#exportStatus').innerText()).includes(suggestion))
  const doc=JSON.parse(await readFile(file,'utf8'))
  assert.equal(doc.world.seed,'Halcyon')
  assert.equal(doc.world.progress.mode,'survival')
  assert.ok(suggestion.includes('-run-'+doc.world.progress.nonce+'-'))
  assert.equal(doc.world.generator,manifest.generator)
  await click('removeRun:1')
  await click('deleteRun')
  await p.locator('#panel [role=status]').filter({hasText:'Deleted'}).waitFor()
  await p.reload()
  await menu()
  await click('saves')
  await action('loadRun:1').waitFor()
  assert.equal(await p.locator('.save-row').count(),2)
  await p.locator('#file').setInputFiles({name:'empty.json',mimeType:'application/json',buffer:Buffer.alloc(0)})
  await p.locator('#panel [role=alert]').filter({hasText:/empty\.json.*no saved progress/}).waitFor()
  await p.keyboard.press('Escape')
  await p.locator('#panel[data-panel-kind=saves] [data-do=import]:focus').waitFor()
  await p.locator('#file').setInputFiles({name:'damaged.json',mimeType:'application/json',buffer:Buffer.from('{')})
  await p.locator('#panel [role=alert]').filter({hasText:'damaged.json'}).waitFor()
  await snap('invalid-import')
  await p.locator('#file').setInputFiles(file)
  await action('copyRun').waitFor()
  await p.locator('.actions [data-do=close]').click()
  await p.locator('#panel[data-panel-kind=saves] [data-do=import]:focus').waitFor()
  await p.locator('#file').setInputFiles(file)
  await click('copyRun')
  await pause()
  await click('home')
  await menu()
  await click('saves')
  await action('loadRun:2').waitFor()
  await snap('restored')
  await click('loadRun:2')
  await pause()
  await snap('resumed')
  // Isolate the real patrol from wandering infected. Call the sentry out
  // from the pavement and check that the warning leaves the sights clear.
  await p.goto(url+'&visit=raiders&survivor=choose',{timeout:120000})
  await p.locator('#testKit').check()
  const population=p.locator('#rule-population')
  if(!await population.isVisible())await p.locator('details.journey>summary').click()
  await population.selectOption('0')
  await click('begin')
  await p.locator('#hotbar .slot').first().waitFor({timeout:120000})
  await p.keyboard.press('c')
  await p.keyboard.press('7')
  await p.keyboard.press('q')
  const warning=p.locator('#raidAlert[data-phase="warn"]:not([hidden])')
  await warning.waitFor({timeout:60000})
  await p.keyboard.press('y')
  await p.locator('#reticle.eye').waitFor({state:'attached'})
  const {left,right,top,bottom,range,seconds}=await warning.evaluate(el=>{
    const r=el.getBoundingClientRect()
    return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,
      range:parseFloat(el.querySelector('#raidDistance').innerText),
      seconds:parseInt(el.querySelector('#raidClock').innerText,10)}
  })
  const viewport=p.viewportSize()
  assert.ok(left>=0&&right>left&&right<viewport.width*.43&&top>=0&&bottom<=viewport.height)
  assert.ok(range>0&&range<8&&seconds>0&&seconds<=6)
  assert.equal(await p.evaluate(()=>!!document.pointerLockElement),false)
  await snap('sighted-warning')
  record('the scout left the house and the warning cleared the gun sights',{range,seconds})
  await p.keyboard.press('Escape')
  for(const name of ['Elsewhere','Motor Pool','Boat Yard','Wardrobe']){
    const study=await context.newPage()
    study.setDefaultTimeout(30000)
    study.on('pageerror',e=>evidence.errors.push(name+': '+e.message))
    const atlas=name==='Elsewhere'
    const path=atlas?resolve('Elsewhere/Elsewhere.html'):join(dist,name+'.html')
    await study.goto(pathToFileURL(path).href+'?capture=off')
    if(name==='Motor Pool'||name==='Boat Yard'){
      const pool=name==='Motor Pool'
      const saved=study.locator('nav [data-page=saved]'),pin=study.locator('#pin')
      if(!pool)assert.equal(await pin.getAttribute('title'),'Save Blue Watch (S)')
      await study.keyboard.press('s')
      assert.equal(await pin.getAttribute('aria-pressed'),'true')
      if(!pool)assert.equal(await pin.getAttribute('title'),'Remove Blue Watch from Saved (S)')
      await saved.click()
      const remove=study.locator(pool?'#grid .fav':'#cards .bookmark')
      if(pool){
        await study.fill('#find','no such vehicle')
        assert.equal(await remove.count(),0)
        assert.ok(await study.locator('#noMatches').isVisible())
        await study.fill('#find','')
      }else{
        assert.equal(await remove.getAttribute('title'),'Remove Blue Watch from Saved')
        assert.equal(await remove.getAttribute('aria-label'),await remove.getAttribute('title'))
      }
      await remove.press('Enter')
      assert.ok(await study.locator('#import:focus').isVisible())
      await study.keyboard.press('Tab')
      assert.ok(await study.locator('#empty [data-page=catalogue]:focus').isVisible())
      if(pool){
        assert.equal(await study.locator('#find').isVisible(),false)
        await study.keyboard.press('Enter')
        const cards=study.locator('#grid .fav')
        for(let i=0;i<3;i++)await cards.nth(i).click()
        await saved.click()
        const next=await remove.nth(2).getAttribute('data-code')
        await remove.nth(1).press('Enter')
        assert.equal(await study.locator('#grid .open:focus + .fav').getAttribute('data-code'),next)
      }else assert.equal(await pin.getAttribute('title'),'Save Blue Watch (S)')
      record(name+' bookmarks and keyboard focus')
    }
    if(atlas){
      await study.locator('[data-panel="help"]').click()
      await study.locator('#help .licence-list > summary').click()
    }else await study.locator('#show-notices').click()
    const row=study.locator('.licences details').first()
    await row.locator('summary').click()
    assert.ok((await row.locator('pre').innerText()).length>100)
    assert.equal(await study.evaluate(()=>!!document.pointerLockElement),false)
    await study.screenshot({path:join(dir,name+'-licences.png')})
    await study.close()
    record(name+' offline credits')
  }
  assert.deepEqual(evidence.errors,[])
  assert.deepEqual(evidence.network,[])
  evidence.passed=true
}catch(error){
  evidence.failure=error.message?.slice(0,1000)
  await snap('failure').catch(()=>{})
  throw error
}finally{
  await browser.close()
  await writeFile(join(dir,'play.json'),JSON.stringify(evidence,null,2)+'\n')
  console.log(dir)
}
