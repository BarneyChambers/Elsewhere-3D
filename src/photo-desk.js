import {printTitle,validPrint,photoRig,photoAspect} from './photo-stamp.js'
import {PhotoSplit} from './photo-split.js'
import {reframeBlock,refit} from './photo-fit.js'
import {skies} from './climate.js'
import {esc} from './icons.js'

const get=id=>document.getElementById(id)
function savedLight(e){
  if(skies.includes(e?.weather)&&typeof e.time==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(e.time)){
    const [hour,minute]=e.time.split(':').map(Number)
    return {sky:e.weather,minute:hour*60+minute}
  }
}
const frameIcon='<svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M2 8V3h5m6 0h5v5m0 4v5h-5m-6 0H2v-5M7 10h6m-3-3v6"/></svg>'

// Everything here is a viewfinder aid. Both JPEG paths read the original
// WebGL canvas. No comparison uses a readback or another world render.
export const viewfinderHTML=`
  <div id="photoWipe" aria-hidden="true" hidden>
    <div id="photoPlate"><img id="photoReference" alt=""></div>
    <div id="photoCut"><span id="photoLeft">Print</span><span id="photoRight">Live</span></div>
  </div>
  <div id="photoGuide" aria-hidden="true" hidden><div><i></i><i></i><b></b></div></div>`
export const deskHTML=hasCamera=>`
  <section class="photoDeck" aria-label="Composition">
    <div class="photoDeckBar">
      <button class="button" id="photoCompose" aria-expanded="false" aria-controls="photoDesk">${frameIcon} Compose</button>
      <button class="button" id="photoSwap" hidden></button>
    </div>
    <div id="photoDesk" hidden>
      <div class="photoPair" id="photoToolsChoice" role="group" aria-label="Composition tools" hidden>
        <button class="button" id="photoChooseFrame" aria-controls="photoComposition" aria-pressed="true">Frame</button>
        <button class="button" id="photoChoosePrint" aria-controls="photoPrints" aria-pressed="false">Local prints</button>
      </div>
      <label>Guide<select id="guideType" aria-label="Framing guide">
        <option value="off">Off</option><option value="thirds">Thirds</option><option value="gold">Golden grid</option>
        <option value="square">Square · 1:1</option><option value="vertical">Portrait · 4:5</option>
        <option value="scope">Scope · 2.39:1</option>
        <option value="saved" id="guidePrint" hidden>Print shape</option>
      </select></label>
      <div id="photoComposition">
        <div class="photoPair" id="photoFitTools" hidden>
          <button class="button" id="photoFit">Fit again</button>
          <button class="button" id="photoTurn">Other side</button>
          <button class="button" id="photoProfile" hidden>Profile</button>
        </div>
        ${hasCamera?'<label>Print title<input id="photoName" autocomplete="off" type="text" placeholder="Optional" maxlength="32" spellcheck="false"></label>':''}
        <div class="photoPair">
          <button class="button" id="photoHold">Hold angle A</button>
          <button class="button" id="photoPeek" aria-pressed="false" hidden>Split A/B</button>
        </div>
        <small id="angleState" role="status">Hold a view, then change the camera or light to compare.</small>
      </div>
      <div id="photoPrints" hidden>
        <div id="photoSaved" hidden>
          <label>Print<select id="photoRecall"></select></label>
          <div><button class="button" id="photoLoad">Load angle</button><button class="button" id="photoLight" title="Preview the recorded minute and weather" hidden>Try light</button></div>
        </div>
        <button class="button" id="photoCompare" aria-pressed="false" hidden>Compare with print</button>
        <small id="photoCaption" hidden></small>
      </div>
      <label id="photoSplit" hidden>Split<input aria-label="Comparison split position" type="range" id="photoDivider" min="2" max="98" step="1" value="50"></label>
      <small>Exports and prints always use the full live view.</small>
    </div>
    <small id="photoHint" role="status"></small>
  </section>`

