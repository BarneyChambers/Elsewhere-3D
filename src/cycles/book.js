import {motorbikes,bicycles,bikeType} from './catalogue.js'
import {luggageName} from './access.js'
import {button,icon,esc} from '../icons.js'
import {dist,readableDistance} from '../geo.js'

const make=list=>list.map((m,i)=>({...m,number:i,find:(m.name+' '+m.key+' '+m.group+' '+m.kind+' '+m.unit+' '+String(i+1).padStart(3,'0')).toLowerCase()}))
export const guides={motorbike:make(motorbikes),bicycle:make(bicycles)}
export const sections={car:'Cars',motorbike:'Motorbikes',bicycle:'Bicycles'}
export const groups=kind=>[...new Set(guides[kind].map(m=>m.group))]
export function sectionControls(kind){
  return '<div class="bookKeys modelKinds">'+Object.entries(sections).map(([id,label])=>
    '<button data-do="motors:kind/'+id+'" aria-pressed="'+(id===kind)+'">'+icon(id,18)+label+'</button>').join('')+'</div>'
}
export function drivetrain(p){
  if(p.pedal)return p.fixed?'Fixed gear':p.gears===1?'Single speed':p.gears+' speed'
  if(p.sidecar)return 'Sidecar · 2 seats'
  return p.electric?'Electric':({four:'Inline four',vee:'V-twin',flat:'Flat twin',twin:'Parallel twin',single:'Single',swing:'Automatic'})[p.unit]||'Motor'
}
export function nearBike(g,kind){
  let nearest,range=Infinity
  for(const v of Object.values(g.vehicles)){
    if(!v.hp||v.id===g.driving||v.rolling||kind==='motorbike'&&!v.fuel)continue
    if(bikeType(v)?.kind!==kind)continue
    const d=dist(g.p,v.p)
    if(d<range){nearest=v;range=d}
  }
  return nearest
}
export function bikeNote(g,p,known){
  const text=p.pedal?'W pedal · Shift sprint · Q bell · Space brake · E dismount':
    'W throttle · S brake · Hold S to push back · V rider view · E dismount'
  const nearest=nearBike(g,p.type.kind)
  const pin=nearest?button('motors:nearest','Nearest '+p.type.kind+' · '+readableDistance(dist(g.p,nearest.p)),'pin'):''
  const place=pin|| (g.mode==='explore'?'':'<span>Look for bikes along town streets.</span>')
  const personal=known?button('motors:view','My bike',p.type.kind):''
  return '<div class="rangeNote"><span>'+esc([p.era,p.design.name,p.owner.name,p.kit.wheel+' wheels',p.kit.bars+' bars',p.kit.tyres+' tyres',luggageName(p)].join(' · '))+
    '<br>'+text+(p.sidecar?'':' · Shift E park upright · E pick up & ride')+'</span>'+personal+'</div><div class="rangeNote">'+place+'</div>'
}
