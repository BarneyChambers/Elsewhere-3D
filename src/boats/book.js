import {boatCode,readBoatCode,boatOrder,boatIndex,boatTypes,boatTiers} from './catalogue.js'
import {launchNearby,seaTrial} from './launch.js'
import {boatColours} from './finish.js'
import {dist,readableDistance} from '../geo.js'
import {button,esc} from '../icons.js'
import {keyName} from '../control-labels.js'
import {locateBoats,boatMarker} from './locations.js'
import {inspectBerth,checkedStep} from './landing.js'
import {markSurvey} from '../map-return.js'
import {phrase} from '../message-format.js'

const title=s=>s.charAt(0).toUpperCase()+s.slice(1)
const knots=t=>Math.round(t.speed*3600/1852)+' kn'
const drives={stern:'Stern drive',surface:'Surface drive',jet:'Waterjet'}
const features=t=>[t.name,t.tier,t.drive,drives[t.drive],t.hull,...t.details,...t.waters,...t.sites].join(' ').toLowerCase()
export function choices(query,tier){
  const terms=query.trim().toLowerCase().split(/\s+/)
  return boatTypes.filter(t=>(!tier||tier===t.tier)&&terms.every(word=>features(t).includes(word)))
}
const opt=(value,label,selected)=>'<option value="'+value+'"'+(selected===value?' selected':'')+'>'+esc(label)+'</option>'
function list(book){
  const models=choices(book.search,book.tier)
  return '<div class="boatHits" role="status">'+models.length+' of '+boatTypes.length+' designs</div>'+
    '<div class="boatModels">'+(models.length?models.map(t=>
      '<button type="button" class="boatRow" data-do="boats:pick-'+t.key+'" aria-pressed="'+(book.order.key===t.key)+'">'+
      '<span><i class="tier '+t.tier+'"></i>'+esc(t.name)+'</span>'+
      '<small>'+title(t.tier)+' · '+t.length.toFixed(1)+' m · '+knots(t)+'</small></button>').join(''):
    '<p class="note">No designs match.</p>'+button('boats:clear','Clear filters'))+'</div>'
}

function berthRelease(app){
  const files=globalThis.GAME_FILES
  if(!app.online&&files?.atlasPin&&files.atlasPin===files.release?.atlas)
    return {...files.release,pin:files.atlasPin}
}

function pierCheck(g,reading,other){
  if(!reading)return ''
  const {boat,receipt}=reading
  const title=phrase('pier.title','Pier check · {name} · {distance}',{
    name:boat.plan.name,distance:readableDistance(dist(g.p,boat.p))})
  const detail=receipt?phrase('pier.depth','{depth} m minimum depth · {required} m needed · {step} cm step',{
    depth:(Math.floor(receipt.depthMm/10)/100).toFixed(2),
    required:(Math.ceil(receipt.requiredMm/10)/100).toFixed(2),step:Math.ceil(receipt.stepMm/10)
  }):reading.reason==='shallow'?phrase('pier.shallow','Too shallow for this boat. Try a different berth.'):
    reading.reason==='approach'?phrase('pier.approach','Approach unavailable. Check the water and nearby boats.'):
    phrase('pier.return','No clear step ashore. Check the path or try another pier.')
  const action=receipt?button('boats:step',phrase('pier.mark','Mark dry step'),'pin'):
    other?button('boats:otherStep',phrase('pier.other','Mark another boat’s step · {name} · {distance}',{
      name:other.boat.plan.name,distance:readableDistance(dist(g.p,other.boat.p))}),'pin'):''
  return '<section class="pierCheck" aria-label="'+esc(title)+'"><div><strong>'+esc(title)+'</strong>'+
    '<p>'+esc(detail)+'</p></div>'+action+'</section>'
}

