import {phrase} from './message-format.js'
import {helpTopics,topicBody} from './player-help.js'
import {items} from './items.js'
import {MAX_INFECTED} from './horde.js'
import {bindings} from './key-bindings.js'
import {controlGroups} from './control-actions.js'
import {actionDetails} from './control-guide.js'
import {ruleTerms} from './world-rules.js'
import {esc} from './icons.js'

// The mode picker, settings, in-game reference and offline wiki all read
// the same names. Device settings and per-survivor rules stay separate.
export const modes={
  survival:['Survival','Scavenge a random settlement. Restore the radio relay and build a home.','camp'],
  horde:['Horde',phrase('mode.horde','Defeat every infected to win the round (up to {limit}). If the horde can’t reach you, you’ll start on a dry street.',{limit:MAX_INFECTED}),'skull'],
  explore:['Exploration','Walk or drive through a generated world without infected or lethal needs.','compass']
}

export function settingTerms(keys=bindings){
  const terms={}
  function add(section,entries){
    for(const [id,name,note] of entries)terms[id]={name,section,note}
  }
  add('Readability',[
    ['textScale','Menu text size','Enlarge menus independently of the world and in-game readouts.'],
    ['hudScale','HUD size','Resize prompts, the action bar, meters and other readouts.'],
    ['highContrast','High contrast','Give menus, key labels and warnings stronger outlines and darker backgrounds.']
  ])
  add('Graphics and controls',[
    ['keyboard','Keyboard controls','Change keys, add a second shortcut or reset individual actions.'],
    ['layout','Keyboard labels','Match the keycaps on US, UK, French AZERTY or German QWERTZ keyboards.'],
    ['quality','Graphics','Use Performance for less detail, Balanced for a middle setting or High for the most detail.'],
    ['adaptive','Adaptive resolution','Let the game reduce scene resolution when frames are taking longer to draw.'],
    ['adaptiveEffects','Adaptive effects','With adaptive resolution on, temporarily reduce reflections, shadows and distant detail if the smallest image is still slow. Restore them as performance recovers.'],
    ['fov','Field of view','Change how much of the world fits into the view.'],
    ['brightness','Brightness','Adjust the brightness of the scene.'],
    ['sensitivity','Mouse sensitivity','Change how far the camera turns when the mouse moves.'],
    ['captureMouse','Capture mouse','Turn this off to drag to look around. Arrow keys work with either choice.'],
    ['flightMouse','Aircraft controls','Choose the pitch direction or keep the mouse for looking around.'],
    ['motionMode','Camera movement','Reduce camera bob, shake and speed zoom, or match the system preference.'],
    ['flashMode','Flash effects','Reduce sudden flashes or follow the camera movement setting.'],
    ['impactMode','Incoming hits','Show where a blow came from and what it cost. Review the last hit for 45 seconds in Journal → Condition. Sound direction also sets hit bearings.'],
    ['blood','Blood effects','Control visible blood effects.'],
    ['hints','Show controls','Show action and shortcut hints during play.'],
    ['fps','Performance display','Show frames per second, resolution, graphics quality and active infected.'],
    ['fadeControls','Fade idle controls','Fade shortcuts after a period without activity.'],
    ['minimap','Minimap','Show a north-up map of the immediate area.']
  ])
  add('Hold and toggle controls',[
    ['shortcutMode','Shift shortcuts','Use the shortcut list without holding Shift. You can dedicate one Shift key to the list or turn the list off. The other Shift still works for movement and steady aim.'],
    ['aimMode','Aim with '+keys.label('aim',0,true)+' or right mouse','Pick tap or hold, toggle shoulder aim, toggle first person or hold for shoulder aim.'],
    ['aimTiming','Tap duration for tap or hold','Set the longest press that counts as a tap in tap or hold mode.'],
    ['guardMode','Guard','Choose how to raise and lower your guard with hands or a blade.'],
    ['dodgeTiming','Double-tap dodge','Adjust the time between movement presses or use only the dedicated dodge.'],
    ['dodgeMode','Dodge direction','Choose a direction after pressing Dodge, or reuse your last movement. Holding a direction still works immediately.'],
    ['dockMode','Boarding and departures','In solo Explore, press once, select and confirm on separate presses or hold to use a marked berth or departure board.'],
    ['dockTiming','Boarding hold duration','Choose how long to hold Interact before boarding or opening departures in assisted hold mode.'],
    ['helmMode','Boat controls','Toggle ahead, harbour speed, brake and rear view at the helm. Match your movement settings or toggle all four. Steering and astern stay held.'],
    ['toggleForward','Toggle forward or accelerator','Press to move and press again to stop applying power. A vehicle can still coast.'],
    ['toggleSprint','Toggle sprint','Press to start or stop sprinting instead of holding the key. Stamina still limits a sprint.'],
    ['toggleWalk','Toggle slow walk or creep','Press to switch between slow and normal walking or driving.'],
    ['toggleBreath','Toggle steady aim','Press to steady your aim until released or your breath runs out.'],
    ['toggleBrake','Toggle handbrake','Press to engage or release the handbrake. Accelerating also releases it.'],
    ['toggleRear','Toggle rear view','Press to look back while driving and press again to return.']
  ])
  add('Sound',[
    ['volume','Master volume','Adjust the overall sound level.'],
    ['music','Ambient score','Switch the ambient score on or off.'],
    ['mute','Mute sound','Silence the game. Sound captions can stay on.'],
    ['captionMode','Sound captions','Show warnings only or add action sounds.'],
    ['captionDirection','Sound direction','Choose directions relative to the camera, compass directions or no direction.'],
    ['effects','Action and voices','Set the volume of action sounds and voices.'],
    ['ambience','Weather and wildlife','Set the volume of outdoor and animal sounds.'],
    ['interface','Menus and inventory','Set the volume of menu and inventory sounds.'],
    ['score','Music level','Set music volume separately from other sounds.']
  ])
  return terms
}

