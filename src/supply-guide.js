import {items,recipesFor} from './items.js'
import {readableDistance} from './geo.js'
import {esc,icon} from './icons.js'
import {cap} from './control-labels.js'
import {preparePanel} from './panel-focus.js'
import {stamp} from './inventory-art.js'
import {studyButton} from './item-study.js'
import {shoppingPlan} from './shopping.js'
import {fieldLink} from './gather-guide.js'
import {preferNear,stopPlanner,pinStop} from './stock/errands.js'
import {trackSet,trackControls,shoppingPage} from './shopping-panel.js'
import {chancePanel,setUpChances} from './stock/chance-panel.js'
import {pocketSources} from './stock/pocket-guide.js'
import {offcuts} from './wardrobe/offcuts.js'
import {unpickLots} from './wardrobe/unpick.js'
import {benefitLine} from './recipe-panel.js'
import {guideItems,matchingGoods,carriedSalvage,outfitPieces,sourceGroups} from './stock/guide.js'
import {supplyLeads,supplyFinder} from './stock/sources.js'
import {shopRun,markShop} from './stock/checkout.js'
import {nearbyOffers,markOffer} from './stock/offers.js'
import {parcelLeads} from './stock/parcels.js'

const size=30
function locations(row,query){
  let count=0
  const more=[],main=[]
  for(const {label,list} of sourceGroups(row,query)){
    const heading='<b>'+esc(label)+'</b>'
    if(main.length<3){
      main.push('<li>'+heading+esc(list.slice(0,3).join(' · '))+'</li>')
      list.splice(0,3)
    }
    if(list.length){
      more.push('<li>'+heading+esc(list.join(' · '))+'</li>')
      count+=list.length
    }
  }
  return '<ul>'+main.join('')+'</ul>'+(count?'<details><summary>More sources ('+count+')</summary><ul>'+more.join('')+'</ul></details>':'')
}

function setPieces(g,{name,ids},selected){
  const held=ids.filter(k=>g.bag[k]).length
  return `<h4>${esc(name)} <span>${held} / ${ids.length} carried</span></h4>
    <div>${ids.map(id=>`<button data-piece="${id}" aria-pressed="${id===selected}" title="${esc(items[id].name)}" aria-label="${esc(items[id].name)}">
      ${stamp(id)}${g.bag[id]?icon('check',14):''}</button>`).join('')}</div>${trackSet(g,name)}`
}
function related(g,row,state){
  const sets=outfitPieces(row.id)
  if(!sets.length)return ''
  // Keep the current outfit as the user inspects a common cut such as
  // boots or trousers. Only draw the pieces in that outfit.
  const set=sets.find(s=>s.name===state.setName)||
    sets.find(s=>state.query.toLowerCase().includes(s.name.toLowerCase()))||sets[0]
  state.setName=set.name
  const choices=sets.length===1?'':`<select aria-label="Matching outfit" data-set>${sets.map(s=>
    `<option ${s===set?'selected':''}>${esc(s.name)}</option>`).join('')}</select>`
  return `<div class="supplySet">${choices}<section>${setPieces(g,set,row.id)}</section></div>`
}

function sign(g,offer,search=false){
  if(!offer)return ''
  const {kind,name,count,distance,price}=offer,buy=kind==='buy'
  const short=price-(g.bag.coins||0)
  const cost=price+(price===1?' coin':' coins')
  const stock=buy?count+' left'+(short>0?' · Need '+short+' more':''):'Till covers '+count
  return `<section class="supplyLead supplyOffer">
    <div><small>${buy?'For sale today':'Wanted today'} · ${readableDistance(Math.sqrt(distance))}</small>
    <strong>${esc(name)}</strong><span>${cost} each · ${stock}</span>${search?'<span>Also a possible search spot</span>':''}</div>
    <button class="invButton gold" data-offer="${kind}">${icon('map',17)} Mark ${buy?'seller':'buyer'}</button></section>`
}

