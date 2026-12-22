import {studioLink} from '../../src/studio-links.js'
import {liftControls} from './lift-controls.js'
import {histories} from '../../src/coach/history.js'
import {Studio} from './studio.js'
import {CameraRig} from './camera.js'
import {printIcons,icon} from './icons.js'
import {collections,Gallery,download,fileName,galleryEntry,ownerChoices,lineUp,make,catalogueBuild,matches,savePNG,reroll} from './gallery.js'
import {bikeParts,cycleIndex} from '../../src/cycles/catalogue.js'
import {orderCode,readOrder,seedLabel,adjustments} from '../../src/coach/catalogue.js'
import {schemes,grades} from '../../src/paint-range.js'
import {colours} from '../../src/coach/finish.js'
import {profiles,rimNames,lampNames,grilles,stanceNames,wingNames} from '../../src/coach/design.js'
import {fits,fittings} from '../../src/coach/fittings.js'
import {joint} from '../../src/coach/mesh.js'
import {hingeNames,liftingDoors} from '../../src/coach/mounts.js'
import {range} from '../../src/range.js'
import {saveModel} from './model.js'
import {poster} from './poster.js'

const el=id=>document.getElementById(id)
const each=(query,fn)=>document.querySelectorAll(query).forEach(fn)
const pressed=(button,state)=>button.setAttribute('aria-pressed',String(state))
const newSeed=()=>[...crypto.getRandomValues(new Uint32Array(2))].map(n=>n.toString(36)).join('-')
const paintHex=value=>'#'+value.toString(16).padStart(6,'0')
const metres=n=>n.toFixed(2)+' m'
const saved=new Map()
const storeKey='elsewhere/motor-pool/1'
const gallery=new Gallery()
let studio,rig,item,workspace='studio',group='',edition='',currentList=[],leaf=0,related=false
let notice,exporting=false
const kindNames={car:'Cars',motorbike:'Motorbikes',bicycle:'Bicycles'}
const defaults={car:'supercar',motorbike:'superbike',bicycle:'citybike'}
const garage=new Map()
let kind='',bodies=collections.car
const options={roll:false,angle:0,lights:false,wire:false,steer:0,rack:false,load:false,weather:'default',shade:0}

