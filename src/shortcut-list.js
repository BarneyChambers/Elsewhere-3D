import {actionName} from './action-bar.js'
import {contextNames,controlActions} from './control-actions.js'
import {hasSidecar,isBike,isPedal} from './cycles/catalogue.js'
import {esc} from './icons.js'
import {menuActionFor,menuContext,playContext} from './input-keys.js'
import {bindings,shortcutLabel} from './key-bindings.js'
import {phrase} from './message-format.js'
import {rememberPanel,restorePanel} from './panel-focus.js'

// A single press can replace holding Shift for an entire chord. Commands
// still come from the binding table, including swaps and second keys.
const side=[null,'ShiftRight','ShiftLeft']
export function listOpener(mode,e){
  if(mode===3)return
  if(side[mode]===e.code&&e.code)return 'release'
  if(!e.shiftKey&&bindings.map.get('shiftList').includes(e.code))return 'press'
}
const navigation=new Set(['Tab','Escape','Space','Enter','NumpadEnter','Home','End',
  'ArrowLeft','ArrowRight','ArrowUp','ArrowDown'])
const menuActions=new Set(['next','previous','confirm','back','shiftList'])
const textField=target=>target?.matches?.('input,textarea,select,[contenteditable],dialog *')
const norm=s=>s.normalize('NFKD').replace(/\p{M}/gu,'').trim().toLowerCase()
const slotPattern=/^(?:clear|slot)(\d+)$/
function slotItem(g,action){
  const match=slotPattern.exec(action.id)
  if(match)return g.actionBar?.[Number(match[1])-1]
}

function describe(app,action){
  const {game:g}=app,{id}=action,v=g.driving&&g.vehicles[g.driving]
  if(id==='eye'&&g.mode!=='explore')return
  if(id==='sleep'&&(!v||isBike(v)||app.panelId==='loot'&&app.data?.vehicle!==g.driving))return
  if(id==='hitch'&&isBike(v))return
  if(id==='loads'&&isBike(v))return phrase('shortcuts.rideComputer','Ride computer')
  if(id==='pace'&&isPedal(v))return
  if(id==='stand'&&hasSidecar(v))return
  if(id==='marineRepair'&&g.helmSeat>0)return
  if(id==='stand')return isBike(v)?phrase('shortcuts.park','Park bike upright'):phrase('shortcuts.leftDoor','Leave by left door')
  if(id==='motors')return g.helm?phrase('shortcuts.boats','Boat Yard'):phrase('shortcuts.motors','Motor book')
  if(id==='lantern')return g.bag?.lantern?phrase('shortcuts.placeLantern','Place a watch lantern'):
    phrase('shortcuts.craftLantern','Craft a watch lantern')
  if(slotPattern.test(id)){
    const item=slotItem(g,action)
    if(id.startsWith('clear')&&!item)return
    return action.name+' · '+actionName(item)
  }
  return action.name
}

export function shortcutRows(app,context,keys=bindings){
  const rows=new Map(),openers=keys.map.get('shiftList')
  for(const [chord,action] of keys.index.get(context)||[]){
    if(!chord.startsWith('Shift+')||menuActions.has(action.id))continue
    const name=describe(app,action)
    if(!name)continue
    let row=rows.get(action)
    if(!row){
      row={action,name,item:slotItem(app.game,action),keys:[]}
      rows.set(action,row)
    }
    // A shifted navigation key is still a valid assignment. Leave its row
    // reachable via Enter without stealing the controls for this list.
    const code=chord.slice(6)
    if(!navigation.has(code)&&!openers.includes(code))
      row.keys.push({code,label:shortcutLabel(code,keys.layout,true)})
  }
  return [...rows.values()]
}

// Only a plain movement key fires immediately. In particular, never guess
// between two directions assigned to one key with and without Shift.
const moves={ArrowUp:'forward',ArrowLeft:'left',ArrowRight:'right',ArrowDown:'backward'}
export function dodgeRows(keys=bindings){
  const names={forward:phrase('dodge.forward','Forward'),backward:phrase('dodge.back','Back'),
    left:phrase('dodge.left','Left'),right:phrase('dodge.right','Right')}
  return Object.values(moves).map(id=>({
    id,action:controlActions.get('dodge'),direction:controlActions.get(id).code,name:names[id],
    keys:keys.map.get(id).filter(k=>!navigation.has(k)&&!k.startsWith('Shift+')).map(code=>
      ({code,label:shortcutLabel(code,keys.layout,true)}))
  }))
}

