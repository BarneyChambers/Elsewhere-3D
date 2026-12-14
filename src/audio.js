import {clamp} from './geo.js'
import {sampleAtmosphere} from './climate.js'
import {material,planCue} from './audio-cues.js'
import {Mixer} from './audio-mixer.js'
import {centre,spatial,closestThreats,shore,hearth,drivingMix} from './audio-space.js'

// Audio has no authority over the game clock, random map generation, saves,
// damage or AI hearing. It observes gameplay and may silently opt out.
export class Sound{
  constructor(settings,random=Math.random){
    this.opts=settings;this.random=random
    this.cool=new Map()
    this.live=true;this.reset()
  }
  reset(){
    this.cool.clear();this.timers={};this.shore=null;this.fire=null
    this.car=null;this.motorSpeed=0;this.last=undefined
    this.tension=0;this.side=false;this.crowd=null;this.motif=0
    this.lastBolt=null;this.lure=null;this.enteredRoom=false
  }
  unlock(){
    const Context=globalThis.AudioContext
    if(!Context||!globalThis.GAME_FILES?.audio||!this.live)return
    if(this.ctx?.state==='closed'){
      this.mixer?.dispose()
      this.ctx=this.mixer=null
    }
    if(!this.ctx&&!this.opts.mute){
      try{
        this.attach(new Context({latencyHint:'interactive'}),globalThis.GAME_FILES.audio)
      }catch{
        this.ctx?.close().catch(()=>{})
        this.ctx=null;this.mixer=null
      }
    }
    if(this.ctx&&this.ctx.state!=='running')this.ctx.resume().catch(()=>{})
  }
  attach(ctx,assets){
    this.ctx=ctx
    this.mixer=new Mixer(ctx,this.opts,assets,this.random)
    this.mixer.activate(this.live)
    this.reset()
    return this.mixer.ready
  }
  active(on){
    if(this.live===on)return
    clearTimeout(this.suspendTimer)
    this.live=on
    this.mixer?.activate(on)
    if(!this.ctx)return
    if(on){
      // Keep the car and current storm in sync after a brief loss of focus.
      this.last=undefined
      if(!this.opts.mute)this.ctx.resume().catch(()=>{})
    }else{
      // Let the master fader close before pausing the device. A stale
      // timer must not suspend a tab that has just regained focus.
      this.suspendTimer=setTimeout(()=>{
        if(!this.live&&this.ctx?.state==='running')this.ctx.suspend().catch(()=>{})
      },155)
    }
  }
  volume(){
    this.mixer?.volume()
    if(!this.opts.mute)this.unlock()
  }
  preview(key){
    if(!this.mixer||!this.live||this.opts.mute)return
    if(key==='effects')this.play('step')
    if(key==='ambience')this.play('bird',null,null,1.25)
    if(key==='interface'||key==='volume'||key==='mute')this.play('ui')
    if(key==='score'&&this.opts.music)this.layer('felt',.163,1,0,'score',1)
  }
  randomBetween(lo,hi){return lo+this.random()*(hi-lo)}
  due(key,t,lo,hi=lo){
    if(t<(this.timers[key]??0))return false
    this.timers[key]=t+this.randomBetween(lo,hi)
    return true
  }
  layer(family,gain,rate=1,delay=0,channel='effects',priority=3,rel=centre,room=0){
    return this.mixer.play({family,gain,rate,delay,priority,channel,room},rel)
  }
  play(event,g,p,amp=1,y,follow=null,rel){
    if(!this.live||!this.mixer||this.opts.mute||amp<=0)return false
    const t=this.ctx.currentTime
    if(t<(this.cool.get(event)??0))return false
    if(follow&&y==null&&p)y=g?.space?.height?.(p)
    rel??=spatial(g,p,y,event==='warning')
    if(event==='boom')rel={...rel,gain:rel.gain**.57}
    const plan=planCue(event,g,rel,amp,this.random,follow)
    if(!plan||t<(this.cool.get(plan.key)??0))return false
    this.cool.set(plan.key,t+plan.spacing)
    const room=g?.room?.467:g?.driving?.146:.031
    plan.room=room
    if(event==='bodyFall')plan.delay=.209
    const ok=this.mixer.play(plan,rel,follow)
    if(!ok)return false
    const layer=(family,gain,delay,rate=1)=>this.layer(family,gain*amp,rate,delay,plan.channel,3,rel,room)
    if(plan.localFoot&&g){
      // A jacket moves with the stride. Hardware only rattles when worn.
      const pack=g.equip?.back
      if(this.random()<.68)layer('cloth',pack?.077:.047,.061,this.randomBetween(.91,1.09))
      if(pack&&g.speed>3.4&&this.random()<.195)layer('gear',.037,.119,.927)
    }
    if(event==='guard'||event==='parry')layer('cloth',.169,.053,.87)
    if(event==='landing')layer(material(g),.265,.024,.893)
    if(event==='parry')layer('buckle',.188,.033,1.321)
    if(event==='heavy'||event==='shove')layer('breath',.145,.015,g?.outfit==='female-mechanic'?1.254:1.091)
    if(event==='hurt')layer('hit',.592,.001,.816)
    if(event==='wear'||event==='climb'||event==='sleep')layer('cloth',.19,.059,.879)
    if(event==='aimIn'&&g?.equip?.back)layer('gear',.042,.037,1.087)
    return true
  }
  panel(id){
    const cues={pack:'pack',map:'page',atlas:'page',journal:'page',craft:'page',
      inspect:'page',photo:'shutter',pause:'back',guide:'page',error:'deny'}
    if(Object.hasOwn(cues,id))this.play(cues[id])
  }
  update(g,playing){
    if(!this.live||!this.mixer||this.opts.mute||this.ctx.state!=='running')return
    const m=this.mixer,t=this.ctx.currentTime
    if(g!==this.game){
      // A previous horde must not bleed through a new survivor's menu.
      for(const v of m.voices)if(v.channel!=='interface')m.stop(v,.143)
      this.game=g;this.reset()
    }
    if(playing===this.playing&&this.last!=null&&t-this.last<.095)return
    const dt=clamp(t-(this.last??t),.025,.33)
    if(this.playing&&!playing){
      // Fade the simulated world promptly but let a just-triggered menu
      // transition, last radio message or end-of-run sting finish.
      for(const v of m.voices)if(v.channel!=='interface'&&!['death','radio','sleep','boot'].includes(v.plan.event))m.stop(v,.164)
    }
    this.playing=playing;this.last=t
    m.begin()
    if(g&&playing){
      m.move(g)
      const air=sampleAtmosphere(g)
      this.environment(g,t,air)
      this.vehicle(g,t,dt)
      this.survivor(g,t)
      this.infected(g,t)
    }else if(!g){
      // A restrained outdoor bed behind the illustrated title.
      m.loop('west','wind',.063,.877,1880,-.482)
      m.loop('east','wind',.053,.958,2020,.482,'ambience',1)
    }
    if(this.opts.music&&m.banks.has('place'))this.score(g,playing,t,dt)
    m.finish()
  }
  environment(g,t,air){
    const m=this.mixer,indoor=!!g.room,cab=!!g.driving
    const shelter=indoor?.218:cab?.38:1
    const speed=Math.hypot(...air.wind),wind=clamp(speed/15)
    const surface=1-air.above
    const elevation=g.flight?g.flight.y-air.elevation:0
    const rush=g.flight?clamp(g.speed/130):0
    const breeze=(.066+.133*wind+.076*rush)*shelter
    const windRate=.87+wind*.29+rush*.274
    const windPan=Math.sin(Math.atan2(air.wind[0],-air.wind[1])-g.camYaw)*.27
    const airCut=indoor?649:cab?1060:1840+wind*3210
    m.loop('west','wind',breeze,windRate,airCut,windPan-.527)
    m.loop('east','wind',breeze*.815,windRate*.981,airCut,windPan+.527,'ambience',1)
    const rain=air.rain*surface
    if(rain>.01){
      m.loop('rainL','rain',.153*rain*shelter,.97,indoor||cab?1840:9870,-.649)
      m.loop('rainR','rain',.139*rain*shelter,1.011,indoor||cab?1920:10200,.658,'ambience',1)
      if(indoor||cab)m.loop('roofRain','roofRain',rain*(cab?.104:.122),cab?1.164:.92,cab?4210:3550)
    }
    const bolt=air.bolt
    if(bolt&&bolt.age>=bolt.delay&&bolt.age<bolt.delay+.59&&this.lastBolt!==bolt.id){
      this.lastBolt=bolt.id
      const pan=Math.sin(bolt.bearing-g.camYaw)*.834
      const level=(1.153-bolt.delay*.087)*air.storm*(.459+.541*shelter)*(1-.84*air.above)
      this.play('thunder',g,null,level,undefined,null,{...centre,pan,cutoff:indoor?1210:5560})
    }
    const low=elevation<73
    if(low&&this.due('local',t,.496)){
      this.shore=shore(g);this.fire=hearth(g)
    }
    if(low&&this.shore){
      const r=spatial(g,this.shore.p)
      m.loop('shore','shore',.153*shelter*this.shore.gain,.973,indoor?752:9250,r.pan*.84)
    }
    if(low&&this.fire){
      const r=spatial(g,this.fire.p,this.fire.y)
      m.loop('fire','fire',.211*r.gain,1,r.cutoff,r.pan)
    }
    if(low&&!indoor&&!cab&&air.rain+air.snow<.23&&!g.flight){
      if(air.day<.32&&air.degrees>9){
        m.loop('night','crickets',.067*(1-air.day),.948+air.degrees*.003,6850,.261)
      }else if(air.day>.68&&air.degrees>1&&this.tension<.34&&this.due('birds',t,8,23)){
        const pan=this.randomBetween(-.881,.881)
        this.play('bird',g,null,this.randomBetween(.54,1.049),undefined,null,{...centre,pan})
      }
    }
    if(indoor&&this.due('wood',t,21,41)){
      if(this.enteredRoom)this.play('wood',g,null,.651,undefined,null,{...centre,pan:this.randomBetween(-.854,.852)})
      this.enteredRoom=true
    }
    if(!indoor)this.enteredRoom=false
  }
  vehicle(g,t,dt){
    const m=this.mixer,v=g.vehicles[g.driving]
    const mix=drivingMix(v,((v?.v||0)-this.motorSpeed)/dt)
    this.motorSpeed=v?.v||0
    if(mix){
      if(!this.car){
        this.play('engineStart',g);this.startTime=t;this.car=v.id
      }
      const warm=clamp((t-this.startTime-.58)*1.54+mix.speed*.227)
      m.loop('motor','motor',mix.motor*warm,mix.rate,mix.cutoff,0,'effects',0,.08)
      if(mix.road>.008)m.loop('road','tyre',mix.road*(1+.28*g.wet),.718+mix.speed*.024,
        2170+g.wet*2710,0,'effects',0,.124)
      if(mix.skid&&this.due('skid',t,.733))this.play('skid',g)
    }else if(this.car){
      this.play('engineStop',g)
      this.car=null
    }
  }
  survivor(g,t){
    if(g.flight||g.dead)return
    if(g.health<34&&this.due('heart',t,.638+g.health*.009))this.play('heart',g)
    if(!g.driving&&g.stamina<43&&this.due('breath',t,.753+g.stamina*.009,1.031+g.stamina*.014)){
      this.play('breath',g,null,clamp((54-g.stamina)/40))
    }
    if(g.lure?.until>g.time){
      if(this.lure!==g.lure){this.lure=g.lure;this.timers.lure=t+.831}
      if(this.due('lure',t,.911,1.232))this.play('lure',g,g.lure.p,.776)
    }
  }
  infected(g,t){
    if(g.flight||!g.enemies.length){this.crowd=null;return}
    if(this.due('crowd',t,.212))this.crowd=closestThreats(g)
    const q=this.crowd
    if(!q?.count)return
    const z=q.moving
    if(z?.hp>0&&this.due('rush',t,q.count>9?.146:.213,q.count>9?.252:.394)){
      this.play('pursuit',g,z.p,.827,z.floorY,z)
    }
    if(q.count>1&&this.due('voices',t,.847,q.count>8?1.477:2.747)){
      this.side=!this.side
      const a=(this.side?q.left:q.right)||q.left||q.right
      if(a?.hp>0)this.play('swarm',g,a.p,.9,a.floorY,a)
    }
  }
  score(g,playing,t,dt){
    const m=this.mixer
    const target=playing&&!g?.flight?clamp((this.crowd?.count||0)*.112+(g?.horde?.pressure||0)*.114):0
    this.tension+=(target-this.tension)*(1-Math.exp(-dt*(target>this.tension?1.375:.187)))
    const mood=this.tension
    const level=g&&!playing?.38:g?.room?.6:1
    if(g?.dead)return
    // Bowed fifths swell under pursuit. Leave space between phrases, with
    // different intervals by day, in shelter and under immediate pressure.
    m.loop('score','bow',(.063+.085*mood)*level,1-.021*mood,1134+mood*841,0,'score')
    if(g&&!playing)return
    if(mood>.26&&this.due('beat',t,1.472-.652*mood)){
      this.layer('drum',.131*mood,.845+mood*.252,0,'score',1)
    }
    if(this.due('phrase',t,mood>.46?4.731:8.25,mood>.46?8.177:15.32)){
      const notes=mood>.5?[0,-1,5,7,-1,0,3]:g?.dark?[0,7,3,2,5,0,3]:[0,7,5,2,9,7,2,0,5]
      const cursor=this.motif++%notes.length
      const pitch=2**(notes[cursor]/12)
      const pan=this.randomBetween(-.362,.362)
      this.layer('strings',(.073+.022*mood)*level,pitch,0,'score',1,{...centre,pan})
      if(mood<.638&&cursor%3!==1){
        this.layer('felt',.082*level,pitch*.997,.147,'score',1,{...centre,pan:-pan})
        if(cursor%2===0)this.layer('felt',.056*level,2**(notes[(cursor+2)%notes.length]/12),1.26,'score',1)
      }
    }
  }
}

