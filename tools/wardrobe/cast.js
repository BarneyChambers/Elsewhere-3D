import {Preview} from './preview.js'
import {dress,equip,remove,infect} from '../../src/wardrobe/wardrobe.js'
import {bodyTypes,buildFor} from '../../src/wardrobe/physique.js'
import {infectedBuilds} from '../../src/infected-identity.js'
import {generateOutfit} from '../../src/wardrobe/population.js'
import {presets} from '../../src/wardrobe/catalogue.js'

const $=id=>document.getElementById(id)
const camera=new Preview($('view'))
const narrow=()=>matchMedia('(max-width:665px)').matches
const number=n=>String(n+1).padStart(2,'0')
const random=()=>crypto.getRandomValues(new Uint32Array(1))[0]
const make=(id,choices)=>$(id).replaceChildren(...choices.map(([key,text])=>new Option(text,key)))
const set=(key,pressed)=>$(key).setAttribute('aria-pressed',String(pressed))

// These are ordinary editable wardrobe items. The presets just establish
// a useful first view that covers both frames and every body distribution.
const looks={
  'Street denim':[1,{tee:0x7d8b8c,jeans:0x344556}],
  'Rib knit':[7,{cardigan:0x813d3a,leggings:0x333238}],
  'Night out':[15,{satinShirt:0xa52840,tightPants:0x282831}],
  'Track club':[8,{stringer:0xbc7044,gymShorts:0x283741}],
  'Workwear':[16,{workPants:0x393f49}],
  'Biker':[11,{bikerJacket:0x38363d,rippedJeans:0x4c5967}],
  'Open collar':[15,{satinShirt:0x4b6760,tightPants:0x2c2a2e}],
  'Western':[128,{ranchCrop:0x953539,denimHotpants:0x495c72}],
  'Runner':[1,{tee:0x656a86,jeans:0x3c4752}],
  'On shift':[4,{rolledShirt:0x95a5b3,chinos:0x4b4a43}],
  'Cross-training':[137,{rescueSwimsuit:0x9f292c}],
  'Tailored suit':[3,{blazer:0x243342,slacks:0x252e35}],
  'After hours':[121,{bunnyLeotard:0x49333e}],
  'Hoodie':[2,{hoodie:0x656350,cargos:0x404541}]
}
function styling(look,seed,stage){
  const [preset,dyes]=looks[look]
  let state=dress(preset,seed,stage)
  if(look==='Track club')state=remove(remove(state,'socks'),'belt')
  if(look==='Night out')state=equip(state,'heels',{color:0x2a262b})
  if(look==='Runner'){
    state=equip(state,'leggings',{color:0x333442})
    state=equip(state,'runners',{color:0x866357})
  }
  for(const g of state.items){
    if(g.id in dyes)g.color=dyes[g.id]
    if(g.id==='tee')g.pattern='plain'
    if(g.id==='runners'&&look==='Rib knit')g.color=0x4c3f3c
    if(look==='Night out'&&g.id==='satinShirt')g.length=.673
    if(look==='Runner'&&g.id==='tee')g.length=.685
  }
  return state
}
const initial=()=>[
  [0,120,'Skinny','Street denim',3],
  [1,65,'Chubby','Rib knit',2],
  [3,99,'Hourglass','Night out',1],
  [2,227,'Athletic','Track club',1],
  [0,29,'Heavy','Workwear',3],
  [1,167,'Wiry','Runner',2],
  [0,34,'Stocky','Biker',3],
  [3,42,'Curvy','Western',1],
  [2,7,'Powerful','Open collar',2],
  [1,11,'Regular','On shift',2]
].map(([rig,seed,build,look,stage])=>({rig,look,build,state:styling(look,seed,stage)}))

