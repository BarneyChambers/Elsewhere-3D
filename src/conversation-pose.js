import {Vector3 as V,Quaternion as Q,Euler} from 'three'
import {clamp,decay,dist2,hash,roll} from './geo.js'
import {reach} from './grip.js'

const smooth=t=>clamp(t)**2*(3-2*clamp(t))
const pulse=(phase,centre,span)=>smooth(1-Math.abs(phase-centre)/span)
const follow=(now,to,dt)=>now+clamp(decay(0,to-now,16,dt),-1.89*dt,1.89*dt)
const style={
  hiker:{pace:.96,side:-1,nod:.115,reach:1,mouth:[0,.036,.154],rib:.235,
    bottle:[.066,0,.059,-.41,-.02],curl:.56,roll:[.074,.04,.08,-.23,.19],press:.92},
  'female-mechanic':{pace:1.083,side:1,nod:.086,reach:.87,mouth:[0,.039,.147],rib:.208,
    bottle:[.059,.05,.059,-.41,.54],curl:.5,roll:[.074,.036,.075,-.22,-.06],press:.33},
  fisherman:{pace:.886,side:1,nod:.094,reach:.79,mouth:[0,.036,.15],rib:.225,
    bottle:[.061,.04,.053,-.4,.71],curl:.48,roll:[.078,.041,.076,-.23,.19],press:.87}
}
// Durations of the thoughts in one reply. Breaths, emphasis and the
// listening hold follow this particular exchange, independent of language.
const lines={
  meet:{phrases:[1.17,1.61,1.26],brow:.61,smile:-.09,tilt:.043},
  guide:{phrases:[1.39,.89,1.32],brow:-.32,smile:.14,tilt:-.026},
  hurt:{phrases:[.71,.84,.67],brow:.89,smile:-.81,tilt:.106},
  helped:{phrases:[.83,1.56],brow:.42,smile:.54,tilt:.071},
  wait:{phrases:[.96,1.45],brow:-.49,smile:-.18,tilt:-.047},
  travel:{phrases:[.84,1.27,1.06,1.02],brow:.24,smile:.26,tilt:-.053},
  reward:{phrases:[1.29,1.37,1.21],brow:.17,smile:.88,tilt:.031},
  back:{phrases:[.77,1.59,1.26],brow:.49,smile:.79,tilt:.062}
}
function topic(a){
  if(a.health<35||a.foe)return 'hurt'
  if(!a.joined)return 'meet'
  if(a.memory?.event==='rescued')return 'helped'
  if(a.health<58)return 'hurt'
  if(!a.follow)return 'wait'
  const event=a.passbook?.event
  if(event==='back'||event==='meeting')return 'back'
  if(event==='ride'||a.memory?.event==='travel')return 'travel'
  if(event==='gift'||a.settled&&(!a.round||a.round.ending))return 'reward'
  return 'guide'
}

const eyes=new V(),target=new V(),dir=new V(),hint=new V()
const base=new Q(),delta=new Q(),handPose=new Q(),angles=new Euler(0,0,0,'YXZ')
const forward=new Q().setFromAxisAngle(new V(0,1,0),-Math.PI*.5)
// Palm centre and slope fitted to the visible fingers around the 32 mm
// bottle and 38 mm roll. Build only on a confirmed gift or treatment.
function socket(actor,[h,t,r,x,z],side){
  const arm=actor.driver.arms[side>0?0:1]
  const slope=new Q().setFromEuler(angles.set(side*x,0,z,'ZXY'))
  const inverse=slope.clone().multiply(arm.offset).invert()
  const palm=new V(h,t,r*side).applyQuaternion(inverse)
  return {palm,inverse,slope}
}

