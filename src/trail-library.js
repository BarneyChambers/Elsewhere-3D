import {GENERATOR_ID} from '../Elsewhere/src/revision.js'
import {checkTrail,readTrail,trailFormat,trailGoods,trailLimit} from '../Elsewhere/app/trail-pack.js'
import {dist,readableDistance} from './geo.js'
import {esc,button} from './icons.js'
import {items} from './items.js'

// An imported draft never touches a survivor until the player confirms it.
// The installed data belongs to that save alone and never changes global recipes.
const drafts=new WeakMap()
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
export function previewPack(g,text){
  try{
    const data=readTrail(text,g.seed,GENERATOR_ID)
    drafts.set(g,{data,text:JSON.stringify(data,null,2)})
    return true
  }catch(error){
    drafts.set(g,{error:error.message,text:typeof text==='string'?text.slice(0,trailLimit):''})
    return false
  }
}
export async function readPackFile(g,file){
  if(!file||file.size>trailLimit){drafts.set(g,{error:'Choose a JSON file up to 32 KiB.'});return}
  try{previewPack(g,await file.text())}
  catch{drafts.set(g,{error:'Could not read this file.'})}
}
export function packAction(g,cmd){
  if(g.dead||g.health<=0||g.benchmark||g.mode==='horde')return false
  if(cmd==='sample'){previewPack(g,JSON.stringify(localTrail(g)));return false}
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
  if(dist(g.p,stop.p)>15){g.message('Move within 15 m of this stop');return false}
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
  const buttons=enabled&&data.stops[next]?act('mark','Map next stop','map')+act('stamp','Check in · 15 m','check'):''
  return card(data)+'<p>'+(enabled?'Enabled':'Disabled')+(data.stops.length?' · '+next+' visited':'')+'</p>'+
    '<div class="tools">'+buttons+(enabled&&data.recipes.length?act('recipes','Pack recipes','craft'):'')+
    act('toggle',enabled?'Disable':'Enable')+(enabled?'':act('remove','Remove','x'))+'</div>'+route
}
export function trailPanel(g){
  const draft=drafts.get(g),p=g.trailPack,data=draft?.data
  const preview=data?card(data)+data.recipes.map(r=>'<p>'+esc(r.title)+' · '+esc(r.station)+' · '+
    Object.entries(r.cost).map(([id,n])=>n+' × '+esc(items[id].name)).join(' + ')+' → '+r.count+' × '+esc(items[r.product].name)+'</p>').join('')+
    '<div class="tools">'+act('install',p?'Replace pack and progress':'Enable pack','check','primary')+act('cancel','Cancel','x')+'</div>':''
  const text=draft?.text??(p?JSON.stringify(p.data,null,2):'')
  return '<div class="fieldLog"><section>'+routePanel(g)+'</section><section class="packEditor"><small>Data-only mods · '+esc(g.seed)+'</small>'+
    '<h3>Trail packs</h3><p>Export installed includes the seed, title, stop names, positions and recipes. The file leaves out your progress and unsaved edits.</p><div class="tools">'+act('open','Open JSON','load')+'<input type="file" id="trailFile" accept=".json,application/json" hidden>'+
    act('sample','Example from notes','map')+'</div><textarea aria-label="Trail pack JSON" placeholder="Paste a trail pack here" spellcheck="false" id="trailText" maxlength="'+trailLimit+'">'+esc(text)+'</textarea>'+
    '<div class="tools">'+act('preview','Preview JSON')+(p?act('export','Export installed','save'):'')+'</div>'+
    '<p role="status">'+esc(draft?.error||'One pack per survivor. Only the previewed data is installed.')+'</p>'+preview+
    '<details><summary>Recipe format</summary><p>Use a title, product, count, cost and station (hand, heat or bench). Up to 12 recipes, 5 inputs per recipe and 1–8 units each.</p><p>'+trailGoods.join(' · ')+'</p></details></section></div>'
}
export function downloadPack(g,doc){
  if(!g.trailPack)return
  const url=URL.createObjectURL(new Blob([JSON.stringify(g.trailPack.data,null,2)],{type:'application/json'}))
  const a=doc.createElement('a')
  a.href=url;a.download='Elsewhere-trail.json';a.click()
  setTimeout(()=>URL.revokeObjectURL(url),30000)
}
