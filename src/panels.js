import {depositPanel} from './deposit-panel.js'
import {showcaseSeed} from './world-depth/start.js'
import {firstPortion,packAt} from './food/freshness.js'
import {equipmentComparison} from './equipment-comparison.js'
import {groundName} from './stock/loose.js'
import {defaultCombatKit} from './field-kit.js'
import {departureProblem,separation} from './reunion.js'
import {passengerPanel,departureLabels} from './passenger/panel.js'
import {journeyCheck} from './passenger/check.js'
import {soundingsChart} from '../Elsewhere/app/soundings.js'
import {helpPanel} from './player-help.js'
import {trailSurvey} from './letterbox/book.js'
import {footingPanel} from './shore/panel.js'
import {phrase} from './message-format.js'
import {displayScales,effectStatus,qualityNames} from './display-options.js'
import {controlGuide,bindControlSearch} from './control-guide.js'
import {bindShortcutPractice,practiceMarkup} from './shortcut-practice.js'
import {cap,keyName,keyText} from './control-labels.js'
import {preparePanel,watchOverflow} from './panel-focus.js'
import {incomingSpace,slotLimit,usedSlots} from './packing.js'
import {wrenchGain} from './skills.js'
import {symptoms} from './runtime.js'
import {sceneTools,bindSceneTools} from './scene-tools.js'
import {metroMap} from './underworld-map.js'
import {coachPlan} from './coach/plan.js'
import {isBike} from './cycles/catalogue.js'
import {bindFieldNotes,fieldLog} from './field-log.js'
import {campPanel,hasCamp} from './camp/panel.js'
import {postPanel} from './relief/panel.js'
import {parcelOffice} from './parcel-label.js'
import {herdPanel} from './husbandry.js'
import {garmentPanel} from './garment-care.js'
import {closetPanel} from './wardrobe/closet.js'
import {tradePanel} from './trade-school.js'
import {trailPanel,bindTrailEditor} from './trail-library.js'
import {expeditionPanel} from './expedition.js'
import {rulesPanel} from './world-rules.js'
import {galleryHTML,savedTrip,revealFormation} from './postcards.js'
import {lobby,roomPause,leaveWorldPrompt} from './coop-menu.js'
import {wildlifePanel} from './wildlife-panel.js'
import {occupationGuide} from './infected-guide.js'
import {conditionPanel,practicePanel,skillPanel} from './wellbeing-panel.js'
import {impactReview} from './impact-review.js'
import {outlookPanel} from './outlook/panel.js'
import {pocketOdds} from './stock/pocket-guide.js'
import {jobPanel} from './unfinished.js'
import {pressReading} from './household/reading.js'
import {bakeReading} from './bakery/panel.js'
import {wardrobeNote} from './household/comparison.js'
import {swapButton} from './household/swap.js'
import {fieldRows} from '../Elsewhere/app/field-survey.js'
import {fishingStock} from './fieldwork.js'
import {range as carRange} from './range.js'
import {gearStrip,wreckStrip,conditionTag} from './motor-dash.js'
import {roadPanel,roadReturnButton,spentSpare} from './road-recovery-panel.js'
import {rescueTools} from './road-rescue-panel.js'
import {fridgeStatus,needsBattery,freshnessHours} from './household.js'
import {motorPanel} from './motor-panel.js'
import {deckPanel,shelf} from './tapes-panel.js'
import {directoryPanel} from './directory-panel.js'
import {keepsakePanel} from './keepsake-panel.js'
import {findsPanel,bindFinds,storyProgress,album,alarmPanel} from './journal-panel.js'
import {cornerHeading} from './neighbourhood/archive.js'
import {bindBench} from './workshop.js'
import {garagePanel} from './garage-panel.js'
import {showGarageStage} from './garage-stage.js'
import {bindReplay} from './crash/controls.js'
import {boatBook} from './boats/book.js'
import {showBoatStage,hideBoatStage} from './boats/preview.js'
import {counterPanel} from './trade-panel.js'
import {relayNote,journalSignal} from './relay.js'
import {dressButton,inventory} from './inventory.js'
import {lootCounts,neededItems,listedUnits,transferPlan} from './transfer-plan.js'
import {appraise,priceContext,itemMass} from './appraisal.js'
import {packStamp} from './inventory-art.js'
import {stackNote} from './wardrobe/recovery.js'
import {conversation,crewTab} from './contact.js'
import {ticketPreview} from './crew/ticket-panel.js'
import {profile} from './company.js'
import {icon,button,esc,identifier} from './icons.js'
import {$,square,packWeight} from './hud.js'
import {autoWear,items,weight} from './items.js'
import {supplyGuide} from './supply-guide.js'
import {showItemStudy,studyButton} from './item-study.js'
import {renderCraft} from './recipe-panel.js'
import {pad2,readableDistance,clamp,dist,heading,sub} from './geo.js'
import {canTravel,landingName} from './transit.js'
import {plannedLift,plannedTicket} from './itinerary.js'
import {FieldMap,atlasPosition,coordinates,localWaterStage,mapReference,villageHere} from './map.js'
import {fittingHTML} from './fitting.js'
import {selectedMetro} from './underworld-visits.js'
import {encounters,postings,roundPostings,postingLabels,needsPursuit,shelterSeconds} from './encounter-visits.js'
import {assaultSize} from './military-encounters.js'
import {roundSeat} from './military-horde.js'
import {MAX_INFECTED} from './horde.js'
import {stage,seriesLength} from './horde-series.js'
import {hordeResults,hordePause,hordeSettings} from './horde-panel.js'
import {roundLabel} from './horde-rules.js'
import {deathReport,signalReport} from './after-action-panel.js'
import {outfits} from './survivor.js'
import {modes,settingTerms,glossaryPanel,bindGlossary} from './play-glossary.js'
import {bankChoice,checkpointDifference,checkpointName,worldTime} from './save-status.js'
import {saveKey} from './saves.js'
export {modes}
const hr='<hr class="rule">'
const actions=(...buttons)=>'<div class="actions">'+buttons.join('')+'</div>'
const endingSave=app=>app.online||!app.records||app.game.benchmark?'':'<p class="note" role="status" id="saveStatus">'+
  esc(app.game.checkpointReceipt||'Saving…')+'</p>'
const row=(k,v)=>`<div class="setting"><span>${esc(k)}</span>${v}</div>`
const range=(key,a,b,step,val,note,status='')=>`<span class="row"><b id="n-${key}" aria-hidden="true">${val}</b><input type="range" data-option="${key}" min="${a}" max="${b}" value="${val}" step="${step}"${note?' aria-describedby="'+note+'"':''}>${status}</span>`
const check=(k,val,disabled=false)=>`<input type="checkbox" data-option="${k}" ${disabled?'disabled ':''}${val?'checked':''}>`
const groupTabs=(group,values,signal)=>'<div class="tabs">'+values.map(n=>
  `<button class="${n===group?'active':''}" data-do="group:${n}"${n===group?' aria-current="page"':''}${n===signal?' aria-description="'+(n==='Posts'?'Dispatch in progress':'Companion request')+'"':''}>${n}`+
  (n===signal?'<span class="crewSignal" aria-hidden="true">●</span>':'')+'</button>').join('')+'</div>'
