import {reviewSession} from '../review-session.mjs'
await reviewSession('live-human',async({page,click,snap,dir,key,ready,record})=>{
  console.log(dir)
  page.setDefaultTimeout(15000)
  page.on('pageerror',err=>console.error(err.message.slice(0,350)))
  page.on('console',msg=>{if(msg.type()==='error'||msg.text().includes('Character fit failed'))console.error(msg.text().slice(0,1100))})
  const verify=async name=>{
    await page.evaluate(()=>{window.humanProbe.calls=0;window.humanProbe.triangles=0})
    // The paused pack paints only on demand. Exercise its real turn control.
    if(name==='pack')await page.locator('#packActor').press('ArrowRight')
    await page.waitForFunction(()=>window.humanProbe.calls>0&&window.humanProbe.triangles>0)
    record(name,await page.evaluate(()=>({...window.humanProbe})))
    await snap(name)
  }
  await click('new')
  await click('mode:explore')
  await page.fill('#seed','#seed=Halcyon&x=0&y=0&z=16')
  await page.locator('#editBody').click()
  await page.waitForFunction(()=>document.querySelector('#stageStatus')?.textContent===''&&document.querySelector('#stand canvas')?.width>320)
  await page.locator('[data-edit=done]').click()
  await verify('selected')
  await click('begin')
  await ready()
  await page.waitForTimeout(2600)
  await verify('world')
  await key('Tab')
  await page.waitForFunction(()=>document.querySelector('#packActor')?.onkeydown!=null)
  await verify('pack')
  await key('Escape')
  await page.waitForTimeout(310)
  await key('6')
  await page.waitForTimeout(1200)
  await verify('prop')
  await key('End')
  await page.waitForTimeout(900)
  await verify('eyes')
  // Exercise the real input, ammunition and reload animation together.
  await page.keyboard.down('t')
  try{await page.waitForTimeout(88)}finally{await page.keyboard.up('t')}
  await page.waitForTimeout(330)
  await key('r')
  await page.waitForSelector('.courier.refilling',{state:'attached'})
  await page.waitForTimeout(335)
  await verify('reload')
  await page.waitForSelector('.courier.refilling',{state:'detached'})
  await page.waitForTimeout(155)
  await verify('returned')
  await page.keyboard.down('y')
  await page.waitForTimeout(760)
  await verify('aim')
  await page.keyboard.up('y')
  await key('End')
  await key('7')
  await page.waitForTimeout(1200)
  await verify('rifle')
  await key('End')
  await page.waitForTimeout(900)
  await verify('long')
},{viewport:{width:1160,height:740},init:()=>{
  // Check the fragment program actually used by each indexed draw. A
  // loaded library alone cannot distinguish a visible fallback from H1.
  const status=window.humanProbe={calls:0,triangles:0}
  const skin=new WeakSet(),programs=new WeakSet(),active=new WeakMap()
  const proto=WebGL2RenderingContext.prototype
  const {shaderSource,attachShader,useProgram,drawElements}=proto
  proto.shaderSource=function(shader,text){
    if(text.includes('uniform vec4 hmDetail,'))skin.add(shader)
    return shaderSource.call(this,shader,text)
  }
  proto.attachShader=function(program,shader){
    if(skin.has(shader))programs.add(program)
    return attachShader.call(this,program,shader)
  }
  proto.useProgram=function(program){
    active.set(this,programs.has(program))
    return useProgram.call(this,program)
  }
  proto.drawElements=function(...args){
    if(active.get(this)){
      status.calls++
      status.triangles+=args[1]/3
    }
    return drawElements.apply(this,args)
  }
}})