export class PhotoDesk{
  constructor(photo){
    this.photo=photo
    this.panel=get('photoDesk')
    this.trigger=get('photoCompose')
    this.name=get('photoName')
    this.split=new PhotoSplit(photo)
    this.trigger.onclick=()=>this.show(this.panel.hidden)
    get('photoChooseFrame').onclick=()=>this.choose(false)
    get('photoChoosePrint').onclick=()=>this.choose(true)
    get('guideType').onchange=e=>this.guide(e.target.value)
    get('photoFit').onclick=()=>refit(photo,'auto')
    get('photoTurn').onclick=()=>refit(photo,'reverse')
    get('photoProfile').onclick=()=>refit(photo,'profile')
    get('photoHold').onclick=()=>this.hold()
    get('photoSwap').onclick=()=>this.swap()
    get('photoRecall').onchange=()=>{
      const e=this.choice()
      if(this.eligible(e))this.reference(e)
      this.showLight()
    }
    get('photoLoad').onclick=()=>this.load(this.choice())
    get('photoLight').onclick=()=>{
      const edit=savedLight(this.choice())
      if(edit)this.photo.sky.change(edit)
    }
  }
  choose(prints){
    get('photoChooseFrame').setAttribute('aria-pressed',String(!prints))
    get('photoChoosePrint').setAttribute('aria-pressed',String(prints))
    get('photoPrints').hidden=!prints
    get('photoComposition').hidden=prints
    this.panel.scrollTop=0
  }
  show(open){
    if(open){
      this.photo.sky.show(false)
      get('photoAdjust').setAttribute('aria-expanded','false')
    }
    this.panel.hidden=!open
    this.trigger.setAttribute('aria-expanded',String(open))
    this.hint()
  }
  dismiss(){
    if(this.panel.hidden){
      const adjust=get('photoAdjust')
      if(!adjust.offsetWidth||adjust.getAttribute('aria-expanded')!=='true')return false
      adjust.setAttribute('aria-expanded','false')
      adjust.focus()
      return true
    }
    this.show(false)
    this.trigger.focus()
    return true
  }
  guide(kind){
    const el=get('photoGuide')
    el.hidden=kind==='off'
    el.className=kind
    get('guideType').value=kind
  }
  hint(){
    const text=this.photo.cropped&&this.photo.match?'Print edges cropped · rotate for full width':
      this.photo.cropped?'Tight frame · try another angle':
      this.photo.obstructed?'Foreground in view · drag to reframe':
      this.split.mode?'Drag the divider · live view on right':
      this.local&&this.panel.hidden?'Saved angle here · open Compose':
      this.source&&this.panel.hidden?'Compose to compare with print':''
    const label=get('photoHint')
    if(label.textContent!==text)label.textContent=text
  }
  hold(){
    this.other=this.other?null:this.capture()
    this.side='B'
    this.split.hold(this.other,'A')
    this.state()
  }
  capture(){
    const {subject,fov,distance,lift,blur,hide,scene,sky,fitAspect}=this.photo
    return {subject,yaw:scene.camYaw,pitch:scene.pitch,fov,distance,lift,blur,hide,
      sky:sky.preview(),title:this.name?.value,fit:!!fitAspect,fitSide:this.photo.fitSide,aspect:photoAspect(this.photo.view)}
  }
  swap(){
    if(!this.other||!this.photo.available(this.other.subject))return
    const next=this.other
    this.other=this.capture()
    this.split.hold(this.other,this.side)
    this.side=this.side==='A'?'B':'A'
    this.photo.sky.restore(next.sky)
    if(this.name)this.name.value=next.title
    this.photo.recall(next)
    this.state()
  }
  state(){
    const swap=get('photoSwap')
    swap.hidden=!this.other
    swap.textContent=this.side==='A'?'See B':'See A'
    get('photoHold').textContent=this.other?'Clear A/B':'Hold angle A'
    get('angleState').textContent=this.other?'Editing '+this.side+' · Switch to compare. Both angles last until you leave.':
      'Hold a view, then change the camera or light to compare.'
  }
  eligible(e){
    const {game,scene,subjects}=this.photo
    return e?.frame&&photoRig(game,scene.glasses)===e.frame.rig&&
      (e.frame.power||0)===(scene.glasses||0)&&validPrint(e.jpeg)&&!reframeBlock(game,e,subjects)
  }
  list(){
    const select=get('photoRecall')
    const choices=this.photo.game.prints.map((e,i)=>this.eligible(e)?
      '<option value="'+i+'">'+esc((e.frame.title||e.where)+' · '+e.time)+'</option>':'').reverse().join('')
    this.local=!!choices
    get('photoSaved').hidden=!choices
    get('photoToolsChoice').hidden=!choices&&!this.source
    select.innerHTML=choices
    if(this.source&&this.eligible(this.source))select.value=String(this.photo.game.prints.indexOf(this.source))
    if(!this.source&&this.eligible(this.choice()))this.reference(this.choice())
    this.choose(!!this.source&&!this.other)
    this.showLight()
    this.hint()
  }
  choice(){
    return this.photo.game.prints[Number(get('photoRecall').value)]
  }
  showLight(){
    get('photoLight').hidden=!savedLight(this.choice())
  }
  load(print){
    if(!this.eligible(print)||!this.photo.available(print.frame.subject))return
    this.photo.recall(print.frame)
    if(this.name)this.name.value=print.frame.title
    this.reference(print)
    get('photoRecall').value=String(this.photo.game.prints.indexOf(print))
    this.showLight()
  }
  reference(print,now=false){
    this.split.keep(print,now)
    this.source=print
    const name=printTitle(print.frame?.title)||print.where
    get('photoCaption').textContent=name+' · '+print.time+' · '+print.weather
    get('photoCaption').hidden=get('photoCompare').hidden=false
    get('guidePrint').hidden=!print.frame
    if(get('guideType').value==='saved')this.guide(print.frame?'saved':'off')
    this.hint()
  }
}
