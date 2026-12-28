import {WebGLRenderer} from 'three'
import {compressed} from '../../../src/files.js'
import {createLibrary} from '../../../src/human/avatar.js'
import {counts,seed,viewport} from './plan.js'
import {makeWorkload} from './scene.js'
import {sampleWorkload} from './measure.js'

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
function show(rows){
  $('rows').replaceChildren()
  for(const r of rows){
    const line=document.createElement('tr')
    for(const value of [r.label,r.submitted+'/'+r.count,r.calls,r.triangles.toLocaleString('en-US'),
      ms(r.poseMs.median),ms(r.cpuMs.median),ms(r.gpuMs?.median),ms(r.frameMs.median),
      mib(r.storage.geometryBytes),mib(r.storage.baseTextureBytes),mib(r.endHeap)]){
      const td=document.createElement('td')
      td.textContent=value
      line.append(td)
    }
    $('rows').append(line)
  }
}

async function start(){
  const t=performance.now()
  const {files,bank,sizes,poseDigest}=JSON.parse($('data').textContent)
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
  const buttons=['one','all','png','json']
  let busy=false,report,last
  async function sample(count){
    if(busy)throw Error('A load sample is already running')
    busy=true
    for(const id of buttons)$(id).disabled=true
    status('Submitting '+count+' animated characters…')
    try{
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
      status(row.submitted+' submitted · '+row.individual+' individual · '+row.instanced+' instanced · GPU '+row.gpuStatus)
    }catch(error){status(error.message);throw error}
  }
  $('one').onclick=()=>run([Number($('count').value)])
  $('all').onclick=()=>run(counts)
  $('png').onclick=()=>{
    const a=document.createElement('a')
    a.href=last
    a.download='characters-'+report.scenes.at(-1).count+'.png'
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
