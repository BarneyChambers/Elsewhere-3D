import {boatCode,readBoatCode,boatOrder,boatIndex,boatTypes,boatTiers} from './catalogue.js'
import {launchNearby,seaTrial} from './launch.js'
import {boatColours} from './finish.js'
import {dist,readableDistance} from '../geo.js'
import {button,esc} from '../icons.js'
import {keyName} from '../control-labels.js'
import {locateBoats,boatMarker} from './locations.js'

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

function moorings(g,book){
  book.visits=locateBoats(g).slice(0,5)
  if(!book.visits.length)return ''
  return '<div class="boatStops"><strong>Nearby and saved</strong>'+book.visits.map((b,i)=>
    button('boats:locate'+i,'Locate '+boatIndex.get(b.order.key).name+' · '+readableDistance(dist(g.p,b.p)),'pin')).join('')+'</div>'
}

export function boatBook(app,g){
  const book=app.boatBook??={search:'',tier:'',order:g.helm?.order??app.lastBoat??boatOrder(g.seed,{key:'skiff'})}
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
    '</div>'+moorings(g,book)+'</section>'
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
  }else if(/^locate[0-4]$/.test(key)){
    const v=b.visits[Number(key.at(-1))]
    if(!v||!locateBoats(g).includes(v))return note('This boat has left the area.')
    g.marker=boatMarker(g,v);g.route=g.routePlan=null;app.show('map',{fieldMark:true})
  }
}