const close=button('close','Back','back')
function displayBag(g,bag,code,context,f){
  const source=code==='take'?f:null
  const contents=source?bag:g.cache[f.id]
  const budget=source?{incoming:incomingSpace(g)}:{storageLoad:f.capacity&&contents?weight(contents):0}
  const dates=source?g.storedExpiry[source.id]:g.perishable
  const fridge=source?.fitting==='fridge'&&source.id
  return Object.keys(bag).filter(k=>items[k]).map(k=>{
    const {label,price,status,tone,tracking}=appraise(g,k,context)
    const first=Array.isArray(dates?.[k])?firstPortion(dates[k],bag[k])+' of '+bag[k]+' · ':''
    const freshness=dates?.[k]!=null?first+freshnessHours(g,fridge,dates[k])+' h left':''
    const wear=source&&autoWear(g,k,source)
    const comparison=source&&equipmentComparison(g,k,'source')
    const {max,reason}=transferPlan(g,f,contents,k,!source,budget)
    const blocked=!max
    const limit=max&&reason?phrase('inventory.partial','{max} fit · {reason}',{max,reason}):reason
    const note=[wear?'Take and equip':'',freshness,label,price===label?'':price,status!==label?status:''].filter(Boolean).join(' · ')
    const stack=stackNote(g,f,k,code==='stow')
    const clothes=source?.fitting==='wardrobe'&&wardrobeNote(g,source,k)
    return `<div class="amountRow"><button class="item searchItem" data-do="${code}:${k}" data-worth="${tone}" title="${esc(items[k].note)}"${blocked?' disabled':''}>${source?'':packStamp(g,k)}
      <span>${esc(items[k].name)}<small>${esc(note)} · <span class="lootMass">${itemMass(items[k].weight)}</span></small>${source&&tracking?'<small class="trackedFind">★ '+esc(tracking)+'</small>':''}${stack?'<small class="stackNote">'+esc(stack)+'</small>':''}
      ${clothes?'<small class="stackNote" dir="auto">'+esc(clothes)+'</small>':''}
      ${comparison?'<small class="gearCompare">'+esc(comparison)+'</small>':''}
      ${limit?'<small class="packLimit">'+esc(limit)+'</small>':''}</span><b>× ${bag[k]}</b>${blocked?'':icon(code==='stow'?'back':'arrow',17)}</button>
      ${source?studyButton(g,k,source):''}
      ${bag[k]>1?`<button type="button" class="moveCount" data-do="${code==='take'?'takeAmount':'stowAmount'}:${k}" aria-label="Choose how many ${esc(items[k].name)} to ${code}"${blocked?' disabled':''}>Qty</button>`:''}</div>`+
      (source?.fitting==='wardrobe'?swapButton(g,source,k):'')
  }).join('')||'<p class="note">Empty</p>'
}
export function settingsContent(s,warning=''){
  const terms=settingTerms()
  const row=(id,v)=>`<label class="setting"><span>${esc(terms[id].name)}</span>${v}</label>`
  const select=(key,first,...choices)=>`<select data-option="${key}"${key==='aimTiming'&&s.aimMode?' disabled':''}>${[first,...(choices.length?choices:['Reduced','Full'])].map((label,i)=>
    `<option value="${i}" ${i===(s[key]||0)?'selected':''}>${esc(label)}</option>`).join('')}</select>`
  const scale=key=>`<select data-option="${key}">${displayScales.map(n=>
    `<option value="${n}" ${n===(s[key]||100)?'selected':''}>${n}%</option>`).join('')}</select>`
  return '<p id="settingsStatus" role="status"></p><h3 class="settingTitle">Readability</h3>'+
    row('textScale',scale('textScale'))+row('hudScale',scale('hudScale'))+
    row('highContrast',check('highContrast',s.highContrast))+
    '<p class="note">HUD size changes the in-game readouts, prompts and action bar.</p>'+
    '<h3 class="settingTitle">Graphics and controls</h3>'+button('keyboard',terms.keyboard.name,'settings')+
    row('quality',`<select data-option="quality" aria-label="Graphics">${qualityNames.map((label,i)=>`<option value="${i}" ${i===s.quality?'selected':''}>${esc(label)}</option>`).join('')}</select>`)+
    '<p class="note">Start in Performance to load smaller textures. Reopen the game to change texture size.</p>'+
    row('adaptive',check('adaptive',s.adaptive))+
    row('adaptiveEffects',check('adaptiveEffects',s.adaptiveEffects,!s.adaptive))+
    row('fov',range('fov',44,86,1,s.fov))+
    row('brightness',range('brightness',.72,1.6,.02,s.brightness))+row('sensitivity',range('sensitivity',.25,3,.05,s.sensitivity))+
    row('captureMouse',check('captureMouse',s.captureMouse!==false))+
    `<p class="note" id="dragHint">If the pointer stays free, drag on the scene to look around. Use ${keyText('lookLeft')} ${keyText('lookRight')} to turn without a mouse.</p>`+
    '<details class="audioMix effort"><summary>Hold and toggle controls</summary>'+
    row('shortcutMode',select('shortcutMode','Assigned key · '+keyName('shiftList'),'Also right Shift','Also left Shift','Off'))+
    `<p class="note">With the list on, press ${keyText('shiftList')} then a listed key. You can dedicate one Shift key to the list and use the other for movement or steady aim.</p>`+
    row('aimMode',select('aimMode','Tap or hold','Toggle shoulder','Toggle first person','Hold for shoulder'))+
    row('aimTiming',select('aimTiming','192 ms','350 ms','600 ms'))+
    row('guardMode',select('guardMode','Toggle '+keyName('guard')+', hold mouse','Toggle','Hold'))+
    row('dodgeTiming',select('dodgeTiming','245 ms','400 ms','600 ms','Off'))+
    row('dodgeMode',select('dodgeMode','Held direction or back','Last movement','Choose after pressing'))+
    `<p class="note">Use ${keyText('dodge')} on foot. Choose after pressing lets you release it before choosing a movement key. Holding a direction still dodges immediately. ${keyText('shove')} shoves. ${keyText('sight')} toggles first person and ${keyText('shoulderAim')} toggles shoulder aim.</p>`+
    row('toggleForward',check('toggleForward',s.toggleForward))+
    row('toggleSprint',check('toggleSprint',s.toggleSprint))+row('toggleWalk',check('toggleWalk',s.toggleWalk))+
    row('toggleBreath',check('toggleBreath',s.toggleBreath))+row('toggleBrake',check('toggleBrake',s.toggleBrake))+
    row('toggleRear',check('toggleRear',s.toggleRear))+
    '<p class="note">Press again to release a toggle. Back or jump also releases forward. A vehicle can keep rolling. Opening a menu clears the toggles.</p>'+
    row('dockMode',select('dockMode','Direct · hold once','Toggle selection','Assisted hold'))+
    row('dockTiming',select('dockTiming','192 ms','350 ms','600 ms'))+
    '<p class="note">In solo Explore, use '+keyText('use')+' at a marked berth or departure board. Toggle selects, then confirms on a second press. '+keyText('back')+' cancels. For assisted hold, keep the key down until the timer finishes.</p>'+
    row('helmMode',select('helmMode','Hold','Match movement toggles','Toggle all four'))+
    '<p class="note">At the helm, use your forward, slow walk, handbrake and rear view settings for ahead, harbour speed, brake and rear view. Hold to steer or go astern.</p>'+
    practiceMarkup()+'</details>'+
    row('flightMouse',`<select data-option="flightMouse" aria-label="Aircraft controls">${[[1,'Mouse up to climb'],[-1,'Pull back to climb'],[0,'Keyboard only']].map(([n,label])=>`<option value="${n}" ${n===s.flightMouse?'selected':''}>${esc(label)}</option>`).join('')}</select>`)+
    row('motionMode',select('motionMode','Match system'))+row('flashMode',select('flashMode','Match motion'))+
    `<p class="note" role="status" id="effectStatus">${effectStatus(s)}</p>`+
    '<p class="note">Reduced motion steadies the camera and stops menu animations. Reduced flashes soften impacts and keep warning lights steady.</p>'+
    row('impactMode',select('impactMode','Arcs and text','Text only','Off'))+
    '<p class="note">Arcs turn with your view. Sound direction also controls hit labels. Hidden removes bearings and arcs. Review the last hit for 45 seconds in Journal → Condition.</p>'+
    row('blood',check('blood',s.blood!==false))+row('hints',check('hints',s.hints))+row('fps',check('fps',s.fps))+
    row('fadeControls',check('fadeControls',s.fadeControls!==false))+row('minimap',check('minimap',s.minimap!==false))+
    '<h3 class="settingTitle">Sound</h3>'+row('volume',range('volume',0,1,.01,s.volume))+
    row('music',check('music',s.music))+row('mute',check('mute',s.mute))+
    `<p class="note" id="soundStatus" role="status" aria-atomic="true">${esc(warning)}</p>`+
    `<button type="button" class="button" id="retrySound" data-do="retrySound"${warning?'':' hidden'}>${icon('sound')} Retry sound</button>`+
    row('captionMode',select('captionMode','Off','Warnings','Warnings and actions'))+
    row('captionDirection',select('captionDirection','Camera','Compass','Hidden'))+
    '<p class="note">Captions work when muted. Warnings include attacks, breaking glass and skids. Camera directions turn with you. Compass directions use north, east, south and west.</p>'+
    '<details class="audioMix"><summary>Sound mix</summary>'+
    row('effects',range('effects',0,1,.01,s.effects))+
    row('ambience',range('ambience',0,1,.01,s.ambience))+
    row('interface',range('interface',0,1,.01,s.interface))+
    row('score',range('score',0,1,.01,s.score,s.music===false?'scoreState':'',
      '<b id="scoreOff" aria-hidden="true"'+(s.music===false?'':' hidden')+'>Off</b>'))+
    '<p id="scoreState" class="note" role="status"'+(s.music===false?'':' hidden')+'>Ambient score is off. Turn it on under Sound to hear this level.</p></details>'
}
function journal(app,g){
  const obj=g.objective(),group=app.group||'Condition'
  const sections=['Condition','Skills','Field',...(g.mode==='survival'?['Shelter','Posts']:hasCamp(g)||group==='Camp'?['Camp']:[]),
    ...(g.mode!=='horde'?['Herd','Trades',...(!app.online?['Team','Add-ons']:[])]:[]),...(g.partner?['Crew']:[]),'Finds','Keepsakes','Shops','Cars','Boats','Tapes','Wildlife',
    ...(g.mode!=='explore'?['Infected']:[]),'Album','Log','Statistics']
  const tabs=groupTabs(group,sections,obj.journal)
  const jump='<select id="journalSection" aria-label="Journal section">'+sections.map(n=>
    '<option value="'+n+'"'+(n===group?' selected':'')+'>'+n+(n===obj.journal?' •':'')+'</option>').join('')+'</select>'
  return tabs+jump+'<div class="journalPage">'+journalPage(app,g,group,obj)+'</div>'
}
function journalPage(app,g,group,obj){
  if(group==='Trades')return tradePanel(g,app.data?.gather)
  if(group==='Add-ons')return trailPanel(g)
  if(group==='Shelter'||group==='Camp')return campPanel(app,g)
  if(group==='Posts')return postPanel(g,app.data?.postView,app.data?.postPlan)
  if(group==='Herd')return herdPanel(g)
  if(group==='Team')return expeditionPanel(g)
  if(group==='Field')return fieldLog(g,app.selected,app.data?.preview)
  if(group==='Finds')return findsPanel(g,app.data,app.letterView??{})
  if(group==='Keepsakes')return keepsakePanel(g,app.selected??app.data?.keepsake)
  if(group==='Shops')return directoryPanel(app,g)
  if(group==='Cars')return motorPanel(app,g)
  if(group==='Boats')return boatBook(app,g)
  if(group==='Tapes')return deckPanel(app,g)
  if(group==='Wildlife')return wildlifePanel(app,g)
  if(group==='Infected')return occupationGuide(app,g)
  if(group==='Album')return album(g,app.selected,!!app.online)
  let html
  if(group==='Condition'){
    if(app.data?.shift&&g.mode==='survival')return outlookPanel(g,app.data.shift)
    const stats=['health','stamina','food','water','energy','warmth','mood','bleed','infection','illness','pain']
    const meters='<div class="statGrid">'+stats.map(k=>`<div><div class="split"><span>${k==='bleed'?'Bleeding':k[0].toUpperCase()+k.slice(1)}</span><small>${Math.round(g[k])}</small></div><span class="track"><i style="width:${k==='bleed'?g[k]*25:g[k]}%"></i></span></div>`).join('')+'</div>'
    const ahead=g.mode==='survival'&&!g.flight&&!g.trainTrip&&!g.benchmark?
      '<div class="shiftLink">'+button('planShift:here','Plan the next 12 hours','clock')+'</div>':''
    const footing=footingPanel(app,g)
    html=(g.swimming?footing:'')+impactReview(g,app.settings)+conditionPanel(g,meters+ahead+(g.swimming?'':footing),app.treated)+closetPanel(g)+garmentPanel(g)
  }else if(group==='Skills')html=skillPanel(g)+practicePanel(g,app.selected,app.circuitResult)
  else if(group==='Crew'&&g.partner)html=crewTab(g)
  else if(group==='Log')html='<div class="list">'+[...g.records].reverse().map(e=>`<p><small class="orange">Day ${e.day} / ${esc(e.time)}</small> &nbsp; ${esc(e.text)}</p>`).join('')+'</div>'
  else html=Object.entries({Infected:g.stats.kills,
    ...(g.mode==='survival'?{'Raiders defeated':g.stats.raiders||0,'Holdouts cleared':g.stats.holdouts||0,
      'Cars taken from drivers':g.stats.carjacks||0,'Drivers killed':g.stats.drivers||0}:{}),
    Walked:readableDistance(g.stats.distance),Driven:readableDistance(g.stats.driven),
    Cycled:readableDistance(g.stats.cycled||0),'By motorbike':readableDistance(g.stats.motorcycled||0),
    'By rail or ferry':readableDistance(g.stats.transit||0),'Containers searched':g.stats.searched,'Items crafted':g.stats.crafted,'Structures placed':g.stats.built,'Exchanges':g.stats.traded||0,'Different products made':Object.keys(g.prepared||{}).length,'Parcels found':(g.stats.archivedParcels||0)+g.finds.filter(n=>n.found).length,Seed:g.seed}).map(([a,b])=>row(a,'<span>'+(a==='Seed'?identifier(b):esc(b))+'</span>')).join('')
  const remote=journalSignal(g)
  const note=remote?(remote.p?'Your current signal is '+readableDistance(dist(g.p,remote.p))+' away. ':'')+
    (remote.retune?'A local signal replaces the old destination. You keep your pack. Searched supplies and mast spares stay behind.':'The relay is already online. Open the atlas to return to it.'):relayNote(g)||obj.hint
  return html+hr+
    `<h3>${esc(obj.title)}</h3><p>${esc(note)}</p>`+
    actions(remote?.p?button('findRelay','Locate signal','map'):button('map','Map','map'),
      remote?.retune?button('retune','Tune local relay','radio','primary'):button('pack','Backpack','pack'))

}
function waterReport(site,clock,fact){
  if(!site)return ''
  const {name,level,trend,percent}=localWaterStage(site.code,clock)
  const here=site.inundation==null?'':level>=site.inundation?'Submerged':'Exposed'
  const bands=site.bands.map(([threshold,place])=>fact(place,
    (level>=threshold?'Submerged':'Exposed')+' · '+Math.round(threshold*100)+'%')).join('')
  const ticks=site.bands.map(([threshold])=>
    '<span style="position:absolute;top:-2px;width:1px;height:9px;background:#ffe4b8;left:'+Math.round(100*threshold)+'%"></span>').join('')
  return '<h3>Field conditions</h3>'+
    '<p class="note">'+esc(site.description)+'</p>'+
    fact(name,percent+'% · '+trend)+
    '<span aria-hidden="true" class="track" style="position:relative;width:100%;height:5px;margin:9px 0 14px">'+
      '<i style="width:'+percent+'%;background:#6ab9ca"></i>'+ticks+'</span>'+
    (here?fact('Ground here',here):'')+
    (site.depth>0?fact('Depth here',site.depth.toFixed(1)+' m'):'')+
    (bands?'<p class="note">Water covers each area at the level shown.</p>'+bands:'')+
    site.facts.map(([key,value])=>fact(key,value)).join('')+hr
}

