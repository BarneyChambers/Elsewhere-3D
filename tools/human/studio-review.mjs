import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {starterDNA} from '../../src/wardrobe/identity.js'
import {reviewSession} from '../review-session.mjs'
import {decodeAppearance,modifiers} from '../../Elsewhere/characters/appearance.js'

// One clean offline browser exercises the production bundle. Never write
// appearance codes, the extension payload or private close-ups to the report.
const viewport={width:1440,height:860}
await reviewSession('sculpt',async({page,click,snap,dir,record})=>{
  console.log(dir)
  page.setDefaultTimeout(8500)
  page.on('pageerror',e=>console.error(e.message.slice(0,320)))
  const locate=selector=>page.locator(selector)
  const press=id=>locate('[data-sculpt="'+id+'"]').click()
  const edit=id=>locate('[data-edit="'+id+'"]:visible').first().click()
  const take=async name=>{await page.waitForTimeout(470);await snap(name)}
  const channel=id=>locate('[data-channel="'+id+'"]')
  const source=async()=>{
    await edit('code')
    const value=await locate('#dnaCode').inputValue()
    await edit('code')
    return value
  }
  const measure=()=>page.evaluate(async()=>{
    const samples=[]
    for(let i=0;i<24;i++){
      const t=performance.now(),r=window.reviewFrames
      r.calls=r.triangles=0
      await new Promise(requestAnimationFrame)
      samples.push([performance.now()-t,r.calls,r.triangles])
    }
    return {gpu:window.reviewFrames.gpu,samples,heap:performance.memory?.usedJSHeapSize}
  })
  await click('new')
  await click('mode:explore')
  await page.locator('#editBody').click()
  await page.waitForFunction(()=>document.querySelector('#stageStatus')?.textContent===''&&window.reviewFrames.calls>0)
  await take('body')
  record('Studio',await measure())
  const original=await source()
  const base=decodeAppearance(original.split('.').at(-1))
  const height=locate('#standingHeight')
  await height.waitFor()
  const stature=await height.innerText()
  assert.match(stature,/^\d{3}\.\d cm$/)
  const number=locate('[data-amount="height"]')
  await number.fill('86.5')
  await number.press('Enter')
  await page.waitForFunction(previous=>document.querySelector('#standingHeight')?.textContent!==previous,stature)
  const taller=await source()
  assert.ok(Math.abs(decodeAppearance(taller.split('.').at(-1)).morphs.height-.865)<.001)
  await number.fill('130')
  await number.press('Enter')
  assert.equal(await source(),taller)
  await edit('undo')
  assert.equal(await source(),original)
  const drag=async id=>{
    const timings=await channel(id).evaluate(async slider=>{
      const samples=[],r=window.reviewFrames
      for(let i=0;i<30;i++){
        const t=performance.now()
        slider.value=String(.22+i*.019)
        r.calls=r.triangles=0
        slider.dispatchEvent(new Event('input',{bubbles:true}))
        const processingMs=performance.now()-t
        await new Promise(requestAnimationFrame)
        if(i>=4)samples.push({processingMs,intervalMs:performance.now()-t,draws:r.calls})
      }
      slider.dispatchEvent(new Event('change',{bubbles:true}))
      return samples
    })
    assert.ok(timings.some(m=>m.draws>0))
    record('Continuous drag '+id,{samples:timings})
    await edit('undo')
    assert.equal(await source(),original)
  }
  await drag('height')
  await locate('.sculptProfiles summary').click()
  await take('presets')
  await locate('[data-cut="profile"][data-choice="Soldier"]').click()
  assert.equal(decodeAppearance((await source()).split('.').at(-1)).profile,'Soldier')
  await edit('undo')
  await press('Face')
  await drag('chin-width-decr-incr')
  await take('face')
  await locate('#directSculpt').click()
  await take('direct')
  const marker=locate('[data-handle="Left eye"]')
  const p=await marker.boundingBox()
  assert.ok(p)
  await page.mouse.move(p.x+p.width/2,p.y+p.height/2)
  await page.mouse.down()
  await page.mouse.move(p.x+p.width/2+52,p.y+p.height/2-18,{steps:9})
  await page.mouse.up()
  await locate('#directSculpt').click()
  const sculpted=await source()
  const person=decodeAppearance(sculpted.split('.').at(-1))
  const eye='l-eye-scale-decr-incr'
  assert.ok(person.morphs[eye]>(base.morphs[eye]??0)+.05)
  assert.equal(person.morphs[eye],person.morphs['r-eye-scale-decr-incr'])
  await edit('undo')
  assert.equal(await source(),original)
  await edit('redo')
  assert.equal(await source(),sculpted)
  record('Direct sculpt and both history directions',{length:sculpted.length})
  await press('Expert')
  await press('Eyes')
  await press('symmetry')
  await locate('#sculptSearch').fill('right eye size')
  await channel('r-eye-scale-decr-incr').press('Home')
  const asymmetric=decodeAppearance((await source()).split('.').at(-1))
  assert.equal(asymmetric.morphs[eye],person.morphs[eye])
  assert.equal(asymmetric.morphs['r-eye-scale-decr-incr'],-1)
  await edit('undo')
  await press('Profile')
  await take('nose')
  await press('Body')
  await edit('code')
  await locate('#dnaCode').fill('H1bad')
  await edit('import')
  assert.match(await locate('#codeStatus').innerText(),/Invalid/)
  await locate('#dnaCode').fill(original)
  await edit('import')
  assert.equal(await source(),original)
  await press('vary')
  assert.notEqual(await source(),original)
  await press('restore')
  assert.equal(await source(),original)
  await locate('.sculptGallery summary').click()
  await press('save')
  await locate('[data-saved="0"] img').waitFor()
  await press('family')
  await locate('.sculptGallery summary').click()
  await locate('[data-saved="0"]').click()
  assert.equal(await source(),original)
  // Import a complete survivor with a different motion rig and a legacy
  // appearance. The gallery and reset must restore all three components.
  await edit('code')
  await locate('#dnaCode').fill('fisherman.'+starterDNA('fisherman')+'.'+original.split('.').at(-1))
  await edit('import')
  assert.equal(await locate('#outfit').inputValue(),'fisherman')
  await press('restore')
  assert.equal(await source(),original)
  await edit('undo')
  assert.equal(await locate('#outfit').inputValue(),'fisherman')
  await locate('.sculptGallery summary').click()
  await locate('[data-saved="0"]').click()
  assert.equal(await source(),original)
  record('Search, unlinked eyes, imports, relative, complete reset and saved portrait')
  const privateIds=modifiers.filter(m=>m.adult).map(m=>m.id)
  const controls=()=>page.evaluate(()=>Array.from(document.querySelectorAll('[data-channel]'),e=>e.dataset.channel))
  assert.equal((await controls()).filter(id=>privateIds.includes(id)).length,0)
  await locate('.adultFit summary').click()
  await locate('#adultPack').setInputFiles({name:'incorrect.bin',mimeType:'application/octet-stream',buffer:Buffer.alloc(20)})
  await locate('#dnaNote').filter({hasText:'this release'}).waitFor()
  await locate('#adultPack').setInputFiles(resolve('dist','Adult tailoring.bin'))
  await locate('[data-sculpt=disable]').waitFor({state:'attached'})
  const loaded=(await controls()).filter(id=>privateIds.includes(id))
  assert.equal(loaded.length,privateIds.length)
  await channel('gender').press('Home')
  await channel('cupsize').press('End')
  await channel('firmness').press('Home')
  await channel('breast-trans-down-up').press('Home')
  await locate('#fitNotice.limited').waitFor()
  await edit('code')
  const exported=async()=>decodeAppearance((await locate('#dnaCode').inputValue()).split('.').at(-1))
  const safe=await exported()
  assert.ok(privateIds.every(id=>safe.morphs[id]===undefined))
  await locate('#codeLocal').check()
  const backup=await exported()
  assert.equal(backup.morphs.cupsize,1)
  assert.equal(backup.morphs.firmness,0)
  await locate('#codeLocal').uncheck()
  assert.deepEqual(await exported(),safe)
  await edit('code')
  await press('restore')
  await locate('#fitNotice:not(.limited)').waitFor()
  assert.equal(await source(),original)
  await locate('.adultFit summary').click()
  await press('disable')
  assert.equal((await controls()).filter(id=>privateIds.includes(id)).length,0)
  await locate('#fitNotice').waitFor({state:'detached'})
  record('Invalid pack rejected, fitted combination restored and local bank unloaded',{fields:loaded.length})
  await press('Basic')
  await press('Hair')
  await take('hair')
  await locate('[data-cut="hair"][data-choice="braid01"]').click()
  const braided=await source()
  assert.equal(decodeAppearance(braided.split('.').at(-1)).style.hair,'braid01')
  await edit('preview')
  const kits=locate('#sculptGear')
  const renders={}
  for(const label of ['Daypack','Heavy armour','Medic kit','None']){
    await kits.selectOption(label)
    await kits.scrollIntoViewIfNeeded()
    if(label==='Daypack'||label==='Heavy armour')await take(label==='Daypack'?'daypack':'armour')
    else await page.waitForTimeout(340)
    const {samples}=await measure()
    renders[label]=Math.max(...samples.map(v=>v[2]))
    assert.ok(renders[label]>0)
  }
  assert.equal(new Set(Object.values(renders)).size,4)
  await kits.selectOption('Rescue kit')
  await edit('resetPreview')
  assert.equal(await kits.inputValue(),'None')
  await kits.selectOption('Field pack')
  await edit('preview')
  assert.equal(await kits.inputValue(),'None')
  assert.equal(await source(),braided)
  record('Equipment changes the rendered mesh and clears on reset and exit with the same code',renders)
  await edit('undo')
  await locate('#nextRig').click()
  await take('second')
  await edit('preview')
  const dressed=await locate('#outfit').inputValue()
  const layers=[]
  for(const label of ['Full length','Sports set','Outfit']){
    await locate('#sculptCoverage').selectOption(label)
    await page.waitForTimeout(160)
    const {samples}=await measure()
    const triangles=Math.max(...samples.map(v=>v[2]))
    layers.push(triangles)
    assert.ok(triangles>0)
    assert.equal(await locate('#outfit').inputValue(),dressed)
  }
  assert.equal(new Set(layers).size,3)
  record('Covered fitting layers render distinct clothing',{triangles:layers})
  await locate('#sculptMood').selectOption('Smile')
  await locate('#sculptLamp').selectOption('Warm')
  await take('expression')
  await locate('#sculptLamp').selectOption('Moonlight')
  await take('moonlight')
  await locate('#sculptLamp').selectOption('Daylight')
  await locate('[data-pose="1"]').click()
  await locate('#dnaStage').selectOption({index:4})
  await take('walk')
  await edit('resetPreview')
  await edit('preview')
  await press('Body')
  await locate('#directSculpt').click()
  await take('direct-body')
  await locate('#directSculpt').click()
  for(const [width,height] of [[390,844],[844,390],[1280,720]]){
    await page.setViewportSize({width,height})
    await take('studio-'+width)
    const issues=await page.evaluate(()=>{
      const panel=document.querySelector('.sculptStudio')
      const clip=['.sculptModes','.sculptBar','.sculptPresets','.cameraBar','#sculptFields']
      return {width:panel.clientWidth,height:panel.clientHeight,overflow:clip.filter(s=>{
        const el=document.querySelector(s)
        return el&&el.scrollWidth>el.clientWidth+2
      })}
    })
    assert.ok(issues.width>220&&issues.height>150)
    assert.deepEqual(issues.overflow,[])
    record('Layout '+width,issues)
  }
  await edit('done')
  await locate('#editBody').waitFor()
},{viewport,init:()=>{
  const record=window.reviewFrames={calls:0,triangles:0}
  const proto=WebGL2RenderingContext.prototype,draw=proto.drawElements
  proto.drawElements=function(...args){
    if(!record.gpu){
      const ext=this.getExtension('WEBGL_debug_renderer_info')
      record.gpu=ext?this.getParameter(ext.UNMASKED_RENDERER_WEBGL):'unavailable'
    }
    record.calls++
    record.triangles+=args[1]/3
    return draw.apply(this,args)
  }
}})
