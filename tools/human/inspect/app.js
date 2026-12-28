import {encodeAppearance,profileNames,populationAt,MAX_APPEARANCE_LENGTH} from '../../../Elsewhere/characters/appearance.js'
import {compressed} from '../../../src/files.js'
import {createLibrary} from '../../../src/human/avatar.js'
import {emotions,visemes} from '../../../src/human/face.js'
import {clipInputs,equipment,initialView,lights,multipage,newPerson,sheetLabels,starter,starters,facePages} from './catalogue.js'
import {createStage} from './stage.js'
import {renderTiles} from './tiles.js'
import {contactSheet,tileAt,nextFrame,percentile,summary} from './sheets.js'
import {$,element,options,pressed,n1,parameterPanel,populationPanel,recipePanel,assetPanel,showCoverage,info} from './panels.js'

function saveAs(name,blob){
  const link=element('a')
  link.download=name
  link.href=URL.createObjectURL(blob)
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),30000)
}
function status(message=''){
  $('message').textContent=message
  $('message').hidden=!message
}
function showMetrics(items){
  const footer=$('metrics')
  footer.replaceChildren()
  for(const [label,value] of items){
    const span=element('span',undefined,footer)
    element('b',value,span)
    span.append(label)
  }
}

async function start(){
  const before=performance.now()
  const {bank,manifest}=JSON.parse($('data').textContent)
  $('data').remove()
  const inflate=async id=>{
    const response=compressed(bank[id])
    delete bank[id]
    return response.arrayBuffer()
  }
  const [lib,motion]=await Promise.all([createLibrary(inflate),inflate('motion').then(b=>JSON.parse(new TextDecoder().decode(b)))])
  const loadMs=performance.now()-before
  const source=$('portrait'),sheet=$('sheet')
  const stage=createStage(source,lib,motion)
  addEventListener('pagehide',e=>{if(!e.persisted)stage.dispose()})
  const view={...initialView}
  let person=starter('female-mechanic'),stats,playing=false,queued=false,last=0,time=0
  let generation=0,series='faces',page=0,result,measuring=false
  const frames=[]
  const live=()=>$('gallery').hidden
  const settings=()=>({person,...population()})
  function queue(){
    if(queued||!live()||measuring)return
    queued=true
    requestAnimationFrame(frame)
  }
  function frame(now){
    queued=false
    if(!live()||measuring)return
    const interval=now-last
    if(playing){
      const dt=last?Math.min(.1,interval/1000):0
      time+=dt
      const duration=stage.clips.get(view.clip)?.duration??3
      view.phase=(view.phase+dt/duration)%1
      $('phase').value=view.phase
      if(last){frames.push(interval);if(frames.length>60)frames.shift()}
    }
    last=playing?now:0
    const scale=Math.min(devicePixelRatio,1.6,1600/Math.max(source.clientWidth,source.clientHeight))
    const w=Math.max(1,Math.round(source.clientWidth*scale)),h=Math.max(1,Math.round(source.clientHeight*scale))
    const pose=playing?{...view,blink:view.blink||undefined}:view
    stats=stage.draw(person,pose,w,h,time)
    $('badge').textContent='LOD '+stats.lod+'  /  '+stats.triangles.toLocaleString('en-US')+' TRI'
    $('caption').textContent=person.profile+'   ·   #'+person.seed+'   ·   '+person.morphs.age+' y   ·   '+
      Math.round(stats.height*100)+' cm'+(stats.lod>=2?'   ·   face motion off':'')
    if(!playing||!frames.length||Math.floor(now/300)!==Math.floor((now-interval)/300)){
      const delta=percentile(frames,.5)
      showMetrics([[delta?'ms/frame':'frame',delta?n1(delta):'paused'],['ms fit',n1(stats.fitMs)],
        ['ms pose',n1(stats.poseMs)],['ms submit',n1(stats.drawMs)],['draws',stats.calls],['meshes',stats.geometries],
        ['textures',stats.textures],['KiB mesh',Math.round(stats.bytes/1024)],['B H1',encodeAppearance(person).length]])
    }
    if(playing)queue()
  }
  function play(enabled){
    playing=enabled;last=0;frames.length=0
    $('play').textContent=playing?'Pause':'Play'
    queue()
  }
  options($('profile'),profileNames)
  options($('starter'),['Choose…',...starters])
  options($('light'),lights)
  options($('kit'),[initialView.kit,...equipment])
  options($('lod'),[0,1,2,3,'Auto'])
  options($('clip'),['Neutral',...stage.clips.keys()])
  options($('mood'),['Rest',...Object.keys(emotions)])
  options($('viseme'),['None',...Object.keys(visemes)])
  options($('shade'),['Surface','Normals','Batches','Weights'])
  options($('joint'),lib.rig.joints.map(j=>j.name))
  $('human').maxLength=MAX_APPEARANCE_LENGTH
  function syncView(){
    for(const [id,value] of Object.entries(view)){
      const input=$(id)
      if(input?.type==='checkbox')input.checked=value
      else if(input)input.value=value
    }
    for(const b of $('frames').children)pressed(b,view.framing===b.dataset.frame)
    $('legend').hidden=view.shade!=='Weights'
    queue()
  }
  for(const id of Object.keys(initialView)){
    const input=$(id)
    if(!input)continue
    input.oninput=()=>{
      if(id==='phase')play(false)
      view[id]=input.type==='checkbox'?input.checked:input.type==='range'?input.valueAsNumber:
        id==='lod'&&input.value!=='Auto'?Number(input.value):input.value
      if(id==='joint')view.shade='Weights'
      if(id==='clip')Object.assign(view,clipInputs(view.clip))
      syncView()
    }
  }
  for(const b of $('frames').children)b.onclick=()=>{
    view.framing=b.dataset.frame;view.zoom=1;syncView()
  }
  $('centre').onclick=()=>{view.angle=0;view.zoom=1;syncView()}
  let drag
  source.onpointerdown=e=>{if(!e.button)drag={start:e.clientX,angle:view.angle}}
  addEventListener('pointerup',()=>{drag=null})
  addEventListener('pointercancel',()=>{drag=null})
  addEventListener('pointermove',e=>{
    if(!drag||!(e.buttons&1)||!live())return
    view.angle=(drag.angle+(drag.start-e.clientX)*.48+5400+180)%360-180
    syncView()
  })
  source.onwheel=e=>{
    e.preventDefault()
    view.zoom=Math.min(2.5,Math.max(.55,view.zoom*Math.exp(-e.deltaY*.0012)))
    syncView()
  }
  $('play').onclick=()=>play(!playing)
  const parameters=parameterPanel(()=>person,p=>{person=p;queue()})
  function setPerson(p){
    person=p
    $('seed').value=p.seed;$('profile').value=p.profile
    $('starter').selectedIndex=0
    parameters()
    queue()
  }
  function generate(next=0){
    const seed=$('seed')
    seed.required=true
    if(!seed.reportValidity())return
    setPerson(newPerson((seed.valueAsNumber+next)>>>0,$('profile').value,population().options))
  }
  $('next').onclick=()=>generate(1)
  $('make').onclick=()=>generate()
  $('seed').onkeydown=e=>{if(e.key==='Enter')generate()}
  $('profile').onchange=()=>generate()
  $('starter').onchange=e=>{if(e.target.selectedIndex)setPerson(starter(e.target.value))}
  const population=populationPanel(()=>{if(live())generate();else renderSheet(series,page)})
  recipePanel(()=>person,setPerson)
  $('show-notices').onclick=()=>$('studio-notices').showModal()
  $('assets').onclick=()=>assetPanel(lib,stage.clips,manifest,loadMs)
  $('audit').onclick=()=>{
    play(false)
    showCoverage(stage.coverage(),stats)
  }
  function mode(single){
    $('layout').hidden=!single;$('gallery').hidden=single
    pressed($('single'),single);pressed($('sheets'),!single)
    if(single)queue()
  }
  function inspectTile(tile){
    generation++
    mode(true)
    if(tile){
      setPerson(tile.person)
      Object.assign(view,tile.view)
      delete view.scaleMetres
      delete view.nativeHeight
      time=.5
      syncView()
    }
  }
  async function renderSheet(id,index=0){
    if(measuring)throw Error('Finish the active measurement first')
    const key=++generation
    play(false);mode(false)
    series=id;page=index;result=undefined
    $('save').disabled=$('codes').disabled=true
    $('prevPage').disabled=!multipage(id)||page===0
    $('nextPage').disabled=!multipage(id)||page>=facePages-1
    $('sheetPage').textContent=multipage(id)?(page+1)+' / '+facePages:sheetLabels[id]
    $('scroll').scrollTop=0
    for(const b of $('series').children)pressed(b,b.dataset.sheet===id)
    $('progress').textContent='Rendering…'
    await nextFrame()
    if(key!==generation)return
    const output=await contactSheet(stage,source,sheet,id,{...settings(),page},(n,total)=>{
      if(key!==generation)return false
      $('progress').textContent=n+' / '+total
      return true
    })
    if(key!==generation||!output)return
    result=output
    const {report}=result
    $('progress').textContent=report.records.length+' samples · '+n1(report.elapsedMs/1000)+' s'
    $('save').disabled=$('codes').disabled=false
    const {fitMs,drawMs,timeMs,bytes}=report.pipeline
    showMetrics([['ms plan',n1(report.generateMs)],['ms fit median',n1(fitMs.median??0)],
      ['ms submit median',n1(drawMs.median)],['ms CPU p95',n1(timeMs.p95)],['KiB peak mesh',Math.round(bytes.max/1024)]])
    return report
  }
  for(const [id,title] of Object.entries(sheetLabels)){
    const button=element('button',title,$('series'))
    button.dataset.sheet=id
    button.onclick=()=>renderSheet(id,multipage(series)&&multipage(id)?page:0)
  }
  $('sheets').onclick=()=>renderSheet(series,page)
  const inspect=()=>inspectTile()
  $('single').onclick=inspect
  $('nextPage').onclick=()=>renderSheet(series,page+1)
  $('prevPage').onclick=()=>renderSheet(series,page-1)
  const filename=()=>'hm08-'+series+'-'+person.seed+'-'+(page+1)
  $('codes').onclick=()=>saveAs(filename()+'.json',new Blob([JSON.stringify(result.report,null,2)],{type:'application/json'}))
  $('save').onclick=()=>{
    const name=filename()+'.png'
    sheet.toBlob(blob=>saveAs(name,blob))
  }
  sheet.onclick=e=>{
    if(!result)return
    const bounds=sheet.getBoundingClientRect()
    const tile=tileAt(result.plan,(e.clientX-bounds.x)*sheet.width/bounds.width,(e.clientY-bounds.y)*sheet.height/bounds.height)
    if(tile)inspectTile(tile)
  }
  async function measure(){
    if(!live()||measuring)throw Error('Open the inspector first')
    play(false)
    measuring=true
    const body=info('Pipeline sample')
    const note=element('p','Measuring generated identities and animated frames…',body)
    const {weights,options}=population(),rows=[],animation=[],intervals=[]
    const {width,height}=source
    const scene={...initialView,clip:'walk',framing:'Body'}
    let last=0,generationMs=0
    try{
      for(let i=-2;i<24;i++){
        await nextFrame()
        if(!$('details').open)return
        const start=performance.now(),p=populationAt(person.seed,i+2,{...options,weights})
        if(i>=0)generationMs+=performance.now()-start
        const metrics=stage.draw(p,scene,width,height)
        if(i>=0)rows.push(metrics)
      }
      for(let i=-2;i<30;i++){
        const now=await nextFrame()
        if(!$('details').open)return
        const metrics=stage.draw(person,{...scene,phase:(i+2)/32},width,height,(i+2)/30)
        if(i>=0){animation.push(metrics);intervals.push(now-last)}
        last=now
      }
      const report={width,height,loadMs,seed:person.seed,identityMs:generationMs/rows.length,
        generated:summary(rows),animated:summary(animation),frameMedian:percentile(intervals,.5),
        frameP95:percentile(intervals,.95),heap:performance.memory?.usedJSHeapSize??null}
      note.textContent='Walk at '+width+' × '+height+'. CPU time includes WebGL submission. Browser frame intervals include presentation and scheduling. Heap size is approximate.'
      element('pre',[
        '24 identities · 30 animated frames · 2 warm-ups each',
        'Generation mean   '+report.identityMs.toFixed(3)+' ms',
        'Fit p50 / p95     '+n1(report.generated.fitMs.median)+' / '+n1(report.generated.fitMs.p95)+' ms',
        'Pose p50 / p95    '+n1(report.animated.poseMs.median)+' / '+n1(report.animated.poseMs.p95)+' ms',
        'Submit p50 / p95  '+n1(report.animated.drawMs.median)+' / '+n1(report.animated.drawMs.p95)+' ms',
        'Frames p50 / p95  '+n1(report.frameMedian)+' / '+n1(report.frameP95)+' ms',
        'Mesh peak         '+Math.round(report.generated.bytes.max/1024)+' KiB',
        'JS heap           '+(report.heap?n1(report.heap/1048576)+' MiB':'Unavailable')
      ].join('\n'),body)
      element('button','Save report',body).onclick=()=>saveAs('hm08-measurement.json',new Blob([JSON.stringify(report,null,2)],{type:'application/json'}))
      return report
    }finally{measuring=false;queue()}
  }
  $('benchmark').onclick=measure
  new ResizeObserver(queue).observe($('stage'))
  setPerson(person)
  syncView()
  await document.fonts.ready
  await nextFrame()
  status()
  async function thumbnails(){
    if(!live()||measuring)throw Error('Open the inspector before generating thumbnails')
    play(false)
    measuring=true
    try{return await renderTiles(stage,source)}
    finally{measuring=false;queue()}
  }
  window.humanInspector={renderSheet,measure,thumbnails,inspect,manifest,stats:()=>stats,loadMs}
}
start().catch(error=>{status(error.message);throw error})
