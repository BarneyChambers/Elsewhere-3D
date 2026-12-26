import {Vector3 as V,Quaternion as Q} from 'three'
import {clamp,TAU} from './geo.js'
import {contact,shuffle} from './infected-motion.js'
import {extend,followGaze,reachHand,stand,turnBone,turnPalm} from './infected-pursuit.js'

const smooth=t=>clamp(t)**2*(3-2*clamp(t))
const pulse=(u,start,peak,end)=>smooth((u-start)/(peak-start))*smooth((end-u)/(end-peak))
const posture=[
  {lead:-1,drop:.073,high:.47,stance:.917,stoop:.059,lag:.017},
  {lead:1,drop:.051,high:.66,stance:.969,stoop:-.062,lag:0},
  {lead:-1,drop:.137,high:.59,stance:.877,stoop:.138,lag:.043},
  {lead:1,drop:.094,high:.34,stance:.951,stoop:-.032,lag:.031}
]

function balance(body,model,x,y,z,twist,pitch,roll){
  const {hips,lower,back,height}=body
  const {lead,drop,stance,stoop}=posture[model]
  hips.position.set(x,height*stance-y,-.088+z)
  lower.rotateX(stoop+pitch)
  lower.rotateY(twist*.37)
  back.rotateY(twist*.63-lead*.047)
  back.rotateZ(roll+lead*drop)
  hips.updateWorldMatrix(true,true)
}
function look(body,model,x,y,tilt){
  const aim=new V(x,y,1).normalize()
  followGaze(body,aim)
  turnBone(body.head,new Q().setFromAxisAngle(aim,tilt-posture[model].lead*.081))
}

// A bent arm trails the shoulder, then the wrist rolls over the fingers.
// Use span fractions to keep a heavy coat and a small frame in proportion.
function handTarget(model,side,reach=0,swing=0,spread=0){
  const {lead,high}=posture[model],main=side===lead
  return new V(side*((main?.271:.196)+spread-.043*reach),
    -.896+reach*(main?high:high*.78)+.092*swing,
    (main?.017:.113)+.81*reach+.143*swing)
}
function feel(body,model,side,reach,swing,spread){
  const arm=body.arms[side>0?0:1]
  const offset=handTarget(model,side,reach,swing,spread)
  reachHand(arm,side,offset,reach,.17+.48*reach+.16*swing,swing,-spread)
}

// Two different returns to a common rest in the original 36 keys.
// The first follows a feeling hand. In the second the head drops, a
// glance interrupts the slump and the weaker shoulder catches up late.
export function idlePose(body,model,f){
  const {lead,drop}=posture[model]
  const feeler=f<.5,u=feeler?f*2:f*2-1
  const breath=Math.sin(Math.PI*u)**2
  const lag=breath*Math.sin(TAU*(u-.17))
  const hand=feeler?breath:pulse(u,.43,.73,1)*.13
  const lift=feeler?pulse(u,0,.35,.9):pulse(u,.39,.62,.94)
  const slump=feeler?.21*breath:pulse(u,0,.41,.91)
  const shift=feeler?lead:-lead
  balance(body,model,shift*breath*(.039+.16*drop),.041*slump-.021*lift,
    .032*lag,lead*(.19*hand-.11*slump),.157*slump-.074*lift,shift*(.094*breath-.049*lag))
  stand(body,model)
  feel(body,model,lead,hand,.19*lag,.073*slump)
  feel(body,model,-lead,.27*slump,.43*(lag-hand),.106*lift)
  look(body,model,shift*(.37*lift-.12*slump),-.194-.169*slump+.142*lift,
    lead*(.121*lift-.194*slump))
}

// Look first, then rotate the chest. At a blockage shift the pelvis
// over the supporting leg before gathering and replacing the free foot.
export function searchPose(body,model,clip,f){
  const blocked=clip>=shuffle,side=clip%2?1:-1
  const {drop,lag}=posture[model]
  const head=smooth(f/(.261+lag))*smooth((1-f)/(.59-lag))
  const lean=smooth(f/(.298+lag))*smooth((1-f)/(.46+lag))
  const follow=smooth((f-.108-lag)/.32)*smooth((1-f)/(.34-lag))
  const u=clamp((f-.138)/(model%2?.72:.648))
  const lift=Math.sin(Math.PI*u)**2
  const pass=Math.sin(Math.PI*u)*Math.sin(TAU*u)
  const shift=blocked?.052+.24*drop:.027
  balance(body,model,-side*lean*shift,(blocked?.069:.027)*lean,(blocked?-.046:.023)*follow,
    side*(blocked?.154:.422)*follow,(blocked?-.086:.062)*lean+.071*follow,
    side*(blocked?.146:-.083)*lean)
  stand(body,model,blocked?side:0,lift,pass)
  feel(body,model,side,(blocked?.53:.31)*follow,.24*pass,.074*lean)
  feel(body,model,-side,(blocked?.27:.113)*head,-.41*follow,(blocked?.285:.137)*lean)
  look(body,model,side*(blocked?.36:1.04)*head,-.194+(blocked?-.189:.209)*head,
    side*(blocked?.159:-.073)*lean)
}

