import {spokenLine} from './raid-lines.js'
import {bikeSound} from './cycles/sound.js'
import {isBike,isPedal} from './cycles/catalogue.js'
import {revs} from './engine-sound.js'
import {airframes} from './airframes.js'
import {worstTyre} from './tyre-condition.js'
import {clamp} from './geo.js'
import {sampleAtmosphere} from './climate.js'
import {cues,handling,material,minimumCueGain,planCue,wallEvents} from './audio-cues.js'
import {Captions,captionRule} from './captions.js'
import {weaponCues,reportLayers,actionFoley} from './audio-fire.js'
import {TapePlayer} from './tape-player.js'
import {Mixer} from './audio-mixer.js'
import {Field} from './audio-field.js'
import {centre,distant,spatial,closestThreats,shore,hearth,drivingMix,trafficMix} from './audio-space.js'

// A stopped or denied device may reject or throw synchronously. Even
// closing a lost device is best effort. Never change the user's mute state.
const unavailable='Audio output unavailable. Retry sound or turn on Sound captions below.'
function device(ctx,method){
  try{ctx?.[method]?.()?.catch?.(()=>{})}catch{}
}

// Audio has no authority over the game clock, random map generation, saves,
// damage or AI hearing. Captions follow gameplay even without a device.
export class Sound{
  constructor(settings,random=Math.random){
    this.opts=settings;this.random=random
    this.captions=new Captions(settings)
    this.cool=new Map()
    this.arrivalHorns=new WeakMap()
    this.live=true;this.issue='';this.reset()
  }
  reset(){
    this.tapes?.stop()
    this.cool.clear();this.raidShots=new WeakMap();this.timers={};this.shore=null;this.fire=null
    this.car=null;this.rideId=null;this.throttle=null;this.lastDrive=undefined;this.motorSpeed=0;this.sliding=false;this.last=undefined
    this.tension=0;this.side=false;this.crowd=null;this.motif=0;this.reel=null
    this.lastBolt=null;this.lure=null;this.field=new Field(this)
    this.action=this.strokes=null
  }
  get warning(){
    if(this.opts.mute)return ''
    if(this.retrying)return 'Retrying sound…'
    if(this.issue)return this.issue
    if(this.mixer?.missing?.size)return 'Some sounds could not be decoded. Retry sound or use Sound captions below.'
    return ''
  }
  announce(){
    const warning=this.warning
    if(warning===this.notice)return
    this.notice=warning
    this.onNotice?.(warning)
  }
  cancelResume(){
    const job=this.resuming
    if(!job)return
    this.resuming=null
    clearTimeout(job.timer)
    job.finish()
  }
  disconnect(reason=unavailable){
    this.cancelResume()
    const {ctx,tapes,mixer}=this
    this.ctx=this.tapes=this.mixer=null
    try{tapes?.stop()}catch{}
    try{mixer?.dispose()}catch{}
    if(ctx?.state!=='closed')device(ctx,'close')
    this.issue=reason
    this.announce()
  }
  resume(){
    if(this.resuming)return this.resuming.done
    const ctx=this.ctx,job=this.resuming={}
    // A browser can leave resume pending until another user gesture.
    const limit=new Promise(resolve=>{
      job.finish=resolve
      job.timer=setTimeout(resolve,4000)
    })
    let request
    try{request=ctx.resume()}catch{}
    job.done=Promise.race([request,limit]).catch(()=>{}).then(()=>{
      clearTimeout(job.timer)
      if(this.resuming!==job)return
      this.resuming=null
      if(this.ctx!==ctx||!this.live||this.opts.mute)return
      this.issue=ctx.state==='running'?'':'The browser paused sound. Retry sound or enable Sound captions below.'
      this.announce()
    })
    return job.done
  }
  unlock(){
    if(!this.live||this.opts.mute)return
    if(this.ctx?.state==='closed')this.disconnect('')
    if(this.ctx?.state==='running'){
      if(this.issue){this.issue='';this.announce()}
      return
    }
    if(this.issue)return
    if(!this.ctx){
      const Context=globalThis.AudioContext
      if(!Context||!globalThis.GAME_FILES?.audio){this.issue=unavailable;this.announce();return}
      try{this.attach(new Context({latencyHint:'interactive'}),globalThis.GAME_FILES.audio)}
      catch{this.disconnect();return}
    }
    if(this.ctx.state!=='running')return this.resume()
  }
  async retry(){
    if(this.retrying||this.opts.mute||!this.live)return
    this.retrying=true
    this.announce()
    try{
      this.issue=''
      const request=this.unlock(),mixer=this.mixer
      await request
      if(!mixer||this.issue||this.mixer!==mixer)return
      await mixer.retryMissing()
      if(this.live&&!this.opts.mute&&this.mixer===mixer)this.preview('interface')
    }finally{
      this.retrying=false
      this.announce()
    }
  }
  attach(ctx,assets){
    this.cancelResume()
    this.ctx=ctx;this.issue=''
    const mixer=this.mixer=new Mixer(ctx,this.opts,assets,this.random)
    mixer.onStatus=()=>{if(this.mixer===mixer)this.announce()}
    this.tapes=new TapePlayer(this.mixer)
    this.mixer.activate(this.live)
    this.reset()
    this.announce()
    return this.mixer.ready
  }
  active(on){
    if(this.live===on)return
    clearTimeout(this.suspendTimer)
    this.live=on
    if(!on)this.cancelResume()
    try{
      if(!on)this.tapes?.stop()
      this.mixer?.activate(on)
    }catch{this.disconnect();return}
    if(!this.ctx)return
    if(on){
      // Keep the car and current storm in sync after a brief loss of focus.
      this.last=undefined
      if(!this.opts.mute&&this.ctx.state!=='running')this.unlock()
    }else{
      // Let the master fader close before pausing the device. A stale
      // timer must not suspend a tab that has just regained focus.
      this.suspendTimer=setTimeout(()=>{
        if(!this.live&&this.ctx?.state==='running')device(this.ctx,'suspend')
      },155)
    }
  }
  volume(){
    if(this.opts.mute)this.cancelResume()
    try{
      if(this.opts.mute||!this.opts.music)this.tapes?.stop()
      this.mixer?.volume()
    }catch{this.disconnect();return}
    if(!this.opts.mute)this.unlock()
    this.announce()
  }
  preview(key){
    if(!this.mixer||!this.live||this.opts.mute)return
    if(key==='effects')this.play('step')
    if(key==='ambience')this.play('bird',null,null,1.25)
    if(key==='interface'||key==='volume'||key==='mute')this.play('ui')
    if(key==='score'&&this.opts.music){
      try{this.layer('felt',.163,1,0,'score',1)}catch{this.disconnect()}
    }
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
    // The handpicked getaway is placed before the first scene is ready.
    // Don't spend its horn (or its muted caption) under the loading cover.
    if(event==='getawayHorn'&&g?.tick===0&&!this.playing&&amp>0&&follow&&g.traffic?.cars?.get(follow.id)===follow){
      this.arrivalHorns.set(g,{car:follow,amp})
      return false
    }
    try{return this.emit(event,g,p,amp,y,follow,rel)}
    catch{this.disconnect();return false}
  }
  emit(event,g,p,amp,y,follow,rel){
    if(!this.live||amp<=0)return false
    const t=this.ctx?.currentTime
    // Every defender owns a firing cadence, even when several of them and
    // the player have the same weapon. Retired actors don't leave IDs behind.
    const shooter=follow?.gun===event&&Object.hasOwn(weaponCues,event)?follow:null
    const cool=shooter?this.raidShots:this.cool
    const ready=this.mixer&&!this.issue&&!this.opts.mute&&t>=(cool.get(shooter||event)??0)
    const away=this.opts.captionMode&&p&&g?.p&&Math.hypot(p[0]-g.p[0],p[1]-g.p[1])>.94
    const rule=this.opts.captionMode&&g?.p&&captionRule(event,away,follow)
    const caption=this.captions.wants(rule)
    if(!ready&&!caption)return false
    if(follow&&y==null&&p)y=g?.space?.height?.(p)
    const wall=wallEvents.has(event)
    if(wall&&p)follow={p,y,wall:true}
    const signal=event==='raidWarning'||event==='raidHostile'
    const speech=signal&&spokenLine(follow?.line)
    if(signal)follow=null
    rel??=spatial(g,p,y,event==='warning'||signal,wall)
    if(event==='boom')rel={...rel,gain:rel.gain**.57}
    if(g?.driving){
      const car=g.vehicles[g.driving]
      if(event==='flatBeat'&&car)rel={...rel,pan:worstTyre(car)%2?.57:-.57}
      if(event==='crash')rel={...rel,pan:rel.pan*.72,cutoff:5240,gain:Math.max(.82,rel.gain)}
      if(event==='scrape')rel={...rel,pan:clamp((car?.lateral||0)*.118,-.659,.659)}
      if(event==='suspension')rel={...rel,pan:clamp((car?.sideLoad??.5)-.5,-.4,.4)}
    }
    // Muting or exhausting the hardware voice budget does not suppress
    // warnings. Apply the same source and propagation threshold first.
    if(caption&&clamp(amp,0,1.75)*cues[event][1]*rel.gain>=minimumCueGain)
      this.captions.hear(g,rule,p,wall?y-1.21:y)
    if(!ready)return false
    const plan=planCue(event,g,rel,amp,this.random,follow)
    if(!plan||t<(cool.get(shooter||plan.key)??0))return false
    cool.set(shooter||plan.key,t+plan.spacing)
    const room=g?.space?.metro?.(g.p,g.y)?.924:g?.room?(g.room.hall?.811:g.room.store?.649:.467):g?.driving&&!isBike(g.vehicles?.[g.driving])?.146:.031
    plan.room=room
    if(event==='bodyFall')plan.delay=.209
    const ok=this.mixer.play(plan,rel,shooter?null:follow)
    if(!ok)return false
    if(Object.hasOwn(weaponCues,event)){
      reportLayers(this,g,plan,rel,amp,shooter&&{p,y})
      return true
    }
    const layer=(family,gain,delay,rate=1)=>this.layer(family,gain*amp,rate,delay,plan.channel,3,rel,room)
    // A short signal or the rack precedes the spoken order. If a codec
    // misses this bank, the second whistle still carries the direction.
    if(signal){
      const warn=event==='raidWarning'
      const heard=speech&&this.mixer.play({family:speech,gain:(warn?.89:.77)*amp,
        rate:warn?.962+this.random()*.044:.968,delay:warn?.31:.087,
        channel:'effects',priority:9,room:Math.max(.181,room)},rel)
      if(!heard)this.mixer.play({family:'call',gain:(warn?.45:.51)*amp,rate:warn?1.109:1.26,
        delay:warn?.357:.082,clip:.27,channel:'effects',priority:7,room},rel)
      if(warn)layer('gear',.14,.01,.91)
    }
    if(event==='raidInvestigate')layer('gear',.134,.083,1.04)
    if(event==='raidSearch'){
      this.mixer.play({family:'call',gain:.29*amp,rate:plan.rate*1.23,delay:.229,
        clip:.171,channel:'effects',priority:4,room},rel)
    }
    if(event==='raidReturn')layer('cloth',.124,.153,.916)
    if(event==='raiderHit'&&follow&&this.due('raidGasp',t,.25)){
      const voice=follow.role!=='driver'&&follow.seed%4===1?'hurtF':'hurt'
      layer(voice,follow.hp>0?.294:.357,.042,(follow.hp>0?1.03:.877)+((follow.seed>>3)&7)*.012)
    }
    if(event==='getawayHorn'){
      this.mixer.play({family:'horn',gain:.508*amp,rate:plan.rate*.941,delay:.295,
        channel:'effects',priority:6,room},rel,follow)
      this.field.disturb(g,t)
    }
    if(event==='meleeSwing'||event==='meleeHit'){
      const id=g?.equip?.blade
      if(id==='fw136'){
        layer('snap',.37,.024,1.43);layer('switch',.31,.085,1.7)
      }
      if(id==='fw145'||id==='fw146'){
        layer('scrape',.34,.031,id==='fw145'?.76:1.47)
        layer('rack',.19,.175,1.35)
      }
      if(event==='meleeHit')layer(id==='fw147'?'glass':'hit',.39,.023,.92)
    }
    if(event==='drop'||event==='stow'){
      const sound=handling(follow)
      if(sound)layer(sound,event==='drop'?.209:.153,.031,this.randomBetween(.86,1.055))
    }
    // Stretch the bicycle bell into a distant toll. The answering fifth
    // rises at sunrise and falls into a low drum on the last light.
    if(event==='nightfall'){
      layer('drum',.254,.008,.707)
      layer('cycleBell',.189,.663,.217)
      layer('cycleBell',.106,1.415,.192)
    }
    if(event==='daybreak')layer('cycleBell',.142,.347,.996)
    if(event==='duskBell')layer('cycleBell',.095,.383,.397)
    if(event==='clock'){
      for(const offset of [.024,.162,.382,.508])layer('bottle',.18,offset,1.56+offset*.42)
    }
    if(event==='mixtape'){
      this.reel=g?.deck?.playing?null:{start:t+.17,step:0,side:this.side,pier:follow?.item==='pier'}
      this.side=!this.side
      layer('fastener',.081,.095,1.21)
    }
    if(event==='take'&&follow?.item)layer('cloth',.071,.069)
    if(event==='airhorn')layer('horn',.41,.036,.813)
    if(event==='doorBreak'||event==='shatter'||event==='boom'||event==='horn'||event==='airhorn'){
      this.field.disturb(g,t)
    }
    if(wall&&p)this.pressure(event,t,rel,follow,room,amp)
    if(event==='groan'&&follow?.press?.reach>0&&this.due('sill',t,.94,1.91))
      layer('scratch',.221,.061,this.randomBetween(.714,.916))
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
  pressure(event,t,rel,anchor,room,amp){
    // Delayed scuffs and rattles follow the actual contact. Cancel only
    // the damaged frame's tail if it breaks before the scrape can start.
    if(event==='shatter'||event==='doorBreak'){
      for(const v of this.mixer.voices)if(v.plan.contact&&v.follow?.p&&
        Math.hypot(v.follow.p[0]-anchor.p[0],v.follow.p[1]-anchor.p[1])<1.63)this.mixer.stop(v,.047)
      return
    }
    if(rel.distance>16||!this.due('pressure',t,.441,.916))return
    if(event==='boardKnock'&&!this.due('flex',t,1.38,2.17))return
    const glass=event==='windowKnock'
    const family=glass?'scratch':event==='bash'?'fastener':'wood'
    const gain=glass?.237:event==='bash'?.192:.151
    this.mixer.play({family,gain:gain*amp,priority:4,channel:'effects',room,contact:true,
      rate:this.randomBetween(.807,1.17),delay:this.randomBetween(.069,.217)},rel,anchor)
  }
  panel(id){
    const cues={pack:'pack',map:'page',atlas:'page',journal:'page',craft:'page',
      inspect:'page',photo:'shutter',pause:'back',guide:'page',error:'deny'}
    if(Object.hasOwn(cues,id))this.play(cues[id])
  }
  update(g,playing,listen=playing){
    this.captions.advance(g,this.live&&playing)
    try{
      this.mix(g,playing,listen)
      const pending=playing&&this.live&&this.arrivalHorns.get(g)
      if(pending){
        const {car,amp}=pending
        this.arrivalHorns.delete(g)
        if(car.getaway&&g.traffic.cars.get(car.id)===car)this.emit('getawayHorn',g,car.p,amp,car.y,car)
      }
    }catch{this.disconnect()}
  }
  mix(g,playing,listen){
    if(!this.live||!this.mixer||this.opts.mute||this.ctx.state!=='running'){
      if(this.game&&this.game!==g){this.game=undefined;this.reset()}
      return
    }
    const m=this.mixer,t=this.ctx.currentTime
    if(g!==this.game){
      // A previous horde must not bleed through a new survivor's menu.
      for(const v of m.voices)if(v.channel!=='interface')m.stop(v,.143)
      this.game=g;this.reset()
    }
    if(playing&&g)actionFoley(this,g)
    if(playing===this.playing&&this.last!=null&&t-this.last<.095){
      // Follow a clutch cut without running the weather and AI audio
      // directors at the same rate. The regular frame still retires loops.
      if(playing&&g?.driving&&this.lastDrive!=null&&t-this.lastDrive>=.029)
        this.vehicle(g,t,t-this.lastDrive)
      return
    }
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
      this.threat(g,t,dt)
      this.vehicle(g,t,this.lastDrive==null?dt:clamp(t-this.lastDrive,.003,.33))
      if(g.pilot)this.aircraft(g.pilot)
      if(g.helm)this.watercraft(g)
      this.environment(g,t,air)
      this.survivor(g,t)
      this.infected(g,t)
      for(const v of trafficMix(g))m.loop(v.id,'motor',v.gain,v.rate,v.cutoff,v.pan,'effects',0,.083)
    }else if(!g){
      // A restrained outdoor bed behind the illustrated title.
      m.loop('west','wind',.063,.877,1880,-.482)
      m.loop('east','wind',.053,.958,2020,.482,'ambience',1)
    }
    const tape=this.tapes?.update(g,listen)
    if(!tape&&this.opts.music&&m.banks.has('place'))this.score(g,playing,t)
    m.finish()
  }
  environment(g,t,air){
    const m=this.mixer
    if(g.space?.metro?.(g.p,g.y)&&!g.flight){
      this.field.active=false
      this.field.gap=null
      m.loop('west','wind',.045,.58,535,Math.sin(t*.38)*.35)
      if(this.due('railDrip',t,2.4,9.6))this.play('drip',g,this.field.point(g,4),.96,g.y)
      if(this.due('railTick',t,14,32))this.play('yard',g,this.field.point(g,9),.78,g.y)
      return
    }
    const indoor=!!g.room,cab=!!g.driving&&!isBike(g.vehicles?.[g.driving])
    const elevation=g.flight?g.flight.y-air.elevation:0,low=elevation<73
    if(low&&this.due('local',t,.496)){
      this.shore=shore(g);this.fire=hearth(g)
    }
    this.field.update(g,t,air,this.crowd)
    const gap=this.field.gap,open=gap?.gain||0
    const aperture=gap?distant(g,gap.p).pan*open:0
    const shelter=indoor?.218+open*.469:cab?.38:1
    const speed=Math.hypot(...air.wind),wind=clamp(speed/15)
    const surface=1-air.above
    const rush=g.flight?clamp(g.speed/130):0
    const breeze=(.066+.133*wind+.076*rush+.056*(air.snow||0))*shelter
    const windRate=.87+wind*.29+rush*.274
    const windPan=Math.sin(Math.atan2(air.wind[0],-air.wind[1])-g.camYaw)*.21+.516*aperture
    const airCut=indoor?649+open*3110:cab?1060:1840+wind*3210
    m.loop('west','wind',breeze,windRate,airCut,cab?windPan:clamp(windPan-.527,-1,1))
    if(!cab)m.loop('east','wind',breeze*.815,windRate*.981,airCut,clamp(windPan+.527,-1,1),'ambience',1)
    const rain=air.rain*surface
    if(rain>.01){
      const cut=indoor?1840+5180*open:cab?1770:9870
      m.loop('rainL','rain',.153*rain*shelter*(1-.647*aperture),.97,cut,-.649)
      m.loop('rainR','rain',.139*rain*shelter*(1+.647*aperture),1.011,cut,.658,'ambience',1)
      if(indoor||cab)m.loop('roofRain','roofRain',rain*(cab?.104:.122),cab?1.164:.92,cab?4210:3550)
    }
    const bolt=air.bolt
    if(bolt&&bolt.age>=bolt.delay&&bolt.age<bolt.delay+.59&&this.lastBolt!==bolt.id){
      this.lastBolt=bolt.id
      const pan=Math.sin(bolt.bearing-g.camYaw)*.834
      const level=(1.153-bolt.delay*.087)*air.storm*(.459+.541*shelter)*(1-.84*air.above)
      this.play('thunder',g,null,level,undefined,null,{...centre,pan,cutoff:indoor?1210:5560})
    }
    const land=this.field.land
    if(low&&(this.shore||land.fountain)){
      const surf=land.sea||land.coast
      const r=spatial(g,this.shore?.p||land.fountain)
      m.loop('shore',surf?'shore':'brook',(surf?.153:.124)*shelter*(this.shore?.gain??r.gain),
        land.fountain?1.166:.973+.046*Math.sin(t*.241),indoor?752+3900*open:9250,r.pan*.84)
    }
    if(low&&this.fire&&!cab){
      const r=spatial(g,this.fire.p,this.fire.y)
      m.loop('fire','fire',.211*r.gain,1,r.cutoff,r.pan)
    }
  }
  vehicle(g,t,dt){
    this.lastDrive=t
    const m=this.mixer,v=g.vehicles[g.driving]
    const mix=drivingMix(v,((v?.v||0)-this.motorSpeed)/dt)
    this.motorSpeed=v?.v||0
    if(isBike(v)){
      this.car=this.throttle=null;this.sliding=false
      bikeSound(this,g,v,mix,t)
      return
    }
    this.rideId=null
    if(mix?.running){
      if(this.car!==v.id){
        if(mix.speed<1)this.play('engineStart',g)
        this.startTime=t;this.car=v.id
      }
      const warm=clamp((t-this.startTime-.58)*1.54+mix.speed*.227)
      revs(this,g,v,mix,warm,t)
    }else if(this.car){
      this.play('engineStop',g)
      this.car=null;this.throttle=null;this.sliding=false
    }
    if(mix){
      const wet=g.wet||0
      if(mix.road>.008)m.loop('road',mix.family,mix.road*(1+.28*wet)*(g.cockpit?.77:1),mix.roadRate,
        (mix.roadCut+wet*1750)*(g.cockpit?.58:1),mix.pan*.36,'effects',0,.102)
      m.loop('rubber','rubber',mix.squeal*(g.cockpit?.78:1),.812+.228*mix.slide+.194*clamp(mix.speed/28),
        2150+mix.slide*2040,mix.pan,'effects',0,.042)
      if(mix.skid&&!this.sliding)this.play('skid',g,null,.369*mix.slide)
      this.sliding=mix.skid
    }
  }
  watercraft(g){
    const b=g.helm,p=b.plan,m=this.mixer
    const pace=clamp(Math.hypot(b.v,b.drift)/p.speed)
    const power=Math.abs(b.throttle),look=(g.helmView??b.first)?.77:1
    const loud=look*(.75+.25*clamp(p.kw/148))
    if(b.hp>0&&b.fuel>0&&m.banks.has('engines')){
      const rate=.53+Math.sqrt(power)*.459+pace*.32
      if(p.drive==='electric')m.loop('marineMotor','whine',loud*(.008+.078*power),.74+rate*.61,2280,0,'effects',0,.11)
      else{
        const pitch=rate*(p.drive==='jet'?1.31:p.length>10?.87:1)
        m.loop('marineMotor','exhaust',loud*(.085+power*.148),pitch,940+power*1360,0,'effects',4,.13)
        if(p.engines>1)m.loop('marineTwin','exhaust',loud*(.036+power*.073),pitch*1.021,1230+power*936,.27,'effects',4,.11)
      }
    }
    if(pace>.01){
      const wash=Math.sqrt(pace)*(.11+Math.abs(b.spin)*.075)
      m.loop('washPort','shore',wash*(1-b.steer*.31),1.12+pace*.3,2420+pace*4160,-.62,'effects',0,.123)
      m.loop('washStarboard','shore',wash*(1+b.steer*.31),.928+pace*.4,2640+pace*3280,.62,'effects',1,.131)
    }
  }
  aircraft(v){
    const m=this.mixer,d=airframes[v.type],power=v.throttle,speed=clamp(v.v/d.cruise)
    if(!m.banks.has('engines'))return
    const gain=v.nose?.74:1
    if(d.prop){
      const twin=v.type==='tern',pitch=.59+power*.57
      m.loop('rotor','exhaust',gain*(.12+.129*power),pitch,1200+power*1700,twin?-.39:0,'effects',4,.143)
      if(twin)m.loop('rotor-r','exhaust',gain*(.12+.104*power),pitch*1.017,1220+power*1660,.39,'effects',4,.143)
    }else{
      m.loop('fan','whine',gain*(.036+.067*power),.79+power*1.38,3350,0,'effects',0,.27)
      m.loop('turbine','intake',gain*(.081+.152*power),.67+power*.91,1870+power*3070,0,'effects',6,.245)
    }
    m.loop('airstream','slipstream',gain*(.037+speed*.21),.76+speed*.72,1600+speed*2610,0,'effects',0,.143)
  }
  survivor(g,t){
    if(g.flight||g.dead)return
    if(g.health<34&&this.due('heart',t,.638+g.health*.009))this.play('heart',g)
    if((!g.driving||isPedal(g.vehicles?.[g.driving]))&&g.stamina<43&&this.due('breath',t,.753+g.stamina*.009,1.031+g.stamina*.014)){
      this.play('breath',g,null,clamp((54-g.stamina)/40))
    }
    if(g.lure?.until>g.time){
      if(this.lure!==g.lure){this.lure=g.lure;this.timers.lure=t+.831}
      if(this.due('lure',t,.911,1.232))this.play('lure',g,g.lure.p,.776)
    }
  }
  threat(g,t,dt){
    if(g.flight||!g.enemies.length)this.crowd=null
    else if(!this.crowd||this.due('crowd',t,.212))this.crowd=closestThreats(g)
    const q=this.crowd
    const target=g.flight?0:clamp((q?.count||0)*.112+(g.horde?.pressure||0)*.114)
    this.tension+=(target-this.tension)*(1-Math.exp(-dt*(target>this.tension?1.375:.187)))
    if(q?.within>=5){
      const approach=clamp(1-q.distance/54),density=clamp((q.within-4)/16)
      const level=(.039+.127*approach)*Math.sqrt(density)*(g.room?.58:g.driving?.49:1)
      this.mixer.loop('mob','mob',level,.826+.174*approach,g.room?1230:868+1460*approach,
        q.pan*.57,'effects',0,.411)
    }
  }
  infected(g,t){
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
  tape(t){
    const roll=this.reel
    // Queue one beat at a time, so a long recording never takes all the
    // voices the world needs. Skip missed beats if the tab went to sleep.
    const beat=roll.pier?.286:.343,age=t-roll.start
    const line=roll.pier?[9,null,12,16,14,12,9,7,5,9,12,14,11,7,4,null]:
      roll.side?[7,10,12,10,7,3,5,7,2,5,7,5,2,-2,0,null]:[0,7,9,12,11,7,4,2,-3,4,7,9,7,4,0,null]
    roll.step=Math.max(roll.step,Math.floor(age/beat))
    if(roll.step>=48){this.reel=null;return}
    if(roll.step*beat-age>.176)return
    const i=roll.step++,delay=Math.max(0,i*beat-age),j=i%16
    const pitch=k=>Math.pow(2,k/12)
    if(i%4===0)this.layer('strings',.115,pitch((roll.pier?[-3,0,5,-5]:roll.side?[3,0,5,-2]:[0,-5,-3,-5])[j/4]),delay,'score',2)
    if(line[j]!==null){
      const n=line[j]+(i>=16&&i<32?5:0)
      this.layer('felt',i%2?.175:.206,pitch(n),delay,'score',2)
      if(i%4===1)this.layer('felt',.084,pitch(n-7)*.996,delay+.214,'score',1)
    }
    if(i%4===2)this.layer('drum',.059,.93,delay,'score',1)
  }
  score(g,playing,t){
    const m=this.mixer
    const mood=playing?this.tension:0
    const level=g&&!playing?.38:g?.room?.6:1
    if(g?.dead){this.reel=null;return}
    if(this.reel){this.tape(t);return}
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

