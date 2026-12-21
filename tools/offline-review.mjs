// No browser permission is granted. Exercise the local game, its embedded
// atlas and a standalone HTML world produced by that same embedded atlas.
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {reviewSession} from './review-session.mjs'

function restricted(){
  const denied=async()=>{throw new DOMException('Disabled for this review','NotAllowedError')}
  Object.defineProperty(Element.prototype,'requestFullscreen',{value:denied})
  Object.defineProperty(navigator,'clipboard',{value:{writeText:denied}})
  window.restrictedReview=denied
}

await reviewSession('offline',async({page,action,dir,manifest,click,key,option,snap,begin,ready,pause,download,record})=>{
  assert.equal(await page.evaluate(()=>!navigator.onLine&&!Element.prototype.requestPointerLock&&
    document.documentElement.requestFullscreen===window.restrictedReview),true)
  await click('fullscreen')
  await page.locator('#runtimeHint').filter({hasText:'Fullscreen unavailable'}).waitFor()
  assert.equal(await page.evaluate(()=>!!document.fullscreenElement),false)
  await click('settings')
  await option('captureMouse').uncheck()
  await option('quality').selectOption('0')
  await option('mute').check()
  await key('Escape')
  record('Offline with capture unavailable and fullscreen denied')
  await begin()
  await page.keyboard.down('w')
  await page.waitForTimeout(450)
  await page.keyboard.up('w')
  await pause()
  const before=JSON.parse(await download('export','before.json')).world
  assert.equal(before.generator,manifest.generator)
  assert.equal(before.progress.mode,'explore')
  await click('resume')
  await ready()
  await key('m')
  await page.locator('#fieldmap').waitFor()
  await click('copyView')
  await click('copyLink')
  await page.locator('#linkStatus').filter({hasText:'Ctrl+C'}).waitFor()
  const manual=await page.locator('#viewLink').evaluate(field=>({
    link:field.value,selected:field.selectionStart===0&&field.selectionEnd===field.value.length&&
      document.activeElement===field
  }))
  assert.equal(manual.selected,true)
  assert.match(manual.link,/^#seed=Halcyon&/)
  assert.doesNotMatch(manual.link,/capture=|file:|Users/)
  await snap('manual-copy')
  record('Denied clipboard leaves the complete share link selected')
  await click('close')
  await page.locator('#fieldmap').waitFor()
  await click('atlas')
  const frame=page.frameLocator('#atlas iframe')
  await action('pinAtlas').waitFor()
  await frame.locator('#map[aria-busy=false]').waitFor({timeout:120000})
  for(const seed of ['Cedar','Halcyon']){
    await frame.locator('#seed').fill(seed)
    await frame.locator('#seed').press('Enter')
    await page.locator('#where3d').filter({hasText:seed}).waitFor()
    await frame.locator('#map[aria-busy=false]').waitFor({timeout:120000})
    assert.equal(await action('pinAtlas').isVisible(),seed==='Halcyon')
  }
  record('Changing seeds and returning restores the active survivor before export')
  await frame.locator('#plus').click()
  await frame.locator('#zoom').filter({hasText:'16.0'}).waitFor()
  await frame.locator('#map[aria-busy=false]').waitFor({timeout:120000})
  await frame.locator('#plus').click()
  await frame.locator('#zoom').filter({hasText:'17.0'}).waitFor()
  await frame.locator('#map[aria-busy=false]').waitFor({timeout:120000})
  const previous=await page.locator('#where3d small').innerText()
  await frame.locator('#map').press('ArrowRight')
  await page.waitForFunction(before=>document.querySelector('#where3d small')?.innerText!==before,previous)
  await frame.locator('#map[aria-busy=false]').waitFor({timeout:120000})
  await snap('embedded')
  await frame.locator('[data-panel=export]').click()
  const [portable]=await Promise.all([page.waitForEvent('download'),frame.locator('#save-html').click()])
  const file=join(dir,'portable.html')
  await portable.saveAs(file)
  await click('pinAtlas')
  await ready()
  await pause()
  const after=JSON.parse(await download('export','after.json')).world
  assert.equal(after.generator,manifest.generator)
  assert.equal(after.progress.nonce,before.progress.nonce)
  assert.equal(after.progress.seed,'Halcyon')
  assert.ok(after.progress.marker?.length===2)
  await click('home')
  await action('new').waitFor()
  await click('continue')
  await ready()
  await pause()
  const resumed=JSON.parse(await download('export','resumed.json')).world
  assert.equal(resumed.progress.nonce,after.progress.nonce)
  assert.deepEqual(resumed.progress.marker,after.progress.marker)
  record('Embedded atlas, marker and checkpoint survive a return to the main menu')
  await click('home')
  await action('new').waitFor()
  const standalone=pathToFileURL(file)
  standalone.searchParams.set('capture','off')
  await page.goto(standalone.href,{timeout:120000})
  await page.locator('#map[aria-busy=false]').waitFor({timeout:120000})
  const restored=await page.evaluate(async()=>{
    const save=await window.Elsewhere.readWorldSave(document.querySelector('#world-state').textContent)
    return {camera:save.camera,seed:save.seed,nonce:save.progress?.nonce,mode:save.progress?.mode}
  })
  assert.equal(restored.seed,'Halcyon')
  assert.equal(restored.camera.z,17)
  assert.equal(restored.mode,'explore')
  assert.equal(restored.nonce,before.progress.nonce)
  await page.click('#plus')
  await page.locator('#zoom').filter({hasText:'18.0'}).waitFor()
  await page.locator('#map[aria-busy=false]').waitFor({timeout:120000})
  await snap('standalone')
  await page.click('[data-panel=export]')
  const [json]=await Promise.all([page.waitForEvent('download'),page.click('#save-json')])
  const location=join(dir,'standalone.json')
  await json.saveAs(location)
  const final=await page.evaluate(async text=>{
    const save=await window.Elsewhere.readWorldSave(text)
    return {seed:save.seed,z:save.camera.z,nonce:save.progress?.nonce,generator:JSON.parse(text).world.generator}
  },await readFile(location,'utf8'))
  assert.deepEqual(final,{seed:'Halcyon',z:18,nonce:restored.nonce,generator:manifest.generator})
  record('Embedded HTML download reopens as a navigable world and exports JSON',{camera:restored.camera})
},{init:restricted})
