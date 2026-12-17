/* global INSTALLED_TERMS */
import {stairStudy} from './stair-samples.js'
import {installationStudy} from './interior-samples.js'
import {fieldAddress,interiorVisits} from '../src/benchmark-camera.js'
import {findRoom,trades} from './occupied-study.js'
import {viewer} from './room-renderer.js'
const $=id=>document.getElementById(id)
const params=new URLSearchParams(location.search)
let active,chosen,stage
const targets={cooking:'kitchen',gaming:'couch',music:'desk',records:'television',
  reading:'bookcase',garden:'plant',felt:'hearth',clay:'hearth',reed:'hearth'}
const labels={kitchen:'Kitchen',kitchenette:'Galley',bed:'Bedroom',cot:'Sleeping area',desk:'Desk',bookcase:'Shelves',
  couch:'Sofa',sofa:'Sitting area',armchair:'Reading chair',television:'Media',table:'Table',hearth:'Hearth',
  washbasin:'Washstand',bath:'Bathroom',sinkUnit:'Water',island:'Island',
  shelf:'Shelves',counter:'Counter',market:'Groceries',rack:'Rack',till:'Till',bench:'Bench',
  noticeboard:'Board',industrial:'Stock',displayCase:'Display',dining:'Dining',clothing:'Rail',
  barber:'Chair',tyres:'Tyres',planter:'Flowers',wardrobe:'Storage',pupilDesk:'Pupil desk'}
const title=s=>s[0].toUpperCase()+s.slice(1)
function label(key){
  const {room}=active
  if(room.layout==='clinic')return ({bed:'Treatment',couch:'Waiting',shelf:'Dispensary'})[key]||labels[key]
  if(room.layout==='station'&&key==='noticeboard')return 'Departures'
  if(room.layout==='hotel'&&key==='bed')return 'Guest room'
  return labels[key]
}
function setView(key){
  const r=active.room
  const options=r.fittings.filter(f=>f.type===key)
  const selected=key==='term'&&active.selected
  const focused=selected||(key==='plan'?null:options.find(f=>f.station&&f.type==='bench')||options[0]||r.fittings[0])
  chosen=selected?'term':focused?.type||'plan'
  for(const button of $('views').children)button.setAttribute('aria-pressed',String(button.dataset.key===chosen))
  $('focus').textContent=selected?title(active.term.name):label(chosen)||'Floor plan'
  $('mark-label').hidden=!active.selected
  stage.display(active,focused)
  $('frame').dataset.ready='yes'
}
function generate(seed=Number($('seed').value),level=0,view,id){
  const category=$('category').value
  $('error').hidden=true
  $('frame').dataset.ready='no'
  try{
    const term=INSTALLED_TERMS[id]
    active=term?.stair?stairStudy(term.ref,term.key):term?installationStudy(term.ref,term.key):findRoom(seed>>>0,category,level)
    active.term=term
    $('mark').checked=!active.selected?.fullRoom
    stage.mark($('mark').checked)
    $('go').hidden=!!term
    $('catalogue').hidden=!term
    $('inspect').setAttribute('aria-pressed',String(!!term))
    $('search').setAttribute('aria-pressed',String(!term))
    if(term){
      $('term').value=id
      $('note').textContent=term.note||'See the Getty record for this concept.'
      $('source').textContent='Getty AAT '+term.id+' ↗'
      $('source').href='https://vocab.getty.edu/aat/'+term.id
      $('witness').textContent='Test plot '+term.ref.seed+' · Floor '+((term.ref.level||0)+1)
    }
    const {room,parcel,m2,storeys,batches}=active
    $('seed').value=parcel.seed
    $('name').textContent=title(room.layout)
    $('area').textContent=Math.round(m2)+' m²'
    const scheme=room.workplace||room.office
    $('family').textContent=scheme?'Workplace':title(room.brief.craft)
    $('people').textContent=scheme?title(scheme.system):room.brief.people+' at home'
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
    if(term)keys.unshift('term')
    for(const key of keys){
      const b=document.createElement('button')
      b.textContent=key==='term'?'Feature':label(key)||'Plan'
      b.dataset.key=key
      b.onclick=()=>setView(key)
      $('views').append(b)
    }
    const initial=view||(scheme&&trades[room.business]?.[1])||targets[category]||targets[room.brief.activity]
    setView(term?'term':keys.includes(initial)?initial:keys[1])
    const destination=$('visit')
    if(destination.options[0]?.dataset.feature)destination.remove(0)
    if(term){
      const choice=new Option('Find this feature in game',(term.stair?'stair-aat-':'aat-')+term.id)
      choice.dataset.feature='yes'
      destination.add(choice,0)
      destination.value=choice.value
    }else{
      const visit=({doctors:'clinic',dentist:'clinic',veterinary:'clinic',hospital:'clinic',cooking:'kitchen',
        music:'loft',electronics:'gaming',restaurant:'cafe',bank:'office'})[category]||category
      destination.value=interiorVisits().some(([key])=>key===visit)?visit:'loft'
    }
    destination.onchange()
  }catch(error){
    $('error').hidden=false
    $('error').textContent=error.message
    console.error(error)
  }
}
try{
  if(params.has('plate'))document.body.classList.add('plate')
  stage=viewer($('frame'))
  for(const [value,[name]] of Object.entries(trades))$('trades').append(new Option(name,value))
  $('category').value=params.get('theme')||'cooking'
  for(const [value,t] of Object.entries(INSTALLED_TERMS).sort((a,b)=>a[1].name.localeCompare(b[1].name)))
    $('term').add(new Option(title(t.name),value))
  $('term').value='300004031'
  $('term').onchange=$('inspect').onclick=()=>generate(0,0,null,$('term').value)
  $('search').onclick=()=>generate(0)
  $('mark').onchange=()=>stage.mark($('mark').checked)
  for(const [value,name] of interiorVisits())$('visit').add(new Option(name,value))
  $('visit').onchange=()=>{
    const value=$('visit').value
    $('where').textContent=fieldAddress(value)||''
    $('launch').href='Elsewhere%203D.html?capture=off&visit='+value
  }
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
  generate(Number(params.get('seed')||7),Number(params.get('level')||0),params.get('view'),Object.hasOwn(INSTALLED_TERMS,params.get('aat'))?params.get('aat'):null)
  if(params.has('evening')){$('night').checked=true;stage.light(true)}
}catch(error){
  $('error').hidden=false
  $('error').textContent=error.message
  console.error(error)
}