make('build',[['','From seed'],...Object.keys(bodyTypes).map(id=>[id,id])])
make('rig',infectedBuilds.map((g,i)=>[i,g.label]))
make('stage',['Healthy','Recent','Bloodstained','Injured','Weathered','Decayed','Long-term'].map((s,i)=>[i-1,s]))
let actors=initial(),selected=2,mode=narrow()?'solo':'line',matching=false,street=false
let shown=[],request=0,down,reference
const groupSize=5
const first=()=>Math.floor(selected/groupSize)*groupSize
const hero=()=>actors[selected]
// Keep the sampled waist, seat and muscle residuals even when matching
// everyone to one face and outfit. A named selection uses its exact centre.
const nameOf=p=>p.build||buildFor(p.bodySeed??p.state.seed)
const outfit=()=>matching?reference:hero()
camera.paused=matchMedia('(prefers-reduced-motion:reduce)').matches
camera.quality=1.28
camera.speed=1.53
camera.gait=-1
camera.framing=(view,action)=>{
  const idle=action==='Idle_Loop'
  const run=action==='chase'||action==='run'
  const single=view.grid.length===1
  const dx=idle?.852:run?1.02:.94
  const centre=action==='Crouch_Fwd_Loop'?.768:.967
  return {dx,width:single?run?1.84:1.39:dx*view.grid.length,height:2.095,focusY:centre}
}

function selection(){
  const person=outfit(),s=person.state
  $('serial').textContent='Subject '+number(selected)+' / 10'
  $('title').textContent=nameOf(hero())
  $('set').textContent=matching?'Same face & outfit':street?'Street sample':'Wardrobe selection'
  $('range').textContent=mode==='solo'?number(selected)+' / 10':number(first())+' – '+number(first()+4)+' / 10'
  $('message').textContent=mode==='solo'?'Seed '+s.seed:''
  $('build').value=hero().build
  $('rig').value=person.rig
  make('look',[...(!person.look?[['',presets[s.preset-1].name]]:[]),...Object.keys(looks).map(k=>[k,k])])
  $('look').value=person.look||''
  $('stage').value=s.stage
  set('line',mode==='line'&&!matching)
  set('solo',mode==='solo')
  set('match',matching)
  set('spin',!!camera.spin)
  set('pause',!!camera.paused)
  $('pause').textContent=camera.paused?'Play':'Pause'
  for(const tag of $('tags').children)tag.setAttribute('aria-pressed',String(+tag.dataset.subject===selected))
}
function tags(){
  const start=mode==='solo'?0:first()
  $('tags').replaceChildren(...actors.slice(start,start+(mode==='solo'?actors.length:groupSize)).map((p,i)=>{
    const at=start+i,tag=document.createElement('button')
    tag.dataset.subject=at
    tag.title='Select '+nameOf(p)
    tag.setAttribute('aria-label','Select '+nameOf(p)+' subject '+number(at))
    const num=document.createElement('small')
    num.textContent=number(at)
    tag.append(num,nameOf(p))
    tag.onclick=()=>choose(at)
    return tag
  }))
}
camera.onProjection=(cam,pixels)=>{
  const width=$('view').clientWidth
  const single=mode==='solo',count=single?actors.length:groupSize
  for(const [i,tag] of [...$('tags').children].entries()){
    const x=single?(i+.5)*width/count:width*.5+((i-(count-1)/2)*camera.dx-camera.pan.x)*pixels
    tag.style.left=x+'px'
    tag.hidden=x<14||x>width-14
  }
}