function moorings(app,g,book){
  book.visits=locateBoats(g).slice(0,5)
  const release=berthRelease(app)
  book.checks=book.visits.map(b=>inspectBerth(g,b,release))
  const target=g.prompt?.action==='helm'?g.prompt.item:null
  const here=target&&book.checks.find(entry=>entry?.boat===target)
  book.pier=inspectBerth(g,g.helm,release)??here??book.checks.find(Boolean)
  book.order??=g.helm?.order??app.lastBoat??here?.boat.order??boatOrder(g.seed,{key:'skiff'})
  book.other=book.pier?.reason&&!g.helm&&!g.swimming?book.checks.find(check=>check?.step):null
  const nearby=book.visits.length?'<div class="boatStops"><strong>Nearby and saved</strong>'+book.visits.map((b,i)=>
    button('boats:locate'+i,'Locate '+boatIndex.get(b.order.key).name+' · '+readableDistance(dist(g.p,b.p)),'pin')).join('')+'</div>':''
  return pierCheck(g,book.pier,book.other)+nearby
}

export function boatBook(app,g){
  const book=app.boatBook??={search:'',tier:''}
  const nearby=moorings(app,g,book)
  const {order}=book,t=boatIndex.get(order.key),code=boatCode(order)
  const studio='./Boat%20Yard.html'+(new URLSearchParams(globalThis.location?.search).get('capture')==='off'?'?capture=off':'')+'#boat='+code
  const solo=!app.online&&!g.benchmark&&!g.dead
  const local=solo&&g.mode==='explore'
  const stats=[['Rated',knots(t)],['Drive',drives[t.drive]??title(t.drive)],['Seats',t.seats],
    ['Length',t.length.toFixed(2)+' m'],['Beam',t.beam.toFixed(2)+' m'],['Draught',t.draft.toFixed(2)+' m'],
    ['Power',t.kw+' kW'],['Capacity',t.fuel+(t.drive==='electric'?' kWh':' L')],['Mass',t.kg+' kg']]
  return '<section class="boatBook"><div class="boatIndex"><div class="boatFilter">'+
    '<input id="boatSearch" type="search" autocomplete="off" aria-label="Find a boat" placeholder="Name, drive or water" maxlength="60" value="'+esc(book.search)+'">'+
    '<select id="boatTier" aria-label="Rarity">'+opt('','All tiers',book.tier)+boatTiers.map(s=>opt(s,title(s),book.tier)).join('')+'</select></div>'+
    '<div id="boatOptions">'+list(book)+'</div></div><div class="boatCard">'+
    '<div class="boatHeading"><h3>'+esc(t.name)+'</h3><strong><i class="tier '+t.tier+'"></i>'+title(t.tier)+'</strong></div>'+
    '<div class="boatDock"><canvas id="boatPreview" tabindex="0" aria-label="'+esc(t.name)+'. Drag or use '+esc(keyName('modelLeft'))+' and '+esc(keyName('modelRight'))+' to turn"></canvas>'+
    '<small>Drag to turn</small></div>'+
    '<div class="boatFinish">'+button('boats:random','Roll design','dice')+button('boats:scheme',boatColours[order.scheme][0],'rotate')+
    '<a href="'+studio+'" target="_blank" rel="noopener">Full studio ↗</a></div>'+
    '<div class="boatCode"><input id="boatCode" aria-label="Boat Yard build code" type="text" maxlength="48" spellcheck="false" autocomplete="off" value="'+esc(book.pending??code)+'">'+
    button('boats:apply','Load')+button('boats:copy','Copy')+'</div>'+
    '<div class="boatFeedback" role="status">'+esc(book.note||'')+'</div></div><div class="boatRun">'+
    '<dl>'+stats.map(([k,v])=>'<div><dt>'+k+'</dt><dd>'+v+'</dd></div>').join('')+'</dl>'+
    '<p class="note"><b>Look for this boat</b><br>'+t.sites.map(title).join(' · ')+'<br>'+t.waters.map(title).join(' · ')+'</p>'+
    (local?button('boats:launch',g.helm?.site==='launch'?'Swap at rest':'Launch here','play','primary')+
      (book.launchError?'<p class="note" role="alert">'+esc(book.launchError)+'</p>':
        '<p class="note">Face open water at a low bank or swim clear. Only a stopped trial boat can be replaced.</p>'):'')+
    (solo?button('boats:trial','New sea trial','compass',local?'':'primary')+
      '<p class="note">Save this journey and start a separate solo Explore trip off Claymoor.</p>':
      '<p class="note">Board a moored boat at a landing or swim to the stern ladder.</p>')+
    '</div>'+nearby+'</section>'
}

