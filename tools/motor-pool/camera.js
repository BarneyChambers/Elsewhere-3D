import {icon} from './icons.js'

const iso=-.958
const preset={angle:[iso,.215],front:[0,.094],side:[-Math.PI/2,.048],rear:[-Math.PI,.106],top:[-Math.PI/2,Math.PI/2-.0001]}
const bound=(n,a,b)=>Math.max(a,Math.min(b,n))
export class CameraRig{
  points=new Map()
  yaw=iso
  pitch=.215
  zoom=1
  turn=false
  dirty=true
  time=0
  frame=0
  constructor(studio){
    this.studio=studio
    const canvas=this.canvas=studio.gl.domElement
    const el=id=>document.getElementById(id)
    this.stage=el('stage')
    this.buttons=document.querySelectorAll('[data-angle]')
    for(const button of this.buttons)button.onclick=()=>this.aim(button.dataset.angle)
    el('home').onclick=()=>this.aim('angle')
    el('turn').onclick=()=>this.rotate(!this.turn)
    el('in').onclick=()=>this.magnify(1.2)
    el('out').onclick=()=>this.magnify(1/1.2)
    el('expand').onclick=()=>{
      const big=this.stage.classList.toggle('large')
      el('expand').setAttribute('aria-pressed',String(big))
      el('expand').title=big?'Exit expanded view (Esc)':'Expand preview (F)'
      el('expand').innerHTML=icon(big?'shrink':'expand')
    }
    canvas.addEventListener('wheel',e=>{
      e.preventDefault()
      this.magnify(Math.exp(-bound(e.deltaY*(e.deltaMode?18:1),-175,175)*.0017))
    },{passive:false})
    canvas.ondblclick=()=>this.aim('angle')
    canvas.onpointerdown=e=>{
      if(e.button!==0)return
      this.rotate(false)
      this.points.set(e.pointerId,[e.clientX,e.clientY])
      canvas.classList.add('drag')
    }
    const pinch=()=>{
      const [a,b]=this.points.values()
      return Math.max(1,Math.hypot(a[0]-b[0],a[1]-b[1]))
    }
    window.addEventListener('pointermove',e=>{
      const p=this.points.get(e.pointerId)
      if(!p)return
      const distance=this.points.size===2?pinch():0
      this.points.set(e.pointerId,[e.clientX,e.clientY])
      if(distance)this.magnify(pinch()/distance)
      else this.orbit((e.clientX-p[0])*.009,(e.clientY-p[1])*.007)
    })
    const up=e=>{
      this.points.delete(e.pointerId)
      if(!this.points.size)canvas.classList.remove('drag')
    }
    window.addEventListener('pointerup',up)
    window.addEventListener('pointercancel',up)
    window.addEventListener('blur',()=>{this.points.clear();canvas.classList.remove('drag')})
    new ResizeObserver(()=>this.request()).observe(canvas)
    this.paint=ms=>{
      this.frame=0
      if(!canvas.clientWidth||document.hidden)return
      const dt=bound((ms-this.time)*.001,0,.05)
      this.time=ms
      if(this.hinge){
        const {from,to,start}=this.hinge
        const u=bound((ms-start)/590,0,1)
        studio.update({angle:from+(to-from)*u*u*(3-2*u)})
        if(u===1)this.finishDoor()
      }
      this.preview?.tick(dt)
      const rolling=studio.p.cycle&&studio.options.roll&&!this.preview?.active
      if(rolling)studio.update({spin:(studio.options.spin||0)+dt*(studio.p.pedal?2.7:1.94)})
      if(this.turn)this.yaw-=dt*.436
      const px=Math.min(2,devicePixelRatio||1,Math.sqrt(4300000/(canvas.clientWidth*canvas.clientHeight)))
      studio.draw(Math.round(canvas.clientWidth*px),Math.round(canvas.clientHeight*px),this.yaw,this.pitch,this.zoom,this.time*.001,this.turntable)
      if(this.turn||this.flashing||this.hinge||rolling)this.request()
    }
    document.addEventListener('visibilitychange',()=>this.request())
  }
  request(){
    if(!this.frame&&this.studio.p)this.frame=requestAnimationFrame(this.paint)
  }
  doors(to){
    this.hinge={from:this.studio.options.angle||0,to,start:performance.now()}
    if(matchMedia('(prefers-reduced-motion: reduce)').matches)this.finishDoor()
    this.request()
  }
  finishDoor(){
    if(!this.hinge)return
    this.studio.update({angle:this.hinge.to})
    this.hinge=null
  }
  select(orientation){
    for(const b of this.buttons)b.setAttribute('aria-pressed',String(b.dataset.angle===orientation))
  }
  aim(orientation){
    this.rotate(false)
    this.turntable=false
    this.select(orientation)
    const bike=this.studio.p?.cycle
    ;[this.yaw,this.pitch]=bike&&orientation==='angle'?[1.052,.193]:bike&&orientation==='side'?[Math.PI*.5,.049]:preset[orientation]
    this.zoom=1
    this.request()
  }
  rotate(active){
    this.turn=active
    const btn=document.getElementById('turn')
    btn.setAttribute('aria-pressed',String(active))
    btn.innerHTML=icon(active?'pause':'play')+'<span>'+(active?'Pause':'Rotate')+'</span>'
    if(active){this.turntable=true;this.select('')}
    this.request()
  }
  magnify(change){
    this.zoom=bound(this.zoom*change,.53,3.8)
    this.request()
  }
  orbit(side,rise){
    this.turntable=true
    this.select('')
    this.yaw+=side
    this.pitch=bound(this.pitch+rise,-1.545,1.57)
    this.request()
  }
  keyboard(key){
    const arrows={ArrowLeft:[-.14,0],ArrowRight:[.14,0],ArrowUp:[0,.11],ArrowDown:[0,-.11]}
    if(arrows[key]){this.rotate(false);this.orbit(...arrows[key]);return true}
    if(key==='+'||key==='=')this.magnify(1.2)
    else if(key==='-')this.magnify(1/1.2)
    else if(key===' ')this.rotate(!this.turn)
    else if(key==='r')this.aim('angle')
    else if(key==='f'||key==='Escape'&&this.stage.classList.contains('large'))document.getElementById('expand').click()
    else return false
    return true
  }
}
