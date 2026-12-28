import {blink} from '../expression.js'
import {articulate,visemes} from './face-speech.js'

export {SpeechTrack,visemes} from './face-speech.js'
const sat=x=>Number.isFinite(x)?Math.min(1,Math.max(0,x)):0
const signed=x=>Number.isFinite(x)?Math.min(1,Math.max(-1,x)):0
const both=(part,shape,v)=>({[part+'-left-'+shape]:v,[part+'-right-'+shape]:v})
const brow=(shape,v)=>both('eyebrows',shape,v)
const eye=(shape,v)=>both('eye',shape,v)
export const emotions={
  Smile:{'mouth-corner-puller':.44,'mouth-upward-retraction':.14,'mouth-open':.075,
    'mouth-elevation':.24,'mouth-retraction':.15,...eye('slit',.19),...brow('inner-up',.1)},
  Frown:{'mouth-depression':.68,...brow('inner-up',.56),...brow('down',.18)},
  Anger:{...brow('down',.71),...eye('slit',.31),'mouth-compression':.17,'mouth-depression':.52,'nose-compression':.52},
  Fear:{...brow('inner-up',.82),...eye('opened-up',.57),'mouth-retraction':.51,'mouth-open':.27},
  Pain:{...eye('slit',.64),...brow('down',.65),'mouth-part-later':.32,'mouth-open':.33,'nose-compression':.56},
  Disgust:{'nose-left-elevation':.84,'nose-right-elevation':.36,'mouth-elevation':.36,'mouth-depression':.51,...brow('down',.37)},
  Surprise:{...brow('up',.36),...brow('inner-up',.91),...brow('extern-up',.23),
    ...eye('opened-up',.8),'mouth-open':.49,'mouth-protusion':.22},
  Exhaustion:{...eye('slit',.36),'mouth-open':.31,'mouth-depression':.28,'neck-platysma':.2}
}

function layer(weights,values,factor){
  if(!values||!factor)return
  for(const key in values)weights[key]=sat((weights[key]||0)+factor*values[key])
}

// Midline separation in millimetres at unit weight, measured between the
// two HM08 lip margins. Keep combinations of several full tracker channels
// inside the excursion of a single fully opened jaw.
const separation={'mouth-open':32,'mouth-part-later':20,'mouth-protusion':18,
  'mouth-depression-retraction':15,'mouth-upward-retraction':10,'mouth-elevation':6,
  'mouth-parling':5,'mouth-pursing':2}
function limitOpening(w){
  let gap=0
  for(const id in separation)gap+=separation[id]*(w[id]||0)
  if(gap>32)for(const id in separation)if(w[id])w[id]*=32/gap
}

// The source has separate lid, brow and nose movements. Its lip targets
// span both sides, so bilateral tracking coefficients drive their mean.
const direct={jawOpen:'mouth-open',mouthPucker:'mouth-pursing',mouthFunnel:'mouth-protusion',
  browDownLeft:'eyebrows-left-down',browDownRight:'eyebrows-right-down',
  browOuterUpLeft:'eyebrows-left-extern-up',browOuterUpRight:'eyebrows-right-extern-up',
  eyeWideLeft:'eye-left-opened-up',eyeWideRight:'eye-right-opened-up',
  eyeSquintLeft:'eye-left-slit',eyeSquintRight:'eye-right-slit',
  noseSneerLeft:'nose-left-elevation',noseSneerRight:'nose-right-elevation'}
const pairs=Object.entries({mouthSmile:'mouth-corner-puller',mouthFrown:'mouth-depression',
  mouthPress:'mouth-compression',mouthStretch:'mouth-retraction',mouthUpperUp:'mouth-elevation',
  mouthLowerDown:'mouth-depression-retraction'}).map(([key,id])=>({left:key+'Left',right:key+'Right',id}))
const sides=['left','right'].map(side=>({
  close:'eye-'+side+'-closure',slit:'eye-'+side+'-slit',wide:'eye-'+side+'-opened-up'
}))

function tracking(face,w,source){
  for(const k in direct)if(Number.isFinite(source[k]))w[direct[k]]=sat(source[k])
  for(const {left,right,id} of pairs){
    if(Number.isFinite(source[left])||Number.isFinite(source[right]))w[id]=.5*(sat(source[left])+sat(source[right]))
  }
  if(Number.isFinite(source.browInnerUp))
    w['eyebrows-left-inner-up']=w['eyebrows-right-inner-up']=sat(source.browInnerUp)
  if(Number.isFinite(source.tongueOut))face.tongue=sat(source.tongueOut)
  const close=sat(source.mouthClose)
  if(close){
    for(const k in w)if(k.startsWith('mouth-'))w[k]*=1-close
    layer(w,visemes.M,close)
    face.tongue*=1-close
  }
}

function saccade(t,step,angle){
  const n=Math.floor(t*step),v=sat((t*step-n)*21)
  const from=Math.sin((n-1)*angle)
  return from+(Math.sin(n*angle)-from)*v*v*(3-2*v)
}

