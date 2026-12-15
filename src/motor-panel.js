import {events,runNames,runValue} from './road-tests.js'
import {setupName} from './tuning.js'
import {averageMpg,fuelPercent,petrolSpec,rangeKm,tankText} from './petrol.js'
import {hasListings,advertAt,readClassifieds} from './classifieds.js'
import {flatCount} from './tyre-condition.js'
import {classics} from './classics.js'
import {range,carFamilies,series} from './range.js'
import {paintRoll,paintName,schemes,grades,gradeInk,visiblePaint} from './paint-range.js'
import {spawnCar} from './exploration-cars.js'
import {bootRecord,carName,drivenCars,nameCar,odometer,registration} from './motor-record.js'
import {coats,liveries,luggageGain,luggageLimit} from './garage.js'
import {linked,camperName} from './caravan.js'
import {items,weight} from './items.js'
import {button,icon,esc} from './icons.js'
import {stamp} from './inventory-art.js'
import {dist,readableDistance} from './geo.js'

// Measured automatically on the same 1.45 km stretch in Monkhaven, with
// factory tyres, dry asphalt and no passenger. Tuning.max is the limiter.
const speed=[156,140,111,128,190,219,141,127,139,164]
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
function page(book){
  const text=(book.query||'').toLowerCase().trim(),query=text.split(/\s+/)
  const rows=guide.filter(m=>(book.family==null||m.model===book.family)&&query.every(q=>m.find.includes(q)))
  if(text){
    const id=/^\d+$/.test(text)?Number(text)-1:-1
    const best=rows.findIndex(m=>m.number===id||m.name.toLowerCase()===text)
    if(best>0)rows.unshift(...rows.splice(best,1))
  }
  const index=rows.findIndex(m=>m.number===book.model)
  const pages=Math.max(1,Math.ceil(rows.length/pageSize))
  const current=Math.min(pages-1,book.offset??Math.max(0,Math.floor(index/pageSize)))
  const slice=rows.slice(current*pageSize,(current+1)*pageSize)
  return {slice,current,pages,total:rows.length}
}
function guideList(book,seen){
  const {slice,current,pages,total}=page(book)
  const nav=(n,key,label,iconName)=>'<button type="button" data-do="motors:'+key+'" aria-label="'+label+'" '+(n?'':'disabled')+'>'+icon(iconName,16)+'</button>'
  const pager='<div class="rangeNav">'+nav(current,'older','Previous models','back')+
    '<span>'+total+(total===1?' model':' models')+' &nbsp; · &nbsp; '+(current+1)+' / '+pages+'</span>'+
    nav(pages-1-current,'newer','Next models','arrow')+'</div>'
  const list=slice.map(m=>entry('spec'+m.number,m.name,seen.has(m.number)?icon('check'):number(m.number+1),
    m.number<10?descriptions[m.model]:m.label,m.number===book.model))
  return pager+'<div class="motorList list">'+(list.join('')||'<p>No match. Try a different model or category.</p>')+'</div>'
}
function guideTools(book){
  const families=carFamilies.map((label,i)=>'<option value="'+i+'" '+(i===book.family?'selected':'')+'>'+label+'</option>')
  return '<div class="rangeTools"><input id="motorSearch" type="search" placeholder="Name or No." aria-label="Search cars" autocomplete="off" maxlength="48" value="'+esc(book.query||'')+'">'+
    '<select id="motorFamily" aria-label="Car category"><option value="">All cars</option>'+families.join('')+'</select></div>'
}
function colour(n){return '#'+n.toString(16).padStart(6,'0')}
function palette(book){
  const p=schemes[book.preview.scheme]
  const options=grades.map((grade,i)=>'<optgroup label="'+grade+'">'+schemes.map((s,k)=>
    s.grade===i?'<option value="'+k+'" '+(s===p?'selected':'')+'>'+s.name+'</option>':'').join('')+'</optgroup>')
  return '<div class="rangePaint"><i style="--body:'+colour(p.body)+';--trim:'+colour(p.trim)+'"></i>'+
    '<span style="color:'+gradeInk[p.grade]+'">'+grades[p.grade]+'</span>'+
    '<select id="motorPaint" aria-label="Factory paint">'+options.join('')+'</select>'+
    '<button data-do="motors:shuffle" aria-label="Shuffle paint" title="Random paint">'+icon('dice',17)+'</button></div>'
}
// Refresh the list without recreating or re-rendering the 3D preview on
// every keystroke. Reading the selected car is an explicit action.
export function motorInput(app,el,render){
  const b=app.motors
  if(!b?.catalog||app.panelId!=='journal'||app.group!=='Cars')return
  if(el.id==='motorPaint')return motorAction(app,'paint'+el.value,render)
  if(el.id==='motorSearch')b.query=el.value
  else if(el.id==='motorFamily')b.family=el.value===''?null:Number(el.value)
  else return
  b.offset=0
  const target=document.getElementById('motorOptions')
  if(target)target.innerHTML=guideList(b,new Set(drivenCars(app.game).map(v=>series(v).number)))
}
function entry(action,title,extra,detail,active){
  return `<button type="button" data-do="motors:${action}" aria-pressed="${active}">
    <span>${esc(title)}<small>${esc(detail)}</small></span><b>${extra}</b></button>`
}
function metrics(...options){
  return '<div class="motorFacts">'+options.map(([name,value])=>'<div><small>'+name+'</small>'+esc(value)+'</div>').join('')+'</div>'
}
function recordsPage(v){
  const tips=['Start from rest and accelerate to 80.','Brake from above 80 to a standstill.','Slide sideways and straighten up on the move.']
  return '<div class="runList">'+events.map((key,i)=>{
    const r=v.runs?.[key],tag=runNames[i]
    const title=r?'Day '+r.day+' · '+r.time+' · '+setupName(r)+' · '+r.surface+' · '+r.place:tips[i]
    return '<button data-do="motors:trace'+i+'" '+(r?'':'disabled')+'>'+icon('clock',18)+
      '<b>'+tag+'</b><span>'+esc(title)+'</span><strong>'+(r?runValue(key,r.value):'—')+'</strong>'+icon('map',19)+'</button>'
  }).join('')+'</div><p class="note">Best runs for this car. Select a result to map the start. Shift + P shows live readings.</p>'
}
function personal(g,v){
  const here=g.driving===v.id
  const addr=here?[g.street,g.town]:[v.lastRoad,v.lastTown]
  const tow=linked(g,v)
  const average=averageMpg(v),rated=petrolSpec(v).mpg
  const details=[v.tumble?'Overturned':'',tankText(v),rated+' UK mpg rated',
    average!=null?average.toFixed(1)+' UK mpg average':'',readableDistance(rangeKm(v)*1000)+' at rated economy',
    v.setup?setupName(v)+' setup':'',v.flats?flatCount(v)+' low':'',v.trail?'Trail tyres':'Road tyres',v.chains?'Chains':'',
    v.airhorn?'Twin horns':'',v.charm?items[v.charm]?.name:'',v.rack?'Roof rack':null,coats[v.finish]?.[0],visiblePaint(v)&&paintName(visiblePaint(v)),
    v.livery?liveries[v.livery]:null,tow?camperName(tow):null].filter(Boolean).join(' · ')
  const bag=bootRecord(g,v)
  const cargo=bag&&Object.entries(bag).filter(([k,n])=>items[k]&&n>0)
  const contents=cargo?.length?cargo.map(([k,n])=>'<span>'+stamp(k,items[k].icon)+esc(items[k].name)+(n>1?' × '+n:'')+'</span>').join(''):
    bag?'Empty boot':'Open the boot in person to record its contents.'
  const data=metrics(['Your trip',readableDistance(v.metres||0)],['Fastest',Math.round((v.peakSpeed||0)*3.6)+' km/h'],
    ['Fuel',fuelPercent(v)+'%'],['Condition',Math.ceil(v.hp)+'%'])
  const action=here?button('close','Drive','car','primary'):button('motors:pin','Locate','pin','primary')
  return `${data}
    <div class="motorNote">${icon('pin',16)} ${esc(addr.filter(Boolean).join(', ')||'Parked')} · ${esc(details)}</div>
    <div class="motorPacking"><b>Boot &nbsp; ${bag?weight(bag).toFixed(1)+' / ':''}${luggageLimit(v)} kg</b><div>${contents}</div></div>
    <div class="motorActions">
      <input type="text" id="motorName" placeholder="Nickname" aria-label="Car nickname" maxlength="24" autocomplete="off" value="${esc(v.nick)}">
      ${button('motors:name','Name','save')}${button('motors:star',v.favourite?'Unstar':'Star','star',v.favourite?'starred':'')}${action}
    </div>`
}
function classifieds(book,g){
  if(!hasListings(g))return '<div class="adNotice">'+stamp('roadbook','map')+' Find a Sunray road atlas to read the local car listings.</div>'
  const next=advertAt(book)
  if(!next){
    const note=book.ads?'No local listing. Try a different model or another town.':
      book.status==='loading'?'Reading the local edition…':'Check the local listings for a car within 1.5 km.'
    return '<div class="adNotice">'+stamp('roadbook','map')+note+
      (!book.ads&&book.status!=='loading'?button('motors:ads',book.status==='retry'?'Try again':'Classifieds','book'):'')+'</div>'
  }
  const total=book.ads[book.model].length
  const paint=visiblePaint(next)
  const details=registration(next)+' · '+readableDistance(dist(next.p,g.p))+(paint?' · '+paintName(paint):'')
  const arrow=(action,iconName,label)=>'<button aria-label="'+label+' listing" data-do="motors:'+action+'">'+icon(iconName,16)+'</button>'
  const pages=total>1?'<div class="adPages">'+arrow('prev','back','Previous')+(book.pages[book.model]+1)+' / '+total+arrow('next','arrow','Next')+'</div>':''
  return '<div class="adStub"><div><small>Sunray classifieds</small><b>'+esc(next.road)+'</b><em>'+details+'</em></div>'+
    pages+button('motors:mark','Locate','pin','primary')+'</div>'
}
function standard(model,known,book,g){
  const v=book.preview,m=range[model],{kg,drive,max}=m.tune
  const {mpg,litres}=petrolSpec(v)
  const train=drive<.34?'Rear':drive>.66?'Front':'All four'
  const explain=model<10?spec[model]:m.label+' · '+train+' driven · '+kg+' kg · '+(m.trail?'Trail':'Road')+' tyres · '+(luggageLimit(v)+luggageGain(v))+' kg with rack'
  const call=g.mode==='explore'?button('motors:spawn','Spawn in front of me','car','primary'):''
  const msg=book.error?'<div role="alert" class="rangeError">'+esc(book.error)+'</div>':''
  return metrics([model<10?'Dry road':'Limiter',(model<10?speed[model]:Math.round(max*3.6))+' km/h'],
    ['Road',m.road+' / 100'],['Off-road',m.terrain+' / 100'],['Boot',luggageLimit(v)+' kg'])+
    '<div class="rangeActions">'+palette(book)+call+'</div>'+msg+
    '<div class="rangeNote"><span>'+mpg+' UK mpg · '+litres+' L tank · '+Math.round(rangeKm(v))+' km rated range<br>'+esc(explain)+'</span>'+(known?button('motors:view','My car','car'):'')+'</div>'+
    classifieds(book,g)
}
function logSlip(records,seen){
  if(!records.length||records.length>3)return ''
  const km=records.reduce((total,v)=>total+(v.metres||0),0)
  const peak=Math.max(...records.map(v=>v.peakSpeed||0))
  const stamps=carFamilies.map((name,i)=>{
    let n=0
    for(const k of seen)if(range[k].model===i)n++
    return '<span title="'+esc(name)+' · '+n+' driven" class="'+(n?'on':'')+'">'+n+'</span>'
  })
  return '<div class="logSlip"><b>'+icon('car',18)+' Driver’s record</b><div>'+stamps.join('')+
    '</div>Distance &nbsp; '+readableDistance(km)+'<br>Best speed &nbsp; '+Math.round(peak*3.6)+' km/h'+
    '<button data-do="motors:browse">Look up a car '+icon('arrow',15)+'</button></div>'
}
export function motorPanel(app,g){
  const records=drivenCars(g)
  const seen=new Set(records.map(v=>series(v).number))
  const book=app.motors??={catalog:!records.length,chosen:records[0]?.id,model:records.length?series(records[0]).number:5}
  const {catalog,model}=book,own=records.find(v=>v.id===book.chosen)||records[0]
  const row=range[model]
  const v=book.preview=catalog?{model:row.model,id:'book/'+model,variant:model,trail:row.trail,hp:100,fuel:100,
    scheme:book.scheme??paintRoll('guide/'+model,g.seedInt)}:own
  const k=v.model
  const list=catalog?[]:
    records.map((a,i)=>entry('car'+i,carName(a),a.favourite?icon('star'):a.id===g.driving?icon('car'):readableDistance(dist(a.p,g.p)),
      registration(a)+' · '+(a.id===g.driving?'Driving':a.hp<=0?'Disabled':a.fuel<=0?'Empty tank':'Parked'),a===v))
  app.motorCount=seen.size
  const info=catalog?'No. '+number(model+1)+' / '+carFamilies[k]:series(v).name+' / '+odometer(v).toLocaleString('en-GB')+' km'
  return `<div class="motorBook"><div class="motorIndex">
    <div class="bookKeys">
      <button data-do="motors:mine" aria-pressed="${!catalog}" ${records.length?'':'disabled'}>My cars · ${records.length}</button>
      <button data-do="motors:guide" aria-pressed="${catalog}">Model guide</button>
    </div>
    ${catalog?guideTools(book)+'<div id="motorOptions">'+guideList(book,seen)+'</div>':'<div class="motorList list">'+list.join('')+'</div>'+logSlip(records,seen)}</div>
    <div class="motorPage">
      <div class="carPrint" style="--landscape:${[2,2,3,3,0,1,0,3,1,2][k]}">
        <div class="motorHeading"><strong>${esc(carName(v))}</strong><small>${esc(info)}</small></div>
        ${catalog?'<b class="motorSeal">'+(seen.has(model)?'Driven':'To find')+'</b>':'<b class="motorPlate">'+registration(v)+'</b>'}
        <canvas id="bayCar" tabindex="0" aria-label="Preview ${esc(carName(v))}. Drag or use left and right to rotate."></canvas>
        ${catalog?'':'<button class="recordKey" data-do="motors:runs">'+icon(book.runs?'car':'clock',16)+(book.runs?'Car details':'Road tests')+'</button>'}
        <span>Drag to rotate</span>
      </div>
      ${catalog?standard(model,seen.has(model),book,g):book.runs?recordsPage(v):personal(g,v)}
    </div></div>`
}

