import {clamp,decay,TAU} from './geo.js'
import {guns} from './field-kit.js'

const smooth=x=>clamp(x)**2*(3-2*clamp(x))
const ramp=(x,a,b)=>smooth((x-a)/(b-a))
const pulse=(x,start,rise,fall,end)=>ramp(x,start,rise)*(1-ramp(x,fall,end))

// Art direction in character space. Reach and eye relief are measured
// from the main palm. Short grips pivot about the wrist, heavy pieces
// transfer the impulse farther into the shoulder.
const handling={
  pistol:       {reach:.463,eye:.413,drop:.87,yaw:-.08,rise:.276,drive:.041,draw:.201,short:true},
  revolver:     {reach:.442,eye:.423,drop:.91,yaw:-.14,rise:.305,drive:.043,draw:.246,short:true},
  machinepistol:{reach:.429,eye:.428,drop:.79,yaw: .05,rise:.219,drive:.047,draw:.216,short:true},
  smg:          {reach:.337,eye:.421,drop:.67,yaw: .45,rise:.188,drive:.052,draw:.251},
  pdw:          {reach:.316,eye:.419,drop:.59,yaw: .54,rise:.169,drive:.049,draw:.233},
  carbine:      {reach:.298,eye:.426,drop:.49,yaw: .61,rise:.161,drive:.056,draw:.274},
  assault:      {reach:.285,eye:.436,drop:.45,yaw: .64,rise:.147,drive:.059,draw:.291},
  bullpup:      {reach:.345,eye:.457,drop:.48,yaw: .49,rise:.143,drive:.053,draw:.257},
  support:      {reach:.263,eye:.461,drop:.34,yaw: .69,rise:.114,drive:.061,draw:.374},
  lever:        {reach:.282,eye:.439,drop:.57,yaw: .54,rise:.188,drive:.062,draw:.296},
  bolt:         {reach:.281,eye:.449,drop:.48,yaw: .66,rise:.164,drive:.067,draw:.327},
  marksman:     {reach:.274,eye:.461,drop:.43,yaw: .68,rise:.144,drive:.064,draw:.341},
  pump:         {reach:.283,eye:.444,drop:.53,yaw: .58,rise:.181,drive:.066,draw:.302},
  double:       {reach:.296,eye:.441,drop:.54,yaw: .57,rise:.202,drive:.069,draw:.308},
  launcher:     {reach:.271,eye:.486,drop:.34,yaw: .73,rise:.118,drive:.061,draw:.379}
}
export const stance=style=>handling[style.family]

// Maximum vertical travel in milliradians and seconds per relaxed breath.
// The stock, mass and balance matter more than the zoom. Magnification
// already makes the same angular movement cover more of the screen.
const sway={
  pistol:[13,3.25], revolver:[14,3.16], machinepistol:[15,3.12],
  smg:[10,3.44], pdw:[9,3.54], carbine:[8.6,3.71], assault:[9.3,3.58],
  bullpup:[7.9,3.77], support:[15,3.08], lever:[10.1,3.43],
  bolt:[6.8,3.96], marksman:[7.4,3.88], pump:[11,3.31],
  double:[12,3.26], launcher:[17,2.92]
}
const breathing=Object.fromEntries(Object.entries(guns).map(([id,style])=>{
  const [arc,seconds]=sway[style.family]
  const balance=clamp(style.mass*.073+style.weight*.71,.55,1.55)
  return [id,{arc:.001*arc*(.69+.35*balance),rate:TAU/seconds*(.91+.11*balance)}]
}))
export const fullBreath=8
export function resetBreath(g){
  g.breathLeft=fullBreath
  g.breathRecover=g.breathPhase=g.breathAmount=0
  g.breathLock=g.holdingBreath=false
}
export function updateBreath(g,dt,shift,aiming){
  if(!shift)g.breathLock=false
  const profile=aiming&&breathing[g.equip.gun]
  const holding=profile&&shift&&!g.breathLock&&g.breathRecover<=0&&g.energy>0
  if(holding){
    // Freeze the current angle. Pulling the sight back to a nominal
    // centre here would knock it off a target the player has lined up.
    const used=Math.min(dt,g.breathLeft,g.energy*2)
    g.breathLeft=Math.max(0,g.breathLeft-used)
    if(!g.serverReplica)g.energy=Math.max(0,g.energy-.5*used)
    g.holdingBreath=g.breathLeft>1e-7&&g.energy>0
    if(!g.holdingBreath){
      g.breathLock=true
      if(g.breathLeft<=1e-7){g.breathLeft=0;g.breathRecover=3.5}
    }
    return
  }
  g.holdingBreath=false
  if(g.breathLeft<fullBreath)g.breathLeft=Math.min(fullBreath,g.breathLeft+dt*1.6)
  if(g.breathRecover>0)g.breathRecover=Math.max(0,g.breathRecover-dt)
  if(!profile){g.breathAmount=0;return}
  const tired=clamp(1-g.stamina/g.staminaLimit)
  const effort=clamp(tired*.64+clamp(g.speed/2.8)*.44+(1-g.energy*.01)*.24+g.breathRecover*.12)
  g.breathPhase=(g.breathPhase+dt*profile.rate*(1+effort*.78))%TAU
  g.breathAmount=decay(g.breathAmount,(g.crouch?.37:.59)*(1+.68*effort),6,dt)
}
// Sample once per pose or ray, without accumulating changes in the look
// controls. The second harmonic gives a slower pause at the exhale.
export function aimBreath(g,out={}){
  if(!g.breathAmount||!g.focus||g.reload||!g.equip.gun)return null
  const t=g.breathPhase,a=breathing[g.equip.gun].arc*g.breathAmount
  out.pitch=a*(Math.sin(t)+.19*Math.sin(2*t+.65)+.055*Math.sin(5*t))
  out.yaw=a*(.46*Math.sin(t+.86)+.21*Math.sin(2*t-.58)+.063*Math.sin(3*t))
  return out
}

