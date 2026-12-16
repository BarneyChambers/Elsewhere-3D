import {findRoom} from './occupied-study.js'
import {viewer} from './room-renderer.js'
const $=id=>document.getElementById(id)
const params=new URLSearchParams(location.search)
let active,chosen,stage
const targets={cooking:'kitchen',gaming:'couch',music:'desk',records:'television',office:'desk',
  reading:'bookcase',garden:'plant',felt:'hearth',clay:'hearth',reed:'hearth'}
const labels={kitchen:'Kitchen',kitchenette:'Galley',bed:'Bedroom',cot:'Sleeping area',desk:'Desk',bookcase:'Shelves',
  couch:'Sofa',sofa:'Sitting area',armchair:'Reading chair',television:'Media',table:'Table',hearth:'Hearth',
  washbasin:'Washstand',bath:'Bathroom',sinkUnit:'Water',island:'Island'}
const title=s=>s[0].toUpperCase()+s.slice(1)
function setView(key){
  const r=active.room
  const focused=key==='plan'?null:r.fittings.find(f=>f.type===key)||r.fittings[0]
  chosen=focused?.type||'plan'
  for(const button of $('views').children)button.setAttribute('aria-pressed',String(button.dataset.key===chosen))
  $('focus').textContent=labels[chosen]||'Floor plan'
  stage.display(active,focused)
  $('frame').dataset.ready='yes'
}
function generate(seed=Number($('seed').value),level=0,view){
  const category=$('category').value
  $('error').hidden=true
  $('frame').dataset.ready='no'
  try{
    active=findRoom(seed>>>0,category,level)
    const {room,parcel,m2,storeys,batches}=active
    $('seed').value=parcel.seed
    $('name').textContent=title(room.layout)
    $('area').textContent=Math.round(m2)+' m²'
    $('family').textContent=room.office?'Workplace':title(room.brief.craft)
    $('people').textContent=room.store?'Business':room.brief.people+' at home'
    $('activity').textContent=room.store?title(room.business.replaceAll('_',' ')):title(room.brief.activity)
    $('count').textContent=room.fittings.filter(f=>f.type!=='partition').length+' fittings'
    $('polys').textContent=Math.round(batches.reduce((n,b)=>n+b.indices.length,0)/3).toLocaleString('en')+' triangles'
    $('year').textContent=room.brief.year
    $('level').replaceChildren()
    for(let i=0;i<storeys;i++)$('level').add(new Option('Floor '+(i+1),String(i)))
    $('level').value=room.level||0
    $('level').disabled=storeys<2
    $('views').replaceChildren()
    const keys=['plan',...new Set(room.fittings.map(f=>f.type).filter(t=>labels[t]))]
    for(const key of keys){
      const b=document.createElement('button')
      b.textContent=labels[key]||'Plan'
      b.dataset.key=key
      b.onclick=()=>setView(key)
      $('views').append(b)
    }
    const initial=view||targets[category]||targets[room.brief.activity]
    setView(keys.includes(initial)?initial:keys[1])
  }catch(error){
    $('error').hidden=false
    $('error').textContent=error.message
    console.error(error)
  }
}
try{
  if(params.has('plate'))document.body.classList.add('plate')
  stage=viewer($('frame'))
  $('category').value=params.get('theme')||'cooking'
  $('go').onsubmit=e=>{e.preventDefault();generate()}
  $('next').onclick=()=>generate(active.parcel.seed+1)
  $('category').onchange=()=>generate(0)
  $('level').onchange=()=>generate(active.parcel.seed,Number($('level').value))
  $('night').onchange=()=>stage.light($('night').checked)
  $('reset').onclick=()=>stage.reset()
  $('save').onclick=()=>{
    const a=document.createElement('a')
    a.download='Elsewhere-'+active.parcel.seed+'-'+chosen+'.png'
    a.href=$('frame').toDataURL()
    a.click()
  }
  generate(Number(params.get('seed')||7),Number(params.get('level')||0),params.get('view'))
  if(params.has('evening')){$('night').checked=true;stage.light(true)}
}catch(error){
  $('error').hidden=false
  $('error').textContent=error.message
  console.error(error)
}