export function motorAction(app,key,render){
  const {game:g,motors:b}=app
  if(!b||app.panelId!=='journal'||app.group!=='Cars')return
  const records=drivenCars(g),v=records.find(a=>a.id===b.chosen)||records[0]
  const select=a=>{b.chosen=a.id;b.model=series(a).number;b.catalog=false;delete b.offset}
  let reset=false
  delete b.error
  if(key==='spawn'&&b.catalog&&g.mode==='explore'){
    const outcome=spawnCar(g,b.model,b.preview?.scheme)
    if(outcome.v){
      app.lastCar={model:b.model,scheme:outcome.v.scheme}
      app.save();app.resume()
      return
    }
    b.error=outcome.error;render(app)
    return
  }
  if(b.catalog&&(key==='older'||key==='newer')){
    const {current,pages}=page(b)
    b.offset=Math.max(0,Math.min(pages-1,current+(key==='older'?-1:1)))
    const target=document.getElementById('motorOptions')
    if(target)target.innerHTML=guideList(b,new Set(records.map(a=>series(a).number)))
    return
  }
  if(b.catalog&&key==='first'){
    const first=page(b).slice[0]
    if(!first)return
    key='spec'+first.number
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
  else if(key==='guide'||key==='browse'){delete b.query;delete b.family;delete b.offset;b.catalog=true;reset=true}
  else if(/^spec\d{1,3}$/.test(key)&&range[key.slice(4)]){b.model=Number(key.slice(4));b.catalog=true}
  else if(b.catalog&&/^paint\d{1,2}$/.test(key)&&schemes[key.slice(5)])b.scheme=+key.slice(5)
  else if(b.catalog&&key==='shuffle')b.scheme=(b.preview.scheme+1+Math.floor(Math.random()*(schemes.length-1)))%schemes.length
  else if(/^car\d+$/.test(key)&&records[key.slice(3)])select(records[key.slice(3)])
  else if(key==='view'){
    const vehicle=records.find(a=>series(a).number===b.model)
    if(!vehicle)return
    select(vehicle);reset=true
  }else if(!b.catalog&&v){
    if(key==='runs'){b.runs=!b.runs;render(app);return}
    if(/^trace[0-2]$/.test(key)){
      const i=+key.slice(5),run=v.runs?.[events[i]]
      if(run){
        g.marker=run.line[0].slice();g.route=null
        app.show('map',{motor:v,motors:b,run,runTitle:runNames[i]+' · '+runValue(events[i],run.value)})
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
  const list=document.querySelector('.motorList')
  if(list&&(reset||key==='star')){
    if(reset)list.scrollTop=0
    const current=list.querySelector('[aria-pressed=true]')
    if(current)list.scrollTop=Math.max(0,current.offsetTop-list.clientHeight/2+current.offsetHeight/2)
  }
}
