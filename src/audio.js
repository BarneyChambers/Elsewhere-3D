import {dist,sub,dot,right,unit,clamp} from './geo.js'
// All audio is generated locally. Short filtered noise envelopes for contact,
// a low detuned drone, wind, wildlife, rain, vehicle engine and positional voices.
export class Sound{
  constructor(settings){this.opts=settings;this.cool=new Map()}
  unlock(){
    if(!window.AudioContext)return
    if(this.ctx){if(this.ctx.state==='suspended')this.ctx.resume().catch(()=>{});return}
    const c=this.ctx=new AudioContext()
    this.master=c.createGain();this.master.connect(c.destination)
    this.volume()
    const len=c.sampleRate*4
    this.white=c.createBuffer(1,len,c.sampleRate)
    const data=this.white.getChannelData(0)
    for(let i=0;i<len;i++)data[i]=Math.random()*2-1
    this.wind=this.loop(475,.044,1)
    this.rain=this.loop(4300,0,1)
    this.engine=this.loop(70,0,0)
    this.rumble=this.loop(43,.005,0)
    this.lastChime=0;this.bird=0;this.pulse=0
  }
  volume(){
    if(this.master)this.master.gain.setTargetAtTime(this.opts.mute?0:this.opts.volume*.62,this.ctx.currentTime,.07)
  }
  loop(hz,level,noise){
    const c=this.ctx,g=c.createGain(),filter=c.createBiquadFilter()
    g.gain.value=level;filter.type='lowpass';filter.frequency.value=hz
    const a=noise?c.createBufferSource():c.createOscillator()
    if(noise){a.buffer=this.white;a.loop=true}
    else{a.type=hz===70?'sawtooth':'sine';a.frequency.value=hz}
    a.connect(filter).connect(g).connect(this.master);a.start()
    return {gain:g.gain,osc:a,filter:filter.frequency}
  }
  tone(hz,to,vol,len,type='sine',delay=0,pan=0){
    const c=this.ctx,t=c.currentTime+delay,g=c.createGain()
    const src=type==='noise'?c.createBufferSource():c.createOscillator()
    const f=c.createBiquadFilter();f.frequency.value=type==='noise'?hz:Math.max(180,hz*2.6)
    if(type==='noise'){
      src.buffer=this.white;f.type='lowpass';f.frequency.setValueAtTime(hz,t);f.frequency.exponentialRampToValueAtTime(to,t+len)
    }else {src.type=type;src.frequency.setValueAtTime(hz,t);src.frequency.exponentialRampToValueAtTime(to,t+len)}
    const position=c.createStereoPanner();position.pan.value=clamp(pan,-.95,.95)
    src.connect(f).connect(g).connect(position).connect(this.master)
    g.gain.setValueAtTime(.0001,t);g.gain.linearRampToValueAtTime(Math.max(.0002,vol),t+Math.min(.055,len*.11))
    g.gain.exponentialRampToValueAtTime(.0001,t+len)
    src.start(t);src.stop(t+len+.02)
  }
  play(event,g,p,amp=1){
    if(!this.ctx||this.opts.mute)return
    const t=this.ctx.currentTime
    if((this.cool.get(event)||0)>t)return
    this.cool.set(event,t+.04)
    let pan=0
    if(g&&p){
      amp*=Math.min(1,8/(1+dist(g.p,p)))
      pan=dot(unit(sub(p,g.p)),right(g.camYaw))*(dist(p,g.p)<.7?.17:.86)
    }
    const n=(a,b,c,d,e=0)=>this.tone(a,b,c*amp,d,'noise',e,pan)
    const o=(a,b,c,d,e=0,k='sine')=>this.tone(a,b,c*amp,d,k,e,pan)
    if(event==='groan'){
      const f=95+Math.random()*42
      o(f,f*.63,.23,1.6,0,'sawtooth');o(f*2.03,f*1.42,.054,1.13,.21,'triangle')
      n(890,186,.24,1.47,.16);o(f*.96,f*.72,.15,.95,.39,'sawtooth')
    }else if(event==='step'){
      o(124,44,.16,.14);n(1240+Math.random()*850,90,.24,.21);n(6400,420,.084,.22,.042)
    }else if(event==='splash'){
      o(113,37,.19,.16);n(1730,190,.27,.23)
      n(5860,1760,.14,.19,.018);n(3350,820,.12,.28,.067)
      o(377,656,.027,.09,.041)
    }else if(event==='snow'){
      o(126,47,.09,.145);n(926,380,.19,.28)
      n(6130,3100,.17,.142,.024);n(7400,900,.135,.157,.08)
    }else if(event==='grass'){
      n(2610,191,.14,.26);n(5870,800,.076,.21,.071);o(98,43,.08,.14)
    }else if(event==='floor'){
      o(90,61,.14,.29);o(196,141,.047,.25,.037);n(1170,165,.22,.19)
    }else if(event==='swing')n(230,2250,.22,.23)
    else if(event==='hit'||event==='hurt'||event==='bash'||event==='crash'){
      o(136,31,.52,.32);n(1200,180,.77,.39);n(3300,220,.31,.27,.037)
      if(event==='hurt')o(166,61,.18,.51,.05,'sawtooth')
    }else if(event==='pulse'){
      o(610,62,.28,.26,0,'triangle');n(3800,170,.37,.46);o(940,112,.12,.27,.043)
    }else if(event==='radio'||event==='lure'){
      for(let j=0;j<3;j++)o(658,655,.125,.23,.23*j)
      n(3000,780,.095,1,.2)
    }else if(event==='craft'){
      for(let j=0;j<4;j++){
        n(3800,846,.11,.163,.114*j)
        o(464+8*j,307,.071,.107,.116*j,'triangle')
      }
    }else if(event==='horn'){
      for(const frequency of [332,419]){
        o(frequency,frequency*.988,.13,.52,0,'sawtooth')
        o(frequency*2,frequency*1.991,.087,.57,.013,'triangle')
        o(frequency*.986,frequency*.932,.043,.76,.087,'sine')
      }
      n(1250,190,.085,.47)
    }else if(event==='door'){
      o(91,46,.26,.33);n(640,92,.29,.25);o(379,208,.056,.28,.12,'triangle')
    }else if(event==='take'||event==='ui'){
      n(3700,1280,.06,.09);o(671,558,.038,.127)
    }else if(event==='death')o(282,31,.46,3.68)
    else if(event==='drink'){n(780,2290,.12,.41);o(337,161,.074,.25,.14)}
    else {n(2490,336,.22,.36);n(1255,270,.14,.23,.16)}
  }
  update(g,playing){
    if(!this.ctx||this.opts.mute)return
    const t=this.ctx.currentTime
    if(this.last!=null&&t-this.last<.12)return
    this.last=t
    const target=(param,val)=>param.setTargetAtTime(val,t,.21)
    const rain=playing?g.rain:0
    target(this.wind.gain,playing&&g.room?.022:.064)
    target(this.wind.filter,461+Math.sin(t*.48)*164+Math.cos(t*.18)*80)
    target(this.rain.gain,(g?.room?.024:.081)*rain)
    target(this.engine.gain,playing&&g.driving?.084:0)
    target(this.engine.osc.frequency,44+(g?.speed||0)*4.8)
    target(this.engine.filter,144+(g?.speed||0)*24)
    if(t>this.lastChime&&this.opts.music){
      const hz=[55,65.41,73.42,82.41,98][Math.floor(t/13.4)%5]
      this.lastChime=t+5.7
      this.tone(hz,hz*.998,.047,12,'sine');this.tone(hz*1.5,hz*1.493,.023,9,'sine',1.1)
      this.tone(hz*3,hz*3.01,.012,6,'sine',2.71)
    }
    if(playing&&g.health<34&&t>this.pulse){
      this.pulse=t+.87;this.tone(88,41,.28,.23);this.tone(77,38,.21,.28,'sine',.16)
    }
    if(t>this.bird&&playing&&!g.room&&!g.dark){
      this.bird=t+13+Math.random()*17
      for(let i=0;i<2;i++)this.tone(630,291,.029,.43,'triangle',i*.54,.71)
    }
  }
}