export function shortcutMarkup(rows,context,online,dodge=false,practice=false){
  const count=rows.length
  const options=rows.map(({name,keys,action,id})=>{
    const caps=keys.map(k=>'<kbd>'+esc(k.label)+'</kbd>').join(' ')
    return '<button type="button" data-shortcut="'+esc(id||action.id)+'"><span>'+esc(name)+'</span>'+
      (caps?'<span>'+caps+'</span>':'')+'</button>'
  })
  const note=practice?(online?'Practice only · World stays live':'Practice only'):online?'Online · World stays live':'Paused'
  const title=dodge?'Dodge direction':'Shift shortcuts'
  const hint=dodge?'Use a movement key to dodge. Arrow keys select a direction. Enter confirms. Escape cancels.':
    count>4&&!practice?'Use a listed key, or choose with ↑, ↓ and Enter. Escape clears search, then cancels.':
    count?'Use a listed key, or move with ↑ and ↓ and choose with Enter. Escape cancels.':
    context==='pack'||context==='model'?'No shortcuts to show. Assign an action bar slot to clear it here.':
      'No Shift shortcuts are available here.'
  return '<section><header><div><div class="eyebrow" id="shortcutContext">'+esc(contextNames[context])+' · '+esc(note)+'</div>'+
    '<h2 id="shortcutTitle">'+esc(title)+'</h2></div>'+
    '<button type="button" id="shortcutClose">Cancel</button></header>'+
    '<p id="shortcutHint">'+esc(hint)+'</p>'+
    (count>4?'<input type="search" id="shortcutQuery" aria-label="Find a shortcut" aria-controls="shortcutChoices" placeholder="Find a shortcut…" autocomplete="off" spellcheck="false">':'')+
    '<div id="shortcutStatus" role="status" aria-atomic="true"></div>'+
    '<div id="shortcutChoices"'+(dodge?' class="dodgeChoices"':'')+'>'+options.join('')+'</div></section>'
}

const available=new Set(controlActions.get('shiftList').contexts)
function owner(app,target,dodge=false){
  const {game:g,playing,panelId}=app
  if(!g||g.dead||g.benchmark||app.graphicsLost||app.loading||app.opening)return
  if(!playing&&panelId!=='pack'&&panelId!=='loot')return
  const context=playing?playContext(g):menuContext(app,target)
  if(dodge){
    if(!controlActions.get('dodge').contexts.includes(context)||g.board||g.rideBoard||app.settings.dodgeMode!==2)return
  }else if(!available.has(context)||app.settings.shortcutMode===3)return
  return {g,playing,panelId,context,target,dodge,vehicle:g.driving,car:g.driving&&g.vehicles[g.driving],
    helm:g.helm,seat:g.helmSeat,place:g.placement,source:app.data?.vehicle,bindings:bindings.map,layout:bindings.layout}
}

function valid(app,s){
  if(s.layout!==bindings.layout||s.bindings!==bindings.map)return false
  if(s.practice)return app.panelId==='settings'&&s.target.isConnected&&!s.target.hidden
  if(s.context==='model'&&!s.target.isConnected)return false
  const now=owner(app,s.target,s.dodge)
  return now&&s.g===now.g&&s.playing===now.playing&&s.panelId===now.panelId&&
    s.context===now.context&&s.vehicle===now.vehicle&&s.car===now.car&&s.helm===now.helm&&s.seat===now.seat&&
    s.place===now.place&&s.source===now.source
}

