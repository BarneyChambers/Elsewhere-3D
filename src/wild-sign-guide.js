import {button,esc,icon} from './icons.js'
import {cap,keyName,keyText} from './control-labels.js'
import {bindings} from './key-bindings.js'
import {relativePlace} from './map-bearing.js'
import {phrase} from './message-format.js'
import {items} from './items.js'
import {dist2,facing,tileAt} from './geo.js'
import {fishingStock} from './fieldwork.js'
import {browse,patchView,wildPicks,patchOffer,patchReach,visibleSign,minutesToFlood} from './wild-signs.js'
import {animalPrints,printShape} from './wild-sign-tracks.js'
import {species} from './habitats.js'
import {gatheringHere,pickName} from './gather-walk.js'

export const pickLabel=goods=>Object.entries(goods).map(([id,n])=>items[id].name+' × '+n).join(' + ')

function catchNote(g){
  if(!g.nearWater())return ''
  if(g.serverReplica)return 'Cast here with a line and bait.'
  const fish=fishingStock(g,g.space.get(g.p).fieldwork)
  if(!fish.available)return 'Fished out · next fish in '+fish.next+' min.'
  return 'Cast here with a line and bait · '+fish.available+' fish left.'
}

export function gatherGuide(g){
  const near=patchView(g,g.dark&&!g.torch?6:24),seen=new Set(),rows=[]
  for(const f of near){
    if(seen.has(f.crop)||!visibleSign(g,f))continue
    const pick=wildPicks[f.crop],close=dist2(g.p,f.p)<=patchReach**2,reason=patchOffer(g,f)
    const where=relativePlace(g.p,f.p),water={sea:'Salt water',lake:'Lakeside',river:'Riverbank'}[f.bank]
    const minutes=f.bank?minutesToFlood(g,f.p,60):Infinity
    const risk=Number.isFinite(minutes)?phrase('wild.tide','Water reaches this patch in {n} min.',{n:minutes}):''
    const context=close?reason||f.bank&&catchNote(g):tileAt(g.p)!==f.key?'Next square':''
    const action=reason?'':button('trade:'+f.command,'Gather '+pick.name.toLowerCase()+' · 10 min','tree')
    rows.push('<div class="wildPick">'+icon(f.bank?'drop':'tree',21)+'<div><b>'+esc(pick.name)+'</b> · '+
      esc(where)+'<small>'+esc(pickLabel(pick.goods))+(water?' · '+esc(water):'')+'</small>'+
      (context||risk?'<span>'+esc([risk,context].filter(Boolean).join(' '))+'</span>':'')+'</div>'+action+'</div>')
    seen.add(f.crop)
    if(rows.length===3)break
  }
  const title=rows.length?esc(near[0].season)+' · Wild patches':'Wild patches'
  const tip=phrase('wild.seek','Crouch with {key} to read tracks. Move within 2.6 m of a patch to gather.',{key:keyName('crouch')})
  return '<article class="gatherGuide"><small>'+title+'</small>'+rows.join('')+'<p>'+esc(tip)+'</p></article>'
}

// The dark heel and paired tips in these drawings face the same way as
// the prints on the ground. The captions also work without colour.
const silhouettes=[
  '',
  '<path d="M13 3C10 7 2 17 5 23c1 3 7 4 8 1 2-7 2-16 0-21m6 0c3 4 11 14 8 20-1 3-7 4-8 1-2-7-2-16 0-21"/><circle cx="8" cy="30" r="2.5"/><circle cx="24" cy="30" r="2.5"/>',
  '<ellipse cx="16" cy="24" rx="9" ry="7"/><ellipse cx="5" cy="14" rx="3.4" ry="5"/><ellipse cx="12" cy="8" rx="3.4" ry="5"/><ellipse cx="20" cy="8" rx="3.4" ry="5"/><ellipse cx="27" cy="14" rx="3.4" ry="5"/>',
  '<ellipse cx="8" cy="10" rx="4" ry="9" transform="rotate(10 8 10)"/><ellipse cx="24" cy="10" rx="4" ry="9" transform="rotate(-10 24 10)"/><ellipse cx="13" cy="24" rx="3" ry="4"/><ellipse cx="19" cy="29" rx="3" ry="4"/>'
]
const captions=['','Split hoof · Follow the narrow tips.','Paw · Four toes lead a broad pad.','Bounds · The long hind prints land in front.']
function illustration(shape){
  return '<svg viewBox="0 0 32 36" width="32" height="36" aria-hidden="true" fill="currentColor">'+silhouettes[shape]+'</svg>'
}
export function printPlate(kind){
  const shape=printShape(kind)
  return shape?'<aside class="printPlate">'+illustration(shape)+'<span>'+esc(captions[shape])+'</span></aside>':''
}

