import {button,esc} from '../icons.js'
import {items} from '../items.js'
import {hiddenBy,inventoryGear} from './ratings.js'
import {slots,paired,garments,presets,materials,patterns} from './catalogue.js'
import {dress,remove,conflicts,equip,deserialize,serialize} from './wardrobe.js'
import {visibleWardrobe,wearOutfit} from './gameplay.js'
import {hasPiece,hasPreset,ownsOutfit} from './costume-loot.js'

const title=id=>id[0].toUpperCase()+id.slice(1).replace(/[A-Z]/g,x=>' '+x.toLowerCase())
const option=(key,name,active)=>'<option value="'+esc(key)+'"'+(key===active?' selected':'')+'>'+esc(name)+'</option>'
const row=(name,html)=>'<label class="setting"><span>'+name+'</span>'+html+'</label>'
const picker=(id,choices)=>'<select id="closet'+id+'" style="min-width:0;max-width:65%">'+choices+'</select>'
const actions=(...buttons)=>'<div class="actions" style="margin-top:10px">'+buttons.join('')+'</div>'
const sourceItems=(state,slot)=>state.items.filter(i=>garments[i.id].slot===slot)
const current=(state,slot,side)=>sourceItems(state,slot).find(i=>i.side==='both'||i.side===side)
const names=items=>items.map(i=>garments[i.id].name+(i.side==='both'?'':' ('+i.side+')')).join(', ')

function finish(piece){
  if(!piece)return ''
  const hex='#'+piece.color.toString(16).padStart(6,'0')
  const list=(object,value)=>object.map(id=>option(id,title(id),value)).join('')
  return row('Colour','<input id="closetColor" type="color" style="padding:3px;width:64px;height:33px" value="'+hex+'">')+
    row('Material',picker('Material',list(Object.keys(materials),piece.material)))+
    row('Pattern',picker('Pattern',list(patterns,piece.pattern)))
}

function choices(g,slot,side){
  const state=g.wardrobe
  const old=current(state,slot,side)
  const choices=Object.values(garments).filter(piece=>piece.slot===slot).map(piece=>{
    if(!hasPiece(g,piece.id))return '<option disabled>'+esc(piece.name)+' · find costume first</option>'
    const blocked=conflicts(state,piece.id,{side}).filter(id=>garments[id].slot!==slot)
    if(!blocked.length)return option(piece.id,piece.name,old?.id)
    const note=' · remove '+blocked.map(id=>garments[id].name).join(', ')
    return '<option disabled>'+esc(piece.name+note)+'</option>'
  })
  return row('Piece',picker('Piece',option('','Empty slot',old?.id??'')+choices.join('')))+
    '<div id="closetFinish">'+finish(old)+'</div>'
}

function editor(g,slot,side){
  const state=g.wardrobe
  const positions=paired.includes(slot)?row('Side',picker('Side',['both','left','right'].map(s=>option(s,title(s),side)).join(''))):''
  const outfit=visibleWardrobe(g)
  const visible=sourceItems(outfit,slot)
  const worn=Object.values(g.equip||{}).find(id=>garments[inventoryGear[id]]?.slot===slot)
  const cover=worn&&hiddenBy(outfit.items,worn)
  const note=worn?(cover?'Equipped · '+items[worn].name+' · '+cover:
    'Visible now · '+items[worn].name+' · From backpack'):
    'Visible now · '+(visible.length?names(visible):'Empty')
  return '<p class="note">'+esc(note)+'</p>'+positions+
    '<div id="closetChoices">'+choices(g,slot,side)+'</div>'
}

function studioLink(g){
  const capture=new URLSearchParams(globalThis.location?.search).get('capture')==='off'?'?capture=off':''
  const look=new URLSearchParams({rig:g.outfit||'hiker'})
  if(g.wardrobe)look.set('look',serialize(g.wardrobe))
  return '<a target="_blank" rel="noopener" href="./Wardrobe.html'+capture+'#'+esc(look.toString())+'">Open in Wardrobe ↗</a>'
}