export function playGlossary(settings={},keys=bindings){
  const rows=[]
  const add=(kind,id,name,section,note,shortcut='')=>rows.push({kind,id,name,section,note,shortcut})
  for(const [id,[name,note]] of Object.entries(modes))add('Mode',id,name,'New game',note)
  for(const [id,{name,section,note}] of Object.entries(settingTerms(keys)))add('Setting',id,name,section,note)
  for(const [id,name,note] of ruleTerms)add('Setting','world-'+id,name,'Survival settings',note)
  const notes=actionDetails(settings)
  for(const {title,actions} of controlGroups)for(const {id,name} of actions){
    const shortcuts=keys.map.get(id).map((_,slot)=>keys.label(id,slot,true))
    add('Action',id,name,title,notes[id]||'',shortcuts.join(' or '))
  }
  for(const [id,item] of Object.entries(items)){
    const note=(item.note?item.note+' ':'')+item.weight+' kg'
    add('Item',id,item.name,item.group,note)
  }
  return rows
}

// Keep interactive help out of the wiki's action/setting catalogue. Render
// the shared instructions only when their result page is visible.
const topics=helpTopics.map(topic=>({
  kind:'Help',id:topic.id,topic,
  name:topic.id==='launch'?'Start, save or continue an offline game':topic.title
}))
const aliases={
  Help:{
    launch:['save and quit','saved games','saved game','continue','how to save','saving'],
    backup:['save','save game','export','export save','export latest save','backup'],
    restore:['load','load file','load game','load save','save file','import','import save','import survivor',
      'open as a copy','explore world only','restore save','save','save game'],
    missing:['missing save','lost save','save'],
    loot:['loot','loot tables','drop tables','droptables','search chances','pocket odds','chef outfit','uniform','where to look','who carries this'],
    fitting:['3d','try on','preview clothes','wear set','full set','equipment preview','compare outfits'],
    sewing:['sew','sewing','sewing machine','dye','dye or print','unpick','fabric','tailoring','printing clothes'],
    shopping:['shopping list','shop route','night kit','track shortages','supply run','take needed','shop prices'],
    preserving:['mixed dates','food expiry','spoilage','freshness','cooking','preserve','use first','food storage'],
    problems:['progress not saved','retry save','leave without saving']
  },
  Action:{pack:['inventory'],quickPack:['inventory'],sprint:['run','running']}
}

