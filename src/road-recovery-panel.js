import {button,esc} from './icons.js'
import {dist,readableDistance} from './geo.js'
import {relativePlace} from './map-bearing.js'
import {weight} from './items.js'
import {luggageLimit} from './garage.js'
import {coachPlan} from './coach/plan.js'
import {isBike} from './cycles/catalogue.js'
import {carName,registration} from './motor-record.js'
import {averageMpg,petrolSpec,rangeKm,remainingLitres,tankText} from './petrol.js'
import {pacePanel} from './road-pace-panel.js'
import {rescueAction,rescueTools} from './road-rescue-panel.js'
import {paceState,selectPace,toggleArrival} from './road-pace.js'
import {roadTarget,canMarkRoadCar,markRoadCar,nearbyRoad,petrolCar,reservePlan,startRoadWork,workPlan,requestRoadTool} from './road-recovery.js'

const surface=kind=>({donor:'Fuel donor',ride:'Other ride',wreck:'Wreck'})[kind]
const range=m=>m<1000?Math.floor(m)+' m':(m/1000).toFixed(m<10000?1:0)+' km'
const inRelay=app=>app.online&&!app.online.dedicated||app.game.coopWorld
export function roadReturnButton(g,skip){
  const target=roadTarget(g)
  if(!target||target.id===skip)return ''
  const plate=target.v?' · '+registration(target.v):''
  return button('road:back','Return to vehicle'+plate+' · '+readableDistance(dist(g.p,target.p)),'pin','roadBack')
}
const link=(id,label)=>button('findGoods:'+id,label,'book')
function workButton(g,f,kind,title,cost){
  const plan=workPlan(g,f,kind)
  if(!plan)return ''
  const option=(choice,key)=>{
    const terms=cost+' · '+choice.seconds.toFixed(1)+' s · '+choice.noise+' m noise'
    const note=choice.error||(choice.helper?'Mechanic assisting':'')
    return '<button type="button" class="roadJob" data-do="roadWork:'+key+'" '+(choice.error?'disabled':'')+'>'+
      '<strong>'+esc((choice.quiet?'Quiet · ':'')+title)+'</strong><small>'+esc(terms)+'</small>'+
      (note?'<em>'+esc(note)+'</em>':'')+'</button>'
  }
  const quiet='quiet-'+kind
  return option(plan,kind)+(plan.error?'':option(workPlan(g,f,quiet),quiet))
}
function leg(g,kind,id){
  const spot=nearbyRoad(g,kind,id)
  if(!spot)return ''
  let links=button('road:'+kind,surface(kind)+' · '+relativePlace(g.p,spot.p),'map')
  if(kind==='donor'){
    const other=nearbyRoad(g,'donor',id,spot.p)
    if(other)links+=button('road:other','Other donor · '+relativePlace(g.p,other.p),'map')
  }
  return links
}
// Give a return-trip checklist from the pack and already inspected cargo
// only. Looking at a lead must never search a second boot on the map.
function needs(g,target){
  const v=target?.v
  if(!v)return ''
  const cargo=!v.sealed&&g.cache['boot/'+v.id]
  const held=id=>(cargo?.[id]||0)+(g.bag[id]||0)
  const need=[]
  if(v.hp<=0)need.push(held('service')?'Repair kit ready':g.bag.wrench&&held('scrap')?'Wrench and scrap ready':
    held('scrap')>=2&&held('wire')?'Repair parts ready':
    Math.min(held('scrap'),2)+'/2 scrap + '+Math.min(held('wire'),1)+'/1 wire')
  if(v.fuel<=0){
    if(petrolCar(v))need.push(held('fuel')?'Fuel can ready':held('roadTin')?'1 L ready':'Need petrol')
    else if(coachPlan(v).electric)need.push(held('cell')?'Battery ready':'Need a battery')
  }
  return need.length?'<p>'+esc(registration(v)+' · '+need.join(' · '))+'</p>':''
}
function budget(g,v){
  const bike=isBike(v)&&coachPlan(v)
  if(bike.pedal)return 'Pedal power'
  if(bike.electric)return Math.ceil(v.fuel)+'% charge'
  const metres=rangeKm(v)*1000,average=averageMpg(v)
  const observed=average&&metres*average/petrolSpec(v).mpg
  const history=observed>0?' · '+range(observed)+' at your average':''
  const pin=g.marker&&dist(v.p,g.marker)
  let note=''
  if(pin>10)note=pin>metres?' · Pin beyond rated range':observed>0&&pin>observed?
    ' · Pin beyond your average range':' · '+range(pin)+' to pin in a straight line'
  return tankText(v)+' · '+range(metres)+' rated'+(v.hp<=0&&metres?' after repair':'')+history+note
}
const risk=g=>g.horde?.pressure>0?'<p class="roadRisk" role="status">Infected close. A hit interrupts work.</p>':''
export function roadPanel(app,f){
  const g=app.game,v=f.vehicle&&g.vehicles[f.vehicle]
  const wreck=f.kind==='car'&&!f.vehicle&&g.space.decks.get(f.id)?.wreck
  if(!v&&!wreck)return ''
  const relay=inRelay(app),back=roadReturnButton(g,v?.id),target=roadTarget(g)
  if(wreck){
    if(relay)return ''
    const stripped=g.salvaged?.[f.id]
    const order=stripped?'':workButton(g,f,'strip','Strip for 3 scrap + 1 wire','Uses the spare · 1.15 kg')
    if(!order&&!back&&stripped!=='parts')return ''
    const fuel=back&&(!target.v||petrolCar(target.v)&&remainingLitres(target.v)<1.5)
    const paths=(fuel&&!g.bag.fuel&&!g.bag.roadTin?leg(g,'donor',target.id)+
      button('road:pump','Find a stocked pump','fuel'):'')+back
    return '<aside class="roadPanel roadWreck">'+(order?risk(g)+'<div class="roadJobs">'+order+'</div><p>One salvage choice per wreck. Move to cancel. Stripping leaves no spare wheel.</p>':
      stripped==='parts'?'<p>Wreck stripped · No spare wheel left.</p>':'')+needs(g,target)+
      rescueTools(app,f)+(paths?'<div class="roadLinks">'+paths+'</div>':'')+'</aside>'
  }
  const bike=isBike(v)&&coachPlan(v),petrol=petrolCar(v),broken=v.hp<=0
  const dry=!bike.pedal&&v.fuel<=0
  const low=petrol?remainingLitres(v)<1.5:bike.electric&&v.fuel<10
  const foot=!g.driving&&!g.passenger
  const bag=g.cache[f.id]||{},held=(id)=>(g.bag[id]||0)+(bag[id]||0)
  const critical=broken||low||dry
  const saved=target?.id===v.id
  const canSave=!relay&&!saved&&canMarkRoadCar(g,f)
  const headline=[broken?'Disabled':'',dry?bike.electric?'Flat battery':'Empty tank':low?'Low reserve':'',
    budget(g,v)].filter(Boolean).join(' · ')
  let jobs='',paths='',parts='',notice=''
  if(foot&&!relay){
    if(petrol&&held('roadTin')&&petrolSpec(v).litres-remainingLitres(v)>=1-1e-8){
      const {error}=reservePlan(g,f)
      if(error)notice=error+' · '
      else jobs+=button('service:roadTin','Add 1 L · 1 reserve tin','fuel','primary')
    }
    if(broken)jobs+=workButton(g,f,'patch','Restore to 12%','2 scrap + 1 wire')
    if(petrol&&!low&&!dry)jobs+=workButton(g,f,'draw','Fill 1 L reserve tin','1 scrap + 1 L from tank')
    if(jobs)notice+='Storage first, then pack. Noise can attract infected. Move or take a hit to cancel.'
    if(petrol&&!low)notice+=' Keep at least 0.5 L in the donor tank. Tin weighs 1.05 kg.'
  }
  if(!foot)notice='Stop and step out for field work. Open storage beside the vehicle.'
  else if(relay)notice='Roadside work needs solo play or a dedicated host.'
  if(canSave)paths+=button('roadWork:mark',target?'Replace return':'Save return','pin')
  if(!relay&&foot&&petrol&&(low||dry))paths+=leg(g,'donor',v.id)
  if(!relay&&foot){
    const salvage=leg(g,'wreck',v.id)
    paths+=salvage
    if(!salvage){
      if(held('scrap')<(broken?2:petrol&&!low?1:0))parts+=link('scrap','Find scrap')
      if(broken&&!held('wire'))parts+=link('wire','Find wire')
    }
  }
  if(critical&&foot)paths+=leg(g,'ride',v.id)
  if(petrol)paths+=button('road:pump',foot||dry||broken?'Find a stocked pump':'Find fuel','fuel')
  if(petrol&&(dry||low))parts+=link('fuel','Fuel cans')
  if(bike.electric)parts+=link('cell','Batteries')
  if(broken||v.hp<46)parts+=link('service','Repair kits')
  const how=saved?'Saved · Map → Vehicles':canSave?'Save a return before walking away':'Map a stop'
  const cargo=weight(bag).toFixed(1)+' / '+luggageLimit(v)+' kg'
  return '<details class="roadPanel" '+(critical||back||saved||f.paceOpen||paceState(g)?'open':'')+'><summary>'+
    '<strong>Roadside</strong> '+esc(headline)+'<span>'+esc(cargo)+'</span></summary>'+
    (jobs?risk(g)+'<div class="roadJobs">'+jobs+'</div>':'')+(notice?'<p>'+esc(notice.trim())+'</p>':'')+
    (back?needs(g,target):'')+(foot&&!relay?rescueTools(app,f):'')+'<div class="roadLinks">'+back+paths+parts+'</div><p>'+esc(how)+
    ' · Nearby leads within 180 m. Distances are direct. Check the route on the map.</p>'+pacePanel(g,v,app.settings)+'</details>'
}

