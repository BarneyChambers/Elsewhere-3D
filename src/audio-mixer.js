import {cycleSample} from './cycles/sound.js'
import {clamp} from './geo.js'
import {decodeBytes} from './files.js'
import {actionLimit,loopLimit,victim,variation,minimumCueGain} from './audio-cues.js'
import {centre,spatial,distant} from './audio-space.js'

export const mixDefaults={effects:.92,ambience:.84,interface:.81,score:.68}
const mixes=Object.keys(mixDefaults)
const bounded=(x,fallback=1)=>Number.isFinite(x)?clamp(x):fallback

export const binary=decodeBytes
// A hung codec must eventually release the bank for an explicit retry.
// Only the winner of this race can install a decoded buffer.
async function decodeBank(ctx,encoded){
  let timer
  try{
    const pending=ctx.decodeAudioData(binary(encoded).buffer)
    const limit=new Promise((_,reject)=>{
      timer=setTimeout(()=>reject(Error('Audio decode timed out')),12000)
    })
    return await Promise.race([pending,limit])
  }finally{clearTimeout(timer)}
}
export function syncOffset(buffer,index){
  // Some MP3 decoders trim encoder priming and some retain it. Measure
  // the centre of the reference pip instead of assuming a browser delay.
  const data=buffer.getChannelData(0),hz=buffer.sampleRate
  const stop=Math.min(data.length,Math.round(.174*hz))
  let energy=0,centroid=0
  for(let i=0;i<stop;i++){
    const power=data[i]*data[i]
    energy+=power
    centroid+=power*i
  }
  if(energy<.0001)return 0
  return centroid/energy/hz-index.marker/index.rate
}

export function region(index,banks,name,i=0){
  const row=index.cues[name]?.[i]
  if(!row)return
  const [key,start,count]=row,bank=banks.get(key)
  if(!bank)return
  const offset=start/index.rate+bank.shift,duration=count/index.rate
  if(offset<0||duration<=0||offset+duration>bank.audio.duration)return
  return {audio:bank.audio,offset,duration}
}

function gainNode(ctx,volume=1){
  const node=ctx.createGain()
  node.gain.value=volume
  return node
}
const glide=(param,value,time,seconds=.066)=>param.setTargetAtTime(value,time,seconds)

function roomTail(ctx){
  // Short diffuse wooden-room response. A shared stereo return keeps this
  // cost constant regardless of how many exterior actors become audible.
  const ir=ctx.createBuffer(2,Math.ceil(ctx.sampleRate*.283),ctx.sampleRate)
  let state=31819
  for(let k=0;k<2;k++){
    const data=ir.getChannelData(k)
    for(let i=0;i<data.length;i++){
      const t=i/ctx.sampleRate
      state=(Math.imul(state,1664525)+1013904223)>>>0
      if(t>.018)data[i]=((state/2147483648)-1)*Math.exp(-19*t)*.025
    }
    for(const [delay,amp] of [[.009,.32],[.017,.23],[.036,.146],[.065,.12]]){
      data[Math.round((delay+.0024*k)*ctx.sampleRate)]=amp*(k?1:-1)
    }
  }
  const node=ctx.createConvolver()
  node.normalize=false;node.buffer=ir
  return node
}