function detail(g,row,leads,state,parcels,offers){
  const {id}=row,item=items[id],held=g.bag[id]||0,spot=leads.get(id)
  const recipes=recipesFor(g).filter(r=>g.mode!=='horde'||!r.trade)
  const makes=recipes.find(r=>r.id===id),uses=recipes.filter(r=>r.cost[id]).length
  const parcel=parcels.get(id)
  const sale=offers.buy.get(id)
  const sameDoor=target=>target&&spot&&target.p.every((x,i)=>x===spot.p[i])
  const local=spot&&!sameDoor(parcel)&&!sameDoor(sale)?`<section class="supplyLead">
    <div><small>Possible source · ${readableDistance(Math.sqrt(spot.distance))}</small><strong>${esc(spot.name)}</strong>
      ${spot.vehicle?`<span>Stand beside it · ${cap('boot')} Open ${spot.vehicle}</span>`:''}</div>
    <button class="invButton gold" data-pin>${icon('map',17)} Mark on map</button></section>`:''
  const posted=parcel?`<section class="supplyLead supplyParcel">
    <div><small>In a parcel · ${readableDistance(Math.sqrt(parcel.distance))}</small>
    <strong>${esc(parcel.name)}</strong><span>${esc(parcel.title)} · ${parcel.count} waiting</span></div>
    <button class="invButton gold" data-delivery>${icon('map',17)} Mark parcel</button></section>`:''
  const buyer=sign(g,offers.sell.get(id)),seller=sign(g,sale,sameDoor(sale))
  const notices=state.scope==='sell'?buyer+seller+local:state.scope==='buy'?seller+buyer+local:local+seller+buyer
  const objects=carriedSalvage(g.bag,id)
  const carried=objects.length?`<section><h3>Dismantle from your pack</h3><div class="supplyActions salvageParts">
    ${objects.map(key=>`<button class="invButton" data-piece="${key}">${stamp(key)}${esc(items[key].name)} · +${items[key].salvage[id]}</button>`).join('')}
    </div></section>`:''
  const spares=Object.keys(g.bag).filter(k=>offcuts[k]?.[id]&&unpickLots(g,k).length)
  const cloth=spares.length?`<section><h3>Unpick a spare from your pack</h3><div class="supplyActions salvageParts">
    ${spares.map(key=>`<button class="invButton" data-piece="${key}">${stamp(key)}${esc(items[key].name)} · +${offcuts[key][id]}</button>`).join('')}
    </div></section>`:''
  const pair=item.packet||item.sows
  const actions=`<div class="supplyActions">
    ${trackControls(g,'item',id)}
    ${fieldLink(g,id)}
    ${pair?`<button class="invButton" data-piece="${pair}">${icon('tree',17)} ${esc(items[pair].name)}</button>`:''}
    ${makes?`<button class="invButton" data-do="supplyRecipe:${makes.key??id}">${icon('craft',17)} How to make</button>`:''}
    ${uses?`<button class="invButton" data-do="supplyUses:${id}">Used in ${uses} ${uses===1?'recipe':'recipes'}</button>`:''}
    ${item.souvenir&&state.from!=='journal'?`<button class="invButton" data-do="keepsake:${id}">View collection</button>`:''}
    ${held?`<button class="invButton" data-do="supplyInspect:${id}">View in pack</button>`:''}
    </div>`
  return `<div class="supplyHero">${studyButton(g,id)}<div><small>${esc(row.group)} · ${item.weight.toFixed(2)} kg</small>
    <h2>${esc(item.name)}</h2><strong>${held?held+' in your pack':'Not carried'}</strong></div></div>
    <p>${esc(item.note||'')}</p>${benefitLine(item,true)}${posted}${notices}${actions}${carried}${cloth}
    <h3>Where to look</h3>${locations(row,state.query)}${chancePanel(g,id)}${pocketSources(id)}${related(g,row,state)}`
}

