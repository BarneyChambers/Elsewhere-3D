import {bodyTypes,buildFor} from '../../src/wardrobe/physique.js'
import {names,Preview} from './preview.js'
import {presets,slots,paired,materials,patterns,garments,conditions,zones} from '../../src/wardrobe/catalogue.js'
import {dress,edit,equip,remove,infect,conflicts,stats,serialize,deserialize} from '../../src/wardrobe/wardrobe.js'
import {generateOutfit,environments,regions} from '../../src/wardrobe/population.js'
import {infectedLocal,infectedRarity} from '../../src/wardrobe/distributions.js'
import {infectedBuilds,infectedFemale,infectedRig,rollInfectedBody} from '../../src/infected-identity.js'
import {hash,random} from '../../src/geo.js'
import {strideRate} from '../../src/infected-motion.js'

const $=id=>document.getElementById(id)
const solve=(id,fn)=>$(id).onclick=fn
const change=(id,fn)=>$(id).onchange=fn
const value=id=>$(id).value
const title=x=>x[0].toUpperCase()+x.slice(1).replace(/[A-Z]/g,m=>' '+m.toLowerCase()).replaceAll(/[-_]/g,' ')
const pad=id=>String(id).padStart(3,'0')
const make=(id,entries)=>$(id).replaceChildren(...entries.map(row=>
  Array.isArray(row)?new Option(row[1],row[0]):new Option(title(row),row)))
const collections=[[1,'Civilian'],[16,'Occupations'],[31,'Emergency'],[41,'Military'],[61,'Survivors'],
  [76,'Sports & extremes'],[86,'Historic & formal'],[93,'Novelty'],[101,'Local roles'],[121,'Rare costumes']]
const group=id=>collections.findLast(c=>id>=c[0])[1]
const seed=()=>Math.trunc(+value('seed'))|0
const bodies=[...infectedBuilds.map(b=>b.label),'Male · Hiker','Female · Mechanic','Male · Fisherman']
const stage=()=>+value('stage')
make('collection',[['','All collections'],...collections.map(c=>c[1])])
make('rig',names.map((n,i)=>[i,bodies[i]]))
make('physique',[['','From seed'],...Object.keys(bodyTypes)])
make('clip',[['Idle_Loop','Idle'],['chase','Infected pursuit'],['walk','Walk'],['run','Run'],['Sprint_Loop','Sprint'],['Crouch_Fwd_Loop','Crouch'],
  ['ClimbUp_1m','Climb'],['Jump_Loop','Jump'],['Punch_Jab','Jab'],['Sword_Regular_A','Swing'],['Death01','Fall'],
  ['Driving_Loop','Seated'],['Swim_Fwd_Loop','Swim'],['Zombie_Idle_Loop','Infected idle'],['Zombie_Walk_Fwd_Loop','Shamble'],['Zombie_Scratch','Scratch'],
  ['crawl','Crawl'],['ragdoll','Ragdoll']])
make('stage',['Civilian','Recently infected','Bloodstained','Outbreak injuries','Weathered','Decomposing','Long-term infected'].map((s,i)=>[i-1,s]))
make('slot',slots)
make('fabric',Object.keys(materials))
make('pattern',patterns)
make('condition',conditions)
make('zone',zones)
make('place',environments)
make('region',Object.keys(regions))
$('place').value='hospital'
$('total').textContent=presets.length+' looks'
const canvas=document.querySelector('canvas'),view=new Preview(canvas)
const sources=Object.values(garments)
let state=dress(36,seed()),mode='inspect',request=0,isolate=false
const pinned=[]
const description=({state,build})=>pad(state.preset)+' · '+presets[state.preset-1].name+' · '+(build||buildFor(state.seed))
// Keep captions anchored to the feet as the camera pans and zooms.
// At overview scale the hover tooltip replaces unreadably small text.
const captions=document.createElement('div')
captions.id='captions'
captions.setAttribute('aria-hidden','true')
canvas.after(captions)
function labelGallery(list){
  captions.replaceChildren(...list.map(({id,name})=>{
    const tag=document.createElement('span')
    tag.textContent=pad(id)+' · '+name
    return tag
  }))
}
view.onProjection=({left,top},px)=>{
  const cell=view.dx*px
  captions.hidden=mode!=='gallery'||cell<108
  if(captions.hidden)return
  Object.assign(captions.style,{
    left:(-view.cols*view.dx/2-left)*px+'px',
    top:(top-(view.rows-1)*view.dy/2+.058)*px+'px',
    gridTemplateColumns:'repeat('+view.cols+', '+cell+'px)',
    gridAutoRows:view.dy*px+'px',
    fontSize:Math.min(19,cell*.082)+'px'
  })
}
function looks(){
  const query=value('search').toLowerCase(),collection=value('collection')
  const list=presets.filter(p=>(!collection||group(p.id)===collection)&&
    [pad(p.id),p.name,...p.items.map(i=>garments[i].name)].join(' ').toLowerCase().includes(query))
  $('looks').replaceChildren(...list.map(p=>{
    const el=document.createElement('button')
    el.innerHTML='<small>'+pad(p.id)+'</small>'+p.name
    el.dataset.id=p.id
    el.classList.toggle('active',p.id===state.preset)
    el.onclick=()=>{
      state=dress(p.id,seed(),stage())
      setMode(mode==='compare'?'compare':'inspect',true)
    }
    return el
  }))
}
const current=()=>state.items.find(i=>garments[i.id].slot===value('slot')&&
  (i.side==='both'||value('side')==='both'||i.side===value('side')))
