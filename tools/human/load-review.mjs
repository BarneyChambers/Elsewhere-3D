import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {mkdir,mkdtemp,writeFile} from 'node:fs/promises'
import {createRequire} from 'node:module'
import {dirname,join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import sharp from 'sharp'
import {launchReview} from '../../Elsewhere/tools/check.cjs'
import {buildLoad,loadEntry} from './load.mjs'
import {comparisons,counts,plan,viewport} from './load/plan.js'

// Draw submission alone cannot detect a bad shader or a row of offscreen
// transforms. Require foreground pixels at each planned contact location.
export async function probeCells(png,count){
  const layout=plan(count)
  const {data,info}=await sharp(png).removeAlpha().raw().toBuffer({resolveWithObject:true})
  const {width,height,channels}=info
  assert.equal(width,viewport.width)
  assert.equal(height,viewport.height)
  const unit=width/layout.width
  let visible=0
  const contacts=[]
  for(const actor of layout.actors){
    const cx=width*.5+actor.x*unit,feet=height*.5-actor.y*unit
    let covered=0,top=height,bottom=0
    const torso=[0,0,0,0],legs=[0,0,0,0]
    const first=layout.comparison?2.12:1.8,last=layout.comparison?-.08:.12
    for(let y=Math.round(feet-unit*first);y<feet-unit*last;y++){
      for(let x=Math.round(cx-unit*.43);x<cx+unit*.43;x++){
        const k=(y*width+x)*channels
        const difference=Math.abs(data[k]-data[0])+Math.abs(data[k+1]-data[1])+Math.abs(data[k+2]-data[2])
        if(difference<=26)continue
        covered++
        if(!layout.comparison)continue
        top=Math.min(top,y)
        bottom=Math.max(bottom,y)
        if(Math.abs(cx-x)>.19*unit)continue
        const h=(feet-y)/unit
        const colour=h>.98&&h<1.4?torso:h>.28&&h<.73?legs:null
        if(colour){
          for(let i=0;i<3;i++)colour[i]+=data[k+i]
          colour[3]++
        }
      }
    }
    if(covered>.025*unit*unit)visible++
    if(layout.comparison){
      const mean=c=>c[3]?c.slice(0,3).map(n=>Math.round(n/c[3])):null
      contacts.push({id:actor.id,model:actor.model,tier:actor.tier,silhouettePx:Math.max(0,1+bottom-top),
        covered,torsoRGB:mean(torso),legsRGB:mean(legs)})
    }
  }
  return {visible,contacts}
}

export async function checkCells(png,count){
  return (await probeCells(png,count)).visible
}

export async function reviewLoad(browser,folder,{count,cases=count===undefined?counts:[count]}={}){
  if(!Array.isArray(cases)||!cases.length||new Set(cases).size!==cases.length||
    !cases.every(n=>counts.includes(n)||comparisons.includes(n)))throw Error('Select each supported load case at most once')
  const url=pathToFileURL(loadEntry)
  url.searchParams.set('capture','off')
  if(!folder){
    const root=resolve(dirname(loadEntry),'review')
    await mkdir(root,{recursive:true})
    folder=await mkdtemp(join(root,'human-load-'))
  }else await mkdir(folder,{recursive:true})
  const report={passed:false,scenes:[],comparisons:[],errors:[],network:[],browser:browser.version()}
  const context=await browser.newContext({offline:true,serviceWorkers:'block',viewport})
  try{
    const page=await context.newPage()
    context.on('request',r=>{if(/^https?:/.test(r.url()))report.network.push(new URL(r.url()).origin)})
    page.on('websocket',s=>report.network.push(new URL(s.url()).origin))
    page.on('console',m=>{if(m.type()==='error')report.errors.push(m.text().slice(0,1600))})
    page.on('pageerror',e=>report.errors.push(e.message.slice(0,1600)))
    await page.addInitScript(()=>Object.defineProperty(Element.prototype,'requestPointerLock',{value:undefined}))
    await page.goto(url.href)
    await page.waitForFunction(()=>window.humanLoad||!document.getElementById('message').textContent.startsWith('Opening'),null,{timeout:60000})
    assert.deepEqual(report.errors,[])
    Object.assign(report,await page.evaluate(()=>window.humanLoad.metadata))
    for(const n of cases){
      const {row,png}=await page.evaluate(n=>window.humanLoad.run(n),n)
      const image=Buffer.from(png,'base64')
      const expected=plan(n).actors.length
      row.file=String(n).padStart(4,'0')+'.png'
      if(row.comparison)report.comparisons.push(row)
      else report.scenes.push(row)
      await writeFile(join(folder,row.file),image)
      const {visible,contacts}=await probeCells(image,n)
      row.visibleCells=visible
      assert.deepEqual(report.errors,[])
      assert.equal(row.submitted,expected)
      assert.equal(row.visibleCells,expected,'Missing occupied cells at '+n)
      assert.equal(row.individual+row.batches.reduce((a,b)=>a+b,0),expected)
      assert.ok(row.calls>0&&row.triangles>0)
      assert.deepEqual(row.bands,plan(n).bands)
      const {storage:s}=row
      assert.equal(s.bodySourceTriangles,s.bodyTriangles+s.maskedBodyTriangles)
      assert.equal(s.unmaskedTriangles,row.triangles+s.maskedBodyTriangles)
      assert.deepEqual(Object.keys(s.tiers).sort(),Object.keys(row.bands).sort())
      for(const key of ['draws','triangles','maskedBodyTriangles','bodyTriangles']){
        assert.equal(Object.values(s.tiers).reduce((sum,tier)=>sum+tier[key],0),s[key])
      }
      if(row.comparison){
        row.contacts=contacts
        assert.equal(row.comparison,n)
        assert.equal(contacts.length,expected)
        assert.ok(contacts.every(c=>c.silhouettePx>100&&c.torsoRGB&&c.legsRGB))
        console.log(n,expected,'occupied cells',row.calls,'draws',row.triangles,'triangles, untimed')
        continue
      }
      assert.equal(row.submissions.length,8)
      assert.deepEqual(row.submissions.at(-1),{calls:row.calls,triangles:row.triangles})
      assert.ok(row.submissions.every(sample=>sample.calls>0&&sample.triangles>0))
      console.log(row.submitted,'characters',row.calls,'draws',row.triangles,'triangles',row.cpuMs.median.toFixed(2),
        'ms CPU',row.gpuMs?row.gpuMs.median.toFixed(2)+' ms GPU':row.gpuStatus)
    }
    assert.deepEqual(report.network,[])
    report.passed=true
    return {report,folder}
  }catch(error){
    report.errors.push(error.message.slice(0,1600))
    throw error
  }finally{
    await context.close().finally(()=>writeFile(join(folder,'human-load.json'),JSON.stringify(report,null,2)))
  }
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const args=process.argv.slice(2),dir=args.find(x=>!x.startsWith('--'))
  const option=args.find(x=>/^--counts?=/.test(x))
  const tiers=args.includes('--tiers-only')
  if(tiers&&option||args.some(x=>x.startsWith('--')&&x!==option&&x!=='--tiers-only'))
    throw Error('Use --counts=10,50,100 or --count=500 or --tiers-only')
  if(!existsSync(loadEntry))await buildLoad()
  const {chromium}=createRequire(import.meta.url)('playwright')
  const browser=await launchReview(chromium,{channel:process.env.ELSEWHERE_BROWSER||'chrome',headless:true})
  try{
    const cases=tiers?comparisons:option?.split('=')[1].split(',').map(Number)
    const {folder}=await reviewLoad(browser,dir&&resolve(dir),{cases})
    console.log(folder)
  }finally{await browser.close()}
}
