import {controlActions,menuContexts} from './control-actions.js'

// Use physical positions for movement and shortcuts. Labels are a player's
// explicit choice and never depend on a keystroke typed into a text field.
export const layouts={us:'English (US)',uk:'English (UK)',fr:'Français (AZERTY)',de:'Deutsch (QWERTZ)'}
const marks={
  Minus:'−',Equal:'=',Backslash:'\\',IntlBackslash:'\\',Backquote:'\u0060',BracketLeft:'[',BracketRight:']',
  Comma:',',Period:'.',Slash:'/',Semicolon:';',Quote:"'",Escape:'Esc',ShiftLeft:'Shift',
  ArrowLeft:'←',ArrowRight:'→',ArrowUp:'↑',ArrowDown:'↓',PageDown:'PgDn',PageUp:'PgUp',
  NumpadAdd:'Num +',NumpadSubtract:'Num −',NumpadDivide:'Num /',NumpadMultiply:'Num ×',
  NumpadEnter:'Num Enter',NumpadDecimal:'Num .'
}
const digits=(labels)=>Object.fromEntries([...labels].map((v,i)=>['Digit'+(i+1)%10,v]))
const variants={
  us:{},uk:{Backslash:'#'},
  fr:{KeyA:'Q',KeyQ:'A',KeyW:'Z',KeyZ:'W',KeyM:',',Semicolon:'M',Backquote:'²',IntlBackslash:'<',
    Comma:';',Period:':',Slash:'!',Quote:'ù',Backslash:'*',BracketLeft:'^',BracketRight:'$',Minus:')',...digits('&é"\'(−è_çà')},
  de:{KeyY:'Z',KeyZ:'Y',Backquote:'^',Minus:'ß',Equal:'´',BracketLeft:'Ü',BracketRight:'+',Backslash:'#',
    Semicolon:'Ö',Quote:'Ä',Slash:'−',IntlBackslash:'<'}
}
const specials=new Set(['Space','Tab','Enter','Home','End','Insert','Delete','Backspace','F2','F4','F6','F7','F8','F9','F10','Pause'])
const supported=key=>Object.hasOwn(marks,key)||specials.has(key)||/^(?:Key[A-Z]|Digit[0-9]|Numpad[0-9])$/.test(key)
const physical=shortcut=>shortcut.startsWith('Shift+')?shortcut.slice(6):shortcut
export function shortcutOf(event){
  const code=event.code
  if(!code||event.ctrlKey||event.metaKey||event.altKey||event.isComposing)return ''
  if(code==='ShiftRight'||code==='ShiftLeft')return 'ShiftLeft'
  return event.shiftKey&&code!=='Escape'?'Shift+'+code:code
}

export function shortcutLabel(shortcut,layout='us',full=false){
  if(!shortcut)return ''
  const code=physical(shortcut)
  const label=variants[layout]?.[code]??(full&&['Backquote','Backslash','PageDown','PageUp'].includes(code)?
    code.replace('Page','Page '):marks[code])??code.replace(/^Key|^Digit/,'').replace(/^Numpad/,'Num ')
  return (shortcut===code?'':'Shift + ')+label
}

function problem(action,shortcut){
  if(typeof shortcut!=='string'||!shortcut)return 'Choose a key for the main shortcut.'
  const code=physical(shortcut)
  if(!supported(code)||code==='ShiftLeft'&&shortcut!==code)
    return 'Use a letter, number, punctuation or navigation key. Shift combinations work too.'
  if(code==='Escape'&&(shortcut!=='Escape'||action.id!=='back'))return 'Escape always goes back or cancels.'
  if(action.id==='shiftList'&&shortcut!==code)return 'Choose a single key so the list works without holding Shift.'
  if(code==='ShiftLeft'&&!['sprint','steady','pedal','fast','walk','slow'].includes(action.id))
    return 'Shift alone is for movement and steady aim. Combine it with another key.'
  if(action.contexts.some(k=>menuContexts.has(k))){
    if(code==='Tab'&&!(action.id==='next'&&shortcut==='Tab'||action.id==='previous'&&shortcut==='Shift+Tab'))
      return 'Tab and Shift + Tab always move between controls.'
    if(['Enter','NumpadEnter','Space'].includes(code)&&!['confirm','pin'].includes(action.id))
      return 'Enter and Space are reserved for focused controls.'
  }
  return ''
}

const defaults=()=>new Map(Array.from(controlActions,([id,action])=>[id,action.shortcuts]))
function indexByContext(map){
  const result=new Map()
  for(const [id,keys] of map){
    const action=controlActions.get(id)
    for(const context of action.contexts){
      if(!result.has(context))result.set(context,new Map())
      const table=result.get(context)
      for(const shortcut of keys){
        if(problem(action,shortcut)||table.has(shortcut))return null
        table.set(shortcut,action)
      }
    }
  }
  return result
}
function replace(map,id,slot,key){
  const keys=map.get(id).slice()
  if(key)keys[slot]=key
  else keys.pop()
  map.set(id,keys)
}

