import {modifiers,generateAppearance,varyAppearance,relatedAppearance} from '../../Elsewhere/characters/appearance.js'
import {controls,normalized,configure} from './humanoit/parameters.js'
import {sculpt} from './humanoit/shape.js'
import {ageHead,ageBody} from './humanoit/age.js'
import {shapeFace,portraitControls} from './humanoit/face.js'
import {crowdControls} from './humanoit/frame.js'

export {controls as bodyControls}
const table=new Map(modifiers.filter(m=>!m.adult).map(m=>[m.id,m]))
const clamp=(x,lo=-1,hi=1)=>Math.max(lo,Math.min(hi,x))

// Humanoit's bind pose uses centimetres and an A pose. The game's HM08
// rig has different joint IDs, resting angles and helper vertices. Sample
// the original sculpt at anatomical cross sections, then drive the native
// linked targets. Cloth, bone fitting and all four LODs see the same shape.
const sections=new Float32Array([
  16,112,1.5, 18,129,1.5, 8.2,128.7,12.2, 16.5,90,0, 0,91,-10, 0,115,-10,
  20,69,0, 21,49,0, 22,32.8,0, 21,11,0, 23.8,4,-5, 15,1,1,
  30,134,-2.5, 44,120,4, 55,113,12, 6,148,0
])
const mask=(a,b)=>Float32Array.from({length:sections.length/3},(_,i)=>Number(i>=a&&i<b))
const regions={legs:mask(6,12),arms:mask(12,15),neck:mask(15,16)}

// Calibration of the neutral HM08 bind, every tenth of the height slider.
// The editor measures actual fitted height separately, including proportions.
const stature=[122,132,141,148,154,159,167,179,193,211,231]
export function heightControl(cm,gender){
  const y=cm-14*gender
  let i=0
  while(i<9&&y>stature[i+1])i++
  return clamp((i+(y-stature[i])/(stature[i+1]-stature[i]))/10,0,1)
}

function target(out,key,value){
  const field=table.get(key)??table.get(key+'-decr-incr')
  if(!field)throw Error('Unknown public shape '+key)
  const v=clamp(value,field.min,field.max)
  out[field.id]=v
  if(field.mirror)out[field.mirror]=v
}

// One solve per identity or edit, never per frame. The receiver needs only
// the ordinary H1 descriptor, not a second skeleton or private editor data.
export function bodyShape(values,gender){
  const u=normalized(values),bone=new Float32Array(154),id=new Float32Array(41)
  configure(u,bone,id)
  const points=sections.slice()
  sculpt(points,sections,regions,u)
  const dx=i=>points[3*i]-sections[3*i]
  const dz=i=>points[3*i+2]-sections[3*i+2]
  const out={}
  const put=(key,v)=>target(out,key,v)
  put('height',heightControl(u.height,gender))
  put('weight',.5+.37*u.fullness)
  put('muscle',.5+.42*u.muscle)
  put('proportions',.5+.24*u.frame)
  put('measure-shoulder-dist',1.45*bone[141])
  put('torso-scale-horiz',dx(1)/7)
  put('torso-scale-depth',-dz(5)/5)
  put('measure-frontchest-dist',(dz(2)+dz(5))/10)
  put('measure-waist-circ',dx(0)/6)
  put('hip-scale-horiz',dx(3)/5+.4*bone[146])
  put('hip-scale-depth',-dz(4)/7)
  put('torso-scale-vert',.55*bone[139])
  put('measure-upperleg-height',.64*bone[149])
  put('measure-lowerleg-height',.64*bone[150])
  put('measure-thigh-circ',dx(6)/4)
  put('measure-knee-circ',dx(7)/2)
  put('measure-calf-circ',dx(8)/2.8)
  put('measure-ankle-circ',dx(9)/1.2)
  put('l-foot-scale-depth',-2.2*bone[153])
  put('l-foot-scale-horiz',dx(10)/2)
  put('l-foot-scale-vert',(points[34]-sections[34])*.25)
  put('measure-upperarm-length',bone[142])
  put('measure-lowerarm-length',bone[143])
  put('measure-upperarm-circ',dx(12)/2)
  put('l-lowerarm-scale-horiz',dx(13)/1.5)
  put('measure-wrist-circ',dx(14)/2)
  put('l-hand-scale',1.8*bone[144])
  put('measure-neck-height',1.5*bone[140])
  put('measure-neck-circ',dx(15)/2.5)
  put('head-scale-horiz',.33*u.headSize+.085*id[20])
  put('head-scale-vert',.33*u.headSize+.09*id[21])
  put('head-scale-depth',.33*u.headSize+.07*id[24])
  return out
}