// Only the two close, fully skinned survivors participate. The remote
// teammate, street actors, fitting room and ordinary play keep their own
// animation. Nothing in this pose advances the game or writes the book.
export class ConversationPose{
  weight=0
  since=0
  visits=0
  beat=0
  hand=0
  goal=new V()
  orientation=new Q()
  clip=0
  nod=0
  roll=0
  lean=0
  away=0
  dip=0
  turn=0
  pitch=0
  phrases=[]
  active=false
  constructor(actor,a,listener){
    this.listener=listener
    this.id=a.id
    this.key=hash(a.id+'|'+a.name+'|'+actor.name)
    this.voice=style[actor.name]
    const {bones,boneInverses}=actor.mesh.skeleton
    this.bind=new Q().setFromRotationMatrix(boneInverses[bones.indexOf(actor.head)])
    this.inverse=this.bind.clone().invert()
  }
  observe(g,a,actor){
    if(this.listener)return
    // These events are observed even on a paused draw. Loading the
    // recipient of an earlier exchange must not replay the exchange.
    this.joinedNow=this.joined===false&&a.joined
    if(this.joinedNow){
      const {palm,inverse}=socket(actor,this.voice.bottle,1)
      this.water={palm,lip:new V(...this.voice.mouth).applyQuaternion(this.bind),facing:forward.clone().multiply(inverse.invert())}
    }
    if(this.aid!=null&&g.time-this.aidedAt>=1.89)this.aid=null
    if(this.active&&this.joined&&a.health>this.health&&a.health===Math.min(this.health+48,100)&&
      a.shield>=g.time+3.4&&!g.attack&&!a.foe){
      this.aid=0
      this.aidedAt=g.time
    }
    this.joined=a.joined
    this.health=a.health
  }
  begin(kind,actor){
    const {voice,key}=this
    const seed=key+47*(++this.visits)
    const pace=voice.pace*(.939+.128*roll(seed))
    this.phrases.length=0
    let start=.144+roll(seed,3)*.105
    for(const seconds of lines[kind].phrases){
      const i=this.phrases.length
      const width=seconds*(.9+.2*roll(seed,6+i))/pace
      this.phrases.push({start,width,accent:.26+roll(seed,14+i)*.36})
      start+=width+(kind==='hurt'?.36:.19)+roll(seed,21+i)*.292
    }
    this.end=start
    this.phase=roll(seed,4)*6.28
    this.side=this.hand>.2?this.sign:voice.side*(roll(seed,5)<.22?-1:1)
    this.pace=pace
    if(actor.talk<.02)this.clip=roll(seed,22)
  }
  sample(face,t,dt,g,actor,a,lid){
    const listener=this.listener
    const other=listener?a.p:g.prompt?.item?.p
    const drinking=this.joinedNow||actor.motion?.welcome
    const talking=!!g.talking&&!drinking
    const local=other&&dist2(g.p,other)<4.82**2
    const busy=g.dead||g.attack||g.focus||g.air||g.vault||g.stagger||g.swimming||g.seat||g.board||
      g.driving||g.helm||g.evading||g.melee?.active||g.equip?.gun||g.equip?.blade||g.interaction||
      g.roadWork||g.roadPose||g.effects?.toss
    const present=talking||local&&(listener?g.prompt?.action==='partner':!a.foe)
    const attend=present&&!busy&&(talking||g.speed<.16)
    const to=attend?1:0
    this.weight=decay(this.weight,to,to?12:18,dt)
    if(this.aid!=null){
      this.aid=Math.max(this.aid+dt,g.time-this.aidedAt)
      if(!attend||drinking||this.aid>=1.89)this.aid=null
    }
    if(!attend&&this.weight<.002&&this.hand<.006||busy){
      this.active=this.talking=false
      this.weight=this.turn=this.pitch=this.roll=this.nod=this.lean=this.away=this.dip=this.beat=this.hand=0
      return false
    }
    const first=!this.active
    this.active=true
    const kind=this.aid!=null?'helped':topic(a)
    if(this.kind!==kind||this.talking!==talking){
      this.since=0
      this.answer=!first&&!talking
    }
    if(talking&&!this.talking)this.begin(kind,actor)
    this.talking=talking
    this.kind=kind
    this.since+=dt
    face.chat=talking?face.chat+dt:0
    const time=face.chat,quiet=actor.view.settings?.motion===false
    const side=this.side??this.voice.side
    let say=0,stress=0,hand=0,accent=0,round=0,listen=0
    if(talking&&!listener){
      const u=time*this.pace
      for(let i=0;i<this.phrases.length;i++){
        const {start,width,accent:at}=this.phrases[i]
        const x=(time-start)/width
        if(x<-.26||x>1.25)continue
        const envelope=smooth((time-start)/.083)*smooth((start+width-time)/.135)
        const beat=u*21.14+this.phase+i*.94
        const mouth=.537+.294*Math.sin(beat+.78*Math.cos(u*7.9))+.24*Math.sin(beat*1.67)+.144*Math.cos(beat*.694)
        say+=envelope*clamp(mouth)
        round+=envelope*Math.sin(beat*.76+1.35)
        const peak=pulse(x,at,.33)
        accent+=peak
        stress+=pulse(x,at+.132,.207)-.29*pulse(x,at-.094,.18)
        hand+=peak*(i%2?-.71:1)
      }
      listen=smooth((time-this.end+.21)/.43)
      this.clip=(this.clip+dt*this.pace*(.66+.48*accent)/2.9333)%1
    }else if(talking)listen=1
    const weight=this.weight,age=this.since
    const hurt=kind==='hurt',safe=kind==='helped'||kind==='reward'||kind==='back'
    const greeting=safe?pulse(age,.61,.56):0
    const thanks=this.answer?pulse(age,.453,.45):0
    const nod=listener&&talking?pulse(age,.914,.295)+.61*pulse(age,1.275,.211):0
    const exhale=kind==='helped'?pulse(age,.525,.47):0
    const voice=hurt?.57:safe?.91:.97
    const limp=g.down?.59:hurt?.41:0
    const pause=pulse(age,.84,.36)
    const sip=drinking?pulse(age,.81,.494):0
    const tension=hurt?.27+.12*Math.cos(t*4.2):safe?.105+.09*greeting:.58*sip
    const strength=weight*(listener?.53:1)
    const motion=strength*(quiet?.24:1)
    const script=lines[kind]
    const flare=listener?.122*thanks:.17*accent
    const asym=side*(.25+.277*accent+.192*pause+(hurt?.29:0))
    const mood=face.intent
    const speed=quiet?7.2:13
    mood.x=decay(mood.x,(script.brow+flare)*strength,speed,dt)
    mood.y=decay(mood.y,clamp(script.smile+.173*greeting+.13*thanks,-1,1)*strength,speed,dt)
    mood.z=decay(mood.z,asym*motion,speed,dt)
    mood.w=decay(mood.w,round*strength,24,dt)
    face.listening=listen
    const s=face.state
    s.x=Math.max(lid,strength*(tension+.68*exhale))
    s.w=decay(s.w,Math.max(limp*(.57+.23*Math.sin(2.9*t)),say*voice,.21*exhale,.105*sip)*weight,27,dt)
    const emphasis=smooth(time/.33)*(1-listen)
    this.gesture=talking&&!listener?weight*emphasis*(quiet?.42:hurt?.66:.86+.14*accent):0
    this.beat=decay(this.beat,motion*hand,15,dt)
    this.nod=motion*(stress*this.voice.nod+thanks*.136+greeting*.083+.094*exhale+nod*.218-sip*.196)
    this.roll=decay(this.roll,motion*script.tilt*side*(.76+.29*Math.sin(age*2.2)),14,dt)
    this.lean=decay(this.lean,motion*(hurt?.109:safe?-.012+.06*greeting:.033+.029*accent),13,dt)
    const glance=kind==='wait'||kind==='travel'||kind==='guide'
    const aside=glance?.233*pulse(age,1.54,.67):0
    const listenAway=listen&&age>6?.118*pulse((t+this.phase)%8.314,4.2,.485):0
    this.away=motion*side*(aside+listenAway)
    this.dip=motion*(g.down?.028+.054*pause:hurt?.031+.159*pause+.131*pulse(age,2.86,.67):
      kind==='meet'?.088*pulse(age,.98,.45):.088*exhale)
    if(!attend||g.down)this.hand=decay(this.hand,0,8,dt)
    else if(!listener)this.gestureAt(actor,dt,time,drinking?0:motion,side)
    return true
  }
  gestureAt(actor,dt,time,motion,side){
    // The main stress leads the hand. The first thought can ask for
    // water, mark the road or bring a hand over the heart. A wounded
    // companion protects the ribs while waiting for an answer.
    const {kind,voice,aid}=this
    const hurt=kind==='hurt',chest=hurt||kind==='helped'||kind==='back'
    const point=kind==='travel'||kind==='guide'
    const near=kind==='wait'
    const when=this.phrases[0]
    const clock=when?time-(when.start+when.accent*when.width):time
    const rise=smooth((clock+.62)/.67)*smooth((1.18-clock)/.675)
    const hold=near?.54:chest?.97:.95*voice.reach
    const treating=aid!=null
    const amount=hurt?.76+.21*rise:this.talking?hold*rise:0
    const carry=this.hand>.009
    if(!carry)this.sign=side
    const w=treating?.99*smooth(aid/.51)*smooth((1.8-aid)/.64):this.sign===side?motion*amount:0
    this.hand=decay(this.hand,w,w>this.hand?11:8,dt)
    if(w<.001)return
    side=this.sign
    const tilt=actor.name==='female-mechanic'?-.022:actor.name==='hiker'?.008:0
    if(chest){
      const low=hurt||treating
      target.set(side*(low?.072:.094),low?-.128:-.033,.238+tilt)
      delta.setFromEuler(angles.set(0,side>0?Math.PI:0,-side*(low?.22:.477),'ZXY'))
      if(treating){
        if(this.bandage?.side!==side){
          this.bandage={...socket(actor,voice.roll,side),side,position:new V(),rotation:new Q(),scale:0}
        }
        const {palm,inverse,slope}=this.bandage
        target.set(-side*.034,-.084,voice.rib)
        target.sub(dir.copy(palm).applyQuaternion(base.copy(inverse).invert()).applyQuaternion(delta))
        delta.multiply(slope)
      }
    }else{
      const lift=this.beat*.024
      target.set(side*(point?.369:near?.25:.181),lift-(point?.041:near?.191:.123),point?.263:.354)
      delta.setFromEuler(angles.set(point?-.21:-.166,side*(point?.74:-.17),-side*(point?.52:1.42),'YXZ')).multiply(forward)
    }
    const blend=carry?1-Math.exp(-11*dt):1
    this.goal.lerp(target,blend)
    this.orientation.slerp(delta,blend)
  }
  pose(actor,g,dt){
    if(this.bandage)this.bandage.scale=0
    if(!this.active||g.dead||g.driving||g.board||g.helm||actor.motion&&!actor.motion.welcome)return
    const {head,chest}=actor
    chest.rotateX(this.lean)
    chest.rotateZ(this.roll*.367)
    head.updateWorldMatrix(true,false)
    if(this.hand>.002&&!g.down)this.hands(actor)
    const view=actor.view,listener=this.listener
    const s=actor.face.state
    const other=listener?view.friend:view.player
    if(!listener&&view.cam?.position&&(this.talking||g.down&&other?.root?.visible===false))target.copy(view.cam.position)
    else if(other?.head&&other!==actor){
      const {bones,boneInverses}=other.mesh.skeleton
      target.set(0,.101,.142).applyQuaternion(delta.setFromRotationMatrix(boneInverses[bones.indexOf(other.head)]))
      target.applyMatrix4(other.head.matrixWorld)
    }else target.setFromMatrixPosition(head.matrixWorld)
    base.setFromRotationMatrix(head.matrixWorld).multiply(this.bind).normalize()
    eyes.set(0,.101,.142).applyQuaternion(base)
    dir.setFromMatrixPosition(head.matrixWorld)
    target.sub(dir)
    dir.copy(target).sub(eyes).applyQuaternion(delta.copy(base).invert()).normalize()
    const tracking=target.lengthSq()<5.75**2&&target.lengthSq()>.28**2&&dir.z>.09
    const yaw=Math.atan2(dir.x,dir.z),pitch=Math.asin(clamp(dir.y,-1,1))
    const w=tracking?this.weight:0
    const slope=g.down?.542:.215
    this.turn=follow(this.turn,this.away+clamp(yaw*.67,-.34,.34)*w,dt)
    this.pitch=follow(this.pitch,this.nod+this.dip-clamp(pitch*(g.down?.818:.58),-slope,slope)*w,dt)
    angles.set(this.pitch,this.turn,this.roll,'YXZ')
    delta.setFromEuler(angles)
    head.quaternion.multiply(this.bind).multiply(delta).multiply(this.inverse).normalize()
    base.multiply(delta).invert()
    dir.copy(target).applyQuaternion(base)
    dir.y-=.101;dir.z-=.142
    dir.normalize()
    const searching=this.away*11.8
    const x=dir.x*11.7*w+searching
    const y=dir.y*11.7*w-this.dip*11.6
    s.y=decay(s.y,clamp(x,-2.21,2.21),31,dt)
    s.z=decay(s.z,clamp(y,-1.38,1.38),31,dt)
  }
  hands(actor){
    const side=this.sign,w=this.hand
    const {upper,wrist,hand,offset}=actor.driver.arms[side===1?0:1]
    upper.updateWorldMatrix(true,true)
    const facing=actor.root.quaternion
    target.copy(this.goal).applyQuaternion(facing).add(eyes.setFromMatrixPosition(actor.chest.matrixWorld))
    target.lerp(dir.setFromMatrixPosition(hand.matrixWorld),1-w)
    hint.set(side*.26,-.41,.021).applyQuaternion(facing)
    delta.copy(facing).multiply(this.orientation).multiply(offset)
    handPose.setFromRotationMatrix(hand.matrixWorld).slerp(delta,w)
    reach(upper,wrist,hand,target,hint,w)
    hand.quaternion.copy(base.setFromRotationMatrix(wrist.matrixWorld).invert().multiply(handPose)).normalize()
    hand.updateMatrixWorld(true)
    if(this.aid!=null&&this.bandage){
      const prop=this.bandage
      prop.position.copy(prop.palm).applyMatrix4(hand.matrixWorld)
      prop.rotation.copy(handPose).multiply(prop.inverse)
      prop.scale=smooth((this.aid-.092)/.171)*smooth((1.66-this.aid)/.31)
    }
  }
}