function gaze(face,t,input,still){
  const s=input.state,r=input.tracking
  let x=s?s.y*.35:still?0:saccade(t,.75,4.3)*.29
  let y=s?s.z*.49:still?0:saccade(t+.12,.93,2.1)*.12
  if(r){
    const {eyeLookInLeft:il,eyeLookInRight:ir,eyeLookOutLeft:ol,eyeLookOutRight:or,
      eyeLookUpLeft:ul,eyeLookUpRight:ur,eyeLookDownLeft:dl,eyeLookDownRight:dr}=r
    if(il!=null||ir!=null||ol!=null||or!=null)x=(sat(il)+sat(or)-sat(ir)-sat(ol))*.5
    if(ul!=null||ur!=null||dl!=null||dr!=null)y=(sat(ul)+sat(ur)-sat(dl)-sat(dr))*.5
  }
  face.x=input.dead?0:signed(input.gazeX??x)
  face.y=input.dead?0:signed(input.gazeY??y)
}

function intent(w,source,jaw){
  const lift=signed(source.x),smile=signed(source.y),side=signed(source.z)
  w['eyebrows-left-inner-up']=sat(lift*.53)
  w['eyebrows-right-inner-up']=sat(lift*.53)
  w['eyebrows-left-extern-up']=sat(.28*lift+.34*side)
  w['eyebrows-right-extern-up']=sat(.28*lift-.34*side)
  w['eyebrows-left-down']=sat(-lift*.65)
  w['eyebrows-right-down']=sat(-lift*.65)
  w['mouth-corner-puller']=sat(smile*.72)
  w['mouth-depression']=sat(-smile*.68)
  w['mouth-protusion']=sat(source.w)*jaw*.26
}

export class FacialPose{
  constructor(seed=0){
    this.phase=(seed%1301)/97
    this.weights={}
    this.speechFrame={}
  }
  sample(t,input={}){
    const w=this.weights,s=input.state,dead=!!input.dead
    const still=dead||input.reducedMotion
    const time=still?0:t+this.phase
    for(const k in w)w[k]=0
    const infection=sat(((input.infection??-1)+1)/6)
    const jaw=sat(input.jaw??(dead?.08:s?.w??0))
    this.tongue=0
    if(!dead){
      const pain=sat(input.pain),stress=sat(input.exertion)
      const mood=Object.hasOwn(emotions,input.mood)&&emotions[input.mood]
      if(input.intent)intent(w,input.intent,jaw)
      if(input.alert){
        w['eyebrows-left-up']=.26
        w['eyebrows-right-up']=.22
        w['eye-left-opened-up']=w['eye-right-opened-up']=.18
      }
      layer(w,emotions.Exhaustion,stress*.58)
      layer(w,mood,(1-.54*pain)*sat(input.intensity??1))
      layer(w,emotions.Pain,pain)
      if(!still){
        const pulse=.055*Math.max(0,Math.cos(1.74*time))**9
        w['eyebrows-left-extern-up']=sat((w['eyebrows-left-extern-up']||0)+pulse)
        w['eyebrows-right-extern-up']=sat((w['eyebrows-right-extern-up']||0)+pulse*.67)
      }
      w['mouth-open']=Math.max(w['mouth-open']||0,(input.talking?.33:.55)*jaw,infection*(.31+.11*Math.cos(time*1.7)))
      w['mouth-parling']=jaw*(.28+.24*Math.sin(18*time))
      if(input.talking){
        const round=.5+.5*Math.sin(time*12.6)
        w['mouth-pursing']=jaw*.38*round
        w['mouth-retraction']=sat((w['mouth-retraction']||0)+jaw*.28*(1-round))
      }
      this.tongue=articulate(w,input,t,this.speechFrame)
      if(input.tracking)tracking(this,w,input.tracking)
      limitOpening(w)
    }else w['mouth-open']=jaw*.55
    gaze(this,time,input,still)
    const shut=dead?1:sat(input.blink??s?.x??(still?0:blink(time)))
    for(let i=0;i<2;i++){
      const {close,slit,wide}=sides[i]
      const tracked=i?input.tracking?.eyeBlinkRight:input.tracking?.eyeBlinkLeft
      w[close]=!dead&&Number.isFinite(tracked)?sat(tracked):shut
      w[slit]=sat((w[slit]||0)+infection*(i?.09:.54)+sat(-this.y)*.22)*(1-w[close])
      w[wide]=sat((w[wide]||0)+sat(this.y)*.29)*(1-w[close])*(1-w[slit])
    }
    w['nose-left-elevation']=sat((w['nose-left-elevation']||0)+infection*.45)
    this.leftBlink=w['eye-left-closure']
    this.rightBlink=w['eye-right-closure']
    this.blink=Math.max(this.leftBlink,this.rightBlink)
    this.jaw=w['mouth-open']
    return w
  }
}
