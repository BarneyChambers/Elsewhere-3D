import {boatCode,boatIndex,boatOrder,boatTiers,boatTypes,readBoatCode} from '../../src/boats/catalogue.js'
import {boatPlan} from '../../src/boats/plan.js'
import {boatColours} from '../../src/boats/finish.js'
import {icon,printIcons} from '../motor-pool/icons.js'
import {BoatStudio} from './render.js'
import {Gallery,bookmark} from './cards.js'
import {bySeed,drives,hex,hullNames,knots,linkedOrder,trialLink,metres,outfits,readSaved,sampleFor,samples,savedKey,
  savedLimit,selectOrders,strip,title,writeSaved} from './library.js'
import {download,glb,png,poster} from './exports.js'

const el=id=>document.getElementById(id)
const each=(selector,fn)=>document.querySelectorAll(selector).forEach(fn)
const write=(id,text)=>el(id).textContent=text
const click=(id,fn)=>el(id).addEventListener('click',fn)
const pressed=(button,state)=>button.setAttribute('aria-pressed',String(state))
const option=(select,value,label)=>select.add(new Option(label,value))
const seed=()=>crypto.getRandomValues(new Uint32Array(1))[0]
const saved=new Map()
let order,studio,gallery,page='studio',expanded=false,offset=0,columns=0,busy=false,timeout

function toast(text){
  clearTimeout(timeout)
  write('toast',text);el('toast').hidden=false
  timeout=setTimeout(()=>el('toast').hidden=true,3600)
}
function remember(){
  try{
    localStorage.setItem(savedKey,writeSaved([...saved.values()]))
    write('storage','')
  }catch{write('storage','Saved for this session only. Export JSON to keep your builds.')}
}
function refreshSaved(){
  write('count',saved.size)
  bookmark(el('pin'),boatIndex.get(order.key).name,saved.has(boatCode(order)),true)
  each('.bookmark',button=>bookmark(button,button.dataset.name,saved.has(button.dataset.code)))
  el('saveFile').disabled=!saved.size
  el('lineup').disabled=!saved.size||!studio
}
function toggleSaved(o){
  const code=boatCode(o)
  if(saved.has(code)){
    saved.delete(code)
    toast('Removed '+boatIndex.get(o.key).name+' from Saved.')
  }else if(saved.size>=savedLimit){
    toast('Your saved fleet holds '+savedLimit+' boats. Remove a build first.')
    return
  }else{
    saved.set(code,o)
    toast('Saved '+boatIndex.get(o.key).name+'.')
  }
  remember();refreshSaved()
  if(page==='saved'){
    const index=[...el('cards').querySelectorAll('.bookmark')].findIndex(b=>b.dataset.code===code)
    catalogue()
    const controls=el('cards').querySelectorAll('.bookmark')
    ;(controls[Math.min(index,controls.length-1)]||el('import')).focus()
  }
}
async function importFile(){
  const file=el('file').files[0]
  if(!file)return
  try{
    if(file.size>65536)throw Error('Choose a Boat Yard file under 64 KB.')
    const text=await file.text()
    const merged=readSaved(text,[...saved.values()])
    const added=merged.length-saved.size
    for(const o of merged)saved.set(boatCode(o),o)
    remember();refreshSaved()
    if(page==='saved')resetFilters()
    toast(added?'Added '+added+' saved '+(added===1?'boat.':'boats.'):'Those builds are already saved.')
  }catch(error){toast(error.message)}
  finally{el('file').value=''}
}

function menus(open){
  el('downloads').hidden=!open
  el('export').setAttribute('aria-expanded',String(open))
}
function show(pageName){
  if(expanded)expand(false)
  page=pageName;menus(false)
  const visible=page==='studio'
  el('studio').hidden=!visible
  el('library').hidden=visible
  if(studio){studio.visible=visible;studio.redraw()}
  each('nav [data-page]',b=>{
    if(b.dataset.page===page)b.setAttribute('aria-current','page')
    else b.removeAttribute('aria-current')
  })
  if(!visible){
    write('heading',page==='saved'?'Saved builds':'Catalogue')
    el('import').hidden=page!=='saved'
    resetFilters()
  }else more()
  window.scrollTo(0,0)
}

function more(direction=0){
  if(page!=='studio')return
  const shelf=el('strip')
  const size=Number(getComputedStyle(shelf).getPropertyValue('--columns'))||5
  columns=size
  offset=(offset+direction*size+strip.length)%strip.length
  const list=Array.from({length:size},(_,i)=>strip[(offset+i)%strip.length])
  gallery.show(shelf,list,saved)
}
function catalogue(){
  if(page==='studio')return
  const orders=page==='saved'?[...saved.values()].reverse():samples
  const list=selectOrders(orders,{search:el('search').value,tier:el('tierFilter').value,
    drive:el('driveFilter').value,water:el('waterFilter').value,sort:el('sort').value})
  write('results',list.length+' of '+orders.length+(orders.length===1?' boat':' boats'))
  el('empty').hidden=orders.length>0
  el('filters').hidden=!orders.length;el('clear').hidden=!orders.length
  gallery.show(el('cards'),list,saved)
}
function resetFilters(){
  each('#filters input,#filters select',input=>input.value='')
  catalogue()
}