const fold=text=>text.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().trim()
export function searchGlossary(rows,query,kind=''){
  const q=fold(query).replace(/\s+/g,' '),parts=q.split(' ')
  const results=[]
  for(const entry of [...rows,...topics]){
    if(kind&&entry.kind!==kind)continue
    const name=fold(entry.name)
    const text=fold([name,entry.kind,entry.section,entry.note,entry.shortcut].join(' '))
    const alias=aliases[entry.kind]?.[entry.id]?.includes(q)
    if(!alias&&!parts.every(part=>text.includes(part)))continue
    const priority=name===q||alias?0:name.startsWith(q)?1:name.includes(q)?2:3
    // Prefer a full word, then the shortest completion of a partial
    // prefix. Leave the empty browser and description hits alphabetical.
    const completion=q&&priority===1&&!name.startsWith(q+' ')?name.length:0
    results.push({entry,priority,name,completion})
  }
  return results.sort((a,b)=>a.priority-b.priority||a.completion-b.completion||a.name.localeCompare(b.name,'en')).map(r=>r.entry)
}

export function glossaryPanel(){
  return '<details class="dataGuide fieldGlossary" id="fieldGlossary"><summary>Actions, items, settings and game modes</summary>'+
    '<div class="termQuery"><label>Find a term<input id="termSearch" type="search" placeholder="Try field glasses or sprint"></label>'+
    '<label>Show<select id="termKind"><option value="">All</option><option>Action</option><option>Item</option><option>Setting</option><option>Mode</option><option>Help</option></select></label></div>'+
    '<p id="termCount" class="note" role="status" aria-atomic="true"></p><ul id="termList"></ul>'+
    '<button type="button" class="button" id="moreTerms">Show more</button></details>'
}

export function termHTML(row){
  if(row.kind==='Help')return '<li tabindex="-1"><details class="termHelp"><summary>'+esc(row.name)+'</summary>'+
    topicBody(row.topic)+'</details></li>'
  return '<li tabindex="-1"><div><strong>'+esc(row.name)+'</strong> <span>'+esc(row.kind)+' · '+esc(row.section)+'</span></div>'+
    (row.shortcut?'<kbd>'+esc(row.shortcut)+'</kbd>':'')+(row.note?'<p>'+esc(row.note)+'</p>':'')+'</li>'
}

// Do not insert hundreds of inventory descriptions on every guide visit.
export function bindGlossary(host,settings){
  const panel=host.querySelector('#fieldGlossary')
  if(!panel)return
  const q=panel.querySelector('#termSearch'),kind=panel.querySelector('#termKind')
  const list=panel.querySelector('#termList'),status=panel.querySelector('#termCount'),more=panel.querySelector('#moreTerms')
  let rows,results,shown
  function page(){
    const batch=results.slice(shown,shown+12)
    list.insertAdjacentHTML('beforeend',batch.map(termHTML).join(''))
    if(shown&&batch.length)list.children[shown].focus()
    shown+=batch.length
    more.hidden=shown>=results.length
    status.textContent=results.length?phrase('guide.found','Showing {shown} of {total}',{shown,total:results.length}):'No matches. Try another term or choose All.'
  }
  function refresh(){
    rows??=playGlossary(settings)
    results=searchGlossary(rows,q.value,kind.value)
    shown=0
    list.replaceChildren()
    page()
  }
  panel.ontoggle=()=>{if(panel.open&&!rows)refresh()}
  more.onclick=page
  q.oninput=kind.onchange=refresh
}