const line=(label,content)=>'<div>'+label+'<b>'+content+'</b></div>'
function check(){
  const id=value('piece')
  const blocked=conflicts(state,id,{side:value('side')}).filter(k=>garments[k].slot!==value('slot'))
  $('issues').textContent=blocked.length?'Remove '+blocked.map(k=>garments[k].name).join(', ')+' first.':''
  $('equip').disabled=!!blocked.length
  $('remove').disabled=!current()
}
function tuning(){
  const item=current()
  $('tuning').hidden=!item
  if(!item)return
  $('color').value='#'+item.color.toString(16).padStart(6,'0')
  $('fabric').value=item.material
  for(const id of ['pattern','fit','sleeve','length','zone'])$(id).value=item[id]
  $('amount').value=item.condition[value('condition')]||0
  $('sleeve').parentElement.hidden=!['undershirt','shirt','midlayer','jacket','coat','suit','dress'].includes(value('slot'))
  $('length').parentElement.hidden=!['trousers','shorts','underwear'].includes(value('slot'))
  $('fit').parentElement.hidden=$('sleeve').parentElement.hidden&&$('length').parentElement.hidden
}
function pieces(){
  const slot=value('slot')
  if(!paired.includes(slot))$('side').value='both'
  $('side').parentElement.hidden=!paired.includes(slot)
  make('piece',sources.filter(g=>g.slot===slot).map(g=>[g.id,g.name]))
  if(current())$('piece').value=current().id
  $('pieceCount').textContent=state.items.length+' worn'
  $('worn').replaceChildren(...state.items.map(i=>{
    const el=document.createElement('button')
    el.classList.toggle('active',i===current())
    el.textContent=garments[i.id].name+(i.side==='both'?'':' · '+i.side)
    el.onclick=()=>{$('slot').value=garments[i.id].slot;$('side').value=i.side;pieces();if(isolate)refresh()}
    return el
  }))
  check()
  tuning()
  $('ratings').innerHTML=Object.entries(stats(state)).map(([k,x])=>line(title(k),k==='weight'?x.toFixed(1)+' kg':
    ['storage','attachments'].includes(k)?String(x):Math.round(x*100)+'%')).join('')
}
function context(){
  const mixed=mode==='crowd'&&value('day')
  return {environment:value('place'),region:value('region'),stage:mixed?undefined:stage(),
    infected:mixed?true:stage()>=0,days:mixed?Number(mixed)-1:0,weather:value('weather'),
    degrees:{Snow:-6,Clear:17,Rain:12,Heat:36}[value('weather')]}
}
function crowd(){
  const distribution=new Map(),settings=context()
  const {infected}=settings
  let women=0
  const actors=Array.from({length:+value('size')},(_,i)=>{
    const id='studio/'+i,state=generateOutfit(seed(),id,settings)
    const {model,scale}=rollInfectedBody(random(hash(id,seed())))
    const rig=infectedRig(model)
    if(infectedFemale(rig))women++
    const name=presets[state.preset-1].name
    distribution.set(name,(distribution.get(name)||0)+1)
    return {state,rig,id,scale}
  })
  $('odds').hidden=!infected
  if(infected){
    $('rolls').innerHTML=line('On-site role roll',infectedLocal[settings.environment]+'%')+
      '<p>Street weights when no local role or special encounter wins</p>'+
      infectedRarity.map(t=>line(t.name,(t.weight/100)+'%')).join('')+
      '<p>Collectible costumes roll separately, 1 in 10,000 eligible infected. Events can boost novelty outfits.</p>'
  }
  $('counts').innerHTML=line('Women / men',women+' / '+(actors.length-women))+
    [...distribution].sort((a,b)=>b[1]-a[1]).map(([name,n])=>line(name,n)).join('')
  return actors
}
async function refresh(){
  const active=++request
  $('busy').hidden=false
  $('busy').textContent='Fitting garments…'
  const showCrowd=mode==='crowd',gallery=mode==='gallery',compare=mode==='compare'
  $('chase').hidden=value('clip')!=='chase'
  view.gait=+value('gait')
  view.speed=+value('speed')
  const seconds=Math.PI*2/(view.speed*strideRate(view.speed))
  if(view.cycle)view.time*=seconds/view.cycle
  view.cycle=seconds
  $('pace').textContent=view.speed.toFixed(2)+' m/s'
  $('population').hidden=!showCrowd
  $('stage').parentElement.hidden=showCrowd&&!!value('day')
  $('editor').hidden=showCrowd||gallery
  $('rig').parentElement.hidden=showCrowd
  $('physique').parentElement.hidden=showCrowd
  $('builds').hidden=showCrowd||gallery
  $('pin').hidden=showCrowd||gallery
  $('pin').textContent=pinned.length>=3?'Clear pins':'Pin look'
  const hero={state,rig:+value('rig'),build:value('physique')||undefined}
  if(!current()||mode!=='inspect')isolate=false
  if(isolate)hero.single=current().id
  $('isolate').textContent=isolate?'Show full outfit':'Isolate piece'
  $('isolate').classList.toggle('active',isolate)
  $('isolate').hidden=mode!=='inspect'
  $('portrait').hidden=mode!=='inspect'||isolate
  $('recast').hidden=gallery||showCrowd||isolate
  const section=value('collection')
  const list=section?presets.filter(p=>group(p.id)===section):presets
  if(gallery)labelGallery(list)
  const grid=showCrowd?crowd():gallery?list.map(p=>({state:dress(p.id,seed()?seed()+p.id:0,stage()),rig:hero.rig,build:hero.build})):
    compare?[...pinned,hero]:[hero]
  $('serial').textContent=showCrowd?'FIELD SURVEY':gallery?'COLLECTION':compare?'SIDE BY SIDE':pad(state.preset)+' / '+group(state.preset).toUpperCase()
  $('title').textContent=showCrowd?title(value('place'))+' · '+grid.length:gallery?section||'All '+list.length+' looks':compare?'Line-up':presets[state.preset-1].name
  $('subtitle').textContent=showCrowd?title(value('region'))+' · '+value('weather')+' · Seed '+seed():
    gallery?section?list.length+' looks':sources.length+' pieces · '+slots.length+' slots':compare?grid.map(description).join('  /  '):bodies[hero.rig]+' · '+(hero.build||buildFor(state.seed))+' · '+state.items.length+' pieces'
  if(isolate)$('title').textContent=garments[hero.single].name
  for(const el of $('looks').children)el.classList.toggle('active',+el.dataset.id===state.preset)
  pieces()
  try{
    if(!await view.show(grid,mode,value('clip'),(i,n)=>$('busy').textContent='Fitting '+i+' / '+n))return
    if(active===request){
      $('busy').hidden=true
      $('view').dataset.ready=String(grid.length)
    }
  }catch(e){
    $('busy').textContent=e.message
    console.error(e)
  }
}
function setMode(next,select=false){
  isolate=false
  if(next==='compare'&&!pinned.length)pinned.push({state:dress(state.preset===1?36:1,seed(),stage()),rig:+value('rig')})
  mode=next
  for(const el of $('modes').children)el.classList.toggle('active',el.dataset.mode===mode)
  if(select){
    const item=state.items.find(g=>['shirt','jacket','coat','suit','costume','dress','midlayer'].includes(garments[g.id].slot))||state.items[0]
    $('slot').value=item?garments[item.id].slot:'shirt'
    $('side').value='both'
  }
  view.reset(['gallery','crowd'].includes(mode)?0:-.28)
  refresh()
}
function restore(next){
  state=next
  $('seed').value=state.seed
  $('stage').value=state.stage
  setMode('inspect',true)
}
$('search').oninput=looks
change('collection',()=>{
  looks()
  if(mode==='gallery')setMode('gallery')
})
change('slot',()=>{$('side').value='both';pieces();if(isolate)refresh()})
change('piece',check)
change('side',()=>{pieces();if(isolate)refresh()})
solve('isolate',()=>{isolate=!isolate;refresh()})
change('condition',tuning)
for(const btn of $('modes').children)btn.onclick=()=>setMode(btn.dataset.mode)
for(const id of ['rig','physique','clip','place','region','weather','size','gait','speed','day'])change(id,refresh)
$('speed').oninput=()=>{$('pace').textContent=(+value('speed')).toFixed(2)+' m/s'}
change('seed',()=>{state=dress(state.preset,seed(),stage());refresh()})
change('stage',()=>{
  state=infect(state,stage())
  for(const pin of pinned)pin.state=infect(pin.state,stage())
  if(stage()>=0&&value('clip')==='Idle_Loop')$('clip').value='Zombie_Idle_Loop'
  if(stage()<0&&value('clip').startsWith('Zombie'))$('clip').value='Idle_Loop'
  refresh()
})
solve('shuffle',()=>{$('seed').value=seed()+1;$('seed').onchange()})
solve('recast',()=>{
  $('seed').value=(seed()+1)|0
  state=infect({...infect(state,-1),seed:seed()},stage())
  refresh()
})
solve('roll',()=>{
  $('seed').value=seed()+1
  if(mode==='crowd'||mode==='gallery'){refresh();return}
  const id=1+((Math.imul(seed(),2654435761)>>>0)%presets.length)
  state=dress(id,seed(),stage())
  setMode(mode,true)
})
solve('generate',refresh)
// Measure the complete animation loop and WebGL submission at the current
// viewport and pixel ratio. Browser scheduling and display pacing are included.
const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve))
solve('benchmark',async()=>{
  if(!$('busy').hidden||mode!=='crowd')return
  const panel=$('results')
  const old=view.paused
  view.paused=false
  $('benchmark').disabled=true
  panel.textContent='60 frame intervals per population\n'
  const results=[]
  try{
    for(const count of [10,100,500,1000]){
      $('size').value=count
      const start=performance.now()
      const next=request+1
      await refresh()
      if(next!==request||!$('busy').hidden)throw Error('Scene changed')
      const build=performance.now()-start
      for(let j=0;j<18;j++)await frame()
      let previous=performance.now()
      const timings=[]
      for(let j=0;j<60;j++){
        await frame()
        if(next!==request||document.hidden)throw Error('Scene changed or tab hidden')
        const now=performance.now()
        timings.push(now-previous)
        previous=now
      }
      timings.sort((a,b)=>a-b)
      const mean=timings.reduce((a,b)=>a+b)/timings.length
      const {calls,triangles}=view.gl.info.render
      const mib=view.bytes/1048576
      const record={count,build,mean,median:(timings[29]+timings[30])/2,p95:timings[56],calls,triangles,
        bufferBytes:view.bytes,lod:view.lod,usedJSHeapSize:performance.memory?.usedJSHeapSize,
        width:canvas.width,height:canvas.height,seed:seed(),action:value('clip'),...context()}
      results.push(record)
      panel.textContent+=count+' · '+mean.toFixed(1)+' ms · '+calls+' draws\n'+mib.toFixed(1)+' MiB buffers · p95 '+timings[56].toFixed(1)+' ms\n'
      panel.dataset.measurements=JSON.stringify(results)
    }
  }catch(e){panel.textContent+=e.message}
  finally{view.paused=old;$('benchmark').disabled=false}
})
solve('builds',()=>{
  const selected=value('physique')||buildFor(state.seed)
  pinned.length=0
  for(const build of ['Skinny','Athletic','Chubby','Hourglass'].filter(n=>n!==selected).slice(0,3)){
    pinned.push({state,rig:+value('rig'),build})
  }
  setMode('compare')
  view.size=1
  view.pan.set(0,0)
  view.resize()
})
solve('pin',()=>{
  if(pinned.length===3){pinned.length=0;setMode('inspect');return}
  pinned.push({state,rig:+value('rig'),build:value('physique')||undefined})
  state=dress(state.preset%presets.length+1,seed(),stage())
  setMode('compare',true)
})
solve('equip',()=>{state=equip(state,value('piece'),{side:value('side')});refresh()})
solve('remove',()=>{state=remove(state,value('slot'),value('side'));refresh()})
function update(patch){
  state=edit(state,value('slot'),patch,value('side'))
  refresh()
}
for(const id of ['fit','sleeve','length','pattern','zone'])change(id,()=>update({[id]:$(id).type==='range'?+value(id):value(id)}))
change('color',()=>update({color:parseInt(value('color').slice(1),16)}))
change('fabric',()=>update({material:value('fabric')}))
change('amount',()=>update({condition:{...current().condition,[value('condition')]:+value('amount')}}))
solve('reset',()=>update({condition:{}}))
solve('portrait',()=>{
  view.portrait=!view.portrait
  $('portrait').textContent=view.portrait?'Full body':'Face'
  $('portrait').classList.toggle('active',view.portrait)
  view.reset(view.angle)
})
solve('home',()=>view.reset())
solve('back',()=>view.reset(Math.PI))
solve('rotate',()=>{view.spin=!view.spin;$('rotate').classList.toggle('active',view.spin)})
solve('pause',()=>{
  view.paused=!view.paused
  $('pause').textContent=view.paused?'Play':'Pause'
  $('step').hidden=!view.paused
  $('phase').value=Math.floor(view.time/view.cycle%1*36)
})
$('phase').oninput=()=>{view.time=+value('phase')/36*view.cycle}
function transfer(save){
  $('transferTitle').textContent=save?'Save look':'Import a look'
  $('notice').textContent=''
  $('text').value=save?serialize(state):''
  $('confirm').textContent=save?'Copy JSON':'Apply look'
  $('transfer').showModal()
  $('text').select()
  solve('confirm',async()=>{
    try{
      if(save){
        await navigator.clipboard.writeText($('text').value)
        $('notice').textContent='Copied'
      }else{
        restore(deserialize($('text').value))
        $('transfer').close()
      }
    }catch(e){$('notice').textContent=save?'Select the text and copy it manually.':e.message}
  })
}
solve('save',()=>transfer(true))
solve('load',()=>transfer(false))
solve('close',()=>$('transfer').close())
function hover(e){
  const a=view.hit(e.offsetX/canvas.clientWidth,e.offsetY/canvas.clientHeight)
  const el=$('hover')
  el.hidden=!a||mode==='inspect'
  if(!el.hidden){
    el.textContent=description(a)
    el.style.left=Math.max(0,Math.min(canvas.clientWidth-el.offsetWidth,e.offsetX+8))+'px'
    el.style.top=Math.max(0,e.offsetY-31)+'px'
  }
  return a
}
canvas.onmousemove=hover
canvas.onmouseleave=()=>$('hover').hidden=true
canvas.ondblclick=e=>{
  const actor=hover(e)
  if(!actor||mode==='inspect')return
  $('rig').value=actor.rig
  $('physique').value=actor.build||''
  $('hover').hidden=true
  restore(actor.state)
}
let previous=0,mark=0,samples=0
function animate(now){
  const dt=(now-previous)*.001
  previous=now
  if($('busy').hidden){
    const {calls,triangles}=view.render(Math.min(.1,dt))
    samples++
    if(now-mark>520){
      $('stats').textContent=[((now-mark)/samples).toFixed(1)+' ms',calls+' draws',triangles.toLocaleString()+' tris',
        (view.bytes/1048576).toFixed(1)+' MiB buffers','LOD '+view.lod].join('  ·  ')
      samples=0;mark=now
    }
  }else{samples=0;mark=now}
  requestAnimationFrame(animate)
}
const pursuit=new URLSearchParams(location.search).has('pursuit')
if(pursuit){
  $('day').value=1
  $('stage').value=0
  $('place').value='residential'
  $('size').value=10
  $('clip').value='chase'
  state=dress(1,seed(),stage())
}else{
  // Journal links carry only the clothing export and survivor rig. Load
  // the same validated format as Import, without modifying a game save.
  const link=new URLSearchParams(location.hash.slice(1))
  const rig=names.indexOf(link.get('rig'))
  if(rig!==-1)$('rig').value=rig
  if(Object.hasOwn(bodyTypes,link.get('build')))$('physique').value=link.get('build')
  if(link.has('look')){
    try{
      state=deserialize(link.get('look'))
      $('seed').value=state.seed
      $('stage').value=state.stage
    }catch{
      $('hint').textContent='Could not read the linked outfit. Showing a sample instead.'
    }
  }
}
looks()
setMode(pursuit?'crowd':'inspect',true)
$('looks').querySelector('.active')?.scrollIntoView({block:'center'})
requestAnimationFrame(animate)