function cameraControls(){
  if(!studio)return
  for(const key of ['night','turn'])pressed(el(key),studio.options[key])
  el('turn').innerHTML=studio.options.turn?icon('pause')+'Stop':icon('play')+'Rotate'
  el('stage').classList.toggle('night',studio.options.night)
  each('[data-opt]',b=>pressed(b,studio.options[b.dataset.opt]))
  each('[data-angle]',b=>pressed(b,!studio.options.turn&&!studio.view.manual&&studio.view.angle===b.dataset.angle))
}
function expand(value){
  expanded=value
  document.body.classList.toggle('focus',value)
  pressed(el('expand'),value)
  el('expand').innerHTML=icon(value?'shrink':'expand')
  for(const node of [document.querySelector('header'),document.querySelector('footer'),document.querySelector('aside'),el('shelf'),el('details')])node.inert=value
  el('expand').focus({preventScroll:true})
}

function seedState(){
  el('apply').disabled=el('seed').value===String(order.stamp)
}
function codeState(){
  el('copy').innerHTML=el('code').value.trim()===boatCode(order)?icon('copy')+'Copy':icon('arrow')+'Load'
}
function choose(next,reset=false){
  const p=boatPlan(next)
  if(!p)return
  order=p.order
  if(reset)studio?.look('angle')
  studio?.set(order)
  el('type').value=p.key;el('seed').value=p.order.stamp;el('code').value=boatCode(order)
  seedState();codeState()
  el('outfit').replaceChildren()
  for(const item of outfits(order)){
    option(el('outfit'),item.order.stamp,'0'+(item.variant+1)+'   /   '+item.fit)
  }
  el('outfit').value=order.stamp
  el('rarity').dataset.tier=p.tier
  write('name',p.name);write('rarity',p.tier);write('family',hullNames[p.hull])
  write('drive',(p.engines===3?'Triple ':p.engines===2?'Twin ':'')+drives[p.drive])
  write('length',metres(p.length));write('beam',metres(p.beam));write('draft',metres(p.draft));write('speed',knots(p.speed))
  write('kw',p.kw.toLocaleString('en-GB')+' kW');write('mass',p.kg.toLocaleString('en-GB')+' kg')
  write('fuelLabel',p.kWh?'Battery':'Tank');write('tank',p.fuel+(p.kWh?' kWh':' L'))
  write('seats',p.seats.length);write('waters',p.waters.map(title).join(' · ')+(p.offshore?' · Offshore':''))
  write('sites',p.sites.map(title).join(' · '))
  write('paintName',boatColours[order.scheme].name)
  each('#paint button',(b,i)=>pressed(b,order.scheme===i))
  write('query','#boat='+boatCode(order))
  el('sail').href=trialLink(order,location.search)
  refreshSaved()
}
function step(direction){
  const i=samples.findIndex(o=>o.key===order.key)
  choose(samples[(i+direction+samples.length)%samples.length])
}
function draw(){choose(boatOrder(seed()))}
function reroll(){choose({...order,stamp:seed()})}

async function codeAction(e){
  e.preventDefault()
  const field=el('code'),value=field.value.trim()
  if(value!==boatCode(order)){
    const parsed=readBoatCode(value)
    if(!parsed){toast('Check the EW1 code or press Escape to restore this boat.');field.focus();field.select();return}
    choose(parsed,true);toast('Loaded '+boatIndex.get(parsed.key).name+'.')
    return
  }
  try{
    await navigator.clipboard.writeText(value)
    toast('Boat code copied. Paste it in Explore → Motor book → Boats.')
  }catch{
    field.focus();field.select()
    toast('The code is selected. Use your device’s Copy command.')
  }
}

function guide(launch){
  write('topic',launch?'Drive in Explore':'Keyboard shortcuts')
  el('keys').hidden=launch;el('launch').hidden=!launch
  el('guide').showModal()
}

async function exportBuild(kind){
  menus(false)
  if(busy)return
  const o=order,code=boatCode(o)
  busy=true;el('export').disabled=true
  try{
    if(kind==='picture')download(await png(studio.snapshot()),code+'.png')
    if(kind==='model')download(await glb(o),code+'.glb')
    if(kind==='saveFile')download(new Blob([writeSaved([...saved.values()])],{type:'application/json'}),'Boat Yard.json')
    if(kind==='poster'||kind==='lineup'){
      const list=kind==='poster'?samples:[...saved.values()]
      const name=kind==='poster'?'Boat catalogue':'Saved builds'
      const result=await poster(list,name,item=>gallery.picture(item),(n,total)=>toast('Rendering '+n+' of '+total+'…'))
      download(result,name+'.png')
    }
    toast('Export ready.')
  }catch(error){toast('Could not export. '+error.message)}
  finally{busy=false;el('export').disabled=false}
}

