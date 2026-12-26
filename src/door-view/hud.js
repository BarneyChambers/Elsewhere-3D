import {cap,ariaKeys} from '../control-labels.js'
import {esc} from '../icons.js'
import {phrase} from '../message-format.js'
import {viewerOffer} from './observe.js'

// Only report a strike recorded for this exact door. A closed leaf
// can have been forced before and still yield to the next blow.
const warning=hits=>hits>=3?phrase('viewer.weak','One more hit opens it'):
  hits>=1?phrase('viewer.dented','Latch damaged'):''

export function viewerHint(g,offer,hints){
  if(offer?.action!=='door')return ''
  const spot=viewerOffer(g,offer)
  if(!spot)return ''
  if(spot.hint){
    const latch=spot.blocked&&warning(g.doorDamage?.[offer.item.id])
    const hint=[hints&&spot.hint,latch].filter(Boolean).join(' · ')
    return hint?'<span class="viewerHint" dir="auto">'+esc(hint)+'</span>':''
  }
  return '<button class="viewerRaise" type="button" tabindex="-1" aria-keyshortcuts="'+ariaKeys(['peephole'])+
    '" data-do="doorView:'+spot.key+'">'+cap('peephole')+' '+esc(phrase('viewer.raise','Peephole'))+'</button>'
}

export function viewerDisplay(state,hints){
  const side=state.f.pocket?phrase('viewer.landing','Landing'):phrase('viewer.street','Outside')
  const latch=warning(state.latchHits),door=latch||phrase('viewer.closed','Door closed')
  const look=phrase('viewer.look','Look')
  const lower=phrase('viewer.lower','Lower')
  const keys=['lookLeft','lookUp','lookDown','lookRight'].map(cap).join(' ')
  const drag=hints&&!latch?'<span class="viewerDrag">'+esc(phrase('viewer.drag','Drag to look'))+'</span>':''
  const status='<span'+(latch?' class="viewerWarning"':'')+'>'+esc(door)+'</span>'
  return '<div class="viewerLabel" role="status"><strong>'+esc(side)+'</strong>'+status+drag+'</div>'+
    (hints?'<div class="viewerLook">'+esc(look)+' '+keys+'</div>':'')+
    '<button type="button" tabindex="-1" class="viewerLower" data-do="doorView:lower" aria-keyshortcuts="'+
    ariaKeys(['back','peephole'])+'">'+cap('back')+' '+esc(lower)+'</button>'
}