function content(g,slot='shirt',side='both'){
  const state=g.wardrobe,preset=state?.preset??1
  const active=state?presets[preset-1].name+' · '+state.items.length+' pieces':'Original outfit'
  const items=state?slots.map(key=>{
    const selected=names(sourceItems(state,key))
    return option(key,title(key)+(selected?' · '+selected:''),slot)
  }).join(''):''
  return '<summary>Wardrobe · '+esc(active)+'</summary>'+
    '<p class="note">Choose a look and return to the game to see it. Equipped backpack items take priority and provide the gameplay bonuses. '+studioLink(g)+'</p>'+
    row('Outfit',picker('Preset',presets.map(p=>hasPreset(g,p.id)?option(p.id,p.id+' · '+p.name,preset):
      '<option disabled>'+esc(p.name)+' · find costume first</option>').join('')))+
    row('Variation seed','<input id="closetSeed" type="number" step="1" style="width:150px;user-select:text" value="'+(state?.seed??0)+'">')+
    actions(state?button('closet:reset','Restore original','back'):'',button('closet:preset','Wear outfit','check','primary'))+
    (state?'<hr class="rule"><h3>Change one piece</h3>'+row('Slot',picker('Slot',items))+
      '<div id="closetEditor">'+editor(g,slot,side)+'</div>'+actions(button('closet:piece','Apply change','check')):'')+
    '<details class="packEditor"><summary>Exchange outfits with the showcase</summary>'+
    '<textarea id="closetCode" aria-label="Outfit JSON" placeholder="Paste outfit JSON" maxlength="65536" spellcheck="false" style="user-select:text"></textarea>'+
    actions(state?button('closet:export','Show current JSON','load'):'',button('closet:import','Wear pasted outfit','import'))+
    '</details><p class="note" role="status" id="closetNote"></p>'
}
export function closetPanel(g){
  if(g.benchmark||g.trainTrip)return ''
  return '<hr class="rule"><details class="audioMix" id="closet">'+content(g)+'</details>'
}

export function changeOutfit(g,action,{preset,seed,code,slot,side='both',piece,color,material,pattern}={}){
  let next
  if(action==='reset')next=null
  else if(action==='preset')next=dress(+preset,+seed)
  else if(action==='import')next=deserialize(code)
  else if(action==='piece'&&g.wardrobe){
    const state=g.wardrobe
    if(!piece)next=remove(state,slot,side)
    else{
      if(!Object.hasOwn(garments,piece)||garments[piece].slot!==slot||!/^#[a-f\d]{6}$/i.test(color))
        throw Error('Choose a valid garment and colour.')
      const old=current(state,slot,side)
      // Changing dye or material keeps a worn garment's damage history.
      next=equip(state,piece,{...(old?.id===piece?old:{}),side,color:parseInt(color.slice(1),16),material,pattern})
    }
  }else throw Error('Choose an outfit first.')
  if(next&&!ownsOutfit(g,next))throw Error('Missing costume')
  return wearOutfit(g,next)
}
const field=id=>document.getElementById('closet'+id)
const value=id=>field(id)?.value
export function closetInput(g,id){
  if(!g.wardrobe)return
  const slot=value('Slot')
  if(id==='closetSlot')field('Editor').innerHTML=editor(g,slot,'both')
  if(id==='closetSide')field('Choices').innerHTML=choices(g,slot,value('Side'))
  if(id==='closetPiece'){
    const old=current(g.wardrobe,slot,value('Side')||'both')
    const piece=value('Piece')
    field('Finish').innerHTML=finish(old?.id===piece?old:garments[piece])
  }
}
export function closetAction(g,action){
  if(!field(''))return false
  if(action==='export'&&g.wardrobe){
    field('Code').value=serialize(g.wardrobe)
    field('Code').select()
    return false
  }
  const slot=value('Slot'),side=value('Side')||'both'
  try{
    if(!changeOutfit(g,action,{slot,side,preset:value('Preset'),seed:value('Seed'),code:value('Code'),
      piece:value('Piece'),color:value('Color'),material:value('Material'),pattern:value('Pattern')})){
      field('Note').textContent='Unable to apply this outfit. Check the connection or try a smaller outfit.'
      return false
    }
  }catch(error){
    field('Note').textContent=error.message==='Missing costume'?'Recover this costume from a fallen infected and keep it in your backpack.':
      action==='import'?'Invalid outfit. Paste a complete export from the showcase.':
      action==='preset'?'Choose a preset and a whole number for the seed.':'These pieces cannot be worn together. Remove the conflicting piece first.'
    return false
  }
  field('').innerHTML=action==='piece'?content(g,slot,side):content(g)
  field('Note').textContent=action==='reset'?'Original outfit restored.':'Outfit applied.'
  field(action==='piece'?'Slot':'Preset').focus({preventScroll:true})
  return true
}
