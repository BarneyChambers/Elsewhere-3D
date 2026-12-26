import {clamp} from './geo.js'
import {matchLens,photoAspect} from './photo-stamp.js'

const get=id=>document.getElementById(id)

// Reproject the reference at the matching lens. If the new window is
// much narrower the lens may stop at 89°. Keep the images registered at
// the centre and let the edges fall outside the viewport in that case.
export function comparisonGate(frame,aspect,nearest){
  if(!frame)return {width:1,height:1}
  const {fov}=matchLens(frame,aspect,nearest)
  const height=Math.tan(frame.fov*Math.PI/360)/Math.tan(fov*Math.PI/360)
  return {height,width:height*frame.aspect/aspect}
}

function divider(){
  const wipe=get('photoWipe'),cut=get('photoCut'),range=get('photoDivider')
  const change=()=>wipe.style.setProperty('--split',range.value+'%')
  range.oninput=change
  cut.onpointerdown=e=>{
    if(e.button===0)cut.setPointerCapture(e.pointerId)
  }
  cut.onpointermove=e=>{
    if(!cut.hasPointerCapture(e.pointerId))return
    const r=wipe.getBoundingClientRect()
    range.value=String(clamp(Math.round((e.clientX-r.left)/r.width*100),2,98))
    change()
  }
}

function size(el,frame,photo){
  if(!el.style)return
  const gate=comparisonGate(frame,photoAspect(photo.view),photo.nearest)
  el.style.setProperty('--picture-h',100*gate.height+'%')
  el.style.setProperty('--picture-w',100*gate.width+'%')
}

// Share the already prepared download. A comparison never asks WebGL for
// another frame, and no full-resolution copy enters a checkpoint.
export class PhotoSplit{
  constructor(photo){
    this.photo=photo
    this.urls=new Set()
    divider()
    get('photoPeek').onclick=()=>this.show(this.mode==='angle'?'':'angle')
    get('photoCompare').onclick=()=>this.show(this.mode==='print'?'':'print')
  }
  link(){
    const {url,ticket}=this.photo
    return {ticket,url:get('photoDownload').href===url?url:null}
  }
  ready(ticket,url){
    this.urls.add(url)
    for(const slot of [this.angle,this.print])if(slot?.ticket===ticket)slot.url=url
    this.sync()
  }
  keep(e,now){
    if(e!==this.print?.record)this.print={record:e,frame:e.frame,...(now&&this.link())}
    this.sync()
  }
  hold(angle,side){
    this.angle=angle&&{frame:angle,side,...this.link()}
    this.sync()
  }
  show(mode){
    this.mode=mode
    this.sync()
  }
  resize(){
    if(this.print)size(get('photoGuide'),this.print.frame,this.photo)
    if(this.mode)size(get('photoWipe'),this[this.mode].frame,this.photo)
  }
  sync(){
    for(const url of this.urls)if(url!==this.photo.url&&url!==this.angle?.url&&url!==this.print?.url){
      this.urls.delete(url)
      URL.revokeObjectURL(url)
    }
    const peek=get('photoPeek'),compare=get('photoCompare'),img=get('photoReference')
    const slot=this[this.mode]
    const url=slot?.url||slot?.record?.jpeg
    if(!url)this.mode=''
    const pair=this.mode==='angle',print=this.mode==='print'
    peek.hidden=!this.angle
    peek.disabled=!this.angle?.url
    peek.title=peek.disabled?'Switch back to a prepared angle to split the view.':''
    peek.setAttribute('aria-pressed',String(pair))
    peek.textContent=pair?'Hide split':'Split A/B'
    compare.setAttribute('aria-pressed',String(print))
    compare.textContent=print?'Hide print':'Compare with print'
    get('photoWipe').hidden=get('photoSplit').hidden=!url
    if(url){
      if(img.src!==url)img.src=url
      get('photoLeft').textContent=pair?this.angle.side:'Print'
      get('photoRight').textContent=pair?this.angle.side==='A'?'B':'A':'Live'
    }else img.removeAttribute('src')
    this.resize()
    this.photo.desk?.hint()
  }
  dispose(){
    for(const url of this.urls)URL.revokeObjectURL(url)
    this.urls.clear()
  }
}
