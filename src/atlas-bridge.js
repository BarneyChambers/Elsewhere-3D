import {bindings} from './key-bindings.js'
import {usableRoute} from '../Elsewhere/src/routing.js'
import {viewParams} from '../Elsewhere/app/view-link.js'
import {unpack} from './files.js'
import {GENERATOR_ID} from '../Elsewhere/src/revision.js'
import {metres} from './location.js'
import {identifier,button} from './icons.js'
import {$,square,update} from './hud.js'

// Host side only. The atlas exposes its own frame lifecycle and view events.
let viewerSource
export class Atlas{
  constructor(app){
    this.app=app
    addEventListener('message',e=>{
      if(!this.frame||e.source!==this.frame.contentWindow)return
      const q=e.data
      if(q?.source==='elsewhere-close'){app.close();return}
      if(q?.source!=='elsewhere-atlas'||!Number.isFinite(q.x)||!Number.isFinite(q.y)||typeof q.seed!=='string')return
      if(q.generator!==GENERATOR_ID){
        this.view=null
        update('where3d','Atlas generator mismatch. Reopen a matching Elsewhere 3D build.')
        update('atlasActions','')
        return
      }
      if(q.lakeStage && q.lakeStage!=='current'){
        this.view=null
        update('where3d','This lake stage is available in the atlas only.')
        update('atlasActions','')
        return
      }
      if(q.revision!==this.view?.revision||q.seed!==this.view?.seed)this.sent=false
      this.view=q
      const g=app.game
      const same=g&&g.seed===q.seed
      const route=same&&usableRoute(q.plan||{p:q.journey})
      update('where3d',identifier(q.seed)+'<small dir="ltr" translate="no">'+metres(q.x)+' m E  /  '+metres(q.y)+' m S</small>')
      update('atlasActions',(same?square('locateAtlas','crosshair','Centre on survivor')+button('pinAtlas',route?'Follow route':'Set waypoint',route?'map':'pin'):'')+
        button('travel',same?'Travel here':'Play here','compass','primary'))
      if(same&&!this.sent){this.send('progress',{seed:g.seed,progress:g.snapshot()});this.sent=true}
    })
  }
  send(action,data={}){this.frame?.contentWindow?.postMessage({source:'elsewhere-game',action,seed:this.view?.seed,revision:this.view?.revision,...data,generator:GENERATOR_ID},'*')}
  async show(seed,p){
    const el=$('atlas')
    this.view=null;this.sent=false
    el.hidden=false
    el.innerHTML=`<div class="atlasbar">${button('close','Back','back')}<div id="where3d">Loading atlas…</div><div id="atlasActions" class="row"></div></div><iframe title="Elsewhere world atlas"></iframe>`
    const frame=this.frame=el.querySelector('iframe')
    try{viewerSource??=await unpack('atlas')}
    catch{
      if(this.frame!==frame)return
      frame.remove();this.frame=null
      update('where3d','<span role="alert">Atlas unavailable. Retry or choose Back.</span>')
      update('atlasActions',button('retryAtlas','Retry atlas','map','primary'))
      return
    }
    if(this.frame!==frame)return
    // Keep seed text out of the HTML. srcdoc also works inside a local file
    // and in embedded browsers that suppress navigation to blob documents.
    frame.dataset.atlas='1'
    if(this.app?.game)frame.dataset.survivor=this.app.game.seed
    frame.dataset.viewport=viewParams({seed,x:p[0],y:p[1],z:16.5})
    frame.dataset.closeKeys=[...bindings.map.get('atlas'),...bindings.map.get('back')].join(' ')
    frame.dataset.link=['https:','http:'].includes(location.protocol)?location.origin+location.pathname:''
    frame.srcdoc=viewerSource
  }
  hide(){
    this.frame?.remove()
    this.frame=null;$('atlas').hidden=true
  }
}
