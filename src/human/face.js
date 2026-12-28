import {blink} from '../expression.js'

const sat=x=>Math.min(1,Math.max(0,x))
const both=(part,shape,v)=>({[part+'-left-'+shape]:v,[part+'-right-'+shape]:v})
const brow=(shape,v)=>both('eyebrows',shape,v)
const eye=(shape,v)=>both('eye',shape,v)
export const emotions={
  Smile:{'mouth-corner-puller':.84,'mouth-upward-retraction':.19,...eye('slit',.18)},
  Frown:{'mouth-depression':.68,...brow('inner-up',.56),...brow('down',.18)},
  Anger:{...brow('down',.92),...eye('slit',.32),'mouth-compression':.64,'nose-compression':.52},
  Fear:{...brow('inner-up',.82),...eye('opened-up',.57),'mouth-retraction':.51,'mouth-open':.32},
  Pain:{...eye('slit',.62),...brow('down',.7),'mouth-part-later':.41,'mouth-open':.43,'nose-compression':.56},
  Disgust:{'nose-left-elevation':.84,'nose-right-elevation':.36,'mouth-elevation':.36,'mouth-depression':.51,...brow('down',.37)},
  Surprise:{...brow('up',.94),...eye('opened-up',.87),'mouth-open':.71,'mouth-protusion':.16},
  Exhaustion:{...eye('slit',.3),'mouth-open':.42,'mouth-depression':.28,'neck-platysma':.2}
}
// Viseme cues may be driven by a dialogue timeline. The normal game has
// no audio alignment data, so speech defaults to its conversation envelope.
export const visemes={
  A:{'mouth-open':.81,'mouth-part-later':.21},E:{'mouth-retraction':.46,'mouth-open':.24},
  I:{'mouth-retraction':.58,'mouth-open':.13},O:{'mouth-open':.46,'mouth-protusion':.74},
  U:{'mouth-pursing':.74,'mouth-open':.14},M:{'mouth-compression':.72},
  F:{'mouth-elevation':.23,'mouth-depression-retraction':.22},L:{'mouth-parling':.55,'mouth-open':.26}
}
const direct={jawOpen:'mouth-open',mouthPucker:'mouth-pursing',mouthFunnel:'mouth-protusion',
  browDownLeft:'eyebrows-left-down',browDownRight:'eyebrows-right-down',
  noseSneerLeft:'nose-left-elevation',noseSneerRight:'nose-right-elevation',
  eyeBlinkLeft:'eye-left-closure',eyeBlinkRight:'eye-right-closure'}
const sides=['left','right'].map(side=>({
  close:'eye-'+side+'-closure',slit:'eye-'+side+'-slit',wide:'eye-'+side+'-opened-up'
}))
function layer(weights,values,factor){
  if(!values||!factor)return
  for(const key in values)weights[key]=sat((weights[key]||0)+factor*values[key])
}
export class FacialPose{
  constructor(seed=0){
    this.phase=(seed%1301)/97
    this.weights={}
  }
  sample(t,input={}){
    const w=this.weights,time=t+this.phase,s=input.state
    for(const k in w)w[k]=0
    const infection=sat(((input.infection??-1)+1)/6)
    const pain=sat(input.pain||0)
    const stress=sat(input.exertion||0)
    const mood=Object.hasOwn(emotions,input.mood)&&emotions[input.mood]
    const speech=Object.hasOwn(visemes,input.viseme)&&visemes[input.viseme]
    const jaw=sat(input.jaw??s?.w??0)
    layer(w,emotions.Exhaustion,stress*.58)
    layer(w,mood,(1-.54*pain)*sat(input.intensity??1))
    layer(w,emotions.Pain,pain)
    w['mouth-open']=Math.max(w['mouth-open']||0,.63*jaw,infectedJaw(infection,time))
    w['mouth-parling']=jaw*(.28+.24*Math.sin(18*time))
    if(speech){
      const amount=sat(input.speech??1)
      for(const k in w)if(k.startsWith('mouth-'))w[k]*=1-amount
      layer(w,speech,amount)
    }
    if(input.tracking)for(const k in direct){
      const v=input.tracking[k]
      if(Number.isFinite(v))w[direct[k]]=sat(v)
    }
    const shut=input.dead?1:sat(input.blink??s?.x??blink(time))
    for(let i=0;i<2;i++){
      const {close,slit,wide}=sides[i]
      w[close]=Math.max(shut,w[close]||0)
      w[slit]=sat((w[slit]||0)+infection*(i?.09:.54))*(1-w[close])
      w[wide]=(w[wide]||0)*(1-w[close])*(1-w[slit])
    }
    const browPulse=.055*Math.max(0,Math.cos(1.74*time))**9
    w['eyebrows-left-extern-up']=input.dead?0:browPulse
    w['eyebrows-right-extern-up']=input.dead?0:browPulse*.67
    w['nose-left-elevation']=sat((w['nose-left-elevation']||0)+infection*.45)
    this.blink=Math.max(w['eye-left-closure'],w['eye-right-closure'])
    this.jaw=w['mouth-open']
    this.x=input.gazeX??(s?s.y*.35:Math.sin(Math.floor(time*.75)*4.3)*.29)
    this.y=input.gazeY??(s?s.z*.49:Math.cos(Math.floor(time*.75)*2.1)*.12)
    return w
  }
}
const infectedJaw=(infection,time)=>infection*(.34+.13*Math.cos(time*1.7))