export const roadSupply=(g,f,id)=>!!f?.vehicle&&!!g.vehicles[f.vehicle]&&['fuel','service','cell','scrap','wire'].includes(id)
export const spentSpare=(g,f)=>g.salvaged?.[f.id]==='parts'
export function roadAction(app,cmd,key,render,menuAction){
  const {game:g,data:f}=app
  if(!g||g.dead)return
  if(cmd==='road'&&/^(plan|fold|repairs|stock|(?:walk|follow|other|shop)-\d+)$/.test(key))return rescueAction(app,key,render)
  if(cmd==='road'&&key==='back'){
    const saved=roadTarget(g)
    if(!saved||!['loot','garage','journal'].includes(app.panelId))return
    app.show('map')
    app.map.center=saved.p.slice();app.map.pin(saved.p,saved.v?carName(saved.v):'Roadside return')
    return
  }
  if(app.panelId!=='loot'||!f?.id)return
  const relay=inRelay(app),v=f.vehicle&&g.vehicles[f.vehicle]
  if(cmd==='road'&&key?.startsWith('pace-')){
    if(v&&g.driving===v.id&&g.bootSource()?.id===f.id&&
      (key==='pace-pin'?toggleArrival(g):selectPace(g,key.slice(5),app.settings))){
      f.paceOpen=true
      render(app)
    }
    return
  }
  const send=k=>app.online?.dedicated&&app.online.command(menuAction('roadWork',k,f))
  const mark=()=>{
    if(relay||!v)return false
    if(app.online?.dedicated)return send('mark')
    if(!markRoadCar(g,f))return false
    app.save()
    return true
  }
  if(cmd==='roadWork'){
    if(relay)return
    if(key==='mark'){mark();render(app);return}
    const plan=workPlan(g,f,key)
    if(!plan||plan.error){render(app);return}
    const started=app.online?.dedicated?send(key):startRoadWork(g,f,key)
    if(started&&app.online?.dedicated)requestRoadTool(g,plan)
    if(started)app.resume()
    else render(app)
    return
  }
  if(v){
    if(!g.canReachCar(v)||g.bootSource()?.id!==f.id)return
  }else if(relay||f.kind!=='car'||!g.space.decks.get(f.id)?.wreck||dist(f.p,g.p)>4.3)return
  const id=v?.id??g.roadReturn?.id
  const first=key==='other'&&nearbyRoad(g,'donor',id)
  const spot=first?nearbyRoad(g,'donor',id,first.p):nearbyRoad(g,key,id)
  if(!spot&&key!=='pump'){render(app);return}
  if(v&&!g.roadReturn&&!relay)mark()
  app.show('map')
  if(key==='pump')return app.map.findFuel(!g.driving||!v?.hp||!v.fuel)
  app.map.center=spot.p.slice();app.map.pin(spot.p,surface(first?'donor':key))
}