// Create the adult tissue layer once, preserving the artist's residual
// asymmetry. Loading an H1 code never runs it through the creator again.
function ageShape(years){
  const age=clamp(years,20,80)
  const {anatomy:{left:t},values:v}=ageHead({},age,{})
  const {proportions:p,abdomen}=ageBody({},age)
  const out={}
  const put=(key,value)=>target(out,key,value*.004)
  put('l-ear-scale',v.earSize)
  put('l-ear-trans-down-up',v.earHeight)
  put('eyebrows-trans-down-up',v.browHeight)
  put('l-eye-bag',t.tearTrough)
  put('l-eye-corner2-down-up',t.outerCanthus)
  put('l-cheek-volume',t.deepCheek)
  put('l-cheek-trans-down-up',t.cheekLift)
  put('mouth-upperlip-volume',v.upperLip)
  put('mouth-lowerlip-volume',v.lowerLip)
  put('mouth-angles-down-up',t.cornerRise)
  put('mouth-laugh-lines-in-out',t.smileLine)
  put('nose-point-down-up',t.tipLift)
  put('neck-double',t.submentalPad)
  put('head-trans-backward-forward',p.headZ)
  put('stomach-tone',-abdomen)
  return out
}

export function ageCharacter(person,years){
  const age=clamp(Math.round(years),18,90)
  const before=ageShape(person.morphs.age??30),after=ageShape(age)
  const morphs={...person.morphs,age}
  for(const [id,value] of Object.entries(after))
    morphs[id]=clamp((morphs[id]??0)+value-before[id])
  return {...person,morphs}
}

export function createCharacter(person,physique,traits){
  const m=person.morphs
  const mass=2*(m.weight-.5),power=2*(m.muscle-.5)
  const frame=2*((m.proportions??.5)-.5)
  const build=bodyShape({
    frame:60*frame,fullness:100*mass,muscle:100*power,
    shoulders:32*power+23*frame,chest:28*power+16*mass,
    waist:physique?120*(physique.waist-.96):32*mass-12*power,
    depth:physique?25*physique.stomach:20*mass,
    hips:physique?120*(physique.hip-1):14*mass,
    seat:physique?physique.seat:14*mass,thighs:22*mass,
    calves:16*mass,upperArms:21*mass,forearms:20*power,
    neckWidth:physique?130*(physique.neck-1):18*power,
    ...physique&&!traits&&crowdControls(physique)
  },m.gender)
  // Stature, bulk and strength are already authored in the source rig.
  // Retain them, including the four headshot lines used by infected actors.
  const morphs={...m,age:30}
  for(const [id,value] of Object.entries(build)){
    if(table.get(id).category!=='macro'&&value)morphs[id]=clamp((m[id]??0)+value)
  }
  shapeFace(morphs,portraitControls(person.seed,traits))
  return ageCharacter({...person,morphs},m.age??30)
}

export const rollCharacter=(seed,profile,options)=>createCharacter(generateAppearance(seed,profile,options))

// Atlas blending already includes the current character's fitted features.
// Add just the new donor's share of the sculpt so re-rolling a relative
// doesn't compound the parent's proportions or age layer.
export function variation(person,seed,family=false){
  const strength=family?.65:.5
  const next=(family?relatedAppearance:varyAppearance)(person,seed,{strength})
  const donor=generateAppearance(seed,person.profile)
  const fitted=createCharacter(donor)
  const share=family?1-strength:strength
  for(const [id,value] of Object.entries(fitted.morphs)){
    const field=table.get(id)
    if(!field||field.category==='macro')continue
    const delta=value-(donor.morphs[id]??field.default)
    if(delta)next.morphs[id]=clamp((next.morphs[id]??field.default)+delta*share,field.min,field.max)
  }
  return next
}