export function boatInput(app,el){
  const book=app.boatBook
  if(!book||app.panelId!=='journal'||app.group!=='Boats')return
  if(el.id==='boatCode'){book.pending=el.value;return}
  if(el.id==='boatSearch')book.search=el.value
  else if(el.id==='boatTier')book.tier=el.value
  else return
  const target=document.getElementById('boatOptions')
  if(target)target.innerHTML=list(book)
}

export async function boatAction(app,key,panel){
  const g=app.game,b=app.boatBook
  if(app.panelId!=='journal'||app.group!=='Boats'||!b||!g)return
  const refresh=()=>{if(app.boatBook===b&&app.group==='Boats'&&app.panelId==='journal')panel(app)}
  const note=text=>{b.note=text;refresh()}
  const choose=order=>{
    b.order=app.lastBoat=order
    b.note='';b.pending=undefined;b.launchError=undefined
    refresh()
  }
  if(key==='trial'||key==='launch'){
    if(app.online||g.dead||g.benchmark)return
    if(key==='trial')return app.start(seaTrial(boatCode(b.order)))
    if(g.mode!=='explore')return
    b.launchError=launchNearby(g,b.order).error
    if(b.launchError)return refresh()
    app.resume();app.save()
  }else if(key==='apply'){
    const order=readBoatCode((b.pending??boatCode(b.order)).trim())
    if(!order)return note('Check the EW1 code and try again.')
    b.tier=b.search=''
    choose(order)
  }else if(key==='copy'){
    const code=boatCode(b.order)
    b.pending=undefined
    try{
      await navigator.clipboard.writeText(code)
      note('Copied '+code)
    }catch{
      note('Copy the selected code.')
      if(app.boatBook===b)document.getElementById('boatCode')?.select()
    }
  }else if(key==='clear'){
    b.tier=b.search='';refresh()
  }else if(key==='scheme')choose({...b.order,scheme:(b.order.scheme+1)%boatColours.length})
  else if(key==='random'){
    const models=choices(b.search,b.tier)
    if(!models.length)return note('Clear your filters to roll a design.')
    const seed=crypto.getRandomValues(new Uint32Array(1))[0]
    const filters=b.search.trim()?{key:models[seed%models.length].key}:{tier:b.tier||undefined}
    choose(boatOrder(seed,filters))
  }else if(key==='first'||key.startsWith('pick-')){
    const model=key==='first'?choices(b.search,b.tier)[0]?.key:key.slice(5)
    if(boatIndex.has(model))choose({...b.order,key:model})
  }else if(key==='step'||key==='otherStep'||/^locate[0-4]$/.test(key)){
    const step=key==='step'||key==='otherStep',index=Number(key.at(-1))
    const reading=key==='otherStep'?b.other:b.pier
    const v=step?reading?.boat:b.visits?.[index]
    if(!v||v!==g.helm&&!locateBoats(g).includes(v))return note('This boat has left the area.')
    const check=step?reading:!g.helm&&!g.swimming&&b.checks?.[index]
    let point=boatMarker(g,v)
    if(check||step){
      point=checkedStep(g,check,berthRelease(app))
      if(!point)return note(phrase('pier.changed','The pier check changed. Look again before marking a step.'))
    }
    if(check||step)markSurvey(g,point,phrase('pier.pin','Dry step · {name}',{name:v.plan.name}))
    else{g.marker=point;g.route=g.routePlan=null}
    app.show('map',{fieldMark:true})
  }
}
