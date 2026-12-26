import {reroll} from './coach/selection.js'
import {seaTrial} from './boats/launch.js'
import {keyText} from './control-labels.js'
import {bikeType,cycleKey,isBike} from './cycles/catalogue.js'
import {guides,sections,groups,sectionControls,bikeNote,drivetrain,nearBike} from './cycles/book.js'
import {luggageName} from './cycles/access.js'
import {roadRatings} from './road-ratings.js'
import {rescueTools} from './road-rescue-panel.js'
import {replayCuts,replayLink,replayPanel} from './crash/panel.js'
import {openRematch} from './crash/rematch.js'
import {readChange} from './crash/rematch-panel.js'
import {readSetup,testStrip,trialLink} from './crash/workshop.js'
import {roadTests,runValue} from './road-tests.js'
import {setupName} from './tuning.js'
import {averageMpg,fuelPercent,petrolSpec,rangeKm,tankText} from './petrol.js'
import {hasListings,advertAt,readClassifieds} from './classifieds.js'
import {flatCount} from './tyre-condition.js'
import {classics} from './classics.js'
import {range,carFamilies,series} from './range.js'
import {paintRoll,paintName,schemes,grades,gradeInk,visiblePaint} from './paint-range.js'
import {spawnCar} from './exploration-cars.js'
import {bodies,typeFor,categories,buildOrder,orderVehicle,factoryOrder,readOrder,orderCode,seedLabel} from './coach/catalogue.js'
import {coachPlan} from './coach/plan.js'
import {colours,enamelIndex} from './coach/finish.js'
import {bootRecord,carName,drivenCars,nameCar,odometer,registration} from './motor-record.js'
import {coats,depotCoats,liveries,luggageGain,luggageLimit} from './garage.js'
import {linked,camperName} from './caravan.js'
import {items,weight} from './items.js'
import {button,icon,esc} from './icons.js'
import {stamp} from './inventory-art.js'
import {dist,readableDistance} from './geo.js'

// The two studios can open a new trip from the main menu. A running
// game, invitation or already selected map location always takes priority.
export function openStudioBuild(app,request){
  if(!request||app.panelId||app.game||app.loading||app.online)return false
  if(request.boat){
    const trial=seaTrial(request.boat)
    if(!trial)return false
    app.start(trial)
    return true
  }
  const motor=readOrder(request.motor)
  if(!motor)return false
  app.lastCar={model:motor.variant,scheme:motor.scheme,code:orderCode(motor)}
  app.motorSeed=seedLabel(motor,request.motorSeed)
  app.motorRequest=typeFor(motor.key).name
  app.mode='explore'
  app.show('new')
  return true
}

