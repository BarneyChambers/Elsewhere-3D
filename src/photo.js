import {inLens} from './observations.js'
import {keyText} from './control-labels.js'
import {keepPrint,printLimit} from './finds.js'
import {experimentHTML,SkyControls} from './sky-controls.js'
import {clamp,dist,middle,heading,sub} from './geo.js'
import {$} from './hud.js'
import {esc,icon} from './icons.js'

// The scene freezes at the current pose. Camera edits live in an ephemeral
// object so leaving photo mode never changes the player's aim or game save.
export class Photo{
  constructor(game,view,telephoto=false,fieldLens=0){
    this.game=game;this.view=view
    this.scene=Object.create(game)
    this.scene.photo=this
    this.scene.focus=false
    this.scene.glasses=fieldLens
    const fixed=game.flight||fieldLens
    this.nearest=fieldLens?Math.min(12,Math.floor(view.cam.fov)):game.bag.camera&&game.bag.lens?12:27
    this.previous={distance:view.camDistance,fov:view.cam.fov,height:view.lastHeight,focus:view.screen.focus.value}
    const el=this.el=$('photo')
    const slider=(label,key,min,max,step)=>`<label>${label}<input aria-label="${label}" type="range" id="photo-${key}" min="${min}" max="${max}" step="${step}"></label>`
    const partner=game.partner
    const close=!fixed&&!game.helm&&partner&&!partner.ride&&dist(partner.p,game.p)<18
    const frames=[['free','Free orbit']]
    if(!fixed&&!game.driving&&!game.helm&&!game.board)frames.push(['portrait','My portrait'])
    if(close)frames.push(['companion',partner.name+'’s portrait'],['pair','Both survivors'])
    const options=frames.map(([k,text])=>'<option value="'+k+'">'+esc(text)+'</option>').join('')
    el.hidden=false
    el.innerHTML=`<div class="photoTitle"><b>${icon('camera')} Photo mode</b><div class="tiny">${esc(game.town)} &nbsp; / &nbsp; <span id="shotTime">${game.date}</span></div>
      <span>Drag to ${fixed?'look':'orbit'} &nbsp; · &nbsp; ${keyText('photoIn')} / ${keyText('photoOut')} to zoom &nbsp; · &nbsp; ${keyText('hud')} to hide controls</span></div>
      ${experimentHTML(game)}
      <div class="photoFocus">${frames.length>1?'<select aria-label="Frame" id="photoFrame">'+options+'</select>':''}${slider('Depth blur','blur',0,100,1)}</div>
      <div class="photoTools">${slider(this.nearest===12?'Telephoto':'Lens','fov',this.nearest,89,1)}${slider('Distance','distance',1.1,13,.1)}${slider('Height','lift',.24,3.5,.02)}
      <button class="button" id="photoSubject">${icon('run')}<span>Hide survivor</span></button>
      ${game.bag.camera?'<button class="button" id="print">'+icon('camera')+'<span>Keep print</span></button>':''}
      <button class="button" id="photoReset">Reset</button>
      <a id="photoDownload" class="button primary" title="Save the scene without controls or game progress as a JPEG" download="Elsewhere-3D-photo.jpg">${icon('load')} Save photo</a>
      <button class="button" id="retryPhoto" hidden>Photo failed · Retry</button>
      <button class="square" aria-label="Leave photo mode" data-do="close">${icon('x')}</button></div>`
    $('retryPhoto').onclick=()=>this.change()
    this.controls=['distance','lift','fov','blur']
    if(fixed){
      for(const el of [$('photo-distance').parentElement,$('photo-lift').parentElement,$('photoSubject'),$('photo-blur').parentElement.parentElement])el.hidden=true
    }
    if($('photoFrame'))$('photoFrame').onchange=e=>this.frame(e.target.value)
    for(const key of this.controls)$('photo-'+key).oninput=e=>{this[key]=+e.target.value;this.change()}
    $('photoSubject').onclick=()=>{this.hide=!this.hide;this.update()}
    if($('print')){
      $('print').onclick=()=>this.print()
      this.printState()
    }
    $('photoReset').onclick=()=>{this.sky.reset();this.reset()}
    let drag
    el.onpointerdown=e=>{
      if(e.target!==el)return
      drag=[e.clientX,e.clientY,this.scene.camYaw,this.scene.pitch]
      el.setPointerCapture(e.pointerId)
    }
    el.onpointermove=e=>{
      if(!drag)return
      this.scene.camYaw=drag[2]-(e.clientX-drag[0])*.006/(this.scene.glasses||1)
      this.scene.pitch=clamp(drag[3]-(e.clientY-drag[1])*.005/(this.scene.glasses||1),game.flight?-1.566:-1,game.flight?1.566:1.27)
      this.change()
    }
    el.onlostpointercapture=el.onpointerup=()=>{drag=null}
    el.onwheel=e=>{
      e.preventDefault();this.fov=clamp(this.fov+Math.sign(e.deltaY)*3,this.nearest,89);this.update()
    }
    this.ticket=0
    this.sky=new SkyControls(this)
    this.reset()
    if(telephoto&&this.nearest===12){
      this.fov=18;this.hide=true
      if(!game.driving){this.distance=1.1;this.lift=1.58}
      this.update()
    }
  }
  frame(kind){
    if(kind==='free'){this.reset();return}
    const g=this.game,companion=kind==='companion'
    const pair=kind==='pair',a=companion?g.partner:g
    this.subject=kind
    this.hide=companion
    this.blur=pair?46:79
    if(pair){
      this.center=middle(g.p,g.partner.p);this.base=(g.y+g.partner.y)*.5
      this.scene.camYaw=heading(sub(g.partner.p,g.p))+Math.PI/2
      this.scene.pitch=.108;this.distance=clamp(dist(g.p,g.partner.p)*1.018+2.4,2.9,13)
      this.fov=42;this.lift=1.19
    }else{
      const actor=companion?this.view.friend:this.view.player
      const z=actor.head.matrixWorld.elements[13]-a.y
      this.center=a.p;this.base=a.y
      this.scene.camYaw=a.yaw+Math.PI+.186;this.scene.pitch=.034
      this.distance=1.4;this.fov=31;this.lift=clamp(z-.052,.24,3.5)
    }
    this.update()
  }
  reset(){
    this.subject='free';this.center=null;this.base=this.game.y;this.blur=0
    if($('photoFrame'))$('photoFrame').value='free'
    this.scene.camYaw=this.game.camYaw;this.scene.pitch=this.game.pitch
    this.fov=Math.round(this.previous.fov);this.lift=this.game.driving?1.6:1.16
    this.distance=this.game.driving?7.3:this.game.room?2.3:3.85
    if(this.game.helm){
      const {length,height}=this.game.helm.plan
      this.lift=clamp(height*.48,1.21,3.5)
      this.distance=clamp(length*1.29,6.1,18)
    }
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
    if(k==='Equal'||k==='Minus'){
      this.fov=clamp(this.fov+(k==='Equal'?-3:3),this.nearest,89)
      this.update()
    }
    if(k.startsWith('Arrow')){
      const horizontal=k==='ArrowLeft'?-1:k==='ArrowRight'?1:0
      this.scene.camYaw+=.065*horizontal
      this.scene.pitch=clamp(this.scene.pitch+(horizontal?0:k==='ArrowUp'?-.045:.045),-1,1.27)
      this.change()
    }
  }
  printState(kept=false){
    const b=$('print')
    if(!b)return
    const n=this.game.prints.length
    b.disabled=kept||n>=printLimit
    b.querySelector('span').textContent=kept?'Saved · Journal / Album':n>=printLimit?'Album full':'Keep print · '+n+'/'+printLimit
  }
  print(){
    // Read the game frame during the same WebGL draw, before the swap.
    const canvas=document.createElement('canvas'),source=this.view.canvas
    this.view.draw(this.scene,0)
    const k=Math.min(360/source.width,216/source.height)
    canvas.width=Math.max(1,Math.round(source.width*k));canvas.height=Math.max(1,Math.round(source.height*k))
    const ctx=canvas.getContext('2d')
    ctx.imageSmoothingQuality='high';ctx.drawImage(source,0,0,canvas.width,canvas.height)
    let jpeg=canvas.toDataURL('image/jpeg',.78)
    if(jpeg.length>28000)jpeg=canvas.toDataURL('image/jpeg',.48)
    const {cam,origin}=this.view,v=cam.position,m=cam.matrixWorld.elements
    const seen=inLens(this.game,[v.x+origin[0],v.z+origin[1]],v.y,[-m[8],-m[9],-m[10]],cam.fov,true)
    if(keepPrint(this.game,jpeg,this.scene,seen)){
      this.printState(true)
      if(seen)$('print').querySelector('span').textContent='Saved · '+seen.label
    }
    else $('print').querySelector('span').textContent='Could not save'
  }
  change(){
    this.printState()
    this.dirty=true
    this.ticket++
    const link=$('photoDownload')
    link.removeAttribute('href');link.setAttribute('aria-disabled','true')
    link.hidden=false
    $('retryPhoto').hidden=true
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
    const failed=()=>{
      if(ticket!==this.ticket)return
      $('photoDownload').hidden=true
      $('retryPhoto').hidden=false
    }
    try{
      view.canvas.toBlob(blob=>{
        if(ticket!==this.ticket)return
        if(!blob)return failed()
        try{
          const next=URL.createObjectURL(blob)
          if(this.url)URL.revokeObjectURL(this.url)
          const link=$('photoDownload')
          link.href=this.url=next
          link.removeAttribute('aria-disabled')
        }catch{failed()}
      },'image/jpeg',.965)
    }catch{failed()}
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

