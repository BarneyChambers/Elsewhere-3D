import {modifiers,styleDefaults,styleOptions,generateAppearance} from '../../Elsewhere/characters/appearance.js'
import {createCharacter,ageCharacter} from './creator.js'
import {physique} from '../wardrobe/physique.js'
import {equip} from '../wardrobe/wardrobe.js'
import {garments} from '../wardrobe/catalogue.js'
import {decodeDNA,pickIndex} from '../wardrobe/dna.js'
import {skinTones,hairTones,irisTones} from '../wardrobe/portrait-palette.js'

const byId=new Map(modifiers.map(m=>[m.id,m]))
export const regions={
  Body:['macro','torso','neck','hip','stomach','pelvis','buttocks','breast','genitals','stance'],
  Face:['head','forehead','cheek','chin','ears','asym'],
  Eyes:['eyes','eyebrows','iris'],Profile:['nose','mouth'],Limbs:['arms','hands','legs','feet'],
  Skin:['skin'],Hair:['hair'],Outfit:['clothes']
}
const sections={
  stance:'posture',
  iris:'irisLeft irisRight irisSize pupilSize brows browColor lashes',
  skin:'tone undertone skinTint freckles moles birthmarks wrinkles stretchMarks pores scars tattoos bodyHair',
  hair:'hair hairColor hairLength hairVolume highlights grey beard beardColor beardLength stubble',
  clothes:'top topColor bottom bottomColor outer outerColor feet feetColor hat hatColor underwearColor'
}
const special={tone:'Complexion',grey:'Greying',irisLeft:'Left iris',irisRight:'Right iris',
  skinTint:'Skin tint',feet:'Footwear',top:'Shirt',bottom:'Legwear',outer:'Outerwear',hat:'Headwear',brows:'Eyebrows',
  'l-eye-scale-decr-incr':'Left eye size','r-eye-scale-decr-incr':'Right eye size'}
export const words=id=>special[id]||id.replace(/([A-Z])/g,' $1').replace(/Color/g,'colour').replace(/^./,x=>x.toUpperCase())
const styleFields=Object.entries(sections).flatMap(([category,ids])=>ids.split(' ').map(id=>({
  id,category,label:words(id),style:true,default:styleDefaults[id],choices:styleOptions[id],
  color:/Color|Tint|irisLeft|irisRight/.test(id),min:0,max:1
})))
const basic=new Set(('gender age height weight muscle proportions posture tone undertone freckles hair hairColor beard '+
  'irisLeft irisRight irisSize brows top topColor bottom bottomColor outer outerColor feet hat '+
  'head-scale-horiz-decr-incr head-scale-vert-decr-incr chin-width-decr-incr chin-height-decr-incr '+
  'l-eye-scale-decr-incr l-eye-trans-in-out eyebrows-trans-down-up nose-scale-horiz-decr-incr '+
  'nose-scale-vert-decr-incr mouth-scale-horiz-decr-incr mouth-upperlip-volume-decr-incr '+
  'l-upperarm-muscle-decr-incr l-lowerarm-scale-horiz-decr-incr l-upperleg-muscle-decr-incr '+
  'l-lowerleg-scale-vert-decr-incr l-hand-scale-decr-incr l-foot-scale-decr-incr '+
  'forehead-scale-vert-decr-incr l-cheek-bones-decr-incr l-cheek-volume-decr-incr chin-jaw-drop-decr-incr '+
  'chin-prognathism-decr-incr l-ear-scale-decr-incr l-ear-rot-backward-forward head-scale-depth-decr-incr '+
  'mouth-lowerlip-volume-decr-incr nose-scale-depth-decr-incr nose-point-down-up l-eye-corner1-down-up '+
  'torso-scale-horiz-decr-incr hip-scale-horiz-decr-incr torso-vshape-decr-incr neck-scale-horiz-decr-incr').split(' '))
// Keep all opt-in controls in the same body view, including the bilateral
// chest modifier classified with general facial asymmetry upstream.
const catalogue=[...modifiers.map(m=>m.id==='asymm-breast-1-l-r'?{...m,category:'breast'}:m),...styleFields]
export function visibleControls({mode,region,adult=false,query=''}) {
  const search=query.trim().toLowerCase()
  return catalogue.filter(m=>{
    if(m.adult&&(!adult||mode!=='Expert'))return false
    if(search)return (m.label+' '+m.category+' '+m.id).toLowerCase().includes(search)
    if(region!=='All'&&!regions[region].includes(m.category))return false
    if(mode==='Basic')return basic.has(m.id)
    if(mode==='Advanced')return m.category!=='asym'&&m.side!=='right'&&!m.id.startsWith('measure-')
    return true
  })
}
export function sculpt(person,id,v,linked){
  if(id==='age')return ageCharacter(person,v)
  const m=byId.get(id)
  if(!m)return {...person,style:{...person.style,[id]:v}}
  const morphs={...person.morphs,[id]:v}
  if(linked&&m.mirror)morphs[m.mirror]=v
  return {...person,morphs}
}

