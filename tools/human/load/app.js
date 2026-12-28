import {WebGLRenderer} from 'three'
import {compressed} from '../../../src/files.js'
import {createLibrary} from '../../../src/human/avatar.js'
import {comparisons,counts,seed,viewport} from './plan.js'
import {makeWorkload} from './scene.js'
import {drawStats,sampleWorkload} from './measure.js'

const $=id=>document.getElementById(id)
const status=text=>{$('message').textContent=text}
const ms=value=>value==null?'—':value.toFixed(2)
const mib=bytes=>bytes==null?'—':(bytes/1048576).toFixed(1)
function save(name,blob){
  const a=document.createElement('a')
  a.download=name
  a.href=URL.createObjectURL(blob)
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
function line(target,values){
  const tr=document.createElement('tr')
  for(const value of values){
    const td=document.createElement('td')
    td.textContent=value
    tr.append(td)
  }
  $(target).append(tr)
}
const format=n=>n.toLocaleString('en-US')
function show(rows){
  $('rows').replaceChildren()
  for(const r of rows){
    line('rows',[r.label,r.submitted+'/'+r.count,r.calls,format(r.triangles),format(r.storage.maskedBodyTriangles),
      ms(r.poseMs?.median),ms(r.cpuMs?.median),ms(r.gpuMs?.median),ms(r.frameMs?.median),
      mib(r.storage.geometryBytes),mib(r.storage.baseTextureBytes),mib(r.endHeap)])
  }
  const current=rows.at(-1)
  $('tiers').replaceChildren()
  for(const [tier,count] of Object.entries(current.bands)){
    const t=current.storage.tiers[tier]
    line('tiers',[tier,count,t.draws,format(t.triangles),format(t.bodySourceTriangles),format(t.bodyTriangles),
      format(t.maskedBodyTriangles),mib(t.geometryBytes),mib(t.baseTextureBytes)])
  }
  $('breakdown').hidden=false
}
function labelSheet(canvas,row){
  const sheet=document.createElement('canvas')
  sheet.width=canvas.width
  sheet.height=canvas.height
  const g=sheet.getContext('2d')
  g.drawImage(canvas,0,0)
  const titles=Object.keys(row.bands)
  g.font='600 18px system-ui'
  g.textAlign='center'
  for(const [i,title] of titles.entries()){
    g.fillStyle=title.startsWith('HM08')?'#f6c57f':title.startsWith('Wardrobe')?'#f3f6de':'#ace0da'
    g.fillText(title,(i+.5)*sheet.width/titles.length,36)
  }
  return sheet.toDataURL('image/png')
}

async function start(){
  const t=performance.now()
  const {files,bank,images,sizes,poseDigest}=JSON.parse($('data').textContent)
  $('data').remove()
  globalThis.GAME_FILES=files
  const publicLib=await createLibrary(id=>compressed(bank[id]).arrayBuffer())
  const decoded=performance.now()
  const workload=await makeWorkload(publicLib)
  for(const holder of [files,bank])for(const key of Object.keys(holder))delete holder[key]
  const canvas=document.querySelector('canvas')
  const renderer=new WebGLRenderer({canvas,antialias:true})
  renderer.setSize(viewport.width,viewport.height,false)
  renderer.setClearColor(0x23434a)
  addEventListener('pagehide',event=>{
    if(event.persisted)return
    workload.dispose()
    renderer.dispose()
  })
  const gl=renderer.getContext()
  const debug=gl.getExtension('WEBGL_debug_renderer_info')
  const metadata={seed,viewport,publicLoadMs:decoded-t,sceneLoadMs:performance.now()-decoded,sizes,poseDigest,
    adapter:debug?gl.getParameter(debug.UNMASKED_RENDERER_WEBGL):null,
    timer:!!gl.getExtension('EXT_disjoint_timer_query_webgl2'),threads:navigator.hardwareConcurrency}
  const buttons=['one','all','png','json',...comparisons]
  let busy=false,report,last
  async function sample(count){
    if(busy)throw Error('A load sample is already running')
    busy=true
    for(const id of buttons)$(id).disabled=true
    const compare=comparisons.includes(count)
    status(compare?'Comparing four residents across nine detail levels…':'Submitting '+count+' animated characters…')
    try{
      canvas.hidden=false
      $('sheet').hidden=true
      if(compare){
        await workload.prepare(images)
        const meta=workload.setup(count)
        workload.animate(.375)
        renderer.render(workload.scene,workload.camera)
        const row={...meta,...drawStats(renderer,workload,meta.count)}
        last=labelSheet(canvas,row)
        $('sheet').src=last
        $('sheet').hidden=false
        canvas.hidden=true
        return row
      }
      const row=await sampleWorkload(renderer,workload,count)
      // Capture a fixed, untimed phase after the query window has ended.
      workload.animate(.375)
      renderer.render(workload.scene,workload.camera)
      last=canvas.toDataURL('image/png')
      return row
    }finally{
      busy=false
      for(const id of buttons)$(id).disabled=false
    }
  }
  async function run(list){
    report={...metadata,scenes:[]}
    try{
      for(const n of list){
        const row=await sample(n)
        report.scenes.push(row)
        show(report.scenes)
      }
      const row=report.scenes.at(-1)
      status(row.comparison?row.label+' · Same resident, pose key and scale across each row · Untimed':
        row.submitted+' submitted · '+row.individual+' individual · '+row.instanced+' instanced · GPU '+row.gpuStatus)
    }catch(error){status(error.message);throw error}
  }
  $('one').onclick=()=>run([Number($('count').value)])
  $('all').onclick=()=>run(counts)
  for(const key of comparisons){
    $(key).disabled=false
    $(key).onclick=()=>run([key])
  }
  $('png').onclick=()=>{
    const a=document.createElement('a')
    a.href=last
    const row=report.scenes.at(-1)
    a.download='characters-'+(row.comparison??row.count)+'.png'
    a.click()
  }
  $('json').onclick=()=>save('human-load.json',new Blob([JSON.stringify(report,null,2)],{type:'application/json'}))
  $('show-notices').onclick=()=>$('studio-notices').showModal()
  for(const count of counts)$('count').append(new Option(count.toString(),count))
  $('one').disabled=$('all').disabled=false
  status('Choose a scene or run all seven once. GPU timer '+(metadata.timer?'available.':'unavailable on this browser.'))
  window.humanLoad={metadata,run:async count=>{
    await run([count])
    return {row:report.scenes[0],png:last.split(',')[1]}
  }}
}
start().catch(error=>{status(error.message);throw error})