export class Mixer{
  constructor(ctx,settings,assets,random=Math.random){
    this.ctx=ctx;this.settings=settings;this.assets=assets;this.random=random
    this.banks=new Map();this.voices=new Set();this.loops=new Map()
    this.recent=new Map();this.pending=[];this.bus={};this.duck={}
    this.master=gainNode(ctx,0)
    this.master.connect(ctx.destination)
    const limit=ctx.createWaveShaper(),curve=new Float32Array(4097)
    // Smooth ceiling after compression. Linear around silence.
    for(let i=0;i<curve.length;i++)curve[i]=.937*Math.tanh(1.08*(i/2048-1))
    limit.curve=curve
    this.compressor=ctx.createDynamicsCompressor()
    const compressor=this.compressor
    compressor.threshold.value=-12
    compressor.knee.value=7
    compressor.ratio.value=5
    compressor.attack.value=.003
    compressor.release.value=.214
    compressor.connect(limit).connect(this.master)
    for(const key of mixes){
      const bus=this.bus[key]=gainNode(ctx)
      const duck=this.duck[key]=gainNode(ctx)
      bus.connect(duck).connect(compressor)
    }
    this.reverb=roomTail(ctx)
    this.reverb.connect(this.bus.effects)
    this.live=true;this.disposed=false;this.missing=new Set()
    this.volume(true)
    // Decode at the authored rate once, even on a 96 kHz output. Playback
    // nodes already resample to the listener’s hardware rate.
    let decoder=ctx
    if(globalThis.OfflineAudioContext&&ctx.sampleRate>assets.index.rate){
      try{decoder=new OfflineAudioContext(1,1,assets.index.rate)}catch{}
    }
    this.decoder=decoder
    const banks=assets.wildlife?['action','place','wildlife']:['action','place']
    if(assets.calls)banks.push('calls')
    this.ready=Promise.all(banks.map(id=>this.load(id,decoder)))
  }
  prepareEngine(){
    if(this.assets.engines&&!this.disposed)this.engines??=this.load('engines',this.decoder)
    return this.engines
  }
  retryMissing(){
    return Promise.all([...this.missing].map(id=>this.load(id,this.decoder)))
  }
  async load(id,decoder){
    const {ctx,assets}=this
    try{
      let audio
      try{audio=await decodeBank(decoder,assets[id])}
      catch(error){
        if(decoder===ctx||this.disposed)throw error
        audio=await decodeBank(ctx,assets[id])
      }
      if(this.disposed)return
      this.banks.set(id,{audio,shift:syncOffset(audio,assets.index)})
      this.missing.delete(id)
      if(id==='action'&&this.live&&!this.settings.mute){
        for(const q of this.pending)if(ctx.currentTime-q.at<.35)this.play(q.plan,q.rel,q.follow)
      }
    }catch{
      // A codec issue must never break the simulation, the other bank, or saves.
      if(!this.disposed)this.missing.add(id)
    }finally{
      if(id==='action')this.pending.length=0
      if(!this.disposed)this.onStatus?.()
    }
  }
  volume(immediate=false){
    const {settings:s,ctx}=this,t=ctx.currentTime
    const apply=(param,value)=>{
      if(immediate)param.value=value
      else glide(param,value,t,.019)
    }
    for(const key of mixes)apply(this.bus[key].gain,key==='score'&&!s.music?0:bounded(s[key],mixDefaults[key]))
    apply(this.master.gain,this.live&&!s.mute?bounded(s.volume,.52):0)
    if(!s.music)for(const v of this.voices)if(v.channel==='score')this.stop(v,.036)
    if(s.mute||!this.live)this.clear()
  }
  activate(resumed){
    this.live=resumed;this.volume()
  }
  clear(){
    for(const v of this.voices)this.stop(v)
    for(const v of this.loops.values())this.stop(v)
    this.pending.length=0
  }
  dispose(){
    this.disposed=true;this.clear()
    this.banks.clear();this.master.disconnect()
  }
  diminish(amount){
    // Pull down ambience and score during warnings and close impacts.
    // The controls on the buses retain their independent player settings.
    const t=this.ctx.currentTime
    for(const key of ['ambience','score']){
      const param=this.duck[key].gain
      param.cancelScheduledValues(t)
      glide(param,amount,t,.024)
      glide(param,1,t+.168,.316)
    }
  }
  stop(v,duration=.027){
    if(v.end)return
    const t=this.ctx.currentTime
    v.end=true;this.voices.delete(v)
    if(v.key&&this.loops.get(v.key)===v)this.loops.delete(v.key)
    v.gain.gain.cancelScheduledValues(t)
    glide(v.gain.gain,0,t,duration*.24)
    v.source.stop(t+duration)
  }
  pick(name,i){
    if(name.startsWith('cycle/'))return cycleSample(this.ctx,name.slice(6))
    const {index}=this.assets
    const count=index.cues[name]?.length
    if(!count)return
    i??=variation(count,this.recent.get(name),this.random)
    this.recent.set(name,i)
    return region(index,this.banks,name,i)
  }
  voice(plan,sample,rel=centre,follow=null,key){
    const {ctx}=this
    const src=ctx.createBufferSource()
    src.buffer=sample.audio;src.playbackRate.value=plan.rate
    const pan=ctx.createStereoPanner()
    pan.pan.value=rel.pan
    const filter=ctx.createBiquadFilter()
    filter.type='lowpass';filter.Q.value=-1.25
    filter.frequency.value=Math.min(rel.cutoff,.464*ctx.sampleRate)
    const amp=gainNode(ctx,key?0:plan.gain*rel.gain)
    const start=ctx.currentTime+(plan.delay||0)
    // A whistle or horn tap can use a short segment within a single
    // recording. Bound both ends to its own bank region. Fade separately
    // from distance gain so tracking can't expose a hard cut.
    const inset=!key&&plan.inset>0&&plan.inset<sample.duration?plan.inset:0
    const duration=plan.clip?Math.min(sample.duration-inset,plan.clip):sample.duration-inset
    let envelope
    if(duration<sample.duration){
      envelope=gainNode(ctx,inset?0:1)
      if(inset)glide(envelope.gain,1,start,.0025)
      glide(envelope.gain,0,start+Math.max(0,duration/plan.rate-.034),.004)
      src.connect(envelope).connect(filter)
    }else src.connect(filter)
    filter.connect(amp).connect(pan).connect(this.bus[plan.channel])
    let send
    if(plan.room&&plan.channel==='effects'){
      send=gainNode(ctx,plan.room)
      pan.connect(send).connect(this.reverb)
    }
    const v={key,source:src,filter,pan,gain:amp,start,follow,plan,priority:plan.priority,channel:plan.channel}
    src.onended=()=>{
      this.voices.delete(v)
      if(key&&this.loops.get(key)===v)this.loops.delete(key)
      src.disconnect();envelope?.disconnect();filter.disconnect();amp.disconnect();pan.disconnect();send?.disconnect()
      src.onended=null
    }
    if(key){
      src.loop=true;src.loopStart=sample.offset;src.loopEnd=sample.offset+sample.duration
      src.start(start,sample.offset)
      this.loops.set(key,v)
    }else{
      src.start(start,sample.offset+inset,duration)
      this.voices.add(v)
    }
    return v
  }
  play(plan,rel=centre,follow=null){
    if(!this.live||this.settings.mute||!plan||plan.gain*rel.gain<minimumCueGain)return false
    if(this.settings[plan.channel]===0||plan.channel==='score'&&!this.settings.music)return false
    const sample=this.pick(plan.family,plan.index)
    if(!sample){
      if(!this.banks.has('action')&&!this.missing.has('action')&&this.pending.length<8&&
        this.assets.index.cues[plan.family]?.[0]?.[0]==='action'){
        this.pending.push({plan,rel,follow,at:this.ctx.currentTime})
      }
      return false
    }
    if(this.voices.size>=actionLimit){
      const discard=victim(this.voices,plan.priority)
      if(!discard)return false
      this.stop(discard,.012)
    }
    this.voice(plan,sample,rel,follow)
    if(plan.priority>=8)this.diminish(plan.priority>=9?.525:.665)
    return true
  }
  move(g){
    const t=this.ctx.currentTime
    for(const voice of this.voices){
      const {follow,plan}=voice
      if(!follow?.p)continue
      const r=follow.ambient?distant(g,follow.p):
        spatial(g,follow.p,follow.wall?follow.y:follow.floorY??follow.y??g.space?.height?.(follow.p),
          plan.priority>=9,follow.wall)
      glide(voice.pan.pan,r.pan,t)
      glide(voice.filter.frequency,Math.min(r.cutoff,.464*this.ctx.sampleRate),t)
      glide(voice.gain.gain,plan.gain*r.gain,t)
    }
  }
  loop(key,family,amount,rate=1,cutoff=12100,pan=0,channel='ambience',index=0,tau=.237){
    if(amount<.002||this.settings[channel]===0)return
    let v=this.loops.get(key)
    // Swapping road surfaces and leaving a river for the open sea change
    // the underlying recording. Release the old sound through the crossfade.
    if(v&&(v.plan.family!==family||v.plan.index!==index)){this.stop(v,.167);v=null}
    if(!v){
      if(this.loops.size>=loopLimit||!this.live||this.settings.mute)return
      const sample=this.pick(family,index)
      if(!sample)return
      v=this.voice({family,index,channel,rate,gain:amount},sample,{...centre,pan,cutoff},null,key)
    }
    const t=this.ctx.currentTime
    v.stamp=this.cycle
    glide(v.gain.gain,amount,t,tau)
    glide(v.source.playbackRate,rate,t,tau)
    glide(v.filter.frequency,Math.min(.464*this.ctx.sampleRate,cutoff),t,tau)
    glide(v.pan.pan,pan,t,tau)
  }
  begin(){this.cycle=(this.cycle||0)+1}
  finish(){
    for(const v of this.loops.values())if(v.stamp!==this.cycle){
      this.stop(v,v.channel==='effects'?(v.key==='mob'?.841:.153):.487)
    }
  }
}