const descriptions=['Family saloon','Station wagon','High-roof van','Open bed',...classics.map(c=>c.character)]
const spec=[
  'A little throttle will loosen the rear. Lift early on wet bends to keep the tail in line.',
  'A long roof and front-wheel drive make this a useful first wagon. Bring a rack for the longer trips.',
  'Room for most of a workshop. Leave extra space for braking when the van is full.',
  'The low bed makes a quick step up to the cab. A loaded rear axle changes the way it corners.',
  'Listen for the low V8 rumble. Ease into the throttle on corner exits to keep both rear tyres planted.',
  'The fastest car on Green Road has the smallest boot. Travel light and use the long straights.',
  'The expedition wagon comes on trail tyres. Fit a rack and it will carry more than a stock van.',
  'Trail tyres and four driven wheels help on wet grass. The tall body leans hard in tight turns.',
  'Look for the whitewall tyres and a two-spoke wheel. The soft springs take their time to settle.',
  'Light and quick off the mark, with front-wheel drive and two rally lamps above the bumper.'
]
const pageSize=10
const number=n=>String(n).padStart(3,'0')
const guide=range.map(m=>({...m,find:(m.name+' '+carFamilies[m.model]+' '+m.label+' '+number(m.number+1)).toLowerCase()}))
const recordKey=v=>cycleKey(v)??series(v).number
const currentKey=b=>cycleKey(b.preview)??b.model
function page(book){
  const text=(book.query||'').toLowerCase().trim(),query=text.split(/\s+/)
  const active=guides[book.kind]||guide
  const rows=active.filter(m=>(book.family==null||(m.kind?m.group:m.model)===book.family)&&query.every(q=>m.find.includes(q)))
  if(text){
    const id=/^\d+$/.test(text)?Number(text)-1:-1
    const best=rows.findIndex(m=>m.number===id||m.name.toLowerCase()===text)
    if(best>0)rows.unshift(...rows.splice(best,1))
  }
  const index=rows.findIndex(m=>(m.key??m.number)===currentKey(book))
  const pages=Math.max(1,Math.ceil(rows.length/pageSize))
  const current=Math.min(pages-1,book.offset??Math.max(0,Math.floor(index/pageSize)))
  const slice=rows.slice(current*pageSize,(current+1)*pageSize)
  return {slice,current,pages,total:rows.length}
}
function guideList(book,seen){
  const {slice,current,pages,total}=page(book)
  const nav=(n,key,label,iconName)=>'<button type="button" data-do="motors:'+key+'" aria-label="'+label+'" '+(n?'':'disabled')+'>'+icon(iconName,16)+'</button>'
  const pager='<div class="rangeNav">'+nav(current,'older','Previous models','back')+
    '<span>'+total+(guides[book.kind]?' styles':' chassis')+' &nbsp; · &nbsp; '+(current+1)+' / '+pages+'</span>'+
    nav(pages-1-current,'newer','Next models','arrow')+'</div>'
  const list=slice.map(m=>entry(m.kind?'body/'+m.key:'spec'+m.number,m.name,seen.has(m.key??m.number)?icon('check'):number(m.number+1),
    m.kind?m.group+' · Base '+m.max+' km/h':m.number<10?descriptions[m.model]:m.label,(m.key??m.number)===currentKey(book)))
  return pager+'<div class="motorList list">'+(list.join('')||'<p class="noModels" role="status">No matching models.</p>')+'</div>'
}
function guideTools(book){
  const bike=guides[book.kind]
  const families=(bike?groups(book.kind):carFamilies).map((label,i)=>{
    const id=bike?label:i
    return '<option value="'+esc(id)+'" '+(id===book.family?'selected':'')+'>'+esc(label)+'</option>'
  })
  return sectionControls(book.kind)+'<div class="rangeTools"><input id="motorSearch" type="search" placeholder="Name or No." aria-label="Search models" autocomplete="off" maxlength="48" value="'+esc(book.query||'')+'">'+
    '<select id="motorFamily" aria-label="Model category"><option value="">All '+sections[book.kind].toLowerCase()+'</option>'+families.join('')+'</select></div>'
}
function colour(n){return '#'+n.toString(16).padStart(6,'0')}
function design(book,world){
  const variant=book.model,id='book/'+variant
  const previous=readOrder(book.code)
  const order=previous?.variant===variant?previous:factoryOrder({id,variant,model:range[variant].model})
  if(order.spec&&book.scheme!=null&&order.scheme!==book.scheme){
    delete order.spec.paint;delete order.spec.accent;delete order.spec.mask
  }
  order.scheme=book.scheme??(previous?.variant===variant?previous.scheme:paintRoll('guide/'+variant,world))
  book.code=orderCode(order)
  return {...orderVehicle(order,id),hp:100,fuel:100}
}
function workshop(book){
  const order=readOrder(book.code)
  const active=guides[book.kind]
  const options=(active?groups(book.kind):categories).map(group=>'<optgroup label="'+esc(group)+'">'+(active||bodies).filter(b=>b.group===group)
    .map(b=>'<option value="'+b.key+'" '+(order.key===b.key?'selected':'')+'>'+esc(b.name)+'</option>').join('')+'</optgroup>')
  return '<div class="bodyTools"><select id="motorBody" aria-label="Body style">'+options.join('')+'</select>'+
    '<button type="button" data-do="motors:reroll" aria-label="Generate another body of this style" title="New design">'+icon('dice',17)+'</button>'+
    '<input id="motorCode" type="text" aria-label="Motor Pool code or seed" maxlength="96" autocomplete="off" spellcheck="false" placeholder="Paste Motor Pool code or enter seed" value="'+esc(book.pending??book.code)+'">'+
    '<button type="button" data-do="motors:apply">Apply</button></div>'
}
function palette(book){
  const p=schemes[book.preview.scheme],plan=coachPlan(book.preview)
  const {paint,accent}=colours(plan,book.preview),mixed=plan.order.spec?.paint!=null
  const options=grades.map((grade,i)=>'<optgroup label="'+grade+'">'+schemes.map((s,k)=>
    s.grade===i?'<option value="'+k+'" '+(s===p?'selected':'')+'>'+(s===p&&mixed?'Custom mix':s.name)+'</option>':'').join('')+'</optgroup>')
  return '<div class="rangePaint"><i style="--body:'+colour(paint)+';--trim:'+colour(accent)+'"></i>'+
    '<span style="color:'+gradeInk[p.grade]+'">'+(mixed?'Paint':grades[p.grade])+'</span>'+
    '<select id="motorPaint" aria-label="Factory paint">'+options.join('')+'</select>'+
    '<button data-do="motors:shuffle" aria-label="Shuffle paint" title="Random paint">'+icon('dice',17)+'</button></div>'
}
// Refresh the list without recreating or re-rendering the 3D preview on
// every keystroke. Reading the selected car is an explicit action.
export function motorInput(app,el,render){
  const b=app.motors
  if(!b?.catalog||app.panelId!=='journal'||app.group!=='Cars')return
  if(el.id==='motorPaint')return motorAction(app,'paint'+el.value,render)
  if(el.id==='motorBody'&&typeFor(el.value))return motorAction(app,'body/'+el.value,render)
  if(el.id==='motorStance'){b.stance=el.value;return}
  if(el.id==='motorCode'){b.pending=el.value;return}
  if(el.id==='motorSearch')b.query=el.value
  else if(el.id==='motorFamily')b.family=el.value===''?null:guides[b.kind]?el.value:Number(el.value)
  else return
  b.offset=0
  const target=document.getElementById('motorOptions')
  if(target)target.innerHTML=guideList(b,new Set(drivenCars(app.game).map(recordKey)))
}
function entry(action,title,extra,detail,active){
  return `<button type="button" data-do="motors:${action}" aria-pressed="${active}">
    <span>${esc(title)}<small>${esc(detail)}</small></span><b>${extra}</b></button>`
}
function metrics(...options){
  return '<div class="motorFacts">'+options.map(([name,value])=>'<div><small>'+name+'</small>'+esc(value)+'</div>').join('')+'</div>'
}
function recordsPage(g,v){
  const {events,names,target,distance}=roadTests(v)
  const tips=['Start from rest and accelerate to '+target+'.','Brake from above '+target+' to a standstill.',
    distance?'Ride '+distance+' m from a standing start.':'Slide sideways and straighten up on the move.',
    'Cross the west portal in Meridian, then complete the S1 loop in either direction.']
  const key=keyText('loads')
  const readings=distance?key+' opens the ride computer.':
    g.telemetryKnown||g.mode==='explore'?key+' shows live wheel loads.':
    g.bag.handbook?'Press '+key+' while driving to read your driver’s handbook and unlock wheel loads.':
    'Read a driver’s handbook to unlock live wheel loads.'
  return '<div class="runList">'+events.map((key,i)=>{
    const r=v.runs?.[key],tag=names[i]
    const title=r?'Day '+r.day+' · '+r.time+' · '+(distance?'':setupName(r)+' · ')+r.surface+' · '+r.place:tips[i]
    return '<button data-do="motors:trace'+i+'" '+(r?'':'disabled')+'>'+icon('clock',18)+
      '<b>'+tag+'</b><span>'+esc(title)+'</span><strong>'+(r?runValue(key,r.value):'—')+'</strong>'+icon('map',19)+'</button>'
  }).join('')+'</div><p class="note">Best runs for this '+(distance?'bike':'car')+'. Select a result to map the start. '+readings+'</p>'
}
function personal(g,v){
  const here=g.driving===v.id
  const addr=here?[g.street,g.town]:[v.lastRoad,v.lastTown]
  const tow=linked(g,v)
  const bike=isBike(v)&&coachPlan(v)
  const average=averageMpg(v),rated=petrolSpec(v).mpg
  const details=bike?[bike.era,bike.design.name,bike.owner.name,drivetrain(bike),bike.kg+' kg',bike.kit.wheel+' wheels',bike.kit.bars+' bars'].join(' · '):[v.tumble?'Overturned':'',coachPlan(v).owner.name,tankText(v),rated+' UK mpg rated',
    average!=null?average.toFixed(1)+' UK mpg average':'',readableDistance(rangeKm(v)*1000)+' at rated economy',
    v.setup?setupName(v)+' setup':'',v.flats?flatCount(v)+' low':'',v.trail?'Trail tyres':'Road tyres',v.chains?'Chains':'',
    v.airhorn?'Twin horns':'',v.charm?items[v.charm]?.name:'',v.rack?'Roof rack':null,coats[v.finish]?.[0],visiblePaint(v)&&paintName(visiblePaint(v)),
    v.livery?liveries[v.livery]:null,tow?camperName(tow):null].filter(Boolean).join(' · ')
  const bag=bootRecord(g,v)
  const cargo=bag&&Object.entries(bag).filter(([k,n])=>items[k]&&n>0)
  const contents=cargo?.length?cargo.map(([k,n])=>'<span>'+stamp(k,items[k].icon)+esc(items[k].name)+(n>1?' × '+n:'')+'</span>').join(''):
    bag?bike?'Empty':'Empty boot':bike?'Open your luggage to record its contents.':'Open the boot in person to record its contents.'
  const data=metrics(['Your trip',readableDistance(v.metres||0)],['Fastest',Math.round((v.peakSpeed||0)*3.6)+' km/h'],
    bike.pedal?['Gears',drivetrain(bike)]:[bike.electric?'Charge':'Fuel',fuelPercent(v)+'%'],['Condition',Math.ceil(v.hp)+'%'])
  const action=here?button('close',bike?'Ride':'Drive',bike?bike.type.kind:'car','primary'):button('motors:pin',g.roadReturn?.id===v.id?'Return':'Locate','pin','primary')
  return `${data}
    <div class="motorNote">${icon('pin',16)} ${esc(addr.filter(Boolean).join(', ')||'Parked')} · ${esc(details)}</div>
    <div class="motorPacking"><b>${bike?luggageName(bike):'Boot'} &nbsp; ${bag?weight(bag).toFixed(1)+' / ':''}${luggageLimit(v)} kg</b><div>${contents}</div></div>
    <div class="motorActions">
      <input type="text" id="motorName" placeholder="Nickname" aria-label="Vehicle nickname" maxlength="24" autocomplete="off" value="${esc(v.nick)}">
      ${button('motors:name','Name','save')}${button('motors:star',v.favourite?'Unstar':'Star','star',v.favourite?'starred':'')}${action}
    </div>`
}
function classifieds(book,g){
  if(!hasListings(g))return '<div class="adNotice">'+stamp('roadbook','map')+' Find a Sunray road atlas to read the local car listings.</div>'
  const next=advertAt(book)
  if(!next){
    const note=book.ads?'No local listing. Try a different model or another town.':
      book.status==='loading'?'Reading the local edition…':'Find this chassis within 1.5 km. Body styles vary.'
    return '<div class="adNotice">'+stamp('roadbook','map')+note+
      (!book.ads&&book.status!=='loading'?button('motors:ads',book.status==='retry'?'Try again':'Classifieds','book'):'')+'</div>'
  }
  const total=book.ads[book.model].length
  const listing=g.vehicles[next.id]??next,plan=coachPlan(listing)
  const paint=!listing.fleet&&visiblePaint(listing)&&schemes[enamelIndex(plan,listing)]
  const details=registration(next)+' · '+readableDistance(dist(next.p,g.p))+(paint?' · '+paintName(paint):'')
  const arrow=(action,iconName,label)=>'<button aria-label="'+label+' listing" data-do="motors:'+action+'">'+icon(iconName,16)+'</button>'
  const pages=total>1?'<div class="adPages">'+arrow('prev','back','Previous')+(book.pages[book.model]+1)+' / '+total+arrow('next','arrow','Next')+'</div>':''
  return '<div class="adStub"><div><small>Sunray · '+esc(plan.type.name)+'</small><b>'+esc(next.road)+'</b><em>'+details+'</em></div>'+
    pages+button('motors:mark','Locate','pin','primary')+'</div>'
}
function standard(model,known,book,g){
  const v=book.preview,m=range[model],{kg,drive}=m.tune
  const [peak,seconds]=roadRatings[model]
  const sprint=seconds?'0–100 km/h in '+seconds.toFixed(1)+' s · ':''
  const {mpg,litres}=petrolSpec(v)
  const train=drive<.34?'Rear':drive>.66?'Front':'All four'
  const explain=model<10?spec[model]:m.label+' · '+train+' driven · '+kg+' kg · '+(m.trail?'Trail':'Road')+' tyres · '+(luggageLimit(v)+luggageGain(v))+' kg with rack'
  const call=g.mode==='explore'?button('motors:spawn','Spawn in front of me','car','primary'):''
  const msg=book.error?'<div role="alert" class="rangeError">'+esc(book.error)+'</div>':''
  if(isBike(v)){
    const p=coachPlan(v)
    const stance=p.sidecar?'':'<select id="motorStance" aria-label="Bike starting position">'+
      [['mixed','Random position'],['stand','Upright'],['side','On its side']].map(([key,label])=>
        '<option value="'+key+'" '+(book.stance===key?'selected':'')+'>'+label+'</option>').join('')+'</select>'
    const ride=g.mode==='explore'?stance+button('motors:spawn','Spawn bike',p.type.kind,'primary'):''
    return metrics([p.pedal?'Build sprint':'Build top speed',p.max+' km/h'],['Drive',drivetrain(p)],['Weight',p.kg+' kg'],['Luggage',p.capacity+' kg'])+
      workshop(book)+'<div class="rangeActions">'+palette(book)+ride+'</div>'+msg+bikeNote(g,p,known)
  }
  return metrics(['Dry road',peak+' km/h'],
    ['Road',m.road+' / 100'],['Off-road',m.terrain+' / 100'],['Boot',luggageLimit(v)+' kg'])+
    workshop(book)+'<div class="rangeActions">'+palette(book)+call+'</div>'+msg+
    '<div class="rangeNote"><span>'+esc(coachPlan(v).owner.name)+' · '+sprint+mpg+' UK mpg · '+litres+' L tank · '+Math.round(rangeKm(v))+' km rated range<br>'+esc(explain)+'</span>'+(known?button('motors:view','My car','car'):'')+'</div>'+
    classifieds(book,g)
}
function logSlip(records,seen){
  if(!records.length||records.length>3)return ''
  const km=records.reduce((total,v)=>total+(v.metres||0),0)
  const peak=Math.max(...records.map(v=>v.peakSpeed||0))
  const bikes=records.filter(isBike)
  if(bikes.length){
    const motors=bikes.filter(v=>!bikeType(v).pedal).length
    return '<div class="logSlip"><b>'+icon('motorbike',18)+' Riding record</b>'+
      (records.length-bikes.length)+' cars · '+motors+' motorbikes · '+(bikes.length-motors)+' bicycles<br>'+
      'Distance &nbsp; '+readableDistance(km)+'<br>Best speed &nbsp; '+Math.round(peak*3.6)+' km/h'+
      '<button data-do="motors:browse">Open model guide '+icon('arrow',15)+'</button></div>'
  }
  const stamps=carFamilies.map((name,i)=>{
    let n=0
    for(const k of seen)if(range[k].model===i)n++
    const label=esc(name)+' · '+n+' driven · Browse models'
    return '<button data-do="motors:family/'+i+'" title="'+label+'" aria-label="'+label+'" class="'+(n?'on':'')+'">'+
      esc(name)+' <span>'+n+'</span></button>'
  })
  return '<div class="logSlip"><b>'+icon('car',18)+' Driver’s record</b>Chassis driven by family<div class="familyCounts">'+stamps.join('')+
    '</div>Distance &nbsp; '+readableDistance(km)+'<br>Best speed &nbsp; '+Math.round(peak*3.6)+' km/h'+
    '<button data-do="motors:browse">Look up a car '+icon('arrow',15)+'</button></div>'
}
// A restored street car keeps the dimensions of its original parking
// bay. The plate, company decals and inventory belong to the actual car.
export function studioOrder(v){
  const p=coachPlan(v)
  const order={...p.order,scheme:enamelIndex(p,v)}
  if(p.street&&!order.fit)order.fit=Number.isInteger(v.variant)?1:2
  const finish=coats[v.finish]??coats[depotCoats[v.operator]]
  if(finish)order.spec={...order.spec,...colours(p,v,finish[1])}
  return order
}
function recordStatus(g,v){
  const type=bikeType(v)
  if(v.id===g.driving)return type?'Riding':'Driving'
  if(g.roadReturn?.id===v.id)return v.hp<=0?'Return · Disabled':'Roadside return'
  if(v.hp<=0)return 'Disabled'
  if(type?.pedal||v.fuel>0)return 'Parked'
  return type?.unit==='battery'?'Flat battery':'Empty tank'
}
export function motorPanel(app,g){
  const records=drivenCars(g)
  const seen=new Set(records.map(recordKey))
  const book=app.motors??={catalog:!records.length,chosen:records[0]?.id,model:records.length?series(records[0]).number:5}
  if(!records.length)book.catalog=true
  const {catalog,model}=book,own=records.find(v=>v.id===book.chosen)||records[0]
  const v=book.preview=catalog?design(book,g.seedInt):own
  const bike=bikeType(v)
  book.kind=bike?.kind||'car'
  const known=seen.has(recordKey(v))
  const k=v.model
  const list=catalog?[]:
    records.map((a,i)=>entry('car'+i,carName(a),a.favourite?icon('star'):a.id===g.driving?icon(bikeType(a)?.kind||'car'):readableDistance(dist(a.p,g.p)),
      registration(a)+' · '+recordStatus(g,a),a===v))
  app.motorCount=[...seen].filter(Number.isInteger).length
  app.riddenCount=seen.size-app.motorCount
  if(book.replay!=null&&!app.online){
    const room=replayPanel(g,book)
    if(room)return room
    delete book.replay;delete book.rematch;delete book.trials;delete book.together
  }
  const style=coachPlan(v).type.name
  const code=catalog?book.code:orderCode(studioOrder(v))
  const seed=seedLabel(readOrder(code),v.motorSeed||app.motorSeed)
  const link=new URLSearchParams({build:code})
  if(seed)link.set('seed',seed)
  const capture=new URLSearchParams(globalThis.location?.search).get('capture')==='off'?'?capture=off':''
  const info=bike?bike.group+' / '+coachPlan(v).era:catalog?'No. '+number(model+1)+' / '+style:style+' / '+odometer(v).toLocaleString('en-GB')+' km'
  const trials=app.online?'':'<div class="cutLinks">'+replayLink(g)+trialLink(v)+'</div>'
  return `${rescueTools(app)}${trials}<div class="motorBook"><div class="motorIndex">
    <div class="bookKeys">
      <button data-do="motors:mine" aria-pressed="${!catalog}" ${records.length?'':'disabled'}>My ${app.riddenCount?'rides':'cars'} · ${records.length}</button>
      <button data-do="motors:guide" aria-pressed="${catalog}">Model guide</button>
    </div>
    ${catalog?guideTools(book)+'<div id="motorOptions">'+guideList(book,seen)+'</div>':'<div class="motorList list">'+list.join('')+'</div>'+logSlip(records,seen)}</div>
    ${catalog?'<div class="emptyMotorPreview"><b>No model to preview</b><p>Try another name, number or category.</p>'+button('motors:clear','Clear search and category','back')+'</div>':''}
    <div class="motorPage">
      <div class="carPrint" style="--landscape:${[2,2,3,3,0,1,0,3,1,2][k]}">
        <div class="motorHeading"><strong>${esc(carName(v))}</strong><small>${esc(info)}</small></div>
        ${catalog?'<b class="motorSeal">'+(known?bike?'Ridden':'Driven':'To find')+'</b>':'<b class="motorPlate">'+registration(v)+'</b>'}
        <canvas id="bayCar" tabindex="0" aria-label="Preview ${esc(carName(v))}. Drag or use ${keyText('modelLeft')} and ${keyText('modelRight')} to rotate."></canvas>
        <a class="motorStudio${catalog?'':' personal'}" href="./Motor%20Pool.html${capture}#${esc(link.toString())}" target="_blank" rel="noopener">Motor Pool ↗</a>
        ${catalog?'':'<button class="recordKey" data-do="motors:runs">'+icon(book.runs?bike?.kind||'car':'clock',16)+(book.runs?bike?'Bike details':'Car details':'Road tests')+'</button>'}
        ${catalog?'<span>Drag to rotate</span>':''}
      </div>
      ${catalog?standard(model,known,book,g):book.runs?recordsPage(g,v):personal(g,v)}
    </div></div>`
}

