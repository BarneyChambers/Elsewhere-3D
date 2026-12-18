import {binary} from './audio-mixer.js'
import {recording,tapeSource,sideEnded,musicMuted} from './recordings.js'

// Own a single stereo buffer and one decoder job. No sample bank entry,
// voice slot or timer per song. Seeking, switching tabs and muting are
// reconciled against the same audio clock as the in-world mix.
export class TapePlayer{
  constructor(mixer){
    this.mixer=mixer
    this.missing=new Set()
  }
  async load(tape){
    const {assets,ctx}=this.mixer
    if(!assets.tapes?.[tape.index]){
      this.missing.add(tape.id)
      return
    }
    this.loading=true
    this.ready=null
    const job=this.job={}
    const timer=setTimeout(()=>{
      if(this.job!==job)return
      this.job=null
      this.loading=false
      if(!this.mixer.disposed)this.missing.add(tape.id)
    },12000)
    try{
      const encoded=assets.tapes[tape.index]
      let buffer
      try{
        const decoder=new OfflineAudioContext(2,1,32000)
        buffer=await decoder.decodeAudioData(binary(encoded).buffer)
      }catch{
        if(this.job!==job||this.mixer.disposed)return
        buffer=await ctx.decodeAudioData(binary(encoded).buffer)
      }
      if(this.job===job&&!this.mixer.disposed)this.ready={id:tape.id,buffer}
    }catch{
      if(this.job===job&&!this.mixer.disposed)this.missing.add(tape.id)
    }finally{
      clearTimeout(timer)
      if(this.job===job){this.loading=false;this.job=null}
    }
  }
  stop(){
    const v=this.voice
    if(!v)return
    const t=this.mixer.ctx.currentTime
    v.gain.gain.cancelScheduledValues(t)
    v.gain.gain.setTargetAtTime(0,t,.013)
    v.source.stop(t+.069)
    this.voice=null
  }
  update(g,allowed){
    const {ctx,bus,disposed,settings}=this.mixer
    const d=g?.deck,t=ctx.currentTime
    if(d?.playing&&!tapeSource(g,d.id))d.playing=false
    const tape=d?.playing&&!g.dead?recording(d.id):null
    if(!tape||disposed||!allowed||musicMuted(settings)){
      this.stop()
      return false
    }
    if(this.missing.delete(tape.id)){
      d.playing=false
      g.message('Tape unreadable on this device. Press Play to retry.')
      this.stop()
      return false
    }
    let v=this.voice
    if(v&&(v.deck!==d||v.id!==tape.id||d.at!==v.at)){
      this.stop()
      v=null
    }
    if(this.ready?.id!==tape.id){
      if(!this.loading)this.load(tape)
      return true
    }
    if(v){
      d.at=v.at=Math.max(0,t-v.start)
      if(d.at>=Math.min(tape.duration,v.source.buffer.duration)){
        this.stop();sideEnded(g)
        return true
      }
    }else{
      const source=ctx.createBufferSource(),gain=ctx.createGain()
      source.buffer=this.ready.buffer
      gain.gain.value=0
      source.connect(gain).connect(bus.score)
      source.onended=()=>{source.disconnect();gain.disconnect()}
      const at=d.at=Math.min(d.at,Math.max(0,source.buffer.duration-.01))
      source.start(t,at)
      this.voice=v={source,gain,id:tape.id,deck:d,at,start:t-at}
    }
    // Use the score bus so existing threat ducking, the master fader
    // and the independent effects slider still work while driving.
    const level=d.volume*(g.driving?.723:.575)
    if(v.level!==level){
      v.level=level
      v.gain.gain.setTargetAtTime(level,t,.073)
    }
    return true
  }
}