async function refresh(reset=false){
  const token=++request
  const single=mode==='solo'
  document.body.classList.toggle('single',single)
  const start=single?selected:first(),count=single?1:groupSize
  const same=outfit()
  shown=actors.slice(start,start+count).map(({rig,state,build,bodySeed=state.seed},i)=>({
    rig:matching?same.rig:rig,state:matching?same.state:state,build:build||undefined,bodySeed,
    phase:matching||single?0:[.21,.878,.599,.133,.76][i],at:start+i
  }))
  tags()
  selection()
  if(reset)camera.reset(-.183)
  camera.spread=single||matching?0:.355
  $('view').dataset.ready=''
  const busy=setTimeout(()=>{if(token===request)$('busy').hidden=false},420)
  try{
    await camera.show(shown,single?'inspect':'compare',$('action').value,()=>{})
    if(token!==request)return
    $('busy').hidden=true
    $('view').dataset.ready=String(shown.length)
    camera.render(0)
  }catch(error){
    $('busy').hidden=false
    $('busy').textContent=error.message
    console.error(error)
  }finally{clearTimeout(busy)}
}
function choose(at){
  const old=first()
  selected=(at+actors.length)%actors.length
  if(mode==='solo'||old!==first()||matching)refresh()
  else selection()
}
function changeMode(single,compare=false){
  mode=single?'solo':'line'
  if(compare&&!matching)reference=hero()
  matching=compare
  refresh(true)
}
function face(){
  const p=outfit(),seed=random()
  p.bodySeed??=p.state.seed
  p.state={...p.state,seed}
  refresh()
}
function sample(){
  const seed=random()
  actors=Array.from({length:10},(_,i)=>{
    const id='street/'+i
    const state=generateOutfit(seed,id,{infected:true,days:5,degrees:20})
    return {state,rig:i%4,build:'',bodySeed:state.seed}
  })
  street=true
  selected=2
  changeMode(narrow())
}
function still(){
  camera.spin=false
  set('spin',false)
}
function reset(){
  still()
  camera.reset(-.183)
  camera.spread=mode==='solo'||matching?0:.355
}
$('recast').onclick=face
$('line').onclick=()=>changeMode(false)
$('solo').onclick=()=>changeMode(true)
$('match').onclick=()=>changeMode(false,!matching)
$('next').onclick=()=>{selected=(selected+5)%10;refresh(true)}
$('street').onclick=sample
$('restore').onclick=()=>{
  actors=initial()
  street=false
  selected=2
  $('action').value='Idle_Loop'
  camera.time=0
  still()
  changeMode(narrow())
}
$('build').onchange=e=>{hero().build=e.target.value;refresh()}
$('rig').onchange=e=>{outfit().rig=+e.target.value;refresh()}
$('stage').onchange=e=>{outfit().state=infect(outfit().state,+e.target.value);refresh()}
$('look').onchange=e=>{
  const p=outfit()
  if(!e.target.value)return
  p.look=e.target.value
  p.state=styling(p.look,p.state.seed,p.state.stage)
  refresh()
}
$('action').onchange=()=>{camera.time=0;refresh(true)}
$('pause').onclick=()=>{camera.paused=!camera.paused;selection()}
$('spin').onclick=()=>{camera.spin=!camera.spin;selection()}
$('reset').onclick=reset
$('front').onclick=()=>{still();camera.angle=0;camera.spread=0}
$('back').onclick=()=>{still();camera.angle=Math.PI;camera.spread=0}
$('show-notices').onclick=()=>$('studio-notices').showModal()
$('view').addEventListener('pointerdown',e=>{down=[e.clientX,e.clientY];still()})
$('view').addEventListener('click',e=>{
  if(!down||Math.hypot(e.clientX-down[0],e.clientY-down[1])>4||mode==='solo')return
  const rect=$('view').getBoundingClientRect()
  const pick=camera.hit((e.clientX-rect.left)/rect.width,(e.clientY-rect.top)/rect.height)
  if(pick)choose(pick.at)
})
$('view').ondblclick=()=>changeMode(mode!=='solo')
window.onkeydown=e=>{
  if($('studio-notices').open||e.target.tagName==='SELECT'||e.target.tagName==='BUTTON'||e.altKey||e.metaKey||e.ctrlKey)return
  if(e.key==='ArrowRight'||e.key==='ArrowLeft'){choose(selected+(e.key==='ArrowRight'?1:-1));e.preventDefault()}
  if(e.key===' '){$('pause').click();e.preventDefault()}
  if(e.key==='Escape')changeMode(false)
}
let last=performance.now()
function step(now){
  if(!document.hidden&&camera.grid)camera.render(Math.min((now-last)*.001,.065))
  last=now
  requestAnimationFrame(step)
}
refresh(true)
requestAnimationFrame(step)