// This layer never synthesizes a DOM event, sends a network command or
// acquires the pointer. Once a choice is made, the ordinary command path
// receives the selected action and the key that will eventually release it.
export class ShortcutList{
  constructor(app,host,press,release){
    this.app=app
    this.host=host
    this.press=press
    this.release=release
    host.onclick=e=>{
      const button=e.target.closest('button')
      if(button?.dataset.shortcut)this.choose(button,e)
      else if(e.target===host||button?.id==='shortcutClose')this.close()
    }
  }
  get active(){return !!this.current}
  check(){
    if(this.current&&!valid(this.app,this.current))this.close()
  }
  pickDodge(target){
    const state=owner(this.app,target,true)
    if(!state)return false
    this.open(state)
    return this.active
  }
  open(state){
    const {app}=this
    if(!valid(app,state))return
    // Opening the list has the same input boundary as opening the pack.
    // A held sight can lower here, so read the context again afterwards.
    if(app.playing)app.clearControls()
    state=owner(app,state.target,state.dodge)
    if(!state)return
    const rows=state.dodge?dodgeRows():shortcutRows(app,state.context)
    if(app.panelId==='pack'&&app.data?.quickPack)app.data.quickPack=false
    this.render(state,rows)
  }
  preview(target,context,rows,report,dodge=false){
    // A trial owns only its launch button and its sample rows. It can run
    // on the title screen, without a survivor, a clock or a network room.
    const state={target,context,dodge,report,practice:true,panelId:'settings',bindings:bindings.map,layout:bindings.layout}
    if(!this.active&&valid(this.app,state))this.render(state,rows)
  }
  render(state,rows){
    const {app,host}=this
    const page=host.ownerDocument
    state.focus=state.practice?state.target:page.activeElement
    const panel=state.panelId&&page.getElementById?.('panel')
    if(panel&&!panel.inert){
      state.panel=panel
      state.logical=rememberPanel(panel)
      panel.inert=true
    }
    this.current=state
    host.innerHTML=shortcutMarkup(rows,state.context,!!app.online,state.dodge,state.practice)
    host.hidden=false
    const buttons=host.querySelectorAll('[data-shortcut]')
    this.rows=rows.map((row,i)=>({...row,button:buttons[i],
      query:norm([row.name,...row.keys.map(k=>k.label)].join(' '))}))
    this.cancel=host.querySelector('#shortcutClose')
    this.status=host.querySelector('#shortcutStatus')
    this.search=host.querySelector('#shortcutQuery')
    if(this.search)this.search.oninput=()=>this.filter()
    this.focus(this.cancel)
  }
  close(restore=true){
    const s=this.current
    this.pending=null
    if(!s)return
    this.current=this.rows=this.search=this.cancel=this.status=null
    this.host.hidden=true
    this.host.replaceChildren()
    if(s.panel)s.panel.inert=false
    if(!restore||s.panelId!==this.app.panelId)return
    if(s.focus?.isConnected&&!s.focus.disabled&&!s.focus.closest('[hidden],[inert]'))
      s.focus.focus({preventScroll:true})
    else if(s.logical)restorePanel(s.panel,s.logical,false)
  }
  focus(el){
    el.focus({preventScroll:true})
    el.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'})
  }
  filter(){
    const q=norm(this.search.value)
    let count=0
    for(const row of this.rows){
      row.button.hidden=!row.query.includes(q)
      if(!row.button.hidden)count++
    }
    this.status.textContent=!q?'':!count?'No matching shortcuts.':count===1?'1 shortcut':
      phrase('shortcuts.count','{count} shortcuts',{count})
  }
  choose(button,event){
    const state=this.current,row=this.rows?.find(r=>r.button===button)
    if(!state||!row||button.hidden)return
    // An online update could have replaced the car or a pack slot since
    // the player read its label. Do not apply a choice to a new occupant.
    const allowed=valid(this.app,state)&&(state.practice||state.dodge||
      slotItem(state.g,row.action)===row.item&&describe(this.app,row.action)===row.name)
    this.close()
    if(!allowed)return
    if(state.practice){state.report(row);return}
    const key={code:event.code||'shortcut',target:state.target,timeStamp:event.timeStamp,shortcut:true,direction:row.direction,
      preventDefault:()=>event.preventDefault()}
    try{this.press(key,row.action)}
    finally{if(!event.code)this.release(key)}
  }
  up(e){
    if(e.code===this.last)this.last=null
    if(!this.pending||this.pending.code!==e.code)return
    const {state}=this.pending
    this.pending=null
    if(this.active)this.close()
    else this.open(state)
  }
  down(e){
    const {app}=this,{code}=e
    // A held Enter cannot activate the button that replaces this list.
    if(e.repeat&&code===this.last){e.preventDefault();return true}
    if(this.pending&&code!==this.pending.code)this.pending=null
    if(!code||e.defaultPrevented||e.ctrlKey||e.metaKey||e.altKey||e.isComposing)return false
    const opener=listOpener(app.settings.shortcutMode,e)
    if(opener&&!textField(e.target)&&!(this.active&&navigation.has(code))){
      const state=this.current||owner(app,e.target)
      if(!state)return false
      e.preventDefault()
      if(e.repeat)return true
      // A dedicated Shift opens on release, with no tap deadline. Using
      // another key first leaves the normal chord, including Shift+Tab.
      if(opener==='release')this.pending={state,code}
      else if(this.active)this.close()
      else this.open(state)
      return true
    }
    if(!this.active)return false
    // A shifted direction can share its physical key with the opposite
    // direction. Let the normal resolver distinguish those two gestures.
    const plain=!navigation.has(code)&&code!=='ShiftLeft'&&code!=='ShiftRight'
    const action=plain&&this.current.dodge&&bindings.resolve(this.current.context,e)
    const hit=plain&&this.rows.find(r=>!r.button.hidden&&
      (this.current.dodge?r.id===action?.id:r.keys.some(k=>k.code===code)))
    const menu=plain&&!hit&&menuActionFor('menu',e)?.id
    if(!this.current.practice&&action&&!e.repeat&&!hit&&(!menu||action.id==='dodge')){
      if(!valid(app,this.current)){this.close();e.preventDefault();return true}
      // The picker must never swallow a fresh interaction or menu key.
      // The dodge key itself always cancels a second, deliberate press.
      this.close()
      if(action.id==='dodge'||action.id==='back'){e.preventDefault();return true}
      return false
    }
    this.handle(e,menu,hit)
    return true
  }
  handle(e,menu,hit){
    const code=menu==='previous'||menu==='next'?'Tab':menu==='confirm'?'Enter':menu==='back'?'Escape':e.code
    const editing=e.target===this.search
    if(editing&&!['Tab','Escape','ArrowUp','ArrowDown','Enter','NumpadEnter'].includes(code))return
    e.preventDefault()
    if(!valid(this.app,this.current)){this.close();return}
    if(this.current.dodge&&Object.hasOwn(moves,code)){
      this.focus(this.rows.find(row=>row.id===moves[code]).button)
      return
    }
    const buttons=this.rows.filter(row=>!row.button.hidden).map(row=>row.button)
    if(code==='Tab'||code.startsWith('Arrow')||code==='Home'||code==='End'){
      const items=code==='Tab'?[this.cancel,...(this.search?[this.search]:[]),...buttons]:buttons
      if(!items.length)return
      const back=code==='Tab'?(menu?menu==='previous':e.shiftKey):code==='ArrowUp'||code==='ArrowLeft'
      const from=items.indexOf(e.target)
      const index=code==='Home'?0:code==='End'?items.length-1:
        from<0?back?items.length-1:0:(from+items.length+(back?-1:1))%items.length
      this.focus(items[index])
      return
    }
    if(e.repeat||code==='ShiftLeft'||code==='ShiftRight')return
    this.last=e.code
    if(code==='Escape'){
      if(this.search?.value&&!this.current.practice){
        this.search.value=''
        this.filter()
        this.focus(this.search)
      }else this.close()
    }else if(code==='Enter'||code==='NumpadEnter'||code==='Space'){
      if(editing){
        if(buttons.length===1)this.choose(buttons[0],e)
        else if(buttons.length)this.focus(buttons[0])
      }else if(e.target===this.cancel)this.close()
      else this.choose(e.target,e)
    }else if(hit)this.choose(hit.button,e)
    else this.status.textContent='Choose a listed key or use ↑ and ↓ to browse.'
  }
}
