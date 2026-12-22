import {downloadJSON} from './browser-actions.js'
import {GENERATOR_ID} from '../Elsewhere/src/revision.js'
import {checkTrail,readTrail,trailFormat,trailGoods,trailLimit} from '../Elsewhere/app/trail-pack.js'
import {dist,readableDistance} from './geo.js'
import {esc,button} from './icons.js'
import {items} from './items.js'

// An imported draft never touches a survivor until the player confirms it.
// The installed data belongs to that save alone and never changes global recipes.
const drafts=new WeakMap()
const checkInRadius=15
const draftHint='Unsaved draft · Preview JSON to check these changes.'
export function validPack(p,seed){
  try{
    return typeof p?.enabled==='boolean'&&Number.isInteger(p.next)&&p.next>=0&&
      p.next<=checkTrail(p.data,seed,GENERATOR_ID).stops.length
  }catch{return false}
}
export function localTrail(g){
  const stops=(g.fieldNotes||[]).slice(0,16).map((n,i)=>({
    title:Array.from(n.text,c=>c.charCodeAt(0)<32?' ':c).join('').trim()||'Stop '+(i+1),p:n.p.slice()
  }))
  if(!stops.length)stops.push({title:'Starting point',p:g.p.map(Math.round)})
  return {format:trailFormat,seed:g.seed,generator:GENERATOR_ID,title:'River workshop',stops,
    recipes:[{title:'Rush binding',product:'thread',cost:{rush:2},count:1,station:'hand'}]}
}
export function editPack(g,text){
  // An edit invalidates the previous confirmation, even while JSON is incomplete.
  drafts.set(g,{text,original:drafts.get(g)?.original})
}
export function previewPack(g,text,source=false){
  const original=source?undefined:drafts.get(g)?.original
  try{
    const data=readTrail(text,g.seed,GENERATOR_ID)
    drafts.set(g,{data,text,original:source?text:original})
    return true
  }catch(error){
    drafts.set(g,{error:error.message,text:typeof text==='string'?text.slice(0,trailLimit):'',original})
    return false
  }
}
export async function readPackFile(g,file){
  const pending={...drafts.get(g)}
  delete pending.data
  drafts.set(g,pending)
  try{
    if(!file||file.size>trailLimit)pending.error='Choose a JSON file up to 32 KiB.'
    else{
      const text=await file.text()
      if(drafts.get(g)!==pending)return false
      previewPack(g,text,true)
      return true
    }
  }catch{
    if(drafts.get(g)!==pending)return false
    pending.error='Could not read this file.'
  }
  return true
}
export function packAction(g,cmd){
  if(g.dead||g.health<=0||g.benchmark||g.mode==='horde')return false
  if(cmd==='sample'){previewPack(g,JSON.stringify(localTrail(g),null,2),true);return false}
  if(cmd==='revert'){
    const original=drafts.get(g)?.original
    if(!g.trailPack&&original)previewPack(g,original,true)
    else drafts.delete(g)
    return false
  }
  if(cmd==='cancel'){drafts.delete(g);return false}
  const p=g.trailPack
  if(cmd==='install'){
    const draft=drafts.get(g)
    if(!draft?.data)return false
    g.trailPack={enabled:true,next:0,data:draft.data}
    drafts.delete(g);g.message('Trail pack enabled');return true
  }
  if(!p)return false
  if(cmd==='toggle'){p.enabled=!p.enabled;return true}
  if(cmd==='remove'&&!p.enabled){delete g.trailPack;return true}
  const stop=p.data.stops[p.next]
  if(!p.enabled||!stop)return false
  if(cmd==='mark'){g.marker=stop.p.slice();g.route=null;return true}
  if(cmd!=='stamp')return false
  if(dist(g.p,stop.p)>checkInRadius){g.message('Move within '+checkInRadius+' m of this stop');return false}
  p.next++
  g.log('Trail stop '+p.next+' · '+stop.title)
  g.message(p.next===p.data.stops.length?'Trail complete':'Stop recorded')
  g.sound('page')
  return true
}
const act=(key,label,ico='book',css='')=>button('trail:'+key,label,ico,css)
const count=(n,name)=>n+' '+name+(n===1?'':'s')
const card=data=>'<h3>'+esc(data.title)+'</h3><small>'+count(data.stops.length,'stop')+' · '+count(data.recipes.length,'recipe')+'</small>'
function routePanel(g){
  const p=g.trailPack
  if(!p)return '<h3>Walk a custom trail</h3><p>In the atlas choose Export → Trail packs. Add map centres and download a JSON file. Open it here on the same seed.</p>'+
    '<p>Or start with your first 16 field notes and a sample workshop recipe. Edit the text, preview the changes and enable the pack.</p>'
  const {data,enabled,next}=p
  const route=data.stops.map(({title,p},i)=>'<article class="split"><b>'+esc(title)+'</b><small>'+
    (i<next?'Visited':(i===next?'Next · ':'')+readableDistance(dist(g.p,p)))+'</small></article>').join('')
  const stop=enabled&&data.stops[next]
  const range=stop&&(dist(g.p,stop.p)<=checkInRadius?
    'In range · Check-in radius '+checkInRadius+' m':'Move within '+checkInRadius+' m of this stop to check in.')
  const buttons=stop?act('mark','Map next stop','map')+act('stamp','Check in','check'):''
  return card(data)+'<p>'+(enabled?'Enabled':'Disabled')+(data.stops.length?' · '+next+' visited':'')+'</p>'+
    (stop?'<p class="orange">'+range+'</p>':'')+
    '<div class="tools">'+buttons+(enabled&&data.recipes.length?act('recipes','Pack recipes','craft'):'')+
    act('toggle',enabled?'Disable':'Enable')+(enabled?'':act('remove','Remove','x'))+'</div>'+route
}
export function trailPanel(g){
  const draft=drafts.get(g),p=g.trailPack,data=draft?.data
  const preview=data?card(data)+
    '<div class="tools">'+act('install',p?'Replace pack and progress':'Enable pack','check','primary')+act('cancel','Cancel','x')+'</div>'+
    data.recipes.map(r=>'<p>'+esc(r.title)+' · '+esc(r.station)+' · '+
      Object.entries(r.cost).map(([id,n])=>n+' × '+esc(items[id].name)).join(' + ')+' → '+r.count+' × '+esc(items[r.product].name)+'</p>').join(''):''
  const text=draft?.text??(p?JSON.stringify(p.data,null,2):'')
  const status=draft?.error||(data?'Preview ready · Review the draft before enabling it.':
    draft?draftHint:p?'Installed pack · Preview any edits before replacing it.':'One pack per survivor. Preview your draft before enabling it.')
  const revert=draft&&!data
  return '<div class="fieldLog"><section>'+routePanel(g)+'</section><section class="packEditor"><small>Data-only mods · '+esc(g.seed)+'</small>'+
    '<h3>Trail packs</h3><p class="note">Export installed includes the seed, title, stop names, positions and recipes. The file leaves out your progress and unsaved edits.</p><div class="tools">'+act('open','Open JSON','load')+'<input type="file" id="trailFile" accept=".json,application/json" hidden>'+
    act('sample','Example from notes','map')+'</div><div><textarea aria-label="Trail pack JSON" aria-describedby="trailStatus"'+
    (draft?.error?' aria-invalid="true"':'')+' placeholder="Paste a trail pack here" spellcheck="false" id="trailText" maxlength="'+trailLimit+'">\n'+esc(text)+'</textarea>'+
    '<p class="note" role="status" id="trailStatus" aria-atomic="true">'+esc(status)+'</p></div>'+
    '<div class="tools">'+act('preview','Preview JSON')+'<span id="trailRevert"'+(revert?'':' hidden')+'>'+act('revert','Revert edits','x')+'</span>'+
    (p?act('export','Export installed','save'):'')+'</div>'+
    '<p class="note" id="exportStatus" role="status" aria-atomic="true"></p>'+
    '<div id="trailPreview">'+preview+'</div>'+
    '<details><summary>Recipe format</summary><p>Use a title, product, count, cost and station (hand, heat or bench). Up to 12 recipes, 5 inputs per recipe and 1–8 units each.</p><p>'+trailGoods.join(' · ')+'</p></details></section></div>'
}
export function bindTrailEditor(g,host){
  const editor=host.querySelector('#trailText'),status=host.querySelector('#trailStatus')
  editor.oninput=()=>{
    editPack(g,editor.value)
    editor.removeAttribute('aria-invalid')
    if(status.textContent!==draftHint)status.textContent=draftHint
    host.querySelector('#trailRevert').hidden=false
    host.querySelector('#trailPreview').replaceChildren()
  }
}
export function showPackResult(host){
  const editor=host.querySelector('#trailText')
  const invalid=editor.hasAttribute('aria-invalid')
  if(invalid)editor.focus({preventScroll:true})
  const target=invalid?editor.parentElement:host.querySelector('[data-do="trail:install"]')
  target?.scrollIntoView({block:'nearest',behavior:'instant'})
}
export function downloadPack(g,doc){
  if(!g.trailPack)return
  return downloadJSON(doc,JSON.stringify(g.trailPack.data,null,2),'Elsewhere-trail.json')
}
