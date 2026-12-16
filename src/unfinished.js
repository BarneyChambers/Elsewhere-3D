import {hash} from './geo.js'
import {items,skills} from './items.js'
import {button,esc} from './icons.js'
import {withinReach,reachRadius} from './vicinity.js'

// The entrance container carries the same place key as the decorated room.
// Its inventory stays independent of the job, including after the last take.
const work={
  meal:['Patch the seat','One of the chairs has a split cushion.','cloth','craft','The patched chair looks ready for a guest.'],
  traveller:['Mend the handle','The handle of a little blue suitcase has pulled loose.','tape','drive','Inside the handle, someone scratched a tally of ferry crossings. Thirty-one.'],
  letters:['Tie the bundles','A drift of envelopes lies under the door.','thread','stealth','The last bundle is addressed to this very house.'],
  garden:['Prop the trellis','Wind has bent a narrow rose frame against the glass.','wood','forage','With the frame upright, the scent of roses fills the room.'],
  radio:['Quiet the shelf','A loose metal foot taps against the shelf in every draught.','cloth','stealth','The tapping stops. For a moment you can hear your own breathing.'],
  medic:['Clean the tray','The old enamel tray is stained with ink.','soap','care','A blue cross appears beneath the ink.'],
  birdwatch:['Stitch the strap','A pair of empty lens cases hang by a single stitch.','thread','forage','The cases fit snugly together again.'],
  sewingRoom:['Finish the hem','A sleeve still hangs from the sewing machine.','thread','craft','Two initials emerge from the last fold of the cuff.'],
  clocks:['Set the clock','A brass clock has stopped a minute short of midnight.','scrap','craft','One clear chime, then a steady tick.','clock'],
  cards:['Bind the box','A frayed card box spills its contents when you lift it.','tape','stealth','The two jokers have hand-drawn faces. Someone knew them well.'],
  lateShow:['Splice the reel','A loose strip of home movie curls around the reel.','tape','craft','The last frame shows a waving hand.'],
  bottling:['Secure the rack','A wire loop is all that holds the bottle rack together.','wire','craft','The bottles settle with a soft clink.'],
  pieDay:['Patch the mitt','An oven mitt hangs with its thumb worn through.','cloth','cook','The repaired mitt joins its twin on the hook.'],
  departure:['Fasten the tag','A luggage tag lies beside a jumble of tickets.','thread','drive','Under the rubber stamp the destination simply reads Home.'],
  painter:['Clean the frame','The edge of a framed landscape is spattered with paint.','cloth','craft','A second horizon appears in the reflection of the glass.'],
  seedlings:['Tie the stakes','A row of delicate stems has started to lean.','thread','forage','The young leaves stand level with the windowsill.']
}

export function homeJob(g,f){
  if(f?.fitting!=='shelf'||!f.room||f.id!==f.room+'/shelf'||f.counter||g.benchmark||
    !Object.hasOwn(work,f.place)||hash(f.id+'/unfinished',g.seedInt)%3!==0)return null
  const [action,scene,cost,skill,outcome,sound='craft']=work[f.place]
  return {action,scene,cost,skill,outcome,sound,day:g.finishedShelves[f.id]}
}

export function jobPanel(g,f){
  const job=homeJob(g,f)
  if(!job)return ''
  if(job.day)return '<p class="note">Day '+job.day+' · '+esc(job.outcome)+'</p>'
  const item=items[job.cost].name
  const option=g.bag[job.cost]?button('finishHome',job.action,'craft'):'<b>'+esc(job.action)+' · Bring '+esc(item)+'</b>'
  return '<div class="setting"><div><p>'+esc(job.scene)+'</p><p class="note">Uses 1 × '+esc(item)+
    ' · '+esc(skills[job.skill])+' practice · Eases stress</p></div>'+option+'</div>'
}

export function finishHome(g,f){
  const job=homeJob(g,f)
  if(!job||job.day||!Object.hasOwn(g.cache,f.id)||!withinReach(g,f))return false
  // A stale search panel cannot spend supplies in another room or floor.
  const room=g.space.room(g.p,g.y)
  if(!g.space.nearby(g.p,'containers',reachRadius,room).includes(f))return false
  if(!g.give(job.cost,-1)){g.message('Bring '+items[job.cost].name);return false}
  g.finishedShelves[f.id]=g.day
  g.wellbeing.stress=Math.max(0,g.wellbeing.stress-18)
  g.mood=Math.min(100,g.mood+8)
  g.train(job.skill,6)
  g.log((f.name||g.town)+' · '+job.outcome)
  g.message(job.action+' · '+skills[job.skill]+' practice')
  g.sound(job.sound,f.p)
  return true
}