// Keep text entry independent of locale while an edit is in progress.
export function fieldValue(m,raw){
  let text=raw.trim().replace(',','.')
  if(m.id!=='age')text=text.replace(/%$/,'')
  if(!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(text))return null
  const v=Number(text)/(m.id==='age'?1:100)
  return v>=m.min&&v<=m.max&&(m.id!=='age'||Number.isInteger(v))?v:null
}

export function restoreArea(person,initial,options){
  const next={...person,morphs:{...person.morphs},style:{...person.style}}
  const fields=visibleControls(options.query?options:
    {...options,mode:'Expert',adult:options.adult&&options.mode==='Expert'})
  for(const m of fields){
    const bank=m.style?'style':'morphs'
    next[bank][m.id]=initial[bank][m.id]??m.default
  }
  return next
}

// Overlay inventory equipment only. The draft owns the person's clothes
// and colours, and the game's inventory never receives a preview item.
const gear=new Map([
  ['Daypack',['daypack']],
  ['Field pack',['fieldPack']],
  ['Expedition pack',['expeditionPack']],
  ['Light armour',['plateCarrier','leatherGloves','radio']],
  ['Heavy armour',['heavyPlate','tacticalHelmet','tacticalGloves','assaultPack']],
  ['Rescue kit',['rescueHelmet','safetyGlasses','workGloves','rescuePack']],
  ['Medic kit',['surgicalMask','medicalGloves','medicPack']],
  ['Respirator',['halfMask','safetyGlasses','rubberGloves']]
])
export const gearChoices=['None',...gear.keys()]
export const turnForGear=name=>gear.get(name)?.every(id=>garments[id].slot==='backpack')??false
export function fittingGear(name,seed,stage=-1){
  const items=gear.get(name)
  if(!items)return
  return items.reduce((state,id)=>equip(state,id),{preset:1,seed,stage,items:[]})
}

export const coverageChoices=['Outfit','Fitted base','Sports set','Full length']
export function fittingStyle(style,choice){
  if(!choice||choice==='Outfit'||!coverageChoices.includes(choice))return style
  const sports=choice==='Sports set',full=choice==='Full length'
  // With no outer cut the outfit assembler supplies the opaque undershirt
  // and briefs. The other two choices use full, existing garment recipes.
  return {...style,top:full?'longshirt':sports?'vest':'none',bottom:full?'pants':sports?'shorts':'none',
    outer:'none',feet:'none',hat:'none',topColor:style.underwearColor,bottomColor:style.underwearColor}
}

const starterStyles={
  hiker:{hair:'short02',beard:'full',topColor:0xc5bca1,outer:'jacket',outerColor:0x536956,bottomColor:0x614836,feetColor:0x593e2a},
  'female-mechanic':{hair:'ponytail01',beard:'none',stubble:0,bodyHair:0,topColor:0x417283,outer:'none',bottomColor:0x323844,feetColor:0x613e2c},
  fisherman:{hair:'short04',beard:'full',topColor:0x486672,outer:'coat',outerColor:0xc88732,bottomColor:0x36434a,feetColor:0x48382c}
}
const tones=[.36,.58,.21,.7,.42,.085,.49,.28]
export function fromStarter(outfit,legacy){
  const {values:v,seed}=decodeDNA(legacy)
  const person=generateAppearance(seed)
  const female=outfit==='female-mechanic'
  Object.assign(person.morphs,{age:v[0]+18,gender:female?.04:.97,
    height:female?.48:.55,weight:.31+v[26]/162,muscle:.26+v[27]/114})
  const iris=irisTones[pickIndex(v[2],irisTones.length)],hair=hairTones[pickIndex(v[1],hairTones.length)]
  Object.assign(person.style,{tone:tones[pickIndex(v[36],skinTones.length)],hairColor:hair,
    irisLeft:iris,irisRight:iris,browColor:hair,beardColor:hair,grey:(v[0]/64)**2,
    beardLength:.43,top:'shirt',bottom:'pants',feet:'boots',hat:'none',
    ...starterStyles[outfit]})
  return createCharacter(person,physique(seed,female,v),v)
}
