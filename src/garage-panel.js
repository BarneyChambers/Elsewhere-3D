import {keyText} from './control-labels.js'
import {coachPlan} from './coach/plan.js'
import {isBike} from './cycles/catalogue.js'
import {benchPanel} from './workshop.js'
import {exchangeSheet,portableButton} from './forecourt/sheet.js'
import {publicPump,confirmedStock} from './forecourt/stock.js'
import {linked,camperName} from './caravan.js'
import {companies} from './companies.js'
import {carSpec} from './range.js'
import {fuelPercent,tankText,petrolSpec} from './petrol.js'
import {visiblePaint,paintName} from './paint-range.js'
import {esc,icon,button} from './icons.js'
import {weight} from './items.js'
import {garageVisit,estimate,coats,liveries,canPaint,luggageGain,luggageLimit,tankCount} from './garage.js'

const close=button('close','Leave service','back')
const gauge=(title,amt,unit)=>'<div class="motorGauge"><small>'+title+'</small><b>'+amt+unit+'</b></div>'
function paintJob(data,job,g,v){
  const swatches=coats.map(([name,color],i)=>
    '<button data-do="coat:'+i+'" title="'+name+'" aria-label="'+name+'" aria-pressed="'+(data.finish===i)+
    '" style="--chip:#'+color.toString(16).padStart(6,'0')+'">'+(data.finish===i?icon('check',16):'')+'</button>').join('')
  const trim=liveries.slice(0,3).map((name,i)=>'<button data-do="stripe:'+i+'" aria-pressed="'+(data.livery===i)+'">'+name+'</button>').join('')
  const signs=companies.map(({index:i,name})=>{
    const current=data.livery===3+i
    const label=canPaint(g,v,i)?name:'Visit '+name+' to unlock'
    return `<button data-do="stripe:${i+3}" title="${label}" aria-label="Preview ${name}" aria-pressed="${current}"
      style="background-position:${i%2*100}% ${Math.floor(i/2)*100/3}%">${current?icon('check',16):''}</button>`
  }).join('')
  return '<div class="respray"><div class="paintChips">'+swatches+'</div><div class="trimChoice">'+trim+'</div>'+
    '<div class="decalChoice">'+signs+'</div>'+
    job('paint','One coat on the house','craft')+'</div>'
}
export function garagePanel(app){
  const {game:g,data}=app,visit=garageVisit(g,data.pump)
  if(!visit)return '<p>Move to a pump or stop between the islands.</p>'+close
  const {v,boot,stock}=visit
  if(data.livery===undefined)data.livery=v?.livery??(v?.operator!=null?3+v.operator:0)
  if(data.finish===undefined&&coats[v?.finish])data.finish=v.finish
  const job=(kind,hint,ico)=>{
    const {error,label,price}=estimate(g,visit,kind,data.finish,data.livery)
    return '<button class="bayJob" data-do="bay:'+kind+'" '+(error?'disabled':'')+'>'+icon(ico,25)+
      '<span>'+esc(label)+'<small>'+esc(price||hint)+'</small></span><b>'+esc(error||(kind==='paint'?coats[data.finish]?.[0]:'↗'))+'</b></button>'
  }
  const credit=(g.bag.coins||0)+(boot.coins||0)
  const exchange=publicPump(visit.pump),unknown=exchange&&!confirmedStock(g,visit.pump.station)
  const header='<div class="bayHead">'+gauge('Pump reserve',unknown?'—':stock.fuel>=.5?tankCount(stock.fuel):'Dry','')+
    gauge('Repairs',unknown?'—':stock.repairs,unknown?'':' left')+gauge('Coins',credit,'')+'</div>'
  const can=job('can','44% of a tank · goes in your pack','fuel')
  if(exchange&&(!v||data.partsOpen))return header+exchangeSheet(app,visit,can,close)
  if(!v)return header+'<div class="emptyBay">'+icon('car',56)+'<h3>Bay available</h3>'+
    '<p>Park between the pumps to refuel, make repairs or fit upgrades. On foot you can fill a can for the road.</p></div>'+
    can+'<div class="actions">'+close+'</div>'
  const tune=!!data.tuning
  const tabs='<nav class="bayTabs" aria-label="Workshop">'+
    '<button data-do="setup:service" aria-pressed="'+!tune+'">'+icon('fuel',18)+'Service</button>'+
    '<button data-do="setup:handling" aria-pressed="'+tune+'">'+icon('settings',18)+'Handling</button></nav>'
  const tour=linked(g,v)
  const rig=tour&&data.rig!==false
  const bike=isBike(v)&&coachPlan(v)
  const label=bike?bike.type.name:rig?camperName(tour):carSpec(v).name
  const swap=tour?'<button class="bayAngle" data-do="rigView">'+(rig?'Car only':'Show caravan')+'</button>':''
  const enamel=visiblePaint(v)
  const bay='<div class="bayPreview"><span>'+esc(label+(enamel&&!rig?' · '+paintName(enamel):''))+'</span><small>Drag to rotate</small>'+
    '<canvas id="bayCar" tabindex="0" aria-label="Vehicle preview. Drag or use '+keyText('modelLeft')+' and '+keyText('modelRight')+' to rotate."></canvas>'+swap+'</div>'
  if(bike){
    const energy=bike.pedal?gauge('Drive','Pedals',''):bike.electric?gauge('Charge',Math.ceil(v.fuel),'%'):gauge('Fuel',esc(tankText(v)),'')
    const service=bike.pedal?'':bike.electric?job('charge','Full recharge','bolt'):job('fill',petrolSpec(v).mpg+' UK mpg rated','fuel')
    const readout=energy+gauge('Condition',Math.ceil(v.hp),'%')+gauge('Luggage',weight(boot).toFixed(1),' / '+bike.capacity+' kg')
    return '<div class="bayTop">'+header+'</div><div class="bayColumns"><section>'+bay+'<div class="bayReadout">'+readout+
      '</div>'+paintJob(data,job,g,v)+'</section><section class="workOrder">'+service+job('repair','Service your bike','craft')+
      job('wash','Clear mud and packed snow · Free','drop')+can+portableButton(visit.pump)+
      '</section></div><div class="bayFoot"><span>Parts come from your luggage first, then your pack.</span>'+close+'</div>'
  }
  if(tune)return benchPanel(data.tuning,v,bay,tabs,close)
  const info='<div class="bayReadout">'+gauge('Fuel · '+esc(fuelPercent(v))+'%',esc(tankText(v)),'')+gauge('Condition',Math.ceil(v.hp),'%')+
    gauge('Cargo',weight(boot).toFixed(1),' / '+luggageLimit(v)+' kg')+'</div>'
  return '<div class="bayTop">'+tabs+header+'</div><div class="bayColumns"><section>'+bay+info+paintJob(data,job,g,v)+'</section><section class="workOrder">'+
    job('fill',petrolSpec(v).mpg+' UK mpg rated','fuel')+can+job('repair','Service the car','craft')+
    portableButton(visit.pump)+
    job('rack','Adds '+luggageGain(v)+' kg of storage','pack')+
    job('tyres',v.trail?'Recover speed on asphalt':'Extra grip on dirt and snow','car')+
    job('wash','Clear mud and packed snow','drop')+
    job('tour','Two berths · stove · 124 kg','camp')+
    '<p class="note">Visit a shop to unlock its sign for your vehicles.</p>'+
    '</section></div><div class="bayFoot"><span>Parts come from the boot first, then your pack.</span>'+close+'</div>'
}
