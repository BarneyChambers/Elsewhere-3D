import {keyText} from './control-labels.js'
import {button,esc,icon} from './icons.js'
import {domestic,species} from './habitats.js'
import {speciesOrder} from './observations.js'
import {printPlate,trackGuide} from './wild-sign-guide.js'
import {validPrint} from './finds.js'
import {dist,readableDistance,pad2} from './geo.js'

const selections=new WeakMap()
const pages={
  'hooded-crow':['Roadside','Look for grey backs along the kerb in daylight. One shout and the whole flock lifts off the tarmac.'],
  'mountain-hare':['Grass & scrub','Watch the grass for a pair of black ear tips. Wait for a hop before you try to follow.'],
  'red-fox':['Woodland & gardens','The white tip of a tail often gives it away. Check the long grass between garden fences.'],
  'roe-deer':['Forest clearings','Pairs graze beneath the trees. Stop well back and watch for the second head to rise.'],
  reindeer:['Northern uplands','Small herds move through the cold high country. Look for pale necks under a spread of antlers.'],
  moose:['Taiga & marsh','Look for a large, dark shape in the pines or the wetlands. Give those broad antlers room.'],
  sheep:['Fields & meadows','A black face among cream backs. Approach in a crouch with greens or a spare apple.'],
  pig:['Farmyards','The snout goes first. Look where the soil is bare and bring an apple or a carrot.'],
  'dairy-cow':['Fields & meadows','Follow the black and white patches. Take a snack for the cow and an empty bottle for the milk.'],
  bat:['After dark','At night, watch the pools of light beneath street lamps. Use a wider view to catch them in a turn.']
}
const portrait=i=>`<i class="wildArt" style="background-position:${i%4*100/3}% ${Math.floor(i/4)*50}%"></i>`
export function wildlifePanel(app,g){
  const entries=g.sightings||{}
  const recent=speciesOrder.filter(key=>entries[key]).sort((a,b)=>entries[b].day-entries[a].day||entries[b].time.localeCompare(entries[a].time))
  if(speciesOrder.includes(app.selected))selections.set(g,app.selected)
  const selected=selections.get(g)||recent[0]||speciesOrder[0]
  const record=entries[selected],i=speciesOrder.indexOf(selected)
  const [where,desc]=pages[selected]
  const care=domestic(selected)?' Press '+keyText('use')+' again to share water. Feed here on either of the next two days for extra '+
    ({sheep:'thread.',pig:'mushrooms.','dairy-cow':'milk. Bring two empty bottles.'})[selected]:''
  const print=g.prints?.findLast(p=>p.subject===selected&&validPrint(p.jpeg))
  const thumbnails=speciesOrder.map((key,i)=>{
    const e=entries[key]
    return `<button class="specimen ${e?'seen':''}" data-do="select:${key}" aria-pressed="${key===selected}">
      ${portrait(i)}<span>${species[key].label}</span>${e?'<b>'+icon(e.photo?'camera':'check',16)+'</b>':''}</button>`
  }).join('')
  const photo=print?`<button class="wildPrint" data-do="group:Album" aria-label="See print in album"><img alt="${species[selected].label}" src="${print.jpeg}"></button>`:''
  const detail=record?`<div class="wildNote">${photo}<div><small>Last seen &nbsp; / &nbsp; Day ${pad2(record.day)} · ${esc(record.time)}</small>
      <strong>${esc(record.where)}</strong><span>${esc(record.activity)} · ${record.range} m away</span></div>
      ${button('wildMap:'+selected,'Map · '+readableDistance(dist(g.p,record.p)),'map')}</div>`:
    '<div class="wildNote"><div><small>Field notes</small><strong>No sightings yet</strong><span>Your first sighting improves mood and foraging.</span></div></div>'
  return `<div class="naturalist">
    <section class="plate"><div>${portrait(i)}</div><small>Plate ${pad2(i+1)} &nbsp; / &nbsp; ${where}</small><h3>${species[selected].label}</h3><p>${desc}${care}</p>${g.mode==='horde'?'':printPlate(selected)}</section>
    <div class="speciesList"><div class="speciesCards">${thumbnails}</div>${detail}
    <div class="wildHelp"><div>${portrait(10)}<p><b>${g.bag.binoculars||g.bag.keeper?keyText('glasses'):'Find field glasses'}</b>Centre a species and press ${keyText('mark')} to log it.</p></div>
    <div>${portrait(11)}<p><b>${g.bag.camera?keyText('photo')+' · Keep print':'Find a rangefinder'}</b>Open Photo mode through the glasses to keep this view.</p></div></div>${trackGuide(g)}</div>
  </div>`
}
