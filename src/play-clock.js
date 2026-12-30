import {cancelDockPrompt} from './boats/dock-prompt.js'
import {releaseMount} from './mount-aim.js'
import {FlightYoke} from './air-input.js'
import {Effort} from './effort.js'
import {releaseFocus} from './field-state.js'
import {advanceTrainTrip} from './train-trip.js'
import {stepExpedition,closeExpedition} from './expedition.js'

export const input=()=>({yoke:new FlightYoke(),effort:new Effort(),taps:{},w:false,a:false,s:false,d:false,run:false,hit:false,jump:false,looking:false})

// Discard held and queued commands, leaving a committed swing, reload,
// movement or flight intact. A new click must start with a new press.
export function discardControls(app){
  cancelDockPrompt(app.game,null,false)
  app.input=input()
  app.keys.clear()
  app.wheel.reset()
  app.dragging=false
  app.dragDistance=0
  app.lookAt=-Infinity
  app.padUntil=0
  const g=app.game
  if(!g)return
  releaseFocus(g)
  releaseMount(g)
  g.rearView=false
  g.melee.queue=null
  g.melee.held=false
}

// Keep real frame gaps for diagnostics. Simulate at most 82 ms and never
// bank the rest. Split the admitted time evenly into at most three steps.
export class PlayClock{
  constructor(){
    this.away=this.frozen=false
    this.reset(0)
  }
  reset(now=performance.now()){
    this.last=now
    this.raw=this.dt=this.steps=this.step=0
  }
  frame(now){
    const t=Number.isFinite(now)?Math.max(this.last,now):this.last
    this.raw=(t-this.last)*.001
    this.last=t
    this.dt=Math.min(this.raw,.082)
    this.steps=Math.ceil(this.dt*35)
    this.step=this.steps?this.dt/this.steps:0
    return this.dt
  }
  ready(app){
    return !this.away&&!this.frozen&&!app.graphicsLost&&app.pointer.foreground
  }
  wake(app){
    // Focus and restoration can only re-enable the device. Play needs
    // an explicit Resume, so time spent on a panel cannot reach gameplay.
    this.reset()
    app.audio.active(this.ready(app))
  }
  interrupt(app,reason){
    app.benchmark?.flag(reason)
    app.audio.active(false)
    const pause=app.playing&&!app.game.benchmark&&!app.game.dead
    if(pause)app.show('pause') // includes pointer release and input reset
    else{
      app.release()
      discardControls(app)
    }
    // Hidden pages can stop producing frames immediately. Do not leave
    // the server waiting for the next frame to learn we released a key.
    if(app.online?.dedicated)app.online.input(app.input,true,performance.now())
    return pause
  }
  bind(app,page,host){
    const wake=()=>this.wake(app)
    host.addEventListener('blur',()=>this.interrupt(app,'Lost focus'))
    host.addEventListener('focus',wake)
    page.addEventListener('visibilitychange',()=>{
      if(page.hidden)this.interrupt(app,'Hidden tab')
      else wake()
    })
    page.addEventListener('freeze',()=>{
      this.frozen=true
      this.interrupt(app,'Page frozen')
    })
    page.addEventListener('resume',()=>{this.frozen=false;wake()})
    host.addEventListener('pagehide',e=>{
      this.away=true
      closeExpedition(app.game)
      const paused=this.interrupt(app,'Page hidden')
      if(!paused&&app.panelId!=='saving')app.save()
      if(!e.persisted)app.online?.finish()
    })
    host.addEventListener('pageshow',()=>{this.away=false;wake()})
  }
  advance(app,now){
    const g=app.game
    if(!this.steps||!app.playing||app.graphicsLost||!g)return
    if(!g.dead&&!g.trainTrip)app.controls(this.dt)
    const session=app.online?.dedicated?app.online:null
    session?.input(app.input,!app.playing||g.dead,now)
    const history=session?.replica?.prediction
    // Practice slows gameplay, including every challenge timer. Looking,
    // menus, frame diagnostics and the ending animation keep real time.
    const practice=!app.online&&!g.serverReplica&&!g.dead&&!g.benchmark&&g.mode==='horde'&&g.round?.profile==='practice'
    const step=practice?this.step*.75:this.step
    for(let i=0;i<this.steps&&app.playing&&app.game===g;i++){
      if(g.trainTrip){
        if(advanceTrainTrip(g,this.step))app.board()
      }else{
        if(g.shots){
          g.shots.triggerAt=app.input.tap?app.input.shotAt:undefined
          g.shots.inspect=!!session?.monitor?.box
        }
        history?.record(g,app.input,this.step,session.controlSeq)
        g.update(step,app.input)
        history?.finish(g)
      }
      if(!g.driving&&!g.helm)app.input.jump=false
      app.input.tap=app.input.shove=false
      if(app.input.mountLoad)app.input.mountLoad=false
      if(app.input.mountCycle)app.input.mountCycle=false
    }
    if(g.dead)closeExpedition(g)
    else if(app.playing&&app.game===g)stepExpedition(g,this.dt)
  }
}