function centreSelection(){
  const list=globalThis.document?.querySelector('.motorList')
  if(!list)return
  const current=list.querySelector('[aria-pressed=true]')
  list.scrollTop=current?Math.max(0,current.offsetTop-list.clientHeight/2+current.offsetHeight/2):0
}
export function motorAction(app,key,render){
  const {game:g,motors:b}=app
  if(!b||app.panelId!=='journal'||app.group!=='Cars')return
  const comparison=key==='matchHit'||key==='changeHit'
  if(!app.online&&(key==='done'||/^replay[0-2]$/.test(key)||comparison||['sourceHit','strip','test','three'].includes(key))){
    const trials=!!b.trials
    if(key==='done'){
      delete b.replay;delete b.trials;delete b.rematch
    }else if(key.startsWith('replay')){
      const n=Number(key.at(-1))
      if(!replayCuts(g,b)[n])return
      b.replay=n
    }else if(key==='sourceHit'){
      if(!b.rematch)return
      b.replay=b.rematch.index
      delete b.rematch
    }else if(comparison){
      const old=b.rematch
      if(trials||!!old!==(key==='changeHit'))return
      const setup=old&&globalThis.document?.querySelector('.cutMatch')
      const choice=setup&&readChange(setup)
      const i=old?old.index:b.replay
      if(old&&!choice||i==null)return
      const study=openRematch(old?.source||replayCuts(g,b)[i],i,old,choice)
      if(!study){
        const msg=setup?.querySelector('.cutFail')
        if(msg){msg.hidden=false;msg.textContent='That speed produced no recorded hit. Try a faster approach.'}
        return
      }
      if(old?.view)study.resume={...old.view}
      b.rematch=study;b.replay=2
    }else{
      if(b.rematch)return
      const setup=globalThis.document?.querySelector('.cutSetup')
      if(!testStrip(b,key,setup&&readSetup(setup))){
        const msg=setup?.querySelector('.cutFail')
        if(msg){msg.hidden=false;msg.textContent='No impact recorded. Try the centre position or a faster approach.'}
        return
      }
    }
    if(key==='three'||comparison)b.together=true
    else delete b.together
    render(app)
    const selector=key==='done'?trials?'.cutTest':'.cutLink':'[data-cut="play"]'
    globalThis.document?.querySelector(selector)?.focus({preventScroll:true})
    return
  }
  const records=drivenCars(g),v=records.find(a=>a.id===b.chosen)||records[0]
  const select=a=>{b.chosen=a.id;b.model=series(a).number;b.catalog=false;delete b.offset}
  let reset=false
  delete b.error
  if(key==='clear'&&b.catalog){
    delete b.query;delete b.family;delete b.offset
    render(app)
    globalThis.document?.getElementById('motorSearch')?.focus()
    centreSelection()
    return
  }
  if(!b.catalog&&key.startsWith('family/')){
    const family=Number(key.slice(7))
    const model=records.map(series).find(m=>m.model===family)??guide.find(m=>m.model===family)
    if(!model)return
    b.catalog=true;b.family=family;b.model=model.number
    delete b.pending;delete b.code;delete b.query;delete b.offset;delete b.scheme
    render(app)
    centreSelection()
    return
  }
  if(key==='nearest'&&b.catalog){
    const ride=nearBike(g,b.kind)
    if(ride){g.marker=ride.p.slice();g.route=null;app.show('map',{motor:ride,motors:b})}
    return
  }
  if(b.catalog&&key.startsWith('kind/')){
    const kind=key.slice(5)
    if(kind===b.kind)return
    if(kind==='car')key='spec5'
    else if(Object.hasOwn(guides,kind))key='body/'+(kind==='bicycle'?'citybike':'superbike')
    else return
    delete b.pending;delete b.family;delete b.query;delete b.offset
  }
  if(key==='spawn'&&b.catalog&&g.mode==='explore'){
    const outcome=spawnCar(g,b.model,b.preview?.scheme,b.code,b.stance)
    if(outcome.v){
      const seed=seedLabel(readOrder(b.code),app.motorSeed)
      if(seed)outcome.v.motorSeed=seed
      app.lastCar={model:b.model,scheme:outcome.v.scheme,code:b.code}
      app.save();app.resume()
      return
    }
    b.error=outcome.error;render(app)
    return
  }
  if(b.catalog&&key==='first'){
    const first=page(b).slice[0]
    if(!first)return
    key=first.kind?'body/'+first.key:'spec'+first.number
  }
  if(b.catalog&&(key==='apply'||key==='reroll'||key.startsWith('body/'))){
    const current=readOrder(b.code)
    const body=key.startsWith('body/')?key.slice(5):current?.key
    const next=key==='reroll'&&current&&reroll(current,()=>{
      const seed=String(Math.floor(Math.random()*1e10)),order=buildOrder(seed,body)
      if(current.spec)order.spec={...current.spec}
      return {seed,order}
    })
    const input=next?next.seed:key==='apply'?(b.pending??b.code).trim():String(Math.random())
    const order=next?next.order:/^e[mb]1-/i.test(input)?readOrder(input):input&&typeFor(body)&&buildOrder(input,body)
    if(!order)b.error='Paste a complete Motor Pool code or enter a seed.'
    else{
      Object.assign(b,{code:orderCode(order),model:order.variant,scheme:order.scheme})
      app.motorSeed=seedLabel(order,input)||seedLabel(order,app.motorSeed)
      delete b.pending;delete b.family;delete b.query;delete b.offset
    }
    render(app)
    centreSelection()
    return
  }
  if(b.catalog&&(key==='older'||key==='newer')){
    const {current,pages}=page(b)
    b.offset=Math.max(0,Math.min(pages-1,current+(key==='older'?-1:1)))
    const target=document.getElementById('motorOptions')
    if(target)target.innerHTML=guideList(b,new Set(records.map(recordKey)))
    return
  }
  if(key==='ads'&&b.catalog)return readClassifieds(app,render)
  if(key==='mark'&&b.catalog){
    const ad=advertAt(b)
    if(ad&&hasListings(g)){
      g.marker=ad.p.slice();g.route=null;app.show('map',{ad,motors:b})
    }
    return
  }
  if(b.catalog&&(key==='next'||key==='prev'))advertAt(b,key==='next'?1:-1)
  else if(key==='mine'&&v){select(v);reset=true}
  else if(key==='guide'||key==='browse'){
    if(!b.catalog&&v){
      const order=studioOrder(v)
      app.motorSeed=seedLabel(order,v.motorSeed)
      Object.assign(b,{model:order.variant,scheme:order.scheme,code:orderCode(order)})
      delete b.pending
    }
    delete b.query;delete b.family;delete b.offset;b.catalog=true;reset=true
  }
  else if(/^spec\d{1,3}$/.test(key)&&range[key.slice(4)]){
    b.model=Number(key.slice(4));b.catalog=true
    delete b.pending;delete b.code;delete b.scheme
  }
  else if(b.catalog&&/^paint\d{1,2}$/.test(key)&&schemes[key.slice(5)])b.scheme=+key.slice(5)
  else if(b.catalog&&key==='shuffle')b.scheme=(b.preview.scheme+1+Math.floor(Math.random()*(schemes.length-1)))%schemes.length
  else if(/^car\d+$/.test(key)&&records[key.slice(3)])select(records[key.slice(3)])
  else if(key==='view'){
    const vehicle=records.find(a=>recordKey(a)===currentKey(b))
    if(!vehicle)return
    select(vehicle);reset=true
  }else if(!b.catalog&&v){
    if(key==='runs'){b.runs=!b.runs;render(app);return}
    if(/^trace[0-3]$/.test(key)){
      const {events,names}=roadTests(v)
      const i=+key.slice(5),run=v.runs?.[events[i]]
      if(run){
        g.marker=run.line[0].slice();g.route=null
        app.show('map',{motor:v,motors:b,run,runTitle:names[i]+' · '+runValue(events[i],run.value)})
      }
      return
    }
    if(key==='pin'){
      g.marker=v.p.slice();g.route=null;app.show('map',{motor:v,motors:b})
      return
    }
    if(key==='star'){v.favourite=!v.favourite;v.modified=true}
    else if(key==='name')nameCar(v,document.getElementById('motorName').value)
    else return
    app.save()
  }else return
  render(app)
  if(reset||key==='star'||key.startsWith('spec'))centreSelection()
}
