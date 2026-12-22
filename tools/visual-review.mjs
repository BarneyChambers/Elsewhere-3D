import { launchReview } from '../Elsewhere/tools/check.cjs';
// Compare rendered pixels against a reviewed, versioned in-game photograph.
// All scenes run offline in fresh profiles. This tool never updates references.
import {createRequire} from 'node:module'
import {mkdir,readFile,writeFile} from 'node:fs/promises'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
import {compareRegions} from './visual-metrics.mjs'

const local=createRequire(import.meta.url)
const {chromium}=local('playwright'),decode=local('sharp')
const scenes={
  'barchan-dune':[
    // The foreground crosses the two terrain meshes. Check local spikes
    // independently of the dune's textured sunlit face.
    {name:'sand below the dune',box:[294,374,317,125],mean:14,changed:.15,detail:2.75,spikes:.02},
    {name:'dune crest',box:[281,112,300,142],mean:9,changed:.06,detail:2}
  ],
  yardang:[
    // The lit valley behind each ridge used to cut through its shaded face.
    {name:'inner ridge',box:[686,310,26,18],mean:12,changed:.12,detail:2.5},
    {name:'outer ridge',box:[834,300,36,49],mean:12,changed:.12,detail:2.5}
  ],
  rockslide:[
    {name:'snow and loose toe',box:[561,475,317,88],mean:9,changed:.055,detail:1.35,spikes:.029},
    {name:'exposed headwall',box:[440,200,197,128],mean:14,changed:.15,detail:2.1},
    {name:'settled apron',box:[669,302,223,322],mean:12,changed:.085,detail:1.25}
  ],
  'slump-block':[
    {name:'scarp and benches',box:[327,165,498,247],mean:14,changed:.17,detail:2},
    {name:'displaced mass',box:[661,316,262,189],mean:11,changed:.14,detail:1.6}
  ],
  'block-glide':[
    {name:'forest opening',box:[407,232,417,239],mean:14,changed:.16,detail:2.8},
    {name:'slab',box:[692,416,188,131],mean:10,changed:.08,detail:1.5}
  ]
}
async function rgb(file){
  const {data,info}=await decode(file).removeAlpha().toColourspace('srgb').raw().toBuffer({resolveWithObject:true})
  return {data,width:info.width,height:info.height}
}

async function savePhoto(page,file){
  const button=page.locator('#photoDownload[href^="blob:"]')
  const [photo]=await Promise.all([page.waitForEvent('download'),button.click()])
  await photo.saveAs(file)
  return rgb(file)
}
async function leavePhoto(page){
  await page.locator('[aria-label="Leave photo mode"]').click()
  if(await page.locator('#hud').isVisible())await page.keyboard.press('h')
  await page.locator('#hud[hidden]').waitFor({state:'attached'})
}

// The same active ridge should remain warm against the snowy apron at
// both lens settings. Average over patches in the saved JPEG to avoid
// false alarms from snowflakes passing in front of the camera.
async function snowShots(page,dir){
  await page.keyboard.press('k')
  await page.locator('#skyToggle').click()
  await page.locator('[data-sky="Snow"]').click()
  const shots=[]
  const lens=page.locator('#photo-fov')
  const span=async()=>Math.tan(Number(await lens.inputValue())*Math.PI/360)
  const initial=await span()
  for(const wide of [false,true]){
    if(wide)await lens.press('End')
    const file=join(dir,'barchan-snow'+(wide?'-wide':'')+'.jpg')
    const {data,width,height}=await savePhoto(page,file)
    // Offsets from the optical centre, in fractions of image height.
    const scale=height*initial/await span()
    function warmth(y){
      let total=0,count=0
      for(let j=-.064;j<.064;j+=.004)for(let i=-.092;i<.092;i+=.004){
        const k=(Math.round(height*.5+scale*(y+j))*width+Math.round(width*.5+scale*(.11+i)))*3
        total+=data[k]-data[k+2]
        count++
      }
      return total/count
    }
    const ridge=warmth(-.145),apron=warmth(.144)
    shots.push({wide,ridge,apron,passed:ridge>10&&apron< -8})
  }
  await leavePhoto(page)
  return shots
}

