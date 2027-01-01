import {firstExpiry,packAt} from './food/freshness.js'
import {phrase} from './message-format.js'
import {equipmentComparison} from './equipment-comparison.js'
import {groundName} from './stock/loose.js'
import {chooseAmount} from './quantity.js'
import {inScope,lootCounts,moveAmount,transferPlan,neededItems} from './transfer-plan.js'
import {preparePanel,watchOverflow} from './panel-focus.js'
import {consumptionWarning} from './condition-guide.js'
import {weaponRoom} from './weapon-room.js'
import {observeVicinity} from './weapon-quest.js'
import {sip} from './food-props.js'
import {packAction} from './server-actions.js'
import {sowingPlan} from './fieldwork.js'
import {priceContext,appraise,saleSummary,lootOrder,itemMass} from './appraisal.js'
import {esc,icon} from './icons.js'
import {stamp,packStamp} from './inventory-art.js'
import {unpickButton} from './wardrobe/unpick-panel.js'
import {printButton} from './wardrobe/printing-panel.js'
import {studyButton} from './item-study.js'
import {picker,dyeName} from './wardrobe/fabric-picker.js'
import {dyeKey,fabricForCell,selectDye,withDye} from './wardrobe/fabric-stack.js'
import {visibleWardrobe} from './wardrobe/gameplay.js'
import {outfitPlan} from './wardrobe/dressing.js'
import {garments} from './wardrobe/catalogue.js'
import {coversEquipment,hiddenBy} from './wardrobe/ratings.js'
import {stackNote,takeAllNote} from './wardrobe/recovery.js'
import {autoWear,items,weight} from './items.js'
import {rack} from './field-kit.js'
import {actionSlots,packWeight} from './hud.js'
import {canUse,bindable,binding,bindAction,slotLabel,actionName,needsHands,inHands} from './action-bar.js'
import {cap,keyText} from './control-labels.js'
import {incomingSpace,packing,placeStack,roomFor,slotBonus,shoulder,stackSize,storedCount,onRack} from './packing.js'
import {canWear,collectNearby,takeNearby,takeInHands,vicinity,wearSet} from './vicinity.js'
import {showPackStage} from './pack-stage.js'
import {packCare} from './recovery-panel.js'
import {benefitLine,ingredientIn} from './recipe-panel.js'
import {garmentNote} from './garment-care.js'
import {gearLabels as titleOf,accessorySlots} from './wardrobe/loadout.js'

