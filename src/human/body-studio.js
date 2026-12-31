import {createMorph} from './core.js'
import {bodyControls,bodyShape,ageCharacter} from './creator.js'
import {defaults} from './humanoit/parameters.js'
import {readFace,shapeFace} from './humanoit/face.js'

// These are shape recipes, not prebuilt characters. Clothes, face, gender,
// hairstyle and the underlying seeded identity stay with the player.
export const builds={
  Lean:{frame:-36,fullness:-64,muscle:-16,waist:-24,shoulders:-12,legLength:18},
  Runner:{frame:-12,fullness:-40,muscle:52,waist:-28,thighs:19,calves:38,legLength:29},
  Balanced:{},
  Strong:{frame:58,fullness:5,muscle:78,shoulders:44,chest:27,upperArms:38,neckWidth:23},
  Curvy:{frame:-32,fullness:34,muscle:-7,waist:-31,hips:53,seat:38,thighs:29},
  Stocky:{frame:42,fullness:67,muscle:21,waist:39,depth:37,hips:22,legLength:-25,neckWidth:21}
}
const limit=(x,min,max)=>Math.min(max,Math.max(min,x))
const round=n=>Math.round(n*10)/10

// Invert the public channels on existing H1 looks. Use the original shape
// function as the calibration source. This also works with pre-Humanoit saves.
// A few controls have cross-effects (e.g. chest affects bust and depth).
const channels={
  frame:'proportions',fullness:'weight',muscle:'muscle',shoulders:'measure-shoulder-dist',
  chest:'torso-scale-horiz',bust:'measure-frontchest-dist',waist:'measure-waist-circ',
  hips:'hip-scale-horiz',seat:'hip-scale-depth',depth:'torso-scale-depth',torsoLength:'torso-scale-vert',
  thighs:'measure-thigh-circ',knees:'measure-knee-circ',calves:'measure-calf-circ',
  ankles:'measure-ankle-circ',footLength:'l-foot-scale-depth',footWidth:'l-foot-scale-horiz',
  arch:'l-foot-scale-vert',armLength:'measure-upperarm-length',upperArms:'measure-upperarm-circ',
  forearms:'l-lowerarm-scale-horiz',wrists:'measure-wrist-circ',handSize:'l-hand-scale',
  neckLength:'measure-neck-height',neckWidth:'measure-neck-circ',headSize:'head-scale-vert'
}
let calibration
function calibrate(){
  const base=bodyShape({},.5)
  return Object.entries(channels).map(([id,name])=>{
    const key=name in base?name:name+'-decr-incr'
    return [id,key,100/(bodyShape({[id]:100},.5)[key]-base[key])]
  })
}
export function readBuild(m,height){
  const values={...defaults,height:limit(round(height),145,210),age:Math.round(m.age??30)}
  // The two leg controls rotate the pair of lengths in opposite directions.
  const upper=(m['measure-upperleg-height-decr-incr']??0)/.64
  const lower=(m['measure-lowerleg-height-decr-incr']??0)/.64
  const det=.52*.369+.588*.317
  values.legLength=limit(100*(.369*upper+.317*lower)/det,-100,100)
  values.thighLength=limit(100*(.588*upper-.52*lower)/det,-100,100)
  calibration??=calibrate()
  for(let pass=0;pass<5;pass++){
    const current=bodyShape(values,m.gender)
    for(const [id,key,scale] of calibration){
      const error=(m[key]??0)-current[key]
      values[id]=limit(values[id]+error*scale,-100,100)
    }
  }
  for(const {id,metric} of bodyControls)if(!metric)values[id]=Math.round(values[id])
  return values
}

// A separate incremental morph avoids touching the displayed rig, including
// when comparing the starter or previewing infection. Use the same body
// vertices as AdaptiveSkeleton.fit, excluding helpers, eyes and hair.
export function bodyFitter(core){
  const morph=createMorph(core)
  function measure(m){
    const points=morph.set(m)
    let low=Infinity,high=-Infinity
    for(let i=1;i<13380*3;i+=3){
      low=Math.min(low,points[i])
      high=Math.max(high,points[i])
    }
    return (high-low)*100
  }
  function fit(m,cm){
    let x=m.height,y=measure(m)
    if(Math.abs(y-cm)<.05)return
    let slope=110
    for(let i=0;i<5;i++){
      m.height=limit(x+(cm-y)/slope,0,1)
      if(m.height===x)break
      const h=measure(m)
      if(Math.abs(h-cm)<.05)break
      slope=limit((h-y)/(m.height-x),35,245)
      x=m.height
      y=h
    }
  }
  return {measure,fit}
}

// All edits in a session start from an immutable, decoded appearance. The
// residual keeps asymmetric and hand-authored details, even after dragging
// to a limit and back. Changes persist only through the usual H1 recipe.
export function bodySession(person,fitter){
  const cm=fitter.measure(person.morphs)
  const initial=readBuild(person.morphs,cm)
  const base=bodyShape(initial,person.morphs.gender)
  Object.assign(initial,readFace(person.morphs,base))
  function edit(values){
    if(Object.keys(initial).every(k=>values[k]===initial[k]))return person
    const next=values.age===initial.age?person:ageCharacter(person,values.age)
    const morphs={...next.morphs},shape=bodyShape(values,morphs.gender)
    for(const [key,target] of Object.entries(shape)){
      if(key==='height'||base[key]===target)continue
      const macro=['weight','muscle','proportions'].includes(key)
      morphs[key]=limit((morphs[key]??0)+(target-base[key]),macro?0:-1,1)
    }
    shapeFace(morphs,values,initial)
    // A legacy body can be outside the editor's stature range. Keep its
    // original height until the player explicitly moves the height slider.
    fitter.fit(morphs,values.height===initial.height?cm:values.height)
    return {...next,morphs}
  }
  return {initial,edit}
}