function keys(e){
  if(e.ctrlKey||e.altKey||e.metaKey||e.defaultPrevented||document.querySelector('dialog[open]'))return
  if(e.key==='Escape'){
    if(!el('downloads').hidden){menus(false);el('export').focus()}
    else if(expanded)expand(false)
    else if(e.target===el('code')){el('code').value=boatCode(order);codeState()}
    else if(e.target===el('seed')){el('seed').value=order.stamp;seedState()}
    return
  }
  if(page!=='studio'||e.repeat||e.target.matches('input,select,textarea'))return
  if(e.key===' '&&e.target.matches('button'))return
  const actions={r:()=>studio?.look('angle'),f:()=>expand(!expanded),s:()=>toggleSaved(order),
    ' ':()=>studio?.toggle('turn'),n:draw,d:reroll}
  const key=e.key.toLowerCase()
  if(Object.hasOwn(actions,key)){e.preventDefault();actions[key]()}
}

function init(){
  printIcons()
  try{
    const text=localStorage.getItem(savedKey)
    if(text)for(const savedOrder of readSaved(text))saved.set(boatCode(savedOrder),savedOrder)
  }catch{write('storage','Could not read saved builds on this device.')}
  try{studio=new BoatStudio(el('boat'),cameraControls)}
  catch{
    el('fallback').hidden=false
    write('fallback','The 3D preview needs WebGL 2. The catalogue, codes and GLB export still work.')
    each('[data-opt],.viewBar button,#picture,#poster,#night,#expand',b=>b.disabled=true)
  }
  gallery=new Gallery(studio,o=>{
    choose(o,true);show('studio')
    el('boat').focus({preventScroll:true})
  },toggleSaved)
  for(const tier of boatTiers){
    const group=document.createElement('optgroup')
    group.label=title(tier)
    for(const type of boatTypes)if(type.tier===tier)group.append(new Option(type.name,type.key))
    el('type').append(group)
    option(el('tierFilter'),tier,title(tier))
  }
  for(const [id,drive] of Object.entries(drives))option(el('driveFilter'),id,drive)
  for(const water of ['river','lake','sea','offshore'])option(el('waterFilter'),water,title(water))
  write('total',samples.length)
  boatColours.forEach(({name,hull,stripe,bottom},scheme)=>{
    const button=document.createElement('button')
    button.setAttribute('aria-label',name);button.title=name
    button.style.background='linear-gradient(161deg,'+hex(hull)+' 53%,'+hex(stripe)+' 54% 67%,'+hex(bottom)+' 68%)'
    button.addEventListener('click',()=>choose({...order,scheme}))
    el('paint').append(button)
  })
  each('[data-page]',b=>b.addEventListener('click',()=>show(b.dataset.page)))
  each('[data-opt]',b=>b.addEventListener('click',()=>studio.toggle(b.dataset.opt)))
  each('[data-angle]',b=>b.addEventListener('click',()=>studio.look(b.dataset.angle)))
  each('#downloads button',b=>b.addEventListener('click',()=>exportBuild(b.id)))
  each('#filters select',b=>b.addEventListener('change',catalogue))
  el('search').addEventListener('input',catalogue)
  el('type').addEventListener('change',e=>choose(sampleFor.get(e.target.value)))
  el('outfit').addEventListener('change',e=>choose(bySeed(order,e.target.value)))
  el('seed').addEventListener('input',seedState)
  el('seedForm').addEventListener('submit',e=>{
    e.preventDefault()
    const entered=bySeed(order,el('seed').value)
    if(entered)choose(entered)
    else{toast('Use a whole number between 0 and 4294967295.');el('seed').focus()}
  })
  el('code').addEventListener('input',codeState)
  el('codeForm').addEventListener('submit',codeAction)
  el('file').addEventListener('change',importFile)
  click('night',()=>studio.toggle('night'));click('turn',()=>studio.toggle('turn'))
  click('expand',()=>expand(!expanded));click('pin',()=>toggleSaved(order))
  click('out',()=>studio.magnify(1/1.18));click('in',()=>studio.magnify(1.18));click('home',()=>studio.look('angle'))
  click('back',()=>more(-1));click('forward',()=>more(1))
  click('next',()=>step(1));click('prev',()=>step(-1));click('random',draw);click('reroll',reroll)
  click('clear',resetFilters);click('import',()=>el('file').click())
  click('how',()=>guide(true));click('help',()=>guide(false));click('show-notices',()=>el('studio-notices').showModal())
  click('export',()=>menus(el('downloads').hidden))
  document.addEventListener('click',e=>{if(!e.target.closest('.export'))menus(false)})
  document.addEventListener('keydown',keys)
  window.addEventListener('resize',()=>{
    if(Number(getComputedStyle(el('strip')).getPropertyValue('--columns'))!==columns)more()
  })
  choose(linkedOrder(location.hash)??sampleFor.get('patrol'))
  show('studio');cameraControls()
  window.addEventListener('hashchange',()=>{
    const linked=linkedOrder(location.hash)
    if(linked){choose(linked,true);show('studio')}
  })
}
init()