function islandPanel(q,clock,fact){
  if(!q)return ''
  const tide=q.threshold!=null&&localWaterStage('tideway',clock)
  return '<h3>'+esc(q.island)+' · '+String(q.number).padStart(3,'0')+'</h3>'+
    fact(q.name,q.metres?readableDistance(q.metres):'Here')+
    '<p>'+esc(q.description)+'</p><p class="note">'+esc(q.hint)+'</p>'+
    (q.levels.length?fact('Levels here',q.levels.map(y=>y+' m').join(' · ')):'')+
    (q.stations?fact('Line '+q.line,q.stations.join(' → ')):'')+
    (tide?fact('Tide',tide.percent+'% · '+tide.trend)+fact('Netmakers Strand',
      tide.level>=q.threshold?'Flooded · Take the west road':'Low crossing open'):'')+hr
}

function depthSurvey(bed,fact){
  if(!bed)return ''
  const section=bed.forms.map(f=>f.replaceAll('-',' ')).join(' · ')
  return hr+'<h3>Seabed</h3>'+fact('Water depth',bed.depth.toFixed(2)+' m')+
    fact('Relief',section)+fact('Bedrock',bed.rock)+fact('Bed cover',bed.sediment)+
    fact('Vent field',bed.vent)+fact('Volcanic track',bed.edifice)+soundingsChart(bed)+
    '<p class="note">West to east across the selected point. Depth increases downwards. Gaps lie outside the sea.</p>'
}

function survey(a,g){
  if(!a.features)return '<p>'+esc(a.error||'Reading the Elsewhere atlas…')+'</p>'+actions(close)
  const clock=g?.clock
  const {terrain:t,lot,water,levels,karst,coast,port,campus,hydro,polder,abbey,ghost,waterfall,canyon,utility}=a
  const coastal={delta:'River mouth',branch:'Tidal distributary',lagoon:'Lagoon',marsh:'Salt marsh',
    levee:'Natural levee',dune:'Dune ridge',barrier:'Barrier island'}
  const fact=(k,v)=>v==null||v===''?'':row(k,'<b>'+esc(v)+'</b>')
  const fish=a.fieldwork&&g?.harvest?fishingStock(g,a.fieldwork):null
  // The directory marks a tenant's door. Promote its own building when
  // a neighbouring feature ranks closer, retaining original entrance IDs.
  const rows=[...a.features.entries()]
  const match=a.shop?rows.findIndex(([,f])=>f.id===a.shop.id):-1
  if(match>0)rows.unshift(...rows.splice(match,1))
  const features=rows.map(([i,f],index)=>{
    const t=f.tags,shop=a.shop?.id===f.id?a.shop:null
    const raw='<div class="attrs">'+Object.entries(t).map(([k,v])=>fact(k,v)).join('')+'</div>'+
      '<p class="note">'+esc(f.id)+'</p>'
    const address=[t['addr:housenumber'],t['addr:street']].filter(Boolean).join(' ')
    const building=t.building||shop
    const info=building?fact('Address',!shop&&address!==f.name?address:'')+fact('Town',t['addr:city'])+
      fact('Floors',t['building:levels'])+fact('Building',String(t.building||'').replaceAll('_',' '))+
      fact('Walls',t['building:material'])+fact('Roof',[t['roof:shape'],t['roof:material']].filter(Boolean).join(' · ')):''
    return '<details'+(index===0?' open':'')+'><summary>'+esc(shop?.address||f.name)+' <small>'+readableDistance(f.d)+'</small></summary>'+
      info+(f.post?fact('Station',f.post.station)+fact('Facilities',f.post.buildings):'')+
      (f.arrival?fact(f.arrival.label,readableDistance(f.arrival.distance))+
        button('markEntrance:'+i,'Mark '+f.arrival.label.toLowerCase(),'pin'):'')+
      (building||f.post?'<details class="technical"><summary>Technical details</summary>'+raw+'</details>':raw)+'</details>'
  }).join('')
  return '<div class="survey"><div>'+islandPanel(a.isle,clock,fact)+waterReport(a.waterscape,clock,fact)+'<h3>Location</h3>'+
    fact('Country',a.country)+fact('Capital',a.capital)+fact('Region',a.region)+fact('Language',a.language)+fact('Biome',t.name)+
    trailSurvey(g,a)+
    fact('Surface elevation',Number((a.earthwork?.height??a.hillside?.elevation??t.elevation).toFixed(2))+' m')+fact('Natural cover',a.habitat)+fact('Water',water?.name)+
    (water?.drainage?fact('Lake survey',water.drainage.replaceAll('-',' '))+
      fact('Outlet reach',water.drainsTo)+(water.sillDistance==null?'':fact('To the sill',readableDistance(water.sillDistance))):'')+
    depthSurvey(a.seafloor,fact)+
    (a.earthwork?fact('Road section',a.earthwork.part)+fact('From road axis',a.earthwork.distance.toFixed(1)+' m')+
      fact('Original ground',a.earthwork.ground.toFixed(2)+' m')+fact(a.earthwork.depth<0?'Fill':'Cut',Math.abs(a.earthwork.depth).toFixed(2)+' m'):'')+
    (a.hillside?fact('Hillside',a.hillside.position)+fact('Slope',(100*a.hillside.slope).toFixed(1)+'%')+
      fact('Fall line',a.hillside.aspect==null?'Level':Math.round(a.hillside.aspect)+'°')+
      fact('Local relief',(a.hillside.relative>0?'+':'')+a.hillside.relative.toFixed(1)+' m vs neighbours at '+a.hillside.radius+' m'):'')+
    (a.formation?hr+'<h3>'+esc(a.formation.name)+'</h3>'+
      '<p>'+esc(a.formation.description)+'</p>'+a.formation.facts.map(([k,v])=>fact(k,v)).join('')+
      '<p class="note">'+esc(a.formation.change)+'</p>'+fact('Site',a.formation.id):'')+
    (a.fieldwork?hr+'<h3>Fieldwork · 128 m square</h3>'+
      '<p class="note">Estimates for outdoor beds, wild plants and fishing water where present.</p>'+
      fieldRows(a.fieldwork).map(([label,value])=>fact(label,value)).join('')+
      (fish&&fish.available<fish.capacity?fact('Stock now',fish.available+' left · next in '+fish.next+' min'):''):'')+
    (utility?hr+'<h3><bdi>'+esc(utility.name)+'</bdi></h3>'+
      (utility.equipment?fact('Nearby',utility.equipment.name)+
        (utility.equipment.height?fact('Height',utility.equipment.height+' m'):''):'')+
      utility.facts.map(([label,value])=>fact(label,value)).join('')+
      fact('Turn off',utility.road):'')+
    (canyon?hr+'<h3><bdi>'+esc(canyon.name)+'</bdi></h3>'+
      fact('Landform',canyon.kind==='slot'?'Slot canyon':'River gorge')+
      fact('Position',canyon.place)+fact('Bedrock',canyon.rock)+
      fact('Channel',canyon.channel?canyon.riverName||'River':'Seasonal stream · dry')+
      fact(canyon.channel?'River width':'Floor width',canyon.width.toFixed(1)+' m')+
      fact(canyon.channel?'River level':'Bed elevation',canyon.level.toFixed(1)+' m')+
      fact(canyon.channel?'Above water':'Above the bed',canyon.rise.toFixed(1)+' m')+
      fact('Depth to high rim',Math.round(canyon.depth)+' m'):'')+
    (waterfall?hr+'<h3><bdi>'+esc(waterfall.name)+'</bdi> · Waterfall</h3>'+
      fact('Form',waterfall.form)+fact('Bedrock',waterfall.rock)+
      fact('Drop',Math.round(waterfall.head-waterfall.tail)+' m')+
      fact('Lip elevation',waterfall.head.toFixed(1)+' m')+
      fact('Foot elevation',waterfall.tail.toFixed(1)+' m')+
      fact('Width at lip',waterfall.width.toFixed(1)+' m')+
      fact('Horizontal run',waterfall.run.toFixed(1)+' m')+
      fact('Pool diameter',waterfall.diameter.toFixed(1)+' m'):'')+
    (ghost?hr+'<h3>'+esc(ghost.name)+' · Ghost town</h3>'+
      fact('Place',ghost.place)+
      (ghost.condition?fact('Built',ghost.year)+fact('Condition',
        ({roofed:'Roof intact',shell:'Roofless shell',foundation:'Foundations'})[ghost.condition]):'')+
      fact('Founded',ghost.opened)+fact('Population','0 since '+ghost.empty)+
      fact('Industry',ghost.product==='brick'?'Brickmaking':ghost.rock+' cutting')+
      fact('Closure',ghost.reason+' · '+ghost.closed)+
      fact('Buildings',ghost.roofs+' roofed · '+ghost.ruins+' ruins')+
      fact('Ground here',ghost.at.toFixed(1)+' m')+
      fact('Lower bench',(ghost.floor-ghost.depth).toFixed(1)+' m · '+ghost.depth.toFixed(1)+' m below yard')+
      fact('Turnoff',ghost.road):'')+
    (abbey?hr+'<h3>'+esc(abbey.name)+' · Cliff monastery</h3>'+
      fact('Place',abbey.place)+fact('Elevation here',abbey.at.toFixed(2)+' m')+
      (abbey.steps?fact(abbey.kind==='flight'?'Flight '+(abbey.flights-abbey.index):'Hermitage descent',abbey.steps+' steps'):'')+
      fact('Pilgrim Way',readableDistance(abbey.ascent)+' · '+abbey.total+' steps')+
      fact('Total climb',abbey.rise.toFixed(1)+' m · '+abbey.flights+' flights')+
      fact('Upper cloister',abbey.summit.toFixed(1)+' m')+fact('Hermitage',abbey.ledge.toFixed(1)+' m'):'')+
    (polder?hr+'<h3>'+esc(polder.name)+' · Reclaimed land</h3>'+
      fact('Place',polder.place||polder.kind)+
      fact('Ring dyke',polder.crest.toFixed(1)+' m')+fact('Fields',polder.field.toFixed(1)+' m')+
      fact('Drain water',polder.sump.toFixed(2)+' m')+
      (polder.crop?fact('Crop',polder.crop.replaceAll('_',' ')+' · '+polder.hectares.toFixed(2)+' ha'):'')+
      (polder.lift?fact('Drainage',polder.ditch+' → '+polder.pump)+fact('Lift to sea level',polder.lift.toFixed(2)+' m'):'')+
      fact('Tidal canals','0 m · '+polder.bridges+' bridges')+
      (polder.clearance?fact('Headroom over water',polder.clearance.toFixed(2)+' m'):'')+
      fact('Waterbus W1',readableDistance(polder.circuit)+' circuit')+
      '<p class="note">'+esc(polder.stops.join(' → '))+'</p>':'')+
    (hydro?hr+'<h3>'+esc(hydro.name)+' · Hydroelectric power</h3>'+
      fact('Place',hydro.place||hydro.kind)+
      fact('Reservoir',hydro.high.toFixed(1)+' m · '+(hydro.surface/10000).toFixed(1)+' ha')+
      fact('Crest road',hydro.crest.toFixed(1)+' m')+fact('Tail water',hydro.low.toFixed(1)+' m')+
      fact('Head',hydro.head.toFixed(1)+' m')+fact('Impounded river',readableDistance(hydro.metres)):'')+
    (campus?hr+'<h3>'+esc(campus.name)+'</h3>'+
      fact(campus.code?'Building '+campus.code:'Place',campus.place)+
      fact('Ground elevation',campus.ground.toFixed(2)+' m')+
      (campus.levels?fact('Floors',campus.levels):fact('Buildings',campus.buildings)+fact('Gates',campus.gates))+
      (campus.clock?fact('Tower elevation',campus.clock.toFixed(1)+' m'):'')+
      (campus.circuit?fact('Running path',readableDistance(campus.circuit)):'')+
      campus.walks.map(g=>fact('Walk from '+g.gate,readableDistance(g.metres))).join(''):'')+
    (port?hr+'<h3>'+esc(port.name)+'</h3>'+
      (port.berth?fact('Berth',port.berth)+fact('Quay elevation',port.deck.toFixed(2)+' m'):fact('Berths',port.berths))+
      fact('Cranes',port.cranes)+fact('Ashore',port.containers.toLocaleString('en-GB')+' containers')+
      fact('In this stack',port.stack)+fact('Moored here',port.vessel)+fact('On board',port.aboard)+
      (port.spur?fact('Freight link',port.line+' · '+readableDistance(port.spur)):''):'')+
    (coast?hr+'<h3>'+esc(coast.name)+' Delta</h3>'+fact('Landform',coastal[coast.kind])+
      fact('Outlets',coast.arms)+fact('Barrier islands',coast.bars)+
      (coast.ref?fact('Branch '+coast.ref,coast.percent+'% of river flow'):'')+
      (coast.span?fact('Length',readableDistance(coast.span)):''):'')+
    (karst?hr+'<h3>'+esc(karst.name)+' · Karst</h3>'+fact('Landform',karst.kind)+fact('Rock','Limestone')+
      (karst.rise?fact(karst.rise>0?'Relief':'Depth',Math.abs(karst.rise)+' m'):
        fact('Stream',readableDistance(karst.length))+fact('Below ground',readableDistance(karst.cave))+
        fact('Fall',karst.fall.toFixed(1)+' m')+(karst.depth?fact('Water below',karst.depth.toFixed(1)+' m'):'')):'')+
    (lot?hr+'<h3>Parcel</h3>'+fact('Use',lot.use)+fact('Tenure',lot.tenure)+fact('Area',lot.area+' m²')+
      (Number.isFinite(lot.frontage)?fact('Frontage',lot.frontage.toFixed(1)+' m'):''):'')+
    (lot?.split?hr+'<h3>Split-level home</h3>'+fact('Street entrance',lot.split.front.toFixed(2)+' m')+
      fact('Rear entrance',lot.split.rear.toFixed(2)+' m')+fact('Raised garden',lot.split.garden.toFixed(2)+' m'):'')+
    (levels?hr+'<h3>'+esc(levels.name)+'</h3>'+(levels.raise?fact('Upper lane rise',levels.raise.toFixed(2)+' m'):
      fact('S1 platform',levels.platform.toFixed(2)+' m')+fact('Street',levels.ground.toFixed(2)+' m')+
      (levels.concourse==null?'':fact('Arcade',levels.concourse.toFixed(2)+' m'))):'')+
    hr+'<p class="note">'+identifier(a.seed)+'<br>'+coordinates(a.p,2)+'</p></div>'+
    '<div><h3>Map features</h3><div class="list">'+(features||'<p class="note">No mapped objects within 21 m.</p>')+'</div></div></div>'+
    actions(close,button('showPlace','World atlas','map'),button('markPlace','Set waypoint','pin','primary'))
}
function survivorHeading(e,town=esc){
  const trip=savedTrip(e)
  return (trip?esc(trip.title)+' · ':'')+town(e.town)+' · '+esc(modes[e.mode]?.[0])
}
function survivorDetails(e,showSeed=true){
  const status=e.mode==='horde'&&(e.round?roundLabel(e):typeof e.roundStatus==='string'&&e.roundStatus)
  return '<strong>'+survivorHeading(e,identifier)+'</strong><small><b class="save-clock">'+worldTime(e)+'</b> · '+esc(outfits[e.outfit]||'Hiker')+
    ' · '+Math.round(e.health)+' HP · '+esc(e.stats?.kills??e.kills)+' down</small>'+
    (status?'<small>'+esc(status)+'</small>':'')+
    '<small>'+(showSeed?identifier(e.seed)+' / ':'')+'<bdi dir="ltr" translate="no">'+esc(checkpointName(e))+'</bdi></small>'
}

