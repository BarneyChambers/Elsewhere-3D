import {liveSource,menuAction} from './server-actions.js'
import {markCounter,currentOffer} from './stock/counter-selection.js'
import {localCounter,exchange} from './trade.js'
import {checkout} from './stock/checkout.js'
import {journalClickGuard,cancelClickGuard} from './input-keys.js'
import {requestCampTake} from './inventory.js'
import {chooseAmount} from './quantity.js'
import {moveAmount,takeContainer} from './transfer-plan.js'
import {putOnSet} from './wardrobe/dressing.js'
import {panel} from './panels.js'
import {update} from './hud.js'
import {esc} from './icons.js'

// Keep the browser button and keyboard shortcuts on one transfer path. The
// room owns a marked pickup even when it refuses to send it.
export function panelCommand(app,raw,amount,offer){
  const [cmd,k,dye]=raw.split(':')
  if(cmd==='counterMap'||cmd==='buy'||cmd==='sell'||cmd==='buyList')return counterCommand(app,raw,offer)
  if(!['take','stow','all','dress','takeAmount','stowAmount'].includes(cmd))
    return app.otherCommand(raw,amount)
  return transfer(app,cmd,k,dye,amount)
}

// Keep the original offer through local prediction and host reconciliation.
// A stale click cannot be resent on behalf of the next counter in reach.
export async function counterCommand(app,raw,offer,render=panel){
  const g=app.game
  if(!g||app.opening||app.loading||app.panelId!=='exchange')return
  const [cmd,k,dye,extra]=raw.split(':')
  const prior=g.messages.at(-1)
  app.audio.unlock()
  let traded=false
  if(cmd==='counterMap'){
    if(dye===undefined&&markCounter(g,k)){
      app.audio.play('ui')
      app.show('map')
      return
    }
    g.message('That shop is no longer nearby. Your map pin is unchanged.')
  }else{
    const f=localCounter(g)
    const message={...menuAction(cmd,k,f,undefined,dye),offer}
    if(extra!==undefined||cmd!=='sell'&&dye!==undefined||!currentOffer(g,message))
      g.message('That offer changed. Check the counter and choose again.')
    else if(app.online?.dedicated&&!app.online.command(message))
      g.message('Trade was not sent. Reconnect and check the counter again.')
    else traded=cmd==='buyList'?checkout(g,k):exchange(g,k,cmd==='sell',dye)
  }
  if(traded)app.save()
  else app.audio.play('deny')
  render(app)
  announceCommand(app,g,prior)
}

async function transfer(app,cmd,k,dye,amount){
  const g=app.game
  if(!g||app.opening||app.loading||app.panelId!=='loot')return
  const prior=g.messages.at(-1)
  const live=app.online?.dedicated?app.data:liveSource(g,app.data)
  if(!live){
    g.message('Source out of reach or empty');g.sound('deny');app.resume();return
  }
  if(cmd==='takeAmount'||cmd==='stowAmount'){
    const source=app.data,deposit=cmd==='stowAmount'
    chooseAmount(g,live,g.cache[live.id],k,deposit,n=>{
      if(app.game===g&&app.panelId==='loot'&&app.data===source)
        panelCommand(app,(deposit?'stow:':'take:')+k,n).catch(err=>app.error(err))
    })
    return
  }
  let owned=false
  if(app.online?.dedicated){
    const message=menuAction(cmd,k,app.data,amount,dye)
    owned=requestCampTake(app,message,text=>g.message(text))
    if(!owned)app.online.command(message)
  }
  app.audio.unlock()
  if(cmd==='dress')app.audio.play('ui')
  if(!owned){
    if(cmd==='all')takeContainer(g,live,k)
    else if(cmd==='dress')putOnSet(g,live,k)
    else if(!moveAmount(g,live,k,amount??1,cmd==='stow')&&!g.coopWorld?.pending?.size)g.sound('deny')
    if(!Object.keys(g.cache[live.id]||{}).length&&!live.storage){g.cleanDrop(live);app.resume()}
    else panel(app)
  }
  announceCommand(app,g,prior)
}

export function announceCommand(app,g,prior){
  const last=g?.messages.at(-1)
  if(g&&!app.playing&&app.game===g&&last!==prior&&last?.until>g.time){
    clearTimeout(app.menuNotice)
    // The injury row already shows this receipt. Keep its live announcement
    // without laying a second copy over the journal tabs.
    const treated=last.group==='treatment'||last.group==='relief'&&app.panelId==='journal'&&app.group==='Posts'
    update('messages',(treated?'<span class="srOnly">':'<span>')+esc(last.text)+'</span>')
    // The panel clock runs while simulation time is frozen. Don't
    // replay a delivered quest receipt when the player resumes.
    if(last.group==='relay'||treated)g.messages.pop()
    app.menuNotice=setTimeout(()=>{if(!app.playing)update('messages','')},2350)
  }
}

export function installPanelClicks(app){
  const repeatedChoice=journalClickGuard(),afterCancel=cancelClickGuard()
  document.addEventListener('mousedown',e=>{
    // Leave keyboard focus where cancellation put it.
    if(e.button===0&&afterCancel(null,e))e.preventDefault()
  })
  document.addEventListener('click',e=>{
    const b=e.target.closest('[data-do]')
    if(!b)return
    e.preventDefault()
    if(afterCancel(b.dataset.do,e)||b.getAttribute('aria-disabled')==='true'||repeatedChoice(b.dataset.do,e))return
    if((app.panelId==='loot'||app.panelId==='craft'||app.panelId==='exchange')&&b!==document.activeElement)b.focus({preventScroll:true})
    // Some touch browsers leave focus on the previous list or canvas.
    // A return from this detour should land on the button that opened it.
    if(app.panelId==='map'&&b!==document.activeElement&&
      ['inspect','markField','motorsPage','shops','boatPage','copyView','atlas'].includes(b.dataset.do))
      b.focus({preventScroll:true})
    panelCommand(app,b.dataset.do+(b.dataset.craftQuote||''),b.dataset.recipeCount?Number(b.dataset.recipeCount):undefined,b.dataset.offer).catch(err=>app.error(err))
  })
}