// Empty sockets use the game's own equipment silhouettes. Only the actual
// worn item gets inventory actions or adds capacity.
const sockets={
  head:'found_snapback',eyes:'found_shades',face:'found_surgicalMask',body:'jacket',back:'pack',
  armour:'vest',hands:'gloves',waist:'found_belt',legs:'cargo',feet:'boots'
}
const weapon=i=>i.slot==='gun'||i.slot==='blade'
const handIcon='<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 27c-2-3-3-5-5-8l-2-3c-1-3 2-4 4-2l3 3V7a2 2 0 0 1 4 0v6-9a2 2 0 0 1 4 0v9-7a2 2 0 0 1 4 0v8-4a2 2 0 0 1 4 0v8c0 4-2 7-3 9v2H11zM10 17c3 0 6 2 6 5"/></svg>'
const meta=id=>slotBonus(id)?'+'+slotBonus(id)+' slots':items[id].group
const flag=(v,attr)=>v?' '+attr:''
const clickable=(text,code,label=text,style='',disabled=false)=>`<button class="invButton ${style}" data-inv="${code}" aria-label="${esc(label)}"${style==='handTake'?' title="'+esc(label)+'"':''}${disabled?' disabled':''}>${text}</button>`
const amount=n=>n>1?' × '+n:''
function gear(g,selection,outfit){
  const inPack=new Set(Object.keys(g.bag).map(id=>items[id]?.slot))
  const extra=['neck',...accessorySlots].filter(key=>!Object.hasOwn(sockets,key)&&(g.equip[key]||inPack.has(key)))
  return [...Object.keys(sockets),...extra].map(slot=>{
    const id=g.equip[slot]
    const filled=!!(id&&g.bag[id]&&items[id])
    // The visible base layer reserves no space. Keep its drop target
    // available and only offer inventory actions for owned items.
    const base=!filled&&outfit.findLast(i=>coversEquipment(i.id,slot))
    const name=filled?items[id].name:base?'Base outfit':'Empty'
    const label=titleOf[slot]
    const note=base?garments[base.id].name+' · Appearance only. No equipment bonuses.':filled?hiddenBy(outfit,id):''
    const hint=label+' · '+name+(note?' · '+note:'')
    const state=filled?`data-held="${id}" data-inv="pick:${id}" draggable="false"`:''
    return `<button class="wearSlot ${filled?'filled':''} ${filled&&id===selection?'selected':''}" data-zone="wear" data-slot="${slot}" ${state}
      aria-label="${esc(hint)}" title="${esc(hint)}" ${filled?'':'aria-disabled="true" tabindex="-1"'}>
      ${filled?packStamp(g,id):'<span class="seam">'+(sockets[slot]?stamp(sockets[slot]):icon('plus'))+'</span>'}
      <small>${slot==='hands'?'Gloves':slot==='armour'?'Armour':label}</small>${slotBonus(id)?'<b>+'+slotBonus(id)+'</b>':''}</button>`
  }).join('')
}
function priceSort(sort){
  const options=[['','Nearby'],['unit','Value'],['rate','Per kg']]
  return `<div class="priceSort"><div role="group" aria-label="Sort nearby items">${options.map(([key,label])=>
    `<button data-inv="sort:${key}" aria-pressed="${sort===key}" title="${key?'Highest coin value '+(key==='rate'?'per kilogram':'per item')+' first':'Closest containers first'}">${label}</button>`).join('')}</div>
    <span>${icon('coins',17)} ${sort==='rate'?'Coins/kg':'Coins each'}</span></div>`
}
export function dressButton(g,f,bag,index){
  const plan=outfitPlan(g,f,bag)
  if(!plan)return ''
  const {ids,mass,key,reason,replacements}=plan
  const names=ids.map(id=>items[id].name).join(', ')
  const note=reason||[ids.length+' pieces',itemMass(mass),replacements&&replacements+' to pack',
    ids.some(id=>stackNote(g,f,id))&&'Keeps your stack colours'].filter(Boolean).join(' · ')
  const command=index===undefined?`data-do="dress:${key}"`:`data-inv="outfit:${index}:${key}"`
  return `<button class="wearSet" ${command} title="${esc(names)}" ${reason?'disabled':''}
    aria-label="${esc('Wear set · '+names+' · '+note)}"><strong>Wear set</strong><span>${esc(note)}</span></button>`
}
function takeScope({supplies,clothing,needed},scope){
  if(!scope&&!needed&&!(supplies&&clothing))return ''
  const filters=[['all','All',supplies+clothing]]
  if(supplies&&clothing||scope==='clothing'||scope==='supplies')filters.push(['supplies','Supplies',supplies],['clothing','Clothing',clothing])
  if(needed||scope==='needed')filters.push(['needed','List',needed])
  return `<div class="takeScope" role="group" aria-label="Filter nearby stacks">${filters.map(([key,label,n])=>
    `<button data-inv="filter:${key}" aria-pressed="${(scope||'all')===key}" aria-label="${label} · ${n} stack${n===1?'':'s'}">${label} <b>${n}</b></button>`).join('')}</div>`
}
function nearby(g,sources,valueOf,sort,selected,scope){
  g=packAt(g)
  const incoming=incomingSpace(g)
  const sections=lootOrder(sources,valueOf,sort).map(({index,ids})=>{
    const {f,bag,distance,full}=sources[index]
    const load=f.capacity?weight(full??bag):0
    const storage=f.capacity?load.toFixed(1)+' / '+f.capacity+' kg':null
    const plan=f.storage&&g.bag[selected]&&transferPlan(g,f,full??bag,selected,true,{storageLoad:load})
    const limit=plan?.reason&&(plan.max?phrase('inventory.partial','{max} fit · {reason}',{max:plan.max,reason:plan.reason}):plan.reason)
    const stow=plan&&[stackNote(g,f,selected,true),limit].filter(Boolean).join(' · ')
    const label=plan?phrase('inventory.stow','Stow {item}',{item:items[selected].name}):'Stow selected item'
    const rows=ids.map(id=>{
      const i=items[id],count=bag[id],direct=count===1&&autoWear(g,id,f)
      const estimate=!direct&&incoming(id,count)
      const n=direct?Number(canWear(g,id)):estimate.max
      const fit=!direct&&i.slot&&g.equip[i.slot]!==id&&canWear(g,id)
      const comparison=equipmentComparison(g,id,'source')
      const block=direct?!n&&roomFor(g,{[id]:1},{...g.equip,[i.slot]:id}):estimate.reason
      const value=valueOf(id),{unit,rate,label,price,tone,status,tracking}=value
      const text=itemMass(count*i.weight)
      const amountLabel=unit?Math.round(sort==='rate'?rate:unit):'—'
      const note=stackNote(g,f,id)
      const help=[tracking,direct?'Take and equip':'',note,label,price,unit&&!value.cash?Math.round(rate)+' coins/kg':'',status!==label?status:'',i.note,comparison,block].filter(Boolean).join(' · ')
      return `<div class="vicRow" data-loot="${index}:${id}" data-worth="${tone}" draggable="false">
        <button data-inv="take:${index}:${id}" aria-label="Take ${esc(i.name+amount(count)+' · '+help)}" title="${esc(help)}" class="vicTake">
          ${packStamp(g,id,undefined,f)}<span>${esc(i.name)}<b>${amount(count)}</b><small><strong class="lootTag">${direct?'Take and equip':label}</strong> · <span class="lootMass">${text}</span>${n<count?' · '+(n?n+' fit':'Full'):''}</small>
          ${tracking?'<small class="trackedFind">★ '+esc(tracking)+'</small>':''}
          ${comparison?'<small class="gearCompare">'+esc(comparison)+'</small>':''}
          ${block?'<small class="packLimit">'+esc(block)+'</small>':''}</span>
          <em class="vicBid">${unit?icon('coins',16):''}${amountLabel}</em>
          ${note?'<small class="stackNote">'+esc(note)+'</small>':''}
        </button>
        <div class="vicControls">
          ${(!weapon(i)||!fit)&&!(id==='wall'&&f.id==='drop/camp-kit')?clickable(handIcon,'carry:'+index+':'+id,'Move '+i.name+' to hands from '+groundName(g,f),'handTake'):''}
          ${count>1?clickable('Qty','amount:'+index+':'+id,'Choose how many '+i.name+' to take from '+groundName(g,f),'moveCount'):''}
          ${fit?clickable('Equip','wear:'+index+':'+id,'Equip '+i.name+' from '+groundName(g,f)+(note?' · '+note:''),'smallGold'):''}
        </div>
      </div>`
    }).join('')
    return `<section class="vicSource" data-source-id="${esc(f.id)}" ${f.storage?'data-zone="store" data-source="'+index+'"':''}>
      <details open data-section="source-${esc(f.id)}"><summary class="invSub"><strong>${esc(groundName(g,f)||'Supplies')}</strong><small>${storage||distance.toFixed(1)+' m'}</small></summary>
      ${f.storage?`<div class="depositRow" data-item="${esc(selected||'')}"><button class="deposit" data-inv="deposit:${index}"${plan?.max?'':' disabled'}>${icon('pack',15)}<span>${esc(label)}${stow?'<br><small class="stackNote">'+esc(stow)+'</small>':''}</span></button>
        ${g.bag[selected]>1?clickable('Qty','storeAmount:'+index,'Choose how many '+items[selected].name+' to stow in '+f.name,'moveCount',!plan.max):''}</div>`:''}
      ${scope==='needed'?'':dressButton(g,f,bag,index)}
      ${rows}</details>
    </section>`
  }).join('')
  if(!sections&&scope)return `<div class="noVic filtered" role="status"><strong>No ${scope==='needed'?'listed items':scope} in reach</strong>${clickable('Show all','filter:all','Show all nearby items')}</div>`
  return sections||`<div class="noVic">${icon('compass',32)}<strong>Nothing in reach</strong><span>Move closer to supplies, furniture or a parked vehicle.</span></div>`
}
function slots(g,selection,groups,valueOf,expanded){
  const columns=6
  let expandable=false
  const grids=groups.map(group=>{
    // Preserve actual cell numbers, including a stack at the far end of a
    // bag. Keep the next free row available as a drop target in each grid.
    const rows=new Set(),next=group.cells.indexOf(null)
    let count=0
    group.cells.forEach((stack,index)=>{
      if(stack)count++
      if(stack||index===next)rows.add(Math.floor(index/columns))
    })
    if(rows.size<Math.ceil(group.size/columns))expandable=true
    return `<details open data-section="cargo-${group.id}" class="pockets ${group.id==='overflow'?'excess':''}">
      <summary class="invSub"><strong>${esc(group.name)}</strong><small>${count} / ${group.size}</small></summary>
      <div class="itemGrid">${group.cells.map((stack,index)=>{
        if(!expanded&&!rows.has(Math.floor(index/columns)))return ''
        const cell=group.start+index
        if(!stack)return '<span class="packSlot free" data-cell="'+cell+'"></span>'
        const {id,n}=stack,i=items[id]
        const value=valueOf(id),eq=i.slot&&g.equip[i.slot]===id
        const shade=fabricForCell(g,stack,eq),current=!shade||dyeKey(shade)===dyeKey(g.fabrics[id])
        const hint=i.name+amount(n)+(shade?' · '+dyeName(shade):'')+(autoWear(g,id)?' · Click to equip':eq&&!current?' · Swap fabric':'')+' · '+value.label+' · '+value.price
        return `<button class="packSlot${flag(id===selection&&current,'selected')}${flag(eq&&!shade,'worn')}" ${shade?'data-dye="'+dyeKey(shade)+'" ':''}data-worth="${value.tone}" title="${esc(hint)}" data-cell="${cell}" draggable="false" data-inv="pick:${id}" data-held="${id}" aria-label="${esc(hint)}">
          ${packStamp(g,id,i.icon,undefined,shade)}${n>1?'<b>'+n+'</b>':''}${slotBonus(id)?'<em>+'+slotBonus(id)+'</em>':''}
        </button>`
      }).join('')}</div></details>`
  }).join('')
  function section(title,ids,test=false){
    return `<details open data-section="rack-${title}"><summary class="invSub"><strong>${title}</strong><small>${test?'No pocket space used':ids.filter(k=>g.bag[k]).length+' / '+ids.length}</small></summary>
    <div class="shoulders">${ids.map(id=>g.bag[id]?
      `<button class="shoulderSlot${flag(id===selection,'selected')}${flag(inHands(g)===id,'worn')}" data-inv="pick:${id}" data-held="${id}" draggable="false">
      ${stamp(id)}<span>${items[id].name}${test?amount(onRack(id,g.bag,true,g.loan,g.loanCount)):''}</span>${binding(g,id)?'<kbd>'+esc(binding(g,id))+'</kbd>':''}</button>`:'<div class="shoulderSlot empty">Empty</div>').join('')}</div></details>`
  }
  const hook=g.bag.lantern?section('Belt hook',['lantern']):''
  const html=grids+hook+section('Shoulders',shoulder)+(g.testKit?section('Playtest rack',Object.keys(rack).concat(g.loan||[]),true):'')
  return {html,expandable}
}
function itemVerb(g,id){
  const i=items[id]
  if(id==='seed')return 'Sow'
  if(i.place)return 'Place'
  if(i.slot)return g.equip[i.slot]===id?'Remove':'Equip'
  return i.action||(i.group==='Provisions'?(sip(id)?'Drink':'Eat'):'Use')
}
function useButton(g,id,warning){
  const verb=itemVerb(g,id)
  return clickable(warning?verb+' anyway':verb,'use:'+id,verb+' '+items[id].name+(warning?' · '+warning:''),'gold')
}
function hands(g){
  const id=inHands(g),i=items[id]
  const header=`<div class="invHead"><h2>Hands</h2>${i&&binding(g,id)?'<kbd>'+esc(binding(g,id))+'</kbd>':''}</div>`
  if(!i)return header+`<div class="handsEmpty">${handIcon}<span>Drag an item here</span></div>`
  const warning=consumptionWarning(g,i)
  const name=esc(i.name)
  const use=canUse(i)&&!weapon(i)
  return header+`<div class="handsItem">
    <button class="inGrip" data-inv="pick:${id}" data-held="${id}" draggable="false" aria-label="Inspect ${name} in hands">
      ${packStamp(g,id)}<span><strong>${name}</strong>
      <small>${needsHands(id)?'Hold left mouse to '+esc(itemVerb(g,id).toLowerCase())+' in play':esc(meta(id))}</small></span>
    </button>
    <div class="invActions">${use?useButton(g,id,warning):''}${clickable('Stow','hold:'+id,'Stow '+i.name)}</div>
    ${warning?'<p class="riskNote" role="status">'+esc(warning)+'</p>':''}
  </div>`
}
function vital(key,label,value,bar=false){
  const n=Math.round(Math.max(0,Math.min(100,value)))
  return `<span class="packVital${flag(n<20,'critical')}" role="meter" aria-label="${label}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${n}" title="${label} · ${n}%">
    ${icon(key,22)}${bar?'<i><b style="width:'+n+'%"></b></i>':''}<strong>${n}%</strong></span>`
}
function detail(g,id,valueOf,outfit){
  if(id==='torch')return `<div class="invInspect"><div class="invIdentity">${stamp(id)}<div><h3>Torch</h3>
    <small>${Math.round(g.charge)}% charge</small></div></div><p>Press ${keyText('torch')} to toggle the torch, or assign it to a slot below.</p></div>`
  const i=items[id]
  if(!i)return ''
  const value=valueOf(id)
  const n=g.bag[id],worn=i.slot&&g.equip[i.slot]===id
  const care=garmentNote(g,id),cover=worn&&hiddenBy(outfit,id)
  const warning=consumptionWarning(g,i)
  const comparison=equipmentComparison(g,id)
  const held=inHands(g)===id
  const canHold=!held&&!weapon(i)&&!worn
  const use=!held&&!needsHands(id)&&canUse(i)
  const dates=g.perishable[id]
  const freshness=i.perish&&dates!=null?(Array.isArray(dates)?' · Oldest · ':' · ')+Math.max(0,Math.ceil((firstExpiry(dates)-g.clock)/60))+' h left':''
  const batches=Array.isArray(dates)?`<details class="foodDates"><summary>${dates.length} batches · Oldest used first</summary>
    ${dates.map(([time,count])=>`<span>${count} × ${esc(i.name)} · ${Math.max(0,Math.ceil((time-g.clock)/60))} h left</span>`).join('')}</details>`:''
  const supply=i.slot==='gun'?' · '+(g.bag.ammo||0)+' ammo':''
  return `<div class="invInspect"><div class="invFacts" data-item="${id}" role="group" aria-label="Item details">
    <div class="invIdentity">${studyButton(g,id)}<div><h3>${esc(i.name)}${amount(n)}</h3>
      <small>${meta(id)} · ${itemMass(n*i.weight)}${freshness}${supply}</small></div></div>
    ${batches}
    ${comparison?'<p class="gearCompare">'+esc(comparison)+'</p>':''}
    ${picker(g,id)}
    <div class="saleNote" data-worth="${value.tone}">${value.unit?icon('coins',17):''}<span>${esc(saleSummary(g,id,value))}</span></div>
    <p>${cover?'<strong>'+esc(cover)+'</strong><br>':''}${esc(id==='seed'||i.sows?sowingPlan(g,id).note:i.note)}${care?'<br>'+care+' · '+keyText('journal')+' → Condition':''}</p>${i.group==='Care'?packCare(g,i):benefitLine(i)}
    ${warning&&!held?'<p class="riskNote" role="status">'+esc(warning)+'</p>':''}
    </div><div class="invActions">
    ${use?useButton(g,id,warning):''}
    ${canHold?clickable('Take in hands','hold:'+id,'Take '+i.name+' in hands',use?'':'gold'):''}
    ${printButton(g,id)}${unpickButton(g,id)}
    ${i.souvenir?`<button data-do="keepsake:${id}" class="invButton gold">View collection</button>`:''}
    ${ingredientIn(id,g)?clickable('Recipes','recipes:'+id,'Recipes using '+i.name):''}
    ${clickable(g.loan===id?'Return':'Drop','drop:'+id,'Drop '+i.name)}
    ${n>1&&g.loan!==id?stackSize(id)===1?
      clickable('Drop all × '+n,'copies:'+id+':'+n,'Drop all '+n+' copies of '+i.name):
      clickable('Drop stack','stack:'+id,'Drop stack of '+i.name):''}</div>
  </div>`
}
function inventoryHTML(g,state,near,selected,sort,scope,counts,expanded){
  const outfit=visibleWardrobe(g).items
  const context=priceContext(g),prices=new Map()
  const valueOf=id=>{
    if(!prices.has(id))prices.set(id,appraise(g,id,context))
    return prices.get(id)
  }
  const {used,limit}=state
  const grid=slots(g,selected,state.groups,valueOf,expanded)
  const region=g.street||g.town
  const available=near.some(({bag})=>Object.keys(bag).length>0)
  const bulk=takeAllNote(g,near)
  const stages=context.plan?.steps.length
  const listStatus=context.plan?.missing||(stages?'Make '+stages:'Packed')
  const take=scope==='needed'?'Take needed':scope?'Take shown':'Take all'
  const free=limit-used
  const label=free<0?(-free)+' over':free?free+' free':'Full'
  return `<div class="locker fieldInventory" role="dialog" aria-modal="true" aria-label="Inventory">
    <div class="invBar invTop"><div><span class="invInlay">${icon('compass',20)} DAY ${String(g.day).padStart(2,'0')}</span><span>${esc(region)}</span></div>
      ${packWeight(g.load,g.capacity)}
      <nav><button data-do="findGoods" class="findGoods">Find items</button><button data-inv="armory" class="armoryButton">Armoury</button><button data-do="craft">${icon('craft',16)} Crafting ${cap('craft')}</button><button data-do="journal">${icon('book',16)} Journal ${cap('journal')}</button>
      <button data-do="close" aria-label="Close inventory">Close ${cap('back')} ${icon('x',19)}</button></nav></div>
    <div class="invColumns">
      <section class="vicinity invPane" data-zone="drop" aria-label="Nearby items">
        <div class="invHead"><h2>Vicinity</h2>${available?clickable(take+' '+cap('takeAll'),'all',take+' nearby '+(scope||'items')+(bulk?' · '+bulk:''),'gold'):'<small>Within 2.75 m</small>'}</div>
        ${bulk?'<small class="stackNote">'+esc(bulk)+'</small>':''}
        ${takeScope(counts,scope)}
        ${available?priceSort(sort):''}
        <div class="invScroll" id="nearList">${context.counter?'<button type="button" class="invButton gold tradeNow" data-do="exchange">'+stamp('coins')+' Trade at the counter</button>':''}${nearby(g,near,valueOf,sort,selected,scope)}</div>
        <div class="floorTarget" data-zone="drop">${icon('load',18)} Drag here to drop</div>
      </section>
      <section class="mannequin" aria-label="Survivor">
        <div class="turntable"><canvas id="packActor" tabindex="0" aria-label="Equipped survivor. Drag or use ${keyText('modelLeft')} and ${keyText('modelRight')} to rotate."></canvas>
          <small>${icon('rotate',16)} Drag to rotate</small></div>
        <section class="handsPanel invPane" data-zone="hands" aria-label="Hands">${hands(g)}</section>
      </section>
      <section class="carried" data-zone="pack" aria-label="Equipment and storage">
        <details open class="wornGrid invPane" data-zone="wear" data-section="gear">
          <summary class="invHead"><h2>Equipment</h2></summary>
          <div class="wearGrid" role="group" aria-label="Worn equipment">${gear(g,selected,outfit)}</div>
        </details>
        <div class="invGauge">
          <span>${used} / ${limit} slots</span><span class="spaceFlag${free<=0?' atLimit':''}">${label}</span>
          ${context.plan?`<button class="listCount" data-do="findGoods:planning" aria-label="Shopping list, ${context.plan.missing} supplies missing">★ ${listStatus}</button>`:''}
          ${grid.expandable?`<button type="button" data-inv="rows" aria-controls="pocketList" aria-expanded="${expanded}">${expanded?'Compact view':'Show all slots'}</button>`:''}
        </div>
        <div class="invGaugeTrack"><i style="width:${Math.min(100,100*used/limit)}%"></i></div>
        <div class="invScroll" id="pocketList">${grid.html}</div>
      </section>
      ${detail(g,selected,valueOf,outfit)}
    </div>
    <section class="barEditor" aria-label="Edit action bar">
      <div class="bodyStats">${vital('health','Health',g.health,true)}${vital('run','Stamina',100*g.stamina/g.staminaLimit,true)}</div>
      <div class="barKeys" role="group" aria-label="Action bar. Select an item, then click a slot or press its key. Right-click to clear.">${actionSlots(g,true)}</div>
      <div class="survivalStats">${vital('food','Food',g.food)}${vital('drop','Water',g.water)}${vital('bolt','Energy',g.energy)}${vital('warm','Warmth',g.warmth)}</div>
    </section>
    <div class="invBar invBottom">
      <span role="status">${icon('pack',16)}<span id="packNote">Click to take · Shift-click for one</span></span>
      <button data-inv="pick:torch" data-shortcut="torch" draggable="false" class="torchSource${selected==='torch'?' selected':''}" aria-label="Select torch">${stamp('torch')}Torch</button>
      <span>Drag to a shortcut · Right-click to clear</span>
    </div>
  </div>`
}

