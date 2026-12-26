import {Matrix3,Vector3} from 'three'
import {inLens} from './observations.js'
import {infectedInLens} from './infected-lens.js'
import {keyText} from './control-labels.js'
import {keepPrint,printLimit} from './finds.js'
import {experimentHTML,SkyControls} from './sky-controls.js'
import {clamp} from './geo.js'
import {opticFov} from './optics.js'
import {PhotoDesk,deskHTML,viewfinderHTML} from './photo-desk.js'
import {fitSubjects,photoSubjects,stillLocal} from './photo-fit.js'
import {photoAspect,stampFrame,matchLens} from './photo-stamp.js'
import {$} from './hud.js'
import {esc,icon} from './icons.js'

// The scene freezes at the current pose. Camera edits live in an ephemeral
// object so leaving photo mode never changes the player's aim or game save.
export class Photo{
  constructor(game,view,telephoto=false,fieldLens=0,online=false,reference){
    this.online=online
    this.game=game;this.view=view
    this.scene=Object.create(game)
    this.scene.photo=this
    this.scene.focus=false
    this.scene.glasses=fieldLens
    const fixed=game.flight||fieldLens
    const fieldFov=reference&&fieldLens&&view.settings?.fov?opticFov(view.settings.fov,fieldLens):view.cam.fov
    this.nearest=fieldLens?Math.max(1,Math.min(12,Math.floor(fieldFov))):game.bag.camera&&game.bag.lens?12:27
    this.previous={distance:view.camDistance,fov:view.cam.fov,height:view.lastHeight,focus:view.screen.focus.value}
    const el=this.el=$('photo')
    const slider=(label,key,min,max,step)=>`<label>${label}<input aria-label="${label}" type="range" id="photo-${key}" min="${min}" max="${max}" step="${step}"></label>`
    const {frames,ride}=this.subjects=photoSubjects(game,fieldLens)
    this.ride=ride
    const options=frames.map(([k,text])=>'<option value="'+k+'">'+esc(text)+'</option>').join('')
    el.hidden=false
    el.innerHTML=`${viewfinderHTML}<div class="photoLead"><div class="photoTitle"><b>${icon('camera')} Photo mode</b><div class="tiny">${esc(game.town)} &nbsp; / &nbsp; <span id="shotTime">${game.date}</span></div>
      <span>Drag to ${fixed?'look':'orbit'} &nbsp; · &nbsp; ${keyText('photoIn')} / ${keyText('photoOut')} to zoom &nbsp; · &nbsp; ${keyText('hud')} to hide controls</span></div>
      ${deskHTML(game.bag.camera)}</div>
      ${experimentHTML(game)}
      <div class="photoRail"><div class="photoFocus">${frames.length>1?'<select aria-label="Frame" id="photoFrame">'+options+'</select>':''}${slider('Depth blur','blur',0,100,1)}</div>
      <div class="photoTools">
      <button class="button" id="photoAdjust" aria-controls="photoSettings" aria-expanded="false"></button>
      <div id="photoSettings">${slider(this.nearest===12?'Telephoto':'Lens','fov',this.nearest,89,1)}${slider('Distance','distance',1.1,13,.1)}${slider('Height','lift',.24,3.5,.02)}
      <button class="button" id="photoSubject">${icon('run')}<span>Hide survivor</span></button>
      <button class="button" id="photoReset">Reset</button></div>
      ${game.bag.camera?'<button class="button" id="print">'+icon('camera')+'<span>Keep print</span></button>':''}
      <a id="photoDownload" class="button primary" aria-label="Save photo" title="Save the scene without controls or game progress as a JPEG" download="Elsewhere-3D-photo.jpg">${icon('load')}<span>Save photo</span></a>
      <button class="button" id="retryPhoto" hidden>Retry photo</button>
      <a id="photoPrevious" class="button" download="Elsewhere-3D-previous.jpg" hidden>Save previous photo</a>
      <span class="photoStatus" id="photoStatus" role="status" aria-atomic="true"></span>
      <span class="photoStatus" id="albumStatus" role="status" aria-atomic="true"></span>
      <button class="square" aria-label="Leave photo mode" data-do="close">${icon('x')}</button></div></div>`
    $('retryPhoto').onclick=()=>this.prepare(true)
    this.controls=['distance','lift','fov','blur']
    if(fixed){
      for(const el of [$('photo-distance').parentElement,$('photo-lift').parentElement,$('photoSubject'),$('photo-blur').parentElement.parentElement])el.hidden=true
    }
    if($('photoFrame'))$('photoFrame').onchange=e=>this.frame(e.target.value)
    for(const key of this.controls)$('photo-'+key).oninput=e=>{this[key]=+e.target.value;this.change(key!=='blur')}
    $('photoSubject').onclick=()=>{
      if(!this.available(this.subject))return
      this.hide=!this.hide
      if(this.fitAspect&&this.subject==='ride')fitSubjects(this)
      this.update()
    }
    $('photoAdjust').onclick=()=>{
      const button=$('photoAdjust')
      this.desk.show(false)
      this.sky.show(false)
      button.setAttribute('aria-expanded',String(button.getAttribute('aria-expanded')!=='true'))
    }
    if($('print')){
      $('print').onclick=()=>this.print()
      this.printState()
    }
    $('photoReset').onclick=()=>{this.sky.reset();this.desk.guide('off');this.desk.split.show('');this.reset()}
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
      this.change(true)
    }
    el.onlostpointercapture=el.onpointerup=()=>{drag=null}
    el.onwheel=e=>{
      if(e.target!==el)return
      e.preventDefault();this.fov=clamp(this.fov+Math.sign(e.deltaY)*3,this.nearest,89);this.update(true)
    }
    this.ticket=0
    this.sky=new SkyControls(this)
    this.desk=new PhotoDesk(this)
    this.reset()
    if(telephoto&&this.nearest===12){
      this.fov=18;this.hide=true
      if(!game.driving){this.distance=1.1;this.lift=1.58}
      this.update()
    }
    this.desk.list()
    if(reference)this.desk.load(reference)
  }
  available(kind){
    if(!this.online||stillLocal(this.game,kind,this.ride))return true
    this.reset()
    $('albumStatus').textContent='Subject moved · free orbit restored.'
    return false
  }
  frame(kind){
    if(!this.available(kind))return false
    if(kind==='free'){this.reset();return}
    const g=this.game,companion=kind==='companion',pair=kind==='pair'
    const ride=kind==='ride'
    this.subject=kind
    this.match=this.fitSide=null
    this.rideId=ride?this.ride.id:null
    this.cropped=this.obstructed=false;this.fitAspect=0
    this.hide=companion||ride&&!g.driving
    this.blur=pair?46:ride?27:79
    if(pair||ride){
      fitSubjects(this)
    }else if(companion){
      const a=g.partner,z=this.view.friend.head.matrixWorld.elements[13]-a.y
      this.center=a.p;this.base=a.y
      this.scene.camYaw=a.yaw+Math.PI+.186;this.scene.pitch=.034
      this.distance=1.4;this.fov=31;this.lift=clamp(z-.052,.24,3.5)
    }else{
      // Sample the frozen pose once. The fitted eyes sit about 101 mm above
      // the head joint and 142 mm forward in the wardrobe's bind frame.
      const {player,origin}=this.view,{head,mesh}=player
      const {bones,boneInverses}=mesh.skeleton
      const inverse=boneInverses[bones.indexOf(head)]
      const eyes=new Vector3(0,.101,.142).applyMatrix3(new Matrix3().setFromMatrix4(inverse))
        .applyMatrix4(head.matrixWorld)
      const front=new Vector3(0,0,1).transformDirection(inverse).transformDirection(head.matrixWorld)
      this.center=[eyes.x+origin[0],eyes.z+origin[1]];this.base=g.y
      this.scene.camYaw=Math.atan2(-front.x,front.z)+.186;this.scene.pitch=.034
      this.eyeY=eyes.y
      this.distance=1.2;this.fov=31;this.lift=clamp(eyes.y-g.y-.124,.24,3.5)
    }
    this.update()
  }
  reset(){
    this.subject='free';this.center=null;this.base=this.game.y;this.blur=0
    this.match=this.fitSide=null
    this.rideId=null;this.fitAspect=0;this.cropped=this.obstructed=false
    this.scene.camYaw=this.game.camYaw;this.scene.pitch=this.game.pitch
    this.fov=clamp(Math.round(this.previous.fov),this.nearest,89);this.lift=this.game.driving?1.6:1.16
    this.distance=this.game.driving?7.3:this.game.room?2.3:3.85
    if(this.game.helm){
      const {length,height}=this.game.helm.plan
      this.lift=clamp(height*.48,1.21,3.5)
      this.distance=clamp(length*1.29,6.1,18)
    }
    this.hide=false
    this.update()
  }
  recall(angle){
    // Rebuild anchors from the current actor or vehicle. Neither the
    // player nor a saved camera target can be moved by a print.
    if(this.frame(angle.subject)===false)return
    this.hide=angle.hide;this.blur=angle.blur
    if(angle.fit){
      this.fitSide=angle.fitSide
      fitSubjects(this)
    }
    else{
      this.fitAspect=0;this.cropped=this.obstructed=false
      this.scene.camYaw=angle.yaw;this.scene.pitch=angle.pitch
      this.distance=angle.distance;this.lift=angle.lift;this.fov=Math.max(this.nearest,angle.fov)
      if(angle.aspect)this.match=angle
    }
    this.update()
  }
  sync(){
    if($('photoFrame'))$('photoFrame').value=this.subject
    $('photoFitTools').hidden=this.subject!=='pair'&&this.subject!=='ride'
    $('photoProfile').hidden=this.subject!=='ride'
    for(const k of this.controls)$('photo-'+k).value=this[k]
    $('photoSubject').querySelector('span').textContent=this.hide?'Show survivor':'Hide survivor'
  }
  update(manual=false){
    this.sync()
    this.change(manual)
  }
  dismiss(){
    return !this.el.classList.contains('quiet')&&(this.sky.dismiss()||this.desk.dismiss())
  }
  key(k){
    if(k==='KeyH'){
      const focus=document.activeElement
      if(this.el.classList.toggle('quiet'))this.hiddenFocus=this.el.contains(focus)?focus:null
      else this.hiddenFocus?.focus({preventScroll:true})
    }
    if(k==='Equal'||k==='Minus'){
      this.fov=clamp(this.fov+(k==='Equal'?-3:3),this.nearest,89)
      this.update(true)
    }
    if(k.startsWith('Arrow')){
      const horizontal=k==='ArrowLeft'?-1:k==='ArrowRight'?1:0
      this.scene.camYaw+=.065*horizontal
      this.scene.pitch=clamp(this.scene.pitch+(horizontal?0:k==='ArrowUp'?-.045:.045),-1,1.27)
      this.change(true)
    }
  }
  printState(kept=false){
    const b=$('print')
    if(!b)return
    const n=this.game.prints.length
    b.disabled=kept||n>=printLimit
    b.querySelector('span').textContent=kept?'In album':n>=printLimit?'Album full':'Keep print · '+n+'/'+printLimit
    b.setAttribute('aria-label',b.querySelector('span').textContent)
    b.setAttribute('data-short',kept?'Kept':n>=printLimit?'Full':'Print')
    b.title=n>=printLimit?'Remove a print in Journal / Album to make room.':this.online?'Prints stay on this device for this visit only.':''
  }
  print(){
    const status=$('albumStatus')
    if($('print')?.disabled||!this.available(this.subject))return
    const source=this.view.canvas
    let jpeg
    try{
      // Read the game frame during the same WebGL draw, before the swap.
      this.view.draw(this.scene,0)
      const canvas=document.createElement('canvas')
      const k=Math.min(360/source.width,216/source.height)
      canvas.width=Math.max(1,Math.round(source.width*k));canvas.height=Math.max(1,Math.round(source.height*k))
      const ctx=canvas.getContext('2d')
      ctx.imageSmoothingQuality='high';ctx.drawImage(source,0,0,canvas.width,canvas.height)
      jpeg=canvas.toDataURL('image/jpeg',.78)
      if(jpeg.length>28000)jpeg=canvas.toDataURL('image/jpeg',.48)
    }catch{
      status.textContent='Could not read this frame. Try Keep print again or use Save photo.'
      return
    }
    const {cam,origin}=this.view,v=cam.position,m=cam.matrixWorld.elements
    const seen=inLens(this.game,[v.x+origin[0],v.z+origin[1]],v.y,[-m[8],-m[9],-m[10]],cam.fov,true)||
      infectedInLens(this.scene)
    const owner={}
    const saved=ok=>{
      if(this.online||this.kept!==owner)return
      status.textContent=ok?'':'Print kept in memory. Save unconfirmed. Pause and export a backup before leaving.'
    }
    if(!keepPrint(this.game,jpeg,this.scene,seen,saved,stampFrame(this,this.desk.name?.value))){
      status.textContent=jpeg?.length>28000?'Print too large. Try a simpler frame or Save photo.':'No print added. Check your camera and album or use Save photo.'
      return
    }
    this.kept=owner
    if(!this.desk.source)this.desk.reference(this.game.prints.at(-1),true)
    this.desk.list()
    this.printState(true)
    if(seen)$('print').querySelector('span').textContent='In album · '+seen.label
    status.textContent=this.online?'Kept for this visit only. Use Save photo for a lasting copy.':'Saving print…'
  }
  change(manual=false){
    if(manual){this.fitAspect=0;this.cropped=this.obstructed=false;this.match=this.fitSide=null}
    if(this.match){
      Object.assign(this,matchLens(this.match,photoAspect(this.view),this.nearest))
      this.sync()
    }
    if(this.fitAspect&&this.fitAspect!==photoAspect(this.view)){
      if(!this.available(this.subject))return
      fitSubjects(this)
      this.sync()
    }
    this.desk?.hint()
    this.desk?.split.resize()
    $('photoAdjust').textContent='Lens · '+Math.round(this.fov||this.previous.fov)+'°'
    this.printState()
    this.prepare(false)
  }
  prepare(retry){
    const link=$('photoDownload'),button=$('retryPhoto')
    if(retry&&button.hasAttribute('aria-disabled'))return
    this.ticket++
    clearTimeout(this.wait)
    clearTimeout(this.settle)
    this.dirty=true
    this.exporting=retry
    link.removeAttribute('href');link.setAttribute('aria-disabled','true')
    link.hidden=retry
    button.hidden=!retry
    if(retry){
      button.setAttribute('aria-disabled','true')
      $('photoStatus').textContent='Preparing photo…'
    }else{
      button.removeAttribute('aria-disabled')
      $('photoPrevious').hidden=true
      $('photoPrevious').removeAttribute('href')
      $('photoStatus').textContent=''
      this.settle=setTimeout(()=>{this.exporting=true;this.dirty=true},130)
    }
  }
  failed(message){
    this.exporting=false
    clearTimeout(this.settle)
    $('photoDownload').hidden=true
    $('retryPhoto').hidden=false
    $('retryPhoto').removeAttribute('aria-disabled')
    $('photoStatus').textContent=message+' Retry or leave photo mode.'
    if(this.url){
      $('photoPrevious').href=this.url
      $('photoPrevious').hidden=false
    }
  }
  render(){
    if(!this.dirty||!this.available(this.subject))return
    this.dirty=false
    const view=this.view
    try{view.draw(this.scene,0)}
    catch{this.failed('Could not draw this frame.');return}
    if(!this.exporting)return
    this.exporting=false
    const ticket=this.ticket
    let settled=false
    const finish=(blob,message)=>{
      if(settled||ticket!==this.ticket)return
      settled=true
      clearTimeout(this.wait)
      if(!blob?.size||blob.type!=='image/jpeg')return this.failed(message||'Could not create a JPEG.')
      let next
      try{next=URL.createObjectURL(blob)}
      catch{this.failed('Photo downloads unavailable.');return}
      const link=$('photoDownload'),previous=$('photoPrevious'),retry=$('retryPhoto')
      const focus=document.activeElement===retry||document.activeElement===previous
      link.href=this.url=next
      link.hidden=false
      link.removeAttribute('aria-disabled')
      previous.removeAttribute('href')
      previous.hidden=retry.hidden=true
      retry.removeAttribute('aria-disabled')
      $('photoStatus').textContent=''
      if(focus)link.focus()
      this.desk.split.ready(ticket,next)
    }
    this.wait=setTimeout(()=>finish(null,'Preparing this photo took too long.'),12000)
    try{view.canvas.toBlob(blob=>finish(blob),'image/jpeg',.965)}
    catch{finish(null,'The browser could not read the frame.')}
  }
  dispose(){
    this.ticket++
    this.kept=null
    clearTimeout(this.wait)
    clearTimeout(this.settle)
    this.desk.split.dispose()
    this.url=null
    this.view.camDistance=this.previous.distance
    this.view.lastHeight=this.previous.height
    this.view.cam.fov=this.previous.fov
    this.view.screen.focus.value=this.previous.focus
    this.el.onpointerdown=this.el.onpointerup=this.el.onpointermove=this.el.onlostpointercapture=this.el.onwheel=null
    this.el.hidden=true;this.el.className='';this.el.innerHTML=''
  }
}