const root=resolve('dist')
const dir=resolve(process.env.ELSEWHERE_REVIEW||join(root,'review','visual-'+Date.now()))
const release=JSON.parse(await readFile(join(root,'game-manifest.json'),'utf8'))
const visits=JSON.parse(await readFile('assets/formations/visits.json','utf8'))
const files=process.argv.slice(2)
if(files.some(k=>!Object.hasOwn(scenes,k)))throw Error('Expected '+Object.keys(scenes).join(', '))
const report={format:'elsewhere-visual/1',release,frames:[],errors:[]}
await mkdir(dir,{recursive:true})
const browser=await launchReview(chromium, {headless:true,channel:process.env.ELSEWHERE_BROWSER||'chrome',
  args:['--disable-background-timer-throttling','--disable-renderer-backgrounding']})
report.browser=browser.version()
try{
  for(const id of files.length?files:Object.keys(scenes)){
    const [seed,formation,camera]=visits[id]
    const reference=await rgb('assets/formations/'+id+'.webp')
    const viewport={width:reference.width,height:reference.height}
    const ctx=await browser.newContext({viewport,offline:true,deviceScaleFactor:1})
    const page=await ctx.newPage()
    page.setDefaultTimeout(60000)
    page.on('pageerror',err=>report.errors.push({id,error:err.message}))
    page.on('console',m=>{if(m.type()==='error')report.errors.push({id,error:m.text().slice(0,320)})})
    try{
      const url=pathToFileURL(join(root,'Elsewhere 3D.html')).href+'?capture=off&formation='+encodeURIComponent(id)
      await page.goto(url,{timeout:140000,waitUntil:'domcontentloaded'})
      await page.locator('[data-do="surveyFly:'+id+'"]').click()
      await page.locator('#hud:not([hidden])').waitFor({timeout:150000})
      await page.keyboard.press('h')
      await page.locator('#hud[hidden]').waitFor({state:'attached'})
      await page.waitForTimeout(4400)
      const device=await page.locator('#game').evaluate(async canvas=>{
        for(let i=0;i<42;i++)await new Promise(r=>requestAnimationFrame(r))
        const gl=canvas.getContext('webgl2')
        const ext=gl.getExtension('WEBGL_debug_renderer_info')
        return {name:gl.getParameter(ext?ext.UNMASKED_RENDERER_WEBGL:gl.RENDERER),
          width:canvas.width,height:canvas.height,lock:!!document.pointerLockElement}
      })
      assert.equal(device.lock,false)
      const shot=await page.screenshot({path:join(dir,id+'.png')})
      const results=compareRegions(reference,await rgb(shot),scenes[id])
      if(id==='yardang'){
        await page.keyboard.press('k')
        const saved=await savePhoto(page,join(dir,'yardang-photo.jpg'))
        const regions=scenes[id].map(q=>({...q,name:'saved '+q.name}))
        results.push(...compareRegions(reference,saved,regions))
        await leavePhoto(page)
      }
      const failed=results.filter(t=>t.failures.length)
      const frame={id,seed,formation,camera,viewport,device,results,passed:!failed.length}
      if(id==='barchan-dune'){
        frame.snow=await snowShots(page,dir)
        frame.passed&&=frame.snow.every(shot=>shot.passed)
      }
      report.frames.push(frame)
      console.log(id,frame.passed?'passed':JSON.stringify({failed,snow:frame.snow}),device.name)
      // A short series of original frames for a human motion review.
      // Sample the same rightward strafe without hiding missing frames.
      await page.keyboard.down('d')
      try{
        for(let i=0;i<8;i++){
          await page.waitForTimeout(85)
          await page.screenshot({path:join(dir,id+'-motion-'+i+'.png')})
        }
      }finally{await page.keyboard.up('d')}
    }catch(e){report.errors.push({id,error:e.message})}
    finally{await ctx.close()}
  }
}finally{
  await browser.close()
  // Keep the shared viewport on reports that use one reference size.
  const viewport=report.frames[0]?.viewport
  if(report.frames.every(f=>f.viewport.width===viewport.width&&f.viewport.height===viewport.height))report.viewport=viewport
  await writeFile(join(dir,'report.json'),JSON.stringify(report,null,2)+'\n')
}
assert.deepEqual(report.errors,[])
assert.ok(report.frames.length&&report.frames.every(q=>q.passed),'Review the captured changes in '+dir)
