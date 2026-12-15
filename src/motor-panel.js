import {events,runNames,runValue} from './road-tests.js'
import {setupName} from './tuning.js'
import {hasListings,advertAt,readClassifieds} from './classifieds.js'
import {flatCount} from './tyre-condition.js'
import {classics} from './classics.js'
import {cars} from './car-models.js'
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
const number=n=>String(n).padStart(2,'0')
const stock=cars.map((_,model)=>({model,id:'book/'+model,trail:!!classics[model-4]?.trail,hp:100,fuel:100}))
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
  const details=[v.tumble?'Overturned':'',v.setup?setupName(v)+' setup':'',v.flats?flatCount(v)+' low':'',v.trail?'Trail tyres':'Road tyres',v.chains?'Chains':'',
    v.airhorn?'Twin horns':'',v.charm?items[v.charm]?.name:'',v.rack?'Roof rack':null,coats[v.finish]?.[0],
    v.livery?liveries[v.livery]:null,tow?camperName(tow):null].filter(Boolean).join(' · ')
  const bag=bootRecord(g,v)
  const cargo=bag&&Object.entries(bag).filter(([k,n])=>items[k]&&n>0)
  const contents=cargo?.length?cargo.map(([k,n])=>'<span>'+stamp(k,items[k].icon)+esc(items[k].name)+(n>1?' × '+n:'')+'</span>').join(''):
    bag?'Empty boot':'Open the boot in person to record its contents.'
  const data=metrics(['Your trip',readableDistance(v.metres||0)],['Fastest',Math.round((v.peakSpeed||0)*3.6)+' km/h'],
    ['Fuel',Math.ceil(v.fuel)+'%'],['Condition',Math.ceil(v.hp)+'%'])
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
  const details=registration(next)+' · '+readableDistance(dist(next.p,g.p))
  const arrow=(action,iconName,label)=>'<button aria-label="'+label+' listing" data-do="motors:'+action+'">'+icon(iconName,16)+'</button>'
  const pages=total>1?'<div class="adPages">'+arrow('prev','back','Previous')+(book.pages[book.model]+1)+' / '+total+arrow('next','arrow','Next')+'</div>':''
  return '<div class="adStub"><div><small>Sunray classifieds</small><b>'+esc(next.road)+'</b><em>'+details+'</em></div>'+
    pages+button('motors:mark','Locate','pin','primary')+'</div>'
}
function standard(model,known,book,g){
  const {kg,drive}=cars[model],v=stock[model]
  const train=drive<.25?'Rear':drive>.64?'Front':'All four'
  return metrics(['Dry road',speed[model]+' km/h'],['Driven wheels',train],['Mass',kg+' kg'],['Boot',luggageLimit(v)+' kg'])+
    '<p>'+spec[model]+'</p><div class="motorGuide">'+(known?button('motors:view','My '+cars[model].name,'car'):
      '<span>'+icon('car',18)+' Get in to add this model to your log.</span>')+
    '<span>With rack &nbsp; '+(luggageLimit(v)+luggageGain(v))+' kg</span></div>'+classifieds(book,g)
}
function logSlip(records,seen){
  if(!records.length||records.length>3)return ''
  const km=records.reduce((total,v)=>total+(v.metres||0),0)
  const peak=Math.max(...records.map(v=>v.peakSpeed||0))
  const stamps=cars.map(({name},i)=>'<span title="'+esc(name)+'" class="'+(seen.has(i)?'on':'')+'">'+number(i+1)+'</span>')
  return '<div class="logSlip"><b>'+icon('car',18)+' Driver’s record</b><div>'+stamps.join('')+
    '</div>Distance &nbsp; '+readableDistance(km)+'<br>Best speed &nbsp; '+Math.round(peak*3.6)+' km/h'+
    '<button data-do="motors:browse">Look up a car '+icon('arrow',15)+'</button></div>'
}
export function motorPanel(app,g){
  const records=drivenCars(g)
  const seen=new Set(records.map(v=>v.model))
  const book=app.motors??={catalog:!records.length,chosen:records[0]?.id,model:records[0]?.model??5}
  const {catalog,model}=book,own=records.find(v=>v.id===book.chosen)||records[0]
  const v=book.preview=catalog?stock[model]:own
  const k=v.model
  const list=catalog?stock.map(({model:i})=>entry('spec'+i,cars[i].name,seen.has(i)?icon('check'):number(i+1),descriptions[i],i===model)):
    records.map((a,i)=>entry('car'+i,carName(a),a.favourite?icon('star'):a.id===g.driving?icon('car'):readableDistance(dist(a.p,g.p)),
      registration(a)+' · '+(a.id===g.driving?'Driving':a.hp<=0?'Disabled':a.fuel<=0?'Empty tank':'Parked'),a===v))
  app.motorCount=seen.size
  const info=catalog?'Series '+number(model+1)+' / '+descriptions[k]:cars[k].name+' / '+odometer(v).toLocaleString('en-GB')+' km'
  return `<div class="motorBook"><div class="motorIndex">
    <div class="bookKeys">
      <button data-do="motors:mine" aria-pressed="${!catalog}" ${records.length?'':'disabled'}>My cars · ${records.length}</button>
      <button data-do="motors:guide" aria-pressed="${catalog}">Model guide</button>
    </div>
    <div class="motorList list">${list.join('')}</div>${catalog?'':logSlip(records,seen)}</div>
    <div class="motorPage">
      <div class="carPrint" style="--landscape:${[2,2,3,3,0,1,0,3,1,2][k]}">
        <div class="motorHeading"><strong>${esc(carName(v))}</strong><small>${esc(info)}</small></div>
        ${catalog?'<b class="motorSeal">'+(seen.has(k)?'Driven':'To find')+'</b>':'<b class="motorPlate">'+registration(v)+'</b>'}
        <canvas id="bayCar" tabindex="0" aria-label="Preview ${esc(carName(v))}. Drag or use left and right to rotate."></canvas>
        ${catalog?'':'<button class="recordKey" data-do="motors:runs">'+icon(book.runs?'car':'clock',16)+(book.runs?'Car details':'Road tests')+'</button>'}
        <span>Drag to rotate</span>
      </div>
      ${catalog?standard(k,seen.has(k),book,g):book.runs?recordsPage(v):personal(g,v)}
    </div></div>`
}

export function motorAction(app,key,render){
  const {game:g,motors:b}=app
  if(!b||app.panelId!=='journal'||app.group!=='Cars')return
  const records=drivenCars(g),v=records.find(a=>a.id===b.chosen)||records[0]
  const select=a=>{b.chosen=a.id;b.model=a.model;b.catalog=false}
  let reset=false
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
  else if(key==='guide'||key==='browse'){b.catalog=true;reset=true}
  else if(/^spec[0-9]$/.test(key)){b.model=Number(key.slice(4));b.catalog=true}
  else if(/^car\d+$/.test(key)&&records[key.slice(3)])select(records[key.slice(3)])
  else if(key==='view'){
    const vehicle=records.find(a=>a.model===b.model)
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