export function supplyGuide(app){
  const host=document.getElementById('panel'),g=app.game
  const state=app.supplyPage
  const restore=preparePanel(host,state.list?'shopping':'supplies')
  const posted=state.list?parcelLeads(g):null
  const plan=state.list&&g.shopping?.length?shoppingPlan(g):null
  const planner=plan?stopPlanner(plan,posted,g.skill('forage')):null
  const run=plan?shopRun(g,plan):null
  if(planner)state.near??=preferNear(g)
  let find=supplyFinder(g,planner?.visit),leads,parcels,offers=state.list?null:nearbyOffers(g)
  const stops=planner?.stops(state.near)??[]
  const groups=[...new Set(guideItems().map(r=>r.group))]
  const tabs=['',...groups].map(key=>`<button type="button" data-category="${key}">${key||'All'}</button>`).join('')
  host.hidden=false
  host.innerHTML=`<section class="locker supplyBook" role="dialog" aria-modal="true" aria-label="Supply guide">
    <header class="invBar"><div><span class="invInlay">${icon('compass',20)} Supply guide</span>
      <span>${guideItems().length} items</span></div>
      <nav><button data-switch-list>${state.list?'All items':'List'+(g.shopping?.length?' · '+g.shopping.length:'')}</button><button data-do="close">Back to ${state.from==='craft'?'crafting':state.from==='journal'?'journal':state.from==='loot'?'search':'inventory'} ${cap('back')}</button></nav></header>
    ${state.list?shoppingPage(g,find(''),posted,stops,state,run):`<div class="supplyBody">
      <section class="invPane supplyIndex" aria-label="Browse items">
        <div class="supplySearch">
          <input type="search" spellcheck="false" maxlength="64" placeholder="Search by item, outfit or source" aria-label="Search by item, outfit or source" value="${esc(state.query)}">
          <select aria-label="Limit items"><option value="">All sources</option><option value="local">Nearby sources</option><option value="buy">For sale today</option><option value="sell">Wanted today</option><option value="carried">In my pack</option><option value="parcels">In my parcels</option></select>
        </div>
        <nav class="supplyTabs" aria-label="Category">${tabs}</nav>
        <div class="supplyResults invScroll" role="group" aria-label="Items"></div>
        <footer><button data-page="-1">Previous</button><span role="status"></span><button data-page="1">Next</button></footer>
      </section>
      <article class="invPane supplyDetail invScroll" aria-label="Item details"></article>
    </div>`}
    <footer>${icon('map',16)} Possible sources vary. Shop signs change at midnight. Trade in person at the counter.</footer>
  </section>`
  const root=host.querySelector('.supplyBook'),$=s=>root.querySelector(s)
  for(const switcher of root.querySelectorAll('[data-switch-list]'))switcher.onclick=()=>{
    state.list=!state.list
    supplyGuide(app)
    if(state.list){
      const view=host.querySelector('.shoppingViews [aria-pressed=true]')
      const next=view?.getClientRects().length?view:host.querySelector('.listTargets button')
      next?.focus()
    }else host.querySelector('input')?.focus()
  }
  if(state.list){
    const body=$('.shoppingBody')
    const views=root.querySelectorAll('.shoppingViews button')
    function selectSide(side){
      state.listSide=body.dataset.side=side
      for(const b of views)b.setAttribute('aria-pressed',String(b.dataset.side===side))
    }
    for(const b of views)b.onclick=()=>selectSide(b.dataset.side)
    // If the window narrows, keep the side the player was using.
    body.addEventListener('focusin',e=>{
      const pane=e.target.closest('.invPane')
      if(pane)selectSide(pane.id==='listMaterials'?'materials':'targets')
    })
    const redraw=(focus,changed=false)=>{
      state.updated=changed
      supplyGuide(app)
      const next=host.querySelector(focus)
      next?.focus({preventScroll:true})
      if(next)next.closest('.invScroll').scrollTop=0
    }
    const night=$('[data-toggle-night]')
    if(night)night.onclick=()=>{
      state.stopsOpen=state.shopsOpen=false
      state.nightOpen=!state.nightOpen
      redraw('[data-toggle-night]')
    }
    const toggle=$('[data-toggle-stops]')
    if(toggle)toggle.onclick=()=>{
      state.nightOpen=false
      state.shopsOpen=false
      state.stopsOpen=!state.stopsOpen
      redraw('[data-toggle-stops]')
    }
    const shops=$('[data-toggle-shops]')
    if(shops)shops.onclick=()=>{
      state.nightOpen=false
      state.stopsOpen=false
      state.shopsOpen=!state.shopsOpen
      redraw('[data-toggle-shops]')
    }
    for(const b of root.querySelectorAll('[data-mark-shop]'))b.onclick=()=>{
      if(!markShop(g,run.stops[Number(b.dataset.markShop)]))redraw('[data-toggle-shops]',true)
      else app.show('map')
    }
    for(const b of root.querySelectorAll('[data-near]'))b.onclick=()=>{
      state.near=b.dataset.near==='1'
      redraw('[data-near="'+b.dataset.near+'"]')
    }
    for(const b of root.querySelectorAll('[data-stop]'))b.onclick=()=>{
      if(!pinStop(g,stops[Number(b.dataset.stop)],state.near))redraw('[data-toggle-stops]',true)
      else app.show('map')
    }
    state.updated=false
    for(const b of root.querySelectorAll('[data-look]'))b.onclick=()=>{
      state.scope=state.group=state.query=''
      state.id=b.dataset.look
      state.list=false
      state.setName=null
      supplyGuide(app)
      host.querySelector('.supplyResults [aria-pressed=true]')?.focus()
    }
    restore()
    return
  }
  const search=$('input'),scope=$('select'),grid=$('.supplyResults'),article=$('article')
  scope.value=state.scope
  let matches,selected
  function choose(row){
    selected=row
    state.id=row?.id
    for(const b of grid.querySelectorAll('[data-good]'))b.setAttribute('aria-pressed',String(b.dataset.good===state.id))
    article.innerHTML=row?detail(g,row,leads,state,parcels,offers):'<p>Choose another category or search term to see more items.</p>'
    if(row)setUpChances(article,g,row.id)
    const set=article.querySelector('[data-set]')
    if(set)set.onchange=()=>{
      state.setName=set.value
      const match=outfitPieces(row.id).find(s=>s.name===set.value)
      article.querySelector('.supplySet section').innerHTML=setPieces(g,match,row.id)
    }
    article.scrollTop=0
  }
  function showPage(page){
    const start=page*size,visible=matches.slice(start,start+size)
    for(const b of root.querySelectorAll('[data-category]'))b.setAttribute('aria-pressed',String(b.dataset.category===state.group))
    grid.innerHTML=visible.map(({id})=>`<button data-good="${id}" aria-label="${esc(items[id].name)}">${stamp(id)}
      <span>${esc(items[id].name)}</span>${g.bag[id]?`<b>× ${g.bag[id]}</b>`:''}${leads.has(id)||offers.buy.has(id)||offers.sell.has(id)?icon('map',15):''}</button>`).join('')||
      '<p class="supplyEmpty">No matches. <button data-reset>Show all items</button></p>'
    grid.scrollTop=0
    $('[data-page="-1"]').disabled=!start
    $('[data-page="1"]').disabled=start+size>=matches.length
    $('[role=status]').textContent=matches.length?(start+1)+'–'+(start+visible.length)+' of '+matches.length:'0 items'
    choose(visible.find(row=>row.id===state.id)||visible[0])
    grid.querySelector('[aria-pressed=true]')?.scrollIntoView({block:'nearest'})
  }
  function filter(keep=false){
    state.query=search.value
    state.scope=scope.value
    leads=find(state.query)
    parcels=parcelLeads(g)
    matches=matchingGoods({...state,bag:g.bag,leads,parcels,offers})
    state.inspectIds=matches.map(row=>row.id)
    if(!keep)state.id=null
    showPage(Math.floor(Math.max(0,matches.findIndex(row=>row.id===state.id))/size))
  }
  search.oninput=scope.onchange=()=>{state.setName=null;filter()}
  grid.onkeydown=e=>{
    const move={ArrowLeft:-1,ArrowRight:1,ArrowUp:-1,ArrowDown:1}[e.key]
    if(!move||!e.target.dataset.good)return
    e.preventDefault()
    const columns=getComputedStyle(grid).gridTemplateColumns.split(' ').length
    const step=move*(e.key==='ArrowLeft'||e.key==='ArrowRight'?1:columns)
    const next=matches.findIndex(row=>row.id===e.target.dataset.good)+step
    if(!matches[next])return
    state.id=matches[next].id
    if(Math.floor(next/size)!==Math.floor(matches.indexOf(selected)/size))showPage(Math.floor(next/size))
    else choose(matches[next])
    grid.querySelector('[aria-pressed=true]')?.focus()
  }
  search.onkeydown=e=>{
    if(e.key!=='Enter'||!selected)return
    e.preventDefault()
    grid.querySelector('[aria-pressed=true]')?.focus()
  }
  root.onclick=e=>{
    const b=e.target.closest('button')
    if(!b)return
    const data=b.dataset
    if(data.category!==undefined){state.group=data.category;filter()}
    if(data.page){
      const page=Math.floor(matches.indexOf(selected)/size)+Number(data.page)
      showPage(page)
      grid.querySelector('[aria-pressed=true]')?.focus()
    }
    if(data.good)choose(matches.find(r=>r.id===data.good))
    if(data.reset!==undefined||data.piece){
      search.value=scope.value=state.group=''
      state.id=data.piece
      filter(true)
      grid.querySelector('[aria-pressed=true]')?.focus()
    }
    if(data.offer&&selected){
      if(markOffer(g,offers[data.offer].get(selected.id)))app.show('map')
      else{
        offers=nearbyOffers(g)
        filter(true)
        $('[role=status]').textContent='Shop offers updated'
      }
      return
    }
    const delivery=data.delivery!==undefined
    if((data.pin!==undefined||delivery)&&selected){
      const old=(delivery?parcels:leads).get(selected.id)
      const lead=(delivery?parcelLeads(g):supplyLeads(g,state.query)).get(selected.id)
      if(!lead||lead.key!==old?.key||lead.p.some((x,i)=>x!==old.p[i])){
        find=supplyFinder(g)
        filter(true)
        return
      }
      g.marker=lead.p.slice()
      g.route=g.directions=null
      app.show('map')
    }
  }
  filter(true)
  restore()
  if(!state.opened&&window.innerWidth>720)search.focus({preventScroll:true})
  state.opened=true
}