// Scroll one viewport at a time without moving focus to a different survivor.
const moreSaves=list=>list.scrollTop+list.clientHeight<list.scrollHeight-1
export function updateSaveStep(){
  const list=$('saveList'),step=$('saveStep')
  if(!list||!step)return
  step.hidden=list.scrollHeight<=list.clientHeight+1
  const label=moreSaves(list)?'More saves ↓':'Back to top ↑'
  if(step.textContent!==label)step.textContent=label
}

function bindSaves(host){
  const list=host.querySelector?.('#saveList'),step=host.querySelector?.('#saveStep')
  if(!list||!step)return
  list.onscroll=updateSaveStep
  step.onclick=()=>{list.scrollTop=moreSaves(list)?list.scrollTop+list.clientHeight*.86:0}
  updateSaveStep()
}

const exportStatus='<p class="note" role="status" id="exportStatus" aria-atomic="true"></p>'
export function seedLinkWarning(seed){
  if(!seed)return 'Invalid world link or seed. Enter 1–80 UTF-16 units without line breaks or outer spaces.'
  return 'This link has no valid Elsewhere destination. Correct the link or start in a random settlement using '+
    identifier(seed)+' as the seed. <button type="button" class="unpin" data-do="literalSeed">Use as seed text</button>'
}

export function panel(app,change){
  hideBoatStage(app)
  const g=app.game,id=app.panelId,settings=app.settings
  const loc=g?g.town+'   /   Day '+pad2(g.day):'Elsewhere 3D'
  let title,tag=loc,body,size='',mapLabel
  switch(id){
    case 'multiplayer':
      title=app.data.room?'Join world':app.online?.room&&app.online.state!=='closed'?'Invite a friend':
        app.data.pick?'Your worlds':app.data.worlds?'New world':'Multiplayer'
      tag='Private co-op  /  2 players';size='crewMenu'
      body=lobby(app)
      break
    case 'postcards':
      title='Postcards';tag='Elsewhere travel bureau';size='wide trips'
      body=galleryHTML(app.data,GAME_FILES.trips,GAME_FILES.formations,GAME_FILES.buildings,GAME_FILES.districts)
      break
    case 'runCopy':{
      const {saved,locked,seed,problem,recovery,choices,choice=0,source}=app.data
      title=choices?'Choose a checkpoint':recovery?'Recover a survivor':app.data.changed?'Map version changed':app.data.degraded?'Check saved progress':locked?'Survivor in use':saved?'Import survivor':'Open world'
      tag=seed??saved?.seed
      const recoveryNote=choices?'These saves have the same date but different progress. Originals stay intact.':
        app.data.stopped?'If the last save stops play again, try this earlier checkpoint in a separate copy.':
        app.data.at<app.data.latest?'The newest checkpoint could not be opened. This earlier checkpoint passed the save checks.':
        'One local record needs attention. This checkpoint passed the save checks.'
      const location=source==='catalogue'?'Saved games database':source==='previous'?'Earlier database checkpoint':
        source===saveKey?'Legacy browser checkpoint':source?'Browser checkpoint':'Local checkpoint'
      const difference=choices&&checkpointDifference(choices,choice,items)
      const note=app.data.changed?'Roads and buildings may have moved. Play a separate copy on this map or cancel and use the original game version.':
        choices?'':recovery?'Opening a copy keeps the original records intact.':
        app.data.degraded?'One save location is unavailable. This copy may be older. Retry later or open it separately to protect the original.':locked?'This tab could not get exclusive access. Continue in the original tab or play a separate copy here.':
        problem?problem+' You can still explore the map with a new character.':
        saved?'Open a separate copy of this survivor or explore the map with a new character. Existing saves stay intact.':
        'This file contains a world without a survivor. Start a new Exploration run at the saved location.'
      body=(recovery?'<p role="status">'+recoveryNote+'</p>':'')+
        (locked?'<p class="note">'+(choices?(choice+1)+' of '+choices.length+' · ':'')+location+'</p>':'')+
        (saved?'<div class="save-review">'+survivorDetails(saved,false)+(difference?'<small>'+esc(difference)+'</small>':'')+'</div>':'')+
        (app.data.name?'<p class="note save-file">'+identifier(app.data.name)+'</p>':'')+
        (note?'<p>'+esc(note)+'</p>':'')+
        (app.data.changed&&bankChoice(saved)?
          '<label class="testKit"><input id="findBank" type="checkbox" checked> Find a dry bank if my old road is now underwater</label>':'')+
        (app.data.omittedTrail?'<p>The trail pack and its progress stay in the original save. The new copy opens without them.</p>':'')+
        (locked?exportStatus:'')+
        actions(button('close','Cancel','back'),choices?button('otherCheckpoint','Compare next checkpoint','arrow'):'',
          recovery&&!app.data.changed?button('export','Export this checkpoint','load'):'',
          locked?'':button('worldOnly','Explore world only','globe',saved?'':'primary'),
          saved?button('copyRun','Open as a copy','play','primary'):'')
      break
    }
    case 'importFailed':
      title='Could not open save'
      body='<p role="alert" class="save-file">'+(app.data.name?'<strong>'+identifier(app.data.name)+'</strong><br>':'')+
        esc(app.data.problem??app.data)+'</p>'+actions(close,button('import','Choose another file','import','primary'))
      break
    case 'exportReview':
      title='Export latest save?'
      tag='Local checkpoint'
      body='<div class="save-review">'+survivorDetails(app.data.saved)+'</div>'+hr+
        '<p>This backup uses the saved world above. Editing the New game seed only changes your next start.</p>'+
        '<p class="note">The file includes your location, notes, inventory and progress.</p>'+exportStatus+
        actions(button('close','Back','back'),button('export','Export save','load','primary'))
      break
    case 'saving':
      title='Saving…'
      body='<p role="status">'+(app.online?.durable?'Waiting for the world server to confirm your progress.':'Waiting for local storage to confirm your progress.')+'</p>'
      break
    case 'startFailed':
      title='Could not open the world'
      body='<p role="alert">'+esc(app.data.problem)+'</p>'+
        '<p>No progress was replaced. Retry the same start or return to the main menu.</p>'+
        actions(button('quit','Main menu','back'),button('retryStart','Try again','play','primary'))
      break
    case 'travelFailed':{
      const {storage,message,request}=app.data,ride=g.trainTrip
      title=message?'Could not travel':'Travel cancelled'
      const {q,platform,to}=request,review=q&&!ride&&!platform&&!q.airfield
      let target=''
      if(q){
        const p=[q.x,q.y],d=dist(g.p,p),octant=Math.round(heading(sub(p,g.p))*4/Math.PI)
        const direction=['north','northeast','east','southeast','south','southwest','west','northwest'][(octant+8)%8]
        const gap=d<.5?'Here':readableDistance(d)+' '+direction
        target='<div class="choice selected" id="travelTarget" style="margin-top:14px">'+icon('pin',25)+'<div><strong>'+(platform?'Return platform':'Destination')+
          ' · '+gap+'</strong><small>'+coordinates(p)+(review?'<br>If the pin lacks clear ground, you may arrive nearby.':'')+
          '</small></div></div>'
      }else if(to?.name)target='<p id="travelTarget"><strong>Destination · '+esc(to.name)+'</strong></p>'
      const stay=ride?'Your ride is paused. Your departure checkpoint is unchanged.':'Your survivor is still here. No journey time or supplies were spent.'
      body=(message?'<p role="alert">'+esc(message)+'</p>':'')+'<p>'+stay+'</p>'+target+
        '<p class="note" role="status" id="saveStatus"></p>'+exportStatus+
        actions(!ride||ride.phase<ride.end?button('resume',ride?'Continue ride':'Resume here','play'):'',
          review?button('reviewTravel','Review in atlas','globe'):'',
          ride&&!request.platform?button('platform','Return to platform','back'):'',
          request.platform?button('quit','Main menu','back'):'',
          storage||ride?button('export',ride?'Export checkpoint':'Export save','load'):'',
          storage?button('retryTravel:proceed','Travel without saving','arrow','danger'):'',
          button('retryTravel',request.platform?'Retry return':'Try travel again','compass','primary'))
      break
    }
    case 'saveFailed':
      title='Progress not saved'
      body='<p role="alert">'+esc(app.saveProblem||'Local storage is full or unavailable.')+' Export your seed, location, notes and progress before leaving or retry the save.</p>'+
        '<p class="note" role="status" id="saveStatus"></p>'+exportStatus+
        actions(button('resume','Resume','play'),button('quit','Leave without saving','back'),button('home','Retry save','save'),button('export','Export save','load','primary'))
      break
    case 'confirmDelete':{
      const {entry,index}=app.data
      title='Delete this survivor?';tag=phrase('saves.number','Saved game {number}',{number:index+1})
      body='<div class="save-review">'+survivorDetails(entry)+'</div>'+hr+
        '<p>This permanently removes the local save and its recovery checkpoint. Only an exported file can restore it. Other survivors and downloaded files stay intact.</p>'+
        actions(button('close','Cancel','back'),button('deleteRun','Delete survivor','trash','danger'))
      break
    }
    case 'saves':{
      title='Saved games';size='medium saves'
      tag=app.data.length===1?'1 local survivor':phrase('saves.count','{count} local survivors',{count:app.data.length})
      const entries=app.data.map((e,k)=>{
        const name='save '+(k+1)+' · '+survivorHeading(e)+' · '+worldTime(e)+' · '+esc(checkpointName(e))
        return '<div class="save-row"><button class="choice" data-do="loadRun:'+k+'">'+icon(modes[e.mode]?.[2]||'camp',27)+
          '<div>'+survivorDetails(e)+(e.damaged?'<small>Check this save before playing</small>':
            e.source&&!e.others?.some(o=>o.at===e.at)?'<small>One current copy · Export a backup</small>':'')+'</div></button>'+
          square('archive:'+k,'load','Export '+name)+square('removeRun:'+k,'trash','Delete '+name)+'</div>'+
          (e.stopped?button('earlierRun:'+k,'Review earlier checkpoint','back'):'')
      }).join('')
      body='<p class="note">Saves stay in this browser profile for this site or file. Export a backup before moving the game or clearing data. Backups include your seed, location, notes and progress. Death ends Survival and Horde runs.</p>'+
        (app.saveNotice?'<p role="status">'+esc(app.saveNotice)+'</p>':'')+exportStatus+hr+
        '<div class="list" id="saveList" role="region" aria-label="Local survivors">'+(entries||'<p>No survivors yet.</p>')+'</div>'+
        actions('<button type="button" id="saveStep" aria-controls="saveList" hidden>More saves ↓</button>',close,button('import','Load file','import','primary'))
      break
    }
    case 'new':{
      const encounter=encounters.selected(app),visit=encounter||selectedMetro(app)
      const blocked=needsPursuit(visit?.visit,app.rules)
      const seat=roundSeat(encounter?.visit)
      title='New game';tag=seat?'Military horde':encounter?'Survival encounter':visit?'Metro visit':app.link?.point&&app.point===app.link.point?'Open a shared location':'Choose a world';size='creation'
      if(app.motorRequest&&app.mode==='explore')tag='Motor Pool / '+esc(app.motorRequest)+' ready in the Motor Book'
      const nightfall=encounter?.visit==='nightfall'
      const assault=seat?MAX_INFECTED:assaultSize(encounter?.visit,app.rules),heli=(seat||encounter?.visit)==='gunship'
      const danger=blocked&&postings.includes(encounter?.visit)?'Set Infected presence above 0% to face the horde.':
        blocked&&nightfall?'Nightfall needs infected. Set Infected presence above 0% to start.':
        blocked?'Getaway needs a pursuing horde. Set Infected presence above 0% to start.':
        assault?`${heli?'Hover over the helipad':'Start at the wheel of the MX-4'} as ${assault} infected charge across the apron. Press ${cap('mountSight')} to track a target. Hold the left mouse button or ${cap('mountFire')} to fire. Press ${cap('mountHeavy')} for ${heli?'rockets':'grenades'}.`:
        nightfall?`You have ${shelterSeconds} seconds before the sunset bell draws infected to the street. Get inside, shut the door and set down your lantern with ${cap('lantern')} then ${cap('use')}. Door boards are in your backpack.`:
        encounter?.visit==='raiders'?`Guards warn you to leave. Press ${cap('call')} to draw a scout outside. Crouch with your torch off to slip past.`:
        encounter?.visit==='getaway'?`A horde is chasing the car. When it slows, press ${cap('use')} beside the driver’s door to take it.`:
        encounter?.visit==='military'?'Enter bunker 00. Gear up at the black case, then take the right-hand lift to B-40. The vault is in the logistics wing. Heavy guards withstand 5× damage.':
        encounter?.visit==='airlift'?`Stand beside the Kestrel. Press ${cap('use')} to board and hold ${cap('climb')} to lift off. Press ${cap('taxi')} for landing assist.`:
        encounter?.visit==='motorpool'?`Press ${cap('use')} at the cab to drive. The motor pool has two truck types, armoured carriers and a forklift.`:
        app.rules?.population===0?'Infected presence is set to 0%.':
        visit?.visit==='metro-infested'?'Infected are on the tracks. Be ready to move.':'Infected may be close by.'
      const starts=!app.game&&!app.online&&(app.mode==='survival'||app.mode==='explore')?
        `<div class="survivalStarts" role="group" aria-labelledby="startPlaces">
          <strong class="tiny" id="startPlaces">Survival starts · Halcyon</strong>
          ${button('encounter:nightfall','Nightfall','camp')}
          ${button('encounter:raiders','Raider house','crew')}
          ${button('encounter:getaway','Getaway','car')}
          ${button('encounter:military','Military base','camp')}
          ${button('metroStart','Start in the U12 tunnel','torch')}
        </div>`:''
      const roundOptions=app.mode==='horde'&&!app.online&&!app.game&&!app.point
      const posts=roundOptions||seat?roundPostings:postings.includes(encounter?.visit)?postings:null
      const choices=posts?
        '<div class="survivalStarts militaryStarts" role="group" aria-label="Base entry point">'+
        (roundOptions?`<strong class="tiny">Glenfield · ${MAX_INFECTED} infected</strong>`:'')+
        posts.map(id=>{
          const [glyph,label]=roundSeat(id)==='gunship'?['plane','Kestrel gunship']:roundSeat(id)?['car','MX-4 Sentinel']:postingLabels[id]
          return `<button class="button" type="button" data-do="encounter:${id}" aria-pressed="${id===encounter?.visit}">${icon(glyph,18)}<span>${label}</span></button>`
        }).join('')+
        '</div>':''
      const roundHint=seat?`Clear every infected to win. ${danger} ${heli?'Fly back':'Reverse'} with ${cap(heli?'brake':'reverse')} if they crowd below the gun.`:''
      const glyph=seat?heli?'plane':'car':nightfall?'camp':encounter?encounter.visit==='getaway'?'car':'crew':visit&&modes[visit.mode][2]
      const destination=visit?`<div class="choice selected" id="spawnNote" tabindex="-1" aria-describedby="visitHint">
          ${icon(glyph,25)}<div><strong>${esc(visit.destination)}</strong>
          <small>${esc(modes[visit.mode][0])} · ${identifier(visit.seed)}</small></div></div>
        ${choices}<p class="note" id="visitHint" role="status">${roundHint||(visit.mode==='survival'?danger+(posts&&!blocked&&app.rules?.population===0?' Infected presence is set to 0%.':'')+' Death ends this run.':'Explore without infected or lethal needs.')} Start game creates a separate survivor.</p>
        <button type="button" data-do="unpin" class="unpin">Choose another location or mode</button>${hr}`:
        `<div class="stack" role="group" aria-label="Game mode">${Object.entries(modes).map(([k,[name,desc,ico]])=>{
          const selected=app.mode===k
          return `<button class="choice ${selected?'selected':''}" data-do="mode:${k}" aria-pressed="${selected}">
            ${icon(ico,25)}<div><strong>${name}${selected?icon('check'):''}</strong><small>${desc}</small></div></button>`
        }).join('')}</div>
        ${starts}${app.mode==='horde'?hordeSettings(app.hordeProfile):''}${choices}
        ${hr}
        <label for="seed" class="tiny muted">World seed or Elsewhere link</label><div class="row" style="margin:8px 0"><input id="seed" type="text" aria-describedby="spawnNote" translate="no" dir="auto" spellcheck="false" autocapitalize="off" placeholder="Random seed" value="${esc(app.unconfirmedLink||app.seed)}">${square('roll','dice','Roll a new seed')}</div>
        ${app.online?'':`<p class="note"><button type="button" data-do="showcase" class="unpin">Start in ${esc(showcaseSeed)}</button> &nbsp; Use this example seed with your mode and gear.</p>`}
        ${app.mode==='explore'&&!app.online?'<p class="note"><button type="button" data-do="startSkiff" class="unpin">Start a sea trial</button> &nbsp; Reed Skiff in Claymoor · Separate trip</p>':''}
        <label class="testKit"><input id="exactSeed" type="checkbox" ${app.exactSeed?'checked':''}> Use exact seed text <span>Ignore links</span></label>
        <p class="note" id="spawnNote" role="status">${app.unconfirmedLink?seedLinkWarning(app.seed):app.point?(app.link?.point===app.point&&app.link.view&&app.mode==='explore'?'Noclip view · ':'Atlas position · ')+atlasPosition(...app.point)+' &nbsp; <button data-do="unpin" class="unpin">Use random start</button>':'Start in a random settlement generated from this seed.'}</p>
        <p class="note">A seed repeats the world. A link requests a position. Start game creates a separate survivor. Use Saved games to resume.${app.mode==='explore'?'':' Death ends this run.'}</p>`
      body=`<div class="createGrid">${fittingHTML(app)}<div class="worldPick">${destination}
        ${app.mode==='survival'?rulesPanel(app.rules,blocked||app.rulesOpen):''}
        ${app.mode==='horde'?'<p class="note">Play in sets of ten. After each clear, call another horde or try a challenge for double points.</p>'+(visit?hordeSettings(app.hordeProfile,!!seat):''):''}
        ${app.mode==='horde'&&!seat?`<label class="testKit"><input id="siege" type="checkbox" ${app.siege?'checked':''}> Start inside at a window if available <span>Siege</span></label>`:''}
        ${app.online?'':`<label class="testKit"><input id="rememberLook" type="checkbox" ${app.rememberLook?'checked':''}> Remember this look for new games <span>This device</span></label>`}
        <div class="startKit">
          <label class="testKit"><input id="testKit" type="checkbox" ${(app.testKit??defaultCombatKit(app.mode))?'checked':''}> Combat kit &amp; Armoury loans (${keyText('quickPack')}) <span>Playtest</span></label>
          ${app.mode==='survival'?`<p class="note" data-loadout>Start with provisions, a radio and a lantern. Find weapons in the field.</p>
          <p class="note" data-practice>Start with six guns, a sword, grenades and 360 rounds. Borrow equipment from the Armoury.</p>`:''}
        </div>
        ${visit?.mode==='survival'?`<p class="note">With the combat kit, press ${cap('slot7')} to equip the Warden rifle, ${cap('attack')} to fire and ${cap('reload')} to reload.</p>`:''}
        ${app.saved?'<p class="note" style="margin-top:10px">'+(app.saveWarning?'Storage unavailable. Export your current save before starting.':app.link&&app.point===app.link.point?'<button data-do="continue" class="unpin">Continue '+esc(app.saved.town)+'</button> &nbsp; Resume your last save.':'Saved games keeps each survivor separately. Exports include seed, location, notes and progress.')+'</p>':''}
        <p class="touchOnly">A keyboard and mouse are required to play. Tap Pause to open the menu.</p>
        ${actions(app.saved?button('export','Export latest save','load'):'',button('import','Load file','import'),blocked?button('adjustPopulation','Set infected presence','settings','primary'):button('begin','Start game','arrow','primary'))}</div></div>`
      break
    }
    case 'leaveWorld':
      title='Leave world?';size='crewMenu';body=leaveWorldPrompt(exportStatus)
      break
    case 'pause':
      if(app.online){
        title='Multiplayer';size='crewMenu';body=exportStatus+roomPause(app.online,g)
        break
      }
      title='Paused';size='soloPause'
      body=(g.benchmark?'':'<p class="note" role="status" id="saveStatus">Saving…</p>')+exportStatus+`<p style="margin-bottom:18px">${identifier(g.street||g.town)} &nbsp; / &nbsp; ${g.date}</p><div class="stack">${button('resume','Resume','play','primary')+
        hordePause(g)+
        (g.benchmark?'':button('flight',g.flight?.pending?'Cancel landing':g.flight?'Land':'Noclip','compass','',cap('flight')))+button('photo','Photo mode','camera')+(g.mode==='explore'?button('photo:sky','Time & weather','clear'):'')+button('atlas','World atlas','map')+button('guide','Field guide','book')+button('settings','Settings','settings')+(g.benchmark?'':button('recovery','Stuck?','pin'))+button('export','Export save','load')+(app.trace?.frames.length?button('timings','Export timings','load'):'')+button('home','Save and quit','back')}</div>`+
        '<p class="note">Save files include seed, location, notes and progress.'+(app.trace?.frames.length?' Timings include browser, platform, GPU, settings, scene details and frame measurements.':'')+'</p>'
      break
    case 'landing':
      title='Choose a starting point'
      body='<p role="status">'+esc(app.data.message)+'</p><p class="note">No save has been made. Another street keeps this world, mode, outfit and rules.</p>'+
        actions(button('quit','Main menu','back'),button('otherLanding','Try another street','pin'),button('keepLanding','Start here','play','primary'))
      break
    case 'recovery':{
      title='Stuck?'
      const plan=app.data
      const message={embedded:'Something is blocking your feet.',sealed:'No walkable exit was found nearby.',
        missing:'The ground under you has not loaded.',exit:'There is no space by the vehicle door.'}
      body=plan.reason?'<p role="status">'+esc(plan.reason)+'</p>'+actions(close):
        '<p>'+message[plan.kind]+' Move '+plan.distance.toFixed(1)+' m to clear ground on this floor?</p>'+
        '<p class="note">Your pack, objectives and nearby threats stay as they are. '+
        (plan.kind==='exit'?'Your vehicle and its cargo stay here. ':'')+
        (app.online?.dedicated?'The host checks again when you confirm. ':'')+'This does not heal you.</p>'+
        actions(close,button('recover','Move to clear ground','pin','primary'))
      break
    }
    case 'shareView':
      title='Share a view'
      body='<p>This link includes the seed, camera position and direction, zoom, game time and weather. It leaves out your survivor, notes and progress.</p>'+
        '<textarea id="viewLink" translate="no" dir="ltr" aria-label="View link" spellcheck="false" readonly>'+esc(app.data.link)+'</textarea>'+
        '<p id="linkStatus" class="note" role="status">Paste the whole link into New game to visit this location in Exploration.</p>'+
        actions(close,button('copyLink','Copy link','link','primary'))
      break
    case 'runtime':{
      const {blocks,warnings}=app.runtime
      title='Browser & diagnostics';tag='Elsewhere 3D / Local report'
      body=(blocks.length?'<p role="alert">'+blocks.map(esc).join('<br>')+'</p><p>Return to Saved games to export an existing survivor.</p>':
        app.graphicsLost?'<p role="status">Graphics interrupted. Wait for recovery or return to your last checkpoint.</p>':
        '<p>Graphics and world generation are available.</p>')+
        warnings.map(w=>'<p class="note">'+esc(w)+'</p>').join('')+hr+
        '<p class="note">Review the file below before sharing. Saving it sends nothing. Include a world seed only if you are happy to share it.</p>'+
        '<label>Issue <select id="reportIssue">'+symptoms.map(s=>'<option>'+s+'</option>').join('')+'</select></label>'+
        (g?'<label class="testKit"><input id="reportSeed" type="checkbox"> Include this world seed</label>'+
          '<label class="testKit"><input id="reportMetrics" type="checkbox"> Include frame rate and load times</label>':'')+
        '<textarea id="reportBody" aria-label="Diagnostic file preview" readonly></textarea><p class="note" role="status" id="reportStatus"></p>'+
        actions(close,!g?button('saves','Saved games','save'):'',button('reportFile','Save report','load','primary'))+sceneTools(app)
      break
    }
    case 'defaults':
      tag='On this device';title='Reset settings?';size='settingsReset'
      body='<p>Menu and HUD size return to 100%. High contrast and captions turn off. Motion follows your system. Sound turns on at 52% volume.</p>'+hr+
        '<p>Graphics, keyboard shortcuts, keyboard labels, controls and sound mix also return to their defaults. Saved games stay unchanged.</p>'+
        actions(button('applyDefaults','Reset settings','settings','danger'))
      break
    case 'settings':
      title='Settings';body=settingsContent(settings,app.audio?.warning)+actions(button('runtime','Browser & diagnostics','settings'),button('defaults','Reset','settings'),!g?button('bench','Horde test','skull'):'',button('close','Done','check','primary'));break
    case 'guide':
      title='Field guide';size='wide'
      body=`${helpPanel()}${glossaryPanel()}<details class="dataGuide"><summary>Local data, sharing and co-op</summary>
          <p>Saved games lists local survivors. Export before clearing browser data or moving the file. A backup includes your seed, location, notes, inventory and progress. Delete removes the selected local survivor. Downloads stay on your device until you remove them.</p>
          <p>Settings → Reset restores preferences. Clearing site data also removes local saves and room access. Keep private invitations and return links somewhere safe.</p>
          <p>Copy view shows the link first. Photos save the visible scene as a JPEG. Settings → Browser &amp; diagnostics previews a file you can choose to share. This game does not send telemetry.</p>
          <p>Multiplayer sends your player name, outfit, actions and progress to the chosen host. Other players can see you. The host keeps world and player records. Contact that operator about storage, access, removal or complaints. Local deletion leaves host records in place.</p>
        </details>
        <nav class="guideJumps" aria-label="Control shortcuts">
          <button type="button" id="movementJump">Movement and view</button>
          <button type="button" id="controlsJump">All controls</button>
        </nav>
        <h3 class="guideHeading">First objective</h3>
        <p style="margin-bottom:12px">Find the marked supplies, take a fuse and a battery to the mast and keep the signal alive. Infected follow sight and sound. Break their line of sight or throw a lure to slip away.</p>
        <p style="margin-bottom:12px">With empty hands, face the infected and raise your guard just before contact. Strike when the counter prompt appears. A shove makes space at the cost of stamina.</p>
        <h3 class="guideHeading">Vicinity and Hands</h3>
        <p style="margin-bottom:12px">Press ${cap('quickPack')} or ${cap('pack')} near a shelf, bag or parked vehicle to see the supplies you can reach. Drag a bottle into Hands or press its shortcut. Choose Drink, or hold the left mouse button or ${cap('attack')} in play. Release early to cancel. Food and first aid work the same way. Press ${cap('hands')} to stow the item.</p>
        <h3 class="guideHeading">Action bar</h3>
        <p style="margin-bottom:12px">Open your backpack with ${cap('quickPack')} to edit your action bar. Drag an item onto a slot or select it and press the slot key. Drag between slots to swap them. Right-click a slot to clear it or use its clear key listed under Controls. New weapon pickups fill empty slots from left to right. Dimmed items keep their keys until you clear them or restock.</p>
        <h3 class="guideHeading">Equipment</h3>
        <p style="margin-bottom:12px">Open your backpack with ${cap('pack')} and choose Armoury to search the weapon catalogue, turn each model and compare handling. With the playtest kit, borrow one selection at a time. In regular play you can equip finds from your pack. Choosing a throwable assigns it to ${cap('slot13')}. An explosion can hurt you and nearby infected. In a car, ${cap('hazards')} controls the hazard lights.</p>
        <p style="margin-bottom:12px">Choose an optic below the model in the Armoury. Compatible guns accept a red dot, 4× or 8× scope. Select Iron to remove it. Each gun remembers your choice. ${cap('sight')} toggles the sight and ${cap('shoulderAim')} toggles shoulder aim. Settings → Hold and toggle controls changes how the right mouse button and ${cap('aim')} work.</p>
        <p style="margin-bottom:12px">${settings.toggleBreath?'Press '+cap('steady')+' to steady your aim. Press it again to relax.':'Hold '+cap('steady')+' while aiming to steady your aim. Release it to catch your breath.'} You can hold your breath for up to eight seconds. This uses energy. The bar above your ammo shows how much breath remains. Lower your weapon to recover energy while walking.</p>
        <p style="margin-bottom:12px">The pouch total includes every ready slot. ${cap('reload')} refills the current slot from the spare pool. Sprinting, dodging or switching gear interrupts the refill.</p>
        ${controlGuide(settings)}${hr}
        <h3 class="guideHeading">Travel and rest</h3>
        <p class="note">Search wrecks with ${cap('use')}. Apply the handbrake briefly while turning to slide. Release it and steer into the slide to regain grip. Stop beside or inside a working car and press ${cap('boot')} to store supplies, refuel or use a vehicle repair kit. Loot matches the building, so look for food at cafés and medicine at pharmacies. Use camp items from your backpack to place them in front of you. Sleep is optional. To pass time in a quiet area, use a bed or stop the car and press ${cap('sleep')} to nap for up to two hours.</p>
        ${actions(button('credits','Credits','book'),close)}`
      break
    case 'credits':
      title='Credits'
      body=`<p>Elsewhere 3D runs on Barney Chambers’ Elsewhere atlas. Three.js draws the world. Earcut triangulates building footprints. Character models by Grab3D use motion from Quaternius’ Universal Animation Libraries and Kay Lousberg’s KayKit Character Animations. Motor Pool builds the vehicles. Original chassis references, equipment and furniture by Mint. Animated animals by Tevy.</p>${hr}
        <p>Surface textures from Poly Haven. Title painting, posters, inventory illustrations and selected surfaces created with OpenAI image generation. Type set in Alfa Slab One, Bebas Neue, Special Elite, Anton, Barlow Condensed and IBM Plex Mono.</p>
        ${hr}<p>Animal calls by Oona Räisänen, mikewest, AntumDeluge and JarredGibb. <a href="https://commons.wikimedia.org/wiki/File:Domestic_pig_grunting.webm" target="_blank" rel="noopener">Domestic pig grunting</a> by NatalieMaynor, trimmed, filtered and levelled under <a href="https://creativecommons.org/licenses/by/2.0/" target="_blank" rel="noopener">CC BY 2.0</a>. Music uses Versilian Studios samples.</p>
        <details class="dataGuide" id="noticeList"><summary>Credits and licences · full texts</summary></details>
        <label>Build details for support<input type="text" style="display:block;width:100%" readonly value="${esc(globalThis.GAME_FILES?.release?.label||'Development build')}"></label>
        ${actions(button('close','Back to field guide','back'))}`;break
    case 'contact':
      title=g.partner.name;tag=profile(g.partner).trade+'  /  '+(g.partner.joined?'Companion':'88.4 FM')
      body=conversation(g);size='talk';break
    case 'loot':{
      const f=app.data,pack=packAt(g)
      g.checkStorage(f.id)
      const a=g.cache[f.id]||{},context=priceContext(pack)
      const used=usedSlots(pack.bag,pack.equip,pack.testKit,pack.loan,pack.loanCount),limit=slotLimit(pack.equip)
      const capacity=`<div class="lootCapacity">${packWeight(pack.load,pack.capacity)}
        <span>${used} / ${limit} slots · ${Math.max(0,limit-used)} free</span></div>`
      const {supplies,clothing}=lootCounts([{bag:a}]),stacks=supplies+clothing
      const wanted=g.shopping?.length?listedUnits(neededItems(g),a):0
      title=groundName(g,f);tag='Search';size=f.storage?'wide':''
      const car=f.vehicle&&g.vehicles[f.vehicle]
      const bike=car&&isBike(car)&&coachPlan(car)
      const office=!app.online&&parcelOffice(g,f)
      const label=office?'<details class="dataGuide"><summary>Read parcel label</summary><p>Sorted at <strong>'+
        esc(office)+'</strong>. Take the unclaimed parcel, then choose <strong>Open parcel</strong> in your backpack.</p></details>':''
      const fridge=f.fitting==='fridge'
      const storage=f.capacity?(bike?'Luggage':car?'Boot':f.caravan?'Locker':fridge?'Fridge':f.fitting==='breadBox'?'Bread box':f.stall?'Storage':'Pack')+' · '+weight(a).toFixed(1)+' / '+f.capacity+' kg':'Storage'
      let cooling=''
      if(fridge){
        cooling='<p class="note" role="status">'+esc(fridgeStatus(g,f.id))+'</p>'
        if(needsBattery(g,f.id)){
          const station=g.bag.powerStation&&g.room?.zones&&g.room.id===f.room
          if(station)cooling+=button('powerFridge:powerStation','Battery station · Whole floor · 24 h','bolt')
          if(g.bag.cell)cooling+=button('powerFridge','Fit battery · 12 h','bolt')
          else if(!station)cooling+='<p class="note">Bring a battery for 12 hours of cooling or a battery station for the whole floor.</p>'
        }
      }
      const action=(id,label,ico,amount)=>{
        if(id==='wrench')return g.bag.wrench&&amount<65?
          '<button class="button" data-do="service:wrench" '+(g.bag.scrap||a.scrap?'':'disabled')+'>'+icon('craft')+'<span>'+(g.bag.scrap||a.scrap?'Patch +'+Math.min(wrenchGain(g.skill('drive')),Math.ceil(65-amount))+'% · 1 scrap':'Needs 1 scrap')+'</span></button>':''
        const enough=g.bag[id]||a[id]
        const info=id==='cell'?'Requires a battery':id==='service'?'Requires a repair kit':'Requires a fuel can'
        return `<button type="button" class="button" data-do="service:${id}" ${!enough||amount>=99.5?'disabled':''}>${icon(ico)}<span>${amount>=99.5?(id==='cell'?'Battery full':id==='fuel'?'Tank full':'Good condition'):enough?label:info}</span></button>`
      }
      if(f.caravan)tag='Touring  /  '+(f.attached?'Hitched':'Parked')+'   ·   Sleeps two'
      if(car){
        tag=bike?bike.type.name+'   /   '+Math.ceil(car.hp)+'% condition'+(bike.pedal?'':'   ·   '+Math.ceil(car.fuel)+(bike.electric?'% charge':'% fuel')):conditionTag(car)
        size='wide bootSheet'
      }
      const camp=f.caravan?'<div class="vehicleService">'+button('camp:cook','Cook on stove','fire')+
        button('camp:rest','Rest 4 h','camp')+button('camp:pin','Mark camp','map')+'</div>':''
      const rest=car&&!bike&&g.driving===car.id?button('carSleep','Sleep in car · 2 h','camp','',cap('sleep')):''
      body=capacity+camp+(spentSpare(g,f)?'':wreckStrip(g,f))+(car?(bike?'':gearStrip(g,car,a))+`<div class="vehicleService">${bike.electric?action('cell','Fit battery','bolt',car.fuel):bike.pedal?'':action('fuel','Refuel +44%','fuel',car.fuel)}${action('service',car.flats?'Repair & patch tyre':'Repair +45%','craft',car.flats?0:car.hp)}${action('wrench','','',car.hp)}${rest}</div>`:'')+
        roadPanel(app,f)+
        cooling+label+jobPanel(g,f)+pressReading(g,f)+bakeReading(g,f)+`<div class="${f.storage?'columns':''}"><section>${f.storage?'<h3>'+storage+'</h3>':''}
          <div class="searchCount">${stacks} stack${stacks===1?'':'s'}<span>More below ↓</span></div>
          ${wanted?`<button class="wearSet takeListed" data-do="all:needed"><strong>Take needed</strong><span>${wanted} listed item${wanted===1?'':'s'} · Leave extras</span></button>`:''}
          ${supplies&&clothing?`<button class="wearSet takeSupplies" data-do="all:supplies"><strong>Take supplies</strong><span>${supplies} stack${supplies===1?'':'s'} · Leave clothing</span></button>`:''}
          ${dressButton(g,f,a)}
          <div class="list" id="searchRows" role="group" aria-label="Supplies" tabindex="-1" data-source-id="${esc(f.id)}">${displayBag(pack,a,'take',context,f)}</div>${pocketOdds(f)}</section>
        ${f.storage?'<section><div class="searchCount"><h3>Backpack</h3><span>More below ↓</span></div><div class="list" id="stowRows" role="group" aria-label="Backpack" tabindex="-1" data-source-id="'+esc(f.id)+'">'+displayBag(pack,pack.bag,'stow',context,f)+'</div></section>':''}</div>`+
        (f.storage?'<p class="note">Select an item to move one, or choose Qty to move an exact amount.</p>':'')+
        actions(close,button('pack','Backpack','pack','',cap('pack')),f.fitting==='bench'?button('workbench','Craft here','craft'):'',f.counter?button('exchange','Trade','box'):'',button('all','Take all','pack','primary',cap('takeAll')))
      break
    }
    case 'itemStudy':return showItemStudy(app)
    case 'supplies':return supplyGuide(app)
    case 'pack':return inventory(app)
    case 'craft':title='Crafting';body=renderCraft(app,g);size='wide';break
    case 'garage':title=app.data.pump.name;tag=g.town+'  /  Self service';body=roadReturnButton(g,g.driving)+rescueTools(app)+garagePanel(app);size='wide garage';break
    case 'deposit':title='Deposit terminal';body=depositPanel(g,app.data?.site,app.depositNotice);size='wide exchange';break
    case 'exchange':
      title='Neighbourhood exchange'
      body=counterPanel(g,app.online?.replica?.counterWait,change?.receipt)
      size='wide exchange'
      break
    case 'alarm':title='Pocket watch';body=alarmPanel(g);break
    case 'journal':{
      title='Survivor journal';body=journal(app,g)
      size='wide journalSheet'
      if(app.group==='Posts'){title='Relief posts';tag='Survivor journal   /   '+g.date+'   /   Day '+g.day}
      if(app.group==='Finds'){
        const corner=app.data?.corner&&cornerHeading(g)
        if(app.data?.letterbox){
          title=phrase('box.heading','The walking post')
          tag=phrase('box.counter','Survivor journal   /   {n} of 9 stamps',{n:g.trailBoxes?.pages.length||0})
        }else{
          title=corner?.title||'Letters & parcels';tag='Survivor journal   /   '+(corner?.count||storyProgress(g))
        }
      }
      if(app.group==='Wildlife'){
        title='Field guide';tag='Survivor journal   /   '+Object.keys(g.sightings).length+' of 10 seen'
      }
      if(app.group==='Infected'){
        title='Infected field guide';tag='Survivor journal   /   Occupations & equipment'
      }
      if(app.group==='Boats'){
        title='Boat Yard';tag='Survivor journal   /   Coastal and inland craft'
      }
      if(app.group==='Cars'){
        title='Motor book';tag='Survivor journal   /   '+app.motorCount+' of '+carRange.length+' chassis driven · '+app.riddenCount+' of 90 bikes ridden'
      }
      if(app.group==='Tapes'){
        title='Road tapes';tag='Survivor journal   /   '+shelf(g).count+' of 9 collected'
      }
      break
    }
    case 'train':
      tag=g.trainTrip.ticket.ref+'  /  On board';title=g.trainTrip.ticket.name
      body='<p>Journey paused. Your platform checkpoint is safe until you arrive.</p>'+
        actions(button('board','Finish journey','arrow'),button('resume','Continue ride','arrow','primary'))
      break
    case 'departures':{
      const {fixture,kind,ref,trips,selected,error}=app.data
      title=app.data.name||fixture.ref||fixture.service
      tag=[kind||fixture.service,ref,app.data.platform&&'Platform '+app.data.platform,'Departures'].filter(Boolean).join('  /  ')
      if(app.data.loading){body='<p>Checking connections…</p>';break}
      if(app.data.diagram){
        const {diagram,id}=app.data
        tag='UNDERGROUND   /   '+diagram.lines.length+' lines   /   '+diagram.stations.length+' stops'
        body=metroMap(diagram,id)+actions(close,button('atlas','World atlas','map'))
        break
      }
      const lift=fixture.levels&&!selected
      const liftPanel=lift?
        '<div class="split"><b>Lift '+esc(fixture.code)+'</b><span class="tiny muted">'+landingName(fixture.level,fixture)+'</span></div>'+
        '<div class="list">'+fixture.levels.filter(l=>l.level!==fixture.level).sort((a,b)=>b.level-a.level).map(l=>
          '<button class="departure" data-do="lift:'+l.level+'"><span class="routeTag">'+(l.level>0?'+1':l.level===0?'G':'−1')+
          '</span><span><strong>'+(plannedLift(g,fixture,l.level)?'Planned route · ':'')+landingName(l.level,fixture)+
          '</strong><small>'+l.y.toFixed(1)+' m</small></span><b>'+(l.level>fixture.level?'↑':'↓')+'</b></button>').join('')+'</div>'+hr:''
      if(lift&&fixture.viewing){
        tag='Observation tower  /  Lift A'
        body=liftPanel+'<p class="note">The deck is '+fixture.viewing+' m above the plaza. Landing elevations are measured from sea level.</p>'+actions(close,button('atlas','World atlas','map'))
        break
      }
      if(lift&&fixture.level!==1){
        tag='S1  /  Monorail  /  Lift '+fixture.code
        body=liftPanel+'<p class="note">'+(fixture.code==='A'?'Board the suspended line on the upper platform.':'Follow the gold line underground to Lift A for the S1 platform.')+'</p>'+actions(close,button('atlas','World atlas','map'))
        break
      }
      if(!trips?.length){
        body=liftPanel+'<p>'+esc(error||'No services leave this stop. Check the world atlas for another route.')+'</p>'+actions(close,button('atlas','World atlas','map'))
        break
      }
      const duration=t=>t.minutes<60?t.minutes+' min':Math.floor(t.minutes/60)+' h '+pad2(t.minutes%60)+' min'
      if(selected){
        const to=selected,issue=canTravel(g,to)
        const split=issue&&issue===departureProblem(g)&&separation(g,true)
        const waiting=app.online?.replica?.crewWait
        const crew=waiting?'<p role="status">'+esc(phrase('crew.wait.pending','Waiting for the station to confirm the change…'))+'</p>':split?(app.data.leaveCrew===g.partner?.id?
          '<p class="note">'+esc(g.partner.name)+' will stay where they are. You can find them again on the Crew map.</p>'+
            actions(button('crewWait:cancel','Go back','back'),button('crewWait:confirm','Leave them waiting','pin')):
          actions(button('crewMap:'+(split.kind==='distance'?'friend':'meet'),'Find '+esc(g.partner.name),'map'),
            button('crewWait:ask','Travel alone…','pin'))):''
        const check=journeyCheck(g,to),fatal=check?.state.health===0
        const risk=fatal&&app.data.risk===to&&!issue
        const confirm=risk?'<p class="ticketWarn" role="alert">You will die on this trip. Treat the cause or choose a closer stop to survive.</p>':''
        body=passengerPanel(g,trips,to,title,duration(to),issue,check)+
          ticketPreview(g,to)+crew+confirm+
          actions(button('trip:back','All stops','back'),issue||waiting?'':(to.ride||['Monorail','Waterbus'].includes(to.kind))&&g.mode==='explore'?
            button('board','Fast travel','arrow')+button('ride','Ride '+esc(to.ref),'arrow','primary'):
            fatal?button('board',risk?'Board despite fatal risk':'Review fatal risk','arrow','danger'):
            button('board','Board '+to.kind.toLowerCase(),'arrow','primary'))
      }else{
        const approach=app.data.approach==='yes'?'Street approach · gradients up to 5%':
          app.data.approach==='limited'?'Street approach · gradients over 5%':''
        const planned=trips.findIndex(t=>plannedTicket(g,fixture,t))
        const rows=departureLabels(g,trips,planned).map(({i,prefix})=>{
          const t=trips[i]
          return '<button class="departure" data-do="trip:'+i+'"><span class="routeTag">'+esc(t.ref||kind)+'</span><span><strong>'+
            prefix+esc(t.name)+'</strong>'+
            '<small>'+esc(t.direction&&t.direction!==t.name?'Towards '+t.direction:t.via)+'  ·  '+readableDistance(t.metres)+'</small></span><b>'+duration(t)+'</b>'+icon('arrow',17)+'</button>'
        })
        body=liftPanel+(approach?'<p class="note">'+approach+'</p>':'')+
          '<div class="split"><span class="tiny muted">'+trips.length+' destination'+(trips.length===1?'':'s')+'</span><b>'+g.date+'</b></div>'+hr+
          '<div class="list">'+rows.join('')+'</div>'+actions(close,button('atlas','World atlas','map'))
      }
      break
    }
    case 'inspect':
      title=app.data.shop?.name||app.data.formation?.name||app.data.waterscape?.name||app.data.features?.[0]?.name||app.data.terrain?.name||'Inspect location';tag='Elsewhere / Field survey'
      size='wide';body=survey(app.data,g);break
    case 'map':{
      const {ad,motor,shop,run}=app.data||{}
      const at=run?.line[0]||ad?.p||motor?.p||shop?.p||g.p
      app.map=new FieldMap(app);title=app.map.title
      mapLabel=mapReference(run?.place||ad?.road||motor?.lastTown||villageHere(g,at)||g.town,g.seed,at)
      size='wide';body=app.map.html();break
    }
    case 'success':
      title='Signal established';tag='Emergency channel 88.4'
      size='lastRun';body=signalReport(g,app.online,endingSave(app));break
    case 'victory':
      title=stage(g.round.number)===seriesLength?'Set complete':'Horde cleared'
      tag=phrase('horde.clear','Round {round}  /  {town}',{round:g.round.number,town:g.town})
      size='medium hordeSheet';body=hordeResults(g,endingSave(app),!!app.online,app.data?.noApproach);break
    case 'death':
      title='You died';tag=phrase('life.lastDay','Day {day}  /  {town}',{day:pad2(g.day),town:g.town})
      size='lastRun';body=deathReport(g,app.online);break
    case 'results':{
      const r=app.result
      title=r.interior?r.interior.label+' test':'Horde test'
      tag=r.status+'  /  '+(r.interior?'Interior':g.round.size+' infected')
      const note=r.flags.join(' · ')||(r.status==='Reduced load'?'Fewer than 250 infected pursued you for part of this run.':'')
      body=(note?'<p class="note">'+esc(note)+'</p>':'')+
        (r.mean&&r.low?'<div class="split"><h3>'+r.mean+' FPS average</h3><h3>'+r.low+' FPS 1% low</h3></div>':'')+
        hr+Object.entries(r.details).map(([k,v])=>row(k,'<b>'+esc(v)+'</b>')).join('')+
        '<p class="note">Timings include benchmark seed, browser, platform, GPU, scene, settings and frame measurements.</p>'+exportStatus+actions(button('quit','Main menu','back'),button('timings','Export timings','load'),button('bench','Run again','arrow','primary'));break
    }
    case 'error':{
      title='Could not continue';tag='Elsewhere 3D'
      const {problem,code,checkpoint,room}=app.data
      body='<p role="alert">'+esc(problem)+'</p>'+
        (room?'<p>Return to Multiplayer to reconnect. Check with the host if you need another invitation.</p>':
          '<p>This session has stopped saving. Open Saved games to recover a confirmed checkpoint.</p>')+
        (checkpoint?'<p>Last confirmed before the error · <bdi translate="no" dir="ltr">'+esc(checkpoint)+'</bdi></p>':'')+
        '<label>Diagnostic code<input type="text" id="failureCode" dir="ltr" translate="no" spellcheck="false" style="width:100%" readonly value="'+esc(code)+'"></label>'+
        '<p class="note" role="status" id="codeStatus">Only the code is copied. No report is sent.</p>'+
        actions(button('copyCode','Copy code','link'),button('quit','Main menu','back'),room?'':button('recoverSaves','Saved games','save','primary'))
      break
    }
    default:return
  }
  const panel=$('panel'),restore=preparePanel(panel,id)
  panel.hidden=false
  const focusGroup=id==='postcards'?'.trips':id==='garage'?'.garage':id==='journal'&&({Tapes:'.tapeShelf',Cars:'.motorBook',Boats:'.boatBook'})[app.group]
  const keepFocus=focusGroup?panel.querySelector(focusGroup):null
  const description=id==='death'?' aria-describedby="'+(app.online?'runCause':'runCause slotEnd')+'"':''
  panel.innerHTML=`<div class="sheet ${size}" role="dialog" aria-modal="true" aria-labelledby="panelTitle"${description}>
    <header><div><div class="eyebrow${id==='map'?' mapSeed':''}">${mapLabel??(id==='runCopy'?identifier(tag):esc(tag))}</div><h2 id="panelTitle">${esc(title)}</h2></div>
    ${id==='defaults'?button('close','Cancel','back'):['results','death','error','saving'].includes(id)?'':square('close','x','Close')}</header>${body}</div>`
  // A parsed HTML attribute cannot carry U+0000. Restore the selected
  // identifier directly through the DOM string property after each redraw.
  const seedField=id==='new'?$('seed'):id==='multiplayer'?$('crewSeed'):null
  if(seedField){
    seedField.value=(id==='new'?app.unconfirmedLink||app.seed:app.data.seed)||''
    // Single-line controls otherwise silently strip newlines during paste.
    seedField.onpaste=e=>{
      if(!/[\r\n]/.test(e.clipboardData?.getData('text/plain')||''))return
      e.preventDefault()
      seedField.setCustomValidity('Use one line for a world seed or link.')
      seedField.reportValidity()
      seedField.setCustomValidity('')
    }
  }
  if(id==='credits'&&$('packaged-notices'))$('noticeList').append($('packaged-notices').content.cloneNode(true))
  if(id==='guide'){bindControlSearch(panel);bindGlossary(panel,settings)}
  if(id==='settings')bindShortcutPractice(app,panel)
  if(id==='runtime'){app.previewReport();bindSceneTools(app,panel)}
  if(id==='map')app.map.bind()
  if(id==='journal'&&app.group==='Field')bindFieldNotes(g,panel,app.data?.preview)
  if(id==='journal'&&app.group==='Finds')bindFinds(app,panel)
  if(id==='journal'&&app.group==='Add-ons')bindTrailEditor(g,panel)
  if(id==='garage'&&app.data.tuning)bindBench(app)
  if(id==='garage'||id==='journal'&&app.group==='Cars')showGarageStage(app)
  if(id==='journal'&&app.group==='Cars'&&app.motors?.replay!=null)bindReplay(app)
  if(id==='journal'&&app.group==='Boats')showBoatStage(app)
  if(id==='new')app.fitting.mount(app)
  if(id==='saves')bindSaves(panel)
  if(id==='travelFailed'&&$('travelTarget')){
    for(const action of panel.querySelectorAll('[data-do^="retryTravel"],[data-do="reviewTravel"]'))
      action.setAttribute('aria-describedby','travelTarget')
  }
  restore()
  if(id==='journal'&&app.group==='Keepsakes'){
    const strip=panel.querySelector('.keepSeries'),tab=strip.querySelector('[aria-pressed=true]')
    if(strip.scrollWidth>strip.clientWidth&&tab)strip.scrollLeft=tab.offsetLeft-strip.offsetLeft-(strip.clientWidth-tab.offsetWidth)/2
  }
  if(id==='postcards'&&(app.data.model||app.data.building||app.data.district))revealFormation(panel)
  if(id==='loot'){
    watchOverflow(panel.querySelector?.('#searchRows'))
    watchOverflow(panel.querySelector?.('#stowRows'))
  }
  if(size==='soloPause')watchOverflow(panel.querySelector?.('.soloPause'),{watchChildren:true})
  if(focusGroup==='.motorBook'&&!keepFocus){
    const list=panel.querySelector('.motorList'),active=list.querySelector('[aria-pressed=true]')
    if(active)list.scrollTop=Math.max(0,active.offsetTop-list.clientHeight/2+active.offsetHeight/2)
  }
}