function toast(text){
  clearTimeout(notice)
  el('toast').textContent=text
  el('toast').hidden=false
  notice=setTimeout(()=>{el('toast').hidden=true},3000)
}
function dialog(topic,content){
  el('topic').textContent=topic
  el('content').innerHTML=content
  el('info').showModal()
}
function decode(code,seed){
  const order=readOrder(code)
  if(!order)return
  return {order,seed:seedLabel(order,seed)}
}
function load(text){
  const builds=JSON.parse(text)
  if(!Array.isArray(builds))throw Error('Invalid file')
  const size=saved.size
  for(const record of builds){
    const value=decode(record?.code,record?.seed)
    if(value)saved.set(orderCode(value.order),value)
  }
  return saved.size-size
}
function records(){
  return JSON.stringify([...saved.entries()].map(([code,{seed}])=>({code,seed})),null,2)
}
function persist(){
  try{localStorage.setItem(storeKey,records());return true}catch{return false}
}
function marks(){
  el('count').textContent=saved.size
  const held=saved.has(orderCode(item.order))
  pressed(el('pin'),held)
  el('pin').title=held?'Remove from saved (S)':'Save build (S)'
  el('pin').setAttribute('aria-label',el('pin').title)
  each('.fav',b=>{
    const active=saved.has(b.dataset.code)
    pressed(b,active)
    b.title=active?'Remove from saved':'Save build'
    b.setAttribute('aria-label',b.title+' · '+b.parentElement.querySelector('strong').textContent)
  })
  each('.card .open',b=>b.setAttribute('aria-current',String(b.nextSibling.dataset.code===orderCode(item.order))))
}
function pin(value){
  const code=orderCode(value.order)
  const remove=saved.delete(code)
  if(!remove)saved.set(code,value)
  const ok=persist()
  marks()
  if(workspace==='saved'){
    const index=currentList.findIndex(entry=>entry.code===code)
    library()
    // Focus a neighbour's preview, never the next removal button.
    const cards=el('grid').querySelectorAll('.open')
    const next=cards[Math.min(index,cards.length-1)]||(saved.size?el('find'):el('import'))
    next.focus()
  }
  toast(ok?(remove?'Removed from saved builds':'Saved on this device'):'Available in this tab only. Export saved builds to keep them.')
}
function selectKind(next){
  if(kind===next)return
  kind=next
  bodies=collections[kind]
  const categories=[...new Set(bodies.map(b=>b.group))]
  el('stage').dataset.kind=kind
  group='';el('find').value=''
  el('type').replaceChildren()
  el('groups').replaceChildren()
  for(const category of categories){
    const opt=document.createElement('optgroup')
    opt.label=category
    for(const b of bodies)if(b.group===category)opt.append(new Option(b.name,b.key))
    el('type').append(opt)
  }
  for(const name of ['All',...categories]){
    const b=document.createElement('button')
    b.dataset.group=name==='All'?'':name
    b.textContent=name
    b.onclick=()=>{group=b.dataset.group;library()}
    el('groups').append(b)
  }
  each('[data-kind-button]',b=>pressed(b,b.dataset.kindButton===kind))
  el('allStyles').innerHTML='All '+bodies.length+' styles'+icon('arrow')
  el('random').innerHTML=icon('shuffle')+(kind==='car'?'Random vehicle':'Random bike')
  const ride=kind!=='car'
  el('model').innerHTML=icon('cube')+(ride?'Animated bike · GLB':'3D model · GLB')
  el('model').title=ride?'Bike with Ride and Steer clips. Riders are available in PNG previews.':'Export a textured model'
  const title=(ride?'Ride':'Drive')+' this build in Elsewhere 3D'
  el('help').innerHTML=(ride?'Ride':'Drive')+icon('arrow')
  el('help').setAttribute('aria-label',title)
  el('help').title=title
  el('wear').querySelector('[value="wreck"]').disabled=ride
  if(ride&&options.wreck){options.wreck=false;options.weather=el('wear').value='default'}
  const spin=document.querySelector('[data-opt="roll"]')
  document.querySelector('[data-opt="angle"]').hidden=ride
  el('riderLine').hidden=!ride
  spin.hidden=!ride
  spin.innerHTML=icon('spin')+(kind==='bicycle'?'Pedal':'Spin')
  spin.title=kind==='bicycle'?'Animate crank, pedals and wheels':'Spin the wheels'
  options.roll=false;options.angle=0
  pressed(spin,false)
  leaf=0
}
function switchKind(next){
  if(next===kind)return
  item=garage.get(next)??catalogueBuild('',defaults[next])
  related=false
  page(workspace)
}
function route(){
  const args=new URLSearchParams(location.hash.slice(1))
  const mode=args.get('page')
  edition=args.get('edition')?.slice(0,96)||''
  workspace=['catalogue','saved'].includes(mode)?mode:'studio'
  const target=decode(args.get('build'),args.get('seed'))
  if(target)return target
  const seed=args.get('seed')?.slice(0,96)||'1069'
  return make(seed,args.get('body')||'supercar')
}
function remember(replace=false){
  const params=new URLSearchParams()
  if(item.seed)params.set('seed',item.seed)
  if(edition)params.set('edition',edition)
  params.set('build',orderCode(item.order))
  if(workspace!=='studio')params.set('page',workspace)
  const hash='#'+params
  if(hash!==location.hash)history[replace?'replaceState':'pushState'](null,'',hash)
}
function paintChips(target,indices){
  const fragment=document.createDocumentFragment()
  for(const n of indices){
    const paint=schemes[n],sample=colours(n===-1?studio.p:{...studio.p,order:{...item.order,spec:null}},{scheme:n===-1?item.order.scheme:n})
    const b=document.createElement('button')
    b.className='swatch'
    b.title=paint?.name??'Custom mix'
    b.setAttribute('aria-label',b.title)
    pressed(b,item.order.spec?.paint!=null?n===-1:n===item.order.scheme)
    b.innerHTML=icon('check')
    const body=paintHex(sample.paint),trim=paintHex(sample.accent)
    b.style.setProperty('--swatch',sample.mask?'linear-gradient(128deg,'+body+' 58%,'+trim+' 59% 76%,'+body+' 77%)':body)
    b.onclick=()=>{
      if(n===-1){coloursDialog();return}
      el('info').close()
      const spec={...item.order.spec}
      delete spec.paint;delete spec.accent;delete spec.mask
      setItem({...item,order:{...item.order,scheme:n,spec}},false)
    }
    fragment.append(b)
  }
  target.replaceChildren(fragment)
}
function coloursDialog(){
  const names=['Solid','Pinstripes','Two-tone','Offset stripe','Lower body','Flash','Twin stripes','Fade','Gold leaf','Sweep']
  const mix=colours(studio.p,{scheme:item.order.scheme})
  dialog('All '+schemes.length+' colours',grades.map((name,k)=>'<h3>'+name+'</h3><div class="chips" id="grade'+k+'"></div>').join('')+
    '<form id="formula" class="mix"><div class="label">Custom paint</div><div class="row">'+
    '<label>Body<input type="color" id="primary" value="'+paintHex(mix.paint)+'"></label>'+
    '<label>Trim<input type="color" id="accent" value="'+paintHex(mix.accent)+'"></label>'+
    '<label>Pattern<div class="select"><select id="pattern">'+names.map((name,i)=>'<option value="'+i+'">'+name+'</option>').join('')+
    '</select>'+icon('down')+'</div></label></div><button type="submit" class="solid">Apply mix</button></form>')
  grades.forEach((_,k)=>paintChips(el('grade'+k),schemes.flatMap((paint,i)=>paint.grade===k?[i]:[])))
  el('pattern').value=mix.mask
  el('formula').onsubmit=e=>{
    e.preventDefault()
    el('info').close()
    const colour=id=>parseInt(el(id).value.slice(1),16)
    changeParts({paint:colour('primary'),accent:colour('accent'),mask:+el('pattern').value})
  }
}
function compareOwners(){
  const [original,...choices]=ownerChoices(item)
  const selected=item.order.spec?.history
  const current=selected||original.p.owner.choice
  let side=original.p.owner.side
  dialog('Owner history','<section id="compare">'+
    '<div class="row"><span id="ownerModel"></span><button class="outline" id="otherSide">'+icon('spin')+'Other side</button></div>'+
    '<div id="ownerList"></div><div class="row"><p>Choose a history to keep it when you reroll.</p>'+
    '<button class="outline" id="ownerSeed"></button></div></section>')
  const panel=el('compare'),list=el('ownerList')
  el('ownerModel').textContent=original.body.name+' · '+original.p.era
  el('ownerSeed').textContent='From seed · '+original.p.owner.name
  pressed(el('ownerSeed'),!selected)
  const choose=history=>{
    el('info').close()
    changeParts({history})
  }
  el('ownerSeed').onclick=()=>choose(0)
  function show(){
    list.replaceChildren()
    for(const {p,order} of choices){
      const button=document.createElement('button')
      button.innerHTML='<img alt="" draggable="false"><span></span>'
      const img=button.firstChild
      img.order=order
      img.side=side
      button.lastChild.textContent=p.owner.name
      button.setAttribute('aria-label',p.owner.name)
      pressed(button,current===p.owner.choice)
      button.onclick=()=>choose(p.owner.choice)
      list.append(button)
      gallery.schedule(img)
    }
  }
  show()
  el('otherSide').onclick=()=>{side=-side;show()}
  el('info').addEventListener('close',()=>panel.remove(),{once:true})
}
function changeParts(updates){
  const order={...item.order,spec:{...item.order.spec,...updates}}
  setItem({...item,order:readOrder(orderCode(order))},false)
}
function advanced(open){
  el('basic').hidden=open
  el('advanced').hidden=!open
  if(open)parts(studio.p)
}
let tab='components'
function customise(id){
  tab=id
  const shape=id==='dimensions'
  el('tuning').hidden=!shape
  el('parts').hidden=shape
  for(const key of ['dimensions','components','fittings'])pressed(el(key),id===key)
  el('factory').textContent=shape?'Reset shape':id==='fittings'?'Reset fittings':'Reset parts'
  parts(studio.p)
}
function sliders(p){
  const special=['racer','cart','machine'].includes(p.form)
  const names={length:'Length',width:'Body width',roof:'Roof height',rake:'Windscreen angle',base:'Wheelbase',tyre:'Wheel size'}
  const actual={
    length:p.L,width:p.w*2,roof:p.open?p.top:p.roof,base:p.axles.at(-1)-p.axles[0],tyre:p.radius*2
  }
  if(p.open)names.roof='Screen height'
  if(p.cycle){
    Object.assign(names,{length:'Wheelbase',width:'Bar width',roof:'Seat height',rake:'Fork rake',base:'Grip height',tyre:'Rear tyre'})
    Object.assign(actual,{length:p.base,width:2*p.handleW,roof:p.seat,base:p.barY,tyre:p.width})
  }
  const tuning=el('tuning')
  for(const k of adjustments){
    const value=item.order.spec?.[k]||0
    let control=el('shape-'+k)
    if(!control){
      const label=document.createElement('label')
      label.innerHTML='<span class="row label"><span></span><output for="shape-'+k+'"></output></span>'+
        '<input type="range" id="shape-'+k+'" min="-100" max="100" step="1">'
      control=label.querySelector('input')
      control.oninput=()=>previewShape(k,+control.value)
      control.onchange=()=>remember()
      tuning.append(label)
    }
    const disabled=k==='roof'&&['formula','racer'].includes(p.form)||
      k==='rake'&&p.single||['tyre','base'].includes(k)&&(special||p.key==='monster')
    control.parentNode.querySelector('span span').textContent=names[k]
    control.disabled=disabled
    control.value=value
    const angle=p.cycle?p.rake*180/Math.PI:Math.atan2(p.front-p.crown,p.top-p.sill)*180/Math.PI
    control.parentNode.querySelector('output').value=disabled?'Fixed':k==='rake'?Math.round(angle)+'°':p.cycle&&k==='tyre'?Math.round(p.width*1000)+' mm':metres(actual[k])
  }
  if(!el('limits')){
    const note=document.createElement('p')
    note.id='limits'
    tuning.append(note)
  }
  el('limits').textContent=p.cycle?'Dimensions adjust together to keep the wheels clear and the rider in reach of the controls.':
    'The body adapts around the driver and wheel arches. Some dimensions stop at the limits of the chassis.'
}
// Keep a live slider under the pointer. Only one history entry is added
// at the end of a gesture, even when it runs over many animation frames.
let shapeFrame
function previewShape(key,value){
  const order={...item.order,spec:{...item.order.spec,[key]:value}}
  item={...item,order:readOrder(orderCode(order))}
  if(!shapeFrame)shapeFrame=requestAnimationFrame(()=>{shapeFrame=0;display()})
}
function cycleControls(p,extras){
  const parts=['profile','bodywork','fork','rim','bars','lamp','saddle','rubber']
  return bikeParts(p.type).filter(([k])=>parts.includes(k)!==extras)
    .sort(([a],[b])=>parts.indexOf(a)-parts.indexOf(b))
    .map(([key,name,values])=>[key,name,['From seed',...values]])
}
function parts(p){
  const shape=tab==='dimensions',extras=tab==='fittings'
  el('equipment').hidden=shape||extras||[...el('equipment').querySelectorAll('button')].every(b=>b.disabled)
  if(shape){sliders(p);return}
  const custom=!p.bus&&!p.brass&&!p.fins&&!['bubble','formula','buggy','military','pontoon','racer','cart','machine'].includes(p.form)
  const available=p.cycle?{}:fits(p)
  const setup=p.cycle?cycleControls(p,extras):extras?fittings.filter(([key])=>available[key]):[
    ['profile','Profile',['From seed',...profiles(p.type)]],
    ['rim','Wheels',rimNames],
    ['stance','Ride height',stanceNames],
    ['lamp','Headlamps',lampNames,custom],
    ['grille','Grille',grilles.map((t,i)=>i?t[0].toUpperCase()+t.slice(1):'Factory'),custom&&!p.sport],
    ['wing','Spoiler',wingNames,custom&&!p.high&&!p.rugged&&!p.bed&&!p.panel]
  ]
  if(extras)setup.unshift(['history','Owner history',histories])
  if(extras&&liftingDoors(p))setup.unshift(['hinge','Door hinges',hingeNames])
  const area=el('parts')
  area.classList.toggle('accessories',extras)
  area.classList.toggle('bike',!!p.cycle)
  area.replaceChildren()
  for(const [key,title,names,enabled=true] of setup){
    const label=document.createElement('label')
    label.className='label'
    label.innerHTML=title+'<div class="select"><select id="part-'+key+'"></select>'+icon('down')+'</div>'
    const field=label.querySelector('select')
    if(enabled){
      names.forEach((name,i)=>{
        if(!p.cycle&&key==='lamp'&&(p.sport?![0,1,7,8,9,10,11].includes(i):i===11&&p.F-p.front<=.601))return
        field.append(new Option(name,i))
      })
      field.value=item.order.spec?.[key]||0
      field.onchange=()=>{
        const update={[key]:+field.value}
        if(key==='carrier'&&+field.value>1){update.sunroof=0;update.aerial=0}
        if((key==='sunroof'||key==='aerial')&&+field.value===1)update.carrier=1
        if(key==='rollbar'&&+field.value===1&&[4,5].includes(p.kit.payload))update.payload=1
        if(key==='payload'&&[4,5].includes(+field.value))update.rollbar=0
        changeParts(update)
        el('part-'+key).focus({preventScroll:true})
      }
    }else{field.add(new Option('Model specific'));field.disabled=true}
    area.append(label)
  }
  const note=document.createElement('p')
  note.textContent=p.cycle?(extras?'The game code keeps these fittings. Luggage changes how much you can carry.':
    'Reroll keeps your choices. Select From seed to vary a part again.'):extras?'Only compatible fittings are shown. Roof loads replace the sunroof and aerial.':
    'Parts and paint are included in the game code. Reroll keeps your parts, proportions and custom paint mix.'
  area.append(note)
}
function display(){
  rig.preview.close()
  rig.finishDoor()
  const next=cycleIndex.get(item.order.key)?.kind??'car',change=kind!==next
  selectKind(next)
  garage.set(kind,item)
  const sidecar=cycleIndex.get(item.order.key)?.flags.includes('side')
  el('previewLift').hidden=kind==='car'||sidecar
  el('crew').hidden=!sidecar
  if(!sidecar&&options.rider==='crew')options.rider=el('rider').value='hiker'
  const p=studio.set(item.order,{...options})
  if(change)rig.aim('angle')
  const {key,scheme,variant}=item.order
  el('name').textContent=p.type.name
  el('category').textContent=p.type.group
  el('era').textContent=p.era
  el('profile').textContent=p.design.name
  el('ownerName').textContent=p.owner.name
  el('owners').setAttribute('aria-label','Compare owner histories · '+p.owner.name)
  el('length').textContent=metres(p.L)
  el('width').textContent=metres(p.sidecar?p.w+p.handleW+.127:p.w*2)
  el('wheelbase').textContent=metres(p.axles.at(-1)-p.axles[0])
  el('paintName').textContent=item.order.spec?.paint!=null?'Custom mix':schemes[scheme].name
  el('type').value=key
  el('seed').value=item.seed
  el('seed').placeholder=item.seed?'Seed':'Imported build'
  el('status').textContent=(p.cycle?(p.pedal?p.fixed?'Fixed gear':p.gears+' speed':p.electric?'Electric':p.max+' km/h')+
    '   /   '+p.kg+' kg   /   '+p.capacity+' kg luggage':range[variant].name)+'   /   '+p.owner.name+'   /   '+studio.triangles.toLocaleString('en-GB')+' triangles'
  const palette=[...new Set([...p.type.palette,8,20,3,7,11,17,1,26,37,44])].slice(0,8)
  if(!palette.includes(scheme))palette[7]=scheme
  if(item.order.spec?.paint!=null)palette[7]=-1
  paintChips(el('chips'),palette)
  const joints=new Set()
  for(const mesh of studio.loaded){
    const a=mesh.geometry.getAttribute('jointData')
    for(let i=0;i<a.count;i+=2)joints.add(a.getW(i))
  }
  for(const [key,id] of [['angle',joint.door],['rack',joint.carrier],['load',joint.load]]){
    const b=document.querySelector('[data-opt="'+key+'"]')
    if(b){
      b.disabled=!joints.has(id)
      b.title=b.disabled?'Unavailable on this design':''
      pressed(b,!!options[key]&&!b.disabled)
    }
  }
  changeSeedText()
  if(!el('advanced').hidden)parts(p)
  update()
  marks()
}
function update(){
  rig.finishDoor()
  studio.update(options)
  if(rig.preview.active)rig.preview.refresh()
  rig.flashing=options.lights&&['police','pursuit','sheriff','ambulance','fire','medic','rescue','patrol','wrecker','linesman','refuse','carrier','plough','sweeper','airport','ladder','interceptor','response'].includes(item.order.key)
  rig.request()
}
function setItem(value,refresh=true){
  if((cycleIndex.get(value.order.key)?.kind??'car')!==kind)refresh=true
  item=value
  if(refresh)leaf=0
  display()
  if(refresh)showStrip()
  remember()
}
function changeSeedText(){
  const seed=el('seed').value.trim()
  const changed=seed&&seed!==item.seed
  el('roll').innerHTML=changed?icon('arrow')+'Apply':icon('dice')+'Reroll'
  el('roll').title=changed?'Apply seed':'New seed, same style (D)'
}
function sameStyle(seed){
  const value=make(seed,item.order.key)
  if(item.order.spec)value.order.spec={...item.order.spec}
  return value
}
function parseInput(text){
  if(/^e[mb]1-/i.test(text))return decode(text)
  return sameStyle(text)
}
function alternative(){
  return reroll(item.order,()=>sameStyle(newSeed()))
}
function roll(){
  const seed=el('seed').value.trim()
  const value=seed&&seed!==item.seed?parseInput(seed):alternative()
  if(value)setItem(value)
  else toast('Check that the build code is complete.')
}
function randomVehicle(){
  let value
  do{value=make(newSeed(),bodies[Math.floor(Math.random()*bodies.length)].key)}while(value.order.key===item.order.key)
  setItem(value)
}
function support(){
  const code=orderCode(item.order)
  const game=studioLink({motor:code,motorSeed:seedLabel(item.order,item.seed)},location)
  const riding=studio.p.cycle
  dialog(riding?'Ride this build':'Drive this build',
    '<p>Start a game in <b>Exploration</b>. The Motor Book will open with this vehicle ready. Face a clear road and choose <b>Spawn in front of me</b>.</p>'+
    '<a class="solid orange" id="launch" target="_blank" rel="noopener">Open Elsewhere 3D'+icon('arrow')+'</a>'+
    (location.protocol==='file:'?'<p>Keep <b>Elsewhere 3D.html</b> beside this file to open the game directly.</p>':'')+
    (riding?'<p><b>W</b> '+(studio.p.pedal?'pedals. Hold <b>Shift</b> for a sprint':'opens the throttle')+
      '. Use <b>A / D</b> to steer, <b>S</b> to brake and <b>E</b> to get on or off.</p>':'')+
    '<h3>Already playing?</h3><p>Press <b>Shift + V</b>, paste this code and choose <b>Apply</b>.</p>'+
    '<input aria-label="Game code" readonly id="buildCode"><button class="solid" id="again">'+icon('copy')+'Copy code</button>'+
    '<p>Opening the game brings the build and its seed name. Copy code shares the body, mechanical setup and paint. It leaves the seed name, preview lighting, pose and wear in the studio.</p>')
  el('launch').href=game
  const input=el('buildCode')
  input.value=code
  input.onclick=()=>input.select()
  el('again').onclick=()=>copy(input)
  input.focus();input.select()
}
async function copy(field){
  const code=orderCode(item.order)
  try{await navigator.clipboard.writeText(code)}
  catch{
    if(!field){support();return}
    field.focus();field.select()
    if(!document.execCommand('copy'))return
  }
  el('info').close()
  toast('Code copied. Paste it in Cars → Model guide → Apply.')
}
function importCode(){
  dialog('Load a build','<p>Paste a Motor Pool code to restore a vehicle and its paint.</p><form id="loadForm">'+
    '<input id="source" aria-label="Build code" required autofocus maxlength="80" autocomplete="off" placeholder="EM1-… or EB1-…" spellcheck="false">'+
    '<p role="alert" id="invalid"></p><button class="solid orange" type="submit">Load build</button></form>')
  el('loadForm').onsubmit=e=>{
    e.preventDefault()
    const value=decode(el('source').value)
    if(!value){el('invalid').textContent='Check that the code includes the full model and paint numbers.';return}
    el('info').close();setItem(value)
  }
  el('source').focus()
}
function shortcuts(){
  const keys=[['N','Random vehicle'],['D','New seed for this style'],['S','Save or remove build'],['Space','Rotate or pause'],['← → ↑ ↓','Orbit'],['+ / −','Zoom'],['R','Reset camera'],['F','Expand preview'],['Esc','Close or collapse']]
  dialog('Keyboard shortcuts','<div class="keyList">'+keys.map(([k,text])=>'<div class="row">'+text+'<kbd>'+k+'</kbd></div>').join('')+'</div>')
}
function cards(parent,list,variant=false){
  currentList=list
  gallery.render(parent,list,{variant,current:orderCode(item.order),saved,pin,select:value=>{
    if(workspace!=='studio'){
      item=value
      page('studio')
    }else{
      setItem(value,related)
      if(el('stage').getBoundingClientRect().top<0)window.scrollTo(0,0)
    }
  }})
}
function shelfSize(){
  return innerWidth>1180?6:innerWidth>940?5:innerWidth>760?4:innerWidth>570?3:2
}
function showStrip(){
  pressed(el('variety'),!related)
  pressed(el('related'),related)
  const seed=related?item.seed||item.order.stamp:edition
  cards(el('strip'),lineUp(leaf,seed,related?item.order.key:null,shelfSize(),kind).map(galleryEntry),related?'profiles':false)
}
function library(){
  const shelf=workspace==='saved'
  el('import').hidden=!shelf;el('remix').hidden=el('batch').hidden=shelf
  el('edition').value=edition
  const all=shelf?[...saved.values()].reverse():bodies.map(b=>catalogueBuild(edition,b.key))
  const find=el('find')
  find.parentElement.hidden=!all.length
  if(!all.length)find.value=''
  const list=all.map(galleryEntry).filter(entry=>matches(entry,group,find.value))
  el('collection').textContent=(shelf?'Saved':'Catalogue')+' / '+list.length
  each('[data-group]',b=>pressed(b,b.dataset.group===group))
  el('ranges').hidden=shelf
  el('groups').hidden=!all.length||shelf
  el('empty').hidden=!!all.length
  el('noMatches').hidden=!all.length||!!list.length
  cards(el('grid'),list,shelf)
}
function page(name,replace=false){
  const before=workspace
  workspace=name
  const main=name==='studio'
  if(!main)rig.preview.close()
  el('studio').hidden=!main;el('library').hidden=main
  each('nav [data-page]',b=>{b.classList.toggle('active',b.dataset.page===name);b.setAttribute('aria-current',b.dataset.page===name?'page':'false')})
  if(before!==workspace){group='';el('find').value='';leaf=0}
  if(main){display();showStrip()}
  else{if(studio.p?.order!==item.order)display();marks();library()}
  remember(replace)
  window.scrollTo(0,0)
}
function menu(visible){
  el('downloads').hidden=!visible
  el('export').setAttribute('aria-expanded',String(visible))
}
function posterDialog(){
  dialog('Catalogue poster','<p>Print '+kindNames[kind].toLowerCase()+' · all '+bodies.length+' styles on one PNG. Enter a seed for the whole catalogue or leave it blank for the factory selection.</p>'+
    '<form id="posterForm"><label class="label">Catalogue seed<input id="posterSeed" maxlength="96" placeholder="Factory selection" autocomplete="off"></label>'+
    '<button class="solid orange" type="submit">Export poster</button></form>')
  const field=el('posterSeed')
  field.value=edition
  el('posterForm').onsubmit=e=>{
    e.preventDefault()
    exportTo('poster',field.value.trim())
  }
}
async function exportTo(action,start){
  if(exporting)return
  rig.finishDoor()
  menu(false)
  exporting=true
  try{
    if(action==='image'){
      const s=gallery.preview
      if(studio.p.cycle)await s.rider(studio.options.rider)
      s.set(item.order,{...studio.options,shadow:false})
      s.draw(2560,1600,rig.yaw,rig.pitch,Math.min(1.04,rig.zoom),rig.time*.001)
      await savePNG(s.gl.domElement,fileName(item.order))
    }else if(action==='model'){
      toast('Baking model textures…')
      await saveModel(studio,item.order,options)
    }else if(action==='poster'){
      if(start==null){posterDialog();return}
      el('content').innerHTML='<p id="printing" role="status">Rendering vehicles…</p>'+
        '<progress id="progress" aria-label="Vehicles rendered"></progress><button class="solid" id="cancelPrint">Cancel</button>'
      const meter=el('progress'),status=el('printing'),dialog=el('info')
      meter.max=bodies.length
      el('cancelPrint').onclick=()=>dialog.close()
      try{
        const canvas=await poster(gallery.preview,start,count=>{
          meter.value=count
          status.textContent=count===meter.max?'Writing image…':'Rendering vehicles · '+count+' / '+meter.max
          return dialog.open&&meter.isConnected
        },bodies)
        if(!canvas)return
        el('cancelPrint').hidden=true
        await savePNG(canvas,'Elsewhere-Motor-Pool')
      }finally{if(meter.isConnected)dialog.close()}
    }else if(action==='sheet'){
      if(!currentList.length){toast('Choose a line-up first.');return}
      const list=workspace==='studio'?[galleryEntry(item),...currentList.filter(e=>e.code!==orderCode(item.order))]:currentList
      if(list.length>12&&start==null){
        dialog('Export a line-up','<p>Choose a group of up to 12 builds in the current order.</p>'+
          '<div class="select"><select id="batchStart" aria-label="Builds to include"></select>'+icon('down')+'</div>'+
          '<button class="solid orange" id="printSheet">Export PNG</button>')
        for(let i=0;i<list.length;i+=12){
          el('batchStart').add(new Option((i+1)+' – '+Math.min(i+12,list.length)+'   /   '+list[i].body.name,i))
        }
        el('printSheet').onclick=()=>{const first=+el('batchStart').value;el('info').close();exportTo(action,first)}
        return
      }
      toast('Rendering line-up…')
      await gallery.sheet(list,start)
    }else{
      if(!saved.size){toast('Bookmark a build to save it first.');return}
      download(new Blob([records()],{type:'application/json'}),'Elsewhere-saved-builds.json')
    }
    toast('Export ready')
  }catch(e){
    console.error(e)
    toast('Export failed. '+e.message)
  }finally{exporting=false}
}
function bind(){
  for(const elId of ['kinds','ranges'])for(const [id,title] of Object.entries(kindNames)){
    const button=document.createElement('button')
    button.dataset.kindButton=id
    button.innerHTML=icon(id)+title
    button.onclick=()=>switchKind(id)
    el(elId).append(button)
  }
  el('type').onchange=e=>setItem(make(item.seed||newSeed(),e.target.value))
  el('random').onclick=randomVehicle
  el('details').onclick=()=>advanced(true)
  el('done').onclick=()=>advanced(false)
  for(const id of ['components','dimensions','fittings'])el(id).onclick=()=>customise(id)
  el('factory').onclick=()=>{
    const fields=tab==='dimensions'?adjustments:studio.p.cycle?cycleControls(studio.p,tab==='fittings').map(([k])=>k):tab==='fittings'?['hinge',...fittings.map(([k])=>k)]:
      ['profile','rim','lamp','wing','grille','stance']
    if(tab==='fittings')fields.push('history')
    changeParts(Object.fromEntries(fields.map(k=>[k,0])))
  }
  el('seed').oninput=changeSeedText
  el('seedForm').onsubmit=e=>{e.preventDefault();roll()}
  el('wear').onchange=e=>{
    options.weather=e.target.value
    const wreck=options.weather==='wreck'
    if(wreck!==!!options.wreck){options.wreck=wreck;display()}
    else update()
  }
  el('rider').onchange=async()=>{
    const field=el('rider'),name=field.value
    try{
      field.setAttribute('aria-busy','true')
      await studio.rider(name)
      if(name!==field.value)return
      options.rider=name
      update()
    }catch(error){
      console.error(error)
      field.value=options.rider||''
      toast('Could not load this rider.')
    }finally{
      if(name===field.value)field.removeAttribute('aria-busy')
    }
  }
  el('night').onclick=()=>{
    options.shade=1-options.shade
    const on=!!options.shade
    pressed(el('night'),on)
    el('night').title=on?'Switch to daylight':'Switch to night lighting'
    el('night').innerHTML=icon(on?'sun':'moon')
    el('stage').classList.toggle('dark',on)
    update()
  }
  each('[data-opt]',button=>button.onclick=()=>{
    const key=button.dataset.opt
    options[key]=options[key]?0:key==='angle'?1.13:key==='steer'?-.415:true
    pressed(button,!!options[key])
    if(key==='angle')rig.doors(options.angle)
    else update()
  })
  el('owners').onclick=compareOwners
  el('paints').onclick=coloursDialog
  el('copy').onclick=()=>copy()
  el('help').onclick=support
  el('paste').onclick=importCode
  el('pin').onclick=()=>pin(item)
  el('keys').onclick=shortcuts
  el('close').onclick=()=>el('info').close()
  el('info').onclick=e=>{
    const r=e.target.getBoundingClientRect()
    if(e.target===el('info')&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom))el('info').close()
  }
  each('[data-page]',b=>b.onclick=()=>{
    page(b.dataset.page)
    if(b.closest('#empty'))el('find').focus()
  })
  el('variety').onclick=()=>{related=false;leaf=0;showStrip()}
  el('related').onclick=()=>{related=true;leaf=0;showStrip()}
  el('prev').onclick=()=>{leaf--;showStrip()}
  el('next').onclick=()=>{leaf++;showStrip()}
  el('remix').onclick=()=>{edition=newSeed();library();remember()}
  el('batch').onsubmit=e=>{e.preventDefault();edition=el('edition').value.trim();library();remember()}
  el('find').oninput=library
  el('export').onclick=()=>menu(el('downloads').hidden)
  each('#downloads button',btn=>btn.onclick=()=>exportTo(btn.id))
  document.addEventListener('click',e=>{if(!e.target.closest('.export'))menu(false)})
  el('import').onclick=()=>el('file').click()
  el('file').onchange=async e=>{
    const file=e.target.files[0]
    if(!file)return
    try{
      if(file.size>4000000)throw Error('File too large')
      const count=load(await file.text())
      library();marks()
      toast(persist()?count+' new builds imported':'Imported for this tab only')
    }catch{toast('Choose a saved builds JSON file.')}
    el('file').value=''
  }
  window.addEventListener('keydown',e=>{
    if(e.altKey||e.metaKey||e.ctrlKey||el('info').open)return
    if(e.key==='Escape'&&rig.preview.active&&el('downloads').hidden){
      e.preventDefault()
      el('liftClose').click()
      return
    }
    if(e.target.matches('input,select,textarea'))return
    const k=e.key.length===1?e.key.toLowerCase():e.key
    if(k==='Escape'&&!el('downloads').hidden){menu(false);return}
    if(workspace!=='studio'||k===' '&&e.target.closest('button'))return
    if(k==='s'&&!e.repeat)pin(item)
    else if(k==='n')randomVehicle()
    else if(k==='d')setItem(alternative())
    else if(k==='Escape'&&!el('advanced').hidden&&!el('stage').classList.contains('large'))advanced(false)
    else if(!rig.keyboard(k))return
    e.preventDefault()
  })
  window.onpopstate=()=>{item=route();page(workspace,true)}
  let size=shelfSize()
  window.addEventListener('resize',()=>{
    if(size!==shelfSize()&&workspace==='studio'){size=shelfSize();showStrip()}
  })
}
printIcons()
try{load(localStorage.getItem(storeKey)||'[]')}catch{}
try{
  studio=new Studio(el('vehicle'))
  rig=new CameraRig(studio)
  rig.preview=liftControls(studio,rig,options,toast)
  item=route()
  bind()
  page(workspace,true)
}catch(error){
  console.error(error)
  el('fallback').textContent='The 3D preview could not start. Open this file in a browser with WebGL 2 enabled.'
  el('fallback').hidden=false
}