function ahead(g,f,axis){
  const x=f.p[0]-g.p[0],z=f.p[1]-g.p[1]
  return x*x+z*z<1.65**2||x*axis[0]+z*axis[1]>.36*Math.hypot(x,z)
}

function printNear(g,radius,axis){
  let found,score=radius*radius
  for(const f of animalPrints(g)){
    if(f.fresh<.12)continue
    const d=dist2(f.p,g.p)+.35*(1-f.fresh)
    if(d>=score||!ahead(g,f,axis))continue
    score=d;found=f
  }
  return found&&visibleSign(g,found)?found:null
}

const bearings=['north','north east','east','south east','south','south west','west','north west']
function printReading(f){
  return phrase('wild.read','{age} {animal} prints · {gait} {heading}',{
    age:f.fresh>.58?'Fresh':'Fading',animal:species[f.kind].label.toLowerCase(),
    gait:f.running?'Fled':'Moving',heading:bearings[Math.round(f.angle*4/Math.PI)&7]})
}

function lookDown(g){
  const axis=facing(g.camYaw),crouched=g.crouch
  const pick=crouched&&gatheringHere(g)
  if(pick)return esc(pickName(pick))+' · '+cap('journal')+' → Trades'
  const track=printNear(g,crouched?5.5:2.8,axis)
  const range=crouched?g.dark&&!g.torch?5:14:3.5
  const site=patchView(g,range).find(f=>ahead(g,f,axis)&&visibleSign(g,f))
  if(!track&&!site)return ''
  if(!crouched)return cap('crouch')+(track?' Read tracks':' Inspect wild patch')
  if(site&&dist2(g.p,site.p)<=patchReach**2){
    const reason=patchOffer(g,site)
    return esc(wildPicks[site.crop].name)+' · '+(reason?esc(reason):cap('journal')+' → Trades')
  }
  if(track)return illustration(track.shape)+esc(printReading(track))
  return esc(wildPicks[site.crop].name)+' · '+esc(relativePlace(g.p,site.p))
}

// A feeding animal can give away a nearby plant. Require a sight line
// to both. This never records a sighting or exposes an actor's target.
export function browseNote(g,seen){
  const a=seen?.a,crops=browse[a?.kind]
  if(!g.glasses||!crops||seen.d>27||a.down||a.alert||a.air||a.speed>.12||
    a.action!==species[a.kind].feed||g.dark&&!g.torch&&seen.d>6)return ''
  for(const f of patchView(g)){
    if(!crops.includes(f.crop)||dist2(f.p,a.p)>(a.radius+1.1)**2||!visibleSign(g,f))continue
    const text=phrase('wild.beside','Beside {plant}',{plant:wildPicks[f.crop].name.toLowerCase()})
    return '<small class="glassBrowse">'+esc(text)+'</small>'
  }
  return ''
}

const readings=new WeakMap()
export function groundReading(g,hints){
  if(g.mode==='horde'||g.benchmark||!g.crouch&&!hints||g.flight||g.driving||g.helm||g.pilot||
    g.passenger||g.board||g.seat||g.air||g.swimming||g.room||g.support||g.dead||g.evading||
    g.sprint||g.focus||g.glasses||g.damage>0||g.attack||g.placement||g.photo||g.speed>3.5)return ''
  // Re-evaluate the short sight lines at most a few times each second.
  // The actual menu and the server always run their own live checks.
  const last=readings.get(g)
  if(last&&last.keys===bindings.map&&last.layout===bindings.layout&&
    last.crouch===g.crouch&&last.picks===g.tradeskills&&last.stake===g.routePlan?.pick&&g.time>=last.t&&g.time-last.t<.14&&
    Math.abs(g.clock-last.clock)<1&&Math.abs(last.yaw-g.camYaw)<.2&&dist2(last.p,g.p)<.35**2)return last.html
  const note=lookDown(g),html=note?'<div class="action wildReading">'+note+'</div>':''
  readings.set(g,{html,keys:bindings.map,layout:bindings.layout,picks:g.tradeskills,crouch:g.crouch,stake:g.routePlan?.pick,
    clock:g.clock,t:g.time,p:g.p.slice(),yaw:g.camYaw})
  return html
}

export function trackGuide(g){
  if(g.mode==='horde')return ''
  return '<div class="trackGuide"><p><b>Read the ground</b> Crouch with '+keyText('crouch')+
    ' near prints or wild plants. Rain washes tracks away. Look for bait under reeds or tangled seaweed.</p>'+
    button('group:Trades','Gather supplies','tree')+'</div>'
}
