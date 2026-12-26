// The shelter roll in The last round accounts for the night shift. These
// are the people bringing in the next shift's supplies. Each can be met
// on the road or talked through the crossing from a single listening post.
export const carts=[
  {name:'Nell',load:'Water cart',
    lamp:'Nell saw the amber light. There’s drinking water on the stove now.',
    radio:'Nell turned where you told her. Two full churns made it through.',
    reply:'“Tell the night shift to keep their mugs. There’s enough for seconds.”'},
  {name:'Lev',load:'Blanket cart',
    lamp:'Lev hung a white blanket on the first rail he could see from the light.',
    radio:'Lev counted back the turns. A bundle of dry blankets came in on his shoulders.',
    reply:'“Somebody’s already asleep under the good quilt. I’ll let them keep it.”'},
  {name:'Kit',load:'Field kitchen',
    lamp:'Kit found the turn by lamplight. The kitchen wheels rattled in over the sill.',
    radio:'Kit answered with a tap on a tin. The kitchen is in and the kettle is on.',
    reply:'“Two places left at the table. I’ve put your names on them.”'}
]

export const lightVoices={
  hiker:{
    gift:'The guide knows a shortcut · 12 extra seconds before a call.',
    lamp:'I’ll watch for the cart. Crouch at the turn and set the marker where the driver can see it.',
    radio:'I’ll read the map over your shoulder. Face {bearing} so we can pick up {driver}.',
    waiting:'I’ll hold this spot in the book. Ask me to follow when you’re ready for {driver}.',
    next:['One tick by Nell’s name. Lev has the heavier load. Shall we mark a turn for him?',
      'Two in. I can hear Kit’s stove coming loose on the cobbles. Let’s get that kitchen home.'],
    lamps:'I always brought up the rear. Today I got to walk in first and see every face come through.',
    radioHome:'Three names, three answers. For once I can close the book and sit down.',
    mixed:'You gave them the turns I couldn’t see. Every name in the walk book has a tick beside it.'
  },
  fisherman:{
    gift:'The harbour hand keeps radio noise down · 28 m instead of 46 m.',
    lamp:'Point the lamp into the open, like a light at the end of a pier. Crouch to set it down.',
    radio:'Turn to {bearing}. I can pull {driver} out of the static if you hold the aerial steady.',
    waiting:'I’ll mind this berth. Call me back before you bring {driver} in.',
    next:['Nell filled the kettle. Now we need the blankets. Lev keeps them under sailcloth.',
      'Lev’s load came in bone dry. Kit has the kitchen. We’ll have a proper breakfast yet.'],
    lamps:'You could steer by those lights from half a mile out. I used to leave one burning for the late boat.',
    radioHome:'I stayed on the line after Kit signed off. The cook left the set open so we could hear the cups clinking.',
    mixed:'A little light, a little talk. That’s how my father used to bring me in on foggy nights.'
  },
  'female-mechanic':{
    gift:'The mechanic tunes the receiver · 3 seconds faster on each bearing.',
    lamp:'The lamp has a magnetic foot. Crouch at the turn and face a patch of clear ground.',
    radio:'I’ve fixed the loose contact. Aim the aerial at {bearing} and hold it there for {driver}.',
    waiting:'I’ll stay here and check the leads. Tell me when we’re going after {driver}.',
    next:['Nell’s cart still pulls to the left. Lev has rubber tyres and a full load of blankets.',
      'That’s Lev through. Only Kit left. I welded that kitchen axle myself. It’ll hold.'],
    lamps:'I used to mark breakdowns with those lamps. It feels good to set them out for a road that’s open.',
    radioHome:'I heard that axle squeak on the last call. Kit can have breakfast first. Then I’m getting the grease gun.',
    mixed:'Light at the turns, a voice when the road drops out of sight. I’d have taken that shift any day.'
  }
}

export const bearings=['N','NE','E','SE','S','SW','W','NW']
export const lightRules={radius:6,angle:26,window:38,seconds:10}
export const windowSeconds=a=>lightRules.window+(a.outfit==='hiker'?12:0)+(a.round.ending==='relief'?10:0)
export const lockSeconds=a=>lightRules.seconds-(a.outfit==='female-mechanic'?3:0)-(a.round.ending==='radio'?2:0)
export const radioNoise=a=>a.outfit==='fisherman'?28:46
export const shelterAid=(g,a)=>a.joined&&a.health<=0&&a.round?.ending&&!g.bag.bandage&&
  a.shared!==g.day&&!g.dead&&g.health>0&&!g.flight&&!g.pilot&&!g.helm&&!g.passenger

// The completed receipts are the only record of the result. Losing a
// lamp later, or packing it away, cannot re-open a completed crossing.
const endings={
  lamps:{title:'The amber road',supply:'markerLamp',skill:'stealth',training:'Stealth'},
  radioHome:{title:'The breakfast hour',supply:'lantern',skill:'craft',training:'Crafting'},
  mixed:{title:'A light and a voice',supply:'parts',skill:'forage',training:'Foraging'}
}
export const firstLight={unlock:'lastRound',carts,rules:lightRules,voices:lightVoices,endings}
export function firstLightEnding(a){
  const stops=a.firstLight?.stops
  if(stops?.length!==carts.length)return null
  const lit=stops.filter(s=>s.route==='lamp').length
  const key=lit===0?'radioHome':lit===stops.length?'lamps':'mixed'
  return {...endings[key],words:lightVoices[a.outfit][key]}
}

// Histories are optional for older saves. Check the join with the preceding
// chapter and bound the number of jobs, timers and coordinate pairs before
// these fields can be used as goals, map pins or daily entitlements.
export function validFirstLight(a,{record,point,integer,text}){
  const f=a.firstLight
  if(f===undefined)return true
  const fields=(v,keys)=>record(v)&&Object.keys(v).every(k=>keys.includes(k))
  const site=(s,index)=>s.cart===index&&point(s.p)&&Number.isFinite(s.y)&&text(s.name)&&s.name.length<=256&&
    (s.route==='radio'||s.route==='lamp')&&integer(s.bearing,0,7)
  if(!a.round?.ending||!fields(f,['stops','job'])||!Array.isArray(f.stops)||f.stops.length>carts.length)return false
  for(const [i,s] of f.stops.entries())if(!fields(s,['p','y','name','route','bearing','cart','day','late'])||
    !site(s,i)||!integer(s.day,1)||typeof s.late!=='boolean')return false
  if(f.job===undefined)return f.stops.length>0
  const j=f.job
  return f.stops.length<carts.length&&fields(j,['p','y','name','route','bearing','cart','remaining','lock'])&&site(j,f.stops.length)&&
    Number.isFinite(j.remaining)&&j.remaining>=0&&j.remaining<=windowSeconds(a)&&
    Number.isFinite(j.lock)&&j.lock>=0&&j.lock<lockSeconds(a)
}
