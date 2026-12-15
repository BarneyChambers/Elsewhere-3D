import {cars} from './car-models.js'
import {esc,icon,button} from './icons.js'
import {weight} from './items.js'
import {garageVisit,estimate,coats,liveries,luggageGain,luggageLimit,tankCount} from './garage.js'

const close=button('close','Leave service','back')
const gauge=(title,amt,unit)=>'<div class="motorGauge"><small>'+title+'</small><b>'+amt+unit+'</b></div>'
function paintJob(data,job){
  const swatches=coats.map(([name,color],i)=>
    '<button data-do="coat:'+i+'" title="'+name+'" aria-label="'+name+'" aria-pressed="'+(data.finish===i)+
    '" style="--chip:#'+color.toString(16).padStart(6,'0')+'">'+(data.finish===i?icon('check',16):'')+'</button>').join('')
  const trim=liveries.map((name,i)=>'<button data-do="stripe:'+i+'" aria-pressed="'+(data.livery===i)+'">'+name+'</button>').join('')
  return '<div class="respray"><div class="paintChips">'+swatches+'</div><div class="trimChoice">'+trim+'</div>'+
    job('paint','One coat on the house','craft')+'</div>'
}
export function garagePanel(app){
  const {game:g,data}=app,visit=garageVisit(g,data.pump)
  if(!visit)return '<p>Move to a pump or stop between the islands.</p>'+close
  const {v,boot,stock}=visit
  if(data.livery===undefined)data.livery=v?.livery||0
  if(data.finish===undefined&&coats[v?.finish])data.finish=v.finish
  const job=(kind,hint,ico)=>{
    const {error,label,price}=estimate(g,visit,kind,data.finish,data.livery)
    return '<button class="bayJob" data-do="bay:'+kind+'" '+(error?'disabled':'')+'>'+icon(ico,25)+
      '<span>'+esc(label)+'<small>'+esc(price||hint)+'</small></span><b>'+esc(error||(kind==='paint'?coats[data.finish]?.[0]:'↗'))+'</b></button>'
  }
  const credit=(g.bag.coins||0)+(boot.coins||0)
  const header='<div class="bayHead">'+gauge('Pump reserve',stock.fuel>=.5?tankCount(stock.fuel):'Dry','')+
    gauge('Repairs',stock.repairs,' left')+gauge('Coins',credit,'')+'</div>'
  const can=job('can','44% of a tank · goes in your pack','fuel')
  if(!v)return header+'<div class="emptyBay">'+icon('car',56)+'<h3>Bay available</h3>'+
    '<p>Park between the pumps to refuel, make repairs or fit upgrades. On foot you can fill a can for the road.</p></div>'+
    can+'<div class="actions">'+close+'</div>'
  const bay='<div class="bayPreview"><span>'+esc(cars[v.model%4].name)+'</span><small>Drag to rotate</small>'+
    '<canvas id="bayCar" tabindex="0" aria-label="Vehicle preview. Drag or use left and right to rotate."></canvas></div>'
  const info='<div class="bayReadout">'+gauge('Fuel',Math.round(v.fuel),'%')+gauge('Condition',Math.ceil(v.hp),'%')+
    gauge('Cargo',weight(boot).toFixed(1),' / '+luggageLimit(v)+' kg')+'</div>'
  return header+'<div class="bayColumns"><section>'+bay+info+paintJob(data,job)+'</section><section class="workOrder">'+
    job('fill','From this pump','fuel')+can+job('repair','Service the car','craft')+
    job('rack','Adds '+luggageGain(v)+' kg of storage','pack')+
    job('tyres',v.trail?'Recover speed on asphalt':'Extra grip on dirt and snow','car')+
    '<p class="note">Rack adds '+luggageGain(v)+' kg of storage. All-terrain tyres trade a little road speed for grip off road. Swap fitted sets for free.</p>'+
    '</section></div><div class="bayFoot"><span>Parts come from the boot first, then your pack.</span>'+close+'</div>'
}
