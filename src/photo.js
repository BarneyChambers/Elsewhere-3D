import {clamp} from './geo.js'
import {$} from './hud.js'
import {esc,icon} from './icons.js'

// The scene freezes at the current pose. Camera edits live in an ephemeral
// object so leaving photo mode never changes the player's aim or game save.
export class Photo{
  constructor(game,view){
    this.game=game;this.view=view
    this.scene=Object.create(game)
    this.scene.photo=this
    this.scene.focus=false
    this.previous={distance:view.camDistance,fov:view.cam.fov,height:view.lastHeight,focus:view.screen.focus.value}
    const el=this.el=$('photo')
    const slider=(label,key,min,max,step)=>`<label>${label}<input aria-label="${label}" type="range" id="photo-${key}" min="${min}" max="${max}" step="${step}"></label>`
    el.hidden=false
    el.innerHTML=`<div class="photoTitle"><b>${icon('camera')} Photo mode</b><div class="tiny">${esc(game.town)} &nbsp; / &nbsp; ${game.date}</div>
      <span>Drag to orbit &nbsp; · &nbsp; Scroll to zoom &nbsp; · &nbsp; H to hide controls</span></div>
      <div class="photoTools">${slider('Lens','fov',27,89,1)}${slider('Distance','distance',1.1,13,.1)}${slider('Height','lift',.24,3.5,.02)}
      <button class="button" id="photoSubject">${icon('run')}<span>Hide survivor</span></button>
      <button class="button" id="photoReset">Reset</button>
      <a id="photoDownload" class="button primary" download="Elsewhere-3D-${esc(game.seed.replace(/[^a-z0-9_-]/gi,'_'))}-${Math.round(game.time*1000)}.jpg">${icon('load')} Save photo</a>
      <button class="square" aria-label="Leave photo mode" data-do="close">${icon('x')}</button></div>`
    this.controls=['distance','lift','fov']
    for(const key of this.controls)$('photo-'+key).oninput=e=>{this[key]=+e.target.value;this.change()}
    $('photoSubject').hidden=!!game.driving
    $('photoSubject').onclick=()=>{this.hide=!this.hide;this.update()}
    $('photoReset').onclick=()=>this.reset()
    let drag
    el.onpointerdown=e=>{
      if(e.target!==el)return
      drag=[e.clientX,e.clientY,this.scene.camYaw,this.scene.pitch]
      el.setPointerCapture(e.pointerId)
    }
    el.onpointermove=e=>{
      if(!drag)return
      this.scene.camYaw=drag[2]-(e.clientX-drag[0])*.006
      this.scene.pitch=clamp(drag[3]-(e.clientY-drag[1])*.005,-1,1.27)
      this.change()
    }
    el.onlostpointercapture=el.onpointerup=()=>{drag=null}
    el.onwheel=e=>{
      e.preventDefault();this.fov=clamp(this.fov+Math.sign(e.deltaY)*3,27,89);this.update()
    }
    this.ticket=0
    this.reset()
  }
  reset(){
    this.scene.camYaw=this.game.camYaw;this.scene.pitch=this.game.pitch
    this.fov=Math.round(this.previous.fov);this.lift=this.game.driving?1.6:1.16
    this.distance=this.game.driving?7.3:this.game.room?2.3:3.85
    this.hide=false
    this.update()
  }
  update(){
    for(const k of this.controls)$('photo-'+k).value=this[k]
    $('photoSubject').querySelector('span').textContent=this.hide?'Show survivor':'Hide survivor'
    this.change()
  }
  key(k){
    if(k==='KeyH')this.el.classList.toggle('quiet')
    if(k.startsWith('Arrow')){
      const horizontal=k==='ArrowLeft'?-1:k==='ArrowRight'?1:0
      this.scene.camYaw+=.065*horizontal
      this.scene.pitch=clamp(this.scene.pitch+(horizontal?0:k==='ArrowUp'?-.045:.045),-1,1.27)
      this.change()
    }
  }
  change(){
    this.dirty=true
    this.ticket++
    const link=$('photoDownload')
    link.removeAttribute('href');link.setAttribute('aria-disabled','true')
    clearTimeout(this.settle)
    this.settle=setTimeout(()=>{this.exporting=true;this.dirty=true},130)
  }
  render(){
    if(!this.dirty)return
    this.dirty=false
    const view=this.view
    view.draw(this.scene,0)
    if(!this.exporting)return
    this.exporting=false
    const ticket=this.ticket
    view.canvas.toBlob(blob=>{
      if(!blob||ticket!==this.ticket)return
      if(this.url)URL.revokeObjectURL(this.url)
      const link=$('photoDownload')
      link.href=this.url=URL.createObjectURL(blob)
      link.removeAttribute('aria-disabled')
    },'image/jpeg',.965)
  }
  dispose(){
    this.ticket++
    clearTimeout(this.settle)
    if(this.url)URL.revokeObjectURL(this.url)
    this.view.camDistance=this.previous.distance
    this.view.lastHeight=this.previous.height
    this.view.cam.fov=this.previous.fov
    this.view.screen.focus.value=this.previous.focus
    this.el.onpointerdown=this.el.onpointerup=this.el.onpointermove=this.el.onlostpointercapture=this.el.onwheel=null
    this.el.hidden=true;this.el.className='';this.el.innerHTML=''
  }
}

