import {bindings} from './key-bindings.js'
import {usableRoute} from '../Elsewhere/src/routing.js'
import {viewParams,viewWorldKey} from '../Elsewhere/app/view-link.js'
import {unpack} from './files.js'
import {GENERATOR_ID} from '../Elsewhere/src/revision.js'
import {metres} from './location.js'
import {button} from './icons.js'
import {$,square,update} from './hud.js'

// Host side only. The atlas exposes its own frame lifecycle and view events.
// Use the same signed, rounded metre values in the start preview and in
// New game. Keep the underlying camera at full precision, including zoom.
const groupedMetres=new Intl.NumberFormat('en-GB',{minimumFractionDigits:1,maximumFractionDigits:1})
export function atlasPosition(x,y){
  return [x,y].map((n,i)=>'<bdi dir="ltr" translate="no">'+(i?'Y ':'X ')+groupedMetres.format(+metres(n))+' m</bdi>').join(' ')
}

const validCamera=q=>typeof q?.seed==='string'&&Number.isFinite(q.x)&&Number.isFinite(q.y)&&
  (q.z===undefined||Number.isFinite(q.z))
function matchingCamera(q){
  try{
    const key=viewWorldKey(q.seed,q.generator)
    return q.planKey===undefined||q.planKey===key
  }catch{return false}
}
const currentStage=q=>q.lakeStage==null||q.lakeStage==='current'

// Hosted srcdoc inherits the game origin. A local file may have an opaque
// origin, so also require access to the same frame document on every call.
function atlasOrigin(){
  const host=globalThis.location
  return host?.protocol==='https:'||host?.protocol==='http:'?host.origin:'*'
}
function frameView(frame,expected){
  const child=frame?.contentWindow
  if(!child||frame.contentDocument===null)return null
  // Older unkeyed viewers may only post messages. If a live reader exists,
  // its missing value means the next world isn't ready yet.
  const now=child.atlasView?child.atlasView():expected.planKey===undefined?expected:null
  if(!now||now.seed!==expected.seed||now.revision!==expected.revision||now.generator!==expected.generator||
     !matchingCamera(now)||currentStage(now)!==currentStage(expected))return null
  return now
}

let viewerSource
export class Atlas{
  constructor(app){
    this.app=app
    addEventListener('message',e=>{
      if(!this.frame?.contentWindow||e.source!==this.frame.contentWindow||this.frame.contentDocument===null)return
      const origin=atlasOrigin()
      if(origin!=='*'&&e.origin!==origin)return
      const q=e.data
      if(q?.source==='elsewhere-close'){app.close();return}
      if(q?.source!=='elsewhere-atlas'||!validCamera(q))return
      if(q.generator!==GENERATOR_ID){
        this.view=null
        update('where3d','Atlas generator mismatch. Reopen a matching Elsewhere 3D build.')
        update('atlasActions','')
        return
      }
      if(!matchingCamera(q)||!frameView(this.frame,q))return
      if(!currentStage(q)){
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
      const label=same?'Destination':'Start'
      update('where3d',q.pending?'Preview the edited seed first':
        label+'<small data-x="'+q.x+'" data-y="'+q.y+'">'+atlasPosition(q.x,q.y)+'</small>')
      update('atlasActions',(!q.pending&&same?square('locateAtlas','crosshair','Centre on survivor')+
        button('pinAtlas',route?'Follow route':'Set waypoint',route?'map':'pin'):'')+
        button('travel',q.pending?'Preview seed':same?'Travel to centre':'Play at centre',q.pending?'map':'compass','primary'))
      if(same&&!this.sent){this.send('progress',{progress:g.snapshot()});this.sent=true}
    })
  }
  send(action,data={}){
    if(!this.view||!frameView(this.frame,this.view))return
    const {seed,revision}=this.view
    this.frame?.contentWindow?.postMessage({...data,source:'elsewhere-game',action,seed,revision,generator:GENERATOR_ID,planKey:viewWorldKey(seed)},atlasOrigin())
  }
  // Read synchronously at activation. A user can pan or type just before
  // clicking, between the frame's ordinary progress updates.
  current(){
    if(!this.view)return null
    const q=frameView(this.frame,this.view)
    // A seed or stage can change before its new buttons reach the host.
    // Never apply the previous world's action to the newly loaded one.
    if(!validCamera(q)||q.generator!==GENERATOR_ID||!matchingCamera(q)||!currentStage(q))return null
    if(q.seed!==this.view.seed||q.revision!==this.view.revision)return null
    // A pinned route outlives the iframe. Bring its legs and waypoints
    // into the game's realm just like the ordinary postMessage result.
    return structuredClone(q)
  }
  destination(){
    const q=this.current()
    if(!q?.pending)return q
    this.send('applySeed')
    return null
  }
  async show(seed,p,z=16.5){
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
    const game=this.app?.game
    if(game)frame.dataset.survivor=game.seed
    const resume=!game&&this.menuCamera
    frame.dataset.viewport=viewParams(resume||{seed,x:p[0],y:p[1],z}).toString()
    frame.dataset.closeKeys=[...bindings.map.get('atlas'),...bindings.map.get('back')].join(' ')
    frame.dataset.link=['https:','http:'].includes(location.protocol)?location.origin+location.pathname:''
    frame.srcdoc=viewerSource
  }
  hide(){
    const view=!this.app?.game&&this.current()
    if(view){
      const {seed,x,y,z}=view
      this.menuCamera={seed,x,y,z}
    }
    this.frame?.remove()
    this.frame=this.view=null
    $('atlas').hidden=true
  }
}