// All channels sample the same simulation clock as the ammo transfer.
// A hand can be on the feed, away at the belt, or working the action.
// Repeated presses are visual accents only. The inventory commits once.
export function reloadMotion(f=0,style={},out={},rounds=1){
  const a=style.action
  const magazine=a==='slide'||a==='auto'
  const hinge=a==='break'||a==='cylinder',heavy=a==='tube'
  const insert=a==='pump'||a==='lever'
  const close=heavy?.688:hinge?.612:.54
  out.lower=pulse(f,0,heavy?.283:.224,heavy?.802:.741,1)
  out.travel=pulse(f,.093,.305,.346,close-.009)
  out.sweep=pulse(f,.146,.388,.429,close+.132)
  out.clasp=pulse(f,magazine?.027:.382,magazine?.147:close-.003,close+.053,close+.193)
  out.turn=pulse(f,.083,heavy?.318:.246,close+.067,.92)
  out.open=hinge?pulse(f,.078,.232,.681,.821):heavy?pulse(f,.154,.362,.646,.782):0
  out.feed=magazine?pulse(f,.164,.335,.388,.538):0
  const battery=style.number===189
  out.cock=hinge||heavy||battery?0:pulse(f,.699,.764,.796,.884)
  out.work=hinge||heavy||battery||a==='lever'||a==='pump'?0:pulse(f,.59,.694,.843,.963)
  out.press=0
  if(insert){
    const part=clamp((f-.414)/.294)*clamp(rounds,1,3)
    out.press=pulse(part%1,0,.39,.46,1)
  }
  out.bounce=Math.max(pulse(f,close-.049,close,close+.018,close+.089),
    .79*pulse(f,.769,.829,.844,.933),.58*out.press)
  return out
}

// The moving mesh and supporting palm consume exactly the same sample.
// All offsets here are in the model's local axes. The lowered magazine
// clears the well before it arcs sideways, then returns along a higher arc.
export function mechanism(g,out={},r){
  const id=g.equip.gun,style=guns[id],a=style?.action
  const progress=g.reload?.id===id&&g.reload?g.reload.progress:0
  const fx=g.shotFX
  const age=fx&&fx.id===id?g.time-fx.time:Infinity
  const f=style?age/style.period:Infinity
  r??=reloadMotion(progress,style)
  out.cycle=0
  if(f>=0&&f<1&&!progress){
    if(a==='pump')out.cycle=pulse(f,.182,.406,.461,.723)
    else if(a==='lever')out.cycle=pulse(f,.128,.332,.403,.637)
    else if(a==='bolt')out.cycle=pulse(f,.231,.474,.562,.784)
    else if(a==='cylinder')out.cycle=ramp(f,0,.226)*(1-ramp(f,.682,.962))
    else if(a==='slide'||a==='auto')out.cycle=pulse(age,0,.021,.033,Math.min(.108,style.period*.93))
  }
  out.open=r.open
  out.feed=r.feed
  out.cock=r.cock
  const travel=r.feed*r.feed
  out.travelX=(a==='slide'?.116:.102)*travel
  out.travelY=-(a==='slide'?.183:.201)*r.feed
  out.travelZ=(style?.family==='bullpup'?.055:-.043)*travel
  // The horizontal cassette lifts clear of its housing. Side-mounted
  // boxes move out before dropping below the support wrist.
  if(style?.number===30){
    out.travelX=.156*travel
    out.travelY=.091*r.feed
    out.travelZ=-.018*travel
  }else if(style?.number===100||style?.number===186){
    out.travelX=.174*r.feed
    out.travelY=-.148*travel
    out.travelZ=.029*travel
  }
  return out
}

// A fast leading impulse, shoulder compression, then a small overshoot.
// Querying the same timestamp from gameplay, animation or the HUD yields
// the same sample. Recovery never modifies the player's look input.
export function recoil(g,out={}){
  const fx=g.shotFX,style=guns[fx?.id]
  if(!style||g.equip.gun!==fx.id||g.dead||g.driving||g.flight)return null
  const age=g.time-fx.time
  const duration=Math.min(.57,style.period*.61+.107)
  if(age<0||age>=duration)return null
  const f=age/duration
  const power=(.41+.59*smooth(age/.048))*(1-ramp(f,Math.max(.122,.048/duration),.83))**2
  const settle=pulse(f,.46,.7,.742,1)
  const s=Math.sin((fx.time+.17)*31.377)
  const bias=(s<0?-1:1)*(.34+Math.abs(s)*.66)
  const move=power-.077*settle
  const kick=style.kick*move*(fx.focused?.81:1)
  const brace=g.crouch?.87:1
  out.pitch=-kick
  out.yaw=kick*bias*.233
  out.roll=kick*bias*.186
  out.body=(.36*move+.64*pulse(f,.02,.267,.34,.849))*style.weight*brace
  out.hand=(.59*power+.41*pulse(f,0,.173,.226,.645)-.109*settle)*style.weight*brace
  out.drive=(.48*power+.52*pulse(f,0,.122,.177,.538)-.044*settle)*style.weight*brace
  out.spread=power
  out.flash=Math.max(0,1-age/.114)
  out.bias=bias
  return out
}

export function dryResponse(g){
  const age=(g.time-(g.dryAt??-1))/.2
  return age>=0&&age<1?Math.sin(age*Math.PI*2)*Math.exp(-age*3.1):0
}