// A new Shift chord can shadow either an explicit assignment or a
// remapped plain key during a sprint. Only move the new default. Keep
// earlier assignments and let the editor show the resulting shortcut.
function fitNewActions(map,overrides){
  const fresh=['shiftList','peephole','pace'].filter(id=>map.has(id)&&!Object.hasOwn(overrides,id))
  if(!fresh.length)return
  const previous=new Map(map)
  for(const id of fresh)previous.delete(id)
  const index=indexByContext(previous)
  if(!index)return
  const keys=Array.from('HPNMOQYTIUCZLXFBERGJKV',letter=>'Shift+Key'+letter)
  const reserve=[...Array.from({length:10},(_,i)=>'Shift+Numpad'+i),
    ...Object.keys(marks).filter(k=>k!=='ShiftLeft'&&k!=='Escape').map(k=>'Shift+'+k),...specials]
  for(const id of fresh){
    const action=controlActions.get(id)
    // Keep the list reachable with one key even when an earlier layout
    // already used Insert. Pause was unavailable to earlier layouts, so
    // even a completely occupied keyboard can migrate without a reset.
    const options=id==='shiftList'?['Insert','Delete','F9','F2','F4','F6','F7','F10',
      ...Array.from({length:10},(_,i)=>'Numpad'+i),...Object.keys(marks),...keys.map(physical),'Pause']:
      [map.get(id)[0],...keys,...reserve]
    const free=code=>!problem(action,code)&&action.contexts.every(context=>!index.get(context)?.has(code))
    const key=options.find(code=>free(code)&&action.contexts.every(context=>{
      const base=index.get(context)?.get(physical(code))
      return !base||base.shortcuts.includes(physical(code))&&
        !['forward','backward','left','right','gas','reverse','steerLeft','steerRight'].includes(base.id)
    }))||options.find(free)
    if(!key)return
    map.set(id,[key])
    for(const context of action.contexts)index.get(context)?.set(key,action)
  }
}

export class KeyBindings{
  constructor(saved){
    this.load(saved)
  }
  load(saved){
    this.endRemap()
    this.layout=Object.hasOwn(layouts,saved?.layout)?saved.layout:'us'
    const map=defaults()
    for(const [id,keys] of Object.entries(saved?.overrides||{})){
      if(!map.has(id)||!Array.isArray(keys)||!keys.length||keys.length>2)continue
      map.set(id,keys.slice())
    }
    // Restore complete swaps atomically, including those across several
    // contexts. An old or broken file must never leave an action unreachable.
    if(saved?.overrides)fitNewActions(map,saved.overrides)
    this.recovered=!this.commit(map)
    if(this.recovered)this.commit(defaults())
  }
  commit(map){
    const index=indexByContext(map)
    if(!index)return false
    this.map=map
    this.index=index
    return true
  }
  save(){
    const overrides={}
    for(const [id,keys] of this.map)if(this.changed(id))overrides[id]=keys.slice()
    return {layout:this.layout,overrides}
  }
  changed(id){return this.map.get(id).join('|')!==controlActions.get(id).shortcuts.join('|')}
  label(id,slot=0,full=false){return shortcutLabel(this.map.get(id)?.[slot],this.layout,full)}
  resolve(context,event){
    const key=shortcutOf(event)
    if(!key)return
    if(key==='Escape')return controlActions.get('back')
    const table=this.index.get(context)
    return table?.get(key)||table?.get(physical(key))
  }
  conflicts(id,key){
    const ids=new Map()
    for(const context of controlActions.get(id).contexts){
      const other=this.index.get(context)?.get(key)
      if(other&&!ids.has(other.id))ids.set(other.id,{action:other,context,slot:this.map.get(other.id).indexOf(key)})
    }
    return Array.from(ids.values())
  }
  // Device-local capture state. Never persist a rejected substitution.
  endRemap(){this.capturing=false;this.remap='ready'}
  cancelRemap(){this.capturing=false;this.remap='cancelled'}
  assign(id,slot,key,swap=false){
    const result=this.tryAssign(id,slot,key,swap)
    this.remap=result.ok?'ready':'conflict'
    return result
  }
  tryAssign(id,slot,key,swap){
    const action=controlActions.get(id)
    if(!action||![0,1].includes(slot))return {error:'Choose an action.'}
    const issue=slot===1&&key===''?'':problem(action,key)
    if(issue)return {error:issue}
    const old=this.map.get(id)[slot]
    if(old===key)return {ok:true}
    const conflicts=this.conflicts(id,key)
    const next=new Map(this.map)
    replace(next,id,slot,key)
    if(conflicts.length){
      let canSwap=false
      if(conflicts.length===1){
        const other=conflicts[0]
        if(old||other.slot===1){
          replace(next,other.action.id,other.slot,old)
          canSwap=!!indexByContext(next)
        }
      }
      if(!canSwap||!swap)return {conflicts,canSwap}
    }
    return this.commit(next)?{ok:true}:{error:'Choose another key.'}
  }
  reset(id,swap=false){
    if(!id){this.commit(defaults());this.recovered=false;return {ok:true}}
    const action=controlActions.get(id)
    const next=new Map(this.map).set(id,action.shortcuts)
    const conflicts=action.shortcuts.flatMap(k=>this.conflicts(id,k)).filter(c=>c.action!==action)
    if(conflicts.length){
      // Offer to undo a reciprocal swap only. Never displace an unrelated
      // binding or remove a second key from the other action.
      const [other]=conflicts
      const original=other.action.shortcuts[other.slot]
      if(conflicts.length!==1||!this.map.get(id).includes(original))return {conflicts}
      replace(next,other.action.id,other.slot,original)
      const canSwap=!!indexByContext(next)
      if(!swap||!canSwap)return {conflicts,canSwap}
    }
    return {ok:this.commit(next)}
  }
}

export const bindings=new KeyBindings()
export const keyLabel=(id,slot=0)=>bindings.label(id,slot)
export const keyName=id=>bindings.label(id,0,true)