// Reach the player at the authoritative contact beat. Carry the hand
// *through* contact, across and down. Reversing the wind-up on the way
// home would send a second false warning while the attack is over.
const vertical=new V(0,1,0)
export function swipePose(body,model,f,side=posture[model].lead,low=false){
  const {high,lag}=posture[model]
  const raise=smooth(f/(.263+lag))
  const release=.184+.48*lag
  const thrust=smooth((f-release)/(contact-release))
  const rake=smooth((f-contact)/(.218+lag))
  const recover=smooth((f-.658)/.342)
  const wind=raise*(1-thrust)
  const hit=thrust*(1-rake)
  const pull=rake*(1-recover)
  const follow=hit+.52*pull
  balance(body,model,side*(.03*wind-.039*follow),.063*follow-.026*wind,
    .067*follow-.011*wind,side*(.218*wind-.503*follow),
    (low?.357:.261)*follow-.218*wind,side*((low?.173:.081)*follow-.067*wind))
  stand(body,model)
  for(const [i,arm] of body.arms.entries()){
    const s=i?-1:1,leading=s===side
    const home=handTarget(model,s)
    const ready=leading?new V(s*(.408+lag),high-(low?.453:.077),.314):new V(s*.256,-.321,.617)
    const strike=leading?new V(-s*.097,low?-.161:-.033,1.108):new V(s*.423,-.726,-.067)
    const across=leading?new V(-s*.193,-.637,.591):new V(s*.379,-.839,-.106)
    const off=home.clone().lerp(ready,raise).lerp(strike,thrust).lerp(across,rake).lerp(home,recover)
    // Travelling around the elbow keeps the wrist clear of the shoulder.
    const arc=4*raise*(1-raise)
    if(leading){off.x+=s*.083*arc;off.z+=.283*arc}
    const roll=leading?.112*wind-.331*follow:.173*follow
    turnBone(arm.upper.parent,new Q().setFromAxisAngle(vertical,s*roll))
    const flex=leading?.26*wind+.236*hit+.691*pull:.156*wind
    reachHand(arm,s,off,hit,.17+flex,wind-pull,follow)
  }
  look(body,model,side*(.157*wind-.09*follow),-.194+.191*wind-.104*pull,
    side*(-.184*wind+.173*follow))
}

// The chest yields first. Let the chin and the free hand lag behind
// the blow, then catch the body's return over flexed knees.
export function recoilPose(body,model,f){
  const {lead,drop,lag}=posture[model]
  const snap=pulse(f,0,.164+lag,.707)
  const whip=pulse(f,.038,.217+lag,.736)
  const catchUp=pulse(f,.277,.621+lag,1)
  balance(body,model,-lead*(.048*snap-.022*catchUp),.071*catchUp-.012*snap,
    -.071*snap+.045*catchUp,lead*(.332*snap-.113*catchUp),
    -.55*snap+.176*catchUp,lead*(.174*whip-.097*catchUp))
  stand(body,model)
  const fling=pulse(f,.082,.339+lag,.832)
  const brace=[.85,.62,.33,1][model]
  const wrist=handTarget(model,lead,.74*fling,.542*(snap-catchUp),(.22+drop)*whip)
  wrist.y+=.51*brace*whip
  reachHand(body.arms[lead>0?0:1],lead,wrist,fling,.17+.54*whip,snap,-catchUp)
  feel(body,model,-lead,(.84-.61*brace)*snap,-.52*whip,.227*catchUp+.093*snap)
  look(body,model,lead*(.34*whip-.116*catchUp),-.194+.731*whip-.162*catchUp,
    lead*(.346*whip-.121*catchUp))
}

// A brace, a knock on key 3/7 and a sliding palm. The smaller frame
// strikes twice. The broad frame drags its hand down the glass.
export function pressPose(body,model,f){
  const {lead}=posture[model]
  const wind=pulse(f,0,.172,.412),drive=pulse(f,.21,.425,.945)
  const drag=pulse(f,.416,.704,1),breath=Math.sin(f*TAU)
  const both=model===1,rake=model===2
  balance(body,model,lead*(.023*wind-.029*drag),.049*drag-.022*wind,
    .039*drive-.032*wind,lead*(.114*wind-(both?.061:.149)*drive),
    .096*drive-.066*wind,lead*(.041*breath-.071*drag))
  stand(body,model)
  for(const [i,arm] of body.arms.entries()){
    const s=i?-1:1,brace=s!==lead
    const strike=both&&brace?pulse(f,.32,.57,.978):drive
    if(both)turnBone(arm.upper.parent,new Q().setFromAxisAngle(vertical,-s*.317*strike))
    let target
    if(!brace||both){
      const high=[1.368,1.233,1.424,1.188][model]
      target=new V(s*(.241+.099*wind-.073*drag+(both?.055:0)),
        high+.162*wind+.029*strike-(rake?.316:.119)*drag,
        .329-.129*wind+(both?.152:.116)*strike+.064*drag)
    }else{
      target=new V(s*(.251-.044*drive),1.181+.113*drive-.126*drag+.053*breath,.44+.02*drive)
    }
    target.sub(arm.upper.getWorldPosition(new V())).divideScalar(arm.span)
    const fingers=extend(arm,s,target,.5*strike)
    fingers.lerp(new V(-s*.166,1,.276),brace&&!both?.78:.48+.27*strike)
    turnPalm(arm,fingers,new V(-s*.365,-.21,1))
  }
  look(body,model,-lead*(.077+.094*breath),-.213+.104*Math.cos(TAU*f),-lead*.069)
}
