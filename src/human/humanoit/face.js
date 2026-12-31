// Semantic controls adapted from Humanoit src/head/catalog.js at
// 959065747c8c8a414a30b73dd648870ffa357086. MIT, see LICENSE.
// Copyright (c) 2026 Avetis Zakharyan and Humanoit contributors.
// Humanoit's markers refer to a different topology. Keep the public names,
// bilateral movement and sign of each measurement, using HM08 landmarks.
import {modifiers} from '../../../Elsewhere/characters/appearance.js'
import {roll} from '../../geo.js'
import {ageHead} from './age.js'

const groups={
  Proportions:[
    ['faceWidth','Face width','head-scale-horiz',.47],
    ['forehead','Forehead height','forehead-scale-vert',.63],
    ['temples','Temple width','forehead-temple',.65],
    ['skullDepth','Cranial depth','head-back-scale-depth',.68]
  ],
  Brows:[
    ['browHeight','Brow height','eyebrows-trans-down-up',.67],
    ['browArch','Arch','eyebrows-angle-down-up',.69],
    ['browDepth','Brow projection','eyebrows-trans-backward-forward',.56]
  ],
  Eyes:[
    ['eyeSize','Eye size','l-eye-scale',.54],
    ['eyeSpace','Eye spacing','l-eye-trans-in-out',.62],
    ['eyeHeight','Eye height','l-eye-trans-down-up',.59],
    ['eyeDepth','Eye depth','l-eye-push1-in-out',.62],
    ['eyeTilt','Outer tilt','l-eye-corner2-down-up',.65],
    ['eyeOpen','Opening','l-eye-height2',.55],
    ['eyeWidth','Corner span','l-eye-height1',.3]
  ],
  Nose:[
    ['bridge','Bridge','nose-hump',.65],
    ['noseWidth','Nostril width','nose-nostrils-width',.72],
    ['noseLength','Length','nose-scale-vert',.66],
    ['noseDepth','Projection','nose-scale-depth',.64],
    ['tipAngle','Tip angle','nose-point-down-up',.7]
  ],
  Cheeks:[
    ['cheekbone','Cheekbone prominence','l-cheek-bones',.66],
    ['cheekHeight','Cheekbone height','l-cheek-trans-down-up',.64],
    ['cheekVolume','Cheek fullness','l-cheek-volume',.65]
  ],
  Mouth:[
    ['mouthWidth','Width','mouth-scale-horiz',.67],
    ['mouthHeight','Mouth height','mouth-trans-down-up',.57],
    ['mouthDepth','Projection','mouth-trans-backward-forward',.64],
    ['upperLip','Upper lip fullness','mouth-upperlip-volume',.68],
    ['lowerLip','Lower lip fullness','mouth-lowerlip-volume',.68],
    ['cornerLift','Corner height','mouth-angles-down-up',.61]
  ],
  Jaw:[
    ['jawWidth','Jaw width','chin-bones',.64],
    ['jawHeight','Jaw angle','chin-jaw-drop',-.58],
    ['chinLength','Chin length','chin-height',.61],
    ['chinDepth','Chin projection','chin-prognathism',.62],
    ['chinWidth','Chin width','chin-width',.68]
  ],
  Ears:[
    ['earSize','Ear size','l-ear-scale',.67],
    ['earHeight','Ear height','l-ear-trans-down-up',.65],
    ['earDepth','Ear position','l-ear-trans-backward-forward',.64],
    ['earAngle','Ear angle','l-ear-rot-backward-forward',.63]
  ]
}
const table=new Map(modifiers.filter(m=>!m.adult).map(m=>[m.id,m]))
export const faceControls=Object.entries(groups).flatMap(([group,rows])=>rows.map(([id,label,key,amount])=>{
  const target=table.get(key)??table.get(key+'-decr-incr')
  if(!target)throw Error('Missing face control '+key)
  return {id,group,label,min:-100,max:100,step:1,default:0,target,amount}
}))
const limit=x=>Math.max(-100,Math.min(100,x))
export function readFace(morphs,body){
  const values={}
  for(const {id,target,amount} of faceControls){
    const key=target.id
    values[id]=Math.round(limit(100*((morphs[key]??0)-(body[key]??0))/amount))
  }
  const remove=(field,source,weight,amount)=>{
    values[field]=Math.round(limit(values[field]-values[source]*weight/amount))
  }
  remove('eyeSize','eyeWidth',.32,.54)
  remove('eyeOpen','eyeWidth',-.3,.55)
  remove('chinWidth','jawWidth',.27,.68)
  remove('cheekbone','faceWidth',.2,.66)
  return values
}

export function shapeFace(morphs,values,base={}){
  for(const {id,target,amount} of faceControls){
    if(!Number.isFinite(values[id]))continue
    const delta=(limit(values[id])-(base[id]??0))*.01
    if(!delta)continue
    const move=(field,weight)=>{
      const val=(morphs[field]??0)+weight*delta
      morphs[field]=Math.min(1,Math.max(-1,val))
    }
    const pair=(m,weight)=>{
      move(m.id,weight)
      if(m.mirror)move(m.mirror,weight)
    }
    pair(target,amount)
    // Widen the orbital opening horizontally without enlarging the globe.
    if(id==='eyeWidth'){
      pair(table.get('l-eye-scale-decr-incr'),.32)
      pair(table.get('l-eye-height2-decr-incr'),-.3)
    }
    if(id==='jawWidth')move('chin-width-decr-incr',.27)
    if(id==='faceWidth')pair(table.get('l-cheek-bones-decr-incr'),.2)
  }
  return morphs
}

// Reuse the portrait and survivor code's actual feature choices. No infection,
// wardrobe or animation state participates in the character's face.
export function portraitControls(seed,traits){
  const at=(i,weight=43)=>((traits?(traits[i]+.5)/64:roll(seed,1001+i))*2-1)*weight
  return {
    faceWidth:at(3),jawWidth:at(4),chinLength:at(5,32),eyeSpace:at(6),
    eyeSize:at(7,31),eyeOpen:at(8,29),eyeTilt:at(9,33),browHeight:at(10,33),
    browArch:at(11),bridge:at(13,35),noseWidth:at(14),tipAngle:at(15),
    mouthWidth:at(16),cornerLift:at(17,23),upperLip:at(18,35),lowerLip:at(18,31),
    cheekVolume:at(19),chinDepth:at(20),earSize:at(24,33),
    cheekbone:at(34,31),browDepth:at(35)
  }
}

// Reuse Humanoit's soft-tissue curve to hollow the cheeks and sockets.
// Infection does not change the skull, adult age, rig or saved recipe.
// Build the six layers once, shared by the studio and worker-bound crowd.
const wasting=Array.from({length:6},(_,stage)=>{
  const {anatomy:{left:t},values:v}=ageHead({},30+50*(stage+1)/6,{})
  return {
    cheekVolume:1.58*t.deepCheek,cheekbone:-.52*t.malarShift,cheekHeight:.46*t.cheekLift,
    cornerLift:.55*t.cornerRise,upperLip:.52*v.upperLip,lowerLip:.52*v.lowerLip,
    eyeDepth:-.55*t.tearTrough,browHeight:.48*v.browHeight
  }
})
export function infectedFace(morphs,stage){
  const layer=wasting[stage]
  return layer?shapeFace(morphs,layer):morphs
}