export function bindNearby(g,index,id,source,one){
  if(!bindable(id)||!source?.bag[id]||!Number.isInteger(index)||!slotLabel(index))return false
  // A direct drag has a destination. Ignore the temporary automatic
  // assignment so the previous occupant does not move to an unrelated key.
  const layout=g.actionBar.slice()
  if(!takeNearby(g,source.f.id,id,one?1:source.bag[id],false,false))return false
  g.actionBar=layout
  return bindAction(g,index,id)
}
export function editAction(app,index,id,source,one){
  const g=app.game
  const command=packAction('bind',id,source?.f,one,undefined,index)
  if(requestCampTake(app,command,text=>{document.getElementById('packNote').textContent=text}))return
  app.online?.command(command)
  const before=g.messages.at(-1)
  const ok=source?bindNearby(g,index,id,source,one):bindAction(g,index,id)
  if(ok){
    app.packChanged=true
    if(id==='torch'||g.bag[id])app.selected=id
    inventory(app)
  }
  g.sound(ok?'moveItem':'deny')
  document.getElementById('packNote').textContent=ok?slotLabel(index)+' · '+(id?actionName(id):'Slot cleared'):
    g.messages.at(-1)!==before?g.messages.at(-1).text:'Choose equipment or an item you can use.'
}

// A room-owned pickup waits for its host frame. A refused or pending
// request is still handled here and must not become a local second take.
export function requestCampTake(app,message,notify){
  if(!app.online?.ownsCampTake?.(message))return false
  notify(app.online.command(message)?'Waiting for supplies':'Pickup unavailable')
  return true
}

export function inventory(app,previousClick){
  const host=document.getElementById('panel'),g=app.game
  const restore=preparePanel(host,'pack')
  host.hidden=false
  const old=host.querySelector('.locker')
  const collapsed=new Set(Array.from(old?.querySelectorAll?.('details[data-section]:not([open])')||[],el=>el.dataset.section))
  const all=vicinity(g),scope=app.packScope,layout=packing(g)
  observeVicinity(g,all)
  const counts=lootCounts(all),needed=neededItems(g)
  counts.needed=0
  if(needed.size)for(const {bag} of all)for(const id of Object.keys(bag))if(needed.has(id))counts.needed++
  // Keep displayed indices paired with their original source for quantity,
  // dragging, sorting, shortcut binding and rechecking a live transfer.
  const sources=scope?all.map(s=>({...s,full:s.bag,
    bag:Object.fromEntries(Object.entries(s.bag).filter(([id])=>inScope(id,scope,needed)))
  })).filter(s=>Object.keys(s.bag).length||s.f.storage&&scope!=='needed'):all
  const selected=app.selected=g.bag[app.selected]||app.selected==='torch'?app.selected:Object.keys(g.bag).find(k=>items[k])
  const oldCanvas=old?.querySelector('#packActor')
  const stampKey=JSON.stringify([g.outfit,g.equip,g.heldItem,g.torch,Object.values(g.equip).map(id=>g.fabrics?.[id])])
  host.innerHTML=inventoryHTML(g,layout,sources,selected,app.packSort||'',scope,counts,!!app.showEmptySlots)
  const root=host.querySelector('.locker')
  for(const section of root.querySelectorAll?.('details[data-section]')||[]){
    if(collapsed.has(section.dataset.section)&&!app.revealSlots)section.open=false
  }
  app.revealSlots=false
  if(oldCanvas&&oldCanvas.dataset.gear===stampKey)root.querySelector('#packActor').replaceWith(oldCanvas)
  else{
    root.querySelector('#packActor').dataset.gear=stampKey
    showPackStage(app)
  }
  restore()
  watchOverflow(root.querySelector('.invFacts'))
  watchOverflow(root.querySelector('.wearGrid'))
  watchOverflow(root.querySelector('#nearList'))
  const pocketList=root.querySelector('#pocketList')
  watchOverflow(pocketList)
  const notify=message=>{document.getElementById('packNote').textContent=message}
  const finishPack=()=>{
    // The displayed pocket order can differ from acquisition order. If
    // the last selected copy moved, stay beside it in the same grid.
    const at=layout.order.findIndex(key=>key?.split(':')[0]===app.selected)
    if(at>=0&&!g.bag[app.selected]){
      const rest=layout.order.slice(at+1).concat(layout.order.slice(0,at).reverse())
      app.selected=rest.map(key=>key?.split(':')[0]).find(id=>g.bag[id])
    }
    app.packChanged=true
    g.order=packing(g).order
  }
  // A moving vehicle, another survivor or a changed floor can invalidate
  // a rendered source. Re-resolve by identity even on a tap or drop.
  const transfer=(f,item,requested,deposit,dragged=false,dye)=>{
    const source=vicinity(g).find(s=>s.f.id===f.id)
    if(!source||deposit&&!source.f.storage){
      inventory(app);notify('Source out of reach or empty');g.sound('deny');return
    }
    const live=source.f
    g.order=layout.order
    g.reveal(live)
    const before=g.messages.at(-1)
    const plan=dragged&&transferPlan(g,live,g.cache[live.id],item,deposit)
    const n=dragged?Math.min(plan.max,requested):requested
    if(!deposit&&n&&requestCampTake(app,packAction('take',item,live,false,n),notify))return
    const moved=n&&withDye(g,item,dye,()=>moveAmount(g,live,item,n,deposit))
    if(moved){
      const action=packAction(deposit?'deposit':'take',item,live,false,n)
      if(dye)action.dye=dye
      app.online?.command(action)
      if(!deposit){g.cleanDrop(live);app.selected=item}
    }else{
      if(g.messages.at(-1)===before)g.message(plan.reason||'Item no longer available')
      if(!g.coopWorld?.pending?.size)g.sound('deny')
    }
    const partial=moved&&moved<requested&&plan.reason
    finishPack()
    inventory(app,itemClick)
    notify((g.messages.at(-1)?.text||'')+(partial?' · '+partial:''))
  }
  root.addEventListener('focusin',e=>{
    const slot=e.target.closest('[data-inv^="bind:"]')
    if(slot)notify(slot.getAttribute('aria-label'))
  })
  const select=(id,dye)=>{
    if(!dye||g.fabrics?.[id]&&dyeKey(g.fabrics[id])===dye)return true
    if(!selectDye(g,id,dye)){notify('Fabric unavailable');g.sound('deny');return false}
    app.online?.command(packAction('shade',id,{id:dye}))
    app.packChanged=true
    return true
  }
  const hold=id=>{
    if(!g.holdItem(id)){g.sound('deny');return}
    app.online?.command(packAction('hold',id))
    app.selected=id
  }
  const perform=(key,one=false,cell,count,dye)=>{
    const [verb,k,id]=key.split(':'),before=g.messages.at(-1)
    // Keep the room-owned camp kit on its dedicated receipt path.
    const kit=id==='wall'&&sources[k]?.f.id==='drop/camp-kit'
    const cmd=verb==='carry'&&kit?'pocket':verb
    if(verb==='carry')one=true
    if(cmd==='rows'){
      app.showEmptySlots=!app.showEmptySlots
      app.revealSlots=app.showEmptySlots
      document.getElementById('pocketList').scrollTop=0
      inventory(app)
      return
    }
    const f=sources[Number(k)]?.f
    const pickup=cmd==='take'||cmd==='pocket'||cmd==='wear'||cmd==='carry'
    if(pickup||cmd==='all'){
      const message=packAction(cmd,cmd==='all'?scope:id,f,one,count)
      if(dye)message.dye=dye
      if(requestCampTake(app,message,notify))return
    }
    g.order=layout.order
    if((cmd==='amount'||cmd==='storeAmount')&&f){
      const deposit=cmd==='storeAmount',item=deposit?selected:id
      chooseAmount(g,f,sources[k].full??sources[k].bag,item,deposit,n=>{
        if(app.panelId!=='pack'||app.game!==g||!root.isConnected)return
        transfer(f,item,n,deposit)
      })
      return
    }
    if(cmd==='deposit'){
      if(f&&g.bag[selected])return transfer(f,selected,1,true)
      notify('Select a carried item to stow');g.sound('deny');return
    }
    if(cmd==='armory'){
      root.oncontextmenu=root.onpointerdown=root.onpointerup=root.onpointermove=null
      weaponRoom(app,root,()=>inventory(app))
      return
    }
    if(cmd==='bind'){editAction(app,Number(k),one?null:selected);return}
    if(cmd==='hold')hold(k)
    if(cmd==='filter'){
      app.packScope=k==='all'?null:k
      document.getElementById('nearList').scrollTop=0
      inventory(app)
      return
    }
    if(cmd==='sort'){
      app.packSort=k
      document.getElementById('nearList').scrollTop=0
      inventory(app)
      return
    }
    if(cmd==='shade'){
      if(k!==app.selected||!select(k,id))return
      g.sound('wear')
    }
    if(cmd==='pick'){
      if(!select(k,dye))return
      app.selected=k
      if(autoWear(g,k)&&g.bag[k])return perform('use:'+k)
      g.sound('ui',null,.76)
    }
    if(cmd==='recipes'||cmd==='use'&&!canUse(items[k])&&ingredientIn(k,g)){
      app.show('craft',{group:'Ingredient',ingredient:k});return
    }
    if(cmd==='use'&&items[k]?.place){app.startPlacement(k);return}
    if(pickup||['drop','stack','all','use'].includes(cmd)){
      const item=cmd==='all'?scope:pickup?id:k
      const message=packAction(cmd,item,f,one,count)
      if(dye)message.dye=dye
      app.online?.command(message)
    }
    if(cmd==='use'){
      if(!canUse(items[k])){notify(items[k].note);g.sound('deny');return}
      const result=g.useFromPack(k)
      if(g.dead)return
      if(!result)g.sound('deny')
      if(result&&(items[k].place||items[k].throwable||g.glasses)){app.resume();return}
    }
    if(cmd==='copies'&&g.bag[k]===Number(id)&&g.loan!==k&&stackSize(k)===1){
      app.online?.command(packAction('copies',k,null,false,Number(id)))
      if(!g.drop(k,Number(id)))g.sound('deny')
    }
    if(cmd==='drop'||cmd==='stack')withDye(g,k,dye,()=>g.drop(k,cmd==='stack'?count??Math.min(stackSize(k),g.bag[k]):1))
    if(cmd==='all'&&!collectNearby(g,undefined,scope))g.sound('deny')
    if(cmd==='outfit'&&f){
      const plan=outfitPlan(g,f,sources[k].bag)
      app.online?.command(packAction('outfit',id,f))
      if(wearSet(g,f.id,id))app.selected=plan.ids[0]
      else if(!g.coopWorld)g.sound('deny')
    }
    if(pickup&&f){
      const n=one?1:sources[k].bag[id]
      if(cmd==='carry'?takeInHands(g,f.id,id):takeNearby(g,f.id,id,n,cmd==='wear',cmd==='take')){
        app.selected=id
        if(cmd==='pocket'&&cell!==undefined)placeStack(g,id,cell)
      }else{
        if(before===g.messages.at(-1))g.message(g.coopWorld?.pending?.size?'Waiting for supplies':'Source out of reach or empty')
        if(!g.coopWorld?.pending?.size)g.sound('deny')
      }
    }
    if(app.panelId!=='pack')return
    if(cmd!=='pick')finishPack()
    inventory(app,itemClick)
    if(g.messages.at(-1)!==before)notify(g.messages.at(-1)?.text||'')
  }
  let suppress=false,itemClick
  root.onclick=e=>{
    if(suppress){e.preventDefault();suppress=false;return}
    const action=e.target.closest('[data-inv]')
    if(!action)return
    e.preventDefault()
    const key=action.dataset.inv,source=action.closest('[data-source-id]')?.dataset.sourceId
    if(e.detail&&(source||action.closest('.invActions'))){
      // A redraw can reset click counts, reuse a source index or turn Equip
      // into Remove. Only repeat the original action on the original item.
      const [cmd,id,item]=key.split(':')
      const intent=source?[cmd,source,item||selected].join(':'):
        cmd==='hold'&&inHands(g)===id?'stow:'+id:
        cmd==='use'&&g.equip[items[id]?.slot]===id?'remove:'+id:key
      if(previousClick&&previousClick.intent!==intent&&(e.detail>1||e.timeStamp-previousClick.time<350&&
        Math.hypot(e.clientX-previousClick.x,e.clientY-previousClick.y)<6))return
      itemClick={intent,time:e.timeStamp,x:e.clientX,y:e.clientY}
    }
    if(action!==document.activeElement)action.focus?.({preventScroll:true})
    if(e.detail===2&&key.startsWith('pick:')&&needsHands(action.dataset.held)){
      if(inHands(g)!==action.dataset.held)perform('hold:'+action.dataset.held)
      return
    }
    perform(key,e.shiftKey,undefined,undefined,action.dataset.dye)
  }
  root.oncontextmenu=e=>{
    e.preventDefault()
    const slot=e.target.closest('[data-key]')
    if(slot){editAction(app,Number(slot.dataset.key),null);return}
    const held=e.target.closest('[data-held]')?.dataset,id=held?.held
    if(held?.dye){
      if(!select(id,held.dye))return
      app.selected=id
      if(g.equip[items[id].slot]===id){inventory(app);return}
    }
    if(id)perform((needsHands(id)&&inHands(g)!==id?'hold:':consumptionWarning(g,items[id])?'pick:':'use:')+id)
  }
  // Explicit pointer capture also works in the embedded browser, where
  // dragging an HTML element can be intercepted by the application shell.
  let drag,scrollFrame
  const clear=()=>root.querySelectorAll('.invTarget').forEach(el=>el.classList.remove('invTarget'))
  const cancel=()=>{
    if(scrollFrame!==undefined)cancelAnimationFrame(scrollFrame)
    scrollFrame=undefined
    clear();drag?.ghost?.remove();drag=null
  }
  // Pointer capture keeps the item in hand while the rows scroll underneath.
  const highlight=()=>{
    const at=document.elementFromPoint(drag.x,drag.y)
    const cell=at?.closest('[data-cell],[data-held],[data-zone]')
    if(!cell?.classList.contains('invTarget')){clear();cell?.classList.add('invTarget')}
    if(!pocketList?.isConnected||!pocketList.contains(at))return 0
    const {top,bottom,height}=pocketList.getBoundingClientRect(),edge=Math.min(26,height/5)
    if(drag.y<top+edge&&pocketList.scrollTop>0)return -1
    if(drag.y>bottom-edge&&pocketList.scrollTop+pocketList.clientHeight<pocketList.scrollHeight)return 1
    return 0
  }
  const scrollRows=now=>{
    scrollFrame=undefined
    if(!drag?.ghost||!pocketList.isConnected||host.hidden||!drag.direction)return
    pocketList.scrollTop+=drag.direction*Math.min(32,(now-drag.last)*.65)
    drag.last=now
    drag.direction=highlight()
    if(drag.direction)scrollFrame=requestAnimationFrame(scrollRows)
  }
  root.onpointerdown=e=>{
    suppress=false
    if(e.button!==0||!e.isPrimary)return
    const origin=e.target.closest('[data-held],[data-loot],[data-shortcut]')
    if(!origin||e.target.closest('.moveCount'))return
    cancel()
    const {held,loot,shortcut,dye}=origin.dataset
    drag={held,loot,shortcut,dye,source:origin.dataset.cell===undefined?undefined:Number(origin.dataset.cell),count:layout.groups.flatMap(group=>group.cells)[origin.dataset.cell]?.n,x:e.clientX,y:e.clientY,pointer:e.pointerId}
    // Capture on the originating control so a quick drag can leave the
    // panel and return. A tap still reaches the nested Take/Equip button.
    const control=e.target.closest('button')||origin
    control.setPointerCapture(e.pointerId)
  }
  root.onpointercancel=root.onlostpointercapture=e=>{if(e.pointerId===drag?.pointer)cancel()}
  root.onpointermove=e=>{
    if(!drag||drag.pointer!==e.pointerId)return
    if(!e.buttons){cancel();return}
    if(!drag.ghost){
      if(Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<6)return
      const ghost=drag.ghost=document.createElement('div')
      ghost.className='invGhost'
      const [index,id]=drag.loot?drag.loot.split(':'):[null,drag.held||drag.shortcut]
      const stack=drag.dye&&layout.groups.flatMap(group=>group.cells)[drag.source]
      const shade=stack&&fabricForCell(g,stack,g.equip[items[id].slot]===id)
      ghost.innerHTML=packStamp(g,id,undefined,sources[index]?.f,shade)+esc(actionName(id))
      root.append(ghost)
    }
    drag.ghost.style.transform='translate('+(e.clientX+10)+'px,'+(e.clientY+9)+'px)'
    drag.x=e.clientX;drag.y=e.clientY
    drag.direction=highlight()
    if(drag.direction&&scrollFrame===undefined){
      drag.last=performance.now()
      scrollFrame=requestAnimationFrame(scrollRows)
    }
  }
  root.onpointerup=e=>{
    if(!drag||e.pointerId!==drag.pointer)return
    if(!drag.ghost){cancel();return}
    const {held,loot,source,count,shortcut,dye}=drag
    suppress=true
    cancel()
    const at=document.elementFromPoint(e.clientX,e.clientY)
    const target=at?.closest('[data-zone]')?.dataset
    const cell=Number(at?.closest('[data-cell]')?.dataset.cell)
    if(!target)return
    if(target.zone==='bar'){
      const [index,id]=loot?loot.split(':'):[null,held||shortcut]
      editAction(app,Number(target.key),id,loot&&sources[index],e.shiftKey)
      return
    }
    if(shortcut)return
    if(loot){
      if(target.zone==='hands')perform('carry:'+loot)
      if(target.zone==='pack')perform('pocket:'+loot,e.shiftKey,cell)
      if(target.zone==='wear')perform('wear:'+loot)
    }else if(held){
      if(target.zone==='hands'&&inHands(g)!==held)perform('hold:'+held)
      if(target.zone==='drop')perform(e.shiftKey?'drop:'+held:'stack:'+held,false,undefined,count,dye)
      if(target.zone==='store'){
        const f=sources[target.source]?.f
        if(f?.storage)transfer(f,held,e.shiftKey?1:count??stackSize(held),true,true,dye)
      }
      if(target.zone==='wear'&&items[held]?.slot&&select(held,dye)){
        app.selected=held
        if(g.equip[items[held].slot]!==held)perform('use:'+held)
        else inventory(app)
      }
      if(target.zone==='pack'){
        if(source===undefined&&inHands(g)===held){perform('hold:'+held);return}
        const slot=items[held]?.slot
        if(slot&&g.equip[slot]===held&&storedCount(held,g.bag,g.equip,g.testKit,g.loan,g.loanCount)===0)perform('use:'+held)
        else{
          if(placeStack(g,held,cell,source)){app.packChanged=true;g.sound('moveItem')}
          app.selected=held;inventory(app)
        }
      }
    }
  }
}
